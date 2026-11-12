<script lang="ts">
	import { editor } from '$lib/stores/editor.svelte';
	import * as Dialog from '$lib/components/ui/dialog';
	import Button from '$lib/components/ui/button/button.svelte';
	import { Textarea } from '$lib/components/ui/textarea';
	import { MAX_DOCUMENT_BYTES } from '$lib/utils/limits';
	import { AlertCircle, FileCode, Upload } from '@lucide/svelte';

	interface Props {
		open: boolean;
	}

	let { open = $bindable(false) }: Props = $props();

	let text = $state('');
	let fileName = $state('');
	let error = $state('');
	let fileInput = $state<HTMLInputElement | null>(null);
	let dragging = $state(false);

	const MAX_SIZE = MAX_DOCUMENT_BYTES;
	const PLACEHOLDER = '{"version": 2, "nodes": [ ... ]}';

	function reset() {
		text = '';
		fileName = '';
		error = '';
		dragging = false;
		if (fileInput) fileInput.value = '';
	}

	function readFile(file: File) {
		if (file.size > MAX_SIZE) {
			error = `That file is larger than ${Math.round(MAX_SIZE / 1_000_000)} MB.`;
			return;
		}
		fileName = file.name;
		error = '';
		const reader = new FileReader();
		reader.onload = () => {
			text = String(reader.result ?? '');
		};
		reader.onerror = () => {
			error = 'That file could not be read.';
		};
		reader.readAsText(file);
	}

	function handleFileChange(e: Event) {
		const file = (e.currentTarget as HTMLInputElement).files?.[0];
		if (file) readFile(file);
	}

	function handleDrop(e: DragEvent) {
		e.preventDefault();
		dragging = false;
		const file = e.dataTransfer?.files?.[0];
		if (file) readFile(file);
	}

	function submit() {
		if (!text.trim()) {
			error = 'Paste a document or choose a JSON file first.';
			return;
		}
		const message = editor.importDocument(text);
		if (message) {
			error = message;
			return;
		}
		open = false;
		reset();
	}
</script>

<Dialog.Root bind:open>
	<Dialog.Content class="sm:max-w-xl">
		<Dialog.Header class="gap-1">
			<Dialog.Title class="flex items-center gap-2 text-sm font-medium">
				<FileCode class="size-4 text-muted-foreground" />
				Import document
			</Dialog.Title>
			<Dialog.Description class="text-xs">
				Load a GL UI document or a legacy node array. Importing replaces the canvas, and undo is
				available afterwards.
			</Dialog.Description>
		</Dialog.Header>

		<div class="space-y-3">
			<div class="flex items-center gap-2">
				<label
					class="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-input bg-background px-2.5 text-xs font-medium transition-colors hover:bg-muted dark:bg-input/30 dark:hover:bg-input/50"
				>
					<Upload class="size-3.5" />
					Choose .json file
					<input
						bind:this={fileInput}
						type="file"
						accept=".json,application/json"
						onchange={handleFileChange}
						class="sr-only"
					/>
				</label>
				<span class="truncate font-mono text-[11px] text-muted-foreground">
					{fileName || 'or drop a file below'}
				</span>
			</div>

			<div
				class="rounded-lg border border-dashed p-1 transition-colors {dragging
					? 'border-ring bg-accent/60'
					: 'border-border'}"
				ondragover={(e) => {
					e.preventDefault();
					dragging = true;
				}}
				ondragleave={() => (dragging = false)}
				ondrop={handleDrop}
				role="presentation"
			>
				<Textarea
					bind:value={text}
					rows={8}
					spellcheck="false"
					placeholder={PLACEHOLDER}
					class="min-h-40 resize-none border-0 bg-transparent font-mono text-[11px] focus-visible:ring-0 dark:bg-transparent"
					aria-label="Document JSON"
				></Textarea>
			</div>

			{#if error}
				<div
					class="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-[11px] leading-relaxed text-destructive"
					role="alert"
				>
					<AlertCircle class="mt-0.5 size-3.5 shrink-0" />
					<span>{error}</span>
				</div>
			{/if}
		</div>

		<Dialog.Footer class="gap-2">
			<Button variant="outline" onclick={() => (open = false)}>Cancel</Button>
			<Button onclick={submit} disabled={!text.trim()}>Import document</Button>
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>
