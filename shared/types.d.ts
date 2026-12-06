export type LooseObject = Record<string, unknown>;
export type Merge<T, U> = T extends unknown ? Omit<T, keyof U> & U : never;
export type Equal<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2
    ? true
    : false;
type EventType<T extends EventTarget, U = keyof T> = U extends `on${infer K}`
  ? K
  : never;
type EventInfer<R> = <T extends EventTarget, K extends EventType<T>>(
  target: T,
  type: K,
  listener: (
    ev: `on${K}` extends infer P extends Extract<keyof T, string>
      ? //eslint-disable-next-line @typescript-eslint/no-explicit-any -- Required for inferring event handler parameters
        T[P] & {} extends infer F extends (...args: any) => any
        ? Parameters<F>[0]
        : never
      : never,
  ) => void,
  options?: boolean | AddEventListenerOptions,
) => R;
