const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const vm = require('node:vm');
function load(file, deps) {
    const module = { exports: {} };
    const code = ts.transpileModule(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
    }).outputText;
    vm.runInNewContext(code, { module, exports: module.exports, require: name => {
        assert.ok(name in deps, name); return deps[name];
    } });
    return module.exports;
}
let state;
const { useProfileIntroductionPromptStore: store } = load('store/profileIntroductionPromptStore.ts', {
    zustand: { create: init => {
        state = init(patch => { state = { ...state, ...patch }; }, () => state);
        const hook = selector => selector(state);
        hook.getState = () => state;
        return hook;
    } },
});
let user = { _id: 'A' };
const auth = selector => selector({ user });
auth.getState = () => ({ user });
const routes = [];
const { ProfileIntroductionPrompt: Prompt } = load('components/profile/ProfileIntroductionPrompt.tsx', {
    react: {}, 'react/jsx-runtime': { jsx: (type, props) => ({ type, props }) },
    'expo-router': { router: { navigate: route => routes.push(route) } },
    'react-i18next': { useTranslation: () => ({ t: key => key }) },
    '@/components/ui/ConfirmSheet': { ConfirmSheet: 'ConfirmSheet' },
    '@/store/authStore': { useAuthStore: auth },
    '@/store/profileIntroductionPromptStore': { useProfileIntroductionPromptStore: store },
});
assert.equal(Prompt({ available: true }), null);
state.show('A');
assert.equal(Prompt({ available: false }), null, 'wait behind another modal');
user = { _id: 'B' };
assert.equal(Prompt({ available: true }), null, 'never show for another account');
user = { _id: 'A' };
let sheet = Prompt({ available: true });
sheet.props.onConfirm();
sheet.props.onConfirm();
assert.deepEqual(routes, ['/(tabs)/(main)/(profile)/profile'], 'primary consumes the event once');
assert.equal(Prompt({ available: true }), null);
for (const action of ['onCancel', 'onClose']) {
    state.show('A');
    Prompt({ available: true }).props[action]();
    assert.equal(Prompt({ available: true }), null);
    assert.equal(routes.length, 1, 'dismiss stays on Explore');
}
state.show('A');
sheet = Prompt({ available: true });
user = { _id: 'B' };
sheet.props.onConfirm();
assert.equal(routes.length, 1, 'stale handler cannot navigate another account');
for (const locale of ['en', 'de', 'ar', 'es', 'fr', 'id', 'it', 'pl', 'pt', 'ru', 'tr']) {
    const data = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'locales', locale, 'common.json'), 'utf8'));
    for (const suffix of ['title', 'message', 'add', 'browse']) {
        const text = data[`profile_intro_prompt_${suffix}`];
        assert.ok(typeof text === 'string' && text.trim(), `${locale}/${suffix}`);
        assert.ok(!text.includes('\uFFFD'), `${locale}/${suffix} encoding`);
    }
}
console.log('PASS: introduction prompt actions, modal gating, account isolation, one-time consumption, 11 locales');
