import { describe, expect, it } from 'vitest';
import { supabaseOrigins } from './dsn';

describe('supabaseOrigins', () => {
  it('limits the page to our own Supabase project', () => {
    expect(supabaseOrigins('https://abcd.supabase.co')).toEqual({
      https: 'https://abcd.supabase.co',
      wss: 'wss://abcd.supabase.co',
    });
  });
  it('falls back to any Supabase host when the build has no usable address', () => {
    const any = { https: 'https://*.supabase.co', wss: 'wss://*.supabase.co' };
    expect(supabaseOrigins(undefined)).toEqual(any);
    expect(supabaseOrigins('not a url')).toEqual(any);
    expect(supabaseOrigins('https://evil.example.com')).toEqual(any);
  });
});
