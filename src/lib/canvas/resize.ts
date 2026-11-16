import type { HandleType } from './renderer';

export interface Rect {
	x: number;
	y: number;
	width: number;
	height: number;
}

/** Smallest size a node may be resized to. */
export const MIN_NODE_SIZE = 2;

/**
 * Finds the closest guide within `threshold` of `value`.
 * Returns null when nothing is close enough.
 */
export function snapEdge(
	value: number,
	targets: number[],
	threshold: number
): number | null {
	let best: number | null = null;
	let bestDistance = threshold;
	for (const target of targets) {
		const distance = Math.abs(target - value);
		if (distance < bestDistance) {
			bestDistance = distance;
			best = target;
		}
	}
	return best;
}

/**
 * Computes the rect produced by dragging a resize handle.
 *
 * - `keepAspect` locks the width/height ratio (corner handles only).
 * - `fromCenter` keeps the centre fixed, so the node grows in both directions.
 */
export function computeResizeRect(params: {
	handle: HandleType;
	start: Rect;
	dx: number;
	dy: number;
	keepAspect?: boolean;
	fromCenter?: boolean;
	minSize?: number;
}): Rect {
	const { handle, start, dx, dy } = params;
	const keepAspect = params.keepAspect ?? false;
	const fromCenter = params.fromCenter ?? false;
	const minSize = params.minSize ?? MIN_NODE_SIZE;

	let left = start.x;
	let right = start.x + start.width;
	let top = start.y;
	let bottom = start.y + start.height;

	const movesLeft = handle.includes('l');
	const movesRight = handle.includes('r');
	const movesTop = handle.includes('t');
	const movesBottom = handle.includes('b');
	const horizontal = movesLeft || movesRight;
	const vertical = movesTop || movesBottom;
	const corner = horizontal && vertical;

	if (horizontal) {
		if (fromCenter) {
			const centre = (left + right) / 2;
			const half = (right - left) / 2 + (movesLeft ? -dx : dx);
			left = centre - half;
			right = centre + half;
		} else if (movesLeft) {
			left = Math.min(right - minSize, start.x + dx);
		} else {
			right = Math.max(left + minSize, right + dx);
		}
	}

	if (vertical) {
		if (fromCenter) {
			const centre = (top + bottom) / 2;
			const half = (bottom - top) / 2 + (movesTop ? -dy : dy);
			top = centre - half;
			bottom = centre + half;
		} else if (movesTop) {
			top = Math.min(bottom - minSize, start.y + dy);
		} else {
			bottom = Math.max(top + minSize, bottom + dy);
		}
	}

	if (corner && keepAspect && start.width > 0 && start.height > 0) {
		const ratio = start.width / start.height;
		let width = right - left;
		let height = bottom - top;
		const widthChange = Math.abs(width - start.width) / start.width;
		const heightChange = Math.abs(height - start.height) / start.height;
		if (widthChange >= heightChange) height = width / ratio;
		else width = height * ratio;

		const centreX = (start.x + start.x + start.width) / 2;
		const centreY = (start.y + start.y + start.height) / 2;
		if (fromCenter) {
			left = centreX - width / 2;
			right = centreX + width / 2;
			top = centreY - height / 2;
			bottom = centreY + height / 2;
		} else {
			if (movesLeft) {
				right = start.x + start.width;
				left = right - width;
			} else {
				left = start.x;
				right = left + width;
			}
			if (movesTop) {
				bottom = start.y + start.height;
				top = bottom - height;
			} else {
				top = start.y;
				bottom = top + height;
			}
		}
	}

	if (right - left < minSize) {
		if (movesLeft) left = right - minSize;
		else right = left + minSize;
	}
	if (bottom - top < minSize) {
		if (movesTop) top = bottom - minSize;
		else bottom = top + minSize;
	}

	return { x: left, y: top, width: right - left, height: bottom - top };
}

export interface ResizeSnapOptions {
	handle: HandleType;
	start: Rect;
	dx: number;
	dy: number;
	keepAspect?: boolean;
	fromCenter?: boolean;
	/** Rounds a value onto the grid. */
	gridSnap?: (value: number) => number;
	/** Smart-guide positions per axis. */
	guideX?: number[];
	guideY?: number[];
	/** Distance in world units within which a guide wins over the grid. */
	threshold?: number;
}

export interface ResizeSnapResult {
	rect: Rect;
	guides: { x: number | null; y: number | null };
}

/**
 * Resizes a rect with snapping: a smart guide close to the dragged edge wins,
 * otherwise the edge lands on the grid.
 */
export function computeSnappedResize(options: ResizeSnapOptions): ResizeSnapResult {
	const { handle, start, dx, dy } = options;
	const gridSnap = options.gridSnap ?? ((value: number) => Math.round(value));
	const threshold = options.threshold ?? 6;
	const guides: { x: number | null; y: number | null } = { x: null, y: null };

	const snapAxis = (
		raw: number,
		targets: number[] | undefined,
		axis: 'x' | 'y'
	): number => {
		const hit = targets ? snapEdge(raw, targets, threshold) : null;
		if (hit !== null) {
			if (axis === 'x') guides.x = hit;
			else guides.y = hit;
			return hit;
		}
		return gridSnap(raw);
	};

	let adjDx = dx;
	let adjDy = dy;
	if (handle.includes('r')) {
		adjDx = snapAxis(start.x + start.width + dx, options.guideX, 'x') - (start.x + start.width);
	} else if (handle.includes('l')) {
		adjDx = snapAxis(start.x + dx, options.guideX, 'x') - start.x;
	}
	if (handle.includes('b')) {
		adjDy = snapAxis(start.y + start.height + dy, options.guideY, 'y') - (start.y + start.height);
	} else if (handle.includes('t')) {
		adjDy = snapAxis(start.y + dy, options.guideY, 'y') - start.y;
	}

	const rect = computeResizeRect({
		handle,
		start,
		dx: adjDx,
		dy: adjDy,
		keepAspect: options.keepAspect,
		fromCenter: options.fromCenter,
	});
	return { rect, guides };
}

/** Converts a rotation in degrees to a unit vector. */
export function rotationVector(degrees: number): { x: number; y: number } {
	const radians = (degrees * Math.PI) / 180;
	return { x: Math.cos(radians), y: Math.sin(radians) };
}

/**
 * Resizes a rotated node. The drag happens along the node's own axes, so the
 * pointer delta is projected onto them. The edge or corner opposite the
 * dragged handle stays anchored in the rotated frame.
 */
export function computeRotatedResize(params: {
	handle: HandleType;
	start: Rect;
	rotation: number;
	/** Pointer position when the drag started. */
	startPointerX: number;
	startPointerY: number;
	/** Current pointer position. */
	pointerX: number;
	pointerY: number;
	keepAspect?: boolean;
	fromCenter?: boolean;
	minSize?: number;
}): Rect {
	const { handle, start, rotation } = params;
	const keepAspect = params.keepAspect ?? false;
	const fromCenter = params.fromCenter ?? false;
	const minSize = params.minSize ?? MIN_NODE_SIZE;

	const axis = rotationVector(rotation);
	const perpendicular = { x: -axis.y, y: axis.x };
	const centre = { x: start.x + start.width / 2, y: start.y + start.height / 2 };

	// Pointer positions expressed along the node's own axes.
	const toLocal = (px: number, py: number) => {
		const dx = px - centre.x;
		const dy = py - centre.y;
		return { u: dx * axis.x + dy * axis.y, v: dx * perpendicular.x + dy * perpendicular.y };
	};
	const startLocal = toLocal(params.startPointerX, params.startPointerY);
	const currentLocal = toLocal(params.pointerX, params.pointerY);
	const deltaU = currentLocal.u - startLocal.u;
	const deltaV = currentLocal.v - startLocal.v;

	const movesLeft = handle.includes('l');
	const movesRight = handle.includes('r');
	const movesTop = handle.includes('t');
	const movesBottom = handle.includes('b');
	const corner = (movesLeft || movesRight) && (movesTop || movesBottom);

	let width = start.width;
	let height = start.height;
	if (movesRight) width = start.width + (fromCenter ? deltaU * 2 : deltaU);
	else if (movesLeft) width = start.width - (fromCenter ? deltaU * 2 : deltaU);
	if (movesBottom) height = start.height + (fromCenter ? deltaV * 2 : deltaV);
	else if (movesTop) height = start.height - (fromCenter ? deltaV * 2 : deltaV);

	width = Math.max(minSize, width);
	height = Math.max(minSize, height);

	if (corner && keepAspect && start.width > 0 && start.height > 0) {
		const ratio = start.width / start.height;
		if (Math.abs(width - start.width) / start.width >= Math.abs(height - start.height) / start.height) {
			height = width / ratio;
		} else {
			width = height * ratio;
		}
	}

	// The rect lives in the rotated frame, centred on the original centre.
	let left = -start.width / 2;
	let right = start.width / 2;
	let top = -start.height / 2;
	let bottom = start.height / 2;

	if (fromCenter) {
		if (movesRight || movesLeft) {
			left = -width / 2;
			right = width / 2;
		}
		if (movesTop || movesBottom) {
			top = -height / 2;
			bottom = height / 2;
		}
	} else {
		if (movesRight) right = left + width;
		else if (movesLeft) left = right - width;
		if (movesBottom) bottom = top + height;
		else if (movesTop) top = bottom - height;
	}

	const centreU = (left + right) / 2;
	const centreV = (top + bottom) / 2;
	const newCentreX = centre.x + centreU * axis.x + centreV * perpendicular.x;
	const newCentreY = centre.y + centreU * axis.y + centreV * perpendicular.y;

	return {
		x: newCentreX - width / 2,
		y: newCentreY - height / 2,
		width,
		height,
	};
}
