const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const { test } = require('node:test');

// Exercise the actual focus effect with React Navigation's dependency semantics.
const source = fs.readFileSync(require('node:path').join(__dirname,
    '../components/profile/ProfileEditor.tsx'), 'utf8');
const end = source.indexOf('  const refreshBlocked =');
const start = source.lastIndexOf('  useFocusEffect(', end);
assert.ok(start > 0 && end > start);
const effect = ts.transpileModule(source.slice(start, end), {
    compilerOptions: { target: ts.ScriptTarget.ES2020 },
}).outputText;

function harness(embedded) {
    let previousDeps;
    let memo;
    let running;
    let loads = 0;
    let completions = 0;
    let revalidations = 0;
    const context = {
        active: true, embedded,
        cachedProfile: { name: 'Initial' }, cachedGallery: [],
        initialCompletionInputRef: { current: { profile: { name: 'Initial' }, gallery: [] } },
        initialLoadStartedRef: { current: false },
        masterdataFocusStartedRef: { current: false },
        hasCachedProfileRef: { current: true },
        loadProfile: () => { loads++; },
        loadCompletion: () => { completions++; },
        revalidateMasterdata: () => { revalidations++; },
        useCallback: (callback, deps) => {
            if (!previousDeps || deps.some((dep, i) => dep !== previousDeps[i])) {
                previousDeps = deps;
                memo = callback;
            }
            return memo;
        },
        useFocusEffect: callback => {
            if (callback !== running) { running = callback; callback(); }
        },
    };
    return {
        context,
        render: () => vm.runInNewContext(effect, context),
        refocus: () => { running = undefined; },
        counts: () => ({ loads, completions, revalidations }),
    };
}

test('profile/cache responses do not restart a focused editor request', () => {
    const h = harness(false);
    h.render();
    for (let i = 0; i < 20; i++) {
        h.context.cachedProfile = { name: 'Fresh response', revision: i };
        h.context.cachedGallery = [{ uuid: String(i) }];
        h.render();
    }
    assert.deepEqual(h.counts(), { loads: 0, completions: 1, revalidations: 0 });
    h.refocus(); h.render();
    assert.deepEqual(h.counts(), { loads: 0, completions: 1, revalidations: 0 });
});

test('embedded editor initializes completion once and inactive editor does not load', () => {
    const h = harness(true);
    h.render(); h.refocus(); h.render();
    assert.deepEqual(h.counts(), { loads: 0, completions: 1, revalidations: 0 });
    const inactive = harness(false);
    inactive.context.active = false;
    inactive.render();
    assert.equal(inactive.counts().loads, 0);
    inactive.context.active = true;
    inactive.render();
    assert.equal(inactive.counts().completions, 1);
});
