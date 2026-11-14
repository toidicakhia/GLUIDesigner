import { describe, it, expect, beforeEach } from 'bun:test';
import { clearImageCache, preloadImages } from '../src/lib/canvas/imageCache';
import { renderScreenPng } from '../src/lib/canvas/exportImage';
import { createNode } from '../src/lib/utils/nodeFactory';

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
});
