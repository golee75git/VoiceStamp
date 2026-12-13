/** Site name matching. No imports so it can be tested with plain Node. */
export type SiteMatch =
  | { kind: 'exact'; name: string }
  | { kind: 'similar'; candidates: string[] }
  | { kind: 'new' };

/** 「강릉초」 → 「강릉초등학교」, only before a space, the end, 무선 or 공사. */
function expandSchool(name: string): string {
  return name.replace(/초(?=\s|$|무선|공사)/g, '초등학교');
}

export function tidySiteName(spoken: string): string {
  return expandSchool(spoken.replace(/\s*현장$/, '').trim());
}

/** Comparison key. Stored folder names have no spaces, so spaces are ignored. */
export function siteKey(name: string): string {
  return tidySiteName(name).replace(/[\s_]/g, '');
}

export function matchSite(spoken: string, known: string[]): SiteMatch {
  const key = siteKey(spoken);
  const exact = known.find((name) => siteKey(name) === key);
  if (exact) return { kind: 'exact', name: exact };

  const candidates = known.filter((name) => {
    const other = siteKey(name);
    const shorter = Math.min(other.length, key.length);
    return shorter >= 3 && (other.includes(key) || key.includes(other));
  });
  return candidates.length > 0 ? { kind: 'similar', candidates: candidates.slice(0, 3) } : { kind: 'new' };
}
