const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const code = ts.transpileModule(fs.readFileSync(path.join(__dirname, '../components/profile/HeardAboutUsProfilePrompt.tsx'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
}).outputText;

async function scenario({ available = true, introduction = null, serverPatch = {}, switchAccount = false, markSuccess = true, present = true, cancelBeforeResponse = false } = {}) {
    let user = { _id: 'A' };
    let opened = null;
    let effect;
    let timer;
    let marks = 0;
    const presented = { current: new Set() };
    const auth = select => select({ user });
    auth.getState = () => ({ user, setUser: value => { user = value; } });
    const deps = {
        react: {
            useEffect: callback => { effect = callback; },
            useRef: () => presented,
            useState: () => [opened, value => { opened = value; }],
        },
        'react/jsx-runtime': { jsx: (type, props) => ({ type, props }) },
        '@/lib/authService': { authService: {
            me: async () => {
                if (switchAccount) user = { _id: 'B' };
                return { success: true, user: { _id: 'A', profile: { profileName: 'Test', newProfile: false }, ...serverPatch } };
            },
            dismissHeardAboutUs: async () => {
                marks++;
                return { success: markSuccess, heard_about_us_dismissed_at: '2026-11-27T00:00:00Z' };
            },
        } },
        '@/store/authStore': { useAuthStore: auth },
        '@/store/profileIntroductionPromptStore': { useProfileIntroductionPromptStore: select => select({ owner: introduction }) },
        '@/components/settings/HeardAboutUsSettingsPrompt': { HeardAboutUsSheet: 'Sheet' },
    };
    const module = { exports: {} };
    vm.runInNewContext(code, { module, exports: module.exports, require: name => {
        assert.ok(name in deps, name); return deps[name];
    }, __DEV__: false, setTimeout: callback => { timer = callback; return 1; }, clearTimeout() {} });
    module.exports.HeardAboutUsProfilePrompt({ available });
    const cleanup = effect();
    timer?.();
    if (cancelBeforeResponse) cleanup?.();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(marks, 0, 'never mark before native presentation');
    const sheet = module.exports.HeardAboutUsProfilePrompt({ available });
    if (present && sheet) { sheet.props.onPresented(); sheet.props.onPresented(); }
    await new Promise(resolve => setImmediate(resolve));
    return { opened, marks, user };
}

test('completed profile gets one server-recorded prompt', async () => {
    const result = await scenario();
    assert.equal(result.opened, 'A');
    assert.equal(result.marks, 1);
    assert.ok(result.user.heard_about_us_dismissed_at);
});
test('no prompt away from My Profile or behind introduction', async () => {
    for (const options of [{ available: false }, { introduction: 'A' }]) {
        assert.equal((await scenario(options)).marks, 0);
    }
});
test('answers, dismissals and incomplete profiles are excluded', async () => {
    for (const serverPatch of [
        { heard_about_us_answered: true }, { heard_about_us: 'google_search' },
        { heard_about_us_answered_at: 'date' }, { heard_about_us_dismissed_at: 'date' },
        { profile: { profileName: 'Test', newProfile: true } }, { profile: {} },
    ]) {
        const result = await scenario({ serverPatch });
        assert.equal(result.opened, null);
        assert.equal(result.marks, 0);
    }
});
test('account switch cannot show; persistence failure does not block an optional survey', async () => {
    assert.equal((await scenario({ switchAccount: true })).marks, 0);
    assert.equal((await scenario({ markSuccess: false })).opened, 'A');
});

test('navigation before native display does not consume the prompt', async () => {
    assert.equal((await scenario({ present: false })).marks, 0);
    const cancelled = await scenario({ cancelBeforeResponse: true });
    assert.equal(cancelled.opened, null);
    assert.equal(cancelled.marks, 0);
});
