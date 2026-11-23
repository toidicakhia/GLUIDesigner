import type { DocumentBackground, UINode } from '../types/schema';
import { CanvasRenderer } from './renderer';
import { preloadImages } from './imageCache';

/**
 * Renders the node tree to a PNG at Minecraft's scaled GUI resolution.
 * pixelRatio controls the output density (2 = two image pixels per scaled GUI
 * pixel). Images are preloaded so the synchronous canvas pass can draw them.
 */
export async function renderScreenPng(
	nodes: UINode[],
	width: number,
	height: number,
	pixelRatio = 2,
	background?: DocumentBackground,
	origin?: { x: number; y: number }
): Promise<string> {
	if (typeof document === 'undefined') return '';

	await preloadImages(nodes);
	const MAX_DIMENSION = 4096;
	const safeRatio = Math.max(1, Math.min(4, pixelRatio));
	// The 4096px cap is a hard browser/canvas limit: for very large designs the
	// fit ratio must win even when it drops below the normal density floor.
	const ratio = Math.min(safeRatio, MAX_DIMENSION / Math.max(1, width, height));
	const canvas = document.createElement('canvas');
	canvas.width = Math.max(1, Math.round(width * ratio));
	canvas.height = Math.max(1, Math.round(height * ratio));

	const ctx = canvas.getContext('2d');
	if (!ctx) return '';

	const renderer = new CanvasRenderer(ctx);
	renderer.renderScreenImage(nodes, ratio, background, origin);
	return canvas.toDataURL('image/png');
}
