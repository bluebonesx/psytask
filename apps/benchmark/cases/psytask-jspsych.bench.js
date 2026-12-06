/** @type {BenchmarkCase} */
export default async (ctx) => {
  ctx.root.innerHTML = 'Loading css...';
  await ctx.load(
    'jspsych@8.2.3/css',
    'https://cdn.jsdelivr.net/npm/jspsych@8.2.3/css/jspsych.css',
  );
  ctx.root.innerHTML = 'Loading js...';
  const { createApp } = await import('psytask');
  const { jsPsychStim } = await import('@psytask/jspsych');
  const { default: htmlKeyboardResponse } = await import(
    //@ts-expect-error external module
    `https://cdn.jsdelivr.net/npm/@jspsych/plugin-html-keyboard-response@2.2.0/+esm`
  );
  ctx.root.innerHTML = '';

  const app = await createApp({ root: ctx.root });
  const scene = app
    .scene(jsPsychStim, {
      defaultProps: {
        type: htmlKeyboardResponse,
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
};
