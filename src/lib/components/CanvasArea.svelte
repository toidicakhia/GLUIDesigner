<script lang="ts">
  import { onMount } from 'svelte';
  import { editor } from '$lib/stores/editor.svelte';
  import { CanvasRenderer, type HandleType } from '$lib/canvas/renderer';
  import { ZoomIn, ZoomOut, Maximize2, MousePointer } from 'lucide-svelte';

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

    // Pan with Middle Click or Space Key
    if (e.button === 1 || e.spaceKey || (e.button === 0 && e.altKey)) {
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
      editor.updateNode(selected.id, (n) => {
        n.transform.x = newX;
        n.transform.y = newY;
      });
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
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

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
        editor.updateNode(editor.selectedNode.id, (n) => {
          if (e.key === 'ArrowUp') n.transform.y -= step;
          if (e.key === 'ArrowDown') n.transform.y += step;
          if (e.key === 'ArrowLeft') n.transform.x -= step;
          if (e.key === 'ArrowRight') n.transform.x += step;
        });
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

    return () => {
      resizeObserver.disconnect();
      window.removeEventListener('keydown', handleKeyDown);
    };
  });
</script>

<div
  bind:this={containerEl}
  class="flex-1 h-full relative overflow-hidden bg-[#07070a] select-none"
>
  <canvas
    bind:this={canvasEl}
    onmousedown={handleMouseDown}
    onmousemove={handleMouseMove}
    onmouseup={handleMouseUp}
    onwheel={handleWheel}
    class="w-full h-full block cursor-default"
  ></canvas>

  <!-- Bottom Floating Viewport Controls -->
  <div class="absolute bottom-3 left-4 flex items-center gap-2 bg-card/90 backdrop-blur-md px-3 py-1.5 rounded-lg border border-border shadow-lg text-xs z-10">
    <div class="flex items-center gap-1.5 text-muted-foreground pr-2 border-r border-border">
      <MousePointer class="w-3.5 h-3.5" />
      <span class="font-mono text-[11px] text-foreground">
        X: {mcMouseX}, Y: {mcMouseY}
      </span>
    </div>

    <div class="text-[11px] text-muted-foreground pr-2 border-r border-border">
      Scaled: <span class="font-mono text-foreground font-medium">{Math.round(editor.resolution.width / (typeof editor.guiScale === 'number' ? editor.guiScale : 2))}×{Math.round(editor.resolution.height / (typeof editor.guiScale === 'number' ? editor.guiScale : 2))}</span>
    </div>

    <!-- Zoom Controls -->
    <div class="flex items-center gap-1">
      <button
        onclick={() => (editor.zoom = Math.max(0.2, editor.zoom - 0.1))}
        class="p-1 hover:bg-secondary rounded text-muted-foreground hover:text-foreground transition-colors"
        title="Zoom Out"
      >
        <ZoomOut class="w-3.5 h-3.5" />
      </button>

      <span class="font-mono text-[11px] font-semibold w-11 text-center text-foreground">
        {Math.round(editor.zoom * 100)}%
      </span>

      <button
        onclick={() => (editor.zoom = Math.min(4.0, editor.zoom + 0.1))}
        class="p-1 hover:bg-secondary rounded text-muted-foreground hover:text-foreground transition-colors"
        title="Zoom In"
      >
        <ZoomIn class="w-3.5 h-3.5" />
      </button>

      <button
        onclick={resetView}
        class="p-1 hover:bg-secondary rounded text-muted-foreground hover:text-foreground ml-1 transition-colors"
        title="Reset View"
      >
        <Maximize2 class="w-3.5 h-3.5" />
      </button>
    </div>
  </div>
</div>
