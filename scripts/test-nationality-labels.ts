import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createInstance } from 'i18next';
import { NATIONALITY_OPTIONS } from '../constants/profileOptions';
import { resolveNationalityLabel } from '../lib/nationalityLabels';

async function main() {
    const languages = ['en', 'ar', 'de', 'es', 'fr', 'id', 'it', 'pl', 'pt', 'ru', 'tr'];
    for (const language of languages) {
        const read = (namespace: string) => JSON.parse(readFileSync(
            new URL(`../locales/${language}/${namespace}.json`, import.meta.url), 'utf8',
        )) as Record<string, string>;
        const nationalities = read('nationalities');
        const countries = read('countries');
        assert.equal(Object.keys(nationalities).filter((key) => key.startsWith('c_')).length, 0);
        assert.equal(Object.keys(countries).filter((key) => key.startsWith('c_')).length, 245);
        const i18n = createInstance();
        await i18n.init({ lng: language, fallbackLng: false, resources: { [language]: { nationalities, countries } } });
        const lookup = (ns: string) => (key: string) => i18n.exists(key, { ns }) ? String(i18n.t(key, { ns })) : undefined;
        const render = (value: unknown) => resolveNationalityLabel(value, lookup('nationalities'), language, lookup('countries'));
        for (const key of NATIONALITY_OPTIONS) {
            assert.ok(nationalities[key], `${language}: missing ${key}`);
            const first = Array.from(nationalities[key].trim());
            const expected = first[0].toLocaleUpperCase(language) + first.slice(1).join('');
            assert.equal(render(key), expected, `${language}:${key}`);
            const record = Object.freeze({ value: key, label: 'Previously translated label' });
            assert.equal(render(record), expected, 'canonical value must win over translated label');
            assert.equal(record.value, key);
        }
        for (const legacy of ['TR', 'tr', 'c_tr', 'Turkey', 'turkey']) {
            assert.equal(render(legacy), render('turkish'), `${language}: legacy ${legacy}`);
        }
        assert.equal(render('Afghanistan'), render('afghan'));
        assert.equal(render('I-Kiribati'), render('i-kiribati'));
        assert.equal(render(null), '');
        assert.equal(render({ value_id: '507f1f77bcf86cd799439011' }), '');
        assert.equal(render('custom_nationality'), 'Custom nationality');
        assert.equal(render({ label: 'Already localized text' }), 'Already localized text');
        // Missing nationality translation: keep a legacy ISO code readable via countries.
        assert.equal(resolveNationalityLabel('c_tr', () => undefined, language, lookup('countries')),
            countries.c_tr[0].toLocaleUpperCase(language) + countries.c_tr.slice(1));
        if (language === 'de') {
            assert.equal(render('afghan'), 'Afghanisch');
            assert.equal(render('myanmar'), 'Myanmarisch');
            assert.equal(render('san_marino'), 'San-marinesisch');
            assert.equal(render('motswana'), 'Botsuanisch');
            assert.equal(render('mosotho'), 'Lesothisch');
            assert.equal(render('vanuatu'), 'Vanuatuisch');
            assert.equal(countries.myanmar, 'Myanmar', 'country text must remain a country name');
            assert.equal(countries.san_marino, 'San Marino');
        }
    }
    console.log('PASS: 190 nationality values across 11 languages; legacy aliases/codes, object values, unknown fallback, country-code separation and German country/nationality distinction.');
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
