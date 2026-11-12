<script lang="ts">
	import { editor } from '$lib/stores/editor.svelte';
	import type { UINode } from '$lib/types/schema';
	import NodeIcon from '$lib/components/NodeIcon.svelte';
	import {
		ChevronRight,
		Copy,
		Eye,
		EyeOff,
		Lock,
		Trash2,
		Unlock,
	} from '@lucide/svelte';

	interface Props {
		nodes: UINode[];
		expanded: Set<string>;
		onToggleExpanded: (id: string) => void;
	}

	let { nodes, expanded, onToggleExpanded }: Props = $props();

	let renamingId = $state<string | null>(null);
	let renameValue = $state('');
	let dragId = $state<string | null>(null);
	let dropTarget = $state<{ id: string; position: 'before' | 'after' | 'inside' } | null>(
		null
	);

	function isContainer(node: UINode): boolean {
		return node.type === 'frame' || node.type === 'panel';
	}

	function handleDragStart(event: DragEvent, node: UINode) {
		dragId = node.id;
		if (event.dataTransfer) {
			event.dataTransfer.effectAllowed = 'move';
			event.dataTransfer.setData('text/plain', node.id);
		}
	}

	function handleDragOver(event: DragEvent, node: UINode) {
		if (
			!dragId ||
			dragId === node.id ||
			node.locked ||
			editor.isDescendant(dragId, node.id)
		) {
			dropTarget = null;
			return;
		}
		event.preventDefault();
		const row = event.currentTarget as HTMLElement;
		const rect = row.getBoundingClientRect();
		const ratio = rect.height > 0 ? (event.clientY - rect.top) / rect.height : 0.5;
		let position: 'before' | 'after' | 'inside';
		if (isContainer(node) && ratio > 0.3 && ratio < 0.7) {
			position = 'inside';
		} else {
			position = ratio < 0.5 ? 'before' : 'after';
		}
		dropTarget = { id: node.id, position };
		if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
	}

	function handleDrop(event: DragEvent, node: UINode) {
		event.preventDefault();
		const dragged = dragId;
		const target = dropTarget;
		dragId = null;
		dropTarget = null;
		if (!dragged || !target || target.id !== node.id) return;

		if (target.position === 'inside') {
			editor.reparentNode(dragged, node.id, node.children.length);
			return;
		}

		const location = editor.findParent(node.id);
		if (!location) return;
		const parentId = location.parent?.id ?? null;
		// The layer list is reversed for display: visually "before" a row means
		// a higher paint index than that row.
		const index = target.position === 'before' ? location.index + 1 : location.index;
		editor.reparentNode(dragged, parentId, index);
	}

	function handleDragEnd() {
		dragId = null;
		dropTarget = null;
	}

	function dropClass(node: UINode): string {
		if (!dropTarget || dropTarget.id !== node.id) return '';
		if (dropTarget.position === 'inside') return 'ring-2 ring-ring ring-inset';
		if (dropTarget.position === 'before') return 'border-t-2 border-t-ring';
		return 'border-b-2 border-b-ring';
	}

	function startRename(node: UINode) {
		renamingId = node.id;
		renameValue = node.name;
	}

	function commitRename() {
		const id = renamingId;
		if (!id) return;
		const value = renameValue.trim();
		if (value) editor.updateNode(id, (target) => (target.name = value));
		renamingId = null;
	}

	function cancelRename() {
		renamingId = null;
	}

	function focusRename(node: HTMLInputElement) {
		node.focus();
		node.select();
	}

	function handleRenameKey(event: KeyboardEvent) {
		if (event.key === 'Enter') {
			event.preventDefault();
			commitRename();
		} else if (event.key === 'Escape') {
			event.preventDefault();
			cancelRename();
		}
	}
</script>

{#snippet layerList(list: UINode[])}
	<ul class="space-y-0.5">
		{#each [...list].reverse() as node (node.id)}
			{@const hasChildren = node.children.length > 0}
			{@const isExpanded = expanded.has(node.id)}
			{@const isSelected = editor.selectedIds.includes(node.id)}
			<li>
				<div
					draggable={!node.locked && renamingId !== node.id}
					ondragstart={(event) => handleDragStart(event, node)}
					ondragover={(event) => handleDragOver(event, node)}
					ondrop={(event) => handleDrop(event, node)}
					ondragend={handleDragEnd}
					role="treeitem"
					tabindex="-1"
					aria-selected={isSelected}
					aria-label={node.name}
					class="group/layer relative flex items-center rounded-md border transition-colors {isSelected
						? 'border-border bg-accent text-accent-foreground'
						: 'border-transparent text-foreground hover:bg-accent/60'} {dropClass(node)}"
				>
					<button
						onclick={() => onToggleExpanded(node.id)}
						disabled={!hasChildren}
						aria-label={isExpanded ? 'Collapse layer' : 'Expand layer'}
						aria-expanded={hasChildren ? isExpanded : undefined}
						class="flex size-6 shrink-0 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:text-foreground disabled:opacity-30"
					>
						{#if hasChildren}
							<ChevronRight
								class="size-3 transition-transform {isExpanded ? 'rotate-90' : ''}"
							/>
						{:else}
							<span class="size-3"></span>
						{/if}
					</button>

					<div class="min-w-0 flex-1 pr-1 transition-[padding] group-hover/layer:pr-[5.25rem] group-focus-within/layer:pr-[5.25rem]">
								{#if renamingId === node.id}
									<div class="flex min-h-7 w-full min-w-0 items-center gap-1.5 py-1">
										<NodeIcon type={node.type} class="size-3.5 shrink-0 text-muted-foreground" />
										<input
											use:focusRename
											bind:value={renameValue}
											onkeydown={handleRenameKey}
											onblur={commitRename}
											class="h-6 min-w-0 flex-1 rounded-sm border border-ring bg-background px-1 text-xs text-foreground outline-none"
											aria-label="Layer name"
										/>
									</div>
								{:else}
									<button
							onclick={(event) => {
								if (event.shiftKey || event.metaKey || event.ctrlKey) {
									editor.selectNode(node.id, true);
								} else {
									editor.selectNode(node.id);
								}
							}}
									ondblclick={(event) => {
										event.stopPropagation();
										startRename(node);
									}}
									title="Double-click to rename"
							data-layer-select
							class="flex min-h-7 w-full min-w-0 items-center gap-1.5 rounded-sm py-1.5 text-left"
						>
							<NodeIcon
								type={node.type}
								class="size-3.5 shrink-0 {node.visible ? 'text-muted-foreground' : 'text-muted-foreground/50'}"
							/>
							<span
								class="truncate text-xs font-medium {node.visible ? '' : 'text-muted-foreground line-through'}"
							>
								{node.name}
							</span>
							{#if !node.visible}
								<EyeOff class="size-3 shrink-0 text-muted-foreground" />
							{/if}
							{#if node.locked}
								<Lock class="size-3 shrink-0 text-muted-foreground" />
							{/if}
							{#if hasChildren}
								<span class="ml-auto shrink-0 font-mono text-[10px] tabular-nums text-muted-foreground/60">
									{node.children.length}
								</span>
							{/if}
						</button>
								{/if}
							</div>

					<div class="pointer-events-none absolute right-1 top-1/2 flex -translate-y-1/2 items-center rounded-md bg-accent px-0.5 opacity-0 shadow-xs transition-opacity group-hover/layer:pointer-events-auto group-hover/layer:opacity-100 group-focus-within/layer:pointer-events-auto group-focus-within/layer:opacity-100">
						<button
							onclick={() => editor.updateNode(node.id, (target) => (target.visible = !target.visible))}
							class="flex size-5 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
							title={node.visible ? 'Hide layer' : 'Show layer'}
							aria-label={node.visible ? 'Hide layer' : 'Show layer'}
						>
							{#if node.visible}
								<Eye class="size-3" />
							{:else}
								<EyeOff class="size-3 text-destructive" />
							{/if}
						</button>

						<button
							onclick={() => editor.updateNode(node.id, (target) => (target.locked = !target.locked))}
							class="flex size-5 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
							title={node.locked ? 'Unlock layer' : 'Lock layer'}
							aria-label={node.locked ? 'Unlock layer' : 'Lock layer'}
						>
							{#if node.locked}
								<Lock class="size-3" />
							{:else}
								<Unlock class="size-3" />
							{/if}
						</button>

						<button
							onclick={() => editor.duplicateNode(node.id)}
							class="flex size-5 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
							title="Duplicate layer"
							aria-label="Duplicate layer"
						>
							<Copy class="size-3" />
						</button>

						<button
							onclick={() => editor.removeNode(node.id)}
							class="flex size-5 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:bg-background hover:text-destructive"
							title="Delete layer"
							aria-label="Delete layer"
						>
							<Trash2 class="size-3" />
						</button>
					</div>
				</div>

				{#if hasChildren && isExpanded}
					<div class="ml-4 border-l border-border pl-1.5 pt-0.5">
						{@render layerList(node.children)}
					</div>
				{/if}
			</li>
		{/each}
	</ul>
{/snippet}

{@render layerList(nodes)}
