<script lang="ts">
	import type { Component } from 'svelte';
	import { editor } from '$lib/stores/editor.svelte';
	import type { EditorTool } from '$lib/types/schema';
	import Button from '$lib/components/ui/button/button.svelte';
	import Separator from '$lib/components/ui/separator/separator.svelte';
	import {
		Frame,
		Hand,
		MousePointer2,
		Square,
		Type,
		ZoomIn,
		ZoomOut,
		Plus,
		RotateCw,
		Copy,
		Scissors,
	} from '@lucide/svelte';

	interface Props {
		onCommandPalette: () => void;
	}

	let { onCommandPalette }: Props = $props();

	const tools: { id: EditorTool; label: string; key: string; icon: Component<{ class?: string }> }[] = [
		{ id: 'select', label: 'Move Tool', key: 'V', icon: MousePointer2 },
		{ id: 'rect', label: 'Rectangle Tool', key: 'R', icon: Square },
		{ id: 'frame', label: 'Frame / Artboard Tool', key: 'F', icon: Frame },
		{ id: 'text', label: 'Horizontal Type Tool', key: 'T', icon: Type },
		{ id: 'hand', label: 'Hand Tool', key: 'H', icon: Hand },
	];
</script>

<!-- Photoshop Style Vertical Toolbar -->
<aside
	class="z-10 flex w-10 shrink-0 select-none flex-col items-center border-r border-border bg-card/80 py-1.5 shadow-sm"
>
	<!-- Standard Editing Tools -->
	<div class="flex flex-col items-center gap-1">
		{#each tools as tool (tool.id)}
			<Button
				variant={editor.activeTool === tool.id ? 'secondary' : 'ghost'}
				size="icon-xs"
				onclick={() => (editor.activeTool = tool.id)}
				title={`${tool.label} (${tool.key})`}
				aria-label={tool.label}
				class="size-7 rounded-sm"
			>
				<tool.icon class="size-4" />
			</Button>
		{/each}
	</div>

	<Separator class="my-2 w-6" />

	<!-- Quick Zoom Actions -->
	<div class="flex flex-col items-center gap-1">
		<Button
			variant="ghost"
			size="icon-xs"
			onclick={() => editor.zoom = Math.min(5, editor.zoom * 1.2)}
			title="Zoom In (Ctrl+=)"
			class="size-7 rounded-sm"
		>
			<ZoomIn class="size-4" />
		</Button>
		<Button
			variant="ghost"
			size="icon-xs"
			onclick={() => editor.zoom = Math.max(0.2, editor.zoom / 1.2)}
			title="Zoom Out (Ctrl+-)"
			class="size-7 rounded-sm"
		>
			<ZoomOut class="size-4" />
		</Button>
	</div>

	<Separator class="my-2 w-6" />

	<!-- Quick Component Palette / Insert -->
	<div class="flex flex-col items-center gap-1">
		<Button
			variant="ghost"
			size="icon-xs"
			onclick={onCommandPalette}
			title="All Components / Quick Insert (Ctrl+K)"
			class="size-7 rounded-sm text-primary"
		>
			<Plus class="size-4" />
		</Button>
	</div>

	<!-- Bottom Color Swatches preview like Photoshop (FG / BG) -->
	<div class="mt-auto mb-1 flex flex-col items-center">
		<div class="relative size-6 select-none" title="Current Selection Fill & Background">
			<div
				class="absolute left-0 top-0 size-4 rounded-xs border border-border/80 shadow-xs"
				style:background-color={editor.selectedNode?.style.fillColor || '#ffffff'}
			></div>
			<div
				class="absolute right-0 bottom-0 size-4 rounded-xs border border-border/80 bg-zinc-900 shadow-xs"
			></div>
		</div>
	</div>
</aside>
