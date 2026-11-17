<script lang="ts">
	import { tick, type Component } from 'svelte';
	import { editor } from '$lib/stores/editor.svelte';
	import { theme } from '$lib/stores/theme.svelte';
	import { NODE_CATALOG, isNodeTypeHidden } from '$lib/types/nodeCatalog';
	import type { EditorTool, NodeType } from '$lib/types/schema';
	import * as Dialog from '$lib/components/ui/dialog';
	import { Kbd } from '$lib/components/ui/kbd';
	import NodeIcon from '$lib/components/NodeIcon.svelte';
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
		Clock,
		Copy,
		Download,
		Eye,
		FileCode,
		Frame,
		Grid,
		Group,
		Hand,
		History,
		ImageDown,
		Lock,
		Magnet,
		Maximize2,
		Moon,
		MousePointer2,
	Pipette,
		Play,
		Ruler,
		Save,
		Scan,
		Search,
		SendToBack,
		Square,
		Sun,
		Trash2,
		Type,
		Ungroup,
		Unlock,
		Upload,
		ZoomIn,
		Lasso,
	WandSparkles,
} from '@lucide/svelte';
	import {
		exportDocumentJson,
		exportKotlinFile,
		exportJavaFile,
		exportPngFile,
	} from '$lib/utils/exportFiles';
	import { downloadFailedSession } from '$lib/utils/sessionRecovery';

	interface Props {
		open: boolean;
		onImport: () => void;
		onExport: () => void;
	}

	interface Command {
		id: string;
		label: string;
		group: string;
		hint?: string;
		keywords?: string;
		icon?: Component<{ class?: string }>;
		nodeType?: NodeType;
		run: () => void;
	}

	let { open = $bindable(false), onImport, onExport }: Props = $props();

	let query = $state('');
	let activeIndex = $state(0);
	let inputEl = $state<HTMLInputElement | null>(null);

	const toolCommands: {
		id: EditorTool;
		label: string;
		hint: string;
		icon: Component<{ class?: string }>;
	}[] = [
		{ id: 'select', label: 'Move tool', hint: 'V', icon: MousePointer2 },
		{ id: 'hand', label: 'Hand tool', hint: 'H', icon: Hand },
		{ id: 'frame', label: 'Frame tool', hint: 'F', icon: Frame },
		{ id: 'rect', label: 'Rectangle tool', hint: 'R', icon: Square },
		{ id: 'text', label: 'Text tool', hint: 'T', icon: Type },
		{ id: 'eyedropper', label: 'Eyedropper tool', hint: 'I', icon: Pipette },
		{ id: 'lasso', label: 'Lasso tool', hint: 'L', icon: Lasso },
		{ id: 'wand', label: 'Magic wand tool', hint: 'W', icon: WandSparkles },
	];

	const commands = $derived.by<Command[]>(() => {
		const selected = editor.selectedNode;
		const list: Command[] = [];
		const group = (name: string) => (command: Omit<Command, 'group'>): Command => ({
			...command,
			group: name,
		});

		const toolCommand = group('Tools');
		for (const tool of toolCommands) {
			list.push(
				toolCommand({
					id: `tool:${tool.id}`,
					label: tool.label,
					hint: tool.hint,
					keywords: tool.id,
					icon: tool.icon,
					run: () => (editor.activeTool = tool.id),
				})
			);
		}

		const insertCommand = group('Insert');
		for (const type of Object.keys(NODE_CATALOG) as NodeType[]) {
			if (isNodeTypeHidden(type)) continue;
			list.push(
				insertCommand({
					id: `insert:${type}`,
					label: `Add ${NODE_CATALOG[type].label}`,
					nodeType: type,
					keywords: `${type} ${NODE_CATALOG[type].description}`,
					run: () => editor.addNodeSmart(type),
				})
			);
		}

		const arrange = group('Arrange');
		list.push(
			arrange({
				id: 'arrange:select-all',
				label: 'Select all',
				icon: Scan,
				hint: 'Ctrl A',
				run: () => editor.selectAll(),
			})
		);

		if (selected) {
			const selectedTopLevel = editor.topLevelSelectedNodes();
			const canUngroup = selectedTopLevel.some(
				(node) => node.group === true && !node.locked
			);
			const distributableCount = selectedTopLevel.filter((node) => !node.locked).length;
			const allLocked = selectedTopLevel.every((node) => node.locked);
			const alignments: {
				id: string;
				label: string;
				icon: Component<{ class?: string }>;
				hint?: string;
				run: () => void;
			}[] = [
				{ id: 'left', label: 'Align left', icon: AlignStartVertical, run: () => editor.alignSelection('left') },
				{ id: 'hcenter', label: 'Align horizontal center', icon: AlignCenterVertical, run: () => editor.alignSelection('center') },
				{ id: 'right', label: 'Align right', icon: AlignEndVertical, run: () => editor.alignSelection('right') },
				{ id: 'top', label: 'Align top', icon: AlignStartHorizontal, run: () => editor.alignSelection(undefined, 'top') },
				{ id: 'vcenter', label: 'Align vertical center', icon: AlignCenterHorizontal, run: () => editor.alignSelection(undefined, 'middle') },
				{ id: 'bottom', label: 'Align bottom', icon: AlignEndHorizontal, run: () => editor.alignSelection(undefined, 'bottom') },
				...(distributableCount >= 3
					? [
							{ id: 'distribute-h', label: 'Distribute horizontally', icon: AlignHorizontalDistributeCenter, run: () => editor.distributeSelection('horizontal') },
							{ id: 'distribute-v', label: 'Distribute vertically', icon: AlignVerticalDistributeCenter, run: () => editor.distributeSelection('vertical') },
						]
					: []),
				{ id: 'group', label: 'Group selection', icon: Group, hint: 'Ctrl G', run: () => editor.groupSelected() },
				...(canUngroup
					? [{ id: 'ungroup', label: 'Ungroup selection', icon: Ungroup, hint: 'Ctrl Shift G', run: () => editor.ungroupSelected() }]
					: []),
				{ id: 'forward', label: 'Bring forward', icon: ArrowUp, run: () => editor.orderSelection('forward') },
				{ id: 'backward', label: 'Send backward', icon: ArrowDown, run: () => editor.orderSelection('backward') },
				{ id: 'front', label: 'Bring to front', icon: BringToFront, run: () => editor.orderSelection('front') },
				{ id: 'back', label: 'Send to back', icon: SendToBack, run: () => editor.orderSelection('back') },
				{ id: 'duplicate', label: 'Duplicate selection', icon: Copy, hint: 'Ctrl D', run: () => editor.duplicateSelected() },
				{ id: 'delete', label: 'Delete selection', icon: Trash2, hint: 'Del', run: () => editor.removeSelected() },
			];
			for (const item of alignments) {
				list.push(
					arrange({
						id: `arrange:${item.id}`,
						label: item.label,
						icon: item.icon,
						hint: item.hint,
						run: item.run,
					})
				);
			}
			list.push(
				arrange({
					id: 'arrange:lock',
					label: allLocked ? 'Unlock selection' : 'Lock selection',
					icon: allLocked ? Unlock : Lock,
					run: () => editor.toggleSelectionLock(),
				})
			);
		}

		const view = group('View');
		list.push(
			view({
				id: 'view:grid',
				label: editor.showGrid ? 'Hide grid' : 'Show grid',
				icon: Grid,
				run: () => (editor.showGrid = !editor.showGrid),
			}),
			view({
				id: 'view:snap',
				label: editor.snapToGrid ? 'Disable snap to grid' : 'Enable snap to grid',
				icon: Magnet,
				run: () => (editor.snapToGrid = !editor.snapToGrid),
			}),
			view({
				id: 'view:guides',
				label: editor.smartGuides ? 'Disable smart guides' : 'Enable smart guides',
				icon: Scan,
				run: () => (editor.smartGuides = !editor.smartGuides),
			}),
			view({
				id: 'view:rulers',
				label: editor.showRulers ? 'Hide rulers' : 'Show rulers',
				icon: Ruler,
				hint: 'Shift R',
				run: () => (editor.showRulers = !editor.showRulers),
			}),
			view({
				id: 'view:preview',
				label: editor.previewMode ? 'Exit full-screen preview' : 'Enter full-screen preview',
				icon: Eye,
				hint: 'Ctrl Shift P',
				run: () => editor.togglePreview(),
			}),
			view({
				id: 'view:timeline',
				label: editor.timelineOpen
					? 'Hide animation timeline'
					: 'Show animation timeline',
				icon: Clock,
				run: () => editor.toggleTimeline(),
			}),
			view({
				id: 'view:animations',
				label: editor.animationPreview ? 'Pause animations' : 'Play animations',
				icon: Play,
				run: () => editor.toggleAnimations(),
			}),
			view({
				id: 'view:zoom-selection',
				label: 'Zoom to selection',
				icon: Scan,
				hint: 'Shift 2',
				run: () => window.dispatchEvent(new CustomEvent('gl-ui:zoom-to-selection')),
			}),
			view({
				id: 'view:fit',
				label: 'Fit screen',
				icon: Maximize2,
				run: () => window.dispatchEvent(new CustomEvent('gl-ui:fit-view')),
			}),
			view({
				id: 'view:zoom',
				label: 'Reset zoom to 100%',
				icon: ZoomIn,
				hint: 'Ctrl 0',
				run: () => window.dispatchEvent(new CustomEvent('gl-ui:zoom-reset')),
			}),
			view({
				id: 'view:theme',
				label: theme.current === 'dark' ? 'Switch to light theme' : 'Switch to dark theme',
				icon: theme.current === 'dark' ? Sun : Moon,
				run: () => theme.toggle(),
			})
		);

		const documentCommands = group('Document');
		list.push(
			documentCommands({
				id: 'document:save',
				label: 'Save',
				icon: Save,
				hint: 'Ctrl S',
				run: () => editor.saveSession(),
			}),
			...(editor.backupAvailable
				? [
						documentCommands({
							id: 'document:restore-backup',
							label: 'Restore session backup',
							icon: History,
							run: () => {
								const error = editor.restoreBackupSession();
								if (error) editor.sessionWarning = error;
							},
						}),
					]
				: []),
			...(editor.failedSessionAvailable
				? [
						documentCommands({
							id: 'document:download-failed-session',
							label: 'Download failed session copy',
							icon: Download,
							run: () => downloadFailedSession(editor.failedSessionRaw()),
						}),
					]
				: []),
			documentCommands({
				id: 'document:import',
				label: 'Import document…',
				icon: Upload,
				hint: 'Ctrl O',
				run: onImport,
			}),
			documentCommands({
				id: 'document:export',
				label: 'Export code or PNG…',
				icon: Download,
				hint: 'Ctrl E',
				run: onExport,
			}),
			documentCommands({
				id: 'document:export-kt',
				label: 'Export: Kotlin screen (.kt)',
				icon: FileCode,
				keywords: 'kotlin nanovg code export download',
				run: exportKotlinFile,
			}),
			documentCommands({
				id: 'document:export-java',
				label: 'Export: Java GuiScreen (.java)',
				icon: FileCode,
				keywords: 'java opengl minecraft code export download',
				run: exportJavaFile,
			}),
			documentCommands({
				id: 'document:export-json',
				label: 'Export: Document JSON (.json)',
				icon: Download,
				keywords: 'json document backup export download',
				run: exportDocumentJson,
			}),
			documentCommands({
				id: 'document:export-png',
				label: 'Export: Rendered PNG (.png)',
				icon: ImageDown,
				keywords: 'png image picture screenshot export download',
				run: () => void exportPngFile(),
			})
		);

		return list;
	});

	const filtered = $derived.by(() => {
		const needle = query.trim().toLowerCase();
		if (!needle) return commands;
		return commands.filter((command) =>
			`${command.label} ${command.group} ${command.keywords ?? ''}`
				.toLowerCase()
				.includes(needle)
		);
	});

	$effect(() => {
		if (!open) return;
		query = '';
		activeIndex = 0;
		tick().then(() => inputEl?.focus());
	});

	$effect(() => {
		void query;
		activeIndex = 0;
	});

	$effect(() => {
		if (!open) return;
		const index = Math.min(activeIndex, Math.max(0, filtered.length - 1));
		tick().then(() => {
			document
				.querySelector(`[data-command-index="${index}"]`)
				?.scrollIntoView({ block: 'nearest' });
		});
	});

	function move(delta: number) {
		if (filtered.length === 0) return;
		activeIndex = (activeIndex + delta + filtered.length) % filtered.length;
	}

	function execute(command: Command | undefined) {
		if (!command) return;
		open = false;
		window.setTimeout(() => command.run(), 0);
	}

	function handleKeydown(e: KeyboardEvent) {
		if (e.key === 'ArrowDown') {
			e.preventDefault();
			move(1);
		} else if (e.key === 'ArrowUp') {
			e.preventDefault();
			move(-1);
		} else if (e.key === 'Enter') {
			e.preventDefault();
			execute(filtered[activeIndex]);
		} else if (e.key === 'Home') {
			e.preventDefault();
			activeIndex = 0;
		} else if (e.key === 'End') {
			e.preventDefault();
			activeIndex = Math.max(0, filtered.length - 1);
		}
	}
</script>

<Dialog.Root bind:open>
	<Dialog.Content
		class="top-[16%] max-w-xl translate-y-0 gap-0 overflow-hidden p-0 sm:max-w-xl"
		showCloseButton={false}
	>
		<div class="flex items-center gap-2.5 border-b border-border px-3">
			<Search class="size-4 shrink-0 text-muted-foreground" />
			<input
				bind:this={inputEl}
				bind:value={query}
				onkeydown={handleKeydown}
				placeholder="Search commands, components and actions…"
				class="h-12 min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
				aria-label="Search commands"
			/>
			<Kbd class="shrink-0">Esc</Kbd>
		</div>

		<div class="max-h-[56vh] overflow-y-auto p-1.5" role="listbox" aria-label="Commands">
			{#if filtered.length === 0}
				<div class="flex flex-col items-center gap-1 px-4 py-10 text-center">
					<p class="text-xs font-medium text-foreground">No commands found</p>
					<p class="text-[11px] text-muted-foreground">Try “rect”, “ruler”, “align” or “export”.</p>
				</div>
			{:else}
				{#each filtered as command, index (command.id)}
					{#if index === 0 || filtered[index - 1].group !== command.group}
						<div class="px-2 pb-1 pt-2 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
							{command.group}
						</div>
					{/if}
					<button
						role="option"
						aria-selected={index === activeIndex}
						data-command-index={index}
						onclick={() => execute(command)}
						onmouseenter={() => (activeIndex = index)}
						class="flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left transition-colors {index ===
						activeIndex
							? 'bg-accent text-accent-foreground'
							: 'text-foreground hover:bg-accent/60'}"
					>
						<span class="flex size-6 shrink-0 items-center justify-center rounded-md border border-border bg-background/60 text-muted-foreground">
							{#if command.nodeType}
								<NodeIcon type={command.nodeType} class="size-3.5" />
							{:else if command.icon}
								<command.icon class="size-3.5" />
							{/if}
						</span>
						<span class="min-w-0 flex-1 truncate text-xs">{command.label}</span>
						{#if command.hint}
							<Kbd class="shrink-0">{command.hint}</Kbd>
						{/if}
					</button>
				{/each}
			{/if}
		</div>

		<div class="flex items-center gap-3 border-t border-border px-3 py-2 text-[10px] text-muted-foreground">
			<span class="flex items-center gap-1"><Kbd>↑</Kbd><Kbd>↓</Kbd> navigate</span>
			<span class="flex items-center gap-1"><Kbd>↵</Kbd> run</span>
			<span class="ml-auto">{filtered.length} commands</span>
		</div>
	</Dialog.Content>
</Dialog.Root>
