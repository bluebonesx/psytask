import { mark, useEventListener } from '@psytask/components';
import { createApp, getCurrentScene } from 'psytask';
import van from 'vanjs-core';

const Counter = mark(
  /** @param {{ prev: number }} props */
  (props) => {
    const cur = van.state(0); // scene 内状态
    const ctx = getCurrentScene();
    ctx.on('show', () => (cur.val = 0));
    useEventListener(ctx.root, 'keydown', (e) => {
      if (e.repeat) return;
      if (e.key == ' ') cur.val++;
      else if (e.key == 'Enter') ctx.close();
    });

    const { div } = van.tags;
    return {
      node: div(
        { class: 'psytask-center' },
        () => `Previous: ${props.prev}\nCurrent: ${cur.val}`,
      ),
      data: () => ({ count: cur.val }),
    };
  },
);

using app = await createApp({ alert_on_leave: false });
using counter = app.scene(Counter, { defaultProps: { prev: 0 } });

let prev = 0; // scene 间状态
while (true) {
  const data = await counter.show({ prev });
  prev = data.count;
  if (prev === 5) break;
}
