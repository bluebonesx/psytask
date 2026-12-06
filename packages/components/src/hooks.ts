import { getCurrentScene, on } from 'psytask';
import type { EventInfer, LooseObject } from 'shared/types';
import { ERR, error_normalize, modify } from 'shared/utils';
import van, { type State } from 'vanjs-core';
import { noreactive, reactive } from 'vanjs-ext';

/**
 * Add listener on `show` and cleanup on `close`
 *
 * @example
 *
 * Basic usage
 *
 * ```ts
 * const Comp = (props: {}) => {
 *   useEventListener(document, 'keydown', (e) => {});
 *   return '';
 * };
 * ```
 */
export const useEventListener: EventInfer<void> = (...e) => {
  const ctx = getCurrentScene().on('show', () => ctx.once('close', on(...e)));
};
/**
 * Reset data on `show`
 *
 * @example
 *
 * Basic usage
 *
 * ```ts
 * const Comp = (props: {}) => {
 *   const data = useSceneData(() => ({ count: 0, key: '' }));
 *   useEventListener(document, 'keydown', (e) => {
 *     data.set({ key: e.key });
 *     data.get().count++;
 *   });
 *   return { node: '', data: data.get };
 * };
 * ```
 */
export const useSceneData = <T extends LooseObject>(defaults: () => T) => {
  let data: T;
  getCurrentScene().on('show', () => (data = defaults()));
  return {
    set: (patch: Partial<T>): T => modify(data, patch),
    get: () => data,
  };
};

let dpr: State<number>;
/** {@link devicePixelRatio} */
export const useDevicePixelRatio = () => {
  if (dpr) return dpr;

  dpr = van.state(devicePixelRatio);
  let cleanup: () => void;
  van.derive(() => {
    cleanup?.();
    cleanup = on(
      matchMedia(`(resolution: ${dpr.val}dppx)`),
      'change',
      () => (dpr.val = devicePixelRatio),
    );
  });
  return dpr;
};

type MaybeGetter<T> = T | (() => T);
/** {@link window.fetch} */
export const useFetch = (
  getterOrUrlOrInit: MaybeGetter<
    string | (Parameters<typeof fetch>[1] & { url: string })
  >,
) => {
  const options = van.derive(() => {
    const urlOrInit =
      typeof getterOrUrlOrInit === 'function'
        ? getterOrUrlOrInit()
        : getterOrUrlOrInit;
    return typeof urlOrInit === 'string' ? { url: urlOrInit } : urlOrInit;
  });
  const store = reactive<
    | { status: 'waiting'; loading: true }
    | { status: 'loading'; loading: true; total: number; loaded: number }
    | { status: 'success'; loading: false; data: Blob }
    | { status: 'failed'; loading: false; error: Error }
  >({ status: 'waiting', loading: true });

  van.derive(async () => {
    const opts = options.val;
    modify(store, { status: 'waiting', loading: true });

    try {
      const res = await fetch(opts.url, opts);
      if (!res.ok) ERR(`Failed to fetch ${opts.url}: ${res.status}`);
      if (res.body == null) ERR(`no response body for ${opts.url}`);

      // no progress
      const cl = res.headers.get('Content-Length');
      if (!cl)
        return modify(store, {
          status: 'success',
          loading: false,
          data: noreactive(await res.blob()),
        });
      const total = +cl;

      // show progress
      const reader = res.body!.getReader();
      const chunks = [];
      modify(store, { status: 'loading', loading: true, total, loaded: 0 });
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        //@ts-expect-error store type has been narrowing
        store.loaded += value.length;
      }
      modify(store, {
        status: 'success',
        loading: false,
        data: noreactive(new Blob(chunks)),
      });
    } catch (error) {
      modify(store, {
        status: 'failed',
        loading: false,
        error: noreactive(error_normalize(error)),
      });
    }
  });

  return store;
};
