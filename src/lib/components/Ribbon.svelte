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
		AlignHorizontalDistributeCenter,
		AlignStartHorizontal,
		AlignStartVertical,
		AlignVerticalDistributeCenter,
		ArrowDown,
		ArrowUp,
		BringToFront,
		ChevronDown,
		Copy,
		Eye,
		EyeOff,
		FlipHorizontal,
		FlipVertical,
		Frame,
		Grid,
		Group,
		Hand,
		Lock,
		Magnet,
		Maximize2,
		MousePointer2,
		PanelLeftClose,
		PanelLeftOpen,
		PanelRightClose,
		PanelRightOpen,
		Plus,
		Redo2,
		RotateCcw,
		RotateCw,
		Ruler,
		Scan,
		Scissors,
		Search,
		SendToBack,
		Sliders,
		Square,
		Trash2,
		Type,
		Undo2,
		Ungroup,
		Unlock,
	} from '@lucide/svelte';

	interface Props {
		onCommandPalette: () => void;
	}

	let { onCommandPalette }: Props = $props();

	type RibbonTab = 'home' | 'insert' | 'layout' | 'view';
	let activeTab = $state<RibbonTab>('home');

	const tools: { id: EditorTool; label: string; key: string; icon: Component<{ class?: string }> }[] = [
		{ id: 'select', label: 'Move / Pointer', key: 'V', icon: MousePointer2 },
		{ id: 'hand', label: 'Hand / Pan', key: 'H', icon: Hand },
		{ id: 'frame', label: 'Frame', key: 'F', icon: Frame },
		{ id: 'rect', label: 'Rectangle', key: 'R', icon: Square },
		{ id: 'text', label: 'Text', key: 'T', icon: Type },
	];

	const quickInsertLayout: NodeType[] = ['panel', 'frame', 'rect', 'glass', 'divider'];
	const quickInsertControls: NodeType[] = [
		'button',
		'switch',
		'slider',
		'checkbox',
		'radio',
		'keybind',
		'input',
		'dropdown',
		'tabs',
		'searchBar',
	];

	const hasSelection = $derived(editor.selectedIds.length > 0);
	const selectedCount = $derived(editor.selectedIds.length);
	const canUngroup = $derived(editor.selectedNodes.some((n) => n.group === true));
	const isAllLocked = $derived(
		hasSelection && editor.topLevelSelectedNodes().every((n) => n.locked)
	);
	const isAllVisible = $derived(
		hasSelection && editor.topLevelSelectedNodes().every((n) => n.visible)
	);

	const groupClass =
		'flex shrink-0 flex-col items-center justify-between border-r border-border/60 px-2.5 py-1 min-w-[70px]';
	const groupLabelClass =
		'mt-auto pt-0.5 text-[9px] font-medium tracking-wide text-muted-foreground/75 select-none';
</script>

<div class="flex flex-col border-b border-border bg-card/60 select-none">
	<!-- Microsoft Word Style Tab Strip -->
	<div class="flex h-8 items-center border-b border-border/50 bg-muted/30 px-2 gap-1 text-xs">
		<button
			type="button"
			class="h-7 px-3 rounded-t-md font-medium transition-colors {activeTab === 'home'
				? 'bg-background text-foreground border-t-2 border-primary shadow-xs'
				: 'text-muted-foreground hover:bg-muted/60 hover:text-foreground'}"
			onclick={() => (activeTab = 'home')}
		>
			Home
		</button>
		<button
			type="button"
			class="h-7 px-3 rounded-t-md font-medium transition-colors {activeTab === 'insert'
				? 'bg-background text-foreground border-t-2 border-primary shadow-xs'
				: 'text-muted-foreground hover:bg-muted/60 hover:text-foreground'}"
			onclick={() => (activeTab = 'insert')}
		>
			Insert
		</button>
		<button
			type="button"
			class="h-7 px-3 rounded-t-md font-medium transition-colors {activeTab === 'layout'
				? 'bg-background text-foreground border-t-2 border-primary shadow-xs'
				: 'text-muted-foreground hover:bg-muted/60 hover:text-foreground'}"
			onclick={() => (activeTab = 'layout')}
		>
			Layout & Transform
		</button>
		<button
			type="button"
			class="h-7 px-3 rounded-t-md font-medium transition-colors {activeTab === 'view'
				? 'bg-background text-foreground border-t-2 border-primary shadow-xs'
				: 'text-muted-foreground hover:bg-muted/60 hover:text-foreground'}"
			onclick={() => (activeTab = 'view')}
		>
			View
		</button>

		<!-- Right quick commands -->
		<div class="ml-auto flex items-center gap-1">
			<Button
				variant="outline"
				size="sm"
				onclick={onCommandPalette}
				class="h-6 gap-1 px-2 text-[11px]"
				title="Search & Commands (Ctrl+K)"
			>
				<Search class="size-3" />
				<span class="hidden md:inline">Tell me what you want to do...</span>
				<span class="rounded bg-muted px-1 text-[9px] font-mono text-muted-foreground">Ctrl K</span>
			</Button>
		</div>
	</div>

	<!-- Microsoft Word Style Ribbon Toolbar Body (fixed 80px) -->
	<div
		class="flex h-20 items-stretch gap-0 overflow-x-auto bg-background/90 px-2 py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
	>
		{#if activeTab === 'home'}
			<!-- Clipboard (Word/PS) -->
			<div class={groupClass}>
				<div class="flex items-center gap-1 my-auto">
					<Button
						variant="ghost"
						size="sm"
						disabled={!hasSelection}
						onclick={() => editor.paste()}
						class="flex flex-col h-13 w-11 p-1 gap-1 items-center justify-center text-[10px]"
						title="Paste (Ctrl+V)"
					>
						<Copy class="size-4" />
						<span>Paste</span>
					</Button>
					<div class="flex flex-col gap-0.5">
						<Button
							variant="ghost"
							size="icon-xs"
							disabled={!hasSelection}
							onclick={() => editor.cutSelected()}
							title="Cut (Ctrl+X)"
						>
							<Scissors class="size-3.5" />
						</Button>
						<Button
							variant="ghost"
							size="icon-xs"
							disabled={!hasSelection}
							onclick={() => editor.copySelected()}
							title="Copy (Ctrl+C)"
						>
							<Copy class="size-3.5" />
						</Button>
						<Button
							variant="ghost"
							size="icon-xs"
							disabled={!hasSelection}
							onclick={() => editor.duplicateSelected()}
							title="Duplicate (Ctrl+D)"
						>
							<Plus class="size-3.5" />
						</Button>
					</div>
				</div>
				<span class={groupLabelClass}>Clipboard</span>
			</div>

			<!-- Photoshop Selection Tools -->
			<div class={groupClass}>
				<div class="flex items-center gap-0.5 rounded-md border border-border/80 bg-muted/40 p-0.5 my-auto">
					{#each tools as tool (tool.id)}
						<Button
							variant={editor.activeTool === tool.id ? 'secondary' : 'ghost'}
							size="icon-sm"
							onclick={() => (editor.activeTool = tool.id)}
							title={`${tool.label} (${tool.key})`}
							aria-label={`${tool.label} tool`}
						>
							<tool.icon class="size-3.5" />
						</Button>
					{/each}
				</div>
				<span class={groupLabelClass}>Tools</span>
			</div>

			<!-- Photoshop Layer Ops (Group, Lock, Hide, Delete) -->
			<div class={groupClass}>
				<div class="flex flex-col gap-1 my-auto">
					<div class="flex items-center gap-1">
						<Button
							variant="ghost"
							size="icon-xs"
							disabled={!hasSelection}
							onclick={() => editor.groupSelected()}
							title="Group Layers (Ctrl+G)"
						>
							<Group class="size-3.5" />
						</Button>
						<Button
							variant="ghost"
							size="icon-xs"
							disabled={!canUngroup}
							onclick={() => editor.ungroupSelected()}
							title="Ungroup Layers (Ctrl+Shift+G)"
						>
							<Ungroup class="size-3.5" />
						</Button>
						<Button
							variant="ghost"
							size="icon-xs"
							disabled={!hasSelection}
							onclick={() => editor.toggleSelectionLock()}
							title={isAllLocked ? 'Unlock Layers' : 'Lock Layers'}
						>
							{#if isAllLocked}
								<Lock class="size-3.5 text-primary" />
							{:else}
								<Unlock class="size-3.5" />
							{/if}
						</Button>
					</div>
					<div class="flex items-center gap-1">
						<Button
							variant="ghost"
							size="icon-xs"
							disabled={!hasSelection}
							onclick={() => editor.toggleSelectionVisibility()}
							title={isAllVisible ? 'Hide Layers' : 'Show Layers'}
						>
							{#if isAllVisible}
								<Eye class="size-3.5" />
							{:else}
								<EyeOff class="size-3.5 text-muted-foreground" />
							{/if}
						</Button>
						<Button
							variant="ghost"
							size="icon-xs"
							disabled={!hasSelection}
							onclick={() => editor.removeSelected()}
							class="text-destructive hover:bg-destructive/10"
							title="Delete Selected (Del)"
						>
							<Trash2 class="size-3.5" />
						</Button>
						<Button
							variant="ghost"
							size="icon-xs"
							onclick={() => editor.selectAll()}
							title="Select All (Ctrl+A)"
						>
							<Scan class="size-3.5" />
						</Button>
					</div>
				</div>
				<span class={groupLabelClass}>Layers & Edit</span>
			</div>

			<!-- Arrange & Z-Order -->
			<div class={groupClass}>
				<div class="flex flex-col gap-1 my-auto">
					<div class="flex items-center gap-1">
						<Button
							variant="ghost"
							size="icon-xs"
							disabled={!hasSelection}
							onclick={() => editor.alignSelection('left')}
							title="Align Left"
						>
							<AlignStartVertical class="size-3.5" />
						</Button>
						<Button
							variant="ghost"
							size="icon-xs"
							disabled={!hasSelection}
							onclick={() => editor.alignSelection('center')}
							title="Align Horizontal Center"
						>
							<AlignCenterVertical class="size-3.5" />
						</Button>
						<Button
							variant="ghost"
							size="icon-xs"
							disabled={!hasSelection}
							onclick={() => editor.alignSelection('right')}
							title="Align Right"
						>
							<AlignEndVertical class="size-3.5" />
						</Button>
						<span class="mx-0.5 h-3.5 w-px bg-border"></span>
						<Button
							variant="ghost"
							size="icon-xs"
							disabled={!hasSelection}
							onclick={() => editor.orderSelection('front')}
							title="Bring to Front (Ctrl+Shift+])"
						>
							<BringToFront class="size-3.5" />
						</Button>
						<Button
							variant="ghost"
							size="icon-xs"
							disabled={!hasSelection}
							onclick={() => editor.orderSelection('forward')}
							title="Bring Forward (Ctrl+])"
						>
							<ArrowUp class="size-3.5" />
						</Button>
					</div>
					<div class="flex items-center gap-1">
						<Button
							variant="ghost"
							size="icon-xs"
							disabled={!hasSelection}
							onclick={() => editor.alignSelection(undefined, 'top')}
							title="Align Top"
						>
							<AlignStartHorizontal class="size-3.5" />
						</Button>
						<Button
							variant="ghost"
							size="icon-xs"
							disabled={!hasSelection}
							onclick={() => editor.alignSelection(undefined, 'middle')}
							title="Align Vertical Center"
						>
							<AlignCenterHorizontal class="size-3.5" />
						</Button>
						<Button
							variant="ghost"
							size="icon-xs"
							disabled={!hasSelection}
							onclick={() => editor.alignSelection(undefined, 'bottom')}
							title="Align Bottom"
						>
							<AlignEndHorizontal class="size-3.5" />
						</Button>
						<span class="mx-0.5 h-3.5 w-px bg-border"></span>
						<Button
							variant="ghost"
							size="icon-xs"
							disabled={!hasSelection}
							onclick={() => editor.orderSelection('back')}
							title="Send to Back (Ctrl+Shift+[)"
						>
							<SendToBack class="size-3.5" />
						</Button>
						<Button
							variant="ghost"
							size="icon-xs"
							disabled={!hasSelection}
							onclick={() => editor.orderSelection('backward')}
							title="Send Backward (Ctrl+[)"
						>
							<ArrowDown class="size-3.5" />
						</Button>
					</div>
				</div>
				<span class={groupLabelClass}>Arrange</span>
			</div>
		{:else if activeTab === 'insert'}
			<!-- Layout Components -->
			<div class={groupClass}>
				<div class="flex items-center gap-1 my-auto">
					{#each quickInsertLayout as type (type)}
						<Button
							variant="ghost"
							size="sm"
							onclick={() => editor.addNodeSmart(type)}
							class="flex flex-col h-13 w-12 p-1 gap-1 items-center justify-center text-[10px]"
							title={`Insert ${NODE_CATALOG[type]?.label || type}`}
						>
							<NodeIcon {type} class="size-4" />
							<span class="truncate max-w-[46px]">{NODE_CATALOG[type]?.label.split(' ')[0]}</span>
						</Button>
					{/each}
				</div>
				<span class={groupLabelClass}>Containers & Shapes</span>
			</div>

			<!-- UI Controls -->
			<div class={groupClass}>
				<div class="grid grid-rows-2 grid-flow-col gap-1 my-auto">
					{#each quickInsertControls as type (type)}
						<Button
							variant="outline"
							size="sm"
							onclick={() => editor.addNodeSmart(type)}
							class="h-6 gap-1 px-2 text-[10px] justify-start"
							title={`Insert ${NODE_CATALOG[type]?.label}`}
						>
							<NodeIcon {type} class="size-3 shrink-0" />
							<span class="truncate">{NODE_CATALOG[type]?.label}</span>
						</Button>
					{/each}
				</div>
				<span class={groupLabelClass}>Interactive Controls</span>
			</div>

			<!-- Catalog Button -->
			<div class={groupClass}>
				<Button
					variant="outline"
					size="sm"
					onclick={onCommandPalette}
					class="flex flex-col h-13 w-14 p-1 gap-1 items-center justify-center text-[10px] my-auto"
					title="Browse all components (Ctrl+K)"
				>
					<Plus class="size-4 text-primary" />
					<span>All (28+)</span>
				</Button>
				<span class={groupLabelClass}>Catalog</span>
			</div>
		{:else if activeTab === 'layout'}
			<!-- Photoshop Transform & Rotate -->
			<div class={groupClass}>
				<div class="flex items-center gap-1 my-auto">
					<Button
						variant="ghost"
						size="sm"
						disabled={!hasSelection}
						onclick={() => editor.rotateSelectedBy(-90)}
						class="flex flex-col h-13 w-12 p-1 gap-1 items-center justify-center text-[10px]"
						title="Rotate 90° CCW"
					>
						<RotateCcw class="size-4" />
						<span>-90°</span>
					</Button>
					<Button
						variant="ghost"
						size="sm"
						disabled={!hasSelection}
						onclick={() => editor.rotateSelectedBy(90)}
						class="flex flex-col h-13 w-12 p-1 gap-1 items-center justify-center text-[10px]"
						title="Rotate 90° CW"
					>
						<RotateCw class="size-4" />
						<span>+90°</span>
					</Button>
					<Button
						variant="ghost"
						size="sm"
						disabled={!hasSelection}
						onclick={() => editor.rotateSelectedBy(180)}
						class="flex flex-col h-13 w-12 p-1 gap-1 items-center justify-center text-[10px]"
						title="Rotate 180°"
					>
						<RotateCw class="size-4" />
						<span>180°</span>
					</Button>
				</div>
				<span class={groupLabelClass}>Transform (Photoshop)</span>
			</div>

			<!-- Photoshop Opacity Quick Sliders -->
			<div class={groupClass}>
				<div class="flex flex-col gap-1.5 my-auto w-32 px-1">
					<div class="flex items-center justify-between text-[10px] text-muted-foreground">
						<span>Opacity</span>
						<span class="font-mono tabular-nums text-foreground">
							{editor.selectedNode ? Math.round((editor.selectedNode.style.opacity ?? 1) * 100) : 100}%
						</span>
					</div>
					<div class="flex items-center gap-1">
						<Button
							variant="outline"
							size="xs"
							disabled={!hasSelection}
							onclick={() => editor.setSelectedOpacity(0.25)}
							class="h-5 px-1.5 text-[9px]"
						>
							25%
						</Button>
						<Button
							variant="outline"
							size="xs"
							disabled={!hasSelection}
							onclick={() => editor.setSelectedOpacity(0.5)}
							class="h-5 px-1.5 text-[9px]"
						>
							50%
						</Button>
						<Button
							variant="outline"
							size="xs"
							disabled={!hasSelection}
							onclick={() => editor.setSelectedOpacity(0.75)}
							class="h-5 px-1.5 text-[9px]"
						>
							75%
						</Button>
						<Button
							variant="outline"
							size="xs"
							disabled={!hasSelection}
							onclick={() => editor.setSelectedOpacity(1)}
							class="h-5 px-1.5 text-[9px]"
						>
							100%
						</Button>
					</div>
				</div>
				<span class={groupLabelClass}>Layer Opacity</span>
			</div>

			<!-- Distribute (Photoshop Align Bar) -->
			<div class={groupClass}>
				<div class="flex items-center gap-1 my-auto">
					<Button
						variant="ghost"
						size="sm"
						disabled={selectedCount < 3}
						onclick={() => editor.distributeSelection('horizontal')}
						class="flex flex-col h-13 w-13 p-1 gap-1 items-center justify-center text-[10px]"
						title="Distribute Horizontally"
					>
						<AlignHorizontalDistributeCenter class="size-4" />
						<span>Dist. H</span>
					</Button>
					<Button
						variant="ghost"
						size="sm"
						disabled={selectedCount < 3}
						onclick={() => editor.distributeSelection('vertical')}
						class="flex flex-col h-13 w-13 p-1 gap-1 items-center justify-center text-[10px]"
						title="Distribute Vertically"
					>
						<AlignVerticalDistributeCenter class="size-4" />
						<span>Dist. V</span>
					</Button>
				</div>
				<span class={groupLabelClass}>Distribute Spacing</span>
			</div>
		{:else if activeTab === 'view'}
			<!-- Show / Hide Guides & Rulers (Photoshop View Menu) -->
			<div class={groupClass}>
				<div class="flex flex-col gap-1 my-auto">
					<div class="flex items-center gap-1">
						<Button
							variant={editor.showGrid ? 'secondary' : 'ghost'}
							size="icon-xs"
							onclick={() => (editor.showGrid = !editor.showGrid)}
							title="Grid"
						>
							<Grid class="size-3.5" />
						</Button>
						<span class="text-xs">Grid</span>
					</div>
					<div class="flex items-center gap-1">
						<Button
							variant={editor.showRulers ? 'secondary' : 'ghost'}
							size="icon-xs"
							onclick={() => (editor.showRulers = !editor.showRulers)}
							title="Rulers (Shift+R)"
						>
							<Ruler class="size-3.5" />
						</Button>
						<span class="text-xs">Rulers</span>
					</div>
				</div>
				<span class={groupLabelClass}>Show / Hide</span>
			</div>

			<!-- Snapping & Smart Guides -->
			<div class={groupClass}>
				<div class="flex flex-col gap-1 my-auto">
					<div class="flex items-center gap-1">
						<Button
							variant={editor.snapToGrid ? 'secondary' : 'ghost'}
							size="icon-xs"
							onclick={() => (editor.snapToGrid = !editor.snapToGrid)}
							title="Snap to Grid"
						>
							<Magnet class="size-3.5" />
						</Button>
						<span class="text-xs">Snap Grid</span>
					</div>
					<div class="flex items-center gap-1">
						<Button
							variant={editor.smartGuides ? 'secondary' : 'ghost'}
							size="icon-xs"
							onclick={() => (editor.smartGuides = !editor.smartGuides)}
							title="Smart Guides"
						>
							<Scan class="size-3.5" />
						</Button>
						<span class="text-xs">Smart Guides</span>
					</div>
				</div>
				<span class={groupLabelClass}>Snapping</span>
			</div>

			<!-- Window / Sidebars Toggle -->
			<div class={groupClass}>
				<div class="flex items-center gap-1 my-auto">
					<Button
						variant={editor.showLeftSidebar ? 'secondary' : 'ghost'}
						size="sm"
						onclick={() => (editor.showLeftSidebar = !editor.showLeftSidebar)}
						class="flex flex-col h-13 w-14 p-1 gap-1 items-center justify-center text-[10px]"
						title="Toggle Left Sidebar (Layers/Palette)"
					>
						{#if editor.showLeftSidebar}
							<PanelLeftClose class="size-4" />
						{:else}
							<PanelLeftOpen class="size-4" />
						{/if}
						<span>Layers</span>
					</Button>

					<Button
						variant={editor.showRightSidebar ? 'secondary' : 'ghost'}
						size="sm"
						onclick={() => (editor.showRightSidebar = !editor.showRightSidebar)}
						class="flex flex-col h-13 w-14 p-1 gap-1 items-center justify-center text-[10px]"
						title="Toggle Inspector"
					>
						{#if editor.showRightSidebar}
							<PanelRightClose class="size-4" />
						{:else}
							<PanelRightOpen class="size-4" />
						{/if}
						<span>Inspector</span>
					</Button>

					<Button
						variant="ghost"
						size="sm"
						onclick={() => window.dispatchEvent(new CustomEvent('gl-ui:fit-view'))}
						class="flex flex-col h-13 w-14 p-1 gap-1 items-center justify-center text-[10px]"
						title="Fit to Screen"
					>
						<Maximize2 class="size-4" />
						<span>Fit View</span>
					</Button>
				</div>
				<span class={groupLabelClass}>Panels</span>
			</div>
		{/if}
	</div>
</div>
