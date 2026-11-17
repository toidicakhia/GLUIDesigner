<script lang="ts">
	import type { Component } from 'svelte';
	import { editor } from '$lib/stores/editor.svelte';
	import { theme } from '$lib/stores/theme.svelte';
	import type { EditorTool } from '$lib/types/schema';
	import Button from '$lib/components/ui/button/button.svelte';
	import {
		Frame,
		Hand,
		Keyboard,
		Lasso,
		WandSparkles,
		Maximize2,
		Moon,
		MousePointer2,
		Pipette,
		Plus,
		Square,
		Sun,
		Type,
		ZoomIn,
		ZoomOut,
	} from '@lucide/svelte';

	interface Props {
		onCommandPalette: () => void;
		onShortcuts: () => void;
	}

	let { onCommandPalette, onShortcuts }: Props = $props();

	const tools: { id: EditorTool; label: string; key: string; icon: Component<{ class?: string }> }[] =
		[
			{ id: 'select', label: 'Move', key: 'V', icon: MousePointer2 },
			{ id: 'hand', label: 'Hand', key: 'H', icon: Hand },
			{ id: 'frame', label: 'Frame', key: 'F', icon: Frame },
			{ id: 'rect', label: 'Rectangle', key: 'R', icon: Square },
			{ id: 'text', label: 'Type', key: 'T', icon: Type },
			{ id: 'eyedropper', label: 'Eyedropper', key: 'I', icon: Pipette },
			{ id: 'lasso', label: 'Lasso', key: 'L', icon: Lasso },
			{ id: 'wand', label: 'Magic wand', key: 'W', icon: WandSparkles },
		];

	const railClass =
		'size-7 rounded-md text-ps-muted hover:bg-ps-hover hover:text-ps-text';

	function railButton(active = false) {
		return `${railClass} ${active ? 'bg-ps-active text-ps-text' : ''}`;
	}

	function zoomIn() {
		window.dispatchEvent(new CustomEvent('gl-ui:zoom-in'));
	}

	function zoomOut() {
		window.dispatchEvent(new CustomEvent('gl-ui:zoom-out'));
	}

	function zoomReset() {
		window.dispatchEvent(new CustomEvent('gl-ui:zoom-reset'));
	}

	function fitView() {
		window.dispatchEvent(new CustomEvent('gl-ui:fit-view'));
	}
</script>

<nav
	class="flex w-9 shrink-0 select-none flex-col items-center gap-0.5 border-r border-ps-border bg-ps-menubar py-1.5"
	aria-label="Tools"
>
	{#each tools as tool (tool.id)}
		<Button
			variant="ghost"
			size="icon-sm"
			class={railButton(editor.activeTool === tool.id)}
			onclick={() => (editor.activeTool = tool.id)}
			title={`${tool.label} (${tool.key})`}
			aria-label={`${tool.label} tool`}
			aria-pressed={editor.activeTool === tool.id}
		>
			<tool.icon class="size-4" />
		</Button>
	{/each}

	<div class="my-1 h-px w-6 shrink-0 bg-ps-border"></div>

	<Button
		variant="ghost"
		size="icon-sm"
		class={railClass}
		onclick={onCommandPalette}
		title="Insert component (Ctrl+K)"
		aria-label="Insert component"
	>
		<Plus class="size-4" />
	</Button>

	<div class="my-1 h-px w-6 shrink-0 bg-ps-border"></div>

	<Button
		variant="ghost"
		size="icon-sm"
		class={railClass}
		onclick={zoomIn}
		ondblclick={zoomReset}
		title={`Zoom in (Ctrl+=) · ${Math.round(editor.zoom * 100)}%`}
		aria-label="Zoom in"
	>
		<ZoomIn class="size-4" />
	</Button>
	<Button
		variant="ghost"
		size="icon-sm"
		class={railClass}
		onclick={zoomOut}
		ondblclick={zoomReset}
		title={`Zoom out (Ctrl+-) · ${Math.round(editor.zoom * 100)}%`}
		aria-label="Zoom out"
	>
		<ZoomOut class="size-4" />
	</Button>
	<Button
		variant="ghost"
		size="icon-sm"
		class={railClass}
		onclick={fitView}
		title="Fit on screen"
		aria-label="Fit on screen"
	>
		<Maximize2 class="size-4" />
	</Button>

	<div class="flex-1"></div>

	<Button
		variant="ghost"
		size="icon-sm"
		class={railClass}
		onclick={() => theme.toggle()}
		title={theme.current === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
		aria-label="Toggle color theme"
	>
		{#if theme.current === 'dark'}
			<Sun class="size-4" />
		{:else}
			<Moon class="size-4" />
		{/if}
	</Button>
	<Button
		variant="ghost"
		size="icon-sm"
		class={railClass}
		onclick={onShortcuts}
		title="Keyboard shortcuts (?)"
		aria-label="Keyboard shortcuts"
	>
		<Keyboard class="size-4" />
	</Button>
</nav>
