<script lang="ts">
  import { editor } from '$lib/stores/editor.svelte';
  import { MC_COLOR_CODES } from '$lib/types/schema';
  import { generateKotlinNanoVG } from '$lib/codegen/kotlinNanoVG';
  import { generateVanillaMinecraft } from '$lib/codegen/vanillaOpenGL';
  import Button from '$lib/components/ui/button/button.svelte';
  import Badge from '$lib/components/ui/badge/badge.svelte';
  import {
    Sliders,
    Code,
    Check,
    Copy,
    Type,
    Layers,
    Paintbrush,
    CornerUpRight,
    Move,
    Sparkles,
    SunMedium,
    AlignLeft,
    AlignCenter,
    AlignRight,
  } from 'lucide-svelte';

  let activeTab = $state<'inspector' | 'code'>('inspector');
  let codeTarget = $state<'kotlin' | 'vanilla' | 'json'>('kotlin');
  let copyFeedback = $state(false);

  const selected = $derived(editor.selectedNode);

  // Computed generated code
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
</script>

<aside class="w-80 bg-card border-l border-border flex flex-col select-none shrink-0 z-10">
  <!-- Right Sidebar Tabs -->
  <div class="flex border-b border-border bg-secondary/30 p-1 gap-1">
    <button
      onclick={() => (activeTab = 'inspector')}
      class="flex-1 py-1.5 px-2 rounded-md text-xs font-medium flex items-center justify-center gap-1.5 transition-all {activeTab === 'inspector' ? 'bg-secondary text-foreground shadow-xs font-semibold' : 'text-muted-foreground hover:text-foreground'}"
    >
      <Sliders class="w-3.5 h-3.5" />
      Inspector
    </button>
    <button
      onclick={() => (activeTab = 'code')}
      class="flex-1 py-1.5 px-2 rounded-md text-xs font-medium flex items-center justify-center gap-1.5 transition-all {activeTab === 'code' ? 'bg-secondary text-foreground shadow-xs font-semibold' : 'text-muted-foreground hover:text-foreground'}"
    >
      <Code class="w-3.5 h-3.5" />
      Live Code
    </button>
  </div>

  <div class="flex-1 overflow-y-auto p-3">
    <!-- TAB 1: INSPECTOR -->
    {#if activeTab === 'inspector'}
      {#if !selected}
        <div class="h-full flex flex-col items-center justify-center text-center p-6 text-muted-foreground space-y-3">
          <div class="w-12 h-12 rounded-full bg-secondary flex items-center justify-center text-muted-foreground/60">
            <Move class="w-6 h-6" />
          </div>
          <div>
            <div class="text-xs font-semibold text-foreground">No Element Selected</div>
            <div class="text-[11px] text-muted-foreground mt-1 leading-relaxed">
              Click an element on the canvas or pick one from the Layers panel to edit properties.
            </div>
          </div>
        </div>
      {:else}
        <div class="space-y-4">
          <!-- Node Header & Name -->
          <div class="space-y-1.5 pb-3 border-b border-border">
            <div class="flex items-center justify-between">
              <span class="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Element Name
              </span>
              <Badge variant="secondary" class="text-[10px] px-1.5 py-0 capitalize">
                {selected.type}
              </Badge>
            </div>
            <input
              type="text"
              value={selected.name}
              oninput={(e) => {
                const val = (e.target as HTMLInputElement).value;
                editor.updateNode(selected.id, (n) => (n.name = val));
              }}
              class="w-full bg-secondary/50 rounded-md px-2.5 py-1 text-xs border border-border focus:border-primary outline-none text-foreground font-medium"
            />
          </div>

          <!-- 1. TRANSFORM SECTION -->
          <div class="space-y-2 pb-3 border-b border-border">
            <div class="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <Move class="w-3.5 h-3.5" />
              Transform (Bounds)
            </div>

            <div class="grid grid-cols-2 gap-2 text-xs">
              <div class="flex items-center bg-secondary/40 rounded-md border border-border px-2 py-1">
                <span class="text-muted-foreground text-[11px] w-5">X:</span>
                <input
                  type="number"
                  value={Math.round(selected.transform.x)}
                  oninput={(e) => {
                    const v = parseFloat((e.target as HTMLInputElement).value) || 0;
                    editor.updateNode(selected.id, (n) => (n.transform.x = v));
                  }}
                  class="w-full bg-transparent outline-none font-mono text-xs text-foreground"
                />
              </div>

              <div class="flex items-center bg-secondary/40 rounded-md border border-border px-2 py-1">
                <span class="text-muted-foreground text-[11px] w-5">Y:</span>
                <input
                  type="number"
                  value={Math.round(selected.transform.y)}
                  oninput={(e) => {
                    const v = parseFloat((e.target as HTMLInputElement).value) || 0;
                    editor.updateNode(selected.id, (n) => (n.transform.y = v));
                  }}
                  class="w-full bg-transparent outline-none font-mono text-xs text-foreground"
                />
              </div>

              <div class="flex items-center bg-secondary/40 rounded-md border border-border px-2 py-1">
                <span class="text-muted-foreground text-[11px] w-5">W:</span>
                <input
                  type="number"
                  value={Math.round(selected.transform.width)}
                  oninput={(e) => {
                    const v = Math.max(5, parseFloat((e.target as HTMLInputElement).value) || 5);
                    editor.updateNode(selected.id, (n) => (n.transform.width = v));
                  }}
                  class="w-full bg-transparent outline-none font-mono text-xs text-foreground"
                />
              </div>

              <div class="flex items-center bg-secondary/40 rounded-md border border-border px-2 py-1">
                <span class="text-muted-foreground text-[11px] w-5">H:</span>
                <input
                  type="number"
                  value={Math.round(selected.transform.height)}
                  oninput={(e) => {
                    const v = Math.max(5, parseFloat((e.target as HTMLInputElement).value) || 5);
                    editor.updateNode(selected.id, (n) => (n.transform.height = v));
                  }}
                  class="w-full bg-transparent outline-none font-mono text-xs text-foreground"
                />
              </div>
            </div>

            <!-- Anchors -->
            <div class="pt-1">
              <div class="text-[10px] text-muted-foreground mb-1">Anchor (Responsive pin):</div>
              <div class="grid grid-cols-2 gap-1.5 text-xs">
                <select
                  value={selected.anchors.horizontal}
                  onchange={(e) => {
                    const val = (e.target as HTMLSelectElement).value as any;
                    editor.updateNode(selected.id, (n) => (n.anchors.horizontal = val));
                  }}
                  class="bg-secondary/40 border border-border rounded-md px-2 py-1 text-xs text-foreground outline-none"
                >
                  <option value="left">H: Left</option>
                  <option value="center">H: Center</option>
                  <option value="right">H: Right</option>
                  <option value="stretch">H: Stretch</option>
                </select>

                <select
                  value={selected.anchors.vertical}
                  onchange={(e) => {
                    const val = (e.target as HTMLSelectElement).value as any;
                    editor.updateNode(selected.id, (n) => (n.anchors.vertical = val));
                  }}
                  class="bg-secondary/40 border border-border rounded-md px-2 py-1 text-xs text-foreground outline-none"
                >
                  <option value="top">V: Top</option>
                  <option value="center">V: Center</option>
                  <option value="bottom">V: Bottom</option>
                  <option value="stretch">V: Stretch</option>
                </select>
              </div>
            </div>
          </div>

          <!-- 2. APPEARANCE SECTION -->
          <div class="space-y-3 pb-3 border-b border-border">
            <div class="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <Paintbrush class="w-3.5 h-3.5" />
              Appearance & Styles
            </div>

            <!-- Fill Type -->
            <div class="space-y-1.5">
              <div class="text-[10px] text-muted-foreground">Fill Type:</div>
              <div class="flex bg-secondary/40 p-0.5 rounded-md border border-border text-xs">
                {#each ['solid', 'gradient', 'none'] as type}
                  <button
                    onclick={() => {
                      editor.updateNode(selected.id, (n) => {
                        n.style.fillType = type as any;
                        if (type === 'gradient' && !n.style.gradient) {
                          n.style.gradient = {
                            type: 'linear',
                            startColor: '#7c3aed',
                            endColor: '#3b82f6',
                            angle: 90,
                          };
                        }
                      });
                    }}
                    class="flex-1 py-1 rounded text-[11px] capitalize font-medium transition-all {selected.style.fillType === type ? 'bg-primary text-primary-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground'}"
                  >
                    {type}
                  </button>
                {/each}
              </div>
            </div>

            <!-- Fill Color -->
            {#if selected.style.fillType === 'solid'}
              <div class="flex items-center gap-2">
                <input
                  type="color"
                  value={selected.style.fillColor.substring(0, 7)}
                  oninput={(e) => {
                    const hex = (e.target as HTMLInputElement).value;
                    editor.updateNode(selected.id, (n) => (n.style.fillColor = hex));
                  }}
                  class="w-7 h-7 rounded border border-border cursor-pointer bg-transparent p-0"
                />
                <input
                  type="text"
                  value={selected.style.fillColor}
                  oninput={(e) => {
                    const hex = (e.target as HTMLInputElement).value;
                    editor.updateNode(selected.id, (n) => (n.style.fillColor = hex));
                  }}
                  class="flex-1 bg-secondary/40 rounded-md px-2 py-1 text-xs border border-border font-mono text-foreground outline-none"
                  placeholder="#RRGGBBAA"
                />
              </div>
            {:else if selected.style.fillType === 'gradient' && selected.style.gradient}
              <div class="space-y-2 bg-secondary/30 p-2.5 rounded-lg border border-border">
                <div class="flex items-center justify-between text-xs">
                  <span class="text-[11px] text-muted-foreground">Start:</span>
                  <input
                    type="color"
                    value={selected.style.gradient.startColor.substring(0, 7)}
                    oninput={(e) => {
                      const hex = (e.target as HTMLInputElement).value;
                      editor.updateNode(selected.id, (n) => {
                        if (n.style.gradient) n.style.gradient.startColor = hex;
                      });
                    }}
                    class="w-6 h-6 rounded border border-border cursor-pointer bg-transparent p-0"
                  />
                  <input
                    type="text"
                    value={selected.style.gradient.startColor}
                    oninput={(e) => {
                      const hex = (e.target as HTMLInputElement).value;
                      editor.updateNode(selected.id, (n) => {
                        if (n.style.gradient) n.style.gradient.startColor = hex;
                      });
                    }}
                    class="w-24 bg-secondary/60 rounded px-1.5 py-0.5 text-[11px] font-mono border border-border outline-none text-foreground"
                  />
                </div>

                <div class="flex items-center justify-between text-xs">
                  <span class="text-[11px] text-muted-foreground">End:</span>
                  <input
                    type="color"
                    value={selected.style.gradient.endColor.substring(0, 7)}
                    oninput={(e) => {
                      const hex = (e.target as HTMLInputElement).value;
                      editor.updateNode(selected.id, (n) => {
                        if (n.style.gradient) n.style.gradient.endColor = hex;
                      });
                    }}
                    class="w-6 h-6 rounded border border-border cursor-pointer bg-transparent p-0"
                  />
                  <input
                    type="text"
                    value={selected.style.gradient.endColor}
                    oninput={(e) => {
                      const hex = (e.target as HTMLInputElement).value;
                      editor.updateNode(selected.id, (n) => {
                        if (n.style.gradient) n.style.gradient.endColor = hex;
                      });
                    }}
                    class="w-24 bg-secondary/60 rounded px-1.5 py-0.5 text-[11px] font-mono border border-border outline-none text-foreground"
                  />
                </div>

                <div class="space-y-1">
                  <div class="flex justify-between text-[11px] text-muted-foreground">
                    <span>Angle:</span>
                    <span class="font-mono">{selected.style.gradient.angle ?? 90}°</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="360"
                    value={selected.style.gradient.angle ?? 90}
                    oninput={(e) => {
                      const a = parseInt((e.target as HTMLInputElement).value);
                      editor.updateNode(selected.id, (n) => {
                        if (n.style.gradient) n.style.gradient.angle = a;
                      });
                    }}
                    class="w-full accent-primary cursor-pointer"
                  />
                </div>
              </div>
            {/if}

            <!-- Corner Radii (4 corners) -->
            <div class="space-y-1.5">
              <div class="text-[10px] text-muted-foreground">Corner Radius (TL, TR, BR, BL):</div>
              <div class="grid grid-cols-4 gap-1">
                {#each [0, 1, 2, 3] as idx}
                  <div class="flex items-center bg-secondary/40 rounded px-1.5 py-1 border border-border">
                    <input
                      type="number"
                      min="0"
                      value={selected.style.radius[idx]}
                      oninput={(e) => {
                        const val = Math.max(0, parseInt((e.target as HTMLInputElement).value) || 0);
                        editor.updateNode(selected.id, (n) => (n.style.radius[idx] = val));
                      }}
                      class="w-full bg-transparent text-center font-mono text-[11px] outline-none text-foreground"
                    />
                  </div>
                {/each}
              </div>
            </div>

            <!-- Shadow / NanoVG Glow -->
            <div class="space-y-2 pt-1">
              <div class="flex items-center justify-between">
                <span class="text-[10px] text-muted-foreground">Drop Shadow / Glow:</span>
                <input
                  type="checkbox"
                  checked={selected.style.shadow?.enabled ?? false}
                  onchange={(e) => {
                    const checked = (e.target as HTMLInputElement).checked;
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
                  class="accent-primary cursor-pointer"
                />
              </div>

              {#if selected.style.shadow?.enabled}
                <div class="space-y-2 bg-secondary/30 p-2 rounded-lg border border-border text-xs">
                  <div class="flex items-center gap-2">
                    <input
                      type="color"
                      value={selected.style.shadow.color.substring(0, 7)}
                      oninput={(e) => {
                        const hex = (e.target as HTMLInputElement).value;
                        editor.updateNode(selected.id, (n) => {
                          if (n.style.shadow) n.style.shadow.color = hex;
                        });
                      }}
                      class="w-5 h-5 rounded border border-border cursor-pointer bg-transparent p-0"
                    />
                    <input
                      type="text"
                      value={selected.style.shadow.color}
                      oninput={(e) => {
                        const hex = (e.target as HTMLInputElement).value;
                        editor.updateNode(selected.id, (n) => {
                          if (n.style.shadow) n.style.shadow.color = hex;
                        });
                      }}
                      class="flex-1 bg-secondary/50 rounded px-1.5 py-0.5 text-[11px] font-mono border border-border outline-none text-foreground"
                    />
                  </div>

                  <div class="grid grid-cols-2 gap-2">
                    <div>
                      <span class="text-[10px] text-muted-foreground">Blur:</span>
                      <input
                        type="number"
                        min="0"
                        value={selected.style.shadow.blur}
                        oninput={(e) => {
                          const v = parseInt((e.target as HTMLInputElement).value) || 0;
                          editor.updateNode(selected.id, (n) => {
                            if (n.style.shadow) n.style.shadow.blur = v;
                          });
                        }}
                        class="w-full bg-secondary/50 rounded px-1.5 py-0.5 text-xs font-mono border border-border outline-none text-foreground"
                      />
                    </div>
                    <div>
                      <span class="text-[10px] text-muted-foreground">Spread:</span>
                      <input
                        type="number"
                        min="0"
                        value={selected.style.shadow.spread}
                        oninput={(e) => {
                          const v = parseInt((e.target as HTMLInputElement).value) || 0;
                          editor.updateNode(selected.id, (n) => {
                            if (n.style.shadow) n.style.shadow.spread = v;
                          });
                        }}
                        class="w-full bg-secondary/50 rounded px-1.5 py-0.5 text-xs font-mono border border-border outline-none text-foreground"
                      />
                    </div>
                  </div>
                </div>
              {/if}
            </div>
          </div>

          <!-- 3. TYPOGRAPHY SECTION (If Text Node) -->
          {#if selected.type === 'text' && selected.textProps}
            <div class="space-y-3">
              <div class="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <Type class="w-3.5 h-3.5" />
                Minecraft Typography
              </div>

              <!-- Text Content Input -->
              <div class="space-y-1">
                <span class="text-[10px] text-muted-foreground">Text Content:</span>
                <textarea
                  rows="2"
                  value={selected.textProps.content}
                  oninput={(e) => {
                    const text = (e.target as HTMLTextAreaElement).value;
                    editor.updateNode(selected.id, (n) => {
                      if (n.textProps) n.textProps.content = text;
                    });
                  }}
                  class="w-full bg-secondary/40 rounded-md p-2 text-xs border border-border font-mono outline-none text-foreground resize-none"
                ></textarea>
              </div>

              <!-- MC § Color Codes Quick Insert Buttons -->
              <div class="space-y-1">
                <span class="text-[10px] text-muted-foreground">Minecraft § Color Palette:</span>
                <div class="grid grid-cols-8 gap-1 p-1.5 bg-secondary/30 rounded-lg border border-border">
                  {#each MC_COLOR_CODES as c}
                    <button
                      onclick={() => insertMcCode(c.code)}
                      title={`${c.name} (${c.code})`}
                      style="background-color: {c.hex}"
                      class="h-5 rounded border border-white/20 hover:scale-110 transition-transform cursor-pointer shadow-xs"
                    ></button>
                  {/each}
                </div>
              </div>

              <!-- Font Family & Size -->
              <div class="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <span class="text-[10px] text-muted-foreground">Font:</span>
                  <select
                    value={selected.textProps.fontFamily}
                    onchange={(e) => {
                      const f = (e.target as HTMLSelectElement).value as any;
                      editor.updateNode(selected.id, (n) => {
                        if (n.textProps) n.textProps.fontFamily = f;
                      });
                    }}
                    class="w-full bg-secondary/40 border border-border rounded-md px-2 py-1 text-xs text-foreground outline-none mt-0.5"
                  >
                    <option value="Inter">Inter</option>
                    <option value="Minecraftia">Minecraftia</option>
                    <option value="JetBrains Mono">JetBrains Mono</option>
                  </select>
                </div>

                <div>
                  <span class="text-[10px] text-muted-foreground">Size (px):</span>
                  <input
                    type="number"
                    min="6"
                    max="72"
                    value={selected.textProps.fontSize}
                    oninput={(e) => {
                      const s = parseInt((e.target as HTMLInputElement).value) || 12;
                      editor.updateNode(selected.id, (n) => {
                        if (n.textProps) n.textProps.fontSize = s;
                      });
                    }}
                    class="w-full bg-secondary/40 border border-border rounded-md px-2 py-1 text-xs text-foreground font-mono outline-none mt-0.5"
                  />
                </div>
              </div>

              <!-- Shadow toggle -->
              <div class="flex items-center justify-between text-xs pt-1">
                <span class="text-muted-foreground">Text Drop Shadow:</span>
                <input
                  type="checkbox"
                  checked={selected.textProps.hasShadow ?? false}
                  onchange={(e) => {
                    const c = (e.target as HTMLInputElement).checked;
                    editor.updateNode(selected.id, (n) => {
                      if (n.textProps) n.textProps.hasShadow = c;
                    });
                  }}
                  class="accent-primary cursor-pointer"
                />
              </div>
            </div>
          {/if}
        </div>
      {/if}

    <!-- TAB 2: LIVE CODE -->
    {:else if activeTab === 'code'}
      <div class="h-full flex flex-col space-y-2">
        <div class="flex items-center justify-between">
          <div class="flex bg-secondary/40 p-0.5 rounded-md border border-border text-xs">
            <button
              onclick={() => (codeTarget = 'kotlin')}
              class="px-2 py-1 rounded text-[11px] font-semibold transition-all {codeTarget === 'kotlin' ? 'bg-primary text-primary-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground'}"
            >
              Kotlin (NanoVG)
            </button>
            <button
              onclick={() => (codeTarget = 'vanilla')}
              class="px-2 py-1 rounded text-[11px] font-semibold transition-all {codeTarget === 'vanilla' ? 'bg-primary text-primary-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground'}"
            >
              Vanilla GL
            </button>
            <button
              onclick={() => (codeTarget = 'json')}
              class="px-2 py-1 rounded text-[11px] font-semibold transition-all {codeTarget === 'json' ? 'bg-primary text-primary-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground'}"
            >
              JSON
            </button>
          </div>

          <Button
            variant="outline"
            size="xs"
            onclick={copyCode}
            class="text-xs gap-1 border-primary/40 text-primary hover:bg-primary/10"
          >
            {#if copyFeedback}
              <Check class="w-3.5 h-3.5 text-green-400" />
              Copied!
            {:else}
              <Copy class="w-3.5 h-3.5" />
              Copy
            {/if}
          </Button>
        </div>

        <!-- Code Block -->
        <div class="flex-1 bg-[#090a0f] rounded-lg border border-border p-3 overflow-auto font-mono text-[11px] leading-relaxed text-indigo-200 selection:bg-purple-500/30">
          <pre class="whitespace-pre">{generatedCode}</pre>
        </div>
      </div>
    {/if}
  </div>
</aside>
