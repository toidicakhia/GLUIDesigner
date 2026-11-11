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
</script>

{#snippet layerList(list: UINode[])}
	<ul class="space-y-0.5">
		{#each [...list].reverse() as node (node.id)}
			{@const hasChildren = node.children.length > 0}
			{@const isExpanded = expanded.has(node.id)}
			{@const isSelected = editor.selectedId === node.id}
			<li>
				<div
					class="group/layer relative flex items-center rounded-md border transition-colors {isSelected
						? 'border-border bg-accent text-accent-foreground'
						: 'border-transparent text-foreground hover:bg-accent/60'}"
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
						<button
							onclick={() => editor.selectNode(node.id)}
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
