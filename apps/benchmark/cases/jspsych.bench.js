/** @type {BenchmarkCase} */
export default async (ctx) => {
  ctx.root.innerHTML = 'Loading css...';
  await ctx.load(
    'jspsych@8.2.3/css',
    'https://cdn.jsdelivr.net/npm/jspsych@8.2.3/css/jspsych.css',
  );
  ctx.root.innerHTML = 'Loading js...';
  const { initJsPsych } = await import(
    //@ts-expect-error external module
    'https://cdn.jsdelivr.net/npm/jspsych@8.2.3/+esm'
  );
  const { default: htmlKeyboardResponse } = await import(
    //@ts-expect-error external module
    `https://cdn.jsdelivr.net/npm/@jspsych/plugin-html-keyboard-response@2.2.0/+esm`
  );
  ctx.root.innerHTML = '';

  const app = initJsPsych({ display_element: ctx.root.id });
  await app.run([
    {
      timeline_variables: Array.from(
        { length: ctx.config.count + 1 },
        (_, i) => ({
          text: ((i / ctx.config.count) * 100).toFixed(2) + '%',
        }),
      ),
      timeline: [
        {
          type: htmlKeyboardResponse,
          stimulus: app.timelineVariable('text'),
          choices: 'NO_KEYS',
          trial_duration: ctx.config.duration,
          on_start: ctx.onSceneStart,
        },
      ],
    },
  ]);
};
