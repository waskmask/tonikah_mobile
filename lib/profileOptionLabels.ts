export function formatProfileOptionLabel(label: string, locale = 'en'): string {
    const value = label.replace(/_/g, ' ').trim();

    if (!value) return '';
    // Translated labels already have language-appropriate casing.
    if (locale.split(/[-_]/)[0].toLowerCase() !== 'en') return value;

    return value.replace(/\p{L}[\p{L}\p{M}'.-]*/gu, (word) => {
        const [first = '', ...rest] = Array.from(word);
        return `${first.toLocaleUpperCase(locale)}${rest.join('')}`;
    });
}
