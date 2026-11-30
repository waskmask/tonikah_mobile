const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname,'../app/(profile-setup)/step8.tsx'),'utf8');
const code = ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.ReactJSX}}).outputText;
const jsx=(type,props)=>({type,props});
const nodes=n=>Array.isArray(n)?n.flatMap(nodes):n&&typeof n==='object'?[n,...nodes(n.props?.children)]:[];
const flush=()=>new Promise(r=>setImmediate(r));
const deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return{promise,resolve};};
const details={place_id:'berlin-id',city:'Berlin',state:'Berlin',countryCode:'DE',country:'Germany',lat:52.5,lng:13.4};
function setup(config={}) {
 let cursor=0,slots=[],focusEffect,cleanup,tree;
 const listeners=new Set();
 const appState={currentState:"active",addEventListener:(_,fn)=>{listeners.add(fn);return{remove:()=>listeners.delete(fn)};}};
 const emitAppState=value=>{appState.currentState=value;listeners.forEach(fn=>fn(value));};
 const calls={permission:0,prompt:0,gps:0,reverse:0,settings:0,servicesPrompt:0};
 const drafts={}; const state={sessionId:1,profileData:config.profile||{},setProfileData(){}};
 const store=()=>state;store.getState=()=>state;
 const permission=config.permission||{status:'granted',canAskAgain:true};
 const react={useState(initial){const i=cursor++;if(!(i in slots))slots[i]=typeof initial==='function'?initial():initial;return[slots[i],v=>slots[i]=typeof v==='function'?v(slots[i]):v];},
 useRef(initial){const i=cursor++;return slots[i]||=( {current:initial});},useMemo:fn=>fn(),useCallback:fn=>fn};
 const deps={react,'react/jsx-runtime':{jsx,jsxs:jsx},
 'react-native':{ActivityIndicator:'Spinner',AppState:appState,Linking:{openSettings:async()=>{calls.settings++;if(config.openSettings)await config.openSettings();}},Platform:{OS:config.platform||'android'},Pressable:'Pressable',StyleSheet:{create:v=>v},View:'View'},
 'react-native-keyboard-controller':{KeyboardAwareScrollView:'Scroll'},'react-native-safe-area-context':{SafeAreaView:'Safe'},
 'expo-location':{PermissionStatus:{GRANTED:'granted',DENIED:'denied',UNDETERMINED:'undetermined'},Accuracy:{Balanced:3},
 getForegroundPermissionsAsync:async()=>{calls.permission++;return config.permissionRequest?config.permissionRequest():(config.permission||permission);},
 requestForegroundPermissionsAsync:async()=>{calls.prompt++;return config.promptResult||{status:'granted',canAskAgain:true};},
 hasServicesEnabledAsync:async()=>config.services!==false,
 getCurrentPositionAsync:async()=>{calls.gps++;return config.gps?config.gps():{coords:{latitude:52.5,longitude:13.4}};},
 getLastKnownPositionAsync:async()=>null,enableNetworkProviderAsync:async()=>{calls.servicesPrompt++;config.services=true;}
 },
 'expo-router':{router:{push(){}},useFocusEffect:fn=>{focusEffect=fn;}},
 'react-i18next':{useTranslation:()=>({t:(key,opt)=>opt?.defaultValue||key,i18n:{language:'de'}})},
 '@/components/ui/Text':{Text:'Text'},'@/components/ui/GradientButton':{GradientButton:'Button'},
 '@/components/ui/ProgressBar':{ProgressBar:'Progress'},'@/components/ui/ProfileSetupHeader':{ProfileSetupHeader:'Header'},
 '@/components/ui/EmptyState':{EmptyState:'Recovery'},'@/components/ui/FormField':{ErrorText:'Error'},
 '@/hooks/useTheme':{useTheme:()=>({isDark:false})},'@/hooks/useResponsive':{scale:v=>v},'@/constants/uiTokens':{ProfileSetupTokens:{}},
 '@/lib/profileService':{profileService:{fetchPlaceReverse:async(...args)=>{calls.reverse++;assert.equal(args[2],'en');return config.reverse?config.reverse():{success:true,data:details};}}},
 '@/hooks/useProfileSetupField':{useProfileSetupField:(key,initial)=>[key in drafts?drafts[key]:initial,v=>{drafts[key]=v;}]},
 '@/store/profileSetupStore':{useProfileSetupStore:store},'@/store/authStore':{useAuthStore:{}},
 '@/hooks/useToast':{toast:{show(){}}},'@/components/ui/icons/PhosphorCompat':{LocateFixed:'Icon',MapPinOff:'Icon'}
 };
 const module={exports:{}};vm.runInNewContext(code,{module,exports:module.exports,require:name=>{assert.ok(name in deps,name);return deps[name];},setTimeout,clearTimeout});
 const render=()=>{cursor=0;tree=nodes(module.exports.default());return tree;};
 render();
 return {calls,drafts,state,render,emitAppState,listeners,focus:()=>{cleanup=focusEffect();},blur:()=>cleanup(),find:type=>tree.find(n=>n.type===type),config};
}
(async()=>{
 let f=setup();f.focus();await flush();f.render();assert.equal(f.calls.reverse,1);assert.equal(f.drafts['location.city'],'Berlin');assert.equal(f.calls.prompt,0);
 f.render();await flush();assert.equal(f.calls.reverse,1,'render does not repeat auto fetch');f.blur();
 f=setup({profile:{current_location:{place_id:'saved',city:'Paris',country:'FR',geo:{coordinates:[2,48]}}}});f.focus();await flush();assert.equal(f.calls.permission,0,'valid saved location skips all permission/location calls');f.blur();
 f=setup({permission:{status:'undetermined',canAskAgain:true}});f.focus();await flush();assert.equal(f.calls.prompt,1);assert.equal(f.calls.reverse,1);f.blur();
 for(const canAskAgain of [true,false]){
 f=setup({permission:{status:'denied',canAskAgain}});f.focus();await flush();f.render();assert.equal(f.calls.prompt,0,'automatic visit never re-prompts denial');assert.equal(f.calls.gps,0);assert.ok(f.find('Recovery'));assert.equal(f.find('Recovery').props.actions.length,1);assert.equal(f.find('Recovery').props.actions[0].label,canAskAgain?'allow_location':'open_settings');f.blur();
 }
 f=setup({permission:{status:'undetermined',canAskAgain:true},promptResult:{status:'denied',canAskAgain:false}});f.focus();await flush();f.render();assert.equal(f.calls.prompt,1);assert.equal(f.calls.gps,0);await f.find('Recovery').props.actions[0].onPress();assert.equal(f.calls.settings,1);f.blur();
 f=setup({services:false});f.focus();await flush();f.render();assert.equal(f.calls.gps,0);await f.find('Recovery').props.actions[0].onPress();assert.equal(f.calls.servicesPrompt,1);assert.equal(f.calls.reverse,1);f.blur();
 f=setup({reverse:async()=>({success:false,message:'network_error'})});f.focus();await flush();f.render();assert.ok(f.find('Recovery'));f.config.reverse=async()=>({success:true,data:details});await f.find('Recovery').props.actions[0].onPress();assert.equal(f.calls.reverse,2);assert.equal(f.drafts['location.placeId'],'berlin-id');f.blur();
 const waiting=deferred();f=setup({permissionRequest:()=>waiting.promise});f.focus();await flush();f.render();f.find('Pressable').props.onPress();f.find('Pressable').props.onPress();assert.equal(f.calls.permission,1,'rapid manual taps share pending request');f.blur();waiting.resolve({status:'granted',canAskAgain:true});await flush();assert.equal(f.calls.gps,0,'blur prevents subsequent GPS work');
 const geocode=deferred();f=setup({reverse:()=>geocode.promise});f.focus();await flush();f.blur();geocode.resolve({success:true,data:details});await flush();assert.equal(Object.keys(f.drafts).length,0,'late result cannot update draft after blur');
 const gps=deferred();f=setup({gps:()=>gps.promise});f.focus();await flush();f.blur();f.focus();await flush();assert.equal(f.calls.gps,1,'refocus waits for old native call');gps.resolve({coords:{latitude:52.5,longitude:13.4}});await flush();assert.equal(f.calls.gps,2);assert.equal(f.calls.reverse,1,'only current visit geocodes');f.blur();
 f=setup();f.focus();f.blur();f.focus();await flush();assert.equal(f.calls.permission,1,'effect replay starts only one request');f.blur();
 // Returning from Settings rechecks once, without another native prompt or settings loop.
 f=setup({permission:{status:'denied',canAskAgain:false}});f.focus();await flush();f.render();
 await f.find('Recovery').props.actions[0].onPress();
 f.emitAppState('background');f.config.permission={status:'granted',canAskAgain:true};f.emitAppState('active');await flush();
 assert.equal(f.calls.reverse,1);assert.equal(f.calls.settings,1);assert.equal(f.calls.prompt,0);
 const count=f.calls.permission;f.emitAppState('background');f.emitAppState('active');await flush();assert.equal(f.calls.permission,count,'ordinary app resume does not refetch');f.blur();assert.equal(f.listeners.size,0);
 f=setup({permission:{status:'denied',canAskAgain:false}});f.focus();await flush();f.render();await f.find('Recovery').props.actions[0].onPress();
 f.emitAppState('background');f.emitAppState('active');await flush();f.render();assert.equal(f.calls.settings,1);assert.equal(f.calls.gps,0);assert.equal(f.find('Recovery').props.actions[0].label,'open_settings');f.blur();
 // Settings may return before openSettings resolves; queue one recheck behind the request lock.
 const settings=deferred();f=setup({permission:{status:'denied',canAskAgain:false},openSettings:()=>settings.promise});f.focus();await flush();f.render();
 const opening=f.find('Recovery').props.actions[0].onPress();await flush();f.emitAppState('inactive');f.config.permission={status:'granted',canAskAgain:true};f.emitAppState('active');settings.resolve();await opening;await flush();assert.equal(f.calls.reverse,1);f.blur();
 // iOS disabled-services action opens Settings, then automatically detects on return.
 f=setup({platform:'ios',services:false});f.focus();await flush();f.render();assert.equal(f.find('Recovery').props.actions[0].label,'enable_location');await f.find('Recovery').props.actions[0].onPress();assert.equal(f.calls.settings,1);f.emitAppState('background');f.config.services=true;f.emitAppState('active');await flush();assert.equal(f.calls.reverse,1);f.blur();
 console.log('PASS: Step 8 auto entry, saved location, first permission, denied permission, single recovery action, Settings return, services, retry, duplicate taps, blur, refocus and effect replay');
})().catch(e=>{console.error(e);process.exitCode=1;});
