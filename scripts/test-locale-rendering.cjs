const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const i18n = require('i18next').createInstance();
const root = path.resolve(__dirname, '..');
function load(file, dependencies = {}) {
  const module = { exports: {} };
  const source = fs.readFileSync(path.join(root, file), 'utf8');
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  vm.runInNewContext(code, { module, exports: module.exports, require(name) {
    assert.ok(name in dependencies, `Unexpected dependency ${name}`);
    return dependencies[name];
  } });
  return module.exports;
}
(async () => {
  const languages = ['en', 'ar', 'de', 'es', 'fr', 'id', 'it', 'pl', 'pt', 'ru', 'tr'];
  const resources = Object.fromEntries(languages.map(lang => [lang, Object.fromEntries(['common', 'countries', 'chat'].map(ns => [ns, JSON.parse(fs.readFileSync(path.join(root, 'locales', lang, `${ns}.json`), 'utf8'))]))]));
  await i18n.init({ resources, lng: 'en', fallbackLng: 'en', defaultNS: 'common', interpolation: { escapeValue: false } });
  const { formatProfileOptionLabel } = load('lib/profileOptionLabels.ts');
  const display = load('lib/profileDisplay.ts', {
    '@/lib/i18n': { __esModule: true, default: i18n },
    '@/lib/profileValidation': { decodeHtmlEntities: value => value },
    './nationalityLabels': {}, './designationLabels': {},
  });
  for (const lang of languages) {
    await i18n.changeLanguage(lang);
    const common = resources[lang].common;
    const duration = display.t('email_verification_time_limit', '7 days');
    assert.equal(duration, common.email_verification_time_limit);
    const notice = display.t('email_not_verified_desc', '', { time: duration });
    assert.ok(notice.includes(duration), `${lang}: duration inserted`);
    assert.ok(!/[{}]/.test(notice), `${lang}: no unresolved duration`);
    if (lang !== 'en') assert.ok(!notice.includes('7 days'), `${lang}: no English duration`);
    for (const number of [1, 2]) {
      const label = display.t('media_guidelines_sample_alt', '', { number });
      assert.ok(label.includes(String(number)), `${lang}: sample number`);
      assert.ok(!/[{}]/.test(label), `${lang}: no unresolved sample number`);
    }
    for (const key of ['message_queued', 'queued', 'offline_queue_full', 'offline_new_conversation', 'offline_message_expired']) {
      assert.ok(resources[lang].chat[key]?.trim(), `${lang}: ${key} exists without fallback`);
    }
    if (lang !== 'en') {
      const label = 'native label with lowercase words';
      assert.equal(formatProfileOptionLabel(label, `${lang}-XX`), label);
      for (const [key, value] of Object.entries(resources[lang].countries)) {
        if (/^c_[a-z]{2}$/.test(key)) assert.equal(display.translateCountry(key.slice(2)), value.replace(/_/g, ' ').trim(), `${lang}:${key} casing`);
      }
    }
  }
  assert.equal(formatProfileOptionLabel('professeur de lyc\u00e9e', 'fr'), 'professeur de lyc\u00e9e');
  assert.equal(formatProfileOptionLabel('istanbul', 'tr'), 'istanbul');
  assert.equal(formatProfileOptionLabel('software_engineer', 'en-US'), 'Software Engineer');
  assert.equal(formatProfileOptionLabel('AI/ML Engineer', 'en'), 'AI/ML Engineer');
  assert.equal(resources.de.common.email_verification_time_limit, '7 Tagen');
  assert.equal(resources.tr.common.some_college, 'Tamamlanmam\u0131\u015f \u00fcniversite e\u011fitimi');
  assert.equal(resources.ru.common.doctorate, '\u0423\u0447\u0451\u043d\u0430\u044f \u0441\u0442\u0435\u043f\u0435\u043d\u044c (\u043a\u0430\u043d\u0434\u0438\u0434\u0430\u0442 / \u0434\u043e\u043a\u0442\u043e\u0440 \u043d\u0430\u0443\u043a)');
  console.log('Locale rendering passed: all 11 languages, country casing, offline chat keys, interpolation and retained meanings.');
})().catch(error => { console.error(error); process.exitCode = 1; });
