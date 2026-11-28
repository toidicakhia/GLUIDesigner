# GL UI Designer

> **Visual UI & HUD Designer for Minecraft 1.8.9 Client Developers**  
> Built with **Svelte 5**, **shadcn-svelte**, **Tailwind CSS v4**, and **Vite**.

![GL UI Designer](public/favicon.svg)

---

## 🌟 Features

- **Photoshop-style Workspace**:
  - Application menu bar, contextual options bar and a vertical tool rail for **Move (V)**, **Hand (H)**, **Frame (F)**, **Rectangle (R)** and **Text (T)**.
  - Docked **Layers / Assets / Presets** and **Properties** panels, a document tab and a persistent status bar with zoom, scaled resolution, cursor position and save state.
  - Grouped **Insert**, **Arrange** and **View** actions remain available through the menus, options bar and command palette (`Ctrl+K`).
  - Draw frames, rectangles and text directly on the canvas — drag for custom bounds, click for sensible defaults. Hold `Shift` while drawing to constrain to a square.
  - **Smart guides**: edges and centers snap to nearby elements and to the screen, with Figma-style pink alignment lines. Snap-to-grid remains independent.
  - **Rulers** (`Shift+R`) with minor ticks and world-space labels that follow pan and zoom.
- **WYSIWYG Canvas for Minecraft 1.8.9**:
  - Simulates Minecraft `ScaledResolution` across all `GUI Scale` values (`1x`, `2x`, `3x`, `4x`, plus `Auto`).
  - Screen resolution presets (`1920x1080`, `1280x720`, `854x480`, `640x360`).
  - Smooth pan (`Space` / `Alt` / middle-drag), cursor-anchored zoom, fit-to-screen, grid size control and snapping.
  - Pointer capture keeps drags and resizes alive outside the canvas.
- **NanoVG & OpenGL Simulation**:
  - 4 independent rounded corner radii (`TL`, `TR`, `BR`, `BL`), clamped safely to the node bounds.
  - Linear and radial gradients with real angle handling on non-square nodes.
  - Drop shadows with blur, spread and offsets, plus per-node opacity.
  - Per-element **Layer blur** with a live radius preview (flagged as preview-only in code export).
  - Document **background** fills (none, solid or gradient) edited from the empty-selection inspector, saved with the document and included in PNG exports.
  - Minecraft typography engine supporting section formatting codes (`§a`, `§c`, `§l`, `§o`, `§n`, `§m`, `§r`, …), multiline text and drop shadows.
- **Textures, SVGs & Clipping**:
  - Image/texture nodes with embedded assets, `stretch` / `contain` / `cover` fitting, tint, optional nearest-neighbour scaling and a Minecraft resource path for code export.
  - SVG/vector nodes with raw markup editing or `.svg` upload, live vector preview, tint and fit controls, plus a one-click PNG rasterizer for the resource path used by code export.
  - Rounded clipping containers: enable **Clip content** on frames/panels to clip descendants; canvas, PNG export and both code generators honour the bounds (OpenGL scissor stack, NanoVG scissor).
- **Node Animations**:
  - Per-node entrance and looping animations: **fade**, **slide**, **scale**, **pulse**, **spin**, **float** and **breathe**.
  - Inspector controls for trigger (enter/loop), duration, delay, easing, direction, distance and scale.
  - Timeline dock with playhead scrubbing, draggable/resizable clips, loop and 0.5×/1×/2× playback.
  - Five keyframe tracks per layer (**opacity**, **X**, **Y**, **scale**, **rotation**) with per-keyframe easing; double-click a lane or use the `+` button to key the playhead.
  - Presets double as keyframe generators: converting a preset fills every track, while hand edits switch the layer to custom keyframes with a one-click reset.
  - Stagger and align tools for sequencing several layers; clip timing and keyframes feed directly into Kotlin export.
  - Playback toggle on the canvas and automatic playback in preview mode; children follow an animated container.
  - Kotlin/NanoVG export uses BlossomClient's `Easing` helpers and emits `restartAnimations()` for replaying entrance effects. The Java/OpenGL target lists animation as an approximation.
- **8-Point Transform Gizmo**:
  - Screen-constant handles and a live `W × H` dimension tag at every zoom level.
  - Edge-based grid snapping, adaptive handles for tiny nodes and hover cursors.
  - Arrow key nudging (1px default, 5px with `Shift`).
  - `Shift` keeps the aspect ratio and `Alt` resizes from the centre while dragging a handle.
  - A rotate handle above the node turns it in place; `Shift` snaps to 15° steps.
  - Rotated nodes resize along their own axes, with the opposite edge anchored.
- **Layer Tree**:
  - Recursive, collapsible tree for deeply nested panels, cards and labels.
  - Per-layer visibility, lock, duplicate and delete, with expand/collapse-all controls.
  - Double-click a layer name to rename it inline, or press `F2` for the selected layer.
  - Shift-click a row to select the whole range between the last click and that row.
  - Drag a layer onto a frame/panel to reparent it, or near a row edge to reorder.
  - Align to parent/screen, plus bring-forward/back and to-front/to-back ordering.
- **Multi-Selection & Groups**:
  - Ctrl/Shift-click or marquee-drag to select multiple root elements.
  - A single bounding-box gizmo resizes the whole selection proportionally.
  - Multi-drag, nudge, duplicate, copy/cut/paste, delete and alignment across the selection.
  - A shared opacity slider applies to every selected layer.
  - Distribute horizontally/vertically with equal gaps.
  - Group (`Ctrl+G`) and ungroup (`Ctrl+Shift+G`) without changing absolute positions.
- **Editing Workflow**:
  - Select, drag, resize, duplicate (`Ctrl+D`), copy/cut/paste (`Ctrl+C/X/V`), select all (`Ctrl+A`).
  - Right-click the canvas for a context menu with clipboard, group, z-order, lock, delete and SVG-to-PNG actions.
  - 80-step undo/redo that restores the selection with each step.
  - Floating canvas zoom controls (out, reset to 100%, in, fit) that stay available in preview mode.
  - Full-screen **preview mode** with no editor chrome (`Ctrl+Shift+P`, exit with `Esc`).
  - Keyboard shortcut sheet (`?`), a searchable command palette (`Ctrl+K`) and a shortcut for every common action.
- **Session Persistence**:
  - Autosaves the document, selection and viewport to `localStorage`.
  - Restores safely: malformed or older sessions are validated and backed up instead of crashing.
  - Manual save with the Save button or `Ctrl+S`.
- **Documents**:
  - **Import** versioned JSON documents (or legacy node arrays) from a file, drop zone or paste box.
  - **Export** the full document JSON, with screen resolution and GUI scale included.
  - **Export PNG** of the pixel-accurate screen at 2× scaled resolution (transparent unless a document background is set).
- **Runtime Interaction Codegen**:
  - Generated Java extends `GuiScreen` and overrides click, drag, release, wheel and key handlers; Kotlin emits a render hook plus the same handler methods.
  - Every control gets a public state field (checked/value/text/key/index) used by the draw code, so toggling a switch or dragging a slider changes the exported UI at runtime.
  - A single `ControlListener` callback reports `(id, checked, value, text)` for config/module binding; radio groups uncheck their siblings and clipping containers constrain hit-testing.
- **Live Code Generation**:
  - **Kotlin (NanoVG)**: draw calls for the BlossomClient API (`NanoVGUtils.roundrect`, `roundrectComplex`, `roundrectStroke`, `shadowRect`, `gradientRectH/V`, and `NanoVGFonts` text).
  - **Vanilla Minecraft 1.8.9 (`GuiScreen`)**: classic `GlStateManager` / `drawRect` / `drawGradientRect` code with integer-safe coordinates. Rounded corners, shadows and arbitrary gradient angles are approximated because 1.8.9 exposes no such primitives.
  - Text is escaped correctly, opacity is multiplied into colors, and nested nodes are indented.
  - **JSON Schema**: portable document for runtime deserialization.
  - Image nodes emit `ResourceLocation` + `drawModalRectWithCustomSizedTexture` (Java) or `NanoVGUtils.image` (Kotlin), and clipped containers emit scissor calls. The Export dialog lists every known approximation before you copy.
- **Pre-built Templates**:
  - Modern Client Watermark
  - TargetHUD (PVP)
  - ClickGUI Module Panel
  - Figma Control Kit (switch, slider, progress, badge, checkbox, input)
  - Notification Toast
  - Scoreboard HUD
  - Keystroke HUD (WASD)
  - ClickGUI Settings Window (keybinds, dropdown, radio group, scrollbar)
  - LiquidBounce ClickGUI (pill tabs, search bar, module rows, color setting)
  - Render Primitives (circle, ring, triangle, line, range progress, glass, concave corner)
  - Presets are **added to the current canvas** instead of replacing the document.
- **Control Components**:
  - Switch, slider, progress bar, badge, checkbox, radio, input, dropdown, keybind, scrollbar and divider.
  - LiquidBounce-inspired nodes remain compatible with existing documents and presets, but are hidden from the Elements palette.
- **Render Primitives**:
  - Circle and ring with gradients, borders and glow; line; triangle; range progress; glass panel; concave corner fillet.
  - Kotlin/NanoVG export maps directly to `NanoVGUtils.circle`, `gradientCircle`, `line`, `triangle`, `rangeProgressRoundRect`, `glass` and `concaveFillet`.
  - Dedicated inspector controls for every component prop, with color pickers that preserve alpha.
  - Canvas rendering and Kotlin (NanoVG) / Java (OpenGL) draw calls for every component.
  - Generated Kotlin uses BlossomClient's `NanoVGUtils`/`NanoVGFonts`; Inter/Minecraftia map to Nunito and JetBrains Mono maps to Consolas.

---

## 🛠️ Tech Stack

- **Framework:** [Svelte 5](https://svelte.dev/) (Runes: `$state`, `$derived`, `$effect`, `$props`)
- **UI Components:** [shadcn-svelte](https://shadcn-svelte.com/) + [bits-ui](https://next.bits-ui.com/)
- **Styling:** [Tailwind CSS v4](https://tailwindcss.com/)
- **Icons:** [Lucide Svelte](https://lucide.dev/)
- **Bundler:** [Vite](https://vite.dev/)

---

## ⌨️ Shortcuts

| Action | Shortcut |
| --- | --- |
| Move / Hand tools | `V` / `H` |
| Frame / Rectangle / Text tools | `F` / `R` / `T` |
| Eyedropper / Lasso / Magic wand | `I` / `L` / `W` |
| Pan | Space-drag / middle-drag / Alt-drag on empty canvas |
| Zoom | Scroll (at cursor), `Ctrl` `+` / `-` |
| Reset zoom to 100% / fit screen | `Ctrl+0` / `Ctrl+1` / toolbar button |
| Zoom to selection | `Shift+2` |
| Keep aspect ratio / resize from centre | `Shift` / `Alt` while dragging a handle |
| Rulers | `Ctrl+R` / `Shift+R` |
| Command palette | `Ctrl+K` |
| Undo / redo | `Ctrl+Z` / `Ctrl+Shift+Z` / `Ctrl+Y` |
| Select all | `Ctrl+A` |
| Group / ungroup | `Ctrl+G` / `Ctrl+Shift+G` |
| Duplicate / copy / cut / paste | `Ctrl+D` / `Ctrl+C` / `Ctrl+X` / `Ctrl+V`; `Alt`-drag a layer to duplicate |
| Lock / unlock layers | `Ctrl+Shift+L` |
| Preview / exit preview | `Ctrl+Shift+P` / `Esc` |
| Nudge 1px / 5px | Arrows / `Shift` + arrows |
| Forward / backward | `Ctrl+]` / `Ctrl+[` |
| Rename layer | `F2` |
| New / Save / Export | `Ctrl+N` / `Ctrl+S` / `Ctrl+E` |
| Import document | `Ctrl+O` |
| Shortcut sheet | `?` |
| Animation timeline (focused): play / pause | `Space` |
| Animation timeline: seek 50ms / 250ms | `←` `→` / `Shift` + `←` `→` |
| Animation timeline: delete / duplicate keyframe | `Delete` / `Ctrl+D` |
| Exit preview / deselect / cancel tool | `Esc` |

---

## 🚀 Getting Started

### Prerequisites
- [Bun](https://bun.sh/) 1.x

### Installation

```bash
# Clone the repository
git clone https://github.com/BlossomProjects/gl-ui-designer.git
cd gl-ui-designer

# Install dependencies
bun install

# Start local development server
bun run dev
```

Visit `http://localhost:5173` (or the port specified in terminal) to start designing!

### Building for Production

```bash
bun run build
```

---

## 📜 License

MIT License. Designed with ❤️ for Minecraft client developers.
