<script lang="ts">
	import { onMount } from 'svelte';
	import Topbar from '$lib/components/Topbar.svelte';
	import Ribbon from '$lib/components/Ribbon.svelte';
	import LeftSidebar from '$lib/components/LeftSidebar.svelte';
	import CanvasArea from '$lib/components/CanvasArea.svelte';
	import RightSidebar from '$lib/components/RightSidebar.svelte';
	import ExportModal from '$lib/components/ExportModal.svelte';
	import ImportDialog from '$lib/components/ImportDialog.svelte';
	import ShortcutsDialog from '$lib/components/ShortcutsDialog.svelte';
	import CommandPalette from '$lib/components/CommandPalette.svelte';
	import { editor } from '$lib/stores/editor.svelte';
	import { theme } from '$lib/stores/theme.svelte';
	import { TriangleAlert, X } from '@lucide/svelte';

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
				editor.previewMode ||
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

	// Debounced session autosave. The snapshot getter subscribes to editor state.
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

{#if editor.previewMode}
	<div class="flex h-screen w-screen flex-col overflow-hidden bg-background font-sans text-foreground">
		<main class="relative flex flex-1 overflow-hidden">
			<CanvasArea />
		</main>
	</div>
{:else}
	<div class="flex h-screen w-screen flex-col overflow-hidden bg-background font-sans text-foreground">
		<Topbar
			onExportClick={() => (isExportOpen = true)}
			onImportClick={() => (isImportOpen = true)}
			onShortcutsClick={() => (isShortcutsOpen = true)}
		/>
		<Ribbon onCommandPalette={() => (isCommandOpen = true)} />

		<main class="relative flex flex-1 overflow-hidden">
			<LeftSidebar />
			<CanvasArea />
			<RightSidebar />
		</main>
	</div>
{/if}

<ExportModal open={isExportOpen} onClose={() => (isExportOpen = false)} />
<ImportDialog bind:open={isImportOpen} />
<ShortcutsDialog bind:open={isShortcutsOpen} />
<CommandPalette
	bind:open={isCommandOpen}
	onImport={() => (isImportOpen = true)}
	onExport={() => (isExportOpen = true)}
/>

{#if editor.sessionWarning}
	<div
		class="fixed bottom-4 left-1/2 z-40 flex max-w-[92vw] -translate-x-1/2 items-center gap-2.5 rounded-lg border border-border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-lg"
		role="status"
	>
		<TriangleAlert class="size-3.5 shrink-0 text-amber-500" />
		<span class="leading-relaxed">{editor.sessionWarning}</span>
		<button
			onclick={() => (editor.sessionWarning = null)}
			class="ml-1 flex size-5 shrink-0 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
			aria-label="Dismiss session warning"
		>
			<X class="size-3" />
		</button>
	</div>
{/if}
