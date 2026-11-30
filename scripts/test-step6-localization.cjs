const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const { createInstance } = require('i18next');
const root = path.join(__dirname, '..');
const inventory = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/master-data-live-inventory-2026-11-21.json'), 'utf8'));
const locales = ['en','ar','de','es','fr','id','it','pl','pt','ru','tr'];
const resources = Object.fromEntries(locales.map(lang => [lang, { common: JSON.parse(fs.readFileSync(path.join(root, `locales/${lang}/common.json`), 'utf8')) }]));
function load(file, deps) {
    const module = { exports: {} };
    const code = ts.transpileModule(fs.readFileSync(path.join(root, file), 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX },
    }).outputText;
    vm.runInNewContext(code, { module, exports: module.exports, require: name => {
        assert.ok(name in deps, name); return deps[name];
    } });
    return module.exports;
}
const jsx = (type, props) => ({ type, props });
const nodes = node => Array.isArray(node) ? node.flatMap(nodes) : node && typeof node === 'object' ? [node,...nodes(node.props?.children)] : [];
(async () => {
    const i18n = createInstance(); await i18n.init({ resources, lng:'en', defaultNS:'common', fallbackLng:'en' });
    const formatter = load('lib/profileOptionLabels.ts', {});
    for (const env of ['dev','prod']) {
        const data = Object.fromEntries(['sect','maslak','following'].map(key => [key, inventory[env][key].values]));
        const sunni = data.sect.find(item => item.label === 'sunni')._id;
        const hanafi = data.maslak.find(item => item.label === 'hanafi')._id;
        const followingId = data.following.find(item => item.label === 'ahle_hadith')._id;
        let baseline;
        for (const lang of locales) {
            const t = i18n.getFixedT(lang, 'common');
            const requested = [], writes = [], effects = [];
            const state = { sessionId:1, saving:false, setSaving() {}, setProfileData() {}, masterdata:data,
                profileData: { sect:{value_id:sunni}, maslak:{value_id:hanafi}, following:{value_id:followingId},
                    is_practising:'moderate', prayers:'most_prayers' } };
            const useStore = () => state; useStore.getState = () => state;
            const { default: Step6 } = load('app/(profile-setup)/step6.tsx', {
                react: { useState: value => [value,()=>{}], useMemo: fn=>fn(), useEffect: fn=>effects.push(fn) },
                'react/jsx-runtime': { jsx, jsxs:jsx },
                'react-native': { View:'View', StyleSheet:{create:v=>v} },
                'react-native-keyboard-controller': { KeyboardAwareScrollView:'Scroll' },
                'react-native-safe-area-context': { SafeAreaView:'Safe' },
                'expo-router': { router:{ push() {} } }, 'react-i18next': { useTranslation:()=>({t,i18n:{language:lang}}) },
                '@/components/ui/GradientButton': { GradientButton:'Button' },
                '@/components/ui/ProgressBar': { ProgressBar:'Progress' },
                '@/components/ui/ProfileSetupHeader': { ProfileSetupHeader:'Header' },
                '@/components/ui/SingleSelectSheet': { SingleSelectSheet:'Picker' },
                '@/components/ui/FormField': { SelectField:'Field', ErrorText:'Error' },
                '@/hooks/useTheme': { useTheme:()=>({isDark:false}) },
                '@/hooks/useResponsive': { scale:v=>v }, '@/constants/uiTokens':{ProfileSetupTokens:{}},
                '@/lib/profileService':{profileService:{updateProfile:async payload=>{writes.push(payload);return {success:false};}}},
                '@/hooks/useProfileSetupField':{useProfileSetupField:(_,initial)=>[initial,()=>{throw new Error('Restored selection unexpectedly cleared');}]},
                '@/hooks/useProfileSetupMasterdata':{useProfileSetupMasterdata:key=>{requested.push(key);return {loading:false,error:false,onRetry(){}};}},
                '@/store/profileSetupStore':{useProfileSetupStore:useStore},
                '@/store/authStore':{useAuthStore:{getState:()=>({refreshUser:async()=>{}})}},
                '@/hooks/useToast':{toast:{show(){}}},
                '@/components/ui/icons/PhosphorCompat':{BookOpen:'Icon',Compass:'Icon',Signpost:'Icon',MoonStar:'Icon'},
                '@/components/ui/icons/Mosque':{Mosque:'Icon'},
                '@/lib/profileOptionLabels':formatter,'@/lib/profileDisplay':{apiMessage:key=>key},
            });
            const tree=nodes(Step6()); effects.forEach(fn=>fn());
            const pickers=tree.filter(n=>n.type==='Picker');
            assert.deepEqual(requested,['sect','maslak','following']);
            const ids=JSON.stringify(pickers.slice(0,3).map(p=>p.props.options.map(o=>o.value)));
            baseline ||= ids; assert.equal(ids,baseline, `${env}/${lang}: filtering/IDs unchanged`);
            for(let i=0;i<3;i++) {
                assert.equal(typeof pickers[i].props.onRetry,'function');
                for(const option of pickers[i].props.options) assert.equal(option.label,t(option.key));
            }
            assert.equal(pickers[2].props.searchPlaceholder,t('search'));
            assert.equal(pickers[3].props.selected,'moderate');
            assert.equal(pickers[4].props.selected,'most_prayers');
            await tree.find(n=>n.type==='Button').props.onPress();
            assert.equal(JSON.stringify(writes[0]),JSON.stringify({sect:{value_id:sunni},maslak:{value_id:hanafi},is_practising:'moderate',prayers:'most_prayers',following:{value_id:followingId}}));
            for(const [key,value] of Object.entries(resources[lang].common.step_6)) {
                assert.ok(value && !value.includes('\uFFFD'),`${lang}/${key}: valid text`);
                if(lang!=='en' && ['title','subtitle'].includes(key)) assert.notEqual(value,resources.en.common.step_6[key]);
            }
        }
    }
    console.log('PASS: Step 6 actual rendering/payloads in 11 languages against saved dev/prod inventory; translated labels, raw filters, IDs, selections and retry wiring');
})().catch(error=>{console.error(error);process.exitCode=1;});
