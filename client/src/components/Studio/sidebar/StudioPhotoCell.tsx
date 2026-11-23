import { useStudioStore } from '../../../store/studioStore';
import { photoSrc } from '../bookRender';
import type { StudioT } from '../StudioSidebar';
import { nextPhotoPage, pageLabelOf, type PhotoUsage } from './photoUsage';

/**
 * One picture of the content grid: the button that adds it, and, when the
 * book already uses it, a sibling that shows how often and goes to the next
 * page that does.
 *
 * Two buttons side by side rather than one inside the other, which is not
 * valid HTML and would make the thumbnail's drag and the count's click fight.
 */
export function StudioPhotoCell({
  photoId,
  caption,
  usage,
  onAdd,
  t,
}: {
  photoId: number;
  caption: string | null;
  usage: PhotoUsage | undefined;
  onAdd: () => void;
  t: StudioT;
}) {
  return (
    <div className="st-photo-item">
      <button
        type="button"
        className="st-photo-cell"
        onClick={onAdd}
        title={t('journey.studio.addToPage')}
        aria-label={caption ? `${t('journey.studio.addToPage')}: ${caption}` : t('journey.studio.addToPage')}
        draggable
        onDragStart={(e) => {
          // HTML5 drag is the right tool for one item from a list onto a target, and it gives
          // the thumbnail as the drag image for free; the canvas uses pointer events instead.
          e.dataTransfer.setData('application/x-trek-photo', String(photoId));
          e.dataTransfer.effectAllowed = 'copy';
        }}
      >
        <img src={photoSrc(photoId, false)} alt="" loading="lazy" draggable={false} />
      </button>
      {usage && <UsedBadge usage={usage} t={t} />}
    </div>
  );
}

/**
 * Its own component so that only the pictures the book uses watch the store:
 * a journey can hold a thousand, and none of the others should redraw when the
 * book changes.
 */
function UsedBadge({ usage, t }: { usage: PhotoUsage; t: StudioT }) {
  const doc = useStudioStore((s) => s.doc);
  const activeSpread = useStudioStore((s) => s.activeSpread);
  const setActiveSpread = useStudioStore((s) => s.setActiveSpread);
  const select = useStudioStore((s) => s.select);

  const jump = () => {
    const page = nextPhotoPage(usage, activeSpread);
    if (!page) return;
    // The spread first: changing it clears the selection.
    setActiveSpread(page.spreadIndex);
    if (page.elementId) select([page.elementId]);
  };

  const onePage = usage.count === 1 ? usage.pages[0] : undefined;
  const used =
    onePage && doc
      ? t('journey.studio.photoUsedOn', { page: pageLabelOf(doc, onePage.spreadIndex) })
      : t('journey.studio.photoUsed', { count: usage.count });
  const label = `${used}. ${t('journey.studio.photoGoTo')}`;

  return (
    <button type="button" className="st-photo-used" onClick={jump} title={label} aria-label={label}>
      {usage.count}
    </button>
  );
}
