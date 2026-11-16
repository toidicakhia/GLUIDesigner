import { describe, it, expect } from 'bun:test';
import { createNode, createNodeId } from '../src/lib/utils/nodeFactory';
import {
	isHexColor,
	normalizeColor,
	normalizeDocument,
	normalizeNode,
	sanitizeBackground,
	isRecord,
} from '../src/lib/utils/nodes';
import { fitImageRect } from '../src/lib/utils/imageFit';
import { parseTabLabels, layoutTabs, MAX_TABS } from '../src/lib/utils/tabs';
import { NODE_TYPES, type NodeType, type UINode } from '../src/lib/types/schema';

describe('Node Factory (nodeFactory.ts)', () => {
	it('generates unique node IDs with prefix', () => {
		const id1 = createNodeId('node');
		const id2 = createNodeId('custom');
		expect(id1.startsWith('node-')).toBe(true);
		expect(id2.startsWith('custom-')).toBe(true);
		expect(id1).not.toBe(id2);
	});

	it('creates fully populated defaults for all 30 node types', () => {
		for (const type of NODE_TYPES) {
			const node = createNode(type);
			expect(node.id).toBeDefined();
			expect(node.type).toBe(type);
			expect(node.name.length).toBeGreaterThan(0);
			expect(node.visible).toBe(true);
			expect(node.locked).toBe(false);
			expect(node.transform).toBeDefined();
			expect(node.transform.width).toBeGreaterThan(0);
			expect(node.transform.height).toBeGreaterThan(0);
			expect(node.style).toBeDefined();
			expect(Array.isArray(node.style.radius)).toBe(true);
			expect(node.style.radius.length).toBe(4);
			expect(node.anchors).toEqual({ horizontal: 'left', vertical: 'top' });
			expect(Array.isArray(node.children)).toBe(true);

			// Component-specific props validation
			switch (type) {
				case 'text':
					expect(node.textProps).toBeDefined();
					expect(node.textProps?.content).toBeDefined();
					expect(node.textProps?.fontSize).toBeGreaterThan(0);
					break;
				case 'button':
					// Button is a composite node with a child text node
					expect(node.children.length).toBe(1);
					expect(node.children[0].type).toBe('text');
					expect(node.children[0].textProps?.content).toBe('Click Me');
					break;
				case 'switch':
					expect(node.switchProps).toBeDefined();
					expect(typeof node.switchProps?.checked).toBe('boolean');
					break;
				case 'checkbox':
					expect(node.checkboxProps).toBeDefined();
					expect(typeof node.checkboxProps?.checked).toBe('boolean');
					break;
				case 'slider':
					expect(node.sliderProps).toBeDefined();
					expect(node.sliderProps?.min).toBeLessThanOrEqual(node.sliderProps?.max ?? 0);
					break;
				case 'input':
					expect(node.inputProps).toBeDefined();
					expect(node.inputProps?.placeholder).toBeDefined();
					break;
				case 'tabs':
					expect(node.tabsProps).toBeDefined();
					expect(node.tabsProps?.items.length).toBeGreaterThan(0);
					break;
				case 'image':
					expect(node.imageProps).toBeDefined();
					break;
				case 'line':
					expect(node.lineProps).toBeDefined();
					expect(node.lineProps?.thickness).toBeGreaterThan(0);
					break;
				case 'circle':
					expect(node.transform.width).toBe(node.transform.height);
					break;
				case 'glass':
					expect(node.glassProps).toBeDefined();
					expect(node.glassProps?.blurRadius).toBeGreaterThanOrEqual(0);
					break;
			}
		}

		// Sharp rectangle vs rounded rectangle defaults
		const rect = createNode('rect');
		expect(rect.name).toBe('Rectangle');
		expect(rect.style.radius).toEqual([0, 0, 0, 0]);

		const roundedRect = createNode('roundedRect');
		expect(roundedRect.name).toBe('Rounded Rect');
		expect(roundedRect.style.radius).toEqual([6, 6, 6, 6]);
	});
});

describe('Node Utilities & Normalization (nodes.ts)', () => {
	it('checks hex color format and transparency', () => {
		expect(isHexColor('#fff')).toBe(true);
		expect(isHexColor('#123456')).toBe(true);
		expect(isHexColor('#12345678')).toBe(true);
		expect(isHexColor('transparent')).toBe(true);
		expect(isHexColor('red')).toBe(false);
		expect(isHexColor('#12')).toBe(false);
		expect(isHexColor('#12345')).toBe(false);
	});

	it('normalizes 3-digit and 6-digit hex colors', () => {
		expect(normalizeColor('#fff', '#000000')).toBe('#ffffff');
		expect(normalizeColor('#abc', '#000000')).toBe('#aabbcc');
		expect(normalizeColor('#1a2b3c', '#000000')).toBe('#1a2b3c');
		expect(normalizeColor('transparent', '#000000')).toBe('transparent');
		expect(normalizeColor('invalid', '#123456')).toBe('#123456');
		expect(normalizeColor(123, '#123456')).toBe('#123456');
	});

	it('detects objects with isRecord', () => {
		expect(isRecord({})).toBe(true);
		expect(isRecord({ a: 1 })).toBe(true);
		expect(isRecord([])).toBe(false);
		expect(isRecord(null)).toBe(false);
		expect(isRecord('string')).toBe(false);
		expect(isRecord(42)).toBe(false);
	});

	it('normalizes raw node data and clamps invalid values', () => {
		const ctx = { ids: new Set<string>(), count: 0 };
		const raw = {
			id: 'test-node-1',
			type: 'text',
			name: '  Trimmed Name  ',
			transform: { x: -200, y: 100, width: -50, height: 0, rotation: 450 },
			style: {
				fillColor: '#f00',
				radius: [10, -5, 20, 'invalid'],
				opacity: 2.5,
			},
			textProps: {
				content: 'Test Label',
			},
			children: [],
		};

		const normalized = normalizeNode(raw, ctx)!;
		expect(normalized).not.toBeNull();
		expect(normalized.id).toBe('test-node-1');
		expect(normalized.name).toBe('Trimmed Name');
		expect(normalized.transform.x).toBe(-200);
		expect(normalized.transform.width).toBe(1); // Clamped min 1
		expect(normalized.transform.height).toBe(1); // Clamped min 1
		expect(normalized.transform.rotation).toBe(90); // 450 % 360 = 90
		expect(normalized.style.fillColor).toBe('#ff0000');
		expect(normalized.style.radius[0]).toBe(10);
		expect(normalized.style.radius[1]).toBe(0); // Clamped min 0
		expect(normalized.style.radius[2]).toBe(20);
		expect(normalized.style.opacity).toBe(1); // Clamped max 1
	});

	it('generates fresh IDs on collision in normalization', () => {
		const ctx = { ids: new Set<string>(['existing-id']), count: 1 };
		const raw = { id: 'existing-id', type: 'panel' };
		const normalized = normalizeNode(raw, ctx)!;
		expect(normalized.id).not.toBe('existing-id');
		expect(ctx.ids.has(normalized.id)).toBe(true);
	});

	it('sanitizes layer blur values', () => {
		const ctx = { ids: new Set<string>(), count: 0 };
		const normalized = normalizeNode(
			{
				type: 'panel',
				style: {
					blur: { enabled: true, radius: 999 },
				},
			},
			ctx
		)!;
		expect(normalized.style.blur).toEqual({ enabled: true, radius: 200 });

		const invalid = normalizeNode(
			{ type: 'panel', style: { blur: { enabled: false, radius: 'wide' } } },
			{ ids: new Set<string>(), count: 0 }
		)!;
		expect(invalid.style.blur).toEqual({ enabled: false, radius: 8 });
	});

	it('sanitizes document background fills', () => {
		expect(sanitizeBackground(undefined)).toEqual({
			fillType: 'none',
			fillColor: '#00000000',
		});

		const gradient = sanitizeBackground({
			fillType: 'gradient',
			fillColor: '#fff',
			gradient: {
				type: 'radial',
				startColor: '#f00',
				endColor: '#00f',
				angle: 720,
			},
		});
		expect(gradient.fillType).toBe('gradient');
		expect(gradient.fillColor).toBe('#ffffff');
		expect(gradient.gradient).toEqual({
			type: 'radial',
			startColor: '#ff0000',
			endColor: '#0000ff',
			angle: 360,
		});

		const solid = sanitizeBackground({ fillType: 'solid', fillColor: 'not-a-color' });
		expect(solid).toEqual({ fillType: 'solid', fillColor: '#00000000' });
	});

	it('normalizes a document background alongside its nodes', () => {
		const result = normalizeDocument({
			resolution: { width: 854, height: 480 },
			guiScale: 2,
			background: { fillType: 'solid', fillColor: '#123456' },
			nodes: [],
		});
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.document.background).toEqual({
			fillType: 'solid',
			fillColor: '#123456',
		});
	});
});

describe('Image Fitting (imageFit.ts)', () => {
	const bounds = { x: 10, y: 20, width: 200, height: 100 };

	it('stretch returns exact bounds', () => {
		const res = fitImageRect(bounds, 400, 300, 'stretch');
		expect(res).toEqual(bounds);
	});

	it('contain scales down to fit within bounds preserving aspect ratio', () => {
		// 400x200 (2:1 aspect ratio) inside 200x100 (2:1) -> fits exactly 200x100
		const res1 = fitImageRect(bounds, 400, 200, 'contain');
		expect(res1.width).toBe(200);
		expect(res1.height).toBe(100);
		expect(res1.x).toBe(10);
		expect(res1.y).toBe(20);

		// Square image 200x200 inside 200x100 -> height is constraint (100x100), centered horizontally
		const res2 = fitImageRect(bounds, 200, 200, 'contain');
		expect(res2.width).toBe(100);
		expect(res2.height).toBe(100);
		expect(res2.x).toBe(10 + (200 - 100) / 2); // 60
		expect(res2.y).toBe(20);
	});

	it('cover scales up to completely cover bounds preserving aspect ratio', () => {
		// Square image 200x200 inside 200x100 -> width is constraint (200x200), centered vertically
		const res = fitImageRect(bounds, 200, 200, 'cover');
		expect(res.width).toBe(200);
		expect(res.height).toBe(200);
		expect(res.x).toBe(10);
		expect(res.y).toBe(20 + (100 - 200) / 2); // -30
	});

	it('handles zero or negative bounds safely', () => {
		const zeroBounds = { x: 0, y: 0, width: 0, height: 50 };
		const res = fitImageRect(zeroBounds, 100, 100, 'contain');
		expect(res.width).toBe(0);
		expect(res.height).toBe(0);
	});
});

describe('Tab Layout Calculations (tabs.ts)', () => {
	it('parses tab items string with pipes and newlines', () => {
		expect(parseTabLabels('Combat | Movement | Render')).toEqual(['Combat', 'Movement', 'Render']);
		expect(parseTabLabels('Tab 1\nTab 2\nTab 3')).toEqual(['Tab 1', 'Tab 2', 'Tab 3']);
		expect(parseTabLabels('   A   |   B   |   ')).toEqual(['A', 'B']);
	});

	it('limits parsed tabs to MAX_TABS', () => {
		const many = Array.from({ length: 20 }, (_, i) => `Tab${i}`).join('|');
		const parsed = parseTabLabels(many);
		expect(parsed.length).toBe(MAX_TABS);
	});

	it('computes proportional pill tab widths and positions', () => {
		const layout = layoutTabs(300, 30, ['Short', 'A Much Longer Tab Label'])!;
		expect(layout).not.toBeNull();
		expect(layout.items.length).toBe(2);
		expect(layout.padding).toBeGreaterThan(0);
		expect(layout.gap).toBeGreaterThan(0);
		expect(layout.itemHeight).toBeGreaterThan(0);

		// Longer tab should have greater width than shorter tab
		expect(layout.items[1].width).toBeGreaterThan(layout.items[0].width);

		// Total width occupied should fit within bounds
		const lastItem = layout.items[1];
		expect(lastItem.x + lastItem.width + layout.padding).toBeLessThanOrEqual(300.01);
	});

	it('returns null for empty labels or non-positive dimensions', () => {
		expect(layoutTabs(300, 30, [])).toBeNull();
		expect(layoutTabs(0, 30, ['A'])).toBeNull();
		expect(layoutTabs(300, -5, ['A'])).toBeNull();
	});
});
