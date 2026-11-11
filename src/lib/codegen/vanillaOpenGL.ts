import type { UINode } from '../types/schema';
import {
	approxMcTextWidth,
	commentText,
	contrastHex,
	escapeJava,
	hexToMCColorInt,
	indent,
	int,
	stripMcFormatting,
} from './common';

function clamp(value: number, min: number, max: number): number {
	return Math.min(max, Math.max(min, value));
}

export function generateVanillaMinecraft(nodes: UINode[]): string {
	const lines: string[] = [
		'package net.minecraft.client.gui;',
		'',
		'import net.minecraft.client.gui.GuiScreen;',
		'import net.minecraft.client.renderer.GlStateManager;',
		'',
		'/**',
		' * Generated with GL UI Designer for Minecraft 1.8.9. ',
		' *',
		' * Vanilla GuiScreen only offers drawRect and drawGradientRect, so rounded',
		' * corners, spread shadows and arbitrary gradient angles are approximated.',
		' * Text uses the built-in 8px Minecraft font.',
		' */',
		'public class CustomGuiScreen extends GuiScreen {',
		'    @Override',
		'    public void drawScreen(int mouseX, int mouseY, float partialTicks) {',
		'        super.drawScreen(mouseX, mouseY, partialTicks);',
		'',
	];

	function renderNode(node: UINode, level: number, inheritedOpacity: number) {
		if (!node.visible) return;

		const alpha = clamp(inheritedOpacity * (node.style.opacity ?? 1), 0, 1);
		if (alpha <= 0.001) return;

		const p = indent(level);
		const { x, y, width, height } = node.transform;
		const { style, textProps } = node;
		const c = (hex: string) => hexToMCColorInt(hex, alpha);
		const drawsOwnBase =
			node.type === 'switch' || node.type === 'checkbox' || node.type === 'radio';

		lines.push(`${p}// ${commentText(node.name)}`);

		// Background
		if (!drawsOwnBase && style.fillType === 'solid') {
			lines.push(
				`${p}drawRect(${int(x)}, ${int(y)}, ${int(x + width)}, ${int(y + height)}, ${c(style.fillColor)});`
			);
		} else if (!drawsOwnBase && style.fillType === 'gradient' && style.gradient) {
			lines.push(
				`${p}drawGradientRect(${int(x)}, ${int(y)}, ${int(x + width)}, ${int(y + height)}, ${c(style.gradient.startColor)}, ${c(style.gradient.endColor)}); // vertical only`
			);
		}

		// Rectangular border approximation
		if (
			node.type !== 'switch' &&
			node.type !== 'checkbox' &&
			node.type !== 'radio' &&
			style.border?.enabled &&
			style.border.width > 0
		) {
			const bw = Math.max(1, Math.round(style.border.width));
			const color = c(style.border.color);
			lines.push(`${p}// border (corners are not rounded in vanilla)`);
			lines.push(`${p}drawRect(${int(x)}, ${int(y)}, ${int(x + width)}, ${int(y + bw)}, ${color});`);
			lines.push(
				`${p}drawRect(${int(x)}, ${int(y + height - bw)}, ${int(x + width)}, ${int(y + height)}, ${color});`
			);
			lines.push(`${p}drawRect(${int(x)}, ${int(y)}, ${int(x + bw)}, ${int(y + height)}, ${color});`);
			lines.push(
				`${p}drawRect(${int(x + width - bw)}, ${int(y)}, ${int(x + width)}, ${int(y + height)}, ${color});`
			);
		}

		if (node.type === 'switch' && node.switchProps) {
			const { checked, accentColor } = node.switchProps;
			const trackW = Math.max(2, width);
			const trackH = Math.max(2, height);
			const knobSize = Math.min(Math.max(2, trackH - 6), Math.max(2, trackW - 4));
			const pad = Math.min(3, Math.max(1, (trackH - knobSize) / 2));
			const knobX = checked ? x + trackW - knobSize - pad : x + pad;
			const knobY = y + (trackH - knobSize) / 2;
			const knobColor = checked ? contrastHex(accentColor) : '#fafafa';
			lines.push(
				`${p}drawRect(${int(x)}, ${int(y)}, ${int(x + trackW)}, ${int(y + trackH)}, ${c(checked ? accentColor : style.fillColor)});`
			);
			if (style.border?.enabled && style.border.width > 0) {
				const color = c(style.border.color);
				lines.push(
					`${p}drawRect(${int(x)}, ${int(y)}, ${int(x + trackW)}, ${int(y + 1)}, ${color});`
				);
				lines.push(
					`${p}drawRect(${int(x)}, ${int(y + trackH - 1)}, ${int(x + trackW)}, ${int(y + trackH)}, ${color});`
				);
				lines.push(
					`${p}drawRect(${int(x)}, ${int(y)}, ${int(x + 1)}, ${int(y + trackH)}, ${color});`
				);
				lines.push(
					`${p}drawRect(${int(x + trackW - 1)}, ${int(y)}, ${int(x + trackW)}, ${int(y + trackH)}, ${color});`
				);
			}
			lines.push(
				`${p}drawRect(${int(knobX)}, ${int(knobY)}, ${int(knobX + knobSize)}, ${int(knobY + knobSize)}, ${c(knobColor)});`
			);
		} else if (node.type === 'slider' && node.sliderProps) {
			const { min, max, value, accentColor } = node.sliderProps;
			const progress = clamp((value - min) / (max - min || 1), 0, 1);
			const knobRadius = Math.max(1, Math.min(height / 2 + 1, width / 2));
			const travel = Math.max(0, width - knobRadius * 2);
			const knobX = x + knobRadius + progress * travel;
			const knobY = y + height / 2;
			const fillWidth = Math.min(width, Math.max(0, knobX - x));
			if (fillWidth > 0) {
				lines.push(
					`${p}drawRect(${int(x)}, ${int(y)}, ${int(x + fillWidth)}, ${int(y + height)}, ${c(accentColor)});`
				);
			}
			lines.push(
				`${p}drawRect(${int(knobX - knobRadius)}, ${int(knobY - knobRadius)}, ${int(knobX + knobRadius)}, ${int(knobY + knobRadius)}, ${c(contrastHex(accentColor))});`
			);
			lines.push(
				`${p}drawRect(${int(knobX - knobRadius + 1)}, ${int(knobY - knobRadius + 1)}, ${int(knobX + knobRadius - 1)}, ${int(knobY + knobRadius - 1)}, ${c(accentColor)});`
			);
		} else if (node.type === 'progressBar' && node.progressBarProps) {
			const { value, barColor } = node.progressBarProps;
			const fillWidth = width * clamp(value / 100, 0, 1);
			if (fillWidth > 0) {
				lines.push(
					`${p}drawRect(${int(x)}, ${int(y)}, ${int(x + fillWidth)}, ${int(y + height)}, ${c(barColor)});`
				);
			}
		} else if (node.type === 'badge' && node.badgeProps) {
			const { label, textColor } = node.badgeProps;
			if (label) {
				lines.push(
					`${p}this.drawCenteredString(this.mc.fontRendererObj, "${escapeJava(label)}", ${int(x + width / 2)}, ${int(y + (height - 8) / 2)}, ${c(textColor)});`
				);
			}
		} else if (node.type === 'checkbox' && node.checkboxProps) {
			const { label, checked, accentColor, textColor } = node.checkboxProps;
			const boxSize = Math.max(0, Math.min(height, 16, width));
			const boxY = y + (height - boxSize) / 2;
			if (checked) {
				const check = c(contrastHex(accentColor));
				lines.push(
					`${p}drawRect(${int(x)}, ${int(boxY)}, ${int(x + boxSize)}, ${int(boxY + boxSize)}, ${c(accentColor)});`
				);
				// Stepped check mark built from three rects.
				lines.push(
					`${p}drawRect(${int(x + boxSize * 0.22)}, ${int(boxY + boxSize * 0.5)}, ${int(x + boxSize * 0.38)}, ${int(boxY + boxSize * 0.66)}, ${check});`
				);
				lines.push(
					`${p}drawRect(${int(x + boxSize * 0.36)}, ${int(boxY + boxSize * 0.62)}, ${int(x + boxSize * 0.54)}, ${int(boxY + boxSize * 0.78)}, ${check});`
				);
				lines.push(
					`${p}drawRect(${int(x + boxSize * 0.5)}, ${int(boxY + boxSize * 0.28)}, ${int(x + boxSize * 0.8)}, ${int(boxY + boxSize * 0.56)}, ${check});`
				);
			} else {
				const border = c(style.border?.color ?? '#52525b');
				lines.push(`${p}drawRect(${int(x)}, ${int(boxY)}, ${int(x + boxSize)}, ${int(boxY + 1)}, ${border});`);
				lines.push(
					`${p}drawRect(${int(x)}, ${int(boxY + boxSize - 1)}, ${int(x + boxSize)}, ${int(boxY + boxSize)}, ${border});`
				);
				lines.push(`${p}drawRect(${int(x)}, ${int(boxY)}, ${int(x + 1)}, ${int(boxY + boxSize)}, ${border});`);
				lines.push(
					`${p}drawRect(${int(x + boxSize - 1)}, ${int(boxY)}, ${int(x + boxSize)}, ${int(boxY + boxSize)}, ${border});`
				);
			}
			if (label) {
				lines.push(
					`${p}this.mc.fontRendererObj.drawString("${escapeJava(label)}", ${int(x + boxSize + 8)}, ${int(y + (height - 8) / 2)}, ${c(textColor)});`
				);
			}
		} else if (node.type === 'radio' && node.radioProps) {
			const { label, checked, accentColor, textColor } = node.radioProps;
			const size = Math.max(0, Math.min(height, 16, width));
			const boxY = y + (height - size) / 2;
			if (checked) {
				lines.push(
					`${p}drawRect(${int(x)}, ${int(boxY)}, ${int(x + size)}, ${int(boxY + size)}, ${c(accentColor)});`
				);
				lines.push(
					`${p}drawRect(${int(x + size * 0.3)}, ${int(boxY + size * 0.3)}, ${int(x + size * 0.7)}, ${int(boxY + size * 0.7)}, ${c(contrastHex(accentColor))});`
				);
			} else {
				const border = c(style.border?.color ?? '#52525b');
				lines.push(`${p}// radio outline`);
				lines.push(`${p}drawRect(${int(x)}, ${int(boxY)}, ${int(x + size)}, ${int(boxY + 1)}, ${border});`);
				lines.push(
					`${p}drawRect(${int(x)}, ${int(boxY + size - 1)}, ${int(x + size)}, ${int(boxY + size)}, ${border});`
				);
				lines.push(`${p}drawRect(${int(x)}, ${int(boxY)}, ${int(x + 1)}, ${int(boxY + size)}, ${border});`);
				lines.push(
					`${p}drawRect(${int(x + size - 1)}, ${int(boxY)}, ${int(x + size)}, ${int(boxY + size)}, ${border});`
				);
			}
			if (label) {
				lines.push(
					`${p}this.mc.fontRendererObj.drawString("${escapeJava(label)}", ${int(x + size + 8)}, ${int(y + (height - 8) / 2)}, ${c(textColor)});`
				);
			}
		} else if (node.type === 'input' && node.inputProps) {
			const { value, placeholder, textColor, placeholderColor } = node.inputProps;
			const text = value || placeholder;
			if (text) {
				lines.push(
					`${p}this.mc.fontRendererObj.drawString("${escapeJava(text)}", ${int(x + 10)}, ${int(y + (height - 8) / 2)}, ${c(value ? textColor : placeholderColor)});`
				);
			}
		} else if (node.type === 'dropdown' && node.dropdownProps) {
			const { value, placeholder, textColor, placeholderColor, chevronColor } =
				node.dropdownProps;
			const text = value || placeholder;
			if (text) {
				lines.push(
					`${p}this.mc.fontRendererObj.drawString("${escapeJava(text)}", ${int(x + 10)}, ${int(y + (height - 8) / 2)}, ${c(value ? textColor : placeholderColor)});`
				);
			}
			lines.push(
				`${p}this.mc.fontRendererObj.drawString("v", ${int(x + width - 12)}, ${int(y + (height - 8) / 2)}, ${c(chevronColor)});`
			);
		} else if (node.type === 'keybind' && node.keybindProps) {
			const { label, keyLabel, labelColor, keyColor, keyTextColor, showLabel } =
				node.keybindProps;
			const capHeight = clamp(height, 12, 18);
			const capY = y + (height - capHeight) / 2;
			const capWidth = Math.min(
				Math.max(1, width),
				Math.max(14, approxMcTextWidth(keyLabel || '?') + 8)
			);
			const capX = showLabel ? x + width - capWidth : x + (width - capWidth) / 2;
			if (showLabel && label) {
				lines.push(
					`${p}this.mc.fontRendererObj.drawString("${escapeJava(label)}", ${int(x)}, ${int(y + (height - 8) / 2)}, ${c(labelColor)});`
				);
			}
			lines.push(
				`${p}drawRect(${int(capX)}, ${int(capY)}, ${int(capX + capWidth)}, ${int(capY + capHeight)}, ${c(keyColor)});`
			);
			lines.push(
				`${p}this.mc.fontRendererObj.drawString("${escapeJava(keyLabel || '?')}", ${int(capX + (capWidth - approxMcTextWidth(keyLabel || '?')) / 2)}, ${int(capY + (capHeight - 8) / 2)}, ${c(keyTextColor)});`
			);
		} else if (node.type === 'scrollbar' && node.scrollbarProps) {
			const { orientation, value, thumbRatio, thumbColor } = node.scrollbarProps;
			const vertical = orientation !== 'horizontal';
			const trackLength = vertical ? height : width;
			const thickness = vertical ? width : height;
			const ratio = clamp(thumbRatio, 0.05, 1);
			const thumbLength = Math.min(
				trackLength,
				Math.max(Math.min(thickness, 12), trackLength * ratio)
			);
			const offset = (Math.max(0, trackLength - thumbLength) * clamp(value, 0, 100)) / 100;
			if (vertical) {
				lines.push(
					`${p}drawRect(${int(x)}, ${int(y + offset)}, ${int(x + thickness)}, ${int(y + offset + thumbLength)}, ${c(thumbColor)});`
				);
			} else {
				lines.push(
					`${p}drawRect(${int(x + offset)}, ${int(y)}, ${int(x + offset + thumbLength)}, ${int(y + thickness)}, ${c(thumbColor)});`
				);
			}
		}

		if (node.type === 'text' && textProps) {
			const contentLines = String(textProps.content ?? '').split('\n');
			const lineHeight = 10;
			const blockHeight = 8 + (contentLines.length - 1) * lineHeight;
			const top = y + (height - blockHeight) / 2;
			contentLines.forEach((line, index) => {
				if (!line) return;
				let textX = x;
				if (textProps.textAlign === 'center') {
					textX = x + width / 2 - approxMcTextWidth(stripMcFormatting(line)) / 2;
				} else if (textProps.textAlign === 'right') {
					textX = x + width - approxMcTextWidth(stripMcFormatting(line));
				}
				const draw = `${p}this.mc.fontRendererObj.draw${textProps.hasShadow ? 'StringWithShadow' : 'String'}("${escapeJava(line)}", ${int(textX)}, ${int(top + index * lineHeight)}, ${c(textProps.textColor)});`;
				lines.push(draw);
			});
		}

		for (const child of node.children) {
			renderNode(child, level + 1, alpha);
		}
	}

	for (const rootNode of nodes) {
		renderNode(rootNode, 2, 1);
	}

	lines.push('    }');
	lines.push('}');
	lines.push('');
	return lines.join('\n');
}
