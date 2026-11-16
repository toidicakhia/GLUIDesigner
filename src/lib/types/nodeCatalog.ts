import type { NodeType } from './schema';

export type NodeGroup = 'Layout' | 'Content' | 'Controls' | 'Primitives';

export interface NodeCatalogEntry {
	label: string;
	description: string;
	group: NodeGroup;
}

export const NODE_CATALOG: Record<NodeType, NodeCatalogEntry> = {
	frame: { label: 'Frame', description: 'Outline container for grouping elements', group: 'Layout' },
	panel: { label: 'Window / Panel', description: 'Container with border and shadow', group: 'Layout' },
	rect: { label: 'Rectangle', description: 'Sharp rectangle with 90° corners', group: 'Layout' },
	roundedRect: { label: 'Rounded rect', description: 'Shape with custom radius and fill', group: 'Layout' },
	divider: { label: 'Divider', description: 'Hairline separator between rows', group: 'Layout' },
	text: { label: 'Minecraft text', description: 'Label with § color codes', group: 'Content' },
	image: { label: 'Image / Texture', description: 'PNG texture, sprite or icon', group: 'Content' },
	svg: { label: 'SVG / Vector', description: 'Vector graphic, rasterized for export', group: 'Content' },
	button: { label: 'Action button', description: 'Clickable button with a label', group: 'Content' },
	badge: { label: 'Badge', description: 'Small status or count label', group: 'Content' },
	keybind: { label: 'Keybind', description: 'Setting row with a key cap', group: 'Content' },
	switch: { label: 'Switch', description: 'On/off toggle with a knob', group: 'Controls' },
	slider: { label: 'Slider', description: 'Range control with thumb', group: 'Controls' },
	progressBar: { label: 'Progress bar', description: 'Track with a value fill', group: 'Controls' },
	checkbox: { label: 'Checkbox', description: 'Box with label and check state', group: 'Controls' },
	radio: { label: 'Radio option', description: 'Single-choice option with a dot', group: 'Controls' },
	input: { label: 'Input field', description: 'Text field with placeholder', group: 'Controls' },
	dropdown: { label: 'Dropdown', description: 'Select field with a chevron', group: 'Controls' },
	scrollbar: { label: 'Scrollbar', description: 'Track and thumb for long lists', group: 'Controls' },
	tabs: { label: 'Pill tabs', description: 'LiquidBounce-style rounded tab bar', group: 'Controls' },
	searchBar: {
		label: 'Search bar',
		description: 'Rounded search field with an optional icon',
		group: 'Controls',
	},
	moduleRow: {
		label: 'Module row',
		description: 'Module name with enabled state and expand arrow',
		group: 'Controls',
	},
	colorSwatch: {
		label: 'Color setting',
		description: 'Label, hex value and color swatch row',
		group: 'Controls',
	},
	circle: {
		label: 'Circle',
		description: 'Filled, ring or gradient circle with optional glow',
		group: 'Primitives',
	},
	line: {
		label: 'Line',
		description: 'Rounded line between two normalized points',
		group: 'Primitives',
	},
	triangle: {
		label: 'Triangle',
		description: 'Three-point filled shape with optional border',
		group: 'Primitives',
	},
	rangeProgress: {
		label: 'Range progress',
		description: 'Track with a start/end fill segment',
		group: 'Controls',
	},
	glass: {
		label: 'Glass panel',
		description: 'Blurred tinted panel with a light border',
		group: 'Layout',
	},
	concaveCorner: {
		label: 'Concave corner',
		description: 'Inner fillet for notched panels and tabs',
		group: 'Primitives',
	},
};

export const PALETTE_GROUPS: { title: NodeGroup; types: NodeType[] }[] = [
	{ title: 'Layout', types: ['frame', 'panel', 'rect', 'roundedRect', 'divider', 'glass'] },
	{ title: 'Content', types: ['text', 'image', 'svg', 'button', 'badge', 'keybind'] },
	{
		title: 'Controls',
		types: [
			'switch',
			'slider',
			'progressBar',
			'checkbox',
			'radio',
			'input',
			'dropdown',
			'scrollbar',
			'rangeProgress',
		],
	},
	{ title: 'Primitives', types: ['circle', 'line', 'triangle', 'concaveCorner'] },
];

/**
 * Node types kept for existing documents, imports and presets, but hidden from
 * the insertion UI.
 */
export const HIDDEN_NODE_TYPES: NodeType[] = ['tabs', 'searchBar', 'moduleRow', 'colorSwatch'];

export function isNodeTypeHidden(type: NodeType): boolean {
	return HIDDEN_NODE_TYPES.includes(type);
}

export function nodeTypeLabel(type: NodeType): string {
	return NODE_CATALOG[type]?.label ?? type;
}
