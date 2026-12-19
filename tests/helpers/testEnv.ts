import { createServer, type ViteDevServer } from 'vite';

export function installMemoryLocalStorage() {
  const store = new Map<string, string>();
  const storage: Storage = {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };

  Object.defineProperty(globalThis, 'localStorage', {
    value: storage,
    configurable: true,
    writable: true,
  });

  if (typeof (globalThis as any).window === 'undefined') {
    Object.defineProperty(globalThis, 'window', {
      value: globalThis,
      configurable: true,
      writable: true,
    });
  }

  return storage;
}

export async function createViteTestLoader(): Promise<{
  server: ViteDevServer;
  load: <T = any>(modulePath: string) => Promise<T>;
  close: () => Promise<void>;
}> {
  const server = await createServer({
    server: { middlewareMode: true },
    appType: 'custom',
    optimizeDeps: { noDiscovery: true },
    logLevel: 'silent',
  });

  return {
    server,
    load: async <T = any>(modulePath: string) => {
      return (await server.ssrLoadModule(modulePath)) as T;
    },
    close: async () => {
      await server.close();
    },
  };
}
