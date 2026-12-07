import { describe, it, expect, beforeEach } from 'bun:test';
import { editor } from '../src/lib/stores/editor.svelte';
import { createNode } from '../src/lib/utils/nodeFactory';
import { sanitizeAnimation } from '../src/lib/utils/animation';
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

		it('renames a document and restores the name on undo', () => {
			editor.documentName = 'Old name';
			editor.renameDocument('  My HUD  ');
			expect(editor.documentName).toBe('My HUD');

			editor.renameDocument('   ');
			expect(editor.documentName).toBe('My HUD');

			editor.undo();
			expect(editor.documentName).toBe('Old name');
		});

		it('keeps the active tab label in sync with rename, import and undo', () => {
			editor.historyPast = [];
			editor.historyFuture = [];
			editor.documents = [];
			editor.activeDocumentIndex = 0;
			editor.nodes = [];
			editor.documentName = 'Original';
			editor.initDocuments();

			editor.renameDocument('Renamed');
			expect(editor.documents[0].name).toBe('Renamed');

			editor.undo();
			expect(editor.documents[0].name).toBe('Original');

			const imported = editor.exportDocument();
			imported.name = 'Imported';
			editor.loadDocument(imported);
			expect(editor.documents[0].name).toBe('Imported');

			editor.documents = [];
			editor.activeDocumentIndex = 0;
			editor.historyPast = [];
			editor.historyFuture = [];
		});

		it('undoes a new document back to the previous document', () => {
			editor.historyPast = [];
			editor.historyFuture = [];
			editor.documents = [];
			editor.activeDocumentIndex = 0;
			editor.nodes = [createNode('rect')];
			editor.documentName = 'Old doc';
			editor.initDocuments();

			editor.newDocumentTab();
			expect(editor.nodes).toHaveLength(0);
			expect(editor.documentName).toBe('Untitled UI');

			editor.undo();
			expect(editor.documentName).toBe('Old doc');
			expect(editor.nodes.length).toBeGreaterThan(0);

			editor.documents = [];
			editor.activeDocumentIndex = 0;
			editor.historyPast = [];
			editor.historyFuture = [];
		});

		it('clears nodes without resetting document settings', () => {
			editor.addNodeSmart('rect');
			editor.documentName = 'Keep this name';
			editor.updateBackground((background) => {
				background.fillType = 'solid';
				background.fillColor = '#123456';
			});

			editor.clearNodes();

			expect(editor.nodes).toHaveLength(0);
			expect(editor.documentName).toBe('Keep this name');
			expect(editor.background.fillColor).toBe('#123456');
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

			// Canvas context actions target the locked ancestor: the child
			// cannot unlock itself, but the parent that owns the lock can.
			expect(editor.lockedAncestorOf(child.id)?.id).toBe(parent.id);
			expect(editor.lockedAncestorOf(parent.id)?.id).toBe(parent.id);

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

		it('preserves group rotation when ungrouping its children', () => {
			const first = editor.addNodeSmart('rect');
			const second = editor.addNodeSmart('rect');
			editor.setSelection([first.id, second.id]);
			editor.groupSelected();

			const group = editor.selectedNode!;
			group.transform.rotation = 45;
			editor.findNode(first.id)!.transform.rotation = 15;
			const angle = (group.transform.rotation * Math.PI) / 180;
			const centerX = group.transform.x + group.transform.width / 2;
			const centerY = group.transform.y + group.transform.height / 2;
			const firstBeforeUngroup = editor.findNode(first.id)!;
			const firstCenterX = firstBeforeUngroup.transform.x + firstBeforeUngroup.transform.width / 2;
			const firstCenterY = firstBeforeUngroup.transform.y + firstBeforeUngroup.transform.height / 2;
			const dx = firstCenterX - centerX;
			const dy = firstCenterY - centerY;
			const expectedCenter = {
				x: centerX + dx * Math.cos(angle) - dy * Math.sin(angle),
				y: centerY + dx * Math.sin(angle) + dy * Math.cos(angle),
			};

			editor.ungroupSelected();
			const firstAfterUngroup = editor.findNode(first.id)!;

			expect(editor.findNode(group.id)).toBeNull();
			expect(firstAfterUngroup.transform.x + firstAfterUngroup.transform.width / 2).toBeCloseTo(expectedCenter.x);
			expect(firstAfterUngroup.transform.y + firstAfterUngroup.transform.height / 2).toBeCloseTo(expectedCenter.y);
			expect(firstAfterUngroup.transform.rotation).toBe(60);
		});

		it('preserves nested group transforms when ungrouping a rotated parent', () => {
			const first = editor.addNodeSmart('rect');
			const second = editor.addNodeSmart('rect');
			const third = editor.addNodeSmart('rect');
			editor.setSelection([first.id, second.id]);
			editor.groupSelected();
			const innerId = editor.selectedId!;
			editor.findNode(innerId)!.transform.rotation = 15;

			editor.setSelection([innerId, third.id]);
			editor.groupSelected();
			const outerId = editor.selectedId!;
			const outer = editor.findNode(outerId)!;
			outer.transform.rotation = 30;
			const innerBeforeUngroup = editor.findNode(innerId)!;
			const descendantBeforeUngroup = editor.findNode(first.id)!;
			const descendantPositionBeforeUngroup = {
				x: descendantBeforeUngroup.transform.x,
				y: descendantBeforeUngroup.transform.y,
			};
			const angle = (outer.transform.rotation * Math.PI) / 180;
			const outerCenterX = outer.transform.x + outer.transform.width / 2;
			const outerCenterY = outer.transform.y + outer.transform.height / 2;
			const innerCenterX = innerBeforeUngroup.transform.x + innerBeforeUngroup.transform.width / 2;
			const innerCenterY = innerBeforeUngroup.transform.y + innerBeforeUngroup.transform.height / 2;
			const dx = innerCenterX - outerCenterX;
			const dy = innerCenterY - outerCenterY;
			const expectedInnerCenter = {
				x: outerCenterX + dx * Math.cos(angle) - dy * Math.sin(angle),
				y: outerCenterY + dx * Math.sin(angle) + dy * Math.cos(angle),
			};
			editor.ungroupSelected();

			const innerAfterUngroup = editor.findNode(innerId)!;
			const descendantAfterUngroup = editor.findNode(first.id)!;
			expect(editor.findNode(outerId)).toBeNull();
			expect(innerAfterUngroup.transform.x + innerAfterUngroup.transform.width / 2).toBeCloseTo(
				expectedInnerCenter.x
			);
			expect(innerAfterUngroup.transform.y + innerAfterUngroup.transform.height / 2).toBeCloseTo(
				expectedInnerCenter.y
			);
			expect(innerAfterUngroup.transform.rotation).toBe(45);
			// Descendants keep their local coordinates: the parent now carries
			// the baked-in rotation, so offsetting them again would double-shift.
			expect(descendantAfterUngroup.transform.x).toBeCloseTo(
				descendantPositionBeforeUngroup.x
			);
			expect(descendantAfterUngroup.transform.y).toBeCloseTo(
				descendantPositionBeforeUngroup.y
			);
			expect(descendantAfterUngroup.transform.rotation ?? 0).toBe(0);
		});

		it('keeps edited keyframes across export and import', () => {
			editor.nodes = [];
			const rect = editor.addNodeSmart('rect');
			const node = editor.findNode(rect.id)!;
			node.animation = sanitizeAnimation({
				enabled: true,
				preset: 'fade',
				trigger: 'enter',
				duration: 1000,
				tracks: {
					x: [
						{ id: 'k1', time: 0, value: 10 },
						{ id: 'k2', time: 1000, value: 20 },
					],
				},
			});

			editor.updateKeyframe(rect.id, 'x', 'k2', { value: 999 });
			expect(node.animation!.keyframes!.map((k) => k.x)).toContain(999);

			const document = JSON.parse(JSON.stringify(editor.exportDocument()));
			editor.loadDocument(document);
			expect(editor.findNode(rect.id)!.animation!.tracks!.x![1].value).toBe(999);
		});

		it('clears a dangling keyframe selection when timing clamp removes it', () => {
			editor.nodes = [];
			const rect = editor.addNodeSmart('rect');
			editor.findNode(rect.id)!.animation = sanitizeAnimation({
				duration: 1000,
				tracks: {
					x: [
						{ id: 'early', time: 100, value: 0 },
						{ id: 'late', time: 1000, value: 10 },
					],
				},
			});
			editor.selectedKeyframe = { nodeId: rect.id, property: 'x', id: 'early' };
			editor.setAnimationTiming(rect.id, 0, 100);
			expect(editor.selectedKeyframe).toBeNull();
		});

		it('duplicates to the nearest free time instead of overwriting a neighbour', () => {
			editor.nodes = [];
			const rect = editor.addNodeSmart('rect');
			editor.findNode(rect.id)!.animation = sanitizeAnimation({
				duration: 1000,
				tracks: {
					x: [0, 50, 100, 150, 200].map((time) => ({
						id: `k${time}`,
						time,
						value: time,
					})),
				},
			});

			const newId = editor.duplicateKeyframe(rect.id, 'x', 'k100', 100)!;
			const track = editor.findNode(rect.id)!.animation!.tracks!.x!;
			expect(newId).toBeTruthy();
			expect(track.find((k) => k.id === 'k200')!.value).toBe(200);
			const duplicate = track.find((k) => k.id === newId)!;
			expect(duplicate.value).toBe(100);
			expect(
				track.some((k) => k.id !== newId && Math.abs(k.time - duplicate.time) <= 1)
			).toBe(false);
		});

		it('clears keyframe selection when closing the timeline', () => {
			editor.timelineOpen = false;
			editor.selectedKeyframe = { nodeId: 'node', property: 'x', id: 'keyframe' };
			editor.toggleTimeline();
			expect(editor.timelineOpen).toBe(true);
			editor.toggleTimeline();
			expect(editor.timelineOpen).toBe(false);
			expect(editor.selectedKeyframe).toBeNull();
		});

		it('resolves click target in groups: 1st click selects group, 2nd click selects child', () => {
			const c1 = editor.addNodeSmart('rect');
			const c2 = editor.addNodeSmart('rect');
			editor.setSelection([c1.id, c2.id]);
			editor.groupSelected();

			const groupId = editor.selectedId!;
			const group = editor.findNode(groupId)!;
			const child1 = editor.findNode(c1.id)!;
			const child2 = editor.findNode(c2.id)!;

			// Clear selection to simulate clicking from outside
			editor.clearSelection();

			// 1st click on child1: outermost group is not active -> returns group
			expect(editor.resolveGroupClickTarget(child1).id).toBe(group.id);

			// User selects group (as handleMouseDown does on 1st click)
			editor.selectNode(group.id);

			// 2nd click on child1 while group is selected: group is active -> returns child1
			expect(editor.resolveGroupClickTarget(child1).id).toBe(child1.id);

			// User selects child1
			editor.selectNode(child1.id);

			// Clicking child2 (sibling in same group) while child1 is selected: group remains active -> returns child2 directly
			expect(editor.resolveGroupClickTarget(child2).id).toBe(child2.id);

			// Deselect everything: clicking child again targets group first
			editor.clearSelection();
			expect(editor.resolveGroupClickTarget(child2).id).toBe(group.id);

			// Standalone node without groups returns itself
			const standalone = editor.addNodeSmart('circle');
			expect(editor.resolveGroupClickTarget(standalone).id).toBe(standalone.id);
		});

		it('resolves nested groups hierarchically from outermost to innermost to leaf', () => {
			const leaf = editor.addNodeSmart('rect');
			editor.selectNode(leaf.id);
			editor.groupSelected();
			const innerGroupId = editor.selectedId!;
			const innerGroup = editor.findNode(innerGroupId)!;

			editor.selectNode(innerGroupId);
			editor.groupSelected();
			const outerGroupId = editor.selectedId!;
			const outerGroup = editor.findNode(outerGroupId)!;

			const leafNode = editor.findNode(leaf.id)!;

			// Click 1: outerGroup is not active -> returns outerGroup
			editor.clearSelection();
			expect(editor.resolveGroupClickTarget(leafNode).id).toBe(outerGroup.id);

			// Click 2: outerGroup is selected -> returns innerGroup
			editor.selectNode(outerGroup.id);
			expect(editor.resolveGroupClickTarget(leafNode).id).toBe(innerGroup.id);

			// Click 3: innerGroup is selected -> returns leafNode
			editor.selectNode(innerGroup.id);
			expect(editor.resolveGroupClickTarget(leafNode).id).toBe(leafNode.id);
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

		it('aligns to the screen when requested', () => {
			const screen = editor.scaledResolution;
			const n1 = editor.addNodeAt('rect', { x: 10, y: 10, width: 40, height: 40 });
			const n2 = editor.addNodeAt('rect', { x: 100, y: 50, width: 60, height: 60 });
			editor.setSelection([n1.id, n2.id]);

			editor.alignSelection('left', undefined, 'screen');
			expect(editor.findNode(n1.id)?.transform.x).toBe(0);
			expect(editor.findNode(n2.id)?.transform.x).toBe(0);

			editor.alignSelection(undefined, 'top', 'screen');
			expect(editor.findNode(n1.id)?.transform.y).toBe(0);
			expect(editor.findNode(n2.id)?.transform.y).toBe(0);

			editor.alignSelection('right', undefined, 'screen');
			expect(editor.findNode(n1.id)?.transform.x).toBe(screen.width - 40);
			expect(editor.findNode(n2.id)?.transform.x).toBe(screen.width - 60);
		});

		it('reports clipboard availability for the Paste menu state', async () => {
			editor.nodes = [];
			expect(editor.hasClipboard).toBe(false);
			const node = editor.addNodeAt('rect', { x: 0, y: 0, width: 10, height: 10 });
			editor.selectNode(node.id);
			await editor.copySelected();
			expect(editor.hasClipboard).toBe(true);
		});

		it('cuts only unlocked nodes from a mixed selection', async () => {
			editor.nodes = [];
			editor.clearSelection();
			const unlocked = editor.addNodeAt('rect', { x: 0, y: 0, width: 20, height: 20 });
			const locked = editor.addNodeAt('rect', { x: 100, y: 0, width: 20, height: 20 });
			locked.locked = true;
			editor.setSelection([unlocked.id, locked.id], unlocked.id);

			expect(editor.hasEditableSelection).toBe(true);
			await editor.cutSelected();
			expect(editor.findNode(unlocked.id)).toBeNull();
			expect(editor.findNode(locked.id)).not.toBeNull();

			editor.clearSelection();
			await editor.paste();
			const pasted = editor.topLevelSelectedNodes();
			expect(pasted).toHaveLength(1);
			expect(pasted[0].locked).toBe(false);
			expect(pasted[0].id).not.toBe(locked.id);
			expect(editor.nodes.filter((node) => node.locked)).toHaveLength(1);
		});

		it('pastes a copied frame as a sibling instead of inside itself', async () => {
			editor.nodes = [];
			editor.clearSelection();
			const frame = editor.addNodeAt('frame', { x: 40, y: 40, width: 300, height: 200 });
			editor.selectNode(frame.id);
			await editor.copySelected();
			await editor.paste();

			const pasted = editor.selectedNode!;
			expect(editor.findParent(pasted.id)?.parent?.id ?? null).toBeNull();
			expect(editor.nodes.filter((node) => node.type === 'frame')).toHaveLength(2);
			expect(editor.nodes[0].children).toHaveLength(0);
		});

		it('still pastes into a different selected frame', async () => {
			editor.nodes = [];
			editor.clearSelection();
			const frame = editor.addNodeAt('frame', { x: 40, y: 40, width: 300, height: 200 });
			const rect = editor.addNodeAt('rect', { x: 10, y: 10, width: 20, height: 20 });
			editor.selectNode(rect.id);
			await editor.copySelected();
			editor.selectNode(frame.id);
			await editor.paste();

			const pasted = editor.selectedNode!;
			expect(editor.findParent(pasted.id)?.parent?.id).toBe(frame.id);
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

		it('creates a child at the drawn world position inside a rotated frame', () => {
			editor.nodes = [];
			editor.clearSelection();
			const frame = editor.addNodeAt('frame', { x: 300, y: 200, width: 300, height: 300 });
			frame.transform.rotation = 45;

			// World rect drawn by the user: (520, 280) .. (580, 320).
			const child = editor.addNodeAt(
				'rect',
				{ x: 520, y: 280, width: 60, height: 40 },
				frame.id
			);
			const centre = editor.worldCenterOf(child.id)!;
			expect(centre.x).toBeCloseTo(550, 1);
			expect(centre.y).toBeCloseTo(300, 1);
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
