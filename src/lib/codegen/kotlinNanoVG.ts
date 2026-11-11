import type { UINode } from '../types/schema';

function hexToKotlinColor(hex: string): string {
  // Parses #RRGGBBAA or #RRGGBB
  if (!hex || hex === 'transparent') return 'Color(0, 0, 0, 0)';
  const clean = hex.replace('#', '');
  if (clean.length === 6) {
    const r = parseInt(clean.substring(0, 2), 16);
    const g = parseInt(clean.substring(2, 4), 16);
    const b = parseInt(clean.substring(4, 6), 16);
    if ([r, g, b].some(Number.isNaN)) return 'Color(255, 255, 255)';
    return `Color(${r}, ${g}, ${b})`;
  } else if (clean.length === 8) {
    const r = parseInt(clean.substring(0, 2), 16);
    const g = parseInt(clean.substring(2, 4), 16);
    const b = parseInt(clean.substring(4, 6), 16);
    const a = parseInt(clean.substring(6, 8), 16);
    if ([r, g, b, a].some(Number.isNaN)) return 'Color(255, 255, 255)';
    return `Color(${r}, ${g}, ${b}, ${a})`;
  }
  return `Color(255, 255, 255)`;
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

function approxTextX(text: string, x: number, width: number, fontSize: number): number {
  return x + Math.max(6, (width - text.length * fontSize * 0.56) / 2);
}

export function generateKotlinNanoVG(nodes: UINode[]): string {
  const lines: string[] = [
    'package net.bloom.client.ui.screens',
    '',
    'import net.bloom.client.ui.render.engine.nanovg.DrawHelper',
    'import net.bloom.client.ui.render.engine.nanovg.font.NanoVGFonts',
    'import java.awt.Color',
    '',
    '/** Generated with GL UI Designer for Minecraft 1.8.9 */',
    'class GeneratedScreen {',
    '    fun render(vg: Long, mouseX: Int, mouseY: Int, partialTicks: Float) {',
  ];

  function renderNode(node: UINode, indent: string) {
    if (!node.visible) return;

    const { x, y, width, height } = node.transform;
    const { style, textProps, name } = node;

    lines.push(`${indent}// Node: ${name} (${node.type})`);

    // 1. Drop shadow if enabled
    if (style.shadow?.enabled) {
      const { color, blur, spread, offsetX, offsetY } = style.shadow;
      const shadowColor = hexToKotlinColor(color);
      const radius = node.style.radius[0] || 0;
      lines.push(
        `${indent}DrawHelper.drawShadow(vg, ${x + offsetX}f, ${y + offsetY}f, ${width}f, ${height}f, radius = ${radius}f, spread = ${spread}f, blur = ${blur}f, color = ${shadowColor})`
      );
    }

    // 2. Background Shape (Solid or Gradient)
    const [tl, tr, br, bl] = style.radius;
    const isUniformRadius = tl === tr && tr === br && br === bl;
    const paintsOwnBase = node.type === 'switch' || node.type === 'checkbox';

    if (!paintsOwnBase && style.fillType === 'gradient' && style.gradient) {
      const startCol = hexToKotlinColor(style.gradient.startColor);
      const endCol = hexToKotlinColor(style.gradient.endColor);
      const angle = style.gradient.angle || 90;
      lines.push(
        `${indent}DrawHelper.drawGradientRoundedRect(vg, ${x}f, ${y}f, ${width}f, ${height}f, radius = ${tl}f, startColor = ${startCol}, endColor = ${endCol}, angle = ${angle}f)`
      );
    } else if (!paintsOwnBase && style.fillType === 'solid') {
      const col = hexToKotlinColor(style.fillColor);
      if (isUniformRadius) {
        lines.push(
          `${indent}DrawHelper.drawRoundedRect(vg, ${x}f, ${y}f, ${width}f, ${height}f, radius = ${tl}f, color = ${col})`
        );
      } else {
        lines.push(
          `${indent}DrawHelper.drawRoundedRectVarying(vg, ${x}f, ${y}f, ${width}f, ${height}f, topL = ${tl}f, topR = ${tr}f, botR = ${br}f, botL = ${bl}f, color = ${col})`
        );
      }
    }

    // 3. Border / Outline if enabled
    if (node.type !== 'checkbox' && style.border?.enabled) {
      const borderColor = hexToKotlinColor(style.border.color);
      lines.push(
        `${indent}DrawHelper.drawRoundedOutline(vg, ${x}f, ${y}f, ${width}f, ${height}f, radius = ${tl}f, thickness = ${style.border.width}f, color = ${borderColor})`
      );
    }

    // 4. Component-specific drawing
    if (node.type === 'switch' && node.switchProps) {
      const { checked, accentColor } = node.switchProps;
      const radius = Math.min(width, height) / 2;
      const track = checked ? accentColor : style.fillColor;
      const knobSize = Math.max(6, height - 6);
      const knobX = checked ? x + width - knobSize - 3 : x + 3;
      const knobY = y + (height - knobSize) / 2;
      const knobColor = checked ? contrastHex(accentColor) : '#fafafa';
      lines.push(
        `${indent}DrawHelper.drawRoundedRect(vg, ${x}f, ${y}f, ${width}f, ${height}f, radius = ${radius}f, color = ${hexToKotlinColor(track)})`
      );
      lines.push(
        `${indent}DrawHelper.drawRoundedRect(vg, ${knobX}f, ${knobY}f, ${knobSize}f, ${knobSize}f, radius = ${knobSize / 2}f, color = ${hexToKotlinColor(knobColor)})`
      );
    } else if (node.type === 'slider' && node.sliderProps) {
      const { min, max, value, accentColor } = node.sliderProps;
      const progress = Math.min(1, Math.max(0, (value - min) / (max - min || 1)));
      const knobRadius = Math.max(5, height / 2 + 1);
      const knobX = x + knobRadius + progress * Math.max(0, width - knobRadius * 2);
      const knobY = y + height / 2;
      const fillWidth = Math.min(width, Math.max(height, knobX - x));
      lines.push(
        `${indent}DrawHelper.drawRoundedRect(vg, ${x}f, ${y}f, ${fillWidth}f, ${height}f, radius = ${height / 2}f, color = ${hexToKotlinColor(accentColor)})`
      );
      lines.push(
        `${indent}DrawHelper.drawRoundedRect(vg, ${knobX - knobRadius}f, ${knobY - knobRadius}f, ${knobRadius * 2}f, ${knobRadius * 2}f, radius = ${knobRadius}f, color = ${hexToKotlinColor(accentColor)})`
      );
      lines.push(
        `${indent}DrawHelper.drawRoundedOutline(vg, ${knobX - knobRadius}f, ${knobY - knobRadius}f, ${knobRadius * 2}f, ${knobRadius * 2}f, radius = ${knobRadius}f, thickness = 1f, color = ${hexToKotlinColor(contrastHex(accentColor))})`
      );
    } else if (node.type === 'progressBar' && node.progressBarProps) {
      const { value, barColor } = node.progressBarProps;
      const fillWidth = width * Math.min(1, Math.max(0, value / 100));
      if (fillWidth > 0) {
        const radius = Math.min(width / 2, height / 2, fillWidth / 2);
        lines.push(
          `${indent}DrawHelper.drawRoundedRect(vg, ${x}f, ${y}f, ${fillWidth}f, ${height}f, radius = ${radius}f, color = ${hexToKotlinColor(barColor)})`
        );
      }
    } else if (node.type === 'badge' && node.badgeProps) {
      const { label, textColor } = node.badgeProps;
      const labelX = approxTextX(label, x, width, 11);
      lines.push(
        `${indent}DrawHelper.drawText(vg, "${label.replace(/"/g, '\\"')}", ${labelX}f, ${y + (height - 11) / 2}f, font = NanoVGFonts.INTER, size = 11f, color = ${hexToKotlinColor(textColor)}, shadow = false)`
      );
    } else if (node.type === 'checkbox' && node.checkboxProps) {
      const { label, checked, accentColor, textColor } = node.checkboxProps;
      const boxSize = Math.min(height, 16);
      const boxY = y + (height - boxSize) / 2;
      const boxColor = checked ? accentColor : '#00000000';
      lines.push(
        `${indent}DrawHelper.drawRoundedRect(vg, ${x}f, ${boxY}f, ${boxSize}f, ${boxSize}f, radius = ${Math.min(4, boxSize / 4)}f, color = ${hexToKotlinColor(boxColor)})`
      );
      lines.push(
        `${indent}DrawHelper.drawRoundedOutline(vg, ${x}f, ${boxY}f, ${boxSize}f, ${boxSize}f, radius = ${Math.min(4, boxSize / 4)}f, thickness = ${style.border?.width ?? 1.5}f, color = ${hexToKotlinColor(checked ? accentColor : style.border?.color ?? '#52525b')})`
      );
      if (checked) {
        lines.push(
          `${indent}DrawHelper.drawText(vg, "✓", ${x + boxSize * 0.2}f, ${boxY + boxSize * 0.05}f, font = NanoVGFonts.INTER, size = ${boxSize * 0.8}f, color = ${hexToKotlinColor(contrastHex(accentColor))}, shadow = false)`
        );
      }
      lines.push(
        `${indent}DrawHelper.drawText(vg, "${label.replace(/"/g, '\\"')}", ${x + boxSize + 8}f, ${y + (height - 12) / 2}f, font = NanoVGFonts.INTER, size = 12f, color = ${hexToKotlinColor(textColor)}, shadow = false)`
      );
    } else if (node.type === 'input' && node.inputProps) {
      const { value, placeholder, textColor, placeholderColor } = node.inputProps;
      const text = value || placeholder;
      if (text) {
        lines.push(
          `${indent}DrawHelper.drawText(vg, "${text.replace(/"/g, '\\"')}", ${x + 10}f, ${y + (height - 12) / 2}f, font = NanoVGFonts.INTER, size = 12f, color = ${hexToKotlinColor(value ? textColor : placeholderColor)}, shadow = false)`
        );
      }
    }

    // 5. Text Content
    if (node.type === 'text' && textProps) {
      const textColor = hexToKotlinColor(textProps.textColor);
      const fontRef =
        textProps.fontFamily === 'JetBrains Mono'
          ? 'NanoVGFonts.JETBRAINS_MONO'
          : textProps.fontFamily === 'Minecraftia'
          ? 'NanoVGFonts.MINECRAFT'
          : 'NanoVGFonts.INTER';
      const escapedText = textProps.content.replace(/"/g, '\\"');
      lines.push(
        `${indent}DrawHelper.drawText(vg, "${escapedText}", ${x}f, ${y}f, font = ${fontRef}, size = ${textProps.fontSize}f, color = ${textColor}, shadow = ${textProps.hasShadow ?? false})`
      );
    }

    // Recursively render children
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
