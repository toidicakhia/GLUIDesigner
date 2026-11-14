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
});
