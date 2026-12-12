import { describe, expect, it } from 'vitest';
import { addFiles, asJpgName, fileSize, fileType, refusedFilesProblem, shrunkSize } from './ticketFiles';

const MB = 1024 * 1024;
const f = (name: string, size = 1000, type = '') => ({ name, size, type });

describe('ticket files', () => {
  it('takes pictures and PDFs, by type or, when the browser gives none, by ending', () => {
    expect(fileType(f('a.png', 1, 'image/png'))).toBe('image/png');
    expect(fileType(f('Report.PDF'))).toBe('application/pdf');
    expect(fileType(f('photo.jpeg', 1, 'application/octet-stream'))).toBe('image/jpeg');
    expect(fileType(f('photo.heic', 1, 'image/heic'))).toBeNull();
    expect(fileType(f('run.exe', 1, 'application/x-msdownload'))).toBeNull();
    expect(fileType(f('notes.png', 1, 'text/plain'))).toBeNull();
  });

  it('adds up to three files and says why one was left out', () => {
    const one = addFiles([], [f('a.png', 10, 'image/png'), f('b.zip', 10, 'application/zip')]);
    expect(one.files.map((x) => x.name)).toEqual(['a.png']);
    expect(one.problem).toBe('b.zip can’t be added. Add a picture (PNG, JPG, WebP or GIF) or a PDF.');
    const many = addFiles(one.files, [f('b.pdf'), f('c.pdf'), f('d.pdf')]);
    expect(many.files).toHaveLength(3);
    expect(many.problem).toBe('You can add up to 3 files.');
  });

  it('refuses a PDF or GIF over 5 MB but keeps a big photo, which is made smaller before it uploads', () => {
    expect(addFiles([], [f('scan.pdf', 6 * MB)]).problem).toBe('scan.pdf is bigger than 5 MB. Add a smaller file.');
    expect(addFiles([], [f('loop.gif', 6 * MB, 'image/gif')]).files).toHaveLength(0);
    expect(addFiles([], [f('photo.jpg', 8 * MB, 'image/jpeg')]).files).toHaveLength(1);
  });

  it('writes sizes plainly', () => {
    expect(fileSize(200)).toBe('1 KB');
    expect(fileSize(240 * 1024)).toBe('240 KB');
    expect(fileSize(1.25 * MB)).toBe('1.3 MB');
    expect(fileSize(5 * MB)).toBe('5 MB');
  });

  it('redraws only big pictures, at most 2,000 pixels on the long side', () => {
    expect(shrunkSize(1200, 800, 300 * 1024)).toBeNull();
    expect(shrunkSize(4032, 3024, 3 * MB)).toEqual({ width: 2000, height: 1500 });
    expect(shrunkSize(1400, 900, 2 * MB)).toEqual({ width: 1400, height: 900 });
    expect(asJpgName('Screen Shot.png')).toBe('Screen Shot.jpg');
    expect(asJpgName('.png')).toBe('picture.jpg');
  });

  it('says why Storage refused a file', () => {
    expect(refusedFilesProblem({ usedBytes: 25 * MB, limitBytes: 25 * MB, addedToday: 1 })).toMatch(
      /space for ticket files \(25 MB\) is full/,
    );
    expect(refusedFilesProblem({ usedBytes: 0, limitBytes: 25 * MB, addedToday: 20 })).toMatch(/added 20 files today/);
    expect(refusedFilesProblem(null)).toMatch(/Check your connection/);
  });
});
