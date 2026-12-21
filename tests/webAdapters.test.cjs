const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');
const ts = require('typescript');

function load(relativePath, imports = {}, globals = {}) {
    const filename = path.resolve(__dirname, '..', relativePath);
    const code = ts.transpileModule(readFileSync(filename, 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
    }).outputText;
    const module = { exports: {} };
    vm.runInNewContext(code, {
        module, exports: module.exports, Uint8Array, ArrayBuffer, setTimeout, clearTimeout,
        require(name) {
            if (Object.hasOwn(imports, name)) return imports[name];
            throw new Error(`Unexpected dependency: ${name}`);
        },
        ...globals,
    }, { filename });
    return module.exports;
}
const time = load('src/services/extractPhotoCaptureTime.ts');
const reader = load('src/services/readPhotoCaptureTime.web.ts', {
    exifr: require('exifr'), './extractPhotoCaptureTime': time,
});
const validation = load('src/services/photoLocationValidation.ts');
const plain = (value) => JSON.parse(JSON.stringify(value));

// JPEG con un segmento APP1/Exif real; no sustituye al parser por un mock.
function jpeg(original = '2026:12:20 11:30:45', offset = '+01:00', tag = 0x9003) {
    const values = [Buffer.from(original + '\0'), Buffer.from(offset + '\0')];
    const tiff = Buffer.alloc(56 + values[0].length + values[1].length);
    tiff.write('II'); tiff.writeUInt16LE(42, 2); tiff.writeUInt32LE(8, 4);
    tiff.writeUInt16LE(1, 8);
    tiff.writeUInt16LE(0x8769, 10); tiff.writeUInt16LE(4, 12);
    tiff.writeUInt32LE(1, 14); tiff.writeUInt32LE(26, 18);
    tiff.writeUInt16LE(2, 26);
    let position = 56;
    for (let i = 0; i < 2; i++) {
        const entry = 28 + i * 12;
        tiff.writeUInt16LE(i === 0 ? tag : 0x9011, entry);
        tiff.writeUInt16LE(2, entry + 2);
        tiff.writeUInt32LE(values[i].length, entry + 4);
        tiff.writeUInt32LE(position, entry + 8);
        values[i].copy(tiff, position); position += values[i].length;
    }
    const payload = Buffer.concat([Buffer.from('Exif\0\0'), tiff]);
    const prefix = Buffer.from([0xff, 0xd8, 0xff, 0xe1, 0, 0]);
    prefix.writeUInt16BE(payload.length + 2, 4);
    return Buffer.concat([prefix, payload, Buffer.from([0xff, 0xd9])]);
}

test('real EXIF keeps original local time and offset without browser timezone conversion', async () => {
    assert.deepEqual(plain(await reader.readPhotoCaptureTime(jpeg())), {
        status: 'candidate', source: 'exif-original',
        localDateTime: '2026-12-20T11:30:45', utcOffsetMinutes: 60,
    });
});
test('missing, corrupt and ModifyDate-only files never invent a capture time', async () => {
    for (const file of [undefined, Buffer.from('not an image'), jpeg('2026:12:20 11:30:45', '+01:00', 0x0132)]) {
        assert.deepEqual(plain(await reader.readPhotoCaptureTime(file)), { status: 'unknown' });
    }
});
test('invalid EXIF date is rejected; unknown offset remains null', async () => {
    assert.equal((await reader.readPhotoCaptureTime(jpeg('2026:02:29 11:30:45'))).status, 'unknown');
    assert.equal((await reader.readPhotoCaptureTime(jpeg('2024:02:29 11:30:45', '-00:00'))).utcOffsetMinutes, null);
});

function gps(navigator, secure = true) {
    return load('src/services/location.web.ts', { './photoLocationValidation': validation }, {
        navigator, isSecureContext: secure,
    });
}
function position(accuracy = 10, age = 0) {
    return { timestamp: Date.now() - age, coords: {
        latitude: 37, longitude: -3, accuracy,
        altitude: null, altitudeAccuracy: null, heading: null, speed: null,
    } };
}
test('explicit GPS works without Permissions API and requests a fresh, precise measurement', async () => {
    let options;
    const api = gps({ geolocation: { getCurrentPosition(ok, fail, value) { options = value; ok(position()); } } });
    assert.equal((await api.obtainLocation({ forPhoto: true })).ok, true);
    assert.equal(options.maximumAge, 0);
    assert.equal(options.enableHighAccuracy, true);
    assert.equal(options.timeout, 20000);
});
test('automatic centering never asks for permission, including unsupported Permissions API', async () => {
    let calls = 0;
    for (const permissions of [undefined, { query: async () => ({ state: 'prompt' }) }, { query: async () => ({ state: 'denied' }) }]) {
        const api = gps({ permissions, geolocation: { getCurrentPosition() { calls++; } } });
        assert.equal((await api.obtainLocation({ requestPermission: false })).ok, false);
    }
    assert.equal(calls, 0);
});
test('automatic centering can read an already granted location', async () => {
    const api = gps({ permissions: { query: async () => ({ state: 'granted' }) },
        geolocation: { getCurrentPosition(ok) { ok(position()); } } });
    assert.equal((await api.obtainLocation({ requestPermission: false })).ok, true);
});
test('photo GPS retains native accuracy, age and coordinate constraints', async () => {
    for (const value of [position(101), position(10, 901000), { ...position(), coords: { ...position().coords, latitude: 91 } }]) {
        const api = gps({ geolocation: { getCurrentPosition(ok) { ok(value); } } });
        assert.equal((await api.obtainLocation({ forPhoto: true })).reason, 'invalid-coordinates');
    }
    const api = gps({ geolocation: { getCurrentPosition(ok) { ok(position(101)); } } });
    assert.equal((await api.obtainLocation()).ok, true); // GPS orientativo del mapa.
});
test('GPS denied, unavailable and insecure contexts resolve with recoverable failures', async () => {
    for (const [code, reason] of [[1, 'permission-denied'], [2, 'unavailable'], [3, 'unavailable']]) {
        const api = gps({ geolocation: { getCurrentPosition(ok, fail) { fail({ code }); } } });
        assert.equal((await api.obtainLocation()).reason, reason);
    }
    const api = gps({ geolocation: { getCurrentPosition() { throw Error('Must not run'); } } }, false);
    assert.equal((await api.obtainLocation()).reason, 'unavailable');
});

test('camera waits for explicit gesture; cancellation frees the pending request', async () => {
    let launches = 0;
    const camera = load('src/services/camera.web.ts', {
        'expo-image-picker': { CameraType: { back: 'back' }, launchCameraAsync() {
            launches++; return Promise.resolve({ canceled: true });
        } },
        './readPhotoCaptureTime.web': reader,
    }, { document: {}, URL });
    const pending = camera.capturePhoto();
    assert.equal(launches, 0);
    assert.equal((await camera.capturePhoto()).status, 'error');
    const result = camera.captureFromUserGesture();
    assert.equal(launches, 1); // La llamada sucede sin ningún await previo.
    camera.getCameraRequest().finish(await result);
    assert.equal((await pending).status, 'cancelled');
    assert.equal(camera.getCameraRequest(), null);
    const next = camera.capturePhoto();
    camera.getCameraRequest().finish({ status: 'cancelled' });
    assert.equal((await next).status, 'cancelled');
});

test('gallery reads the original file and does not use file modification time', async () => {
    const file = jpeg(); file.lastModified = 0;
    let launched = false;
    const gallery = load('src/services/gallery.web.ts', {
        'expo-image-picker': { launchImageLibraryAsync() {
            launched = true;
            return Promise.resolve({ canceled: false, assets: [{ uri: 'blob:original', file }] });
        } }, './readPhotoCaptureTime.web': reader,
    });
    const pending = gallery.selectGalleryPhoto();
    assert.equal(launched, true);
    const result = await pending;
    assert.equal(result.photo.file, file);
    assert.equal(result.photoCaptureTime.localDateTime, '2026-12-20T11:30:45');
});


test('synchronous browser geolocation errors keep the LocationResult contract', async () => {
    const api = gps({ geolocation: { getCurrentPosition() { throw Error('Blocked'); } } });
    assert.equal((await api.obtainLocation()).reason, 'unavailable');
});


test('EXIF is read from the File/Blob bytes supplied by a browser', async () => {
    const photo = new File([jpeg()], 'original.jpg', { type: 'image/jpeg', lastModified: 0 });
    const result = await reader.readPhotoCaptureTime(photo);
    assert.equal(result.localDateTime, '2026-12-20T11:30:45');
    assert.equal(result.utcOffsetMinutes, 60);
    assert.equal((await reader.readPhotoCaptureTime(new Blob(['broken']))).status, 'unknown');
});

test('HTTP reports an explicit secure-context failure without requesting GPS', async () => {
    let requests = 0;
    const api = gps({ geolocation: { getCurrentPosition() { requests++; } } }, false);
    const result = await api.obtainLocation();
    assert.equal(result.webReason, 'insecure-context');
    assert.match(api.getWebLocationMessage(result), /HTTPS/);
    assert.equal(requests, 0);
});

test('GPS watchdog resolves even when a browser permission prompt does not return', async () => {
    let timeout, success;
    const api = load('src/services/location.web.ts', { './photoLocationValidation': validation }, {
        isSecureContext: true,
        navigator: { geolocation: { getCurrentPosition(ok) { success = ok; } } },
        setTimeout(callback) { timeout = callback; return 1; }, clearTimeout() {},
    });
    const pending = api.obtainLocation();
    timeout();
    assert.equal((await pending).webReason, 'timeout');
    success(position()); // Una respuesta tardía no sustituye al fallo ya resuelto.
    assert.equal((await pending).ok, false);
});

test('web alerts preserve messages, cancel actions and execute destructive actions only once', () => {
    const alerts = load('src/services/appAlert.web.ts');
    let discarded = 0;
    const buttons = [{ text: 'Cancelar', style: 'cancel' },
        { text: 'Descartar', style: 'destructive', onPress() { discarded++; } }];
    alerts.AppAlert.alert('Descartar avistamiento', 'Conservar hasta confirmar', buttons);
    const first = alerts.getAlert();
    assert.equal(first.title, 'Descartar avistamiento');
    assert.equal(first.message, 'Conservar hasta confirmar');
    alerts.dismissAlert(first.id);
    assert.equal(discarded, 0);
    assert.equal(alerts.getAlert(), null);
    alerts.AppAlert.alert('Descartar avistamiento', 'Confirmar', buttons);
    const id = alerts.getAlert().id;
    alerts.respondToAlert(id, 1);
    alerts.respondToAlert(id, 1);
    assert.equal(discarded, 1);
    alerts.AppAlert.alert('Error', 'Se conserva la foto');
    assert.equal(alerts.getAlert().buttons[0].text, 'OK');
    alerts.respondToAlert(alerts.getAlert().id, 0);
    assert.equal(alerts.getAlert(), null);
});

test('native alert and recovery adapters preserve the original implementation', () => {
    const Alert = { alert() {} };
    assert.equal(load('src/services/appAlert.ts', { 'react-native': { Alert } }).AppAlert, Alert);
    const recovery = load('src/services/permissionRecovery.ts');
    assert.equal(recovery.canOpenNativeSettings, true);
    assert.equal(recovery.locationPermissionMessage('unavailable', 'Original'), 'Original');
    assert.equal(recovery.cameraPermissionMessage('Original'), 'Original');
    assert.equal(recovery.permissionActionLabel('Abrir ajustes'), 'Abrir ajustes');
});

// Prueba del efecto real del componente con Leaflet/DOM simulados, sin GPS real.
async function mountMap(initialCoordinates = null) {
    const effects = [], refs = [], selected = [], centers = [], requests = [], handlers = {};
    const container = { addEventListener() {}, removeEventListener() {} };
    const instance = {
        on(events, callback) { for (const event of events.split(' ')) handlers[event] = callback; return this; },
        setView(point) { centers.push(point); }, invalidateSize() {}, remove() {},
    };
    const layer = () => ({ on() { return this; }, addTo() { return this; }, redraw() {}, setLatLng() {} });
    const leaflet = {
        map() { return instance; }, control: { zoom: layer }, tileLayer: layer,
        divIcon() {}, marker: layer, circleMarker: layer,
        latLng(lat, lng) { return { wrap() { return { lat, lng }; } }; },
    };
    const jsx = (type, props) => ({ type, props });
    const component = load('src/components/SightingLocationMap.web.tsx', {
        react: {
            useEffect(callback) { effects.push(callback); },
            useRef(value) { const ref = { current: value }; refs.push(ref); return ref; },
            useState(value) { return [value, () => {}]; },
        },
        'react/jsx-runtime': { jsx, jsxs: jsx },
        '@/constants/theme': { ColorsApp: { primary: 'green', white: 'white' } },
        '@/services/location.web': { obtainLocation(options) { return new Promise(resolve => requests.push({ options, resolve })); }, getWebLocationMessage() {} },
        '@/components/AppNotice': { AppNotice: 'AppNotice' },
        '@/constants/location': { LOCATION_PROBLEM_TITLES: {} },
        '@/services/sightingLocation': { styles: {} },
        'expo-symbols': { SymbolView: 'SymbolView' },
        'react-native': { ActivityIndicator: 'ActivityIndicator', Pressable: 'Pressable', Text: 'Text', View: 'View' },
        'leaflet/dist/leaflet.css': {}, './SightingLocationMap.web.css': {}, leaflet,
    }, { ResizeObserver: class { observe() {} disconnect() {} } });
    component.SightingLocationMap({ initialCoordinates, onSelect: point => selected.push(point), onReadyChange() {} });
    refs[0].current = container;
    const cleanup = effects[0]();
    await new Promise(setImmediate);
    return { selected, centers, requests, handlers, recenter: () => refs[3].current(false), cleanup };
}

test('automatic and explicit GPS center Leaflet without selecting a sighting', async () => {
    const map = await mountMap();
    assert.equal(map.requests[0].options.requestPermission, false);
    map.requests[0].resolve({ ok: true, location: position() });
    await new Promise(setImmediate);
    assert.deepEqual(plain(map.centers), [[37, -3]]);
    assert.equal(map.selected.length, 0);
    const recenter = map.recenter();
    assert.equal(map.requests[1].options.requestPermission, true);
    map.requests[1].resolve({ ok: true, location: position() });
    await recenter;
    assert.equal(map.selected.length, 0);
    map.cleanup();
});

test('saved selection and manual exploration are never overwritten by automatic GPS', async () => {
    const saved = await mountMap({ latitude: 40, longitude: -4 });
    assert.equal(saved.requests.length, 0);
    assert.equal(saved.selected[0].latitude, 40);
    const recenter = saved.recenter();
    saved.requests[0].resolve({ ok: true, location: position() });
    await recenter;
    assert.equal(saved.selected.length, 1);
    assert.equal(saved.selected[0].latitude, 40);
    saved.cleanup();
    const explored = await mountMap();
    explored.handlers.dragstart();
    explored.requests[0].resolve({ ok: true, location: position() });
    await new Promise(setImmediate);
    assert.equal(explored.centers.length, 0);
    assert.equal(explored.selected.length, 0);
    explored.cleanup();
});
