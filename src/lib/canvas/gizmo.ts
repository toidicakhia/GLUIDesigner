export type HandleType = 'tl' | 'tr' | 'bl' | 'br' | 't' | 'b' | 'l' | 'r' | 'rotate';

export interface GizmoRect {
	x: number;
	y: number;
	width: number;
	height: number;
}

export interface GizmoHandle {
	type: HandleType;
	cx: number;
	cy: number;
}

/** Handle size in screen pixels. */
export const HANDLE_SIZE = 7;

/** The eight resize handles of a rect, in clockwise order from the top-left. */
export function gizmoHandles(rect: GizmoRect): GizmoHandle[] {
	const { x, y, width, height } = rect;
	return [
		{ type: 'tl', cx: x, cy: y },
		{ type: 't', cx: x + width / 2, cy: y },
		{ type: 'tr', cx: x + width, cy: y },
		{ type: 'r', cx: x + width, cy: y + height / 2 },
		{ type: 'br', cx: x + width, cy: y + height },
		{ type: 'b', cx: x + width / 2, cy: y + height },
		{ type: 'bl', cx: x, cy: y + height },
		{ type: 'l', cx: x, cy: y + height / 2 },
	];
}

/** Half-size of the clickable handle area, in world units. */
export function handleHitSize(rect: GizmoRect, zoom: number): number {
	return Math.min(
		(HANDLE_SIZE + 4) / zoom,
		Math.max(6 / zoom, Math.min(rect.width, rect.height) * 0.45)
	);
}

/**
 * Handles visible (and hit-testable) at the current zoom. Tiny rects expose
 * only their four corners so the edge handles do not overlap.
 */
export function visibleGizmoHandles(rect: GizmoRect, zoom: number): GizmoHandle[] {
	const handles = gizmoHandles(rect);
	return Math.min(rect.width, rect.height) * zoom < 18
		? handles.filter((handle) =>
				handle.type === 'tl' || handle.type === 'tr' || handle.type === 'bl' || handle.type === 'br'
			)
		: handles;
}

/**
 * Finds the handle under a point. Tiny rects only expose their corners.
 */
export function hitGizmoHandle(
	rect: GizmoRect,
	worldX: number,
	worldY: number,
	zoom: number
): HandleType | null {
	const handles = visibleGizmoHandles(rect, zoom);
	const hs = handleHitSize(rect, zoom);
	for (const handle of handles) {
		if (
			worldX >= handle.cx - hs / 2 &&
			worldX <= handle.cx + hs / 2 &&
			worldY >= handle.cy - hs / 2 &&
			worldY <= handle.cy + hs / 2
		) {
			return handle.type;
		}
	}
	return null;
}

/** Distance of the rotate handle above the top edge, in screen pixels. */
export const ROTATE_HANDLE_OFFSET = 22;

/** Radius of the rotate handle dot, in screen pixels. */
export const ROTATE_HANDLE_RADIUS = 5;

/** Position of the rotate handle, in the node's own (possibly rotated) space. */
export function rotateHandlePoint(rect: GizmoRect, zoom: number): { x: number; y: number } {
	return {
		x: rect.x + rect.width / 2,
		y: rect.y - ROTATE_HANDLE_OFFSET / zoom,
	};
}

/** True when a point sits on the rotate handle. */
export function hitRotateHandle(
	rect: GizmoRect,
	localX: number,
	localY: number,
	zoom: number
): boolean {
	const point = rotateHandlePoint(rect, zoom);
	const radius = ROTATE_HANDLE_RADIUS / zoom;
	return (
		Math.abs(localX - point.x) <= radius && Math.abs(localY - point.y) <= radius
	);
}

