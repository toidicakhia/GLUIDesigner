import { describe, it, expect } from 'bun:test';
import { getExportFileName } from '../src/lib/utils/exportFiles';
import { editor } from '../src/lib/stores/editor.svelte';

describe('Export to File (exportFiles.ts)', () => {
	it('computes correct filenames for each format based on document name', () => {
		editor.documentName = 'My Awesome Screen';
		expect(getExportFileName('kotlin')).toBe('GeneratedScreen.kt');
		expect(getExportFileName('vanilla')).toBe('CustomGuiScreen.java');
		expect(getExportFileName('json')).toBe('My-Awesome-Screen.json');
		expect(getExportFileName('png')).toBe('My-Awesome-Screen.png');

		editor.documentName = '  ';
		expect(getExportFileName('json')).toBe('gl-ui-document.json');
		expect(getExportFileName('png')).toBe('gl-ui-document.png');
	});
});
