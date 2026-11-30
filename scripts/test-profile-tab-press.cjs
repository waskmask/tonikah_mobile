const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
let state, ready = true, closed = 0, nextFrame = 0;
const frames = new Map(), effects = [], destinations = [];
const navigation = { isReady: () => ready, getRootState: () => state };
const loaded = { exports: {} };
vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(root, 'hooks/useProfileTabPress.ts'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText, {
    module: loaded, exports: loaded.exports,
    requestAnimationFrame: cb => { frames.set(++nextFrame, cb); return nextFrame; },
    cancelAnimationFrame: id => frames.delete(id),
    require(name) {
        if (name === 'react') return { useCallback: fn => fn, useRef: value => ({ current: value }), useEffect: fn => effects.push(fn) };
        if (name === 'expo-router') return { router: { dismissTo: href => destinations.push(href) }, useNavigationContainerRef: () => navigation };
        if (name.endsWith('RootAppMenuDrawer')) return { useRootAppMenu: () => ({ closeMenu: () => closed++ }) };
        if (name.endsWith('authStore')) return { useAuthStore: select => select({ user: { _id: 'owner' } }) };
        throw Error(name);
    },
});
const press = loaded.exports.useProfileTabPress();
const cleanup = effects[0]();
function flush() { const callbacks = [...frames.values()]; frames.clear(); callbacks.forEach(fn => fn()); }
function profile(screen) {
    state = { routes: [{ name: '(tabs)', state: { routes: [{ name: '(main)', state: {
        routes: [{ name: '(profile)', state: { routes: [{ name: screen }] } }],
    } }] } }] };
}
for (const screen of ['language', 'settings', 'settings-account', 'partner-preference', 'blocked-users']) {
    profile(screen);
    const before = destinations.length;
    press('(profile)'); assert.equal(destinations.length, before, 'wait for native tab selection');
    flush(); assert.equal(destinations.length, before + 1);
    assert.equal(destinations.at(-1), '/(tabs)/(main)/(profile)/profile');
}
const before = destinations.length;
profile('profile'); press('(profile)'); flush();
assert.equal(destinations.length, before, 'do not remount or reset profile editor');
profile('language'); press('(profile)'); press('search'); flush();
assert.equal(destinations.length, before, 'rapid switch cancels pending profile redirect');
press('(profile)', true); flush();
assert.equal(destinations.length, before, 'respect prevented native selection');
press('(profile)'); state = { routes: [{ name: 'conversation' }] }; flush();
assert.equal(destinations.length, before, 'do not steal navigation from another screen');
profile('language'); press('(profile)'); cleanup(); flush();
assert.equal(destinations.length, before, 'cancel on unmount/account change');
ready = false; press('(profile)'); flush();
assert.equal(destinations.length, before);
assert.equal(closed, before, 'drawer only closes when returning to profile');
const layout = fs.readFileSync(path.join(root, 'app/(tabs)/(main)/_layout.tsx'), 'utf8');
assert.match(layout, /name="\(profile\)" disablePopToTop/);
console.log('PASS: Profile tab destinations, deferred selection, repeat taps, cancellation and drawer isolation.');
