<script lang="ts">
  import { editor } from '$lib/stores/editor.svelte';
  import { MC_COLOR_CODES } from '$lib/types/schema';
  import { generateKotlinNanoVG } from '$lib/codegen/kotlinNanoVG';
  import { generateVanillaMinecraft } from '$lib/codegen/vanillaOpenGL';
  import Button from '$lib/components/ui/button/button.svelte';
  import Badge from '$lib/components/ui/badge/badge.svelte';
  import Input from '$lib/components/ui/input/input.svelte';
  import Switch from '$lib/components/ui/switch/switch.svelte';
  import Slider from '$lib/components/ui/slider/slider.svelte';
  import { Tabs, TabsContent, TabsList, TabsTrigger } from '$lib/components/ui/tabs';
  import {
    Sliders,
    Code2,
    Check,
    Copy,
    Type,
    Move,
    Paintbrush,
    MousePointer2,
    ChevronDown,
    Component,
  } from '@lucide/svelte';

  let activeTab = $state('inspector');
  let codeTarget = $state<'kotlin' | 'vanilla' | 'json'>('kotlin');
  let copyFeedback = $state(false);

  const selected = $derived(editor.selectedNode);

  const generatedCode = $derived.by(() => {
    if (codeTarget === 'kotlin') {
      return generateKotlinNanoVG(editor.nodes);
    } else if (codeTarget === 'vanilla') {
      return generateVanillaMinecraft(editor.nodes);
    } else {
      return JSON.stringify(editor.nodes, null, 2);
    }
  });

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(generatedCode);
      copyFeedback = true;
      setTimeout(() => (copyFeedback = false), 2000);
    } catch (err) {
      console.error(err);
    }
  }

  function insertMcCode(code: string) {
    if (!selected?.textProps) return;
    editor.updateNode(selected.id, (n) => {
      if (n.textProps) {
        n.textProps.content += code;
      }
    });
  }

  type TransformKey = 'x' | 'y' | 'width' | 'height';

  function updateTransform(key: TransformKey, raw: string) {
    if (!selected) return;
    const value = parseFloat(raw);
    if (Number.isNaN(value)) return;

    if (key === 'x' || key === 'y') {
      editor.moveNode(
        selected.id,
        key === 'x' ? value : selected.transform.x,
        key === 'y' ? value : selected.transform.y,
      );
      return;
    }

    editor.updateNode(selected.id, (n) => {
      n.transform[key] = Math.max(5, value);
    });
  }

  function setFillType(type: 'solid' | 'gradient' | 'none') {
    if (!selected) return;
    editor.updateNode(selected.id, (n) => {
      n.style.fillType = type;
      if (type === 'gradient' && !n.style.gradient) {
        n.style.gradient = {
          type: 'linear',
          startColor: '#a1a1aa',
          endColor: '#52525b',
          angle: 90,
        };
      }
    });
  }

  // The native color picker only understands #RRGGBB. Keep the existing alpha.
  function preserveAlpha(hex: string, previous: string): string {
    return previous.length === 9 ? `${hex.slice(0, 7)}${previous.slice(7)}` : hex;
  }
</script>

<aside class="z-10 flex w-80 shrink-0 select-none flex-col border-l border-border bg-muted/30">
  <Tabs bind:value={activeTab} class="flex h-full min-h-0 flex-col gap-0">
    <div class="border-b border-border p-2">
      <TabsList class="w-full">
        <TabsTrigger value="inspector" class="gap-1.5 px-1.5 text-xs">
          <Sliders class="size-3.5" />
          Inspector
        </TabsTrigger>
        <TabsTrigger value="code" class="gap-1.5 px-1.5 text-xs">
          <Code2 class="size-3.5" />
          Code
        </TabsTrigger>
      </TabsList>
    </div>

    <!-- Inspector -->
    <TabsContent value="inspector" class="m-0 min-h-0 flex-1 overflow-y-auto">
      {#if !selected}
        <div class="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
          <div class="flex size-9 items-center justify-center rounded-lg border border-border bg-card">
            <MousePointer2 class="size-4 text-muted-foreground" />
          </div>
          <div>
            <p class="text-xs font-medium text-foreground">No selection</p>
            <p class="mt-1 text-[11px] leading-relaxed text-muted-foreground">
              Select an element on the canvas or from the layers panel to edit its properties.
            </p>
          </div>
        </div>
      {:else}
        <!-- Element identity -->
        <section class="flex items-center gap-2 border-b border-border px-4 py-3">
          <Input
            type="text"
            value={selected.name}
            oninput={(e) => {
              const val = e.currentTarget.value;
              editor.updateNode(selected.id, (n) => (n.name = val));
            }}
            class="h-8 flex-1 text-xs font-medium"
            aria-label="Element name"
          />
          <Badge variant="secondary" class="h-5 shrink-0 px-1.5 text-[10px] capitalize text-muted-foreground">
            {selected.type}
          </Badge>
        </section>

        <!-- Layout -->
        <section class="space-y-3 border-b border-border px-4 py-4">
          <div class="flex items-center gap-2">
            <Move class="size-3.5 text-muted-foreground" />
            <h2 class="text-xs font-medium text-foreground">Position & size</h2>
          </div>

          <div class="grid grid-cols-2 gap-2">
            <div class="relative">
              <span class="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 font-mono text-[10px] text-muted-foreground">X</span>
              <Input
                type="number"
                value={Math.round(selected.transform.x)}
                oninput={(e) => updateTransform('x', e.currentTarget.value)}
                class="h-8 pl-6 font-mono text-xs tabular-nums"
              />
            </div>
            <div class="relative">
              <span class="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 font-mono text-[10px] text-muted-foreground">Y</span>
              <Input
                type="number"
                value={Math.round(selected.transform.y)}
                oninput={(e) => updateTransform('y', e.currentTarget.value)}
                class="h-8 pl-6 font-mono text-xs tabular-nums"
              />
            </div>
            <div class="relative">
              <span class="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 font-mono text-[10px] text-muted-foreground">W</span>
              <Input
                type="number"
                value={Math.round(selected.transform.width)}
                oninput={(e) => updateTransform('width', e.currentTarget.value)}
                class="h-8 pl-6 font-mono text-xs tabular-nums"
              />
            </div>
            <div class="relative">
              <span class="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 font-mono text-[10px] text-muted-foreground">H</span>
              <Input
                type="number"
                value={Math.round(selected.transform.height)}
                oninput={(e) => updateTransform('height', e.currentTarget.value)}
                class="h-8 pl-6 font-mono text-xs tabular-nums"
              />
            </div>
          </div>

          <div class="grid grid-cols-2 gap-2">
            <label class="space-y-1">
              <span class="block text-[10px] font-medium text-muted-foreground">Horizontal anchor</span>
              <div class="relative">
                <select
                  value={selected.anchors.horizontal}
                  onchange={(e) => {
                    const val = e.currentTarget.value as any;
                    editor.updateNode(selected.id, (n) => (n.anchors.horizontal = val));
                  }}
                  class="select-field"
                >
                  <option value="left">Left</option>
                  <option value="center">Center</option>
                  <option value="right">Right</option>
                  <option value="stretch">Stretch</option>
                </select>
                <ChevronDown class="pointer-events-none absolute right-2 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              </div>
            </label>

            <label class="space-y-1">
              <span class="block text-[10px] font-medium text-muted-foreground">Vertical anchor</span>
              <div class="relative">
                <select
                  value={selected.anchors.vertical}
                  onchange={(e) => {
                    const val = e.currentTarget.value as any;
                    editor.updateNode(selected.id, (n) => (n.anchors.vertical = val));
                  }}
                  class="select-field"
                >
                  <option value="top">Top</option>
                  <option value="center">Center</option>
                  <option value="bottom">Bottom</option>
                  <option value="stretch">Stretch</option>
                </select>
                <ChevronDown class="pointer-events-none absolute right-2 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              </div>
            </label>
          </div>
        </section>

        <!-- Appearance -->
        <section class="space-y-3 border-b border-border px-4 py-4">
          <div class="flex items-center gap-2">
            <Paintbrush class="size-3.5 text-muted-foreground" />
            <h2 class="text-xs font-medium text-foreground">Appearance</h2>
          </div>

          <div class="space-y-1.5">
            <span class="block text-[10px] font-medium text-muted-foreground">Fill</span>
            <div class="grid grid-cols-3 gap-0.5 rounded-md bg-muted p-0.5">
              {#each ['solid', 'gradient', 'none'] as type}
                <button
                  onclick={() => setFillType(type as 'solid' | 'gradient' | 'none')}
                  class="h-6 rounded-[5px] text-[11px] font-medium capitalize transition-colors {selected.style.fillType === type
                    ? 'bg-background text-foreground shadow-xs dark:bg-input/70'
                    : 'text-muted-foreground hover:text-foreground'}"
                >
                  {type}
                </button>
              {/each}
            </div>
          </div>

          {#if selected.style.fillType === 'solid'}
            <div class="flex items-center gap-2">
              <input
                type="color"
                value={selected.style.fillColor.substring(0, 7)}
                oninput={(e) => {
                  const hex = e.currentTarget.value;
                  editor.updateNode(selected.id, (n) => (n.style.fillColor = preserveAlpha(hex, n.style.fillColor)));
                }}
                class="color-input"
                aria-label="Fill color"
              />
              <Input
                type="text"
                value={selected.style.fillColor}
                oninput={(e) => {
                  const hex = e.currentTarget.value;
                  editor.updateNode(selected.id, (n) => (n.style.fillColor = hex));
                }}
                class="h-8 flex-1 font-mono text-xs"
                placeholder="#RRGGBBAA"
                aria-label="Fill color hex"
              />
            </div>
          {:else if selected.style.fillType === 'gradient' && selected.style.gradient}
            <div class="space-y-3 rounded-md border border-border bg-card p-2.5">
              <div class="flex items-center gap-2">
                <input
                  type="color"
                  value={selected.style.gradient.startColor.substring(0, 7)}
                  oninput={(e) => {
                    const hex = e.currentTarget.value;
                    editor.updateNode(selected.id, (n) => {
                      if (n.style.gradient) n.style.gradient.startColor = preserveAlpha(hex, n.style.gradient.startColor);
                    });
                  }}
                  class="color-input size-7"
                  aria-label="Gradient start color"
                />
                <Input
                  type="text"
                  value={selected.style.gradient.startColor}
                  oninput={(e) => {
                    const hex = e.currentTarget.value;
                    editor.updateNode(selected.id, (n) => {
                      if (n.style.gradient) n.style.gradient.startColor = hex;
                    });
                  }}
                  class="h-7 flex-1 font-mono text-[11px]"
                  aria-label="Gradient start hex"
                />
              </div>

              <div class="flex items-center gap-2">
                <input
                  type="color"
                  value={selected.style.gradient.endColor.substring(0, 7)}
                  oninput={(e) => {
                    const hex = e.currentTarget.value;
                    editor.updateNode(selected.id, (n) => {
                      if (n.style.gradient) n.style.gradient.endColor = preserveAlpha(hex, n.style.gradient.endColor);
                    });
                  }}
                  class="color-input size-7"
                  aria-label="Gradient end color"
                />
                <Input
                  type="text"
                  value={selected.style.gradient.endColor}
                  oninput={(e) => {
                    const hex = e.currentTarget.value;
                    editor.updateNode(selected.id, (n) => {
                      if (n.style.gradient) n.style.gradient.endColor = hex;
                    });
                  }}
                  class="h-7 flex-1 font-mono text-[11px]"
                  aria-label="Gradient end hex"
                />
              </div>

              <div class="space-y-1">
                <div class="flex items-center justify-between text-[10px] text-muted-foreground">
                  <span class="font-medium">Angle</span>
                  <span class="font-mono tabular-nums">{selected.style.gradient.angle ?? 90}°</span>
                </div>
                <Slider
                  type="single"
                  value={selected.style.gradient.angle ?? 90}
                  onValueChange={(value) => {
                    editor.updateNode(selected.id, (n) => {
                      if (n.style.gradient) n.style.gradient.angle = value;
                    });
                  }}
                  max={360}
                  step={1}
                  aria-label="Gradient angle"
                />
              </div>
            </div>
          {/if}

          <div class="space-y-1.5">
            <span class="block text-[10px] font-medium text-muted-foreground">Corner radius</span>
            <div class="grid grid-cols-4 gap-1">
              {#each [0, 1, 2, 3] as idx}
                <Input
                  type="number"
                  min="0"
                  value={selected.style.radius[idx]}
                  oninput={(e) => {
                    const val = Math.max(0, parseInt(e.currentTarget.value) || 0);
                    editor.updateNode(selected.id, (n) => (n.style.radius[idx] = val));
                  }}
                  class="h-7 px-1 text-center font-mono text-[11px]"
                  aria-label={`Corner radius ${idx + 1}`}
                />
              {/each}
            </div>
          </div>

          <div class="space-y-2">
            <div class="flex items-center justify-between">
              <span class="text-[11px] font-medium text-muted-foreground">Drop shadow</span>
              <Switch
                checked={selected.style.shadow?.enabled ?? false}
                aria-label="Drop shadow"
                onCheckedChange={(checked) => {
                  editor.updateNode(selected.id, (n) => {
                    if (!n.style.shadow) {
                      n.style.shadow = {
                        enabled: checked,
                        color: '#000000aa',
                        blur: 16,
                        spread: 2,
                        offsetX: 0,
                        offsetY: 4,
                      };
                    } else {
                      n.style.shadow.enabled = checked;
                    }
                  });
                }}
              />
            </div>

            {#if selected.style.shadow?.enabled}
              <div class="space-y-2 rounded-md border border-border bg-card p-2.5">
                <div class="flex items-center gap-2">
                  <input
                    type="color"
                    value={selected.style.shadow.color.substring(0, 7)}
                    oninput={(e) => {
                      const hex = e.currentTarget.value;
                      editor.updateNode(selected.id, (n) => {
                        if (n.style.shadow) n.style.shadow.color = preserveAlpha(hex, n.style.shadow.color);
                      });
                    }}
                    class="color-input size-7"
                    aria-label="Shadow color"
                  />
                  <Input
                    type="text"
                    value={selected.style.shadow.color}
                    oninput={(e) => {
                      const hex = e.currentTarget.value;
                      editor.updateNode(selected.id, (n) => {
                        if (n.style.shadow) n.style.shadow.color = hex;
                      });
                    }}
                    class="h-7 flex-1 font-mono text-[11px]"
                    aria-label="Shadow hex"
                  />
                </div>

                <div class="grid grid-cols-2 gap-2">
                  <label class="space-y-1">
                    <span class="block text-[10px] text-muted-foreground">Blur</span>
                    <Input
                      type="number"
                      min="0"
                      value={selected.style.shadow.blur}
                      oninput={(e) => {
                        const v = parseInt(e.currentTarget.value) || 0;
                        editor.updateNode(selected.id, (n) => {
                          if (n.style.shadow) n.style.shadow.blur = v;
                        });
                      }}
                      class="h-7 font-mono text-[11px]"
                    />
                  </label>
                  <label class="space-y-1">
                    <span class="block text-[10px] text-muted-foreground">Spread</span>
                    <Input
                      type="number"
                      min="0"
                      value={selected.style.shadow.spread}
                      oninput={(e) => {
                        const v = parseInt(e.currentTarget.value) || 0;
                        editor.updateNode(selected.id, (n) => {
                          if (n.style.shadow) n.style.shadow.spread = v;
                        });
                      }}
                      class="h-7 font-mono text-[11px]"
                    />
                  </label>
                </div>
              </div>
            {/if}
          </div>
        </section>

        <!-- Component props -->
        {#if ['switch', 'slider', 'progressBar', 'badge', 'checkbox', 'input'].includes(selected.type)}
          <section class="space-y-3 border-b border-border px-4 py-4">
            <div class="flex items-center gap-2">
              <Component class="size-3.5 text-muted-foreground" />
              <h2 class="text-xs font-medium text-foreground">Component</h2>
            </div>

            {#if selected.type === 'switch' && selected.switchProps}
              <div class="flex items-center justify-between">
                <span class="text-[11px] font-medium text-muted-foreground">Checked</span>
                <Switch
                  checked={selected.switchProps.checked}
                  aria-label="Switch checked"
                  onCheckedChange={(checked) => {
                    editor.updateNode(selected.id, (n) => {
                      if (n.switchProps) n.switchProps.checked = checked;
                    });
                  }}
                />
              </div>

              <div class="space-y-1.5">
                <span class="block text-[10px] font-medium text-muted-foreground">Accent color</span>
                <div class="flex items-center gap-2">
                  <input
                    type="color"
                    value={selected.switchProps.accentColor.substring(0, 7)}
                    oninput={(e) => {
                      const hex = e.currentTarget.value;
                      editor.updateNode(selected.id, (n) => {
                        if (n.switchProps) n.switchProps.accentColor = preserveAlpha(hex, n.switchProps.accentColor);
                      });
                    }}
                    class="color-input"
                    aria-label="Switch accent color"
                  />
                  <Input
                    type="text"
                    value={selected.switchProps.accentColor}
                    oninput={(e) => {
                      const hex = e.currentTarget.value;
                      editor.updateNode(selected.id, (n) => {
                        if (n.switchProps) n.switchProps.accentColor = hex;
                      });
                    }}
                    class="h-8 flex-1 font-mono text-xs"
                    aria-label="Switch accent hex"
                  />
                </div>
              </div>
            {:else if selected.type === 'slider' && selected.sliderProps}
              <div class="space-y-1.5">
                <div class="flex items-center justify-between text-[10px] text-muted-foreground">
                  <span class="font-medium">Value</span>
                  <span class="font-mono tabular-nums">{selected.sliderProps.value}</span>
                </div>
                <Slider
                  type="single"
                  min={selected.sliderProps.min}
                  max={selected.sliderProps.max}
                  step={selected.sliderProps.step ?? 1}
                  value={selected.sliderProps.value}
                  onValueChange={(value) => {
                    editor.updateNode(selected.id, (n) => {
                      if (n.sliderProps) n.sliderProps.value = value;
                    });
                  }}
                  aria-label="Slider value"
                />
              </div>

              <div class="grid grid-cols-3 gap-2">
                <label class="space-y-1">
                  <span class="block text-[10px] text-muted-foreground">Min</span>
                  <Input
                    type="number"
                    value={selected.sliderProps.min}
                    oninput={(e) => {
                      const v = parseFloat(e.currentTarget.value) || 0;
                      editor.updateNode(selected.id, (n) => {
                        if (n.sliderProps) n.sliderProps.min = v;
                      });
                    }}
                    class="h-7 font-mono text-[11px]"
                  />
                </label>
                <label class="space-y-1">
                  <span class="block text-[10px] text-muted-foreground">Max</span>
                  <Input
                    type="number"
                    value={selected.sliderProps.max}
                    oninput={(e) => {
                      const v = parseFloat(e.currentTarget.value) || 0;
                      editor.updateNode(selected.id, (n) => {
                        if (n.sliderProps) n.sliderProps.max = v;
                      });
                    }}
                    class="h-7 font-mono text-[11px]"
                  />
                </label>
                <label class="space-y-1">
                  <span class="block text-[10px] text-muted-foreground">Step</span>
                  <Input
                    type="number"
                    min="1"
                    value={selected.sliderProps.step ?? 1}
                    oninput={(e) => {
                      const v = Math.max(1, parseFloat(e.currentTarget.value) || 1);
                      editor.updateNode(selected.id, (n) => {
                        if (n.sliderProps) n.sliderProps.step = v;
                      });
                    }}
                    class="h-7 font-mono text-[11px]"
                  />
                </label>
              </div>

              <div class="space-y-1.5">
                <span class="block text-[10px] font-medium text-muted-foreground">Accent color</span>
                <div class="flex items-center gap-2">
                  <input
                    type="color"
                    value={selected.sliderProps.accentColor.substring(0, 7)}
                    oninput={(e) => {
                      const hex = e.currentTarget.value;
                      editor.updateNode(selected.id, (n) => {
                        if (n.sliderProps) n.sliderProps.accentColor = preserveAlpha(hex, n.sliderProps.accentColor);
                      });
                    }}
                    class="color-input"
                    aria-label="Slider accent color"
                  />
                  <Input
                    type="text"
                    value={selected.sliderProps.accentColor}
                    oninput={(e) => {
                      const hex = e.currentTarget.value;
                      editor.updateNode(selected.id, (n) => {
                        if (n.sliderProps) n.sliderProps.accentColor = hex;
                      });
                    }}
                    class="h-8 flex-1 font-mono text-xs"
                    aria-label="Slider accent hex"
                  />
                </div>
              </div>
            {:else if selected.type === 'progressBar' && selected.progressBarProps}
              <div class="space-y-1.5">
                <div class="flex items-center justify-between text-[10px] text-muted-foreground">
                  <span class="font-medium">Value</span>
                  <span class="font-mono tabular-nums">{selected.progressBarProps.value}%</span>
                </div>
                <Slider
                  type="single"
                  min={0}
                  max={100}
                  step={1}
                  value={selected.progressBarProps.value}
                  onValueChange={(value) => {
                    editor.updateNode(selected.id, (n) => {
                      if (n.progressBarProps) n.progressBarProps.value = value;
                    });
                  }}
                  aria-label="Progress value"
                />
              </div>

              <div class="space-y-1.5">
                <span class="block text-[10px] font-medium text-muted-foreground">Bar color</span>
                <div class="flex items-center gap-2">
                  <input
                    type="color"
                    value={selected.progressBarProps.barColor.substring(0, 7)}
                    oninput={(e) => {
                      const hex = e.currentTarget.value;
                      editor.updateNode(selected.id, (n) => {
                        if (n.progressBarProps) n.progressBarProps.barColor = preserveAlpha(hex, n.progressBarProps.barColor);
                      });
                    }}
                    class="color-input"
                    aria-label="Progress bar color"
                  />
                  <Input
                    type="text"
                    value={selected.progressBarProps.barColor}
                    oninput={(e) => {
                      const hex = e.currentTarget.value;
                      editor.updateNode(selected.id, (n) => {
                        if (n.progressBarProps) n.progressBarProps.barColor = hex;
                      });
                    }}
                    class="h-8 flex-1 font-mono text-xs"
                    aria-label="Progress bar hex"
                  />
                </div>
              </div>
            {:else if selected.type === 'badge' && selected.badgeProps}
              <label class="space-y-1">
                <span class="block text-[10px] font-medium text-muted-foreground">Label</span>
                <Input
                  type="text"
                  value={selected.badgeProps.label}
                  oninput={(e) => {
                    const label = e.currentTarget.value;
                    editor.updateNode(selected.id, (n) => {
                      if (n.badgeProps) n.badgeProps.label = label;
                    });
                  }}
                  class="h-8 text-xs"
                />
              </label>

              <div class="space-y-1.5">
                <span class="block text-[10px] font-medium text-muted-foreground">Text color</span>
                <div class="flex items-center gap-2">
                  <input
                    type="color"
                    value={selected.badgeProps.textColor.substring(0, 7)}
                    oninput={(e) => {
                      const hex = e.currentTarget.value;
                      editor.updateNode(selected.id, (n) => {
                        if (n.badgeProps) n.badgeProps.textColor = preserveAlpha(hex, n.badgeProps.textColor);
                      });
                    }}
                    class="color-input"
                    aria-label="Badge text color"
                  />
                  <Input
                    type="text"
                    value={selected.badgeProps.textColor}
                    oninput={(e) => {
                      const hex = e.currentTarget.value;
                      editor.updateNode(selected.id, (n) => {
                        if (n.badgeProps) n.badgeProps.textColor = hex;
                      });
                    }}
                    class="h-8 flex-1 font-mono text-xs"
                    aria-label="Badge text hex"
                  />
                </div>
              </div>
            {:else if selected.type === 'checkbox' && selected.checkboxProps}
              <label class="space-y-1">
                <span class="block text-[10px] font-medium text-muted-foreground">Label</span>
                <Input
                  type="text"
                  value={selected.checkboxProps.label}
                  oninput={(e) => {
                    const label = e.currentTarget.value;
                    editor.updateNode(selected.id, (n) => {
                      if (n.checkboxProps) n.checkboxProps.label = label;
                    });
                  }}
                  class="h-8 text-xs"
                />
              </label>

              <div class="flex items-center justify-between">
                <span class="text-[11px] font-medium text-muted-foreground">Checked</span>
                <Switch
                  checked={selected.checkboxProps.checked}
                  aria-label="Checkbox checked"
                  onCheckedChange={(checked) => {
                    editor.updateNode(selected.id, (n) => {
                      if (n.checkboxProps) n.checkboxProps.checked = checked;
                    });
                  }}
                />
              </div>

              <div class="space-y-1.5">
                <span class="block text-[10px] font-medium text-muted-foreground">Accent color</span>
                <div class="flex items-center gap-2">
                  <input
                    type="color"
                    value={selected.checkboxProps.accentColor.substring(0, 7)}
                    oninput={(e) => {
                      const hex = e.currentTarget.value;
                      editor.updateNode(selected.id, (n) => {
                        if (n.checkboxProps) n.checkboxProps.accentColor = preserveAlpha(hex, n.checkboxProps.accentColor);
                      });
                    }}
                    class="color-input"
                    aria-label="Checkbox accent color"
                  />
                  <Input
                    type="text"
                    value={selected.checkboxProps.accentColor}
                    oninput={(e) => {
                      const hex = e.currentTarget.value;
                      editor.updateNode(selected.id, (n) => {
                        if (n.checkboxProps) n.checkboxProps.accentColor = hex;
                      });
                    }}
                    class="h-8 flex-1 font-mono text-xs"
                    aria-label="Checkbox accent hex"
                  />
                </div>
              </div>

              <div class="space-y-1.5">
                <span class="block text-[10px] font-medium text-muted-foreground">Text color</span>
                <div class="flex items-center gap-2">
                  <input
                    type="color"
                    value={selected.checkboxProps.textColor.substring(0, 7)}
                    oninput={(e) => {
                      const hex = e.currentTarget.value;
                      editor.updateNode(selected.id, (n) => {
                        if (n.checkboxProps) n.checkboxProps.textColor = preserveAlpha(hex, n.checkboxProps.textColor);
                      });
                    }}
                    class="color-input"
                    aria-label="Checkbox text color"
                  />
                  <Input
                    type="text"
                    value={selected.checkboxProps.textColor}
                    oninput={(e) => {
                      const hex = e.currentTarget.value;
                      editor.updateNode(selected.id, (n) => {
                        if (n.checkboxProps) n.checkboxProps.textColor = hex;
                      });
                    }}
                    class="h-8 flex-1 font-mono text-xs"
                    aria-label="Checkbox text hex"
                  />
                </div>
              </div>
            {:else if selected.type === 'input' && selected.inputProps}
              <label class="space-y-1">
                <span class="block text-[10px] font-medium text-muted-foreground">Value</span>
                <Input
                  type="text"
                  value={selected.inputProps.value}
                  oninput={(e) => {
                    const value = e.currentTarget.value;
                    editor.updateNode(selected.id, (n) => {
                      if (n.inputProps) n.inputProps.value = value;
                    });
                  }}
                  class="h-8 text-xs"
                />
              </label>

              <label class="space-y-1">
                <span class="block text-[10px] font-medium text-muted-foreground">Placeholder</span>
                <Input
                  type="text"
                  value={selected.inputProps.placeholder}
                  oninput={(e) => {
                    const placeholder = e.currentTarget.value;
                    editor.updateNode(selected.id, (n) => {
                      if (n.inputProps) n.inputProps.placeholder = placeholder;
                    });
                  }}
                  class="h-8 text-xs"
                />
              </label>

              <div class="grid grid-cols-2 gap-2">
                <div class="space-y-1.5">
                  <span class="block text-[10px] font-medium text-muted-foreground">Text</span>
                  <input
                    type="color"
                    value={selected.inputProps.textColor.substring(0, 7)}
                    oninput={(e) => {
                      const hex = e.currentTarget.value;
                      editor.updateNode(selected.id, (n) => {
                        if (n.inputProps) n.inputProps.textColor = preserveAlpha(hex, n.inputProps.textColor);
                      });
                    }}
                    class="color-input"
                    aria-label="Input text color"
                  />
                </div>
                <div class="space-y-1.5">
                  <span class="block text-[10px] font-medium text-muted-foreground">Placeholder</span>
                  <input
                    type="color"
                    value={selected.inputProps.placeholderColor.substring(0, 7)}
                    oninput={(e) => {
                      const hex = e.currentTarget.value;
                      editor.updateNode(selected.id, (n) => {
                        if (n.inputProps) n.inputProps.placeholderColor = preserveAlpha(hex, n.inputProps.placeholderColor);
                      });
                    }}
                    class="color-input"
                    aria-label="Input placeholder color"
                  />
                </div>
              </div>
            {/if}
          </section>
        {/if}

        <!-- Typography -->
        {#if selected.type === 'text' && selected.textProps}
          <section class="space-y-3 px-4 py-4">
            <div class="flex items-center gap-2">
              <Type class="size-3.5 text-muted-foreground" />
              <h2 class="text-xs font-medium text-foreground">Typography</h2>
            </div>

            <label class="block space-y-1">
              <span class="block text-[10px] font-medium text-muted-foreground">Content</span>
              <textarea
                rows="2"
                value={selected.textProps.content}
                oninput={(e) => {
                  const text = e.currentTarget.value;
                  editor.updateNode(selected.id, (n) => {
                    if (n.textProps) n.textProps.content = text;
                  });
                }}
                class="w-full resize-none rounded-md border border-input bg-transparent p-2 font-mono text-xs text-foreground outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30"
              ></textarea>
            </label>

            <div class="space-y-1.5">
              <span class="block text-[10px] font-medium text-muted-foreground">§ color palette</span>
              <div class="grid grid-cols-8 gap-1 rounded-md border border-border bg-card p-1.5">
                {#each MC_COLOR_CODES as color}
                  <button
                    onclick={() => insertMcCode(color.code)}
                    title={`${color.name} (${color.code})`}
                    style="background-color: {color.hex}"
                    class="h-5 rounded-sm border border-black/10 transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  ></button>
                {/each}
              </div>
            </div>

            <div class="grid grid-cols-2 gap-2">
              <label class="space-y-1">
                <span class="block text-[10px] font-medium text-muted-foreground">Font</span>
                <div class="relative">
                  <select
                    value={selected.textProps.fontFamily}
                    onchange={(e) => {
                      const font = e.currentTarget.value as any;
                      editor.updateNode(selected.id, (n) => {
                        if (n.textProps) n.textProps.fontFamily = font;
                      });
                    }}
                    class="select-field"
                  >
                    <option value="Inter">Inter</option>
                    <option value="Minecraftia">Minecraftia</option>
                    <option value="JetBrains Mono">JetBrains Mono</option>
                  </select>
                  <ChevronDown class="pointer-events-none absolute right-2 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                </div>
              </label>

              <label class="space-y-1">
                <span class="block text-[10px] font-medium text-muted-foreground">Size</span>
                <Input
                  type="number"
                  min="6"
                  max="72"
                  value={selected.textProps.fontSize}
                  oninput={(e) => {
                    const size = parseInt(e.currentTarget.value) || 12;
                    editor.updateNode(selected.id, (n) => {
                      if (n.textProps) n.textProps.fontSize = size;
                    });
                  }}
                  class="h-8 font-mono text-xs tabular-nums"
                />
              </label>
            </div>

            <div class="flex items-center justify-between">
              <span class="text-[11px] font-medium text-muted-foreground">Text shadow</span>
              <Switch
                checked={selected.textProps.hasShadow ?? false}
                aria-label="Text shadow"
                onCheckedChange={(checked) => {
                  editor.updateNode(selected.id, (n) => {
                    if (n.textProps) n.textProps.hasShadow = checked;
                  });
                }}
              />
            </div>
          </section>
        {/if}
      {/if}
    </TabsContent>

    <!-- Live code -->
    <TabsContent value="code" class="m-0 flex min-h-0 flex-1 flex-col gap-3 p-3">
      <div class="flex items-center justify-between gap-2">
        <div class="grid grid-cols-3 gap-0.5 rounded-md bg-muted p-0.5">
          {#each [
            { id: 'kotlin', label: 'Kotlin' },
            { id: 'vanilla', label: 'Java' },
            { id: 'json', label: 'JSON' },
          ] as target}
            <button
              onclick={() => (codeTarget = target.id as 'kotlin' | 'vanilla' | 'json')}
              class="h-6 rounded-[5px] px-2 text-[11px] font-medium transition-colors {codeTarget === target.id
                ? 'bg-background text-foreground shadow-xs dark:bg-input/70'
                : 'text-muted-foreground hover:text-foreground'}"
            >
              {target.label}
            </button>
          {/each}
        </div>

        <Button variant="outline" size="sm" onclick={copyCode} class="h-7 gap-1.5 px-2 text-xs">
          {#if copyFeedback}
            <Check class="size-3.5" />
            Copied
          {:else}
            <Copy class="size-3.5" />
            Copy
          {/if}
        </Button>
      </div>

      <div class="code-surface min-h-0 flex-1 overflow-auto rounded-md border border-border p-3">
        <pre class="whitespace-pre">{generatedCode}</pre>
      </div>
    </TabsContent>
  </Tabs>
</aside>
