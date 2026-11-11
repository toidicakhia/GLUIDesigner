import type { UINode } from '../types/schema';
import { CanvasRenderer } from './renderer';

/**
 * Renders the node tree to a transparent PNG at Minecraft's scaled GUI
 * resolution. pixelRatio controls the output density (2 = two image pixels per
 * scaled GUI pixel).
 */
export function renderScreenPng(
	nodes: UINode[],
	width: number,
	height: number,
	pixelRatio = 2
): string {
	if (typeof document === 'undefined') return '';
	const MAX_DIMENSION = 4096;
	const safeRatio = Math.max(1, Math.min(4, pixelRatio));
	const ratio = Math.max(
		0.25,
		Math.min(safeRatio, MAX_DIMENSION / Math.max(1, width, height))
	);
	const canvas = document.createElement('canvas');
	canvas.width = Math.max(1, Math.round(width * ratio));
	canvas.height = Math.max(1, Math.round(height * ratio));

	const ctx = canvas.getContext('2d');
	if (!ctx) return '';

	const renderer = new CanvasRenderer(ctx);
	renderer.renderScreenImage(nodes, ratio);
	return canvas.toDataURL('image/png');
}
