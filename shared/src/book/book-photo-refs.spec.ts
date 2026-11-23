import { bookElementPhotoIds, bookPhotoRefs, bookSpreadPhotoIds } from './book-photo-refs';
import {
  bookMapElementSchema,
  bookPhotoElementSchema,
  bookSpreadSchema,
  bookTextElementSchema,
  type BookElement,
  type BookSpread,
} from './book.schema';

import { describe, expect, it } from 'vitest';

const frame = { x: 0, y: 0, w: 50, h: 50 };

const photo = (id: string, photoId: number | null, over = {}) =>
  bookPhotoElementSchema.parse({ id, kind: 'photo', frame, photoId, ...over }) as BookElement;
const map = (id: string, photoIds: (number | null)[]) =>
  bookMapElementSchema.parse({
    id,
    kind: 'map',
    frame,
    points: photoIds.map((photoId, i) => ({ lat: i, lng: i, photoId })),
  }) as BookElement;
const text = (id: string, over = {}) =>
  bookTextElementSchema.parse({ id, kind: 'text', frame, text: 'Hello', ...over }) as BookElement;
const spread = (id: string, elements: BookElement[], parked: BookElement[] = [], role = 'inner'): BookSpread =>
  bookSpreadSchema.parse({ id, role, elements, parked });

describe('the photo references of a book', () => {
  it('BOOKPHOTO-001: reads a photo frame, a map marker and a text photo fill', () => {
    const els = [
      photo('p', 1),
      map('m', [2, null, 3]),
      text('t', { fillPaint: { type: 'photo', photoId: 4 } }),
      text('plain', { fillPaint: { type: 'solid', color: '#112233' } }),
    ];
    expect(bookElementPhotoIds(els)).toEqual([1, 2, 3, 4]);
  });

  it('BOOKPHOTO-002: ignores an empty frame', () => {
    expect(bookElementPhotoIds([photo('p', null)])).toEqual([]);
  });

  it('BOOKPHOTO-003: does not count a caption bound to a photo, which never places the picture', () => {
    const caption = text('c', { binding: { source: 'photo.caption', photoId: 9 } });
    expect(bookElementPhotoIds([caption])).toEqual([]);
    expect(bookPhotoRefs({ spreads: [spread('s', [caption])] }).has(9)).toBe(false);
  });

  it('BOOKPHOTO-004: counts a locked background photo like any other frame', () => {
    const bg = photo('bg', 5, { locked: true, frame: { x: -3, y: -3, w: 216, h: 216 } });
    expect(bookPhotoRefs({ spreads: [spread('s', [bg, photo('p', 6)])] }).get(5)).toEqual([
      { photoId: 5, elementId: 'bg', spreadIndex: 0, parked: false },
    ]);
  });

  it('BOOKPHOTO-005: counts a parked element, and says it is parked', () => {
    const refs = bookPhotoRefs({ spreads: [spread('s', [photo('a', 1)], [photo('b', 1)])] });
    expect(refs.get(1)).toEqual([
      { photoId: 1, elementId: 'a', spreadIndex: 0, parked: false },
      { photoId: 1, elementId: 'b', spreadIndex: 0, parked: true },
    ]);
    expect(bookSpreadPhotoIds(spread('s', [photo('a', 1)], [photo('b', 2)]))).toEqual([1, 2]);
  });

  it('BOOKPHOTO-006: includes the cover and back cover, and lists repeated use in book order', () => {
    const refs = bookPhotoRefs({
      spreads: [
        spread('c', [photo('c1', 7)], [], 'cover'),
        spread('i', [photo('i1', 7), map('m', [7])]),
        spread('b', [text('t', { fillPaint: { type: 'photo', photoId: 7 } })], [], 'back'),
      ],
    });
    expect(refs.get(7)?.map((r) => [r.spreadIndex, r.elementId])).toEqual([
      [0, 'c1'],
      [1, 'i1'],
      [1, 'm'],
      [2, 't'],
    ]);
  });

  it('BOOKPHOTO-007: is empty for a book without pictures', () => {
    expect(bookPhotoRefs({ spreads: [] }).size).toBe(0);
  });
});
