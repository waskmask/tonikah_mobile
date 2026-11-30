const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const effects = [];
let listener, removed = false, refreshes = 0;
const AppState = { currentState: 'background', addEventListener(event, callback) {
    assert.equal(event, 'change'); listener = callback;
    return { remove() { removed = true; } };
} };
const moduleResult = { exports: {} };
const code = ts.transpileModule(fs.readFileSync(path.join(root, 'hooks/useInboxResumeRefresh.ts'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
vm.runInNewContext(code, { module: moduleResult, exports: moduleResult.exports, require(name) {
    if (name === 'react') return { useRef: value => ({ current: value }), useEffect: fn => effects.push(fn) };
    if (name === 'react-native') return { AppState };
    throw new Error(name);
} });
moduleResult.exports.useInboxResumeRefresh(true, () => refreshes++);
const cleanup = effects[0]();
effects[1]();
assert.equal(refreshes, 0, 'no background fetch on connection');
AppState.currentState = 'active'; listener('active');
assert.equal(refreshes, 1, 'resume refreshes inbox');
listener('active');
assert.equal(refreshes, 1, 'repeated active event does not refresh');
effects[1]();
assert.equal(refreshes, 2, 'active socket connection refreshes inbox');
cleanup(); assert.ok(removed);

// Execute the actual screen scheduler with controlled timers and network requests.
const source = fs.readFileSync(path.join(root, 'app/(tabs)/(main)/(messages)/messages.tsx'), 'utf8');
const ast = ts.createSourceFile('messages.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
let callback;
function visit(node) {
    if (ts.isVariableDeclaration(node) && node.name.getText(ast) === 'refreshFromSocket') callback = node.initializer.arguments[0].getText(ast);
    ts.forEachChild(node, visit);
}
visit(ast); assert.ok(callback);
let timer = null, calls = 0, resolve;
const ref = value => ({ current: value });
const mounted = ref(true);
const schedule = vm.runInNewContext(`(${callback})`, {
    AppState, inboxMountedRef: mounted, socketRefreshTimerRef: ref(null),
    socketRefreshRunningRef: ref(false), socketRefreshQueuedRef: ref(false),
    refreshConversationListRef: ref(() => { calls++; return new Promise(done => { resolve = done; }); }),
    setTimeout(fn) { timer = fn; return 1; }, clearTimeout() { timer = null; },
});
const fire = () => { const fn = timer; timer = null; fn(); };
(async () => {
    schedule(); schedule(); fire();
    assert.equal(calls, 1, 'resume and reconnect combine before fetching');
    schedule(); fire();
    assert.equal(calls, 1, 'no concurrent duplicate fetch');
    resolve(); await new Promise(setImmediate);
    assert.ok(timer, 'event during fetch schedules catch-up');
    fire(); assert.equal(calls, 2);
    resolve(); await new Promise(setImmediate);
    AppState.currentState = 'background'; schedule(); fire();
    assert.equal(calls, 2, 'background request suppressed');
    AppState.currentState = 'active'; schedule(); mounted.current = false; fire();
    assert.equal(calls, 2, 'unmounted screen cannot start request');
    console.log('PASS: inbox resume, reconnect, duplicate coalescing, trailing catch-up, background and cleanup.');
})().catch(error => { console.error(error); process.exitCode = 1; });
