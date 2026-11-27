import { NBSP } from './labelsCs';

export * from './labelsCs';

const RAD_S_TO_RPM = 60 / (2 * Math.PI);

export function radSToRpm(omegaRadS: number): number {
  return omegaRadS * RAD_S_TO_RPM;
}

export function ratioToPercent(ratio: number): number {
  return ratio * 100;
}

export function wattsToKw(watts: number): number {
  return watts / 1000;
}

export function joulesToKj(joules: number): number {
  return joules / 1000;
}

export function formatCz(value: number, digits = 2): string {
  const raw = value.toFixed(digits);
  const normalized = Number(raw) === 0 ? (0).toFixed(digits) : raw;
  return normalized.replace('.', ',').replace('-', '−');
}

export function formatNullableCz(
  value: number | null,
  digits = 2,
  transform?: (v: number) => number,
): string {
  if (value === null || !Number.isFinite(value)) {
    return '–';
  }
  const scaled = transform ? transform(value) : value;
  return formatCz(scaled, digits);
}

/**
 * Formats validator warning strings from physics schema to Czech typography
 * (decimal comma, non-breaking space before units/%, and Greek η_N).
 */
export function formatPresetWarningCz(warning: string): string {
  return warning
    .replace(/(\d+)\.(\d+)/g, '$1,$2')
    .replace(/\beta_N\b/g, 'η_N')
    .replace(/(\d) %/g, `$1${NBSP}%`)
    .replace(/(\d) (p\. b\.)/g, `$1${NBSP}$2`);
}

interface SubscriptSegment {
  readonly text: string;
  readonly isSubscript: boolean;
}

interface CachedFontPair {
  readonly baseFont: string;
  readonly subFont: string;
  readonly subOffsetY: number;
}

const MAX_SEGMENT_CACHE_SIZE = 256;
const SEGMENT_CACHE = new Map<string, readonly SubscriptSegment[]>();
const FONT_CACHE = new Map<string, Map<string, Map<number, CachedFontPair>>>();

function isSubscriptDelimiter(ch: string): boolean {
  return (
    ch === ' ' ||
    ch === NBSP ||
    ch === '(' ||
    ch === ')' ||
    ch === '=' ||
    ch === ':' ||
    ch === ',' ||
    ch === '/' ||
    ch === '·'
  );
}

function getCachedSegments(label: string): readonly SubscriptSegment[] {
  const cached = SEGMENT_CACHE.get(label);
  if (cached) {
    return cached;
  }

  const segments: SubscriptSegment[] = [];
  let idx = 0;
  while (idx < label.length) {
    const under = label.indexOf('_', idx);
    const baseText = under === -1 ? label.slice(idx) : label.slice(idx, under);
    if (baseText.length > 0) {
      segments.push({ text: baseText, isSubscript: false });
    }
    if (under === -1) {
      break;
    }
    let endSub = under + 1;
    while (endSub < label.length && !isSubscriptDelimiter(label[endSub]!)) {
      endSub += 1;
    }
    const subText = label.slice(under + 1, endSub);
    if (subText.length > 0) {
      segments.push({ text: subText, isSubscript: true });
    }
    idx = endSub;
  }

  if (SEGMENT_CACHE.size >= MAX_SEGMENT_CACHE_SIZE) {
    const oldestKey = SEGMENT_CACHE.keys().next().value;
    if (oldestKey !== undefined) {
      SEGMENT_CACHE.delete(oldestKey);
    }
  }
  SEGMENT_CACHE.set(label, segments);
  return segments;
}

function getCachedFontPair(
  fontPx: number,
  fontFamily: string,
  fontWeight: string,
): CachedFontPair {
  let byFamily = FONT_CACHE.get(fontWeight);
  if (!byFamily) {
    byFamily = new Map();
    FONT_CACHE.set(fontWeight, byFamily);
  }
  let bySize = byFamily.get(fontFamily);
  if (!bySize) {
    bySize = new Map();
    byFamily.set(fontFamily, bySize);
  }
  let pair = bySize.get(fontPx);
  if (!pair) {
    const roundedBase = Math.max(1, Math.round(fontPx * 10) / 10);
    const subPx = Math.max(1, Math.round(fontPx * 0.74 * 10) / 10);
    const subOffsetY = Math.round(fontPx * 0.22);
    const prefix = fontWeight ? `${fontWeight} ` : '';
    pair = {
      baseFont: `${prefix}${roundedBase}px ${fontFamily}`,
      subFont: `${prefix}${subPx}px ${fontFamily}`,
      subOffsetY,
    };
    bySize.set(fontPx, pair);
  }
  return pair;
}

/**
 * Zero-allocation Canvas2D label renderer supporting `_`-delimited subscripts.
 * Both parsed segments and CSS `ctx.font` strings are cached across frames.
 */
export function drawLabelWithSubscripts(
  ctx: CanvasRenderingContext2D,
  label: string,
  x: number,
  y: number,
  fontPx: number,
  fontFamily = 'system-ui, sans-serif',
  fontWeight = 'bold',
): number {
  const segments = getCachedSegments(label);
  const fontPair = getCachedFontPair(fontPx, fontFamily, fontWeight);

  ctx.textAlign = 'left';
  let cursorX = x;

  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i]!;
    if (seg.isSubscript) {
      ctx.font = fontPair.subFont;
      ctx.fillText(seg.text, cursorX, y + fontPair.subOffsetY);
    } else {
      ctx.font = fontPair.baseFont;
      ctx.fillText(seg.text, cursorX, y);
    }
    cursorX += ctx.measureText(seg.text).width;
  }

  ctx.font = fontPair.baseFont;
  return cursorX;
}
