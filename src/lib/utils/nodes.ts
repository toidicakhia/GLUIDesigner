import {
	DOCUMENT_VERSION,
	DEFAULT_DOCUMENT_BACKGROUND,
	NODE_TYPES,
	RESOLUTION_PRESETS,
	type DocumentBackground,
	type GLUIDocument,
	type GuiScale,
	type ImageProps,
	type NodeStyle,
	type NodeType,
	type ResolutionPreset,
	type SvgProps,
	type Transform,
	type UINode,
} from '../types/schema';
import { createNode, createNodeId } from './nodeFactory';
import { MAX_IMAGE_DATA_URL } from './limits';
import { MAX_SVG_SOURCE_LENGTH, wellFormedString } from './svg';
import { sanitizeAnimation } from './animation';
import { MAX_TAB_LABEL_LENGTH, MAX_TABS, parseTabLabels } from './tabs';

const MAX_NODES = 4000;
const MAX_DEPTH = 24;
const MAX_CHILDREN = 300;
const MAX_TEXT_LENGTH = 5000;

const BLEND_MODES: NonNullable<NodeStyle['blendMode']>[] = [
	'normal', 'multiply', 'screen', 'overlay', 'darken', 'lighten',
	'color-dodge', 'soft-light', 'difference', 'exclusion',
];

const HEX_COLOR_RE = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

export function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function clampNumber(value: unknown, fallback: number, min: number, max: number): number {
	const numeric = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
	return Math.min(max, Math.max(min, numeric));
}

function booleanOr(value: unknown, fallback: boolean): boolean {
	return typeof value === 'boolean' ? value : fallback;
}

export function isHexColor(value: string): boolean {
	return value === 'transparent' || HEX_COLOR_RE.test(value);
}

export function normalizeColor(value: unknown, fallback: string): string {
	if (typeof value !== 'string') return fallback;
	const trimmed = value.trim();
	if (trimmed.toLowerCase() === 'transparent') return 'transparent';
	if (!HEX_COLOR_RE.test(trimmed)) return fallback;
	let clean = trimmed.slice(1).toLowerCase();
	if (clean.length === 3) {
		clean = clean
			.split('')
			.map((char) => char + char)
			.join('');
	}
	return `#${clean}`;
}

function sanitizeRadius(
	raw: unknown,
	fallback: [number, number, number, number]
): [number, number, number, number] {
	if (!Array.isArray(raw) || raw.length !== 4) return [...fallback];
	return raw.map((value, index) => clampNumber(value, fallback[index], 0, 10000)) as [
		number,
		number,
		number,
		number,
	];
}

function sanitizeGradient(
	raw: unknown,
	base: NodeStyle['gradient']
): NodeStyle['gradient'] {
	if (!isRecord(raw)) return base ? { ...base } : undefined;
	return {
		type: raw.type === 'radial' ? 'radial' : 'linear',
		startColor: normalizeColor(raw.startColor, '#a2a2a2'),
		endColor: normalizeColor(raw.endColor, '#535353'),
		angle: Math.round(clampNumber(raw.angle, 90, 0, 360)),
	};
}

function sanitizeBorder(raw: unknown, base: NodeStyle['border']): NodeStyle['border'] {
	if (!isRecord(raw)) return base ? { ...base } : undefined;
	return {
		enabled: booleanOr(raw.enabled, base?.enabled ?? true),
		width: clampNumber(raw.width, base?.width ?? 1, 0, 100),
		color: normalizeColor(raw.color, base?.color ?? '#404040'),
	};
}

function sanitizeShadow(raw: unknown, base: NodeStyle['shadow']): NodeStyle['shadow'] {
	if (!isRecord(raw)) return base ? { ...base } : undefined;
	return {
		enabled: booleanOr(raw.enabled, base?.enabled ?? true),
		color: normalizeColor(raw.color, base?.color ?? '#000000aa'),
		blur: clampNumber(raw.blur, base?.blur ?? 16, 0, 200),
		spread: clampNumber(raw.spread, base?.spread ?? 0, 0, 100),
		offsetX: clampNumber(raw.offsetX, base?.offsetX ?? 0, -200, 200),
		offsetY: clampNumber(raw.offsetY, base?.offsetY ?? 0, -200, 200),
	};
}

function sanitizeBlur(raw: unknown, base: NodeStyle['blur']): NodeStyle['blur'] {
	if (!isRecord(raw)) return base ? { ...base } : undefined;
	return {
		enabled: booleanOr(raw.enabled, base?.enabled ?? true),
		radius: clampNumber(raw.radius, base?.radius ?? 8, 0, 200),
	};
}

function sanitizeStyle(raw: unknown, base: NodeStyle): NodeStyle {
	const source = isRecord(raw) ? raw : {};
	const fillType =
		source.fillType === 'gradient' || source.fillType === 'none' || source.fillType === 'solid'
			? source.fillType
			: base.fillType;

	const next: NodeStyle = {
		fillType,
		fillColor: normalizeColor(source.fillColor, base.fillColor),
		radius: sanitizeRadius(source.radius, base.radius),
		opacity: clampNumber(source.opacity, base.opacity, 0, 1),
	};
	const blendSource = source.blendMode ?? base.blendMode;
	if (typeof blendSource === 'string' && BLEND_MODES.includes(blendSource as NonNullable<NodeStyle['blendMode']>)) {
		next.blendMode = blendSource as NonNullable<NodeStyle['blendMode']>;
	}

	const gradient = sanitizeGradient(source.gradient, base.gradient);
	if (gradient) next.gradient = gradient;
	else if (fillType === 'gradient') {
		next.gradient = {
			type: 'linear',
			startColor: next.fillColor,
			endColor: '#00000000',
			angle: 90,
		};
	}

	const border = sanitizeBorder(source.border, base.border);
	if (border) next.border = border;

	const shadow = sanitizeShadow(source.shadow, base.shadow);
	if (shadow) next.shadow = shadow;

	const blur = sanitizeBlur(source.blur, base.blur);
	if (blur) next.blur = blur;
	const maskSource = isRecord(source.mask) ? source.mask : null;
	if (maskSource) {
		next.mask = {
			enabled: booleanOr(maskSource.enabled, false),
			shape: maskSource.shape === 'ellipse' ? 'ellipse' : 'rect',
			inset: clampNumber(maskSource.inset, 0, 0, 500),
			feather: clampNumber(maskSource.feather, 0, 0, 100),
		};
	}

	return next;
}

function mergeProps<T extends object>(base: T | undefined, raw: unknown): T | undefined {
	if (!base) return undefined;
	const source = isRecord(raw) ? raw : {};
	const out: Record<string, unknown> = { ...(base as Record<string, unknown>) };
	for (const key of Object.keys(out)) {
		const baseValue = out[key];
		const nextValue = source[key];
		if (typeof baseValue === 'number' && typeof nextValue === 'number' && Number.isFinite(nextValue)) {
			out[key] = nextValue;
		} else if (typeof baseValue === 'string' && typeof nextValue === 'string') {
			out[key] = nextValue.slice(0, MAX_TEXT_LENGTH);
		} else if (typeof baseValue === 'boolean' && typeof nextValue === 'boolean') {
			out[key] = nextValue;
		}
	}
	return out as T;
}

export function sanitizeFontFamily(raw: unknown): string {
	if (typeof raw !== 'string') return 'Inter';
	const trimmed = raw.trim().slice(0, 100);
	const sanitized = trimmed.replace(/["\\;{}<>]/g, '').trim();
	return sanitized || 'Inter';
}

const TEXT_ALIGNS = ['left', 'center', 'right'];
const IMAGE_FITS: ImageProps['fit'][] = ['stretch', 'contain', 'cover'];

function sanitizeSvgProps(raw: unknown, base: SvgProps): SvgProps {
	const source = isRecord(raw) ? raw : {};
	const rawSource = typeof source.source === 'string' ? source.source : base.source;
	// Never store a half-truncated document: fall back to the default instead.
	const svgSource =
		rawSource.length <= MAX_SVG_SOURCE_LENGTH
			? wellFormedString(rawSource)
			: base.source;
	const hasAssetPath = typeof source.assetPath === 'string';
	const rawPath = hasAssetPath ? (source.assetPath as string) : base.assetPath;
	const assetPath = rawPath
		.replace(/^\/+/, '')
		.replace(/[\\"\r\n\t]/g, '')
		.trim()
		.slice(0, 300);

	return {
		source: svgSource,
		assetPath: hasAssetPath ? assetPath : base.assetPath,
		naturalWidth: Math.round(clampNumber(source.naturalWidth, base.naturalWidth, 1, 8192)),
		naturalHeight: Math.round(clampNumber(source.naturalHeight, base.naturalHeight, 1, 8192)),
		fit: IMAGE_FITS.includes(source.fit as ImageProps['fit'])
			? (source.fit as ImageProps['fit'])
			: base.fit,
		tint: normalizeColor(source.tint, base.tint),
		smoothing: booleanOr(source.smoothing, base.smoothing),
	};
}

function sanitizeImageProps(raw: unknown, base: ImageProps): ImageProps {
	const source = isRecord(raw) ? raw : {};
	const rawSrc = typeof source.src === 'string' ? source.src : '';
	// Data URLs and same-origin paths only; remote URLs would taint the canvas
	// and break PNG export.
	// Reject protocol-relative URLs too: browsers normalize `/\host` to `//host`,
	// which would reintroduce remote images and canvas tainting.
	const src =
		/^(data:image\/|\/(?![/\\]))/i.test(rawSrc) && rawSrc.length <= MAX_IMAGE_DATA_URL
			? rawSrc
			: base.src;
	const hasAssetPath = typeof source.assetPath === 'string';
	const rawPath = hasAssetPath ? (source.assetPath as string) : base.assetPath;
	const assetPath = rawPath
		.replace(/^\/+/, '')
		.replace(/[\\"\r\n\t]/g, '')
		.trim()
		.slice(0, 300);

	return {
		src,
		// Preserve an explicitly cleared path; only default when the field is absent.
		assetPath: hasAssetPath ? assetPath : base.assetPath,
		naturalWidth: Math.round(clampNumber(source.naturalWidth, base.naturalWidth, 1, 8192)),
		naturalHeight: Math.round(clampNumber(source.naturalHeight, base.naturalHeight, 1, 8192)),
		fit: IMAGE_FITS.includes(source.fit as ImageProps['fit'])
			? (source.fit as ImageProps['fit'])
			: base.fit,
		tint: normalizeColor(source.tint, base.tint),
		smoothing: booleanOr(source.smoothing, base.smoothing),
	};
}

function sanitizeProps(node: UINode): UINode {
	switch (node.type) {
		case 'text': {
			const p = node.textProps;
			if (!p) return node;
			p.content = String(p.content ?? '').slice(0, MAX_TEXT_LENGTH);
			p.fontSize = clampNumber(p.fontSize, 14, 6, 120);
			p.fontFamily = sanitizeFontFamily(p.fontFamily);
			p.fontWeight = p.fontWeight === 'bold' ? 'bold' : 'normal';
			p.textAlign = TEXT_ALIGNS.includes(p.textAlign)
				? p.textAlign
				: 'left';
			p.textColor = normalizeColor(p.textColor, '#ffffff');
			p.hasShadow = booleanOr(p.hasShadow, false);
			p.lineHeight = clampNumber(p.lineHeight, 1.2, 0.5, 3);
			p.letterSpacing = clampNumber(p.letterSpacing, 0, -20, 40);
			p.verticalAlign =
				p.verticalAlign === 'top' || p.verticalAlign === 'bottom' ? p.verticalAlign : 'middle';
			p.strokeColor = normalizeColor(p.strokeColor, '#00000000');
			p.strokeWidth = clampNumber(p.strokeWidth, 0, 0, 20);
			break;
		}
		case 'slider': {
			const p = node.sliderProps;
			if (!p) return node;
			p.min = clampNumber(p.min, 0, -1_000_000, 1_000_000);
			p.max = clampNumber(p.max, 100, -1_000_000, 1_000_000);
			if (p.max <= p.min) p.max = p.min + 1;
			p.step = clampNumber(p.step, 1, 0.01, 1_000_000);
			p.value = clampNumber(p.value, p.min, p.min, p.max);
			p.accentColor = normalizeColor(p.accentColor, '#fafafa');
			break;
		}
		case 'switch': {
			const p = node.switchProps;
			if (!p) return node;
			p.checked = booleanOr(p.checked, false);
			p.accentColor = normalizeColor(p.accentColor, '#fafafa');
			break;
		}
		case 'progressBar': {
			const p = node.progressBarProps;
			if (!p) return node;
			p.value = clampNumber(p.value, 0, 0, 100);
			p.barColor = normalizeColor(p.barColor, '#fafafa');
			break;
		}
		case 'badge': {
			const p = node.badgeProps;
			if (!p) return node;
			p.label = String(p.label ?? '').slice(0, 500);
			p.textColor = normalizeColor(p.textColor, '#181818');
			break;
		}
		case 'checkbox': {
			const p = node.checkboxProps;
			if (!p) return node;
			p.label = String(p.label ?? '').slice(0, 500);
			p.checked = booleanOr(p.checked, false);
			p.accentColor = normalizeColor(p.accentColor, '#fafafa');
			p.textColor = normalizeColor(p.textColor, '#f4f4f4');
			break;
		}
		case 'radio': {
			const p = node.radioProps;
			if (!p) return node;
			p.label = String(p.label ?? '').slice(0, 500);
			p.checked = booleanOr(p.checked, false);
			p.accentColor = normalizeColor(p.accentColor, '#fafafa');
			p.textColor = normalizeColor(p.textColor, '#f4f4f4');
			break;
		}
		case 'input': {
			const p = node.inputProps;
			if (!p) return node;
			p.value = String(p.value ?? '').slice(0, 1000);
			p.placeholder = String(p.placeholder ?? '').slice(0, 1000);
			p.textColor = normalizeColor(p.textColor, '#f4f4f4');
			p.placeholderColor = normalizeColor(p.placeholderColor, '#a2a2a2');
			break;
		}
		case 'dropdown': {
			const p = node.dropdownProps;
			if (!p) return node;
			p.value = String(p.value ?? '').slice(0, 500);
			p.placeholder = String(p.placeholder ?? '').slice(0, 500);
			p.textColor = normalizeColor(p.textColor, '#f4f4f4');
			p.placeholderColor = normalizeColor(p.placeholderColor, '#a2a2a2');
			p.chevronColor = normalizeColor(p.chevronColor, '#a2a2a2');
			break;
		}
		case 'keybind': {
			const p = node.keybindProps;
			if (!p) return node;
			p.label = String(p.label ?? '').slice(0, 500);
			p.keyLabel = String(p.keyLabel ?? '').slice(0, 40);
			p.labelColor = normalizeColor(p.labelColor, '#d4d4d4');
			p.keyColor = normalizeColor(p.keyColor, '#272727');
			p.keyTextColor = normalizeColor(p.keyTextColor, '#fafafa');
			p.showLabel = booleanOr(p.showLabel, true);
			break;
		}
		case 'scrollbar': {
			const p = node.scrollbarProps;
			if (!p) return node;
			p.orientation = p.orientation === 'horizontal' ? 'horizontal' : 'vertical';
			p.value = clampNumber(p.value, 0, 0, 100);
			p.thumbRatio = clampNumber(p.thumbRatio, 0.35, 0.05, 1);
			p.thumbColor = normalizeColor(p.thumbColor, '#fafafa');
			break;
		}
		case 'tabs': {
			const p = node.tabsProps;
			if (!p) return node;
			p.items = String(p.items ?? '')
				.split(/[|\n]/)
				.slice(0, MAX_TABS)
				.map((label) => label.trim().slice(0, MAX_TAB_LABEL_LENGTH))
				.join(' | ');
			const count = Math.max(1, parseTabLabels(p.items).length);
			p.activeIndex = Math.round(clampNumber(p.activeIndex, 0, 0, count - 1));
			p.textColor = normalizeColor(p.textColor, '#a2a2a2');
			p.activeTextColor = normalizeColor(p.activeTextColor, '#fafafa');
			p.activeFillColor = normalizeColor(p.activeFillColor, '#2c2c2c');
			p.activeBorderColor = normalizeColor(p.activeBorderColor, '#434343');
			break;
		}
		case 'searchBar': {
			const p = node.searchBarProps;
			if (!p) return node;
			p.value = String(p.value ?? '').slice(0, 1000);
			p.placeholder = String(p.placeholder ?? '').slice(0, 1000);
			p.textColor = normalizeColor(p.textColor, '#f4f4f4');
			p.placeholderColor = normalizeColor(p.placeholderColor, '#a2a2a2');
			p.iconColor = normalizeColor(p.iconColor, '#a2a2a2');
			p.showIcon = booleanOr(p.showIcon, true);
			break;
		}
		case 'moduleRow': {
			const p = node.moduleRowProps;
			if (!p) return node;
			p.label = String(p.label ?? '').slice(0, 500);
			p.enabled = booleanOr(p.enabled, false);
			p.expanded = booleanOr(p.expanded, false);
			p.textColor = normalizeColor(p.textColor, '#a2a2a2');
			p.accentColor = normalizeColor(p.accentColor, '#727272');
			p.chevronColor = normalizeColor(p.chevronColor, '#727272');
			p.showChevron = booleanOr(p.showChevron, true);
			break;
		}
		case 'colorSwatch': {
			const p = node.colorSwatchProps;
			if (!p) return node;
			p.label = String(p.label ?? '').slice(0, 500);
			p.color = normalizeColor(p.color, '#727272');
			p.valueText = String(p.valueText ?? '').slice(0, 40);
			p.textColor = normalizeColor(p.textColor, '#d4d4d4');
			p.valueColor = normalizeColor(p.valueColor, '#a2a2a2');
			p.showValue = booleanOr(p.showValue, true);
			break;
		}
		case 'line': {
			const p = node.lineProps;
			if (!p) return node;
			p.startX = clampNumber(p.startX, 0, -1000, 1000);
			p.startY = clampNumber(p.startY, 0, -1000, 1000);
			p.endX = clampNumber(p.endX, 100, -1000, 1000);
			p.endY = clampNumber(p.endY, 100, -1000, 1000);
			p.thickness = clampNumber(p.thickness, 2, 0.5, 64);
			p.color = normalizeColor(p.color, '#f4f4f4');
			break;
		}
		case 'triangle': {
			const p = node.triangleProps;
			if (!p) return node;
			p.ax = clampNumber(p.ax, 50, -1000, 1000);
			p.ay = clampNumber(p.ay, 0, -1000, 1000);
			p.bx = clampNumber(p.bx, 100, -1000, 1000);
			p.by = clampNumber(p.by, 100, -1000, 1000);
			p.cx = clampNumber(p.cx, 0, -1000, 1000);
			p.cy = clampNumber(p.cy, 100, -1000, 1000);
			break;
		}
		case 'rangeProgress': {
			const p = node.rangeProgressProps;
			if (!p) return node;
			p.start = clampNumber(p.start, 0, 0, 100);
			p.end = clampNumber(p.end, 100, p.start, 100);
			p.barColor = normalizeColor(p.barColor, '#727272');
			break;
		}
		case 'glass': {
			const p = node.glassProps;
			if (!p) return node;
			p.blurRadius = clampNumber(p.blurRadius, 15, 0, 80);
			p.tintColor = normalizeColor(p.tintColor, '#ffffff20');
			p.borderColor = normalizeColor(p.borderColor, '#ffffff30');
			p.strokeWidth = clampNumber(p.strokeWidth, 1, 0, 16);
			break;
		}
		case 'concaveCorner': {
			const p = node.concaveCornerProps;
			if (!p) return node;
			p.corner = (['topLeft', 'topRight', 'bottomLeft', 'bottomRight'] as const).includes(
				p.corner
			)
				? p.corner
				: 'topLeft';
			p.color = normalizeColor(p.color, '#727272');
			break;
		}
		default:
			break;
	}
	return node;
}

interface NormalizeContext {
	ids: Set<string>;
	count: number;
}

export function normalizeNode(
	raw: unknown,
	context: NormalizeContext,
	depth = 0
): UINode | null {
	if (!isRecord(raw) || depth > MAX_DEPTH || context.count >= MAX_NODES) return null;

	const type = (NODE_TYPES as string[]).includes(String(raw.type))
		? (raw.type as NodeType)
		: 'rect';
	const base = createNode(type);

	let id =
		typeof raw.id === 'string' && raw.id.length > 0 && raw.id.length <= 120
			? raw.id
			: createNodeId();
	if (context.ids.has(id)) id = createNodeId();
	context.ids.add(id);
	context.count += 1;

	const rawTransform = isRecord(raw.transform) ? raw.transform : {};
	const transform: Transform = {
		x: clampNumber(rawTransform.x, base.transform.x, -100000, 100000),
		y: clampNumber(rawTransform.y, base.transform.y, -100000, 100000),
		width: clampNumber(rawTransform.width, base.transform.width, 1, 100000),
		height: clampNumber(rawTransform.height, base.transform.height, 1, 100000),
	};
	const rotation = Number(rawTransform.rotation);
	if (Number.isFinite(rotation) && ((rotation % 360) + 360) % 360 !== 0) {
		transform.rotation = ((rotation % 360) + 360) % 360;
	}

	const rawAnchors = isRecord(raw.anchors) ? raw.anchors : {};
	const anchors = {
		horizontal: (['left', 'center', 'right', 'stretch'] as const).includes(
			rawAnchors.horizontal as never
		)
			? (rawAnchors.horizontal as UINode['anchors']['horizontal'])
			: base.anchors.horizontal,
		vertical: (['top', 'center', 'bottom', 'stretch'] as const).includes(
			rawAnchors.vertical as never
		)
			? (rawAnchors.vertical as UINode['anchors']['vertical'])
			: base.anchors.vertical,
	};

	const node: UINode = {
		id,
		name:
			typeof raw.name === 'string' && raw.name.trim().length > 0
				? raw.name.trim().slice(0, 80)
				: base.name,
		type,
		visible: booleanOr(raw.visible, base.visible),
		locked: booleanOr(raw.locked, base.locked),
		transform,
		anchors,
		style: sanitizeStyle(raw.style, base.style),
		children: [],
	};

	if (booleanOr(raw.clipContent, base.clipContent ?? false)) {
		node.clipContent = true;
	}
	if (booleanOr(raw.group, false)) {
		node.group = true;
	}
	const animation = sanitizeAnimation(raw.animation);
	if (animation) {
		node.animation = animation;
	}

	// Copy the type-specific props with runtime validation.
	if (base.textProps) node.textProps = mergeProps(base.textProps, raw.textProps);
	if (base.imageProps) node.imageProps = sanitizeImageProps(raw.imageProps, base.imageProps);
	if (base.svgProps) node.svgProps = sanitizeSvgProps(raw.svgProps, base.svgProps);
	if (base.sliderProps) node.sliderProps = mergeProps(base.sliderProps, raw.sliderProps);
	if (base.switchProps) node.switchProps = mergeProps(base.switchProps, raw.switchProps);
	if (base.progressBarProps)
		node.progressBarProps = mergeProps(base.progressBarProps, raw.progressBarProps);
	if (base.badgeProps) node.badgeProps = mergeProps(base.badgeProps, raw.badgeProps);
	if (base.checkboxProps)
		node.checkboxProps = mergeProps(base.checkboxProps, raw.checkboxProps);
	if (base.radioProps) node.radioProps = mergeProps(base.radioProps, raw.radioProps);
	if (base.inputProps) node.inputProps = mergeProps(base.inputProps, raw.inputProps);
	if (base.dropdownProps) node.dropdownProps = mergeProps(base.dropdownProps, raw.dropdownProps);
	if (base.keybindProps) node.keybindProps = mergeProps(base.keybindProps, raw.keybindProps);
	if (base.scrollbarProps) node.scrollbarProps = mergeProps(base.scrollbarProps, raw.scrollbarProps);
	if (base.tabsProps) node.tabsProps = mergeProps(base.tabsProps, raw.tabsProps);
	if (base.searchBarProps)
		node.searchBarProps = mergeProps(base.searchBarProps, raw.searchBarProps);
	if (base.moduleRowProps)
		node.moduleRowProps = mergeProps(base.moduleRowProps, raw.moduleRowProps);
	if (base.colorSwatchProps)
		node.colorSwatchProps = mergeProps(base.colorSwatchProps, raw.colorSwatchProps);
	if (base.lineProps) node.lineProps = mergeProps(base.lineProps, raw.lineProps);
	if (base.triangleProps) node.triangleProps = mergeProps(base.triangleProps, raw.triangleProps);
	if (base.rangeProgressProps)
		node.rangeProgressProps = mergeProps(base.rangeProgressProps, raw.rangeProgressProps);
	if (base.glassProps) node.glassProps = mergeProps(base.glassProps, raw.glassProps);
	if (base.concaveCornerProps)
		node.concaveCornerProps = mergeProps(base.concaveCornerProps, raw.concaveCornerProps);

	sanitizeProps(node);

	if (Array.isArray(raw.children)) {
		for (const child of raw.children.slice(0, MAX_CHILDREN)) {
			const normalized = normalizeNode(child, context, depth + 1);
			if (normalized) node.children.push(normalized);
			if (context.count >= MAX_NODES) break;
		}
	}

	return node;
}

export function normalizeNodes(rawNodes: unknown[], existingIds: Set<string> = new Set()): UINode[] {
	const context: NormalizeContext = { ids: existingIds, count: 0 };
	const nodes: UINode[] = [];
	for (const raw of rawNodes) {
		const node = normalizeNode(raw, context);
		if (node) nodes.push(node);
		if (context.count >= MAX_NODES) break;
	}
	return nodes;
}

export function normalizeSingleNode(raw: unknown, existingIds: Set<string> = new Set()): UINode | null {
	return normalizeNode(raw, { ids: new Set(existingIds), count: 0 });
}

export function collectNodeIds(nodes: UINode[], into: Set<string> = new Set()): Set<string> {
	for (const node of nodes) {
		into.add(node.id);
		collectNodeIds(node.children, into);
	}
	return into;
}

export function regenerateNodeIds(node: UINode): void {
	node.id = createNodeId();
	for (const child of node.children) regenerateNodeIds(child);
}

export type NormalizeDocumentResult =
	| { ok: true; document: GLUIDocument; dropped: number }
	| { ok: false; error: string };

function sanitizeResolution(raw: unknown): ResolutionPreset {
	const source = isRecord(raw) ? raw : {};
	const width = Math.round(clampNumber(source.width, 1920, 320, 7680));
	const height = Math.round(clampNumber(source.height, 1080, 240, 4320));
	const preset = RESOLUTION_PRESETS.find((item) => item.width === width && item.height === height);
	return {
		name:
			preset?.name ??
			(typeof source.name === 'string' && source.name.trim().length > 0
				? source.name.trim().slice(0, 60)
				: `Custom (${width}x${height})`),
		width,
		height,
	};
}

function sanitizeGuiScale(raw: unknown): GuiScale {
	if (raw === 'auto') return 'auto';
	if (raw === 1 || raw === 2 || raw === 3 || raw === 4) return raw;
	return 2;
}

export function sanitizeBackground(raw: unknown): DocumentBackground {
	if (!isRecord(raw)) return { ...DEFAULT_DOCUMENT_BACKGROUND };

	const fillType =
		raw.fillType === 'solid' || raw.fillType === 'gradient' || raw.fillType === 'none'
			? raw.fillType
			: DEFAULT_DOCUMENT_BACKGROUND.fillType;
	const fillColor = normalizeColor(raw.fillColor, DEFAULT_DOCUMENT_BACKGROUND.fillColor);

	const background: DocumentBackground = { fillType, fillColor };
	if (fillType === 'gradient') {
		background.gradient = sanitizeGradient(raw.gradient, {
			type: 'linear',
			startColor: fillColor,
			endColor: '#00000000',
			angle: 90,
		});
	}
	return background;
}

/** Ruler guides are document state, so imports and sessions sanitize them too. */
export function sanitizeGuides(raw: unknown): { x: number[]; y: number[] } {
	const source = isRecord(raw) ? raw : {};
	const clean = (value: unknown): number[] => {
		if (!Array.isArray(value)) return [];
		const numbers = value
			.filter((item): item is number => typeof item === 'number' && Number.isFinite(item))
			.map((item) => Math.round(item))
			.filter((item) => Math.abs(item) <= 100000);
		return [...new Set(numbers)].sort((a, b) => a - b).slice(0, 200);
	};
	return { x: clean(source.x), y: clean(source.y) };
}

/** Counts every node in a raw import, including descendants, for the drop warning. */
function countRawNodes(
	raw: unknown,
	seen: WeakSet<object> = new WeakSet(),
	depth = 0
): number {
	if (!Array.isArray(raw) || depth > 64) return 0;
	let count = 0;
	for (const item of raw) {
		if (isRecord(item)) {
			if (seen.has(item)) continue;
			seen.add(item);
			count += 1;
			if (Array.isArray(item.children)) {
				count += countRawNodes(item.children, seen, depth + 1);
			}
		} else {
			// Invalid entries are dropped by normalization too, so they count
			// towards the dropped total.
			count += 1;
		}
	}
	return count;
}

/** Accepts either a full document or a bare node array (legacy JSON export). */
export function normalizeDocument(
	raw: unknown,
	existingIds: Set<string> = new Set()
): NormalizeDocumentResult {
	const source: Record<string, unknown> = Array.isArray(raw)
		? { nodes: raw }
		: isRecord(raw)
			? raw
			: {};

	if (!Array.isArray(source.nodes)) {
		return { ok: false, error: 'This file does not contain a "nodes" array.' };
	}

	const rawCount = countRawNodes(source.nodes);
	const nodes = normalizeNodes(source.nodes, existingIds);
	if (rawCount > 0 && nodes.length === 0) {
		return { ok: false, error: 'No valid UI nodes could be read from this file.' };
	}

	const document: GLUIDocument = {
		version: DOCUMENT_VERSION,
		name:
			typeof source.name === 'string' && source.name.trim().length > 0
				? source.name.trim().slice(0, 80)
				: undefined,
		savedAt:
			typeof source.savedAt === 'number' && Number.isFinite(source.savedAt)
				? source.savedAt
				: undefined,
		resolution: sanitizeResolution(source.resolution),
		guiScale: sanitizeGuiScale(source.guiScale),
		background: sanitizeBackground(source.background),
		persistentGuides: sanitizeGuides(source.persistentGuides),
		nodes,
	};

	return {
		ok: true,
		document,
		dropped: Math.max(0, rawCount - countNodesDeep(nodes)),
	};
}

export function countNodesDeep(nodes: UINode[]): number {
	let count = 0;
	for (const node of nodes) count += 1 + countNodesDeep(node.children);
	return count;
}
