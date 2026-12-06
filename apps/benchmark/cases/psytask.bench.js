/** @type {BenchmarkCase} */
export default async (ctx) => {
  ctx.root.innerHTML = 'Loading js...';
  const { createApp, getCurrentScene } = await import('psytask');
  ctx.root.innerHTML = '';

  const app = await createApp({ root: ctx.root });
  const scene = app
    .scene(
      /** @param {{ text: string }} props */
      (props) => {
        const el = document.createElement('div');
        el.className = 'psytask-center';
        getCurrentScene().on('show', () => {
          el.textContent = props.text;
        });
        return el;
      },
      {
        defaultProps: { text: '' },
        duration: ctx.config.duration,
      },
    )
    .on('show', ctx.onSceneStart);

  for (let i = 0; i <= ctx.config.count; i++) {
    await scene.show({
      text: ((i / ctx.config.count) * 100).toFixed(2) + '%',
    });
  }

  app.emit('dispose');
  scene.emit('dispose');
};
