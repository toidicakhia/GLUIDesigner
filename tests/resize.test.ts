import { describe, it, expect } from 'bun:test';
import {
	computeResizeRect,
	computeRotatedResize,
	snapEdge,
	MIN_NODE_SIZE,
} from '../src/lib/canvas/resize';

const START = { x: 100, y: 50, width: 200, height: 100 };

describe('Resize math', () => {
	it('moves the trailing edge when dragging the right handle', () => {
		const rect = computeResizeRect({ handle: 'r', start: START, dx: 50, dy: 0 });
		expect(rect.x).toBe(100);
		expect(rect.width).toBe(250);
		expect(rect.height).toBe(100);
	});

	it('moves the leading edge when dragging the left handle', () => {
		const rect = computeResizeRect({ handle: 'l', start: START, dx: -40, dy: 0 });
		expect(rect.x).toBe(60);
		expect(rect.width).toBe(240);
	});

	it('never shrinks below the minimum size', () => {
		const rect = computeResizeRect({ handle: 'br', start: START, dx: -1000, dy: -1000 });
		expect(rect.width).toBe(MIN_NODE_SIZE);
		expect(rect.height).toBe(MIN_NODE_SIZE);
	});

	it('keeps the aspect ratio when shift is held', () => {
		const rect = computeResizeRect({
			handle: 'br',
			start: START,
			dx: 100,
			dy: 0,
			keepAspect: true,
		});
		expect(rect.width).toBe(300);
		expect(rect.height).toBe(150);
		expect(rect.width / rect.height).toBeCloseTo(START.width / START.height, 5);
	});

	it('resizes from the centre when alt is held', () => {
		const rect = computeResizeRect({ handle: 'r', start: START, dx: 50, dy: 0, fromCenter: true });
		expect(rect.x).toBe(50);
		expect(rect.width).toBe(300);
		expect(rect.x + rect.width / 2).toBeCloseTo(START.x + START.width / 2, 5);
	});

	it('snaps an edge to the closest guide within the threshold', () => {
		expect(snapEdge(98, [0, 100], 6)).toBe(100);
		expect(snapEdge(80, [0, 100], 6)).toBeNull();
	});
});

describe('Rotated resize math', () => {
	it('drags the right handle along the node axis', () => {
		const rect = computeRotatedResize({
			handle: 'r',
			start: { x: 0, y: 0, width: 100, height: 50 },
			rotation: 90,
			// At 90 degrees the node's x axis points down, so the right handle
			// sits at (50, 75) and grows when dragged further down.
			startPointerX: 50,
			startPointerY: 75,
			pointerX: 50,
			pointerY: 100,
		});
		expect(rect.width).toBe(125);
		expect(rect.height).toBe(50);
	});

	it('keeps the opposite edge anchored in world space', () => {
		const start = { x: 0, y: 0, width: 100, height: 50 };
		const rect = computeRotatedResize({
			handle: 'r',
			start,
			rotation: 0,
			startPointerX: 100,
			startPointerY: 25,
			pointerX: 160,
			pointerY: 25,
		});
		expect(rect.x).toBe(0);
		expect(rect.width).toBe(160);
	});

	it('keeps the opposite corner anchored for a rotated node', () => {
		const start = { x: 0, y: 0, width: 100, height: 50 };
		const rect = computeRotatedResize({
			handle: 'br',
			start,
			rotation: 90,
			// The bottom-right corner sits at (25, 75) once the node turns.
			startPointerX: 25,
			startPointerY: 75,
			pointerX: 45,
			pointerY: 95,
		});
		// The top-left corner keeps its world position across the resize.
		const axis = { x: 0, y: 1 };
		const perpendicular = { x: -1, y: 0 };
		const centre = { x: start.x + start.width / 2, y: start.y + start.height / 2 };
		const anchorBefore = {
			x: centre.x - (start.width / 2) * axis.x - (start.height / 2) * perpendicular.x,
			y: centre.y - (start.width / 2) * axis.y - (start.height / 2) * perpendicular.y,
		};
		const newCentre = { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
		const anchorAfter = {
			x:
				newCentre.x -
				(rect.width / 2) * axis.x -
				(rect.height / 2) * perpendicular.x,
			y:
				newCentre.y -
				(rect.width / 2) * axis.y -
				(rect.height / 2) * perpendicular.y,
		};
		expect(anchorAfter.x).toBeCloseTo(anchorBefore.x, 5);
		expect(anchorAfter.y).toBeCloseTo(anchorBefore.y, 5);
	});

	it('resizes from the centre when alt is held', () => {
		const rect = computeRotatedResize({
			handle: 'r',
			start: { x: 0, y: 0, width: 100, height: 50 },
			rotation: 0,
			startPointerX: 100,
			startPointerY: 25,
			pointerX: 120,
			pointerY: 25,
			fromCenter: true,
		});
		expect(rect.width).toBe(140);
		expect(rect.x).toBe(-20);
	});
});
