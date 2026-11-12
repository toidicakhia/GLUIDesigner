export interface TabItemLayout {
	label: string;
	/** X offset relative to the tab bar's left edge. */
	x: number;
	width: number;
}

export interface TabsLayout {
	padding: number;
	gap: number;
	itemHeight: number;
	fontSize: number;
	items: TabItemLayout[];
}

export const MAX_TABS = 12;
export const MAX_TAB_LABEL_LENGTH = 32;

export function parseTabLabels(items: string): string[] {
	return String(items ?? '')
		.split(/[|\n]/)
		.map((label) => label.trim())
		.filter(Boolean)
		.slice(0, MAX_TABS);
}

function clamp(value: number, min: number, max: number): number {
	return Math.min(max, Math.max(min, value));
}

/**
 * Shared pill-tab layout used by the canvas preview and both code generators.
 * Item widths follow label length so the result stays deterministic without
 * font metrics, while the active pill keeps LiquidBounce's capsule shape.
 */
export function layoutTabs(width: number, height: number, labels: string[]): TabsLayout | null {
	if (labels.length === 0 || width <= 0 || height <= 0) return null;

	const padding = clamp(height * 0.16, 2, 6);
	const gap = clamp(height * 0.14, 2, 6);
	const itemHeight = Math.max(1, height - padding * 2);
	const available = Math.max(1, width - padding * 2 - gap * (labels.length - 1));
	const weights = labels.map((label) => Math.max(2, label.length) + 4);
	const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
	let cursor = padding;

	const items = labels.map((label, index) => {
		const itemWidth = (available * weights[index]) / totalWeight;
		const item = { label, x: cursor, width: itemWidth };
		cursor += itemWidth + gap;
		return item;
	});

	return {
		padding,
		gap,
		itemHeight,
		fontSize: clamp(itemHeight * 0.62, 9, 16),
		items,
	};
}
