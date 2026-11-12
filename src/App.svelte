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

	function downloadDocument() {
		const blob = new Blob([JSON.stringify(editor.exportDocument(), null, 2)], {
			type: 'application/json',
		});
		const url = URL.createObjectURL(blob);
		const link = document.createElement('a');
		const base = editor.documentName
			.trim()
			.replace(/[^a-z0-9]+/gi, '-')
			.replace(/^-|-$/g, '');
		link.href = url;
		link.download = `${base || 'gl-ui-document'}.json`;
		link.click();
		setTimeout(() => URL.revokeObjectURL(url), 1000);
	}

	function restoreBackup() {
		const error = editor.restoreBackupSession();
		if (error) editor.sessionWarning = error;
	}

	function downloadFailedSession() {
		const raw = editor.failedSessionRaw();
		if (!raw) return;
		const blob = new Blob([raw], { type: 'application/json' });
		const url = URL.createObjectURL(blob);
		const link = document.createElement('a');
		link.href = url;
		link.download = 'gl-ui-session-failed.json';
		link.click();
		setTimeout(() => URL.revokeObjectURL(url), 1000);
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
			{#if editor.showLeftSidebar}
				<LeftSidebar />
			{/if}
			<CanvasArea />
			{#if editor.showRightSidebar && editor.selectedIds.length > 0}
				<RightSidebar />
			{/if}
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

{#if editor.sessionWarning || editor.saveError}
	<div
		class="fixed bottom-4 left-1/2 z-40 flex w-[min(92vw,560px)] -translate-x-1/2 flex-col gap-2"
	>
		{#if editor.saveError}
			<div
				class="flex items-start gap-2.5 rounded-lg border border-destructive/40 bg-popover px-3 py-2 text-xs text-popover-foreground shadow-lg"
				role="alert"
			>
				<TriangleAlert class="mt-0.5 size-3.5 shrink-0 text-destructive" />
				<span class="flex-1 leading-relaxed">{editor.saveError}</span>
				<button
					onclick={downloadDocument}
					class="shrink-0 rounded-sm bg-secondary px-2 py-1 text-[11px] font-medium text-secondary-foreground transition-colors hover:bg-accent"
				>
					Download JSON
				</button>
				<button
					onclick={() => (editor.saveError = null)}
					class="ml-0.5 flex size-5 shrink-0 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
					aria-label="Dismiss save error"
				>
					<X class="size-3" />
				</button>
			</div>
		{/if}
		{#if editor.sessionWarning}
			<div
				class="flex items-start gap-2.5 rounded-lg border border-border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-lg"
				role="status"
			>
				<TriangleAlert class="mt-0.5 size-3.5 shrink-0 text-amber-500" />
				<span class="flex-1 leading-relaxed">{editor.sessionWarning}</span>
				{#if editor.backupAvailable}
					<button
						onclick={restoreBackup}
						class="shrink-0 rounded-sm bg-secondary px-2 py-1 text-[11px] font-medium text-secondary-foreground transition-colors hover:bg-accent"
					>
						Restore backup
					</button>
				{/if}
				{#if editor.failedSessionAvailable}
					<button
						onclick={downloadFailedSession}
						class="shrink-0 rounded-sm bg-secondary px-2 py-1 text-[11px] font-medium text-secondary-foreground transition-colors hover:bg-accent"
					>
						Download failed copy
					</button>
				{/if}
				<button
					onclick={() => (editor.sessionWarning = null)}
					class="ml-0.5 flex size-5 shrink-0 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
					aria-label="Dismiss session warning"
				>
					<X class="size-3" />
				</button>
			</div>
		{/if}
	</div>
{/if}
