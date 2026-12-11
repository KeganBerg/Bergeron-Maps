import { beforeEach, describe, expect, it } from 'vitest';
import { NOTE_LIMIT, cleanNote, readNote, saveNote } from './mapNotes';

describe('map notes', () => {
  beforeEach(() => localStorage.clear());

  it('keeps one note per map', () => {
    saveNote('a', 'VIN 1HGCM82633A004352, blue Civic');
    saveNote('b', 'Keys in box 4');
    expect(readNote('a')).toBe('VIN 1HGCM82633A004352, blue Civic');
    expect(readNote('b')).toBe('Keys in box 4');
    expect(readNote('c')).toBe('');
  });

  it('cuts a note to the limit, counting each character once', () => {
    expect(cleanNote('x'.repeat(NOTE_LIMIT + 20))).toHaveLength(NOTE_LIMIT);
    // A Chinese or emoji note isn't cut in the middle of a character.
    expect([...cleanNote('车'.repeat(200))]).toHaveLength(NOTE_LIMIT);
    expect([...cleanNote('🚗'.repeat(200))]).toHaveLength(NOTE_LIMIT);
  });

  it('forgets an erased note', () => {
    saveNote('a', 'something');
    saveNote('a', '   ');
    expect(localStorage.length).toBe(0);
    expect(readNote('a')).toBe('');
  });
});
