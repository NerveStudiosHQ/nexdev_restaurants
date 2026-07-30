# UI source

React + Tailwind NUI for `nexdev_restaurants`. Server owners never need this —
`dist/` is committed pre-built and `fxmanifest.lua` points straight at it. This
folder is only for changing the UI.

## Preview it in a browser

```bash
cd web
bun install     # first time only
bun run dev     # opens http://localhost:5173
```

The page is a NUI overlay: it's transparent and renders **nothing** until Lua
pushes a `SendNUIMessage`. Outside FiveM there is no Lua, so `bun run dev`
mounts a dev harness (`src/dev/`) that fakes that traffic — a bar along the
bottom of the page opens each panel with realistic sample data.

- **Panels** — toggle any panel (manager dashboard, setup tool, customer shop,
  craft bench, admin, context menu, dialogs, settings). Clicking an open panel
  again re-sends its payload, which is how you recover after closing one with
  Escape.
- **Dispatch** — show the order board, push extra tickets onto it, and cycle
  through them the way the in-game `←`/`→` keys do.
- **Backdrop** — swap the fake game world behind the overlay. Worth checking
  panels against *Daylight* as well as the dark defaults, since the real
  background is whatever the player is looking at.
- **Ctrl+`** collapses the bar when it's in the way.

Deep-link straight into a panel — handy for reload-driven iteration:

```
http://localhost:5173/?scene=dashboard
http://localhost:5173/?scene=setup,alert&dispatch=1
```

Scene keys are the `key` fields in `SCENES` (`src/dev/DevPreview.tsx`).

Item art resolves through `nui://<resource>/images/...` in game, which is dead
in a browser, so the dev server also serves the resource's `images/` folder at
`/images`. Business-item images are named after their database id, so those
still fall back to the placeholder cube — that matches a business with no
uploaded art.

## Build

```bash
bun run build       # → dist/, commit this alongside your source changes
bun run typecheck   # tsc --noEmit
```

`bun run preview` serves the built `dist/` — production only, so it has no dev
harness and shows an empty transparent page. Use `bun run dev` to look at the UI.

## Keeping the harness out of the bundle

`src/dev/` is imported behind `import.meta.env.DEV`, which Vite folds to `false`
during `build`, so Rollup drops the harness and its fixtures entirely. Two
things keep it that way:

- `tailwind.config.js` excludes `./src/dev/**` from the content globs. Plain
  English in those files ("fixed", "flex", "hidden") is otherwise picked up by
  the class extractor and emits dead utilities into the shipped CSS.
- `vite.config.ts` gates the `/images` middleware on `apply: 'serve'`.

After changing anything under `src/dev/`, `bun run build` should leave
`dist/assets/index.js` and `index.css` byte-identical.

## When Lua payloads change

`src/dev/fixtures.ts` mirrors the shapes in `src/types.ts`. If you change what
Lua sends, update the fixture too — otherwise the preview keeps rendering a
payload the game no longer produces.
