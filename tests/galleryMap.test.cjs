const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const ts = require('typescript');

function load(file, imports = {}, globals = {}) {
    const filename = path.resolve(__dirname, '..', file);
    const code = ts.transpileModule(readFileSync(filename, 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
    }).outputText;
    const module = { exports: {} };
    vm.runInNewContext(code, { module, exports: module.exports, __DEV__: false,
        require(name) {
            if (!(name in imports)) throw Error(`Unexpected dependency: ${name}`);
            return imports[name];
        }, ...globals }, { filename });
    return module.exports;
}
const selection = load('src/services/galleryLocationSelection.ts');
const coords = { latitude: 37.5, longitude: -3.25 };
const plain = value => JSON.parse(JSON.stringify(value));
function gallery(overrides = {}) {
    return { photoSource: 'gallery', photoAccepted: true, photo: { uri: 'photo:private' }, location: null,
        photoCaptureTime: { status: 'unknown' }, captureReturnedAt: null, sightingTime: { status: 'pending' },
        photoLocationProposal: { status: 'pending-confirmation', source: 'exif', coords }, ...overrides };
}

test('EXIF map initialization validates proposals and gives confirmed coordinates priority', () => {
    assert.deepEqual(plain(selection.initialGalleryLocation(gallery())), { coordinates: coords, origin: 'exif' });
    const confirmed = { latitude: 40, longitude: -4 };
    assert.deepEqual(plain(selection.initialGalleryLocation(gallery({ location: { source: 'manual', coords: confirmed } }))),
        { coordinates: confirmed, origin: 'confirmed' });
    for (const draft of [null, gallery({ photoAccepted: false }), gallery({ photoSource: 'camera' }),
        gallery({ photoLocationProposal: null }), gallery({ photoLocationProposal: { source: 'exif', status: 'confirmed', coords } }),
        ...[NaN, Infinity, 91, '37'].map(latitude => gallery({ photoLocationProposal: {
            source: 'exif', status: 'pending-confirmation', coords: { latitude, longitude: 0 },
        } })),
    ]) assert.equal(selection.initialGalleryLocation(draft).coordinates, null);
});

// Ejecuta los componentes y sus efectos con estado persistente, sin mapa ni GPS reales.
function mountScreen(platform, initialDraft, dev = true) {
    let draft = initialDraft, tree, index, dirty, saves = 0;
    const slots = [], pending = [], logs = [], routes = [], gps = [], centers = [];
    const changed = (a, b) => !a || a.length !== b.length || b.some((value, i) => value !== a[i]);
    const react = {
        useState(initial) {
            const i = index++;
            if (!slots[i]) {
                slots[i] = { value: typeof initial === 'function' ? initial() : initial,
                    set(value) { const next = typeof value === 'function' ? value(slots[i].value) : value;
                        if (!Object.is(next, slots[i].value)) { slots[i].value = next; dirty = true; }
                    } };
            }
            return [slots[i].value, slots[i].set];
        },
        useRef(initial) { return slots[index++] ??= { current: initial }; },
        useCallback(callback, deps) {
            const i = index++;
            if (changed(slots[i]?.deps, deps)) slots[i] = { callback, deps };
            return slots[i].callback;
        },
        useEffect(callback, deps) {
            const i = index++;
            if (changed(slots[i]?.deps, deps)) {
                const cleanup = slots[i]?.cleanup;
                slots[i] = { deps };
                pending.push(() => { cleanup?.(); slots[i].cleanup = callback(); });
            }
        },
    };
    const jsx = (type, props) => ({ type, props });
    const component = load(`src/screens/SightingLocationScreen.${platform}.tsx`, {
        react, 'react/jsx-runtime': { jsx, jsxs: jsx },
        '@/hooks/useSighting': { useSighting: () => ({ draft, saveDraft(value) { draft = value; saves++; } }) },
        '@/services/galleryLocationSelection': selection,
        '@/services/sightingLocation': { styles: { button: 'confirm', recenterButton: 'recenter' } },
        '@/navigation/routes': { ROUTES: { sighting: '/sighting', photoReview: '/review' } },
        '@/constants/theme': { ColorsApp: { primary: 'green' } },
        '@/constants/location': { LOCATION_PROBLEM_MESSAGES: {}, LOCATION_PROBLEM_TITLES: {} },
        '@/services/devicesSettings': { openDeviceSettings() { throw Error('Must not open settings'); } },
        '@/services/location': { obtainLocation: () => new Promise(resolve => gps.push(resolve)) },
        '@/components/AppNotice': { AppNotice: 'AppNotice' },
        '@/components/SightingLocationMap.web': { SightingLocationMap: 'WebMap' },
        'expo-router': { router: { navigate: route => routes.push(route) }, useFocusEffect: callback => react.useEffect(callback, [callback]) },
        'expo-symbols': { SymbolView: 'SymbolView' },
        'react-native': { ActivityIndicator: 'ActivityIndicator', Pressable: 'Pressable', ScrollView: 'ScrollView', Text: 'Text', View: 'View',
            Platform: { OS: 'android' }, AppState: { currentState: 'active', addEventListener: () => ({ remove() {} }) } },
        'react-native-maps': { __esModule: true, default: 'MapView', Marker: 'Marker', PROVIDER_GOOGLE: 'google' },
        'react-native-safe-area-context': { SafeAreaView: 'SafeAreaView' },
    }, { __DEV__: dev, console: { log: (...args) => logs.push(args) } }).default;
    function find(type, node = tree) {
        if (!node || typeof node !== 'object') return [];
        if (node.type === type) return [node];
        return [node.props?.children].flat().flatMap(child => find(type, child ?? null));
    }
    function render() {
        let attempts = 0;
        do {
            dirty = false; index = 0; tree = component();
            if (platform === 'web') {
                const webMap = find('WebMap')[0];
                if (webMap) webMap.props.restoreLocationRef.current = coordinates => webMap.props.onSelect(coordinates, false);
            }
            pending.splice(0).forEach(effect => effect());
            if (++attempts > 10) throw Error('Render loop');
        } while (dirty);
    }
    const map = () => find(platform === 'web' ? 'WebMap' : 'MapView')[0];
    render();
    if (platform === 'native' && map()) map().props.ref.current = { animateToRegion: region => centers.push(region) };
    return {
        render, find, map, logs, routes, gps, centers,
        get draft() { return draft; }, get saves() { return saves; },
        changePhoto(value) { draft = value; render(); },
        ready() { if (platform === 'web') map().props.onReadyChange(true); else map().props.onMapReady(); render(); },
        move(point) {
            if (platform === 'web') map().props.onSelect(point, true);
            else { map().props.onTouchStart(); map().props.onPress({ nativeEvent: { coordinate: point, action: 'press' } }); }
            render();
        },
        recenter() {
            const button = find('Pressable').find(node => node.props.accessibilityLabel === 'Centrar en mi ubicación');
            button.props.onPress();
            render();
        },
        restore() {
            const button = find('Pressable').find(node => node.props.accessibilityLabel === 'Restaurar ubicación original');
            button.props.onPress();
            render();
        },
        confirm: () => find('Pressable').find(node => node.props.style?.[0] === 'confirm'),
    };
}

for (const platform of ['web', 'native']) {
    test(`EXIF map ${platform} preselects, centers and requires explicit confirmation`, async () => {
        const screen = mountScreen(platform, gallery());
        if (platform === 'web') assert.deepEqual(plain(screen.map().props.initialCoordinates), coords);
        else {
            assert.equal(screen.map().props.initialRegion.latitude, coords.latitude);
            assert.deepEqual(plain(screen.find('Marker')[0].props.coordinate), coords);
        }
        assert.equal(screen.confirm().props.disabled, true);
        screen.confirm().props.onPress();
        assert.equal(screen.saves, 0);
        screen.ready();
        if (platform === 'native') {
            screen.gps[0]({ ok: true, location: { coords: { latitude: 10, longitude: 20 } } });
            await new Promise(setImmediate); screen.render();
            assert.equal(screen.centers.length, 0); // GPS no desplaza la selección EXIF.
            screen.recenter();
            screen.gps[1]({ ok: true, location: { coords: { latitude: 10, longitude: 20 } } });
            await new Promise(setImmediate); screen.render();
            assert.deepEqual(plain(screen.centers.at(-1)), {
                latitude: 23.75, longitude: 8.375, latitudeDelta: 38.5, longitudeDelta: 32.55,
            });
            assert.deepEqual(plain(screen.find('Marker').at(-1).props.coordinate), coords);
        }
        assert.equal(screen.confirm().props.disabled, false);
        assert.equal(screen.saves, 0);
        screen.confirm().props.onPress();
        assert.deepEqual(plain(screen.draft.location), { source: 'manual', coords });
        assert.deepEqual(plain(screen.draft.photoLocationProposal.coords), coords);
        assert.deepEqual(screen.routes, ['/sighting']);
        assert.equal(screen.logs.find(([tag]) => tag.startsWith('[LOCATION]'))[1].origin, 'exif');
    });

    test(`EXIF map ${platform} restores the original proposal after a manual edit`, () => {
        const screen = mountScreen(platform, gallery());
        screen.ready();
        assert.equal(screen.find('Pressable').some(node => node.props.accessibilityLabel === 'Restaurar ubicación original'), false);
        screen.move({ latitude: 41, longitude: -5 });
        assert.equal(screen.find('Pressable').some(node => node.props.accessibilityLabel === 'Restaurar ubicación original'), true);
        screen.restore();
        assert.equal(screen.find('Pressable').some(node => node.props.accessibilityLabel === 'Restaurar ubicación original'), false);
        screen.confirm().props.onPress();
        assert.deepEqual(plain(screen.draft.location.coords), coords);
        assert.deepEqual(plain(screen.draft.photoLocationProposal.coords), coords);
        if (platform === 'native') assert.deepEqual(plain(screen.centers.at(-1)), {
            ...coords, latitudeDelta: 0.02, longitudeDelta: 0.02,
        });
    });

    test(`EXIF map ${platform} allows edits and resets stale markers when the photo changes`, () => {
        const screen = mountScreen(platform, gallery());
        screen.ready();
        const edited = { latitude: 41, longitude: -5 };
        screen.move(edited);
        screen.confirm().props.onPress();
        assert.deepEqual(plain(screen.draft.location.coords), edited);
        assert.equal(screen.logs.find(([tag]) => tag.startsWith('[LOCATION]'))[1].origin, 'exif-adjusted');
        screen.changePhoto(gallery({ photo: { uri: 'photo:next' }, photoLocationProposal: null }));
        if (platform === 'web') assert.equal(screen.map().props.initialCoordinates, null);
        else assert.equal(screen.find('Marker').length, 0);
        assert.equal(screen.confirm().props.disabled, true);
        screen.ready(); screen.move(coords); screen.confirm().props.onPress();
        assert.equal(screen.logs.filter(([tag]) => tag.startsWith('[LOCATION]')).at(-1)[1].origin, 'manual');
        screen.changePhoto(gallery({ photo: { uri: 'photo:third' } }));
        assert.equal(screen.confirm().props.disabled, true); // La preparación del mapa anterior no sirve para la nueva foto.
        screen.ready();
        assert.equal(screen.confirm().props.disabled, false);
    });

    test(`EXIF map ${platform} emits no diagnostic logs in production`, () => {
        const screen = mountScreen(platform, gallery(), false);
        screen.ready(); screen.move(coords); screen.confirm().props.onPress();
        assert.deepEqual(screen.logs, []);
    });
}
