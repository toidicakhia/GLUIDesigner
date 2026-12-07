<script lang="ts">
	import { onMount } from 'svelte';
	import { editor } from '$lib/stores/editor.svelte';
	import { theme } from '$lib/stores/theme.svelte';
	import type { UINode } from '$lib/types/schema';
	import { CanvasRenderer, type HandleType } from '$lib/canvas/renderer';
	import { computeSnappedResize, computeRotatedResize } from '$lib/canvas/resize';
	import CanvasContextMenu from '$lib/components/CanvasContextMenu.svelte';
	import type { ContextMenuItem } from '$lib/types/contextMenu';
	import { downloadDataUrl, rasterizeSvg } from '$lib/utils/svg';
	import { Maximize2, ZoomIn, ZoomOut } from '@lucide/svelte';

	type DrawingTool = 'frame' | 'rect' | 'text';

	interface Draft {
		x: number;
		y: number;
		width: number;
		height: number;
		tool: DrawingTool;
	}

	interface SnapTargets {
		xs: number[];
		ys: number[];
	}

	interface Marquee {
		startX: number;
		startY: number;
		x: number;
		y: number;
		width: number;
		height: number;
	}

	let canvasEl: HTMLCanvasElement;
	let containerEl: HTMLDivElement;
	let rulerTopEl = $state<HTMLCanvasElement | null>(null);
	let rulerLeftEl = $state<HTMLCanvasElement | null>(null);
	let renderer: CanvasRenderer | null = null;

	let isPanning = $state(false);
	let isDraggingNode = $state(false);
	let activeHandle = $state<HandleType | null>(null);
	let spaceDown = $state(false);
	let cursor = $state('default');
	let hoveredId = $state<string | null>(null);

	let draft = $state<Draft | null>(null);
	let marquee = $state<Marquee | null>(null);
	let marqueeAdditive = false;
	let lassoPoints = $state<{ x: number; y: number }[]>([]);
	let dragNodeId: string | null = null;
	let contextMenu = $state<{ x: number; y: number } | null>(null);
	let guides = $state<{ x: number | null; y: number | null }>({ x: null, y: null });

	let creating = false;
	let draftStartX = 0;
	let draftStartY = 0;
	let intendedParentId: string | null = null;
	let dragTargets: SnapTargets = { xs: [], ys: [] };
	let groupResize: {
		handle: HandleType;
		source: { x: number; y: number; width: number; height: number };
		applied: { x: number; y: number; width: number; height: number };
	} | null = null;

	let rotateStartAngle = 0;
	let rotateStartPointerAngle = 0;
	let startPointerWorldX = 0;
	let startPointerWorldY = 0;

	let startMouseX = 0;
	let startMouseY = 0;
	let startNodeX = 0;
	let startNodeY = 0;
	let startNodeW = 0;
	let startNodeH = 0;

	let viewportBeforePreview: { zoom: number; panX: number; panY: number } | null = null;
	let wasPreview = false;
	let altDrag: { sourceId: string; startClientX: number; startClientY: number } | null = null;
	let dragDuplicated = false;
	let dragKeyframeStartValueX = 0;
	let dragKeyframeStartValueY = 0;
	let dragKeyframeTarget: {
		nodeId: string;
		property: 'x' | 'y' | 'scale' | 'xy';
		idX?: string;
		idY?: string;
		idScale?: string;
	} | null = null;

	const RULER_HEIGHT = 20;
	const RULER_WIDTH = 28;

	let containerWidth = $state(800);
	let containerHeight = $state(600);

	let isDraggingScrollH = $state(false);
	let isDraggingScrollV = $state(false);
	let scrollDragStartX = 0;
	let scrollDragStartY = 0;
	let scrollDragStartPanX = 0;
	let scrollDragStartPanY = 0;
	let scrollDragWorldPerPxH = 0;
	let scrollDragWorldPerPxV = 0;

	const rulerLeftOffset = $derived(editor.showRulers && !editor.previewMode ? RULER_WIDTH : 0);
	const rulerTopOffset = $derived(editor.showRulers && !editor.previewMode ? RULER_HEIGHT : 0);

	const scrollTrackWidthH = $derived(Math.max(1, containerWidth - rulerLeftOffset - 12));
	const scrollTrackHeightV = $derived(Math.max(1, containerHeight - rulerTopOffset - 12));

	const scrollMetrics = $derived.by(() => {
		const screen = editor.scaledResolution;
		let contentMinX = 0;
		let contentMinY = 0;
		let contentMaxX = screen.width;
		let contentMaxY = screen.height;

		for (const node of editor.nodes) {
			if (node && node.transform) {
				if (Number.isFinite(node.transform.x) && Number.isFinite(node.transform.width)) {
					contentMinX = Math.min(contentMinX, node.transform.x);
					contentMaxX = Math.max(contentMaxX, node.transform.x + node.transform.width);
				}
				if (Number.isFinite(node.transform.y) && Number.isFinite(node.transform.height)) {
					contentMinY = Math.min(contentMinY, node.transform.y);
					contentMaxY = Math.max(contentMaxY, node.transform.y + node.transform.height);
				}
			}
		}

		const zoom = Math.max(MIN_ZOOM, editor.zoom);
		const viewWorldX0 = -editor.panX / zoom;
		const viewWorldX1 = (containerWidth - editor.panX) / zoom;
		const viewWorldY0 = -editor.panY / zoom;
		const viewWorldY1 = (containerHeight - editor.panY) / zoom;

		const viewSpanX = containerWidth / zoom;
		const viewSpanY = containerHeight / zoom;

		const marginX = Math.max(viewSpanX * 0.75, (contentMaxX - contentMinX) * 0.5, 300);
		const marginY = Math.max(viewSpanY * 0.75, (contentMaxY - contentMinY) * 0.5, 300);

		const totalMinX = Math.min(contentMinX - marginX, viewWorldX0);
		const totalMaxX = Math.max(contentMaxX + marginX, viewWorldX1);
		const totalSpanX = Math.max(1, totalMaxX - totalMinX);

		const totalMinY = Math.min(contentMinY - marginY, viewWorldY0);
		const totalMaxY = Math.max(contentMaxY + marginY, viewWorldY1);
		const totalSpanY = Math.max(1, totalMaxY - totalMinY);

		const minThumbPx = 28;

		// Horizontal scrollbar calculations
		const rawThumbWidthPx = (viewSpanX / totalSpanX) * scrollTrackWidthH;
		const thumbWidthPx = Math.min(scrollTrackWidthH, Math.max(minThumbPx, rawThumbWidthPx));
		const travelPxH = Math.max(1, scrollTrackWidthH - thumbWidthPx);
		const worldTravelX = Math.max(1, totalSpanX - viewSpanX);
		const fracX = Math.max(0, Math.min(1, (viewWorldX0 - totalMinX) / worldTravelX));
		const thumbLeftPx = fracX * travelPxH;

		// Vertical scrollbar calculations
		const rawThumbHeightPx = (viewSpanY / totalSpanY) * scrollTrackHeightV;
		const thumbHeightPx = Math.min(scrollTrackHeightV, Math.max(minThumbPx, rawThumbHeightPx));
		const travelPxV = Math.max(1, scrollTrackHeightV - thumbHeightPx);
		const worldTravelY = Math.max(1, totalSpanY - viewSpanY);
		const fracY = Math.max(0, Math.min(1, (viewWorldY0 - totalMinY) / worldTravelY));
		const thumbTopPx = fracY * travelPxV;

		return {
			totalMinX,
			totalMaxX,
			totalSpanX,
			totalMinY,
			totalMaxY,
			totalSpanY,
			viewSpanX,
			viewSpanY,
			thumbWidthPx,
			thumbLeftPx,
			worldTravelX,
			thumbHeightPx,
			thumbTopPx,
			worldTravelY,
			fracX,
			fracY,
		};
	});

	const HANDLE_CURSORS: Record<HandleType, string> = {
		tl: 'nwse-resize',
		br: 'nwse-resize',
		tr: 'nesw-resize',
		bl: 'nesw-resize',
		t: 'ns-resize',
		b: 'ns-resize',
		l: 'ew-resize',
		r: 'ew-resize',
		rotate: 'grab',
	};

	function getCanvasCoords(e: MouseEvent) {
		const rect = canvasEl.getBoundingClientRect();
		const screenX = e.clientX - rect.left;
		const screenY = e.clientY - rect.top;
		const worldX = (screenX - editor.panX) / editor.zoom;
		const worldY = (screenY - editor.panY) / editor.zoom;
		return { screenX, screenY, worldX, worldY };
	}

	function snap(value: number): number {
		if (!editor.snapToGrid) return Math.round(value);
		return Math.round(value / editor.gridSize) * editor.gridSize;
	}

	function clearGuides() {
		if (guides.x !== null || guides.y !== null) guides = { x: null, y: null };
	}

	/** Bounding box of a multi-node selection, used by the group gizmo. */
	function groupBounds() {
		if (editor.selectedIds.length < 2) return null;
		return editor.selectionBounds();
	}

	let drawFrame = 0;

	function drawNow() {
		if (!renderer || !canvasEl) return;
		renderer.render(editor.nodes, editor.selectedId, {
			zoom: editor.zoom,
			panX: editor.panX,
			panY: editor.panY,
			screenWidth: editor.resolution.width,
			screenHeight: editor.resolution.height,
			guiScale: editor.guiScale,
			showScreenFrame: !editor.previewMode,
			showGrid: editor.showGrid && !editor.previewMode,
			gridSize: editor.gridSize,
			background: editor.background,
			theme: theme.current,
			showSelection: !editor.animationPreview && !editor.previewMode,
			selectedIds: editor.selectedIds,
			selectionBounds: groupBounds(),
			hoveredId,
			marquee,
			guides,
			persistentGuides: editor.persistentGuides,
			animationTime: editor.playhead,
			animationActive: editor.animationActive,
			clickTriggerStarts: editor.clickTriggerStarts,
		});
	}

	function requestDraw() {
		if (!renderer || !canvasEl || drawFrame) return;
		drawFrame = requestAnimationFrame(() => {
			drawFrame = 0;
			drawNow();
		});
	}

	$effect(() => {
		// `revision` is the invalidation signal for nested node mutations. The
		// actual render happens in requestAnimationFrame, so nested properties
		// are not read inside this effect and would otherwise be untracked.
		void editor.revision;
		void editor.nodes;
		void editor.selectedId;
		void editor.selectedIds;
		void marquee;
		void editor.zoom;
		void editor.panX;
		void editor.panY;
		void editor.resolution;
		void editor.guiScale;
		void editor.showGrid;
		void editor.gridSize;
		void editor.previewMode;
		void editor.playhead;
		void editor.animationActive;
		void editor.clickTriggerStarts;
		void hoveredId;
		void theme.current;
		requestDraw();
	});

	$effect(() => {
		if (!editor.smartGuides || editor.activeTool !== 'select') clearGuides();
	});

	$effect(() => {
		// Cancel a pending drawing or marquee when the active tool changes.
		void editor.activeTool;
		if (creating) {
			creating = false;
			draft = null;
			clearGuides();
		}
		marquee = null;
		marqueeAdditive = false;
		lassoPoints = [];
	});

	$effect(() => {
		if (!editor.previewMode) return;
		contextMenu = null;
		marquee = null;
		marqueeAdditive = false;
		creating = false;
		draft = null;
		intendedParentId = null;
		activeHandle = null;
		isDraggingNode = false;
		dragNodeId = null;
		altDrag = null;
		dragDuplicated = false;
		clearGuides();
	});

	$effect(() => {
		const preview = editor.previewMode;
		if (preview && !wasPreview) {
			viewportBeforePreview = {
				zoom: editor.zoom,
				panX: editor.panX,
				panY: editor.panY,
			};
			requestAnimationFrame(() => requestAnimationFrame(() => fitView()));
		} else if (!preview && wasPreview && viewportBeforePreview) {
			editor.zoom = viewportBeforePreview.zoom;
			editor.panX = viewportBeforePreview.panX;
			editor.panY = viewportBeforePreview.panY;
			viewportBeforePreview = null;
			requestDraw();
		}
		wasPreview = preview;
	});

	$effect(() => {
		const tool = editor.activeTool;
		if (isPanning || isDraggingNode || activeHandle) return;
		if (editor.previewMode) cursor = 'grab';
		else if (tool === 'hand' || spaceDown) cursor = 'grab';
		else if (tool !== 'select') cursor = 'crosshair';
		else cursor = 'default';
	});

	$effect(() => {
		void editor.showRulers;
		void editor.previewMode;
		void editor.zoom;
		void editor.panX;
		void editor.panY;
		void theme.current;
		drawRulers();
	});

	function resizeCanvas() {
		if (!canvasEl || !containerEl) return;
		containerWidth = Math.max(1, containerEl.clientWidth);
		containerHeight = Math.max(1, containerEl.clientHeight);
		const dpr = window.devicePixelRatio || 1;
		const width = containerWidth;
		const height = containerHeight;
		const pixelWidth = Math.round(width * dpr);
		const pixelHeight = Math.round(height * dpr);

		// Assigning width/height clears the backing store even when the value is
		// unchanged, which causes a visible flash when panels toggle.
		if (canvasEl.width !== pixelWidth) canvasEl.width = pixelWidth;
		if (canvasEl.height !== pixelHeight) canvasEl.height = pixelHeight;

		const ctx = canvasEl.getContext('2d');
		if (ctx) {
			ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
			renderer ??= new CanvasRenderer(ctx, requestDraw);
			// Paint synchronously before the browser presents the resized canvas;
			// deferring to requestAnimationFrame exposes a cleared frame.
			drawNow();
		}
		drawRulers();
	}

	function updateHoverCursor(e: MouseEvent) {
		if (!renderer || isPanning || isDraggingNode || activeHandle) return;
		if (spaceDown || editor.activeTool === 'hand') {
			cursor = 'grab';
			return;
		}
		if (editor.previewMode) {
			const { worldX: px, worldY: py } = getCanvasCoords(e);
			const previewHits = renderer.hitTestAll(editor.nodes, px, py, {
				timeMs: editor.playhead, clickStarts: editor.clickTriggerStarts,
				active: editor.animationActive,
			});
			cursor = previewHits.some((node) => editor.hasClickTrigger(node.id))
				? 'pointer'
				: 'grab';
			return;
		}
		if (editor.activeTool !== 'select') {
			cursor = 'crosshair';
			return;
		}
		const { worldX, worldY } = getCanvasCoords(e);
		const bounds = groupBounds();
		if (bounds) {
			const groupHandle = renderer.hitTestGroupHandle(
				bounds,
				worldX,
				worldY,
				editor.zoom
			);
			if (groupHandle) {
				cursor = HANDLE_CURSORS[groupHandle];
				return;
			}
		}
		const hit = renderer.hitTest(
			editor.nodes,
			bounds ? null : editor.selectedNode,
			worldX,
			worldY,
			editor.zoom,
			{
				timeMs: editor.playhead, clickStarts: editor.clickTriggerStarts,
				active: editor.animationActive,
			}
		);
		const targetNode = hit.node ? editor.resolveGroupClickTarget(hit.node) : null;
		if (hit.handle) cursor = HANDLE_CURSORS[hit.handle];
		else if (targetNode) cursor = editor.isNodeLocked(targetNode) ? 'default' : 'move';
		else cursor = 'default';
		hoveredId = hit.handle ? null : (targetNode?.id ?? null);
	}

	function collectSubtreeIds(node: UINode, into: Set<string>) {
		into.add(node.id);
		for (const child of node.children) collectSubtreeIds(child, into);
	}

	function collectSnapTargets(exclude: UINode[]): SnapTargets {
		const screen = editor.scaledResolution;
		const xs = [0, screen.width / 2, screen.width];
		const ys = [0, screen.height / 2, screen.height];
		const skipped = new Set<string>();
		for (const node of exclude) collectSubtreeIds(node, skipped);

		const visit = (nodes: UINode[]) => {
			for (const node of nodes) {
				if (!node.visible) continue;
				if (!skipped.has(node.id)) {
					const { x, y, width, height } = node.transform;
					xs.push(x, x + width / 2, x + width);
					ys.push(y, y + height / 2, y + height);
				}
				visit(node.children);
			}
		};
		visit(editor.nodes);
		xs.push(...editor.persistentGuides.x);
		ys.push(...editor.persistentGuides.y);
		return { xs, ys };
	}

	function snapWithTargets(node: UINode, rawX: number, rawY: number) {
		const width = node.transform.width;
		const height = node.transform.height;
		const threshold = 6 / editor.zoom;
		const xEdges = [rawX, rawX + width / 2, rawX + width];
		const yEdges = [rawY, rawY + height / 2, rawY + height];

		let bestX: number | null = null;
		let bestXDelta = 0;
		let bestXDistance = threshold + 1;
		for (const target of dragTargets.xs) {
			for (const edge of xEdges) {
				const delta = target - edge;
				const distance = Math.abs(delta);
				if (distance < bestXDistance) {
					bestXDistance = distance;
					bestX = target;
					bestXDelta = delta;
				}
			}
		}

		let bestY: number | null = null;
		let bestYDelta = 0;
		let bestYDistance = threshold + 1;
		for (const target of dragTargets.ys) {
			for (const edge of yEdges) {
				const delta = target - edge;
				const distance = Math.abs(delta);
				if (distance < bestYDistance) {
					bestYDistance = distance;
					bestY = target;
					bestYDelta = delta;
				}
			}
		}

		return {
			x: bestX !== null ? rawX + bestXDelta : snap(rawX),
			y: bestY !== null ? rawY + bestYDelta : snap(rawY),
			guides: { x: bestX, y: bestY },
		};
	}

	async function downloadSelectedSvg() {
		const nodes = editor.selectedNodes.filter((node) => node.type === 'svg');
		for (const node of nodes) {
			const props = node.svgProps;
			if (!props?.source.trim()) continue;
			try {
				const url = await rasterizeSvg(
					props.source,
					props.naturalWidth,
					props.naturalHeight
				);
				const fileName =
					props.assetPath.split('/').pop() || `${node.name || 'vector'}.png`;
				downloadDataUrl(
					url,
					fileName.toLowerCase().endsWith('.png') ? fileName : `${fileName}.png`
				);
			} catch (error) {
				console.error('Failed to rasterize SVG', error);
			}
		}
	}

	const contextItems = $derived.by<ContextMenuItem[]>(() => {
		const count = editor.selectedIds.length;
		const topLevel = editor.topLevelSelectedNodes();
		const canUngroup = topLevel.some(
			(node) => node.group === true && !editor.isNodeLocked(node)
		);
		const allLocked = topLevel.length > 0 && topLevel.every((node) => editor.isNodeLocked(node));
		const hasSvg = topLevel.some((node) => node.type === 'svg');

		if (count === 0) {
			return [
				{ label: 'Paste', shortcut: 'Ctrl V', run: () => void editor.paste() },
				{ separator: true },
				{ label: 'Select all', shortcut: 'Ctrl A', run: () => editor.selectAll() },
			];
		}

		const items: ContextMenuItem[] = [
			{ label: 'Copy', shortcut: 'Ctrl C', run: () => void editor.copySelected() },
			{ label: 'Cut', shortcut: 'Ctrl X', run: () => void editor.cutSelected() },
			{ label: 'Paste', shortcut: 'Ctrl V', run: () => void editor.paste() },
			{ label: 'Duplicate', shortcut: 'Ctrl D', run: () => editor.duplicateSelected() },
			{ separator: true },
			{ label: 'Group', shortcut: 'Ctrl G', run: () => editor.groupSelected() },
		];
		if (canUngroup) {
			items.push({
				label: 'Ungroup',
				shortcut: 'Ctrl Shift G',
				run: () => editor.ungroupSelected(),
			});
		}
		items.push(
			{ separator: true },
			{ label: 'Bring to front', run: () => editor.orderSelection('front') },
			{
				label: 'Bring forward',
				shortcut: 'Ctrl ]',
				run: () => editor.orderSelection('forward'),
			},
			{
				label: 'Send backward',
				shortcut: 'Ctrl [',
				run: () => editor.orderSelection('backward'),
			},
			{ label: 'Send to back', run: () => editor.orderSelection('back') },
			{ separator: true },
			{
				label: allLocked ? 'Unlock selection' : 'Lock selection',
				run: () => editor.toggleSelectionLock(),
			}
		);
		if (hasSvg) {
			items.push({
				label: 'Download SVG as PNG',
				run: () => void downloadSelectedSvg(),
			});
		}
		items.push(
			{ separator: true },
			{
				label: 'Delete',
				shortcut: 'Del',
				danger: true,
				run: () => editor.removeSelected(),
			}
		);
		return items;
	});

	function handleContextMenu(event: MouseEvent) {
		if (editor.previewMode || !renderer) return;
		event.preventDefault();
		const { worldX, worldY } = getCanvasCoords(event);
		// The group gizmo replaces per-node handles for multi-selections, so
		// per-node handles must not be hit-tested in that state.
		const bounds = groupBounds();
		const hit = renderer.hitTest(
			editor.nodes,
			bounds ? null : editor.selectedNode,
			worldX,
			worldY,
			editor.zoom,
			{
				timeMs: editor.playhead, clickStarts: editor.clickTriggerStarts,
				active: editor.animationActive,
			},
			// Right-click must also find locked layers; otherwise locking a
			// layer makes its own Unlock context item unreachable from canvas.
			{ includeLocked: true }
		);
		const targetNode = hit.node ? editor.resolveGroupClickTarget(hit.node) : null;
		const selectionTarget =
			targetNode && editor.isNodeLocked(targetNode)
				? (editor.lockedAncestorOf(targetNode) ?? targetNode)
				: targetNode;
		if (selectionTarget) {
			if (!editor.selectedIds.includes(selectionTarget.id)) {
				editor.selectNode(selectionTarget.id);
			}
		} else {
			editor.clearSelection();
		}
		contextMenu = { x: event.clientX, y: event.clientY };
	}

	function sampleCanvasColor(e: MouseEvent): string | null {
		if (!canvasEl) return null;
		const rect = canvasEl.getBoundingClientRect();
		const scaleX = canvasEl.width / Math.max(1, rect.width);
		const scaleY = canvasEl.height / Math.max(1, rect.height);
		const px = Math.floor((e.clientX - rect.left) * scaleX);
		const py = Math.floor((e.clientY - rect.top) * scaleY);
		if (px < 0 || py < 0 || px >= canvasEl.width || py >= canvasEl.height) return null;
		const ctx = canvasEl.getContext('2d');
		if (!ctx) return null;
		const data = ctx.getImageData(px, py, 1, 1).data;
		const hex = (value: number) => value.toString(16).padStart(2, '0');
		return `#${hex(data[0])}${hex(data[1])}${hex(data[2])}`;
	}

	function handleMouseDown(e: MouseEvent) {
		if (editor.activeTool === 'eyedropper' && e.button === 0) {
			e.preventDefault();
			const color = sampleCanvasColor(e);
			if (color) {
				const targetId = editor.eyedropperRequest;
				editor.sampleColor(color);
				window.dispatchEvent(new CustomEvent('gl-ui:color-picked', { detail: { targetId, color } }));
			}
			return;
		}

		const { worldX, worldY } = getCanvasCoords(e);

		if (editor.activeTool === 'wand' && e.button === 0 && renderer) {
			e.preventDefault();
			const hit = renderer.hitTest(
				editor.nodes,
				editor.selectedNode,
				worldX,
				worldY,
				editor.zoom,
				{ timeMs: editor.playhead, clickStarts: editor.clickTriggerStarts, active: editor.animationActive }
			);
			if (hit.node) editor.selectSameColor(hit.node.id);
			return;
		}

		if (editor.activeTool === 'lasso' && e.button === 0) {
			e.preventDefault();
			lassoPoints = [{ x: worldX, y: worldY }];
			return;
		}
		startMouseX = e.clientX;
		startMouseY = e.clientY;

		// Preview is the slideshow: clicking a click-trigger object fires its
		// animations instead of starting a pan. Misses fall through to pan.
		// Every node under the point is considered (not just the topmost), so
		// a source covered by another element still fires when its visible
		// overlap is clicked.
		if (editor.previewMode && e.button === 0 && renderer) {
			const previewHits = renderer.hitTestAll(editor.nodes, worldX, worldY, {
				timeMs: editor.playhead, clickStarts: editor.clickTriggerStarts,
				active: editor.animationActive,
			});
			if (previewHits.length > 0) {
				const chain = new Set<string>();
				for (const hit of previewHits) {
					chain.add(hit.id);
					let ancestor = editor.findParent(hit.id)?.parent ?? null;
					while (ancestor) {
						chain.add(ancestor.id);
						ancestor = editor.findParent(ancestor.id)?.parent ?? null;
					}
				}
				if (editor.fireClickTriggers([...chain])) {
					e.preventDefault();
					requestDraw();
					return;
				}
			}
		}

		if (
			e.button === 1 ||
			(e.button === 0 && (spaceDown || editor.previewMode)) ||
			(e.button === 0 && editor.activeTool === 'hand')
		) {
			e.preventDefault();
			isPanning = true;
			cursor = 'grabbing';
			return;
		}

		if (e.button !== 0 || !renderer) return;

		const selected = editor.selectedNode;
		const bounds = groupBounds();
		const hit = renderer.hitTest(
			editor.nodes,
			bounds ? null : selected,
			worldX,
			worldY,
			editor.zoom,
			{
				timeMs: editor.playhead, clickStarts: editor.clickTriggerStarts,
				active: editor.animationActive,
			}
		);
		const additive = e.shiftKey || e.metaKey || e.ctrlKey;

		// The group gizmo replaces the per-node handles while several nodes
		// are selected, so its handles are hit-tested first.
		if (bounds) {
			const groupHandle = renderer.hitTestGroupHandle(
				bounds,
				worldX,
				worldY,
				editor.zoom
			);
			if (groupHandle) {
				e.preventDefault();
				groupResize = {
					handle: groupHandle,
					source: { ...bounds },
					applied: { ...bounds },
				};
				dragTargets = collectSnapTargets(editor.topLevelSelectedNodes());
				cursor = HANDLE_CURSORS[groupHandle];
				return;
			}
		}

		const targetNode = hit.node ? editor.resolveGroupClickTarget(hit.node) : null;

		// Alt-drag duplicates a layer; Alt-drag on empty canvas still pans.
		if (
			e.altKey &&
			editor.activeTool === 'select' &&
			targetNode &&
			!editor.isNodeLocked(targetNode) &&
			!hit.handle
		) {
			e.preventDefault();
			if (!editor.selectedIds.includes(targetNode.id)) editor.selectNode(targetNode.id);
			altDrag = {
				sourceId: targetNode.id,
				startClientX: e.clientX,
				startClientY: e.clientY,
			};
			return;
		}

		if (e.altKey && !hit.handle) {
			e.preventDefault();
			isPanning = true;
			cursor = 'grabbing';
			return;
		}

		if (editor.activeTool !== 'select') {
			const tool = editor.activeTool;
			if (tool !== 'frame' && tool !== 'rect' && tool !== 'text') return;
			creating = true;
			draftStartX = worldX;
			draftStartY = worldY;
			intendedParentId = editor.findContainerAt(worldX, worldY)?.id ?? null;
			draft = { x: worldX, y: worldY, width: 0, height: 0, tool };
			cursor = 'crosshair';
			return;
		}

		if (hit.handle) {
			activeHandle = hit.handle;
			startPointerWorldX = worldX;
			startPointerWorldY = worldY;
			if (selected) {
				startNodeX = selected.transform.x;
				startNodeY = selected.transform.y;
				startNodeW = selected.transform.width;
				startNodeH = selected.transform.height;
				rotateStartAngle = selected.transform.rotation ?? 0;
				const centre = editor.worldCenterOf(selected.id);
				rotateStartPointerAngle = centre
					? (Math.atan2(worldY - centre.y, worldX - centre.x) * 180) / Math.PI
					: 0;
				dragTargets = collectSnapTargets([selected]);
				// A selected scale keyframe only drives resize handles; the
				// rotate handle must keep rotating the node itself.
				const kf = editor.selectedKeyframe;
				if (hit.handle !== 'rotate' && kf && kf.nodeId === selected.id && kf.property === 'scale') {
					const track = selected.animation?.tracks?.scale;
					const item = track?.find((t) => t.id === kf.id);
					if (item) {
						dragKeyframeTarget = { nodeId: selected.id, property: 'scale', idScale: kf.id };
						dragKeyframeStartValueX = item.value;
						editor.beginAnimationGesture();
					}
				}
			}
		} else if (targetNode) {
			if (additive) {
				editor.selectNode(targetNode.id, true);
				return;
			}
			if (editor.selectedIds.includes(targetNode.id)) {
				if (editor.selectedId !== targetNode.id) {
					editor.setSelection(editor.selectedIds, targetNode.id);
				}
			} else {
				editor.selectNode(targetNode.id);
			}
			dragNodeId = targetNode.id;
			if (!editor.isNodeLocked(targetNode)) {
				isDraggingNode = true;
				startNodeX = targetNode.transform.x;
				startNodeY = targetNode.transform.y;
				dragTargets = collectSnapTargets(editor.topLevelSelectedNodes());

				// Check if selected node has an active keyframe
				const kf = editor.selectedKeyframe;
				if (kf && kf.nodeId === targetNode.id) {
					const anim = targetNode.animation;
					if (kf.property === 'x' || kf.property === 'y') {
						const kfItem = anim?.tracks?.[kf.property]?.find((t) => t.id === kf.id);
						// Also look for corresponding keyframe at the exact same timestamp on the other coordinate axis
						const kfTime = kfItem?.time;
						const otherProp = kf.property === 'x' ? 'y' : 'x';
						const otherItem = kfTime !== undefined ? anim?.tracks?.[otherProp]?.find((t) => Math.abs(t.time - kfTime) <= 5) : undefined;

						const kfX = kf.property === 'x' ? kfItem : otherItem;
						const kfY = kf.property === 'y' ? kfItem : otherItem;

						dragKeyframeTarget = {
							nodeId: targetNode.id,
							property: 'xy',
							idX: kfX?.id,
							idY: kfY?.id,
						};
						dragKeyframeStartValueX = kfX?.value ?? 0;
						dragKeyframeStartValueY = kfY?.value ?? 0;
						editor.beginAnimationGesture();
					} else {
						dragKeyframeTarget = null;
					}
				} else {
					dragKeyframeTarget = null;
				}
			}
		} else {
			marqueeAdditive = additive;
			if (!additive) editor.clearSelection();
			marquee = {
				startX: worldX,
				startY: worldY,
				x: worldX,
				y: worldY,
				width: 0,
				height: 0,
			};
			cursor = 'crosshair';
		}
	}

	function handleMouseMove(e: MouseEvent) {
		const { screenX, screenY, worldX, worldY } = getCanvasCoords(e);

		if (lassoPoints.length > 0) {
			lassoPoints = [...lassoPoints, { x: worldX, y: worldY }];
			return;
		}

		const insideCanvas =
			screenX >= 0 &&
			screenY >= 0 &&
			screenX <= canvasEl.clientWidth &&
			screenY <= canvasEl.clientHeight;
		editor.cursorOnCanvas = insideCanvas;
		if (insideCanvas) {
			editor.cursorX = Math.round(worldX);
			editor.cursorY = Math.round(worldY);
		}

		if (altDrag) {
			const moved = Math.hypot(
				e.clientX - altDrag.startClientX,
				e.clientY - altDrag.startClientY
			);
			if (!e.altKey) {
				altDrag = null;
			} else if (moved < 3) {
				return;
			} else {
				if (!editor.selectedIds.includes(altDrag.sourceId)) {
					editor.selectNode(altDrag.sourceId);
				}
				altDrag = null;
				editor.duplicateSelected(0);
				const copy = editor.selectedNode;
				if (copy && !editor.isNodeLocked(copy)) {
					dragNodeId = copy.id;
					isDraggingNode = true;
					dragDuplicated = true;
					startNodeX = copy.transform.x;
					startNodeY = copy.transform.y;
					dragTargets = collectSnapTargets(editor.topLevelSelectedNodes());
					clearGuides();
				}
			}
		}

		if (isPanning) {
			const dx = e.clientX - startMouseX;
			const dy = e.clientY - startMouseY;
			editor.panX += dx;
			editor.panY += dy;
			startMouseX = e.clientX;
			startMouseY = e.clientY;
			cursor = 'grabbing';
			return;
		}

		if (creating && draft) {
			const startX = editor.snapToGrid ? snap(draftStartX) : draftStartX;
			const startY = editor.snapToGrid ? snap(draftStartY) : draftStartY;
			const currentX = editor.snapToGrid ? snap(worldX) : worldX;
			const currentY = editor.snapToGrid ? snap(worldY) : worldY;
			let dx = currentX - startX;
			let dy = currentY - startY;
			if (e.shiftKey && draft.tool !== 'text') {
				const size = Math.max(Math.abs(dx), Math.abs(dy));
				dx = (dx < 0 ? -1 : 1) * size;
				dy = (dy < 0 ? -1 : 1) * size;
			}
			draft = {
				x: Math.min(startX, startX + dx),
				y: Math.min(startY, startY + dy),
				width: Math.abs(dx),
				height: Math.abs(dy),
				tool: draft.tool,
			};
			cursor = 'crosshair';
			return;
		}

		if (marquee) {
			const x = Math.min(marquee.startX, worldX);
			const y = Math.min(marquee.startY, worldY);
			marquee = {
				...marquee,
				x,
				y,
				width: Math.abs(worldX - marquee.startX),
				height: Math.abs(worldY - marquee.startY),
			};
			cursor = 'crosshair';
			return;
		}

		const selected = editor.selectedNode;
		if (!selected) {
			updateHoverCursor(e);
			return;
		}

		const dx = (e.clientX - startMouseX) / editor.zoom;
		const dy = (e.clientY - startMouseY) / editor.zoom;

		if (groupResize) {
			clearGuides();
			const { rect, guides: snappedGuides } = computeSnappedResize({
				handle: groupResize.handle,
				start: groupResize.source,
				dx,
				dy,
				keepAspect: e.shiftKey,
				fromCenter: e.altKey,
				gridSnap: snap,
				guideX: editor.smartGuides ? dragTargets.xs : [],
				guideY: editor.smartGuides ? dragTargets.ys : [],
				threshold: 6 / editor.zoom,
			});
			editor.scaleSelectionTo(groupResize.applied, rect);
			groupResize.applied = { ...rect };
			if (snappedGuides.x !== null || snappedGuides.y !== null) guides = snappedGuides;
			cursor = HANDLE_CURSORS[groupResize.handle];
			return;
		}

		const dragNode = dragNodeId ? editor.findNode(dragNodeId) : selected;

		if (isDraggingNode && dragNode && !editor.isNodeLocked(dragNode)) {
			if (dragKeyframeTarget && dragKeyframeTarget.nodeId === dragNode.id) {
				const roundDx = Math.round(dx);
				const roundDy = Math.round(dy);
				if (dragKeyframeTarget.idX) {
					editor.updateKeyframe(dragKeyframeTarget.nodeId, 'x', dragKeyframeTarget.idX, {
						value: Math.round(dragKeyframeStartValueX + roundDx),
					});
				}
				if (dragKeyframeTarget.idY) {
					editor.updateKeyframe(dragKeyframeTarget.nodeId, 'y', dragKeyframeTarget.idY, {
						value: Math.round(dragKeyframeStartValueY + roundDy),
					});
				}
				cursor = 'grabbing';
				return;
			}

			const targetX = startNodeX + dx;
			const targetY = startNodeY + dy;
			if (editor.smartGuides) {
				const snapped = snapWithTargets(dragNode, targetX, targetY);
				editor.moveSelectedBy(
					Math.round(snapped.x - dragNode.transform.x),
					Math.round(snapped.y - dragNode.transform.y),
					!dragDuplicated
				);
				guides = snapped.guides;
			} else {
				editor.moveSelectedBy(
					Math.round(snap(targetX) - dragNode.transform.x),
					Math.round(snap(targetY) - dragNode.transform.y),
					!dragDuplicated
				);
				clearGuides();
			}
			cursor = 'grabbing';
			return;
		}

		if (activeHandle && !editor.isNodeLocked(selected)) {
			if (
				activeHandle !== 'rotate' &&
				dragKeyframeTarget &&
				dragKeyframeTarget.nodeId === selected.id &&
				dragKeyframeTarget.property === 'scale' &&
				dragKeyframeTarget.idScale
			) {
				let effectiveRatio = 1;
				const hasX = activeHandle.includes('r') || activeHandle.includes('l');
				const hasY = activeHandle.includes('b') || activeHandle.includes('t');
				const effectiveDx = activeHandle.includes('l') ? -dx : dx;
				const effectiveDy = activeHandle.includes('t') ? -dy : dy;

				if (hasX && hasY && startNodeW > 0 && startNodeH > 0) {
					const rw = (startNodeW + effectiveDx) / startNodeW;
					const rh = (startNodeH + effectiveDy) / startNodeH;
					effectiveRatio = Math.abs(effectiveDx) >= Math.abs(effectiveDy) ? rw : rh;
				} else if (hasX && startNodeW > 0) {
					effectiveRatio = (startNodeW + effectiveDx) / startNodeW;
				} else if (hasY && startNodeH > 0) {
					effectiveRatio = (startNodeH + effectiveDy) / startNodeH;
				}

				const newScale = Math.max(
					0.05,
					Math.min(4, Math.round(dragKeyframeStartValueX * effectiveRatio * 100) / 100)
				);
				editor.updateKeyframe(dragKeyframeTarget.nodeId, 'scale', dragKeyframeTarget.idScale, {
					value: newScale,
				});
				cursor = HANDLE_CURSORS[activeHandle];
				return;
			}

			clearGuides();

			const nodeRotation = selected.transform.rotation ?? 0;

			if (activeHandle === 'rotate') {
				const centre = editor.worldCenterOf(selected.id);
				if (!centre) {
					updateHoverCursor(e);
					return;
				}
				const angle = (Math.atan2(worldY - centre.y, worldX - centre.x) * 180) / Math.PI;
				const next = (((rotateStartAngle + angle - rotateStartPointerAngle) % 360) + 360) % 360;
				editor.updateNode(selected.id, (node) => {
					node.transform.rotation = e.shiftKey ? Math.round(next / 15) * 15 : next;
				});
				cursor = 'grabbing';
				return;
			}

			if (nodeRotation !== 0) {
				// A rotated node resizes along its own axes.
				const rect = computeRotatedResize({
					handle: activeHandle,
					start: { x: startNodeX, y: startNodeY, width: startNodeW, height: startNodeH },
					rotation: nodeRotation,
					startPointerX: startPointerWorldX,
					startPointerY: startPointerWorldY,
					pointerX: worldX,
					pointerY: worldY,
					keepAspect: e.shiftKey,
					fromCenter: e.altKey,
				});
				editor.updateNode(selected.id, (node) => {
					node.transform.x = rect.x;
					node.transform.y = rect.y;
					node.transform.width = rect.width;
					node.transform.height = rect.height;
				});
				cursor = HANDLE_CURSORS[activeHandle];
				return;
			}

			const { rect, guides: snappedGuides } = computeSnappedResize({
				handle: activeHandle,
				start: { x: startNodeX, y: startNodeY, width: startNodeW, height: startNodeH },
				dx,
				dy,
				keepAspect: e.shiftKey,
				fromCenter: e.altKey,
				gridSnap: snap,
				guideX: editor.smartGuides ? dragTargets.xs : [],
				guideY: editor.smartGuides ? dragTargets.ys : [],
				threshold: 6 / editor.zoom,
			});

			editor.updateNode(selected.id, (node) => {
				node.transform.x = rect.x;
				node.transform.y = rect.y;
				node.transform.width = rect.width;
				node.transform.height = rect.height;
			});
			if (snappedGuides.x !== null || snappedGuides.y !== null) guides = snappedGuides;
			cursor = HANDLE_CURSORS[activeHandle];
			return;
		}

		updateHoverCursor(e);
	}

	function finishDraft() {
		if (!draft) return;
		const tool = draft.tool;
		let { x, y, width, height } = draft;

		if (width < 4 || height < 4) {
			const defaults =
				tool === 'frame'
					? { width: 220, height: 140 }
					: tool === 'rect'
						? { width: 120, height: 80 }
						: { width: 160, height: 20 };
			x = draft.x;
			y = draft.y;
			width = defaults.width;
			height = defaults.height;
		}

		const nodeType = tool === 'frame' ? 'frame' : tool === 'rect' ? 'rect' : 'text';
		editor.addNodeAt(
			nodeType,
			{
				x: Math.round(x),
				y: Math.round(y),
				width: Math.max(1, Math.round(width)),
				height: Math.max(1, Math.round(height)),
			},
			intendedParentId
		);
		editor.activeTool = 'select';
		creating = false;
		draft = null;
		intendedParentId = null;
		clearGuides();
	}

	function handleMouseUp() {
		if (lassoPoints.length > 0) {
			editor.selectInPolygon(lassoPoints);
			lassoPoints = [];
			return;
		}

		if (creating) finishDraft();
		if (marquee) {
			editor.selectInRect(marquee, marqueeAdditive);
			marquee = null;
			marqueeAdditive = false;
		}
		editor.endAnimationGesture();
		editor.endHistoryGesture();
		isPanning = false;
		isDraggingNode = false;
		dragNodeId = null;
		altDrag = null;
		dragDuplicated = false;
		activeHandle = null;
		groupResize = null;
		dragKeyframeTarget = null;
		dragTargets = { xs: [], ys: [] };
		hoveredId = null;
		clearGuides();
		cursor = editor.previewMode
			? 'grab'
			: spaceDown
				? 'grab'
				: editor.activeTool !== 'select'
					? 'crosshair'
					: 'default';
	}

	function handleDblClick(e: MouseEvent) {
		if (editor.previewMode || e.button !== 0 || !renderer) return;
		const { worldX, worldY } = getCanvasCoords(e);
		const hit = renderer.hitTest(
			editor.nodes,
			editor.selectedNode,
			worldX,
			worldY,
			editor.zoom,
			{
				timeMs: editor.playhead, clickStarts: editor.clickTriggerStarts,
				active: editor.animationActive,
			}
		);
		if (hit.node) {
			if (hit.node.type === 'text' && hit.node.textProps) {
				editor.focusTextContent(hit.node.id);
			} else {
				editor.selectNode(hit.node.id);
			}
			editor.showRightSidebar = true;
		}
	}

	const MIN_ZOOM = 0.1;
	const MAX_ZOOM = 8;

	function handleWheel(e: WheelEvent) {
		e.preventDefault();

		if (e.shiftKey) {
			let delta = e.deltaY || e.deltaX;
			if (e.deltaMode === 1) delta *= 30;
			else if (e.deltaMode === 2) delta *= 400;
			editor.panX = Math.round(editor.panX - delta);
			return;
		}

		if (spaceDown) {
			let dx = e.deltaX;
			let dy = e.deltaY;
			if (e.deltaMode === 1) {
				dx *= 30;
				dy *= 30;
			} else if (e.deltaMode === 2) {
				dx *= 400;
				dy *= 400;
			}
			editor.panX = Math.round(editor.panX - dx);
			editor.panY = Math.round(editor.panY - dy);
			return;
		}

		const { screenX, screenY, worldX, worldY } = getCanvasCoords(e);

		// Normalize delta across browsers (Firefox line mode vs Chrome pixel mode)
		let delta = e.deltaY;
		if (e.deltaMode === 1) {
			delta *= 33;
		} else if (e.deltaMode === 2) {
			delta *= 400;
		}

		// Prevent extreme jump on trackpad momentum fling
		const clampedDelta = Math.max(-140, Math.min(140, delta));

		// Continuous exponential scaling:
		// - Standard notch (delta ~ 100): ~1.17x factor
		// - Trackpad micro-steps (delta ~ 5-15): ~1.01-1.02x factor (silky smooth)
		// - Trackpad pinch (e.ctrlKey === true): higher sensitivity for pinch gesture
		const sensitivity = e.ctrlKey ? 0.0025 : 0.0016;
		const factor = Math.exp(-clampedDelta * sensitivity);

		let newZoom = editor.zoom * factor;

		// Magnetic snap to 100% when passing close to 1:1 pixel scale
		if (Math.abs(newZoom - 1.0) < 0.025) {
			newZoom = 1.0;
		}

		newZoom = Math.min(Math.max(newZoom, MIN_ZOOM), MAX_ZOOM);
		newZoom = Math.round(newZoom * 1000) / 1000;

		if (newZoom === editor.zoom) return;

		// Exact cursor anchor: keeps the canvas point under the cursor motionless
		editor.panX = screenX - worldX * newZoom;
		editor.panY = screenY - worldY * newZoom;
		editor.zoom = newZoom;
	}

	function zoomTo(newZoom: number) {
		if (!containerEl) return;
		const target = Math.min(Math.max(newZoom, MIN_ZOOM), MAX_ZOOM);
		const cx = containerEl.clientWidth / 2;
		const cy = containerEl.clientHeight / 2;
		editor.panX = cx - (cx - editor.panX) * (target / editor.zoom);
		editor.panY = cy - (cy - editor.panY) * (target / editor.zoom);
		editor.zoom = Math.round(target * 1000) / 1000;
	}

	function fitView() {
		if (!containerEl) return;
		const screen = editor.scaledResolution;
		const padding = 120;
		const zoom = Math.min(
			Math.max(
				Math.min(
					(containerEl.clientWidth - padding) / screen.width,
					(containerEl.clientHeight - padding) / screen.height
				),
				MIN_ZOOM
			),
			MAX_ZOOM
		);
		editor.zoom = Math.round(zoom * 100) / 100;
		editor.panX = (containerEl.clientWidth - screen.width * editor.zoom) / 2;
		editor.panY = (containerEl.clientHeight - screen.height * editor.zoom) / 2;
	}

	function zoomToSelection() {
		if (!containerEl) return;
		const bounds = editor.selectionBounds();
		if (!bounds || bounds.width <= 0 || bounds.height <= 0) return;
		const padding = 80;
		const zoom = Math.min(
			Math.max(
				Math.min(
					(containerEl.clientWidth - padding) / bounds.width,
					(containerEl.clientHeight - padding) / bounds.height
				),
				MIN_ZOOM
			),
			MAX_ZOOM
		);
		editor.zoom = Math.round(zoom * 100) / 100;
		editor.panX = (containerEl.clientWidth - bounds.width * editor.zoom) / 2 - bounds.x * editor.zoom;
		editor.panY = (containerEl.clientHeight - bounds.height * editor.zoom) / 2 - bounds.y * editor.zoom;
	}

	function preventMouseFocus(e: MouseEvent) {
		e.preventDefault();
	}

	function handleThumbPointerDownH(e: PointerEvent) {
		if (e.button !== 0) return;
		e.stopPropagation();
		e.preventDefault();
		isDraggingScrollH = true;
		scrollDragStartX = e.clientX;
		scrollDragStartPanX = editor.panX;
		const travelPx = Math.max(1, scrollTrackWidthH - scrollMetrics.thumbWidthPx);
		scrollDragWorldPerPxH = scrollMetrics.worldTravelX / travelPx;

		window.addEventListener('pointermove', handleScrollPointerMoveH);
		window.addEventListener('pointerup', handleScrollPointerUpH);
	}

	function handleScrollPointerMoveH(e: PointerEvent) {
		if (!isDraggingScrollH) return;
		const deltaX = e.clientX - scrollDragStartX;
		const deltaWorldX = deltaX * scrollDragWorldPerPxH;
		const startWorldX0 = -scrollDragStartPanX / editor.zoom;
		const targetWorldX0 = Math.max(
			scrollMetrics.totalMinX,
			Math.min(scrollMetrics.totalMinX + scrollMetrics.worldTravelX, startWorldX0 + deltaWorldX)
		);
		editor.panX = Math.round(-targetWorldX0 * editor.zoom);
	}

	function handleScrollPointerUpH() {
		isDraggingScrollH = false;
		window.removeEventListener('pointermove', handleScrollPointerMoveH);
		window.removeEventListener('pointerup', handleScrollPointerUpH);
	}

	function handleTrackPointerDownH(e: PointerEvent) {
		if (e.button !== 0 || e.target !== e.currentTarget) return;
		e.stopPropagation();
		e.preventDefault();
		const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
		const clickX = e.clientX - rect.left;
		const travelPx = Math.max(1, scrollTrackWidthH - scrollMetrics.thumbWidthPx);
		const targetThumbLeft = clickX - scrollMetrics.thumbWidthPx / 2;
		const frac = Math.max(0, Math.min(1, targetThumbLeft / travelPx));
		const targetWorldX0 = scrollMetrics.totalMinX + frac * scrollMetrics.worldTravelX;
		editor.panX = Math.round(-targetWorldX0 * editor.zoom);

		isDraggingScrollH = true;
		scrollDragStartX = e.clientX;
		scrollDragStartPanX = editor.panX;
		scrollDragWorldPerPxH = scrollMetrics.worldTravelX / travelPx;
		window.addEventListener('pointermove', handleScrollPointerMoveH);
		window.addEventListener('pointerup', handleScrollPointerUpH);
	}

	function handleThumbPointerDownV(e: PointerEvent) {
		if (e.button !== 0) return;
		e.stopPropagation();
		e.preventDefault();
		isDraggingScrollV = true;
		scrollDragStartY = e.clientY;
		scrollDragStartPanY = editor.panY;
		const travelPx = Math.max(1, scrollTrackHeightV - scrollMetrics.thumbHeightPx);
		scrollDragWorldPerPxV = scrollMetrics.worldTravelY / travelPx;

		window.addEventListener('pointermove', handleScrollPointerMoveV);
		window.addEventListener('pointerup', handleScrollPointerUpV);
	}

	function handleScrollPointerMoveV(e: PointerEvent) {
		if (!isDraggingScrollV) return;
		const deltaY = e.clientY - scrollDragStartY;
		const deltaWorldY = deltaY * scrollDragWorldPerPxV;
		const startWorldY0 = -scrollDragStartPanY / editor.zoom;
		const targetWorldY0 = Math.max(
			scrollMetrics.totalMinY,
			Math.min(scrollMetrics.totalMinY + scrollMetrics.worldTravelY, startWorldY0 + deltaWorldY)
		);
		editor.panY = Math.round(-targetWorldY0 * editor.zoom);
	}

	function handleScrollPointerUpV() {
		isDraggingScrollV = false;
		window.removeEventListener('pointermove', handleScrollPointerMoveV);
		window.removeEventListener('pointerup', handleScrollPointerUpV);
	}

	function handleTrackPointerDownV(e: PointerEvent) {
		if (e.button !== 0 || e.target !== e.currentTarget) return;
		e.stopPropagation();
		e.preventDefault();
		const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
		const clickY = e.clientY - rect.top;
		const travelPx = Math.max(1, scrollTrackHeightV - scrollMetrics.thumbHeightPx);
		const targetThumbTop = clickY - scrollMetrics.thumbHeightPx / 2;
		const frac = Math.max(0, Math.min(1, targetThumbTop / travelPx));
		const targetWorldY0 = scrollMetrics.totalMinY + frac * scrollMetrics.worldTravelY;
		editor.panY = Math.round(-targetWorldY0 * editor.zoom);

		isDraggingScrollV = true;
		scrollDragStartY = e.clientY;
		scrollDragStartPanY = editor.panY;
		scrollDragWorldPerPxV = scrollMetrics.worldTravelY / travelPx;
		window.addEventListener('pointermove', handleScrollPointerMoveV);
		window.addEventListener('pointerup', handleScrollPointerUpV);
	}

	function handleScrollbarWheelH(e: WheelEvent) {
		e.stopPropagation();
		e.preventDefault();
		let delta = e.deltaY || e.deltaX;
		if (e.deltaMode === 1) delta *= 30;
		else if (e.deltaMode === 2) delta *= 400;
		editor.panX = Math.round(editor.panX - delta);
	}

	function handleScrollbarWheelV(e: WheelEvent) {
		e.stopPropagation();
		e.preventDefault();
		let delta = e.deltaY || e.deltaX;
		if (e.deltaMode === 1) delta *= 30;
		else if (e.deltaMode === 2) delta *= 400;
		editor.panY = Math.round(editor.panY - delta);
	}

	function chooseRulerStep(zoom: number): number {
		const steps = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000];
		for (const step of steps) {
			if (step * zoom >= 56) return step;
		}
		return 10000;
	}

	function sizeCanvas(canvas: HTMLCanvasElement, width: number, height: number, dpr: number) {
		const pixelWidth = Math.max(1, Math.round(width * dpr));
		const pixelHeight = Math.max(1, Math.round(height * dpr));
		if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
		if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
		canvas.style.width = `${width}px`;
		canvas.style.height = `${height}px`;
	}

	function handleTopRulerPointerDown(e: PointerEvent) {
		if (editor.previewMode || !rulerTopEl) return;
		e.preventDefault();
		const rect = rulerTopEl.getBoundingClientRect();
		const world = (e.clientX - rect.left - editor.panX) / editor.zoom;
		editor.toggleGuide('x', world);
	}

	function handleLeftRulerPointerDown(e: PointerEvent) {
		if (editor.previewMode || !rulerLeftEl) return;
		e.preventDefault();
		const rect = rulerLeftEl.getBoundingClientRect();
		const world = (e.clientY - rect.top - editor.panY) / editor.zoom;
		editor.toggleGuide('y', world);
	}

	function drawRulers() {
		if (!editor.showRulers || editor.previewMode || !containerEl) return;
		if (!rulerTopEl || !rulerLeftEl) return;

		const dpr = window.devicePixelRatio || 1;
		const width = Math.max(1, containerEl.clientWidth);
		const height = Math.max(1, containerEl.clientHeight);
		const step = chooseRulerStep(editor.zoom);
		const minor = step / 5;
		const dark = theme.current === 'dark';

		const background = dark ? 'rgba(0, 0, 0, 0.94)' : 'rgba(255, 255, 255, 0.96)';
		const tick = dark ? 'rgba(255, 255, 255, 0.32)' : 'rgba(0, 0, 0, 0.26)';
		const label = dark ? 'rgba(255, 255, 255, 0.58)' : 'rgba(0, 0, 0, 0.58)';

		const topCtx = rulerTopEl.getContext('2d');
		if (topCtx) {
			sizeCanvas(rulerTopEl, width, RULER_HEIGHT, dpr);
			topCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
			topCtx.fillStyle = background;
			topCtx.fillRect(0, 0, width, RULER_HEIGHT);
			topCtx.font = '9px Inter, sans-serif';
			topCtx.textAlign = 'left';
			topCtx.textBaseline = 'middle';

			const startWorld = Math.floor((0 - editor.panX) / editor.zoom / step) * step;
			const endWorld = (width - editor.panX) / editor.zoom;
			for (let world = startWorld; world <= endWorld; world += step) {
				for (let index = 1; index < 5; index++) {
					const minorWorld = world + minor * index;
					const minorX = editor.panX + minorWorld * editor.zoom;
					if (minorX < 0 || minorX > width) continue;
					topCtx.fillStyle = tick;
					topCtx.fillRect(Math.round(minorX), RULER_HEIGHT - 4, 1, 4);
				}
				const x = editor.panX + world * editor.zoom;
				if (x < 0 || x > width) continue;
				topCtx.fillStyle = tick;
				topCtx.fillRect(Math.round(x), RULER_HEIGHT - 8, 1, 8);
				topCtx.fillStyle = label;
				topCtx.fillText(String(world), x + 3, 6);
			}
			topCtx.fillStyle = tick;
			topCtx.fillRect(0, RULER_HEIGHT - 1, width, 1);
		}

		const leftCtx = rulerLeftEl.getContext('2d');
		if (leftCtx) {
			sizeCanvas(rulerLeftEl, RULER_WIDTH, height, dpr);
			leftCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
			leftCtx.fillStyle = background;
			leftCtx.fillRect(0, 0, RULER_WIDTH, height);
			leftCtx.font = '8px Inter, sans-serif';
			leftCtx.textAlign = 'right';
			leftCtx.textBaseline = 'middle';

			const startWorld = Math.floor((0 - editor.panY) / editor.zoom / step) * step;
			const endWorld = (height - editor.panY) / editor.zoom;
			for (let world = startWorld; world <= endWorld; world += step) {
				for (let index = 1; index < 5; index++) {
					const minorWorld = world + minor * index;
					const minorY = editor.panY + minorWorld * editor.zoom;
					if (minorY < 0 || minorY > height) continue;
					leftCtx.fillStyle = tick;
					leftCtx.fillRect(RULER_WIDTH - 4, Math.round(minorY), 4, 1);
				}
				const y = editor.panY + world * editor.zoom;
				if (y < 0 || y > height) continue;
				leftCtx.fillStyle = tick;
				leftCtx.fillRect(RULER_WIDTH - 8, Math.round(y), 8, 1);
				leftCtx.fillStyle = label;
				leftCtx.fillText(String(world), RULER_WIDTH - 10, y);
			}
			leftCtx.fillStyle = tick;
			leftCtx.fillRect(RULER_WIDTH - 1, 0, 1, height);
		}
	}

	function isTypingTarget(target: EventTarget | null): boolean {
		const element = target as HTMLElement | null;
		if (!element) return false;
		return Boolean(
			element.closest(
				'input, textarea, select, [contenteditable="true"], [role="textbox"]'
			)
		);
	}

	// Widgets that consume arrow keys / space themselves, but should still allow
	// document shortcuts such as Ctrl+Z, Ctrl+C and Ctrl+V.
	function isArrowWidget(target: EventTarget | null): boolean {
		const element = target as HTMLElement | null;
		if (!element) return false;
		return Boolean(
			element.closest(
				'[role="slider"], [role="tab"], [role="checkbox"], [role="radio"], [role="switch"]'
			)
		);
	}

	function isButtonTarget(target: EventTarget | null): boolean {
		const element = target as HTMLElement | null;
		return Boolean(element?.closest('button, a, [role="button"]'));
	}

	function handleKeyDown(e: KeyboardEvent) {
		if (document.querySelector('[role="dialog"]')) return;
		if (document.querySelector('[data-canvas-context-menu]')) return;
		if (
			document.querySelector(
				'[role="menu"], [role="listbox"], [data-slot="dropdown-menu-content"], [data-slot="select-content"]'
			)
		) {
			return;
		}

		if (editor.previewMode) {
			if (e.key === 'Escape') {
				e.preventDefault();
				editor.exitPreview();
			}
			return;
		}

		if (
			e.code === 'Space' &&
			// With the timeline open, Space belongs to animation playback;
			// arming canvas pan here would make the next drag pan instead of move.
			!editor.timelineOpen &&
			!isTypingTarget(e.target) &&
			!isArrowWidget(e.target) &&
			!isButtonTarget(e.target)
		) {
			e.preventDefault();
			if (!spaceDown) spaceDown = true;
			if (!isPanning && !isDraggingNode) cursor = 'grab';
			return;
		}

		if (isTypingTarget(e.target)) return;

		const target = e.target as HTMLElement | null;
		// Keep destructive shortcuts away from focused toolbar controls, but still
		// allow nudging/duplication after selecting a row in the layers panel.
		if (
			(e.key === 'Delete' || e.key === 'Backspace') &&
			target?.closest('button, a') &&
			!target.closest('[data-layer-select]')
		) {
			return;
		}

		const mod = e.ctrlKey || e.metaKey;

		const lowerKey = e.key.toLowerCase();

		if (!mod && !e.altKey) {
			const key = lowerKey;
			if (key === 'v') {
				editor.activeTool = 'select';
				return;
			}
			if (key === 'h') {
				editor.activeTool = 'hand';
				return;
			}
			if (key === 'i') {
				editor.setTool('eyedropper');
				return;
			}
			if (key === 'l') {
				editor.setTool('lasso');
				return;
			}
			if (key === 'w') {
				editor.setTool('wand');
				return;
			}
			if (key === 'f') {
				editor.activeTool = 'frame';
				return;
			}
			if (key === 'r' && e.shiftKey) {
				editor.showRulers = !editor.showRulers;
				return;
			}
			if (key === 'r') {
				editor.activeTool = 'rect';
				return;
			}
			if (key === 't') {
				editor.activeTool = 'text';
				return;
			}
			if (e.code === 'Digit2' && e.shiftKey) {
				e.preventDefault();
				zoomToSelection();
				return;
			}
			if (e.key === 'F2') {
				e.preventDefault();
				if (editor.selectedId) editor.requestRename(editor.selectedId);
				return;
			}
		}

		if (e.key === 'Escape') {
			if (creating) {
				creating = false;
				draft = null;
				intendedParentId = null;
				editor.activeTool = 'select';
				clearGuides();
			} else if (editor.activeTool !== 'select') {
				editor.activeTool = 'select';
			} else {
				editor.selectNode(null);
			}
			return;
		}

		if (e.key === 'Delete' || e.key === 'Backspace') {
			if (editor.timelineOpen && editor.selectedKeyframe) return;
			editor.removeSelected();
		} else if (lowerKey === 'a' && mod) {
			e.preventDefault();
			editor.selectAll();
		} else if (lowerKey === 'g' && mod) {
			e.preventDefault();
			if (e.shiftKey) editor.ungroupSelected();
			else editor.groupSelected();
		} else if (lowerKey === 'l' && mod && e.shiftKey) {
			e.preventDefault();
			editor.toggleSelectionLock();
		} else if (lowerKey === 'z' && mod && !e.shiftKey) {
			e.preventDefault();
			editor.undo();
		} else if ((lowerKey === 'y' && mod) || (lowerKey === 'z' && mod && e.shiftKey)) {
			e.preventDefault();
			editor.redo();
		} else if (lowerKey === 'd' && mod) {
			e.preventDefault();
			if (editor.selectedKeyframe) {
				// Let the timeline own keyframe duplication so it is not applied twice.
				window.dispatchEvent(new CustomEvent('gl-ui:duplicate-keyframe'));
				return;
			}
			editor.duplicateSelected();
		} else if (lowerKey === 'c' && mod) {
			e.preventDefault();
			void editor.copySelected();
		} else if (lowerKey === 'x' && mod) {
			e.preventDefault();
			void editor.cutSelected();
		} else if (lowerKey === 'v' && mod) {
			e.preventDefault();
			void editor.paste();
		} else if ((lowerKey === ']' || lowerKey === '}') && mod) {
			e.preventDefault();
			editor.orderSelection(e.shiftKey ? 'front' : 'forward');
		} else if ((lowerKey === '[' || lowerKey === '{') && mod) {
			e.preventDefault();
			editor.orderSelection(e.shiftKey ? 'back' : 'backward');
		} else if (mod && (e.key === '0' || e.key === '1' || e.key === '=' || e.key === '+' || e.key === '-')) {
			e.preventDefault();
			if (e.key === '0' || e.key === '1') zoomTo(1);
			else zoomTo(editor.zoom * (e.key === '-' ? 1 / 1.2 : 1.2));
		} else if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
			if (isArrowWidget(e.target)) return;
			if (editor.timelineOpen) return;
			const step = e.shiftKey ? 5 : 1;
			const dx =
				e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
			const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
			if (editor.selectedIds.length > 0) {
				e.preventDefault();
				editor.moveSelectedBy(dx, dy);
			}
		}
	}

	function handleWindowBlur() {
		editor.endAnimationGesture();
		editor.endHistoryGesture();
		isPanning = false;
		isDraggingNode = false;
		dragNodeId = null;
		altDrag = null;
		dragDuplicated = false;
		groupResize = null;
		dragKeyframeTarget = null;
		marquee = null;
		marqueeAdditive = false;
		activeHandle = null;
		creating = false;
		draft = null;
		intendedParentId = null;
		spaceDown = false;
		dragTargets = { xs: [], ys: [] };
		hoveredId = null;
		clearGuides();
		cursor = editor.previewMode ? 'grab' : 'default';
	}

	function handleKeyUp(e: KeyboardEvent) {
		if (e.code === 'Space') {
			spaceDown = false;
			if (!isPanning && !isDraggingNode && !activeHandle) {
				if (editor.previewMode) cursor = 'grab';
				else if (editor.activeTool === 'hand' || spaceDown) cursor = 'grab';
				else if (editor.activeTool !== 'select') cursor = 'crosshair';
				else cursor = 'default';
			}
		}
		if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
			editor.endHistoryGesture();
		}
	}

	function handleFitViewEvent() {
		fitView();
	}

	function handleZoomResetEvent() {
		zoomTo(1);
	}

	function handleZoomSelectionEvent() {
		zoomToSelection();
	}

	function handleZoomInEvent() {
		zoomTo(editor.zoom * 1.2);
	}

	function handleZoomOutEvent() {
		zoomTo(editor.zoom / 1.2);
	}

	onMount(() => {
		let destroyed = false;
		const handleFontsLoaded = () => {
			if (!destroyed) requestDraw();
		};
		// Canvas text uses webfonts; repaint once they finish loading so a cold
		// page load does not keep fallback glyphs forever.
		document.fonts?.addEventListener('loadingdone', handleFontsLoaded);
		void document.fonts?.ready.then(handleFontsLoaded);

		if (containerEl) {
			containerWidth = Math.max(1, containerEl.clientWidth);
			containerHeight = Math.max(1, containerEl.clientHeight);
		}
		resizeCanvas();
		const resizeObserver = new ResizeObserver(() => resizeCanvas());
		resizeObserver.observe(containerEl);
		window.addEventListener('keydown', handleKeyDown);
		window.addEventListener('keyup', handleKeyUp);
		window.addEventListener('mousemove', handleMouseMove);
		window.addEventListener('mouseup', handleMouseUp);
		window.addEventListener('blur', handleWindowBlur);
		window.addEventListener('resize', resizeCanvas);
		window.addEventListener('gl-ui:fit-view', handleFitViewEvent);
		window.addEventListener('gl-ui:zoom-to-selection', handleZoomSelectionEvent);
		window.addEventListener('gl-ui:zoom-reset', handleZoomResetEvent);
		window.addEventListener('gl-ui:zoom-in', handleZoomInEvent);
		window.addEventListener('gl-ui:zoom-out', handleZoomOutEvent);

		return () => {
			destroyed = true;
			document.fonts?.removeEventListener('loadingdone', handleFontsLoaded);
			resizeObserver.disconnect();
			window.removeEventListener('keydown', handleKeyDown);
			window.removeEventListener('keyup', handleKeyUp);
			window.removeEventListener('mousemove', handleMouseMove);
			window.removeEventListener('mouseup', handleMouseUp);
			window.removeEventListener('blur', handleWindowBlur);
			window.removeEventListener('resize', resizeCanvas);
			window.removeEventListener('gl-ui:fit-view', handleFitViewEvent);
			window.removeEventListener('gl-ui:zoom-to-selection', handleZoomSelectionEvent);
			window.removeEventListener('gl-ui:zoom-reset', handleZoomResetEvent);
			window.removeEventListener('gl-ui:zoom-in', handleZoomInEvent);
			window.removeEventListener('gl-ui:zoom-out', handleZoomOutEvent);
			window.removeEventListener('pointermove', handleScrollPointerMoveH);
			window.removeEventListener('pointerup', handleScrollPointerUpH);
			window.removeEventListener('pointermove', handleScrollPointerMoveV);
			window.removeEventListener('pointerup', handleScrollPointerUpV);
			if (drawFrame) cancelAnimationFrame(drawFrame);
		};
	});
</script>

<div bind:this={containerEl} class="relative h-full flex-1 select-none overflow-hidden bg-ps-canvas">
	<canvas
		bind:this={canvasEl}
		id="gl-canvas"
		onmousedown={handleMouseDown}
		ondblclick={handleDblClick}
		oncontextmenu={handleContextMenu}
		onwheel={handleWheel}
		style:cursor={cursor}
		class="block h-full w-full outline-none"
		tabindex="0"
		aria-label="UI design canvas. Drag elements to move them, use the handles to resize, scroll to zoom."
	></canvas>

	{#if editor.showRulers && !editor.previewMode}
		<canvas
			bind:this={rulerTopEl}
			class="absolute left-0 top-0 z-[5] h-5 w-full cursor-crosshair"
			aria-label="Top ruler. Click to add a vertical guide."
			onpointerdown={handleTopRulerPointerDown}
		></canvas>
		<canvas
			bind:this={rulerLeftEl}
			class="absolute left-0 top-0 z-[5] h-full w-7 cursor-crosshair"
			aria-label="Left ruler. Click to add a horizontal guide."
			onpointerdown={handleLeftRulerPointerDown}
		></canvas>
		<div
			class="pointer-events-none absolute left-0 top-0 z-[6] h-5 w-7 border-b border-r border-ps-border bg-ps-options"
		></div>
	{/if}

	{#if draft}
		{@const left = editor.panX + draft.x * editor.zoom}
		{@const top = editor.panY + draft.y * editor.zoom}
		<div
			class="pointer-events-none absolute z-20 border border-dashed border-primary bg-primary/10"
			style:left={`${left}px`}
			style:top={`${top}px`}
			style:width={`${draft.width * editor.zoom}px`}
			style:height={`${draft.height * editor.zoom}px`}
		>
			{#if draft.width > 0 && draft.height > 0}
				<span
					class="absolute -bottom-6 left-0 rounded bg-primary px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-primary-foreground shadow"
				>
					{Math.round(draft.width)} × {Math.round(draft.height)}
				</span>
			{/if}
		</div>
	{/if}

	{#if contextMenu}
		<CanvasContextMenu
			x={contextMenu.x}
			y={contextMenu.y}
			items={contextItems}
			onClose={() => (contextMenu = null)}
		/>
	{/if}

	{#if !editor.previewMode}
		<!-- Horizontal scrollbar -->
		<div
			class="absolute bottom-0 z-20 h-3 select-none border-t border-ps-border bg-ps-menubar/80 backdrop-blur-xs"
			style:left={`${rulerLeftOffset}px`}
			style:right="12px"
			onpointerdown={handleTrackPointerDownH}
			onwheel={handleScrollbarWheelH}
			aria-hidden="true"
		>
			<div
				class="absolute top-[2px] h-2 cursor-pointer rounded-full transition-colors hover:bg-foreground/40 active:bg-foreground/60 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-foreground/50 {isDraggingScrollH ? 'bg-foreground/60' : 'bg-foreground/20'}"
				style:left={`${scrollMetrics.thumbLeftPx}px`}
				style:width={`${scrollMetrics.thumbWidthPx}px`}
				onpointerdown={handleThumbPointerDownH}
				tabindex="0"
				role="scrollbar"
				aria-controls="gl-canvas"
				aria-orientation="horizontal"
				aria-valuenow={Math.round(scrollMetrics.fracX * 100)}
				aria-valuemin={0}
				aria-valuemax={100}
				aria-label="Canvas horizontal scrollbar"
			></div>
		</div>

		<!-- Vertical scrollbar -->
		<div
			class="absolute right-0 z-20 w-3 select-none border-l border-ps-border bg-ps-menubar/80 backdrop-blur-xs"
			style:top={`${rulerTopOffset}px`}
			style:bottom="12px"
			onpointerdown={handleTrackPointerDownV}
			onwheel={handleScrollbarWheelV}
			aria-hidden="true"
		>
			<div
				class="absolute left-[2px] w-2 cursor-pointer rounded-full transition-colors hover:bg-foreground/40 active:bg-foreground/60 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-foreground/50 {isDraggingScrollV ? 'bg-foreground/60' : 'bg-foreground/20'}"
				style:top={`${scrollMetrics.thumbTopPx}px`}
				style:height={`${scrollMetrics.thumbHeightPx}px`}
				onpointerdown={handleThumbPointerDownV}
				tabindex="0"
				role="scrollbar"
				aria-controls="gl-canvas"
				aria-orientation="vertical"
				aria-valuenow={Math.round(scrollMetrics.fracY * 100)}
				aria-valuemin={0}
				aria-valuemax={100}
				aria-label="Canvas vertical scrollbar"
			></div>
		</div>

		<!-- Bottom-right corner junction -->
		<div
			class="absolute bottom-0 right-0 z-20 h-3 w-3 border-l border-t border-ps-border bg-ps-menubar/80 backdrop-blur-xs"
			aria-hidden="true"
		></div>
	{/if}

	<div
		class="absolute bottom-5 right-5 z-30 flex select-none items-center gap-0.5 rounded-lg border border-ps-border bg-ps-panel/90 p-0.5 text-ps-text shadow-[var(--ps-shadow)] backdrop-blur-sm"
		role="group"
		aria-label="Zoom controls"
	>
		<button
			type="button"
			class="flex size-6 items-center justify-center rounded-md text-ps-muted transition-colors hover:bg-ps-hover hover:text-ps-text"
			onmousedown={preventMouseFocus}
			onclick={() => zoomTo(editor.zoom / 1.2)}
			title="Zoom out (Ctrl+-)"
			aria-label="Zoom out"
		>
			<ZoomOut class="size-3.5" />
		</button>
		<button
			type="button"
			class="h-6 min-w-12 rounded-md px-1 font-mono text-[11px] tabular-nums text-ps-text transition-colors hover:bg-ps-hover"
			onmousedown={preventMouseFocus}
			onclick={() => zoomTo(1)}
			title="Reset zoom to 100% (Ctrl+0 / Ctrl+1)"
		>
			{Math.round(editor.zoom * 100)}%
		</button>
		<button
			type="button"
			class="flex size-6 items-center justify-center rounded-md text-ps-muted transition-colors hover:bg-ps-hover hover:text-ps-text"
			onmousedown={preventMouseFocus}
			onclick={() => zoomTo(editor.zoom * 1.2)}
			title="Zoom in (Ctrl+=)"
			aria-label="Zoom in"
		>
			<ZoomIn class="size-3.5" />
		</button>
		<span class="mx-0.5 h-3 w-px bg-ps-border"></span>
		<button
			type="button"
			class="flex size-6 items-center justify-center rounded-md text-ps-muted transition-colors hover:bg-ps-hover hover:text-ps-text"
			onmousedown={preventMouseFocus}
			onclick={fitView}
			title="Fit on screen"
			aria-label="Fit on screen"
		>
			<Maximize2 class="size-3.5" />
		</button>
	</div>
</div>
