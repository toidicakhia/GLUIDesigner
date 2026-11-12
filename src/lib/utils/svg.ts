export const MAX_SVG_SOURCE_LENGTH = 500_000;
const MAX_RASTER_DIMENSION = 4096;

/** Replaces lone surrogates so encode/base64 steps never throw. */
export function wellFormedString(value: string): string {
	return value.replace(
		/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g,
		'�'
	);
}

function bytesToBase64(bytes: Uint8Array): string {
	let binary = '';
	const chunk = 0x8000;
	for (let index = 0; index < bytes.length; index += chunk) {
		binary += String.fromCharCode(...bytes.subarray(index, index + chunk));
	}
	return btoa(binary);
}

/** Wraps raw SVG markup in an image-safe data URL (scripts do not run in <img>). */
export function svgToDataUrl(source: string): string {
	// TextEncoder maps unpaired surrogates to U+FFFD instead of throwing.
	const bytes = new TextEncoder().encode(wellFormedString(source));
	return `data:image/svg+xml;base64,${bytesToBase64(bytes)}`;
}

export function loadSvgImage(source: string): Promise<HTMLImageElement> {
	return new Promise((resolve, reject) => {
		const image = new Image();
		image.onload = () => resolve(image);
		image.onerror = () => reject(new Error('SVG could not be loaded'));
		image.src = svgToDataUrl(source);
	});
}

/** Rasterizes SVG markup to a PNG data URL at the requested pixel size. */
export async function rasterizeSvg(
	source: string,
	width: number,
	height: number
): Promise<string> {
	const image = await loadSvgImage(source);
	const targetWidth = Math.max(
		1,
		Math.round(width || image.naturalWidth || 512)
	);
	const targetHeight = Math.max(
		1,
		Math.round(height || image.naturalHeight || 512)
	);
	const scale = Math.min(
		1,
		MAX_RASTER_DIMENSION / Math.max(targetWidth, targetHeight),
		Math.sqrt(
			(MAX_RASTER_DIMENSION * MAX_RASTER_DIMENSION) /
				(targetWidth * targetHeight)
		)
	);
	const rasterWidth = Math.max(1, Math.round(targetWidth * scale));
	const rasterHeight = Math.max(1, Math.round(targetHeight * scale));

	const canvas = document.createElement('canvas');
	canvas.width = rasterWidth;
	canvas.height = rasterHeight;
	const ctx = canvas.getContext('2d');
	if (!ctx) throw new Error('Canvas is unavailable');
	ctx.imageSmoothingEnabled = true;
	ctx.drawImage(image, 0, 0, rasterWidth, rasterHeight);
	const url = canvas.toDataURL('image/png');
	if (!url.startsWith('data:image/png') || url.length <= 22) {
		throw new Error('SVG is too large to rasterize');
	}
	return url;
}

export function downloadDataUrl(url: string, filename: string) {
	const link = document.createElement('a');
	link.href = url;
	link.download = filename;
	link.click();
}
