# GL UI Designer

A browser-based visual designer for Minecraft 1.8.9 client GUIs and HUDs. Lay out
screens on a pixel-accurate canvas that simulates Minecraft's `ScaledResolution`,
animate them on a timeline, then export draw code for NanoVG or vanilla `GuiScreen`.

Everything runs client-side. There is no backend: documents are autosaved to
`localStorage` and exported as files.

---

## What it does

- **Canvas** that matches Minecraft 1.8.9 layout math: GUI scales `1x`-`4x` plus
  `Auto`, screen presets (`1920x1080`, `1280x720`, `854x480`, `640x360`), cursor-anchored
  zoom, pan, rulers, grid and smart guides.
- **25 node types** in four palette groups (Layout, Content, Controls, Primitives),
  plus four legacy types kept for older documents and presets but hidden from the
  palette (`tabs`, `searchBar`, `moduleRow`, `colorSwatch`), for 29 in the schema.
- **Two code generators**: Kotlin for BlossomClient's `NanoVGUtils`/`NanoVGFonts`,
  and Java for a vanilla 1.8.9 `GuiScreen`. Both emit runtime interaction handlers and
  per-control state fields.
- **Animation timeline** with keyframe tracks, draggable clips, stagger/align tools and
  playback at `0.5x`/`1x`/`2x`.

---

## Features

### Workspace

- Application menu bar, contextual options bar, vertical tool rail, document tabs and
  a status bar showing zoom, scaled resolution, cursor position and save state.
- Left sidebar tabs: **Layers**, **Assets**, **Presets**. Right sidebar is the inspector.
- Searchable command palette (`Ctrl+K`) and a shortcut sheet (`?`).
- Full-screen preview mode with no editor chrome.
- Light and dark themes, both built on the `ps-*` monochrome token set.

### Drawing and transform

- Frame, rectangle and text tools: drag for custom bounds, click for sensible defaults,
  `Shift` to constrain to a square.
- 8-point gizmo with screen-constant handles, a live `W x H` tag, edge snapping,
  aspect-ratio lock (`Shift`) and resize-from-centre (`Alt`).
- Rotate handle above the node; `Shift` snaps to 15 degrees. Rotated nodes resize
  along their own axes with the opposite edge anchored.
- Smart guides snap edges and centres to neighbours and to the screen with Figma-style
  alignment lines; grid snapping is independent.

### Styling and assets

- Four independent corner radii, clamped to the node bounds.
- Linear and radial gradients with real angle handling on non-square nodes.
- Drop shadows (blur, spread, offsets), per-node opacity, blend modes, masks.
- Layer blur with a live radius preview, flagged as preview-only in code export.
- Document background (none, solid or gradient), included in PNG export.
- Minecraft text: section formatting codes (`§a`, `§c`, `§l`, `§o`, `§n`, `§m`, `§r`),
  multiline and drop shadow.
- Image nodes with embedded assets, `stretch`/`contain`/`cover` fit, tint, optional
  nearest-neighbour scaling and a resource path for export.
- SVG nodes with raw markup or `.svg` upload, live preview, tint, and a one-click
  PNG rasterizer for the exported resource path.
- Clip content on frames and panels, honoured by the canvas, PNG export and both
  generators (OpenGL scissor stack, NanoVG scissor).
- Render primitives: circle, ring, line, triangle, range progress, glass panel,
  concave corner fillet.

### Layers, selection and groups

- Recursive Layer tree with per-layer visibility, lock, duplicate and delete,
  expand/collapse all, inline rename (`F2`) and shift-click range selection.
- Drag a layer onto a frame or panel to reparent it, or near a row edge to reorder.
- Multi-select by `Ctrl`/`Shift`-click, marquee or magic-wand color match; multi-drag, nudge,
  duplicate, clipboard, delete and a shared opacity slider.
- Align to parent or screen, distribute with equal gaps, bring forward/back/to
  front/to back.
- Group (`Ctrl+G`) and ungroup (`Ctrl+Shift+G`) without moving anything.
- Anchors (left/centre/right/stretch, top/centre/bottom/stretch) reflow children
  when a parent resizes.

### Animation

- Entrance and loop presets: fade, slide, scale, pulse, spin, float, breathe, with
  trigger, duration, delay, easing, direction, distance and scale controls.
- Five keyframe tracks per layer (opacity, X, Y, scale, rotation) with per-keyframe
  easing.
- Presets double as keyframe generators: converting fills every track, hand edits
  switch the layer to custom keyframes with one-click reset.
- Timeline dock with playhead scrubbing (`Shift`-drag for slow scrub), draggable and
  resizable clips, lane zoom `1`-`4`, loop toggle and `0.5x`/`1x`/`2x` playback.
- Children follow an animated container.

### Code generation

- **Kotlin (NanoVG)**: `roundrect`, `roundrectComplex`, `roundrectStroke`, `shadowRect`,
  `gradientRectH/V`, `NanoVGFonts` text, plus `Easing` helpers and `restartAnimations()`
  for entrance effects. Fonts map to Nunito / JetBrains Mono / Consolas.
- **Java (vanilla 1.8.9)**: `GlStateManager`, `drawRect`, `drawGradientRect` with
  integer-safe coordinates. Rounded corners, shadows and arbitrary gradient angles are
  approximated because 1.8.9 exposes no such primitives; animation is not emitted.
- Generated code extends `GuiScreen` and overrides click, drag, release, wheel and key
  handlers. Each control gets a public state field so the exported UI actually toggles
  and slides at runtime, and one `ControlListener` callback reports
  `(id, checked, value, text)` for config binding.
- Image nodes emit `ResourceLocation` + `drawModalRectWithCustomSizedTexture` (Java)
  or `NanoVGUtils.image` (Kotlin); clipped containers emit scissor calls.
- The export dialog lists every known approximation before you copy or download.

### Documents and persistence

- Autosave of document, selection and viewport to `localStorage`, debounced.
- Safe restore: malformed or older sessions are validated and backed up rather than
  crashing, with a downloadable failed-session copy and a restorable backup.
- Multiple document tabs, snapshots, undo/redo with 80 steps (also capped at 16M
  characters of history).
- Import versioned JSON documents or legacy node arrays from a file, drop zone or pasted
  text. Export JSON, Kotlin, Java or PNG from the export dialog, or write files directly
  from the File menu (including a batch "All frames as PNG").
- Limits: 5 MB document JSON, 1.1 MB per image data URL, 4000 nodes, depth 24,
  300 children per node.

---

## Tech stack

- [Svelte 5](https://svelte.dev/) with runes (`$state`, `$derived`, `$effect`, `$props`)
- [Vite](https://vite.dev/) for dev and build
- [Tailwind CSS v4](https://tailwindcss.com/) with a `ps-*` token system
- [shadcn-svelte](https://shadcn-svelte.com/) and [bits-ui](https://next.bits-ui.com/)
- [Lucide](https://lucide.dev/) icons
- Canvas 2D for rendering; no third-party drawing library

---

## Getting started

Prerequisite: [Bun](https://bun.sh/) 1.x. The repository commits `bun.lock`, so use Bun
rather than npm or yarn.

```bash
git clone https://github.com/BlossomInteractiveLLC/GLUIDesigner.git
cd GLUIDesigner

bun install --frozen-lockfile
bun run dev            # http://localhost:5173
```

### Other commands

```bash
bun run build          # production build into dist/
bun run preview        # serve the built output
bun run check          # svelte-check (src) + tsc for vite.config.ts
bun test               # unit tests, 207 tests across 16 files
bun test animation     # filter by filename
bun test -t "keyframe" # filter by test name
bunx playwright install chromium   # once, before e2e
bun run test:e2e       # Playwright; starts the dev server on port 5173 itself
bun run deploy         # build + rsync to /var/www/gl-ui-designer/ (local path)
```

There is no lint or formatter config; `bun run check` is the only static gate. The unit
tests need `node_modules` installed, because the Bun preload compiles `.svelte.ts` files
with `svelte/compiler`.

---

## Keyboard shortcuts

On macOS use `⌘` in place of `Ctrl`. Shortcuts are disabled while typing in a field.

### Canvas

| Action | Keys |
| --- | --- |
| Pan | `Space`+drag, middle-drag, `Alt`+drag canvas |
| Zoom at cursor | Scroll |
| Zoom in / out | `Ctrl` `+` / `Ctrl` `-` |
| Reset zoom to 100% | `Ctrl+0` / `Ctrl+1` |
| Zoom to selection | `Shift+2` |
| Keep aspect ratio while resizing | `Shift`+drag handle |
| Resize from the centre | `Alt`+drag handle |

### Tools

| Action | Keys |
| --- | --- |
| Move / Hand | `V` / `H` |
| Frame / Rectangle / Text | `F` / `R` / `T` |
| Eyedropper / Lasso / Magic wand | `I` / `L` / `W` |
| Toggle rulers | `Ctrl+R` / `Shift+R` |

### Editing

| Action | Keys |
| --- | --- |
| Undo | `Ctrl+Z` |
| Redo | `Ctrl+Shift+Z` / `Ctrl+Y` |
| Select all | `Ctrl+A` |
| Group / Ungroup | `Ctrl+G` / `Ctrl+Shift+G` |
| Duplicate | `Ctrl+D` |
| Duplicate by dragging | `Alt`+drag layer |
| Copy / Cut / Paste | `Ctrl+C` / `Ctrl+X` / `Ctrl+V` |
| Lock / unlock layers | `Ctrl+Shift+L` |
| Delete selection | `Delete` / `Backspace` |
| Nudge 1px / 5px | Arrows / `Shift`+arrows |
| Forward / backward | `Ctrl+]` / `Ctrl+[` |
| Rename layer | `F2` |

### Document

| Action | Keys |
| --- | --- |
| New document | `Ctrl+N` |
| Save | `Ctrl+S` |
| Import document | `Ctrl+O` |
| Export code or PNG | `Ctrl+E` |
| Command palette | `Ctrl+K` |
| Preview / exit preview | `Ctrl+Shift+P` / `Esc` |
| Shortcut sheet | `?` |
| Deselect / cancel tool | `Esc` |

### Animation timeline (when focused)

| Action | Keys |
| --- | --- |
| Play / pause | `Space` |
| Seek 50ms / 250ms | `Left` / `Right`, `Shift`+`Left` / `Shift`+`Right` |
| Delete / duplicate keyframe | `Delete` / `Ctrl+D` |

---

## Presets

Templates are added to the current canvas rather than replacing the document.

| Preset | Category | Contents |
| --- | --- | --- |
| Modern Client Watermark | HUD | Rounded HUD bar, glowing shadow, client title, live stats |
| Target HUD (PVP) | HUD | Player avatar, health gradient bar, distance readout |
| ClickGUI Module Window | ClickGUI | Category banner, toggle button, slider |
| Figma Control Kit | Component | Switch, slider, progress, checkbox, badge, input |

---

## Project structure

```
src/App.svelte            editor chrome, global shortcuts, autosave wiring
src/lib/stores/           editor.svelte.ts (single store), theme, fonts
src/lib/types/            schema.ts (node + document types), nodeCatalog.ts
src/lib/canvas/           renderer.ts (drawing and hit testing), gizmo, resize
src/lib/codegen/          kotlinNanoVG.ts, vanillaOpenGL.ts, runtime, fidelity
src/lib/components/       UI panels, menus, and dialogs
src/lib/templates/        preset documents
src/lib/utils/            node factory, sanitizers, clipboard, export, limits
tests/                    Bun unit tests (see bunfig.toml)
e2e/                      Playwright specs
```

Node types, props, document versioning and the coordinate model are documented in more
detail in [AGENTS.md](AGENTS.md), which is written for contributors and coding agents.

---

## License

This repository ships no `LICENSE` file and `package.json` declares no `license` field,
so no license is granted by default. Add the license you intend before redistributing.
