export type ImageFit = 'stretch' | 'contain' | 'cover';

export interface Rect {
	x: number;
	y: number;
	width: number;
	height: number;
}

/**
 * Computes the destination rectangle for an image inside a node. `cover` can
 * return a rect larger than the bounds; callers clip it to the node.
 */
export function fitImageRect(
	bounds: Rect,
	naturalWidth: number,
	naturalHeight: number,
	fit: ImageFit
): Rect {
	if (fit === 'stretch') return { ...bounds };

	const nw = Math.max(1, naturalWidth);
	const nh = Math.max(1, naturalHeight);
	if (bounds.width <= 0 || bounds.height <= 0) {
		return { x: bounds.x, y: bounds.y, width: 0, height: 0 };
	}

	const scale =
		fit === 'contain'
			? Math.min(bounds.width / nw, bounds.height / nh)
			: Math.max(bounds.width / nw, bounds.height / nh);
	const width = nw * scale;
	const height = nh * scale;

	return {
		x: bounds.x + (bounds.width - width) / 2,
		y: bounds.y + (bounds.height - height) / 2,
		width,
		height,
	};
}
