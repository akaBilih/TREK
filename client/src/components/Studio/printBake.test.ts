/**
 * FE-STUDIO-PRINTBAKE-001 to FE-STUDIO-PRINTBAKE-006
 *
 * Baking a photo's look into its pixels before the book prints.
 */
import { describe, expect, it, vi } from 'vitest';

import { PRINT_BOX_ATTR } from './bookRender';
import { applyMatrices, bakePrintPhotos, bakeScale, matricesOf, splitFilter, visibleWindow } from './printBake';

const GREY = '0.33 0.33 0.33 0 0 0.33 0.33 0.33 0 0 0.33 0.33 0.33 0 0 0 0 0 1 0';

describe('splitFilter', () => {
  it('FE-STUDIO-PRINTBAKE-001 separates the CSS functions from the SVG filter reference', () => {
    expect(splitFilter('grayscale(1) contrast(1.05) url(#f-1)')).toEqual({
      css: 'grayscale(1) contrast(1.05)',
      svgId: 'f-1',
    });
    expect(splitFilter('sepia(0.2)')).toEqual({ css: 'sepia(0.2)', svgId: null });
    expect(splitFilter('url(#f-1)')).toEqual({ css: '', svgId: 'f-1' });
  });
});

describe('applyMatrices', () => {
  it('FE-STUDIO-PRINTBAKE-002 applies each matrix in order and clamps', () => {
    const swap = '0 1 0 0 0 1 0 0 0 0 0 0 1 0 0 0 0 0 1 0'; // r <-> g
    const px = new Uint8ClampedArray([255, 0, 0, 255]);
    expect(applyMatrices(px, [swap.split(' ').map(Number)])).toBe(false);
    expect(Array.from(px)).toEqual([0, 255, 0, 255]);

    const bright = new Uint8ClampedArray([200, 100, 50, 255]);
    applyMatrices(bright, [[2, 0, 0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 1, 0]]);
    expect(Array.from(bright)).toEqual([255, 200, 100, 255]);
  });

  it('FE-STUDIO-PRINTBAKE-003 reports a picture that is not fully opaque', () => {
    const px = new Uint8ClampedArray([10, 20, 30, 128]);
    expect(applyMatrices(px, [GREY.split(' ').map(Number)])).toBe(true);
  });
});

describe('bakeScale', () => {
  it('FE-STUDIO-PRINTBAKE-004 shrinks to 300 dpi and never enlarges', () => {
    // A 100 mm frame at 300 dpi is 1181 px; a 4000 px picture covering it shrinks to that.
    expect(bakeScale({ w: 4000, h: 4000 }, { w: 100, h: 100 }, 'cover')).toBeCloseTo(1181.1 / 4000, 3);
    expect(bakeScale({ w: 800, h: 600 }, { w: 100, h: 100 }, 'cover')).toBe(1);
    // Contain fits the long side inside the frame; cover must fill it, so it needs more pixels.
    expect(bakeScale({ w: 4000, h: 2000 }, { w: 100, h: 100 }, 'contain')).toBeLessThan(
      bakeScale({ w: 4000, h: 2000 }, { w: 100, h: 100 }, 'cover')
    );
  });
});

/** A print document with one filtered photo and the SVG filter it points at. */
function printDoc(filter: string, box = '100 100 1 0.5 0.5') {
  const doc = document.implementation.createHTMLDocument('print');
  doc.body.innerHTML = `<svg><filter id="f-1"><feColorMatrix type="matrix" values="${GREY}"></feColorMatrix></filter></svg>
    <img ${PRINT_BOX_ATTR}="${box}" style="filter: ${filter}; object-fit: cover">
    <img style="">`;
  const [img, plain] = Array.from(doc.images);
  for (const el of [img, plain]) {
    Object.defineProperty(el, 'complete', { value: true });
    Object.defineProperty(el, 'naturalWidth', { value: 6000 });
    Object.defineProperty(el, 'naturalHeight', { value: 3000 });
  }
  return { doc, img, plain };
}

function fakeCanvas(pixels: number[]) {
  const ctx = {
    filter: 'none',
    drawImage: vi.fn(),
    getImageData: vi.fn(() => ({ data: new Uint8ClampedArray(pixels) })),
    putImageData: vi.fn(),
  };
  const canvas = {
    width: 0,
    height: 0,
    getContext: () => ctx,
    toBlob: (cb: (b: Blob | null) => void) => cb(new Blob(['x'])),
  };
  return {
    ctx,
    canvas,
    make: (w: number, h: number) => ((canvas.width = w), (canvas.height = h), canvas as unknown as HTMLCanvasElement),
  };
}

describe('matricesOf', () => {
  it("FE-STUDIO-PRINTBAKE-005 reads the matrices off the picture's own SVG filter", () => {
    const { doc } = printDoc('url(#f-1)');
    expect(matricesOf(doc, 'f-1')).toEqual([GREY.split(' ').map(Number)]);
    expect(matricesOf(doc, 'missing')).toEqual([]);
  });
});

describe('bakePrintPhotos', () => {
  it('FE-STUDIO-PRINTBAKE-006 swaps a filtered photo for a plain, smaller copy and leaves the rest alone', async () => {
    const create = vi.fn(() => 'blob:baked');
    const revoke = vi.fn();
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke });
    const { doc, img, plain } = printDoc('grayscale(1) url(#f-1)');
    const fake = fakeCanvas([200, 100, 50, 255]);
    const progress = vi.fn();

    const result = await bakePrintPhotos(doc, { createCanvas: fake.make, onProgress: progress });

    expect(result).toEqual({ urls: ['blob:baked'], skipped: 0 });
    expect(img.getAttribute('src')).toBe('blob:baked');
    expect(img.style.filter).toBe('');
    expect(fake.ctx.filter).toBe('none');
    // 6000x3000 px covering a 100 mm frame at 300 dpi.
    expect(fake.canvas.width).toBeLessThan(6000);
    expect(fake.ctx.putImageData).toHaveBeenCalled();
    expect(plain.getAttribute('src')).toBeNull();
    expect(progress).toHaveBeenLastCalledWith(1, 1);
  });

  it('FE-STUDIO-PRINTBAKE-007 keeps the CSS filter when the browser cannot apply it on a canvas', async () => {
    const { doc, img } = printDoc('grayscale(1)');
    const fake = fakeCanvas([0, 0, 0, 255]);
    // A browser without canvas filters keeps the property at its initial value.
    Object.defineProperty(fake.ctx, 'filter', { get: () => 'none', set: () => undefined });
    const result = await bakePrintPhotos(doc, { createCanvas: fake.make });
    expect(result).toEqual({ urls: [], skipped: 1 });
    expect(img.style.filter).toContain('grayscale');
    expect(img.getAttribute('src')).toBeNull();
  });

  it('FE-STUDIO-PRINTBAKE-008 keeps the CSS filter of a photo whose pixels cannot be read', async () => {
    const { doc, img } = printDoc('url(#f-1)');
    const fake = fakeCanvas([0, 0, 0, 255]);
    fake.ctx.getImageData.mockImplementation(() => {
      throw new Error('tainted');
    });
    const result = await bakePrintPhotos(doc, { createCanvas: fake.make });
    expect(result).toEqual({ urls: [], skipped: 1 });
    expect(img.style.filter).toContain('f-1');
  });

  it('FE-STUDIO-PRINTBAKE-009 shrinks a photo with no look when it is larger than its frame prints', async () => {
    Object.assign(URL, { createObjectURL: () => 'blob:small', revokeObjectURL: vi.fn() });
    const { doc, img } = printDoc('');
    const fake = fakeCanvas([10, 20, 30, 255]);
    const result = await bakePrintPhotos(doc, { createCanvas: fake.make });
    expect(result).toEqual({ urls: ['blob:small'], skipped: 0 });
    expect(img.getAttribute('src')).toBe('blob:small');
    expect(fake.canvas.width).toBeLessThan(6000);
    // No colour work to do, so the pixels are only read, not written back.
    expect(fake.ctx.putImageData).not.toHaveBeenCalled();
  });

  it('FE-STUDIO-PRINTBAKE-010 leaves a photo alone that already fits its frame and needs no cut', async () => {
    const { doc, img } = printDoc('', '2000 1000 1 0.5 0.5');
    const fake = fakeCanvas([10, 20, 30, 255]);
    const result = await bakePrintPhotos(doc, { createCanvas: fake.make });
    expect(result).toEqual({ urls: [], skipped: 0 });
    expect(img.getAttribute('src')).toBeNull();
  });

  it('FE-STUDIO-PRINTBAKE-011 cuts the visible crop out of the picture and has the frame show it whole', async () => {
    Object.assign(URL, { createObjectURL: () => 'blob:cut', revokeObjectURL: vi.fn() });
    const { doc, img } = printDoc('', '100 100 1 0.5 0.5');
    Object.assign(img.style, {
      width: '200%',
      height: '200%',
      transform: 'translate(-5%, -5%)',
      objectPosition: '50% 50%',
    });
    const fake = fakeCanvas([10, 20, 30, 255]);
    await bakePrintPhotos(doc, { createCanvas: fake.make });
    // A 2:1 picture in a square box: the middle 3000 px of its width, all of its height.
    expect(fake.ctx.drawImage).toHaveBeenCalledWith(
      img,
      1500,
      0,
      3000,
      3000,
      0,
      0,
      fake.canvas.width,
      fake.canvas.height
    );
    expect(fake.canvas.width).toBe(fake.canvas.height);
    expect(img.style.objectFit).toBe('fill');
    expect(img.style.transform).toBe('');
    expect(img.style.width).toBe('100%');
  });
});

describe('visibleWindow', () => {
  const natural = { w: 6000, h: 3000 };
  const box = { w: 100, h: 100, zoom: 1, focalX: 0.5, focalY: 0.5 };

  it('FE-STUDIO-PRINTBAKE-012 follows the focal point and the zoom, and stays inside the picture', () => {
    expect(visibleWindow(natural, box)).toEqual({ x: 1500, y: 0, w: 3000, h: 3000 });
    // Focal point at the left: the crop starts at the left edge.
    expect(visibleWindow(natural, { ...box, focalX: 0 }).x).toBe(0);
    // Twice the zoom shows half the window, from the corner the focal point names.
    expect(visibleWindow(natural, { ...box, zoom: 2, focalX: 0, focalY: 0 })).toEqual({ x: 0, y: 0, w: 1500, h: 1500 });
    const corner = visibleWindow(natural, { ...box, zoom: 2, focalX: 1, focalY: 1 });
    expect(corner.x + corner.w).toBeCloseTo(6000, 3);
    expect(corner.y + corner.h).toBeCloseTo(3000, 3);
  });
});
