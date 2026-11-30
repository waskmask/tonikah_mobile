/** Display-only lookup. Never return a translated label as a stored master-data ID. */
export function resolveDesignationLabel(
    value: unknown,
    gender: unknown,
    lookup: (key: string) => string | undefined,
): string {
    const candidates = typeof value === 'object' && value !== null
        ? ['label', 'name', 'title', 'value'].map(key => (value as Record<string, unknown>)[key])
        : [value];
    const labels = candidates.filter((entry): entry is string => typeof entry === 'string')
        .map(entry => entry.trim()).filter(entry => entry && !/^[a-f\d]{24}$/i.test(entry));
    const female = typeof gender === 'string' && gender.trim().toLowerCase() === 'female';
    for (const label of labels) {
        const key = label.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
        // lookup must be locale-local: an English female form must not override a local base.
        if (female) {
            const variant = lookup(`${key}_female`);
            if (variant) return variant;
        }
        const base = lookup(key);
        if (base) return base;
    }
    return (labels[0] || '').replace(/_/g, ' ');
}
