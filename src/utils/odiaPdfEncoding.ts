/**
 * Pure, zero-dependency UTF-8 Unicode normalization and legacy non-Unicode
 * Odia font fallback utilities shared by the client PDF stream ingestor,
 * server extraction pipeline, and Developer Mode chunk viewer.
 */

export const ODIA_UNICODE_RANGE_REGEX = /[\u0B00-\u0B7F]/;

export const ODIA_FONT_FAMILY_CSS =
  '"Noto Sans Oriya", "Nirmala UI", "Kalinga", "Kohinoor Oriya", "Lohit Oriya", "Plus Jakarta Sans", system-ui, sans-serif';

// Explicitly exclude standard Unicode Odia fonts from legacy ANSI detection
const UNICODE_ODIA_FONT_EXCLUDE_REGEX =
  /(?:noto|nirmala|lohit|kohinoor|sakal|baloo|unicode|mangal|freesans|dejavu|vrinda|aparajita)/i;

// Common legacy non-Unicode Odia fonts used in BSE Odisha & DTP textbook PDFs
const LEGACY_ODIA_FONT_REGEX =
  /(?:akruti|akrutiori|sarala|shree[-_ ]?(?:ori|lipi|od)|od[-_ ]?tt|or[-_ ]?tt|sulekha|gitanjali|gita\b|dharitri|sambad|pragativadi|odishalipi|utkal|konark|mahanadi|subhadra|rebati|nandini|nilachal|kalyani|padmini|priya|jagan|lipika|ankur|ism[-_ ]?ori|gist|oriya.*(?:ansi|win|tt)|odisha.*(?:ansi|win|tt)|brahma|sanskruti|samaya|sisu)/i;

/**
 * Checks whether a PDF fontName or fontFamily string matches a known
 * legacy non-Unicode Odia DTP font encoding (AkrutiOri, Shree-Ori, Sarala, etc.).
 */
export function isLegacyOdiaFontName(fontNameOrFamily: string | null | undefined): boolean {
  if (!fontNameOrFamily) return false;
  const cleaned = fontNameOrFamily.trim();
  if (!cleaned) return false;
  if (UNICODE_ODIA_FONT_EXCLUDE_REGEX.test(cleaned)) return false;
  return LEGACY_ODIA_FONT_REGEX.test(cleaned);
}

/**
 * Inspects a PDF.js textContent.styles map for a run's `fontName` and returns
 * a clean display name if the run uses a legacy non-Unicode Odia font.
 */
export function detectLegacyOdiaFont(
  styles: Record<string, { fontFamily?: string } | undefined> | undefined,
  fontName: string | undefined
): string | null {
  const family = fontName && styles ? styles[fontName]?.fontFamily : undefined;
  if (family && isLegacyOdiaFontName(family)) {
    return family.replace(/^[A-Z]{6}\+/, '').trim();
  }
  if (fontName && isLegacyOdiaFontName(fontName)) {
    return fontName.replace(/^[A-Z]{6}\+/, '').trim();
  }
  return null;
}

export function hasOdiaScript(text: string | null | undefined): boolean {
  return typeof text === 'string' && ODIA_UNICODE_RANGE_REGEX.test(text);
}

// ============================================================================
// LEGACY NON-UNICODE ODIA FONT FALLBACK MAPS (AkrutiOri / Sarala / Shree-Ori)
// ============================================================================

/**
 * Multi-character sequences are replaced before single-codepoint lookups
 * so conjuncts, compound matras, and double-byte ligatures map accurately.
 */
const AKRUTI_MULTI_CHAR_MAP: ReadonlyArray<[string, string]> = [
  // Common Odia vowel / matra / conjunct ligatures in AkrutiOri & Shree-Ori
  ['\u00F9\u00FB', '\u0B4B'], // ùû -> ୋ
  ['\u00F9\u00AA', '\u0B4C'], // ùª -> ୌ
  ['\u00E4', '\u0B15\u0B4D\u0B37'], // ä -> କ୍ଷ
  ['\u00D6', '\u0B1C\u0B4D\u0B1E'], // Ö -> ଜ୍ଞ
  ['\u00DE', '\u0B24\u0B4D\u0B24'], // Þ -> ତ୍ତ
  ['\u00DF', '\u0B24\u0B4D\u0B30'], // ß -> ତ୍ର
  ['\u00E6', '\u0B26\u0B4D\u0B27'], // æ -> ଦ୍ଧ
  ['\u00E7', '\u0B26\u0B4D\u0B2C'], // ç -> ଦ୍ବ
  ['\u00E8', '\u0B26\u0B4D\u0B2E'], // è -> ଦ୍ମ
  ['\u00A5', '\u0B15\u0B4D\u0B24'], // ¥ -> କ୍ତ
  ['\u00A7', '\u0B15\u0B4D\u0B30'], // § -> କ୍ର
  ['\u00AB', '\u0B2A\u0B4D\u0B30'], // « -> ପ୍ର
  ['\u00BB', '\u0B2C\u0B4D\u0B30'], // » -> ବ୍ର
  ['\u00BF', '\u0B36\u0B4D\u0B30'], // ¿ -> ଶ୍ର
  ['\u00C6', '\u0B28\u0B4D\u0B24'], // Æ -> ନ୍ତ
  ['\u00C7', '\u0B28\u0B4D\u0B26'], // Ç -> ନ୍ଦ
  ['\u00C8', '\u0B28\u0B4D\u0B27'], // È -> ନ୍ଧ
  ['\u00CA', '\u0B2E\u0B4D\u0B2A'], // Ê -> ମ୍ପ
  ['\u00CB', '\u0B2E\u0B4D\u0B2C'], // Ë -> ମ୍ବ
  ['\u00CC', '\u0B38\u0B4D\u0B25'], // Ì -> ସ୍ଥ
  ['\u00CD', '\u0B38\u0B4D\u0B24'], // Í -> ସ୍ତ
  ['\u00CE', '\u0B38\u0B4D\u0B2A'], // Î -> ସ୍ପ
  ['\u00CF', '\u0B38\u0B4D\u0B28'], // Ï -> ସ୍ନ
  ['\u00D0', '\u0B37\u0B4D\u0B1F'], // Ð -> ଷ୍ଟ
  ['\u00D1', '\u0B37\u0B4D\u0B20'], // Ñ -> ଷ୍ଠ
  ['\u00D2', '\u0B37\u0B4D\u0B23'], // Ò -> ଷ୍ଣ
  ['\u00D3', '\u0B23\u0B4D\u0B21'], // Ó -> ଣ୍ଡ
  ['\u00D4', '\u0B23\u0B4D\u0B20'], // Ô -> ଣ୍ଠ
  ['\u00D5', '\u0B23\u0B4D\u0B1F'], // Õ -> ଣ୍ଟ
  ['\u00F1', '\u0B02'], // ñ -> ଂ
  ['\u00F2', '\u0B3F'], // ò -> ି
  ['\u00F3', '\u0B3F'], // ó -> ି (alternate width)
  ['\u00F4', '\u0B3F'], // ô -> ି
  ['\u00F5', '\u0B3F'], // õ -> ି
  ['\u00F6', '\u0B3F'], // ö -> ି
  ['\u00F9', '\u0B47'], // ù -> େ
  ['\u00FA', '\u0B40'], // ú -> ୀ
  ['\u00FB', '\u0B3E'], // û -> ା
  ['\u00FC', '\u0B41'], // ü -> ୁ
  ['\u00FD', '\u0B42'], // ý -> ୂ
  ['\u00FE', '\u0B4D'], // þ -> ୍ (halant)
  ['\u00EA', '\u0B41'], // ê -> ୁ
  ['\u00EB', '\u0B42'], // ë -> ୂ
  ['\u00E9', '\u0B43'], // é -> ୃ
  ['\u00D8', '\u0B4D\u0B30'], // Ø -> ୍ର
  ['\u00DC', '\u0B03'], // Ü -> ଃ
];

/**
 * Core ASCII/Latin-1 codepoint mappings shared by AkrutiOriSarala,
 * AkrutiOriPriya, and Shree-Ori family fonts.
 */
const AKRUTI_SINGLE_CHAR_MAP: Readonly<Record<string, string>> = {
  // Independent vowels
  a: 'ଅ',
  A: 'ଆ',
  i: 'ଇ',
  I: 'ଈ',
  u: 'ଉ',
  U: 'ଊ',
  R: 'ଋ',
  e: 'ଏ',
  E: 'ଐ',
  o: 'ଓ',
  O: 'ଔ',

  // Consonants
  k: 'କ',
  K: 'ଖ',
  g: 'ଗ',
  G: 'ଘ',
  ']': 'ଙ',
  c: 'ଚ',
  C: 'ଛ',
  j: 'ଜ',
  J: 'ଝ',
  '}': 'ଞ',
  T: 'ଟ',
  '~': 'ଠ',
  W: 'ଡ',
  Q: 'ଢ',
  N: 'ଣ',
  t: 'ତ',
  F: 'ଥ',
  d: 'ଦ',
  D: 'ଧ',
  n: 'ନ',
  p: 'ପ',
  P: 'ଫ',
  b: 'ବ',
  B: 'ଭ',
  m: 'ମ',
  y: 'ଯ',
  Y: 'ୟ',
  r: 'ର',
  l: 'ଲ',
  L: 'ଳ',
  w: 'ୱ',
  v: 'ଶ',
  V: 'ଷ',
  s: 'ସ',
  h: 'ହ',
  z: 'ଡ଼',
  Z: 'ଢ଼',
  x: 'କ୍ଷ',
  X: 'ଜ୍ଞ',

  // Common matra & diacritic characters in AkrutiOri/Sarala ANSI layouts
  '^': 'ଥ',
  '`': 'ଁ',
  '\\': '୍',
  '|': '।',

  // Odia digits
  '0': '୦',
  '1': '୧',
  '2': '୨',
  '3': '୩',
  '4': '୪',
  '5': '୫',
  '6': '୬',
  '7': '୭',
  '8': '୮',
  '9': '୯',
};

// High-confidence signature characters from legacy ANSI Odia fonts
const LEGACY_ODIA_SIGNATURE_REGEX =
  /[\u00F2-\u00F6\u00F9-\u00FE\u00E9-\u00EB\u00D6\u00D8\u00DC\u00DF\u00E4\u00E6-\u00E8\u00F1]/;

// Pattern indicating an unlabelled text run is likely AkrutiOri/Shree-Ori mojibake
const UNLABELLED_LEGACY_ODIA_WORD_REGEX =
  /(?:^|[\s([{"'])[^\s]{0,6}[\u00F9\u00FB\u00FC\u00FD\u00FE\u00F2\u00FA\u00EA\u00EB][^\s]{0,8}(?:$|[\s)\]}"',.;:])/g;

// Mojibake characters commonly emitted when UTF-8 Odia bytes are misread as Latin-1
const UTF8_MOJIBAKE_ODIA_REGEX = /\u00E0[\u00AC-\u00AF][\u0080-\u00BF]/g;

/**
 * Repairs classic UTF-8-as-Latin-1 double-encoded Odia sequences
 * (e.g. `à¬à¬¾` -> `କା`). Safe on clean Unicode & English text.
 */
function repairUtf8Latin1Mojibake(text: string): string {
  if (!UTF8_MOJIBAKE_ODIA_REGEX.test(text)) return text;
  UTF8_MOJIBAKE_ODIA_REGEX.lastIndex = 0;

  return text.replace(/(?:\u00E0[\u00AC-\u00AF][\u0080-\u00BF])+/g, (segment) => {
    try {
      const bytes = new Uint8Array(segment.length);
      for (let i = 0; i < segment.length; i++) {
        bytes[i] = segment.charCodeAt(i) & 0xff;
      }
      const decoded = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
      if (hasOdiaScript(decoded) && !decoded.includes('\uFFFD')) {
        return decoded;
      }
    } catch {
      // Ignore decoding failure and leave segment intact
    }
    return segment;
  });
}

/**
 * Converts a legacy non-Unicode Odia (AkrutiOri / Sarala / Shree-Ori) string
 * into normalized UTF-8 Unicode Odia script.
 */
export function convertLegacyOdiaRunToUnicode(
  rawText: string,
  fontNameOrFamily?: string | null
): { text: string; converted: boolean } {
  if (!rawText) return { text: '', converted: false };

  // Never remap text that already contains genuine Odia Unicode characters
  if (hasOdiaScript(rawText)) {
    return { text: normalizeIndicUnicode(rawText), converted: false };
  }

  const fontIsLegacy = isLegacyOdiaFontName(fontNameOrFamily);
  const hasSignature = LEGACY_ODIA_SIGNATURE_REGEX.test(rawText);

  if (!fontIsLegacy) {
    // Only auto-convert unlabelled text when it shows strong legacy-Odia mojibake density
    if (!hasSignature) {
      return { text: rawText, converted: false };
    }
    const matches = rawText.match(UNLABELLED_LEGACY_ODIA_WORD_REGEX) ?? [];
    const tokens = rawText.trim().split(/\s+/).filter(Boolean);
    const ratio = tokens.length > 0 ? matches.length / tokens.length : 0;
    if (matches.length < 2 && ratio < 0.35) {
      return { text: rawText, converted: false };
    }
  }

  let mapped = rawText;
  for (const [legacySeq, unicodeSeq] of AKRUTI_MULTI_CHAR_MAP) {
    if (mapped.includes(legacySeq)) {
      mapped = mapped.split(legacySeq).join(unicodeSeq);
    }
  }

  let out = '';
  for (let i = 0; i < mapped.length; i++) {
    const ch = mapped[i];
    const code = ch.charCodeAt(0);
    // Keep already-mapped Odia Unicode codepoints intact
    if (code >= 0x0b00 && code <= 0x0b7f) {
      out += ch;
      continue;
    }
    out += AKRUTI_SINGLE_CHAR_MAP[ch] ?? ch;
  }

  // Reorder visual pre-base vowel matras & normalize to NFC
  const normalized = normalizeIndicUnicode(out);
  return { text: normalized, converted: normalized !== rawText };
}

// ============================================================================
// CORE UTF-8 / INDIC UNICODE NORMALIZATION
// ============================================================================

/**
 * Performs comprehensive UTF-8 & Indic Unicode normalization tailored for Odia:
 * - Strips NUL, BOM, soft hyphens, C0/C1 control chars, PUA glyphs, lone surrogates, and U+FFFD
 * - Repairs UTF-8-as-Latin-1 mojibake (`à¬...`)
 * - Preserves ZWJ/ZWNJ inside Indic conjuncts while removing stray zero-width spaces
 * - Applies standard Unicode NFC normalization
 * - Composes split Odia matras (`ୋ` -> `ୋ`, `ୌ` -> `ୌ`, `ୈ` -> `ୈ`) & nukta forms (`ଡ଼`, `ଢ଼`, `ୟ`)
 * - Collapses duplicate combining marks and removes kerning spaces inside Odia words
 * - Fixes visually reordered pre-base matras (`େ`/`ୈ`/`ି`) extracted before consonants
 */
export function normalizeIndicUnicode(raw: string): string {
  if (!raw) return '';

  let s = raw
    // Repair UTF-8 bytes accidentally decoded as Latin-1
    .replace(/\uFEFF/g, '')
    .replace(/\u00AD/g, '')
    // Remove lone UTF-16 surrogates
    .replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '')
    // Remove NUL and non-printable C0/C1 control characters (keep \t, \n, \r)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g, '')
    // Remove replacement characters and Private Use Area symbols from corrupt font tables
    .replace(/[\uFFFD\uE000-\uF8FF]/g, '')
    // Remove invisible word-joiners/spaces that break search tokens (keep ZWJ/ZWNJ)
    .replace(/[\u200B\u2060]/g, '')
    // Normalize line endings
    .replace(/\r\n?/g, '\n');

  s = repairUtf8Latin1Mojibake(s);

  // Strip stray ZWJ/ZWNJ that are not adjacent to Odia or Devanagari letters/virama
  s = s.replace(/([\u200C\u200D]+)/g, (match, _g, offset: number, whole: string) => {
    const prev = offset > 0 ? whole.charCodeAt(offset - 1) : 0;
    const next = offset + match.length < whole.length ? whole.charCodeAt(offset + match.length) : 0;
    const isIndic = (c: number) =>
      (c >= 0x0b00 && c <= 0x0b7f) || (c >= 0x0900 && c <= 0x097f);
    return isIndic(prev) || isIndic(next) ? match[0] : '';
  });

  // Standard Unicode Canonical Composition (NFC)
  try {
    s = s.normalize('NFC');
  } catch {
    // Ignore in environments lacking Intl normalize (defensive)
  }

  // Only run Odia-specific combining repairs when Odia script is present
  if (ODIA_UNICODE_RANGE_REGEX.test(s)) {
    // Compose split two-part Odia vowel signs emitted by PDF text extractors
    s = s
      .replace(/\u0B47\s*\u0B3E/g, '\u0B4B') // େ + ା -> ୋ
      .replace(/\u0B47\s*\u0B57/g, '\u0B4C') // େ + ୗ -> ୌ
      .replace(/\u0B47\s*\u0B56/g, '\u0B48') // େ + ୖ -> ୈ
      .replace(/\u0B3E\s*\u0B47/g, '\u0B4B') // reversed ା + େ -> ୋ
      // Compose standard Odia nukta letters
      .replace(/\u0B21\u0B3C/g, '\u0B5C') // ଡ + ଼ -> ଡ଼
      .replace(/\u0B22\u0B3C/g, '\u0B5D') // ଢ + ଼ -> ଢ଼
      .replace(/\u0B2F\u0B3C/g, '\u0B5F') // ଯ + ଼ -> ୟ
      // Remove duplicate consecutive combining marks caused by bold/shadow PDF double-rendering
      .replace(/([\u0B01-\u0B03\u0B3C\u0B3E-\u0B4D\u0B56\u0B57])\1+/g, '$1')
      // Remove kerning spaces inserted BEFORE dependent vowel signs, virama, or anusvara
      .replace(/([\u0B00-\u0B7F])[ \t]+([\u0B01-\u0B03\u0B3C\u0B3E-\u0B4D\u0B56\u0B57\u0B62\u0B63])/g, '$1$2')
      // Remove kerning spaces inserted AFTER virama (halant) before the next consonant
      .replace(/(\u0B4D)[ \t]+([\u0B15-\u0B39\u0B5C-\u0B5F])/g, '$1$2')
      // Fix visually reordered pre-base vowel matras (େ, ୈ, ି) placed before a consonant cluster at word start
      .replace(
        /(^|[\s([{"'.,;:|।–—\-])(\u0B47|\u0B48)([\u0B15-\u0B39\u0B5C-\u0B5F](?:\u0B4D[\u0B15-\u0B39\u0B5C-\u0B5F])*)\u0B3E/g,
        '$1$3\u0B4B'
      )
      .replace(
        /(^|[\s([{"'.,;:|।–—\-])(\u0B47|\u0B48|\u0B3F)([\u0B15-\u0B39\u0B5C-\u0B5F](?:\u0B4D[\u0B15-\u0B39\u0B5C-\u0B5F])*)/g,
        '$1$3$2'
      );

    try {
      s = s.normalize('NFC');
    } catch {
      // Defensive no-op
    }
  }

  // Collapse excess inline whitespace while preserving paragraph breaks
  return s
    .replace(/[ \t\f\v]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Display-safe sanitizer for Developer Mode extracted paragraphs, chapter names,
 * topics, summaries, and RAG answers (safe for already-indexed chapters too).
 */
export function sanitizeDisplayTextForOdia(raw: string | null | undefined): string {
  if (typeof raw !== 'string' || !raw) return '';
  let repaired = repairUtf8Latin1Mojibake(raw);
  if (!hasOdiaScript(repaired) && LEGACY_ODIA_SIGNATURE_REGEX.test(repaired)) {
    const attempt = convertLegacyOdiaRunToUnicode(repaired, null);
    if (attempt.converted) {
      repaired = attempt.text;
    }
  }
  return normalizeIndicUnicode(repaired);
}

// ============================================================================
// ENCODING QUALITY DIAGNOSTICS
// ============================================================================

export interface TextEncodingDiagnostics {
  odiaChars: number;
  latinChars: number;
  replacementCount: number;
  puaCount: number;
  mojibakeCharCount: number;
  corruptedRatio: number;
  isLikelyCorrupted: boolean;
}

export function analyzeTextEncodingQuality(raw: string): TextEncodingDiagnostics {
  let odiaChars = 0;
  let latinChars = 0;
  let replacementCount = 0;
  let puaCount = 0;
  let mojibakeCharCount = 0;

  for (let i = 0; i < raw.length; i++) {
    const code = raw.charCodeAt(i);
    if (code >= 0x0b00 && code <= 0x0b7f) odiaChars += 1;
    else if ((code >= 0x41 && code <= 0x5a) || (code >= 0x61 && code <= 0x7a)) latinChars += 1;
    else if (code === 0xfffd) replacementCount += 1;
    else if (code >= 0xe000 && code <= 0xf8ff) puaCount += 1;
    else if (
      (code >= 0x00c0 && code <= 0x00ff && code !== 0x00d7 && code !== 0x00f7) ||
      code === 0x00a5 ||
      code === 0x00a7 ||
      code === 0x00ab ||
      code === 0x00bb ||
      code === 0x00bf
    ) {
      mojibakeCharCount += 1;
    }
  }

  const totalVisible = odiaChars + latinChars + replacementCount + puaCount + mojibakeCharCount;
  const corrupted = replacementCount + puaCount + (odiaChars === 0 ? mojibakeCharCount : 0);
  const corruptedRatio = totalVisible > 0 ? corrupted / totalVisible : 0;

  return {
    odiaChars,
    latinChars,
    replacementCount,
    puaCount,
    mojibakeCharCount,
    corruptedRatio,
    isLikelyCorrupted:
      replacementCount >= 3 || puaCount >= 3 || (odiaChars === 0 && corruptedRatio >= 0.08 && mojibakeCharCount >= 4),
  };
}
