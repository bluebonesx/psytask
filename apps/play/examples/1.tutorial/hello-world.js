import { createApp, getCurrentScene } from 'psytask';

using app = await createApp({ alert_on_leave: false });
using scene = app.scene(
  /** @param {{ text: string }} props */
  (props) => {
    const el = document.createElement('div');
    el.className = 'psytask-center';

    const ctx = getCurrentScene();
    ctx.on('show', () => {
      el.textContent = props.text;
    });

    el.onclick = () => ctx.close(); // click to close
    return el;
  },
  { defaultProps: { text: '' } },
);

await scene.show({ text: 'Hello World' });
