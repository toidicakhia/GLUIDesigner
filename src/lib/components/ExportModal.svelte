<script lang="ts">
	import { editor } from '$lib/stores/editor.svelte';
	import { generateKotlinNanoVG } from '$lib/codegen/kotlinNanoVG';
	import { generateVanillaMinecraft } from '$lib/codegen/vanillaOpenGL';
	import { countNodesDeep } from '$lib/utils/nodes';
	import { renderScreenPng } from '$lib/canvas/exportImage';
	import { copyText } from '$lib/utils/clipboard';
	import Button from '$lib/components/ui/button/button.svelte';
	import * as Dialog from '$lib/components/ui/dialog';
	import { Check, Copy, Download, FileCode, ImageDown } from '@lucide/svelte';

	interface Props {
		open: boolean;
		onClose: () => void;
	}

	let { open, onClose }: Props = $props();

	type ExportFormat = 'kotlin' | 'vanilla' | 'json' | 'png';

	let exportFormat = $state<ExportFormat>('kotlin');
	let copied = $state(false);
	let copyError = $state(false);
	let feedbackTimer: ReturnType<typeof setTimeout> | undefined;

	const isImage = $derived(exportFormat === 'png');
	const totalNodes = $derived(countNodesDeep(editor.nodes));

	const codeContent = $derived.by(() => {
		if (exportFormat === 'kotlin') return generateKotlinNanoVG(editor.nodes);
		if (exportFormat === 'vanilla') return generateVanillaMinecraft(editor.nodes);
		if (exportFormat === 'json') return JSON.stringify(editor.exportDocument(), null, 2);
		return '';
	});

	const pngUrl = $derived.by(() => {
		if (!open || exportFormat !== 'png') return '';
		const screen = editor.scaledResolution;
		return renderScreenPng(editor.nodes, screen.width, screen.height, 2);
	});

	const fileName = $derived.by(() => {
		if (exportFormat === 'kotlin') return 'GeneratedScreen.kt';
		if (exportFormat === 'vanilla') return 'CustomGuiScreen.java';
		if (exportFormat === 'json') return 'gl-ui-document.json';
		return 'gl-ui-screen.png';
	});

	function flashFeedback(error: boolean) {
		copied = !error;
		copyError = error;
		if (feedbackTimer) clearTimeout(feedbackTimer);
		feedbackTimer = setTimeout(() => {
			copied = false;
			copyError = false;
		}, 2000);
	}

	async function copyToClipboard() {
		if (isImage) return;
		flashFeedback(!(await copyText(codeContent)));
	}

	function downloadFile() {
		if (isImage) {
			if (!pngUrl) return;
			const link = document.createElement('a');
			link.href = pngUrl;
			link.download = fileName;
			link.click();
			return;
		}

		const blob = new Blob([codeContent], { type: 'text/plain;charset=utf-8' });
		const url = URL.createObjectURL(blob);
		const link = document.createElement('a');
		link.href = url;
		link.download = fileName;
		link.click();
		setTimeout(() => URL.revokeObjectURL(url), 1000);
	}
</script>

<Dialog.Root {open} onOpenChange={(next) => !next && onClose()}>
	<Dialog.Content class="max-h-[88vh] max-w-3xl gap-0 overflow-hidden p-0 sm:max-w-3xl">
		<Dialog.Header class="gap-1 border-b border-border px-5 py-4 pr-12">
			<Dialog.Title class="flex items-center gap-2 text-sm font-medium">
				<FileCode class="size-4 text-muted-foreground" />
				Export
			</Dialog.Title>
			<Dialog.Description class="text-xs text-muted-foreground">
				Copy or download ready-to-run Minecraft 1.8.9 code, the document JSON, or a transparent
				PNG of the screen.
			</Dialog.Description>
		</Dialog.Header>

		<div class="flex items-center justify-between gap-3 border-b border-border px-5 py-3">
			<div class="grid grid-cols-4 gap-0.5 rounded-md bg-muted p-0.5">
				{#each [
					{ id: 'kotlin', label: 'Kotlin / NanoVG' },
					{ id: 'vanilla', label: 'Java / OpenGL' },
					{ id: 'json', label: 'JSON' },
					{ id: 'png', label: 'PNG' },
				] as format (format.id)}
					<button
						onclick={() => (exportFormat = format.id as ExportFormat)}
						aria-pressed={exportFormat === format.id}
						class="h-7 rounded-[5px] px-2.5 text-[11px] font-medium transition-colors {exportFormat ===
						format.id
							? 'bg-background text-foreground shadow-xs dark:bg-input/70'
							: 'text-muted-foreground hover:text-foreground'}"
					>
						{format.label}
					</button>
				{/each}
			</div>

			<span class="hidden font-mono text-[11px] text-muted-foreground sm:block">{fileName}</span>
		</div>

		{#if isImage}
			<div class="checkerboard flex max-h-[52vh] min-h-[280px] items-center justify-center overflow-auto p-5">
				{#if pngUrl}
					<img
						src={pngUrl}
						alt="Exported Minecraft screen preview"
						class="max-h-[46vh] max-w-full shadow-lg"
						style="image-rendering: pixelated"
					/>
				{:else}
					<span class="text-xs text-muted-foreground">Rendering preview…</span>
				{/if}
			</div>
		{:else}
			<div class="code-surface max-h-[52vh] min-h-[280px] select-text overflow-auto p-4">
				<pre class="whitespace-pre">{codeContent}</pre>
			</div>
		{/if}

		<Dialog.Footer class="mx-0 mb-0 flex-col-reverse gap-2 rounded-b-xl border-t bg-muted/40 px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
			<span class="text-[11px] text-muted-foreground">
				{totalNodes}
				{totalNodes === 1 ? 'element' : 'elements'} ·
				{editor.scaledResolution.width}×{editor.scaledResolution.height} GUI pixels
				{#if isImage}
					· transparent 2× PNG
				{/if}
			</span>

			<div class="flex items-center gap-2">
				{#if !isImage}
					<Button variant="outline" size="sm" onclick={copyToClipboard} class="h-8 gap-1.5 text-xs">
						{#if copied}
							<Check class="size-3.5" />
							Copied
						{:else if copyError}
							Copy failed
						{:else}
							<Copy class="size-3.5" />
							Copy code
						{/if}
					</Button>
				{/if}

				<Button size="sm" onclick={downloadFile} class="h-8 gap-1.5 text-xs">
					{#if isImage}
						<ImageDown class="size-3.5" />
						Download PNG
					{:else}
						<Download class="size-3.5" />
						Download
					{/if}
				</Button>
			</div>
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>
