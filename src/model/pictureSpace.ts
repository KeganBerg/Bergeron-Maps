import { SUPPORT_EMAIL } from '../support';

/**
 * Each company has an allowance of file storage for map pictures (100 MB unless an admin changes
 * it). The database refuses new pictures once it is used up (migration 20261208000000); these are
 * the words people see about it. No React here, so it can be unit tested.
 */
export interface PictureSpace {
  usedBytes: number;
  limitBytes: number;
}

const MB = 1024 * 1024;

/** Sizes in whole megabytes, as people think of them ("34 MB"). Anything under 1 MB but not empty reads "under 1 MB". */
export function megabytes(bytes: number): string {
  if (bytes > 0 && bytes < MB) return 'under 1 MB';
  return `${Math.round(bytes / MB).toLocaleString('en-US')} MB`;
}

/** The allowance in whole megabytes, as admins type it. */
export const limitInMb = (space: PictureSpace) => Math.round(space.limitBytes / MB);

/** One quiet line: "Map pictures use 34 MB of 100 MB." */
export const pictureSpaceLine = (space: PictureSpace) =>
  `Map pictures use ${megabytes(space.usedBytes)} of ${megabytes(space.limitBytes)}.`;

/** At or past 90%: the admin's To do list says so before customers are refused. */
export const nearlyFull = (space: PictureSpace) => space.usedBytes >= space.limitBytes * 0.9;

export const isFull = (space: PictureSpace) => space.usedBytes >= space.limitBytes;

/** Thrown when a picture can't be stored because the company's picture space is used up. */
export class PictureSpaceFullError extends Error {
  constructor(space: PictureSpace) {
    super(
      `Your company has used all ${megabytes(space.limitBytes)} of its space for map pictures, so this picture can’t be stored. ` +
        `Contact ${SUPPORT_EMAIL} for more space.`,
    );
    this.name = 'PictureSpaceFullError';
  }
}
