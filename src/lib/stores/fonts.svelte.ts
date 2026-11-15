import { editor } from './editor.svelte';

export interface FileFont {
	name: string;
	fileName: string;
	format?: string;
}

const STORAGE_KEY_SCANNED = 'gl-ui-fonts-scanned';
const STORAGE_KEY_CUSTOM = 'gl-ui-fonts-custom-names';
const DB_NAME = 'gl-ui-fonts-db';
const DB_VERSION = 1;
const STORE_NAME = 'fonts';

/** Curated list of common system fonts pre-installed on Windows, macOS, and Linux. */
export const CURATED_SYSTEM_FONTS = [
	// Sans-Serif
	'Arial',
	'Arial Black',
	'Calibri',
	'Candara',
	'Corbel',
	'DejaVu Sans',
	'Franklin Gothic Medium',
	'Helvetica',
	'Helvetica Neue',
	'Impact',
	'Lucida Sans Unicode',
	'Montserrat',
	'Open Sans',
	'Poppins',
	'Roboto',
	'San Francisco',
	'Segoe UI',
	'Segoe UI Variable',
	'Tahoma',
	'Trebuchet MS',
	'Ubuntu',
	'Verdana',

	// Monospace
	'Cascadia Code',
	'Consolas',
	'Courier New',
	'DejaVu Sans Mono',
	'Fira Code',
	'Liberation Mono',
	'Lucida Console',
	'Menlo',
	'Monaco',
	'Source Code Pro',

	// Serif
	'Cambria',
	'Constantia',
	'Georgia',
	'Garamond',
	'Palatino Linotype',
	'Times New Roman'
] as const;

export const BUILT_IN_FONTS = ['Inter', 'Minecraftia', 'JetBrains Mono'] as const;

function openFontDb(): Promise<IDBDatabase> {
	return new Promise((resolve, reject) => {
		if (typeof indexedDB === 'undefined') {
			return reject(new Error('IndexedDB not available'));
		}
		const request = indexedDB.open(DB_NAME, DB_VERSION);
		request.onupgradeneeded = () => {
			const db = request.result;
			if (!db.objectStoreNames.contains(STORE_NAME)) {
				db.createObjectStore(STORE_NAME, { keyPath: 'name' });
			}
		};
		request.onsuccess = () => resolve(request.result);
		request.onerror = () => reject(request.error);
	});
}

async function saveFontFileToDb(name: string, fileName: string, buffer: ArrayBuffer): Promise<void> {
	try {
		const db = await openFontDb();
		await new Promise<void>((resolve, reject) => {
			const tx = db.transaction(STORE_NAME, 'readwrite');
			const store = tx.objectStore(STORE_NAME);
			const req = store.put({ name, fileName, data: buffer, addedAt: Date.now() });
			req.onsuccess = () => resolve();
			req.onerror = () => reject(req.error);
		});
	} catch (e) {
		console.warn('Could not cache font in IndexedDB:', e);
	}
}

async function loadAllFontFilesFromDb(): Promise<Array<{ name: string; fileName: string; data: ArrayBuffer }>> {
	try {
		const db = await openFontDb();
		return new Promise((resolve, reject) => {
			const tx = db.transaction(STORE_NAME, 'readonly');
			const store = tx.objectStore(STORE_NAME);
			const req = store.getAll();
			req.onsuccess = () => resolve(req.result || []);
			req.onerror = () => reject(req.error);
		});
	} catch {
		return [];
	}
}

async function deleteFontFileFromDb(name: string): Promise<void> {
	try {
		const db = await openFontDb();
		await new Promise<void>((resolve, reject) => {
			const tx = db.transaction(STORE_NAME, 'readwrite');
			const store = tx.objectStore(STORE_NAME);
			const req = store.delete(name);
			req.onsuccess = () => resolve();
			req.onerror = () => reject(req.error);
		});
	} catch (e) {
		console.warn('Could not delete font from IndexedDB:', e);
	}
}

class FontManagerState {
	/** Scanned local fonts discovered via Local Font Access API */
	scannedLocalFonts = $state<string[]>([]);
	/** Fonts loaded from file (.ttf, .otf, .woff, .woff2) */
	fileFonts = $state<FileFont[]>([]);
	/** User-entered custom font names */
	customNames = $state<string[]>([]);

	isScanning = $state(false);
	statusMessage = $state<string | null>(null);
	statusType = $state<'info' | 'success' | 'error'>('info');

	private isInitialized = false;

	/** Whether the browser supports the Local Font Access API */
	get isLocalFontAccessSupported(): boolean {
		return typeof window !== 'undefined' && 'queryLocalFonts' in window;
	}

	/** Total count of local fonts discovered on machine */
	get localFontCount(): number {
		return this.scannedLocalFonts.length;
	}

	/** Total count of custom font files loaded */
	get fileFontCount(): number {
		return this.displayFileFonts.length;
	}

	/**
	 * Scanned local fonts deduplicated against built-in fonts and uploaded font files.
	 */
	get displayLocalFonts(): string[] {
		const seen = new Set<string>();
		for (const f of BUILT_IN_FONTS) seen.add(f.toLowerCase());
		for (const f of this.fileFonts) seen.add(f.name.toLowerCase());

		const result: string[] = [];
		for (const font of this.scannedLocalFonts) {
			const clean = font.trim();
			if (!clean || clean.startsWith('@')) continue;
			const key = clean.toLowerCase();
			if (!seen.has(key)) {
				seen.add(key);
				result.push(clean);
			}
		}
		return result;
	}

	/**
	 * Recent custom fonts deduplicated against built-in, uploaded, and scanned local fonts.
	 */
	get displayCustomFonts(): string[] {
		const seen = new Set<string>();
		for (const f of BUILT_IN_FONTS) seen.add(f.toLowerCase());
		for (const f of this.fileFonts) seen.add(f.name.toLowerCase());
		for (const f of this.scannedLocalFonts) seen.add(f.toLowerCase());

		const result: string[] = [];
		for (const font of this.customNames) {
			const clean = font.trim();
			if (!clean || clean.startsWith('@')) continue;
			const key = clean.toLowerCase();
			if (!seen.has(key)) {
				seen.add(key);
				result.push(clean);
			}
		}
		return result;
	}

	/**
	 * Popular system fonts deduplicated against built-in, uploaded, scanned local, and custom fonts.
	 * Only shown when local fonts have NOT been scanned yet to avoid duplicate identical font names.
	 */
	get displayPopularFonts(): string[] {
		if (this.scannedLocalFonts.length > 0) {
			return [];
		}

		const seen = new Set<string>();
		for (const f of BUILT_IN_FONTS) seen.add(f.toLowerCase());
		for (const f of this.fileFonts) seen.add(f.name.toLowerCase());
		for (const f of this.customNames) seen.add(f.toLowerCase());

		const result: string[] = [];
		for (const font of CURATED_SYSTEM_FONTS) {
			const clean = font.trim();
			if (!clean || clean.startsWith('@')) continue;
			const key = clean.toLowerCase();
			if (!seen.has(key)) {
				seen.add(key);
				result.push(clean);
			}
		}
		return result;
	}

	/**
	 * Uploaded font files deduplicated against built-in fonts.
	 */
	get displayFileFonts(): FileFont[] {
		const seen = new Set<string>();
		for (const f of BUILT_IN_FONTS) seen.add(f.toLowerCase());

		const result: FileFont[] = [];
		for (const f of this.fileFonts) {
			const clean = f.name.trim();
			if (!clean || clean.startsWith('@')) continue;
			const key = clean.toLowerCase();
			if (!seen.has(key)) {
				seen.add(key);
				result.push(f);
			}
		}
		return result;
	}

	/** All unique available font names sorted and deduplicated case-insensitively */
	get allFontNames(): string[] {
		const map = new Map<string, string>();
		const add = (name: string) => {
			const clean = name.trim();
			if (!clean || clean.startsWith('@')) return;
			const key = clean.toLowerCase();
			if (!map.has(key)) {
				map.set(key, clean);
			}
		};

		for (const f of BUILT_IN_FONTS) add(f);
		for (const f of this.fileFonts) add(f.name);
		for (const f of this.scannedLocalFonts) add(f);
		for (const f of this.customNames) add(f);
		if (this.scannedLocalFonts.length === 0) {
			for (const f of CURATED_SYSTEM_FONTS) add(f);
		}

		return Array.from(map.values());
	}

	async init() {
		if (this.isInitialized) return;
		this.isInitialized = true;

		// 1. Load scanned local fonts from localStorage
		if (typeof localStorage !== 'undefined') {
			try {
				const savedScanned = localStorage.getItem(STORAGE_KEY_SCANNED);
				if (savedScanned) {
					const parsed = JSON.parse(savedScanned);
					if (Array.isArray(parsed)) {
						this.scannedLocalFonts = parsed.filter((item): item is string => typeof item === 'string');
					}
				}
				const savedCustom = localStorage.getItem(STORAGE_KEY_CUSTOM);
				if (savedCustom) {
					const parsed = JSON.parse(savedCustom);
					if (Array.isArray(parsed)) {
						this.customNames = parsed.filter((item): item is string => typeof item === 'string');
					}
				}
			} catch {
				// Ignore storage read errors
			}
		}

		// 2. Rehydrate font files from IndexedDB
		if (typeof document !== 'undefined' && 'fonts' in document) {
			try {
				const cachedFonts = await loadAllFontFilesFromDb();
				const loadedFiles: FileFont[] = [];
				for (const item of cachedFonts) {
					try {
						const fontFace = new FontFace(item.name, item.data);
						await fontFace.load();
						document.fonts.add(fontFace);
						loadedFiles.push({ name: item.name, fileName: item.fileName });
					} catch (e) {
						console.warn(`Failed to rehydrate font ${item.name}:`, e);
					}
				}
				this.fileFonts = loadedFiles;
			} catch (e) {
				console.warn('Failed to load cached fonts from IndexedDB:', e);
			}
		}

		// 3. Automatically discover & scan local machine fonts
		this.setupAutoScan();
	}

	private hasAutoScanned = false;

	/**
	 * Silently triggers auto-scan if local font access is supported.
	 */
	async autoScan() {
		if (!this.isLocalFontAccessSupported) return;
		return this.scanLocalFonts({ silent: true, auto: true });
	}

	/**
	 * Automatically discovers local fonts in the background if permission is granted,
	 * or registers a one-time user interaction listener to trigger queryLocalFonts.
	 */
	async setupAutoScan() {
		if (!this.isLocalFontAccessSupported || typeof window === 'undefined') return;

		// 1. If permission is already granted, scan immediately in the background
		if (typeof navigator !== 'undefined' && navigator.permissions?.query) {
			try {
				const perm = await navigator.permissions.query({ name: 'local-fonts' as PermissionName });
				if (perm.state === 'granted') {
					this.hasAutoScanned = true;
					await this.scanLocalFonts({ silent: true, auto: true });
				}
				perm.onchange = () => {
					if (perm.state === 'granted') {
						this.scanLocalFonts({ silent: true, auto: true });
					}
				};
			} catch {
				// Permission query for 'local-fonts' might not be available in all browsers
			}
		}

		// 2. Direct attempt (succeeds without gesture if already allowed)
		if (!this.hasAutoScanned && this.scannedLocalFonts.length === 0) {
			try {
				const res = await this.scanLocalFonts({ silent: true, auto: true });
				if (res.success) {
					this.hasAutoScanned = true;
					return;
				}
			} catch {
				// Needs user gesture if permission not yet requested
			}
		}

		// 3. One-time gesture listener on first interaction (click or keydown)
		const onFirstGesture = async () => {
			window.removeEventListener('click', onFirstGesture);
			window.removeEventListener('keydown', onFirstGesture);
			if (!this.hasAutoScanned && this.scannedLocalFonts.length === 0) {
				this.hasAutoScanned = true;
				await this.scanLocalFonts({ silent: true, auto: true });
			}
		};

		window.addEventListener('click', onFirstGesture, { once: true });
		window.addEventListener('keydown', onFirstGesture, { once: true });
	}

	/**
	 * Queries local fonts installed on the user's computer using the Local Font Access API.
	 */
	async scanLocalFonts(options: { silent?: boolean; auto?: boolean } = {}): Promise<{ success: boolean; count: number; error?: string }> {
		if (!this.isLocalFontAccessSupported) {
			if (!options.silent) {
				this.statusMessage = 'Local Font Access API is not supported in this browser. You can still type local font names or upload .ttf/.otf files.';
				this.statusType = 'info';
			}
			return { success: false, count: 0, error: 'Not supported' };
		}

		this.isScanning = true;
		if (!options.silent) {
			this.statusMessage = 'Scanning local system fonts...';
			this.statusType = 'info';
		}

		try {
			// Query fonts with browser permission
			const fonts: Array<{ family: string }> = await (window as unknown as { queryLocalFonts: () => Promise<Array<{ family: string }>> }).queryLocalFonts();
			const familyMap = new Map<string, string>();

			for (const f of fonts) {
				if (f.family && typeof f.family === 'string') {
					const clean = f.family.trim();
					// Skip vertical writing variants starting with @
					if (!clean || clean.startsWith('@')) continue;
					const key = clean.toLowerCase();
					if (!familyMap.has(key)) {
						familyMap.set(key, clean);
					}
				}
			}

			const sorted = Array.from(familyMap.values()).sort((a, b) => a.localeCompare(b));
			this.scannedLocalFonts = sorted;

			if (typeof localStorage !== 'undefined') {
				try {
					localStorage.setItem(STORAGE_KEY_SCANNED, JSON.stringify(sorted));
				} catch {
					// Ignore storage quota
				}
			}

			if (!options.silent) {
				this.statusMessage = `Connected ${sorted.length} local system fonts!`;
				this.statusType = 'success';
			}
			editor.touch();
			return { success: true, count: sorted.length };
		} catch (err: unknown) {
			const error = err as Error;
			const isAbort = error?.name === 'AbortError' || error?.name === 'NotAllowedError';
			if (!options.silent) {
				this.statusMessage = isAbort
					? 'Local font access permission was denied or dismissed.'
					: `Failed to scan local fonts: ${error?.message || 'Could not access system fonts'}`;
				this.statusType = 'error';
			}
			return { success: false, count: 0, error: error?.message };
		} finally {
			this.isScanning = false;
		}
	}

	/**
	 * Loads a font file (.ttf, .otf, .woff, .woff2) into the document and caches it.
	 */
	async loadFontFile(file: File, customName?: string): Promise<string> {
		if (!file) throw new Error('No file provided');

		// 25MB safety limit
		if (file.size > 25 * 1024 * 1024) {
			throw new Error('Font file is too large (maximum 25MB)');
		}

		// Extract font name from file name or use customName
		const baseName = customName?.trim() || file.name.replace(/\.[^/.]+$/, '').trim();
		const fontName = baseName.replace(/["\\;{}<>]/g, '').trim() || 'CustomFont';

		const buffer = await file.arrayBuffer();

		if (typeof document !== 'undefined' && 'fonts' in document) {
			const fontFace = new FontFace(fontName, buffer);
			const loadedFace = await fontFace.load();
			document.fonts.add(loadedFace);
		}

		// Save to IndexedDB
		await saveFontFileToDb(fontName, file.name, buffer);

		// Add to fileFonts state if not already there
		const existingIndex = this.fileFonts.findIndex((f) => f.name.toLowerCase() === fontName.toLowerCase());
		if (existingIndex >= 0) {
			this.fileFonts[existingIndex] = { name: fontName, fileName: file.name };
		} else {
			this.fileFonts = [...this.fileFonts, { name: fontName, fileName: file.name }];
		}

		this.statusMessage = `Successfully loaded font "${fontName}"!`;
		this.statusType = 'success';
		editor.touch();
		return fontName;
	}

	/**
	 * Removes a previously loaded font file.
	 */
	async removeFontFile(fontName: string): Promise<void> {
		this.fileFonts = this.fileFonts.filter((f) => f.name !== fontName);
		await deleteFontFileFromDb(fontName);
		this.statusMessage = `Removed font "${fontName}".`;
		this.statusType = 'info';
		editor.touch();
	}

	/**
	 * Records a user-typed custom font name (e.g. installed local font name).
	 */
	addCustomFontName(name: string) {
		const clean = name.replace(/["\\;{}<>]/g, '').trim();
		if (!clean || clean.startsWith('@')) return;
		const lower = clean.toLowerCase();

		// Do not add if already present in built-in fonts, scanned local fonts, or uploaded file fonts
		if (BUILT_IN_FONTS.some((f) => f.toLowerCase() === lower)) return;
		if (this.scannedLocalFonts.some((f) => f.toLowerCase() === lower)) return;
		if (this.fileFonts.some((f) => f.name.toLowerCase() === lower)) return;

		if (!this.customNames.some((f) => f.toLowerCase() === lower)) {
			this.customNames = [clean, ...this.customNames.filter((f) => f.toLowerCase() !== lower)].slice(0, 50);
			if (typeof localStorage !== 'undefined') {
				try {
					localStorage.setItem(STORAGE_KEY_CUSTOM, JSON.stringify(this.customNames));
				} catch {
					// Ignore
				}
			}
		}
	}

	clearStatus() {
		this.statusMessage = null;
	}
}

export const fontManager = new FontManagerState();
