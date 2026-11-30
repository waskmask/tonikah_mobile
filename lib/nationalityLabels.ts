import { COUNTRY_TO_ISO, NATIONALITY_TO_ISO } from '../constants/nationalityIso.generated';
import { NATIONALITY_OPTIONS } from '../constants/profileOptions';

const normalizeKey = (value: string) => value.trim().toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
// The generated country table uses turkiye; older API/display values can still use Turkey.
const legacyCountryIso: Record<string, string> = { turkey: 'TR' };
const canonicalKeys = new Map(NATIONALITY_OPTIONS.map((key) => [normalizeKey(key), key]));
const nationalityByIso = new Map<string, string>();
const ambiguousIso = new Set<string>();
for (const key of NATIONALITY_OPTIONS) {
    const iso = NATIONALITY_TO_ISO[normalizeKey(key) as keyof typeof NATIONALITY_TO_ISO];
    if (!iso) continue;
    if (nationalityByIso.has(iso)) ambiguousIso.add(iso);
    else nationalityByIso.set(iso, key);
}
for (const iso of ambiguousIso) nationalityByIso.delete(iso);

function candidates(value: unknown): string[] {
    const values = typeof value === 'object' && value !== null
        ? ['value', 'label', 'name', 'country', 'value_id'].map((key) => (value as Record<string, unknown>)[key])
        : [value];
    return values.filter((item): item is string => typeof item === 'string')
        .map((item) => item.trim()).filter((item) => item && !/^[a-f\d]{24}$/i.test(item));
}

/** Display only: never use the resolved key/label to rewrite a saved nationality. */
export function resolveNationalityLabel(
    value: unknown,
    lookup: (key: string) => string | undefined,
    locale = 'en',
    lookupCountry?: (key: string) => string | undefined,
): string {
    const values = candidates(value);
    for (const raw of values) {
        const normalized = normalizeKey(raw);
        const iso = /^(?:c_)?[a-z]{2}$/i.test(raw)
            ? raw.replace(/^c_/i, '').toUpperCase()
            : legacyCountryIso[normalized] || COUNTRY_TO_ISO[normalized as keyof typeof COUNTRY_TO_ISO];
        const key = canonicalKeys.get(normalized) || (iso ? nationalityByIso.get(iso) : undefined);
        if (key) {
            const translated = lookup(key);
            if (translated) return capitalizeLabel(translated, locale);
        }
    }
    // Preserve compatibility aliases and unknown text without routing through common/country labels.
    for (const raw of values) {
        const translated = lookup(raw) || lookup(normalizeKey(raw));
        if (translated) return capitalizeLabel(translated, locale);
    }
    // Some legacy country codes have no unambiguous nationality option. Keep their country label readable.
    for (const raw of values) {
        const key = /^[a-z]{2}$/i.test(raw) ? `c_${raw.toLowerCase()}` : normalizeKey(raw);
        const translated = lookupCountry?.(key);
        if (translated) return capitalizeLabel(translated, locale);
    }
    return capitalizeLabel((values[0] || '').replace(/_/g, ' '), locale);
}

function capitalizeLabel(value: string, locale: string) {
    const [first = '', ...rest] = Array.from(value.trim());
    return first.toLocaleUpperCase(locale) + rest.join('');
}
