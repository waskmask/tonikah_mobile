const fs = require('node:fs');
const path = require('node:path');
const babel = require('@babel/core');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const file = path.join(__dirname, '../app/conversation/[id].tsx');
const source = fs.readFileSync(file, 'utf8');
const start = source.indexOf('    const bubbleGesture = useMemo');
const end = source.indexOf('\n\n    if (message.type', start);
assert.ok(start >= 0 && end > start);
const code = babel.transformSync(source.slice(start, end), {
    filename: file, configFile: false, babelrc: false,
    plugins: ['react-native-worklets/plugin'],
}).code;
for (const os of ['ios', 'android']) for (const direction of ['ltr', 'rtl']) {
    const callbacks = {};
    const gesture = {};
    for (const name of ['enabled', 'activeOffsetX', 'failOffsetY', 'onUpdate', 'onEnd', 'onFinalize', 'onTouchesDown']) {
        gesture[name] = value => { callbacks[name] = value; return gesture; };
    }
    let replies = 0;
    const context = {
        global: { Error }, Gesture: { Pan: () => gesture }, useMemo: fn => fn(),
        Platform: { OS: os }, hasVoice: false, message: { id: 'test' },
        onSwipeReply: () => replies++, replyThreshold: 56, swipeLimit: 72,
        swipeX: { value: 0 }, uiDirection: direction, windowWidth: 400,
        runOnJS: fn => fn, withSpring: value => value,
    };
    vm.runInNewContext(code, context);
    for (const name of ['onUpdate', 'onEnd', 'onFinalize', ...(os === 'ios' ? ['onTouchesDown'] : [])]) {
        assert.equal(typeof callbacks[name].__workletHash, 'number', `${os}: ${name}`);
    }
    if (os === 'ios') {
        let failed = 0;
        const manager = { fail: () => failed++ };
        callbacks.onTouchesDown({ changedTouches: [{ absoluteX: direction === 'rtl' ? 390 : 10 }] }, manager);
        assert.equal(failed, 1);
        callbacks.onTouchesDown({ changedTouches: [{ absoluteX: 200 }] }, manager);
        callbacks.onTouchesDown({ changedTouches: [] }, manager);
        assert.equal(failed, 1);
    } else {
        assert.equal(callbacks.onTouchesDown, undefined);
    }
    callbacks.onUpdate({ translationX: 60 });
    assert.equal(context.swipeX.value, 60);
    callbacks.onEnd({ translationX: 30 });
    assert.equal(replies, 0);
    callbacks.onEnd({ translationX: 60 });
    assert.equal(replies, 1);
    callbacks.onFinalize();
    assert.equal(context.swipeX.value, 0);
}
console.log('PASS: compiled worklets, edge exclusion, reply threshold and reset on iOS/Android in LTR/RTL.');
