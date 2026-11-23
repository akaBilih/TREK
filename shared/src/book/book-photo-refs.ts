import { failOp, type BookOpsContext } from './book-ops-core';
import type { BookDocument, BookElement, BookSpread } from './book.schema';

/**
 * The photos a book refers to by id, read in one place: a photo frame's
 * picture (a page background is one, a locked frame over the bleed), the
 * pictures on a map's markers, and the photo the letters of a text are filled
 * with. Every check that a photo belongs to the journey reads this list (a
 * restore, a design applied), and so does the Studio's "used in the book"
 * mark, so a kind of reference is never counted in one of them and missed in
 * another.
 *
 * A caption's `binding.photoId` is deliberately not a reference: it reads the
 * photo's words, it never places the picture.
 */

/** One place a photo sits in a book. */
export interface BookPhotoRef {
  photoId: number;
  /** The element that shows it. */
  elementId: string;
  /** Index into `doc.spreads`; the cover and back cover are spreads like the rest. */
  spreadIndex: number;
  /** Kept aside, off the page: in the book, but not on the sheet. */
  parked: boolean;
}

/** The photos these elements show, in their order, with the element that shows each. */
function bookElementPhotoRefs(elements: readonly BookElement[]): { photoId: number; elementId: string }[] {
  return elements.flatMap((e) => {
    const ref = (photoId: number) => ({ photoId, elementId: e.id });
    if (e.kind === 'photo') return e.photoId == null ? [] : [ref(e.photoId)];
    if (e.kind === 'map') return e.points.flatMap((p) => (p.photoId == null ? [] : [ref(p.photoId)]));
    if (e.kind === 'text' && e.fillPaint?.type === 'photo') return [ref(e.fillPaint.photoId)];
    return [];
  });
}

/** The photo ids these elements show, in their order. */
export function bookElementPhotoIds(elements: readonly BookElement[]): number[] {
  return bookElementPhotoRefs(elements).map((r) => r.photoId);
}

/** The photo ids a page shows, placed or parked. */
export function bookSpreadPhotoIds(spread: BookSpread): number[] {
  return bookElementPhotoIds([...spread.elements, ...spread.parked]);
}

/** Every place each photo sits in the book, by photo id, in book order (placed before parked on each spread). */
export function bookPhotoRefs(doc: Pick<BookDocument, 'spreads'>): Map<number, BookPhotoRef[]> {
  const refs = new Map<number, BookPhotoRef[]>();
  doc.spreads.forEach((spread, spreadIndex) => {
    for (const parked of [false, true]) {
      for (const r of bookElementPhotoRefs(parked ? spread.parked : spread.elements)) {
        const use = { ...r, spreadIndex, parked };
        const list = refs.get(r.photoId);
        if (list) list.push(use);
        else refs.set(r.photoId, [use]);
      }
    }
  });
  return refs;
}

/**
 * With a gallery known, each of these photos is in it or on a page of the
 * book already: what a restore may bring back. The first that is neither is
 * refused, as an edit refuses a photo from outside the gallery.
 */
export function checkRestorablePhotos(photoIds: readonly number[], doc: BookDocument, ctx: BookOpsContext): void {
  if (!ctx.photos) return;
  const known = new Set([...ctx.photos.map((p) => p.photoId), ...doc.spreads.flatMap(bookSpreadPhotoIds)]);
  const stray = photoIds.find((id) => !known.has(id));
  if (stray !== undefined) {
    throw failOp('photo_not_in_gallery', `photo ${stray} is neither in this journey's gallery nor in the book`, null);
  }
}
