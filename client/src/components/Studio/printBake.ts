/**
 * Baking a book's photos into print-sized pixels before the book is printed.
 *
 * Two things make the print dialog slow and the PDF enormous. A photo larger
 * than the frame it prints in is decoded and embedded at its full size, and a
 * book of hundreds of originals runs to gigabytes. And every photo with a look
 * on it is rasterised by the browser at the page's resolution each time it
 * lays the page out. Both are settled here, once, by drawing each photo to a
 * canvas at the size its frame prints at (300 dpi), with its look applied.
 *
 * (What follows is about the look.)
 *
 * A filter on a picture (a preset, the adjustments, warmth, a duotone) makes
 * Chromium rasterise that picture at the page's resolution every time it lays
 * the page out for printing, and a book with hundreds of them keeps the print
 * dialog busy for a very long time. Applied once here, to a copy cut down to
 * the size the frame prints at, the same colours come out of the dialog as a
 * plain image.
 *
 * Every step of a look is a per-pixel colour operation, so nothing is lost:
 * the CSS functions go through the canvas and the colour matrices are read from
 * the picture's own SVG filter and applied to the pixels, in the same order and
 * in the same sRGB space the browser would have used.
 */

import { PRINT_BOX_ATTR } from './bookRender';

const PRINT_DPI = 300;
const MM_PER_INCH = 25.4;
const JPEG_QUALITY = 0.92;

type Matrix = number[];

/** Split `grayscale(1) url(#f-1)` into the CSS functions and the SVG filter's id. */
export function splitFilter(filter: string): { css: string; svgId: string | null } {
  const ref = /url\(\s*['"]?#([^)'"\s]+)['"]?\s*\)/.exec(filter);
  return { css: filter.replace(/url\([^)]*\)/g, '').trim(), svgId: ref?.[1] ?? null };
}

/** The 4x5 matrices of an SVG filter, in order. */
export function matricesOf(doc: Document, svgId: string): Matrix[] {
  const filter = doc.getElementById(svgId);
  const out: Matrix[] = [];
  for (const node of Array.from(filter?.querySelectorAll('feColorMatrix') ?? [])) {
    const values = (node.getAttribute('values') ?? '')
      .trim()
      .split(/[\s,]+/)
      .map(Number);
    if (values.length === 20 && values.every(Number.isFinite)) out.push(values);
  }
  return out;
}

/** Apply the matrices to RGBA pixels in place. Returns whether any pixel is not fully opaque. */
export function applyMatrices(data: Uint8ClampedArray, matrices: Matrix[]): boolean {
  let translucent = false;
  for (let i = 0; i < data.length; i += 4) {
    let r = data[i] / 255;
    let g = data[i + 1] / 255;
    let b = data[i + 2] / 255;
    let a = data[i + 3] / 255;
    for (const m of matrices) {
      const nr = m[0] * r + m[1] * g + m[2] * b + m[3] * a + m[4];
      const ng = m[5] * r + m[6] * g + m[7] * b + m[8] * a + m[9];
      const nb = m[10] * r + m[11] * g + m[12] * b + m[13] * a + m[14];
      const na = m[15] * r + m[16] * g + m[17] * b + m[18] * a + m[19];
      r = Math.min(1, Math.max(0, nr));
      g = Math.min(1, Math.max(0, ng));
      b = Math.min(1, Math.max(0, nb));
      a = Math.min(1, Math.max(0, na));
    }
    data[i] = r * 255;
    data[i + 1] = g * 255;
    data[i + 2] = b * 255;
    data[i + 3] = a * 255;
    if (data[i + 3] < 255) translucent = true;
  }
  return translucent;
}

/**
 * How much to shrink a picture of `natural` pixels so it still prints at 300 dpi
 * in a `boxMm` frame, 1 when it is already no bigger than that.
 */
export function bakeScale(natural: { w: number; h: number }, boxMm: { w: number; h: number }, fit: string): number {
  const perPixel =
    fit === 'contain'
      ? Math.min(boxMm.w / natural.w, boxMm.h / natural.h)
      : Math.max(boxMm.w / natural.w, boxMm.h / natural.h);
  const wanted = (perPixel / MM_PER_INCH) * PRINT_DPI;
  return Number.isFinite(wanted) && wanted > 0 ? Math.min(1, wanted) : 1;
}

function boxOf(img: HTMLImageElement): { w: number; h: number } | null {
  const [w, h] = (img.getAttribute(PRINT_BOX_ATTR) ?? '').split(' ').map(Number);
  return w > 0 && h > 0 ? { w, h } : null;
}

export interface BakeOptions {
  onProgress?: (done: number, total: number) => void;
  /** Where the canvases come from; the print view's own document by default. */
  createCanvas?: (w: number, h: number) => HTMLCanvasElement;
}

function toBlob(canvas: HTMLCanvasElement, type: string): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, JPEG_QUALITY));
}

/** A photo already within 15% of its print size is left alone: re-encoding it would gain next to nothing. */
const SHRINK_WORTH = 0.85;

interface BakePlan {
  css: string;
  matrices: Matrix[];
  w: number;
  h: number;
}

/** What to do to this picture, or null when it needs nothing: no look on it and no bigger than it prints. */
function planFor(img: HTMLImageElement, doc: Document): BakePlan | null {
  const { css, svgId } = splitFilter(img.style.filter);
  const matrices = svgId ? matricesOf(doc, svgId) : [];
  const natural = { w: img.naturalWidth, h: img.naturalHeight };
  const box = boxOf(img);
  const scale = box ? bakeScale(natural, box, img.style.objectFit) : 1;
  if (!css && !matrices.length && scale > SHRINK_WORTH) return null;
  return {
    css,
    matrices,
    w: Math.max(1, Math.round(natural.w * scale)),
    h: Math.max(1, Math.round(natural.h * scale)),
  };
}

/** Whether any pixel is not fully opaque, so a sticker's transparency survives the re-encode. */
function hasTransparency(data: Uint8ClampedArray): boolean {
  for (let i = 3; i < data.length; i += 4) if (data[i] < 255) return true;
  return false;
}

/**
 * Bake one picture. Resolves with the object URL it now shows, or null when it
 * was left as it was (the browser cannot apply the CSS filter, or there was
 * nothing it could do).
 */
async function bakeOne(img: HTMLImageElement, plan: BakePlan, createCanvas: NonNullable<BakeOptions['createCanvas']>) {
  const { css, matrices, w, h } = plan;
  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  if (css) {
    ctx.filter = css;
    // A browser that ignores the property would hand back an unfiltered picture, so leave it to the CSS.
    if (ctx.filter === 'none') return null;
  }
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, w, h);
  ctx.filter = 'none';

  const pixels = ctx.getImageData(0, 0, w, h);
  const translucent = matrices.length ? applyMatrices(pixels.data, matrices) : hasTransparency(pixels.data);
  if (matrices.length) ctx.putImageData(pixels, 0, 0);

  const blob = await toBlob(canvas, translucent ? 'image/png' : 'image/jpeg');
  if (!blob) return null;
  const url = URL.createObjectURL(blob);
  img.style.filter = '';
  img.src = url;
  return url;
}

/**
 * Bake every photo in the print document that has a look or prints smaller than
 * it is. Returns the object URLs it made, for the caller to revoke when the
 * view closes, and how many pictures could not be baked and print as they were.
 */
export async function bakePrintPhotos(
  doc: Document,
  options: BakeOptions = {}
): Promise<{ urls: string[]; skipped: number }> {
  // The print tests hand over a bare stand-in for the frame's document; there is nothing to bake in one.
  if (typeof doc.querySelectorAll !== 'function') return { urls: [], skipped: 0 };
  const createCanvas =
    options.createCanvas ??
    ((w, h) => {
      const canvas = doc.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      return canvas;
    });
  const work = Array.from(doc.querySelectorAll('img'))
    .filter((img) => img.complete && img.naturalWidth > 0)
    .map((img) => ({ img, plan: planFor(img, doc) }))
    .filter((item): item is { img: HTMLImageElement; plan: BakePlan } => item.plan !== null);
  const urls: string[] = [];
  let skipped = 0;
  let done = 0;
  for (const { img, plan } of work) {
    try {
      const url = await bakeOne(img, plan, createCanvas);
      if (url) urls.push(url);
      else skipped++;
    } catch {
      // Unreadable pixels (a tainted canvas) or no memory for this one: it prints as before.
      skipped++;
    }
    options.onProgress?.(++done, work.length);
    // One photo at a time, and let the page breathe between them.
    await new Promise((resolve) => setTimeout(resolve));
  }
  return { urls, skipped };
}
