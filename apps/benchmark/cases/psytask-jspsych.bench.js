const loadPlugin =
  /**
   * @param {string} name
   * @param {Record<string, Promise<any>>} [cache]
   */
  (name, cache = {}) =>
    (cache[name] ??= import(
      `https://cdn.jsdelivr.net/npm/@jspsych/plugin-${name}/+esm`
    ).then((m) => m.default));

/** @type {BenchmarkCase} */
export default async (ctx) => {
  ctx.root.innerHTML = 'Loading css...';
  await ctx.load(
    'jspsych@8.2.0/css',
    'https://cdn.jsdelivr.net/npm/jspsych@8.2.0/css/jspsych.css',
  );
  ctx.root.innerHTML = 'Loading js...';
  const { createApp } = await import('psytask');
  const { jsPsychStim } = await import('@psytask/jspsych');
  ctx.root.innerHTML = '';

  const app = await createApp({ root: ctx.root });
  const scene = app
    .scene(jsPsychStim, {
      defaultProps: {
        type: await loadPlugin('html-keyboard-response'),
        choices: 'NO_KEYS',
      },
      duration: ctx.config.duration,
    })
    .on('show', ctx.onSceneStart);

  for (let i = 0; i <= ctx.config.count; i++) {
    await scene.show({
      stimulus: ((i / ctx.config.count) * 100).toFixed(2) + '%',
    });
  }

  app.emit('dispose');
  scene.emit('dispose');
};
