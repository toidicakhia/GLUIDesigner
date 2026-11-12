import type { UINode } from '../types/schema';
import { normalizeColor } from '../utils/nodes';
import { svgToDataUrl } from '../utils/svg';

interface CacheEntry {
	image: HTMLImageElement;
	ready: boolean;
	failed: boolean;
	callbacks: (() => void)[];
}

interface TintEntry {
	tint: string;
	canvas: HTMLCanvasElement;
	pixels: number;
}

const entries = new Map<string, CacheEntry>();
/** Per-source tint variants, capped so colour dragging cannot grow forever. */
const tints = new Map<string, Map<string, TintEntry>>();
const MAX_TINTS_PER_IMAGE = 4;

// 4 MP per tinted copy (~16 MB RGBA) and 16 MP across the whole cache.
const MAX_TINT_PIXELS_PER_IMAGE = 4_000_000;
const MAX_TINT_PIXELS_TOTAL = 16_000_000;
const IMAGE_LOAD_TIMEOUT_MS = 8000;
const MAX_IMAGE_ENTRIES = 64;

let tintPixels = 0;

function normalizeTint(tint: string): string {
	return normalizeColor(tint, '#ffffffff');
}

/** White, transparent and zero-alpha tints all mean "draw the source as-is". */
function isNoTint(tint: string): boolean {
	const normalized = normalizeTint(tint);
	if (normalized === 'transparent') return true;
	if (normalized === '#ffffff' || normalized === '#ffffffff') return true;
	return normalized.length === 9 && normalized.slice(7) === '00';
}

function evictOldestTint(src: string) {
	const inner = tints.get(src);
	if (!inner) return;
	const key = inner.keys().next().value;
	if (!key) return;
	const entry = inner.get(key);
	inner.delete(key);
	tintPixels -= entry?.pixels ?? 0;
	if (inner.size === 0) tints.delete(src);
}

function settle(entry: CacheEntry) {
	const callbacks = entry.callbacks.splice(0);
	for (const callback of callbacks) callback();
}

/**
 * Returns a cached <img> for a data/relative URL, starting the load on first
 * request. `onReady` only fires while the image is still loading so the canvas
 * can repaint once without scheduling a redraw on every frame.
 */
export function ensureImage(src: string, onReady?: () => void): HTMLImageElement | null {
	if (!src || typeof Image === 'undefined') return null;

	let entry = entries.get(src);
	if (!entry) {
		if (entries.size >= MAX_IMAGE_ENTRIES) {
			const oldest = entries.keys().next().value;
			if (oldest) entries.delete(oldest);
		}
		const image = new Image();
		const created: CacheEntry = { image, ready: false, failed: false, callbacks: [] };
		entries.set(src, created);
		image.onload = () => {
			created.ready = true;
			settle(created);
		};
		image.onerror = () => {
			created.failed = true;
			settle(created);
		};
		image.src = src;
		entry = created;
	}

	if (
		onReady &&
		!entry.ready &&
		!entry.failed &&
		!entry.callbacks.includes(onReady)
	) {
		entry.callbacks.push(onReady);
	}
	return entry.image;
}

export function isImageReady(image: HTMLImageElement | null): boolean {
	return Boolean(image && image.complete && image.naturalWidth > 0);
}

export function isImageFailed(src: string): boolean {
	return entries.get(src)?.failed ?? false;
}

/**
 * Returns a cached tinted copy, or the original image when the tint is a no-op.
 * Very large images are tinted at a reduced resolution so a single colour edit
 * cannot allocate hundreds of megabytes.
 */
export function getTintedImage(
	src: string,
	image: HTMLImageElement,
	tint: string,
	targetSize?: number
): CanvasImageSource {
	if (isNoTint(tint)) return image;

	const normalized = normalizeTint(tint);
	// Bucket vector raster targets to powers of two so zooming reuses a canvas.
	const requested =
		targetSize && Number.isFinite(targetSize) && targetSize > 0
			? Math.min(4096, 2 ** Math.ceil(Math.log2(targetSize)))
			: 0;
	const key = `${normalized}|${requested}`;
	let variants = tints.get(src);
	const cached = variants?.get(key);
	if (cached) {
		// Refresh LRU order within this source.
		variants!.delete(key);
		variants!.set(key, cached);
		return cached.canvas;
	}

	if (typeof document === 'undefined') return image;
	const naturalWidth = Math.max(1, image.naturalWidth);
	const naturalHeight = Math.max(1, image.naturalHeight);
	const maxNatural = Math.max(naturalWidth, naturalHeight);
	const capScale = Math.sqrt(
		MAX_TINT_PIXELS_PER_IMAGE / (naturalWidth * naturalHeight)
	);
	const scale = Math.min(capScale, Math.max(1, requested / maxNatural));
	const width = Math.max(1, Math.round(naturalWidth * scale));
	const height = Math.max(1, Math.round(naturalHeight * scale));

	const canvas = document.createElement('canvas');
	canvas.width = width;
	canvas.height = height;
	const ctx = canvas.getContext('2d');
	if (!ctx) return image;

	ctx.imageSmoothingEnabled = false;
	ctx.drawImage(image, 0, 0, width, height);
	ctx.globalCompositeOperation = 'source-atop';
	ctx.fillStyle = normalized;
	ctx.fillRect(0, 0, width, height);
	ctx.globalCompositeOperation = 'source-over';

	if (variants && variants.size >= MAX_TINTS_PER_IMAGE) evictOldestTint(src);
	if (!variants) {
		variants = new Map();
		tints.set(src, variants);
	}

	const pixels = width * height;
	tintPixels += pixels;
	variants.set(key, { tint: normalized, canvas, pixels });

	while (tintPixels > MAX_TINT_PIXELS_TOTAL) {
		let evicted = false;
		for (const [source, inner] of tints) {
			if (inner.size === 0) continue;
			evictOldestTint(source);
			evicted = true;
			break;
		}
		if (!evicted) break;
	}

	return canvas;
}

function collectSources(nodes: UINode[], into: Set<string>) {
	for (const node of nodes) {
		if (!node.visible) continue;
		if (node.type === 'image' && node.imageProps?.src) into.add(node.imageProps.src);
		if (node.type === 'svg' && node.svgProps?.source.trim()) {
			into.add(svgToDataUrl(node.svgProps.source));
		}
		collectSources(node.children, into);
	}
}

function waitForImage(src: string): Promise<void> {
	return new Promise<void>((resolve) => {
		const entry = entries.get(src);
		if (entry?.ready || entry?.failed) {
			resolve();
			return;
		}
		const image = ensureImage(src, resolve);
		if (!image || isImageReady(image) || isImageFailed(src)) resolve();
	});
}

/** Awaits every image used by the tree so PNG export can draw them synchronously. */
export async function preloadImages(nodes: UINode[]): Promise<void> {
	const sources = new Set<string>();
	collectSources(nodes, sources);

	await Promise.all(
		[...sources].map((src) =>
			Promise.race([
				waitForImage(src),
				new Promise<void>((resolve) => setTimeout(resolve, IMAGE_LOAD_TIMEOUT_MS)),
			])
		)
	);
}

/** Releases decoded images and tinted canvases when the document changes. */
export function clearImageCache(): void {
	entries.clear();
	tints.clear();
	tintPixels = 0;
}
