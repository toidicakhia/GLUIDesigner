<script lang="ts">
  import { editor } from '$lib/stores/editor.svelte';
  import { theme } from '$lib/stores/theme.svelte';
  import { RESOLUTION_PRESETS, type GuiScale } from '$lib/types/schema';
  import { PRESET_TEMPLATES } from '$lib/templates/presets';
  import Button from '$lib/components/ui/button/button.svelte';
  import Badge from '$lib/components/ui/badge/badge.svelte';
  import Separator from '$lib/components/ui/separator/separator.svelte';
  import {
    Undo2,
    Redo2,
    Grid,
    Magnet,
    Monitor,
    Code2,
    Eraser,
    PanelsTopLeft,
    LayoutTemplate,
    ChevronDown,
    Sun,
    Moon,
  } from 'lucide-svelte';

  interface Props {
    onExportClick: () => void;
  }

  let { onExportClick }: Props = $props();

  let presetId = $state('');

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
      presetId = '';
    }
  }
</script>

<header class="z-20 flex h-12 shrink-0 select-none items-center border-b border-border bg-background px-3">
  <!-- Brand -->
  <div class="flex items-center gap-2">
    <div class="flex size-7 items-center justify-center rounded-md border border-border bg-card">
      <PanelsTopLeft class="size-3.5 text-foreground" />
    </div>
    <span class="text-[13px] font-semibold tracking-tight">GL UI</span>
    <Badge variant="outline" class="h-5 px-1.5 text-[10px] font-medium text-muted-foreground">
      1.8.9
    </Badge>
  </div>

  <!-- Workspace controls -->
  <div class="mx-auto flex items-center gap-1.5 px-4">
    <!-- Template quick select -->
    <div class="relative hidden items-center lg:flex">
      <LayoutTemplate class="pointer-events-none absolute left-2.5 size-3.5 text-muted-foreground" />
      <select
        bind:value={presetId}
        onchange={loadPreset}
        title="Load a template"
        class="h-8 appearance-none rounded-md border border-input bg-transparent pl-8 pr-7 text-xs text-foreground outline-none transition-colors hover:bg-accent focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30"
      >
        <option value="" disabled>Load template</option>
        {#each PRESET_TEMPLATES as template}
          <option value={template.id} class="bg-popover text-popover-foreground">
            {template.name}
          </option>
        {/each}
      </select>
      <ChevronDown class="pointer-events-none absolute right-2 size-3.5 text-muted-foreground" />
    </div>

    <Separator orientation="vertical" class="mx-1 hidden h-5 lg:block" />

    <!-- Screen resolution -->
    <div class="relative hidden items-center md:flex">
      <Monitor class="pointer-events-none absolute left-2.5 size-3.5 text-muted-foreground" />
      <select
        value={editor.resolution.name}
        onchange={setResolution}
        title="Screen resolution"
        class="h-8 w-44 appearance-none rounded-md border border-input bg-transparent pl-8 pr-7 text-xs text-foreground outline-none transition-colors hover:bg-accent focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30"
      >
        {#each RESOLUTION_PRESETS as preset}
          <option value={preset.name} class="bg-popover text-popover-foreground">
            {preset.name}
          </option>
        {/each}
      </select>
      <ChevronDown class="pointer-events-none absolute right-2 size-3.5 text-muted-foreground" />
    </div>

    <!-- Minecraft GUI scale -->
    <div
      class="flex h-8 items-center gap-0.5 rounded-md border border-input p-0.5 dark:bg-input/30"
      title="Minecraft GUI scale"
    >
      <span class="px-1.5 text-[10px] font-medium text-muted-foreground">Scale</span>
      {#each [1, 2, 3, 4] as scale}
        <button
          onclick={() => setGuiScale(scale as GuiScale)}
          aria-pressed={editor.guiScale === scale}
          class="flex h-6 w-6 items-center justify-center rounded-[5px] text-[11px] font-medium transition-colors {editor.guiScale === scale
            ? 'bg-secondary text-secondary-foreground shadow-xs'
            : 'text-muted-foreground hover:text-foreground'}"
        >
          {scale}x
        </button>
      {/each}
    </div>

    <Separator orientation="vertical" class="mx-1 h-5" />

    <!-- Canvas toggles -->
    <Button
      variant={editor.showGrid ? 'secondary' : 'ghost'}
      size="icon-sm"
      onclick={() => (editor.showGrid = !editor.showGrid)}
      title="Toggle grid"
      aria-pressed={editor.showGrid}
    >
      <Grid class="size-3.5" />
    </Button>

    <Button
      variant={editor.snapToGrid ? 'secondary' : 'ghost'}
      size="icon-sm"
      onclick={() => (editor.snapToGrid = !editor.snapToGrid)}
      title="Snap to grid"
      aria-pressed={editor.snapToGrid}
    >
      <Magnet class="size-3.5" />
    </Button>

    <Separator orientation="vertical" class="mx-1 h-5" />

    <!-- History -->
    <Button
      variant="ghost"
      size="icon-sm"
      disabled={editor.historyPast.length === 0}
      onclick={() => editor.undo()}
      title="Undo (Ctrl+Z)"
    >
      <Undo2 class="size-3.5" />
    </Button>

    <Button
      variant="ghost"
      size="icon-sm"
      disabled={editor.historyFuture.length === 0}
      onclick={() => editor.redo()}
      title="Redo (Ctrl+Y)"
    >
      <Redo2 class="size-3.5" />
    </Button>
  </div>

  <!-- Actions -->
  <div class="flex items-center gap-1.5">
    <Button
      variant="ghost"
      size="icon-sm"
      onclick={() => theme.toggle()}
      title={theme.current === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
    >
      {#if theme.current === 'dark'}
        <Sun class="size-3.5" />
      {:else}
        <Moon class="size-3.5" />
      {/if}
    </Button>

    <Button
      variant="ghost"
      size="sm"
      onclick={() => editor.resetCanvas()}
      class="h-8 gap-1.5 px-2 text-xs text-muted-foreground hover:text-foreground"
      title="Clear canvas"
    >
      <Eraser class="size-3.5" />
      <span class="hidden sm:inline">Clear</span>
    </Button>

    <Button size="sm" onclick={onExportClick} class="h-8 gap-1.5 px-3 text-xs">
      <Code2 class="size-3.5" />
      Export
    </Button>
  </div>
</header>
