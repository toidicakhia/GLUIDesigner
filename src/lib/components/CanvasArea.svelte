<script lang="ts">
  import { onMount } from 'svelte';
  import { editor } from '$lib/stores/editor.svelte';
  import { theme } from '$lib/stores/theme.svelte';
  import { CanvasRenderer, type HandleType } from '$lib/canvas/renderer';
  import Button from '$lib/components/ui/button/button.svelte';
  import Separator from '$lib/components/ui/separator/separator.svelte';
  import { ZoomIn, ZoomOut, Maximize2, MousePointer } from '@lucide/svelte';

  let canvasEl: HTMLCanvasElement;
  let containerEl: HTMLDivElement;
  let renderer: CanvasRenderer;

  // Interaction State
  let isPanning = $state(false);
  let isDraggingNode = $state(false);
  let activeHandle = $state<HandleType | null>(null);

  let startMouseX = 0;
  let startMouseY = 0;
  let startNodeX = 0;
  let startNodeY = 0;
  let startNodeW = 0;
  let startNodeH = 0;

  // Current World Mouse Coordinates (Minecraft Coordinates)
  let mcMouseX = $state(0);
  let mcMouseY = $state(0);

  function getCanvasCoords(e: MouseEvent) {
    const rect = canvasEl.getBoundingClientRect();
    const screenX = e.clientX - rect.left;
    const screenY = e.clientY - rect.top;
    const worldX = (screenX - editor.panX) / editor.zoom;
    const worldY = (screenY - editor.panY) / editor.zoom;
    return { screenX, screenY, worldX, worldY };
  }

  function snap(val: number): number {
    if (!editor.snapToGrid) return Math.round(val);
    return Math.round(val / editor.gridSize) * editor.gridSize;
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
      showGrid: editor.showGrid,
      theme: theme.current,
    });
  }

  // Reactive redraw whenever editor state changes
  $effect(() => {
    // Read reactive fields to subscribe
    const _ = [
      editor.nodes,
      editor.selectedId,
      editor.zoom,
      editor.panX,
      editor.panY,
      editor.resolution,
      editor.guiScale,
      editor.showGrid,
      editor.snapToGrid,
      theme.current,
    ];
    requestDraw();
  });

  function resizeCanvas() {
    if (!canvasEl || !containerEl) return;
    const dpr = window.devicePixelRatio || 1;
    const width = containerEl.clientWidth;
    const height = containerEl.clientHeight;

    canvasEl.width = width * dpr;
    canvasEl.height = height * dpr;
    canvasEl.style.width = `${width}px`;
    canvasEl.style.height = `${height}px`;

    const ctx = canvasEl.getContext('2d');
    if (ctx) {
      ctx.scale(dpr, dpr);
      renderer = new CanvasRenderer(ctx);
      requestDraw();
    }
  }

  function handleMouseDown(e: MouseEvent) {
    const { worldX, worldY } = getCanvasCoords(e);
    startMouseX = e.clientX;
    startMouseY = e.clientY;

    // Pan with Middle Click or Alt + Drag
    if (e.button === 1 || (e.button === 0 && e.altKey)) {
      isPanning = true;
      return;
    }

    if (e.button !== 0) return;

    // Hit test elements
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
      return;
    }

    const selected = editor.selectedNode;
    if (!selected) return;

    const dx = (e.clientX - startMouseX) / editor.zoom;
    const dy = (e.clientY - startMouseY) / editor.zoom;

    if (isDraggingNode && !selected.locked) {
      const newX = snap(startNodeX + dx);
      const newY = snap(startNodeY + dy);
      editor.moveNode(selected.id, newX, newY);
    } else if (activeHandle && !selected.locked) {
      editor.updateNode(selected.id, (n) => {
        let x = startNodeX;
        let y = startNodeY;
        let w = startNodeW;
        let h = startNodeH;

        if (activeHandle?.includes('r')) w = Math.max(10, snap(startNodeW + dx));
        if (activeHandle?.includes('b')) h = Math.max(10, snap(startNodeH + dy));
        if (activeHandle?.includes('l')) {
          const rawW = startNodeW - dx;
          if (rawW > 10) {
            w = snap(rawW);
            x = startNodeX + (startNodeW - w);
          }
        }
        if (activeHandle?.includes('t')) {
          const rawH = startNodeH - dy;
          if (rawH > 10) {
            h = snap(rawH);
            y = startNodeY + (startNodeH - h);
          }
        }

        n.transform.x = x;
        n.transform.y = y;
        n.transform.width = w;
        n.transform.height = h;
      });
    }
  }

  function handleMouseUp() {
    isPanning = false;
    isDraggingNode = false;
    activeHandle = null;
  }

  function handleWheel(e: WheelEvent) {
    e.preventDefault();
    const { screenX, screenY } = getCanvasCoords(e);
    const zoomFactor = e.deltaY < 0 ? 1.1 : 0.9;
    const newZoom = Math.min(Math.max(editor.zoom * zoomFactor, 0.2), 4.0);

    // Zoom centered on cursor
    editor.panX = screenX - (screenX - editor.panX) * (newZoom / editor.zoom);
    editor.panY = screenY - (screenY - editor.panY) * (newZoom / editor.zoom);
    editor.zoom = newZoom;
  }

  function handleKeyDown(e: KeyboardEvent) {
    if (document.querySelector('[role="dialog"]')) return;

    const target = e.target as HTMLElement | null;
    if (target?.closest('input, textarea, select, [contenteditable="true"], [role="slider"], [role="tab"], [role="checkbox"], [role="radio"]')) {
      return;
    }
    // Keep destructive shortcuts away from focused toolbar controls, but still
    // allow nudging/duplication after selecting a row in the layers panel.
    if ((e.key === 'Delete' || e.key === 'Backspace') && target?.closest('button, a')) {
      return;
    }

    if (e.key === 'Delete' || e.key === 'Backspace') {
      if (editor.selectedId) {
        editor.removeNode(editor.selectedId);
      }
    } else if (e.key === 'z' && (e.ctrlKey || e.metaKey) && !e.shiftKey) {
      e.preventDefault();
      editor.undo();
    } else if ((e.key === 'y' && (e.ctrlKey || e.metaKey)) || (e.key === 'z' && (e.ctrlKey || e.metaKey) && e.shiftKey)) {
      e.preventDefault();
      editor.redo();
    } else if (e.key === 'd' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      if (editor.selectedId) editor.duplicateNode(editor.selectedId);
    } else if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
      if (editor.selectedNode && !editor.selectedNode.locked) {
        e.preventDefault();
        const step = e.shiftKey ? 5 : 1;
        const x = editor.selectedNode.transform.x + (e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0);
        const y = editor.selectedNode.transform.y + (e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0);
        editor.moveNode(editor.selectedNode.id, x, y);
      }
    }
  }

  function resetView() {
    editor.zoom = 1;
    editor.panX = 80;
    editor.panY = 60;
  }

  onMount(() => {
    resizeCanvas();
    const resizeObserver = new ResizeObserver(() => resizeCanvas());
    resizeObserver.observe(containerEl);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('mouseup', handleMouseUp);

    return () => {
      resizeObserver.disconnect();
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  });
</script>

<div
  bind:this={containerEl}
  class="relative h-full flex-1 select-none overflow-hidden bg-muted/20"
>
  <canvas
    bind:this={canvasEl}
    onmousedown={handleMouseDown}
    onmousemove={handleMouseMove}
    onmouseup={handleMouseUp}
    onwheel={handleWheel}
    class="block h-full w-full {isPanning ? 'cursor-grabbing' : 'cursor-default'}"
  ></canvas>

  <!-- Viewport status -->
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
        {Math.round(editor.resolution.width / (typeof editor.guiScale === 'number' ? editor.guiScale : 2))}×{Math.round(editor.resolution.height / (typeof editor.guiScale === 'number' ? editor.guiScale : 2))}
      </span>
    </div>

    <Separator orientation="vertical" class="mx-0.5 h-4 self-center" />

    <div class="flex items-center gap-0.5 pl-0.5">
      <Button
        variant="ghost"
        size="icon-xs"
        onclick={() => (editor.zoom = Math.max(0.2, editor.zoom - 0.1))}
        title="Zoom out"
      >
        <ZoomOut class="size-3.5" />
      </Button>

      <span class="w-10 text-center font-mono text-[11px] tabular-nums text-foreground">
        {Math.round(editor.zoom * 100)}%
      </span>

      <Button
        variant="ghost"
        size="icon-xs"
        onclick={() => (editor.zoom = Math.min(4.0, editor.zoom + 0.1))}
        title="Zoom in"
      >
        <ZoomIn class="size-3.5" />
      </Button>

      <Button variant="ghost" size="icon-xs" onclick={resetView} title="Reset view">
        <Maximize2 class="size-3.5" />
      </Button>
    </div>
  </div>
</div>

