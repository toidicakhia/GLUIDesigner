<script lang="ts">
	import type { Component } from 'svelte';
	import { editor } from '$lib/stores/editor.svelte';
	import type { EditorTool, GuiScale } from '$lib/types/schema';
	import Button from '$lib/components/ui/button/button.svelte';
	import Input from '$lib/components/ui/input/input.svelte';
	import * as DropdownMenu from '$lib/components/ui/dropdown-menu';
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
		Check,
		Code2,
		Eye,
		EyeOff,
		Frame,
		Grid,
		Group,
		Hand,
		Layers,
		Lock,
		Magnet,
		Maximize2,
		MoreHorizontal,
		MousePointer2,
	Pipette,
		Ruler,
		Save,
		Scan,
		Search,
		SendToBack,
		Sliders,
		Square,
		TriangleAlert,
		Type,
		Undo2,
		Redo2,
		Unlock,
		Ungroup,
		ZoomIn,
		ZoomOut,
		Lasso,
	WandSparkles,
} from '@lucide/svelte';

	interface Props {
		onCommandPalette: () => void;
		onExport: () => void;
		onPreview: () => void;
		onSave: () => void;
		saveFeedback: boolean;
		saveFailed: boolean;
	}

	let {
		onCommandPalette,
		onExport,
		onPreview,
		onSave,
		saveFeedback,
		saveFailed,
	}: Props = $props();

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

	const activeTool = $derived(tools.find((tool) => tool.id === editor.activeTool) ?? tools[0]);
	const selected = $derived(editor.selectedNode);
	const selectedCount = $derived(editor.selectedIds.length);
	const hasSelection = $derived(selectedCount > 0);
	const canUngroup = $derived(editor.selectedNodes.some((node) => node.group === true));
	const selectionBounds = $derived(
		selectedCount > 1 ? editor.selectionBounds() : null
	);
	const isAllLocked = $derived(
		hasSelection && editor.topLevelSelectedNodes().every((node) => node.locked)
	);
	const isAllVisible = $derived(
		hasSelection && editor.topLevelSelectedNodes().every((node) => node.visible)
	);

	const hint = $derived.by(() => {
		if (editor.activeTool === 'hand') return 'Drag to pan · scroll to zoom';
		if (editor.activeTool === 'frame') return 'Drag to draw a frame · Shift keeps it square';
		if (editor.activeTool === 'rect') return 'Drag to draw a rectangle · Shift keeps it square';
		if (editor.activeTool === 'text') return 'Click to place text · drag to create a text box';
		return hasSelection
			? 'Drag to move · Alt-drag to duplicate · Space to pan'
			: 'Click a layer or drag a marquee · Space to pan · scroll to zoom';
	});

	const iconClass =
		'size-6 shrink-0 rounded-md text-ps-muted hover:bg-ps-hover hover:text-ps-text disabled:opacity-35';

	function iconButton(active = false, extra = '') {
		return `${iconClass} ${active ? 'bg-ps-active text-ps-text' : ''} ${extra}`;
	}

	function updateX(value: string) {
		const num = parseFloat(value);
		if (!Number.isFinite(num) || !selected || editor.isNodeLocked(selected)) return;
		editor.moveNode(selected.id, num, selected.transform.y);
	}

	function updateY(value: string) {
		const num = parseFloat(value);
		if (!Number.isFinite(num) || !selected || editor.isNodeLocked(selected)) return;
		editor.moveNode(selected.id, selected.transform.x, num);
	}

	function updateW(value: string) {
		const num = parseFloat(value);
		if (!Number.isFinite(num) || !selected || editor.isNodeLocked(selected)) return;
		editor.updateNode(selected.id, (node) => {
			node.transform.width = Math.max(1, num);
		});
	}

	function updateH(value: string) {
		const num = parseFloat(value);
		if (!Number.isFinite(num) || !selected || editor.isNodeLocked(selected)) return;
		editor.updateNode(selected.id, (node) => {
			node.transform.height = Math.max(1, num);
		});
	}

	function setCustomResolution(width: number, height: number) {
		const safeWidth = Math.min(7680, Math.max(320, Math.round(width) || 854));
		const safeHeight = Math.min(4320, Math.max(240, Math.round(height) || 480));
		editor.setResolution({
			name: `Custom (${safeWidth}x${safeHeight})`,
			width: safeWidth,
			height: safeHeight,
		});
	}

	function setGuiScale(scale: GuiScale) {
		editor.setGuiScale(scale);
	}

	// Overflow menu entries mirroring the toolbar actions that are hidden
	// below the 2xl breakpoint, so they stay reachable on narrower windows.
	const overflowAlignItems = $derived([
		{ label: 'Align left', shortcut: '', disabled: !hasSelection, run: () => editor.alignSelection('left') },
		{ label: 'Align horizontal center', shortcut: '', disabled: !hasSelection, run: () => editor.alignSelection('center') },
		{ label: 'Align right', shortcut: '', disabled: !hasSelection, run: () => editor.alignSelection('right') },
		{ label: 'Align top', shortcut: '', disabled: !hasSelection, run: () => editor.alignSelection(undefined, 'top') },
		{ label: 'Align vertical center', shortcut: '', disabled: !hasSelection, run: () => editor.alignSelection(undefined, 'middle') },
		{ label: 'Align bottom', shortcut: '', disabled: !hasSelection, run: () => editor.alignSelection(undefined, 'bottom') },
		{ label: 'Distribute horizontally', shortcut: '', disabled: selectedCount < 3, run: () => editor.distributeSelection('horizontal') },
		{ label: 'Distribute vertically', shortcut: '', disabled: selectedCount < 3, run: () => editor.distributeSelection('vertical') },
	]);
	const overflowLayerItems = $derived([
		{ label: 'Group layers', shortcut: 'Ctrl+G', disabled: !hasSelection, run: () => editor.groupSelected() },
		{ label: 'Ungroup layers', shortcut: 'Ctrl+Shift+G', disabled: !canUngroup, run: () => editor.ungroupSelected() },
		{ label: isAllLocked ? 'Unlock layers' : 'Lock layers', shortcut: 'Ctrl+L', disabled: !hasSelection, run: () => editor.toggleSelectionLock() },
		{ label: isAllVisible ? 'Hide layers' : 'Show layers', shortcut: '', disabled: !hasSelection, run: () => editor.toggleSelectionVisibility() },
		{ label: 'Bring to front', shortcut: 'Ctrl+Shift+]', disabled: !hasSelection, run: () => editor.orderSelection('front') },
		{ label: 'Bring forward', shortcut: 'Ctrl+]', disabled: !hasSelection, run: () => editor.orderSelection('forward') },
		{ label: 'Send backward', shortcut: 'Ctrl+[', disabled: !hasSelection, run: () => editor.orderSelection('backward') },
		{ label: 'Send to back', shortcut: 'Ctrl+Shift+[', disabled: !hasSelection, run: () => editor.orderSelection('back') },
	]);

	function zoomIn() {
		window.dispatchEvent(new CustomEvent('gl-ui:zoom-in'));
	}

	function zoomOut() {
		window.dispatchEvent(new CustomEvent('gl-ui:zoom-out'));
	}

	function fitView() {
		window.dispatchEvent(new CustomEvent('gl-ui:fit-view'));
	}
</script>

<div
	class="relative z-20 flex h-9 shrink-0 select-none items-stretch border-b border-ps-border bg-ps-options text-ps-text"
>
	<!-- Contextual tool options -->
	<div
		class="flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto px-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
	>
		<div class="flex h-6 shrink-0 items-center gap-1.5 px-1">
			<activeTool.icon class="size-3.5" />
			<span class="whitespace-nowrap text-[11px] font-medium">{activeTool.label}</span>
			<span class="hidden text-[10px] text-ps-muted sm:inline">{activeTool.key}</span>
		</div>

		<div class="ps-divider"></div>

		{#if editor.activeTool === 'hand'}
			<div class="flex shrink-0 items-center gap-0.5">
				<Button variant="ghost" size="icon-xs" class={iconClass} onclick={zoomOut} title="Zoom out (Ctrl+-)" aria-label="Zoom out">
					<ZoomOut class="size-3.5" />
				</Button>
				<Button
					variant="ghost"
					size="xs"
					class="h-6 w-12 rounded-md font-mono text-[11px] tabular-nums text-ps-text hover:bg-ps-hover"
					onclick={() => window.dispatchEvent(new CustomEvent('gl-ui:zoom-reset'))}
					title="Reset zoom to 100%"
				>
					{Math.round(editor.zoom * 100)}%
				</Button>
				<Button variant="ghost" size="icon-xs" class={iconClass} onclick={zoomIn} title="Zoom in (Ctrl+=)" aria-label="Zoom in">
					<ZoomIn class="size-3.5" />
				</Button>
				<Button variant="ghost" size="icon-xs" class={iconClass} onclick={fitView} title="Fit on screen">
					<Maximize2 class="size-3.5" />
				</Button>
			</div>
			<div class="ps-divider"></div>
		{:else if selected}
			{#if selectedCount > 1}
				<div class="flex shrink-0 items-center gap-1.5 px-1 text-[11px]">
					<span class="font-medium">{selectedCount}</span>
					<span class="text-ps-muted">layers selected</span>
					{#if selectionBounds}
						<span class="font-mono text-[10px] text-ps-muted">
							{Math.round(selectionBounds.width)} × {Math.round(selectionBounds.height)}
						</span>
					{/if}
				</div>
			{:else}
				<div class="flex shrink-0 items-center gap-0.5 text-[10px] text-ps-muted">
					<label class="flex items-center gap-0.5">
						<span>X</span>
						<Input
							type="number"
							value={Math.round(selected.transform.x)}
							disabled={editor.isNodeLocked(selected)}
							onchange={(event) => updateX(event.currentTarget.value)}
							class="h-6 w-12 rounded-md border-ps-border bg-ps-field px-1 text-right font-mono text-[11px] text-ps-text focus-visible:border-ps-accent focus-visible:ring-1 focus-visible:ring-ps-accent/50 disabled:opacity-50"
							aria-label="X position"
						/>
					</label>
					<label class="flex items-center gap-0.5">
						<span>Y</span>
						<Input
							type="number"
							value={Math.round(selected.transform.y)}
							disabled={editor.isNodeLocked(selected)}
							onchange={(event) => updateY(event.currentTarget.value)}
							class="h-6 w-12 rounded-md border-ps-border bg-ps-field px-1 text-right font-mono text-[11px] text-ps-text focus-visible:border-ps-accent focus-visible:ring-1 focus-visible:ring-ps-accent/50 disabled:opacity-50"
							aria-label="Y position"
						/>
					</label>
					<label class="flex items-center gap-0.5">
						<span>W</span>
						<Input
							type="number"
							value={Math.round(selected.transform.width)}
							disabled={editor.isNodeLocked(selected)}
							onchange={(event) => updateW(event.currentTarget.value)}
							class="h-6 w-12 rounded-md border-ps-border bg-ps-field px-1 text-right font-mono text-[11px] text-ps-text focus-visible:border-ps-accent focus-visible:ring-1 focus-visible:ring-ps-accent/50 disabled:opacity-50"
							aria-label="Width"
						/>
					</label>
					<label class="flex items-center gap-0.5">
						<span>H</span>
						<Input
							type="number"
							value={Math.round(selected.transform.height)}
							disabled={editor.isNodeLocked(selected)}
							onchange={(event) => updateH(event.currentTarget.value)}
							class="h-6 w-12 rounded-md border-ps-border bg-ps-field px-1 text-right font-mono text-[11px] text-ps-text focus-visible:border-ps-accent focus-visible:ring-1 focus-visible:ring-ps-accent/50 disabled:opacity-50"
							aria-label="Height"
						/>
					</label>
				</div>
			{/if}

			<div class="ps-divider hidden 2xl:block"></div>

			<div class="hidden shrink-0 items-center gap-0.5 2xl:flex">
				<Button variant="ghost" size="icon-xs" class={iconClass} disabled={!hasSelection} onclick={() => editor.alignSelection('left')} title="Align left" aria-label="Align left">
					<AlignStartVertical class="size-3.5" />
				</Button>
				<Button variant="ghost" size="icon-xs" class={iconClass} disabled={!hasSelection} onclick={() => editor.alignSelection('center')} title="Align horizontal center" aria-label="Align horizontal center">
					<AlignCenterVertical class="size-3.5" />
				</Button>
				<Button variant="ghost" size="icon-xs" class={iconClass} disabled={!hasSelection} onclick={() => editor.alignSelection('right')} title="Align right" aria-label="Align right">
					<AlignEndVertical class="size-3.5" />
				</Button>
				<span class="mx-0.5 h-3.5 w-px bg-ps-border"></span>
				<Button variant="ghost" size="icon-xs" class={iconClass} disabled={!hasSelection} onclick={() => editor.alignSelection(undefined, 'top')} title="Align top" aria-label="Align top">
					<AlignStartHorizontal class="size-3.5" />
				</Button>
				<Button variant="ghost" size="icon-xs" class={iconClass} disabled={!hasSelection} onclick={() => editor.alignSelection(undefined, 'middle')} title="Align vertical center" aria-label="Align vertical center">
					<AlignCenterHorizontal class="size-3.5" />
				</Button>
				<Button variant="ghost" size="icon-xs" class={iconClass} disabled={!hasSelection} onclick={() => editor.alignSelection(undefined, 'bottom')} title="Align bottom" aria-label="Align bottom">
					<AlignEndHorizontal class="size-3.5" />
				</Button>
				<span class="mx-0.5 hidden h-3.5 w-px bg-ps-border xl:block"></span>
				<Button variant="ghost" size="icon-xs" class={iconButton(false, 'hidden xl:inline-flex')} disabled={selectedCount < 3} onclick={() => editor.distributeSelection('horizontal')} title="Distribute horizontally" aria-label="Distribute horizontally">
					<AlignHorizontalDistributeCenter class="size-3.5" />
				</Button>
				<Button variant="ghost" size="icon-xs" class={iconButton(false, 'hidden xl:inline-flex')} disabled={selectedCount < 3} onclick={() => editor.distributeSelection('vertical')} title="Distribute vertically" aria-label="Distribute vertically">
					<AlignVerticalDistributeCenter class="size-3.5" />
				</Button>
			</div>
		{:else}
			<span class="shrink-0 whitespace-nowrap px-1.5 text-[11px] italic text-ps-muted">
				{hint}
			</span>
		{/if}

		<div class="ps-divider hidden 2xl:block"></div>

		<div class="hidden shrink-0 items-center gap-0.5 2xl:flex">
			<Button variant="ghost" size="icon-xs" class={iconClass} disabled={!hasSelection} onclick={() => editor.groupSelected()} title="Group (Ctrl+G)" aria-label="Group layers">
				<Group class="size-3.5" />
			</Button>
			<Button variant="ghost" size="icon-xs" class={iconClass} disabled={!canUngroup} onclick={() => editor.ungroupSelected()} title="Ungroup (Ctrl+Shift+G)" aria-label="Ungroup layers">
				<Ungroup class="size-3.5" />
			</Button>
			<Button variant="ghost" size="icon-xs" class={iconClass} disabled={!hasSelection} onclick={() => editor.toggleSelectionLock()} title={isAllLocked ? 'Unlock (Ctrl+L)' : 'Lock (Ctrl+L)'} aria-label={isAllLocked ? 'Unlock layers' : 'Lock layers'}>
				{#if isAllLocked}
					<Lock class="size-3.5 text-ps-accent" />
				{:else}
					<Unlock class="size-3.5" />
				{/if}
			</Button>
			<Button variant="ghost" size="icon-xs" class={iconClass} disabled={!hasSelection} onclick={() => editor.toggleSelectionVisibility()} title={isAllVisible ? 'Hide layers' : 'Show layers'} aria-label={isAllVisible ? 'Hide layers' : 'Show layers'}>
				{#if isAllVisible}
					<Eye class="size-3.5" />
				{:else}
					<EyeOff class="size-3.5" />
				{/if}
			</Button>
			<span class="mx-0.5 hidden h-3.5 w-px bg-ps-border xl:block"></span>
			<Button variant="ghost" size="icon-xs" class={iconButton(false, 'hidden xl:inline-flex')} disabled={!hasSelection} onclick={() => editor.orderSelection('front')} title="Bring to front (Ctrl+Shift+])" aria-label="Bring to front">
				<BringToFront class="size-3.5" />
			</Button>
			<Button variant="ghost" size="icon-xs" class={iconButton(false, 'hidden xl:inline-flex')} disabled={!hasSelection} onclick={() => editor.orderSelection('forward')} title="Bring forward (Ctrl+])" aria-label="Bring forward">
				<ArrowUp class="size-3.5" />
			</Button>
			<Button variant="ghost" size="icon-xs" class={iconButton(false, 'hidden xl:inline-flex')} disabled={!hasSelection} onclick={() => editor.orderSelection('backward')} title="Send backward (Ctrl+[)" aria-label="Send backward">
				<ArrowDown class="size-3.5" />
			</Button>
			<Button variant="ghost" size="icon-xs" class={iconButton(false, 'hidden xl:inline-flex')} disabled={!hasSelection} onclick={() => editor.orderSelection('back')} title="Send to back (Ctrl+Shift+[)" aria-label="Send to back">
				<SendToBack class="size-3.5" />
			</Button>
		</div>

		<!-- Overflow: same actions as the groups above, for narrower windows -->
		<DropdownMenu.Root>
			<DropdownMenu.Trigger>
				{#snippet child({ props })}
					<Button
						{...props}
						variant="ghost"
						size="icon-xs"
						class={iconButton(false, '2xl:hidden')}
						title="More actions"
						aria-label="More actions"
					>
						<MoreHorizontal class="size-3.5" />
					</Button>
				{/snippet}
			</DropdownMenu.Trigger>
			<DropdownMenu.Content
				align="start"
				sideOffset={4}
				class="ps-menu-surface !w-auto outline-none ring-0"
			>
				<DropdownMenu.Label class="px-2 pb-0.5 pt-1 text-[9px] font-medium uppercase tracking-wider text-ps-muted">
					Align &amp; distribute
				</DropdownMenu.Label>
				{#each overflowAlignItems as item (item.label)}
					<DropdownMenu.Item
						disabled={item.disabled}
						class="ps-menu-item text-[11px]"
						onSelect={() => item.run()}
					>
						<span class="truncate">{item.label}</span>
					</DropdownMenu.Item>
				{/each}
				<DropdownMenu.Separator class="bg-ps-border" />
				<DropdownMenu.Label class="px-2 pb-0.5 pt-1 text-[9px] font-medium uppercase tracking-wider text-ps-muted">
					Layers
				</DropdownMenu.Label>
				{#each overflowLayerItems as item (item.label)}
					<DropdownMenu.Item
						disabled={item.disabled}
						class="ps-menu-item text-[11px]"
						onSelect={() => item.run()}
					>
						<span class="truncate">{item.label}</span>
						{#if item.shortcut}
							<DropdownMenu.Shortcut class="ps-menu-shortcut text-[10px]">{item.shortcut}</DropdownMenu.Shortcut>
						{/if}
					</DropdownMenu.Item>
				{/each}
			</DropdownMenu.Content>
		</DropdownMenu.Root>

		<div class="ps-divider hidden xl:block"></div>

		<div class="hidden shrink-0 items-center gap-0.5 xl:flex">
			<Button variant="ghost" size="icon-xs" class={iconButton(editor.showGrid)} onclick={() => (editor.showGrid = !editor.showGrid)} title="Toggle grid" aria-label="Toggle grid" aria-pressed={editor.showGrid}>
				<Grid class="size-3.5" />
			</Button>
			<Button variant="ghost" size="icon-xs" class={iconButton(editor.showRulers)} onclick={() => (editor.showRulers = !editor.showRulers)} title="Toggle rulers (Shift+R)" aria-label="Toggle rulers" aria-pressed={editor.showRulers}>
				<Ruler class="size-3.5" />
			</Button>
			<Button variant="ghost" size="icon-xs" class={iconButton(editor.snapToGrid)} onclick={() => (editor.snapToGrid = !editor.snapToGrid)} title="Snap to grid" aria-label="Snap to grid" aria-pressed={editor.snapToGrid}>
				<Magnet class="size-3.5" />
			</Button>
			<Button variant="ghost" size="icon-xs" class={iconButton(editor.smartGuides)} onclick={() => (editor.smartGuides = !editor.smartGuides)} title="Smart guides" aria-label="Smart guides" aria-pressed={editor.smartGuides}>
				<Scan class="size-3.5" />
			</Button>
		</div>

		<div class="ps-divider hidden xl:block"></div>

		<div class="hidden shrink-0 items-center gap-0.5 xl:flex">
			<Button variant="ghost" size="icon-xs" class={iconButton(editor.showLeftSidebar)} onclick={() => (editor.showLeftSidebar = !editor.showLeftSidebar)} title="Toggle Layers panel" aria-label="Toggle Layers panel" aria-pressed={editor.showLeftSidebar}>
				<Layers class="size-3.5" />
			</Button>
			<Button variant="ghost" size="icon-xs" class={iconButton(editor.showRightSidebar)} onclick={() => (editor.showRightSidebar = !editor.showRightSidebar)} title="Toggle Properties panel" aria-label="Toggle Properties panel" aria-pressed={editor.showRightSidebar}>
				<Sliders class="size-3.5" />
			</Button>
		</div>
	</div>

	<!-- Document setup and primary actions -->
	<div class="flex shrink-0 items-center gap-1 border-l border-ps-border px-1.5">
		<div class="hidden items-center lg:flex" title="Screen resolution">
			<div class="flex items-center gap-0.5">
				<Input type="number" min="320" max="7680" value={editor.resolution.width} onchange={(e) => setCustomResolution(parseInt(e.currentTarget.value), editor.resolution.height)} class="h-6 w-14 px-1 text-[10px]" aria-label="Custom screen width" />
				<span class="text-[10px] text-ps-muted">×</span>
				<Input type="number" min="240" max="4320" value={editor.resolution.height} onchange={(e) => setCustomResolution(editor.resolution.width, parseInt(e.currentTarget.value))} class="h-6 w-14 px-1 text-[10px]" aria-label="Custom screen height" />
			</div>
		</div>

		<div
			class="flex h-6 items-center gap-0.5 rounded-md border border-ps-border bg-ps-field p-0.5"
			title="Minecraft GUI scale"
		>
			{#each [1, 2, 3, 4] as scale (scale)}
				<Button
					variant="ghost"
					size="xs"
					onclick={() => setGuiScale(scale as GuiScale)}
					aria-pressed={editor.guiScale === scale}
					title={`GUI scale ${scale}x`}
					class="h-[18px] min-w-[20px] rounded-sm px-1 text-[10px] font-medium {editor.guiScale ===
					scale
						? 'bg-ps-active text-ps-text'
						: 'text-ps-muted hover:bg-ps-hover hover:text-ps-text'}"
				>
					{scale}x
				</Button>
			{/each}
			<Button
				variant="ghost"
				size="xs"
				onclick={() => setGuiScale('auto')}
				aria-pressed={editor.guiScale === 'auto'}
				title="Automatic GUI scale"
				class="h-[18px] min-w-[24px] rounded-sm px-1 text-[10px] font-medium {editor.guiScale ===
				'auto'
					? 'bg-ps-active text-ps-text'
					: 'text-ps-muted hover:bg-ps-hover hover:text-ps-text'}"
			>
				Auto
			</Button>
		</div>

		<div class="ps-divider"></div>

		<Button variant="ghost" size="icon-xs" class={iconClass} onclick={() => editor.undo()} disabled={!editor.canUndo} title="Undo (Ctrl+Z)" aria-label="Undo">
			<Undo2 class="size-3.5" />
		</Button>
		<Button variant="ghost" size="icon-xs" class={iconClass} onclick={() => editor.redo()} disabled={!editor.canRedo} title="Redo (Ctrl+Shift+Z)" aria-label="Redo">
			<Redo2 class="size-3.5" />
		</Button>

		<Button variant="ghost" size="icon-xs" class={iconButton(false, 'hidden sm:inline-flex')} onclick={onCommandPalette} title="Search commands & components (Ctrl+K)" aria-label="Search commands and components">
			<Search class="size-3.5" />
		</Button>

		<Button
			variant="ghost"
			size="xs"
			onclick={onPreview}
			class="h-6 gap-1 rounded-md px-1.5 text-[11px] text-ps-text hover:bg-ps-hover"
			title="Preview (Ctrl+Shift+P)"
		>
			<Eye class="size-3.5" />
			<span class="hidden xl:inline">Preview</span>
		</Button>

		<Button
			variant="ghost"
			size="sm"
			onclick={onSave}
			class="h-6 gap-1 rounded-md px-1.5 text-[11px] hover:bg-ps-hover {saveFailed
				? 'text-destructive'
				: 'text-ps-text'}"
			title={saveFailed ? 'Session could not be saved' : 'Save session (Ctrl+S)'}
		>
			{#if saveFailed}
				<TriangleAlert class="size-3.5" />
				<span class="hidden xl:inline">Failed</span>
			{:else if saveFeedback}
				<Check class="size-3.5" />
				<span class="hidden xl:inline">Saved</span>
			{:else}
				<Save class="size-3.5" />
				<span class="hidden xl:inline">Save</span>
			{/if}
		</Button>

		<Button
			size="sm"
			onclick={onExport}
			class="h-6 gap-1 rounded-md px-2 text-[11px] font-medium"
			title="Export code, JSON or PNG (Ctrl+E)"
		>
			<Code2 class="size-3.5" />
			<span class="hidden lg:inline">Export</span>
		</Button>
	</div>
</div>
