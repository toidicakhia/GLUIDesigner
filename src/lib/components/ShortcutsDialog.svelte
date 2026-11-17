<script lang="ts">
	import * as Dialog from '$lib/components/ui/dialog';
	import { Kbd } from '$lib/components/ui/kbd';
	import Button from '$lib/components/ui/button/button.svelte';
	import { Keyboard } from '@lucide/svelte';

	interface Props {
		open: boolean;
	}

	let { open = $bindable(false) }: Props = $props();

	const groups: { title: string; items: { label: string; keys: string[] }[] }[] = [
		{
			title: 'Canvas',
			items: [
				{ label: 'Pan', keys: ['Space + Drag', 'Middle drag', 'Alt + drag canvas'] },
				{ label: 'Zoom at cursor', keys: ['Scroll'] },
				{ label: 'Zoom in / out', keys: ['Ctrl +', 'Ctrl -'] },
				{ label: 'Reset zoom to 100%', keys: ['Ctrl 0', 'Ctrl 1'] },
				{ label: 'Zoom to selection', keys: ['Shift 2'] },
				{ label: 'Keep aspect ratio while resizing', keys: ['Shift + drag handle'] },
				{ label: 'Resize from the centre', keys: ['Alt + drag handle'] },
			],
		},
		{
			title: 'Tools',
			items: [
				{ label: 'Move / Hand', keys: ['V', 'H'] },
				{ label: 'Frame / Rectangle / Text', keys: ['F', 'R', 'T'] },
				{ label: 'Eyedropper / Lasso / Magic wand', keys: ['I', 'L', 'W'] },
				{ label: 'Toggle rulers', keys: ['Ctrl R', 'Shift R'] },
			],
		},
		{
			title: 'Editing',
			items: [
				{ label: 'Undo', keys: ['Ctrl Z'] },
				{ label: 'Redo', keys: ['Ctrl Shift Z', 'Ctrl Y'] },
				{ label: 'Select all', keys: ['Ctrl A'] },
				{ label: 'Group / Ungroup', keys: ['Ctrl G', 'Ctrl Shift G'] },
				{ label: 'Duplicate', keys: ['Ctrl D'] },
				{ label: 'Duplicate by dragging', keys: ['Alt + drag layer'] },
				{ label: 'Copy / Cut / Paste', keys: ['Ctrl C', 'Ctrl X', 'Ctrl V'] },
				{ label: 'Lock / unlock layers', keys: ['Ctrl Shift L'] },
				{ label: 'Delete selection', keys: ['Delete', 'Backspace'] },
				{ label: 'Nudge 1px / 5px', keys: ['Arrows', 'Shift Arrows'] },
				{ label: 'Forward / backward', keys: ['Ctrl ]', 'Ctrl ['] },
				{ label: 'Rename layer', keys: ['F2'] },
			],
		},
		{
			title: 'Document',
			items: [
				{ label: 'New document', keys: ['Ctrl N'] },
				{ label: 'Save', keys: ['Ctrl S'] },
				{ label: 'Import document', keys: ['Ctrl O'] },
				{ label: 'Export code or PNG', keys: ['Ctrl E'] },
				{ label: 'Command palette', keys: ['Ctrl K'] },
				{ label: 'Preview / exit preview', keys: ['Ctrl Shift P', 'Esc'] },
				{ label: 'This shortcut sheet', keys: ['?'] },
				{ label: 'Deselect / cancel tool', keys: ['Esc'] },
			],
		},
		{
			title: 'Animation timeline (when focused)',
			items: [
				{ label: 'Play / pause', keys: ['Space'] },
				{ label: 'Seek 50ms / 250ms', keys: ['Left / Right', 'Shift Left / Right'] },
				{ label: 'Delete / duplicate keyframe', keys: ['Delete', 'Ctrl D'] },
			],
		},
	];
</script>

<Dialog.Root bind:open>
	<Dialog.Content class="flex max-h-[85vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-lg">
		<Dialog.Header class="shrink-0 gap-1 border-b border-border p-4 pr-12">
			<Dialog.Title class="flex items-center gap-2 text-sm font-medium">
				<Keyboard class="size-4 text-muted-foreground" />
				Keyboard shortcuts
			</Dialog.Title>
			<Dialog.Description class="text-xs">
				On macOS, use ⌘ in place of Ctrl. Shortcuts are disabled while typing in a field.
			</Dialog.Description>
		</Dialog.Header>

		<div class="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
			{#each groups as group (group.title)}
				<section class="space-y-2">
					<h3 class="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
						{group.title}
					</h3>
					<dl class="space-y-1.5">
						{#each group.items as item (item.label)}
							<div class="flex items-center justify-between gap-3 rounded-md px-1 py-0.5">
								<dt class="min-w-0 flex-1 text-xs text-foreground">{item.label}</dt>
								<dd class="flex shrink-0 flex-wrap items-center justify-end gap-1">
									{#each item.keys as key (key)}
										<Kbd>{key}</Kbd>
									{/each}
								</dd>
							</div>
						{/each}
					</dl>
				</section>
			{/each}
		</div>

		<Dialog.Footer class="m-0 shrink-0 gap-2 border-t px-4 py-3">
			<Dialog.Close>
				{#snippet child({ props })}
					<Button variant="outline" size="sm" class="h-8 text-xs" {...props}>Close</Button>
				{/snippet}
			</Dialog.Close>
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>
