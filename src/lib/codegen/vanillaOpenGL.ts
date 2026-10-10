import type { UINode } from '../types/schema';

function hexToMCColorInt(hex: string): string {
  if (!hex || hex === 'transparent') return '0x00000000';
  const clean = hex.replace('#', '');
  if (clean.length === 6) {
    return `0xFF${clean.toUpperCase()}`;
  } else if (clean.length === 8) {
    // RRGGBBAA to AARRGGBB
    const rr = clean.substring(0, 2);
    const gg = clean.substring(2, 4);
    const bb = clean.substring(4, 6);
    const aa = clean.substring(6, 8);
    return `0x${aa.toUpperCase()}${rr.toUpperCase()}${gg.toUpperCase()}${bb.toUpperCase()}`;
  }
  return '0xFFFFFFFF';
}

export function generateVanillaMinecraft(nodes: UINode[]): string {
  const lines: string[] = [
    'package net.minecraft.client.gui;',
    '',
    'import net.minecraft.client.gui.GuiScreen;',
    'import net.minecraft.client.renderer.GlStateManager;',
    '',
    '/** Generated with GL UI Designer for Minecraft 1.8.9 Vanilla GuiScreen */',
    'public class CustomGuiScreen extends GuiScreen {',
    '    @Override',
    '    public void drawScreen(int mouseX, int mouseY, float partialTicks) {',
    '        super.drawScreen(mouseX, mouseY, partialTicks);',
    '',
  ];

  function renderNode(node: UINode, indent: string) {
    if (!node.visible) return;

    const { x, y, width, height } = node.transform;
    const { style, textProps, name } = node;

    lines.push(`${indent}// ${name}`);

    if (style.fillType === 'solid') {
      const colorInt = hexToMCColorInt(style.fillColor);
      lines.push(`${indent}drawRect(${x}, ${y}, ${x + width}, ${y + height}, ${colorInt});`);
    } else if (style.fillType === 'gradient' && style.gradient) {
      const startCol = hexToMCColorInt(style.gradient.startColor);
      const endCol = hexToMCColorInt(style.gradient.endColor);
      lines.push(`${indent}drawGradientRect(${x}, ${y}, ${x + width}, ${y + height}, ${startCol}, ${endCol});`);
    }

    if (node.type === 'text' && textProps) {
      const colorInt = hexToMCColorInt(textProps.textColor);
      const text = textProps.content.replace(/"/g, '\\"');
      if (textProps.hasShadow) {
        lines.push(`${indent}this.mc.fontRendererObj.drawStringWithShadow("${text}", ${x}, ${y}, ${colorInt});`);
      } else {
        lines.push(`${indent}this.mc.fontRendererObj.drawString("${text}", ${x}, ${y}, ${colorInt});`);
      }
    }

    for (const child of node.children) {
      renderNode(child, indent);
    }
  }

  for (const rootNode of nodes) {
    renderNode(rootNode, '        ');
  }

  lines.push('    }');
  lines.push('}');
  return lines.join('\n');
}
