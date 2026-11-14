import { describe, it, expect, beforeEach } from 'bun:test';
import { PRESET_TEMPLATES } from '../src/lib/templates/presets';
import { editor } from '../src/lib/stores/editor.svelte';
import type { UINode } from '../src/lib/types/schema';

describe('Template Presets (presets.ts)', () => {
	beforeEach(() => {
		editor.nodes = [];
		editor.selectedId = null;
		editor.selectedIds = [];
	});

	it('defines all 10 standard templates with required metadata', () => {
		expect(PRESET_TEMPLATES.length).toBe(10);

		const expectedIds = [
			'modern-watermark',
			'target-hud',
			'clickgui-panel',
			'figma-control-kit',
			'notification-toast',
			'scoreboard-hud',
			'keystroke-hud',
			'clickgui-settings',
			'liquidbounce-clickgui',
			'render-primitives',
		];

		const templateIds = PRESET_TEMPLATES.map((t) => t.id);
		for (const id of expectedIds) {
			expect(templateIds).toContain(id);
		}

		for (const template of PRESET_TEMPLATES) {
			expect(template.id).toBeTruthy();
			expect(template.name).toBeTruthy();
			expect(['HUD', 'ClickGUI', 'Notification', 'Component']).toContain(template.category);
			expect(template.description).toBeTruthy();
			expect(Array.isArray(template.nodes)).toBe(true);
			expect(template.nodes.length).toBeGreaterThan(0);
		}
	});

	it('validates structural integrity of every node in each template', () => {
		function validateNode(node: UINode) {
			expect(node.id).toBeTruthy();
			expect(node.name).toBeTruthy();
			expect(node.type).toBeTruthy();
			expect(node.transform).toBeDefined();
			expect(typeof node.transform.x).toBe('number');
			expect(typeof node.transform.y).toBe('number');
			expect(typeof node.transform.width).toBe('number');
			expect(typeof node.transform.height).toBe('number');
			expect(node.transform.width).toBeGreaterThanOrEqual(0);
			expect(node.transform.height).toBeGreaterThanOrEqual(0);
			expect(node.style).toBeDefined();
			expect(node.style.fillColor).toBeDefined();

			if (node.children && node.children.length > 0) {
				for (const child of node.children) {
					validateNode(child);
				}
			}
		}

		for (const template of PRESET_TEMPLATES) {
			for (const node of template.nodes) {
				validateNode(node);
			}
		}
	});

	it('editor.addTemplate adds template nodes and remaps IDs', () => {
		editor.addTemplate('target-hud');

		expect(editor.nodes.length).toBeGreaterThan(0);
		expect(editor.selectedId).toBeTruthy();
		expect(editor.selectedIds.length).toBeGreaterThan(0);

		const root = editor.nodes[0];
		expect(root.name).toBe('TargetHUD Panel');

		// Adding the same template again should generate distinct unique IDs
		const firstRootId = root.id;
		editor.addTemplate('target-hud');
		expect(editor.nodes.length).toBe(2);
		expect(editor.nodes[1].id).not.toBe(firstRootId);
	});

	it('editor.resetCanvas clears all nodes and resets selection', () => {
		editor.addTemplate('modern-watermark');
		expect(editor.nodes.length).toBeGreaterThan(0);
		expect(editor.selectedId).not.toBeNull();

		editor.resetCanvas();
		expect(editor.nodes.length).toBe(0);
		expect(editor.selectedId).toBeNull();
		expect(editor.selectedIds.length).toBe(0);
	});
});
