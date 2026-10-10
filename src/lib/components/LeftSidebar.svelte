<script lang="ts">
  import { editor } from '$lib/stores/editor.svelte';
  import type { NodeType, UINode } from '$lib/types/schema';
  import { PRESET_TEMPLATES } from '$lib/templates/presets';
  import Button from '$lib/components/ui/button/button.svelte';
  import Badge from '$lib/components/ui/badge/badge.svelte';
  import {
    Square,
    Type,
    SlidersHorizontal,
    ToggleLeft,
    PanelTop,
    Eye,
    EyeOff,
    Lock,
    Unlock,
    Trash2,
    Copy,
    Layers,
    PlusCircle,
    LayoutTemplate,
    Sparkles,
    Box,
  } from 'lucide-svelte';

  let activeTab = $state<'elements' | 'layers' | 'presets'>('elements');

  const elementPalette: { type: NodeType; label: string; desc: string; icon: any }[] = [
    { type: 'panel', label: 'Window / Panel', desc: 'Container with shadow & border', icon: PanelTop },
    { type: 'rect', label: 'Rounded Rect', desc: 'Shape with custom radius & fill', icon: Square },
    { type: 'text', label: 'Minecraft Text', desc: 'Text label with § colors & shadow', icon: Type },
    { type: 'button', label: 'Action Button', desc: 'Interactive clickable button', icon: Box },
  ];

  function addElement(type: NodeType) {
    editor.addNode(type, editor.selectedId || undefined);
  }
</script>

<aside class="w-68 bg-card border-r border-border flex flex-col select-none shrink-0 z-10">
  <!-- Sidebar Navigation Tabs -->
  <div class="flex border-b border-border bg-secondary/30 p-1 gap-1">
    <button
      onclick={() => (activeTab = 'elements')}
      class="flex-1 py-1.5 px-2 rounded-md text-xs font-medium flex items-center justify-center gap-1.5 transition-all {activeTab === 'elements' ? 'bg-secondary text-foreground shadow-xs font-semibold' : 'text-muted-foreground hover:text-foreground'}"
    >
      <PlusCircle class="w-3.5 h-3.5" />
      Elements
    </button>
    <button
      onclick={() => (activeTab = 'layers')}
      class="flex-1 py-1.5 px-2 rounded-md text-xs font-medium flex items-center justify-center gap-1.5 transition-all {activeTab === 'layers' ? 'bg-secondary text-foreground shadow-xs font-semibold' : 'text-muted-foreground hover:text-foreground'}"
    >
      <Layers class="w-3.5 h-3.5" />
      Layers
      {#if editor.nodes.length > 0}
        <span class="w-4 h-4 rounded-full bg-primary/20 text-primary text-[10px] flex items-center justify-center font-bold">
          {editor.nodes.length}
        </span>
      {/if}
    </button>
    <button
      onclick={() => (activeTab = 'presets')}
      class="flex-1 py-1.5 px-2 rounded-md text-xs font-medium flex items-center justify-center gap-1.5 transition-all {activeTab === 'presets' ? 'bg-secondary text-foreground shadow-xs font-semibold' : 'text-muted-foreground hover:text-foreground'}"
    >
      <LayoutTemplate class="w-3.5 h-3.5" />
      Presets
    </button>
  </div>

  <!-- Tab Contents -->
  <div class="flex-1 overflow-y-auto p-3">
    <!-- 1. ELEMENTS PALETTE -->
    {#if activeTab === 'elements'}
      <div class="space-y-3">
        <div class="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground px-1">
          Primitives & Controls
        </div>

        <div class="grid grid-cols-1 gap-2">
          {#each elementPalette as item}
            <button
              onclick={() => addElement(item.type)}
              class="w-full flex items-center gap-3 p-2.5 rounded-lg border border-border/80 bg-secondary/40 hover:bg-secondary/90 hover:border-primary/50 text-left transition-all group cursor-pointer"
            >
              <div class="w-8 h-8 rounded-md bg-secondary flex items-center justify-center group-hover:scale-105 transition-transform text-muted-foreground group-hover:text-primary">
                <item.icon class="w-4.5 h-4.5" />
              </div>
              <div class="flex-1 min-w-0">
                <div class="text-xs font-medium text-foreground group-hover:text-primary transition-colors">
                  {item.label}
                </div>
                <div class="text-[10px] text-muted-foreground truncate">
                  {item.desc}
                </div>
              </div>
            </button>
          {/each}
        </div>

        <div class="pt-2 border-t border-border/60">
          <div class="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground px-1 mb-2">
            Tip for MC Devs
          </div>
          <div class="p-2.5 rounded-lg bg-purple-950/20 border border-purple-500/20 text-[11px] text-purple-200/90 leading-relaxed">
            Drag elements directly on canvas or use <span class="font-bold text-white">Arrow keys</span> to nudge by 1px (<span class="font-bold text-white">Shift+Arrow</span> for 5px).
          </div>
        </div>
      </div>

    <!-- 2. LAYERS TREE -->
    {:else if activeTab === 'layers'}
      <div class="space-y-2">
        <div class="flex items-center justify-between px-1">
          <span class="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Document Tree
          </span>
          <span class="text-[10px] text-muted-foreground">
            {editor.nodes.length} root items
          </span>
        </div>

        {#if editor.nodes.length === 0}
          <div class="py-8 text-center text-xs text-muted-foreground">
            No layers yet. Add elements from the palette!
          </div>
        {:else}
          <div class="space-y-1">
            {#each editor.nodes as node (node.id)}
              <div
                role="button"
                tabindex="0"
                class="group flex items-center justify-between p-1.5 rounded-md border text-xs transition-colors cursor-pointer {editor.selectedId === node.id ? 'bg-primary/15 border-primary/60 text-primary' : 'bg-secondary/30 border-transparent hover:bg-secondary/60 text-foreground'}"
                onclick={() => editor.selectNode(node.id)}
                onkeydown={(e) => { if (e.key === 'Enter') editor.selectNode(node.id); }}
              >
                <div class="flex items-center gap-2 min-w-0 flex-1">
                  {#if node.type === 'panel'}
                    <PanelTop class="w-3.5 h-3.5 shrink-0 opacity-70" />
                  {:else if node.type === 'text'}
                    <Type class="w-3.5 h-3.5 shrink-0 opacity-70" />
                  {:else if node.type === 'button'}
                    <Box class="w-3.5 h-3.5 shrink-0 opacity-70" />
                  {:else}
                    <Square class="w-3.5 h-3.5 shrink-0 opacity-70" />
                  {/if}
                  <span class="truncate font-medium">{node.name}</span>
                </div>

                <!-- Layer Actions -->
                <div class="flex items-center gap-1 opacity-70 group-hover:opacity-100 transition-opacity">
                  <!-- Visibility -->
                  <button
                    onclick={(e) => {
                      e.stopPropagation();
                      editor.updateNode(node.id, (n) => (n.visible = !n.visible));
                    }}
                    class="p-1 hover:text-foreground text-muted-foreground transition-colors"
                    title={node.visible ? 'Hide' : 'Show'}
                  >
                    {#if node.visible}
                      <Eye class="w-3 h-3" />
                    {:else}
                      <EyeOff class="w-3 h-3 text-destructive" />
                    {/if}
                  </button>

                  <!-- Lock -->
                  <button
                    onclick={(e) => {
                      e.stopPropagation();
                      editor.updateNode(node.id, (n) => (n.locked = !n.locked));
                    }}
                    class="p-1 hover:text-foreground text-muted-foreground transition-colors"
                    title={node.locked ? 'Unlock' : 'Lock'}
                  >
                    {#if node.locked}
                      <Lock class="w-3 h-3 text-amber-400" />
                    {:else}
                      <Unlock class="w-3 h-3" />
                    {/if}
                  </button>

                  <!-- Duplicate -->
                  <button
                    onclick={(e) => {
                      e.stopPropagation();
                      editor.duplicateNode(node.id);
                    }}
                    class="p-1 hover:text-foreground text-muted-foreground transition-colors"
                    title="Duplicate"
                  >
                    <Copy class="w-3 h-3" />
                  </button>

                  <!-- Delete -->
                  <button
                    onclick={(e) => {
                      e.stopPropagation();
                      editor.removeNode(node.id);
                    }}
                    class="p-1 hover:text-destructive text-muted-foreground transition-colors"
                    title="Delete"
                  >
                    <Trash2 class="w-3 h-3" />
                  </button>
                </div>
              </div>

              <!-- Children layers if any -->
              {#if node.children.length > 0}
                <div class="pl-4 space-y-1 border-l border-border/50 ml-2">
                  {#each node.children as child (child.id)}
                    <div
                      role="button"
                      tabindex="0"
                      class="group flex items-center justify-between p-1.5 rounded-md border text-xs transition-colors cursor-pointer {editor.selectedId === child.id ? 'bg-primary/15 border-primary/60 text-primary' : 'bg-secondary/20 border-transparent hover:bg-secondary/50 text-foreground'}"
                      onclick={() => editor.selectNode(child.id)}
                      onkeydown={(e) => { if (e.key === 'Enter') editor.selectNode(child.id); }}
                    >
                      <div class="flex items-center gap-1.5 min-w-0 flex-1">
                        {#if child.type === 'text'}
                          <Type class="w-3 h-3 shrink-0 opacity-70" />
                        {:else}
                          <Square class="w-3 h-3 shrink-0 opacity-70" />
                        {/if}
                        <span class="truncate text-[11px]">{child.name}</span>
                      </div>

                      <div class="flex items-center gap-0.5 opacity-60 group-hover:opacity-100">
                        <button
                          onclick={(e) => {
                            e.stopPropagation();
                            editor.removeNode(child.id);
                          }}
                          class="p-1 hover:text-destructive text-muted-foreground"
                          title="Delete"
                        >
                          <Trash2 class="w-2.5 h-2.5" />
                        </button>
                      </div>
                    </div>
                  {/each}
                </div>
              {/if}
            {/each}
          </div>
        {/if}
      </div>

    <!-- 3. PRESETS GALLERY -->
    {:else if activeTab === 'presets'}
      <div class="space-y-3">
        <div class="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground px-1">
          Minecraft UI Templates
        </div>

        <div class="space-y-2">
          {#each PRESET_TEMPLATES as template}
            <div class="p-3 rounded-lg border border-border bg-secondary/30 hover:bg-secondary/60 transition-all space-y-2">
              <div class="flex items-center justify-between">
                <span class="font-semibold text-xs text-foreground">{template.name}</span>
                <Badge variant="outline" class="text-[9px] px-1.5 py-0 border-purple-500/30 text-purple-300">
                  {template.category}
                </Badge>
              </div>
              <p class="text-[11px] text-muted-foreground leading-relaxed">
                {template.description}
              </p>
              <Button
                variant="secondary"
                size="sm"
                onclick={() => editor.loadTemplate(template.id)}
                class="w-full text-xs h-7 font-medium hover:bg-primary hover:text-primary-foreground transition-colors"
              >
                Apply Preset
              </Button>
            </div>
          {/each}
        </div>
      </div>
    {/if}
  </div>
</aside>
