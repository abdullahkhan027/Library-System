// ===========================
// Urdu/Arabic Text Normalization
// Used for search indexing AND incoming queries so visually similar
// letters don't break matching.
// ===========================

// Stripped before matching:
// U+0610-U+061A (harakat marks), U+064B-U+065F (harakat),
// U+0670 (superscript alef), U+06D6-U+06ED (Quranic annotation),
// U+08D3-U+08FF (additional marks), U+0640 (tatweel)
const DIACRITICS_RE = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u08D3-\u08FF\u0640]/g;

// Yeh: U+06CC (yeh) <-> U+064A (alef maksura yeh) <-> U+0626 (yeh with hamza)
const YEH_RE = /[\u06CC\u064A\u0626]/g;
// Kaf: U+06A9 (kaf) <-> U+0643 (alef kaf)
const KAF_RE = /[\u06A9\u0643]/g;
// Alef: U+0627 <-> U+0623 (hamza above) <-> U+0625 (hamza below) <-> U+0622 (madda) <-> U+0671 (wasla)
const ALEF_RE = /[\u0627\u0623\u0625\u0622\u0671]/g;
// Heh / Teh Marbuta: U+06C1 (heh goal) <-> U+0647 (heh) <-> U+0629 (teh marbuta)
const HEH_RE = /[\u06C1\u0647\u0629]/g;

export function normalizeUrdu(text: unknown): string {
  if (text === null || text === undefined) return '';
  let s = String(text);

  s = s.replace(YEH_RE, '\u064A');
  s = s.replace(KAF_RE, '\u0643');
  s = s.replace(ALEF_RE, '\u0627');
  s = s.replace(HEH_RE, '\u0647');
  s = s.replace(DIACRITICS_RE, '');
  s = s.replace(/\s+/g, ' ').trim();
  return s;
}
