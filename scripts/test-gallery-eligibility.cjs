const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const exportsObject = {};
vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname,
    '../lib/galleryEligibility.ts'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText, { exports: exportsObject });
const { canFetchOwnGallery } = exportsObject;

test('pre-profile placeholders and summary-only objects cannot fetch a gallery', () => {
    for (const profile of [undefined, null, {}, { newProfile: true },
        { completionPercent: 0, avatarThumbUrl: '' }, { profileName: '' },
        { profileName: '   ' }, { profileName: null }]) {
        assert.equal(canFetchOwnGallery({ isAuthenticated: true, user: { profile } }), false);
    }
});

test('successful Step 1 enables gallery before onboarding completion', () => {
    const state = { isAuthenticated: true, user: { profile: { newProfile: true } } };
    assert.equal(canFetchOwnGallery(state), false);
    state.user.profile = { profileName: 'Aicha', newProfile: true };
    assert.equal(canFetchOwnGallery(state), true);
    state.user.profile.newProfile = false;
    assert.equal(canFetchOwnGallery(state), true);
});

test('existing profiles work without a completion flag; logout and account switch disable access', () => {
    const user = { profile: { profileName: 'Aicha' } };
    assert.equal(canFetchOwnGallery({ isAuthenticated: true, user }), true);
    assert.equal(canFetchOwnGallery({ isAuthenticated: false, user }), false);
    assert.equal(canFetchOwnGallery({ isAuthenticated: true, user: null }), false);
    assert.equal(canFetchOwnGallery({ isAuthenticated: true, user: { profile: {} } }), false);
});
