import {
  type MaybeGenericComponent,
  EventEmitter,
  Scene,
  createComponentAdapter,
  createTimer,
  generic,
  getCurrentScene,
} from '@psytask/core';
import { on } from 'psytask';
import type { Equal, LooseObject } from 'shared/types';
import { map } from 'shared/utils';
import van from 'vanjs-core';
import { reactive } from 'vanjs-ext';
import {
  $,
  DefaultScene,
  expect,
  expect_error,
  mock_event,
  nextFrame,
  sleep,
} from './utils';

const { button, div } = van.tags;

export const _Scene = {
  async 'get current scene'() {
    let ctx: Scene<MaybeGenericComponent>;

    // basic usage
    {
      using s = DefaultScene((p: {}) => {
        ctx = getCurrentScene();
        return '';
      });
      expect(ctx!, s);
    }

    // nested usage
    {
      using s = DefaultScene((p: {}) =>
        button({
          onclick() {
            expect_error(getCurrentScene);
          },
        }),
      );
      $(s.root, 'button').click();
    }

    // outside usage
    {
      expect_error(getCurrentScene);
    }
  },
  async 'dispose - remove DOM'() {
    const node = div();
    {
      using _ = DefaultScene((p: {}) => node);
      expect(node.isConnected);
    }
    expect(!node.isConnected);
  },
  async 'reset optional props'() {
    let currentProps: LooseObject = {};
    using s = DefaultScene(
      (p: { a: number; b?: number }) => {
        getCurrentScene().on('show', () => (currentProps = { ...p }));
        return '';
      },
      { defaultProps: { a: 1 } },
    );

    await s.show({ b: 2 });
    expect(currentProps.a, 1);
    expect(currentProps.b, 2);

    await s.show();
    expect(currentProps.a, 1);
    expect(currentProps.b, undefined);

    await s.show({ a: 0, b: 3 });
    expect(currentProps.a, 0);
    expect(currentProps.b, 3);

    await s.show();
    expect(currentProps.a, 1);
    expect(currentProps.b, undefined);
  },
  async 'listener - scene hooks'() {
    const counts = { show: 0, close: 0, frame: 0 };
    let frames = 0;
    using s = DefaultScene(
      (_: {}) => {
        getCurrentScene()
          .on('show', () => counts.show++)
          .on('close', () => counts.close++)
          .on('frame', () => counts.frame++);
        return '';
      },
      { timer: createTimer(() => ++frames > 2) },
    );
    expect(counts, { show: 0, close: 0, frame: 0 }, 1);

    await s.show();
    expect(counts.show, 1);
    expect(counts.close, 1);
    expect(counts.frame, 2);

    frames = 0;
    counts.frame = 0;
    await s.show();
    expect(counts.show, 2);
    expect(counts.close, 2);
    expect(counts.frame, 2);
  },
  async 'show - display DOM'() {
    const node = div('world');
    using s = DefaultScene((_: {}) => node);
    expect(node.isConnected);
    expect(node.textContent, 'world');
    expect(node.getBoundingClientRect().width, 0);

    const p = s.show();
    expect(node.isConnected);
    expect(node.textContent, 'world');
    expect(node.getBoundingClientRect().width > 0);

    await p;
    expect(node.isConnected);
    expect(node.textContent, 'world');
    expect(node.getBoundingClientRect().width, 0);
  },
  async 'show - multi call'() {
    const frame_times: DOMHighResTimeStamp[] = [];
    let n_frames = 0;
    using s = DefaultScene(
      (_: {}) => (
        getCurrentScene()
          .on('show', () => (n_frames = 0))
          .on('frame', (time) => frame_times.push(time)),
        ''
      ),
      { timer: createTimer(() => ++n_frames > 3) },
    );
    expect(frame_times.length, 0);
    await s.show();
    await s.show();
    await s.show();
    expect(frame_times.length, 9);
    expect(frame_times.length, new Set(frame_times).size); // no duplicate frames
  },
  async 'close - immediately'() {
    let n_frames = 0;
    const timer = createTimer(() => ++n_frames > 3);
    {
      n_frames = 0;
      await nextFrame();
      using s = DefaultScene((_: {}) => '', { timer });
      const p = s.show();
      s.close();
      const data = await p;
      expect(data.duration, 0);
    }
    {
      n_frames = 0;
      await sleep(1e2);
      using s = DefaultScene((_: {}) => '', { timer });
      const p = s.show();
      s.close();
      const data = await p;
      expect(data.duration, 0);
    }
    {
      n_frames = 0;
      await nextFrame();
      using s = DefaultScene(
        (_: {}) => {
          const ctx = getCurrentScene();
          ctx.on('show', () => ctx.close());
          return '';
        },
        { timer },
      );
      const data = await s.show();
      expect(data.duration, 0);
    }
    {
      n_frames = 0;
      await sleep(1e2);
      using s = DefaultScene(
        (_: {}) => {
          const ctx = getCurrentScene();
          ctx.on('show', () => ctx.close());
          return '';
        },
        { timer },
      );
      const data = await s.show();
      expect(data.duration, 0);
    }
  },
  async 'close - with DOM listeners'() {
    using s = DefaultScene(
      (p: {}) => {
        const ctx = getCurrentScene();
        ctx.on(
          'dispose',
          on(ctx.root, 'keydown', () => ctx.close()),
        );
        return '';
      },
      { timer: createTimer(() => false) },
    );
    const p = s.show();
    mock_event(s.root, 'mousedown');
    await nextFrame();
    expect(await Promise.race([p, Promise.resolve('timeout')]), 'timeout');

    mock_event(s.root, 'keydown');
    await nextFrame();
    await Promise.race([p, Promise.reject('timeout')]);
  },
  async 'data - start time'() {
    let start_time: DOMHighResTimeStamp;
    using s = DefaultScene((_: {}) => '', {
      timer: createTimer((t) => t - (start_time ??= t) > 100),
    });
    await sleep(100);

    // sole show: the first frame time is the start time
    {
      let start_time = NaN;
      requestAnimationFrame(
        (time) => (start_time = time) && performance.mark('s-' + time),
      );
      const data = await s.show();
      expect(data.start_time, start_time);
    }

    // delay show: frames don't overlap
    {
      const data1 = await s.show();
      await sleep(100);
      const data2 = await s.show();
      expect(data1.start_time + data1.duration < data2.start_time);
    }

    // multi show: back-to-back shows chain on the previous end frame
    {
      const data1 = await s.show();
      const data2 = await s.show();
      expect(data1.start_time + data1.duration, data2.start_time);
    }

    // rAF callback: the current frame time is the start time
    {
      let startTime = NaN,
        start_times: number[] = [];
      requestAnimationFrame((time) => {
        startTime = time;
        s.show().then(({ start_time }) => (start_times = [start_time]));
      });

      await nextFrame();
      await sleep(1e2);
      expect(start_times[0], startTime);
    }
  },
  async 'data - duration'() {
    {
      let n_frames = 0;
      using s = DefaultScene((_: {}) => '', {
        timer: createTimer(() => ++n_frames > 5),
      });

      const data1 = await s.show();
      const data2 = await s.show();
      expect(data2.start_time - data1.start_time, data1.duration);
    }

    {
      using s = DefaultScene((_: {}) => '', {
        timer: createTimer(() => false),
      });

      setTimeout(() => s.close(), 1e2);
      const data1 = await s.show();
      setTimeout(() => s.close(), 1e2);
      const data2 = await s.show();
      expect(data2.start_time - data1.start_time, data1.duration);
    }
  },
};
export const _Adapter = {
  async 'render - default props'() {
    const adapter = createComponentAdapter((e) => e);
    const { props } = adapter.render((p: { a: number }) => '', { a: 1 });
    expect(props, { a: 1 }, 1);
  },
  async 'render - normalize node'() {
    const adapter = createComponentAdapter((e) => e);

    // string
    {
      const { nodes } = adapter.render((p: {}) => 'text', {});
      expect(nodes, ['text'], 1);
    }
    {
      const { nodes } = adapter.render((p: {}) => ['text'], {});
      expect(nodes, ['text'], 1);
    }

    // element
    {
      const node = div();
      const { nodes } = adapter.render((p: {}) => node, {});
      expect(nodes.length, 1);
      expect(nodes[0], node);
    }
    {
      const node1 = div();
      const node2 = div();
      const { nodes } = adapter.render((p: {}) => [node1, node2], {});
      expect(nodes.length, 2);
      expect(nodes[0], node1);
      expect(nodes[1], node2);
    }

    // hybrid
    {
      const node = div();
      const { nodes } = adapter.render(
        (p: {}) => ({ node: [node, 'text'], data: () => ({}) }),
        {},
      );
      expect(nodes.length, 2);
      expect(nodes[0], node);
      expect(nodes[1], 'text');
    }
  },
  async 'mark - repeat mark'() {
    let props: { count: number };
    const Comp = (p: typeof props) => {
      props = p;
      return '';
    };
    const adapter = createComponentAdapter((e) => e);
    expect(
      adapter.render(adapter.mark(Comp), {
        count: 0,
      }).props.count,
      props!.count,
    );
    expect(
      adapter.render(adapter.mark(adapter.mark(Comp)), {
        count: 1,
      }).props.count,
      props!.count,
    );
    expect(
      adapter.render(adapter.mark(adapter.mark(adapter.mark(Comp))), {
        count: 2,
      }).props.count,
      props!.count,
    );
  },
  async 'mark - reactive applied once'() {
    let calls = 0;
    const adapter = createComponentAdapter((obj) => {
      calls++;
      return obj;
    });
    {
      const Comp = (_: {}) => '';
      adapter.render(Comp, {});
      expect(calls, 1);
    }
    {
      const Comp = adapter.mark((_: {}) => '');
      adapter.render(Comp, {});
      expect(calls, 2);
    }
  },
  async 'mark - cross adapter render'() {
    let a_calls = 0;
    let b_calls = 0;
    const adapterA = createComponentAdapter((obj) => {
      a_calls++;
      return obj;
    });
    const adapterB = createComponentAdapter((obj) => {
      b_calls++;
      return obj;
    });

    // marked with A, rendered by A
    {
      const Comp = adapterA.mark((_: {}) => '');
      adapterA.render(Comp, {});
      expect(a_calls, 1);
      expect(b_calls, 0);
    }
    // marked with A, rendered by B -> uses A's reactive fn
    {
      const Comp = adapterA.mark((_: {}) => '');
      adapterB.render(Comp, {});
      expect(a_calls, 2);
      expect(b_calls, 0);
    }
    // unmarked, rendered by B -> uses B's reactive fn
    {
      adapterB.render((_: {}) => '', {});
      expect(a_calls, 2);
      expect(b_calls, 1);
    }
  },
  async 'mark - cross framework nesting'() {
    const { shallowReactive, effect } = await import(
      //@ts-expect-error external module
      'https://esm.sh/@vue/reactivity@3.5.25?exports=shallowReactive,effect'
    );
    const { createStore, createEffect } = await import(
      //@ts-expect-error external module
      'https://esm.sh/@solidjs/signals@0.13.13?exports=createStore,createEffect'
    );
    const vueAdapter = createComponentAdapter(shallowReactive);
    const solidAdapter = createComponentAdapter((obj) => {
      const [state, setState] = createStore(obj);
      return new Proxy(state, {
        set: (target, prop, value) => (
          setState(() => ({ [prop]: value })),
          true
        ),
      });
    });

    const vueNode = div();
    const solidNode = div();

    const SolidChild = solidAdapter.mark((p: { value: number }) => {
      createEffect(
        () => p.value,
        (val: number) => {
          solidNode.textContent = '' + val;
        },
      );
      return solidNode;
    });

    // vue component nests a solid component with a fresh object
    const VueParent = vueAdapter.mark((p: { value: number; label: string }) => {
      const { props: p2, nodes } = solidAdapter.render(SolidChild, {
        value: p.value,
      });
      effect(() => (vueNode.textContent = p.label));
      effect(() => (p2.value = p.value));
      return [vueNode, solidNode];
    });

    const { props } = vueAdapter.render(VueParent, { value: 1, label: 'a' });
    await 0;
    expect(vueNode.textContent, 'a');
    expect(solidNode.textContent, '1');

    props.label = 'b';
    await 0;
    expect(vueNode.textContent, 'b');

    props!.value = 3;
    await 0;
    expect(solidNode.textContent, '3');
  },
  // integrate with reactivity libs
  async 'with vanjs-ext'() {
    const node = div();
    const { props } = createComponentAdapter(reactive).render(
      (p: { text: string }) => {
        van.derive(() => {
          node.textContent = p.text;
        });
        return node;
      },
      { text: 'hello' },
    );
    expect(node.textContent, 'hello');

    props.text = 'world';
    await 0;
    expect(node.textContent, 'world');
  },
  async 'with @vue/reactivity'() {
    const { shallowReactive, effect } = await import(
      //@ts-expect-error external module
      'https://esm.sh/@vue/reactivity@3.5.25?exports=shallowReactive,effect'
    );
    const node = div();
    const { props } = createComponentAdapter(shallowReactive).render(
      (p: { text: string }) => {
        effect(() => {
          node.textContent = p.text;
        });
        return node;
      },
      { text: 'hello' },
    );
    expect(node.textContent, 'hello');

    props.text = 'world';
    await 0;
    expect(node.textContent, 'world');
  },
  async 'with @solidjs/signals'() {
    const { createStore, createEffect } = await import(
      //@ts-expect-error external module
      'https://esm.sh/@solidjs/signals@0.13.13?exports=createStore,createEffect'
    );
    const node = div();
    const { props } = createComponentAdapter((obj) => {
      const [state, setState] = createStore(obj);
      return new Proxy(state, {
        set: (target, prop, value) => (
          setState(() => ({ [prop]: value })),
          true
        ),
      });
    }).render(
      (p: { text: string }) => {
        createEffect(
          () => p.text,
          (val: string) => {
            node.textContent = val;
          },
        );
        return node;
      },
      { text: 'hello' },
    );
    await 0;
    expect(node.textContent, 'hello');

    props.text = 'world';
    await 0;
    expect(node.textContent, 'world');
  },
  async 'with @preact/signals-core'() {
    const { signal, effect } = await import(
      //@ts-expect-error external module
      'https://esm.sh/@preact/signals-core@1.12.1?exports=signal,effect'
    );
    const node = div();
    const { props } = createComponentAdapter(
      (obj) =>
        new Proxy(
          map(obj, (value) => signal(value)),
          {
            get: (target, prop) => target[prop as string].value,
            set: (target, prop, value) => {
              target[prop as string].value = value;
              return true;
            },
          },
        ),
    ).render(
      (p: { text: string }) => {
        effect(() => {
          node.textContent = p.text;
        });
        return node;
      },
      { text: 'hello' },
    );
    expect(node.textContent, 'hello');

    props.text = 'world';
    await 0;
    expect(node.textContent, 'world');
  },
  async 'with mobx'() {
    const { observable, autorun } = await import(
      //@ts-expect-error external module
      'https://esm.sh/mobx@6.15.0?exports=observable,autorun'
    );
    const node = div();
    const { props } = createComponentAdapter(observable).render(
      (p: { text: string }) => {
        autorun(() => {
          node.textContent = p.text;
        });
        return node;
      },
      { text: 'hello' },
    );
    expect(node.textContent, 'hello');

    props.text = 'world';
    await 0;
    expect(node.textContent, 'world');
  },
  async 'with valtio/vanilla'() {
    const { proxy, subscribe } = await import(
      //@ts-expect-error external module
      'https://esm.sh/valtio@2.2.0/vanilla?exports=proxy,subscribe'
    );
    const node = div();
    const { props } = createComponentAdapter(proxy).render(
      (p: { text: string }) => {
        const update = () => (node.textContent = p.text);
        subscribe(p, update);
        update();
        return node;
      },
      { text: 'hello' },
    );
    expect(node.textContent, 'hello');

    props.text = 'world';
    await 0;
    expect(node.textContent, 'world');
  },
  async 'with nanostores'() {
    const { map } = await import(
      //@ts-expect-error external module
      'https://esm.sh/nanostores@0.9.5?exports=map'
    );
    const node = div();
    const { props } = createComponentAdapter(
      (obj) =>
        new Proxy(map(obj), {
          get: (target, prop) =>
            prop === 'subscribe'
              ? target.subscribe.bind(target)
              : target.get()[prop],
          set: (target, prop, value) => {
            target.setKey(prop, value);
            return true;
          },
        }),
    ).render(
      //eslint-disable-next-line @typescript-eslint/no-explicit-any -- Required for test
      (p: any) => {
        //eslint-disable-next-line @typescript-eslint/no-explicit-any -- Required for test
        p.subscribe((v: any) => (node.textContent = v.text));
        return node;
      },
      { text: 'hello' },
    );
    expect(node.textContent, 'hello');

    props.text = 'world';
    await 0;
    expect(node.textContent, 'world');
  },
};
export const _Timer = {
  async 'factory pattern'() {
    let called = 0;
    const timer_fn = createTimer(() => true);
    const timer = () => (called++, timer_fn());

    using s = DefaultScene((p: {}) => '', { timer });
    expect(called, 0); // lazy: not invoked on scene construction

    await s.show();
    expect(called, 1); // invoked once per show

    await s.show();
    expect(called, 2);
  },
  async 'on frame'() {
    const frame_count = {
      hook: 0,
      timer: 0,
    };
    using s = DefaultScene(
      (_: {}) => (getCurrentScene().on('frame', () => frame_count.hook++), ''),
      {
        defaultProps: {},
        timer: createTimer(() => ++frame_count.timer > 5),
      },
    );
    await s.show();
    expect(frame_count.hook > 0);
    expect(frame_count.timer, frame_count.hook + 1);
  },
  async 'off frame'() {
    let frame_count = 0;
    using s = DefaultScene(
      (_: {}) => (getCurrentScene().on('frame', () => frame_count++), ''),
      {
        timer() {
          let stop = () => {};
          return {
            promise: new Promise<DOMHighResTimeStamp>((resolve) => {
              const handle = setTimeout(() => stop(), 100);
              stop = () => (clearTimeout(handle), resolve(0));
            }),
            stop: () => stop(),
          };
        },
      },
    );
    await s.show();
    expect(frame_count, 0);
  },
};

const expect_EE_listenerCount = (
  ee: EventEmitter,
  expected: Record<string, number>,
) =>
  expect(
    map(ee.listeners, (v) => v!.size),
    expected,
    1,
  );
export const _EventEmitter = {
  async 'basic usage'() {
    let count = 0;
    const listener = (e: number) => (count += e);
    const ee = new EventEmitter<{ test: number }>()
      .on('test', listener)
      .emit('test', 5);
    expect(count, 5);
    expect_EE_listenerCount(ee, { test: 1 });

    ee.off('test', listener).emit('test', 10);
    expect(count, 5);
    expect_EE_listenerCount(ee, {});
  },
  async 'dispose - emit event'() {
    let disposed = 0;
    const listener = () => disposed++;
    {
      using ee = new EventEmitter().on('dispose', listener);
      expect(disposed, 0);
      expect_EE_listenerCount(ee, { dispose: 1 });
      ee.emit('dispose');
      expect(disposed, 1);
      expect_EE_listenerCount(ee, { dispose: 1 });
    }
    expect(disposed, 2);
  },
  async 'add - once listener'() {
    let count = 0;
    const ee = new EventEmitter<{ test: string }>().once('test', (e) => {
      expect(e, 'hello');
      expect_EE_listenerCount(ee, {});
      count++;
    });
    expect_EE_listenerCount(ee, { test: 1 });
    ee.emit('test', 'hello');
    expect_EE_listenerCount(ee, {});
    ee.emit('test', 'hello');
    expect(count, 1);
    expect_EE_listenerCount(ee, {});
  },
  async 'add - multi listeners'() {
    let count = 0;
    const listener1 = () => count++;
    const listener2 = () => count++;
    const ee = new EventEmitter<{ test: null }>()
      .on('test', listener1)
      .on('test', listener2)
      .emit('test', null);
    expect(count, 2);
    expect_EE_listenerCount(ee, { test: 2 });

    count = 0;
    ee.off('test', listener1).emit('test', null);
    expect(count, 1);
    expect_EE_listenerCount(ee, { test: 1 });
  },
  async 'add - repeat listener'() {
    let count = 0;
    const listener = () => count++;
    const ee = new EventEmitter<{ test: null }>()
      .on('test', listener)
      .on('test', listener) // add again
      .emit('test', null);
    expect(count, 1);
    expect_EE_listenerCount(ee, { test: 1 });
  },
  async 'add - inside listener'() {
    let count = 0;
    const ee = new EventEmitter<{ test: null }>().on('test', () => {
      count++;
      ee.on('test', () => count++);
    });
    expect_EE_listenerCount(ee, { test: 1 });

    ee.emit('test', null);
    expect(count, 1);
    expect_EE_listenerCount(ee, { test: 2 });

    ee.emit('test', null);
    expect(count, 3);
    expect_EE_listenerCount(ee, { test: 3 });

    ee.emit('test', null);
    expect(count, 6);
    expect_EE_listenerCount(ee, { test: 4 });

    ee.emit('test', null);
    expect(count, 10);
    expect_EE_listenerCount(ee, { test: 5 });
  },
  async 'remove - non-existing listener'() {
    const ee = new EventEmitter<{ test: null }>().off('test', () => {}); // should not throw
    expect_EE_listenerCount(ee, {});
  },
  async 'remove - inside listener'() {
    let count = 0;
    const ee = new EventEmitter<{ test: null }>();
    const listener = () => {
      count++;
      ee.off('test', listener);
    };
    ee.on('test', listener).emit('test', null);
    expect_EE_listenerCount(ee, {});
    ee.emit('test', null);
    expect(count, 1);
  },
  async 'emit - non-existing listeners'() {
    const ee = new EventEmitter<{ test: null }>().emit('test', null); // should not throw
    expect_EE_listenerCount(ee, {});
  },
  async 'emit - inside listener'() {
    let count = 0;
    const ee = new EventEmitter<{ test: null }>().on('test', () => {
      count++;
      if (count < 3) ee.emit('test', null);
    });
    ee.emit('test', null);
    expect(count, 3);
    expect_EE_listenerCount(ee, { test: 1 });
  },
  async 'emit - inside listener (once)'() {
    let count = 0;
    const ee = new EventEmitter<{ test: null }>().once('test', () => {
      count++;
      if (count < 3) ee.emit('test', null);
    });
    ee.emit('test', null);
    expect(count, 1);
    expect_EE_listenerCount(ee, {});
  },
  async 'emit - multi times'() {
    let count = 0;
    const ee = new EventEmitter<{ test: number }>()
      .on('test', (e) => (count += e))
      .emit('test', 1)
      .emit('test', 2)
      .emit('test', 3);
    expect(count, 6);
    expect_EE_listenerCount(ee, { test: 1 });
  },
};

const __typecheck__ = {
  async generic() {
    type Props = { a: number; b: string; c?: boolean };
    const comp = <T extends Props>(props: T) => ({
      node: '',
      data: () => props,
    });

    using scene = DefaultScene(generic(comp), {
      defaultProps: { a: 0, b: '' },
    });
    const __defaultProps_type__: Equal<
      Props,
      typeof scene.options.defaultProps
    > = true;

    const props = {
      a: 1,
      b: 'world',
      c: false,
      arr: [1, '', true],
      obj: { a: 1, b: '2', c: false },
    } as const;
    const __data_type__: typeof props = await scene.show(props);
  },
  async forbidden_data() {
    using _ = DefaultScene(
      //@ts-expect-error `duration` is forbidden
      (_: {}) => ({
        node: '',
        data: () => ({ duration: 0 }),
      }),
      { defaultProps: {} },
    );
  },
};
