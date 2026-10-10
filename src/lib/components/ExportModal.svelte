<script lang="ts">
  import { editor } from '$lib/stores/editor.svelte';
  import { generateKotlinNanoVG } from '$lib/codegen/kotlinNanoVG';
  import { generateVanillaMinecraft } from '$lib/codegen/vanillaOpenGL';
  import Button from '$lib/components/ui/button/button.svelte';
  import Badge from '$lib/components/ui/badge/badge.svelte';
  import { X, Download, Copy, Check, FileCode, Sparkles } from 'lucide-svelte';

  interface Props {
    open: boolean;
    onClose: () => void;
  }

  let { open, onClose }: Props = $props();

  let exportFormat = $state<'kotlin' | 'vanilla' | 'json'>('kotlin');
  let copied = $state(false);

  const codeContent = $derived.by(() => {
    if (exportFormat === 'kotlin') {
      return generateKotlinNanoVG(editor.nodes);
    } else if (exportFormat === 'vanilla') {
      return generateVanillaMinecraft(editor.nodes);
    } else {
      return JSON.stringify(editor.nodes, null, 2);
    }
  });

  const fileName = $derived.by(() => {
    if (exportFormat === 'kotlin') return 'GeneratedScreen.kt';
    if (exportFormat === 'vanilla') return 'CustomGuiScreen.java';
    return 'gl-ui-layout.json';
  });

  async function copyToClipboard() {
    try {
      await navigator.clipboard.writeText(codeContent);
      copied = true;
      setTimeout(() => (copied = false), 2000);
    } catch (e) {
      console.error(e);
    }
  }

  function downloadFile() {
    const blob = new Blob([codeContent], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
  }
</script>

{#if open}
  <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
    <div class="bg-card border border-border rounded-xl shadow-2xl w-full max-w-3xl flex flex-col max-h-[85vh] overflow-hidden">
      <!-- Modal Header -->
      <div class="flex items-center justify-between px-5 py-4 border-b border-border bg-secondary/20">
        <div class="flex items-center gap-2.5">
          <div class="w-8 h-8 rounded-lg bg-primary/20 flex items-center justify-center text-primary">
            <FileCode class="w-4.5 h-4.5" />
          </div>
          <div>
            <h2 class="text-sm font-bold text-foreground">Export Generated Code</h2>
            <p class="text-xs text-muted-foreground">Download or copy ready-to-run Minecraft 1.8.9 code</p>
          </div>
        </div>

        <button
          onclick={onClose}
          class="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
        >
          <X class="w-5 h-5" />
        </button>
      </div>

      <!-- Format Switcher & Details -->
      <div class="px-5 py-3 border-b border-border bg-secondary/10 flex items-center justify-between">
        <div class="flex bg-secondary/60 p-1 rounded-lg border border-border text-xs">
          <button
            onclick={() => (exportFormat = 'kotlin')}
            class="px-3 py-1 rounded-md font-semibold transition-all {exportFormat === 'kotlin' ? 'bg-primary text-primary-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground'}"
          >
            Kotlin (NanoVG)
          </button>
          <button
            onclick={() => (exportFormat = 'vanilla')}
            class="px-3 py-1 rounded-md font-semibold transition-all {exportFormat === 'vanilla' ? 'bg-primary text-primary-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground'}"
          >
            Vanilla MC 1.8.9
          </button>
          <button
            onclick={() => (exportFormat = 'json')}
            class="px-3 py-1 rounded-md font-semibold transition-all {exportFormat === 'json' ? 'bg-primary text-primary-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground'}"
          >
            JSON Schema
          </button>
        </div>

        <span class="text-xs font-mono text-muted-foreground">{fileName}</span>
      </div>

      <!-- Code Preview Area -->
      <div class="flex-1 overflow-auto p-4 bg-[#08090d] font-mono text-xs text-indigo-100 leading-relaxed">
        <pre class="whitespace-pre">{codeContent}</pre>
      </div>

      <!-- Footer Buttons -->
      <div class="px-5 py-3 border-t border-border bg-secondary/20 flex items-center justify-between">
        <span class="text-xs text-muted-foreground">
          {editor.nodes.length} elements converted to OpenGL / NanoVG draw calls
        </span>

        <div class="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onclick={copyToClipboard}
            class="gap-1.5 text-xs font-medium"
          >
            {#if copied}
              <Check class="w-3.5 h-3.5 text-green-400" />
              Copied!
            {:else}
              <Copy class="w-3.5 h-3.5" />
              Copy Code
            {/if}
          </Button>

          <Button
            variant="default"
            size="sm"
            onclick={downloadFile}
            class="bg-primary hover:bg-primary/90 text-primary-foreground gap-1.5 text-xs font-medium"
          >
            <Download class="w-3.5 h-3.5" />
            Download {fileName}
          </Button>
        </div>
      </div>
    </div>
  </div>
{/if}
