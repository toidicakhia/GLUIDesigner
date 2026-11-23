import { editor } from '$lib/stores/editor.svelte';
import { generateKotlinNanoVG } from '$lib/codegen/kotlinNanoVG';
import { generateVanillaMinecraft } from '$lib/codegen/vanillaOpenGL';
import { renderScreenPng } from '$lib/canvas/exportImage';

export function getExportFileName(format: 'kotlin' | 'vanilla' | 'json' | 'png'): string {
	const base =
		editor.documentName
			.trim()
			.replace(/[^a-z0-9]+/gi, '-')
			.replace(/^-|-$/g, '') || 'gl-ui-document';

	if (format === 'kotlin') return 'GeneratedScreen.kt';
	if (format === 'vanilla') return 'CustomGuiScreen.java';
	if (format === 'json') return `${base}.json`;
	return `${base}.png`;
}

export function downloadBlob(content: string, filename: string, mimeType = 'text/plain;charset=utf-8') {
	if (typeof document === 'undefined') return;
	const blob = new Blob([content], { type: mimeType });
	const url = URL.createObjectURL(blob);
	const link = document.createElement('a');
	link.href = url;
	link.download = filename;
	link.click();
	setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportDocumentJson() {
	const content = JSON.stringify(editor.exportDocument(), null, 2);
	downloadBlob(content, getExportFileName('json'), 'application/json');
}

export function exportKotlinFile() {
	const code = generateKotlinNanoVG(editor.nodes);
	downloadBlob(code, getExportFileName('kotlin'), 'text/x-kotlin;charset=utf-8');
}

export function exportJavaFile() {
	const code = generateVanillaMinecraft(editor.nodes);
	downloadBlob(code, getExportFileName('vanilla'), 'text/x-java;charset=utf-8');
}

export async function exportPngFile(): Promise<boolean> {
	if (typeof document === 'undefined') return false;
	try {
		const screen = editor.scaledResolution;
		const url = await renderScreenPng(
			editor.nodes,
			screen.width,
			screen.height,
			2,
			editor.background
		);
		if (!url) return false;
		const link = document.createElement('a');
		link.href = url;
		link.download = getExportFileName('png');
		link.click();
		return true;
	} catch (err) {
		console.error('Export PNG failed:', err);
		return false;
	}
}

/** Exports every top-level frame/panel as its own 2x PNG. */
export async function exportAllFramesPng(): Promise<number> {
	if (typeof document === 'undefined') return 0;
	const frames = editor.nodes.filter(
		(node) => node.visible && (node.type === 'frame' || node.type === 'panel')
	);
	let saved = 0;
	for (const [index, frame] of frames.entries()) {
		try {
			const { width, height, x, y } = frame.transform;
			const url = await renderScreenPng([frame], width, height, 2, editor.background, {
				x,
				y,
			});
			if (!url) continue;
			const name =
				frame.name.trim().replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'frame';
			const link = document.createElement('a');
			link.href = url;
			link.download = `${name}.png`;
			link.click();
			saved++;
			// Give the browser a beat between downloads so none are dropped.
			if (index < frames.length - 1) await new Promise((resolve) => setTimeout(resolve, 120));
		} catch (err) {
			console.error('Batch frame export failed:', err);
		}
	}
	return saved;
}
