<script lang="ts">
	import { onMount } from 'svelte';
	import { editor } from '$lib/stores/editor.svelte';
	import { theme } from '$lib/stores/theme.svelte';
	import { RESOLUTION_PRESETS, type GuiScale } from '$lib/types/schema';
	import { PRESET_TEMPLATES } from '$lib/templates/presets';
	import Button from '$lib/components/ui/button/button.svelte';
	import Badge from '$lib/components/ui/badge/badge.svelte';
	import Separator from '$lib/components/ui/separator/separator.svelte';
	import ConfirmDialog from '$lib/components/ConfirmDialog.svelte';
	import {
		Check,
		ChevronDown,
		Code2,
		Eraser,
		Keyboard,
		LayoutTemplate,
		Monitor,
		Moon,
		PanelsTopLeft,
		Redo2,
		Save,
		Sun,
		TriangleAlert,
		Undo2,
		Upload,
		Search,
	} from '@lucide/svelte';

	interface Props {
		onExportClick: () => void;
		onImportClick: () => void;
		onShortcutsClick: () => void;
		onCommandPalette?: () => void;
	}

	let { onExportClick, onImportClick, onShortcutsClick, onCommandPalette }: Props = $props();

	let presetId = $state('');
	let saveFeedback = $state(false);
	let saveFailed = $state(false);
	let clearOpen = $state(false);
	let activeMenu = $state<string | null>(null);
	let saveTimer: ReturnType<typeof setTimeout> | undefined;

	function saveSession() {
		if (saveTimer) clearTimeout(saveTimer);
		if (!editor.saveSession()) {
			saveFailed = true;
			saveFeedback = false;
			saveTimer = setTimeout(() => (saveFailed = false), 3200);
			return;
		}

		saveFailed = false;
		saveFeedback = true;
		saveTimer = setTimeout(() => (saveFeedback = false), 1600);
	}

	function isTypingTarget(target: EventTarget | null): boolean {
		const element = target as HTMLElement | null;
		return Boolean(element?.closest('input, textarea, select, [contenteditable="true"]'));
	}

	function closeMenu() {
		activeMenu = null;
	}

	onMount(() => {
		const handleShortcuts = (event: KeyboardEvent) => {
			const mod = event.ctrlKey || event.metaKey;
			if (mod && event.key.toLowerCase() === 's') {
				event.preventDefault();
				saveSession();
				return;
			}

			if (document.querySelector('[role="dialog"]') || isTypingTarget(event.target)) return;

			if (mod && event.key.toLowerCase() === 'o') {
				event.preventDefault();
				onImportClick();
			} else if ((mod && event.key === '/') || event.key === '?') {
				event.preventDefault();
				onShortcutsClick();
			}
		};

		const handleOutsideClick = (e: MouseEvent) => {
			const target = e.target as HTMLElement;
			if (!target.closest('.ps-menu-container')) {
				closeMenu();
			}
		};

		window.addEventListener('keydown', handleShortcuts);
		window.addEventListener('click', handleOutsideClick);
		return () => {
			window.removeEventListener('keydown', handleShortcuts);
			window.removeEventListener('click', handleOutsideClick);
			if (saveTimer) clearTimeout(saveTimer);
		};
	});

	function setResolution(e: Event) {
		const target = e.target as HTMLSelectElement;
		const found = RESOLUTION_PRESETS.find((preset) => preset.name === target.value);
		if (found) editor.setResolution(found);
	}

	function setGuiScale(scale: GuiScale) {
		editor.setGuiScale(scale);
	}

	function addTemplate(e: Event) {
		const target = e.target as HTMLSelectElement;
		const id = target.value;
		presetId = '';
		if (!id) return;
		editor.addTemplate(id);
	}
</script>

<header class="z-20 flex h-10 shrink-0 select-none items-center border-b border-border bg-background px-2 text-xs">
	<!-- Photoshop App Icon & Brand -->
	<div class="flex shrink-0 items-center gap-1.5 pr-2">
		<div class="flex size-6 items-center justify-center rounded-sm bg-blue-600 text-[11px] font-bold text-white shadow-xs">
			Ps
		</div>
		<span class="font-semibold tracking-tight text-foreground">GL UI</span>
	</div>

	<!-- Photoshop Classic Menu Bar: File, Edit, Image/Layer, Select, View, Window, Help -->
	<nav class="ps-menu-container relative flex items-center gap-0.5">
		<!-- File Menu -->
		<div class="relative">
			<button
				type="button"
				class="h-7 rounded px-2 text-[12px] transition-colors {activeMenu === 'file'
					? 'bg-accent text-accent-foreground'
					: 'text-foreground/90 hover:bg-muted/70 hover:text-foreground'}"
				onclick={() => (activeMenu = activeMenu === 'file' ? null : 'file')}
			>
				File
			</button>
			{#if activeMenu === 'file'}
				<div
					class="absolute left-0 top-full z-50 mt-1 min-w-[200px] rounded-md border border-border bg-popover p-1 shadow-md text-popover-foreground text-xs"
				>
					<button
						class="flex w-full items-center justify-between rounded px-2.5 py-1.5 hover:bg-accent hover:text-accent-foreground text-left"
						onclick={() => { closeMenu(); onImportClick(); }}
					>
						<span>Open / Import JSON...</span>
						<span class="text-[10px] text-muted-foreground">Ctrl+O</span>
					</button>
					<button
						class="flex w-full items-center justify-between rounded px-2.5 py-1.5 hover:bg-accent hover:text-accent-foreground text-left"
						onclick={() => { closeMenu(); saveSession(); }}
					>
						<span>Save Session</span>
						<span class="text-[10px] text-muted-foreground">Ctrl+S</span>
					</button>
					<button
						class="flex w-full items-center justify-between rounded px-2.5 py-1.5 hover:bg-accent hover:text-accent-foreground text-left"
						onclick={() => { closeMenu(); onExportClick(); }}
					>
						<span>Export Code & Assets...</span>
						<span class="text-[10px] text-muted-foreground">Ctrl+E</span>
					</button>
					<div class="my-1 h-px bg-border"></div>
					<button
						class="flex w-full items-center justify-between rounded px-2.5 py-1.5 hover:bg-accent hover:text-accent-foreground text-destructive text-left"
						onclick={() => { closeMenu(); clearOpen = true; }}
					>
						<span>New / Reset Canvas</span>
					</button>
				</div>
			{/if}
		</div>

		<!-- Edit Menu -->
		<div class="relative">
			<button
				type="button"
				class="h-7 rounded px-2 text-[12px] transition-colors {activeMenu === 'edit'
					? 'bg-accent text-accent-foreground'
					: 'text-foreground/90 hover:bg-muted/70 hover:text-foreground'}"
				onclick={() => (activeMenu = activeMenu === 'edit' ? null : 'edit')}
			>
				Edit
			</button>
			{#if activeMenu === 'edit'}
				<div
					class="absolute left-0 top-full z-50 mt-1 min-w-[200px] rounded-md border border-border bg-popover p-1 shadow-md text-popover-foreground text-xs"
				>
					<button
						class="flex w-full items-center justify-between rounded px-2.5 py-1.5 hover:bg-accent hover:text-accent-foreground text-left disabled:opacity-50"
						disabled={!editor.canUndo}
						onclick={() => { closeMenu(); editor.undo(); }}
					>
						<span>Undo</span>
						<span class="text-[10px] text-muted-foreground">Ctrl+Z</span>
					</button>
					<button
						class="flex w-full items-center justify-between rounded px-2.5 py-1.5 hover:bg-accent hover:text-accent-foreground text-left disabled:opacity-50"
						disabled={!editor.canRedo}
						onclick={() => { closeMenu(); editor.redo(); }}
					>
						<span>Redo</span>
						<span class="text-[10px] text-muted-foreground">Ctrl+Shift+Z</span>
					</button>
					<div class="my-1 h-px bg-border"></div>
					<button
						class="flex w-full items-center justify-between rounded px-2.5 py-1.5 hover:bg-accent hover:text-accent-foreground text-left disabled:opacity-50"
						disabled={editor.selectedIds.length === 0}
						onclick={() => { closeMenu(); editor.cutSelected(); }}
					>
						<span>Cut</span>
						<span class="text-[10px] text-muted-foreground">Ctrl+X</span>
					</button>
					<button
						class="flex w-full items-center justify-between rounded px-2.5 py-1.5 hover:bg-accent hover:text-accent-foreground text-left disabled:opacity-50"
						disabled={editor.selectedIds.length === 0}
						onclick={() => { closeMenu(); editor.copySelected(); }}
					>
						<span>Copy</span>
						<span class="text-[10px] text-muted-foreground">Ctrl+C</span>
					</button>
					<button
						class="flex w-full items-center justify-between rounded px-2.5 py-1.5 hover:bg-accent hover:text-accent-foreground text-left"
						onclick={() => { closeMenu(); editor.paste(); }}
					>
						<span>Paste</span>
						<span class="text-[10px] text-muted-foreground">Ctrl+V</span>
					</button>
					<div class="my-1 h-px bg-border"></div>
					<button
						class="flex w-full items-center justify-between rounded px-2.5 py-1.5 hover:bg-accent hover:text-accent-foreground text-left text-destructive disabled:opacity-50"
						disabled={editor.selectedIds.length === 0}
						onclick={() => { closeMenu(); editor.removeSelected(); }}
					>
						<span>Delete</span>
						<span class="text-[10px] text-muted-foreground">Del</span>
					</button>
				</div>
			{/if}
		</div>

		<!-- Layer Menu -->
		<div class="relative">
			<button
				type="button"
				class="h-7 rounded px-2 text-[12px] transition-colors {activeMenu === 'layer'
					? 'bg-accent text-accent-foreground'
					: 'text-foreground/90 hover:bg-muted/70 hover:text-foreground'}"
				onclick={() => (activeMenu = activeMenu === 'layer' ? null : 'layer')}
			>
				Layer
			</button>
			{#if activeMenu === 'layer'}
				<div
					class="absolute left-0 top-full z-50 mt-1 min-w-[210px] rounded-md border border-border bg-popover p-1 shadow-md text-popover-foreground text-xs"
				>
					<button
						class="flex w-full items-center justify-between rounded px-2.5 py-1.5 hover:bg-accent hover:text-accent-foreground text-left disabled:opacity-50"
						disabled={editor.selectedIds.length === 0}
						onclick={() => { closeMenu(); editor.groupSelected(); }}
					>
						<span>Group Layers</span>
						<span class="text-[10px] text-muted-foreground">Ctrl+G</span>
					</button>
					<button
						class="flex w-full items-center justify-between rounded px-2.5 py-1.5 hover:bg-accent hover:text-accent-foreground text-left disabled:opacity-50"
						disabled={!editor.selectedNodes.some((n) => n.group)}
						onclick={() => { closeMenu(); editor.ungroupSelected(); }}
					>
						<span>Ungroup Layers</span>
						<span class="text-[10px] text-muted-foreground">Ctrl+Shift+G</span>
					</button>
					<div class="my-1 h-px bg-border"></div>
					<button
						class="flex w-full items-center justify-between rounded px-2.5 py-1.5 hover:bg-accent hover:text-accent-foreground text-left disabled:opacity-50"
						disabled={editor.selectedIds.length === 0}
						onclick={() => { closeMenu(); editor.orderSelection('front'); }}
					>
						<span>Bring to Front</span>
						<span class="text-[10px] text-muted-foreground">Ctrl+Shift+]</span>
					</button>
					<button
						class="flex w-full items-center justify-between rounded px-2.5 py-1.5 hover:bg-accent hover:text-accent-foreground text-left disabled:opacity-50"
						disabled={editor.selectedIds.length === 0}
						onclick={() => { closeMenu(); editor.orderSelection('forward'); }}
					>
						<span>Bring Forward</span>
						<span class="text-[10px] text-muted-foreground">Ctrl+]</span>
					</button>
					<button
						class="flex w-full items-center justify-between rounded px-2.5 py-1.5 hover:bg-accent hover:text-accent-foreground text-left disabled:opacity-50"
						disabled={editor.selectedIds.length === 0}
						onclick={() => { closeMenu(); editor.orderSelection('backward'); }}
					>
						<span>Send Backward</span>
						<span class="text-[10px] text-muted-foreground">Ctrl+[</span>
					</button>
					<button
						class="flex w-full items-center justify-between rounded px-2.5 py-1.5 hover:bg-accent hover:text-accent-foreground text-left disabled:opacity-50"
						disabled={editor.selectedIds.length === 0}
						onclick={() => { closeMenu(); editor.orderSelection('back'); }}
					>
						<span>Send to Back</span>
						<span class="text-[10px] text-muted-foreground">Ctrl+Shift+[</span>
					</button>
					<div class="my-1 h-px bg-border"></div>
					<button
						class="flex w-full items-center justify-between rounded px-2.5 py-1.5 hover:bg-accent hover:text-accent-foreground text-left disabled:opacity-50"
						disabled={editor.selectedIds.length === 0}
						onclick={() => { closeMenu(); editor.toggleSelectionLock(); }}
					>
						<span>Lock / Unlock Layers</span>
						<span class="text-[10px] text-muted-foreground">Ctrl+L</span>
					</button>
					<button
						class="flex w-full items-center justify-between rounded px-2.5 py-1.5 hover:bg-accent hover:text-accent-foreground text-left disabled:opacity-50"
						disabled={editor.selectedIds.length === 0}
						onclick={() => { closeMenu(); editor.toggleSelectionVisibility(); }}
					>
						<span>Hide / Show Layers</span>
					</button>
				</div>
			{/if}
		</div>

		<!-- Select Menu -->
		<div class="relative">
			<button
				type="button"
				class="h-7 rounded px-2 text-[12px] transition-colors {activeMenu === 'select'
					? 'bg-accent text-accent-foreground'
					: 'text-foreground/90 hover:bg-muted/70 hover:text-foreground'}"
				onclick={() => (activeMenu = activeMenu === 'select' ? null : 'select')}
			>
				Select
			</button>
			{#if activeMenu === 'select'}
				<div
					class="absolute left-0 top-full z-50 mt-1 min-w-[190px] rounded-md border border-border bg-popover p-1 shadow-md text-popover-foreground text-xs"
				>
					<button
						class="flex w-full items-center justify-between rounded px-2.5 py-1.5 hover:bg-accent hover:text-accent-foreground text-left"
						onclick={() => { closeMenu(); editor.selectAll(); }}
					>
						<span>Select All</span>
						<span class="text-[10px] text-muted-foreground">Ctrl+A</span>
					</button>
					<button
						class="flex w-full items-center justify-between rounded px-2.5 py-1.5 hover:bg-accent hover:text-accent-foreground text-left disabled:opacity-50"
						disabled={editor.selectedIds.length === 0}
						onclick={() => { closeMenu(); editor.clearSelection(); }}
					>
						<span>Deselect</span>
						<span class="text-[10px] text-muted-foreground">Ctrl+D</span>
					</button>
				</div>
			{/if}
		</div>

		<!-- View Menu -->
		<div class="relative">
			<button
				type="button"
				class="h-7 rounded px-2 text-[12px] transition-colors {activeMenu === 'view'
					? 'bg-accent text-accent-foreground'
					: 'text-foreground/90 hover:bg-muted/70 hover:text-foreground'}"
				onclick={() => (activeMenu = activeMenu === 'view' ? null : 'view')}
			>
				View
			</button>
			{#if activeMenu === 'view'}
				<div
					class="absolute left-0 top-full z-50 mt-1 min-w-[210px] rounded-md border border-border bg-popover p-1 shadow-md text-popover-foreground text-xs"
				>
					<button
						class="flex w-full items-center justify-between rounded px-2.5 py-1.5 hover:bg-accent hover:text-accent-foreground text-left"
						onclick={() => { closeMenu(); editor.showRulers = !editor.showRulers; }}
					>
						<span>Rulers</span>
						<span class="text-[10px] text-muted-foreground">{editor.showRulers ? '✓' : ''} Shift+R</span>
					</button>
					<button
						class="flex w-full items-center justify-between rounded px-2.5 py-1.5 hover:bg-accent hover:text-accent-foreground text-left"
						onclick={() => { closeMenu(); editor.showGrid = !editor.showGrid; }}
					>
						<span>Grid</span>
						<span class="text-[10px] text-muted-foreground">{editor.showGrid ? '✓' : ''}</span>
					</button>
					<button
						class="flex w-full items-center justify-between rounded px-2.5 py-1.5 hover:bg-accent hover:text-accent-foreground text-left"
						onclick={() => { closeMenu(); editor.snapToGrid = !editor.snapToGrid; }}
					>
						<span>Snap to Grid</span>
						<span class="text-[10px] text-muted-foreground">{editor.snapToGrid ? '✓' : ''}</span>
					</button>
					<button
						class="flex w-full items-center justify-between rounded px-2.5 py-1.5 hover:bg-accent hover:text-accent-foreground text-left"
						onclick={() => { closeMenu(); editor.smartGuides = !editor.smartGuides; }}
					>
						<span>Smart Guides</span>
						<span class="text-[10px] text-muted-foreground">{editor.smartGuides ? '✓' : ''}</span>
					</button>
					<div class="my-1 h-px bg-border"></div>
					<button
						class="flex w-full items-center justify-between rounded px-2.5 py-1.5 hover:bg-accent hover:text-accent-foreground text-left"
						onclick={() => { closeMenu(); window.dispatchEvent(new CustomEvent('gl-ui:fit-view')); }}
					>
						<span>Fit on Screen</span>
						<span class="text-[10px] text-muted-foreground">Ctrl+0</span>
					</button>
				</div>
			{/if}
		</div>

		<!-- Window Menu -->
		<div class="relative">
			<button
				type="button"
				class="h-7 rounded px-2 text-[12px] transition-colors {activeMenu === 'window'
					? 'bg-accent text-accent-foreground'
					: 'text-foreground/90 hover:bg-muted/70 hover:text-foreground'}"
				onclick={() => (activeMenu = activeMenu === 'window' ? null : 'window')}
			>
				Window
			</button>
			{#if activeMenu === 'window'}
				<div
					class="absolute left-0 top-full z-50 mt-1 min-w-[190px] rounded-md border border-border bg-popover p-1 shadow-md text-popover-foreground text-xs"
				>
					<button
						class="flex w-full items-center justify-between rounded px-2.5 py-1.5 hover:bg-accent hover:text-accent-foreground text-left"
						onclick={() => { closeMenu(); editor.showLeftSidebar = !editor.showLeftSidebar; }}
					>
						<span>Layers & Components</span>
						<span class="text-[10px] text-muted-foreground">{editor.showLeftSidebar ? '✓' : ''}</span>
					</button>
					<button
						class="flex w-full items-center justify-between rounded px-2.5 py-1.5 hover:bg-accent hover:text-accent-foreground text-left"
						onclick={() => { closeMenu(); editor.showRightSidebar = !editor.showRightSidebar; }}
					>
						<span>Properties / Inspector</span>
						<span class="text-[10px] text-muted-foreground">{editor.showRightSidebar ? '✓' : ''}</span>
					</button>
				</div>
			{/if}
		</div>

		<!-- Help Menu -->
		<div class="relative">
			<button
				type="button"
				class="h-7 rounded px-2 text-[12px] transition-colors {activeMenu === 'help'
					? 'bg-accent text-accent-foreground'
					: 'text-foreground/90 hover:bg-muted/70 hover:text-foreground'}"
				onclick={() => (activeMenu = activeMenu === 'help' ? null : 'help')}
			>
				Help
			</button>
			{#if activeMenu === 'help'}
				<div
					class="absolute left-0 top-full z-50 mt-1 min-w-[180px] rounded-md border border-border bg-popover p-1 shadow-md text-popover-foreground text-xs"
				>
					<button
						class="flex w-full items-center justify-between rounded px-2.5 py-1.5 hover:bg-accent hover:text-accent-foreground text-left"
						onclick={() => { closeMenu(); onShortcutsClick(); }}
					>
						<span>Keyboard Shortcuts</span>
						<span class="text-[10px] text-muted-foreground">?</span>
					</button>
				</div>
			{/if}
		</div>
	</nav>

	<!-- Middle Workspace preset settings -->
	<div class="mx-auto flex items-center gap-2">
		<div class="relative hidden items-center 2xl:flex">
			<LayoutTemplate class="pointer-events-none absolute left-2 size-3 text-muted-foreground" />
			<select
				bind:value={presetId}
				onchange={addTemplate}
				title="Add a template"
				class="h-7 appearance-none rounded border border-input bg-transparent pl-7 pr-6 text-[11px] text-foreground outline-none transition-colors hover:bg-accent dark:bg-input/30"
			>
				<option value="" disabled>Add template</option>
				{#each PRESET_TEMPLATES as template (template.id)}
					<option value={template.id} class="bg-popover text-popover-foreground">
						{template.name}
					</option>
				{/each}
			</select>
			<ChevronDown class="pointer-events-none absolute right-1.5 size-3 text-muted-foreground" />
		</div>

		<div class="relative hidden items-center xl:flex">
			<Monitor class="pointer-events-none absolute left-2 size-3 text-muted-foreground" />
			<select
				value={editor.resolution.name}
				onchange={setResolution}
				title="Screen resolution"
				class="h-7 w-38 appearance-none rounded border border-input bg-transparent pl-7 pr-6 text-[11px] text-foreground outline-none transition-colors hover:bg-accent dark:bg-input/30"
			>
				{#if !RESOLUTION_PRESETS.some((preset) => preset.name === editor.resolution.name)}
					<option value={editor.resolution.name} class="bg-popover text-popover-foreground">
						{editor.resolution.name}
					</option>
				{/if}
				{#each RESOLUTION_PRESETS as preset (preset.name)}
					<option value={preset.name} class="bg-popover text-popover-foreground">
						{preset.name}
					</option>
				{/each}
			</select>
			<ChevronDown class="pointer-events-none absolute right-1.5 size-3 text-muted-foreground" />
		</div>

		<div
			class="flex h-7 items-center gap-0.5 rounded border border-input p-0.5 dark:bg-input/30"
			title="Minecraft GUI scale"
		>
			<span class="hidden px-1 text-[10px] font-medium text-muted-foreground xl:inline">
				Scale
			</span>
			{#each [1, 2, 3, 4] as scale (scale)}
				<button
					onclick={() => setGuiScale(scale as GuiScale)}
					aria-pressed={editor.guiScale === scale}
					title={`GUI scale ${scale}x`}
					class="flex h-5 w-5 items-center justify-center rounded-[3px] text-[10px] font-medium transition-colors {editor.guiScale === scale
						? 'bg-secondary text-secondary-foreground shadow-xs'
						: 'text-muted-foreground hover:text-foreground'}"
				>
					{scale}x
				</button>
			{/each}
			<button
				onclick={() => setGuiScale('auto')}
				aria-pressed={editor.guiScale === 'auto'}
				title="Automatic GUI scale (Minecraft ScaledResolution)"
				class="flex h-5 items-center justify-center rounded-[3px] px-1 text-[10px] font-medium transition-colors {editor.guiScale === 'auto'
					? 'bg-secondary text-secondary-foreground shadow-xs'
					: 'text-muted-foreground hover:text-foreground'}"
			>
				Auto
			</button>
		</div>
	</div>

	<!-- Right Actions & Export -->
	<div class="flex shrink-0 items-center gap-1">
		{#if onCommandPalette}
			<Button
				variant="outline"
				size="xs"
				onclick={onCommandPalette}
				class="h-7 gap-1 px-2 text-[11px]"
				title="Quick Search / Insert (Ctrl+K)"
			>
				<Search class="size-3" />
				<span class="hidden 2xl:inline">Search</span>
				<span class="rounded bg-muted px-1 py-0.2 font-mono text-[9px] text-muted-foreground">Ctrl K</span>
			</Button>
		{/if}

		<Button
			variant="ghost"
			size="icon-xs"
			onclick={() => theme.toggle()}
			title={theme.current === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
			aria-label="Toggle color theme"
		>
			{#if theme.current === 'dark'}
				<Sun class="size-3.5" />
			{:else}
				<Moon class="size-3.5" />
			{/if}
		</Button>

		<Button
			variant={saveFeedback || saveFailed ? 'secondary' : 'ghost'}
			size="xs"
			onclick={saveSession}
			class="h-7 gap-1 px-2 text-[11px] {saveFailed ? 'text-destructive' : ''}"
			title="Save session (Ctrl+S)"
		>
			{#if saveFailed}
				<TriangleAlert class="size-3" />
				<span class="hidden lg:inline">Failed</span>
			{:else if saveFeedback}
				<Check class="size-3" />
				<span class="hidden lg:inline">Saved</span>
			{:else}
				<Save class="size-3" />
				<span class="hidden lg:inline">Save</span>
			{/if}
		</Button>

		<Button size="xs" onclick={onExportClick} class="h-7 gap-1 px-2.5 text-[11px] bg-blue-600 hover:bg-blue-500 text-white">
			<Code2 class="size-3.5" />
			Export
		</Button>
	</div>
</header>

<ConfirmDialog
	bind:open={clearOpen}
	title="Clear canvas?"
	description="This removes every element from the current session. You can undo it, but the empty canvas will be autosaved."
	confirmLabel="Clear canvas"
	destructive
	onconfirm={() => editor.resetCanvas()}
/>
