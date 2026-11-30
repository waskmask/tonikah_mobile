const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const vm = require('node:vm');
function load(file, deps) {
    const module = { exports: {} };
    const code = ts.transpileModule(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX },
    }).outputText;
    vm.runInNewContext(code, { module, exports: module.exports, require: name => {
        assert.ok(name in deps, `Unexpected dependency ${name}`); return deps[name];
    } });
    return module.exports;
}
let state;
const { useProfileSetupStore: store } = load('store/profileSetupStore.ts', { zustand: { create: init => {
    state = init(patch => { state = { ...state, ...(typeof patch === 'function' ? patch(state) : patch) }; }, () => state);
    const useStore = selector => selector ? selector(state) : state;
    useStore.getState = () => state;
    return useStore;
} } });
const full = {
    profileName: 'Test', gender: 'female', newProfile: true,
    mother_tongue: 'german', born_muslim: 'muslim_by_birth', languages_spoken: ['german'], i_usually_dress: 'hijab',
    marital_status: 'never_married', have_children: 'no_children', wants_children: 'wants_children',
    marriage_plan: 'as_soon_possible', relocation_plans: 'not_sure_yet',
    height: { value_id: 'h' }, complexion: { value_id: 'c' }, ethnic_group: [{ value_id: 'ethnic' }],
    education: { value_id: 'e' }, occupation: { value_id: 'o' }, sect: { value_id: 's' }, maslak: { value_id: 'm' },
    is_practising: 'moderate', prayers: 'most_prayers', smoking: 'never_smoke', alcohol: 'never_drinks',
    current_location: { city: 'Berlin', country: 'DE', place_id: 'place', geo: { coordinates: [13.4, 52.5] } },
    profile_manager: 'self',
};
const clone = value => JSON.parse(JSON.stringify(value));
assert.equal(state.getIncompleteStep(full), 10);
assert.equal(state.getIncompleteStep({ ...full, newProfile: false }), 0);
for (const [step, keys] of Object.entries({
    2: ['mother_tongue', 'born_muslim', 'languages_spoken', 'i_usually_dress'],
    3: ['marital_status', 'have_children', 'wants_children', 'marriage_plan', 'relocation_plans'],
    4: ['height', 'complexion', 'ethnic_group'], 5: ['education', 'occupation'],
    6: ['sect', 'maslak', 'is_practising', 'prayers'], 7: ['smoking', 'alcohol'],
    8: ['current_location'], 9: ['profile_manager'],
})) for (const key of keys) assert.equal(state.getIncompleteStep({ ...full, [key]: undefined }), Number(step), key);
assert.equal(state.getIncompleteStep({ ...full, gender: 'male', i_usually_dress: undefined }), 10);
assert.equal(state.getIncompleteStep({ ...full, occupation: {} }), 5);
assert.equal(state.getIncompleteStep({ ...full, ethnic_group: [{}] }), 4);
assert.equal(state.getIncompleteStep({ ...full, current_location: { city: 'Berlin' } }), 8);
assert.equal(state.getIncompleteStep({ ...full, designation: undefined, following: undefined }), 10, 'optional fields stay optional');
const at5 = { ...full, education: undefined, occupation: undefined };
state.beginSession('A', at5);
assert.equal(state.sessionStartStep, 5);
const session = state.sessionId;
const { useProfileSetupField } = load('hooks/useProfileSetupField.ts', {
    react: { useCallback: fn => fn }, '@/store/profileSetupStore': { useProfileSetupStore: store },
});
let [value, change] = useProfileSetupField('mother_tongue', state.profileData.mother_tongue);
assert.equal(value, 'german', 'restore server value');
change('french');
assert.equal(useProfileSetupField('mother_tongue', 'german')[0], 'french', 'retain draft after remount');
assert.equal(state.profileData.mother_tongue, 'german', 'draft is not marked saved');
change('');
assert.equal(useProfileSetupField('mother_tongue', 'german')[0], '', 'empty draft is not replaced');
state.setProfileData({ education: full.education, occupation: full.occupation });
assert.equal(state.sessionStartStep, 5, 'successful saves do not advance Back boundary');
state.beginSession('A', { ...full, smoking: undefined });
assert.equal(state.sessionStartStep, 7, 'new session sees progress saved by device B');
assert.equal(Object.keys(state.drafts).length, 0, 'discard old session drafts');
assert.notEqual(state.sessionId, session, 'late saves from previous session can be rejected');
state.beginSession('B', {});
assert.equal(Object.keys(state.profileData).length, 0, 'account switch clears profile');
assert.equal(state.sessionStartStep, 2);
change('late-old-account-value');
assert.equal(Object.keys(state.drafts).length, 0, 'late field callbacks cannot modify another account');

// Exercise the actual layout with a small effect/state harness.
let slots = [], effects = [], cursor = 0, pendingEffects = [];
const react = {
    useState(initial) {
        const i = cursor++;
        if (!(i in slots)) slots[i] = typeof initial === 'function' ? initial() : initial;
        return [slots[i], value => { slots[i] = typeof value === 'function' ? value(slots[i]) : value; }];
    },
    useEffect(fn, deps) {
        const i = cursor++;
        if (!effects[i] || deps.some((value, j) => value !== effects[i].deps[j])) {
            pendingEffects.push(() => { effects[i]?.cleanup?.(); effects[i] = { deps, cleanup: fn() }; });
        }
    },
};
let auth = { isAuthenticated: true, user: { _id: 'A', profile: {} }, setUser(user) { auth.user = user; } };
const authStore = selector => selector ? selector(auth) : auth; authStore.getState = () => auth;
let step = 2, backHandler, backCount = 0;
const requests = [];
const Stack = 'Stack';
const jsx = (type, props) => ({ type, props });
const { default: Layout } = load('app/(profile-setup)/_layout.tsx', {
    react, 'react/jsx-runtime': { jsx, jsxs: jsx },
    'react-native': { View: 'View', BackHandler: { addEventListener: (_, fn) => {
        backHandler = fn; return { remove() { if (backHandler === fn) backHandler = undefined; } };
    } } },
    'expo-router': { Redirect: 'Redirect', Stack, router: { canGoBack: () => true, back: () => backCount++ }, useSegments: () => ['(profile-setup)', `step${step}`] },
    'react-i18next': { useTranslation: () => ({ t: key => key }) },
    '@/hooks/useTheme': { useTheme: () => ({ isDark: false }) },
    '@/hooks/useLanguage': { useLanguage: () => ({ isRTL: false }) },
    '@/store/authStore': { useAuthStore: authStore },
    '@/store/profileSetupStore': { useProfileSetupStore: store },
    '@/lib/authService': { authService: { me: () => new Promise(resolve => requests.push(resolve)) } },
    '@/components/app/AppLoadingScreen': { AppLoadingScreen: 'Loading' },
    '@/components/ui/Text': { Text: 'Text' }, '@/components/ui/GradientButton': { GradientButton: 'Button' },
});
function render() { cursor = 0; pendingEffects = []; const tree = Layout(); pendingEffects.forEach(fn => fn()); return tree; }
const flush = () => new Promise(resolve => setImmediate(resolve));
(async () => {
    assert.equal(render().type, 'Loading');
    requests[0]({ success: false }); await flush();
    let tree = render(); assert.equal(tree.type, 'View', 'failed fresh request shows retry, not stale form');
    tree.props.children[1].props.onPress(); render();
    requests[1]({ success: true, user: { _id: 'A', profile: at5 } }); await flush();
    tree = render(); assert.equal(tree.props.href, '/(profile-setup)/step5');
    step = 5; render(); tree = render();
    assert.equal(tree.type, 'Stack');
    assert.equal(tree.props.children[4].props.options.gestureEnabled, false, 'no swipe below session boundary');
    assert.equal(backHandler(), true); assert.equal(backCount, 0, 'hardware Back blocked at boundary');
    step = 6; render(); backHandler(); assert.equal(backCount, 1, 'hardware Back works above boundary');
    state.setSaving(true); tree = render(); backHandler();
    assert.equal(backCount, 1, 'Back cannot race an in-flight save');
    assert.equal(tree.props.children[5].props.options.gestureEnabled, false);
    state.setSaving(false);
    step = 4; assert.equal(render().props.href, '/(profile-setup)/step5', 'old route cannot bypass boundary');
    effects.forEach(effect => effect?.cleanup?.());
    assert.equal(state.sessionOwner, null, 'leaving setup clears private drafts');
    // A fresh account can create Step 1; a completed profile goes straight to the app.
    for (const [profile, target] of [[{}, 1], [{ ...full, newProfile: false }, 0]]) {
        slots = []; effects = []; step = 1;
        auth.user = { _id: 'A', profile: {} };
        render(); requests.at(-1)({ success: true, user: { _id: 'A', profile } }); await flush();
        tree = render();
        assert.equal(target === 0 ? tree.props.href : tree.type, target === 0 ? '/search' : 'Stack');
        effects.forEach(effect => effect?.cleanup?.());
    }
    // Exercise the actual final-step save, including failure and duplicate taps.
    slots = []; cursor = 0;
    state.beginSession('A', full);
    auth.user = { _id: 'A', profile: full };
    auth.refreshUser = async () => { throw new Error('offline refresh'); };
    const writes = [], destinations = [], introductionPrompts = [];
    const { default: Step10 } = load('app/(profile-setup)/step10.tsx', {
        react: { ...react, useCallback: fn => fn }, 'react/jsx-runtime': { jsx, jsxs: jsx },
        'react-native': { ScrollView: 'ScrollView', View: 'View', StyleSheet: { create: value => value } },
        'react-native-safe-area-context': { SafeAreaView: 'SafeAreaView' },
        'expo-router': { router: { replace: value => destinations.push(value) } },
        'react-i18next': { useTranslation: () => ({ t: key => key }) },
        '@/components/ui/GradientButton': { GradientButton: 'Button' },
        '@/components/ui/ProgressBar': { ProgressBar: 'Progress' },
        '@/components/ui/ProfileSetupHeader': { ProfileSetupHeader: 'Header' },
        '@/components/profile/EditProfileMediaEditor': { ProfileMediaEditor: 'Editor' },
        '@/constants/uiTokens': { ProfileSetupTokens: {} }, '@/hooks/useResponsive': { scale: value => value },
        '@/hooks/useToast': { toast: { show() {} } },
        '@/lib/profileService': { profileService: { updateProfile: payload => new Promise(resolve => writes.push({ payload, resolve })) } },
        '@/store/authStore': { useAuthStore: authStore }, '@/store/profileSetupStore': { useProfileSetupStore: store },
        '@/store/profileIntroductionPromptStore': { useProfileIntroductionPromptStore: { getState: () => ({ show: owner => introductionPrompts.push(owner) }) } },
    });
    const nodes = node => Array.isArray(node) ? node.flatMap(nodes) : node && typeof node === 'object' ? [node, ...nodes(node.props?.children)] : [];
    const renderFinish = () => { cursor = 0; return nodes(Step10()); };
    let finishNodes = renderFinish();
    await finishNodes.find(node => node.type === 'Button').props.onPress();
    assert.equal(writes.length, 0, 'photo is still required');
    finishNodes.find(node => node.type === 'Editor').props.onGalleryChange({ gallery: [{ id: 'photo' }], privacy: 'public' });
    finishNodes = renderFinish();
    let saving = finishNodes.find(node => node.type === 'Button').props.onPress();
    assert.equal(state.saving, true);
    await finishNodes.find(node => node.type === 'Button').props.onPress();
    assert.equal(writes.length, 1, 'duplicate Finish ignored');
    writes[0].resolve({ success: false }); await saving;
    assert.equal(state.saving, false);
    assert.equal(destinations.length, 0, 'failed completion stays on screen');
    assert.equal(introductionPrompts.length, 0, 'failed completion never offers introduction');
    saving = renderFinish().find(node => node.type === 'Button').props.onPress();
    writes[1].resolve({ success: true }); await saving;
    assert.equal(destinations[0], '/search');
    assert.deepEqual(introductionPrompts, ['A'], 'successful completion offers introduction once for the right account');
    assert.equal(auth.user.profile.newProfile, false, 'successful completion survives failed refresh');
    assert.equal(state.sessionOwner, null);
    console.log('PASS: required fields, drafts, restored IDs, session boundaries, device handoff, retry, gestures, hardware Back, account cleanup');
})().catch(error => { console.error(error); process.exitCode = 1; });
