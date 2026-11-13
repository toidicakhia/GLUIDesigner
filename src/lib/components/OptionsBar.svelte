<script lang="ts">
	import type { Component } from 'svelte';
	import { editor } from '$lib/stores/editor.svelte';
	import { RESOLUTION_PRESETS, type EditorTool, type GuiScale } from '$lib/types/schema';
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
		ChevronDown,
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
		Monitor,
		MousePointer2,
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
	} from '@lucide/svelte';

	interface Props {
		onCommandPalette: () => void;
		onExport: () => void;
		onSave: () => void;
		saveFeedback: boolean;
		saveFailed: boolean;
	}

	let { onCommandPalette, onExport, onSave, saveFeedback, saveFailed }: Props = $props();

	const tools: { id: EditorTool; label: string; key: string; icon: Component<{ class?: string }> }[] =
		[
			{ id: 'select', label: 'Move', key: 'V', icon: MousePointer2 },
			{ id: 'hand', label: 'Hand', key: 'H', icon: Hand },
			{ id: 'frame', label: 'Frame', key: 'F', icon: Frame },
			{ id: 'rect', label: 'Rectangle', key: 'R', icon: Square },
			{ id: 'text', label: 'Type', key: 'T', icon: Type },
		];

	const activeTool = $derived(tools.find((tool) => tool.id === editor.activeTool) ?? tools[0]);
	const selected = $derived(editor.selectedNode);
	const selectedCount = $derived(editor.selectedIds.length);
	const hasSelection = $derived(selectedCount > 0);
	const canUngroup = $derived(editor.selectedNodes.some((node) => node.group === true));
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

	function updateX(value: string) {
		const num = parseFloat(value);
		if (!Number.isFinite(num) || !selected) return;
		editor.moveNode(selected.id, num, selected.transform.y);
	}

	function updateY(value: string) {
		const num = parseFloat(value);
		if (!Number.isFinite(num) || !selected) return;
		editor.moveNode(selected.id, selected.transform.x, num);
	}

	function updateW(value: string) {
		const num = parseFloat(value);
		if (!Number.isFinite(num) || !selected) return;
		editor.updateNode(selected.id, (node) => {
			node.transform.width = Math.max(1, num);
		});
	}

	function updateH(value: string) {
		const num = parseFloat(value);
		if (!Number.isFinite(num) || !selected) return;
		editor.updateNode(selected.id, (node) => {
			node.transform.height = Math.max(1, num);
		});
	}

	function setResolution(event: Event) {
		const target = event.currentTarget as HTMLSelectElement;
		const found = RESOLUTION_PRESETS.find((preset) => preset.name === target.value);
		if (found) editor.setResolution(found);
	}

	function setGuiScale(scale: GuiScale) {
		editor.setGuiScale(scale);
	}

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
				<button
					type="button"
					class="ps-icon-button"
					onclick={zoomOut}
					title="Zoom out (Ctrl+-)"
					aria-label="Zoom out"
				>
					<ZoomOut class="size-3.5" />
				</button>
				<button
					type="button"
					class="ps-field w-12 text-center"
					onclick={() => window.dispatchEvent(new CustomEvent('gl-ui:zoom-reset'))}
					title="Reset zoom to 100%"
				>
					{Math.round(editor.zoom * 100)}%
				</button>
				<button
					type="button"
					class="ps-icon-button"
					onclick={zoomIn}
					title="Zoom in (Ctrl+=)"
					aria-label="Zoom in"
				>
					<ZoomIn class="size-3.5" />
				</button>
				<button type="button" class="ps-icon-button" onclick={fitView} title="Fit on screen">
					<Maximize2 class="size-3.5" />
				</button>
			</div>
			<div class="ps-divider"></div>
		{:else if selected}
			{#if selectedCount > 1}
				<div class="flex shrink-0 items-center gap-1.5 px-1 text-[11px]">
					<span class="font-medium">{selectedCount}</span>
					<span class="text-ps-muted">layers selected</span>
				</div>
			{:else}
				<div class="flex shrink-0 items-center gap-1 text-[10px] text-ps-muted">
					<label class="flex items-center gap-1">
						<span>X</span>
						<input
							type="number"
							value={Math.round(selected.transform.x)}
							onchange={(event) => updateX(event.currentTarget.value)}
							class="ps-field w-14 text-right"
							aria-label="X position"
						/>
					</label>
					<label class="flex items-center gap-1">
						<span>Y</span>
						<input
							type="number"
							value={Math.round(selected.transform.y)}
							onchange={(event) => updateY(event.currentTarget.value)}
							class="ps-field w-14 text-right"
							aria-label="Y position"
						/>
					</label>
					<label class="flex items-center gap-1">
						<span>W</span>
						<input
							type="number"
							value={Math.round(selected.transform.width)}
							onchange={(event) => updateW(event.currentTarget.value)}
							class="ps-field w-14 text-right"
							aria-label="Width"
						/>
					</label>
					<label class="flex items-center gap-1">
						<span>H</span>
						<input
							type="number"
							value={Math.round(selected.transform.height)}
							onchange={(event) => updateH(event.currentTarget.value)}
							class="ps-field w-14 text-right"
							aria-label="Height"
						/>
					</label>
				</div>
			{/if}

			<div class="ps-divider hidden 2xl:block"></div>

			<div class="hidden shrink-0 items-center gap-0.5 2xl:flex">
				<button
					type="button"
					class="ps-icon-button"
					disabled={!hasSelection}
					onclick={() => editor.alignSelection('left')}
					title="Align left"
					aria-label="Align left"
				>
					<AlignStartVertical class="size-3.5" />
				</button>
				<button
					type="button"
					class="ps-icon-button"
					disabled={!hasSelection}
					onclick={() => editor.alignSelection('center')}
					title="Align horizontal center"
					aria-label="Align horizontal center"
				>
					<AlignCenterVertical class="size-3.5" />
				</button>
				<button
					type="button"
					class="ps-icon-button"
					disabled={!hasSelection}
					onclick={() => editor.alignSelection('right')}
					title="Align right"
					aria-label="Align right"
				>
					<AlignEndVertical class="size-3.5" />
				</button>
				<span class="mx-0.5 h-3.5 w-px bg-ps-border"></span>
				<button
					type="button"
					class="ps-icon-button"
					disabled={!hasSelection}
					onclick={() => editor.alignSelection(undefined, 'top')}
					title="Align top"
					aria-label="Align top"
				>
					<AlignStartHorizontal class="size-3.5" />
				</button>
				<button
					type="button"
					class="ps-icon-button"
					disabled={!hasSelection}
					onclick={() => editor.alignSelection(undefined, 'middle')}
					title="Align vertical center"
					aria-label="Align vertical center"
				>
					<AlignCenterHorizontal class="size-3.5" />
				</button>
				<button
					type="button"
					class="ps-icon-button"
					disabled={!hasSelection}
					onclick={() => editor.alignSelection(undefined, 'bottom')}
					title="Align bottom"
					aria-label="Align bottom"
				>
					<AlignEndHorizontal class="size-3.5" />
				</button>
				<span class="mx-0.5 hidden h-3.5 w-px bg-ps-border xl:block"></span>
				<button
					type="button"
					class="ps-icon-button hidden xl:inline-flex"
					disabled={selectedCount < 3}
					onclick={() => editor.distributeSelection('horizontal')}
					title="Distribute horizontally"
					aria-label="Distribute horizontally"
				>
					<AlignHorizontalDistributeCenter class="size-3.5" />
				</button>
				<button
					type="button"
					class="ps-icon-button hidden xl:inline-flex"
					disabled={selectedCount < 3}
					onclick={() => editor.distributeSelection('vertical')}
					title="Distribute vertically"
					aria-label="Distribute vertically"
				>
					<AlignVerticalDistributeCenter class="size-3.5" />
				</button>
			</div>
		{:else}
			<span class="shrink-0 whitespace-nowrap px-1.5 text-[11px] italic text-ps-muted">
				{hint}
			</span>
		{/if}

		<div class="ps-divider hidden 2xl:block"></div>

		<div class="hidden shrink-0 items-center gap-0.5 2xl:flex">
			<button
				type="button"
				class="ps-icon-button"
				disabled={!hasSelection}
				onclick={() => editor.groupSelected()}
				title="Group (Ctrl+G)"
				aria-label="Group layers"
			>
				<Group class="size-3.5" />
			</button>
			<button
				type="button"
				class="ps-icon-button"
				disabled={!canUngroup}
				onclick={() => editor.ungroupSelected()}
				title="Ungroup (Ctrl+Shift+G)"
				aria-label="Ungroup layers"
			>
				<Ungroup class="size-3.5" />
			</button>
			<button
				type="button"
				class="ps-icon-button"
				disabled={!hasSelection}
				onclick={() => editor.toggleSelectionLock()}
				title={isAllLocked ? 'Unlock (Ctrl+L)' : 'Lock (Ctrl+L)'}
				aria-label={isAllLocked ? 'Unlock layers' : 'Lock layers'}
			>
				{#if isAllLocked}
					<Lock class="size-3.5 text-ps-accent" />
				{:else}
					<Unlock class="size-3.5" />
				{/if}
			</button>
			<button
				type="button"
				class="ps-icon-button"
				disabled={!hasSelection}
				onclick={() => editor.toggleSelectionVisibility()}
				title={isAllVisible ? 'Hide layers' : 'Show layers'}
				aria-label={isAllVisible ? 'Hide layers' : 'Show layers'}
			>
				{#if isAllVisible}
					<Eye class="size-3.5" />
				{:else}
					<EyeOff class="size-3.5" />
				{/if}
			</button>
			<span class="mx-0.5 hidden h-3.5 w-px bg-ps-border xl:block"></span>
			<button
				type="button"
				class="ps-icon-button hidden xl:inline-flex"
				disabled={!hasSelection}
				onclick={() => editor.orderSelection('front')}
				title="Bring to front (Ctrl+Shift+])"
				aria-label="Bring to front"
			>
				<BringToFront class="size-3.5" />
			</button>
			<button
				type="button"
				class="ps-icon-button hidden xl:inline-flex"
				disabled={!hasSelection}
				onclick={() => editor.orderSelection('forward')}
				title="Bring forward (Ctrl+])"
				aria-label="Bring forward"
			>
				<ArrowUp class="size-3.5" />
			</button>
			<button
				type="button"
				class="ps-icon-button hidden xl:inline-flex"
				disabled={!hasSelection}
				onclick={() => editor.orderSelection('backward')}
				title="Send backward (Ctrl+[)"
				aria-label="Send backward"
			>
				<ArrowDown class="size-3.5" />
			</button>
			<button
				type="button"
				class="ps-icon-button hidden xl:inline-flex"
				disabled={!hasSelection}
				onclick={() => editor.orderSelection('back')}
				title="Send to back (Ctrl+Shift+[)"
				aria-label="Send to back"
			>
				<SendToBack class="size-3.5" />
			</button>
		</div>

		<div class="ps-divider hidden xl:block"></div>

		<div class="hidden shrink-0 items-center gap-0.5 xl:flex">
			<button
				type="button"
				class="ps-icon-button"
				data-active={editor.showGrid}
				onclick={() => (editor.showGrid = !editor.showGrid)}
				title="Toggle grid"
				aria-label="Toggle grid"
				aria-pressed={editor.showGrid}
			>
				<Grid class="size-3.5" />
			</button>
			<button
				type="button"
				class="ps-icon-button"
				data-active={editor.showRulers}
				onclick={() => (editor.showRulers = !editor.showRulers)}
				title="Toggle rulers (Shift+R)"
				aria-label="Toggle rulers"
				aria-pressed={editor.showRulers}
			>
				<Ruler class="size-3.5" />
			</button>
			<button
				type="button"
				class="ps-icon-button"
				data-active={editor.snapToGrid}
				onclick={() => (editor.snapToGrid = !editor.snapToGrid)}
				title="Snap to grid"
				aria-label="Snap to grid"
				aria-pressed={editor.snapToGrid}
			>
				<Magnet class="size-3.5" />
			</button>
			<button
				type="button"
				class="ps-icon-button"
				data-active={editor.smartGuides}
				onclick={() => (editor.smartGuides = !editor.smartGuides)}
				title="Smart guides"
				aria-label="Smart guides"
				aria-pressed={editor.smartGuides}
			>
				<Scan class="size-3.5" />
			</button>
		</div>

		<div class="ps-divider hidden xl:block"></div>

		<div class="hidden shrink-0 items-center gap-0.5 xl:flex">
			<button
				type="button"
				class="ps-icon-button"
				data-active={editor.showLeftSidebar}
				onclick={() => (editor.showLeftSidebar = !editor.showLeftSidebar)}
				title="Toggle Layers panel"
				aria-label="Toggle Layers panel"
				aria-pressed={editor.showLeftSidebar}
			>
				<Layers class="size-3.5" />
			</button>
			<button
				type="button"
				class="ps-icon-button"
				data-active={editor.showRightSidebar}
				onclick={() => (editor.showRightSidebar = !editor.showRightSidebar)}
				title="Toggle Properties panel"
				aria-label="Toggle Properties panel"
				aria-pressed={editor.showRightSidebar}
			>
				<Sliders class="size-3.5" />
			</button>
		</div>
	</div>

	<!-- Document setup and primary actions -->
	<div class="flex shrink-0 items-center gap-1 border-l border-ps-border px-1.5">
		<label class="relative hidden items-center lg:flex" title="Screen resolution">
			<Monitor class="pointer-events-none absolute left-1.5 size-3 text-ps-muted" />
			<select
				value={editor.resolution.name}
				onchange={setResolution}
				class="h-6 max-w-[190px] appearance-none rounded-[2px] border border-ps-border bg-ps-field pl-6 pr-5 text-[10px] text-ps-text outline-none transition-colors hover:bg-ps-hover focus-visible:border-ps-accent focus-visible:ring-1 focus-visible:ring-ps-accent/50"
				aria-label="Screen resolution"
			>
				{#if !RESOLUTION_PRESETS.some((preset) => preset.name === editor.resolution.name)}
					<option value={editor.resolution.name}>{editor.resolution.name}</option>
				{/if}
				{#each RESOLUTION_PRESETS as preset (preset.name)}
					<option value={preset.name}>{preset.name}</option>
				{/each}
			</select>
			<ChevronDown class="pointer-events-none absolute right-1.5 size-3 text-ps-muted" />
		</label>

		<div
			class="flex h-6 items-center gap-px rounded-[2px] border border-ps-border bg-ps-field p-px"
			title="Minecraft GUI scale"
		>
			{#each [1, 2, 3, 4] as scale (scale)}
				<button
					type="button"
					onclick={() => setGuiScale(scale as GuiScale)}
					aria-pressed={editor.guiScale === scale}
					title={`GUI scale ${scale}x`}
					class="flex h-[18px] min-w-[20px] items-center justify-center rounded-[1px] px-1 text-[10px] font-medium transition-colors {editor.guiScale ===
					scale
						? 'bg-ps-active text-ps-text'
						: 'text-ps-muted hover:bg-ps-hover hover:text-ps-text'}"
				>
					{scale}x
				</button>
			{/each}
			<button
				type="button"
				onclick={() => setGuiScale('auto')}
				aria-pressed={editor.guiScale === 'auto'}
				title="Automatic GUI scale"
				class="flex h-[18px] min-w-[24px] items-center justify-center rounded-[1px] px-1 text-[10px] font-medium transition-colors {editor.guiScale ===
				'auto'
					? 'bg-ps-active text-ps-text'
					: 'text-ps-muted hover:bg-ps-hover hover:text-ps-text'}"
			>
				Auto
			</button>
		</div>

		<div class="ps-divider"></div>

		<button
			type="button"
			class="ps-icon-button"
			onclick={() => editor.undo()}
			disabled={!editor.canUndo}
			title="Undo (Ctrl+Z)"
			aria-label="Undo"
		>
			<Undo2 class="size-3.5" />
		</button>
		<button
			type="button"
			class="ps-icon-button"
			onclick={() => editor.redo()}
			disabled={!editor.canRedo}
			title="Redo (Ctrl+Shift+Z)"
			aria-label="Redo"
		>
			<Redo2 class="size-3.5" />
		</button>

		<button
			type="button"
			class="ps-icon-button hidden sm:inline-flex"
			onclick={onCommandPalette}
			title="Search commands & components (Ctrl+K)"
			aria-label="Search commands and components"
		>
			<Search class="size-3.5" />
		</button>

		<button
			type="button"
			onclick={onSave}
			class="flex h-6 items-center gap-1 rounded-[2px] px-1.5 text-[11px] transition-colors hover:bg-ps-hover {saveFailed
				? 'text-red-400'
				: saveFeedback
					? 'text-ps-text'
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
		</button>

		<button
			type="button"
			onclick={onExport}
			class="flex h-6 items-center gap-1 rounded-[2px] bg-ps-accent px-2 text-[11px] font-medium text-ps-accent-foreground transition-colors hover:bg-ps-accent/90 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ps-accent-foreground/60"
			title="Export code, JSON or PNG (Ctrl+E)"
		>
			<Code2 class="size-3.5" />
			<span class="hidden lg:inline">Export</span>
		</button>
	</div>
</div>
