const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');
const ts = require('typescript');

// Run the actual TypeScript services without loading native Expo modules.
function load(relativePath, imports = {}) {
    const filename = path.resolve(__dirname, '..', relativePath);
    const code = ts.transpileModule(readFileSync(filename, 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.CommonJS },
    }).outputText;
    const module = { exports: {} };
    vm.runInNewContext(code, {
        module,
        exports: module.exports,
        require(name) {
            if (Object.hasOwn(imports, name)) return imports[name];
            throw new Error(`Unexpected dependency: ${name}`);
        },
    }, { filename });
    return module.exports;
}

const location = load('src/services/location.ts', { 'expo-location': {} });
const validation = load('src/services/sightingValidation.ts', { './location': location });
const { validateSightingDraft } = validation;
const date = {
    status: 'provided', precision: 'date', source: 'user', localDate: '2026-12-01',
};
const dateTime = {
    ...date, precision: 'date-time', localTime: '12:30',
    timeZone: null, utcOffsetMinutes: null,
};
const candidate = {
    status: 'candidate', source: 'exif-original',
    localDateTime: '2026-12-01T12:30:00', utcOffsetMinutes: null,
};
function gallery(sightingTime = { status: 'pending' }) {
    return {
        photoSource: 'gallery', photo: { uri: 'file:///photo.jpg' },
        photoAccepted: true, sightingType: 'adult',
        location: { source: 'manual', coords: { latitude: 37, longitude: -3 } },
        captureReturnedAt: null, photoCaptureTime: { status: 'unknown' }, sightingTime,
    };
}

test('pending gallery date is rejected with actionable message, including unconfirmed EXIF', () => {
    for (const photoCaptureTime of [{ status: 'unknown' }, candidate]) {
        const result = validateSightingDraft({ ...gallery(), photoCaptureTime });
        assert.equal(result.ok, false);
        assert.equal(result.message,
            'Indica la fecha del avistamiento o selecciona “No recuerdo la fecha” antes de enviar.');
    }
});

for (const [name, time] of [
    ['manual date without time', date],
    ['manual date and time', dateTime],
    ['explicit unknown date', { status: 'unknown' }],
    ['confirmed EXIF', { ...dateTime, source: 'photo-confirmed', localTime: '12:30:00' }],
]) {
    test(`accepts ${name}`, () => {
        assert.equal(validateSightingDraft({ ...gallery(time), photoCaptureTime: candidate }).ok, true);
    });
}

for (const [field, value] of [
    ['localDate', '2026-02-29'], ['localDate', '01/12/2026'],
    ['localTime', '24:00'], ['source', 'exif-original'],
    ['precision', 'hour'], ['timeZone', 'Invalid/Zone'],
    ['utcOffsetMinutes', 841], ['utcOffsetMinutes', 1.5],
]) {
    test(`rejects invalid ${field}: ${value}`, () => {
        assert.equal(validateSightingDraft(gallery({ ...dateTime, [field]: value })).ok, false);
    });
}

test('valid date still requires type and valid manual location', () => {
    for (const override of [
        { sightingType: undefined }, { location: null },
        { location: { source: 'manual', coords: { latitude: 91, longitude: -3 } } },
    ]) {
        assert.equal(validateSightingDraft({ ...gallery(date), ...override }).ok, false);
    }
});

test('camera keeps automatic time and GPS validation', () => {
    const timestamp = Date.parse('2026-12-01T12:30:00Z');
    const draft = {
        ...gallery(), photoSource: 'camera', captureReturnedAt: new Date(timestamp).toISOString(),
        location: { source: 'gps', measurement: {
            timestamp, coords: { latitude: 37, longitude: -3, accuracy: 10 },
        } },
    };
    delete draft.sightingTime;
    assert.equal(validateSightingDraft(draft).ok, true);
    draft.location.measurement.coords.accuracy = 101;
    assert.equal(validateSightingDraft(draft).ok, false);
});

test('internal submit rejects pending before metadata preparation or network request', async () => {
    let downstreamCalls = 0;
    const forbidden = () => { downstreamCalls++; throw new Error('Must not be reached'); };
    const { useSubmitSighting } = load('src/hooks/useSubmitSighting.ts', {
        '@/hooks/useSighting': { useSighting: () => ({ draft: gallery(), getSubmissionIdentity: forbidden }) },
        '@/services/sightingValidation': validation,
        '@/services/prepareSightingMetaData': { prepareSightingMetadata: forbidden },
        '@/services/prepareSightingFormData': { prepareSightingFormData: forbidden },
        '@/services/submitSighting': { submitSighting: forbidden },
        react: { useRef: (current) => ({ current }), useState: () => [false, () => {}] },
    });
    const result = await useSubmitSighting().handleSubmit();
    assert.equal(result.status, 'error');
    assert.equal(result.reason, 'validation');
    assert.equal(result.message, validateSightingDraft(gallery()).message);
    assert.equal(downstreamCalls, 0);
});
