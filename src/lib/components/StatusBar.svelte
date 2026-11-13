<script lang="ts">
	import { editor } from '$lib/stores/editor.svelte';
	import { countNodesDeep } from '$lib/utils/nodes';
	import {
		Maximize2,
		MousePointer2,
		Pause,
		Play,
		ZoomIn,
		ZoomOut,
	} from '@lucide/svelte';

	const totalNodes = $derived(countNodesDeep(editor.nodes));
	const selectedCount = $derived(editor.selectedIds.length);

	const toolLabel = $derived.by(() => {
		if (editor.activeTool === 'hand') return 'Hand';
		if (editor.activeTool === 'frame') return 'Frame';
		if (editor.activeTool === 'rect') return 'Rectangle';
		if (editor.activeTool === 'text') return 'Type';
		return 'Move';
	});

	const saveLabel = $derived.by(() => {
		if (editor.saveError) return 'Save failed';
		if (editor.unsavedChanges) return 'Unsaved changes';
		if (editor.lastSavedAt) {
			const time = new Date(editor.lastSavedAt).toLocaleTimeString([], {
				hour: '2-digit',
				minute: '2-digit',
			});
			return `Saved ${time}`;
		}
		return 'Not saved yet';
	});

	function zoomIn() {
		window.dispatchEvent(new CustomEvent('gl-ui:zoom-in'));
	}

	function zoomOut() {
		window.dispatchEvent(new CustomEvent('gl-ui:zoom-out'));
	}

	function resetZoom() {
		window.dispatchEvent(new CustomEvent('gl-ui:zoom-reset'));
	}

	function fitView() {
		window.dispatchEvent(new CustomEvent('gl-ui:fit-view'));
	}

	function handleGridSizeChange(event: Event) {
		const value = Number((event.currentTarget as HTMLSelectElement).value);
		if (Number.isFinite(value)) editor.gridSize = Math.min(100, Math.max(1, value));
	}
</script>

<footer
	class="flex h-6 shrink-0 select-none items-center gap-2 border-t border-ps-border bg-ps-status px-2 text-[10px] text-ps-muted"
>
	<div class="flex shrink-0 items-center gap-0.5">
		<button
			type="button"
			class="ps-icon-button size-5"
			onclick={zoomOut}
			title="Zoom out (Ctrl+-)"
			aria-label="Zoom out"
		>
			<ZoomOut class="size-3" />
		</button>
		<button
			type="button"
			onclick={resetZoom}
			class="h-5 min-w-11 rounded-[2px] px-1 text-center font-mono text-[10px] tabular-nums text-ps-text transition-colors hover:bg-ps-hover"
			title="Reset zoom to 100% (Ctrl+0)"
		>
			{Math.round(editor.zoom * 100)}%
		</button>
		<button
			type="button"
			class="ps-icon-button size-5"
			onclick={zoomIn}
			title="Zoom in (Ctrl+=)"
			aria-label="Zoom in"
		>
			<ZoomIn class="size-3" />
		</button>
		<button
			type="button"
			class="ps-icon-button size-5"
			onclick={fitView}
			title="Fit on screen"
			aria-label="Fit on screen"
		>
			<Maximize2 class="size-3" />
		</button>
	</div>

	<div class="h-3 w-px shrink-0 bg-ps-border"></div>

	<div class="flex shrink-0 items-center gap-1 font-mono tabular-nums" title="Minecraft scaled resolution">
		<span class="text-ps-text">{editor.scaledResolution.width} × {editor.scaledResolution.height}</span>
		<span class="hidden sm:inline">px</span>
		<span class="rounded-[2px] bg-ps-panel px-1 text-[9px] text-ps-muted">
			{editor.guiScale === 'auto' ? 'Auto' : `${editor.guiScale}x`}
		</span>
	</div>

	<div class="hidden h-3 w-px shrink-0 bg-ps-border md:block"></div>

	<span class="hidden shrink-0 md:inline">
		{totalNodes} {totalNodes === 1 ? 'layer' : 'layers'}{#if selectedCount > 0}
			<span class="text-ps-text">· {selectedCount} selected</span>
		{/if}
	</span>

	<span class="hidden shrink-0 text-ps-muted/80 xl:inline">{toolLabel} tool</span>

	<div class="ml-auto flex shrink-0 items-center gap-2">
		<div class="hidden items-center gap-1 font-mono tabular-nums sm:flex" title="Canvas cursor position">
			<MousePointer2 class="size-3" />
			<span class="min-w-[52px] text-ps-text">
				{editor.cursorOnCanvas ? `${editor.cursorX}, ${editor.cursorY}` : '—'}
			</span>
		</div>

		<label class="hidden items-center gap-1 lg:flex" title="Grid size">
			<span>Grid</span>
			<select
				value={editor.gridSize}
				onchange={handleGridSizeChange}
				class="h-4 rounded-[2px] border border-ps-border bg-ps-field px-1 font-mono text-[10px] text-ps-text outline-none hover:bg-ps-hover focus-visible:border-ps-accent"
				aria-label="Grid size"
			>
				{#each [5, 10, 20, 40] as size}
					<option value={size}>{size}</option>
				{/each}
			</select>
		</label>

		<button
			type="button"
			class="ps-icon-button size-5"
			data-active={editor.animationPreview}
			onclick={() => (editor.animationPreview = !editor.animationPreview)}
			title={editor.animationPreview ? 'Pause animations' : 'Play animations'}
			aria-label={editor.animationPreview ? 'Pause animations' : 'Play animations'}
			aria-pressed={editor.animationPreview}
		>
			{#if editor.animationPreview}
				<Pause class="size-3" />
			{:else}
				<Play class="size-3" />
			{/if}
		</button>

		<div class="h-3 w-px shrink-0 bg-ps-border"></div>

		<span
			class="flex items-center gap-1 whitespace-nowrap {editor.saveError
				? 'text-red-400'
				: editor.unsavedChanges
					? 'text-ps-muted'
					: 'text-ps-muted'}"
			title={saveLabel}
		>
			<span
				class="size-1.5 rounded-full {editor.saveError
					? 'bg-red-400'
					: editor.unsavedChanges
						? 'bg-amber-400'
						: 'bg-emerald-500'}"
			></span>
			<span class="hidden sm:inline">{saveLabel}</span>
		</span>
	</div>
</footer>
