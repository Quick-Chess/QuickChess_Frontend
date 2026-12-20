import { describe, expect, it } from 'vitest';
import { TimeoutError, withTimeout } from './timeout.ts';

describe('withTimeout (#93)', () => {
  it('passes the answer through when it comes in time', async () => {
    await expect(withTimeout(Promise.resolve(42), 100)).resolves.toBe(42);
  });

  it('a promise that never settles → TimeoutError', async () => {
    await expect(withTimeout(new Promise(() => {}), 20, 'Storage')).rejects.toBeInstanceOf(
      TimeoutError,
    );
  });

  it('passes a rejection through', async () => {
    await expect(withTimeout(Promise.reject(new Error('no')), 100)).rejects.toThrow('no');
  });
});
