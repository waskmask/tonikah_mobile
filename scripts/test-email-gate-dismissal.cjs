const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const { test } = require('node:test');
const source = fs.readFileSync(path.join(__dirname, '../hooks/useModalDismissAction.ts'), 'utf8');
const compiled = ts.transpileModule(source, {compilerOptions: {module: ts.ModuleKind.CommonJS}}).outputText;
function mount(platform) {
  const slots = []; let cursor = 0; let effects = []; const frames = new Map(); let frameId = 0;
  const same = (a,b) => a && b && a.length === b.length && a.every((v,i)=>Object.is(v,b[i]));
  const react = {
    useState(initial) {const i=cursor++; if(!slots[i])slots[i]={value:initial}; return [slots[i].value,v=>slots[i].value=v];},
    useRef(initial) {const i=cursor++; if(!slots[i])slots[i]={current:initial};return slots[i];},
    useCallback(fn,deps) {const i=cursor++;if(!slots[i]||!same(slots[i].deps,deps))slots[i]={fn,deps};return slots[i].fn;},
    useEffect(fn,deps) {const i=cursor++;if(!slots[i]||!same(slots[i].deps,deps)){const old=slots[i];slots[i]={deps};effects.push(()=>{old?.cleanup?.();slots[i].cleanup=fn();});}}
  };
  const exports = {};
  vm.runInNewContext(compiled,{exports,require:n=>n==='react'?react:{Platform:{OS:platform}},requestAnimationFrame:fn=>{frames.set(++frameId,fn);return frameId;},cancelAnimationFrame:id=>frames.delete(id)});
  function render(){cursor=0;const result=exports.useModalDismissAction();const pending=effects;effects=[];pending.forEach(f=>f());return result;}
  return {render,flush(){const pending=[...frames.values()];frames.clear();pending.forEach(f=>f());},unmount(){slots.forEach(s=>s.cleanup?.());}};
}
for(const platform of ['ios','android']) {
 test(`${platform}: waits for dismissal and executes only once`,()=>{
  const app=mount(platform);let count=0;let hook=app.render();
  hook.dismissThen(()=>count++);hook.dismissThen(()=>count+=10);
  hook=app.render();assert.equal(hook.closing,true);assert.equal(count,0);
  if(platform==='ios'){app.flush();assert.equal(count,0);hook.onDismiss();}else app.flush();
  hook.onDismiss();assert.equal(count,1);assert.equal(app.render().closing,false);
 });
 test(`${platform}: unmount cancels pending navigation`,()=>{
  const app=mount(platform);let count=0;let hook=app.render();hook.dismissThen(()=>count++);hook=app.render();app.unmount();app.flush();hook.onDismiss();assert.equal(count,0);
 });
}
test('iOS nested viewer closes before profile, then navigates',()=>{
 const viewer=mount('ios'),profile=mount('ios');const order=[];const parent=profile.render();let child=viewer.render();
 child.dismissThen(()=>{order.push('viewer dismissed');parent.dismissThen(()=>order.push('navigate'));});
 child=viewer.render();child.onDismiss();assert.deepEqual(order,['viewer dismissed']);
 const closedParent=profile.render();assert.equal(closedParent.closing,true);closedParent.onDismiss();assert.deepEqual(order,['viewer dismissed','navigate']);
});
test('custom Change email action does not also execute Close navigation',()=>{
 const modal=fs.readFileSync(path.join(__dirname,'../components/app/EmailVerificationModal.tsx'),'utf8');
 const body=modal.match(/const changeEmail = \(\) => \{([\s\S]*?)\n    \};/)[1];
 const js=ts.transpileModule(body,{compilerOptions:{target:ts.ScriptTarget.ES2020}}).outputText;
 let pending;const calls=[];
 const run=new Function('embedded','onChangeEmail','dismissal','onDismiss','router',js);
 run(false,()=>calls.push('replace'),{dismissThen:fn=>pending=fn},()=>calls.push('back'),{push:()=>calls.push('push')});
 assert.deepEqual(calls,[]);pending();assert.deepEqual(calls,['replace']);
 calls.length=0;
 run(false,undefined,{dismissThen:fn=>pending=fn},()=>calls.push('hide'),{push:()=>calls.push('push')});
 pending();assert.deepEqual(calls,['hide','push']);
});
