<script lang="ts">
	import type { Component } from 'svelte';
	import { editor } from '$lib/stores/editor.svelte';
	import type { EditorTool, NodeType } from '$lib/types/schema';
	import Button from '$lib/components/ui/button/button.svelte';
	import Separator from '$lib/components/ui/separator/separator.svelte';
	import {
		Eye,
		EyeOff,
		Frame,
		Hand,
		Lock,
		Maximize2,
		MousePointer2,
		PanelLeftClose,
		PanelLeftOpen,
		PanelRightClose,
		PanelRightOpen,
		RotateCcw,
		RotateCw,
		Sliders,
		Square,
		Type,
		Unlock,
		ZoomIn,
		ZoomOut,
	} from '@lucide/svelte';

	interface Props {
		onCommandPalette: () => void;
	}

	let { onCommandPalette }: Props = $props();

	const selected = $derived(editor.selectedNode);
	const hasSelection = $derived(editor.selectedIds.length > 0);
	const isAllLocked = $derived(
		hasSelection && editor.topLevelSelectedNodes().every((n) => n.locked)
	);
	const isAllVisible = $derived(
		hasSelection && editor.topLevelSelectedNodes().every((n) => n.visible)
	);

	function updateX(val: string) {
		const num = parseFloat(val);
		if (!Number.isFinite(num) || !selected) return;
		editor.moveNode(selected.id, num, selected.transform.y);
	}

	function updateY(val: string) {
		const num = parseFloat(val);
		if (!Number.isFinite(num) || !selected) return;
		editor.moveNode(selected.id, selected.transform.x, num);
	}

	function updateW(val: string) {
		const num = parseFloat(val);
		if (!Number.isFinite(num) || !selected) return;
		editor.updateNode(selected.id, (n) => {
			n.transform.width = Math.max(1, num);
		});
	}

	function updateH(val: string) {
		const num = parseFloat(val);
		if (!Number.isFinite(num) || !selected) return;
		editor.updateNode(selected.id, (n) => {
			n.transform.height = Math.max(1, num);
		});
	}

	function updateRotation(val: string) {
		const num = parseFloat(val);
		if (!Number.isFinite(num) || !selected) return;
		editor.updateNode(selected.id, (n) => (n.transform.rotation = num % 360));
	}

	function updateOpacity(val: string) {
		const num = parseFloat(val);
		if (!Number.isFinite(num)) return;
		editor.setSelectedOpacity(num / 100);
	}
</script>

<!-- Photoshop Style Options Bar (Context-sensitive directly under Topbar) -->
<div
	class="flex h-7 shrink-0 select-none items-center gap-1 overflow-x-auto border-b border-black/50 bg-ps-chrome px-2 text-[11px] shadow-[inset_0_-1px_0_rgba(255,255,255,0.03)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [&_button]:h-5 [&_button]:rounded-[2px] [&_button]:text-[11px] [&_input]:h-5 [&_input]:rounded-[2px] [&_select]:h-5 [&_select]:rounded-[2px]"
>
	<!-- Active Tool Indicator / Icon -->
	<div class="flex items-center gap-1 pr-1 font-medium text-foreground">
		{#if editor.activeTool === 'select'}
			<MousePointer2 class="size-3.5 text-primary" />
			<span class="text-[11px] font-semibold tracking-tight">Move</span>
		{:else if editor.activeTool === 'hand'}
			<Hand class="size-3.5 text-primary" />
			<span class="text-[11px] font-semibold tracking-tight">Hand</span>
		{:else if editor.activeTool === 'frame'}
			<Frame class="size-3.5 text-primary" />
			<span class="text-[11px] font-semibold tracking-tight">Frame</span>
		{:else if editor.activeTool === 'rect'}
			<Square class="size-3.5 text-primary" />
			<span class="text-[11px] font-semibold tracking-tight">Rectangle</span>
		{:else if editor.activeTool === 'text'}
			<Type class="size-3.5 text-primary" />
			<span class="text-[11px] font-semibold tracking-tight">Type</span>
		{/if}
	</div>

	<Separator orientation="vertical" class="h-4" />

	<!-- Tool Context Options / Geometry & Layer Info -->
	{#if selected}
		<!-- Transform inputs: X, Y, W, H, Angle -->
		<div class="flex items-center gap-1 font-mono text-[11px]">
			<label class="flex items-center gap-0.5 text-muted-foreground">
				<span>X:</span>
				<input
					type="number"
					value={Math.round(selected.transform.x)}
					onchange={(e) => updateX(e.currentTarget.value)}
					class="h-6 w-13 rounded border border-border/80 bg-background/80 px-1 text-foreground outline-none focus:border-ring"
				/>
				<span class="text-[10px] text-muted-foreground/70">px</span>
			</label>

			<label class="flex items-center gap-0.5 text-muted-foreground ml-1">
				<span>Y:</span>
				<input
					type="number"
					value={Math.round(selected.transform.y)}
					onchange={(e) => updateY(e.currentTarget.value)}
					class="h-6 w-13 rounded border border-border/80 bg-background/80 px-1 text-foreground outline-none focus:border-ring"
				/>
				<span class="text-[10px] text-muted-foreground/70">px</span>
			</label>

			<label class="flex items-center gap-0.5 text-muted-foreground ml-1">
				<span>W:</span>
				<input
					type="number"
					min="1"
					value={Math.round(selected.transform.width)}
					onchange={(e) => updateW(e.currentTarget.value)}
					class="h-6 w-13 rounded border border-border/80 bg-background/80 px-1 text-foreground outline-none focus:border-ring"
				/>
				<span class="text-[10px] text-muted-foreground/70">px</span>
			</label>

			<label class="flex items-center gap-0.5 text-muted-foreground ml-1">
				<span>H:</span>
				<input
					type="number"
					min="1"
					value={Math.round(selected.transform.height)}
					onchange={(e) => updateH(e.currentTarget.value)}
					class="h-6 w-13 rounded border border-border/80 bg-background/80 px-1 text-foreground outline-none focus:border-ring"
				/>
				<span class="text-[10px] text-muted-foreground/70">px</span>
			</label>

			<label class="flex items-center gap-0.5 text-muted-foreground ml-1">
				<span>∠:</span>
				<input
					type="number"
					value={Math.round(selected.transform.rotation ?? 0)}
					onchange={(e) => updateRotation(e.currentTarget.value)}
					class="h-6 w-11 rounded border border-border/80 bg-background/80 px-1 text-foreground outline-none focus:border-ring"
				/>
				<span class="text-[10px] text-muted-foreground/70">°</span>
			</label>
		</div>

		<Separator orientation="vertical" class="h-4" />

		<!-- Quick Rotation & Layer Transforms -->
		<div class="flex items-center gap-0.5">
			<Button
				variant="ghost"
				size="icon-xs"
				onclick={() => editor.rotateSelectedBy(-90)}
				title="Rotate 90° Counter-Clockwise"
			>
				<RotateCcw class="size-3.5" />
			</Button>
			<Button
				variant="ghost"
				size="icon-xs"
				onclick={() => editor.rotateSelectedBy(90)}
				title="Rotate 90° Clockwise"
			>
				<RotateCw class="size-3.5" />
			</Button>
		</div>

		<Separator orientation="vertical" class="h-4" />

		<!-- Opacity Control -->
		<div class="flex items-center gap-1.5 text-xs text-muted-foreground">
			<span>Opacity:</span>
			<input
				type="number"
				min="0"
				max="100"
				value={Math.round((selected.style.opacity ?? 1) * 100)}
				onchange={(e) => updateOpacity(e.currentTarget.value)}
				class="h-6 w-12 rounded border border-border/80 bg-background/80 px-1 font-mono text-[11px] text-foreground outline-none focus:border-ring"
			/>
			<span class="font-mono text-[10px] text-muted-foreground/70">%</span>
		</div>

		<Separator orientation="vertical" class="h-4" />

		<!-- Quick Lock / Visibility -->
		<div class="flex items-center gap-0.5">
			<Button
				variant={isAllLocked ? 'secondary' : 'ghost'}
				size="icon-xs"
				onclick={() => editor.toggleSelectionLock()}
				title={isAllLocked ? 'Unlock Layer' : 'Lock Layer'}
			>
				{#if isAllLocked}
					<Lock class="size-3.5 text-amber-500" />
				{:else}
					<Unlock class="size-3.5" />
				{/if}
			</Button>
			<Button
				variant="ghost"
				size="icon-xs"
				onclick={() => editor.toggleSelectionVisibility()}
				title={isAllVisible ? 'Hide Layer' : 'Show Layer'}
			>
				{#if isAllVisible}
					<Eye class="size-3.5" />
				{:else}
					<EyeOff class="size-3.5 text-muted-foreground" />
				{/if}
			</Button>
		</div>
	{:else}
		<span class="text-[11px] text-muted-foreground">No layer selected</span>
	{/if}

	<!-- Right Side Tools / Panel Toggles -->
	<div class="ml-auto flex items-center gap-1">
		<Button
			variant={editor.showLeftSidebar ? 'secondary' : 'ghost'}
			size="icon-xs"
			onclick={() => (editor.showLeftSidebar = !editor.showLeftSidebar)}
			title={editor.showLeftSidebar ? 'Hide Left Panel' : 'Show Left Panel (Components/Layers)'}
		>
			{#if editor.showLeftSidebar}
				<PanelLeftClose class="size-3.5" />
			{:else}
				<PanelLeftOpen class="size-3.5" />
			{/if}
		</Button>
		<Button
			variant={editor.showRightSidebar ? 'secondary' : 'ghost'}
			size="icon-xs"
			onclick={() => (editor.showRightSidebar = !editor.showRightSidebar)}
			title={editor.showRightSidebar ? 'Hide Inspector' : 'Show Inspector'}
		>
			{#if editor.showRightSidebar}
				<PanelRightClose class="size-3.5" />
			{:else}
				<PanelRightOpen class="size-3.5" />
			{/if}
		</Button>
	</div>
</div>
