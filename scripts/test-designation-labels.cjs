const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const root = path.join(__dirname, '..');
const i18n = require('i18next').createInstance();
const resources = {};
const helperModule = { exports: {} };
vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(root, 'lib/designationLabels.ts'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS }
}).outputText, { module: helperModule, exports: helperModule.exports });
for (const lang of ['en', 'ar', 'de', 'es', 'fr', 'id', 'it', 'pl', 'pt', 'ru', 'tr']) {
    resources[lang] = { designations: JSON.parse(fs.readFileSync(path.join(root, 'locales', lang, 'designations.json'), 'utf8')),
        common: { receptionist: 'WRONG COMMON LABEL' } };
}
(async () => {
    await i18n.init({ resources, lng: 'en', fallbackLng: 'en', defaultNS: 'common', initImmediate: false });
    const module = { exports: {} };
    const source = fs.readFileSync(path.join(root, 'lib/profileDisplay.ts'), 'utf8');
    const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
    vm.runInNewContext(code, { module, exports: module.exports, require(name) {
        if (name === '@/lib/i18n') return { __esModule: true, default: i18n };
        if (name === '@/lib/profileValidation') return { decodeHtmlEntities: value => value };
        if (name === './nationalityLabels') return {};
        if (name === './designationLabels') return helperModule.exports;
        throw new Error(name);
    } });
    const { translateDesignation } = module.exports;
    let checked = 0;
    const id = '6a24c0dc725768f41a0e4d2a';
    const baseKeys = Object.keys(resources.en.designations).filter(key => !/_(male|female)$/.test(key));
    for (const [lang, resource] of Object.entries(resources)) {
        await i18n.changeLanguage(lang);
        // Variants are optional per locale; every canonical base remains required.
        for (const key of Object.keys(resource.designations).filter(key => /_(male|female)$/.test(key))) {
            const base = key.replace(/_(male|female)$/, '');
            assert.ok(baseKeys.includes(base), `${lang}:${key} has no canonical base`);
            assert.equal(typeof resource.designations[key], 'string');
            assert.ok(resource.designations[key].trim(), `${lang}:${key} empty`);
            // A female-only override is valid: male/unknown gender will use the base.
        }
        for (const key of baseKeys) {
            assert.ok(resource.designations[key], `${lang}:${key} missing`);
            assert.equal(translateDesignation(key), resource.designations[key], `${lang}:${key}`);
            const input = Object.freeze({ value_id: id, label: key });
            assert.equal(translateDesignation(input), resource.designations[key]);
            for (const gender of ['female', 'male', undefined]) {
                const expected = gender === 'female' ? resource.designations[`${key}_female`] || resource.designations[key] : resource.designations[key];
                assert.equal(translateDesignation(input, gender), expected, `${lang}:${key}:${gender}`);
            }
            assert.equal(input.value_id, id);
            checked++;
        }
        assert.equal(translateDesignation('Receptionist'), resource.designations.receptionist);
        assert.equal(translateDesignation({ name: 'receptionist' }), resource.designations.receptionist);
        assert.equal(translateDesignation({ value_id: id }), '');
        assert.equal(translateDesignation(id), '');
        assert.equal(translateDesignation(null), '');
        assert.equal(translateDesignation('new_specialist_role'), 'new specialist role');
    }
    console.log(`PASS: ${checked} designation labels across 11 languages; object inputs, common-label isolation, unknown labels and unchanged IDs.`);
})().catch(error => { console.error(error); process.exitCode = 1; });
