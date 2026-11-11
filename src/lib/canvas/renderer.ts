import type { UINode } from '../types/schema';
import { MC_COLOR_CODES } from '../types/schema';

export type HandleType = 'tl' | 'tr' | 'bl' | 'br' | 't' | 'b' | 'l' | 'r';
export type CanvasTheme = 'dark' | 'light';

export interface HitResult {
  node: UINode | null;
  handle: HandleType | null;
}

interface CanvasPalette {
  workspace: string;
  screen: string;
  screenBorder: string;
  screenShadow: string;
  grid: string;
  selection: string;
  badgeFill: string;
  badgeText: string;
  handleFill: string;
}

const PALETTES: Record<CanvasTheme, CanvasPalette> = {
  dark: {
    workspace: '#0a0a0a',
    screen: '#141414',
    screenBorder: '#2a2a2a',
    screenShadow: 'rgba(0, 0, 0, 0.6)',
    grid: 'rgba(255, 255, 255, 0.05)',
    selection: '#fafafa',
    badgeFill: '#fafafa',
    badgeText: '#171717',
    handleFill: '#171717',
  },
  light: {
    workspace: '#f4f4f5',
    screen: '#ffffff',
    screenBorder: '#e4e4e7',
    screenShadow: 'rgba(0, 0, 0, 0.08)',
    grid: 'rgba(0, 0, 0, 0.06)',
    selection: '#18181b',
    badgeFill: '#18181b',
    badgeText: '#fafafa',
    handleFill: '#ffffff',
  },
};

const HANDLE_SIZE = 7;

export class CanvasRenderer {
  private ctx: CanvasRenderingContext2D;

  constructor(ctx: CanvasRenderingContext2D) {
    this.ctx = ctx;
  }

  render(
    nodes: UINode[],
    selectedId: string | null,
    viewport: {
      zoom: number;
      panX: number;
      panY: number;
      screenWidth: number;
      screenHeight: number;
      guiScale: number | string;
      showGrid: boolean;
      theme: CanvasTheme;
    }
  ) {
    const { ctx } = this;
    const canvas = ctx.canvas;
    const palette = PALETTES[viewport.theme];

    ctx.save();
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // 1. Draw outer viewport background
    ctx.fillStyle = palette.workspace;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Apply pan & zoom
    ctx.translate(viewport.panX, viewport.panY);
    ctx.scale(viewport.zoom, viewport.zoom);

    // 2. Draw Minecraft Screen Simulation Frame
    // In MC 1.8.9, scaled width = screenWidth / guiScale
    const scaleFactor = typeof viewport.guiScale === 'number' ? viewport.guiScale : 2;
    const mcScaledWidth = viewport.screenWidth / scaleFactor;
    const mcScaledHeight = viewport.screenHeight / scaleFactor;

    // Draw Screen drop shadow & frame
    ctx.save();
    ctx.shadowColor = palette.screenShadow;
    ctx.shadowBlur = 30;
    ctx.shadowOffsetY = 10;
    ctx.fillStyle = palette.screen;
    ctx.fillRect(0, 0, mcScaledWidth, mcScaledHeight);
    ctx.restore();

    // Screen border
    ctx.strokeStyle = palette.screenBorder;
    ctx.lineWidth = 1 / viewport.zoom;
    ctx.strokeRect(0, 0, mcScaledWidth, mcScaledHeight);

    // 3. Draw Grid inside screen if enabled
    if (viewport.showGrid) {
      this.drawGrid(mcScaledWidth, mcScaledHeight, 10, viewport.zoom, palette.grid);
    }

    // 4. Render all UI Nodes recursively
    for (const node of nodes) {
      this.renderNode(node);
    }

    // 5. Render Selection Box & Gizmo Handles
    if (selectedId) {
      const selected = this.findNode(selectedId, nodes);
      if (selected && selected.visible) {
        this.renderGizmo(selected, viewport.zoom, palette);
      }
    }

    ctx.restore();
  }

  private drawGrid(w: number, h: number, size: number, zoom: number, color: string) {
    const { ctx } = this;
    ctx.save();
    ctx.beginPath();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1 / zoom;

    for (let x = 0; x <= w; x += size) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
    }
    for (let y = 0; y <= h; y += size) {
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
    }
    ctx.stroke();
    ctx.restore();
  }

  private renderNode(node: UINode) {
    if (!node.visible) return;
    const { ctx } = this;
    const { x, y, width, height } = node.transform;
    const { style, textProps } = node;

    ctx.save();
    ctx.globalAlpha = style.opacity ?? 1;

    // 1. Draw Drop Shadow
    if (style.shadow?.enabled) {
      ctx.save();
      ctx.shadowColor = style.shadow.color;
      ctx.shadowBlur = style.shadow.blur;
      ctx.shadowOffsetX = style.shadow.offsetX;
      ctx.shadowOffsetY = style.shadow.offsetY;

      // Draw invisible shape just to cast shadow
      this.drawRoundedPath(x, y, width, height, style.radius);
      ctx.fillStyle = style.shadow.color;
      ctx.fill();
      ctx.restore();
    }

    // 2. Draw Shape Background (Solid or Gradient)
    if (style.fillType !== 'none') {
      this.drawRoundedPath(x, y, width, height, style.radius);

      if (style.fillType === 'gradient' && style.gradient) {
        const rad = ((style.gradient.angle || 90) * Math.PI) / 180;
        const x2 = x + Math.cos(rad) * width;
        const y2 = y + Math.sin(rad) * height;
        const grad = ctx.createLinearGradient(x, y, x2, y2);
        grad.addColorStop(0, style.gradient.startColor);
        grad.addColorStop(1, style.gradient.endColor);
        ctx.fillStyle = grad;
      } else {
        ctx.fillStyle = style.fillColor || '#ffffff';
      }
      ctx.fill();
    }

    // 3. Draw Border
    if (style.border?.enabled && style.border.width > 0) {
      this.drawRoundedPath(x, y, width, height, style.radius);
      ctx.strokeStyle = style.border.color;
      ctx.lineWidth = style.border.width;
      ctx.stroke();
    }

    // 4. Draw Text with Minecraft § code formatting
    if (node.type === 'text' && textProps) {
      this.renderMinecraftText(node);
    }

    // Recursively render children
    for (const child of node.children) {
      this.renderNode(child);
    }

    ctx.restore();
  }

  private drawRoundedPath(x: number, y: number, w: number, h: number, radius: [number, number, number, number]) {
    const { ctx } = this;
    const [tl, tr, br, bl] = radius;
    ctx.beginPath();
    ctx.moveTo(x + tl, y);
    ctx.lineTo(x + w - tr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + tr);
    ctx.lineTo(x + w, y + h - br);
    ctx.quadraticCurveTo(x + w, y + h, x + w - br, y + h);
    ctx.lineTo(x + bl, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - bl);
    ctx.lineTo(x, y + tl);
    ctx.quadraticCurveTo(x, y, x + tl, y);
    ctx.closePath();
  }

  private renderMinecraftText(node: UINode) {
    const { ctx } = this;
    const { transform, textProps } = node;
    if (!textProps) return;

    const { content, fontSize, fontFamily, fontWeight, textColor, textAlign, hasShadow } = textProps;
    const fontName = fontFamily === 'Minecraftia' ? 'Minecraftia, monospace' : fontFamily;
    ctx.font = `${fontWeight === 'bold' ? 'bold ' : ''}${fontSize}px ${fontName}, sans-serif`;
    ctx.textBaseline = 'top';

    // Parse § codes
    const parts: { text: string; color: string; isBold: boolean }[] = [];
    let currentColor = textColor;
    let isBold = fontWeight === 'bold';
    let i = 0;

    while (i < content.length) {
      if (content[i] === '§' && i + 1 < content.length) {
        const codeChar = content[i + 1].toLowerCase();
        const found = MC_COLOR_CODES.find((c) => c.code.toLowerCase() === `§${codeChar}`);
        if (found) {
          currentColor = found.hex;
          isBold = false;
        } else if (codeChar === 'l') {
          isBold = true;
        } else if (codeChar === 'r') {
          currentColor = textColor;
          isBold = false;
        }
        i += 2;
      } else {
        let nextIndex = content.indexOf('§', i);
        if (nextIndex === -1) nextIndex = content.length;
        const segment = content.substring(i, nextIndex);
        parts.push({ text: segment, color: currentColor, isBold });
        i = nextIndex;
      }
    }

    // Calculate total text width for alignment
    const totalWidth = parts.reduce((acc, part) => {
      ctx.font = `${part.isBold ? 'bold ' : ''}${fontSize}px ${fontName}, sans-serif`;
      return acc + ctx.measureText(part.text).width;
    }, 0);

    let startX = transform.x;
    if (textAlign === 'center') {
      startX = transform.x + (transform.width - totalWidth) / 2;
    } else if (textAlign === 'right') {
      startX = transform.x + transform.width - totalWidth;
    }

    let cursorX = startX;
    const textY = transform.y + (transform.height - fontSize) / 2;

    for (const part of parts) {
      ctx.font = `${part.isBold ? 'bold ' : ''}${fontSize}px ${fontName}, sans-serif`;

      // Draw shadow if requested
      if (hasShadow) {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
        ctx.fillText(part.text, cursorX + 1.2, textY + 1.2);
      }

      ctx.fillStyle = part.color;
      ctx.fillText(part.text, cursorX, textY);
      cursorX += ctx.measureText(part.text).width;
    }
  }

  private renderGizmo(node: UINode, zoom: number, palette: CanvasPalette) {
    const { ctx } = this;
    const { x, y, width, height } = node.transform;
    const pad = 1;

    ctx.save();
    // Selection outline
    ctx.strokeStyle = palette.selection;
    ctx.lineWidth = 1.5 / zoom;
    ctx.strokeRect(x - pad, y - pad, width + pad * 2, height + pad * 2);

    // Dimension badge tag
    const badgeText = `${Math.round(width)} × ${Math.round(height)}`;
    ctx.font = `10px Inter, sans-serif`;
    const textW = ctx.measureText(badgeText).width;
    const badgeX = x + width / 2 - textW / 2 - 4;
    const badgeY = y + height + 6;

    ctx.fillStyle = palette.badgeFill;
    ctx.fillRect(badgeX, badgeY, textW + 8, 16);

    ctx.fillStyle = palette.badgeText;
    ctx.textBaseline = 'middle';
    ctx.fillText(badgeText, badgeX + 4, badgeY + 8);

    // 8 resize handles
    const handles: { type: HandleType; cx: number; cy: number }[] = [
      { type: 'tl', cx: x, cy: y },
      { type: 't', cx: x + width / 2, cy: y },
      { type: 'tr', cx: x + width, cy: y },
      { type: 'r', cx: x + width, cy: y + height / 2 },
      { type: 'br', cx: x + width, cy: y + height },
      { type: 'b', cx: x + width / 2, cy: y + height },
      { type: 'bl', cx: x, cy: y + height },
      { type: 'l', cx: x, cy: y + height / 2 },
    ];

    const hs = HANDLE_SIZE / zoom;
    for (const h of handles) {
      ctx.fillStyle = palette.handleFill;
      ctx.fillRect(h.cx - hs / 2, h.cy - hs / 2, hs, hs);
      ctx.strokeStyle = palette.selection;
      ctx.lineWidth = 1.2 / zoom;
      ctx.strokeRect(h.cx - hs / 2, h.cy - hs / 2, hs, hs);
    }

    ctx.restore();
  }

  hitTest(
    nodes: UINode[],
    selectedNode: UINode | null,
    worldX: number,
    worldY: number,
    zoom: number
  ): HitResult {
    // 1. Check handles of selected node first
    if (selectedNode && selectedNode.visible && !selectedNode.locked) {
      const { x, y, width, height } = selectedNode.transform;
      const hs = (HANDLE_SIZE + 4) / zoom;

      const handles: { type: HandleType; cx: number; cy: number }[] = [
        { type: 'tl', cx: x, cy: y },
        { type: 't', cx: x + width / 2, cy: y },
        { type: 'tr', cx: x + width, cy: y },
        { type: 'r', cx: x + width, cy: y + height / 2 },
        { type: 'br', cx: x + width, cy: y + height },
        { type: 'b', cx: x + width / 2, cy: y + height },
        { type: 'bl', cx: x, cy: y + height },
        { type: 'l', cx: x, cy: y + height / 2 },
      ];

      for (const h of handles) {
        if (
          worldX >= h.cx - hs / 2 &&
          worldX <= h.cx + hs / 2 &&
          worldY >= h.cy - hs / 2 &&
          worldY <= h.cy + hs / 2
        ) {
          return { node: selectedNode, handle: h.type };
        }
      }
    }

    // 2. Check nodes in reverse order (topmost first)
    const checkNode = (node: UINode): UINode | null => {
      if (!node.visible) return null;
      for (let i = node.children.length - 1; i >= 0; i--) {
        const found = checkNode(node.children[i]);
        if (found) return found;
      }
      const { x, y, width, height } = node.transform;
      if (worldX >= x && worldX <= x + width && worldY >= y && worldY <= y + height) {
        return node;
      }
      return null;
    };

    for (let i = nodes.length - 1; i >= 0; i--) {
      const hit = checkNode(nodes[i]);
      if (hit) return { node: hit, handle: null };
    }

    return { node: null, handle: null };
  }

  private findNode(id: string, list: UINode[]): UINode | null {
    for (const node of list) {
      if (node.id === id) return node;
      const found = this.findNode(id, node.children);
      if (found) return found;
    }
    return null;
  }
}
