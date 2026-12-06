import { useDevicePixelRatio } from '@psytask/components';
import { createApp, css } from 'psytask';
import van from 'vanjs-core';

using app = await createApp({ alert_on_leave: false });
using scene = app.scene(
  /** @param {{}} props */
  (props) => {
    const dpr = useDevicePixelRatio();
    const size = van.derive(() => 100 / dpr.val + 'px');
    const { div } = van.tags;
    return div(
      { class: 'psytask-center' },
      `Zoom out or zoom in this page
Or, change system zoom

The square below won't change its physical size`,
      div({
        style: () =>
          css({
            margin: '1rem',
            background: 'black',
            height: size.val,
            width: size.val,
          }),
      }),
    );
  },
  { defaultProps: {} },
);
await scene.show();
