import type { UINode } from '../types/schema';

function hexToMCColorInt(hex: string): string {
  if (!hex || hex === 'transparent') return '0x00000000';
  const clean = hex.replace('#', '');
  if (!/^[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/.test(clean)) return '0xFFFFFFFF';
  if (clean.length === 6) {
    return `0xFF${clean.toUpperCase()}`;
  }
  // RRGGBBAA to AARRGGBB
  const rr = clean.substring(0, 2);
  const gg = clean.substring(2, 4);
  const bb = clean.substring(4, 6);
  const aa = clean.substring(6, 8);
  return `0x${aa.toUpperCase()}${rr.toUpperCase()}${gg.toUpperCase()}${bb.toUpperCase()}`;
}

function contrastHex(hex: string): string {
  const clean = hex.replace('#', '');
  if (clean.length < 6) return '#ffffff';
  const r = parseInt(clean.substring(0, 2), 16);
  const g = parseInt(clean.substring(2, 4), 16);
  const b = parseInt(clean.substring(4, 6), 16);
  if ([r, g, b].some((value) => Number.isNaN(value))) return '#ffffff';
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance > 150 ? '#18181b' : '#ffffff';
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

    const paintsOwnBase = node.type === 'switch' || node.type === 'checkbox';

    if (!paintsOwnBase && style.fillType === 'solid') {
      const colorInt = hexToMCColorInt(style.fillColor);
      lines.push(`${indent}drawRect(${x}, ${y}, ${x + width}, ${y + height}, ${colorInt});`);
    } else if (!paintsOwnBase && style.fillType === 'gradient' && style.gradient) {
      const startCol = hexToMCColorInt(style.gradient.startColor);
      const endCol = hexToMCColorInt(style.gradient.endColor);
      lines.push(`${indent}drawGradientRect(${x}, ${y}, ${x + width}, ${y + height}, ${startCol}, ${endCol});`);
    }

    if (node.type === 'switch' && node.switchProps) {
      const { checked, accentColor } = node.switchProps;
      const trackColor = checked ? accentColor : style.fillColor;
      const knobSize = Math.max(6, height - 6);
      const knobX = checked ? x + width - knobSize - 3 : x + 3;
      const knobY = y + (height - knobSize) / 2;
      const knobColor = checked ? contrastHex(accentColor) : '#fafafa';
      lines.push(`${indent}drawRect(${x}, ${y}, ${x + width}, ${y + height}, ${hexToMCColorInt(trackColor)});`);
      lines.push(`${indent}drawRect(${knobX}, ${knobY}, ${knobX + knobSize}, ${knobY + knobSize}, ${hexToMCColorInt(knobColor)});`);
    } else if (node.type === 'slider' && node.sliderProps) {
      const { min, max, value, accentColor } = node.sliderProps;
      const progress = Math.min(1, Math.max(0, (value - min) / (max - min || 1)));
      const knobSize = Math.max(10, height + 2);
      const knobX = x + knobSize / 2 + progress * Math.max(0, width - knobSize);
      const knobY = y + height / 2 - knobSize / 2;
      const fillWidth = Math.min(width, Math.max(height, knobX - x));
      lines.push(`${indent}drawRect(${x}, ${y}, ${x + fillWidth}, ${y + height}, ${hexToMCColorInt(accentColor)});`);
      lines.push(`${indent}drawRect(${knobX - knobSize / 2}, ${knobY}, ${knobX + knobSize / 2}, ${knobY + knobSize}, ${hexToMCColorInt(contrastHex(accentColor))});`);
      lines.push(`${indent}drawRect(${knobX - knobSize / 2 + 1}, ${knobY + 1}, ${knobX + knobSize / 2 - 1}, ${knobY + knobSize - 1}, ${hexToMCColorInt(accentColor)});`);
    } else if (node.type === 'progressBar' && node.progressBarProps) {
      const { value, barColor } = node.progressBarProps;
      const fillWidth = width * Math.min(1, Math.max(0, value / 100));
      if (fillWidth > 0) {
        lines.push(`${indent}drawRect(${x}, ${y}, ${x + fillWidth}, ${y + height}, ${hexToMCColorInt(barColor)});`);
      }
    } else if (node.type === 'badge' && node.badgeProps) {
      const { label, textColor } = node.badgeProps;
      lines.push(
        `${indent}this.drawCenteredString(this.mc.fontRendererObj, "${label.replace(/"/g, '\\"')}", ${x + width / 2}, ${y + (height - 8) / 2}, ${hexToMCColorInt(textColor)});`
      );
    } else if (node.type === 'checkbox' && node.checkboxProps) {
      const { label, checked, accentColor, textColor } = node.checkboxProps;
      const boxSize = Math.min(height, 16);
      const boxY = y + (height - boxSize) / 2;
      if (checked) {
        lines.push(`${indent}drawRect(${x}, ${boxY}, ${x + boxSize}, ${boxY + boxSize}, ${hexToMCColorInt(accentColor)});`);
        lines.push(
          `${indent}drawRect(${x + 3}, ${boxY + 3}, ${x + boxSize - 3}, ${boxY + boxSize - 3}, ${hexToMCColorInt(contrastHex(accentColor))});`
        );
      } else {
        const borderColor = hexToMCColorInt(style.border?.color ?? '#52525b');
        lines.push(`${indent}drawRect(${x}, ${boxY}, ${x + boxSize}, ${boxY + 1}, ${borderColor});`);
        lines.push(`${indent}drawRect(${x}, ${boxY + boxSize - 1}, ${x + boxSize}, ${boxY + boxSize}, ${borderColor});`);
        lines.push(`${indent}drawRect(${x}, ${boxY}, ${x + 1}, ${boxY + boxSize}, ${borderColor});`);
        lines.push(`${indent}drawRect(${x + boxSize - 1}, ${boxY}, ${x + boxSize}, ${boxY + boxSize}, ${borderColor});`);
      }
      lines.push(
        `${indent}this.mc.fontRendererObj.drawString("${label.replace(/"/g, '\\"')}", ${x + boxSize + 6}, ${y + (height - 8) / 2}, ${hexToMCColorInt(textColor)});`
      );
    } else if (node.type === 'input' && node.inputProps) {
      const { value, placeholder, textColor, placeholderColor } = node.inputProps;
      const text = value || placeholder;
      if (text) {
        lines.push(
          `${indent}this.mc.fontRendererObj.drawString("${text.replace(/"/g, '\\"')}", ${x + 6}, ${y + (height - 8) / 2}, ${hexToMCColorInt(value ? textColor : placeholderColor)});`
        );
      }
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
