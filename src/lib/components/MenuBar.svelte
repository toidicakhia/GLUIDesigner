<script lang="ts">
	import { editor } from '$lib/stores/editor.svelte';
	import { theme } from '$lib/stores/theme.svelte';
	import {
		exportDocumentJson,
		exportKotlinFile,
		exportJavaFile,
		exportPngFile,
	exportAllFramesPng,
	} from '$lib/utils/exportFiles';
	import { downloadFailedSession } from '$lib/utils/sessionRecovery';
	import { NODE_CATALOG, PALETTE_GROUPS } from '$lib/types/nodeCatalog';
	import { PRESET_TEMPLATES } from '$lib/templates/presets';
	import Button from '$lib/components/ui/button/button.svelte';
	import * as DropdownMenu from '$lib/components/ui/dropdown-menu';

	interface Props {
		onImport: () => void;
		onExport: () => void;
		onShortcuts: () => void;
		onNew: () => void;
		onClear: () => void;
		onReset: () => void;
		onRename: () => void;
		onSave: () => void;
		onDownload: () => void;
		onCommand: () => void;
	}

	let {
		onImport,
		onExport,
		onShortcuts,
		onNew,
		onClear,
		onReset,
		onRename,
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
		  }
		| {
				kind: 'submenu';
				label: string;
				items: MenuEntry[];
		  };

	interface Menu {
		id: string;
		label: string;
		items: MenuEntry[];
	}

	const hasSelection = $derived(editor.selectedIds.length > 0);
	const selectedCount = $derived(editor.selectedIds.length);
	const canUngroup = $derived(
		editor.topLevelSelectedNodes().some((node) => node.group === true && !node.locked)
	);
	const isAllLocked = $derived(
		hasSelection && editor.topLevelSelectedNodes().every((node) => node.locked)
	);
	const isAllVisible = $derived(
		hasSelection && editor.topLevelSelectedNodes().every((node) => node.visible)
	);
	let openMenu = $state<string | null>(null);

	function handleMenuOpenChange(id: string, open: boolean) {
		if (open) openMenu = id;
		else if (openMenu === id) openMenu = null;
	}

	function handleMenuHover(id: string) {
		if (openMenu && openMenu !== id) openMenu = id;
	}

	const REPO_URL = 'https://github.com/BlossomEntertainmentStudios/gl-ui-designer';

	function restoreBackup() {
		const error = editor.restoreBackupSession();
		if (error) editor.sessionWarning = error;
	}

	function openExternal(url: string) {
		window.open(url, '_blank', 'noopener,noreferrer');
	}

	function buildInsertItems(): MenuEntry[] {
		const items: MenuEntry[] = [];
		for (const group of PALETTE_GROUPS) {
			items.push({ kind: 'heading', label: group.title });
			for (const type of group.types) {
				items.push({
					kind: 'action',
					label: `Add ${NODE_CATALOG[type].label}`,
					run: () => editor.addNodeSmart(type),
				});
			}
			if (group !== PALETTE_GROUPS[PALETTE_GROUPS.length - 1]) {
				items.push({ kind: 'separator' });
			}
		}
		items.push(
			{ kind: 'separator' },
			{
				kind: 'submenu',
				label: 'Preset templates',
				items: PRESET_TEMPLATES.map((template) => ({
					kind: 'action' as const,
					label: template.name,
					run: () => editor.addTemplate(template.id),
				})),
			}
		);
		return items;
	}

	const menus = $derived.by<Menu[]>(() => {
		const recoveryItems: MenuEntry[] = [];
		if (editor.backupAvailable) {
			recoveryItems.push({ kind: 'action', label: 'Restore session backup', run: restoreBackup });
		}
		if (editor.failedSessionAvailable) {
			recoveryItems.push({
				kind: 'action',
				label: 'Download failed session copy',
				run: () => downloadFailedSession(editor.failedSessionRaw()),
			});
		}

		return [
		{
			id: 'file',
			label: 'File',
			items: [
				{ kind: 'action', label: 'New', shortcut: 'Ctrl+N', run: onNew },
				{ kind: 'action', label: 'Import document…', shortcut: 'Ctrl+O', run: onImport },
				{ kind: 'separator' },
				{ kind: 'action', label: 'Save', shortcut: 'Ctrl+S', run: onSave },
				{ kind: 'action', label: 'Download document JSON', run: onDownload },
				{ kind: 'action', label: 'Rename document…', run: onRename },
				{ kind: 'separator' },
				{ kind: 'action', label: 'Export…', shortcut: 'Ctrl+E', run: onExport },
				{
					kind: 'submenu',
					label: 'Export to file',
					items: [
						{ kind: 'action', label: 'Kotlin screen (.kt)', run: () => void exportKotlinFile() },
						{ kind: 'action', label: 'Java GuiScreen (.java)', run: () => void exportJavaFile() },
						{ kind: 'action', label: 'Document JSON (.json)', run: exportDocumentJson },
						{ kind: 'action', label: 'Rendered PNG (.png)', run: () => void exportPngFile() },
						{ kind: 'action', label: 'All frames as PNG (batch)', run: () => void exportAllFramesPng() },
					],
				},
				...(recoveryItems.length > 0
					? [{ kind: 'separator' as const }, ...recoveryItems]
					: []),
				{ kind: 'separator' },
				{
					kind: 'action',
					label: 'Reset to starter template…',
					run: onReset,
				},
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
					shortcut: 'Ctrl+Shift+Z / Ctrl+Y',
					disabled: !editor.canRedo,
					run: () => editor.redo(),
				},
				{ kind: 'separator' },
				{
					kind: 'action',
					label: 'Cut',
					shortcut: 'Ctrl+X',
					disabled: !editor.hasEditableSelection,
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
					disabled: !editor.hasClipboard,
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
					label: 'Rename layer',
					shortcut: 'F2',
					disabled: !editor.selectedId,
					run: () => {
						if (editor.selectedId) editor.requestRename(editor.selectedId);
					},
				},
				{
					kind: 'action',
					label: 'Copy style',
					disabled: !hasSelection,
					run: () => editor.copyStyle(),
				},
				{
					kind: 'action',
					label: 'Paste style',
					disabled: !hasSelection || !editor.hasStyleClipboard,
					run: () => editor.pasteStyle(),
				},
				{
					kind: 'action',
					label: 'Delete',
					shortcut: 'Del',
					danger: true,
					disabled: !hasSelection,
					run: () => editor.removeSelected(),
				},
				{ kind: 'separator' },
				{
					kind: 'action',
					label: 'Select all',
					shortcut: 'Ctrl+A',
					run: () => editor.selectAll(),
				},
			],
		},
		{
			id: 'insert',
			label: 'Insert',
			items: buildInsertItems(),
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
					shortcut: 'Ctrl+Shift+L',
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
				{ kind: 'heading', label: 'Align to screen' },
				{
					kind: 'action',
					label: 'Left edges',
					disabled: !hasSelection,
					run: () => editor.alignSelection('left', undefined, 'screen'),
				},
				{
					kind: 'action',
					label: 'Horizontal centers',
					disabled: !hasSelection,
					run: () => editor.alignSelection('center', undefined, 'screen'),
				},
				{
					kind: 'action',
					label: 'Right edges',
					disabled: !hasSelection,
					run: () => editor.alignSelection('right', undefined, 'screen'),
				},
				{
					kind: 'action',
					label: 'Top edges',
					disabled: !hasSelection,
					run: () => editor.alignSelection(undefined, 'top', 'screen'),
				},
				{
					kind: 'action',
					label: 'Vertical centers',
					disabled: !hasSelection,
					run: () => editor.alignSelection(undefined, 'middle', 'screen'),
				},
				{
					kind: 'action',
					label: 'Bottom edges',
					disabled: !hasSelection,
					run: () => editor.alignSelection(undefined, 'bottom', 'screen'),
				},
				{ kind: 'separator' },
				{ kind: 'heading', label: 'Distribute' },
				{
					kind: 'action',
					label: 'Horizontally',
					disabled: selectedCount < 3,
					run: () => editor.distributeSelection('horizontal'),
				},
				{
					kind: 'action',
					label: 'Vertically',
					disabled: selectedCount < 3,
					run: () => editor.distributeSelection('vertical'),
				},
				{ kind: 'separator' },
				{
					kind: 'action',
					label: 'Stagger animations',
					disabled: selectedCount < 2,
					run: () => editor.staggerAnimations(100),
				},
				{ kind: 'separator' },
				{
					kind: 'action',
					label: 'Flip horizontally',
					disabled: !hasSelection,
					run: () => editor.flipSelection('horizontal'),
				},
				{
					kind: 'action',
					label: 'Flip vertically',
					disabled: !hasSelection,
					run: () => editor.flipSelection('vertical'),
				},
				{
					kind: 'action',
					label: 'Reset transform',
					disabled: !hasSelection,
					run: () => editor.resetTransform(),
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
				{
					kind: 'action',
					label: 'Clear ruler guides',
					disabled: editor.persistentGuides.x.length === 0 && editor.persistentGuides.y.length === 0,
					run: () => editor.clearPersistentGuides(),
				},
				{
					kind: 'action',
					label: 'Preview',
					shortcut: 'Ctrl+Shift+P',
					checked: editor.previewMode,
					run: () => editor.togglePreview(),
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
					label: 'Zoom to selection',
					shortcut: 'Shift+2',
					disabled: !hasSelection,
					run: () => window.dispatchEvent(new CustomEvent('gl-ui:zoom-to-selection')),
				},
				{
					kind: 'action',
					label: 'Actual pixels (100%)',
					shortcut: 'Ctrl+0 / Ctrl+1',
					run: () => window.dispatchEvent(new CustomEvent('gl-ui:zoom-reset')),
				},
				{ kind: 'separator' },
				{
					kind: 'action',
					label: 'Animation timeline',
					checked: editor.timelineOpen,
					run: () => editor.toggleTimeline(),
				},
				{
					kind: 'action',
					label: 'Play animations',
					checked: editor.animationPreview,
					run: () => editor.toggleAnimations(),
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
					label: 'History & snapshots',
					checked: editor.showHistoryPanel,
					run: () => (editor.showHistoryPanel = !editor.showHistoryPanel),
				},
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
					label: 'Documentation (README)',
					run: () => openExternal(`${REPO_URL}#readme`),
				},
				{
					kind: 'action',
					label: 'View source on GitHub',
					run: () => openExternal(REPO_URL),
				},
				{
					kind: 'action',
					label: 'Report an issue',
					run: () => openExternal(`${REPO_URL}/issues/new`),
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
		];
	});
</script>

<header
	class="relative z-50 flex h-7 shrink-0 select-none items-center border-b border-ps-border bg-ps-menubar px-1.5 text-ps-text"
>
	<div class="flex min-w-0 items-center gap-1">
		<div
			class="mr-1 grid size-4 shrink-0 place-items-center rounded-md bg-ps-accent text-[9px] font-bold leading-none text-ps-accent-foreground"
			aria-hidden="true"
		>
			G
		</div>
		<span class="mr-1 hidden whitespace-nowrap text-[11px] font-semibold tracking-tight sm:inline">
			GL UI Designer
		</span>

		{#each menus as menu (menu.id)}
			<DropdownMenu.Root
				open={openMenu === menu.id}
				onOpenChange={(open) => handleMenuOpenChange(menu.id, open)}
			>
				<DropdownMenu.Trigger>
					{#snippet child({ props })}
						<Button
							{...props}
							onpointerenter={() => handleMenuHover(menu.id)}
							variant="ghost"
							size="sm"
							class="h-5 rounded-md px-1.5 text-[11px] font-normal text-ps-text/90 hover:bg-ps-hover hover:text-ps-text data-[state=open]:bg-ps-active data-[state=open]:text-ps-text"
						>
							{menu.label}
						</Button>
					{/snippet}
				</DropdownMenu.Trigger>

				<DropdownMenu.Content
					align="start"
					sideOffset={0}
					class="ps-menu-surface !w-auto outline-none ring-0"
				>
					{#each menu.items as entry}
						{#if entry.kind === 'separator'}
							<DropdownMenu.Separator class="bg-ps-border" />
						{:else if entry.kind === 'heading'}
							<DropdownMenu.Label
								class="px-2 pb-0.5 pt-1 text-[9px] font-medium uppercase tracking-wider text-ps-muted"
							>
								{entry.label}
							</DropdownMenu.Label>
						{:else if entry.kind === 'submenu'}
							<DropdownMenu.Sub>
								<DropdownMenu.SubTrigger class="ps-menu-item text-[11px]">
									<span class="truncate">{entry.label}</span>
								</DropdownMenu.SubTrigger>
								<DropdownMenu.SubContent class="ps-menu-surface !w-auto outline-none ring-0">
									{#each entry.items as subEntry}
										{#if subEntry.kind === 'separator'}
											<DropdownMenu.Separator class="bg-ps-border" />
										{:else if subEntry.kind === 'heading'}
											<DropdownMenu.Label
												class="px-2 pb-0.5 pt-1 text-[9px] font-medium uppercase tracking-wider text-ps-muted"
											>
												{subEntry.label}
											</DropdownMenu.Label>
										{:else if subEntry.kind === 'action'}
											<DropdownMenu.Item
												disabled={subEntry.disabled}
												variant={subEntry.danger ? 'destructive' : 'default'}
												class="ps-menu-item text-[11px] {subEntry.danger ? 'font-medium' : ''}"
												onSelect={() => subEntry.run()}
											>
												<span class="truncate">{subEntry.label}</span>
												{#if subEntry.shortcut}
													<DropdownMenu.Shortcut class="ps-menu-shortcut text-[10px]">
														{subEntry.shortcut}
													</DropdownMenu.Shortcut>
												{/if}
											</DropdownMenu.Item>
										{/if}
									{/each}
								</DropdownMenu.SubContent>
							</DropdownMenu.Sub>
						{:else if entry.checked !== undefined}
							<DropdownMenu.CheckboxItem
								checked={entry.checked}
								closeOnSelect
								onCheckedChange={() => entry.run()}
								class="ps-menu-item pr-8 text-[11px]"
							>
								<span class="truncate">{entry.label}</span>
								{#if entry.shortcut}
									<DropdownMenu.Shortcut class="ps-menu-shortcut text-[10px]">
										{entry.shortcut}
									</DropdownMenu.Shortcut>
								{/if}
							</DropdownMenu.CheckboxItem>
						{:else}
							<DropdownMenu.Item
								disabled={entry.disabled}
								variant={entry.danger ? 'destructive' : 'default'}
								class="ps-menu-item text-[11px] {entry.danger ? 'font-medium' : ''}"
								onSelect={() => entry.run()}
							>
								<span class="truncate">{entry.label}</span>
								{#if entry.shortcut}
									<DropdownMenu.Shortcut class="ps-menu-shortcut text-[10px]">
										{entry.shortcut}
									</DropdownMenu.Shortcut>
								{/if}
							</DropdownMenu.Item>
						{/if}
					{/each}
				</DropdownMenu.Content>
			</DropdownMenu.Root>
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
			<span class="hidden font-medium text-ps-text md:inline">Save failed</span>
		{:else if editor.unsavedChanges}
			<span class="hidden md:inline">Unsaved</span>
		{:else if editor.lastSavedAt}
			<span class="hidden md:inline">Saved</span>
		{/if}
		<span class="rounded-md border border-ps-border px-1.5 py-px font-medium">1.8.9</span>
	</div>
</header>
