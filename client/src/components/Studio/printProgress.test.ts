/**
 * FE-STUDIO-PRINTPROGRESS-001
 *
 * The count of preparing the print view never goes back down.
 */
import { describe, expect, it } from 'vitest';

import { preparingCount } from './printProgress';

describe('preparingCount', () => {
  it('FE-STUDIO-PRINTPROGRESS-001 carries the second pass on from the first instead of starting again', () => {
    const shown: string[] = [];
    const count = preparingCount((done, total) => shown.push(`${done}/${total}`));
    count.load(1, 4);
    count.load(4, 4);
    count.bake(1, 3);
    count.bake(3, 3);
    expect(shown).toEqual(['1/8', '4/8', '5/7', '7/7']);
    const done = shown.map((s) => Number(s.split('/')[0]));
    expect(done).toEqual([...done].sort((a, b) => a - b));
  });
});
