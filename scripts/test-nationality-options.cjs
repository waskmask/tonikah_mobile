const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
function load(file, deps = {}, globals = {}) {
    const module = { exports: {} };
    const code = ts.transpileModule(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    }).outputText;
    vm.runInNewContext(code, { module, exports: module.exports, __DEV__: false, ...globals, require: name => {
        assert.ok(name in deps, name); return deps[name];
    } });
    return module.exports;
}
const constants = load('constants/profileOptions.ts');
const helperDeps = { '@/constants/profileOptions': constants };
const { buildNationalityOptions } = load('lib/nationalityOptions.ts', helperDeps);
for (const language of ['en','de','ar','es','fr','id','it','pl','pt','ru','tr']) {
    const labels = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'locales', language, 'nationalities.json'), 'utf8'));
    const translate = value => labels[value] || value;
    const expected = Array.from(constants.NATIONALITY_OPTIONS, value => ({ value, label: translate(value) }))
        .sort((a,b) => a.label.localeCompare(b.label, language));
    assert.equal(JSON.stringify(buildNationalityOptions(language, translate)), JSON.stringify(expected), language);
}
const fallback = load('lib/nationalityOptions.ts', helperDeps, { Intl: undefined });
assert.equal(fallback.buildNationalityOptions('de', v => v).length, constants.NATIONALITY_OPTIONS.length);

const slots = [], effects = [], frames = new Map(), idle = new Map();
let cursor = 0, id = 0, calls = 0, shouldFail = false;
const react = {
    useRef(value) { const i = cursor++; return slots[i] ||= { current: value }; },
    useState(value) { const i = cursor++; if (!(i in slots)) slots[i] = value; return [slots[i], next => { slots[i] = typeof next === 'function' ? next(slots[i]) : next; }]; },
    useCallback(fn) { cursor++; return fn; },
    useEffect(fn, deps) {
        const i = cursor++; const old = slots[i];
        if (old && deps.every((v,n) => Object.is(v,old.deps[n]))) return;
        old?.cleanup?.(); slots[i] = { deps };
        effects.push(() => { slots[i].cleanup = fn(); });
    },
};
const { useNationalityOptions } = load('hooks/useNationalityOptions.ts', {
    react,
    '@/lib/nationalityOptions': { buildNationalityOptions: lang => { calls++; if (shouldFail) throw Error('test'); return [{ value: 'afghan', label: lang }]; } },
    '@/lib/profileDisplay': { translateNationality: v => v },
    '@/lib/idleWork': { scheduleIdleWork: fn => { const key = ++id; idle.set(key, fn); return () => idle.delete(key); } },
}, {
    requestAnimationFrame: fn => { const key = ++id; frames.set(key,fn); return key; },
    cancelAnimationFrame: key => frames.delete(key),
});
function render(open,lang) { cursor=0; const result=useNationalityOptions(open,lang); while(effects.length) effects.shift()(); return result; }
function drain(queue) { const pending=[...queue.values()]; queue.clear(); pending.forEach(fn=>fn()); }
function prepare() { drain(frames); drain(frames); drain(idle); }
assert.equal(render(false,'de').options.length,0);
assert.equal(calls,0,'closed drawer performs no preparation');
assert.equal(render(true,'de').loading,true);
assert.equal(calls,0,'loader gets a render before preparation');
prepare(); const german=render(true,'de').options;
assert.equal(calls,1);
render(false,'de'); assert.equal(render(true,'de').options,german);
prepare(); assert.equal(calls,1,'reopening reuses options');
assert.equal(render(true,'ar').loading,true);
assert.equal(render(true,'ar').options.length,0,'never display old-language list');
render(false,'ar'); prepare(); assert.equal(calls,1,'closing cancels queued work');
render(true,'ar'); prepare(); assert.equal(render(true,'ar').options[0].label,'ar');
assert.equal(render(true,'de').options,german,'switching back reuses language cache');
shouldFail=true; render(true,'fr'); prepare();
const failed=render(true,'fr'); assert.equal(failed.error,true); assert.equal(failed.loading,false);
shouldFail=false; failed.retry(); render(true,'fr'); prepare(); assert.equal(render(true,'fr').error,false);
console.log('PASS: 11-locale sorting parity, unchanged values, comparator fallback, lazy preparation, cancellation, language cache and retry');
