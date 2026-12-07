import { describe, it, expect, beforeEach } from 'bun:test';
import { editor } from '../src/lib/stores/editor.svelte';
import { createNode } from '../src/lib/utils/nodeFactory';
import { normalizeSingleNode } from '../src/lib/utils/nodes';

describe('Photoshop-style additions', () => {
	beforeEach(() => {
		editor.nodes = [];
		editor.clearSelection();
		editor.persistentGuides = { x: [], y: [] };
	});

	it('flips a subtree within its own bounds and swaps text alignment', () => {
		const parent = editor.addNodeAt('frame', { x: 100, y: 100, width: 200, height: 100 });
		const child = editor.addNodeAt('rect', { x: 120, y: 120, width: 40, height: 20 });
		editor.reparentNode(child.id, parent.id, 0);
		const text = editor.addNodeAt('text', { x: 240, y: 120, width: 40, height: 20 });
		editor.reparentNode(text.id, parent.id, 1);
		editor.findNode(text.id)!.textProps!.textAlign = 'left';

		editor.setSelection([parent.id]);
		editor.flipSelection('horizontal');

		expect(editor.findNode(child.id)!.transform.x).toBe(140);
		expect(editor.findNode(text.id)!.textProps!.textAlign).toBe('right');
	});

	it('mirrors rotation and primitive geometry when flipping', () => {
		editor.nodes = [];
		editor.clearSelection();
		const node = editor.addNodeAt('rect', { x: 100, y: 100, width: 200, height: 100 });
		const text = editor.addNodeAt('text', { x: 350, y: 100, width: 100, height: 40 });
		editor.updateNode(node.id, (target) => {
			target.transform.rotation = 30;
			target.lineProps = { startX: 20, startY: 10, endX: 80, endY: 90, thickness: 2, color: '#fff' };
			target.triangleProps = { ax: 10, ay: 20, bx: 80, by: 30, cx: 50, cy: 90 };
			target.concaveCornerProps = { corner: 'topLeft', color: '#fff' };
		});
		editor.updateNode(text.id, (target) => {
			if (target.textProps) target.textProps.verticalAlign = 'top';
		});

		editor.setSelection([node.id, text.id]);
		editor.flipSelection('horizontal');
		const flipped = editor.findNode(node.id)!;
		expect(flipped.transform.rotation).toBe(330);
		expect(flipped.lineProps!.startX).toBe(80);
		expect(flipped.lineProps!.endX).toBe(20);
		expect(flipped.triangleProps!.ax).toBe(90);
		expect(flipped.concaveCornerProps!.corner).toBe('topRight');

		editor.flipSelection('vertical');
		const flippedAgain = editor.findNode(node.id)!;
		expect(flippedAgain.transform.rotation).toBe(30);
		expect(flippedAgain.lineProps!.startY).toBe(90);
		expect(flippedAgain.triangleProps!.ay).toBe(80);
		expect(flippedAgain.concaveCornerProps!.corner).toBe('bottomRight');
		expect(editor.findNode(text.id)!.textProps!.verticalAlign).toBe('bottom');
	});

	it('adds, toggles and clears persistent ruler guides', () => {
		editor.addGuide('x', 100);
		editor.addGuide('y', 200);
		expect(editor.persistentGuides).toEqual({ x: [100], y: [200] });

		editor.toggleGuide('x', 102);
		expect(editor.persistentGuides.x).toEqual([]);
		editor.clearPersistentGuides();
		expect(editor.persistentGuides).toEqual({ x: [], y: [] });
	});

	it('copies and pastes style without changing text content', () => {
		const source = editor.addNodeSmart('text');
		editor.findNode(source.id)!.style.fillColor = '#ff0000ff';
		editor.findNode(source.id)!.textProps!.fontSize = 24;
		editor.selectNode(source.id);
		editor.copyStyle();

		const target = editor.addNodeSmart('text');
		editor.findNode(target.id)!.textProps!.content = 'Keep me';
		editor.selectNode(target.id);
		editor.pasteStyle();

		expect(editor.findNode(target.id)!.style.fillColor).toBe('#ff0000ff');
		expect(editor.findNode(target.id)!.textProps!.fontSize).toBe(24);
		expect(editor.findNode(target.id)!.textProps!.content).toBe('Keep me');
	});

	it('normalizes and clamps new typography and blend properties', () => {
		const raw = createNode('text');
		raw.textProps!.lineHeight = 99;
		raw.textProps!.letterSpacing = -500;
		raw.textProps!.verticalAlign = 'top';
		raw.style.blendMode = 'multiply';
		raw.style.mask = { enabled: true, shape: 'ellipse', inset: 12, feather: 5 };
		const node = normalizeSingleNode(raw)!;

		expect(node.textProps!.lineHeight).toBe(3);
		expect(node.textProps!.letterSpacing).toBe(-20);
		expect(node.textProps!.verticalAlign).toBe('top');
		expect(node.style.blendMode).toBe('multiply');
		expect(node.style.mask).toMatchObject({ enabled: true, shape: 'ellipse', inset: 12, feather: 5 });
	});

	it('keeps multiple document tabs and switches between them', () => {
		editor.nodes = [];
		editor.documents = [];
		editor.initDocuments();
		editor.documentName = 'First';
		editor.addNodeSmart('rect');
		editor.newDocumentTab();
		expect(editor.documents).toHaveLength(2);
		expect(editor.nodes).toHaveLength(0);

		editor.documentName = 'Second';
		editor.addNodeSmart('circle');
		editor.switchDocument(0);
		expect(editor.documentName).toBe('First');
		expect(editor.nodes.length).toBeGreaterThan(0);

		editor.closeDocument(0);
		expect(editor.documents).toHaveLength(1);
	});

	it('creates and restores a named snapshot', () => {
		editor.nodes = [];
		editor.snapshots = [];
		editor.addNodeSmart('rect');
		editor.createSnapshot('Before');
		editor.clearNodes();
		expect(editor.nodes).toHaveLength(0);

		const error = editor.restoreSnapshot(0);
		expect(error).toBeNull();
		expect(editor.nodes.length).toBeGreaterThan(0);
	});

	it('selects nodes inside a lasso and by matching color', () => {
		editor.nodes = [];
		const a = editor.addNodeAt('rect', { x: 0, y: 0, width: 20, height: 20 });
		const b = editor.addNodeAt('rect', { x: 200, y: 0, width: 20, height: 20 });
		editor.findNode(a.id)!.style.fillColor = '#ff0000ff';
		editor.findNode(b.id)!.style.fillColor = '#ff0000ff';

		editor.selectInPolygon([
			{ x: -10, y: -10 }, { x: 40, y: -10 }, { x: 40, y: 40 }, { x: -10, y: 40 },
		]);
		expect(editor.selectedIds).toEqual([a.id]);

		editor.selectSameColor(b.id);
		expect(editor.selectedIds).toContain(b.id);
		expect(editor.selectedIds).toContain(a.id);
	});

	it('resets rotation on selected layers', () => {
		const node = editor.addNodeSmart('rect');
		editor.findNode(node.id)!.transform.rotation = 45;
		editor.selectNode(node.id);
		editor.resetTransform();
		expect(editor.findNode(node.id)!.transform.rotation).toBe(0);
	});
});
