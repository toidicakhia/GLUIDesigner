import type {
	NodeStyle,
	NodeType,
	TextProps,
	Transform,
	UINode,
} from '../types/schema';
import { createNode } from '../utils/nodeFactory';
import { createAnimation } from '../utils/animation';

function makeNode(
	id: string,
	type: NodeType,
	name: string,
	box: Transform,
	style: Partial<NodeStyle> = {},
	extra: Partial<Omit<UINode, 'id' | 'name' | 'type' | 'transform' | 'style' | 'children'>> = {},
	children: UINode[] = []
): UINode {
	const base = createNode(type);
	return {
		...base,
		id,
		name,
		transform: { ...base.transform, ...box },
		style: { ...base.style, ...style },
		...extra,
		children,
	};
}

function label(
	id: string,
	name: string,
	box: Transform,
	content: string,
	options: Partial<TextProps> = {}
): UINode {
	return makeNode(
		id,
		'text',
		name,
		box,
		{ fillType: 'none', fillColor: '#00000000', radius: [0, 0, 0, 0] },
		{
			textProps: {
				content,
				fontSize: 11,
				fontFamily: 'Inter',
				fontWeight: 'normal',
				textColor: '#ffffff',
				textAlign: 'left',
				hasShadow: false,
				...options,
			},
		}
	);
}

export interface PresetTemplate {
  id: string;
  name: string;
  category: 'HUD' | 'ClickGUI' | 'Notification' | 'Component';
  description: string;
  nodes: UINode[];
}

export const PRESET_TEMPLATES: PresetTemplate[] = [
  {
    id: 'modern-watermark',
    name: 'Modern Client Watermark',
    category: 'HUD',
    description: 'Clean rounded HUD bar with glowing shadow, client title and live stats.',
    nodes: [
      {
        id: 'node-wm-root',
        name: 'Watermark HUD',
        type: 'panel',
        visible: true,
        locked: false,
        transform: { x: 20, y: 20, width: 280, height: 38 },
        anchors: { horizontal: 'left', vertical: 'top' },
        style: {
          fillType: 'gradient',
          fillColor: '#121212f0',
          gradient: {
            type: 'linear',
            startColor: '#1b1b1bf5',
            endColor: '#101010f5',
            angle: 90,
          },
          radius: [8, 8, 8, 8],
          border: { enabled: true, width: 1, color: '#39393980' },
          shadow: {
            enabled: true,
            color: '#000000aa',
            blur: 16,
            spread: 2,
            offsetX: 0,
            offsetY: 4,
          },
          opacity: 1,
        },
        children: [
          {
            id: 'node-wm-dot',
            name: 'Status Indicator',
            type: 'rect',
            visible: true,
            locked: false,
            transform: { x: 32, y: 34, width: 10, height: 10 },
            anchors: { horizontal: 'left', vertical: 'center' },
            style: {
              fillType: 'solid',
              fillColor: '#727272',
              radius: [5, 5, 5, 5],
              shadow: {
                enabled: true,
                color: '#727272bb',
                blur: 8,
                spread: 1,
                offsetX: 0,
                offsetY: 0,
              },
              opacity: 1,
            },
            children: [],
          },
          {
            id: 'node-wm-title',
            name: 'Brand Text',
            type: 'text',
            visible: true,
            locked: false,
            transform: { x: 50, y: 31, width: 80, height: 16 },
            anchors: { horizontal: 'left', vertical: 'center' },
            style: {
              fillType: 'none',
              fillColor: 'transparent',
              radius: [0, 0, 0, 0],
              opacity: 1,
            },
            textProps: {
              content: '§f§lBLOSSOM',
              fontSize: 14,
              fontFamily: 'Inter',
              fontWeight: 'bold',
              textColor: '#ececec',
              textAlign: 'left',
              hasShadow: true,
            },
            children: [],
          },
          {
            id: 'node-wm-stats',
            name: 'Stats Label',
            type: 'text',
            visible: true,
            locked: false,
            transform: { x: 138, y: 32, width: 150, height: 14 },
            anchors: { horizontal: 'left', vertical: 'center' },
            style: {
              fillType: 'none',
              fillColor: 'transparent',
              radius: [0, 0, 0, 0],
              opacity: 1,
            },
            textProps: {
              content: '§7| §fFPS: 144 §7| §fPing: 16ms',
              fontSize: 12,
              fontFamily: 'JetBrains Mono',
              fontWeight: 'normal',
              textColor: '#d4d4d4',
              textAlign: 'left',
              hasShadow: false,
            },
            children: [],
          },
        ],
      },
    ],
  },
  {
    id: 'target-hud',
    name: 'Target HUD (PVP)',
    category: 'HUD',
    description: 'Target info box displaying player avatar, health gradient bar, and distance.',
    nodes: [
      {
        id: 'node-th-root',
        name: 'TargetHUD Panel',
        type: 'panel',
        visible: true,
        locked: false,
        transform: { x: 80, y: 100, width: 220, height: 75 },
        anchors: { horizontal: 'center', vertical: 'center' },
        style: {
          fillType: 'gradient',
          fillColor: '#121212f2',
          gradient: {
            type: 'linear',
            startColor: '#191919f5',
            endColor: '#0f0f0ffa',
            angle: 135,
          },
          radius: [10, 10, 10, 10],
          border: { enabled: true, width: 1, color: '#33333399' },
          shadow: {
            enabled: true,
            color: '#000000cc',
            blur: 20,
            spread: 3,
            offsetX: 0,
            offsetY: 6,
          },
          opacity: 1,
        },
        children: [
          {
            id: 'node-th-avatar',
            name: 'Player Head Box',
            type: 'rect',
            visible: true,
            locked: false,
            transform: { x: 92, y: 112, width: 44, height: 44 },
            anchors: { horizontal: 'left', vertical: 'top' },
            style: {
              fillType: 'solid',
              fillColor: '#272727',
              radius: [8, 8, 8, 8],
              border: { enabled: true, width: 1, color: '#404040' },
              opacity: 1,
            },
            children: [
              {
                id: 'node-th-avatar-inner',
                name: 'Head Icon Text',
                type: 'text',
                visible: true,
                locked: false,
                transform: { x: 92, y: 125, width: 44, height: 18 },
                anchors: { horizontal: 'center', vertical: 'center' },
                style: { fillType: 'none', fillColor: 'transparent', radius: [0, 0, 0, 0], opacity: 1 },
                textProps: {
                  content: '§fSteve',
                  fontSize: 11,
                  fontFamily: 'Inter',
                  fontWeight: 'bold',
                  textColor: '#c1c1c1',
                  textAlign: 'center',
                },
                children: [],
              },
            ],
          },
          {
            id: 'node-th-name',
            name: 'Target Name',
            type: 'text',
            visible: true,
            locked: false,
            transform: { x: 146, y: 114, width: 140, height: 16 },
            anchors: { horizontal: 'left', vertical: 'top' },
            style: { fillType: 'none', fillColor: 'transparent', radius: [0, 0, 0, 0], opacity: 1 },
            textProps: {
              content: '§fTargetPlayer §f❤ 15.5',
              fontSize: 13,
              fontFamily: 'Inter',
              fontWeight: 'bold',
              textColor: '#fafafa',
              textAlign: 'left',
              hasShadow: true,
            },
            children: [],
          },
          {
            id: 'node-th-hp-bg',
            name: 'HP Track Background',
            type: 'rect',
            visible: true,
            locked: false,
            transform: { x: 146, y: 138, width: 140, height: 12 },
            anchors: { horizontal: 'left', vertical: 'top' },
            style: {
              fillType: 'solid',
              fillColor: '#1e1e1e',
              radius: [4, 4, 4, 4],
              opacity: 1,
            },
            children: [
              {
                id: 'node-th-hp-fill',
                name: 'HP Bar Fill',
                type: 'rect',
                visible: true,
                locked: false,
                transform: { x: 146, y: 138, width: 105, height: 12 },
                anchors: { horizontal: 'left', vertical: 'top' },
                style: {
                  fillType: 'gradient',
                  fillColor: '#9b9b9b',
                  gradient: {
                    type: 'linear',
                    startColor: '#9b9b9b',
                    endColor: '#b2b2b2',
                    angle: 90,
                  },
                  radius: [4, 4, 4, 4],
                  shadow: {
                    enabled: true,
                    color: '#9b9b9b88',
                    blur: 6,
                    spread: 1,
                    offsetX: 0,
                    offsetY: 0,
                  },
                  opacity: 1,
                },
                children: [],
              },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'clickgui-panel',
    name: 'ClickGUI Module Window',
    category: 'ClickGUI',
    description: 'Complete ClickGUI window with category banner, toggle button, and slider.',
    nodes: [
      {
        id: 'node-cg-window',
        name: 'Combat Window',
        type: 'panel',
        visible: true,
        locked: false,
        transform: { x: 60, y: 50, width: 200, height: 260 },
        anchors: { horizontal: 'left', vertical: 'top' },
        style: {
          fillType: 'gradient',
          fillColor: '#141414f5',
          gradient: {
            type: 'linear',
            startColor: '#1a1a1afa',
            endColor: '#111111fa',
            angle: 180,
          },
          radius: [8, 8, 8, 8],
          border: { enabled: true, width: 1, color: '#2f2f2fcc' },
          shadow: {
            enabled: true,
            color: '#000000dd',
            blur: 24,
            spread: 4,
            offsetX: 0,
            offsetY: 8,
          },
          opacity: 1,
        },
        children: [
          {
            id: 'node-cg-header',
            name: 'Header Banner',
            type: 'rect',
            visible: true,
            locked: false,
            transform: { x: 60, y: 50, width: 200, height: 36 },
            anchors: { horizontal: 'stretch', vertical: 'top' },
            style: {
              fillType: 'gradient',
              fillColor: '#717171',
              gradient: {
                type: 'linear',
                startColor: '#555555',
                endColor: '#555555',
                angle: 90,
              },
              radius: [8, 8, 0, 0],
              opacity: 1,
            },
            children: [
              {
                id: 'node-cg-title',
                name: 'Category Name',
                type: 'text',
                visible: true,
                locked: false,
                transform: { x: 74, y: 60, width: 150, height: 16 },
                anchors: { horizontal: 'left', vertical: 'center' },
                style: { fillType: 'none', fillColor: 'transparent', radius: [0, 0, 0, 0], opacity: 1 },
                textProps: {
                  content: 'COMBAT MODULES',
                  fontSize: 12,
                  fontFamily: 'Inter',
                  fontWeight: 'bold',
                  textColor: '#ffffff',
                  textAlign: 'left',
                },
                children: [],
              },
            ],
          },
          {
            id: 'node-cg-mod1',
            name: 'Aura Module Card',
            type: 'rect',
            visible: true,
            locked: false,
            transform: { x: 70, y: 96, width: 180, height: 32 },
            anchors: { horizontal: 'stretch', vertical: 'top' },
            style: {
              fillType: 'solid',
              fillColor: '#1f1f1f',
              radius: [6, 6, 6, 6],
              border: { enabled: true, width: 1, color: '#373737' },
              opacity: 1,
            },
            children: [
              {
                id: 'node-cg-mod1-txt',
                name: 'KillAura Text',
                type: 'text',
                visible: true,
                locked: false,
                transform: { x: 82, y: 104, width: 100, height: 15 },
                anchors: { horizontal: 'left', vertical: 'center' },
                style: { fillType: 'none', fillColor: 'transparent', radius: [0, 0, 0, 0], opacity: 1 },
                textProps: {
                  content: 'KillAura',
                  fontSize: 13,
                  fontFamily: 'Inter',
                  fontWeight: 'bold',
                  textColor: '#727272',
                  textAlign: 'left',
                },
                children: [],
              },
              {
                id: 'node-cg-mod1-sw',
                name: 'Aura Active Badge',
                type: 'rect',
                visible: true,
                locked: false,
                transform: { x: 228, y: 106, width: 12, height: 12 },
                anchors: { horizontal: 'right', vertical: 'center' },
                style: {
                  fillType: 'solid',
                  fillColor: '#727272',
                  radius: [6, 6, 6, 6],
                  shadow: {
                    enabled: true,
                    color: '#727272aa',
                    blur: 6,
                    spread: 1,
                    offsetX: 0,
                    offsetY: 0,
                  },
                  opacity: 1,
                },
                children: [],
              },
            ],
          },
          {
            id: 'node-cg-slider-bg',
            name: 'Reach Slider Card',
            type: 'rect',
            visible: true,
            locked: false,
            transform: { x: 70, y: 136, width: 180, height: 46 },
            anchors: { horizontal: 'stretch', vertical: 'top' },
            style: {
              fillType: 'solid',
              fillColor: '#1a1a1a',
              radius: [6, 6, 6, 6],
              border: { enabled: true, width: 1, color: '#292929' },
              opacity: 1,
            },
            children: [
              {
                id: 'node-cg-sl-label',
                name: 'Slider Label',
                type: 'text',
                visible: true,
                locked: false,
                transform: { x: 80, y: 142, width: 160, height: 14 },
                anchors: { horizontal: 'left', vertical: 'top' },
                style: { fillType: 'none', fillColor: 'transparent', radius: [0, 0, 0, 0], opacity: 1 },
                textProps: {
                  content: 'Reach: §f3.8 §7blocks',
                  fontSize: 11,
                  fontFamily: 'Inter',
                  fontWeight: 'normal',
                  textColor: '#e7e7e7',
                  textAlign: 'left',
                },
                children: [],
              },
              {
                id: 'node-cg-sl-track',
                name: 'Slider Track',
                type: 'rect',
                visible: true,
                locked: false,
                transform: { x: 80, y: 164, width: 160, height: 6 },
                anchors: { horizontal: 'stretch', vertical: 'bottom' },
                style: {
                  fillType: 'solid',
                  fillColor: '#2d2d2d',
                  radius: [3, 3, 3, 3],
                  opacity: 1,
                },
                children: [
                  {
                    id: 'node-cg-sl-fill',
                    name: 'Slider Progress',
                    type: 'rect',
                    visible: true,
                    locked: false,
                    transform: { x: 80, y: 164, width: 110, height: 6 },
                    anchors: { horizontal: 'left', vertical: 'center' },
                    style: {
                      fillType: 'solid',
                      fillColor: '#727272',
                      radius: [3, 3, 3, 3],
                      shadow: { enabled: true, color: '#72727288', blur: 4, spread: 1, offsetX: 0, offsetY: 0 },
                      opacity: 1,
                    },
                    children: [],
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'figma-control-kit',
    name: 'Figma Control Kit',
    category: 'Component',
    description: 'A compact set of form controls: switch, slider, progress, checkbox, badge and input.',
    nodes: [
      {
        id: 'node-fk-root',
        name: 'Control Kit Panel',
        type: 'panel',
        visible: true,
        locked: false,
        transform: { x: 40, y: 40, width: 300, height: 270 },
        anchors: { horizontal: 'left', vertical: 'top' },
        style: {
          fillType: 'solid',
          fillColor: '#121212f5',
          radius: [12, 12, 12, 12],
          border: { enabled: true, width: 1, color: '#2e2e2e' },
          shadow: { enabled: true, color: '#000000aa', blur: 20, spread: 3, offsetX: 0, offsetY: 6 },
          opacity: 1,
        },
        children: [
          {
            id: 'node-fk-title',
            name: 'Kit Title',
            type: 'text',
            visible: true,
            locked: false,
            transform: { x: 56, y: 56, width: 200, height: 16 },
            anchors: { horizontal: 'left', vertical: 'top' },
            style: { fillType: 'none', fillColor: 'transparent', radius: [0, 0, 0, 0], opacity: 1 },
            textProps: {
              content: 'Components',
              fontSize: 14,
              fontFamily: 'Inter',
              fontWeight: 'bold',
              textColor: '#f4f4f4',
              textAlign: 'left',
              hasShadow: false,
            },
            children: [],
          },
          {
            id: 'node-fk-switch',
            name: 'Switch',
            type: 'switch',
            visible: true,
            locked: false,
            transform: { x: 56, y: 88, width: 44, height: 24 },
            anchors: { horizontal: 'left', vertical: 'top' },
            style: { fillType: 'solid', fillColor: '#404040', radius: [12, 12, 12, 12], opacity: 1 },
            switchProps: { checked: true, accentColor: '#fafafa' },
            children: [],
          },
          {
            id: 'node-fk-switch-label',
            name: 'Switch Label',
            type: 'text',
            visible: true,
            locked: false,
            transform: { x: 112, y: 92, width: 120, height: 14 },
            anchors: { horizontal: 'left', vertical: 'center' },
            style: { fillType: 'none', fillColor: 'transparent', radius: [0, 0, 0, 0], opacity: 1 },
            textProps: {
              content: 'Enabled',
              fontSize: 12,
              fontFamily: 'Inter',
              fontWeight: 'normal',
              textColor: '#d4d4d4',
              textAlign: 'left',
              hasShadow: false,
            },
            children: [],
          },
          {
            id: 'node-fk-slider',
            name: 'Slider',
            type: 'slider',
            visible: true,
            locked: false,
            transform: { x: 56, y: 132, width: 210, height: 18 },
            anchors: { horizontal: 'left', vertical: 'top' },
            style: { fillType: 'solid', fillColor: '#272727', radius: [9, 9, 9, 9], opacity: 1 },
            sliderProps: { min: 0, max: 100, value: 65, step: 1, accentColor: '#fafafa' },
            children: [],
          },
          {
            id: 'node-fk-progress',
            name: 'Progress',
            type: 'progressBar',
            visible: true,
            locked: false,
            transform: { x: 56, y: 172, width: 210, height: 8 },
            anchors: { horizontal: 'left', vertical: 'top' },
            style: { fillType: 'solid', fillColor: '#272727', radius: [4, 4, 4, 4], opacity: 1 },
            progressBarProps: { value: 64, barColor: '#fafafa' },
            children: [],
          },
          {
            id: 'node-fk-progress-label',
            name: 'Progress Label',
            type: 'text',
            visible: true,
            locked: false,
            transform: { x: 272, y: 164, width: 40, height: 12 },
            anchors: { horizontal: 'right', vertical: 'top' },
            style: { fillType: 'none', fillColor: 'transparent', radius: [0, 0, 0, 0], opacity: 1 },
            textProps: {
              content: '64%',
              fontSize: 11,
              fontFamily: 'JetBrains Mono',
              fontWeight: 'normal',
              textColor: '#a2a2a2',
              textAlign: 'right',
              hasShadow: false,
            },
            children: [],
          },
          {
            id: 'node-fk-checkbox',
            name: 'Checkbox',
            type: 'checkbox',
            visible: true,
            locked: false,
            transform: { x: 56, y: 200, width: 130, height: 20 },
            anchors: { horizontal: 'left', vertical: 'top' },
            style: {
              fillType: 'none',
              fillColor: 'transparent',
              radius: [0, 0, 0, 0],
              border: { enabled: true, width: 1.5, color: '#535353' },
              opacity: 1,
            },
            checkboxProps: {
              label: 'Remember me',
              checked: true,
              accentColor: '#fafafa',
              textColor: '#d4d4d4',
            },
            children: [],
          },
          {
            id: 'node-fk-badge',
            name: 'Badge',
            type: 'badge',
            visible: true,
            locked: false,
            transform: { x: 258, y: 199, width: 54, height: 22 },
            anchors: { horizontal: 'right', vertical: 'top' },
            style: { fillType: 'solid', fillColor: '#f4f4f4', radius: [11, 11, 11, 11], opacity: 1 },
            badgeProps: { label: 'New', textColor: '#181818' },
            children: [],
          },
          {
            id: 'node-fk-input',
            name: 'Input',
            type: 'input',
            visible: true,
            locked: false,
            transform: { x: 56, y: 238, width: 256, height: 34 },
            anchors: { horizontal: 'stretch', vertical: 'top' },
            style: {
              fillType: 'solid',
              fillColor: '#181818',
              radius: [7, 7, 7, 7],
              border: { enabled: true, width: 1, color: '#404040' },
              opacity: 1,
            },
            inputProps: {
              value: '',
              placeholder: 'Type something...',
              textColor: '#f4f4f4',
              placeholderColor: '#727272',
            },
            children: [],
          },
        ],
      },
    ],
  },
	{
		id: 'notification-toast',
		name: 'Notification Toast',
		category: 'Notification',
		description: 'Module-toggle toast with status icon, accent progress bar and dismiss control.',
		nodes: [
			makeNode(
				'toast-root',
				'panel',
				'Notification Toast',
				{ x: 40, y: 40, width: 320, height: 76 },
				{
					fillType: 'gradient',
					fillColor: '#121212f5',
					gradient: { type: 'linear', startColor: '#191919f5', endColor: '#0f0f0ffa', angle: 135 },
					radius: [10, 10, 10, 10],
					border: { enabled: true, width: 1, color: '#33333399' },
					shadow: { enabled: true, color: '#000000cc', blur: 20, spread: 3, offsetX: 0, offsetY: 6 },
				},
				{
					animation: createAnimation({
						preset: 'slide',
						trigger: 'enter',
						direction: 'left',
						distance: 48,
						duration: 420,
						easing: 'easeOutCubic',
					}),
				},
				[
					makeNode('toast-accent', 'rect', 'Accent Bar', { x: 48, y: 52, width: 3, height: 52 }, {
						fillType: 'solid', fillColor: '#727272', radius: [2, 2, 2, 2],
					}),
					makeNode('toast-icon-bg', 'rect', 'Status Icon Background', { x: 60, y: 56, width: 28, height: 28 }, {
						fillType: 'solid', fillColor: '#72727233', radius: [14, 14, 14, 14],
						border: { enabled: true, width: 1, color: '#72727299' },
					}),
					label('toast-icon', 'Status Icon', { x: 60, y: 56, width: 28, height: 28 }, '✓', {
						fontSize: 13, fontWeight: 'bold', textColor: '#999999', textAlign: 'center',
					}),
					label('toast-title', 'Toast Title', { x: 98, y: 56, width: 220, height: 14 }, '§f§lModule enabled', {
						fontSize: 12, fontWeight: 'bold', textColor: '#f4f4f4',
					}),
					label('toast-body', 'Toast Body', { x: 98, y: 72, width: 240, height: 12 }, 'KillAura is now active on your client.', {
						fontSize: 10, textColor: '#a2a2a2',
					}),
					makeNode('toast-progress', 'progressBar', 'Auto-dismiss Progress', { x: 98, y: 96, width: 230, height: 4 }, {
						fillType: 'solid', fillColor: '#272727', radius: [2, 2, 2, 2],
					}, { progressBarProps: { value: 62, barColor: '#727272' } }),
					label('toast-close', 'Dismiss', { x: 332, y: 48, width: 18, height: 14 }, '×', {
						fontSize: 14, textColor: '#727272', textAlign: 'center',
					}),
				]
			),
		],
	},
	{
		id: 'scoreboard-hud',
		name: 'Scoreboard HUD',
		category: 'HUD',
		description: 'Compact server scoreboard with title, divider, stat rows and a footer watermark.',
		nodes: [
			makeNode(
				'sb-root',
				'panel',
				'Scoreboard Panel',
				{ x: 720, y: 40, width: 200, height: 178 },
				{
					fillType: 'gradient',
					fillColor: '#121212f2',
					gradient: { type: 'linear', startColor: '#191919f5', endColor: '#0f0f0ffa', angle: 135 },
					radius: [8, 8, 8, 8],
					border: { enabled: true, width: 1, color: '#33333399' },
					shadow: { enabled: true, color: '#000000aa', blur: 16, spread: 2, offsetX: 0, offsetY: 4 },
				},
				{},
				[
					label('sb-title', 'Scoreboard Title', { x: 736, y: 52, width: 168, height: 14 }, '§f§lSCOREBOARD', {
						fontSize: 12, fontWeight: 'bold', textColor: '#f6f6f6',
					}),
					makeNode('sb-rule', 'divider', 'Title Divider', { x: 736, y: 70, width: 168, height: 1 }, {
						fillType: 'solid', fillColor: '#ffffff22', radius: [0, 0, 0, 0],
					}),
					label('sb-label-1', 'Kills Label', { x: 736, y: 78, width: 100, height: 12 }, '§7Kills', { fontSize: 10, textColor: '#d4d4d4' }),
					label('sb-value-1', 'Kills Value', { x: 846, y: 78, width: 58, height: 12 }, '§f12', { fontSize: 10, textColor: '#ffffff', textAlign: 'right' }),
					label('sb-label-2', 'Deaths Label', { x: 736, y: 96, width: 100, height: 12 }, '§7Deaths', { fontSize: 10, textColor: '#d4d4d4' }),
					label('sb-value-2', 'Deaths Value', { x: 846, y: 96, width: 58, height: 12 }, '§f3', { fontSize: 10, textColor: '#ffffff', textAlign: 'right' }),
					label('sb-label-3', 'KD Label', { x: 736, y: 114, width: 100, height: 12 }, '§7K/D', { fontSize: 10, textColor: '#d4d4d4' }),
					label('sb-value-3', 'KD Value', { x: 846, y: 114, width: 58, height: 12 }, '§f4.00', { fontSize: 10, textColor: '#ffffff', textAlign: 'right' }),
					label('sb-label-4', 'Ping Label', { x: 736, y: 132, width: 100, height: 12 }, '§7Ping', { fontSize: 10, textColor: '#d4d4d4' }),
					label('sb-value-4', 'Ping Value', { x: 846, y: 132, width: 58, height: 12 }, '§f16ms', { fontSize: 10, textColor: '#ffffff', textAlign: 'right' }),
					label('sb-label-5', 'Online Label', { x: 736, y: 150, width: 100, height: 12 }, '§7Online', { fontSize: 10, textColor: '#d4d4d4' }),
					label('sb-value-5', 'Online Value', { x: 846, y: 150, width: 58, height: 12 }, '§f1,204', { fontSize: 10, textColor: '#ffffff', textAlign: 'right' }),
					makeNode('sb-footer-rule', 'divider', 'Footer Divider', { x: 736, y: 170, width: 168, height: 1 }, {
						fillType: 'solid', fillColor: '#ffffff14', radius: [0, 0, 0, 0],
					}),
					label('sb-footer', 'Server Address', { x: 736, y: 178, width: 168, height: 10 }, '§8blossom.client', {
						fontSize: 9, textColor: '#727272',
					}),
				]
			),
		],
	},
	{
		id: 'keystroke-hud',
		name: 'Keystroke HUD (WASD)',
		category: 'HUD',
		description: 'Movement key display built from label-less Keybind chips inside a glass panel.',
		nodes: [
			makeNode(
				'keys-panel',
				'panel',
				'Keystroke Panel',
				{ x: 38, y: 414, width: 128, height: 82 },
				{
					fillType: 'gradient',
					fillColor: '#121212e6',
					gradient: { type: 'linear', startColor: '#1b1b1bf5', endColor: '#101010f5', angle: 90 },
					radius: [10, 10, 10, 10],
					border: { enabled: true, width: 1, color: '#39393980' },
					shadow: { enabled: true, color: '#000000aa', blur: 14, spread: 2, offsetX: 0, offsetY: 4 },
				},
				{},
				[
					label('keys-title', 'Panel Label', { x: 46, y: 420, width: 100, height: 10 }, 'MOVEMENT', {
						fontSize: 8, fontWeight: 'bold', textColor: '#727272',
					}),
					makeNode('key-w', 'keybind', 'Key W', { x: 86, y: 434, width: 28, height: 18 }, {}, {
						keybindProps: { label: '', keyLabel: 'W', labelColor: '#d4d4d4', keyColor: '#f4f4f4', keyTextColor: '#181818', showLabel: false },
					}),
					makeNode('key-a', 'keybind', 'Key A', { x: 54, y: 456, width: 28, height: 18 }, {}, {
						keybindProps: { label: '', keyLabel: 'A', labelColor: '#d4d4d4', keyColor: '#f4f4f4', keyTextColor: '#181818', showLabel: false },
					}),
					makeNode('key-s', 'keybind', 'Key S', { x: 86, y: 456, width: 28, height: 18 }, {}, {
						keybindProps: { label: '', keyLabel: 'S', labelColor: '#d4d4d4', keyColor: '#f4f4f4', keyTextColor: '#181818', showLabel: false },
					}),
					makeNode('key-d', 'keybind', 'Key D', { x: 118, y: 456, width: 28, height: 18 }, {}, {
						keybindProps: { label: '', keyLabel: 'D', labelColor: '#d4d4d4', keyColor: '#f4f4f4', keyTextColor: '#181818', showLabel: false },
					}),
				]
			),
		],
	},
	{
		id: 'clickgui-settings',
		name: 'ClickGUI Settings Window',
		category: 'ClickGUI',
		description: 'Settings window with keybinds, dropdown, radio group, toggle and scrollbar.',
		nodes: [
			makeNode(
				'set-root',
				'panel',
				'Settings Window',
				{ x: 60, y: 50, width: 300, height: 270 },
				{
					fillType: 'gradient',
					fillColor: '#141414f5',
					gradient: { type: 'linear', startColor: '#1a1a1afa', endColor: '#111111fa', angle: 180 },
					radius: [8, 8, 8, 8],
					border: { enabled: true, width: 1, color: '#2f2f2fcc' },
					shadow: { enabled: true, color: '#000000dd', blur: 24, spread: 4, offsetX: 0, offsetY: 8 },
				},
				{},
				[
					makeNode('set-header', 'rect', 'Header Banner', { x: 60, y: 50, width: 300, height: 40 }, {
						fillType: 'gradient', fillColor: '#717171',
						gradient: { type: 'linear', startColor: '#555555', endColor: '#555555', angle: 90 },
						radius: [8, 8, 0, 0],
					}),
					label('set-title', 'Window Title', { x: 76, y: 62, width: 180, height: 16 }, '§lSETTINGS', {
						fontSize: 13, fontWeight: 'bold', textColor: '#ffffff',
					}),
					label('set-close', 'Close Button', { x: 332, y: 60, width: 16, height: 16 }, '×', {
						fontSize: 14, textColor: '#dcdcdc', textAlign: 'center',
					}),
					makeNode('set-bind-1', 'keybind', 'Toggle Sprint Keybind', { x: 76, y: 104, width: 252, height: 18 }, {}, {
						keybindProps: { label: 'Toggle Sprint', keyLabel: 'R', labelColor: '#e4e4e4', keyColor: '#272727', keyTextColor: '#fafafa', showLabel: true },
					}),
					makeNode('set-bind-2', 'keybind', 'ClickGUI Keybind', { x: 76, y: 130, width: 252, height: 18 }, {}, {
						keybindProps: { label: 'Click GUI', keyLabel: 'RSHIFT', labelColor: '#e4e4e4', keyColor: '#272727', keyTextColor: '#fafafa', showLabel: true },
					}),
					makeNode('set-rule', 'divider', 'Header Divider', { x: 76, y: 156, width: 252, height: 1 }, {
						fillType: 'solid', fillColor: '#ffffff14', radius: [0, 0, 0, 0],
					}),
					label('set-mode-label', 'Mode Label', { x: 76, y: 166, width: 100, height: 12 }, 'Mode', {
						fontSize: 10, textColor: '#a2a2a2',
					}),
					makeNode('set-dropdown', 'dropdown', 'Mode Dropdown', { x: 76, y: 182, width: 252, height: 30 }, {
						fillType: 'solid', fillColor: '#181818', radius: [6, 6, 6, 6],
						border: { enabled: true, width: 1, color: '#404040' },
					}, {
						dropdownProps: { value: 'Vanilla', placeholder: 'Select a mode', textColor: '#f4f4f4', placeholderColor: '#a2a2a2', chevronColor: '#a2a2a2' },
					}),
					makeNode('set-radio-legit', 'radio', 'Legit Option', { x: 76, y: 224, width: 110, height: 20 }, {
						fillType: 'none', radius: [0, 0, 0, 0], border: { enabled: true, width: 1.5, color: '#535353' },
					}, {
						radioProps: { label: 'Legit', checked: true, accentColor: '#727272', textColor: '#d4d4d4' },
					}),
					makeNode('set-radio-blatant', 'radio', 'Blatant Option', { x: 196, y: 224, width: 110, height: 20 }, {
						fillType: 'none', radius: [0, 0, 0, 0], border: { enabled: true, width: 1.5, color: '#535353' },
					}, {
						radioProps: { label: 'Blatant', checked: false, accentColor: '#727272', textColor: '#d4d4d4' },
					}),
					label('set-anim-label', 'Animations Label', { x: 76, y: 256, width: 120, height: 12 }, 'Animations', {
						fontSize: 11, textColor: '#d4d4d4',
					}),
					makeNode('set-switch', 'switch', 'Animations Switch', { x: 290, y: 250, width: 38, height: 22 }, {
						fillType: 'solid', fillColor: '#272727', radius: [11, 11, 11, 11],
					}, {
						switchProps: { checked: true, accentColor: '#727272' },
					}),
					makeNode('set-scroll', 'scrollbar', 'Settings Scrollbar', { x: 344, y: 104, width: 5, height: 150 }, {
						fillType: 'solid', fillColor: '#1f1f1f', radius: [2.5, 2.5, 2.5, 2.5],
					}, {
						scrollbarProps: { orientation: 'vertical', value: 25, thumbRatio: 0.3, thumbColor: '#727272' },
					}),
					label('set-footer', 'Window Footer', { x: 76, y: 286, width: 252, height: 12 }, '§8Right-click a module for options', {
						fontSize: 9, textColor: '#727272',
					}),
				]
			),
		],
	},
	{
		id: 'liquidbounce-clickgui',
		name: 'LiquidBounce ClickGUI',
		category: 'ClickGUI',
		description:
			'Pill tabs, rounded search bar, module rows with expand arrows and a color setting row.',
		nodes: [
			makeNode(
				'lb-tabs',
				'tabs',
				'Category Tabs',
				{ x: 287, y: 34, width: 280, height: 34 },
				{
					fillType: 'solid',
					fillColor: '#171717f2',
					radius: [17, 17, 17, 17],
					border: { enabled: true, width: 1, color: '#303030' },
					shadow: { enabled: true, color: '#00000077', blur: 14, spread: 1, offsetX: 0, offsetY: 3 },
				},
				{
					tabsProps: {
						items: 'Combat | Movement | Render | Misc',
						activeIndex: 0,
						textColor: '#8c8c8c',
						activeTextColor: '#fafafa',
						activeFillColor: '#2c2c2c',
						activeBorderColor: '#434343',
					},
				}
			),
			makeNode(
				'lb-search',
				'searchBar',
				'Module Search',
				{ x: 277, y: 78, width: 300, height: 32 },
				{
					fillType: 'solid',
					fillColor: '#151515f2',
					radius: [16, 16, 16, 16],
					border: { enabled: true, width: 1, color: '#303030' },
				},
				{
					searchBarProps: {
						value: '',
						placeholder: 'Search',
						textColor: '#f4f4f4',
						placeholderColor: '#8c8c8c',
						iconColor: '#8c8c8c',
						showIcon: true,
					},
				}
			),
			makeNode(
				'lb-panel',
				'panel',
				'Combat Category Panel',
				{ x: 277, y: 120, width: 300, height: 250 },
				{
					fillType: 'solid',
					fillColor: '#151515f7',
					radius: [10, 10, 10, 10],
					border: { enabled: true, width: 1, color: '#303030' },
					shadow: { enabled: true, color: '#000000aa', blur: 22, spread: 3, offsetX: 0, offsetY: 6 },
				},
				{},
				[
					label('lb-category', 'Category Label', { x: 289, y: 132, width: 160, height: 12 }, 'COMBAT', {
						fontSize: 9, fontWeight: 'bold', textColor: '#707070',
					}),
					makeNode('lb-rule', 'divider', 'Category Divider', { x: 289, y: 147, width: 276, height: 1 }, {
						fillType: 'solid', fillColor: '#ffffff12', radius: [0, 0, 0, 0],
					}),
					makeNode('lb-row-killaura', 'moduleRow', 'KillAura Row', { x: 289, y: 154, width: 276, height: 32 }, {}, {
						moduleRowProps: {
							label: 'KillAura',
							enabled: true,
							expanded: false,
							textColor: '#8c8c8c',
							accentColor: '#727272',
							chevronColor: '#707070',
							showChevron: true,
						},
					}),
					makeNode('lb-row-velocity', 'moduleRow', 'Velocity Row', { x: 289, y: 188, width: 276, height: 32 }, {}, {
						moduleRowProps: {
							label: 'Velocity',
							enabled: true,
							expanded: false,
							textColor: '#8c8c8c',
							accentColor: '#afafaf',
							chevronColor: '#707070',
							showChevron: true,
						},
					}),
					makeNode('lb-row-criticals', 'moduleRow', 'Criticals Row', { x: 289, y: 222, width: 276, height: 32 }, {}, {
						moduleRowProps: {
							label: 'Criticals',
							enabled: false,
							expanded: false,
							textColor: '#8c8c8c',
							accentColor: '#727272',
							chevronColor: '#707070',
							showChevron: true,
						},
					}),
					makeNode('lb-row-autoclicker', 'moduleRow', 'AutoClicker Row', { x: 289, y: 256, width: 276, height: 32 }, {}, {
						moduleRowProps: {
							label: 'AutoClicker',
							enabled: false,
							expanded: true,
							textColor: '#8c8c8c',
							accentColor: '#727272',
							chevronColor: '#707070',
							showChevron: true,
						},
					}),
					makeNode('lb-color', 'colorSwatch', 'Theme Color Setting', { x: 289, y: 298, width: 276, height: 24 }, {}, {
						colorSwatchProps: {
							label: 'Theme Color',
							color: '#727272',
							valueText: '#727272',
							textColor: '#d4d4d4',
							valueColor: '#8c8c8c',
							showValue: true,
						},
					}),
					label('lb-footer', 'Panel Footer', { x: 289, y: 338, width: 276, height: 12 }, '§8Right-click a module for settings', {
						fontSize: 9, textColor: '#707070',
					}),
				]
			),
		],
	},
	{
		id: 'render-primitives',
		name: 'Render Primitives',
		category: 'Component',
		description:
			'Circle, ring, triangle, diagonal line, range progress, glass and a concave corner.',
		nodes: [
			makeNode(
				'prim-glass',
				'glass',
				'Glass Showcase',
				{ x: 207, y: 95, width: 440, height: 300 },
				{
					fillType: 'none',
					fillColor: '#00000000',
					radius: [16, 16, 16, 16],
				},
				{
					glassProps: {
						blurRadius: 18,
						tintColor: '#ffffff1a',
						borderColor: '#ffffff33',
						strokeWidth: 1,
					},
				},
				[
					label('prim-title', 'Showcase Title', { x: 227, y: 107, width: 260, height: 12 }, 'RENDER PRIMITIVES', {
						fontSize: 9, fontWeight: 'bold', textColor: '#a2a2a2',
					}),
					makeNode('prim-circle', 'circle', 'Gradient Circle', { x: 240, y: 125, width: 96, height: 96 }, {
						fillType: 'gradient',
						fillColor: '#727272',
						gradient: { type: 'linear', startColor: '#727272', endColor: '#afafaf', angle: 90 },
						radius: [0, 0, 0, 0],
						shadow: { enabled: true, color: '#72727266', blur: 16, spread: 0, offsetX: 0, offsetY: 0 },
					}),
					makeNode('prim-ring', 'circle', 'Ring', { x: 360, y: 141, width: 64, height: 64 }, {
						fillType: 'none',
						fillColor: '#00000000',
						radius: [0, 0, 0, 0],
						border: { enabled: true, width: 3, color: '#727272' },
					}),
					makeNode('prim-triangle', 'triangle', 'Triangle', { x: 455, y: 125, width: 64, height: 64 }, {
						fillType: 'solid',
						fillColor: '#afafaf',
						border: { enabled: true, width: 2, color: '#e3e3e3' },
					}, {
						triangleProps: { ax: 50, ay: 0, bx: 100, by: 100, cx: 0, cy: 100 },
					}),
					makeNode('prim-concave', 'concaveCorner', 'Concave Corner', { x: 580, y: 129, width: 22, height: 22 }, {}, {
						concaveCornerProps: { corner: 'topLeft', color: '#727272' },
					}),
					label('prim-circle-label', 'Circle Label', { x: 240, y: 227, width: 96, height: 10 }, 'CIRCLE', {
						fontSize: 8, fontWeight: 'bold', textColor: '#727272',
					}),
					label('prim-ring-label', 'Ring Label', { x: 360, y: 211, width: 64, height: 10 }, 'RING', {
						fontSize: 8, fontWeight: 'bold', textColor: '#727272',
					}),
					label('prim-triangle-label', 'Triangle Label', { x: 455, y: 195, width: 64, height: 10 }, 'TRIANGLE', {
						fontSize: 8, fontWeight: 'bold', textColor: '#727272',
					}),
					makeNode('prim-line', 'line', 'Diagonal Line', { x: 240, y: 250, width: 320, height: 60 }, {}, {
						lineProps: {
							startX: 0,
							startY: 100,
							endX: 100,
							endY: 0,
							thickness: 3,
							color: '#939393',
						},
					}),
					label('prim-line-label', 'Line Label', { x: 240, y: 316, width: 100, height: 10 }, 'LINE', {
						fontSize: 8, fontWeight: 'bold', textColor: '#727272',
					}),
					label('prim-range-label', 'Range Label', { x: 240, y: 332, width: 180, height: 10 }, 'RANGE PROGRESS', {
						fontSize: 8, fontWeight: 'bold', textColor: '#727272',
					}),
					makeNode('prim-range', 'rangeProgress', 'Range Progress', { x: 240, y: 346, width: 320, height: 10 }, {
						fillType: 'solid',
						fillColor: '#272727',
						radius: [5, 5, 5, 5],
					}, {
						rangeProgressProps: { start: 20, end: 75, barColor: '#727272' },
					}),
				]
			),
		],
	},
];
