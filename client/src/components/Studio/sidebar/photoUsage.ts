import { bookPhotoRefs, type BookDocument } from '@trek/shared';

import { folioLabel, foliosOf } from '../bookSheets';

/** One page a picture is used on. */
export interface PhotoPage {
  spreadIndex: number;
  /** The element to select there: the first one placed on the page; null when only a parked one holds it. */
  elementId: string | null;
}

/** Where, and how often, the book uses one picture. */
export interface PhotoUsage {
  /** Every reference, on a page or parked, so the same picture twice on a page counts twice. */
  count: number;
  /** The pages that use it, once each, in book order. */
  pages: PhotoPage[];
}

const memo = new WeakMap<BookDocument, ReadonlyMap<number, PhotoUsage>>();

/**
 * How the book uses each picture, by photo id: the one reading of the book
 * that the badge on a thumbnail, the "Not used yet" filter and the jump to a
 * page all share, so they cannot disagree.
 *
 * What counts as a use is decided in `bookPhotoRefs` (shared): a photo frame,
 * a page background (a locked photo frame), a map marker's picture and a
 * text's photo fill, on the cover and back cover as on the inner pages, hidden
 * or parked included. Computed once per document.
 */
export function photoUsage(doc: BookDocument | null | undefined): ReadonlyMap<number, PhotoUsage> {
  if (!doc) return new Map();
  const known = memo.get(doc);
  if (known) return known;
  const usage = new Map<number, PhotoUsage>();
  for (const [photoId, refs] of bookPhotoRefs(doc)) {
    const pages: PhotoPage[] = [];
    for (const ref of refs) {
      const page = pages.find((p) => p.spreadIndex === ref.spreadIndex);
      if (!page) pages.push({ spreadIndex: ref.spreadIndex, elementId: ref.parked ? null : ref.elementId });
      // A placed element beats a parked one found first on the same page.
      else if (page.elementId == null && !ref.parked) page.elementId = ref.elementId;
    }
    usage.set(photoId, { count: refs.length, pages });
  }
  memo.set(doc, usage);
  return usage;
}

/** The next page that uses the picture after `from`, round to the first one past the last. */
export function nextPhotoPage(usage: PhotoUsage, from: number): PhotoPage | undefined {
  return usage.pages.find((p) => p.spreadIndex > from) ?? usage.pages[0];
}

/** The page number of a spread as the book prints it ("4", "2 – 3"); a cover has none, so its position in the book. */
export function pageLabelOf(doc: BookDocument, spreadIndex: number): string {
  return folioLabel(foliosOf(doc.spreads, spreadIndex, doc.page.pageNumbers.startAt)) || String(spreadIndex + 1);
}
