/**
 * The refresh token's secure storage in the Android app (#72, #93).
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

const { secureTokenStorage } = await import('./secureStorage.ts');

afterEach(() => {
  native.values.clear();
  native.calls.length = 0;
});

describe('secureTokenStorage', () => {
  it('no saved token → load() answers undefined (no hang, #93)', async () => {
    await expect(secureTokenStorage.load()).resolves.toBeUndefined();
    expect(native.calls).not.toContain('then');
  }, 2000);

  it('save, load, clear', async () => {
    await secureTokenStorage.save('refresh.1.x');
    await expect(secureTokenStorage.load()).resolves.toBe('refresh.1.x');
    await secureTokenStorage.clear();
    await expect(secureTokenStorage.load()).resolves.toBeUndefined();
    await expect(secureTokenStorage.clear()).resolves.toBeUndefined(); // nothing to remove: fine
    expect(native.calls).not.toContain('then');
  }, 2000);
});
