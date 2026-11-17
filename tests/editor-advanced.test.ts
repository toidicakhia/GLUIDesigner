import { describe, it, expect, beforeEach } from 'bun:test';
import { editor } from '../src/lib/stores/editor.svelte';
import { theme } from '../src/lib/stores/theme.svelte';
import { createNode } from '../src/lib/utils/nodeFactory';
import { createAnimation } from '../src/lib/utils/animation';
import { RESOLUTION_PRESETS } from '../src/lib/types/schema';

describe('Editor Store Advanced Hierarchy, Manipulation & Anchoring', () => {
	beforeEach(() => {
		editor.nodes = [];
		editor.clearSelection();
		editor.exitPreview();
	});

	describe('Smart Node Placement & Containers', () => {
		it('addNodeSmart creates root node when no container is selected', () => {
			const node = editor.addNodeSmart('button');
			expect(editor.nodes.length).toBe(1);
			expect(editor.nodes[0].id).toBe(node.id);
		});

		it('addNodeSmart nests inside currently selected panel or frame', () => {
			const panel = editor.addNodeSmart('panel');
			editor.selectNode(panel.id);

			const btn = editor.addNodeSmart('button');
			const updatedPanel = editor.findNode(panel.id);
			expect(updatedPanel?.children.length).toBe(1);
			expect(updatedPanel?.children[0].id).toBe(btn.id);
		});

		it('addNodeAt creates node with explicit bounds and positions correctly', () => {
			const node = editor.addNodeAt('rect', { x: 120, y: 80, width: 250, height: 140 });

			expect(node.transform.x).toBe(120);
			expect(node.transform.y).toBe(80);
			expect(node.transform.width).toBe(250);
			expect(node.transform.height).toBe(140);
			expect(editor.selectedId).toBe(node.id);
		});

		it('findContainerAt discovers deepest container enclosing the coordinates', () => {
			const outerPanel = editor.addNodeAt('panel', { x: 50, y: 50, width: 300, height: 200 });
			const innerFrame = editor.addNodeAt('frame', { x: 100, y: 100, width: 150, height: 100 }, outerPanel.id);

			// Point outside both
			expect(editor.findContainerAt(10, 10)).toBeNull();

			// Point inside outer panel only
			const hitOuter = editor.findContainerAt(60, 60);
			expect(hitOuter?.id).toBe(outerPanel.id);

			// Point inside inner frame
			const hitInner = editor.findContainerAt(120, 120);
			expect(hitInner?.id).toBe(innerFrame.id);
		});
	});

	describe('Marquee Selection & Bounds', () => {
		it('selectInRect selects intersecting nodes and supports additive mode', () => {
			const node1 = editor.addNodeAt('rect', { x: 20, y: 20, width: 50, height: 50 });
			const node2 = editor.addNodeAt('rect', { x: 100, y: 20, width: 50, height: 50 });
			const node3 = editor.addNodeAt('rect', { x: 300, y: 300, width: 50, height: 50 });

			// Select rect enclosing node1 and node2
			editor.selectInRect({ x: 0, y: 0, width: 160, height: 80 });
			expect(editor.selectedIds).toContain(node1.id);
			expect(editor.selectedIds).toContain(node2.id);
			expect(editor.selectedIds).not.toContain(node3.id);

			// Additive selection with a rect enclosing node3
			editor.selectInRect({ x: 280, y: 280, width: 100, height: 100 }, true);
			expect(editor.selectedIds).toContain(node1.id);
			expect(editor.selectedIds).toContain(node2.id);
			expect(editor.selectedIds).toContain(node3.id);
		});

		it('selectionBounds calculates bounding box covering all selected nodes', () => {
			editor.addNodeAt('rect', { x: 50, y: 60, width: 100, height: 80 });
			editor.addNodeAt('rect', { x: 200, y: 150, width: 50, height: 50 });

			editor.selectAll();
			const bounds = editor.selectionBounds();
			expect(bounds).not.toBeNull();
			expect(bounds?.x).toBe(50);
			expect(bounds?.y).toBe(60);
			expect(bounds?.width).toBe(200); // 250 - 50 = 200
			expect(bounds?.height).toBe(140); // 200 - 60 = 140
		});
	});

	describe('Reparenting, Rotation, Opacity, Locking & Visibility', () => {
		it('reparentNode moves node between containers while preventing cycle nesting', () => {
			const panel1 = editor.addNode('panel');
			const panel2 = editor.addNode('panel');
			const btn = editor.addNode('button');

			// Move btn into panel1
			editor.reparentNode(btn.id, panel1.id, 0);
			let updatedP1 = editor.findNode(panel1.id);
			expect(updatedP1?.children.some((c) => c.id === btn.id)).toBe(true);

			// Move btn from panel1 to panel2
			editor.reparentNode(btn.id, panel2.id, 0);
			updatedP1 = editor.findNode(panel1.id);
			let updatedP2 = editor.findNode(panel2.id);
			expect(updatedP1?.children.some((c) => c.id === btn.id)).toBe(false);
			expect(updatedP2?.children.some((c) => c.id === btn.id)).toBe(true);

			// Moving parent into its child must be blocked
			editor.reparentNode(panel2.id, btn.id, 0);
			expect(editor.findNode(panel2.id)).not.toBeNull();
			expect(editor.findParent(panel2.id)?.parent).toBeNull();
		});

		it('preserves world position and rotation when reparenting into a rotated container', () => {
			editor.nodes = [];
			editor.clearSelection();
			const target = editor.addNode('panel');
			editor.findNode(target.id)!.transform.rotation = 90;
			editor.clearSelection();
			const rect = editor.addNodeAt('rect', { x: 200, y: 100, width: 100, height: 50 });

			const worldBefore = editor.worldCenterOf(rect.id)!;
			editor.reparentNode(rect.id, target.id, 0);

			const worldAfter = editor.worldCenterOf(rect.id)!;
			const moved = editor.findNode(rect.id)!;
			expect(worldAfter.x).toBeCloseTo(worldBefore.x);
			expect(worldAfter.y).toBeCloseTo(worldBefore.y);
			// The parent's 90deg is baked out of the stored rotation.
			expect((moved.transform.rotation ?? 0) + 90).toBeCloseTo(0);
		});

		it('rotateSelectedBy rotates selected nodes and clamps modulo 360', () => {
			const rect = editor.addNodeSmart('rect');
			editor.selectNode(rect.id);

			editor.rotateSelectedBy(90);
			expect(editor.findNode(rect.id)?.transform.rotation).toBe(90);

			editor.rotateSelectedBy(300);
			expect(editor.findNode(rect.id)?.transform.rotation).toBe(30);

			// Negative angle rotation should stay non-negative within [0, 360)
			editor.rotateSelectedBy(-90);
			expect(editor.findNode(rect.id)?.transform.rotation).toBe(300);
		});

		it('setSelectedOpacity adjusts and clamps opacity between 0 and 1 safely', () => {
			const rect = editor.addNodeSmart('rect');
			editor.selectNode(rect.id);

			editor.setSelectedOpacity(0.45);
			expect(editor.findNode(rect.id)?.style.opacity).toBe(0.45);

			editor.setSelectedOpacity(1.5);
			expect(editor.findNode(rect.id)?.style.opacity).toBe(1);

			editor.setSelectedOpacity(-0.5);
			expect(editor.findNode(rect.id)?.style.opacity).toBe(0);

			// NaN opacity should be safely handled without corrupting node style
			editor.setSelectedOpacity(NaN);
			expect(Number.isFinite(editor.findNode(rect.id)?.style.opacity)).toBe(true);
		});

		it('scaleSelectionTo scales every selected node into the new bounding box', () => {
			const a = editor.addNodeAt('rect', { x: 0, y: 0, width: 100, height: 100 });
			const b = editor.addNodeAt('rect', { x: 100, y: 100, width: 100, height: 100 });
			editor.selectAll();

			editor.scaleSelectionTo(
				{ x: 0, y: 0, width: 200, height: 200 },
				{ x: 0, y: 0, width: 400, height: 400 }
			);

			expect(editor.findNode(a.id)?.transform.width).toBe(200);
			expect(editor.findNode(a.id)?.transform.height).toBe(200);
			expect(editor.findNode(b.id)?.transform.x).toBe(200);
			expect(editor.findNode(b.id)?.transform.y).toBe(200);
			expect(editor.findNode(b.id)?.transform.width).toBe(200);
		});

		it('scaleSelectionTo keeps the relative layout of children', () => {
			const panel = editor.addNodeAt('panel', { x: 0, y: 0, width: 200, height: 200 });
			const child = editor.addNodeAt('button', { x: 50, y: 50, width: 100, height: 40 });
			editor.reparentNode(child.id, panel.id, 0);
			editor.selectNode(panel.id);

			editor.scaleSelectionTo(
				{ x: 0, y: 0, width: 200, height: 200 },
				{ x: 0, y: 0, width: 400, height: 400 }
			);

			const scaledPanel = editor.findNode(panel.id);
			const scaledChild = editor.findNode(child.id);
			expect(scaledPanel?.transform.width).toBe(400);
			expect(scaledChild?.transform.x).toBe(100);
			expect(scaledChild?.transform.y).toBe(100);
			expect(scaledChild?.transform.width).toBe(200);
		});

		it('moveNode and moveSelectedBy guard against NaN or non-finite inputs', () => {
			const rect = editor.addNodeSmart('rect');
			editor.selectNode(rect.id);
			const origX = rect.transform.x;
			const origY = rect.transform.y;

			editor.moveNode(rect.id, NaN, 100);
			expect(editor.findNode(rect.id)?.transform.x).toBe(origX);

			editor.moveSelectedBy(NaN, 50);
			expect(editor.findNode(rect.id)?.transform.x).toBe(origX);
			expect(editor.findNode(rect.id)?.transform.y).toBe(origY);
		});

		it('setAnimationTiming, seekAnimation and staggerAnimations guard against NaN inputs', () => {
			const rect = editor.addNodeSmart('rect');
			rect.animation = createAnimation();
			editor.selectNode(rect.id);
			editor.convertToKeyframes(rect.id);

			editor.setAnimationTiming(rect.id, NaN, NaN);
			expect(Number.isFinite(editor.findNode(rect.id)?.animation?.delay)).toBe(true);
			expect(Number.isFinite(editor.findNode(rect.id)?.animation?.duration)).toBe(true);

			editor.seekAnimation(NaN);
			expect(Number.isFinite(editor.playhead)).toBe(true);

			editor.staggerAnimations(NaN);
			expect(Number.isFinite(editor.findNode(rect.id)?.animation?.delay)).toBe(true);
		});

		it('toggleSelectionLock and toggleSelectionVisibility update selected nodes', () => {
			const rect = editor.addNodeSmart('rect');
			editor.selectNode(rect.id);

			expect(editor.findNode(rect.id)?.locked).toBe(false);
			editor.toggleSelectionLock();
			expect(editor.findNode(rect.id)?.locked).toBe(true);
			editor.toggleSelectionLock();
			expect(editor.findNode(rect.id)?.locked).toBe(false);

			expect(editor.findNode(rect.id)?.visible).toBe(true);
			editor.toggleSelectionVisibility();
			expect(editor.findNode(rect.id)?.visible).toBe(false);
			editor.toggleSelectionVisibility();
			expect(editor.findNode(rect.id)?.visible).toBe(true);
		});
	});

	describe('Anchors and Reflow upon Resolution / GUI scale change', () => {
		it('setAnchor positions node against container or screen edge', () => {
			const rect = editor.addNodeAt('rect', { x: 50, y: 50, width: 100, height: 40 });
			editor.setAnchor(rect.id, 'horizontal', 'right');

			const updated = editor.findNode(rect.id);
			expect(updated?.anchors.horizontal).toBe('right');
		});

		it('reflowAnchors repositions anchored nodes when screen size changes', () => {
			const rect = editor.addNodeAt('rect', { x: 50, y: 50, width: 100, height: 40 });
			editor.setAnchor(rect.id, 'horizontal', 'right');
			const initialX = editor.findNode(rect.id)!.transform.x;

			// Change resolution from 1080p to 720p
			editor.setResolution(RESOLUTION_PRESETS[1]); // 720p
			const newX = editor.findNode(rect.id)!.transform.x;

			// In smaller screen, anchored right node must shift leftward
			expect(newX).toBeLessThan(initialX);
		});
	});

	describe('Document Import Validation', () => {
		it('returns helpful error when importing malformed JSON', () => {
			const result = editor.importDocument('{ not valid json');
			expect(result).toBe('That file is not valid JSON.');
		});

		it('returns error when document schema is invalid', () => {
			const result = editor.importDocument(JSON.stringify({ version: 'invalid', nodes: 'not array' }));
			expect(result).not.toBeNull();
		});

		it('successfully imports valid document export', () => {
			const node = editor.addNodeSmart('button');
			node.name = 'ImportTestButton';
			const doc = editor.exportDocument();

			editor.resetCanvas();
			expect(editor.nodes.length).toBe(0);

			const err = editor.importDocument(JSON.stringify(doc));
			expect(err).toBeNull();
			expect(editor.nodes.length).toBe(1);
			expect(editor.nodes[0].name).toBe('ImportTestButton');
		});
	});
});

describe('Theme State Store (theme.svelte.ts)', () => {
	it('toggles theme between dark and light', () => {
		theme.current = 'dark';
		theme.apply();
		expect(theme.current).toBe('dark');
		expect(document.documentElement.classList.contains('dark')).toBe(true);

		theme.toggle();
		expect(theme.current).toBe('light');
		expect(document.documentElement.classList.contains('dark')).toBe(false);

		theme.toggle();
		expect(theme.current).toBe('dark');
		expect(document.documentElement.classList.contains('dark')).toBe(true);
	});
});
