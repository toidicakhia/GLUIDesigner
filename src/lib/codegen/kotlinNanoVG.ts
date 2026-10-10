import type { UINode } from '../types/schema';

function hexToKotlinColor(hex: string): string {
  // Parses #RRGGBBAA or #RRGGBB
  if (!hex || hex === 'transparent') return 'Color(0, 0, 0, 0)';
  const clean = hex.replace('#', '');
  if (clean.length === 6) {
    const r = parseInt(clean.substring(0, 2), 16);
    const g = parseInt(clean.substring(2, 4), 16);
    const b = parseInt(clean.substring(4, 6), 16);
    return `Color(${r}, ${g}, ${b})`;
  } else if (clean.length === 8) {
    const r = parseInt(clean.substring(0, 2), 16);
    const g = parseInt(clean.substring(2, 4), 16);
    const b = parseInt(clean.substring(4, 6), 16);
    const a = parseInt(clean.substring(6, 8), 16);
    return `Color(${r}, ${g}, ${b}, ${a})`;
  }
  return `Color(255, 255, 255)`;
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

    if (style.fillType === 'gradient' && style.gradient) {
      const startCol = hexToKotlinColor(style.gradient.startColor);
      const endCol = hexToKotlinColor(style.gradient.endColor);
      const angle = style.gradient.angle || 90;
      lines.push(
        `${indent}DrawHelper.drawGradientRoundedRect(vg, ${x}f, ${y}f, ${width}f, ${height}f, radius = ${tl}f, startColor = ${startCol}, endColor = ${endCol}, angle = ${angle}f)`
      );
    } else if (style.fillType === 'solid') {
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
    if (style.border?.enabled) {
      const borderColor = hexToKotlinColor(style.border.color);
      lines.push(
        `${indent}DrawHelper.drawRoundedOutline(vg, ${x}f, ${y}f, ${width}f, ${height}f, radius = ${tl}f, thickness = ${style.border.width}f, color = ${borderColor})`
      );
    }

    // 4. Text Content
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
