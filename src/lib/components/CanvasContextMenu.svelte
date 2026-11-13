<script lang="ts">
	import { tick } from 'svelte';
	import type { ContextMenuItem } from '$lib/types/contextMenu';

	interface Props {
		x: number;
		y: number;
		items: ContextMenuItem[];
		onClose: () => void;
	}

	let { x, y, items, onClose }: Props = $props();

	let menuEl = $state<HTMLDivElement | null>(null);
	let left = $state(0);
	let top = $state(0);
	let measured = $state(false);
	let activeIndex = $state(-1);

	const runnable = $derived(
		items
			.map((item, index) => ({ item, index }))
			.filter((entry) => !entry.item.separator && !entry.item.disabled)
	);

	$effect(() => {
		if (runnable.length > 0 && !runnable.some((entry) => entry.index === activeIndex)) {
			activeIndex = runnable[0].index;
		}
		if (runnable.length === 0) activeIndex = -1;
	});

	$effect(() => {
		void x;
		void y;
		void items;
		tick().then(() => {
			if (!menuEl) return;
			const rect = menuEl.getBoundingClientRect();
			left = Math.max(8, Math.min(x, window.innerWidth - rect.width - 8));
			top = Math.max(8, Math.min(y, window.innerHeight - rect.height - 8));
			measured = true;
		});
	});

	function run(item: ContextMenuItem) {
		if (item.disabled || item.separator) return;
		item.run?.();
		onClose();
	}

	function move(delta: number) {
		if (runnable.length === 0) return;
		const current = runnable.findIndex((entry) => entry.index === activeIndex);
		const next = (Math.max(0, current) + delta + runnable.length) % runnable.length;
		activeIndex = runnable[next].index;
	}

	function handleKeyDown(event: KeyboardEvent) {
		if (event.key === 'Escape') {
			event.preventDefault();
			event.stopPropagation();
			onClose();
		} else if (event.key === 'ArrowDown') {
			event.preventDefault();
			event.stopPropagation();
			move(1);
		} else if (event.key === 'ArrowUp') {
			event.preventDefault();
			event.stopPropagation();
			move(-1);
		} else if (event.key === 'Enter' || event.key === ' ') {
			const active = items[activeIndex];
			if (active) {
				event.preventDefault();
				event.stopPropagation();
				run(active);
			}
		}
	}

	$effect(() => {
		const handlePointerDown = (event: PointerEvent) => {
			if (!menuEl?.contains(event.target as Node)) onClose();
		};
		const handleWheel = (event: WheelEvent) => {
			event.stopPropagation();
			onClose();
		};
		const handleBlur = () => onClose();

		window.addEventListener('pointerdown', handlePointerDown, true);
		window.addEventListener('wheel', handleWheel, true);
		window.addEventListener('blur', handleBlur);
		window.addEventListener('keydown', handleKeyDown, true);
		tick().then(() => menuEl?.focus());

		return () => {
			window.removeEventListener('pointerdown', handlePointerDown, true);
			window.removeEventListener('wheel', handleWheel, true);
			window.removeEventListener('blur', handleBlur);
			window.removeEventListener('keydown', handleKeyDown, true);
		};
	});
</script>

<div
	bind:this={menuEl}
	role="menu"
	tabindex="-1"
	aria-label="Canvas actions"
	data-canvas-context-menu
	oncontextmenu={(event) => event.preventDefault()}
	onkeydown={handleKeyDown}
	class="fixed z-[100] min-w-52 rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-xl outline-none {measured
		? ''
		: 'invisible'}"
	style:left={`${left}px`}
	style:top={`${top}px`}
>
	{#each items as item, index (index)}
		{#if item.separator}
			<div class="my-1 h-px bg-border" role="separator"></div>
		{:else}
			<button
				type="button"
				role="menuitem"
				disabled={item.disabled}
				onclick={() => run(item)}
				onmouseenter={() => (activeIndex = index)}
				class="flex w-full items-center justify-between gap-6 rounded-md px-2 py-1.5 text-left text-xs transition-colors {item.disabled
					? 'cursor-not-allowed text-muted-foreground/50'
					: item.danger
						? 'font-medium text-destructive hover:bg-destructive/10'
						: 'hover:bg-accent hover:text-accent-foreground'} {activeIndex === index
					? 'bg-accent text-accent-foreground'
					: ''}"
			>
				<span>{item.label}</span>
				{#if item.shortcut}
					<span class="font-mono text-[10px] text-muted-foreground">{item.shortcut}</span>
				{/if}
			</button>
		{/if}
	{/each}
</div>
