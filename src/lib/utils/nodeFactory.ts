import type { Anchors, NodeStyle, NodeType, UINode } from '../types/schema';

let fallbackCounter = 0;

export function createNodeId(prefix = 'node'): string {
	const cryptoApi = globalThis.crypto;
	if (cryptoApi && typeof cryptoApi.randomUUID === 'function') {
		return `${prefix}-${cryptoApi.randomUUID().replace(/-/g, '').slice(0, 12)}`;
	}
	fallbackCounter += 1;
	return `${prefix}-${Date.now().toString(36)}-${fallbackCounter.toString(36)}-${Math.random()
		.toString(36)
		.slice(2, 6)}`;
}

function style(overrides: Partial<NodeStyle> = {}): NodeStyle {
	return {
		fillType: 'solid',
		fillColor: '#202020',
		radius: [6, 6, 6, 6],
		opacity: 1,
		...overrides,
	};
}

/** Fresh anchor object per node so mutations never leak between nodes. */
function defaultAnchors(): Anchors {
	return { horizontal: 'left', vertical: 'top' };
}

/** Creates a fully-populated default node for a palette type. */
export function createNode(type: NodeType): UINode {
	const id = createNodeId();

	switch (type) {
		case 'text':
			return {
				id,
				name: 'Text Label',
				type,
				visible: true,
				locked: false,
				transform: { x: 50, y: 50, width: 140, height: 18 },
				anchors: defaultAnchors(),
				style: style({ fillType: 'none', fillColor: '#00000000', radius: [0, 0, 0, 0] }),
				textProps: {
					content: '§fMinecraft Text',
					fontSize: 14,
					fontFamily: 'Inter',
					fontWeight: 'normal',
					textColor: '#ffffff',
					textAlign: 'left',
					hasShadow: true,
					lineHeight: 1.2,
					letterSpacing: 0,
					verticalAlign: 'middle',
					strokeColor: '#00000000',
					strokeWidth: 0,
				},
				children: [],
			};

		case 'image':
			return {
				id,
				name: 'Image',
				type,
				visible: true,
				locked: false,
				transform: { x: 50, y: 50, width: 64, height: 64 },
				anchors: defaultAnchors(),
				style: style({ fillType: 'none', fillColor: '#00000000', radius: [0, 0, 0, 0] }),
				imageProps: {
					src: '',
					assetPath: 'textures/gui/image.png',
					naturalWidth: 64,
					naturalHeight: 64,
					fit: 'stretch',
					tint: '#ffffffff',
					smoothing: false,
				},
				children: [],
			};

		case 'svg':
			return {
				id,
				name: 'SVG',
				type,
				visible: true,
				locked: false,
				transform: { x: 50, y: 50, width: 64, height: 64 },
				anchors: defaultAnchors(),
				style: style({ fillType: 'none', fillColor: '#00000000', radius: [0, 0, 0, 0] }),
				svgProps: {
					source:
						'<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><circle cx="32" cy="32" r="26" fill="#a5a5a5"/></svg>',
					assetPath: 'textures/gui/vector.png',
					naturalWidth: 64,
					naturalHeight: 64,
					fit: 'contain',
					tint: '#ffffffff',
					smoothing: true,
				},
				children: [],
			};

		case 'frame':
			return {
				id,
				name: 'Frame',
				type,
				visible: true,
				locked: false,
				transform: { x: 40, y: 40, width: 200, height: 120 },
				anchors: defaultAnchors(),
				style: style({
					fillType: 'none',
					fillColor: '#00000000',
					radius: [8, 8, 8, 8],
					border: { enabled: true, width: 1, color: '#72727266' },
				}),
				children: [],
			};

		case 'panel':
			return {
				id,
				name: 'Panel',
				type,
				visible: true,
				locked: false,
				transform: { x: 40, y: 40, width: 220, height: 140 },
				anchors: defaultAnchors(),
				style: style({
					fillColor: '#171717fa',
					radius: [8, 8, 8, 8],
					border: { enabled: true, width: 1, color: '#2f2f2f' },
					shadow: {
						enabled: true,
						color: '#00000088',
						blur: 16,
						spread: 2,
						offsetX: 0,
						offsetY: 4,
					},
				}),
				children: [],
			};

		case 'button':
			return {
				id,
				name: 'Button',
				type,
				visible: true,
				locked: false,
				transform: { x: 50, y: 50, width: 110, height: 32 },
				anchors: defaultAnchors(),
				style: style({
					fillColor: '#555555',
					radius: [6, 6, 6, 6],
					shadow: {
						enabled: true,
						color: '#55555566',
						blur: 8,
						spread: 1,
						offsetX: 0,
						offsetY: 2,
					},
				}),
				children: [
					{
						id: createNodeId(),
						name: 'Button Label',
						type: 'text',
						visible: true,
						locked: true,
						transform: { x: 50, y: 56, width: 110, height: 20 },
						anchors: { horizontal: 'center', vertical: 'center' },
						style: style({ fillType: 'none', fillColor: '#00000000', radius: [0, 0, 0, 0] }),
						textProps: {
							content: 'Click Me',
							fontSize: 13,
							fontFamily: 'Inter',
							fontWeight: 'bold',
							textColor: '#ffffff',
							textAlign: 'center',
						},
						children: [],
					},
				],
			};

		case 'switch':
			return {
				id,
				name: 'Switch',
				type,
				visible: true,
				locked: false,
				transform: { x: 50, y: 50, width: 44, height: 24 },
				anchors: defaultAnchors(),
				style: style({ fillColor: '#404040', radius: [12, 12, 12, 12] }),
				switchProps: { checked: true, accentColor: '#fafafa' },
				children: [],
			};

		case 'slider':
			return {
				id,
				name: 'Slider',
				type,
				visible: true,
				locked: false,
				transform: { x: 50, y: 50, width: 160, height: 18 },
				anchors: defaultAnchors(),
				style: style({ fillColor: '#272727', radius: [9, 9, 9, 9] }),
				sliderProps: { min: 0, max: 100, value: 65, step: 1, accentColor: '#fafafa' },
				children: [],
			};

		case 'progressBar':
			return {
				id,
				name: 'Progress Bar',
				type,
				visible: true,
				locked: false,
				transform: { x: 50, y: 50, width: 180, height: 8 },
				anchors: defaultAnchors(),
				style: style({ fillColor: '#272727', radius: [4, 4, 4, 4] }),
				progressBarProps: { value: 64, barColor: '#fafafa' },
				children: [],
			};

		case 'badge':
			return {
				id,
				name: 'Badge',
				type,
				visible: true,
				locked: false,
				transform: { x: 50, y: 50, width: 64, height: 22 },
				anchors: defaultAnchors(),
				style: style({ fillColor: '#f4f4f4', radius: [11, 11, 11, 11] }),
				badgeProps: { label: 'New', textColor: '#181818' },
				children: [],
			};

		case 'checkbox':
			return {
				id,
				name: 'Checkbox',
				type,
				visible: true,
				locked: false,
				transform: { x: 50, y: 50, width: 140, height: 20 },
				anchors: defaultAnchors(),
				style: style({
					fillType: 'none',
					fillColor: '#00000000',
					radius: [0, 0, 0, 0],
					border: { enabled: true, width: 1.5, color: '#535353' },
				}),
				checkboxProps: {
					label: 'Checkbox',
					checked: true,
					accentColor: '#fafafa',
					textColor: '#f4f4f4',
				},
				children: [],
			};

		case 'radio':
			return {
				id,
				name: 'Radio Option',
				type,
				visible: true,
				locked: false,
				transform: { x: 50, y: 50, width: 140, height: 20 },
				anchors: defaultAnchors(),
				style: style({
					fillType: 'none',
					fillColor: '#00000000',
					radius: [0, 0, 0, 0],
					border: { enabled: true, width: 1.5, color: '#535353' },
				}),
				radioProps: {
					label: 'Option',
					checked: true,
					accentColor: '#fafafa',
					textColor: '#f4f4f4',
				},
				children: [],
			};

		case 'input':
			return {
				id,
				name: 'Input Field',
				type,
				visible: true,
				locked: false,
				transform: { x: 50, y: 50, width: 200, height: 32 },
				anchors: defaultAnchors(),
				style: style({
					fillColor: '#181818',
					radius: [6, 6, 6, 6],
					border: { enabled: true, width: 1, color: '#404040' },
				}),
				inputProps: {
					value: '',
					placeholder: 'Type something...',
					textColor: '#f4f4f4',
					placeholderColor: '#a2a2a2',
				},
				children: [],
			};

		case 'dropdown':
			return {
				id,
				name: 'Dropdown',
				type,
				visible: true,
				locked: false,
				transform: { x: 50, y: 50, width: 200, height: 32 },
				anchors: defaultAnchors(),
				style: style({
					fillColor: '#181818',
					radius: [6, 6, 6, 6],
					border: { enabled: true, width: 1, color: '#404040' },
				}),
				dropdownProps: {
					value: 'Option One',
					placeholder: 'Select an option',
					textColor: '#f4f4f4',
					placeholderColor: '#a2a2a2',
					chevronColor: '#a2a2a2',
				},
				children: [],
			};

		case 'keybind':
			return {
				id,
				name: 'Keybind',
				type,
				visible: true,
				locked: false,
				transform: { x: 50, y: 50, width: 150, height: 18 },
				anchors: defaultAnchors(),
				style: style({ fillType: 'none', fillColor: '#00000000', radius: [0, 0, 0, 0] }),
				keybindProps: {
					label: 'Toggle Sprint',
					keyLabel: 'R',
					labelColor: '#d4d4d4',
					keyColor: '#272727',
					keyTextColor: '#fafafa',
					showLabel: true,
				},
				children: [],
			};

		case 'scrollbar':
			return {
				id,
				name: 'Scrollbar',
				type,
				visible: true,
				locked: false,
				transform: { x: 50, y: 50, width: 6, height: 120 },
				anchors: defaultAnchors(),
				style: style({ fillColor: '#272727', radius: [3, 3, 3, 3] }),
				scrollbarProps: { orientation: 'vertical', value: 30, thumbRatio: 0.35, thumbColor: '#fafafa' },
				children: [],
			};

		case 'tabs':
			return {
				id,
				name: 'Pill Tabs',
				type,
				visible: true,
				locked: false,
				transform: { x: 50, y: 50, width: 300, height: 34 },
				anchors: defaultAnchors(),
				style: style({
					fillColor: '#1d1d1d',
					radius: [17, 17, 17, 17],
					border: { enabled: true, width: 1, color: '#323232' },
				}),
				tabsProps: {
					items: 'Combat | Movement | Render | Misc',
					activeIndex: 0,
					textColor: '#a2a2a2',
					activeTextColor: '#fafafa',
					activeFillColor: '#2c2c2c',
					activeBorderColor: '#434343',
				},
				children: [],
			};

		case 'searchBar':
			return {
				id,
				name: 'Search Bar',
				type,
				visible: true,
				locked: false,
				transform: { x: 50, y: 50, width: 300, height: 32 },
				anchors: defaultAnchors(),
				style: style({
					fillColor: '#1d1d1d',
					radius: [16, 16, 16, 16],
					border: { enabled: true, width: 1, color: '#323232' },
				}),
				searchBarProps: {
					value: '',
					placeholder: 'Search',
					textColor: '#f4f4f4',
					placeholderColor: '#a2a2a2',
					iconColor: '#a2a2a2',
					showIcon: true,
				},
				children: [],
			};

		case 'moduleRow':
			return {
				id,
				name: 'Module Row',
				type,
				visible: true,
				locked: false,
				transform: { x: 50, y: 50, width: 220, height: 34 },
				anchors: defaultAnchors(),
				style: style({
					fillType: 'none',
					fillColor: '#00000000',
					radius: [6, 6, 6, 6],
				}),
				moduleRowProps: {
					label: 'KillAura',
					enabled: true,
					expanded: false,
					textColor: '#a2a2a2',
					accentColor: '#727272',
					chevronColor: '#727272',
					showChevron: true,
				},
				children: [],
			};

		case 'colorSwatch':
			return {
				id,
				name: 'Color Setting',
				type,
				visible: true,
				locked: false,
				transform: { x: 50, y: 50, width: 220, height: 24 },
				anchors: defaultAnchors(),
				style: style({
					fillType: 'none',
					fillColor: '#00000000',
					radius: [0, 0, 0, 0],
				}),
				colorSwatchProps: {
					label: 'Theme Color',
					color: '#727272',
					valueText: '#727272',
					textColor: '#d4d4d4',
					valueColor: '#a2a2a2',
					showValue: true,
				},
				children: [],
			};

		case 'circle':
			return {
				id,
				name: 'Circle',
				type,
				visible: true,
				locked: false,
				transform: { x: 50, y: 50, width: 64, height: 64 },
				anchors: defaultAnchors(),
				style: style({
					fillColor: '#727272',
					radius: [0, 0, 0, 0],
					shadow: {
						enabled: true,
						color: '#72727266',
						blur: 12,
						spread: 2,
						offsetX: 0,
						offsetY: 0,
					},
				}),
				children: [],
			};

		case 'line':
			return {
				id,
				name: 'Line',
				type,
				visible: true,
				locked: false,
				transform: { x: 50, y: 50, width: 160, height: 2 },
				anchors: defaultAnchors(),
				style: style({
					fillType: 'none',
					fillColor: '#00000000',
					radius: [0, 0, 0, 0],
				}),
				lineProps: {
					startX: 0,
					startY: 50,
					endX: 100,
					endY: 50,
					thickness: 2,
					color: '#f4f4f4',
				},
				children: [],
			};

		case 'triangle':
			return {
				id,
				name: 'Triangle',
				type,
				visible: true,
				locked: false,
				transform: { x: 50, y: 50, width: 72, height: 64 },
				anchors: defaultAnchors(),
				style: style({
					fillColor: '#afafaf',
					radius: [0, 0, 0, 0],
					border: { enabled: false, width: 1, color: '#cecece' },
				}),
				triangleProps: { ax: 50, ay: 0, bx: 100, by: 100, cx: 0, cy: 100 },
				children: [],
			};

		case 'rangeProgress':
			return {
				id,
				name: 'Range Progress',
				type,
				visible: true,
				locked: false,
				transform: { x: 50, y: 50, width: 180, height: 10 },
				anchors: defaultAnchors(),
				style: style({ fillColor: '#272727', radius: [5, 5, 5, 5] }),
				rangeProgressProps: { start: 25, end: 75, barColor: '#727272' },
				children: [],
			};

		case 'glass':
			return {
				id,
				name: 'Glass Panel',
				type,
				visible: true,
				locked: false,
				transform: { x: 50, y: 50, width: 240, height: 140 },
				anchors: defaultAnchors(),
				style: style({
					fillType: 'none',
					fillColor: '#00000000',
					radius: [12, 12, 12, 12],
				}),
				glassProps: {
					blurRadius: 15,
					tintColor: '#ffffff20',
					borderColor: '#ffffff30',
					strokeWidth: 1,
				},
				children: [],
			};

		case 'concaveCorner':
			return {
				id,
				name: 'Concave Corner',
				type,
				visible: true,
				locked: false,
				transform: { x: 50, y: 50, width: 16, height: 16 },
				anchors: defaultAnchors(),
				style: style({
					fillType: 'none',
					fillColor: '#00000000',
					radius: [0, 0, 0, 0],
				}),
				concaveCornerProps: { corner: 'topLeft', color: '#727272' },
				children: [],
			};

		case 'divider':
			return {
				id,
				name: 'Divider',
				type,
				visible: true,
				locked: false,
				transform: { x: 50, y: 50, width: 200, height: 1 },
				anchors: defaultAnchors(),
				style: style({ fillColor: '#404040', radius: [0, 0, 0, 0] }),
				children: [],
			};

		case 'roundedRect':
			return {
				id,
				name: 'Rounded Rect',
				type,
				visible: true,
				locked: false,
				transform: { x: 50, y: 50, width: 100, height: 60 },
				anchors: defaultAnchors(),
				style: style({ fillColor: '#2c2c2c', radius: [6, 6, 6, 6] }),
				children: [],
			};

		case 'rect':
		default:
			return {
				id,
				name: 'Rectangle',
				type: 'rect',
				visible: true,
				locked: false,
				transform: { x: 50, y: 50, width: 100, height: 60 },
				anchors: defaultAnchors(),
				style: style({ fillColor: '#2c2c2c', radius: [0, 0, 0, 0] }),
				children: [],
			};
	}
}
