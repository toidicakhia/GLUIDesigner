<script lang="ts">
	import type { Component } from 'svelte';
	import { editor } from '$lib/stores/editor.svelte';
	import type { EditorTool, NodeType } from '$lib/types/schema';
	import { NODE_CATALOG } from '$lib/types/nodeCatalog';
	import Button from '$lib/components/ui/button/button.svelte';
	import NodeIcon from '$lib/components/NodeIcon.svelte';
	import {
		AlignCenterHorizontal,
		AlignCenterVertical,
		AlignEndHorizontal,
		AlignEndVertical,
		AlignStartHorizontal,
		AlignStartVertical,
		ArrowDown,
		ArrowUp,
		BringToFront,
		Frame,
		Grid,
		Hand,
		Magnet,
		Maximize2,
		MousePointer2,
		PanelLeftClose,
		PanelLeftOpen,
		PanelRightClose,
		PanelRightOpen,
		Plus,
		Ruler,
		Scan,
		Search,
		SendToBack,
		Square,
		Type,
	} from '@lucide/svelte';

	interface Props {
		onCommandPalette: () => void;
	}

	let { onCommandPalette }: Props = $props();

	const groupClass =
		'flex shrink-0 flex-col justify-center gap-0.5 border-r border-border/70 px-2';
	const labelClass =
		'px-1 text-[9px] font-medium uppercase tracking-wider text-muted-foreground/70';
	const rowClass = 'flex items-center gap-0.5';

	const tools: { id: EditorTool; label: string; key: string; icon: Component<{ class?: string }> }[] =
		[
			{ id: 'select', label: 'Move', key: 'V', icon: MousePointer2 },
			{ id: 'hand', label: 'Hand', key: 'H', icon: Hand },
			{ id: 'frame', label: 'Frame', key: 'F', icon: Frame },
			{ id: 'rect', label: 'Rectangle', key: 'R', icon: Square },
			{ id: 'text', label: 'Text', key: 'T', icon: Type },
		];

	const quickInsert: NodeType[] = ['panel', 'rect', 'text', 'keybind', 'switch', 'slider'];
	const hasSelection = $derived(editor.selectedNode !== null);
</script>

<div
	class="flex h-[52px] shrink-0 select-none items-stretch gap-0 overflow-x-auto border-b border-border bg-muted/20 px-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
>
	<!-- Tools -->
	<div class="{groupClass} pl-1">
		<span class={labelClass}>Tools</span>
		<div class="{rowClass} rounded-md border border-border bg-background/60 p-0.5">
			{#each tools as tool (tool.id)}
				<Button
					variant={editor.activeTool === tool.id ? 'secondary' : 'ghost'}
					size="icon-sm"
					onclick={() => (editor.activeTool = tool.id)}
					title={`${tool.label} (${tool.key})`}
					aria-label={`${tool.label} tool`}
					aria-pressed={editor.activeTool === tool.id}
				>
					<tool.icon class="size-3.5" />
				</Button>
			{/each}
		</div>
	</div>

	<!-- Insert -->
	<div class="{groupClass} hidden lg:flex">
		<span class={labelClass}>Insert</span>
		<div class={rowClass}>
			{#each quickInsert as type (type)}
				<Button
					variant="ghost"
					size="icon-sm"
					onclick={() => editor.addNodeSmart(type)}
					title={`Add ${NODE_CATALOG[type].label}`}
					aria-label={`Add ${NODE_CATALOG[type].label}`}
				>
					<NodeIcon {type} class="size-3.5" />
				</Button>
			{/each}
			<Button
				variant="ghost"
				size="icon-sm"
				onclick={onCommandPalette}
				title="Browse all components (Ctrl+K)"
				aria-label="Browse all components"
			>
				<Plus class="size-3.5" />
			</Button>
		</div>
	</div>

	<!-- Arrange -->
	<div class="{groupClass} hidden md:flex">
		<span class={labelClass}>Arrange</span>
		<div class={rowClass}>
			<Button
				variant="ghost"
				size="icon-sm"
				disabled={!hasSelection}
				onclick={() => editor.alignSelection('left')}
				title="Align left"
				aria-label="Align left"
			>
				<AlignStartVertical class="size-3.5" />
			</Button>
			<Button
				variant="ghost"
				size="icon-sm"
				disabled={!hasSelection}
				onclick={() => editor.alignSelection('center')}
				title="Align horizontal center"
				aria-label="Align horizontal center"
			>
				<AlignCenterVertical class="size-3.5" />
			</Button>
			<Button
				variant="ghost"
				size="icon-sm"
				disabled={!hasSelection}
				onclick={() => editor.alignSelection('right')}
				title="Align right"
				aria-label="Align right"
			>
				<AlignEndVertical class="size-3.5" />
			</Button>
			<Button
				variant="ghost"
				size="icon-sm"
				disabled={!hasSelection}
				onclick={() => editor.alignSelection(undefined, 'top')}
				title="Align top"
				aria-label="Align top"
			>
				<AlignStartHorizontal class="size-3.5" />
			</Button>
			<Button
				variant="ghost"
				size="icon-sm"
				disabled={!hasSelection}
				onclick={() => editor.alignSelection(undefined, 'middle')}
				title="Align vertical center"
				aria-label="Align vertical center"
			>
				<AlignCenterHorizontal class="size-3.5" />
			</Button>
			<Button
				variant="ghost"
				size="icon-sm"
				disabled={!hasSelection}
				onclick={() => editor.alignSelection(undefined, 'bottom')}
				title="Align bottom"
				aria-label="Align bottom"
			>
				<AlignEndHorizontal class="size-3.5" />
			</Button>

			<span class="mx-0.5 h-4 w-px bg-border"></span>

			<Button
				variant="ghost"
				size="icon-sm"
				disabled={!hasSelection}
				onclick={() => editor.orderSelection('backward')}
				title="Send backward (Ctrl+[)"
				aria-label="Send backward"
			>
				<ArrowDown class="size-3.5" />
			</Button>
			<Button
				variant="ghost"
				size="icon-sm"
				disabled={!hasSelection}
				onclick={() => editor.orderSelection('forward')}
				title="Bring forward (Ctrl+])"
				aria-label="Bring forward"
			>
				<ArrowUp class="size-3.5" />
			</Button>
			<Button
				variant="ghost"
				size="icon-sm"
				disabled={!hasSelection}
				onclick={() => editor.orderSelection('back')}
				title="Send to back (Ctrl+Shift+[)"
				aria-label="Send to back"
			>
				<SendToBack class="size-3.5" />
			</Button>
			<Button
				variant="ghost"
				size="icon-sm"
				disabled={!hasSelection}
				onclick={() => editor.orderSelection('front')}
				title="Bring to front (Ctrl+Shift+])"
				aria-label="Bring to front"
			>
				<BringToFront class="size-3.5" />
			</Button>
		</div>
	</div>

	<!-- View -->
	<div class="{groupClass} ml-auto">
		<span class={labelClass}>View</span>
		<div class={rowClass}>
			<Button
				variant={editor.showGrid ? 'secondary' : 'ghost'}
				size="icon-sm"
				onclick={() => (editor.showGrid = !editor.showGrid)}
				title="Toggle grid"
				aria-label="Toggle grid"
				aria-pressed={editor.showGrid}
			>
				<Grid class="size-3.5" />
			</Button>
			<Button
				variant={editor.snapToGrid ? 'secondary' : 'ghost'}
				size="icon-sm"
				onclick={() => (editor.snapToGrid = !editor.snapToGrid)}
				title="Snap to grid"
				aria-label="Snap to grid"
				aria-pressed={editor.snapToGrid}
			>
				<Magnet class="size-3.5" />
			</Button>
			<Button
				variant={editor.smartGuides ? 'secondary' : 'ghost'}
				size="icon-sm"
				onclick={() => (editor.smartGuides = !editor.smartGuides)}
				title="Smart guides"
				aria-label="Smart guides"
				aria-pressed={editor.smartGuides}
			>
				<Scan class="size-3.5" />
			</Button>
			<Button
				variant={editor.showRulers ? 'secondary' : 'ghost'}
				size="icon-sm"
				onclick={() => (editor.showRulers = !editor.showRulers)}
				title="Rulers (Shift+R)"
				aria-label="Toggle rulers"
				aria-pressed={editor.showRulers}
			>
				<Ruler class="size-3.5" />
			</Button>

			<span class="mx-0.5 h-4 w-px bg-border"></span>

			<Button
				variant={editor.showLeftSidebar ? 'secondary' : 'ghost'}
				size="icon-sm"
				onclick={() => (editor.showLeftSidebar = !editor.showLeftSidebar)}
				title={editor.showLeftSidebar ? 'Hide left sidebar' : 'Show left sidebar'}
				aria-label={editor.showLeftSidebar ? 'Hide left sidebar' : 'Show left sidebar'}
				aria-pressed={editor.showLeftSidebar}
			>
				{#if editor.showLeftSidebar}
					<PanelLeftClose class="size-3.5" />
				{:else}
					<PanelLeftOpen class="size-3.5" />
				{/if}
			</Button>

			<Button
				variant={editor.showRightSidebar ? 'secondary' : 'ghost'}
				size="icon-sm"
				onclick={() => (editor.showRightSidebar = !editor.showRightSidebar)}
				title={editor.showRightSidebar ? 'Hide right sidebar' : 'Show right sidebar'}
				aria-label={editor.showRightSidebar ? 'Hide right sidebar' : 'Show right sidebar'}
				aria-pressed={editor.showRightSidebar}
			>
				{#if editor.showRightSidebar}
					<PanelRightClose class="size-3.5" />
				{:else}
					<PanelRightOpen class="size-3.5" />
				{/if}
			</Button>

			<Button
				variant="ghost"
				size="icon-sm"
				onclick={() => window.dispatchEvent(new CustomEvent('gl-ui:fit-view'))}
				title="Fit screen"
				aria-label="Fit screen"
			>
				<Maximize2 class="size-3.5" />
			</Button>
		</div>
	</div>

	<!-- Commands -->
	<div class="flex shrink-0 flex-col justify-center gap-0.5 px-2 pr-1">
		<span class={labelClass}>Commands</span>
		<Button
			variant="outline"
			size="sm"
			onclick={onCommandPalette}
			class="h-7 gap-1.5 px-2 text-xs"
			title="Command palette (Ctrl+K)"
			aria-label="Open command palette"
		>
			<Search class="size-3.5" />
			<span class="hidden xl:inline">Search</span>
			<span
				class="hidden rounded border border-border bg-muted/60 px-1 py-0.5 font-mono text-[9px] leading-none text-muted-foreground 2xl:inline"
			>
				Ctrl K
			</span>
		</Button>
	</div>
</div>
