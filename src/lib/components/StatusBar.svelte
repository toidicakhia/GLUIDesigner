<script lang="ts">
	import { editor } from '$lib/stores/editor.svelte';
	import { countNodesDeep } from '$lib/utils/nodes';
	import Button from '$lib/components/ui/button/button.svelte';
	import * as Select from '$lib/components/ui/select';
	import {
		Clock,
		Maximize2,
		MousePointer2,
		Pause,
		Play,
		ZoomIn,
		ZoomOut,
	} from '@lucide/svelte';

	const totalNodes = $derived(countNodesDeep(editor.nodes));
	const selectedCount = $derived(editor.selectedIds.length);
	const iconClass =
		'size-5 rounded-[2px] text-ps-muted hover:bg-ps-hover hover:text-ps-text';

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

	function setGridSize(value: string) {
		const size = Number(value);
		if (Number.isFinite(size)) editor.gridSize = Math.min(100, Math.max(1, size));
	}
</script>

<footer
	class="flex h-6 shrink-0 select-none items-center gap-2 border-t border-ps-border bg-ps-status px-2 text-[10px] text-ps-muted"
>
	<div class="flex shrink-0 items-center gap-0.5">
		<Button
			variant="ghost"
			size="icon-xs"
			class={iconClass}
			onclick={zoomOut}
			title="Zoom out (Ctrl+-)"
			aria-label="Zoom out"
		>
			<ZoomOut class="size-3" />
		</Button>
		<Button
			variant="ghost"
			size="xs"
			onclick={resetZoom}
			class="h-5 min-w-11 rounded-[2px] px-1 font-mono text-[10px] tabular-nums text-ps-text hover:bg-ps-hover"
			title="Reset zoom to 100% (Ctrl+0)"
		>
			{Math.round(editor.zoom * 100)}%
		</Button>
		<Button
			variant="ghost"
			size="icon-xs"
			class={iconClass}
			onclick={zoomIn}
			title="Zoom in (Ctrl+=)"
			aria-label="Zoom in"
		>
			<ZoomIn class="size-3" />
		</Button>
		<Button
			variant="ghost"
			size="icon-xs"
			class={iconClass}
			onclick={fitView}
			title="Fit on screen"
			aria-label="Fit on screen"
		>
			<Maximize2 class="size-3" />
		</Button>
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
			<Select.Root
				type="single"
				value={String(editor.gridSize)}
				onValueChange={setGridSize}
			>
				<Select.Trigger
					size="sm"
					class="h-4 gap-0.5 rounded-[2px] border-ps-border bg-ps-field px-1 py-0 text-[10px] text-ps-text hover:bg-ps-hover focus-visible:border-ps-accent focus-visible:ring-1 focus-visible:ring-ps-accent/50 data-[size=sm]:h-4 [&_svg]:size-2.5"
					aria-label="Grid size"
				>
					<Select.Value />
				</Select.Trigger>
				<Select.Content class="min-w-[60px] rounded-[3px] bg-ps-options text-ps-text">
					{#each [5, 10, 20, 40] as size}
						<Select.Item
							value={String(size)}
							label={String(size)}
							class="rounded-[2px] text-[11px] focus:bg-ps-accent focus:text-ps-accent-foreground data-highlighted:bg-ps-accent data-highlighted:text-ps-accent-foreground"
						>
							{size}
						</Select.Item>
					{/each}
				</Select.Content>
			</Select.Root>
		</label>

		<Button
			variant="ghost"
			size="icon-xs"
			class="size-5 rounded-[2px] {editor.timelineOpen
				? 'bg-ps-active text-ps-text'
				: 'text-ps-muted hover:bg-ps-hover hover:text-ps-text'}"
			onclick={() => editor.toggleTimeline()}
			title={editor.timelineOpen ? 'Hide animation timeline' : 'Show animation timeline'}
			aria-label="Toggle animation timeline"
			aria-pressed={editor.timelineOpen}
		>
			<Clock class="size-3" />
		</Button>

		{#if editor.timelineOpen}
			<span class="hidden font-mono text-[10px] tabular-nums text-ps-muted md:inline">
				{(Math.min(editor.playhead, editor.animationDuration) / 1000).toFixed(2)}s
			</span>
		{/if}

		<Button
			variant="ghost"
			size="icon-xs"
			class="size-5 rounded-[2px] {editor.animationPreview
				? 'bg-ps-active text-ps-text'
				: 'text-ps-muted hover:bg-ps-hover hover:text-ps-text'}"
			onclick={() => editor.toggleAnimations()}
			title={editor.animationPreview ? 'Pause animations' : 'Play animations'}
			aria-label={editor.animationPreview ? 'Pause animations' : 'Play animations'}
			aria-pressed={editor.animationPreview}
		>
			{#if editor.animationPreview}
				<Pause class="size-3" />
			{:else}
				<Play class="size-3" />
			{/if}
		</Button>

		<div class="h-3 w-px shrink-0 bg-ps-border"></div>

		<span
			class="flex items-center gap-1 whitespace-nowrap {editor.saveError
				? 'font-medium text-ps-text'
				: 'text-ps-muted'}"
			title={saveLabel}
		>
			<span
				class="size-1.5 rounded-full {editor.saveError
					? 'border border-ps-text bg-transparent'
					: editor.unsavedChanges
						? 'bg-ps-muted'
						: 'bg-ps-text'}"
			></span>
			<span class="hidden sm:inline">{saveLabel}</span>
		</span>
	</div>
</footer>
