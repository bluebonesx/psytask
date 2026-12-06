import { ReactiveSymbol, type Component } from 'psytask';
import type { LooseObject } from 'shared/types';
import { hasOwn, isObject, modify } from 'shared/utils';
import { noreactive, reactive } from 'vanjs-ext';

const shallowReactiveHandler: ProxyHandler<Record<string | symbol, unknown>> = {
  get: (target, prop) => (
    hasOwn(target, prop) || (target[prop] = void 0), // add prop to be tracked
    target[prop]
  ),
  set: (target, prop, value) =>
    (target[prop] = isObject(value) ? noreactive(value) : value) || 1,
};
const shallowReactive = (obj: LooseObject) =>
  modify(new Proxy(reactive({}), shallowReactiveHandler), obj);
/** Bind component with VanJs reactive system */
export const mark = <T extends Component>(comp: T): T =>
  modify(comp, { [ReactiveSymbol]: shallowReactive });
