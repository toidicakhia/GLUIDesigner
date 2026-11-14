import { describe, it, expect } from 'bun:test';
import {
	MAX_DOCUMENT_BYTES,
	MAX_EMBEDDED_IMAGE_BYTES,
	MAX_IMAGE_DATA_URL,
} from '../src/lib/utils/limits';
import {
	MAX_SVG_SOURCE_LENGTH,
	wellFormedString,
	svgToDataUrl,
} from '../src/lib/utils/svg';
import { copyText } from '../src/lib/utils/clipboard';

describe('Resource Limits & Safety Constants (limits.ts)', () => {
	it('defines reasonable size caps for documents and assets', () => {
		expect(MAX_DOCUMENT_BYTES).toBe(5_000_000);
		expect(MAX_EMBEDDED_IMAGE_BYTES).toBe(3_500_000);
		expect(MAX_IMAGE_DATA_URL).toBe(1_100_000);

		// Document limit must comfortably accommodate embedded images
		expect(MAX_DOCUMENT_BYTES).toBeGreaterThan(MAX_EMBEDDED_IMAGE_BYTES);
		expect(MAX_EMBEDDED_IMAGE_BYTES).toBeGreaterThan(MAX_IMAGE_DATA_URL);
	});
});

describe('SVG Sanitization and Conversion (svg.ts)', () => {
	it('defines SVG source size cap', () => {
		expect(MAX_SVG_SOURCE_LENGTH).toBe(500_000);
	});

	it('wellFormedString handles normal strings without modification', () => {
		const input = '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><rect /></svg>';
		expect(wellFormedString(input)).toBe(input);
	});

	it('wellFormedString strips or replaces unpaired lone surrogates', () => {
		// Lone high surrogate (\uD800) without trailing low surrogate
		const invalidHigh = 'test \uD800 surrogate';
		expect(wellFormedString(invalidHigh)).toBe('test \uFFFD surrogate');

		// Lone low surrogate (\uDC00) without leading high surrogate
		const invalidLow = 'test \uDC00 surrogate';
		expect(wellFormedString(invalidLow)).toBe('test \uFFFD surrogate');

		// Valid surrogate pair (e.g. emoji U+1F600 = \uD83D\uDE00) must remain intact
		const emoji = 'icon: \uD83D\uDE00';
		expect(wellFormedString(emoji)).toBe('icon: 😀');
	});

	it('svgToDataUrl creates valid base64 data URI', () => {
		const rawSvg = '<svg viewBox="0 0 10 10"><circle cx="5" cy="5" r="5" fill="red"/></svg>';
		const dataUrl = svgToDataUrl(rawSvg);

		expect(dataUrl.startsWith('data:image/svg+xml;base64,')).toBe(true);

		// Extract base64 payload and decode
		const base64 = dataUrl.replace('data:image/svg+xml;base64,', '');
		const decoded = atob(base64);
		expect(decoded).toBe(rawSvg);
	});
});

describe('Clipboard Utilities (clipboard.ts)', () => {
	it('handles copyText in environments with mock navigator.clipboard', async () => {
		// Save existing or undefined
		const originalClipboard = globalThis.navigator?.clipboard;
		let written = '';

		// Mock clipboard
		Object.defineProperty(globalThis.navigator, 'clipboard', {
			value: {
				writeText: async (text: string) => {
					written = text;
				},
			},
			configurable: true,
			writable: true,
		});

		const result = await copyText('Hello GL UI Designer');
		expect(result).toBe(true);
		expect(written).toBe('Hello GL UI Designer');

		// Restore
		if (originalClipboard) {
			Object.defineProperty(globalThis.navigator, 'clipboard', {
				value: originalClipboard,
				configurable: true,
				writable: true,
			});
		}
	});
});
