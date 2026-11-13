<script lang="ts">
	import type { Component } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import { editor } from '$lib/stores/editor.svelte';
	import { PALETTE_GROUPS, NODE_CATALOG } from '$lib/types/nodeCatalog';
	import type { NodeType, UINode } from '$lib/types/schema';
	import { PRESET_TEMPLATES } from '$lib/templates/presets';
	import { countNodesDeep } from '$lib/utils/nodes';
	import Badge from '$lib/components/ui/badge/badge.svelte';
	import Button from '$lib/components/ui/button/button.svelte';
	import LayerTree from '$lib/components/layers/LayerTree.svelte';
	import NodeIcon from '$lib/components/NodeIcon.svelte';
	import {
		ChevronsDownUp,
		ChevronsUpDown,
		Info,
		Layers,
		LayoutTemplate,
		Plus,
		PlusCircle,
	} from '@lucide/svelte';

	type TabId = 'layers' | 'elements' | 'presets';

	const tabs: { id: TabId; label: string; icon: Component<{ class?: string }> }[] = [
		{ id: 'layers', label: 'Layers', icon: Layers },
		{ id: 'elements', label: 'Assets', icon: PlusCircle },
		{ id: 'presets', label: 'Presets', icon: LayoutTemplate },
	];

	let activeTab = $state<TabId>('layers');

	const expanded = new SvelteSet<string>();
	const known = new Set<string>();

	const totalNodes = $derived(countNodesDeep(editor.nodes));

	// Expand newly created containers automatically, without fighting manual
	// collapse/expand choices.
	$effect(() => {
		void editor.revision;
		const visit = (nodes: UINode[]) => {
			for (const node of nodes) {
				if (node.children.length > 0 && !known.has(node.id)) {
					known.add(node.id);
					expanded.add(node.id);
				}
				visit(node.children);
			}
		};
		visit(editor.nodes);
	});

	function toggleExpanded(id: string) {
		if (expanded.has(id)) expanded.delete(id);
		else expanded.add(id);
	}

	function expandAll() {
		const visit = (nodes: UINode[]) => {
			for (const node of nodes) {
				if (node.children.length > 0) expanded.add(node.id);
				visit(node.children);
			}
		};
		visit(editor.nodes);
	}

	function collapseAll() {
		expanded.clear();
	}

	function addElement(type: NodeType) {
		editor.addNodeSmart(type);
	}
</script>

<aside class="flex min-h-0 flex-1 select-none flex-col bg-ps-panel text-ps-text">
	<div class="flex h-[30px] shrink-0 items-stretch border-b border-ps-border bg-ps-panel-header">
		{#each tabs as tab (tab.id)}
			<button
				type="button"
				class="ps-panel-tab"
				data-active={activeTab === tab.id}
				onclick={() => (activeTab = tab.id)}
				aria-pressed={activeTab === tab.id}
			>
				<tab.icon class="size-3" />
				<span>{tab.label}</span>
			</button>
		{/each}

		<div class="ml-auto flex items-center pr-2 text-[10px] tabular-nums text-ps-muted">
			{#if activeTab === 'layers'}
				{totalNodes}
			{:else if activeTab === 'presets'}
				{PRESET_TEMPLATES.length}
			{/if}
		</div>
	</div>

	<div class="min-h-0 flex-1 overflow-y-auto">
		<!-- Layers -->
		{#if activeTab === 'layers'}
			<div class="space-y-2 p-2.5">
				<div class="flex items-center justify-between px-0.5">
					<h2 class="text-[11px] font-medium text-ps-text">Layers</h2>
					<div class="flex items-center gap-0.5">
						<span class="mr-1 text-[10px] tabular-nums text-ps-muted">
							{totalNodes} {totalNodes === 1 ? 'node' : 'nodes'}
						</span>
						<button
							type="button"
							onclick={expandAll}
							class="ps-icon-button size-5"
							title="Expand all layers"
							aria-label="Expand all layers"
						>
							<ChevronsUpDown class="size-3" />
						</button>
						<button
							type="button"
							onclick={collapseAll}
							class="ps-icon-button size-5"
							title="Collapse all layers"
							aria-label="Collapse all layers"
						>
							<ChevronsDownUp class="size-3" />
						</button>
					</div>
				</div>

				{#if editor.nodes.length === 0}
					<div
						class="flex flex-col items-center gap-2 rounded-[2px] border border-dashed border-ps-border px-4 py-8 text-center"
					>
						<Layers class="size-5 text-ps-muted" />
						<div>
							<p class="text-[11px] font-medium text-ps-text">No layers yet</p>
							<p class="mt-1 text-[10px] leading-relaxed text-ps-muted">
								Add a component from the Assets tab or insert a preset.
							</p>
						</div>
					</div>
				{:else}
					<LayerTree nodes={editor.nodes} {expanded} onToggleExpanded={toggleExpanded} />
				{/if}
			</div>
		{/if}

		<!-- Elements -->
		{#if activeTab === 'elements'}
			<div class="space-y-4 p-2.5">
				<div class="flex items-center justify-between px-0.5">
					<h2 class="text-[11px] font-medium text-ps-text">Components</h2>
					<span class="text-[10px] text-ps-muted">Click to add</span>
				</div>

				{#each PALETTE_GROUPS as group}
					<div class="space-y-1.5">
						<div class="flex items-center justify-between px-0.5">
							<h3 class="text-[9px] font-medium uppercase tracking-wider text-ps-muted">
								{group.title}
							</h3>
							<span class="font-mono text-[9px] tabular-nums text-ps-muted/70">
								{group.types.length}
							</span>
						</div>

						<div class="space-y-0.5">
							{#each group.types as type}
								{@const meta = NODE_CATALOG[type]}
								<button
									type="button"
									onclick={() => addElement(type)}
									class="group flex w-full items-center gap-2 rounded-[2px] border border-transparent px-1.5 py-1.5 text-left transition-colors hover:border-ps-border hover:bg-ps-hover focus-visible:border-ps-accent focus-visible:outline-none"
								>
									<div
										class="flex size-6 shrink-0 items-center justify-center rounded-[2px] border border-ps-border bg-ps-field text-ps-muted transition-colors group-hover:text-ps-text"
									>
										<NodeIcon {type} class="size-3.5" />
									</div>
									<div class="min-w-0 flex-1">
										<div class="truncate text-[11px] font-medium text-ps-text">
											{meta.label}
										</div>
										<div class="truncate text-[10px] text-ps-muted">
											{meta.description}
										</div>
									</div>
									<Plus
										class="size-3 shrink-0 text-ps-muted opacity-0 transition-opacity group-hover:opacity-100"
									/>
								</button>
							{/each}
						</div>
					</div>
				{/each}

				<div class="space-y-2 border-t border-ps-border pt-3">
					<div class="flex items-start gap-2 rounded-[2px] border border-ps-border bg-ps-panel-header p-2.5">
						<Info class="mt-0.5 size-3 shrink-0 text-ps-muted" />
						<p class="text-[10px] leading-relaxed text-ps-muted">
							Drag elements on the canvas. Nudge by 1px with
							<span class="font-medium text-ps-text">Arrow keys</span>, or 5px with
							<span class="font-medium text-ps-text">Shift</span>. Hold
							<span class="font-medium text-ps-text">Space</span> to pan, scroll to zoom.
							Press <span class="font-medium text-ps-text">?</span> for all shortcuts.
						</p>
					</div>
				</div>
			</div>
		{/if}

		<!-- Presets -->
		{#if activeTab === 'presets'}
			<div class="space-y-2 p-2.5">
				<div class="flex items-center justify-between px-0.5">
					<h2 class="text-[11px] font-medium text-ps-text">Templates</h2>
					<span class="text-[10px] text-ps-muted">{PRESET_TEMPLATES.length} available</span>
				</div>

				<div class="space-y-1.5">
					{#each PRESET_TEMPLATES as template (template.id)}
						<div
							class="space-y-2 rounded-[2px] border border-ps-border bg-ps-panel-header p-2.5 transition-colors hover:border-ps-muted/50"
						>
							<div class="flex items-start justify-between gap-2">
								<span class="text-[11px] font-medium leading-4 text-ps-text">
									{template.name}
								</span>
								<Badge
									variant="outline"
									class="h-4 shrink-0 rounded-[2px] border-ps-border px-1 text-[9px] text-ps-muted"
								>
									{template.category}
								</Badge>
							</div>
							<p class="text-[10px] leading-relaxed text-ps-muted">
								{template.description}
							</p>
							<Button
								variant="outline"
								size="sm"
								onclick={() => editor.addTemplate(template.id)}
								class="h-6 w-full rounded-[2px] border-ps-border bg-ps-field text-[10px] text-ps-text hover:bg-ps-hover"
							>
								Add to canvas
							</Button>
						</div>
					{/each}
				</div>
			</div>
		{/if}
	</div>
</aside>
