const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const vm = require('node:vm');
function load(file, dependencies) {
    const module = { exports: {} };
    const source = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
    const code = ts.transpileModule(source, { compilerOptions: {
        module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020,
    } }).outputText;
    vm.runInNewContext(code, { module, exports: module.exports, require: name => {
        assert.ok(name in dependencies, name);
        return dependencies[name];
    } });
    return module.exports;
}
let store;
load('store/profileSetupStore.ts', { zustand: { create: initialize => {
    const set = patch => Object.assign(store, typeof patch === 'function' ? patch(store) : patch);
    store = initialize(set, () => store);
    return { getState: () => store };
} } });
const fullProfile = { newProfile: false, profileName: 'Test', mother_tongue: {}, marital_status: {}, height: {},
    education: { value_id: 'e' }, occupation: { value_id: 'o' }, sect: {}, smoking: {},
    current_location: { city: 'Berlin' }, profile_manager: 'self' };
assert.equal(store.getIncompleteStep(fullProfile), 0, 'designation stays optional');
assert.equal(store.getIncompleteStep({ ...fullProfile, occupation: null }), 5);
assert.equal(store.getIncompleteStep({ ...fullProfile, education: null }), 5);
assert.equal(store.getIncompleteStep({ ...fullProfile, sect: null }), 6);
assert.equal(store.getIncompleteStep({ ...fullProfile, height: null }), 4);

const calls = [];
function mount(field) {
    const states = [], refs = [];
    let si = 0, ri = 0, effect, cleanup;
    const { useProfileSetupMasterdata } = load('hooks/useProfileSetupMasterdata.ts', {
        react: {
            useState(initial) {
                const i = si++;
                if (!(i in states)) states[i] = typeof initial === 'function' ? initial() : initial;
                return [states[i], value => { states[i] = value; }];
            },
            useRef(initial) { const i = ri++; return refs[i] ||= { current: initial }; },
            useCallback: fn => fn,
            useEffect: fn => { effect = fn; },
        },
        '@/store/profileSetupStore': { useProfileSetupStore: { getState: () => store } },
        '@/lib/profileService': { profileService: { fetchMasterdata: key => new Promise((resolve, reject) => {
            calls.push({ key, resolve, reject });
        }) } },
    });
    const render = () => { si = ri = 0; return useProfileSetupMasterdata(field); };
    render(); cleanup = effect();
    return { render, unmount: () => cleanup(), replay: () => { cleanup(); cleanup = effect(); } };
}
const flush = () => new Promise(resolve => setImmediate(resolve));
(async () => {
    store.setMasterdata({ education: [{ _id: 'e', name: 'education' }] });
    const education = mount('education');
    const occupation = mount('occupation');
    const designation = mount('designation');
    assert.deepEqual(calls.map(c => c.key), ['occupation', 'designation'], 'partial cache fetches each missing list');
    assert.equal(education.render().loading, false);
    assert.equal(occupation.render().loading, true);
    calls[0].resolve({ success: true, data: [{ _id: 'original-id', label: 'occupation_label' }] });
    calls[1].resolve({ success: false, data: [] });
    await flush();
    assert.equal(store.masterdata.occupation[0]._id, 'original-id', 'IDs remain unchanged');
    assert.equal(designation.render().error, true);
    assert.equal(occupation.render().error, false, 'one failure does not discard another success');
    designation.render().onRetry(); designation.render().onRetry();
    assert.equal(calls.length, 3, 'duplicate retry is ignored');
    calls[2].reject(new Error('offline')); await flush();
    assert.equal(designation.render().error, true);
    designation.render().onRetry();
    calls[3].resolve({ success: true, data: [] }); await flush();
    assert.equal(designation.render().error, true, 'empty list remains retryable');
    designation.render().onRetry();
    calls[4].resolve({ success: true, data: [{ _id: 'd', label: 'job' }] }); await flush();
    assert.equal(designation.render().error, false);
    assert.equal(designation.render().loading, false);
    assert.equal(store.masterdata.designation[0]._id, 'd');
    store.reset();
    const abandoned = mount('occupation');
    abandoned.unmount();
    calls[5].resolve({ success: true, data: [{ _id: 'late' }] }); await flush();
    assert.equal(store.masterdata.occupation, undefined, 'late response cannot restore reset cache');
    const replayed = mount('education');
    replayed.replay();
    calls[6].resolve({ success: true, data: [{ _id: 'old' }] });
    calls[7].resolve({ success: true, data: [{ _id: 'new' }] }); await flush();
    assert.equal(store.masterdata.education[0]._id, 'new', 'effect replay accepts only current request');
    const step5 = fs.readFileSync(path.join(__dirname, '../app/(profile-setup)/step5.tsx'), 'utf8');
    for (const field of ['education', 'occupation', 'designation']) {
        assert.ok(step5.includes(`<SingleSelectSheet {...${field}Request}`), `${field} picker exposes retry/loading/error`);
    }
    store.reset();
    store.setMasterdata({ height: [{ _id: 'height-id', label: '170_cm' }] });
    const start = calls.length;
    const height = mount('height');
    const complexion = mount('complexion');
    const ethnic = mount('ethnic_group');
    assert.deepEqual(calls.slice(start).map(c => c.key), ['complexion', 'ethnic_group']);
    assert.equal(height.render().loading, false, 'cached height does not block missing lists');
    calls[start].resolve({ success: true, data: [{ _id: 'complexion-id', label: 'fair' }] });
    calls[start + 1].resolve({ success: false }); await flush();
    assert.equal(complexion.render().error, false);
    assert.equal(ethnic.render().error, true);
    ethnic.render().onRetry();
    calls[start + 2].resolve({ success: true, data: [{ _id: 'ethnic-id', label: 'arab' }] }); await flush();
    assert.equal(ethnic.render().error, false);
    assert.equal(store.masterdata.height[0]._id, 'height-id');
    assert.equal(store.masterdata.complexion[0]._id, 'complexion-id');
    assert.equal(store.masterdata.ethnic_group[0]._id, 'ethnic-id');
    const step4 = fs.readFileSync(path.join(__dirname, '../app/(profile-setup)/step4.tsx'), 'utf8');
    for (const field of ['height', 'complexion', 'ethnic']) {
        assert.ok(step4.includes(`{...${field}Request}`), `${field} picker exposes request state`);
    }
    assert.ok(step4.includes('maxSelections={2}'), 'ethnicity selection limit stays unchanged');
    assert.ok(step4.includes('drawerAnimation="slide"'), 'ethnicity slide stays unchanged');
    store.reset();
    store.setMasterdata({ sect: [{ _id: 'sect-id', label: 'sunni' }] });
    const religiousStart = calls.length;
    mount('sect');
    const maslak = mount('maslak');
    const following = mount('following');
    assert.deepEqual(calls.slice(religiousStart).map(c => c.key), ['maslak', 'following']);
    calls[religiousStart].resolve({ success: false });
    calls[religiousStart + 1].resolve({ success: true, data: [{ _id: 'following-id' }] }); await flush();
    assert.equal(maslak.render().error, true);
    assert.equal(following.render().error, false);
    maslak.render().onRetry();
    calls[religiousStart + 2].resolve({ success: true, data: [{ _id: 'maslak-id' }] }); await flush();
    assert.equal(maslak.render().error, false);
    assert.equal(store.masterdata.following[0]._id, 'following-id');
    console.log('PASS: Steps 4/5/6 loading, failure/retry, partial cache, lifecycle, IDs, and resume checks');
})().catch(error => { console.error(error); process.exitCode = 1; });
