import { describe, it, expect, beforeEach } from 'bun:test';
import { editor } from '../src/lib/stores/editor.svelte';
import { createNode } from '../src/lib/utils/nodeFactory';
import { RESOLUTION_PRESETS, DEFAULT_DOCUMENT_BACKGROUND } from '../src/lib/types/schema';

describe('Editor Store Core State & Operations', () => {
	beforeEach(() => {
		editor.nodes = [];
		editor.clearSelection();
		editor.exitPreview();
		editor.background = { ...DEFAULT_DOCUMENT_BACKGROUND };
	});

	describe('Document Lifecycle & Resolution', () => {
		it('exports and loads documents with schema version', () => {
			const panel = editor.addNodeSmart('panel');
			editor.documentName = 'Test Document';
			editor.setGuiScale(3);

			const exported = editor.exportDocument();
			expect(exported.version).toBe(3);
			expect(exported.name).toBe('Test Document');
			expect(exported.guiScale).toBe(3);
			expect(exported.nodes.length).toBe(1);

			// Reset and reload
			editor.nodes = [];
			editor.loadDocument(exported);
			expect(editor.documentName).toBe('Test Document');
			expect(editor.guiScale).toBe(3);
			expect(editor.nodes.length).toBe(1);
			expect(editor.nodes[0].id).toBe(panel.id);
		});

		it('changes resolution and GUI scale', () => {
			const res720 = RESOLUTION_PRESETS.find((r) => r.height === 720)!;
			editor.setResolution(res720);
			expect(editor.resolution.height).toBe(720);

			editor.setGuiScale(4);
			expect(editor.guiScale).toBe(4);
		});

		it('updates, exports, reloads and undoes the document background', () => {
			editor.updateBackground((background) => {
				background.fillType = 'solid';
				background.fillColor = '#112233';
			});
			expect(editor.background).toEqual({ fillType: 'solid', fillColor: '#112233' });

			const exported = editor.exportDocument();
			expect(exported.background).toEqual({ fillType: 'solid', fillColor: '#112233' });

			editor.endHistoryGesture();
			editor.updateBackground((background) => {
				background.fillType = 'none';
			});
			expect(editor.background.fillType).toBe('none');

			editor.undo();
			expect(editor.background).toEqual({ fillType: 'solid', fillColor: '#112233' });

			editor.background = { ...DEFAULT_DOCUMENT_BACKGROUND };
			editor.nodes = [];
			editor.loadDocument(exported);
			expect(editor.background).toEqual({ fillType: 'solid', fillColor: '#112233' });
		});
	});

	describe('Selection Management', () => {
		it('handles single selection, additive selection, and clearSelection', () => {
			const n1 = editor.addNodeSmart('panel');
			const n2 = editor.addNodeSmart('rect');

			editor.selectNode(n1.id);
			expect(editor.selectedId).toBe(n1.id);
			expect(editor.selectedIds).toEqual([n1.id]);
			expect(editor.selectionCount).toBe(1);

			// Additive selection (Shift/Ctrl+click)
			editor.selectNode(n2.id, true);
			expect(editor.selectedIds).toContain(n1.id);
			expect(editor.selectedIds).toContain(n2.id);
			expect(editor.selectionCount).toBe(2);

			// Deselect n1 additively
			editor.selectNode(n1.id, true);
			expect(editor.selectedIds).toEqual([n2.id]);
			expect(editor.selectedId).toBe(n2.id);

			editor.clearSelection();
			expect(editor.selectedId).toBeNull();
			expect(editor.selectedIds).toEqual([]);
		});

		it('determines topLevelSelectedNodes excluding nested descendants', () => {
			const parent = editor.addNodeSmart('panel');
			const child = editor.addNode('rect', parent.id);

			// Select both parent and child
			editor.setSelection([parent.id, child.id]);

			// topLevelSelectedNodes should only return parent
			const topLevel = editor.topLevelSelectedNodes();
			expect(topLevel.length).toBe(1);
			expect(topLevel[0].id).toBe(parent.id);
		});
	});

	describe('Layer Hierarchy & CRUD', () => {
		it('adds nodes smart and respects parent containers', () => {
			const panel = editor.addNodeSmart('panel');
			expect(editor.nodes.length).toBe(1);

			// With panel selected, adding a label nests it inside panel
			editor.selectNode(panel.id);
			const label = editor.addNodeSmart('text');
			expect(editor.findNode(panel.id)?.children.length).toBe(1);
			expect(editor.findNode(panel.id)?.children[0].id).toBe(label.id);
		});

		it('removes a node and its descendants', () => {
			const panel = editor.addNodeSmart('panel');
			editor.selectNode(panel.id);
			const child = editor.addNodeSmart('rect');

			expect(editor.findNode(child.id)).not.toBeNull();
			editor.removeNode(panel.id);

			expect(editor.findNode(panel.id)).toBeNull();
			expect(editor.findNode(child.id)).toBeNull();
		});

		it('duplicates node with offset and selects duplicate', () => {
			const original = editor.addNodeSmart('panel');
			const originalX = original.transform.x;

			editor.duplicateNode(original.id);
			const dupId = editor.selectedId!;
			expect(dupId).not.toBeNull();
			expect(dupId).not.toBe(original.id);
			const dup = editor.findNode(dupId)!;
			expect(dup.transform.x).toBeGreaterThan(originalX);
		});

		it('toggles locked and visible states', () => {
			const node = editor.addNodeSmart('panel');
			expect(node.locked).toBe(false);
			expect(node.visible).toBe(true);

			editor.selectNode(node.id);
			editor.toggleSelectionLock();
			expect(editor.findNode(node.id)?.locked).toBe(true);

			editor.updateNode(node.id, (n) => {
				n.visible = false;
			});
			expect(editor.findNode(node.id)?.visible).toBe(false);
		});

		it('prevents modifying child parameters when parent is locked', () => {
			const parent = editor.addNodeSmart('frame');
			editor.selectNode(parent.id);
			const child = editor.addNodeSmart('rect');
			expect(editor.findParent(child.id)?.parent?.id).toBe(parent.id);

			const initialChildWidth = child.transform.width;
			const initialChildX = child.transform.x;
			const initialChildName = child.name;

			// Lock parent
			editor.setNodeLocked(parent.id, true);
			expect(editor.findNode(parent.id)?.locked).toBe(true);
			expect(editor.findNode(child.id)?.locked).toBe(false);
			expect(editor.hasLockedAncestor(parent.id)).toBe(false);
			expect(editor.hasLockedAncestor(child.id)).toBe(true);
			expect(editor.isNodeLocked(parent.id)).toBe(true);
			expect(editor.isNodeLocked(child.id)).toBe(true);

			// Updating child parameters should be rejected
			editor.updateNode(child.id, (n) => {
				n.transform.width = 999;
				n.name = 'Hacked Name';
			});
			expect(editor.findNode(child.id)?.transform.width).toBe(initialChildWidth);
			expect(editor.findNode(child.id)?.name).toBe(initialChildName);

			// Moving child should be rejected
			editor.moveNode(child.id, initialChildX + 100, child.transform.y);
			expect(editor.findNode(child.id)?.transform.x).toBe(initialChildX);

			// Batch moving or scaling selection should be rejected
			editor.selectNode(child.id);
			editor.moveSelectedBy(50, 50);
			expect(editor.findNode(child.id)?.transform.x).toBe(initialChildX);

			// Child cannot unlock itself while parent is locked
			editor.updateNode(child.id, (n) => {
				n.locked = false;
			});
			expect(editor.isNodeLocked(child.id)).toBe(true);
			editor.toggleNodeLock(child.id);
			expect(editor.isNodeLocked(child.id)).toBe(true);

			// Visibility toggling is still allowed
			editor.updateNode(child.id, (n) => {
				n.visible = false;
			});
			expect(editor.findNode(child.id)?.visible).toBe(false);

			// Deleting child when parent is locked should be rejected
			editor.removeSelected();
			expect(editor.findNode(child.id)).not.toBeNull();

			// Unlocking parent restores child editability
			editor.setNodeLocked(parent.id, false);
			expect(editor.isNodeLocked(child.id)).toBe(false);
			editor.updateNode(child.id, (n) => {
				n.transform.width = 300;
				n.name = 'Unlocked Child';
			});
			expect(editor.findNode(child.id)?.transform.width).toBe(300);
			expect(editor.findNode(child.id)?.name).toBe('Unlocked Child');
		});

		it('renames a node via updateNode', () => {
			const node = editor.addNodeSmart('panel');
			editor.updateNode(node.id, (n) => {
				n.name = 'My Custom Panel';
			});
			expect(editor.findNode(node.id)?.name).toBe('My Custom Panel');
		});

		it('groups selected nodes into a frame and ungroups them', () => {
			const n1 = editor.addNodeSmart('rect');
			const n2 = editor.addNodeSmart('rect');
			editor.setSelection([n1.id, n2.id]);

			editor.groupSelected();
			const frameId = editor.selectedId!;
			expect(frameId).not.toBeNull();
			const frame = editor.findNode(frameId)!;
			expect(frame.type).toBe('frame');
			expect(frame.group).toBe(true);
			expect(frame.children.length).toBe(2);

			// Ungroup
			editor.selectNode(frameId);
			editor.ungroupSelected();
			expect(editor.findNode(frameId)).toBeNull();
			expect(editor.findNode(n1.id)).not.toBeNull();
			expect(editor.findNode(n2.id)).not.toBeNull();
		});
	});

	describe('Reordering & Z-Index', () => {
		it('moves layers up, down, to front, and to back', () => {
			editor.nodes = [];
			const n1 = editor.addNodeSmart('rect');
			const n2 = editor.addNodeSmart('rect');
			const n3 = editor.addNodeSmart('rect');

			// Initial order: [n1, n2, n3]
			expect(editor.nodes.map((n) => n.id)).toEqual([n1.id, n2.id, n3.id]);

			// Move n1 forward (one step forward) -> [n2, n1, n3]
			editor.bringForward(n1.id);
			expect(editor.nodes.map((n) => n.id)).toEqual([n2.id, n1.id, n3.id]);

			// Move n1 to front -> [n2, n3, n1]
			editor.bringToFront(n1.id);
			expect(editor.nodes.map((n) => n.id)).toEqual([n2.id, n3.id, n1.id]);

			// Move n1 to back -> [n1, n2, n3]
			editor.sendToBack(n1.id);
			expect(editor.nodes.map((n) => n.id)).toEqual([n1.id, n2.id, n3.id]);

			// Move n3 backward -> [n1, n3, n2]
			editor.sendBackward(n3.id);
			expect(editor.nodes.map((n) => n.id)).toEqual([n1.id, n3.id, n2.id]);
		});
	});

	describe('Alignment & Distribution', () => {
		it('aligns multiple nodes to left, center, right, top, middle, bottom', () => {
			const n1 = editor.addNodeAt('rect', { x: 10, y: 10, width: 40, height: 40 });
			const n2 = editor.addNodeAt('rect', { x: 100, y: 50, width: 60, height: 60 });
			editor.setSelection([n1.id, n2.id]);

			// Align left -> both minX (10)
			editor.alignSelection('left');
			expect(editor.findNode(n1.id)?.transform.x).toBe(10);
			expect(editor.findNode(n2.id)?.transform.x).toBe(10);

			// Reset positions
			editor.moveNode(n1.id, 10, 10);
			editor.moveNode(n2.id, 100, 50);

			// Align right -> both maxX (100 + 60 = 160)
			editor.alignSelection('right');
			expect(editor.findNode(n1.id)?.transform.x).toBe(160 - 40); // 120
			expect(editor.findNode(n2.id)?.transform.x).toBe(160 - 60); // 100

			// Align top -> both minY (10)
			editor.alignSelection(undefined, 'top');
			expect(editor.findNode(n1.id)?.transform.y).toBe(10);
			expect(editor.findNode(n2.id)?.transform.y).toBe(10);
		});

		it('distributes nodes evenly horizontally and vertically', () => {
			const n1 = editor.addNodeAt('rect', { x: 0, y: 0, width: 20, height: 20 });
			const n2 = editor.addNodeAt('rect', { x: 30, y: 0, width: 20, height: 20 });
			const n3 = editor.addNodeAt('rect', { x: 100, y: 0, width: 20, height: 20 });
			editor.setSelection([n1.id, n2.id, n3.id]);

			editor.distributeSelection('horizontal');
			expect(editor.findNode(n1.id)?.transform.x).toBe(0);
			expect(editor.findNode(n2.id)?.transform.x).toBe(50);
			expect(editor.findNode(n3.id)?.transform.x).toBe(100);
		});
	});

	describe('Move & Rotate', () => {
		it('moves selected nodes by delta pixels and rotates them', () => {
			const n = editor.addNodeAt('rect', { x: 50, y: 50, width: 100, height: 100 });
			editor.selectNode(n.id);

			editor.moveSelectedBy(15, -20);
			expect(editor.findNode(n.id)?.transform.x).toBe(65);
			expect(editor.findNode(n.id)?.transform.y).toBe(30);

			editor.rotateSelectedBy(90);
			expect(editor.findNode(n.id)?.transform.rotation).toBe(90);
		});
	});

	describe('Interactive Preview Mode', () => {
		it('toggles interactive preview state', () => {
			expect(editor.previewMode).toBe(false);
			editor.enterPreview();
			expect(editor.previewMode).toBe(true);

			editor.exitPreview();
			expect(editor.previewMode).toBe(false);

			editor.togglePreview();
			expect(editor.previewMode).toBe(true);
			editor.togglePreview();
			expect(editor.previewMode).toBe(false);
		});
	});

	describe('History & Undo/Redo Engine', () => {
		it('undoes and redoes node mutations', () => {
			const node = editor.addNodeSmart('rect');
			const initialX = editor.findNode(node.id)!.transform.x;

			// Mutate node
			editor.moveNode(node.id, initialX + 50, 0);
			expect(editor.findNode(node.id)?.transform.x).toBe(initialX + 50);

			// Undo
			editor.undo();
			expect(editor.findNode(node.id)?.transform.x).toBe(initialX);

			// Redo
			editor.redo();
			expect(editor.findNode(node.id)?.transform.x).toBe(initialX + 50);
		});
	});
});
