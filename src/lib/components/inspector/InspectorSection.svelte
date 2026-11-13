<script lang="ts">
	import type { Component, Snippet } from 'svelte';

	interface Props {
		title: string;
		icon: Component<{ class?: string }>;
		children: Snippet;
		class?: string;
	}

	let { title, icon: Icon, children, class: className = '' }: Props = $props();
</script>

<section class="space-y-2.5 border-b border-ps-border px-3 py-3 {className}">
	<div class="flex items-center gap-1.5">
		<Icon class="size-3 text-ps-muted" />
		<h2 class="text-[11px] font-medium text-ps-text">{title}</h2>
	</div>
	{@render children()}
</section>
