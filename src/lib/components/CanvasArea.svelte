<script lang="ts">
	import { onMount } from 'svelte';
	import { editor } from '$lib/stores/editor.svelte';
	import { theme } from '$lib/stores/theme.svelte';
	import { CanvasRenderer, type HandleType } from '$lib/canvas/renderer';
	import Button from '$lib/components/ui/button/button.svelte';
	import Separator from '$lib/components/ui/separator/separator.svelte';
	import { ZoomIn, ZoomOut, Maximize2, MousePointer, X } from '@lucide/svelte';

	let canvasEl: HTMLCanvasElement;
	let containerEl: HTMLDivElement;
	let renderer: CanvasRenderer | null = null;

	let isPanning = $state(false);
	let isDraggingNode = $state(false);
	let activeHandle = $state<HandleType | null>(null);
	let spaceDown = $state(false);
	let cursor = $state('default');

	let startMouseX = 0;
	let startMouseY = 0;
	let startNodeX = 0;
	let startNodeY = 0;
	let startNodeW = 0;
	let startNodeH = 0;

	let mcMouseX = $state(0);
	let mcMouseY = $state(0);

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

	function requestDraw() {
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
			showSelection: !editor.previewMode,
		});
	}

	$effect(() => {
		void editor.nodes;
		void editor.selectedId;
		void editor.zoom;
		void editor.panX;
		void editor.panY;
		void editor.resolution;
		void editor.guiScale;
		void editor.showGrid;
		void editor.gridSize;
		void editor.previewMode;
		void theme.current;
		requestDraw();
	});

	function resizeCanvas() {
		if (!canvasEl || !containerEl) return;
		const dpr = window.devicePixelRatio || 1;
		const width = Math.max(1, containerEl.clientWidth);
		const height = Math.max(1, containerEl.clientHeight);

		canvasEl.width = Math.round(width * dpr);
		canvasEl.height = Math.round(height * dpr);
		canvasEl.style.width = `${width}px`;
		canvasEl.style.height = `${height}px`;

		const ctx = canvasEl.getContext('2d');
		if (ctx) {
			ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
			renderer = new CanvasRenderer(ctx);
			requestDraw();
		}
	}

	function updateHoverCursor(e: MouseEvent) {
		if (!renderer || isPanning || isDraggingNode || activeHandle) return;
		if (spaceDown) {
			cursor = 'grab';
			return;
		}
		if (editor.previewMode) {
			cursor = 'grab';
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

	function handleMouseDown(e: MouseEvent) {
		const { worldX, worldY } = getCanvasCoords(e);
		startMouseX = e.clientX;
		startMouseY = e.clientY;

		if (e.button === 1 || (e.button === 0 && (e.altKey || spaceDown))) {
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

		const selected = editor.selectedNode;
		const hit = renderer.hitTest(editor.nodes, selected, worldX, worldY, editor.zoom);

		if (hit.handle) {
			activeHandle = hit.handle;
			if (selected) {
				startNodeX = selected.transform.x;
				startNodeY = selected.transform.y;
				startNodeW = selected.transform.width;
				startNodeH = selected.transform.height;
			}
		} else if (hit.node) {
			editor.selectNode(hit.node.id);
			if (!hit.node.locked) {
				isDraggingNode = true;
				startNodeX = hit.node.transform.x;
				startNodeY = hit.node.transform.y;
			}
		} else {
			editor.selectNode(null);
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

		const selected = editor.selectedNode;
		if (!selected) {
			updateHoverCursor(e);
			return;
		}

		const dx = (e.clientX - startMouseX) / editor.zoom;
		const dy = (e.clientY - startMouseY) / editor.zoom;

		if (isDraggingNode && !selected.locked) {
			editor.moveNode(selected.id, snap(startNodeX + dx), snap(startNodeY + dy));
			cursor = 'grabbing';
			return;
		}

		if (activeHandle && !selected.locked) {
			const MIN_SIZE = 2;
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

	function handleMouseUp() {
		isPanning = false;
		isDraggingNode = false;
		activeHandle = null;
		cursor = spaceDown ? 'grab' : 'default';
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
		const padding = 96;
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
			element.closest('[role="slider"], [role="tab"], [role="checkbox"], [role="radio"], [role="switch"]')
		);
	}

	function handleKeyDown(e: KeyboardEvent) {
		if (document.querySelector('[role="dialog"]')) return;

		if (e.code === 'Space' && !isTypingTarget(e.target) && !isArrowWidget(e.target)) {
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

		if (e.key === 'Escape') {
			if (editor.previewMode) editor.previewMode = false;
			else editor.selectNode(null);
			return;
		}

		if (e.key === 'Delete' || e.key === 'Backspace') {
			if (editor.selectedId) editor.removeNode(editor.selectedId);
		} else if (e.key === 'z' && mod && !e.shiftKey) {
			e.preventDefault();
			editor.undo();
		} else if ((e.key === 'y' && mod) || (e.key === 'z' && mod && e.shiftKey)) {
			e.preventDefault();
			editor.redo();
		} else if (e.key === 'd' && mod) {
			e.preventDefault();
			if (editor.selectedId) editor.duplicateNode(editor.selectedId);
		} else if (e.key === 'c' && mod) {
			e.preventDefault();
			void editor.copySelected();
		} else if (e.key === 'x' && mod) {
			e.preventDefault();
			void editor.cutSelected();
		} else if (e.key === 'v' && mod) {
			e.preventDefault();
			void editor.paste();
		} else if (e.key === ']' && mod) {
			e.preventDefault();
			if (editor.selectedId) {
				if (e.shiftKey) editor.bringToFront(editor.selectedId);
				else editor.bringForward(editor.selectedId);
			}
		} else if (e.key === '[' && mod) {
			e.preventDefault();
			if (editor.selectedId) {
				if (e.shiftKey) editor.sendToBack(editor.selectedId);
				else editor.sendBackward(editor.selectedId);
			}
		} else if (mod && (e.key === '0' || e.key === '=' || e.key === '+' || e.key === '-')) {
			e.preventDefault();
			if (e.key === '0') zoomTo(1);
			else zoomTo(editor.zoom * (e.key === '-' ? 1 / 1.2 : 1.2));
		} else if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
			if (isArrowWidget(e.target)) return;
			const selected = editor.selectedNode;
			if (selected && !selected.locked) {
				e.preventDefault();
				const step = e.shiftKey ? 5 : 1;
				const x =
					selected.transform.x +
					(e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0);
				const y =
					selected.transform.y +
					(e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0);
				editor.moveNode(selected.id, x, y);
			}
		}
	}

	function handleWindowBlur() {
		isPanning = false;
		isDraggingNode = false;
		activeHandle = null;
		spaceDown = false;
		cursor = 'default';
	}

	function handleKeyUp(e: KeyboardEvent) {
		if (e.code === 'Space') {
			spaceDown = false;
			if (!isPanning && !isDraggingNode && !activeHandle) cursor = 'default';
		}
	}

	function handleGridSizeChange(e: Event) {
		const value = Number((e.target as HTMLSelectElement).value);
		if (Number.isFinite(value)) editor.gridSize = Math.min(100, Math.max(1, value));
	}

	onMount(() => {
		resizeCanvas();
		const resizeObserver = new ResizeObserver(() => resizeCanvas());
		resizeObserver.observe(containerEl);
		window.addEventListener('keydown', handleKeyDown);
		window.addEventListener('keyup', handleKeyUp);
		window.addEventListener('mousemove', handleMouseMove);
		window.addEventListener('mouseup', handleMouseUp);
		window.addEventListener('blur', handleWindowBlur);
		window.addEventListener('resize', resizeCanvas);

		return () => {
			resizeObserver.disconnect();
			window.removeEventListener('keydown', handleKeyDown);
			window.removeEventListener('keyup', handleKeyUp);
			window.removeEventListener('mousemove', handleMouseMove);
			window.removeEventListener('mouseup', handleMouseUp);
			window.removeEventListener('blur', handleWindowBlur);
			window.removeEventListener('resize', resizeCanvas);
		};
	});
</script>

<div bind:this={containerEl} class="relative h-full flex-1 select-none overflow-hidden bg-muted/20">
	<canvas
		bind:this={canvasEl}
		onmousedown={handleMouseDown}
		onwheel={handleWheel}
		style:cursor={cursor}
		class="block h-full w-full outline-none"
		tabindex="0"
		aria-label="UI design canvas. Drag elements to move them, use the handles to resize, scroll to zoom."
	></canvas>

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
			class="absolute bottom-3 left-3 z-10 flex h-8 items-center rounded-md border border-border bg-background/90 px-1 shadow-sm backdrop-blur"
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
</div>
