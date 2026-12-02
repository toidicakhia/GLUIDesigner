# AGENTS.md

Visual UI/HUD designer for Minecraft 1.8.9 client developers. Svelte 5 (runes) +
Vite + Tailwind v4 + shadcn-svelte/bits-ui, with a canvas editor, animation
timeline and code generators (Kotlin/NanoVG and Java/OpenGL).

There is no backend, router or API. Everything runs client-side; documents live
in `localStorage` and exported files.

## Commands

```bash
bun install                    # bun.lock is committed; use Bun, not npm/yarn
bun run dev                    # vite dev server on http://localhost:5173
bun run build                  # vite build -> dist/
bun run check                  # svelte-check (src only) + tsc for vite.config.ts
bun test                       # unit tests (root is ./tests, see bunfig.toml)
bun test animation             # filter by filename substring
bun test -t "keyframe"         # filter by test name
bunx playwright install chromium   # required once; e2e aborts without browsers
bun run test:e2e               # playwright; starts `bun run dev -- --port 5173` itself
bun run deploy                 # build + rsync to /var/www/gl-ui-designer/ (local server path)
```

`bun test` requires `node_modules` (the preload imports `svelte/compiler`); a
fresh clone fails all 16 files with "Cannot find module" until `bun install`.

There is no eslint/prettier/biome config. `bun run check` is the only static
gate. It type-checks `src/` only; `tests/` and `e2e/` are not type-checked.

## Code layout

```
src/main.ts               mount(App)
src/App.svelte            chrome: MenuBar, OptionsBar, ToolRail, DocumentTabs,
                          LeftSidebar, CanvasArea, RightSidebar, StatusBar,
                          TimelinePanel + all dialogs; owns global shortcuts
src/lib/stores/           editor.svelte.ts (the store), theme, fonts
src/lib/types/            schema.ts (UINode + document), nodeCatalog.ts, contextMenu.ts
src/lib/canvas/           renderer.ts (all drawing + hit test), resize, gizmo,
                          imageCache, exportImage
src/lib/codegen/          kotlinNanoVG, vanillaOpenGL, common (colors/escaping),
                          runtime (control state + hit targets), fidelity (loss list)
src/lib/utils/            nodeFactory (defaults per type), nodes (sanitize/normalize),
                          animation, tabs, svg, clipboard, exportFiles, limits
src/lib/templates/        presets.ts (PresetTemplate nodes added to canvas)
src/lib/components/       panels, inspector sections, layers/LayerTree, ui/ (shadcn)
```

### State ownership

`src/lib/stores/editor.svelte.ts` exports a single class instance:

```ts
import { editor } from '$lib/stores/editor.svelte';
```

Every component reads/writes `editor` directly; there is no prop drilling of
document state. Mutations go through store methods (they handle history, lock
checks, and `touch()`), not by assigning into `editor.nodes` from components.
`touch()` bumps `revision` and `unsavedChanges`; UI reactivity rides on the
`$state` fields themselves.

Functions that can fail return an error string or `null` (`loadDocument`,
`importDocument`, `restoreSession`), or a boolean (`saveSession`). Nothing in the
store throws to the UI.

### Coordinates

- `node.transform` is in the **parent's local frame**, not world/screen space.
  Children of a rotated container live in the container's rotated frame.
- Rotation is around the node centre; children/descendants inherit it.
- `editor.worldPointOf`, `worldBoundsOf`, `worldToParentLocal`, and
  `worldCenterOf` are the conversion helpers. Use them instead of hand-rolling
  rotation math, especially when creating or reparenting nodes inside rotated
  frames.
- Viewport: `world = (screen - pan) / zoom` (see `CanvasArea.svelte:210`). The
  canvas is DPR-scaled internally; all editor math is in world units.
- `editor.scaledResolution` mirrors Minecraft 1.8.9 `ScaledResolution`
  (integer division by GUI scale, `auto` picks the largest scale keeping
  320x240).

### Render pipeline

`CanvasRenderer` (`src/lib/canvas/renderer.ts`) is used for both the live editor
canvas and PNG export (`renderScreenPng`). Draw order is array order (last = on
top); children are drawn in the parent frame. `renderNode` is one giant
type-dispatched method. Hit testing lives in the same class (`hitTest`,
`hitTestGroupHandle`, `findVisibleNodePath`) and walks nodes **topmost first** so
picking matches what is on screen.

`renderScreenPng` preloads images via `preloadImages` before the synchronous
draw pass, and caps output at 4096px per axis (`ratio` shrinks below the
requested density for huge designs).

### Codegen pipeline

`kotlinNanoVG.ts` (target: BlossomClient `NanoVGUtils`, class `GeneratedScreen`)
and `vanillaOpenGL.ts` (1.8.9 `GuiScreen`, `GlStateManager`) are pure functions
over `UINode[]`. `runtime.ts` collects the per-control state fields and hit
targets shared by both; `fidelity.ts` computes the approximation list shown in
the Export dialog. Adding/altering a feature usually requires touching the
renderer and **both** generators plus `fidelity`, otherwise the exported code
silently diverges from the canvas.

### Persistence

`localStorage`: `gl-ui-session` (autosaved, debounced 600ms in an `$effect` on
`revision`/`sessionSnapshot`), `gl-ui-session-backup` (last known-good),
`gl-ui-session-failed` (rejected payload, downloadable), `gl-ui-theme`,
`gl-ui-fonts-scanned`, `gl-ui-fonts-custom-names`. Font files live in IndexedDB
`gl-ui-fonts-db`. Document tabs are kept in the session too.

`normalizeDocument` / `normalizeNodes` (`src/lib/utils/nodes.ts`) are the
sanitizing gatekeeper for every import and session restore. Anything read from
disk or storage must pass through them; they clamp numbers, validate colours,
drop bad nodes and enforce `MAX_NODES`/`MAX_DEPTH`, size limits in
`utils/limits.ts`, and SVG/text length caps.

## Conventions

- Tabs for indentation (`src/`, `tests/`, `playwright.config.ts`); only
  `vite.config.ts`, `tsconfig*.json` and `components.json` use 2 spaces. Single
  quotes with semicolons in TS, except `src/lib/utils.ts` (copied from
  shadcn-svelte) which uses double quotes.
- Svelte 5 runes only: `$state`, `$derived`, `$props`, `$effect`. No `export
  let` / stores-with-`$` API.
- Reactive modules **must** be named `*.svelte.ts` (e.g.
  `editor.svelte.ts`); plain `.ts` files cannot use runes. Import them without
  the extension: `$lib/stores/editor.svelte`.
- `$lib` alias -> `src/lib` (also declared in `tsconfig.json`). `$lib/utils` is
  the `cn()` helper (`components.json`), distinct from `$lib/utils/`.
- Commit messages follow Conventional Commits with a scope:
  `fix(canvas): ...`, `feat(layers): ...`, `chore: ...`, `test(e2e): ...`.
  Never commit unless asked; never push.
- Never use em dashes in source; use commas, periods or parentheses.
- Tailwind styling uses the `ps-*` tokens defined in `src/app.css` for app
  chrome (`bg-ps-panel`, `text-ps-muted`, `border-ps-border`, ...) instead of
  raw grays. Theme is a `.dark` class on `<html>`.
- New UI primitives come from shadcn-svelte into `src/lib/components/ui/`;
  existing panels import them via `$lib/components/ui/<name>/...` or
  `import * as Dialog from '$lib/components/ui/dialog'`.

## Adding a node type (checklist)

A new `NodeType` must be wired in every one of these or it will render/draw
incorrectly or fail to round-trip:

1. `types/schema.ts`: `NodeType` union, `NODE_TYPES`, a `*Props` interface, and
   the optional props field on `UINode`.
2. `types/nodeCatalog.ts`: `NODE_CATALOG` entry and either `PALETTE_GROUPS`
   (visible) or `HIDDEN_NODE_TYPES` (legacy-only).
3. `utils/nodeFactory.ts`: defaults in `createNode`.
4. `utils/nodes.ts`: `sanitizeProps` case (clamps/validates on import).
5. `canvas/renderer.ts`: `renderNode` branch (+ `drawsOwnBase` list if the type
   paints its own background).
6. `codegen/kotlinNanoVG.ts`, `codegen/vanillaOpenGL.ts`, and
   `codegen/fidelity.ts` (emit an approximation note when 1.8.9 cannot match).
7. `components/RightSidebar.svelte`: `{:else if selected.type === ...}` inspector
   section.
8. `components/NodeIcon.svelte`: `ICONS` map entry.
9. Optionally `templates/presets.ts` (presets instantiate nodes with explicit
   ids and get re-ided on add).

Some types (`tabs`, `searchBar`, `moduleRow`, `colorSwatch`) are intentionally
hidden from the palette but must keep working for old documents and presets.

## Testing

Unit tests (`tests/*.test.ts`, Bun's runner):

- `tests/setup.ts` is a preload: it stubs a minimal `document` and registers a
  Bun plugin that transpiles `.svelte.ts` through `typescript` +
  `svelte/compiler` (`compileModule`). That is why any runes module can be
  imported by tests, and why `svelte/compiler` being missing fails everything.
- **`editor` is a module-level singleton shared by all tests in a file.** Reset
  it in `beforeEach` (`editor.nodes = []`, `clearSelection()`, `exitPreview()`,
  `background`, `documents`/`activeDocumentIndex` + `initDocuments()`,
  `historyPast = []`) and again in `afterEach` when the file touches tabs; other
  files observe leftover state otherwise.
- Import source with relative paths (`../src/lib/...`); `$lib` also resolves
  under `bun test` but existing tests use relative paths.
- Assert on generated code strings with `toContain` (see `tests/codegen.test.ts`).

E2E tests (`e2e/*.spec.ts`, Playwright, chromium only):

- `workers: 1`, `fullyParallel: false`; `webServer` boots the dev server and
  `reuseExistingServer` locally, so a stray `bun run dev` on 5173 is reused.
- Each spec resets state in `beforeEach`:
  ```ts
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => {
    localStorage.clear();
    window.dispatchEvent(new CustomEvent('gl-ui:reset-canvas'));
  });
  ```
- Prefer role/name selectors (`getByRole('button', { name: 'Toggle grid' })`,
  `getByTitle('GUI scale 1x')`). Landmarks: `contentinfo` = StatusBar,
  `<aside>`/`complementary` = sidebars (`page.locator('aside').first()` is the
  Layers sidebar, `getByRole('complementary')` the inspector in single-sidebar
  tests). Stable test hooks: `[data-canvas-context-menu]`,
  `[data-layer-select]`, `[data-command-index]`.
- Canvas interactions use `boundingBox()` + `page.mouse` with `{ steps: n }`;
  the canvas is the first `canvas` locator (rulers are separate canvases).
- If Playwright reports "Executable doesn't exist ... chromium_headless_shell",
  run `bunx playwright install chromium`.

## Gotchas

- **Locked nodes swallow updates.** `editor.updateNode` runs the mutator against
  a proxy that only allows `visible` (and `locked` when the lock is not
  inherited). Other writes silently no-op; this is intentional and covered by
  tests. Check `isNodeLocked` / `hasLockedAncestor` before assuming a bug.
- **`$state` arrays wrap inserted objects.** Mutate the instance retrieved via
  `editor.findNode(id)`, not the raw object you just constructed, or the UI will
  not update (see the comment in `groupSelected`).
- **History is snapshot-based JSON strings**, capped at 80 entries and 16M
  chars. Continuous edits coalesce for 600ms per `key`; call
  `editor.endHistoryGesture()` at the end of a drag so the next gesture starts a
  new step. Undo restores selection too.
- Keyboard handling is split across `App.svelte` (file/global), `CanvasArea`
  (tools, nudging, delete, zoom, Space pan) and `TimelinePanel`. Each guards on
  open dialogs/menus and typing targets; when adding a shortcut, follow the same
  guards (`document.querySelector('[role="dialog"]')`, `isTypingTarget`,
  `isArrowWidget`, `isButtonTarget`). Space panning is disabled while the
  timeline is open.
- Shortcut labels are duplicated in `MenuBar.svelte` (`shortcut:`),
  `CommandPalette.svelte` (`hint:`), `ShortcutsDialog.svelte` (keys) and README;
  update all of them when changing a binding.
- Panels communicate with the canvas through `window` custom events:
  `gl-ui:zoom-in|zoom-out|zoom-reset|fit-view|zoom-to-selection`,
  `gl-ui:reset-canvas`, `gl-ui:color-picked`, `gl-ui:duplicate-keyframe`.
  Zoom/pan live in `CanvasArea`, not in the store's actions.
- Images must be preloaded (`imageCache`) before any synchronous draw; tint
  variants are cached with pixel caps (`MAX_TINT_PIXELS_*`). Embedded data URLs
  are capped by `MAX_IMAGE_DATA_URL` (1.1MB) and documents by
  `MAX_DOCUMENT_BYTES` (5MB) - oversized imports are rejected, not truncated.
- Clipboard writes fall back to a hidden textarea + `execCommand('copy')`
  because the async API is unavailable in insecure contexts (`utils/clipboard.ts`).
- `runtime.ts` assigns control state field names from node ids
  (`n_<sanitizedId><Suffix>`); ids are deduplicated, so renaming ids changes
  exported API names.
- Animation: per-property `tracks` are legacy and migrate to unified
  `keyframes` via `syncUnifiedKeyframes`; always go through
  `sanitizeAnimation`/`clampKeyframeTimes` so both shapes stay valid.
  `fidelity.ts` and the Kotlin generator must agree on easing/approximation.
- Node reordering semantics: later in the array = drawn on top;
  `LayerTree.svelte` renders the list reversed so the topmost layer is the first
  row.
- The theme is applied twice: an inline script in `index.html` (to avoid a flash)
  and `theme.apply()`; keep both in sync with `gl-ui-theme`.
