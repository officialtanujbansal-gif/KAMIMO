// Polyfill for node:async_hooks / AsyncLocalStorage in browser client environments
// and safe fallbacks for TanStack Start storage and event contexts

const GLOBAL_STORAGE_KEY = Symbol.for("tanstack-start:start-storage-context");
const GLOBAL_EVENT_STORAGE_KEY = Symbol.for("tanstack-start:event-storage");

export function createFallbackStartContext() {
  let req: Request = {} as unknown as Request;
  try {
    if (typeof Request !== "undefined") {
      const href =
        typeof window !== "undefined" && window.location?.href
          ? window.location.href
          : "http://localhost:3000/";
      req = new Request(href);
    }
  } catch {
    req = {
      url: "http://localhost:3000/",
      method: "GET",
      headers: typeof Headers !== "undefined" ? new Headers() : {},
    } as unknown as Request;
  }

  return {
    getRouter: () =>
      typeof window !== "undefined"
        ? (window as unknown as { __TSR_ROUTER__?: unknown }).__TSR_ROUTER__
        : undefined,
    request: req,
    startOptions: {},
    contextAfterGlobalMiddlewares: {},
    executedRequestMiddlewares: new Set(),
    handlerType: "router" as const,
    requestAssets: {},
  };
}

export function createFallbackEventContext() {
  const reqHeaders = typeof Headers !== "undefined" ? new Headers() : new Map<string, string>();
  const resHeaders = typeof Headers !== "undefined" ? new Headers() : new Map<string, string>();
  let req: Request;
  try {
    req =
      typeof Request !== "undefined"
        ? new Request(
            typeof window !== "undefined" && window.location?.href
              ? window.location.href
              : "http://localhost:3000/",
            reqHeaders instanceof Headers ? { headers: reqHeaders } : undefined,
          )
        : ({
            headers: reqHeaders,
            method: "GET",
            url: "http://localhost:3000/",
          } as unknown as Request);
  } catch {
    req = {
      headers: reqHeaders,
      method: "GET",
      url: "http://localhost:3000/",
    } as unknown as Request;
  }

  const res = {
    status: 200,
    statusText: "OK",
    headers: resHeaders,
  };

  const h3Event = {
    req,
    res,
    node: {
      req,
      res: {
        statusCode: 200,
        statusMessage: "OK",
        setHeader(name: string, val: string) {
          resHeaders.set(name, val);
        },
        getHeader(name: string) {
          return resHeaders.get(name);
        },
        removeHeader(name: string) {
          resHeaders.delete(name);
        },
        getHeaders() {
          return Object.fromEntries(resHeaders.entries());
        },
      },
    },
    context: {},
  };

  return { h3Event };
}

const fallbackStartContext = createFallbackStartContext();
const fallbackEventContext = createFallbackEventContext();

export class AsyncLocalStorage<T = unknown> {
  private store: T | undefined = undefined;
  private defaultStore: T | undefined = undefined;

  constructor(defaultStore?: T) {
    this.defaultStore = defaultStore;
  }

  getStore(): T | undefined {
    if (this.store !== undefined) {
      return this.store;
    }
    return this.defaultStore;
  }

  run<R, A extends unknown[]>(store: T, callback: (...args: A) => R, ...args: A): R {
    const previous = this.store;
    this.store = store;
    try {
      return callback(...args);
    } finally {
      this.store = previous;
    }
  }

  exit<R, A extends unknown[]>(callback: (...args: A) => R, ...args: A): R {
    const previous = this.store;
    this.store = undefined;
    try {
      return callback(...args);
    } finally {
      this.store = previous;
    }
  }

  enterWith(store: T): void {
    this.store = store;
  }

  disable(): void {
    this.store = undefined;
  }
}

export class AsyncResource {
  constructor(
    public type: string,
    public triggerAsyncId?: number,
  ) {}
  runInAsyncScope<R, A extends unknown[]>(fn: (...args: A) => R, thisArg?: unknown, ...args: A): R {
    return fn.apply(thisArg, args);
  }
  emitDestroy(): this {
    return this;
  }
  asyncId(): number {
    return 1;
  }
  getTriggerAsyncId(): number {
    return this.triggerAsyncId ?? 0;
  }
}

export function executionAsyncId(): number {
  return 1;
}

export function triggerAsyncId(): number {
  return 0;
}

// Ensure globalThis and window have ALS and global storage symbols defined
function setupGlobals(target: typeof globalThis | (Window & typeof globalThis)) {
  const obj = target as unknown as {
    AsyncLocalStorage?: typeof AsyncLocalStorage;
    process?: { env?: Record<string, string> };
    [key: symbol]: unknown;
  };

  try {
    if (!obj.AsyncLocalStorage) {
      obj.AsyncLocalStorage = AsyncLocalStorage;
    }
    if (!obj.process) {
      obj.process = { env: {} };
    }
    if (!obj[GLOBAL_STORAGE_KEY]) {
      obj[GLOBAL_STORAGE_KEY] = new AsyncLocalStorage(fallbackStartContext);
    }
    if (!obj[GLOBAL_EVENT_STORAGE_KEY]) {
      obj[GLOBAL_EVENT_STORAGE_KEY] = new AsyncLocalStorage(fallbackEventContext);
    }
  } catch {
    // Ignore read-only global assignment restrictions in sandboxed realms
  }
}

if (typeof globalThis !== "undefined") {
  setupGlobals(globalThis);
}

if (typeof window !== "undefined") {
  setupGlobals(window);
}

export default {
  AsyncLocalStorage,
  AsyncResource,
  executionAsyncId,
  triggerAsyncId,
};
