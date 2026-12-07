export type NodeType =
	| 'frame'
	| 'panel'
	| 'rect'
	| 'roundedRect'
	| 'divider'
	| 'text'
	| 'image'
	| 'svg'
	| 'button'
	| 'slider'
	| 'switch'
	| 'badge'
	| 'progressBar'
	| 'checkbox'
	| 'radio'
	| 'input'
	| 'dropdown'
	| 'keybind'
	| 'scrollbar'
	| 'tabs'
	| 'searchBar'
	| 'moduleRow'
	| 'colorSwatch'
	| 'circle'
	| 'line'
	| 'triangle'
	| 'rangeProgress'
	| 'glass'
	| 'concaveCorner';

export const NODE_TYPES: NodeType[] = [
	'frame',
	'panel',
	'rect',
	'roundedRect',
	'divider',
	'text',
	'image',
	'svg',
	'button',
	'slider',
	'switch',
	'badge',
	'progressBar',
	'checkbox',
	'radio',
	'input',
	'dropdown',
	'keybind',
	'scrollbar',
	'tabs',
	'searchBar',
	'moduleRow',
	'colorSwatch',
	'circle',
	'line',
	'triangle',
	'rangeProgress',
	'glass',
	'concaveCorner',
];

export type EditorTool = 'select' | 'hand' | 'frame' | 'rect' | 'text' | 'eyedropper' | 'lasso' | 'wand';

export type AnchorHorizontal = 'left' | 'center' | 'right' | 'stretch';
export type AnchorVertical = 'top' | 'center' | 'bottom' | 'stretch';

export interface Transform {
	x: number;
	y: number;
	width: number;
	height: number;
	rotation?: number;
}

export interface Anchors {
	horizontal: AnchorHorizontal;
	vertical: AnchorVertical;
}

export type BlendMode =
	| 'normal'
	| 'multiply'
	| 'screen'
	| 'overlay'
	| 'darken'
	| 'lighten'
	| 'color-dodge'
	| 'soft-light'
	| 'difference'
	| 'exclusion';

export interface NodeStyle {
	blendMode?: BlendMode;
	fillType: 'solid' | 'gradient' | 'none';
	fillColor: string; // Hex with alpha (e.g., #18181bee)
	gradient?: {
		type: 'linear' | 'radial';
		startColor: string;
		endColor: string;
		angle?: number; // degrees
	};
	radius: [number, number, number, number]; // [Top-Left, Top-Right, Bottom-Right, Bottom-Left]
	border?: {
		enabled: boolean;
		width: number;
		color: string;
	};
	shadow?: {
		enabled: boolean;
		color: string;
		blur: number;
		spread: number;
		offsetX: number;
		offsetY: number;
	};
	/** Reveal mask that clips the node and its descendants. */
	mask?: { enabled: boolean; shape: 'rect' | 'ellipse'; inset: number; feather?: number };
	/** Layer blur applied to this node and its children. */
	blur?: {
		enabled: boolean;
		radius: number;
	};
	opacity: number;
}

export interface TextProps {
	content: string;
	fontSize: number;
	fontFamily: string;
	fontWeight: 'normal' | 'bold';
	textColor: string;
	textAlign: 'left' | 'center' | 'right';
	hasShadow?: boolean;
	/** Line height as a multiple of the font size (default 1.2). */
	lineHeight?: number;
	/** Extra spacing between characters, in GUI pixels. */
	letterSpacing?: number;
	verticalAlign?: 'top' | 'middle' | 'bottom';
	/** Optional outline drawn around each glyph. */
	strokeColor?: string;
	strokeWidth?: number;
}

export interface SliderProps {
	min: number;
	max: number;
	value: number;
	step?: number;
	accentColor: string;
}

export interface SwitchProps {
	checked: boolean;
	accentColor: string;
}

export interface ProgressBarProps {
	value: number; // 0 to 100
	barColor: string;
}

export interface BadgeProps {
	label: string;
	textColor: string;
}

export interface CheckboxProps {
	label: string;
	checked: boolean;
	accentColor: string;
	textColor: string;
}

export interface RadioProps {
	label: string;
	checked: boolean;
	accentColor: string;
	textColor: string;
}

export interface InputProps {
	value: string;
	placeholder: string;
	textColor: string;
	placeholderColor: string;
}

export interface DropdownProps {
	value: string;
	placeholder: string;
	textColor: string;
	placeholderColor: string;
	chevronColor: string;
}

export interface KeybindProps {
	label: string;
	keyLabel: string;
	labelColor: string;
	keyColor: string;
	keyTextColor: string;
	showLabel: boolean;
}

export interface ScrollbarProps {
	orientation: 'vertical' | 'horizontal';
	value: number; // 0 to 100
	thumbRatio: number; // visible fraction of the track, 0.1 - 1
	thumbColor: string;
}

export interface TabsProps {
	/** Tab labels separated by "|" or a newline. */
	items: string;
	activeIndex: number;
	textColor: string;
	activeTextColor: string;
	activeFillColor: string;
	activeBorderColor: string;
}

export interface SearchBarProps {
	value: string;
	placeholder: string;
	textColor: string;
	placeholderColor: string;
	iconColor: string;
	showIcon: boolean;
}

export interface ModuleRowProps {
	label: string;
	enabled: boolean;
	expanded: boolean;
	textColor: string;
	accentColor: string;
	chevronColor: string;
	showChevron: boolean;
}

export interface ColorSwatchProps {
	label: string;
	color: string;
	valueText: string;
	textColor: string;
	valueColor: string;
	showValue: boolean;
}

export interface LineProps {
	startX: number; // 0 to 100, relative to the node bounds
	startY: number;
	endX: number;
	endY: number;
	thickness: number;
	color: string;
}

export interface TriangleProps {
	ax: number; // 0 to 100, relative to the node bounds
	ay: number;
	bx: number;
	by: number;
	cx: number;
	cy: number;
}

export interface RangeProgressProps {
	start: number; // 0 to 100
	end: number; // 0 to 100
	barColor: string;
}

export interface GlassProps {
	blurRadius: number;
	tintColor: string;
	borderColor: string;
	strokeWidth: number;
}

export type ConcaveCorner = 'topLeft' | 'topRight' | 'bottomLeft' | 'bottomRight';

export interface ConcaveCornerProps {
	corner: ConcaveCorner;
	color: string;
}

export type AnimationPreset =
	| 'fade'
	| 'slide'
	| 'scale'
	| 'pulse'
	| 'spin'
	| 'float'
	| 'breathe';

export type AnimationTrigger = 'enter' | 'loop' | 'click';

export type AnimationEasing =
	| 'linear'
	| 'easeInQuad'
	| 'easeOutQuad'
	| 'easeInOutQuad'
	| 'easeInCubic'
	| 'easeOutCubic'
	| 'easeInOutCubic'
	| 'easeInBack'
	| 'easeOutBack'
	| 'easeInOutBack'
	| 'easeOutElastic'
	| 'easeInOutSine';

export type AnimationDirection = 'up' | 'down' | 'left' | 'right';

export type AnimationProperty = 'opacity' | 'x' | 'y' | 'scale' | 'rotation';

export interface AnimationKeyframe {
	id: string;
	/** Time from the start of the animation, in milliseconds. */
	time: number;
	/** Absolute property value at this keyframe. */
	value: number;
	/** Easing used on the segment that ends at this keyframe. */
	easing: AnimationEasing;
	/** Unified property values at this keyframe (optional when used in unified keyframe mode) */
	x?: number;
	y?: number;
	scale?: number;
	rotation?: number;
	opacity?: number;
}

export type AnimationTracks = Partial<Record<AnimationProperty, AnimationKeyframe[]>>;

export interface NodeAnimation {
	enabled: boolean;
	preset: AnimationPreset;
	trigger: AnimationTrigger;
	/** Duration of one pass, in milliseconds. */
	duration: number;
	/** Delay before the animation starts, in milliseconds. */
	delay: number;
	easing: AnimationEasing;
	/** Travel direction for slide/float. */
	direction: AnimationDirection;
	/** Travel distance in GUI pixels for slide/float. */
	distance: number;
	/** Starting or peak scale for scale/pulse. */
	scale: number;
	/**
	 * For `trigger: 'click'`, the node whose click starts this animation.
	 * Absent means clicking this node itself (the PowerPoint default).
	 */
	triggerTargetId?: string;
	/**
	 * Unified keyframes. When present, each keyframe defines all transform
	 * and opacity properties simultaneously at that timestamp.
	 */
	keyframes?: AnimationKeyframe[];
	/**
	 * Per-property keyframes (legacy). Automatically migrated to unified keyframes.
	 */
	tracks?: AnimationTracks;
}

export interface ImageProps {
	src: string; // Data URL or remote URL used by the editor and PNG export
	assetPath: string; // Resource path used by code generation, e.g. textures/gui/logo.png
	naturalWidth: number;
	naturalHeight: number;
	fit: 'stretch' | 'contain' | 'cover';
	tint: string; // #rrggbbaa, white means no tint
	smoothing: boolean; // false keeps pixel art crisp
}

export interface SvgProps {
	source: string; // Raw SVG markup used by the editor
	assetPath: string; // Rasterized PNG resource path used by code generation
	naturalWidth: number;
	naturalHeight: number;
	fit: 'stretch' | 'contain' | 'cover';
	tint: string;
	smoothing: boolean;
}

export interface UINode {
	id: string;
	name: string;
	type: NodeType;
	visible: boolean;
	locked: boolean;
	transform: Transform;
	anchors: Anchors;
	style: NodeStyle;
	/** Clips descendants to this node's rounded-rect bounds. */
	clipContent?: boolean;
	/** Marks a frame created by Group selection so Ungroup is safe. */
	group?: boolean;
	/** Optional entrance or looping animation applied to this node and its children. */
	animation?: NodeAnimation;
	textProps?: TextProps;
	imageProps?: ImageProps;
	svgProps?: SvgProps;
	sliderProps?: SliderProps;
	switchProps?: SwitchProps;
	progressBarProps?: ProgressBarProps;
	badgeProps?: BadgeProps;
	checkboxProps?: CheckboxProps;
	radioProps?: RadioProps;
	inputProps?: InputProps;
	dropdownProps?: DropdownProps;
	keybindProps?: KeybindProps;
	scrollbarProps?: ScrollbarProps;
	tabsProps?: TabsProps;
	searchBarProps?: SearchBarProps;
	moduleRowProps?: ModuleRowProps;
	colorSwatchProps?: ColorSwatchProps;
	lineProps?: LineProps;
	triangleProps?: TriangleProps;
	rangeProgressProps?: RangeProgressProps;
	glassProps?: GlassProps;
	concaveCornerProps?: ConcaveCornerProps;
	children: UINode[];
}

export type GuiScale = 1 | 2 | 3 | 4 | 'auto';

export interface ResolutionPreset {
	name: string;
	width: number;
	height: number;
}

export interface ScaledResolution {
	scale: number;
	width: number;
	height: number;
}

export const RESOLUTION_PRESETS: ResolutionPreset[] = [
	{ name: 'Full HD (1920x1080)', width: 1920, height: 1080 },
	{ name: 'HD Ready (1280x720)', width: 1280, height: 720 },
	{ name: 'Default 1.8.9 (854x480)', width: 854, height: 480 },
	{ name: 'HUD Compact (640x360)', width: 640, height: 360 },
];

export const MIN_GUI_WIDTH = 320;
export const MIN_GUI_HEIGHT = 240;
export const MAX_GUI_SCALE = 4;

/**
 * Mirrors Minecraft 1.8.9's ScaledResolution: GUI space is integer-divided by
 * the scale factor, and auto mode picks the largest factor that keeps at least
 * 320x240 logical pixels visible.
 */
export function scaledResolution(
	resolution: Pick<ResolutionPreset, 'width' | 'height'>,
	guiScale: GuiScale
): ScaledResolution {
	let scale: number;
	if (guiScale === 'auto') {
		scale = 1;
		while (
			scale < MAX_GUI_SCALE &&
			Math.floor(resolution.width / (scale + 1)) >= MIN_GUI_WIDTH &&
			Math.floor(resolution.height / (scale + 1)) >= MIN_GUI_HEIGHT
		) {
			scale += 1;
		}
	} else {
		scale = Math.min(MAX_GUI_SCALE, Math.max(1, Math.round(guiScale)));
	}

	return {
		scale,
		width: Math.max(1, Math.floor(resolution.width / scale)),
		height: Math.max(1, Math.floor(resolution.height / scale)),
	};
}

export function effectiveGuiScale(
	resolution: Pick<ResolutionPreset, 'width' | 'height'>,
	guiScale: GuiScale
): number {
	return scaledResolution(resolution, guiScale).scale;
}

export const DOCUMENT_VERSION = 3;

export interface DocumentBackground {
	fillType: 'none' | 'solid' | 'gradient';
	fillColor: string;
	gradient?: {
		type: 'linear' | 'radial';
		startColor: string;
		endColor: string;
		angle?: number;
	};
}

export const DEFAULT_DOCUMENT_BACKGROUND: DocumentBackground = {
	fillType: 'none',
	fillColor: '#00000000',
};

export interface GLUIDocument {
	version: number;
	name?: string;
	savedAt?: number;
	resolution: ResolutionPreset;
	guiScale: GuiScale;
	background?: DocumentBackground;
	/** Ruler guides are document state so they survive export/import and tab switches. */
	persistentGuides?: { x: number[]; y: number[] };
	nodes: UINode[];
}

export const MC_COLOR_CODES: { code: string; name: string; hex: string }[] = [
	{ code: '§0', name: 'Black', hex: '#000000' },
	{ code: '§1', name: 'Dark Blue', hex: '#0000AA' },
	{ code: '§2', name: 'Dark Green', hex: '#00AA00' },
	{ code: '§3', name: 'Dark Aqua', hex: '#00AAAA' },
	{ code: '§4', name: 'Dark Red', hex: '#AA0000' },
	{ code: '§5', name: 'Dark Purple', hex: '#AA00AA' },
	{ code: '§6', name: 'Gold', hex: '#FFAA00' },
	{ code: '§7', name: 'Gray', hex: '#AAAAAA' },
	{ code: '§8', name: 'Dark Gray', hex: '#555555' },
	{ code: '§9', name: 'Blue', hex: '#5555FF' },
	{ code: '§a', name: 'Green', hex: '#55FF55' },
	{ code: '§b', name: 'Aqua', hex: '#55FFFF' },
	{ code: '§c', name: 'Red', hex: '#FF5555' },
	{ code: '§d', name: 'Light Purple', hex: '#FF55FF' },
	{ code: '§e', name: 'Yellow', hex: '#FFFF55' },
	{ code: '§f', name: 'White', hex: '#FFFFFF' },
];
