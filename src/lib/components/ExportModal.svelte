<script lang="ts">
	import { editor } from '$lib/stores/editor.svelte';
	import { generateKotlinNanoVG } from '$lib/codegen/kotlinNanoVG';
	import { generateVanillaMinecraft } from '$lib/codegen/vanillaOpenGL';
	import { analyzeFidelity } from '$lib/codegen/fidelity';
	import { countNodesDeep } from '$lib/utils/nodes';
	import { MAX_DOCUMENT_BYTES } from '$lib/utils/limits';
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
	const fidelityIssues = $derived.by(() => {
		if (exportFormat === 'kotlin') return analyzeFidelity(editor.nodes, 'kotlin');
		if (exportFormat === 'vanilla') return analyzeFidelity(editor.nodes, 'vanilla');
		return [];
	});

	const codeContent = $derived.by(() => {
		if (exportFormat === 'kotlin') return generateKotlinNanoVG(editor.nodes);
		if (exportFormat === 'vanilla') return generateVanillaMinecraft(editor.nodes);
		if (exportFormat === 'json') return JSON.stringify(editor.exportDocument(), null, 2);
		return '';
	});

	let pngUrl = $state('');
	let pngError = $state<string | null>(null);
	let pngPending = $state(false);

	const exportOversize = $derived(
		exportFormat === 'json' && codeContent.length > MAX_DOCUMENT_BYTES
	);

	$effect(() => {
		void editor.revision;
		if (!open || exportFormat !== 'png') {
			pngUrl = '';
			pngError = null;
			pngPending = false;
			return;
		}

		const screen = editor.scaledResolution;
		const nodes = editor.nodes;
		let cancelled = false;
		pngUrl = '';
		pngError = null;
		pngPending = true;
		void renderScreenPng(nodes, screen.width, screen.height, 2, editor.background)
			.then((url) => {
				if (cancelled) return;
				pngUrl = url;
				pngPending = false;
			})
			.catch((error) => {
				if (cancelled) return;
				console.error('PNG export failed', error);
				pngError =
					'PNG export failed. An image may be blocked by the browser; re-upload it and try again.';
				pngPending = false;
			});
		return () => {
			cancelled = true;
		};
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
	<Dialog.Content
		class="flex h-[min(88vh,760px)] max-w-3xl flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl"
	>
		<Dialog.Header class="shrink-0 gap-1 border-b border-border px-5 py-4 pr-12">
			<Dialog.Title class="flex items-center gap-2 text-sm font-medium">
				<FileCode class="size-4 text-muted-foreground" />
				Export
			</Dialog.Title>
			<Dialog.Description class="text-xs text-muted-foreground">
				Copy or download Minecraft 1.8.9 code, the document JSON, or a PNG of the screen.
				Code targets list their known approximations before you export.
			</Dialog.Description>
		</Dialog.Header>

		<div class="flex shrink-0 items-center justify-between gap-3 border-b border-border px-5 py-3">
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
						class="h-7 rounded-md px-2.5 text-[11px] font-medium transition-colors {exportFormat ===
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

		{#if !isImage && fidelityIssues.length > 0}
			<details class="shrink-0 border-b border-border bg-muted/40 px-5 py-2 text-[11px] text-muted-foreground">
				<summary class="cursor-pointer select-none font-medium text-foreground">
					{fidelityIssues.length}
					{fidelityIssues.length === 1 ? 'element' : 'elements'} will be approximated in this target
				</summary>
				<ul class="mt-1.5 max-h-16 space-y-1 overflow-auto pl-4">
					{#each fidelityIssues as issue (issue.nodeId)}
						<li class="leading-relaxed">
							<span class="font-medium text-foreground">{issue.nodeName}</span>
							<span class="text-muted-foreground">({issue.nodeType})</span>
							— {issue.losses.join('; ')}
						</li>
					{/each}
				</ul>
			</details>
		{/if}

		{#if exportOversize}
			<div class="shrink-0 border-b border-border bg-destructive/5 px-5 py-2 text-[11px] leading-relaxed text-destructive">
				This document is larger than the {Math.round(MAX_DOCUMENT_BYTES / 1_000_000)} MB
				import limit. Reduce embedded images before sharing the JSON; code and PNG exports
				are unaffected.
			</div>
		{/if}

		{#if !isImage && exportFormat !== 'json' && editor.background.fillType !== 'none'}
			<div class="shrink-0 border-b border-border bg-muted/40 px-5 py-2 text-[11px] leading-relaxed text-muted-foreground">
				The document background is included in PNG and JSON exports; generated code draws
				only the layers.
			</div>
		{/if}

		{#if isImage}
			<div class="checkerboard flex min-h-0 flex-1 items-center justify-center overflow-auto p-5">
				{#if pngUrl}
					<img
						src={pngUrl}
						alt="Exported Minecraft screen preview"
						class="max-h-[46vh] max-w-full shadow-lg"
						style="image-rendering: pixelated"
					/>
				{:else if pngError}
					<span class="max-w-sm text-center text-xs leading-relaxed text-destructive">
						{pngError}
					</span>
				{:else}
					<span class="text-xs text-muted-foreground">
						{pngPending ? 'Rendering preview…' : 'No preview available.'}
					</span>
				{/if}
			</div>
		{:else}
			<div class="code-surface min-h-0 flex-1 select-text overflow-auto p-4">
				<pre class="whitespace-pre">{codeContent}</pre>
			</div>
		{/if}

		<Dialog.Footer class="mx-0 mb-0 shrink-0 flex-col-reverse gap-2 rounded-b-xl border-t bg-muted/40 px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
			<span class="text-[11px] text-muted-foreground">
				{totalNodes}
				{totalNodes === 1 ? 'element' : 'elements'} ·
				{editor.scaledResolution.width}×{editor.scaledResolution.height} GUI pixels
				{#if isImage}
					· {editor.background.fillType === 'none' ? 'transparent' : 'with background'} 2× PNG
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

				<Button
					size="sm"
					onclick={downloadFile}
					disabled={exportOversize || (isImage && !pngUrl)}
					class="h-8 gap-1.5 text-xs"
					title={exportOversize
						? 'Document exceeds the import size limit'
						: isImage && !pngUrl
							? 'PNG preview is not ready'
							: 'Download'}
				>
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
