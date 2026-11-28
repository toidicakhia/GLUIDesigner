import { describe, it, expect, beforeEach, afterEach } from 'bun:test';
import { editor } from '../src/lib/stores/editor.svelte';

describe('Bug fixes: persistence, transforms and selection', () => {
	beforeEach(() => {
		editor.nodes = [];
		editor.clearSelection();
		editor.persistentGuides = { x: [], y: [] };
		editor.documents = [];
		editor.activeDocumentIndex = 0;
		editor.initDocuments();
	});

	afterEach(() => {
		// Other test files share this singleton; leave a single active tab.
		editor.nodes = [];
		editor.clearSelection();
		editor.persistentGuides = { x: [], y: [] };
		editor.documents = [];
		editor.activeDocumentIndex = 0;
		editor.initDocuments();
	});

	it('keeps guides in export/import and history', () => {
		editor.addGuide('x', 100);
		editor.addGuide('y', 50);
		const document = editor.exportDocument();
		editor.nodes = [];
		editor.persistentGuides = { x: [], y: [] };
		expect(editor.loadDocument(document)).toBeNull();
		expect(editor.persistentGuides).toEqual({ x: [100], y: [50] });

		editor.addGuide('x', 200);
		editor.undo();
		expect(editor.persistentGuides).toEqual({ x: [100], y: [50] });
	});

	it('undoes a visibility toggle on a locked layer', () => {
		const node = editor.addNodeAt('rect', { x: 0, y: 0, width: 10, height: 10 });
		editor.setNodeLocked(node.id, true);
		editor.updateNode(node.id, (target) => {
			target.visible = false;
		});
		expect(editor.findNode(node.id)?.visible).toBe(false);
		editor.undo();
		expect(editor.findNode(node.id)?.visible).toBe(true);
	});

	it('groups mixed-parent selections without moving them', () => {
		const left = editor.addNodeAt('panel', { x: 0, y: 0, width: 100, height: 100 });
		const right = editor.addNodeAt('panel', { x: 300, y: 0, width: 100, height: 100 });
		const a = editor.addNodeAt('rect', { x: 10, y: 10, width: 20, height: 20 });
		const b = editor.addNodeAt('rect', { x: 310, y: 10, width: 20, height: 20 });
		editor.reparentNode(a.id, left.id, 0);
		editor.reparentNode(b.id, right.id, 0);
		const beforeA = editor.worldCenterOf(a.id)!;
		const beforeB = editor.worldCenterOf(b.id)!;

		editor.setSelection([a.id, b.id]);
		editor.groupSelected();

		const afterA = editor.worldCenterOf(a.id)!;
		const afterB = editor.worldCenterOf(b.id)!;
		expect(afterA.x).toBeCloseTo(beforeA.x);
		expect(afterA.y).toBeCloseTo(beforeA.y);
		expect(afterB.x).toBeCloseTo(beforeB.x);
		expect(afterB.y).toBeCloseTo(beforeB.y);
	});

	it('marquee selects nested layers and respects rotated hitboxes', () => {
		const panel = editor.addNodeAt('panel', { x: 0, y: 0, width: 200, height: 200 });
		const child = editor.addNodeAt(
			'rect',
			{ x: 20, y: 20, width: 40, height: 40 },
			panel.id
		);
		editor.selectInRect({ x: 10, y: 10, width: 100, height: 100 });
		expect(editor.selectedIds).toContain(panel.id);
		expect(editor.selectedIds).toContain(child.id);

		const rotated = editor.addNodeAt('rect', { x: 100, y: 100, width: 100, height: 100 });
		editor.findNode(rotated.id)!.transform.rotation = 45;
		// Inside the AABB but outside the rotated diamond.
		editor.selectInRect({ x: 80, y: 80, width: 5, height: 5 });
		expect(editor.selectedIds).not.toContain(rotated.id);
		editor.selectInRect({ x: 140, y: 140, width: 20, height: 20 });
		expect(editor.selectedIds).toContain(rotated.id);
	});

	it('inserts into the nearest unlocked ancestor instead of the root', () => {
		const outer = editor.addNodeAt('panel', { x: 0, y: 0, width: 200, height: 200 });
		const inner = editor.addNodeAt(
			'panel',
			{ x: 10, y: 10, width: 100, height: 100 },
			outer.id
		);
		editor.setNodeLocked(inner.id, true);
		const added = editor.addNodeAt(
			'rect',
			{ x: 20, y: 20, width: 20, height: 20 },
			inner.id
		);
		expect(editor.findParent(added.id)?.parent?.id).toBe(outer.id);
	});

	it('moves locked descendants with a resized parent but keeps their size', () => {
		const panel = editor.addNodeAt('panel', { x: 0, y: 0, width: 100, height: 100 });
		const child = editor.addNodeAt(
			'rect',
			{ x: 10, y: 10, width: 20, height: 20 },
			panel.id
		);
		editor.setNodeLocked(child.id, true);
		editor.selectNode(panel.id);
		editor.scaleSelectionTo(
			{ x: 0, y: 0, width: 100, height: 100 },
			{ x: 0, y: 0, width: 200, height: 200 }
		);
		const updated = editor.findNode(child.id)!;
		expect(updated.transform.x).toBe(20);
		expect(updated.transform.y).toBe(20);
		expect(updated.transform.width).toBe(20);
		expect(updated.transform.height).toBe(20);
	});

	it('composes ancestor rotations in render order', () => {
		const outer = editor.addNodeAt('frame', { x: 0, y: 0, width: 100, height: 100 });
		const inner = editor.addNodeAt(
			'frame',
			{ x: 0, y: 0, width: 50, height: 50 },
			outer.id
		);
		const leaf = editor.addNodeAt('rect', { x: 0, y: 0, width: 10, height: 10 }, inner.id);
		editor.findNode(outer.id)!.transform.rotation = 90;
		editor.findNode(inner.id)!.transform.rotation = 90;
		expect(editor.worldPointOf(leaf.id, 0, 0)).toEqual({ x: 100, y: 50 });
	});

	it('keeps undo after a new tab but clears history when switching tabs', () => {
		const node = editor.addNodeAt('rect', { x: 0, y: 0, width: 20, height: 20 });
		editor.newDocumentTab();
		expect(editor.nodes.length).toBe(0);
		// The New dialog promises the previous document can be undone.
		expect(editor.canUndo).toBe(true);
		editor.undo();
		expect(editor.findNode(node.id)).not.toBeNull();

		editor.switchDocument(0);
		expect(editor.findNode(node.id)).not.toBeNull();
		expect(editor.canUndo).toBe(false);
	});

	it('serializes guides and the tab strip in the session snapshot', () => {
		editor.newDocumentTab();
		editor.addGuide('x', 42);
		const snapshot = editor.sessionSnapshot;
		expect(snapshot.persistentGuides).toEqual({ x: [42], y: [] });
		expect(snapshot.documents?.length).toBe(editor.documents.length);
		expect(snapshot.activeDocumentIndex).toBe(editor.activeDocumentIndex);
	});
});
