import { describe, it, expect, beforeEach } from 'bun:test';
import { clearImageCache, preloadImages } from '../src/lib/canvas/imageCache';
import { renderScreenPng } from '../src/lib/canvas/exportImage';
import { CanvasRenderer } from '../src/lib/canvas/renderer';
import { createNode } from '../src/lib/utils/nodeFactory';
import { createAnimation } from '../src/lib/utils/animation';

describe('Canvas Image Cache & Export (imageCache.ts, exportImage.ts)', () => {
	beforeEach(() => {
		clearImageCache();
	});

	it('clears image cache without throwing', () => {
		expect(() => clearImageCache()).not.toThrow();
	});

	it('preloadImages gracefully resolves for nodes with and without image sources', async () => {
		const panel = createNode('panel');
		const img = createNode('image');
		const svg = createNode('svg');

		await expect(preloadImages([panel, img, svg])).resolves.toBeUndefined();
	});

	it('renderScreenPng safely returns string representation or empty string when headless canvas not available', async () => {
		const panel = createNode('panel');
		panel.transform = { x: 0, y: 0, width: 200, height: 100 };

		// In headless environment without complete 2D canvas context, it handles gracefully
		const result = await renderScreenPng([panel], 400, 300, 2);
		expect(typeof result).toBe('string');
	});

	it('hitTest accurately detects elements and handles under animation transform', () => {
		const mockCtx = {} as CanvasRenderingContext2D;
		const renderer = new CanvasRenderer(mockCtx);

		const node = createNode('rect');
		node.transform = { x: 100, y: 100, width: 80, height: 40, rotation: 0 };
		node.animation = createAnimation();
		node.animation.duration = 500;
		node.animation.tracks = {
			x: [
				{ id: 'kf-x1', time: 0, value: 0, easing: 'linear' },
				{ id: 'kf-x2', time: 500, value: 150, easing: 'linear' },
			],
			y: [
				{ id: 'kf-y1', time: 0, value: 0, easing: 'linear' },
				{ id: 'kf-y2', time: 500, value: 50, easing: 'linear' },
			],
		};

		// At time 0 (no offset): (140, 120) is inside node (100..180, 100..140)
		const hit0 = renderer.hitTest([node], null, 140, 120, 1, { timeMs: 0, active: true });
		expect(hit0.node?.id).toBe(node.id);

		// At time 500: node moved by dx=150, dy=50 -> bounds are (250..330, 150..190)
		// Old position (140, 120) should now miss
		const missOld = renderer.hitTest([node], null, 140, 120, 1, { timeMs: 500, active: true });
		expect(missOld.node).toBeNull();

		// New position (290, 170) should hit the node!
		const hitAnimated = renderer.hitTest([node], null, 290, 170, 1, { timeMs: 500, active: true });
		expect(hitAnimated.node?.id).toBe(node.id);

		// Handle hit test when node is selected: top-left handle at (250, 150)
		const hitHandle = renderer.hitTest([node], node, 250, 150, 1, { timeMs: 500, active: true });
		expect(hitHandle.handle).toBe('tl');
	});

	// Regression guard: rendering composes base rotation -> anim translate ->
	// anim scale -> anim rotation, so hit-testing must undo them in that order
	// (base rotation first). Reversing the order breaks clicks on animated nodes.
	it('hitTest inverts rotation and animation transforms in the correct order', () => {
		const renderer = new CanvasRenderer({} as CanvasRenderingContext2D);
		const node = createNode('rect');
		node.transform = { x: 100, y: 100, width: 80, height: 40, rotation: 90 };
		node.animation = createAnimation();
		node.animation.duration = 100;
		node.animation.tracks = {
			x: [
				{ id: 'kf1', time: 0, value: 200, easing: 'linear' },
				{ id: 'kf2', time: 100, value: 200, easing: 'linear' },
			],
			y: [
				{ id: 'kf3', time: 0, value: 0, easing: 'linear' },
				{ id: 'kf4', time: 100, value: 0, easing: 'linear' },
			],
		};
		const active = { timeMs: 50, active: true };

		// A 90° base rotation turns the animation's +200px x offset into +200px y.
		const expectedCenter = { x: 140, y: 320 };
		expect(renderer.hitTest([node], null, expectedCenter.x, expectedCenter.y, 1, active).node?.id).toBe(
			node.id
		);
		expect(renderer.hitTest([node], null, 340, 120, 1, active).node).toBeNull();
		expect(renderer.hitTest([node], null, 140, 120, 1, active).node).toBeNull();
	});

	it('hitTest accurately detects elements and handles under ancestor animation transform', () => {
		const mockCtx = {} as CanvasRenderingContext2D;
		const renderer = new CanvasRenderer(mockCtx);

		const parent = createNode('frame');
		parent.transform = { x: 50, y: 50, width: 300, height: 200, rotation: 0 };
		parent.animation = createAnimation();
		parent.animation.duration = 500;
		parent.animation.tracks = {
			x: [
				{ id: 'kf-px1', time: 0, value: 0, easing: 'linear' },
				{ id: 'kf-px2', time: 500, value: 60, easing: 'linear' },
			],
			y: [
				{ id: 'kf-py1', time: 0, value: 0, easing: 'linear' },
				{ id: 'kf-py2', time: 500, value: 40, easing: 'linear' },
			],
		};

		const child = createNode('rect');
		child.transform = { x: 100, y: 100, width: 80, height: 40, rotation: 0 };
		parent.children = [child];

		// At time 500: parent moved by dx=60, dy=40
		// Child was at (100..180, 100..140), now visually rendered at (160..240, 140..180)
		const missOld = renderer.hitTest([parent], null, 140, 120, 1, { timeMs: 500, active: true });
		expect(missOld.node?.id).not.toBe(child.id);

		// Shifted position (180, 150) should hit child
		const hitChild = renderer.hitTest([parent], null, 180, 150, 1, { timeMs: 500, active: true });
		expect(hitChild.node?.id).toBe(child.id);

		// Handle hit test for child: top-left handle at (160, 140)
		const hitHandle = renderer.hitTest([parent], child, 160, 140, 1, { timeMs: 500, active: true });
		expect(hitHandle.handle).toBe('tl');

		// Handle hit test for child: bottom-right handle at (240, 180)
		const hitHandleBr = renderer.hitTest([parent], child, 240, 180, 1, { timeMs: 500, active: true });
		expect(hitHandleBr.handle).toBe('br');
	});

	it('hitTest excludes locked nodes by default but can include them for context menus', () => {
		const renderer = new CanvasRenderer({} as CanvasRenderingContext2D);

		const locked = createNode('rect');
		locked.transform = { x: 100, y: 100, width: 80, height: 40, rotation: 0 };
		locked.locked = true;

		// Ordinary picking keeps locked layers unselectable on the canvas.
		expect(renderer.hitTest([locked], null, 140, 120, 1).node).toBeNull();

		// Context-menu picking can still identify the locked layer so the
		// user has a canvas path to its Unlock action.
		expect(
			renderer.hitTest([locked], null, 140, 120, 1, undefined, { includeLocked: true }).node?.id
		).toBe(locked.id);

		const parent = createNode('frame');
		parent.transform = { x: 50, y: 50, width: 300, height: 200, rotation: 0 };
		parent.locked = true;
		const child = createNode('rect');
		child.transform = { x: 100, y: 100, width: 80, height: 40, rotation: 0 };
		parent.children = [child];

		expect(renderer.hitTest([parent], null, 140, 120, 1).node).toBeNull();
		expect(
			renderer.hitTest([parent], null, 140, 120, 1, undefined, { includeLocked: true }).node?.id
		).toBe(child.id);
	});

	it('hitTest softens the mask edge when feather is set', () => {
		const renderer = new CanvasRenderer({} as CanvasRenderingContext2D);

		const node = createNode('rect');
		node.transform = { x: 100, y: 100, width: 80, height: 40, rotation: 0 };
		node.style.mask = { enabled: true, shape: 'rect', inset: 0, feather: 20 };

		// Hard edge at x=100: the feather band starts 10px outside it.
		// Centre (140, 120) is fully visible, the edge itself is half faded,
		// and 10px outside the edge the mask has fully faded away.
		expect(renderer.hitTest([node], null, 140, 120, 1).node?.id).toBe(node.id);
		expect(renderer.hitTest([node], null, 100, 120, 1).node?.id).toBe(node.id);
		expect(renderer.hitTest([node], null, 90, 120, 1).node).toBeNull();

		// Without feather the hard clip rejects anything outside the inset.
		node.style.mask.feather = 0;
		expect(renderer.hitTest([node], null, 100, 120, 1).node?.id).toBe(node.id);
		expect(renderer.hitTest([node], null, 99, 120, 1).node).toBeNull();
	});

	it('hitTest respects click-trigger clocks per node', () => {
		const renderer = new CanvasRenderer({} as CanvasRenderingContext2D);

		const node = createNode('rect');
		node.transform = { x: 100, y: 100, width: 80, height: 40, rotation: 0 };
		node.animation = createAnimation({
			preset: 'slide',
			trigger: 'click',
			duration: 400,
			direction: 'right',
			distance: 100,
			easing: 'linear',
		});

		const active = { timeMs: 1000, active: true };

		// Not fired: rests at its authored bounds.
		expect(
			renderer.hitTest([node], null, 140, 120, 1, { ...active }).node?.id
		).toBe(node.id);

		// Fired at t=1000, at t=1100 the slide is 25% done: dx = -75.
		const fired = { ...active, timeMs: 1100, clickStarts: { [node.id]: 1000 } };
		// Bounds now (25..105, 100..140): centre of the authored rect misses,
		// a point inside the shifted rect hits.
		expect(renderer.hitTest([node], null, 140, 120, 1, fired).node).toBeNull();
		expect(renderer.hitTest([node], null, 60, 120, 1, fired).node?.id).toBe(node.id);
	});

	it('hitTestAll returns covered nodes topmost-first for Preview triggers', () => {
		const renderer = new CanvasRenderer({} as CanvasRenderingContext2D);

		const below = createNode('rect');
		below.name = 'Below';
		below.transform = { x: 100, y: 100, width: 100, height: 60, rotation: 0 };
		const above = createNode('rect');
		above.name = 'Above';
		above.transform = { x: 120, y: 110, width: 100, height: 60, rotation: 0 };

		// Ordinary picking still returns only the topmost node.
		expect(renderer.hitTest([below, above], null, 150, 130, 1).node?.id).toBe(above.id);

		// Preview trigger picking sees through the covering element.
		expect(renderer.hitTestAll([below, above], 150, 130).map((node) => node.id)).toEqual([
			above.id,
			below.id,
		]);

		// A point only inside the lower node returns just that node.
		expect(renderer.hitTestAll([below, above], 105, 115).map((node) => node.id)).toEqual([
			below.id,
		]);
	});

	it('hides handles and detects hit properly when ancestor has rotation', () => {
		const mockCtx = {} as CanvasRenderingContext2D;
		const renderer = new CanvasRenderer(mockCtx);

		const parent = createNode('frame');
		parent.transform = { x: 100, y: 100, width: 200, height: 200, rotation: 45 };

		const child = createNode('rect');
		child.transform = { x: 150, y: 150, width: 60, height: 40, rotation: 0 };
		parent.children = [child];

		// Handle check should return null because rotated ancestors cannot be reliably resized yet
		const hitHandle = renderer.hitTest([parent], child, 150, 150, 1);
		expect(hitHandle.handle).toBeNull();
	});
});
