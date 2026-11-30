const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../app/conversation/[id].tsx'), 'utf8');
const ast = ts.createSourceFile('conversation.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
function callback(name) {
    let result;
    function visit(node) {
        if (ts.isVariableDeclaration(node) && node.name.getText(ast) === name) result = node.initializer.arguments[0].getText(ast);
        ts.forEachChild(node, visit);
    }
    visit(ast); assert.ok(result, name); return result;
}
const ref = current => ({ current });
let frames = new Map(), sequence = 0, scrolls = 0, checks = 0, reads = 0;
const state = {
    latestAlignmentFrameRef: ref(null), latestAlignmentTargetRef: ref('message-2'),
    latestRenderedMessageIdRef: ref('message-2'), activeReadIdRef: ref('chat-A'),
    screenFocusedRef: ref(true), AppState: { currentState: 'active' },
    scrollToBottom: () => scrolls++, listRef: ref({ recordInteraction: () => checks++ }),
    requestAnimationFrame(fn) { frames.set(++sequence, fn); return sequence; },
    cancelAnimationFrame(id) { frames.delete(id); },
};
const align = vm.runInNewContext(`(${callback('alignLatestAfterLayout')})`, state);
const frame = () => { const batch = [...frames.values()]; frames.clear(); batch.forEach(fn => fn()); };
const settle = () => { frame(); frame(); };
align(); assert.equal(scrolls, 0); frame(); assert.equal(scrolls, 0); frame();
assert.equal(scrolls, 1); assert.equal(checks, 1);
align(); align(); settle(); assert.equal(scrolls, 2, 'layout bursts coalesce');
align(); settle(); assert.equal(scrolls, 3, 'later native layout can correct initial alignment');
align(); state.latestAlignmentTargetRef.current = null; settle();
assert.equal(scrolls, 3, 'drag/reply jump cancels queued alignment');
state.latestAlignmentTargetRef.current = 'message-2'; align(); state.activeReadIdRef.current = 'chat-B'; settle();
assert.equal(scrolls, 3, 'old conversation cannot scroll a new one');
align(); state.AppState.currentState = 'background'; settle(); assert.equal(scrolls, 3);
state.AppState.currentState = 'active'; state.screenFocusedRef.current = false; align(); settle(); assert.equal(scrolls, 3);
state.screenFocusedRef.current = true; state.latestRenderedMessageIdRef.current = 'message-3'; align(); settle(); assert.equal(scrolls, 3);

const visibility = {
    ...state, latestIncomingIdRef: ref('message-2'), freshMessagesLoadedRef: ref(true),
    pendingSeenRef: ref(true), viewableMessageIdsRef: ref(new Set()), markConversationSeen: () => reads++,
};
const tryRead = vm.runInNewContext(`(${callback('tryMarkVisibleUnread')})`, visibility);
tryRead(); assert.equal(reads, 0, 'scroll command alone never marks read');
visibility.viewableMessageIdsRef.current.add('message-2'); tryRead(); assert.equal(reads, 1);
visibility.AppState.currentState = 'background'; tryRead(); assert.equal(reads, 1);
console.log('PASS: deferred layout, repeat correction, cancellation, conversation switch, background, and actual visibility read gate.');
