import type { BookElement, BookFrame, BookSpread } from '@trek/shared';
import { bookShapeElementSchema } from '@trek/shared';
import { describe, expect, it } from 'vitest';

import { MIN_FRAME_MM, boxOf, mapFrame, marqueeHits, rectBetween, resizeBox } from './studioGestures';

const base = { x: 10, y: 10, w: 40, h: 20 };

describe('resizeBox', () => {
  it('moves the dragged edges and keeps the opposite ones', () => {
    expect(resizeBox(base, 'se', { dx: 10, dy: 5 }, false)).toEqual({ x: 10, y: 10, w: 50, h: 25 });
    expect(resizeBox(base, 'nw', { dx: 10, dy: 5 }, false)).toEqual({ x: 20, y: 15, w: 30, h: 15 });
    expect(resizeBox(base, 'e', { dx: 10, dy: 99 }, false)).toEqual({ x: 10, y: 10, w: 50, h: 20 });
    expect(resizeBox(base, 'n', { dx: 99, dy: -10 }, false)).toEqual({ x: 10, y: 0, w: 40, h: 30 });
  });

  it('never turns a box inside out, stopping at the minimum against the fixed edge', () => {
    expect(resizeBox(base, 'w', { dx: 100, dy: 0 }, false)).toEqual({
      x: 50 - MIN_FRAME_MM,
      y: 10,
      w: MIN_FRAME_MM,
      h: 20,
    });
    expect(resizeBox(base, 's', { dx: 0, dy: -100 }, false).h).toBe(MIN_FRAME_MM);
  });

  it('keeps the proportions with Shift, led by the larger move', () => {
    expect(resizeBox(base, 'se', { dx: 40, dy: 0 }, true)).toEqual({ x: 10, y: 10, w: 80, h: 40 });
    expect(resizeBox(base, 'se', { dx: 0, dy: 20 }, true)).toEqual({ x: 10, y: 10, w: 80, h: 40 });
    const nw = resizeBox(base, 'nw', { dx: -40, dy: 0 }, true);
    expect(nw).toEqual({ x: -30, y: -10, w: 80, h: 40 });
  });

  it('grows the other side about the middle on an edge handle with Shift', () => {
    expect(resizeBox(base, 'e', { dx: 40, dy: 0 }, true)).toEqual({ x: 10, y: 0, w: 80, h: 40 });
    expect(resizeBox(base, 's', { dx: 0, dy: 20 }, true)).toEqual({ x: -10, y: 10, w: 80, h: 40 });
  });

  it('holds the minimum on both sides when the proportions are kept', () => {
    const tiny = resizeBox(base, 'se', { dx: -100, dy: -100 }, true);
    expect(tiny.h).toBeGreaterThanOrEqual(MIN_FRAME_MM);
    expect(tiny.w / tiny.h).toBeCloseTo(2);
  });
});

describe('resizeBox from the centre', () => {
  const centre = { x: base.x + base.w / 2, y: base.y + base.h / 2 };
  const centreOf = (b: BookFrame) => ({ x: (b.x ?? 0) + (b.w ?? 0) / 2, y: (b.y ?? 0) + (b.h ?? 0) / 2 });

  it('moves the opposite edge as well on every handle, keeping the centre', () => {
    expect(resizeBox(base, 'e', { dx: 10, dy: 99 }, { fromCenter: true })).toEqual({ x: 0, y: 10, w: 60, h: 20 });
    expect(resizeBox(base, 'w', { dx: -10, dy: 99 }, { fromCenter: true })).toEqual({ x: 0, y: 10, w: 60, h: 20 });
    expect(resizeBox(base, 's', { dx: 99, dy: 5 }, { fromCenter: true })).toEqual({ x: 10, y: 5, w: 40, h: 30 });
    expect(resizeBox(base, 'n', { dx: 99, dy: -5 }, { fromCenter: true })).toEqual({ x: 10, y: 5, w: 40, h: 30 });
    for (const handle of ['nw', 'ne', 'se', 'sw'] as const) {
      const box = resizeBox(base, handle, { dx: 6, dy: -4 }, { fromCenter: true });
      expect(centreOf(box)).toEqual(centre);
    }
    expect(resizeBox(base, 'se', { dx: 10, dy: 5 }, { fromCenter: true })).toEqual({ x: 0, y: 5, w: 60, h: 30 });
    expect(resizeBox(base, 'nw', { dx: -10, dy: -5 }, { fromCenter: true })).toEqual({ x: 0, y: 5, w: 60, h: 30 });
    expect(resizeBox(base, 'ne', { dx: 10, dy: -5 }, { fromCenter: true })).toEqual({ x: 0, y: 5, w: 60, h: 30 });
    expect(resizeBox(base, 'sw', { dx: -10, dy: 5 }, { fromCenter: true })).toEqual({ x: 0, y: 5, w: 60, h: 30 });
  });

  it('keeps the proportions about the centre with both modifiers', () => {
    expect(resizeBox(base, 'se', { dx: 20, dy: 0 }, { keepAspect: true, fromCenter: true })).toEqual({
      x: -10,
      y: 0,
      w: 80,
      h: 40,
    });
    expect(resizeBox(base, 'nw', { dx: 0, dy: -10 }, { keepAspect: true, fromCenter: true })).toEqual({
      x: -10,
      y: 0,
      w: 80,
      h: 40,
    });
    // An edge handle grows the other axis too, about the middle.
    expect(resizeBox(base, 'e', { dx: 20, dy: 0 }, { keepAspect: true, fromCenter: true })).toEqual({
      x: -10,
      y: 0,
      w: 80,
      h: 40,
    });
  });

  it('holds the minimum on both axes about the centre', () => {
    const flat = resizeBox(base, 'se', { dx: -100, dy: -100 }, { fromCenter: true });
    expect(flat).toEqual({
      x: centre.x - MIN_FRAME_MM / 2,
      y: centre.y - MIN_FRAME_MM / 2,
      w: MIN_FRAME_MM,
      h: MIN_FRAME_MM,
    });
    const held = resizeBox(base, 'se', { dx: -100, dy: -100 }, { keepAspect: true, fromCenter: true });
    expect(held.h).toBeGreaterThanOrEqual(MIN_FRAME_MM);
    expect(held.w / held.h).toBeCloseTo(2);
    expect(centreOf(held)).toEqual(centre);
  });

  it('treats the options object like the old boolean when only the aspect is asked for', () => {
    expect(resizeBox(base, 'se', { dx: 40, dy: 0 }, { keepAspect: true })).toEqual(
      resizeBox(base, 'se', { dx: 40, dy: 0 }, true)
    );
    expect(resizeBox(base, 'e', { dx: 10, dy: 0 }, {})).toEqual(resizeBox(base, 'e', { dx: 10, dy: 0 }, false));
  });
});

describe('resizeBox, every modifier combination', () => {
  const by = { dx: 12, dy: 6 };
  const centre = { x: 30, y: 20 };
  const middle = (b: BookFrame) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });

  it.each(['nw', 'ne', 'se', 'sw', 'n', 'e', 's', 'w'] as const)(
    '%s: plain and Shift keep the opposite side, Alt keeps the centre',
    (h) => {
      const plain = resizeBox(base, h, by, { keepAspect: false, fromCenter: false });
      const aspect = resizeBox(base, h, by, { keepAspect: true, fromCenter: false });
      const centred = resizeBox(base, h, by, { keepAspect: false, fromCenter: true });
      const both = resizeBox(base, h, by, { keepAspect: true, fromCenter: true });
      // The side opposite the handle stays put unless Alt is held.
      if (h.includes('e')) expect(plain.x).toBe(base.x);
      if (h.includes('w')) expect(plain.x + plain.w).toBe(base.x + base.w);
      if (h.includes('s')) expect(plain.y).toBe(base.y);
      if (h.includes('n')) expect(plain.y + plain.h).toBe(base.y + base.h);
      expect(aspect.w / aspect.h).toBeCloseTo(2);
      expect(both.w / both.h).toBeCloseTo(2);
      expect(middle(centred)).toEqual(centre);
      expect(middle(both)).toEqual(centre);
      // Alt reaches twice as far as the same drag without it.
      expect(centred.w - base.w).toBeCloseTo(2 * (h.length === 1 && 'ns'.includes(h) ? 0 : plain.w - base.w));
    }
  );

  it('holds the minimum for all four combinations', () => {
    const squeeze = { dx: -500, dy: -500 };
    for (const keepAspect of [false, true]) {
      for (const fromCenter of [false, true]) {
        const box = resizeBox(base, 'se', squeeze, { keepAspect, fromCenter });
        expect(box.w, `${keepAspect} ${fromCenter}`).toBeGreaterThanOrEqual(MIN_FRAME_MM);
        expect(box.h, `${keepAspect} ${fromCenter}`).toBeGreaterThanOrEqual(MIN_FRAME_MM);
      }
    }
  });
});

describe('resizing a group or a multi-selection about its centre', () => {
  // The same steps the pointer handler takes: one box around the frames, resized, every frame carried along.
  const members: BookFrame[] = [
    { x: 10, y: 10, w: 20, h: 10 },
    { x: 50, y: 30, w: 20, h: 10 },
  ];
  const resizeAll = (handle: Parameters<typeof resizeBox>[1], by: { dx: number; dy: number }, keepAspect = false) => {
    const group = boxOf(members);
    const box = resizeBox(group, handle, by, { keepAspect, fromCenter: true });
    return { group, box, moved: members.map((f) => mapFrame(f, group, box)) };
  };

  it('scales every member about the centre of the group box', () => {
    const { group, box, moved } = resizeAll('se', { dx: 12, dy: 6 });
    expect(group).toEqual({ x: 10, y: 10, w: 60, h: 30 });
    expect(box).toEqual({ x: -2, y: 4, w: 84, h: 42 });
    expect(boxOf(moved)).toEqual(box);
    expect(moved[0]).toEqual({ x: -2, y: 4, w: 28, h: 14 });
    expect(moved[1]).toEqual({ x: 54, y: 32, w: 28, h: 14 });
    // The group's centre did not move.
    expect(box.x + box.w / 2).toBe(group.x + group.w / 2);
    expect(box.y + box.h / 2).toBe(group.y + group.h / 2);
  });

  it('keeps the group in proportion with Shift as well', () => {
    const { box, moved } = resizeAll('e', { dx: 15, dy: 0 }, true);
    expect(box.w / box.h).toBeCloseTo(2);
    expect(box.x + box.w / 2).toBe(40);
    expect(box.y + box.h / 2).toBe(25);
    expect(boxOf(moved).w).toBeCloseTo(box.w);
  });

  it('stops the group box at the minimum, with the members following it down', () => {
    const { box, moved } = resizeAll('nw', { dx: 500, dy: 500 });
    expect(box.w).toBe(MIN_FRAME_MM);
    expect(box.h).toBe(MIN_FRAME_MM);
    expect(box.x + box.w / 2).toBe(40);
    for (const f of moved) {
      expect(f.w).toBeGreaterThanOrEqual(0.5);
      expect(f.h).toBeGreaterThanOrEqual(0.5);
    }
  });
});

describe('carrying frames along', () => {
  it('scales a frame inside a box with it', () => {
    const from = { x: 0, y: 0, w: 100, h: 50 };
    const to = { x: 10, y: 10, w: 200, h: 100 };
    expect(mapFrame({ x: 50, y: 25, w: 20, h: 10 }, from, to)).toEqual({ x: 110, y: 60, w: 40, h: 20 });
    expect(mapFrame(from, from, to)).toEqual(to);
  });

  it('measures the box around frames and the rectangle between two points', () => {
    expect(boxOf([base, { x: 0, y: 40, w: 5, h: 5 }])).toEqual({ x: 0, y: 10, w: 50, h: 35 });
    expect(rectBetween(30, 40, 10, 5)).toEqual({ x: 10, y: 5, w: 20, h: 35 });
  });
});

describe('marqueeHits', () => {
  const el = (id: string, x: number, y: number, w: number, h: number, over: Partial<BookElement> = {}) =>
    bookShapeElementSchema.parse({ id, kind: 'shape', frame: { x, y, w, h }, shape: 'rect', ...over }) as BookElement;
  const spread = {
    id: 'sp',
    role: 'inner',
    background: null,
    parked: [],
    entryId: null,
    elements: [
      el('bg', -3, -3, 426, 216),
      el('a', 10, 10, 20, 20),
      el('g1', 60, 10, 20, 20, { group: 'g' }),
      el('g2', 150, 150, 20, 20, { group: 'g' }),
      el('locked', 12, 12, 5, 5, { locked: true }),
      el('hidden', 12, 12, 5, 5, { hidden: true }),
    ],
  } as BookSpread;

  it('catches what it touches with its whole group, not a page-sized element around it', () => {
    expect(marqueeHits(spread, { x: 0, y: 0, w: 70, h: 40 })).toEqual(['a', 'g1', 'g2']);
  });

  it('leaves locked and hidden elements out, and a zero rectangle catches nothing', () => {
    expect(marqueeHits(spread, { x: 5, y: 5, w: 10, h: 10 })).toEqual(['a']);
    // Drawn wholly inside an element, it is the element's background case: nothing.
    expect(marqueeHits(spread, { x: 11, y: 11, w: 2, h: 2 })).toEqual([]);
    expect(marqueeHits(spread, { x: 11, y: 11, w: 0, h: 0 })).toEqual([]);
  });
});
