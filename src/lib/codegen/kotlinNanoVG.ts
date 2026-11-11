import type { UINode } from '../types/schema';
import {
	commentText,
	contrastHex,
	escapeKotlin,
	f,
	hexToAwtRgb,
	indent,
} from './common';

function clamp(value: number, min: number, max: number): number {
	return Math.min(max, Math.max(min, value));
}

function fontRef(fontFamily: string, fontSize: number, bold: boolean): string {
	const font = fontFamily === 'JetBrains Mono' ? 'CONSOLAS' : 'NUNITO';
	const style = bold ? 'Style.BOLD' : 'Style.REGULAR';
	return `NanoVGFonts.${font}[${f(fontSize)}, ${style}]`;
}

function alignmentRef(align: 'left' | 'center' | 'right'): string {
	if (align === 'center') return 'TOP_CENTER';
	if (align === 'right') return 'TOP_RIGHT';
	return 'TOP_LEFT';
}

export function generateKotlinNanoVG(nodes: UINode[]): string {
	const lines: string[] = [
		'package net.bloom.client.ui.screens',
		'',
		'import net.bloom.client.utils.render.nanovg.Alignment',
		'import net.bloom.client.utils.render.nanovg.NanoVGUtils',
		'import net.bloom.client.utils.render.nanovg.font.NanoVGFonts',
		'import net.bloom.client.utils.render.nanovg.font.Style',
		'import java.awt.Color',
		'',
		'/**',
		' * Generated with GL UI Designer for Minecraft 1.8.9.',
		' *',
		' * Targets the BlossomClient NanoVG API (NanoVGUtils + NanoVGFonts).',
		' * Inter and Minecraftia map to Nunito, JetBrains Mono maps to Consolas.',
		' * Gradient angles are approximated to horizontal or vertical fills.',
		' */',
		'class GeneratedScreen {',
		'    fun render(mouseX: Int, mouseY: Int, partialTicks: Float) {',
	];

	function renderNode(node: UINode, level: number, inheritedOpacity: number) {
		if (!node.visible) return;

		const alpha = clamp(inheritedOpacity * (node.style.opacity ?? 1), 0, 1);
		if (alpha <= 0.001) return;

		const p = indent(level);
		const { x, y, width, height } = node.transform;
		const { style, textProps } = node;
		const c = (hex: string) => hexToAwtRgb(hex, alpha);
		const drawsOwnBase =
			node.type === 'switch' || node.type === 'checkbox' || node.type === 'radio';
		const [tl, tr, br, bl] = style.radius;
		const uniformRadius = tl === tr && tr === br && br === bl;

		lines.push(`${p}// ${commentText(node.name)} (${node.type})`);

		// 1. Shadow behind regular fills
		if (
			style.shadow?.enabled &&
			!drawsOwnBase &&
			style.fillType !== 'none' &&
			width > 0 &&
			height > 0
		) {
			const { color, blur, spread, offsetX, offsetY } = style.shadow;
			lines.push(
				`${p}NanoVGUtils.shadowRect(${f(x - spread)}, ${f(y - spread)}, ${f(width + spread * 2)}, ${f(height + spread * 2)}, radius = ${f(tl + spread)}, blur = ${f(Math.max(1, blur))}, shadowColor = ${c(color)}, offsetX = ${f(offsetX)}, offsetY = ${f(offsetY)})`
			);
		}

		// 2. Background fill
		if (!drawsOwnBase && style.fillType === 'gradient' && style.gradient) {
			const { startColor, endColor, angle, type } = style.gradient;
			if (type === 'radial') {
				lines.push(`${p}// Radial gradients fall back to the start color.`);
				lines.push(
					`${p}NanoVGUtils.roundrect(${f(x)}, ${f(y)}, ${f(width)}, ${f(height)}, ${f(tl)}, ${c(startColor)})`
				);
			} else {
				if (!uniformRadius) {
					lines.push(`${p}// Gradient corners use the top-left radius only.`);
				}
				const degrees = (((angle ?? 90) % 360) + 360) % 360;
				const radians = (degrees * Math.PI) / 180;
				const horizontal =
					Math.abs(Math.cos(radians)) >= Math.abs(Math.sin(radians));
				const reverse = horizontal
					? degrees > 90 && degrees < 270
					: degrees > 180;
				const start = reverse ? endColor : startColor;
				const end = reverse ? startColor : endColor;
				const axis = horizontal ? 'H' : 'V';
				const offAxis = Math.abs(((degrees % 90) + 90) % 90);
				if (offAxis > 1 && offAxis < 89) {
					lines.push(
						`${p}// Gradient angle ${Math.round(degrees)}° normalised to ${horizontal ? 'horizontal' : 'vertical'}.`
					);
				}
				lines.push(
					`${p}NanoVGUtils.gradientRect${axis}(${f(x)}, ${f(y)}, ${f(width)}, ${f(height)}, ${c(start)}, ${c(end)}, ${f(tl)})`
				);
			}
		} else if (!drawsOwnBase && style.fillType === 'solid') {
			if (uniformRadius) {
				lines.push(
					`${p}NanoVGUtils.roundrect(${f(x)}, ${f(y)}, ${f(width)}, ${f(height)}, ${f(tl)}, ${c(style.fillColor)})`
				);
			} else {
				lines.push(
					`${p}NanoVGUtils.roundrectComplex(${f(x)}, ${f(y)}, ${f(width)}, ${f(height)}, floatArrayOf(${f(tl)}, ${f(tr)}, ${f(br)}, ${f(bl)}), ${c(style.fillColor)})`
				);
			}
		}

		// 3. Border (switch, checkbox and radio draw their own)
		if (
			node.type !== 'switch' &&
			node.type !== 'checkbox' &&
			node.type !== 'radio' &&
			style.border?.enabled &&
			style.border.width > 0
		) {
			if (!uniformRadius) {
				lines.push(`${p}// Outlines use the top-left radius only.`);
			}
			lines.push(
				`${p}NanoVGUtils.roundrectStroke(${f(x)}, ${f(y)}, ${f(width)}, ${f(height)}, ${f(tl)}, ${f(style.border.width)}, ${c(style.border.color)})`
			);
		}

		// 4. Components
		if (node.type === 'switch' && node.switchProps) {
			const { checked, accentColor } = node.switchProps;
			const trackW = Math.max(2, width);
			const trackH = Math.max(2, height);
			const radius = Math.min(trackW, trackH) / 2;
			const knobSize = Math.min(Math.max(2, trackH - 6), Math.max(2, trackW - 4));
			const pad = Math.min(3, Math.max(1, (trackH - knobSize) / 2));
			const knobX = checked ? x + trackW - knobSize - pad : x + pad;
			const knobY = y + (trackH - knobSize) / 2;
			const knobColor = checked ? contrastHex(accentColor) : '#fafafa';

			if (style.shadow?.enabled) {
				const { color, blur, offsetX, offsetY } = style.shadow;
				lines.push(
					`${p}NanoVGUtils.shadowRect(${f(x)}, ${f(y)}, ${f(trackW)}, ${f(trackH)}, radius = ${f(radius)}, blur = ${f(Math.max(1, blur))}, shadowColor = ${c(color)}, offsetX = ${f(offsetX)}, offsetY = ${f(offsetY)})`
				);
			}
			lines.push(
				`${p}NanoVGUtils.roundrect(${f(x)}, ${f(y)}, ${f(trackW)}, ${f(trackH)}, ${f(radius)}, ${c(checked ? accentColor : style.fillColor)})`
			);
			if (style.border?.enabled && style.border.width > 0) {
				lines.push(
					`${p}NanoVGUtils.roundrectStroke(${f(x)}, ${f(y)}, ${f(trackW)}, ${f(trackH)}, ${f(radius)}, ${f(style.border.width)}, ${c(style.border.color)})`
				);
			}
			lines.push(
				`${p}NanoVGUtils.roundrect(${f(knobX)}, ${f(knobY)}, ${f(knobSize)}, ${f(knobSize)}, ${f(knobSize / 2)}, ${c(knobColor)})`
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
					`${p}NanoVGUtils.roundrect(${f(x)}, ${f(y)}, ${f(fillWidth)}, ${f(height)}, ${f(height / 2)}, ${c(accentColor)})`
				);
			}
			lines.push(
				`${p}NanoVGUtils.circle(${f(knobX)}, ${f(knobY)}, ${f(knobRadius)}, ${c(accentColor)})`
			);
			lines.push(
				`${p}NanoVGUtils.circle(${f(knobX)}, ${f(knobY)}, ${f(knobRadius)}, 1f, ${c(contrastHex(accentColor))})`
			);
		} else if (node.type === 'progressBar' && node.progressBarProps) {
			const { value, barColor } = node.progressBarProps;
			const fillWidth = width * clamp(value / 100, 0, 1);
			if (fillWidth > 0) {
				const radius = Math.min(width / 2, height / 2, fillWidth / 2);
				lines.push(
					`${p}NanoVGUtils.roundrect(${f(x)}, ${f(y)}, ${f(fillWidth)}, ${f(height)}, ${f(radius)}, ${c(barColor)})`
				);
			}
		} else if (node.type === 'badge' && node.badgeProps) {
			const { label, textColor } = node.badgeProps;
			if (label) {
				lines.push(
					`${p}${fontRef('Inter', 11, true)}.text("${escapeKotlin(label)}", ${f(x)}, ${f(y)}, ${f(width)}, ${f(height)}, ${c(textColor)}, Alignment.CENTER)`
				);
			}
		} else if (node.type === 'checkbox' && node.checkboxProps) {
			const { label, checked, accentColor, textColor } = node.checkboxProps;
			const boxSize = Math.max(0, Math.min(height, 16, width));
			const boxY = y + (height - boxSize) / 2;
			const boxRadius = Math.min(4, boxSize / 4);
			const borderColor = checked ? accentColor : (style.border?.color ?? '#52525b');
			const borderWidth = style.border?.width ?? 1.5;

			if (style.shadow?.enabled) {
				const { color, blur, offsetX, offsetY } = style.shadow;
				lines.push(
					`${p}NanoVGUtils.shadowRect(${f(x)}, ${f(boxY)}, ${f(boxSize)}, ${f(boxSize)}, radius = ${f(boxRadius)}, blur = ${f(Math.max(1, blur))}, shadowColor = ${c(color)}, offsetX = ${f(offsetX)}, offsetY = ${f(offsetY)})`
				);
			}
			if (checked) {
				lines.push(
					`${p}NanoVGUtils.roundrect(${f(x)}, ${f(boxY)}, ${f(boxSize)}, ${f(boxSize)}, ${f(boxRadius)}, ${c(accentColor)})`
				);
			} else if (style.fillType === 'solid') {
				lines.push(
					`${p}NanoVGUtils.roundrect(${f(x)}, ${f(boxY)}, ${f(boxSize)}, ${f(boxSize)}, ${f(boxRadius)}, ${c(style.fillColor)})`
				);
			}
			lines.push(
				`${p}NanoVGUtils.roundrectStroke(${f(x)}, ${f(boxY)}, ${f(boxSize)}, ${f(boxSize)}, ${f(boxRadius)}, ${f(borderWidth)}, ${c(borderColor)})`
			);
			if (checked && boxSize > 4) {
				const checkColor = c(contrastHex(accentColor));
				const checkWidth = Math.max(1.5, boxSize * 0.12);
				lines.push(
					`${p}NanoVGUtils.line(${f(x + boxSize * 0.25)}, ${f(boxY + boxSize * 0.52)}, ${f(x + boxSize * 0.44)}, ${f(boxY + boxSize * 0.72)}, ${f(checkWidth)}, ${checkColor})`
				);
				lines.push(
					`${p}NanoVGUtils.line(${f(x + boxSize * 0.44)}, ${f(boxY + boxSize * 0.72)}, ${f(x + boxSize * 0.78)}, ${f(boxY + boxSize * 0.3)}, ${f(checkWidth)}, ${checkColor})`
				);
			}
			if (label) {
				lines.push(
					`${p}${fontRef('Inter', 12, false)}.text("${escapeKotlin(label)}", ${f(x + boxSize + 8)}, ${f(y)}, ${f(Math.max(0, width - boxSize - 8))}, ${f(height)}, ${c(textColor)}, Alignment.CENTER_LEFT)`
				);
			}
		} else if (node.type === 'radio' && node.radioProps) {
			const { label, checked, accentColor, textColor } = node.radioProps;
			const size = Math.max(0, Math.min(height, 16, width));
			const cx = x + size / 2;
			const cy = y + height / 2;
			const borderColor = checked ? accentColor : (style.border?.color ?? '#52525b');
			const borderWidth = Math.max(1, style.border?.width ?? 1.5);

			if (style.shadow?.enabled) {
				const { color, blur, offsetX, offsetY } = style.shadow;
				lines.push(
					`${p}NanoVGUtils.shadowRect(${f(x)}, ${f(y + (height - size) / 2)}, ${f(size)}, ${f(size)}, radius = ${f(size / 2)}, blur = ${f(Math.max(1, blur))}, shadowColor = ${c(color)}, offsetX = ${f(offsetX)}, offsetY = ${f(offsetY)})`
				);
			}
			if (checked) {
				lines.push(
					`${p}NanoVGUtils.circle(${f(cx)}, ${f(cy)}, ${f(size / 2)}, ${c(accentColor)})`
				);
				lines.push(
					`${p}NanoVGUtils.circle(${f(cx)}, ${f(cy)}, ${f(Math.max(1.5, size * 0.22))}, ${c(contrastHex(accentColor))})`
				);
			}
			lines.push(
				`${p}NanoVGUtils.circle(${f(cx)}, ${f(cy)}, ${f(Math.max(0, size / 2 - borderWidth / 2))}, ${f(borderWidth)}, ${c(borderColor)})`
			);
			if (label) {
				lines.push(
					`${p}${fontRef('Inter', 12, false)}.text("${escapeKotlin(label)}", ${f(x + size + 8)}, ${f(y)}, ${f(Math.max(0, width - size - 8))}, ${f(height)}, ${c(textColor)}, Alignment.CENTER_LEFT)`
				);
			}
		} else if (node.type === 'input' && node.inputProps) {
			const { value, placeholder, textColor, placeholderColor } = node.inputProps;
			const text = value || placeholder;
			if (text) {
				lines.push(
					`${p}${fontRef('Inter', 12, false)}.text("${escapeKotlin(text)}", ${f(x + 10)}, ${f(y)}, ${f(Math.max(0, width - 20))}, ${f(height)}, ${c(value ? textColor : placeholderColor)}, Alignment.CENTER_LEFT)`
				);
			}
		} else if (node.type === 'dropdown' && node.dropdownProps) {
			const { value, placeholder, textColor, placeholderColor, chevronColor } =
				node.dropdownProps;
			const text = value || placeholder;
			if (text) {
				lines.push(
					`${p}${fontRef('Inter', 12, false)}.text("${escapeKotlin(text)}", ${f(x + 10)}, ${f(y)}, ${f(Math.max(0, width - 32))}, ${f(height)}, ${c(value ? textColor : placeholderColor)}, Alignment.CENTER_LEFT)`
				);
			}
			const ccx = x + width - 14;
			const ccy = y + height / 2;
			const chevron = Math.min(8, height * 0.4);
			lines.push(
				`${p}NanoVGUtils.triangle(${f(ccx - chevron / 2)}, ${f(ccy - chevron / 4)}, ${f(ccx + chevron / 2)}, ${f(ccy - chevron / 4)}, ${f(ccx)}, ${f(ccy + chevron / 4)}, ${c(chevronColor)})`
			);
		} else if (node.type === 'keybind' && node.keybindProps) {
			const { label, keyLabel, labelColor, keyColor, keyTextColor, showLabel } =
				node.keybindProps;
			const capHeight = clamp(height, 12, 18);
			const capY = y + (height - capHeight) / 2;
			const capWidth = Math.min(
				Math.max(1, width),
				Math.max(18, keyLabel.length * 6 + 10)
			);
			const capX = showLabel ? x + width - capWidth : x + (width - capWidth) / 2;
			if (showLabel && label) {
				lines.push(
					`${p}${fontRef('Inter', 12, false)}.text("${escapeKotlin(label)}", ${f(x)}, ${f(y)}, ${f(Math.max(0, width - capWidth - 8))}, ${f(height)}, ${c(labelColor)}, Alignment.CENTER_LEFT)`
				);
			}
			lines.push(
				`${p}NanoVGUtils.roundrect(${f(capX)}, ${f(capY)}, ${f(capWidth)}, ${f(capHeight)}, ${f(Math.min(4, capHeight / 3))}, ${c(keyColor)})`
			);
			lines.push(
				`${p}${fontRef('Inter', 10, true)}.text("${escapeKotlin(keyLabel || '?')}", ${f(capX)}, ${f(capY)}, ${f(capWidth)}, ${f(capHeight)}, ${c(keyTextColor)}, Alignment.CENTER)`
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
			const offset =
				(Math.max(0, trackLength - thumbLength) * clamp(value, 0, 100)) / 100;
			const radius = Math.min(thickness / 2, 4);
			if (vertical) {
				lines.push(
					`${p}NanoVGUtils.roundrect(${f(x)}, ${f(y + offset)}, ${f(thickness)}, ${f(thumbLength)}, ${f(radius)}, ${c(thumbColor)})`
				);
			} else {
				lines.push(
					`${p}NanoVGUtils.roundrect(${f(x + offset)}, ${f(y)}, ${f(thumbLength)}, ${f(thickness)}, ${f(radius)}, ${c(thumbColor)})`
				);
			}
		}

		// 5. Text content (NVGFont parses § formatting itself)
		if (node.type === 'text' && textProps) {
			const contentLines = String(textProps.content ?? '').split('\n');
			const lineHeight = textProps.fontSize * 1.2;
			const blockHeight = textProps.fontSize + (contentLines.length - 1) * lineHeight;
			const top = y + (height - blockHeight) / 2;
			const font = fontRef(
				textProps.fontFamily,
				textProps.fontSize,
				textProps.fontWeight === 'bold'
			);
			const alignment = alignmentRef(textProps.textAlign);
			const shadowColor = hexToAwtRgb('#000000a6', alpha);

			contentLines.forEach((line, index) => {
				if (!line) return;
				const boxY = top + index * lineHeight;
				if (textProps.hasShadow) {
					lines.push(
						`${p}${font}.text("${escapeKotlin(line)}", ${f(x)}, ${f(boxY + 1)}, ${f(width)}, ${f(lineHeight)}, ${shadowColor}, Alignment.${alignment})`
					);
				}
				lines.push(
					`${p}${font}.text("${escapeKotlin(line)}", ${f(x)}, ${f(boxY)}, ${f(width)}, ${f(lineHeight)}, ${c(textProps.textColor)}, Alignment.${alignment})`
				);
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
