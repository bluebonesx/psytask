# Glossary

Precise meanings of PsyTask terms as used in this codebase (code > README).

| Term | Meaning |
| --- | --- |
| **Scene** | A "slide" of an experiment: one root `<div>` + one Component instance + a timer function. Created once (`app.scene`), shown repeatedly (`show()`), auto-disposed (`using`). Emits `show`, `frame`, `close`, `dispose`. |
| **Component** | A plain function `(props) => Node \| Node[] \| { node, data() }`. Called **once**; per-show updates happen via props reactivity (opt-in: see `ReactiveSymbol` / `mark`) or `getCurrentScene()` hooks. |
| **Props** (`P`, `defaultProps`, `patchProps`) | The input controlling a scene's display. `defaultProps` set at creation; each `show(patchProps)` starts from `{...defaultProps, ...patchProps}` and assigns onto the reactive props object. |
| **Data Getter** (`data()`) | Component-supplied function returning the per-show trial data object. Merged with built-ins `start_time`/`duration`; those keys are reserved (`ForbiddenData`). |
| **Timer** | rAF/VSync timing: `Timer = ReturnType<typeof createTimer>` — the timer function `(on_frame?) => { promise, stop }` stored flat as `options.timer`, invoked **once per `show()`** (no factory; each call starts an independent run). Its promise resolves to the run's `start_time` (a bare `DOMHighResTimeStamp`). |
| **frame_ms** | App-measured average frame gap (IQR-filtered) at startup; used for the half-frame duration tolerance. |
| **duration** (reserved key) | Real elapsed show time: the closing frame's timestamp minus `start_time`, computed by `Scene.show` as `currentFrameTime - start_time`. Instant-close scenes (no painted frame) resolve `duration === 0`. |
| **start_time** (reserved key) | First frame timestamp. If the timer starts inside a frame (or its microtasks) it is that current frame's time, otherwise the next frame's; back-to-back shows chain (next `start_time` = previous `start_time` + previous `duration`). |
| **Component instantiation** (`instantiateComponent`) | Calls a Component exactly once with props wrapped by its `ReactiveSymbol` fn (plain copy when unset), pushes the scene onto `sceneStack` for the duration of that call, and normalizes the return to `{ props, nodes, data }`. |
| **ReactiveSymbol** | The symbol a component sets to declare its reactivity system (`comp[ReactiveSymbol] = shallowReactive`). Unset ⇒ plain, non-reactive props. Because it lives on the component, cross-framework nesting needs no adapter argument. |
| **sceneStack / getCurrentScene** | Module-level stack of scenes pushed around the single component render call; `getCurrentScene()` returns the current scene **only synchronously at top scope of the component body**. |
| **show** event | Emitted when props have been updated, immediately before the root is displayed. |
| **frame** event | Emitted with the frame time for each recorded VSync frame while shown. |
| **close** event | Emitted after the timer stops and the root is hidden (data getter is merged after this event). |
| **dispose** event | Emitted by `Symbol.dispose` (`using` scope exit) or manually; cleanup (DOM removal, listeners) happens here. |
| **close_on** | App-scene option: DOM event name(s) that close the scene; supports `key:<key>`, `mouse:left\|middle\|right\|unknown`, or any DOM event type. |
| **config()** | One-shot option overrides (`duration`, `close_on`); resolved options are copied back into the user opts on close, so behavior resets each show unless re-configured. |
| **Collector** | Streaming data serializer (`.csv`/`.json` or custom) + row storage; emits `add`/`chunk`; auto-stamps `app.data` into rows at add-time; `final()`/`download()`/backup-on-leave. |
| **Serializer** | `{ header(row), body(row), footer(rows) }` producing the cumulative text; chosen by filename extension; extensible via `Collector.serializers`. |
| **app.data** | Shared per-participant data (starts as `{ frame_ms, leave_count }`); merged into every collector row when added. |
| **createApp** | Async app bootstrap: FPS detection (overlay + leave-guard), `beforeunload` alert, App construction. |
| **RandomSampling** | Buildable iterable: sample candidates with/without replacement; never mutates input; `.response` unavailable (yield type `never`). |
| **StairCase** | Buildable iterable: 1-down-1-up until first reversal, then `down`-consecutive-correct → decrease and `up`-consecutive-incorrect → increase, clamped; `.response` must be non-`null` (`null`/`undefined` throws, any other value is recorded as the response); `data` = `{value, response, reversal}[]`. |
| **createIterableBuilder** | Generates the `.response()`/`.data` single-pass iterable facade over a generator. |
| **generic()** | Runtime identity / type-level constructor to keep full inference for generic components (e.g. `Loader`). |
| **VanJS / vanjs-core / vanjs-ext** | The default reactivity engine (used by `@psytask/components`): `van.state`, `van.derive`, `van.tags`; ext: `reactive`, `noreactive`, `calc`, `list`, `replace`. |
| **mark** (`@psytask/components`) | Binds a component to VanJS by stamping `ReactiveSymbol` with a shallow-reactive props Proxy: lazy tracking of missing keys; nested objects become `noreactive`. |
| **jsPsychStim** | `@psytask/jspsych` component running jsPsych v8 class plugins against a mocked jsPsych runtime (`finishTrial`, `pluginAPI.{KeyboardListenerAPI,TimeoutAPI}`); everything else warns. |
| **VirtualChinrest / detectors** | Zoom-proof calibration UIs: `PhysicalWidthDetector` (credit-card width → pix/cm), `ViewDistanceDetector` (blindspot method → viewing distance), `VirtualChinrest` (composes both, persists `pix_per_cm`+`distance_cm` in localStorage key `psytask:virtual-chinrest`, returns `deg2cm/deg2pix/deg2csspix` converters). |
| **css() macro** | Build-time (Rollup) transformation of static `css({...})` into CSS strings; runtime twin exists in dev. |
| **`using` / Disposable** | TC39 explicit resource management: scope-end disposes App/Scene/Collector/emitters (emits `dispose`). Old browsers need manual fallback. |
| **importmap** | Per-app `build.config.ts` mapping of module specifiers to CDN/built URLs; used by generated `index.html` and the playground editor. |

Note: the exported `css` helper name collides conceptually with the global
`css()` used in `app.ts` — in production the import resolves to whatever the
macro inlined; in dev it's the runtime stringifier. Keep both in sync.