import type { UINode } from '../types/schema';
import { parseColor } from './common';
import { rasterPropsFor } from './runtime';

export type CodegenTarget = 'kotlin' | 'vanilla';

export interface FidelityIssue {
	nodeId: string;
	nodeName: string;
	nodeType: string;
	losses: string[];
}

function clamp01(value: number): number {
	return Math.min(1, Math.max(0, value));
}

function rotationOf(node: UINode): number {
	return node.transform.rotation ?? 0;
}

function hasRoundedCorners(node: UINode): boolean {
	return node.style.radius.some((radius) => radius > 0);
}
/** True when the node uses an anchor other than the top-left default. */
function hasCustomAnchors(node: UINode): boolean {
	return node.anchors.horizontal !== 'left' || node.anchors.vertical !== 'top';
}

function hasUniformRadius(node: UINode): boolean {
	const [tl, tr, br, bl] = node.style.radius;
	return tl === tr && tr === br && br === bl;
}

/** Matches the generator: only exact horizontal/vertical angles survive. */
function angleIsApproximated(angle: number | undefined): boolean {
	const degrees = (((angle ?? 90) % 360) + 360) % 360;
	const offAxis = Math.abs(((degrees % 90) + 90) % 90);
	return offAxis > 1 && offAxis < 89;
}

function drawsOwnBase(node: UINode): boolean {
	return (
		node.type === 'switch' ||
		node.type === 'checkbox' ||
		node.type === 'radio' ||
		node.type === 'circle' ||
		node.type === 'line' ||
		node.type === 'triangle' ||
		node.type === 'rangeProgress' ||
		node.type === 'glass' ||
		node.type === 'concaveCorner'
	);
}

/** Components whose labels always use Inter in the preview and a mapped font in codegen. */
function hasInterLabelText(node: UINode): boolean {
	switch (node.type) {
		case 'badge':
			return Boolean(node.badgeProps?.label);
		case 'checkbox':
			return Boolean(node.checkboxProps?.label);
		case 'radio':
			return Boolean(node.radioProps?.label);
		case 'input':
			return Boolean(node.inputProps?.value || node.inputProps?.placeholder);
		case 'dropdown':
			return Boolean(node.dropdownProps?.value || node.dropdownProps?.placeholder);
		case 'keybind':
			return Boolean(
				node.keybindProps?.keyLabel ||
					(node.keybindProps?.showLabel && node.keybindProps?.label)
			);
		case 'tabs':
			return Boolean(node.tabsProps?.items.trim());
		case 'searchBar':
			return Boolean(node.searchBarProps?.value || node.searchBarProps?.placeholder);
		case 'moduleRow':
			return Boolean(node.moduleRowProps?.label);
		case 'colorSwatch':
			return Boolean(node.colorSwatchProps?.label || node.colorSwatchProps?.showValue);
		default:
			return false;
	}
}

function isNoTint(tint: string): boolean {
	const value = String(tint ?? '').trim();
	if (!value) return true;
	const color = parseColor(value);
	return color.a === 0 || (color.r === 255 && color.g === 255 && color.b === 255 && color.a === 255);
}

function imagePathLosses(node: UINode, losses: Set<string>) {
	const props = rasterPropsFor(node);
	if (!props) return;
	if (!props.assetPath.trim()) {
		losses.add('image is not emitted without a resource path');
		return;
	}
	if (!props.assetPath.toLowerCase().endsWith('.png')) {
		losses.add('Minecraft 1.8.9 only loads PNG textures');
	}
	if (node.style.radius.some((value) => value > 0)) {
		losses.add('image corners use a rectangular scissor');
	}
	if (node.type === 'svg') {
		losses.add('SVG is referenced as a PNG texture for export (export it from the inspector)');
	}
}

function kotlinLosses(node: UINode, alpha: number): string[] {
	const losses = new Set<string>();
	if (rotationOf(node) !== 0) losses.add('rotation is not emitted');
	if (hasCustomAnchors(node)) losses.add('anchors are resolved at design time and not emitted');
	if (node.style.blur?.enabled && node.style.blur.radius > 0) {
		losses.add('layer blur is preview-only');
	}
	if (node.style.mask?.enabled) {
		losses.add('reveal mask is preview-only');
		if ((node.style.mask.feather ?? 0) > 0) {
			losses.add('mask feather is preview-only');
		}
	}
	if (node.clipContent && node.style.radius.some((value) => value > 0)) {
		losses.add('rounded clipping becomes a rectangular scissor');
	}

	const raster = rasterPropsFor(node);
	if (raster) {
		imagePathLosses(node, losses);
		if (!isNoTint(raster.tint) || alpha < 1) {
			losses.add('image tint/opacity are not emitted in Kotlin');
		}
		if (raster.smoothing) {
			losses.add('image smoothing is not emitted in Kotlin');
		}
	}

	const ownBase = drawsOwnBase(node);
	const gradient = node.style.gradient;
	if (!ownBase && node.style.fillType === 'gradient' && gradient) {
		if (gradient.type === 'radial') {
			losses.add('radial gradient falls back to the start colour');
		} else if (angleIsApproximated(gradient.angle)) {
			losses.add('gradient angle is snapped to horizontal/vertical');
		}
		if (!hasUniformRadius(node)) {
			losses.add('gradient uses only the top-left corner radius');
		}
	}

	if (
		!ownBase &&
		node.style.border?.enabled &&
		node.style.border.width > 0 &&
		!hasUniformRadius(node)
	) {
		losses.add('border uses only the top-left corner radius');
	}

	if (!ownBase && node.style.shadow?.enabled && node.style.fillType === 'none') {
		losses.add('shadow is skipped because the fill type is "none"');
	}

	if (
		!ownBase &&
		node.style.shadow?.enabled &&
		node.style.fillType !== 'none' &&
		node.transform.width > 0 &&
		node.transform.height > 0 &&
		!hasUniformRadius(node)
	) {
		losses.add('shadow uses only the top-left corner radius');
	}

	if (ownBase && node.style.shadow?.enabled && (node.style.shadow.spread ?? 0) > 0) {
		losses.add('shadow spread is ignored on this component');
	}

	if (hasInterLabelText(node)) {
		losses.add('component label font "Inter" is substituted with Nunito');
	}

	if (node.type === 'slider') {
		losses.add('slider knob shadow is preview-only');
	}

	if (node.type === 'circle') {
		if (node.style.fillType === 'gradient' && node.style.gradient) {
			if (node.style.gradient.type === 'radial') {
				losses.add('radial gradient falls back to the start colour');
			} else if (angleIsApproximated(node.style.gradient.angle)) {
				losses.add('gradient angle is snapped to horizontal/vertical');
			}
		}
		if (node.style.shadow?.enabled && (node.style.shadow.spread ?? 0) > 0) {
			losses.add('shadow spread is ignored on circles');
		}
	}

	if (node.type === 'triangle' && node.style.fillType === 'gradient') {
		losses.add('triangle gradient uses the start colour only');
	}

	if (node.type === 'rangeProgress') {
		if (node.style.fillType === 'gradient') {
			losses.add('range track uses the solid fill colour');
		}
		if (!hasUniformRadius(node)) {
			losses.add('range progress uses only the top-left radius');
		}
	}

	if (node.type === 'glass' && !hasUniformRadius(node)) {
		losses.add('glass uses only the top-left radius');
	}

	if (
		(node.type === 'line' ||
			node.type === 'triangle' ||
			node.type === 'rangeProgress' ||
			node.type === 'concaveCorner') &&
		node.style.shadow?.enabled
	) {
		losses.add('shadow is not emitted for this primitive');
	}

	if (node.type === 'glass' && node.style.shadow?.enabled) {
		losses.add('glass uses the helper shadow instead of the style shadow');
	}

	if (
		(node.type === 'line' || node.type === 'rangeProgress' || node.type === 'glass' || node.type === 'concaveCorner') &&
		node.style.border?.enabled &&
		node.style.border.width > 0
	) {
		losses.add('this primitive ignores the style border');
	}

	if (node.type === 'text' && node.textProps) {
		const mapped = node.textProps.fontFamily === 'JetBrains Mono' ? 'Consolas' : 'Nunito';
		losses.add(`font "${node.textProps.fontFamily}" is substituted with ${mapped}`);
	}

	return [...losses];
}

function vanillaLosses(node: UINode): string[] {
	const losses = new Set<string>();
	if (rotationOf(node) !== 0) losses.add('rotation is not emitted');
	if (hasCustomAnchors(node)) losses.add('anchors are resolved at design time and not emitted');
	if (node.style.blur?.enabled && node.style.blur.radius > 0) {
		losses.add('layer blur is preview-only');
	}
	if (node.style.mask?.enabled) {
		losses.add('reveal mask is preview-only');
		if ((node.style.mask.feather ?? 0) > 0) {
			losses.add('mask feather is preview-only');
		}
	}
	if (node.animation?.enabled) {
		losses.add('animation is not emitted (use the Kotlin/NanoVG target)');
		if (node.animation.trigger === 'click') {
			losses.add('on-click triggers are not emitted in Vanilla OpenGL');
		}
	}
	if (node.clipContent && node.style.radius.some((value) => value > 0)) {
		losses.add('rounded clipping becomes a rectangular scissor');
	}
	if (hasRoundedCorners(node)) losses.add('rounded corners render as sharp rectangles');
	if (node.style.shadow?.enabled) losses.add('drop shadows are not emitted');

	const raster = rasterPropsFor(node);
	if (raster) {
		imagePathLosses(node, losses);
		if (!isNoTint(raster.tint)) {
			losses.add('image tint is multiplied into the texture (preview recolours the sprite)');
		}
		if (raster.smoothing) {
			losses.add('image smoothing is ignored (Minecraft uses nearest-neighbour)');
		}
	}

	if (node.style.fillType === 'gradient' && node.style.gradient) {
		const degrees = (((node.style.gradient.angle ?? 90) % 360) + 360) % 360;
		if (node.style.gradient.type === 'radial') {
			losses.add('radial gradient becomes a vertical two-colour gradient');
		} else if (degrees !== 90 && degrees !== 270) {
			losses.add('gradient angle is ignored (always vertical)');
		}
	}

	if (node.type === 'text' && node.textProps) {
		losses.add('font size, family and weight are ignored (fixed 8px Minecraft font)');
	}
	if (hasInterLabelText(node)) {
		losses.add('component label uses the fixed 8px Minecraft font (Inter in preview)');
	}
	if (node.type === 'switch') losses.add('switch track and knob are drawn as squares');
	if (node.type === 'checkbox') losses.add('checkbox corners are square');
	if (node.type === 'keybind') losses.add('key cap corners are square');
	if (node.type === 'radio') losses.add('radio is drawn as a square');
	if (node.type === 'progressBar') losses.add('progress fill is square');
	if (node.type === 'slider') losses.add('slider track and knob are square');
	if (node.type === 'dropdown') losses.add('chevron is replaced with the letter "v"');
	if (node.type === 'tabs') losses.add('active tab pill renders as a sharp rectangle');
	if (node.type === 'searchBar' && node.searchBarProps?.showIcon) {
		losses.add('search icon is approximated with small rectangles');
	}
	if (node.type === 'moduleRow' && node.moduleRowProps?.showChevron) {
		losses.add('expand arrow is drawn as a font glyph');
	}
	if (node.type === 'colorSwatch') losses.add('color swatch corners are square');
	if (node.type === 'circle') {
		losses.add('circle is rasterised with a 48-segment fan');
		if (node.style.shadow?.enabled) losses.add('circle shadow is not emitted');
		if (node.style.fillType === 'gradient') {
			losses.add('circle gradient is flattened to its start colour');
		}
	}
	if (node.type === 'line') losses.add('line width support depends on the GL driver');
	if (node.type === 'triangle' && node.style.fillType === 'gradient') {
		losses.add('triangle gradient is flattened to its start colour');
	}
	if (node.type === 'rangeProgress') losses.add('range progress corners are square');
	if (node.type === 'glass') {
		losses.add('backdrop blur is not emitted');
		losses.add('glass corners are square');
	}
	if (node.type === 'concaveCorner') losses.add('concave corner renders as a square');

	return [...losses];
}

/** Lists the per-node visual losses the selected code generator will introduce. */
export function analyzeFidelity(nodes: UINode[], target: CodegenTarget): FidelityIssue[] {
	const issues: FidelityIssue[] = [];

	const visit = (node: UINode, inheritedOpacity: number) => {
		if (!node.visible) return;
		const alpha = clamp01(inheritedOpacity * (node.style.opacity ?? 1));
		// A faded node still carries features that codegen cannot reproduce.
		// Returning here also hid every loss in its subtree.

		const losses = target === 'kotlin' ? kotlinLosses(node, alpha) : vanillaLosses(node);
		if (losses.length > 0) {
			issues.push({
				nodeId: node.id,
				nodeName: node.name,
				nodeType: node.type,
				losses,
			});
		}

		for (const child of node.children) visit(child, alpha);
	};

	for (const node of nodes) visit(node, 1);
	return issues;
}
