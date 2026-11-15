const TIERS = [
    { level: 0, re: /\b(NURSERY|CRECHE|TODDLER|KG|KINDERGARTEN|PREP|PREPARATORY|RECEPTION)\b/ },
    { level: 1, re: /\b(BASIC|PRIMARY|PRI|GRADE)\b/ },
    { level: 2, re: /\b(JSS|J\.S\.S|JNR|JUNIOR|YEAR|YR)\b/ },
    { level: 3, re: /\b(SSS|SS|SNR|SENIOR)\b/ },
] as const;

type TierEntry = { readonly level: number; readonly re: RegExp };
const TIER_LIST: TierEntry[] = TIERS as unknown as TierEntry[];

export function suggestNextClassId(
    currentClassName: string,
    allClasses: Array<{ id: string; name: string }>
): string | null {
    const up = currentClassName.toUpperCase().trim();
    let curLevel = -1;
    for (const t of TIER_LIST) {
        if (t.re.test(up)) { curLevel = t.level; break; }
    }
    const numMatch = up.match(/\d+/);
    const curNum = numMatch ? parseInt(numMatch[0], 10) : 0;
    if (curLevel < 0 || curNum === 0) return null;

    const curTier = TIER_LIST[curLevel];
    if (!curTier) return null;

    // Same tier, next number
    const sameNext = allClasses.find((c) => {
        const cn = c.name.toUpperCase().trim();
        if (!curTier.re.test(cn)) return false;
        const nm = cn.match(/\d+/);
        return nm != null && parseInt(nm[0], 10) === curNum + 1;
    });
    if (sameNext) return sameNext.id;

    // Try next tier starting from 1
    const nextTier = TIER_LIST[curLevel + 1];
    if (nextTier) {
        const nextTierClass = allClasses.find((c) => {
            const cn = c.name.toUpperCase().trim();
            if (!nextTier.re.test(cn)) return false;
            const nm = cn.match(/\d+/);
            return nm != null && parseInt(nm[0], 10) === 1;
        });
        if (nextTierClass) return nextTierClass.id;
    }
    return null;
}
