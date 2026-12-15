import { act } from '@testing-library/react';
import { normalizeBookDocument } from '@trek/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { fireEvent, render, screen } from '../../../../tests/helpers/render';
import { useStudioStore } from '../../../store/studioStore';
import { StudioSidebar, type JourneySource } from '../StudioSidebar';
import type { StudioUploader } from '../studioUpload';
import { RAIL_IDS } from './railSections';

/**
 * FE-STUDIO-KEPT-001 to FE-STUDIO-KEPT-006: a section keeps its state while
 * another is open: the page list its scroll, the content browser its tab and
 * search, and only the open section is reachable.
 */

const SOURCE: JourneySource = { entries: [], photos: [], photoEntries: {} };
const NO_UPLOAD: StudioUploader = async () => ({ photoIds: [], failed: 0, skippedVideos: 0 });

function sidebar(key?: number) {
  const doc = useStudioStore.getState().doc;
  if (!doc) throw new Error('no book');
  return (
    <StudioSidebar
      key={key}
      page={doc.page}
      pxPerMm={96 / 25.4}
      bookView={false}
      source={SOURCE}
      stats={null}
      path={[]}
      t={(k: string) => k}
      locale="en"
      canEdit
      onUpload={NO_UPLOAD}
      onToggleStop={async () => true}
    />
  );
}

const draw = () => render(sidebar());

const openTab = (id: 'pages' | 'content' | 'layers') =>
  fireEvent.click(document.getElementById(RAIL_IDS.tab(id)) as HTMLElement);

beforeEach(() => {
  useStudioStore.getState().load(
    normalizeBookDocument({
      version: 1,
      title: 'Lisbon',
      page: { preset: 'square-210', pageWidth: 210, pageHeight: 210, bleed: 3, safe: 5 },
      spreads: ['sp1', 'sp2', 'sp3'].map((id) => ({
        id,
        role: 'inner',
        entryId: null,
        background: null,
        elements: [],
        parked: [],
      })),
    })
  );
});

describe('keeping a section while another is open', () => {
  it('FE-STUDIO-KEPT-001: puts the page list back where it was scrolled', () => {
    const { container } = draw();
    const list = container.querySelector('.st-panel-scroll') as HTMLElement;
    list.scrollTop = 220;
    fireEvent.scroll(list);

    openTab('content');
    // jsdom keeps the offset; a browser drops it with the box, as this does.
    list.scrollTop = 0;
    openTab('pages');

    expect(container.querySelector('.st-panel-scroll')).toBe(list);
    expect(list.scrollTop).toBe(220);
  });

  it('FE-STUDIO-KEPT-002: keeps the content browser tab and search', () => {
    draw();
    openTab('content');
    fireEvent.change(screen.getByLabelText('journey.studio.searchContent'), { target: { value: 'porto' } });
    fireEvent.click(screen.getByRole('tab', { name: /journey\.studio\.entries/ }));

    openTab('layers');
    openTab('content');

    expect((screen.getByLabelText('journey.studio.searchContent') as HTMLInputElement).value).toBe('porto');
    expect(screen.getByRole('tab', { name: /journey\.studio\.entries/ }).getAttribute('aria-selected')).toBe('true');
  });

  it('FE-STUDIO-KEPT-003: hides a section that is not open and mounts one only once opened', () => {
    const { container } = draw();
    expect(screen.queryByLabelText('journey.studio.searchContent')).toBeNull();

    const list = container.querySelector('.st-panel-scroll') as HTMLElement;
    openTab('content');
    const pages = list.parentElement as HTMLElement;
    expect(pages.hidden).toBe(true);
    expect(screen.getAllByRole('tabpanel').length).toBeGreaterThan(0);
    expect(container.querySelectorAll('aside[role="tabpanel"]')).toHaveLength(1);

    openTab('pages');
    expect(pages.hidden).toBe(false);
    expect(
      (screen.getByLabelText('journey.studio.searchContent').closest('[hidden]') as HTMLElement | null)?.hidden
    ).toBe(true);
  });
});

describe('per open book', () => {
  it('FE-STUDIO-KEPT-004: starts fresh when the sidebar is keyed to another book', () => {
    const { container, rerender } = render(sidebar(1));
    const list = container.querySelector('.st-panel-scroll') as HTMLElement;
    list.scrollTop = 220;
    fireEvent.scroll(list);
    openTab('content');
    fireEvent.change(screen.getByLabelText('journey.studio.searchContent'), { target: { value: 'porto' } });

    rerender(sidebar(2));

    // A new sidebar: Pages open again, Content not yet visited, nothing remembered.
    const fresh = container.querySelector('.st-panel-scroll') as HTMLElement;
    expect(fresh).not.toBe(list);
    expect(fresh.scrollTop).toBe(0);
    expect(screen.queryByLabelText('journey.studio.searchContent')).toBeNull();
    openTab('content');
    expect((screen.getByLabelText('journey.studio.searchContent') as HTMLInputElement).value).toBe('');
  });
});

describe('coming back to Pages', () => {
  const scrollIntoView = vi.fn();
  const rect = (top: number, bottom: number) =>
    ({ top, bottom, left: 0, right: 0, width: 0, height: bottom - top, x: 0, y: top, toJSON: () => ({}) }) as DOMRect;

  /** Geometry jsdom lacks: the list spans 0 to 100, the active thumb sits where `thumb` says. */
  function layout(thumb: () => [number, number]) {
    Element.prototype.scrollIntoView = scrollIntoView;
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      if (this.classList.contains('st-thumb')) return rect(...thumb());
      return rect(0, 100);
    });
  }

  beforeEach(() => scrollIntoView.mockClear());
  afterEach(() => {
    vi.restoreAllMocks();
    delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
  });

  /** Scrolls the list, leaves for Content, changes the page meanwhile, and returns with the list reset as a browser would. */
  function leaveAndReturn(thumb: () => [number, number], order: string[]) {
    layout(thumb);
    const { container } = draw();
    const list = container.querySelector('.st-panel-scroll') as HTMLElement;
    list.scrollTop = 220;
    fireEvent.scroll(list);
    openTab('content');
    list.scrollTop = 0;
    scrollIntoView.mockClear();
    act(() => useStudioStore.getState().setActiveSpread(2));
    // Hidden: nothing to scroll, so nothing may try.
    expect(scrollIntoView).not.toHaveBeenCalled();
    Object.defineProperty(list, 'scrollTop', {
      configurable: true,
      get: () => 0,
      set: (v: number) => order.push(`scrollTop=${v}`),
    });
    scrollIntoView.mockImplementation(() => order.push('scrollIntoView'));
    openTab('pages');
    return list;
  }

  it('FE-STUDIO-KEPT-005: restores the offset first, then brings an off-screen current page into view', () => {
    const order: string[] = [];
    leaveAndReturn(() => [500, 540], order);

    expect(order).toEqual(['scrollTop=220', 'scrollIntoView']);
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest', behavior: 'instant' });
  });

  it('FE-STUDIO-KEPT-006: leaves the list alone when the current page is already visible', () => {
    const order: string[] = [];
    leaveAndReturn(() => [10, 50], order);

    expect(order).toEqual(['scrollTop=220']);
    expect(scrollIntoView).not.toHaveBeenCalled();
  });
});
