<script lang="ts">
	import { onMount } from 'svelte';
	import { editor } from '$lib/stores/editor.svelte';
	import { theme } from '$lib/stores/theme.svelte';
	import { Check } from '@lucide/svelte';

	interface Props {
		onImport: () => void;
		onExport: () => void;
		onShortcuts: () => void;
		onClear: () => void;
		onSave: () => void;
		onDownload: () => void;
		onCommand: () => void;
	}

	let {
		onImport,
		onExport,
		onShortcuts,
		onClear,
		onSave,
		onDownload,
		onCommand,
	}: Props = $props();

	type MenuEntry =
		| { kind: 'separator' }
		| { kind: 'heading'; label: string }
		| {
				kind: 'action';
				label: string;
				shortcut?: string;
				checked?: boolean;
				disabled?: boolean;
				danger?: boolean;
				run: () => void;
		  };

	interface Menu {
		id: string;
		label: string;
		items: MenuEntry[];
	}

	let openMenu = $state<string | null>(null);
	let rootEl: HTMLElement | null = null;

	const hasSelection = $derived(editor.selectedIds.length > 0);
	const selectedCount = $derived(editor.selectedIds.length);
	const canUngroup = $derived(editor.selectedNodes.some((node) => node.group === true));
	const isAllLocked = $derived(
		hasSelection && editor.topLevelSelectedNodes().every((node) => node.locked)
	);
	const isAllVisible = $derived(
		hasSelection && editor.topLevelSelectedNodes().every((node) => node.visible)
	);

	const menus = $derived.by<Menu[]>(() => [
		{
			id: 'file',
			label: 'File',
			items: [
				{ kind: 'action', label: 'Import document…', shortcut: 'Ctrl+O', run: onImport },
				{ kind: 'action', label: 'Export…', shortcut: 'Ctrl+E', run: onExport },
				{ kind: 'separator' },
				{ kind: 'action', label: 'Save session', shortcut: 'Ctrl+S', run: onSave },
				{ kind: 'action', label: 'Download document JSON', run: onDownload },
				{ kind: 'separator' },
				{
					kind: 'action',
					label: 'Clear canvas…',
					disabled: editor.nodes.length === 0,
					danger: true,
					run: onClear,
				},
			],
		},
		{
			id: 'edit',
			label: 'Edit',
			items: [
				{
					kind: 'action',
					label: 'Undo',
					shortcut: 'Ctrl+Z',
					disabled: !editor.canUndo,
					run: () => editor.undo(),
				},
				{
					kind: 'action',
					label: 'Redo',
					shortcut: 'Ctrl+Shift+Z',
					disabled: !editor.canRedo,
					run: () => editor.redo(),
				},
				{ kind: 'separator' },
				{
					kind: 'action',
					label: 'Cut',
					shortcut: 'Ctrl+X',
					disabled: !hasSelection,
					run: () => editor.cutSelected(),
				},
				{
					kind: 'action',
					label: 'Copy',
					shortcut: 'Ctrl+C',
					disabled: !hasSelection,
					run: () => editor.copySelected(),
				},
				{
					kind: 'action',
					label: 'Paste',
					shortcut: 'Ctrl+V',
					disabled: !hasSelection,
					run: () => editor.paste(),
				},
				{
					kind: 'action',
					label: 'Duplicate',
					shortcut: 'Ctrl+D',
					disabled: !hasSelection,
					run: () => editor.duplicateSelected(),
				},
				{
					kind: 'action',
					label: 'Delete',
					shortcut: 'Del',
					danger: true,
					disabled: !hasSelection,
					run: () => editor.removeSelected(),
				},
			],
		},
		{
			id: 'select',
			label: 'Select',
			items: [
				{ kind: 'action', label: 'All layers', shortcut: 'Ctrl+A', run: () => editor.selectAll() },
				{
					kind: 'action',
					label: 'Deselect',
					shortcut: 'Esc',
					disabled: !hasSelection,
					run: () => editor.selectNode(null),
				},
				{ kind: 'separator' },
				{
					kind: 'action',
					label: isAllLocked ? 'Unlock layers' : 'Lock layers',
					shortcut: 'Ctrl+L',
					disabled: !hasSelection,
					run: () => editor.toggleSelectionLock(),
				},
				{
					kind: 'action',
					label: isAllVisible ? 'Hide layers' : 'Show layers',
					disabled: !hasSelection,
					run: () => editor.toggleSelectionVisibility(),
				},
				{ kind: 'separator' },
				{
					kind: 'action',
					label: 'Group layers',
					shortcut: 'Ctrl+G',
					disabled: !hasSelection,
					run: () => editor.groupSelected(),
				},
				{
					kind: 'action',
					label: 'Ungroup layers',
					shortcut: 'Ctrl+Shift+G',
					disabled: !canUngroup,
					run: () => editor.ungroupSelected(),
				},
			],
		},
		{
			id: 'layer',
			label: 'Layer',
			items: [
				{
					kind: 'action',
					label: 'Bring to front',
					shortcut: 'Ctrl+Shift+]',
					disabled: !hasSelection,
					run: () => editor.orderSelection('front'),
				},
				{
					kind: 'action',
					label: 'Bring forward',
					shortcut: 'Ctrl+]',
					disabled: !hasSelection,
					run: () => editor.orderSelection('forward'),
				},
				{
					kind: 'action',
					label: 'Send backward',
					shortcut: 'Ctrl+[',
					disabled: !hasSelection,
					run: () => editor.orderSelection('backward'),
				},
				{
					kind: 'action',
					label: 'Send to back',
					shortcut: 'Ctrl+Shift+[',
					disabled: !hasSelection,
					run: () => editor.orderSelection('back'),
				},
				{ kind: 'separator' },
				{ kind: 'heading', label: 'Align to parent' },
				{
					kind: 'action',
					label: 'Left edges',
					disabled: !hasSelection,
					run: () => editor.alignSelection('left'),
				},
				{
					kind: 'action',
					label: 'Horizontal centers',
					disabled: !hasSelection,
					run: () => editor.alignSelection('center'),
				},
				{
					kind: 'action',
					label: 'Right edges',
					disabled: !hasSelection,
					run: () => editor.alignSelection('right'),
				},
				{
					kind: 'action',
					label: 'Top edges',
					disabled: !hasSelection,
					run: () => editor.alignSelection(undefined, 'top'),
				},
				{
					kind: 'action',
					label: 'Vertical centers',
					disabled: !hasSelection,
					run: () => editor.alignSelection(undefined, 'middle'),
				},
				{
					kind: 'action',
					label: 'Bottom edges',
					disabled: !hasSelection,
					run: () => editor.alignSelection(undefined, 'bottom'),
				},
				{ kind: 'separator' },
				{
					kind: 'action',
					label: 'Rotate 90° clockwise',
					disabled: !hasSelection,
					run: () => editor.rotateSelectedBy(90),
				},
				{
					kind: 'action',
					label: 'Rotate 90° counter-clockwise',
					disabled: !hasSelection,
					run: () => editor.rotateSelectedBy(-90),
				},
			],
		},
		{
			id: 'view',
			label: 'View',
			items: [
				{
					kind: 'action',
					label: 'Show grid',
					checked: editor.showGrid,
					run: () => (editor.showGrid = !editor.showGrid),
				},
				{
					kind: 'action',
					label: 'Show rulers',
					shortcut: 'Shift+R',
					checked: editor.showRulers,
					run: () => (editor.showRulers = !editor.showRulers),
				},
				{
					kind: 'action',
					label: 'Snap to grid',
					checked: editor.snapToGrid,
					run: () => (editor.snapToGrid = !editor.snapToGrid),
				},
				{
					kind: 'action',
					label: 'Smart guides',
					checked: editor.smartGuides,
					run: () => (editor.smartGuides = !editor.smartGuides),
				},
				{ kind: 'separator' },
				{
					kind: 'action',
					label: 'Zoom in',
					shortcut: 'Ctrl+=',
					run: () => window.dispatchEvent(new CustomEvent('gl-ui:zoom-in')),
				},
				{
					kind: 'action',
					label: 'Zoom out',
					shortcut: 'Ctrl+-',
					run: () => window.dispatchEvent(new CustomEvent('gl-ui:zoom-out')),
				},
				{
					kind: 'action',
					label: 'Fit on screen',
					run: () => window.dispatchEvent(new CustomEvent('gl-ui:fit-view')),
				},
				{
					kind: 'action',
					label: 'Actual pixels (100%)',
					shortcut: 'Ctrl+0',
					run: () => window.dispatchEvent(new CustomEvent('gl-ui:zoom-reset')),
				},
				{ kind: 'separator' },
				{
					kind: 'action',
					label: 'Play animations',
					checked: editor.animationPreview,
					run: () => (editor.animationPreview = !editor.animationPreview),
				},
			],
		},
		{
			id: 'window',
			label: 'Window',
			items: [
				{
					kind: 'action',
					label: 'Layers panel',
					checked: editor.showLeftSidebar,
					run: () => (editor.showLeftSidebar = !editor.showLeftSidebar),
				},
				{
					kind: 'action',
					label: 'Properties panel',
					checked: editor.showRightSidebar,
					run: () => (editor.showRightSidebar = !editor.showRightSidebar),
				},
				{ kind: 'separator' },
				{
					kind: 'action',
					label: 'Command palette',
					shortcut: 'Ctrl+K',
					run: onCommand,
				},
				{
					kind: 'action',
					label: 'Keyboard shortcuts',
					shortcut: '?',
					run: onShortcuts,
				},
				{ kind: 'separator' },
				{
					kind: 'action',
					label: theme.current === 'dark' ? 'Use light theme' : 'Use dark theme',
					run: () => theme.toggle(),
				},
			],
		},
		{
			id: 'help',
			label: 'Help',
			items: [
				{
					kind: 'action',
					label: 'Keyboard shortcuts',
					shortcut: '?',
					run: onShortcuts,
				},
				{
					kind: 'action',
					label: 'Search commands & components',
					shortcut: 'Ctrl+K',
					run: onCommand,
				},
				{ kind: 'separator' },
				{
					kind: 'action',
					label: `GL UI Designer · ${selectedCount > 0 ? `${selectedCount} selected` : 'Minecraft 1.8.9'}`,
					disabled: true,
					run: () => {},
				},
			],
		},
	]);

	function toggleMenu(id: string) {
		openMenu = openMenu === id ? null : id;
	}

	function openOnHover(id: string) {
		if (openMenu) openMenu = id;
	}

	function runEntry(entry: MenuEntry) {
		if (entry.kind !== 'action' || entry.disabled) return;
		openMenu = null;
		entry.run();
	}

	function handlePointerDown(event: PointerEvent) {
		if (rootEl && !rootEl.contains(event.target as Node)) openMenu = null;
	}

	onMount(() => {
		// Capture Escape before the canvas shortcut handler can treat it as a
		// deselect/cancel action.
		const handleKeyDownCapture = (event: KeyboardEvent) => {
			if (event.key !== 'Escape' || !openMenu) return;
			event.preventDefault();
			event.stopImmediatePropagation();
			openMenu = null;
		};
		window.addEventListener('keydown', handleKeyDownCapture, true);
		return () => window.removeEventListener('keydown', handleKeyDownCapture, true);
	});
</script>

<svelte:window onpointerdown={handlePointerDown} />

<header
	bind:this={rootEl}
	class="relative z-50 flex h-7 shrink-0 select-none items-center border-b border-ps-border bg-ps-menubar px-1.5 text-ps-text"
>
	<div class="flex min-w-0 items-center gap-1">
		<div
			class="mr-1 grid size-4 shrink-0 place-items-center rounded-[2px] bg-ps-accent text-[9px] font-bold leading-none text-ps-accent-foreground"
			aria-hidden="true"
		>
			G
		</div>
		<span class="mr-1 hidden whitespace-nowrap text-[11px] font-semibold tracking-tight sm:inline">
			GL UI Designer
		</span>

		{#each menus as menu (menu.id)}
			<div class="relative">
				<button
					type="button"
					aria-haspopup="menu"
					aria-expanded={openMenu === menu.id}
					class="flex h-5 items-center rounded-[2px] px-1.5 text-[11px] text-ps-text/90 transition-colors hover:bg-ps-hover hover:text-ps-text {openMenu ===
					menu.id
						? 'bg-ps-active text-ps-text'
						: ''}"
					onclick={() => toggleMenu(menu.id)}
					onmouseenter={() => openOnHover(menu.id)}
				>
					{menu.label}
				</button>

				{#if openMenu === menu.id}
					<div class="ps-menu-surface absolute left-0 top-full z-50" role="menu">
						{#each menu.items as entry}
							{#if entry.kind === 'separator'}
								<div class="my-1 h-px bg-ps-border"></div>
							{:else if entry.kind === 'heading'}
								<div
									class="px-2 pb-0.5 pt-1 text-[9px] font-medium uppercase tracking-wider text-ps-muted"
								>
									{entry.label}
								</div>
							{:else}
								<button
									type="button"
									role="menuitem"
									disabled={entry.disabled}
									data-danger={entry.danger ? 'true' : undefined}
									class="ps-menu-item"
									onclick={() => runEntry(entry)}
								>
									<span class="flex size-3 shrink-0 items-center justify-center">
										{#if entry.checked}
											<Check class="size-3" />
										{/if}
									</span>
									<span class="truncate">{entry.label}</span>
									{#if entry.shortcut}
										<span class="ps-menu-shortcut">{entry.shortcut}</span>
									{/if}
								</button>
							{/if}
						{/each}
					</div>
				{/if}
			</div>
		{/each}
	</div>

	<div
		class="pointer-events-none absolute inset-0 hidden items-center justify-center lg:flex"
		aria-hidden="true"
	>
		<span class="flex max-w-[360px] items-center gap-1.5 text-[11px] text-ps-muted">
			<span class="truncate">{editor.documentName}</span>
			{#if editor.unsavedChanges}
				<span class="size-1.5 shrink-0 rounded-full bg-ps-accent"></span>
			{/if}
		</span>
	</div>

	<div class="ml-auto flex shrink-0 items-center gap-2 text-[10px] text-ps-muted">
		{#if editor.saveError}
			<span class="hidden text-red-400 md:inline">Save failed</span>
		{:else if editor.unsavedChanges}
			<span class="hidden md:inline">Unsaved</span>
		{:else if editor.lastSavedAt}
			<span class="hidden md:inline">Saved</span>
		{/if}
		<span class="rounded-[2px] border border-ps-border px-1 py-px font-medium">1.8.9</span>
	</div>
</header>
