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
	let rangeAnchorId = $state<string | null>(null);
	let dropTarget = $state<{ id: string; position: 'before' | 'after' | 'inside' } | null>(
		null
	);

	function isContainer(node: UINode): boolean {
		return node.type === 'frame' || node.type === 'panel';
	}

	function handleDragStart(event: DragEvent, node: UINode) {
		if (editor.isNodeLocked(node)) {
			event.preventDefault();
			return;
		}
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
			editor.isNodeLocked(node) ||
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
		if (editor.isNodeLocked(node)) return;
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
		// Clear the id first so the blur that follows Escape does not commit the
		// cancelled value (commitRename no-ops when renamingId is null).
		renamingId = null;
		renameValue = '';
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

	/** Visible rows in display order, used for shift-range selection. */
	function visibleOrder(): UINode[] {
		const order: UINode[] = [];
		const walk = (list: UINode[]) => {
			for (const node of [...list].reverse()) {
				order.push(node);
				if (expanded.has(node.id)) walk(node.children);
			}
		};
		walk(nodes);
		return order;
	}

	function handleSelect(event: MouseEvent, node: UINode) {
		if (!event.shiftKey) {
			// Ctrl/Cmd-click toggles an individual layer in/out of the selection,
			// matching the canvas and the documented multi-select behaviour.
			editor.selectNode(node.id, event.ctrlKey || event.metaKey);
			rangeAnchorId = node.id;
			return;
		}
		const order = visibleOrder();
		const anchorIndex = order.findIndex((item) => item.id === rangeAnchorId);
		const targetIndex = order.findIndex((item) => item.id === node.id);
		if (anchorIndex === -1 || targetIndex === -1) {
			editor.selectNode(node.id, true);
			rangeAnchorId = node.id;
			return;
		}
		const start = Math.min(anchorIndex, targetIndex);
		const end = Math.max(anchorIndex, targetIndex);
		editor.setSelection(order.slice(start, end + 1).map((item) => item.id), node.id);
	}

	// Rename when the canvas asks for it (F2).
	$effect(() => {
		const id = editor.renameRequestId;
		if (!id) return;
		editor.renameRequestId = null;
		const node = editor.findNode(id);
		if (node) startRename(node);
	});
</script>

{#snippet layerList(list: UINode[])}
	<ul class="space-y-0.5">
		{#each [...list].reverse() as node (node.id)}
			{@const hasChildren = node.children.length > 0}
			{@const isExpanded = expanded.has(node.id)}
			{@const isSelected = editor.selectedIds.includes(node.id)}
			{@const isLocked = editor.isNodeLocked(node)}
			{@const isAncestorLocked = editor.hasLockedAncestor(node.id)}
			<li>
				<div
					draggable={!isLocked && renamingId !== node.id}
					ondragstart={(event) => handleDragStart(event, node)}
					ondragover={(event) => handleDragOver(event, node)}
					ondrop={(event) => handleDrop(event, node)}
					ondragend={handleDragEnd}
					role="treeitem"
					tabindex="-1"
					aria-selected={isSelected}
					aria-label={node.name}
					class="group/layer relative flex items-center rounded-md border transition-colors {isSelected
						? 'border-ps-border bg-ps-active text-ps-text'
						: 'border-transparent text-ps-text hover:bg-ps-hover/70'} {dropClass(node)}"
				>
					<button
						onclick={() => onToggleExpanded(node.id)}
						disabled={!hasChildren}
						aria-label={isExpanded ? 'Collapse layer' : 'Expand layer'}
						aria-expanded={hasChildren ? isExpanded : undefined}
						class="flex size-5 shrink-0 items-center justify-center rounded-md text-ps-muted transition-colors hover:text-ps-text disabled:opacity-30"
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
									<div class="flex min-h-6 w-full min-w-0 items-center gap-1.5 py-0.5">
										<NodeIcon type={node.type} class="size-3.5 shrink-0 text-ps-muted" />
										<input
											use:focusRename
											bind:value={renameValue}
											onkeydown={handleRenameKey}
											onblur={commitRename}
											class="h-5 min-w-0 flex-1 rounded-md border border-ps-accent bg-ps-field px-1 text-[11px] text-ps-text outline-none"
											aria-label="Layer name"
										/>
									</div>
								{:else}
									<button
							onclick={(event) => handleSelect(event, node)}
									ondblclick={(event) => {
										event.stopPropagation();
										if (!isLocked) startRename(node);
									}}
									title="Double-click to rename"
							data-layer-select
							class="flex min-h-6 w-full min-w-0 items-center gap-1.5 rounded-md py-0.5 text-left"
						>
							<NodeIcon
								type={node.type}
								class="size-3.5 shrink-0 {node.visible ? 'text-ps-muted' : 'text-ps-muted/50'}"
							/>
							<span
								class="truncate text-[11px] font-medium {node.visible ? '' : 'text-ps-muted line-through'}"
							>
								{node.name}
							</span>
							{#if !node.visible}
								<EyeOff class="size-3 shrink-0 text-ps-muted" />
							{/if}
							{#if isLocked}
								<Lock class="size-3 shrink-0 text-ps-muted" />
							{/if}
							{#if hasChildren}
								<span class="ml-auto shrink-0 font-mono text-[9px] tabular-nums text-ps-muted/60">
									{node.children.length}
								</span>
							{/if}
						</button>
								{/if}
							</div>

					<div class="pointer-events-none absolute right-1 top-1/2 flex -translate-y-1/2 items-center rounded-md bg-ps-active px-0.5 opacity-0 shadow-xs transition-opacity group-hover/layer:pointer-events-auto group-hover/layer:opacity-100 group-focus-within/layer:pointer-events-auto group-focus-within/layer:opacity-100">
						<button
							onclick={() => editor.updateNode(node.id, (target) => (target.visible = !target.visible))}
							class="flex size-4 items-center justify-center rounded-md text-ps-muted transition-colors hover:bg-ps-field hover:text-ps-text"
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
							disabled={isAncestorLocked}
							onclick={() => editor.toggleNodeLock(node.id)}
							class="flex size-4 items-center justify-center rounded-md text-ps-muted transition-colors hover:bg-ps-field hover:text-ps-text disabled:opacity-40 disabled:hover:bg-transparent"
							title={isAncestorLocked
								? 'Locked by parent layer (unlock parent to edit)'
								: node.locked
									? 'Unlock layer'
									: 'Lock layer'}
							aria-label={isAncestorLocked
								? 'Locked by parent layer'
								: node.locked
									? 'Unlock layer'
									: 'Lock layer'}
						>
							{#if isLocked}
								<Lock class="size-3" />
							{:else}
								<Unlock class="size-3" />
							{/if}
						</button>

						<button
							disabled={isLocked}
							onclick={() => editor.duplicateNode(node.id)}
							class="flex size-4 items-center justify-center rounded-md text-ps-muted transition-colors hover:bg-ps-field hover:text-ps-text disabled:opacity-40 disabled:hover:bg-transparent"
							title="Duplicate layer"
							aria-label="Duplicate layer"
						>
							<Copy class="size-3" />
						</button>

						<button
							disabled={isLocked}
							onclick={() => editor.removeNode(node.id)}
							class="flex size-4 items-center justify-center rounded-md text-ps-muted transition-colors hover:bg-ps-field hover:text-destructive disabled:opacity-40 disabled:hover:bg-transparent"
							title="Delete layer"
							aria-label="Delete layer"
						>
							<Trash2 class="size-3" />
						</button>
					</div>
				</div>

				{#if hasChildren && isExpanded}
					<div class="ml-3.5 border-l border-ps-border pl-1.5 pt-0.5">
						{@render layerList(node.children)}
					</div>
				{/if}
			</li>
		{/each}
	</ul>
{/snippet}

{@render layerList(nodes)}
