<script lang="ts">
	import { SvelteSet } from 'svelte/reactivity';
	import { editor } from '$lib/stores/editor.svelte';
	import { PALETTE_GROUPS, NODE_CATALOG } from '$lib/types/nodeCatalog';
	import type { NodeType, UINode } from '$lib/types/schema';
	import { PRESET_TEMPLATES } from '$lib/templates/presets';
	import { countNodesDeep } from '$lib/utils/nodes';
	import Button from '$lib/components/ui/button/button.svelte';
	import Badge from '$lib/components/ui/badge/badge.svelte';
	import { Tabs, TabsContent, TabsList, TabsTrigger } from '$lib/components/ui/tabs';
	import LayerTree from '$lib/components/layers/LayerTree.svelte';
	import NodeIcon from '$lib/components/NodeIcon.svelte';
	import ConfirmDialog from '$lib/components/ConfirmDialog.svelte';
	import {
		ChevronsDownUp,
		ChevronsUpDown,
		Info,
		Layers,
		LayoutTemplate,
		Plus,
		PlusCircle,
	} from '@lucide/svelte';

	let activeTab = $state('elements');
	let templateOpen = $state(false);
	let pendingTemplateId = $state<string | null>(null);

	const expanded = new SvelteSet<string>();
	const known = new Set<string>();

	const pendingTemplate = $derived(
		PRESET_TEMPLATES.find((template) => template.id === pendingTemplateId) ?? null
	);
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
		const selected = editor.selectedNode;
		let parentId: string | undefined;

		if (selected) {
			if (selected.type === 'panel' || selected.type === 'frame') {
				parentId = selected.id;
			} else {
				const parent = editor.findParent(selected.id)?.parent;
				if (parent?.type === 'panel' || parent?.type === 'frame') {
					parentId = parent.id;
				}
			}
		}

		editor.addNode(type, parentId);
	}

	function requestTemplate(id: string) {
		if (editor.nodes.length === 0) {
			editor.loadTemplate(id);
			return;
		}
		pendingTemplateId = id;
		templateOpen = true;
	}

	function confirmTemplate() {
		if (pendingTemplateId) editor.loadTemplate(pendingTemplateId);
		pendingTemplateId = null;
	}
</script>

<aside class="z-10 flex w-64 shrink-0 select-none flex-col border-r border-border bg-muted/30">
	<Tabs bind:value={activeTab} class="flex h-full min-h-0 flex-col gap-0">
		<div class="border-b border-border p-2">
			<TabsList class="w-full">
				<TabsTrigger value="elements" class="min-w-0 gap-1 px-1 text-[11px]">
					<PlusCircle class="size-3 shrink-0" />
					<span class="truncate">Elements</span>
				</TabsTrigger>
				<TabsTrigger value="layers" class="min-w-0 gap-1 px-1 text-[11px]">
					<Layers class="size-3 shrink-0" />
					<span class="truncate">Layers</span>
				</TabsTrigger>
				<TabsTrigger value="presets" class="min-w-0 gap-1 px-1 text-[11px]">
					<LayoutTemplate class="size-3 shrink-0" />
					<span class="truncate">Presets</span>
				</TabsTrigger>
			</TabsList>
		</div>

		<div class="min-h-0 flex-1 overflow-y-auto">
			<!-- Elements -->
			<TabsContent value="elements" class="m-0 space-y-5 p-3">
				<div class="flex items-center justify-between px-1">
					<h2 class="text-xs font-medium text-foreground">Components</h2>
					<span class="text-[10px] text-muted-foreground">Click to add</span>
				</div>

				{#each PALETTE_GROUPS as group}
					<div class="space-y-2">
						<div class="flex items-center justify-between px-1">
							<h3 class="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
								{group.title}
							</h3>
							<span class="font-mono text-[10px] tabular-nums text-muted-foreground/70">
								{group.types.length}
							</span>
						</div>

						<div class="space-y-1">
							{#each group.types as type}
								{@const meta = NODE_CATALOG[type]}
								<button
									onclick={() => addElement(type)}
									class="group flex w-full items-center gap-2.5 rounded-md border border-transparent p-2 text-left transition-colors hover:border-border hover:bg-accent focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
								>
									<div class="flex size-8 shrink-0 items-center justify-center rounded-md border border-border bg-background text-muted-foreground transition-colors group-hover:text-foreground">
										<NodeIcon {type} class="size-4" />
									</div>
									<div class="min-w-0 flex-1">
										<div class="truncate text-xs font-medium text-foreground">
											{meta.label}
										</div>
										<div class="truncate text-[11px] text-muted-foreground">
											{meta.description}
										</div>
									</div>
									<Plus class="size-3.5 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
								</button>
							{/each}
						</div>
					</div>
				{/each}

				<div class="space-y-2 border-t border-border pt-4">
					<div class="flex items-start gap-2.5 rounded-md border border-border bg-background p-3">
						<Info class="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
						<p class="text-[11px] leading-relaxed text-muted-foreground">
							Drag elements on the canvas. Nudge by 1px with
							<span class="font-medium text-foreground">Arrow keys</span>, or 5px with
							<span class="font-medium text-foreground">Shift</span>. Hold
							<span class="font-medium text-foreground">Space</span> to pan, scroll to zoom.
							Press <span class="font-medium text-foreground">?</span> for all shortcuts.
						</p>
					</div>
				</div>
			</TabsContent>

			<!-- Layers -->
			<TabsContent value="layers" class="m-0 space-y-3 p-3">
				<div class="flex items-center justify-between px-1">
					<h2 class="text-xs font-medium text-foreground">Layers</h2>
					<div class="flex items-center gap-1">
						<span class="mr-1 text-[10px] tabular-nums text-muted-foreground">
							{totalNodes} {totalNodes === 1 ? 'node' : 'nodes'}
						</span>
						<button
							onclick={expandAll}
							class="flex size-5 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
							title="Expand all layers"
							aria-label="Expand all layers"
						>
							<ChevronsUpDown class="size-3" />
						</button>
						<button
							onclick={collapseAll}
							class="flex size-5 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
							title="Collapse all layers"
							aria-label="Collapse all layers"
						>
							<ChevronsDownUp class="size-3" />
						</button>
					</div>
				</div>

				{#if editor.nodes.length === 0}
					<div class="flex flex-col items-center gap-2 rounded-lg border border-dashed border-border px-4 py-8 text-center">
						<Layers class="size-5 text-muted-foreground" />
						<div>
							<p class="text-xs font-medium text-foreground">No layers yet</p>
							<p class="mt-1 text-[11px] leading-relaxed text-muted-foreground">
								Add an element from the Elements tab or load a template.
							</p>
						</div>
					</div>
				{:else}
					<LayerTree nodes={editor.nodes} {expanded} onToggleExpanded={toggleExpanded} />
				{/if}
			</TabsContent>

			<!-- Presets -->
			<TabsContent value="presets" class="m-0 space-y-3 p-3">
				<div class="flex items-center justify-between px-1">
					<h2 class="text-xs font-medium text-foreground">Templates</h2>
					<span class="text-[10px] text-muted-foreground">
						{PRESET_TEMPLATES.length} available
					</span>
				</div>

				<div class="space-y-2">
					{#each PRESET_TEMPLATES as template (template.id)}
						<div class="space-y-2.5 rounded-lg border border-border bg-card p-3 transition-colors hover:border-foreground/20">
							<div class="flex items-start justify-between gap-2">
								<span class="text-xs font-medium leading-5 text-card-foreground">
									{template.name}
								</span>
								<Badge
									variant="outline"
									class="h-5 shrink-0 px-1.5 text-[10px] text-muted-foreground"
								>
									{template.category}
								</Badge>
							</div>
							<p class="text-[11px] leading-relaxed text-muted-foreground">
								{template.description}
							</p>
							<Button
								variant="outline"
								size="sm"
								onclick={() => requestTemplate(template.id)}
								class="h-7 w-full text-xs"
							>
								Apply template
							</Button>
						</div>
					{/each}
				</div>
			</TabsContent>
		</div>
	</Tabs>
</aside>

<ConfirmDialog
	bind:open={templateOpen}
	title="Load this template?"
	description={`“${pendingTemplate?.name ?? 'This template'}” will replace the current canvas. You can undo this, but the document is autosaved.`}
	confirmLabel="Load template"
	destructive
	onconfirm={confirmTemplate}
	oncancel={() => (pendingTemplateId = null)}
>
	<p>
		Current document: <span class="font-medium text-foreground">{editor.documentName}</span>
		({totalNodes} {totalNodes === 1 ? 'node' : 'nodes'})
	</p>
</ConfirmDialog>
