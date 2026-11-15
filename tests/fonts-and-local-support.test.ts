import { describe, it, expect } from 'bun:test';
import { sanitizeFontFamily, normalizeNode, normalizeDocument } from '../src/lib/utils/nodes';
import { createNode } from '../src/lib/utils/nodeFactory';
import { fontManager, BUILT_IN_FONTS, CURATED_SYSTEM_FONTS } from '../src/lib/stores/fonts.svelte';
import { generateKotlinNanoVG } from '../src/lib/codegen/kotlinNanoVG';

describe('Local Fonts & Custom Font Family Support', () => {
	describe('sanitizeFontFamily', () => {
		it('defaults to Inter for invalid or empty inputs', () => {
			expect(sanitizeFontFamily(null)).toBe('Inter');
			expect(sanitizeFontFamily(undefined)).toBe('Inter');
			expect(sanitizeFontFamily(123)).toBe('Inter');
			expect(sanitizeFontFamily('')).toBe('Inter');
			expect(sanitizeFontFamily('   ')).toBe('Inter');
		});

		it('preserves valid standard font names', () => {
			expect(sanitizeFontFamily('Inter')).toBe('Inter');
			expect(sanitizeFontFamily('Minecraftia')).toBe('Minecraftia');
			expect(sanitizeFontFamily('JetBrains Mono')).toBe('JetBrains Mono');
			expect(sanitizeFontFamily('Arial')).toBe('Arial');
			expect(sanitizeFontFamily('Segoe UI')).toBe('Segoe UI');
			expect(sanitizeFontFamily('Times New Roman')).toBe('Times New Roman');
			expect(sanitizeFontFamily('Cascadia Code')).toBe('Cascadia Code');
		});

		it('strips dangerous injection characters and trims quotes', () => {
			expect(sanitizeFontFamily('"Arial"')).toBe('Arial');
			expect(sanitizeFontFamily('Arial; color: red')).toBe('Arial color: red');
			expect(sanitizeFontFamily('<script>alert(1)</script>')).toBe('scriptalert(1)/script');
			expect(sanitizeFontFamily('Font\\With\\Slashes')).toBe('FontWithSlashes');
			expect(sanitizeFontFamily('{font-family: inherit}')).toBe('font-family: inherit');
		});

		it('clamps font name length to 100 characters', () => {
			const longName = 'A'.repeat(150);
			const sanitized = sanitizeFontFamily(longName);
			expect(sanitized.length).toBe(100);
		});
	});

	describe('Font Lists & Curated System Fonts', () => {
		it('includes core built-in fonts', () => {
			expect(BUILT_IN_FONTS).toContain('Inter');
			expect(BUILT_IN_FONTS).toContain('Minecraftia');
			expect(BUILT_IN_FONTS).toContain('JetBrains Mono');
		});

		it('provides a rich set of cross-platform curated system fonts', () => {
			expect(CURATED_SYSTEM_FONTS.length).toBeGreaterThan(20);
			expect(CURATED_SYSTEM_FONTS).toContain('Arial');
			expect(CURATED_SYSTEM_FONTS).toContain('Segoe UI');
			expect(CURATED_SYSTEM_FONTS).toContain('Roboto');
			expect(CURATED_SYSTEM_FONTS).toContain('Consolas');
			expect(CURATED_SYSTEM_FONTS).toContain('Cascadia Code');
			expect(CURATED_SYSTEM_FONTS).toContain('Times New Roman');
		});
	});

	describe('Font Manager Store', () => {
		it('aggregates all font names without duplicates', () => {
			const all = fontManager.allFontNames;
			expect(all).toContain('Inter');
			expect(all).toContain('Minecraftia');
			expect(all).toContain('JetBrains Mono');
			expect(all).toContain('Arial');

			// Check deduplication
			const set = new Set(all);
			expect(set.size).toBe(all.length);
		});

		it('records and deduplicates custom font names', () => {
			fontManager.addCustomFontName('CustomFontTest1');
			expect(fontManager.customNames).toContain('CustomFontTest1');
			expect(fontManager.allFontNames).toContain('CustomFontTest1');

			// Adding again should not duplicate
			fontManager.addCustomFontName('CustomFontTest1');
			const occurrences = fontManager.customNames.filter((name) => name === 'CustomFontTest1');
			expect(occurrences.length).toBe(1);

			// Built-in fonts are not added to customNames
			fontManager.addCustomFontName('Inter');
			expect(fontManager.customNames).not.toContain('Inter');
		});

		it('correctly reports Local Font Access API support status', () => {
			// In bun test environment, queryLocalFonts is not on window
			expect(typeof fontManager.isLocalFontAccessSupported).toBe('boolean');
		});

		it('handles scanLocalFonts silent option without error popups when unsupported', async () => {
			fontManager.clearStatus();
			const result = await fontManager.scanLocalFonts({ silent: true });
			expect(result.success).toBe(false);
			expect(fontManager.statusMessage).toBeNull();
		});

		it('clears status messages properly', () => {
			fontManager.statusMessage = 'Test error';
			fontManager.statusType = 'error';
			expect(fontManager.statusMessage).toBe('Test error');
			fontManager.clearStatus();
			expect(fontManager.statusMessage).toBeNull();
		});
	});

	describe('Node Normalization with Custom Fonts', () => {
		it('preserves custom font families when normalizing text nodes', () => {
			const textNode = createNode('text');
			if (textNode.textProps) {
				textNode.textProps.fontFamily = 'Comic Sans MS';
			}

			const normalized = normalizeNode(textNode, { ids: new Set<string>(), count: 0 });
			expect(normalized?.textProps?.fontFamily).toBe('Comic Sans MS');
		});

		it('sanitizes malicious font families during document normalization', () => {
			const textNode = createNode('text');
			if (textNode.textProps) {
				textNode.textProps.fontFamily = 'Arial"; background: url(x); "';
			}

			const result = normalizeDocument({
				version: 1,
				nodes: [textNode],
			});

			expect(result.ok).toBe(true);
			if (!result.ok) return;
			const sanitizedFont = result.document.nodes[0].textProps?.fontFamily;
			expect(sanitizedFont).not.toContain('"');
			expect(sanitizedFont).not.toContain(';');
			expect(sanitizedFont).toBe('Arial background: url(x)');
		});
	});

	describe('Codegen Font Handling', () => {
		it('maps monospace fonts to CONSOLAS in Kotlin NanoVG', () => {
			const textNode = createNode('text');
			if (textNode.textProps) {
				textNode.textProps.content = 'Mono Code';
				textNode.textProps.fontFamily = 'Fira Code';
				textNode.textProps.fontSize = 16;
			}

			const code = generateKotlinNanoVG([textNode]);
			expect(code).toContain('NanoVGFonts.CONSOLAS[16f, Style.REGULAR]');
		});

		it('maps sans-serif and other fonts to NUNITO in Kotlin NanoVG', () => {
			const textNode = createNode('text');
			if (textNode.textProps) {
				textNode.textProps.content = 'Custom Heading';
				textNode.textProps.fontFamily = 'Segoe UI';
				textNode.textProps.fontSize = 24;
			}

			const code = generateKotlinNanoVG([textNode]);
			expect(code).toContain('NanoVGFonts.NUNITO[24f, Style.REGULAR]');
		});
	});
});
