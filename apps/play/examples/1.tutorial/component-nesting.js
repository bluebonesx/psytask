import { Grating, mark } from '@psytask/components';
import { createApp, instantiateComponent } from 'psytask';
import van from 'vanjs-core';

const { div } = van.tags;

using app = await createApp({ alert_on_leave: false });
using scene = app.scene(
  mark(
    /** @param {{ ori: number }} props */
    (props) => {
      const grating = instantiateComponent(Grating, {
        type: Math.sin,
        size: 200,
        sf: 0.03,
      });
      van.derive(() => {
        grating.props.ori = (props.ori / 180) * Math.PI;
      });
      return div({ class: 'psytask-center' }, grating.nodes);
    },
  ),
  { defaultProps: { ori: 0 } },
);
await scene.show({ ori: 45 });
