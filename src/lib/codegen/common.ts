export interface Rgba {
	r: number;
	g: number;
	b: number;
	a: number;
}

const HEX_RE = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

/** Parse #RGB, #RRGGBB or #RRGGBBAA into 0-255 channels. */
export function parseColor(hex: string, fallback: Rgba = { r: 255, g: 255, b: 255, a: 255 }): Rgba {
	if (!hex || hex === 'transparent') return { r: 0, g: 0, b: 0, a: 0 };
	const value = hex.trim();
	if (!HEX_RE.test(value)) return fallback;

	let clean = value.slice(1);
	if (clean.length === 3) {
		clean = clean
			.split('')
			.map((char) => char + char)
			.join('');
	}

	const r = parseInt(clean.slice(0, 2), 16);
	const g = parseInt(clean.slice(2, 4), 16);
	const b = parseInt(clean.slice(4, 6), 16);
	const a = clean.length === 8 ? parseInt(clean.slice(6, 8), 16) : 255;
	if ([r, g, b, a].some((channel) => Number.isNaN(channel))) return fallback;
	return { r, g, b, a };
}

export function scaleAlpha(color: Rgba, opacity: number): Rgba {
	const factor = Math.min(1, Math.max(0, Number.isFinite(opacity) ? opacity : 1));
	return { ...color, a: Math.round(color.a * factor) };
}

export function toMCColorInt(color: Rgba): string {
	const hex = [color.a, color.r, color.g, color.b]
		.map((channel) => Math.max(0, Math.min(255, channel)).toString(16).padStart(2, '0').toUpperCase())
		.join('');
	return `0x${hex}`;
}

export function hexToMCColorInt(hex: string, opacity = 1): string {
	return toMCColorInt(scaleAlpha(parseColor(hex), opacity));
}

/** Parse a colour into 0..1 floats for GlStateManager.color(...) calls. */
export function hexToFloats(hex: string, opacity = 1): Rgba {
	const color = scaleAlpha(parseColor(hex), opacity);
	const round = (value: number) => Math.round((value / 255) * 1000) / 1000;
	return { r: round(color.r), g: round(color.g), b: round(color.b), a: round(color.a) };
}

/** Treat transparent / zero-alpha tints as "no tint" in every backend. */
export function effectiveTint(tint: string): string {
	const value = String(tint ?? '').trim();
	if (!value) return '#ffffffff';
	return parseColor(value).a === 0 ? '#ffffffff' : value;
}

export function contrastHex(hex: string): string {
	const { r, g, b } = parseColor(hex, { r: 255, g: 255, b: 255, a: 255 });
	const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
	return luminance > 150 ? '#18181b' : '#ffffff';
}

/** Escape a string for a double-quoted Kotlin literal. */
export function escapeKotlin(text: string): string {
	return String(text ?? '')
		.replace(/\\/g, '\\\\')
		.replace(/"/g, '\\"')
		.replace(/\$/g, '\\$')
		.replace(/\r?\n/g, '\\n')
		.replace(/\t/g, '\\t');
}

/** Escape a string for a double-quoted Java literal. */
export function escapeJava(text: string): string {
	return String(text ?? '')
		.replace(/\\/g, '\\\\')
		.replace(/"/g, '\\"')
		.replace(/\r?\n/g, '\\n')
		.replace(/\t/g, '\\t');
}

/** Sanitize text used inside a single-line comment. */
export function commentText(text: string): string {
	return String(text ?? '')
		.replace(/\*\//g, '* /')
		.replace(/[\r\n]+/g, ' ')
		.trim();
}

/** Format a finite number for source output. */
export function num(value: number): string {
	const safe = Number.isFinite(value) ? value : 0;
	return String(Math.round(safe * 1000) / 1000);
}

/** Format a Kotlin Float literal. */
export function f(value: number): string {
	return `${num(value)}f`;
}

/** Format a Java (integer) coordinate. */
export function int(value: number): string {
	return String(Math.round(Number.isFinite(value) ? value : 0));
}

/** Minecraft's bitmap font is six pixels wide per glyph on average. */
export function approxMcTextWidth(text: string): number {
	return String(text ?? '').length * 6;
}

export function indent(level: number): string {
	return ' '.repeat(level * 4);
}

/** Removes Minecraft section formatting codes, for measuring text width. */
export function stripMcFormatting(text: string): string {
	return String(text ?? '').replace(/§[0-9a-fk-or]/gi, '');
}

/** Formats an ARGB color Int for the BlossomClient NanoVG API. */
export function hexToAwtRgb(hex: string, opacity = 1): string {
	const color = scaleAlpha(parseColor(hex), opacity);
	return `Color(${color.r}, ${color.g}, ${color.b}, ${color.a}).rgb`;
}
