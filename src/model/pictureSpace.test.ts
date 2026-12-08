import { describe, expect, it } from 'vitest';
import { isFull, limitInMb, megabytes, nearlyFull, PictureSpaceFullError, pictureSpaceLine } from './pictureSpace';

const MB = 1024 * 1024;

describe('picture space words', () => {
  it('shows sizes in whole megabytes', () => {
    expect(megabytes(0)).toBe('0 MB');
    expect(megabytes(200 * 1024)).toBe('under 1 MB');
    expect(megabytes(34.4 * MB)).toBe('34 MB');
    expect(megabytes(2048 * MB)).toBe('2,048 MB');
  });

  it('says what is used in one line', () => {
    expect(pictureSpaceLine({ usedBytes: 34 * MB, limitBytes: 100 * MB })).toBe('Map pictures use 34 MB of 100 MB.');
    expect(limitInMb({ usedBytes: 0, limitBytes: 250 * MB })).toBe(250);
  });

  it('is nearly full from 90%, and full once the allowance is reached', () => {
    const space = (used: number) => ({ usedBytes: used * MB, limitBytes: 100 * MB });
    expect(nearlyFull(space(89))).toBe(false);
    expect(nearlyFull(space(90))).toBe(true);
    expect(isFull(space(99))).toBe(false);
    expect(isFull(space(100))).toBe(true);
    expect(isFull(space(120))).toBe(true);
  });

  it('tells people plainly why a picture wasn’t added and who to ask', () => {
    const e = new PictureSpaceFullError({ usedBytes: 101 * MB, limitBytes: 100 * MB });
    expect(e.message).toBe(
      'Your company has used all 100 MB of its space for map pictures, so this picture can’t be stored. Contact support@bergeronmaps.com for more space.',
    );
  });
});
