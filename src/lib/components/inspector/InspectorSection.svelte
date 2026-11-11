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

<section class="space-y-3 border-b border-border px-4 py-4 {className}">
	<div class="flex items-center gap-2">
		<Icon class="size-3.5 text-muted-foreground" />
		<h2 class="text-xs font-medium text-foreground">{title}</h2>
	</div>
	{@render children()}
</section>
