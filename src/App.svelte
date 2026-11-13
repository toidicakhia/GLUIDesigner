<script lang="ts">
	import { onMount } from 'svelte';
	import Topbar from '$lib/components/Topbar.svelte';
	import PhotoshopOptionsBar from '$lib/components/PhotoshopOptionsBar.svelte';
	import PhotoshopToolbar from '$lib/components/PhotoshopToolbar.svelte';
	import LeftSidebar from '$lib/components/LeftSidebar.svelte';
	import CanvasArea from '$lib/components/CanvasArea.svelte';
	import RightSidebar from '$lib/components/RightSidebar.svelte';
	import ExportModal from '$lib/components/ExportModal.svelte';
	import ImportDialog from '$lib/components/ImportDialog.svelte';
	import ShortcutsDialog from '$lib/components/ShortcutsDialog.svelte';
	import CommandPalette from '$lib/components/CommandPalette.svelte';
	import { editor } from '$lib/stores/editor.svelte';
	import { theme } from '$lib/stores/theme.svelte';

	let isExportOpen = $state(false);
	let isImportOpen = $state(false);
	let isShortcutsOpen = $state(false);
	let isCommandOpen = $state(false);
	let sessionReady = $state(false);
	let saveTimer: ReturnType<typeof setTimeout> | undefined;

	function isTypingTarget(target: EventTarget | null): boolean {
		const element = target as HTMLElement | null;
		return Boolean(element?.closest('input, textarea, select, [contenteditable="true"]'));
	}

	onMount(() => {
		theme.init();
		editor.restoreSession();
		editor.detectBackup();
		editor.detectFailedSession();
		sessionReady = true;

		const flushSession = () => {
			if (editor.unsavedChanges) editor.saveSession();
		};
		const flushWhenHidden = () => {
			if (document.visibilityState === 'hidden' && editor.unsavedChanges) {
				editor.saveSession();
			}
		};
		const handleCommandPalette = (event: KeyboardEvent) => {
			const mod = event.ctrlKey || event.metaKey;
			if (!mod || event.key.toLowerCase() !== 'k') return;
			if (
				document.querySelector('[role="dialog"]') ||
				isTypingTarget(event.target)
			) {
				return;
			}
			event.preventDefault();
			isCommandOpen = true;
		};

		window.addEventListener('beforeunload', flushSession);
		document.addEventListener('visibilitychange', flushWhenHidden);
		window.addEventListener('keydown', handleCommandPalette);

		return () => {
			window.removeEventListener('beforeunload', flushSession);
			document.removeEventListener('visibilitychange', flushWhenHidden);
			window.removeEventListener('keydown', handleCommandPalette);
			if (saveTimer) clearTimeout(saveTimer);
		};
	});

	// Debounced session autosave
	$effect(() => {
		if (!sessionReady) return;
		void editor.revision;
		void editor.sessionSnapshot;
		editor.markDirty();

		if (saveTimer) clearTimeout(saveTimer);
		saveTimer = setTimeout(() => editor.saveSession(), 600);

		return () => {
			if (saveTimer) clearTimeout(saveTimer);
		};
	});

	$effect(() => {
		document.title = `${editor.documentName} — GL UI Designer`;
	});
</script>

<div class="flex h-screen w-screen flex-col overflow-hidden bg-background font-sans text-foreground">
	<!-- 1. Photoshop Classic Menu Bar (File, Edit, Layer, Select, View, Window, Help) -->
	<Topbar
		onExportClick={() => (isExportOpen = true)}
		onImportClick={() => (isImportOpen = true)}
		onShortcutsClick={() => (isShortcutsOpen = true)}
		onCommandPalette={() => (isCommandOpen = true)}
	/>

	<!-- 2. Photoshop Options Bar (Contextual tool settings: X, Y, W, H, Angle, Opacity, Layers) -->
	<PhotoshopOptionsBar onCommandPalette={() => (isCommandOpen = true)} />

	<!-- 3. Main Workspace: Vertical Tool Strip on left + Canvas + Panels -->
	<main class="relative flex flex-1 overflow-hidden">
		<!-- Photoshop Left Tool Strip -->
		<PhotoshopToolbar onCommandPalette={() => (isCommandOpen = true)} />

		<!-- Photoshop Secondary Left Panel (Layers / Components / Presets) -->
		{#if editor.showLeftSidebar}
			<LeftSidebar />
		{/if}

		<!-- Central Canvas Area -->
		<CanvasArea />

		<!-- Photoshop Right Inspector Panel (Properties / Styling / Transform) -->
		{#if editor.showRightSidebar && editor.selectedIds.length > 0}
			<RightSidebar />
		{/if}
	</main>
</div>

<ExportModal open={isExportOpen} onClose={() => (isExportOpen = false)} />
<ImportDialog bind:open={isImportOpen} />
<ShortcutsDialog bind:open={isShortcutsOpen} />
<CommandPalette
	bind:open={isCommandOpen}
	onImport={() => (isImportOpen = true)}
	onExport={() => (isExportOpen = true)}
/>
