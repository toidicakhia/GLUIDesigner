# GL UI Designer

> **Visual UI & HUD Designer for Minecraft 1.8.9 Client Developers**  
> Built with **Svelte 5**, **shadcn-svelte**, **Tailwind CSS v4**, and **Vite**.

![GL UI Designer](public/favicon.svg)

---

## 🌟 Features

- **WYSIWYG Canvas for Minecraft 1.8.9**:
  - Simulates Minecraft `ScaledResolution` across all `GUI Scale` values (`1x`, `2x`, `3x`, `4x`).
  - Screen resolution presets (`1920x1080`, `1280x720`, `854x480`, `640x360`).
  - Smooth pan, zoom, grid alignment, and smart snapping.
- **NanoVG & OpenGL Simulation**:
  - 4 independent rounded corner radii (`TL`, `TR`, `BR`, `BL`).
  - Linear gradients with angle controls.
  - Drop shadows & glow effects mirroring NanoVG's `nvgBoxGradient`.
  - Minecraft typography engine supporting section symbol formatting codes (`§a`, `§c`, `§l`, `§r`, etc.) and text drop shadows.
- **8-Point Transform Gizmo**:
  - Interactive resize handles with real-time dimension tags (`W × H`).
  - Arrow key nudging (1px default, 5px with `Shift`).
- **Session Persistence**:
  - Autosaves the document, selection and viewport to `localStorage`.
  - Restores the session on reload; manual save with the Save button or `Ctrl+S`.
- **Live Code Generation**:
  - **Kotlin (NanoVG)**: Produces clean draw calls compatible with modern client draw helpers (`DrawHelper.drawRoundedRect`, `DrawHelper.drawShadow`, `DrawHelper.drawGradientRoundedRect`, `DrawHelper.drawText`).
  - **Vanilla Minecraft 1.8.9 (`GuiScreen`)**: Generates classic `GlStateManager` and `drawRect` code.
  - **JSON Schema**: Portable schema for dynamic runtime deserialization.
- **Pre-built Templates**:
  - Modern Client Watermark
  - TargetHUD (PVP)
  - ClickGUI Module Panel
  - Figma Control Kit (switch, slider, progress, badge, checkbox, input)
- **Figma-style Control Components**:
  - Switch, slider, progress bar, badge, checkbox and input field with dedicated inspector controls.
  - Per-component rendering and generated Kotlin (NanoVG) / Java (OpenGL) draw calls.

---

## 🛠️ Tech Stack

- **Framework:** [Svelte 5](https://svelte.dev/) (Runes: `$state`, `$derived`, `$effect`, `$props`)
- **UI Components:** [shadcn-svelte](https://shadcn-svelte.com/) + [bits-ui](https://next.bits-ui.com/)
- **Styling:** [Tailwind CSS v4](https://tailwindcss.com/)
- **Icons:** [Lucide Svelte](https://lucide.dev/)
- **Bundler:** [Vite](https://vite.dev/)

---

## 🚀 Getting Started

### Prerequisites
- Node.js 20+ or Bun

### Installation

```bash
# Clone the repository
git clone https://github.com/BlossomProjects/gl-ui-designer.git
cd gl-ui-designer

# Install dependencies
npm install

# Start local development server
npm run dev
```

Visit `http://localhost:5173` (or the port specified in terminal) to start designing!

### Building for Production

```bash
npm run build
```

---

## 📜 License

MIT License. Designed with ❤️ for Minecraft client developers.
