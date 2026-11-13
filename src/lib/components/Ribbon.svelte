<script lang="ts">
	import type { Component } from 'svelte';
	import { editor } from '$lib/stores/editor.svelte';
	import type { EditorTool, NodeType } from '$lib/types/schema';
	import { NODE_CATALOG } from '$lib/types/nodeCatalog';
	import Button from '$lib/components/ui/button/button.svelte';
	import Separator from '$lib/components/ui/separator/separator.svelte';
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
		ZoomIn,
		ZoomOut,
	} from '@lucide/svelte';

	interface Props {
		onCommandPalette: () => void;
	}

	let { onCommandPalette }: Props = $props();

	type RibbonTab = 'home' | 'insert' | 'layout' | 'view';
	let activeTab = $state<RibbonTab>('home');

	const tools: { id: EditorTool; label: string; key: string; icon: Component<{ class?: string }> }[] = [
		{ id: 'select', label: 'Select / Move', key: 'V', icon: MousePointer2 },
		{ id: 'hand', label: 'Pan / Hand', key: 'H', icon: Hand },
		{ id: 'frame', label: 'Frame', key: 'F', icon: Frame },
		{ id: 'rect', label: 'Rectangle', key: 'R', icon: Square },
		{ id: 'text', label: 'Text', key: 'T', icon: Type },
	];

	const quickInsertContainers: NodeType[] = ['panel', 'frame', 'rect', 'glass', 'divider'];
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

	const selected = $derived(editor.selectedNode);
	const hasSelection = $derived(editor.selectedIds.length > 0);
	const selectedCount = $derived(editor.selectedIds.length);
	const canUngroup = $derived(editor.selectedNodes.some((n) => n.group === true));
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
</script>

<!-- Ribbon Header Container (shadcn UI style) -->
<div class="flex flex-col border-b border-border bg-card/60 backdrop-blur-md select-none">
	<!-- Top Navigation Tabs (shadcn tabs-list style) -->
	<div class="flex h-9 items-center justify-between border-b border-border/60 bg-muted/30 px-3">
		<div class="flex items-center gap-1">
			<div class="inline-flex h-7 items-center rounded-lg bg-muted/60 p-0.5 text-xs text-muted-foreground">
				<button
					type="button"
					class="inline-flex h-6 items-center justify-center rounded-md px-3 text-xs font-medium transition-all {activeTab === 'home'
						? 'bg-background text-foreground shadow-xs'
						: 'hover:text-foreground'}"
					onclick={() => (activeTab = 'home')}
				>
					Home
				</button>
				<button
					type="button"
					class="inline-flex h-6 items-center justify-center rounded-md px-3 text-xs font-medium transition-all {activeTab === 'insert'
						? 'bg-background text-foreground shadow-xs'
						: 'hover:text-foreground'}"
					onclick={() => (activeTab = 'insert')}
				>
					Insert
				</button>
				<button
					type="button"
					class="inline-flex h-6 items-center justify-center rounded-md px-3 text-xs font-medium transition-all {activeTab === 'layout'
						? 'bg-background text-foreground shadow-xs'
						: 'hover:text-foreground'}"
					onclick={() => (activeTab = 'layout')}
				>
					Layout & Transform
				</button>
				<button
					type="button"
					class="inline-flex h-6 items-center justify-center rounded-md px-3 text-xs font-medium transition-all {activeTab === 'view'
						? 'bg-background text-foreground shadow-xs'
						: 'hover:text-foreground'}"
					onclick={() => (activeTab = 'view')}
				>
					View
				</button>
			</div>

			{#if selected}
				<div class="ml-2 hidden items-center gap-1.5 text-[11px] text-muted-foreground lg:flex">
					<span class="inline-block size-1.5 rounded-full bg-primary/70"></span>
					<span class="font-medium text-foreground">{selected.name || selected.type}</span>
					<span class="font-mono text-[10px] text-muted-foreground/70">#{selected.id.slice(0, 6)}</span>
				</div>
			{/if}
		</div>

		<!-- Right Search / Command Palette shortcut trigger -->
		<div class="flex items-center gap-2">
			<Button
				variant="outline"
				size="sm"
				onclick={onCommandPalette}
				class="h-6 gap-1.5 rounded-md px-2.5 text-xs text-muted-foreground hover:text-foreground"
				title="Search actions, commands & components (Ctrl+K)"
			>
				<Search class="size-3.5" />
				<span class="hidden md:inline text-[11px]">Search commands & components...</span>
				<kbd class="pointer-events-none hidden h-4 select-none items-center gap-1 rounded border border-border bg-muted px-1 font-mono text-[9px] font-medium text-muted-foreground md:flex">
					⌘K
				</kbd>
			</Button>
		</div>
	</div>

	<!-- Ribbon Content Body (Clean shadcn toolbar groups) -->
	<div class="flex h-[74px] items-stretch gap-1.5 overflow-x-auto bg-background/50 px-3 py-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
		{#if activeTab === 'home'}
			<!-- 1. Clipboard Group -->
			<div class="flex shrink-0 flex-col items-center justify-between px-2 py-0.5">
				<div class="flex items-center gap-1.5 my-auto">
					<Button
						variant="outline"
						size="sm"
						disabled={!hasSelection}
						onclick={() => editor.paste()}
						class="flex flex-col h-11 w-11 gap-0.5 rounded-md p-1 text-[10px] shadow-xs"
						title="Paste (Ctrl+V)"
					>
						<Copy class="size-4" />
						<span class="font-medium">Paste</span>
					</Button>
					<div class="flex flex-col gap-0.5">
						<Button
							variant="ghost"
							size="icon-xs"
							disabled={!hasSelection}
							onclick={() => editor.cutSelected()}
							class="size-5 rounded"
							title="Cut (Ctrl+X)"
						>
							<Scissors class="size-3.5" />
						</Button>
						<Button
							variant="ghost"
							size="icon-xs"
							disabled={!hasSelection}
							onclick={() => editor.copySelected()}
							class="size-5 rounded"
							title="Copy (Ctrl+C)"
						>
							<Copy class="size-3.5" />
						</Button>
					</div>
				</div>
				<span class="text-[9px] font-medium tracking-tight text-muted-foreground/75 select-none">Clipboard</span>
			</div>

			<Separator orientation="vertical" class="my-1.5 h-auto bg-border/60" />

			<!-- 2. Tools Group -->
			<div class="flex shrink-0 flex-col items-center justify-between px-2 py-0.5">
				<div class="flex items-center gap-0.5 rounded-lg border border-border/80 bg-muted/40 p-0.5 my-auto shadow-xs">
					{#each tools as tool (tool.id)}
						<Button
							variant={editor.activeTool === tool.id ? 'secondary' : 'ghost'}
							size="icon-sm"
							onclick={() => (editor.activeTool = tool.id)}
							class="size-7 rounded-md {editor.activeTool === tool.id ? 'bg-background shadow-xs font-semibold text-foreground' : 'text-muted-foreground hover:text-foreground'}"
							title={`${tool.label} (${tool.key})`}
							aria-label={`${tool.label} tool`}
						>
							<tool.icon class="size-3.5" />
						</Button>
					{/each}
				</div>
				<span class="text-[9px] font-medium tracking-tight text-muted-foreground/75 select-none">Tools</span>
			</div>

			<Separator orientation="vertical" class="my-1.5 h-auto bg-border/60" />

			<!-- 3. Edit & History Group -->
			<div class="flex shrink-0 flex-col items-center justify-between px-2 py-0.5">
				<div class="flex flex-col gap-1 my-auto">
					<div class="flex items-center gap-1">
						<Button
							variant="ghost"
							size="icon-xs"
							disabled={!editor.canUndo}
							onclick={() => editor.undo()}
							class="size-5 rounded"
							title="Undo (Ctrl+Z)"
						>
							<Undo2 class="size-3.5" />
						</Button>
						<Button
							variant="ghost"
							size="icon-xs"
							disabled={!editor.canRedo}
							onclick={() => editor.redo()}
							class="size-5 rounded"
							title="Redo (Ctrl+Shift+Z)"
						>
							<Redo2 class="size-3.5" />
						</Button>
						<Button
							variant="ghost"
							size="icon-xs"
							disabled={!hasSelection}
							onclick={() => editor.duplicateSelected()}
							class="size-5 rounded"
							title="Duplicate (Ctrl+D)"
						>
							<Plus class="size-3.5" />
						</Button>
					</div>
					<div class="flex items-center gap-1">
						<Button
							variant="ghost"
							size="icon-xs"
							onclick={() => editor.selectAll()}
							class="size-5 rounded"
							title="Select All (Ctrl+A)"
						>
							<Scan class="size-3.5" />
						</Button>
						<Button
							variant="ghost"
							size="icon-xs"
							disabled={!hasSelection}
							onclick={() => editor.removeSelected()}
							class="size-5 rounded text-destructive hover:bg-destructive/10"
							title="Delete (Delete / Backspace)"
						>
							<Trash2 class="size-3.5" />
						</Button>
					</div>
				</div>
				<span class="text-[9px] font-medium tracking-tight text-muted-foreground/75 select-none">History & Edit</span>
			</div>

			<Separator orientation="vertical" class="my-1.5 h-auto bg-border/60" />

			<!-- 4. Layer Organization -->
			<div class="flex shrink-0 flex-col items-center justify-between px-2 py-0.5">
				<div class="flex flex-col gap-1 my-auto">
					<div class="flex items-center gap-1">
						<Button
							variant="ghost"
							size="icon-xs"
							disabled={!hasSelection}
							onclick={() => editor.groupSelected()}
							class="size-5 rounded"
							title="Group (Ctrl+G)"
						>
							<Group class="size-3.5" />
						</Button>
						<Button
							variant="ghost"
							size="icon-xs"
							disabled={!canUngroup}
							onclick={() => editor.ungroupSelected()}
							class="size-5 rounded"
							title="Ungroup (Ctrl+Shift+G)"
						>
							<Ungroup class="size-3.5" />
						</Button>
					</div>
					<div class="flex items-center gap-1">
						<Button
							variant="ghost"
							size="icon-xs"
							disabled={!hasSelection}
							onclick={() => editor.toggleSelectionLock()}
							class="size-5 rounded"
							title={isAllLocked ? 'Unlock (Ctrl+L)' : 'Lock (Ctrl+L)'}
						>
							{#if isAllLocked}
								<Lock class="size-3.5 text-primary" />
							{:else}
								<Unlock class="size-3.5" />
							{/if}
						</Button>
						<Button
							variant="ghost"
							size="icon-xs"
							disabled={!hasSelection}
							onclick={() => editor.toggleSelectionVisibility()}
							class="size-5 rounded"
							title={isAllVisible ? 'Hide' : 'Show'}
						>
							{#if isAllVisible}
								<Eye class="size-3.5" />
							{:else}
								<EyeOff class="size-3.5 text-muted-foreground" />
							{/if}
						</Button>
					</div>
				</div>
				<span class="text-[9px] font-medium tracking-tight text-muted-foreground/75 select-none">Layers</span>
			</div>

			<Separator orientation="vertical" class="my-1.5 h-auto bg-border/60" />

			<!-- 5. Alignment & Ordering -->
			<div class="flex shrink-0 flex-col items-center justify-between px-2 py-0.5">
				<div class="flex flex-col gap-1 my-auto">
					<div class="flex items-center gap-1">
						<Button
							variant="ghost"
							size="icon-xs"
							disabled={!hasSelection}
							onclick={() => editor.alignSelection('left')}
							class="size-5 rounded"
							title="Align Left"
						>
							<AlignStartVertical class="size-3.5" />
						</Button>
						<Button
							variant="ghost"
							size="icon-xs"
							disabled={!hasSelection}
							onclick={() => editor.alignSelection('center')}
							class="size-5 rounded"
							title="Align Horizontal Center"
						>
							<AlignCenterVertical class="size-3.5" />
						</Button>
						<Button
							variant="ghost"
							size="icon-xs"
							disabled={!hasSelection}
							onclick={() => editor.alignSelection('right')}
							class="size-5 rounded"
							title="Align Right"
						>
							<AlignEndVertical class="size-3.5" />
						</Button>
						<span class="mx-0.5 h-3.5 w-px bg-border/60"></span>
						<Button
							variant="ghost"
							size="icon-xs"
							disabled={!hasSelection}
							onclick={() => editor.orderSelection('front')}
							class="size-5 rounded"
							title="Bring to Front (Ctrl+Shift+])"
						>
							<BringToFront class="size-3.5" />
						</Button>
						<Button
							variant="ghost"
							size="icon-xs"
							disabled={!hasSelection}
							onclick={() => editor.orderSelection('forward')}
							class="size-5 rounded"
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
							class="size-5 rounded"
							title="Align Top"
						>
							<AlignStartHorizontal class="size-3.5" />
						</Button>
						<Button
							variant="ghost"
							size="icon-xs"
							disabled={!hasSelection}
							onclick={() => editor.alignSelection(undefined, 'middle')}
							class="size-5 rounded"
							title="Align Vertical Center"
						>
							<AlignCenterHorizontal class="size-3.5" />
						</Button>
						<Button
							variant="ghost"
							size="icon-xs"
							disabled={!hasSelection}
							onclick={() => editor.alignSelection(undefined, 'bottom')}
							class="size-5 rounded"
							title="Align Bottom"
						>
							<AlignEndHorizontal class="size-3.5" />
						</Button>
						<span class="mx-0.5 h-3.5 w-px bg-border/60"></span>
						<Button
							variant="ghost"
							size="icon-xs"
							disabled={!hasSelection}
							onclick={() => editor.orderSelection('back')}
							class="size-5 rounded"
							title="Send to Back (Ctrl+Shift+[)"
						>
							<SendToBack class="size-3.5" />
						</Button>
						<Button
							variant="ghost"
							size="icon-xs"
							disabled={!hasSelection}
							onclick={() => editor.orderSelection('backward')}
							class="size-5 rounded"
							title="Send Backward (Ctrl+[)"
						>
							<ArrowDown class="size-3.5" />
						</Button>
					</div>
				</div>
				<span class="text-[9px] font-medium tracking-tight text-muted-foreground/75 select-none">Arrange</span>
			</div>
		{:else if activeTab === 'insert'}
			<!-- Containers & Shapes -->
			<div class="flex shrink-0 flex-col items-center justify-between px-2 py-0.5">
				<div class="flex items-center gap-1 my-auto">
					{#each quickInsertContainers as type (type)}
						<Button
							variant="outline"
							size="sm"
							onclick={() => editor.addNodeSmart(type)}
							class="flex flex-col h-11 w-12 gap-0.5 rounded-md p-1 text-[10px] shadow-xs"
							title={`Insert ${NODE_CATALOG[type]?.label || type}`}
						>
							<NodeIcon {type} class="size-4" />
							<span class="truncate max-w-[44px]">{NODE_CATALOG[type]?.label.split(' ')[0]}</span>
						</Button>
					{/each}
				</div>
				<span class="text-[9px] font-medium tracking-tight text-muted-foreground/75 select-none">Containers & Surfaces</span>
			</div>

			<Separator orientation="vertical" class="my-1.5 h-auto bg-border/60" />

			<!-- Interactive Controls -->
			<div class="flex shrink-0 flex-col items-center justify-between px-2 py-0.5">
				<div class="grid grid-rows-2 grid-flow-col gap-1 my-auto">
					{#each quickInsertControls as type (type)}
						<Button
							variant="ghost"
							size="sm"
							onclick={() => editor.addNodeSmart(type)}
							class="h-5.5 gap-1.5 rounded-md px-2 text-[11px] justify-start hover:bg-muted"
							title={`Insert ${NODE_CATALOG[type]?.label}`}
						>
							<NodeIcon {type} class="size-3 shrink-0 text-muted-foreground" />
							<span class="truncate font-normal">{NODE_CATALOG[type]?.label}</span>
						</Button>
					{/each}
				</div>
				<span class="text-[9px] font-medium tracking-tight text-muted-foreground/75 select-none">UI Controls</span>
			</div>

			<Separator orientation="vertical" class="my-1.5 h-auto bg-border/60" />

			<!-- Full Catalog Trigger -->
			<div class="flex shrink-0 flex-col items-center justify-between px-2 py-0.5">
				<Button
					variant="outline"
					size="sm"
					onclick={onCommandPalette}
					class="flex flex-col h-11 w-16 gap-0.5 rounded-md p-1 text-[10px] shadow-xs my-auto"
					title="Browse all components (Ctrl+K)"
				>
					<Plus class="size-4 text-primary" />
					<span class="font-medium">All (28+)</span>
				</Button>
				<span class="text-[9px] font-medium tracking-tight text-muted-foreground/75 select-none">Component Library</span>
			</div>
		{:else if activeTab === 'layout'}
			<!-- Transform Coordinates & Dimensions (shadcn input style) -->
			<div class="flex shrink-0 flex-col items-center justify-between px-2 py-0.5">
				<div class="flex items-center gap-1.5 my-auto text-[11px]">
					{#if selected}
						<div class="flex items-center gap-1">
							<span class="text-xs font-medium text-muted-foreground">X</span>
							<input
								type="number"
								value={Math.round(selected.transform.x)}
								onchange={(e) => updateX(e.currentTarget.value)}
								class="h-6 w-14 rounded-md border border-input bg-background px-1.5 text-right font-mono text-[11px] shadow-xs focus-visible:border-ring focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
							/>
						</div>
						<div class="flex items-center gap-1">
							<span class="text-xs font-medium text-muted-foreground">Y</span>
							<input
								type="number"
								value={Math.round(selected.transform.y)}
								onchange={(e) => updateY(e.currentTarget.value)}
								class="h-6 w-14 rounded-md border border-input bg-background px-1.5 text-right font-mono text-[11px] shadow-xs focus-visible:border-ring focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
							/>
						</div>
						<div class="flex items-center gap-1">
							<span class="text-xs font-medium text-muted-foreground">W</span>
							<input
								type="number"
								value={Math.round(selected.transform.width)}
								onchange={(e) => updateW(e.currentTarget.value)}
								class="h-6 w-14 rounded-md border border-input bg-background px-1.5 text-right font-mono text-[11px] shadow-xs focus-visible:border-ring focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
							/>
						</div>
						<div class="flex items-center gap-1">
							<span class="text-xs font-medium text-muted-foreground">H</span>
							<input
								type="number"
								value={Math.round(selected.transform.height)}
								onchange={(e) => updateH(e.currentTarget.value)}
								class="h-6 w-14 rounded-md border border-input bg-background px-1.5 text-right font-mono text-[11px] shadow-xs focus-visible:border-ring focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
							/>
						</div>
					{:else}
						<span class="text-xs text-muted-foreground/80 italic">Select an element to edit transform</span>
					{/if}
				</div>
				<span class="text-[9px] font-medium tracking-tight text-muted-foreground/75 select-none">Position & Size</span>
			</div>

			<Separator orientation="vertical" class="my-1.5 h-auto bg-border/60" />

			<!-- Rotation & Flipping -->
			<div class="flex shrink-0 flex-col items-center justify-between px-2 py-0.5">
				<div class="flex items-center gap-1 my-auto">
					<Button
						variant="outline"
						size="sm"
						disabled={!hasSelection}
						onclick={() => editor.rotateSelectedBy(-90)}
						class="flex flex-col h-11 w-11 gap-0.5 rounded-md p-1 text-[10px] shadow-xs"
						title="Rotate -90° (Counter-clockwise)"
					>
						<RotateCcw class="size-4" />
						<span>-90°</span>
					</Button>
					<Button
						variant="outline"
						size="sm"
						disabled={!hasSelection}
						onclick={() => editor.rotateSelectedBy(90)}
						class="flex flex-col h-11 w-11 gap-0.5 rounded-md p-1 text-[10px] shadow-xs"
						title="Rotate +90° (Clockwise)"
					>
						<RotateCw class="size-4" />
						<span>+90°</span>
					</Button>
					<Button
						variant="outline"
						size="sm"
						disabled={!hasSelection}
						onclick={() => editor.rotateSelectedBy(180)}
						class="flex flex-col h-11 w-11 gap-0.5 rounded-md p-1 text-[10px] shadow-xs"
						title="Rotate 180°"
					>
						<RotateCw class="size-4" />
						<span>180°</span>
					</Button>
				</div>
				<span class="text-[9px] font-medium tracking-tight text-muted-foreground/75 select-none">Rotation</span>
			</div>

			<Separator orientation="vertical" class="my-1.5 h-auto bg-border/60" />

			<!-- Quick Opacity presets -->
			<div class="flex shrink-0 flex-col items-center justify-between px-2 py-0.5">
				<div class="flex flex-col gap-1 my-auto w-32 px-1">
					<div class="flex items-center justify-between text-[10px] text-muted-foreground font-medium">
						<span>Opacity</span>
						<span class="font-mono tabular-nums text-foreground">
							{editor.selectedNode ? Math.round((editor.selectedNode.style.opacity ?? 1) * 100) : 100}%
						</span>
					</div>
					<div class="flex items-center gap-1">
						{#each [25, 50, 75, 100] as op}
							<Button
								variant="outline"
								size="xs"
								disabled={!hasSelection}
								onclick={() => editor.setSelectedOpacity(op / 100)}
								class="h-5 flex-1 rounded-sm px-0 text-[10px] font-mono shadow-xs"
							>
								{op}
							</Button>
						{/each}
					</div>
				</div>
				<span class="text-[9px] font-medium tracking-tight text-muted-foreground/75 select-none">Layer Opacity</span>
			</div>

			<Separator orientation="vertical" class="my-1.5 h-auto bg-border/60" />

			<!-- Distribution -->
			<div class="flex shrink-0 flex-col items-center justify-between px-2 py-0.5">
				<div class="flex items-center gap-1 my-auto">
					<Button
						variant="outline"
						size="sm"
						disabled={selectedCount < 3}
						onclick={() => editor.distributeSelection('horizontal')}
						class="flex flex-col h-11 w-12 gap-0.5 rounded-md p-1 text-[10px] shadow-xs"
						title="Distribute Horizontal Spacing"
					>
						<AlignHorizontalDistributeCenter class="size-4" />
						<span>Dist. H</span>
					</Button>
					<Button
						variant="outline"
						size="sm"
						disabled={selectedCount < 3}
						onclick={() => editor.distributeSelection('vertical')}
						class="flex flex-col h-11 w-12 gap-0.5 rounded-md p-1 text-[10px] shadow-xs"
						title="Distribute Vertical Spacing"
					>
						<AlignVerticalDistributeCenter class="size-4" />
						<span>Dist. V</span>
					</Button>
				</div>
				<span class="text-[9px] font-medium tracking-tight text-muted-foreground/75 select-none">Distribute</span>
			</div>
		{:else if activeTab === 'view'}
			<!-- Grid & Rulers Toggle -->
			<div class="flex shrink-0 flex-col items-center justify-between px-2 py-0.5">
				<div class="flex flex-col gap-1 my-auto">
					<button
						type="button"
						onclick={() => (editor.showGrid = !editor.showGrid)}
						class="flex items-center gap-2 rounded-md px-2 py-0.5 text-xs font-medium transition-colors hover:bg-muted {editor.showGrid ? 'text-foreground font-semibold' : 'text-muted-foreground'}"
					>
						<div class="flex size-4 items-center justify-center rounded border border-border {editor.showGrid ? 'bg-primary text-primary-foreground border-primary' : 'bg-background'}">
							{#if editor.showGrid}
								<Grid class="size-3" />
							{/if}
						</div>
						<span>Show Grid</span>
					</button>

					<button
						type="button"
						onclick={() => (editor.showRulers = !editor.showRulers)}
						class="flex items-center gap-2 rounded-md px-2 py-0.5 text-xs font-medium transition-colors hover:bg-muted {editor.showRulers ? 'text-foreground font-semibold' : 'text-muted-foreground'}"
					>
						<div class="flex size-4 items-center justify-center rounded border border-border {editor.showRulers ? 'bg-primary text-primary-foreground border-primary' : 'bg-background'}">
							{#if editor.showRulers}
								<Ruler class="size-3" />
							{/if}
						</div>
						<span>Rulers</span>
					</button>
				</div>
				<span class="text-[9px] font-medium tracking-tight text-muted-foreground/75 select-none">Guides & Canvas</span>
			</div>

			<Separator orientation="vertical" class="my-1.5 h-auto bg-border/60" />

			<!-- Snapping & Smart Guides -->
			<div class="flex shrink-0 flex-col items-center justify-between px-2 py-0.5">
				<div class="flex flex-col gap-1 my-auto">
					<button
						type="button"
						onclick={() => (editor.snapToGrid = !editor.snapToGrid)}
						class="flex items-center gap-2 rounded-md px-2 py-0.5 text-xs font-medium transition-colors hover:bg-muted {editor.snapToGrid ? 'text-foreground font-semibold' : 'text-muted-foreground'}"
					>
						<div class="flex size-4 items-center justify-center rounded border border-border {editor.snapToGrid ? 'bg-primary text-primary-foreground border-primary' : 'bg-background'}">
							{#if editor.snapToGrid}
								<Magnet class="size-3" />
							{/if}
						</div>
						<span>Snap to Grid</span>
					</button>

					<button
						type="button"
						onclick={() => (editor.smartGuides = !editor.smartGuides)}
						class="flex items-center gap-2 rounded-md px-2 py-0.5 text-xs font-medium transition-colors hover:bg-muted {editor.smartGuides ? 'text-foreground font-semibold' : 'text-muted-foreground'}"
					>
						<div class="flex size-4 items-center justify-center rounded border border-border {editor.smartGuides ? 'bg-primary text-primary-foreground border-primary' : 'bg-background'}">
							{#if editor.smartGuides}
								<Scan class="size-3" />
							{/if}
						</div>
						<span>Smart Guides</span>
					</button>
				</div>
				<span class="text-[9px] font-medium tracking-tight text-muted-foreground/75 select-none">Snapping</span>
			</div>

			<Separator orientation="vertical" class="my-1.5 h-auto bg-border/60" />

			<!-- Zoom & Viewport -->
			<div class="flex shrink-0 flex-col items-center justify-between px-2 py-0.5">
				<div class="flex items-center gap-1 my-auto">
					<Button
						variant="outline"
						size="icon-sm"
						onclick={() => (editor.zoom = Math.max(0.2, editor.zoom / 1.2))}
						class="size-8 rounded-md shadow-xs"
						title="Zoom Out (Ctrl+-)"
					>
						<ZoomOut class="size-4" />
					</Button>
					<span class="w-12 text-center font-mono text-xs tabular-nums font-medium text-foreground">
						{Math.round(editor.zoom * 100)}%
					</span>
					<Button
						variant="outline"
						size="icon-sm"
						onclick={() => (editor.zoom = Math.min(5, editor.zoom * 1.2))}
						class="size-8 rounded-md shadow-xs"
						title="Zoom In (Ctrl+=)"
					>
						<ZoomIn class="size-4" />
					</Button>
					<Button
						variant="outline"
						size="sm"
						onclick={() => window.dispatchEvent(new CustomEvent('gl-ui:fit-view'))}
						class="h-8 gap-1 rounded-md px-2 text-xs shadow-xs"
						title="Fit to Screen"
					>
						<Maximize2 class="size-3.5" />
						<span>Fit</span>
					</Button>
				</div>
				<span class="text-[9px] font-medium tracking-tight text-muted-foreground/75 select-none">Zoom & Fit</span>
			</div>

			<Separator orientation="vertical" class="my-1.5 h-auto bg-border/60" />

			<!-- Panels Toggle -->
			<div class="flex shrink-0 flex-col items-center justify-between px-2 py-0.5">
				<div class="flex items-center gap-1 my-auto">
					<Button
						variant={editor.showLeftSidebar ? 'secondary' : 'outline'}
						size="sm"
						onclick={() => (editor.showLeftSidebar = !editor.showLeftSidebar)}
						class="flex flex-col h-11 w-13 gap-0.5 rounded-md p-1 text-[10px] shadow-xs"
						title="Toggle Left Sidebar (Layers / Components)"
					>
						{#if editor.showLeftSidebar}
							<PanelLeftClose class="size-4" />
						{:else}
							<PanelLeftOpen class="size-4 text-muted-foreground" />
						{/if}
						<span>Layers</span>
					</Button>

					<Button
						variant={editor.showRightSidebar ? 'secondary' : 'outline'}
						size="sm"
						onclick={() => (editor.showRightSidebar = !editor.showRightSidebar)}
						class="flex flex-col h-11 w-13 gap-0.5 rounded-md p-1 text-[10px] shadow-xs"
						title="Toggle Right Sidebar (Inspector)"
					>
						{#if editor.showRightSidebar}
							<PanelRightClose class="size-4" />
						{:else}
							<PanelRightOpen class="size-4 text-muted-foreground" />
						{/if}
						<span>Inspector</span>
					</Button>
				</div>
				<span class="text-[9px] font-medium tracking-tight text-muted-foreground/75 select-none">Sidebars</span>
			</div>
		{/if}
	</div>
</div>
