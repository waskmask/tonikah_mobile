import { NATIONALITY_OPTIONS } from '@/constants/profileOptions';

export function buildNationalityOptions(language: string, translate: (value: string) => string) {
    const startedAt = __DEV__ ? performance.now() : 0;
    const options = NATIONALITY_OPTIONS.map(value => ({ value, label: translate(value) }));
    const translatedAt = __DEV__ ? performance.now() : 0;
    // Reuse the locale comparator instead of constructing it on every comparison.
    const compare = typeof Intl !== 'undefined' && typeof Intl.Collator === 'function'
        ? new Intl.Collator(language).compare
        : (a: string, b: string) => a.localeCompare(b, language);
    options.sort((a, b) => compare(a.label, b.label));
    if (__DEV__) {
        const sortedAt = performance.now();
        console.info('[Profile timing] nationality-options', {
            translationMs: Math.round(translatedAt - startedAt),
            sortingMs: Math.round(sortedAt - translatedAt),
            elapsedMs: Math.round(sortedAt - startedAt),
            count: options.length,
        });
    }
    return options;
}
