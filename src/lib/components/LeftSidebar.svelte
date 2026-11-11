<script lang="ts">
  import { editor } from '$lib/stores/editor.svelte';
  import type { NodeType } from '$lib/types/schema';
  import { PRESET_TEMPLATES } from '$lib/templates/presets';
  import Button from '$lib/components/ui/button/button.svelte';
  import Badge from '$lib/components/ui/badge/badge.svelte';
  import { Tabs, TabsContent, TabsList, TabsTrigger } from '$lib/components/ui/tabs';
  import {
    Square,
    Type,
    PanelTop,
    Eye,
    EyeOff,
    Lock,
    Unlock,
    Trash2,
    Copy,
    Layers,
    Plus,
    PlusCircle,
    LayoutTemplate,
    Box,
    Info,
    ToggleRight,
    SlidersHorizontal,
    Gauge,
    Badge as BadgeIcon,
    SquareCheck,
    TextCursorInput,
  } from '@lucide/svelte';

  let activeTab = $state('elements');

  type PaletteItem = { type: NodeType; label: string; desc: string; icon: any };

  const componentGroups: { title: string; items: PaletteItem[] }[] = [
    {
      title: 'Layout',
      items: [
        { type: 'panel', label: 'Window / Panel', desc: 'Container with border and shadow', icon: PanelTop },
        { type: 'rect', label: 'Rounded rect', desc: 'Shape with custom radius and fill', icon: Square },
      ],
    },
    {
      title: 'Content',
      items: [
        { type: 'text', label: 'Minecraft text', desc: 'Label with § color codes', icon: Type },
        { type: 'button', label: 'Action button', desc: 'Clickable button with a label', icon: Box },
        { type: 'badge', label: 'Badge', desc: 'Small status or count label', icon: BadgeIcon },
      ],
    },
    {
      title: 'Controls',
      items: [
        { type: 'switch', label: 'Switch', desc: 'On/off toggle with a knob', icon: ToggleRight },
        { type: 'slider', label: 'Slider', desc: 'Range control with thumb', icon: SlidersHorizontal },
        { type: 'progressBar', label: 'Progress bar', desc: 'Track with a value fill', icon: Gauge },
        { type: 'checkbox', label: 'Checkbox', desc: 'Box with label and check state', icon: SquareCheck },
        { type: 'input', label: 'Input field', desc: 'Text field with placeholder', icon: TextCursorInput },
      ],
    },
  ];

  function addElement(type: NodeType) {
    const selected = editor.selectedNode;
    let parentId: string | undefined;

    if (selected) {
      if (selected.type === 'panel' || selected.type === 'frame') {
        parentId = selected.id;
      } else {
        const parent = editor.findParent(selected.id)?.parent;
        if (parent?.type === 'panel' || parent?.type === 'frame') {
          parentId = parent.id;
        }
      }
    }

    editor.addNode(type, parentId);
  }
</script>

<aside class="z-10 flex w-60 shrink-0 select-none flex-col border-r border-border bg-muted/30">
  <Tabs bind:value={activeTab} class="flex h-full min-h-0 flex-col gap-0">
    <div class="border-b border-border p-2">
      <TabsList class="w-full">
        <TabsTrigger value="elements" class="gap-1.5 px-1.5 text-xs">
          <PlusCircle class="size-3.5" />
          Elements
        </TabsTrigger>
        <TabsTrigger value="layers" class="gap-1.5 px-1.5 text-xs">
          <Layers class="size-3.5" />
          Layers
        </TabsTrigger>
        <TabsTrigger value="presets" class="gap-1.5 px-1.5 text-xs">
          <LayoutTemplate class="size-3.5" />
          Presets
        </TabsTrigger>
      </TabsList>
    </div>

    <div class="min-h-0 flex-1 overflow-y-auto">
      <!-- Elements -->
      <TabsContent value="elements" class="m-0 space-y-5 p-3">
        <div class="flex items-center justify-between px-1">
          <h2 class="text-xs font-medium text-foreground">Components</h2>
          <span class="text-[10px] text-muted-foreground">Click to add</span>
        </div>

        {#each componentGroups as group}
          <div class="space-y-2">
            <div class="flex items-center justify-between px-1">
              <h3 class="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                {group.title}
              </h3>
              <span class="font-mono text-[10px] tabular-nums text-muted-foreground/70">
                {group.items.length}
              </span>
            </div>

            <div class="space-y-1">
              {#each group.items as item}
                <button
                  onclick={() => addElement(item.type)}
                  class="group flex w-full items-center gap-2.5 rounded-md border border-transparent p-2 text-left transition-colors hover:border-border hover:bg-accent"
                >
                  <div class="flex size-8 shrink-0 items-center justify-center rounded-md border border-border bg-background text-muted-foreground transition-colors group-hover:text-foreground">
                    <item.icon class="size-4" />
                  </div>
                  <div class="min-w-0 flex-1">
                    <div class="truncate text-xs font-medium text-foreground">{item.label}</div>
                    <div class="truncate text-[11px] text-muted-foreground">{item.desc}</div>
                  </div>
                  <Plus class="size-3.5 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
                </button>
              {/each}
            </div>
          </div>
        {/each}

        <div class="space-y-2 border-t border-border pt-4">
          <div class="flex items-start gap-2.5 rounded-md border border-border bg-background p-3">
            <Info class="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
            <p class="text-[11px] leading-relaxed text-muted-foreground">
              Drag elements on the canvas. Nudge by 1px with
              <span class="font-medium text-foreground">Arrow keys</span>, or 5px with
              <span class="font-medium text-foreground">Shift</span>.
            </p>
          </div>
        </div>
      </TabsContent>

      <!-- Layers -->
      <TabsContent value="layers" class="m-0 space-y-3 p-3">
        <div class="flex items-center justify-between px-1">
          <h2 class="text-xs font-medium text-foreground">Layers</h2>
          <span class="text-[10px] tabular-nums text-muted-foreground">
            {editor.nodes.length} {editor.nodes.length === 1 ? 'item' : 'items'}
          </span>
        </div>

        {#if editor.nodes.length === 0}
          <div class="flex flex-col items-center gap-2 rounded-lg border border-dashed border-border px-4 py-8 text-center">
            <Layers class="size-5 text-muted-foreground" />
            <div>
              <p class="text-xs font-medium text-foreground">No layers yet</p>
              <p class="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                Add an element from the Elements tab.
              </p>
            </div>
          </div>
        {:else}
          <div class="space-y-1">
            {#each editor.nodes as node (node.id)}
              <div
                role="button"
                tabindex="0"
                class="group relative flex items-center rounded-md border px-2 py-1.5 text-xs transition-colors {editor.selectedId === node.id
                  ? 'border-border bg-accent text-accent-foreground'
                  : 'border-transparent text-foreground hover:bg-accent/60'}"
                onclick={() => editor.selectNode(node.id)}
                onkeydown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') editor.selectNode(node.id);
                }}
              >
                <div class="flex min-w-0 flex-1 items-center gap-2 pr-1 transition-[padding] group-hover:pr-[6.5rem] group-focus-within:pr-[6.5rem]">
                  {#if node.type === 'panel'}
                    <PanelTop class="size-3.5 shrink-0 text-muted-foreground" />
                  {:else if node.type === 'text'}
                    <Type class="size-3.5 shrink-0 text-muted-foreground" />
                  {:else if node.type === 'button'}
                    <Box class="size-3.5 shrink-0 text-muted-foreground" />
                  {:else if node.type === 'switch'}
                    <ToggleRight class="size-3.5 shrink-0 text-muted-foreground" />
                  {:else if node.type === 'slider'}
                    <SlidersHorizontal class="size-3.5 shrink-0 text-muted-foreground" />
                  {:else if node.type === 'progressBar'}
                    <Gauge class="size-3.5 shrink-0 text-muted-foreground" />
                  {:else if node.type === 'badge'}
                    <BadgeIcon class="size-3.5 shrink-0 text-muted-foreground" />
                  {:else if node.type === 'checkbox'}
                    <SquareCheck class="size-3.5 shrink-0 text-muted-foreground" />
                  {:else if node.type === 'input'}
                    <TextCursorInput class="size-3.5 shrink-0 text-muted-foreground" />
                  {:else}
                    <Square class="size-3.5 shrink-0 text-muted-foreground" />
                  {/if}
                  <span class="truncate font-medium">{node.name}</span>
                </div>

                <div class="absolute right-1 top-1/2 flex -translate-y-1/2 items-center opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
                  <button
                    onclick={(e) => {
                      e.stopPropagation();
                      editor.updateNode(node.id, (n) => (n.visible = !n.visible));
                    }}
                    class="flex size-6 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
                    title={node.visible ? 'Hide layer' : 'Show layer'}
                  >
                    {#if node.visible}
                      <Eye class="size-3" />
                    {:else}
                      <EyeOff class="size-3 text-destructive" />
                    {/if}
                  </button>

                  <button
                    onclick={(e) => {
                      e.stopPropagation();
                      editor.updateNode(node.id, (n) => (n.locked = !n.locked));
                    }}
                    class="flex size-6 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
                    title={node.locked ? 'Unlock layer' : 'Lock layer'}
                  >
                    {#if node.locked}
                      <Lock class="size-3" />
                    {:else}
                      <Unlock class="size-3" />
                    {/if}
                  </button>

                  <button
                    onclick={(e) => {
                      e.stopPropagation();
                      editor.duplicateNode(node.id);
                    }}
                    class="flex size-6 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
                    title="Duplicate layer"
                  >
                    <Copy class="size-3" />
                  </button>

                  <button
                    onclick={(e) => {
                      e.stopPropagation();
                      editor.removeNode(node.id);
                    }}
                    class="flex size-6 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:bg-background hover:text-destructive"
                    title="Delete layer"
                  >
                    <Trash2 class="size-3" />
                  </button>
                </div>
              </div>

              {#if node.children.length > 0}
                <div class="ml-4 space-y-1 border-l border-border pl-2">
                  {#each node.children as child (child.id)}
                    <div
                      role="button"
                      tabindex="0"
                      class="group flex items-center justify-between rounded-md border px-2 py-1.5 text-xs transition-colors {editor.selectedId === child.id
                        ? 'border-border bg-accent text-accent-foreground'
                        : 'border-transparent text-foreground hover:bg-accent/60'}"
                      onclick={() => editor.selectNode(child.id)}
                      onkeydown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') editor.selectNode(child.id);
                      }}
                    >
                      <div class="flex min-w-0 flex-1 items-center gap-1.5">
                        {#if child.type === 'text'}
                          <Type class="size-3 shrink-0 text-muted-foreground" />
                        {:else if child.type === 'switch'}
                          <ToggleRight class="size-3 shrink-0 text-muted-foreground" />
                        {:else if child.type === 'slider'}
                          <SlidersHorizontal class="size-3 shrink-0 text-muted-foreground" />
                        {:else if child.type === 'progressBar'}
                          <Gauge class="size-3 shrink-0 text-muted-foreground" />
                        {:else if child.type === 'badge'}
                          <BadgeIcon class="size-3 shrink-0 text-muted-foreground" />
                        {:else if child.type === 'checkbox'}
                          <SquareCheck class="size-3 shrink-0 text-muted-foreground" />
                        {:else if child.type === 'input'}
                          <TextCursorInput class="size-3 shrink-0 text-muted-foreground" />
                        {:else}
                          <Square class="size-3 shrink-0 text-muted-foreground" />
                        {/if}
                        <span class="truncate text-[11px]">{child.name}</span>
                      </div>

                      <button
                        onclick={(e) => {
                          e.stopPropagation();
                          editor.removeNode(child.id);
                        }}
                        class="flex size-5 items-center justify-center rounded-sm text-muted-foreground opacity-0 transition-opacity hover:text-destructive group-hover:opacity-100"
                        title="Delete layer"
                      >
                        <Trash2 class="size-2.5" />
                      </button>
                    </div>
                  {/each}
                </div>
              {/if}
            {/each}
          </div>
        {/if}
      </TabsContent>

      <!-- Presets -->
      <TabsContent value="presets" class="m-0 space-y-3 p-3">
        <div class="flex items-center justify-between px-1">
          <h2 class="text-xs font-medium text-foreground">Templates</h2>
          <span class="text-[10px] text-muted-foreground">{PRESET_TEMPLATES.length} available</span>
        </div>

        <div class="space-y-2">
          {#each PRESET_TEMPLATES as template}
            <div class="space-y-2.5 rounded-lg border border-border bg-card p-3 transition-colors hover:border-foreground/20">
              <div class="flex items-start justify-between gap-2">
                <span class="text-xs font-medium leading-5 text-card-foreground">{template.name}</span>
                <Badge variant="outline" class="h-5 shrink-0 px-1.5 text-[10px] text-muted-foreground">
                  {template.category}
                </Badge>
              </div>
              <p class="text-[11px] leading-relaxed text-muted-foreground">
                {template.description}
              </p>
              <Button
                variant="outline"
                size="sm"
                onclick={() => editor.loadTemplate(template.id)}
                class="h-7 w-full text-xs"
              >
                Apply template
              </Button>
            </div>
          {/each}
        </div>
      </TabsContent>
    </div>
  </Tabs>
</aside>
