import { bookPageSetupSchema, normalizeBookDocument, type BookDocument } from '@trek/shared';
import { describe, expect, it } from 'vitest';

import { nextPhotoPage, pageLabelOf, photoUsage } from './photoUsage';

const photo = (id: string, photoId: number | undefined, over: Record<string, unknown> = {}) => ({
  id,
  kind: 'photo',
  frame: { x: 0, y: 0, w: 50, h: 50 },
  photoId,
  ...over,
});

const doc = (spreads: Record<string, unknown>[]): BookDocument =>
  normalizeBookDocument({
    version: 1,
    title: 'T',
    page: bookPageSetupSchema.parse({ preset: 'square-210', pageWidth: 210, pageHeight: 210, bleed: 3, safe: 5 }),
    spreads,
  });

const spread = (id: string, role: string, elements: unknown[] = [], parked: unknown[] = []) => ({
  id,
  role,
  background: null,
  elements,
  parked,
});

describe('photoUsage', () => {
  it('is empty without a book', () => {
    expect(photoUsage(null).size).toBe(0);
  });

  it('counts each use and lists each page once, in book order, cover included', () => {
    const book = doc([
      spread('c', 'cover', [photo('a', 7)]),
      spread('s1', 'inner', [photo('b', 8), photo('c', 7), photo('c2', 7)]),
      spread('s2', 'inner', [photo('d', 7)]),
    ]);
    const used = photoUsage(book);
    expect(used.get(7)).toEqual({
      count: 4,
      pages: [
        { spreadIndex: 0, elementId: 'a' },
        { spreadIndex: 1, elementId: 'c' },
        { spreadIndex: 2, elementId: 'd' },
      ],
    });
    expect(used.get(8)).toEqual({ count: 1, pages: [{ spreadIndex: 1, elementId: 'b' }] });
    expect(used.has(9)).toBe(false);
  });

  it('counts a locked page background and a hidden picture', () => {
    const book = doc([spread('s1', 'inner', [photo('bg', 5, { locked: true }), photo('h', 6, { hidden: true })])]);
    const used = photoUsage(book);
    expect(used.get(5)?.count).toBe(1);
    expect(used.get(6)?.count).toBe(1);
  });

  it('counts a map marker picture and a text photo fill', () => {
    const frame = { x: 0, y: 0, w: 10, h: 10 };
    const book = doc([
      spread('s1', 'inner', [
        { id: 'm', kind: 'map', frame, points: [{ lat: 1, lng: 2, photoId: 21 }] },
        { id: 't', kind: 'text', frame, text: 'hi', fillPaint: { type: 'photo', photoId: 22 } },
      ]),
    ]);
    const used = photoUsage(book);
    expect(used.get(21)?.pages).toEqual([{ spreadIndex: 0, elementId: 'm' }]);
    expect(used.get(22)?.pages).toEqual([{ spreadIndex: 0, elementId: 't' }]);
  });

  it('does not count a caption bound to a photo or an empty frame', () => {
    const frame = { x: 0, y: 0, w: 10, h: 10 };
    const book = doc([
      spread('s1', 'inner', [
        photo('empty', undefined),
        { id: 't', kind: 'text', frame, text: 'hi', binding: { source: 'photo.caption', photoId: 30 } },
      ]),
    ]);
    expect(photoUsage(book).size).toBe(0);
  });

  it('counts a parked element as used, but selects only one placed on the page', () => {
    const book = doc([
      spread('s1', 'inner', [], [photo('p', 4)]),
      spread('s2', 'inner', [photo('q', 5)], [photo('p2', 5)]),
    ]);
    const used = photoUsage(book);
    expect(used.get(4)).toEqual({ count: 1, pages: [{ spreadIndex: 0, elementId: null }] });
    expect(used.get(5)).toEqual({ count: 2, pages: [{ spreadIndex: 1, elementId: 'q' }] });
  });

  it('reads the same answer for the same document', () => {
    const book = doc([spread('s1', 'inner', [photo('a', 1)])]);
    expect(photoUsage(book)).toBe(photoUsage(book));
  });
});

describe('nextPhotoPage', () => {
  const usage = {
    count: 3,
    pages: [
      { spreadIndex: 1, elementId: 'a' },
      { spreadIndex: 4, elementId: 'b' },
      { spreadIndex: 6, elementId: null },
    ],
  };

  it('goes to the first page after the one on the sheet', () => {
    expect(nextPhotoPage(usage, 0)?.spreadIndex).toBe(1);
    expect(nextPhotoPage(usage, 1)?.spreadIndex).toBe(4);
    expect(nextPhotoPage(usage, 5)?.spreadIndex).toBe(6);
  });

  it('comes round to the first page past the last', () => {
    expect(nextPhotoPage(usage, 6)?.spreadIndex).toBe(1);
  });
});

describe('pageLabelOf', () => {
  const book = doc([spread('c', 'cover'), spread('s1', 'inner'), spread('s2', 'inner')]);

  it('names an inner spread by its printed pages', () => {
    expect(pageLabelOf(book, 1)).toBe(book.page.pageNumbers.startAt + ' – ' + (book.page.pageNumbers.startAt + 1));
  });

  it('falls back to the position for a cover, which has no folio', () => {
    expect(pageLabelOf(book, 0)).toBe('1');
  });
});
