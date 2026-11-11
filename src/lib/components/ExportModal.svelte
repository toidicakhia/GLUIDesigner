<script lang="ts">
  import { editor } from '$lib/stores/editor.svelte';
  import { generateKotlinNanoVG } from '$lib/codegen/kotlinNanoVG';
  import { generateVanillaMinecraft } from '$lib/codegen/vanillaOpenGL';
  import Button from '$lib/components/ui/button/button.svelte';
  import * as Dialog from '$lib/components/ui/dialog';
  import { Download, Copy, Check, FileCode } from '@lucide/svelte';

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

<Dialog.Root {open} onOpenChange={(next) => !next && onClose()}>
  <Dialog.Content class="max-h-[85vh] max-w-3xl gap-0 overflow-hidden p-0 sm:max-w-3xl">
    <Dialog.Header class="gap-1 border-b border-border px-5 py-4 pr-12">
      <Dialog.Title class="flex items-center gap-2 text-sm font-medium">
        <FileCode class="size-4 text-muted-foreground" />
        Export code
      </Dialog.Title>
      <Dialog.Description class="text-xs text-muted-foreground">
        Copy or download ready-to-run Minecraft 1.8.9 code.
      </Dialog.Description>
    </Dialog.Header>

    <div class="flex items-center justify-between gap-3 border-b border-border px-5 py-3">
      <div class="grid grid-cols-3 gap-0.5 rounded-md bg-muted p-0.5">
        {#each [
          { id: 'kotlin', label: 'Kotlin / NanoVG' },
          { id: 'vanilla', label: 'Java / OpenGL' },
          { id: 'json', label: 'JSON' },
        ] as format}
          <button
            onclick={() => (exportFormat = format.id as 'kotlin' | 'vanilla' | 'json')}
            class="h-7 rounded-[5px] px-2.5 text-[11px] font-medium transition-colors {exportFormat === format.id
              ? 'bg-background text-foreground shadow-xs dark:bg-input/70'
              : 'text-muted-foreground hover:text-foreground'}"
          >
            {format.label}
          </button>
        {/each}
      </div>

      <span class="hidden font-mono text-[11px] text-muted-foreground sm:block">{fileName}</span>
    </div>

    <div class="code-surface max-h-[52vh] min-h-[280px] overflow-auto p-4">
      <pre class="whitespace-pre">{codeContent}</pre>
    </div>

    <Dialog.Footer class="mx-0 mb-0 flex-col-reverse gap-2 rounded-b-xl border-t bg-muted/40 px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
      <span class="text-[11px] text-muted-foreground">
        {editor.nodes.length} {editor.nodes.length === 1 ? 'element' : 'elements'} converted to draw calls
      </span>

      <div class="flex items-center gap-2">
        <Button variant="outline" size="sm" onclick={copyToClipboard} class="h-8 gap-1.5 text-xs">
          {#if copied}
            <Check class="size-3.5" />
            Copied
          {:else}
            <Copy class="size-3.5" />
            Copy code
          {/if}
        </Button>

        <Button size="sm" onclick={downloadFile} class="h-8 gap-1.5 text-xs">
          <Download class="size-3.5" />
          Download
        </Button>
      </div>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
