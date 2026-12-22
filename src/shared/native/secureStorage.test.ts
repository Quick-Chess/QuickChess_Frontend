/**
 * Deleting the refresh token that apps from before cookies kept in secure storage (#136; #72, #93).
 *
 * The mock behaves like a real Capacitor plugin object: it answers EVERY property with a native
 * method, including `then`, and a method the native side doesn't have never answers. Returning
 * such an object from an async function made the app wait forever at start (#93).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

const native = vi.hoisted(() => ({
  values: new Map<string, string>(),
  calls: [] as string[],
}));

vi.mock('capacitor-secure-storage-plugin', () => {
  const methods: Record<string, (options: { key: string; value?: string }) => Promise<unknown>> = {
    get: async ({ key }) => {
      const value = native.values.get(key);
      if (value === undefined) throw new Error('Item with given key does not exist');
      return { value };
    },
    set: async ({ key, value }) => {
      native.values.set(key, value!);
      return { value: true };
    },
    remove: async ({ key }) => {
      if (!native.values.delete(key)) throw new Error('Item with given key does not exist');
      return { value: true };
    },
  };
  // Like Capacitor's registerPlugin proxy: any name is a "native method".
  const SecureStoragePlugin = new Proxy(
    {},
    {
      get: (_target, name: string) => (options: { key: string; value?: string }) => {
        native.calls.push(name);
        const method = methods[name];
        return method ? method(options) : new Promise(() => {}); // unknown method: no answer, ever
      },
    },
  );
  return { SecureStoragePlugin };
});

const { forgetOldRefreshToken } = await import('./secureStorage.ts');

afterEach(() => {
  native.values.clear();
  native.calls.length = 0;
});

describe('forgetOldRefreshToken', () => {
  it('deletes the old refresh token', async () => {
    native.values.set('qc.refreshToken', 'refresh.1.x');
    native.values.set('something.else', 'kept');
    await forgetOldRefreshToken();
    expect(native.values.has('qc.refreshToken')).toBe(false);
    expect(native.values.get('something.else')).toBe('kept');
    expect(native.calls).toEqual(['remove']);
  });

  it('none stored (the usual case): resolves, never throws or hangs (#93)', async () => {
    await expect(forgetOldRefreshToken()).resolves.toBeUndefined();
  });
});
