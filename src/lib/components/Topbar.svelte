<script lang="ts">
  import { editor } from '$lib/stores/editor.svelte';
  import { RESOLUTION_PRESETS, type GuiScale } from '$lib/types/schema';
  import { PRESET_TEMPLATES } from '$lib/templates/presets';
  import Button from '$lib/components/ui/button/button.svelte';
  import Badge from '$lib/components/ui/badge/badge.svelte';
  import {
    Undo2,
    Redo2,
    Grid,
    Magnet,
    Monitor,
    Code2,
    RotateCcw,
    Layers,
    Sparkles,
    Sliders,
  } from 'lucide-svelte';

  interface Props {
    onExportClick: () => void;
  }

  let { onExportClick }: Props = $props();

  function setResolution(e: Event) {
    const target = e.target as HTMLSelectElement;
    const found = RESOLUTION_PRESETS.find((p) => p.name === target.value);
    if (found) editor.resolution = found;
  }

  function setGuiScale(scale: GuiScale) {
    editor.guiScale = scale;
  }

  function loadPreset(e: Event) {
    const target = e.target as HTMLSelectElement;
    if (target.value) {
      editor.loadTemplate(target.value);
      target.value = '';
    }
  }
</script>

<header class="h-13 bg-card border-b border-border flex items-center justify-between px-4 select-none shrink-0 z-20">
  <!-- Brand / Title -->
  <div class="flex items-center gap-3">
    <div class="w-8 h-8 rounded-lg bg-gradient-to-br from-purple-500 to-indigo-600 flex items-center justify-center shadow-md shadow-purple-500/20">
      <Sparkles class="w-4.5 h-4.5 text-white" />
    </div>
    <div class="flex items-center gap-2">
      <span class="font-bold text-sm tracking-wide bg-gradient-to-r from-purple-300 via-indigo-200 to-white bg-clip-text text-transparent">
        GL UI Studio
      </span>
      <Badge variant="outline" class="text-[10px] py-0 px-1.5 h-4.5 border-purple-500/30 text-purple-300 bg-purple-950/40">
        MC 1.8.9
      </Badge>
    </div>
  </div>

  <!-- Center Controls: Resolution, MC Scale, History, Snapping -->
  <div class="flex items-center gap-2">
    <!-- Preset Template Quick Select -->
    <div class="relative flex items-center">
      <select
        onchange={loadPreset}
        class="bg-secondary/70 hover:bg-secondary text-xs rounded-md px-2.5 py-1.5 border border-border text-foreground outline-none cursor-pointer pr-7 transition-colors"
      >
        <option value="" disabled selected>Load Preset...</option>
        {#each PRESET_TEMPLATES as template}
          <option value={template.id}>{template.name} ({template.category})</option>
        {/each}
      </select>
    </div>

    <div class="h-4 w-px bg-border mx-1"></div>

    <!-- Screen Resolution Dropdown -->
    <div class="flex items-center gap-1.5 text-xs bg-secondary/50 px-2 py-1 rounded-md border border-border">
      <Monitor class="w-3.5 h-3.5 text-muted-foreground" />
      <select
        value={editor.resolution.name}
        onchange={setResolution}
        class="bg-transparent text-xs text-foreground outline-none cursor-pointer"
      >
        {#each RESOLUTION_PRESETS as preset}
          <option value={preset.name} class="bg-card text-foreground">{preset.name}</option>
        {/each}
      </select>
    </div>

    <!-- Minecraft GUI Scale Selector -->
    <div class="flex items-center bg-secondary/50 p-0.5 rounded-md border border-border text-xs">
      <span class="text-[11px] font-medium text-muted-foreground px-2">Scale:</span>
      {#each [1, 2, 3, 4] as scale}
        <button
          onclick={() => setGuiScale(scale as GuiScale)}
          class="px-2 py-1 rounded text-xs font-semibold transition-all {editor.guiScale === scale ? 'bg-primary text-primary-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground'}"
        >
          {scale}x
        </button>
      {/each}
    </div>

    <div class="h-4 w-px bg-border mx-1"></div>

    <!-- Grid & Snap Toggle -->
    <Button
      variant={editor.showGrid ? 'secondary' : 'ghost'}
      size="icon-sm"
      onclick={() => (editor.showGrid = !editor.showGrid)}
      title="Toggle Grid"
      class={editor.showGrid ? 'text-primary' : 'text-muted-foreground'}
    >
      <Grid class="w-4 h-4" />
    </Button>

    <Button
      variant={editor.snapToGrid ? 'secondary' : 'ghost'}
      size="icon-sm"
      onclick={() => (editor.snapToGrid = !editor.snapToGrid)}
      title="Snap to Grid"
      class={editor.snapToGrid ? 'text-primary' : 'text-muted-foreground'}
    >
      <Magnet class="w-4 h-4" />
    </Button>

    <div class="h-4 w-px bg-border mx-1"></div>

    <!-- Undo / Redo -->
    <Button
      variant="ghost"
      size="icon-sm"
      disabled={editor.historyPast.length === 0}
      onclick={() => editor.undo()}
      title="Undo (Ctrl+Z)"
    >
      <Undo2 class="w-4 h-4" />
    </Button>

    <Button
      variant="ghost"
      size="icon-sm"
      disabled={editor.historyFuture.length === 0}
      onclick={() => editor.redo()}
      title="Redo (Ctrl+Y)"
    >
      <Redo2 class="w-4 h-4" />
    </Button>
  </div>

  <!-- Right Actions -->
  <div class="flex items-center gap-2">
    <Button
      variant="ghost"
      size="sm"
      onclick={() => editor.resetCanvas()}
      class="text-xs text-muted-foreground hover:text-destructive gap-1"
    >
      <RotateCcw class="w-3.5 h-3.5" />
      Clear
    </Button>

    <Button
      variant="default"
      size="sm"
      onclick={onExportClick}
      class="bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-medium shadow-md shadow-purple-600/20 gap-1.5 text-xs"
    >
      <Code2 class="w-3.5 h-3.5" />
      Export Code
    </Button>
  </div>
</header>
