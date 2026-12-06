/** @type {BenchmarkCase} */
export default async (ctx) => {
  const version = '2026.2.5';
  ctx.root.innerHTML = 'Loading css...';
  await ctx.load(
    `psychojs@${version}/css`,
    `https://lib.pavlovia.org/psychojs-${version}.css`,
  );
  ctx.root.innerHTML = 'Loading deps...';
  await ctx.load(
    'preloadjs@1.0.1',
    'https://cdn.jsdelivr.net/npm/preloadjs@1.0.1/lib/preloadjs.min.js',
  );
  ctx.root.innerHTML = 'Loading js...';
  await ctx.load(
    'psychojs@' + version,
    `https://lib.pavlovia.org/psychojs-${version}.iife.js`,
  );
  ctx.root.innerHTML = '';

  //@ts-expect-error no type defs
  const { core, visual, util } = window['PsychoJS'];
  const app = new core.PsychoJS();
  app._saveResults = false;
  app.openWindow({
    fullscr: false,
    color: new util.Color('black'),
    waitBlanking: true,
  });

  const style = getComputedStyle(ctx.root);
  const stim = new visual.TextStim({
    win: app.window,
    text: 'Loading...',
    color: new util.Color('white'),
    units: 'pix',
    height: +style.fontSize.slice(0, -2),
    font: style.fontFamily,
  });
  const clock = new util.Clock();

  return new Promise((resolve, reject) => {
    app.schedule(() =>
      clock.getTime() > 1
        ? util.Scheduler.Event.NEXT
        : util.Scheduler.Event.FLIP_REPEAT,
    );

    const { count, duration } = ctx.config;
    for (let i = 0; i <= count; i++) {
      const text = ((i / count) * 100).toFixed(2) + '%';
      app.schedule(() => {
        stim.setText(text);
        stim.setAutoDraw(true);
        clock.reset();
        ctx.onSceneStart();
        return util.Scheduler.Event.NEXT;
      });
      app.schedule(() => {
        const t = clock.getTime();
        const frameRemains =
          duration / 1e3 - app.window.monitorFramePeriod * 0.75;
        if (frameRemains < 0) {
          reject(
            `PsychoJS window.monitorFramePeriod is too big: ${app.window.monitorFramePeriod}`,
          );
          return util.Scheduler.Event.QUIT;
        }
        if (t >= frameRemains) {
          stim.setAutoDraw(false);
          return util.Scheduler.Event.NEXT;
        }
        return util.Scheduler.Event.FLIP_REPEAT;
      });
    }

    app.schedule(() => {
      app.window.close();
      app.quit({ isCompleted: true });
      resolve();
      return util.Scheduler.Event.QUIT;
    });
    app.start();
  });
};
