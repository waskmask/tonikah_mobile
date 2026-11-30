const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const path = require('node:path');
const saved = { place_id: 'berlin', city: 'Berlin', country: 'DE', geo: { type: 'Point', coordinates: [13, 52] } };
function harness({due = false, fail = false, permission = 'granted', services = true} = {}) {
    let user = { _id: 'user', profile: { newProfile: false, current_location: saved } };
    let version = 0;
    let pause;
    const calls = { gps: 0, verify: 0, status: 0, reverse: 0 };
    const service = {
        fetchLocationVerification: async () => { calls.status++; if (pause) await pause; return { success: !fail, data: { due, verifiedAt: null, current_location: saved } }; },
        fetchPlaceReverse: async () => { calls.reverse++; return { success: true, data: { place_id: 'hamburg', city: 'Hamburg', countryCode: 'DE', lat: 53, lng: 10 } }; },
        verifyLocation: async () => { calls.verify++; return { success: true, data: { current_location: { ...saved, place_id: 'hamburg' } } }; },
    };
    const auth = { getState: () => ({ user, patchUserProfile: patch => { user = { ...user, profile: { ...user.profile, ...patch } }; } }) };
    const mocks = {
        'expo-location': { PermissionStatus: { GRANTED: 'granted' }, Accuracy: { Balanced: 3 },
            hasServicesEnabledAsync: async () => services,
            getForegroundPermissionsAsync: async () => ({ status: permission }),
            getCurrentPositionAsync: async () => { calls.gps++; return { coords: { latitude: 53, longitude: 10 } }; } },
        './profileService': { profileService: service, getLocationEditVersion: () => version },
        '@/store/authStore': { useAuthStore: auth },
    };
    function load(name) {
        const module = { exports: {} };
        const code = ts.transpileModule(fs.readFileSync(path.join(__dirname, '../lib/', name + '.ts'), 'utf8'), {
            compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
        }).outputText;
        vm.runInNewContext(code, { module, exports: module.exports, require: id => id === './locationResolution' ? load('locationResolution') : mocks[id], setTimeout, clearTimeout, console });
        return module.exports;
    }
    return { run: load('locationRefresh').refreshSavedLocation, calls,
        pause(value) { pause = value; }, edit() { version++; }, logout() { user = null; }, get user() { return user; } };
}
(async () => {
    let h = harness();
    assert.equal(await h.run(), 'ready');
    assert.equal(h.calls.gps, 0);
    assert.equal(h.calls.verify, 0);
    h = harness({ due: true });
    const a = h.run(); const b = h.run();
    assert.equal(a, b, 'concurrent hooks share a single request');
    assert.equal(await a, 'ready');
    assert.equal(h.calls.gps, 1);
    assert.equal(h.calls.verify, 1);
    assert.equal(h.user.profile.current_location.place_id, 'hamburg');
    for (const config of [{fail: true}, {due: true, permission: 'denied'}, {due: true, services: false}]) {
        h = harness(config); await h.run();
        assert.equal(h.calls.verify, 0);
        assert.equal(h.user.profile.current_location.place_id, 'berlin');
    }
    for (const action of ['edit', 'logout']) {
        h = harness({ due: true });
        let release;
        h.pause(new Promise(resolve => { release = resolve; }));
        const request = h.run(); h[action](); release();
        await request;
        assert.equal(h.calls.gps, 0, action + ' invalidates pending response');
        assert.equal(h.calls.verify, 0);
    }
    console.log('PASS: 24-hour server deadline, deduplication, failures, manual edit and logout guards');
})().catch(error => { console.error(error); process.exitCode = 1; });
