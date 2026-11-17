<script lang="ts">
	import { onMount } from 'svelte';
	import MenuBar from '$lib/components/MenuBar.svelte';
	import OptionsBar from '$lib/components/OptionsBar.svelte';
	import ToolRail from '$lib/components/ToolRail.svelte';
	import DocumentTabs from '$lib/components/DocumentTabs.svelte';
	import LeftSidebar from '$lib/components/LeftSidebar.svelte';
	import CanvasArea from '$lib/components/CanvasArea.svelte';
	import RightSidebar from '$lib/components/RightSidebar.svelte';
	import BackgroundSection from '$lib/components/inspector/BackgroundSection.svelte';
	import StatusBar from '$lib/components/StatusBar.svelte';
	import TimelinePanel from '$lib/components/TimelinePanel.svelte';
	import ConfirmDialog from '$lib/components/ConfirmDialog.svelte';
	import RenameDocumentDialog from '$lib/components/RenameDocumentDialog.svelte';
	import ExportModal from '$lib/components/ExportModal.svelte';
	import ImportDialog from '$lib/components/ImportDialog.svelte';
	import ShortcutsDialog from '$lib/components/ShortcutsDialog.svelte';
	import CommandPalette from '$lib/components/CommandPalette.svelte';
	import { editor } from '$lib/stores/editor.svelte';
	import { theme } from '$lib/stores/theme.svelte';
	import { fontManager } from '$lib/stores/fonts.svelte';
	import { exportDocumentJson } from '$lib/utils/exportFiles';
	import { downloadFailedSession } from '$lib/utils/sessionRecovery';
	import { PRESET_TEMPLATES } from '$lib/templates/presets';
	import { Sliders, TriangleAlert, X } from '@lucide/svelte';

	let isExportOpen = $state(false);
	let isImportOpen = $state(false);
	let isShortcutsOpen = $state(false);
	let isCommandOpen = $state(false);
	let isClearOpen = $state(false);
	let isNewOpen = $state(false);
	let isResetOpen = $state(false);
	let isRenameOpen = $state(false);
	let sessionReady = $state(false);
	let saveFeedback = $state(false);
	let saveFailed = $state(false);
	let saveTimer: ReturnType<typeof setTimeout> | undefined;
	let feedbackTimer: ReturnType<typeof setTimeout> | undefined;

	function isTypingTarget(target: EventTarget | null): boolean {
		const element = target as HTMLElement | null;
		return Boolean(element?.closest('input, textarea, select, [contenteditable="true"]'));
	}

	function saveSession() {
		if (feedbackTimer) clearTimeout(feedbackTimer);
		if (!editor.saveSession()) {
			saveFailed = true;
			saveFeedback = false;
			feedbackTimer = setTimeout(() => (saveFailed = false), 3200);
			return;
		}

		saveFailed = false;
		saveFeedback = true;
		feedbackTimer = setTimeout(() => (saveFeedback = false), 1600);
	}

	function downloadDocument() {
		exportDocumentJson();
	}

	function restoreBackup() {
		const error = editor.restoreBackupSession();
		if (error) editor.sessionWarning = error;
	}

	function resetToTemplate() {
		const template = PRESET_TEMPLATES[0];
		if (!template) return;
		const error = editor.loadDocument(JSON.parse(JSON.stringify(template)));
		if (error) editor.sessionWarning = error;
	}

	onMount(() => {
		theme.init();
		fontManager.init();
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
		const handleKeyboard = (event: KeyboardEvent) => {
			const mod = event.ctrlKey || event.metaKey;

			if (mod && event.key.toLowerCase() === 's') {
				event.preventDefault();
				saveSession();
				return;
			}

			if (mod && event.key.toLowerCase() === 'n') {
				event.preventDefault();
				isNewOpen = true;
				return;
			}

			// Ctrl+R is the Photoshop convention for toggling rulers; browsers
			// normally reload on it, so claim it explicitly.
			if (mod && event.key.toLowerCase() === 'r') {
				event.preventDefault();
				editor.showRulers = !editor.showRulers;
				return;
			}

			if (document.querySelector('[role="dialog"]') || isTypingTarget(event.target)) {
				return;
			}

			if (mod && event.shiftKey && event.key.toLowerCase() === 'p') {
				event.preventDefault();
				editor.togglePreview();
				return;
			}

			if (editor.previewMode) {
				if (event.key === 'Escape') {
					event.preventDefault();
					editor.exitPreview();
				}
				return;
			}

			if (mod && event.key.toLowerCase() === 'k') {
				event.preventDefault();
				isCommandOpen = true;
			} else if (mod && event.key.toLowerCase() === 'o') {
				event.preventDefault();
				isImportOpen = true;
			} else if (mod && event.key.toLowerCase() === 'e') {
				event.preventDefault();
				isExportOpen = true;
			} else if ((mod && event.key === '/') || event.key === '?') {
				event.preventDefault();
				isShortcutsOpen = true;
			}
		};

		const handleResetCanvas = () => editor.resetCanvas();
		window.addEventListener('beforeunload', flushSession);
		document.addEventListener('visibilitychange', flushWhenHidden);
		window.addEventListener('keydown', handleKeyboard);
		window.addEventListener('gl-ui:reset-canvas', handleResetCanvas);

		return () => {
			window.removeEventListener('beforeunload', flushSession);
			document.removeEventListener('visibilitychange', flushWhenHidden);
			window.removeEventListener('keydown', handleKeyboard);
			window.removeEventListener('gl-ui:reset-canvas', handleResetCanvas);
			if (saveTimer) clearTimeout(saveTimer);
			if (feedbackTimer) clearTimeout(feedbackTimer);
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

	const hasDock = $derived(editor.showLeftSidebar || editor.showRightSidebar);
</script>

<div class="flex h-screen w-screen flex-col overflow-hidden bg-ps-panel font-sans text-ps-text">
	{#if !editor.previewMode}
		<MenuBar
			onImport={() => (isImportOpen = true)}
			onExport={() => (isExportOpen = true)}
			onShortcuts={() => (isShortcutsOpen = true)}
			onNew={() => (isNewOpen = true)}
			onClear={() => (isClearOpen = true)}
			onReset={() => (isResetOpen = true)}
			onRename={() => (isRenameOpen = true)}
			onSave={saveSession}
			onDownload={downloadDocument}
			onCommand={() => (isCommandOpen = true)}
		/>

		<OptionsBar
			onCommandPalette={() => (isCommandOpen = true)}
			onExport={() => (isExportOpen = true)}
			onPreview={() => editor.enterPreview()}
			onSave={saveSession}
			{saveFeedback}
			{saveFailed}
		/>
	{/if}

	<div class="flex min-h-0 flex-1">
		{#if !editor.previewMode}
			<ToolRail
				onCommandPalette={() => (isCommandOpen = true)}
				onShortcuts={() => (isShortcutsOpen = true)}
			/>
		{/if}

		<main class="flex min-w-0 flex-1 flex-col">
			{#if !editor.previewMode}
				<DocumentTabs />
			{/if}
			<div class="min-h-0 flex-1">
				<CanvasArea />
			</div>
			{#if editor.timelineOpen && !editor.previewMode}
				<TimelinePanel />
			{/if}
		</main>

		{#if hasDock && !editor.previewMode}
			<aside
				class="flex w-80 shrink-0 flex-col border-l border-ps-border bg-ps-panel"
				aria-label="Panels"
			>
				{#if editor.showLeftSidebar}
					<div
						class="flex min-h-0 flex-col {editor.showRightSidebar
							? 'h-[42%] shrink-0 border-b border-ps-border'
							: 'flex-1'}"
					>
						<LeftSidebar />
					</div>
				{/if}

				{#if editor.showRightSidebar}
					<div class="flex min-h-0 flex-1 flex-col">
						{#if editor.selectedIds.length > 0}
							<RightSidebar />
						{:else}
							<div
								class="flex h-[30px] shrink-0 items-center gap-1.5 border-b border-ps-border bg-ps-panel-header px-2.5"
							>
								<Sliders class="size-3 shrink-0 text-ps-muted" />
								<span class="text-[11px] font-medium text-ps-text">Properties</span>
							</div>
							<div class="min-h-0 flex-1 overflow-y-auto">
								<section class="border-b border-ps-border px-4 py-3">
									<p class="text-[11px] font-medium text-ps-text">Document</p>
									<p class="mt-1 text-[10px] leading-relaxed text-ps-muted">
										Nothing is selected. Adjust the canvas background below, or select
										a layer to edit its position, appearance and component options.
									</p>
								</section>
								<BackgroundSection />
							</div>
						{/if}
					</div>
				{/if}
			</aside>
		{/if}
	</div>

	{#if !editor.previewMode}
		<StatusBar />
	{/if}
</div>

{#if editor.previewMode}
	<div class="pointer-events-none fixed inset-x-0 top-0 z-[60] flex justify-end p-3">
		<div
			class="pointer-events-auto flex items-center gap-2 rounded-lg border border-ps-border bg-ps-panel/85 px-2 py-1 text-[10px] text-ps-muted shadow-[var(--ps-shadow)] backdrop-blur-sm"
		>
			<span class="font-medium text-ps-text">Preview</span>
			<span class="h-3 w-px bg-ps-border"></span>
			<span class="hidden sm:inline">Drag to pan · scroll to zoom</span>
			<button
				type="button"
				onclick={() => editor.exitPreview()}
				class="rounded-md border border-ps-border bg-ps-field px-1.5 py-0.5 font-medium text-ps-text transition-colors hover:bg-ps-hover"
			>
				Exit <kbd class="font-mono text-ps-muted">Esc</kbd>
			</button>
		</div>
	</div>
{/if}

<ConfirmDialog
	bind:open={isNewOpen}
	title="New document?"
	description="This starts a blank document named Untitled UI. Your current work can be restored with undo."
	confirmLabel="New document"
	destructive
	onconfirm={() => editor.newDocumentTab()}
/>
<ConfirmDialog
	bind:open={isClearOpen}
	title="Clear canvas?"
	description="This removes every element but keeps the document name and settings. You can undo it."
	confirmLabel="Clear canvas"
	destructive
	onconfirm={() => editor.clearNodes()}
/>
<ConfirmDialog
	bind:open={isResetOpen}
	title="Reset to starter template?"
	description="This replaces the current canvas with the default Modern Client Watermark template. You can undo it."
	confirmLabel="Reset template"
	destructive
	onconfirm={resetToTemplate}
/>
<ExportModal open={isExportOpen} onClose={() => (isExportOpen = false)} />
<RenameDocumentDialog
	bind:open={isRenameOpen}
	name={editor.documentName}
	onRename={(name) => editor.renameDocument(name)}
/>
<ImportDialog bind:open={isImportOpen} />
<ShortcutsDialog bind:open={isShortcutsOpen} />
<CommandPalette
	bind:open={isCommandOpen}
	onImport={() => (isImportOpen = true)}
	onExport={() => (isExportOpen = true)}
/>

{#if editor.showHistoryPanel}
	<div class="fixed right-4 top-12 z-40 w-72 rounded-lg border border-border bg-card p-3 shadow-xl">
		<div class="flex items-center justify-between">
			<span class="text-xs font-medium">History &amp; snapshots</span>
			<button type="button" class="text-sm text-muted-foreground hover:text-foreground" onclick={() => (editor.showHistoryPanel = false)} aria-label="Close history panel">×</button>
		</div>
		<div class="mt-2 flex gap-1">
			<button type="button" class="rounded-md border border-border px-2 py-1 text-[11px] disabled:opacity-40" disabled={!editor.canUndo} onclick={() => editor.undo()}>Undo</button>
			<button type="button" class="rounded-md border border-border px-2 py-1 text-[11px] disabled:opacity-40" disabled={!editor.canRedo} onclick={() => editor.redo()}>Redo</button>
			<button type="button" class="rounded-md bg-primary px-2 py-1 text-[11px] text-primary-foreground" onclick={() => editor.createSnapshot()}>Snapshot</button>
		</div>
		<div class="mt-2 max-h-48 space-y-1 overflow-auto">
			{#each editor.snapshots as snapshot, index (index)}
				<div class="flex items-center gap-1 text-[11px]">
					<button type="button" class="flex-1 truncate text-left hover:underline" onclick={() => { const error = editor.restoreSnapshot(index); if (error) editor.sessionWarning = error; }}>{snapshot.name}</button>
					<button type="button" class="text-muted-foreground hover:text-destructive" onclick={() => editor.deleteSnapshot(index)} aria-label={`Delete ${snapshot.name}`}>×</button>
				</div>
			{:else}
				<p class="text-[11px] text-muted-foreground">No snapshots yet.</p>
			{/each}
		</div>
	</div>
{/if}

{#if editor.sessionWarning || editor.saveError}
	<div
		class="fixed bottom-8 left-1/2 z-40 flex w-[min(92vw,560px)] -translate-x-1/2 flex-col gap-2"
	>
		{#if editor.saveError}
			<div
				class="flex items-start gap-2.5 rounded-lg border border-destructive/40 bg-popover px-3 py-2 text-xs text-popover-foreground shadow-lg"
				role="alert"
			>
				<TriangleAlert class="mt-0.5 size-3.5 shrink-0 text-destructive" />
				<span class="flex-1 leading-relaxed">{editor.saveError}</span>
				<button
					type="button"
					onclick={downloadDocument}
					class="shrink-0 rounded-md bg-secondary px-2 py-1 text-[11px] font-medium text-secondary-foreground transition-colors hover:bg-accent"
				>
					Download JSON
				</button>
				<button
					type="button"
					onclick={() => (editor.saveError = null)}
					class="ml-0.5 flex size-5 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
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
				<TriangleAlert class="mt-0.5 size-3.5 shrink-0 text-foreground" />
				<span class="flex-1 leading-relaxed">{editor.sessionWarning}</span>
				{#if editor.backupAvailable}
					<button
						type="button"
						onclick={restoreBackup}
						class="shrink-0 rounded-md bg-secondary px-2 py-1 text-[11px] font-medium text-secondary-foreground transition-colors hover:bg-accent"
					>
						Restore backup
					</button>
				{/if}
				{#if editor.failedSessionAvailable}
					<button
						type="button"
						onclick={() => downloadFailedSession(editor.failedSessionRaw())}
						class="shrink-0 rounded-md bg-secondary px-2 py-1 text-[11px] font-medium text-secondary-foreground transition-colors hover:bg-accent"
					>
						Download failed copy
					</button>
				{/if}
				<button
					type="button"
					onclick={() => (editor.sessionWarning = null)}
					class="ml-0.5 flex size-5 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
					aria-label="Dismiss session warning"
				>
					<X class="size-3" />
				</button>
			</div>
		{/if}
	</div>
{/if}
