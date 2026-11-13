<script lang="ts">
	import { editor } from '$lib/stores/editor.svelte';
	import Button from '$lib/components/ui/button/button.svelte';
	import { FileCode2, Maximize2 } from '@lucide/svelte';

	function fitView() {
		window.dispatchEvent(new CustomEvent('gl-ui:fit-view'));
	}
</script>

<div
	class="flex h-[29px] shrink-0 select-none items-end border-b border-ps-border bg-ps-tabbar pl-1.5"
>
	<div
		class="flex h-[25px] max-w-[60%] items-center gap-1.5 rounded-t-[3px] border border-b-0 border-ps-border bg-ps-panel px-2.5 text-[11px] text-ps-text"
		title={editor.documentName}
	>
		<FileCode2 class="size-3 shrink-0 text-ps-muted" />
		<span class="truncate font-medium">{editor.documentName}</span>
		{#if editor.unsavedChanges}
			<span class="size-1.5 shrink-0 rounded-full bg-ps-accent" aria-label="Unsaved changes"></span>
		{/if}
	</div>

	<div class="ml-auto flex h-full items-center gap-1.5 pr-1.5">
		<span class="hidden text-[10px] text-ps-muted xl:inline">
			{editor.resolution.width} × {editor.resolution.height} · GUI {editor.guiScale === 'auto'
				? 'Auto'
				: `${editor.guiScale}x`}
		</span>
		<Button
			variant="ghost"
			size="icon-xs"
			class="size-5 rounded-[2px] text-ps-muted hover:bg-ps-hover hover:text-ps-text"
			onclick={fitView}
			title="Fit on screen"
			aria-label="Fit on screen"
		>
			<Maximize2 class="size-3.5" />
		</Button>
	</div>
</div>
