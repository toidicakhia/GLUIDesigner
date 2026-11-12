<script lang="ts">
	import { onMount } from 'svelte';
	import { editor } from '$lib/stores/editor.svelte';
	import { theme } from '$lib/stores/theme.svelte';
	import type { UINode } from '$lib/types/schema';
	import { CanvasRenderer, type HandleType } from '$lib/canvas/renderer';
	import Button from '$lib/components/ui/button/button.svelte';
	import Separator from '$lib/components/ui/separator/separator.svelte';
	import CanvasContextMenu from '$lib/components/CanvasContextMenu.svelte';
	import type { ContextMenuItem } from '$lib/types/contextMenu';
	import { downloadDataUrl, rasterizeSvg } from '$lib/utils/svg';
	import { ZoomIn, ZoomOut, Maximize2, MousePointer, Pause, Play, X } from '@lucide/svelte';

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

	let draft = $state<Draft | null>(null);
	let marquee = $state<Marquee | null>(null);
	let marqueeAdditive = false;
	let dragNodeId: string | null = null;
	let contextMenu = $state<{ x: number; y: number } | null>(null);
	let guides = $state<{ x: number | null; y: number | null }>({ x: null, y: null });

	let creating = false;
	let draftStartX = 0;
	let draftStartY = 0;
	let intendedParentId: string | null = null;
	let dragTargets: SnapTargets = { xs: [], ys: [] };

	let startMouseX = 0;
	let startMouseY = 0;
	let startNodeX = 0;
	let startNodeY = 0;
	let startNodeW = 0;
	let startNodeH = 0;

	let mcMouseX = $state(0);
	let mcMouseY = $state(0);
	let animationTime = 0;
	let animationFrame = 0;

	const RULER_HEIGHT = 20;
	const RULER_WIDTH = 28;

	const HANDLE_CURSORS: Record<HandleType, string> = {
		tl: 'nwse-resize',
		br: 'nwse-resize',
		tr: 'nesw-resize',
		bl: 'nesw-resize',
		t: 'ns-resize',
		b: 'ns-resize',
		l: 'ew-resize',
		r: 'ew-resize',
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
			showGrid: editor.showGrid && !editor.previewMode,
			gridSize: editor.gridSize,
			theme: theme.current,
			showSelection: !editor.previewMode && !editor.animationPreview,
			selectedIds: editor.selectedIds,
			marquee,
			guides,
			animationTime,
			animationActive: editor.previewMode || editor.animationPreview,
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
		void guides;
		void theme.current;
		requestDraw();
	});

	$effect(() => {
		if (!editor.smartGuides || editor.activeTool !== 'select') clearGuides();
	});

	$effect(() => {
		// Animation playback drives its own frame loop so static editing keeps
		// using the cheaper on-demand render path.
		const active = editor.previewMode || editor.animationPreview;
		if (!active) {
			animationTime = 0;
			requestDraw();
			return;
		}

		const startedAt = performance.now();
		animationTime = 0;
		const tick = (now: number) => {
			animationTime = now - startedAt;
			drawNow();
			animationFrame = requestAnimationFrame(tick);
		};
		animationFrame = requestAnimationFrame(tick);

		return () => {
			if (animationFrame) cancelAnimationFrame(animationFrame);
			animationFrame = 0;
		};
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
		void editor.zoom;
		void editor.panX;
		void editor.panY;
		void theme.current;
		void editor.previewMode;
		drawRulers();
	});

	function resizeCanvas() {
		if (!canvasEl || !containerEl) return;
		const dpr = window.devicePixelRatio || 1;
		const width = Math.max(1, containerEl.clientWidth);
		const height = Math.max(1, containerEl.clientHeight);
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
			cursor = 'grab';
			return;
		}
		if (editor.activeTool !== 'select') {
			cursor = 'crosshair';
			return;
		}
		const { worldX, worldY } = getCanvasCoords(e);
		const hit = renderer.hitTest(
			editor.nodes,
			editor.selectedNode,
			worldX,
			worldY,
			editor.zoom
		);
		if (hit.handle) cursor = HANDLE_CURSORS[hit.handle];
		else if (hit.node) cursor = hit.node.locked ? 'default' : 'move';
		else cursor = 'default';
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
			(node) => node.group === true && !node.locked
		);
		const allLocked = topLevel.length > 0 && topLevel.every((node) => node.locked);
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
		const hit = renderer.hitTest(
			editor.nodes,
			editor.selectedNode,
			worldX,
			worldY,
			editor.zoom
		);
		if (hit.node) {
			if (!editor.selectedIds.includes(hit.node.id)) {
				editor.selectNode(hit.node.id);
			}
		} else {
			editor.clearSelection();
		}
		contextMenu = { x: event.clientX, y: event.clientY };
	}

	function handleMouseDown(e: MouseEvent) {
		const { worldX, worldY } = getCanvasCoords(e);
		startMouseX = e.clientX;
		startMouseY = e.clientY;

		if (
			e.button === 1 ||
			(e.button === 0 && (e.altKey || spaceDown)) ||
			(e.button === 0 && editor.activeTool === 'hand' && !editor.previewMode)
		) {
			e.preventDefault();
			isPanning = true;
			cursor = 'grabbing';
			return;
		}

		if (editor.previewMode) {
			if (e.button === 0) {
				isPanning = true;
				cursor = 'grabbing';
			}
			return;
		}

		if (e.button !== 0 || !renderer) return;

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

		const selected = editor.selectedNode;
		const hit = renderer.hitTest(editor.nodes, selected, worldX, worldY, editor.zoom);
		const additive = e.shiftKey || e.metaKey || e.ctrlKey;

		if (hit.handle) {
			activeHandle = hit.handle;
			if (selected) {
				startNodeX = selected.transform.x;
				startNodeY = selected.transform.y;
				startNodeW = selected.transform.width;
				startNodeH = selected.transform.height;
			}
		} else if (hit.node) {
			if (additive) {
				editor.selectNode(hit.node.id, true);
				return;
			}
			if (editor.selectedIds.includes(hit.node.id)) {
				if (editor.selectedId !== hit.node.id) {
					editor.setSelection(editor.selectedIds, hit.node.id);
				}
			} else {
				editor.selectNode(hit.node.id);
			}
			dragNodeId = hit.node.id;
			if (!hit.node.locked) {
				isDraggingNode = true;
				startNodeX = hit.node.transform.x;
				startNodeY = hit.node.transform.y;
				dragTargets = collectSnapTargets(editor.topLevelSelectedNodes());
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
		const { worldX, worldY } = getCanvasCoords(e);
		mcMouseX = Math.round(worldX);
		mcMouseY = Math.round(worldY);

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
		const dragNode = dragNodeId ? editor.findNode(dragNodeId) : selected;

		if (isDraggingNode && dragNode && !dragNode.locked) {
			const targetX = startNodeX + dx;
			const targetY = startNodeY + dy;
			if (editor.smartGuides) {
				const snapped = snapWithTargets(dragNode, targetX, targetY);
				editor.moveSelectedBy(
					Math.round(snapped.x - dragNode.transform.x),
					Math.round(snapped.y - dragNode.transform.y)
				);
				guides = snapped.guides;
			} else {
				editor.moveSelectedBy(
					Math.round(snap(targetX) - dragNode.transform.x),
					Math.round(snap(targetY) - dragNode.transform.y)
				);
				clearGuides();
			}
			cursor = 'grabbing';
			return;
		}

		if (activeHandle && !selected.locked) {
			const MIN_SIZE = 2;
			clearGuides();
			editor.updateNode(selected.id, (node) => {
				let x = startNodeX;
				let y = startNodeY;
				let w = startNodeW;
				let h = startNodeH;

				if (activeHandle?.includes('r')) {
					const right = snap(startNodeX + startNodeW + dx);
					w = Math.max(MIN_SIZE, right - startNodeX);
				}
				if (activeHandle?.includes('b')) {
					const bottom = snap(startNodeY + startNodeH + dy);
					h = Math.max(MIN_SIZE, bottom - startNodeY);
				}
				if (activeHandle?.includes('l')) {
					const right = startNodeX + startNodeW;
					x = Math.min(right - MIN_SIZE, snap(startNodeX + dx));
					w = right - x;
				}
				if (activeHandle?.includes('t')) {
					const bottom = startNodeY + startNodeH;
					y = Math.min(bottom - MIN_SIZE, snap(startNodeY + dy));
					h = bottom - y;
				}

				node.transform.x = x;
				node.transform.y = y;
				node.transform.width = w;
				node.transform.height = h;
			});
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
		if (creating) finishDraft();
		if (marquee) {
			editor.selectInRect(marquee, marqueeAdditive);
			marquee = null;
			marqueeAdditive = false;
		}
		editor.endHistoryGesture();
		isPanning = false;
		isDraggingNode = false;
		dragNodeId = null;
		activeHandle = null;
		dragTargets = { xs: [], ys: [] };
		clearGuides();
		cursor = spaceDown ? 'grab' : editor.activeTool !== 'select' ? 'crosshair' : 'default';
	}

	function handleDblClick(e: MouseEvent) {
		if (e.button !== 0 || !renderer || editor.previewMode) return;
		const { worldX, worldY } = getCanvasCoords(e);
		const hit = renderer.hitTest(editor.nodes, editor.selectedNode, worldX, worldY, editor.zoom);
		if (hit.node) {
			editor.selectNode(hit.node.id);
			editor.showRightSidebar = true;
		}
	}

	function handleWheel(e: WheelEvent) {
		e.preventDefault();
		const { screenX, screenY } = getCanvasCoords(e);
		const factor = e.deltaY < 0 ? 1.1 : 1 / 1.1;
		const newZoom = Math.min(Math.max(editor.zoom * factor, 0.2), 4);

		editor.panX = screenX - (screenX - editor.panX) * (newZoom / editor.zoom);
		editor.panY = screenY - (screenY - editor.panY) * (newZoom / editor.zoom);
		editor.zoom = newZoom;
	}

	function zoomTo(newZoom: number) {
		if (!containerEl) return;
		const target = Math.min(Math.max(newZoom, 0.2), 4);
		const cx = containerEl.clientWidth / 2;
		const cy = containerEl.clientHeight / 2;
		editor.panX = cx - (cx - editor.panX) * (target / editor.zoom);
		editor.panY = cy - (cy - editor.panY) * (target / editor.zoom);
		editor.zoom = target;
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
				0.2
			),
			4
		);
		editor.zoom = Math.round(zoom * 100) / 100;
		editor.panX = (containerEl.clientWidth - screen.width * editor.zoom) / 2;
		editor.panY = (containerEl.clientHeight - screen.height * editor.zoom) / 2;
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

	function drawRulers() {
		if (!editor.showRulers || editor.previewMode || !containerEl) return;
		if (!rulerTopEl || !rulerLeftEl) return;

		const dpr = window.devicePixelRatio || 1;
		const width = Math.max(1, containerEl.clientWidth);
		const height = Math.max(1, containerEl.clientHeight);
		const step = chooseRulerStep(editor.zoom);
		const minor = step / 5;
		const dark = theme.current === 'dark';

		const background = dark ? 'rgba(18, 18, 18, 0.94)' : 'rgba(250, 250, 250, 0.96)';
		const tick = dark ? 'rgba(255, 255, 255, 0.28)' : 'rgba(0, 0, 0, 0.22)';
		const label = dark ? 'rgba(255, 255, 255, 0.55)' : 'rgba(0, 0, 0, 0.55)';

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
			e.code === 'Space' &&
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

		// Preview is a read-only view: keep zoom and exit shortcuts, block
		// everything that could mutate the document.
		if (editor.previewMode) {
			if (e.key === 'Escape') {
				editor.previewMode = false;
				return;
			}
			if (mod && (e.key === '0' || e.key === '=' || e.key === '+' || e.key === '-')) {
				e.preventDefault();
				if (e.key === '0') zoomTo(1);
				else zoomTo(editor.zoom * (e.key === '-' ? 1 / 1.2 : 1.2));
			}
			return;
		}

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
		}

		if (e.key === 'Escape') {
			if (creating) {
				creating = false;
				draft = null;
				intendedParentId = null;
				editor.activeTool = 'select';
				clearGuides();
			} else if (editor.previewMode) {
				editor.previewMode = false;
			} else if (editor.activeTool !== 'select') {
				editor.activeTool = 'select';
			} else {
				editor.selectNode(null);
			}
			return;
		}

		if (e.key === 'Delete' || e.key === 'Backspace') {
			editor.removeSelected();
		} else if (lowerKey === 'a' && mod) {
			e.preventDefault();
			editor.selectAll();
		} else if (lowerKey === 'g' && mod) {
			e.preventDefault();
			if (e.shiftKey) editor.ungroupSelected();
			else editor.groupSelected();
		} else if (lowerKey === 'z' && mod && !e.shiftKey) {
			e.preventDefault();
			editor.undo();
		} else if ((lowerKey === 'y' && mod) || (lowerKey === 'z' && mod && e.shiftKey)) {
			e.preventDefault();
			editor.redo();
		} else if (lowerKey === 'd' && mod) {
			e.preventDefault();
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
		} else if (mod && (e.key === '0' || e.key === '=' || e.key === '+' || e.key === '-')) {
			e.preventDefault();
			if (e.key === '0') zoomTo(1);
			else zoomTo(editor.zoom * (e.key === '-' ? 1 / 1.2 : 1.2));
		} else if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
			if (isArrowWidget(e.target)) return;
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
		editor.endHistoryGesture();
		isPanning = false;
		isDraggingNode = false;
		dragNodeId = null;
		marquee = null;
		marqueeAdditive = false;
		activeHandle = null;
		creating = false;
		draft = null;
		intendedParentId = null;
		spaceDown = false;
		dragTargets = { xs: [], ys: [] };
		clearGuides();
		cursor = 'default';
	}

	function handleKeyUp(e: KeyboardEvent) {
		if (e.code === 'Space') {
			spaceDown = false;
			if (!isPanning && !isDraggingNode && !activeHandle) {
				if (editor.activeTool === 'hand' || spaceDown) cursor = 'grab';
				else if (editor.activeTool !== 'select') cursor = 'crosshair';
				else cursor = 'default';
			}
		}
		if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
			editor.endHistoryGesture();
		}
	}

	function handleGridSizeChange(e: Event) {
		const value = Number((e.target as HTMLSelectElement).value);
		if (Number.isFinite(value)) editor.gridSize = Math.min(100, Math.max(1, value));
	}

	function handleFitViewEvent() {
		fitView();
	}

	function handleZoomResetEvent() {
		zoomTo(1);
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
		window.addEventListener('gl-ui:zoom-reset', handleZoomResetEvent);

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
			window.removeEventListener('gl-ui:zoom-reset', handleZoomResetEvent);
			if (drawFrame) cancelAnimationFrame(drawFrame);
		};
	});
</script>

<div bind:this={containerEl} class="relative h-full flex-1 select-none overflow-hidden bg-muted/20">
	<canvas
		bind:this={canvasEl}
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
			class="pointer-events-none absolute left-0 top-0 z-[5] h-5 w-full"
			aria-hidden="true"
		></canvas>
		<canvas
			bind:this={rulerLeftEl}
			class="pointer-events-none absolute left-0 top-0 z-[5] h-full w-7"
			aria-hidden="true"
		></canvas>
		<div
			class="pointer-events-none absolute left-0 top-0 z-[6] h-5 w-7 border-b border-r border-border bg-background/95"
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

	{#if editor.previewMode}
		<div
			class="pointer-events-none absolute left-3 top-3 z-10 flex h-7 items-center gap-1.5 rounded-md border border-border bg-background/90 px-2.5 text-[11px] text-muted-foreground shadow-sm backdrop-blur"
		>
			<span class="size-1.5 rounded-full bg-emerald-500"></span>
			Live preview
			<span class="font-mono tabular-nums text-foreground">
				{editor.scaledResolution.width}×{editor.scaledResolution.height}
			</span>
		</div>
		<Button
			variant="outline"
			size="sm"
			onclick={() => (editor.previewMode = false)}
			class="absolute right-3 top-3 z-10 h-7 gap-1.5 bg-background/90 text-xs shadow-sm backdrop-blur"
		>
			<X class="size-3.5" />
			Exit preview
			<span class="font-mono text-[10px] text-muted-foreground">Esc</span>
		</Button>
	{:else}
		<div
			class="absolute bottom-3 left-1/2 z-10 flex h-8 -translate-x-1/2 items-center rounded-md border border-border bg-background/90 px-1 shadow-sm backdrop-blur"
		>
			<div class="flex items-center gap-1.5 px-2 text-muted-foreground">
				<MousePointer class="size-3" />
				<span class="font-mono text-[11px] tabular-nums text-foreground">
					{mcMouseX}, {mcMouseY}
				</span>
			</div>

			<Separator orientation="vertical" class="mx-0.5 h-4 self-center" />

			<div class="px-2 text-[11px] text-muted-foreground">
				Scaled
				<span class="ml-1 font-mono tabular-nums text-foreground">
					{editor.scaledResolution.width}×{editor.scaledResolution.height}
				</span>
				{#if editor.guiScale === 'auto'}
					<span class="ml-1 text-muted-foreground/70">({editor.scaledResolution.scale}x auto)</span>
				{/if}
			</div>

			<Separator orientation="vertical" class="mx-0.5 h-4 self-center" />

			<label class="flex items-center gap-1 px-2 text-[11px] text-muted-foreground">
				Grid
				<select
					value={editor.gridSize}
					onchange={handleGridSizeChange}
					class="h-6 rounded-[5px] border border-transparent bg-transparent px-1 font-mono text-[11px] tabular-nums text-foreground outline-none transition-colors hover:bg-accent focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50"
					title="Grid size"
				>
					{#each [5, 10, 20, 40] as size}
						<option value={size} class="bg-popover text-popover-foreground">{size}</option>
					{/each}
				</select>
			</label>

			<Separator orientation="vertical" class="mx-0.5 h-4 self-center" />

			<Button
				variant={editor.animationPreview ? 'secondary' : 'ghost'}
				size="icon-xs"
				onclick={() => (editor.animationPreview = !editor.animationPreview)}
				title={editor.animationPreview ? 'Pause animations' : 'Play animations'}
				aria-label={editor.animationPreview ? 'Pause animations' : 'Play animations'}
			>
				{#if editor.animationPreview}
					<Pause class="size-3.5" />
				{:else}
					<Play class="size-3.5" />
				{/if}
			</Button>

			<Separator orientation="vertical" class="mx-0.5 h-4 self-center" />

			<div class="flex items-center gap-0.5 pl-0.5">
				<Button
					variant="ghost"
					size="icon-xs"
					onclick={() => zoomTo(editor.zoom / 1.2)}
					title="Zoom out (Ctrl+-)"
				>
					<ZoomOut class="size-3.5" />
				</Button>

				<button
					onclick={() => zoomTo(1)}
					class="w-10 rounded-sm text-center font-mono text-[11px] tabular-nums text-foreground transition-colors hover:text-muted-foreground"
					title="Reset zoom to 100% (Ctrl+0)"
				>
					{Math.round(editor.zoom * 100)}%
				</button>

				<Button
					variant="ghost"
					size="icon-xs"
					onclick={() => zoomTo(editor.zoom * 1.2)}
					title="Zoom in (Ctrl+=)"
				>
					<ZoomIn class="size-3.5" />
				</Button>

				<Button variant="ghost" size="icon-xs" onclick={fitView} title="Fit screen">
					<Maximize2 class="size-3.5" />
				</Button>
			</div>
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
</div>
