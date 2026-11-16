<script lang="ts">
	import type { Component } from 'svelte';
	import {
		Badge as BadgeIcon,
		Blend,
		Box,
		Circle,
		CircleDot,
		CornerDownRight,
		Gauge,
		GalleryHorizontalEnd,
		GalleryVerticalEnd,
		Image as ImageIcon,
		Keyboard,
		ListTree,
		Minus,
		MoveHorizontal,
		Palette,
		PanelTop,
		Search,
		Slash,
		SlidersHorizontal,
		Spline,
		Square,
		SquareCheck,
		SquareChevronDown,
		SquareRoundCorner,
		TextCursorInput,
		ToggleRight,
		Triangle,
		Type,
	} from '@lucide/svelte';
	import type { NodeType } from '$lib/types/schema';

	interface Props {
		type: NodeType;
		class?: string;
	}

	let { type, class: className = 'size-3.5' }: Props = $props();

	const ICONS: Record<NodeType, Component<{ class?: string }>> = {
		frame: PanelTop,
		panel: PanelTop,
		rect: Square,
		roundedRect: SquareRoundCorner,
		divider: Minus,
		text: Type,
		image: ImageIcon,
		svg: Spline,
		button: Box,
		badge: BadgeIcon,
		keybind: Keyboard,
		switch: ToggleRight,
		slider: SlidersHorizontal,
		progressBar: Gauge,
		checkbox: SquareCheck,
		radio: CircleDot,
		input: TextCursorInput,
		dropdown: SquareChevronDown,
		scrollbar: GalleryVerticalEnd,
		tabs: GalleryHorizontalEnd,
		searchBar: Search,
		moduleRow: ListTree,
		colorSwatch: Palette,
		circle: Circle,
		line: Slash,
		triangle: Triangle,
		rangeProgress: MoveHorizontal,
		glass: Blend,
		concaveCorner: CornerDownRight,
	};

	const Icon = $derived(ICONS[type] ?? Square);
</script>

<Icon class={className} />
