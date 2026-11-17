import { describe, it, expect } from 'bun:test';
import { hitGizmoHandle, visibleGizmoHandles } from '../src/lib/canvas/gizmo';

describe('Gizmo handle visibility', () => {
	it('renders and hit-tests the same handles for tiny rects', () => {
		const rect = { x: 0, y: 0, width: 10, height: 10 };
		expect(visibleGizmoHandles(rect, 1).map((handle) => handle.type)).toEqual([
			'tl',
			'tr',
			'br',
			'bl',
		]);
		// The top-edge handle is drawn only for non-tiny rects, so it must not
		// be hit-testable here either.
		expect(hitGizmoHandle(rect, 5, 0, 1)).toBeNull();
		expect(hitGizmoHandle(rect, 0, 0, 1)).toBe('tl');
	});

	it('exposes all eight handles at a normal size', () => {
		const rect = { x: 0, y: 0, width: 100, height: 100 };
		expect(visibleGizmoHandles(rect, 1)).toHaveLength(8);
		expect(hitGizmoHandle(rect, 50, 0, 1)).toBe('t');
	});
});
