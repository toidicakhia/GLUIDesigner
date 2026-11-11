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
	import ImportDialog from '$lib/components/ImportDialog.svelte';
	import ShortcutsDialog from '$lib/components/ShortcutsDialog.svelte';
	import {
		Check,
		ChevronDown,
		Code2,
		Eraser,
		Eye,
		Grid,
		Keyboard,
		LayoutTemplate,
		Magnet,
		Monitor,
		Moon,
		PanelsTopLeft,
		Redo2,
		Save,
		Sun,
		Undo2,
		Upload,
	} from '@lucide/svelte';

	interface Props {
		onExportClick: () => void;
	}

	let { onExportClick }: Props = $props();

	let presetId = $state('');
	let saveFeedback = $state(false);
	let clearOpen = $state(false);
	let templateOpen = $state(false);
	let pendingTemplateId = $state<string | null>(null);
	let importOpen = $state(false);
	let shortcutsOpen = $state(false);
	let saveTimer: ReturnType<typeof setTimeout> | undefined;

	const pendingTemplate = $derived(
		PRESET_TEMPLATES.find((template) => template.id === pendingTemplateId) ?? null
	);

	function saveSession() {
		if (!editor.saveSession()) return;

		saveFeedback = true;
		if (saveTimer) clearTimeout(saveTimer);
		saveTimer = setTimeout(() => (saveFeedback = false), 1600);
	}

	function isTypingTarget(target: EventTarget | null): boolean {
		const element = target as HTMLElement | null;
		return Boolean(element?.closest('input, textarea, select, [contenteditable="true"]'));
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
				importOpen = true;
			} else if ((mod && event.key === '/') || event.key === '?') {
				event.preventDefault();
				shortcutsOpen = true;
			}
		};

		window.addEventListener('keydown', handleShortcuts);
		return () => {
			window.removeEventListener('keydown', handleShortcuts);
			if (saveTimer) clearTimeout(saveTimer);
		};
	});

	function setResolution(e: Event) {
		const target = e.target as HTMLSelectElement;
		const found = RESOLUTION_PRESETS.find((preset) => preset.name === target.value);
		if (found) editor.resolution = found;
	}

	function setGuiScale(scale: GuiScale) {
		editor.guiScale = scale;
	}

	function requestTemplate(e: Event) {
		const target = e.target as HTMLSelectElement;
		const id = target.value;
		presetId = '';
		if (!id) return;

		if (editor.nodes.length === 0) {
			editor.loadTemplate(id);
			return;
		}
		pendingTemplateId = id;
		templateOpen = true;
	}

	function confirmTemplate() {
		if (pendingTemplateId) editor.loadTemplate(pendingTemplateId);
		pendingTemplateId = null;
	}
</script>

<header class="z-20 flex h-12 shrink-0 select-none items-center border-b border-border bg-background px-3">
	<!-- Brand -->
	<div class="flex shrink-0 items-center gap-2">
		<div class="flex size-7 items-center justify-center rounded-md border border-border bg-card">
			<PanelsTopLeft class="size-3.5 text-foreground" />
		</div>
		<span class="whitespace-nowrap text-[13px] font-semibold tracking-tight">GL UI</span>
		<Badge variant="outline" class="h-5 px-1.5 text-[10px] font-medium text-muted-foreground">
			1.8.9
		</Badge>
	</div>

	<!-- Workspace controls -->
	<div class="mx-auto flex items-center gap-1.5 px-2 xl:px-4">
		<div class="relative hidden items-center 2xl:flex">
			<LayoutTemplate class="pointer-events-none absolute left-2.5 size-3.5 text-muted-foreground" />
			<select
				bind:value={presetId}
				onchange={requestTemplate}
				title="Load a template"
				class="h-8 appearance-none rounded-md border border-input bg-transparent pl-8 pr-7 text-xs text-foreground outline-none transition-colors hover:bg-accent focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30"
			>
				<option value="" disabled>Load template</option>
				{#each PRESET_TEMPLATES as template (template.id)}
					<option value={template.id} class="bg-popover text-popover-foreground">
						{template.name}
					</option>
				{/each}
			</select>
			<ChevronDown class="pointer-events-none absolute right-2 size-3.5 text-muted-foreground" />
		</div>

		<Separator orientation="vertical" class="mx-1 hidden h-5 2xl:block" />

		<div class="relative hidden items-center xl:flex">
			<Monitor class="pointer-events-none absolute left-2.5 size-3.5 text-muted-foreground" />
			<select
				value={editor.resolution.name}
				onchange={setResolution}
				title="Screen resolution"
				class="h-8 w-44 appearance-none rounded-md border border-input bg-transparent pl-8 pr-7 text-xs text-foreground outline-none transition-colors hover:bg-accent focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30"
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
			<ChevronDown class="pointer-events-none absolute right-2 size-3.5 text-muted-foreground" />
		</div>

		<div
			class="flex h-8 items-center gap-0.5 rounded-md border border-input p-0.5 dark:bg-input/30"
			title="Minecraft GUI scale"
		>
			<span class="hidden px-1.5 text-[10px] font-medium text-muted-foreground xl:inline">
				Scale
			</span>
			{#each [1, 2, 3, 4] as scale (scale)}
				<button
					onclick={() => setGuiScale(scale as GuiScale)}
					aria-pressed={editor.guiScale === scale}
					title={`GUI scale ${scale}x`}
					class="flex h-6 w-6 items-center justify-center rounded-[5px] text-[11px] font-medium transition-colors {editor.guiScale === scale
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
				class="flex h-6 items-center justify-center rounded-[5px] px-1.5 text-[11px] font-medium transition-colors {editor.guiScale === 'auto'
					? 'bg-secondary text-secondary-foreground shadow-xs'
					: 'text-muted-foreground hover:text-foreground'}"
			>
				Auto
			</button>
		</div>

		<Separator orientation="vertical" class="mx-1 h-5" />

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

		<Separator orientation="vertical" class="mx-1 h-5" />

		<Button
			variant="ghost"
			size="icon-sm"
			disabled={!editor.canUndo}
			onclick={() => editor.undo()}
			title="Undo (Ctrl+Z)"
			aria-label="Undo"
		>
			<Undo2 class="size-3.5" />
		</Button>

		<Button
			variant="ghost"
			size="icon-sm"
			disabled={!editor.canRedo}
			onclick={() => editor.redo()}
			title="Redo (Ctrl+Shift+Z)"
			aria-label="Redo"
		>
			<Redo2 class="size-3.5" />
		</Button>
	</div>

	<!-- Actions -->
	<div class="flex shrink-0 items-center gap-1.5">
		<Button
			variant="ghost"
			size="icon-sm"
			onclick={() => (shortcutsOpen = true)}
			title="Keyboard shortcuts (?)"
			aria-label="Keyboard shortcuts"
		>
			<Keyboard class="size-3.5" />
		</Button>

		<Button
			variant="ghost"
			size="icon-sm"
			onclick={() => (importOpen = true)}
			title="Import JSON document (Ctrl+O)"
			aria-label="Import document"
		>
			<Upload class="size-3.5" />
		</Button>

		<Button
			variant="ghost"
			size="icon-sm"
			onclick={() => (editor.previewMode = true)}
			title="Preview without editor chrome"
			aria-label="Enter preview mode"
		>
			<Eye class="size-3.5" />
		</Button>

		<Button
			variant="ghost"
			size="icon-sm"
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
			variant={saveFeedback ? 'secondary' : 'ghost'}
			size="sm"
			onclick={saveSession}
			class="h-8 gap-1.5 px-2 text-xs"
			title={editor.lastSavedAt
				? `Save session (Ctrl+S) · saved ${new Date(editor.lastSavedAt).toLocaleTimeString()}`
				: 'Save session (Ctrl+S)'}
		>
			{#if saveFeedback}
				<Check class="size-3.5" />
				<span class="hidden lg:inline">Saved</span>
			{:else}
				<Save class="size-3.5" />
				<span class="hidden lg:inline">Save</span>
			{/if}
		</Button>

		<Button
			variant="ghost"
			size="sm"
			disabled={editor.nodes.length === 0}
			onclick={() => (clearOpen = true)}
			class="h-8 gap-1.5 px-2 text-xs text-muted-foreground hover:text-foreground"
			title="Clear canvas"
		>
			<Eraser class="size-3.5" />
			<span class="hidden lg:inline">Clear</span>
		</Button>

		<Button size="sm" onclick={onExportClick} class="h-8 gap-1.5 px-3 text-xs">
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

<ConfirmDialog
	bind:open={templateOpen}
	title="Load this template?"
	description={`“${pendingTemplate?.name ?? 'This template'}” will replace the current canvas. You can undo this, but the document is autosaved.`}
	confirmLabel="Load template"
	destructive
	onconfirm={confirmTemplate}
	oncancel={() => (pendingTemplateId = null)}
/>

<ImportDialog bind:open={importOpen} />
<ShortcutsDialog bind:open={shortcutsOpen} />
