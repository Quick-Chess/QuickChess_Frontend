import { describe, expect, it } from 'vitest';
import { parseBackendUrl } from './env.ts';

describe('parseBackendUrl', () => {
  it('unset or empty → undefined (development)', () => {
    expect(parseBackendUrl(undefined)).toBeUndefined();
    expect(parseBackendUrl('  ')).toBeUndefined();
  });

  it('an http(s) address, without trailing slashes', () => {
    expect(parseBackendUrl('https://chess-api.example.com//')).toBe(
      'https://chess-api.example.com',
    );
    expect(parseBackendUrl('http://localhost:3000')).toBe('http://localhost:3000');
  });

  it('anything else is refused', () => {
    expect(() => parseBackendUrl('chess-api.example.com')).toThrow(/NEXT_PUBLIC_BACKEND_URL/);
    expect(() => parseBackendUrl('ftp://chess-api.example.com')).toThrow(/http\(s\)/);
  });
});
