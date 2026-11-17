<script lang="ts">
	import { editor } from '$lib/stores/editor.svelte';
	import Button from '$lib/components/ui/button/button.svelte';
	import { FileCode2, Maximize2, Plus, X } from '@lucide/svelte';

	function fitView() {
		window.dispatchEvent(new CustomEvent('gl-ui:fit-view'));
	}

	function newTab() {
		editor.newDocumentTab();
	}
</script>

<div
	class="flex h-[29px] shrink-0 select-none items-end border-b border-ps-border bg-ps-tabbar pl-1.5"
>
	<div class="flex min-w-0 flex-1 items-end gap-0.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
		{#each editor.documents as document, index (index)}
			<div
				class="group flex h-[25px] max-w-[200px] shrink-0 items-center gap-1.5 rounded-t-md border border-b-0 px-2.5 text-[11px] {index ===
				editor.activeDocumentIndex
					? 'border-ps-border bg-ps-panel text-ps-text'
					: 'border-transparent bg-transparent text-ps-muted hover:bg-ps-hover'}"
				title={document.name}
			>
				<button type="button" class="flex min-w-0 items-center gap-1.5" onclick={() => editor.switchDocument(index)} aria-label={`Switch to ${document.name}`}>
					<FileCode2 class="size-3 shrink-0" />
					<span class="truncate font-medium">{document.name}</span>
				</button>
				{#if index === editor.activeDocumentIndex && editor.unsavedChanges}
					<span class="size-1.5 shrink-0 rounded-full bg-ps-accent" aria-label="Unsaved changes"></span>
				{/if}
				<button
					type="button"
					class="size-3.5 shrink-0 rounded text-ps-muted opacity-0 transition-opacity hover:text-destructive group-hover:opacity-100"
					onclick={() => editor.closeDocument(index)}
					aria-label={`Close ${document.name}`}
				>
					<X class="size-3" />
				</button>
			</div>
		{/each}
		<Button
			variant="ghost"
			size="icon-xs"
			class="mb-0.5 size-5 shrink-0 rounded-md text-ps-muted hover:bg-ps-hover hover:text-ps-text"
			onclick={newTab}
			title="New document tab"
			aria-label="New document tab"
		>
			<Plus class="size-3.5" />
		</Button>
	</div>

	<div class="ml-auto flex h-full items-center gap-1.5 pl-2 pr-1.5">
		<span class="hidden text-[10px] text-ps-muted xl:inline">
			{editor.resolution.width} × {editor.resolution.height} · GUI {editor.guiScale === 'auto'
				? 'Auto'
				: `${editor.guiScale}x`}
		</span>
		<Button
			variant="ghost"
			size="icon-xs"
			class="size-5 rounded-md text-ps-muted hover:bg-ps-hover hover:text-ps-text"
			onclick={fitView}
			title="Fit on screen"
			aria-label="Fit on screen"
		>
			<Maximize2 class="size-3.5" />
		</Button>
	</div>
</div>
