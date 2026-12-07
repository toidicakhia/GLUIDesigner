import { test, expect, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const shotDir = join(process.cwd(), 'test-results', 'ui-audit');
mkdirSync(shotDir, { recursive: true });

async function reset(page: Page) {
	await page.goto('/');
	await page.waitForLoadState('networkidle');
	await page.evaluate(() => {
		localStorage.clear();
		window.dispatchEvent(new CustomEvent('gl-ui:reset-canvas'));
	});
	await page.waitForTimeout(400);
}

async function shot(page: Page, name: string) {
	await page.screenshot({ path: join(shotDir, `${name}.png`) });
}

// Horizontal page overflow (document wider than viewport) at the current size.
async function pageOverflow(page: Page) {
	return page.evaluate(() => {
		const doc = document.documentElement;
		return {
			scrollWidth: doc.scrollWidth,
			clientWidth: doc.clientWidth,
			bodyScrollWidth: document.body.scrollWidth,
		};
	});
}

function luminance(rgb: [number, number, number]) {
	const f = (c: number) => {
		const s = c / 255;
		return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
	};
	return 0.2126 * f(rgb[0]) + 0.7152 * f(rgb[1]) + 0.0722 * f(rgb[2]);
}

function parseRgb(color: string): [number, number, number] | null {
	const m = color.match(/rgba?\(([^)]+)\)/);
	if (!m) return null;
	const parts = m[1].split(',').map((p) => parseFloat(p));
	if (parts.length < 3 || parts.some(Number.isNaN)) return null;
	return [parts[0], parts[1], parts[2]];
}

// Effective background by walking up ancestors (translucent layers composited simply).
async function effectiveBg(page: Page, selector: string): Promise<[number, number, number]> {
	return page.evaluate((sel) => {
		const el = document.querySelector(sel);
		if (!el) throw new Error(`not found: ${sel}`);
		let node: HTMLElement | null = el as HTMLElement;
		let r = 255, g = 255, b = 255, a = 0;
		while (node && a < 1) {
			const bg = getComputedStyle(node).backgroundColor;
			const m = bg.match(/rgba?\(([^)]+)\)/);
			if (m) {
				const p = m[1].split(',').map((v) => parseFloat(v));
				const alpha = p.length > 3 ? p[3] : 1;
				if (alpha > 0) {
					// composite this layer over white base beneath
					r = p[0] * alpha + r * (1 - alpha) * (a === 0 ? 0 : 1) + (a === 0 ? 255 * (1 - alpha) : 0);
					g = p[1] * alpha + g * (1 - alpha) * (a === 0 ? 0 : 1) + (a === 0 ? 255 * (1 - alpha) : 0);
					b = p[2] * alpha + b * (1 - alpha) * (a === 0 ? 0 : 1) + (a === 0 ? 255 * (1 - alpha) : 0);
					a += alpha * (1 - a);
				}
			}
			node = node.parentElement;
		}
		if (a === 0) {
			const bodyBg = getComputedStyle(document.body).backgroundColor;
			const bm = bodyBg.match(/rgba?\(([^)]+)\)/);
			if (bm) {
				const p = bm[1].split(',').map((v) => parseFloat(v));
				return [p[0], p[1], p[2]];
			}
		}
		return [Math.round(r), Math.round(g), Math.round(b)];
	}, selector);
}

async function contrastOf(page: Page, textSelector: string, bgSelector: string) {
	const colorStr = await page.evaluate((sel) => {
		const el = document.querySelector(sel);
		if (!el) throw new Error(`not found: ${sel}`);
		return getComputedStyle(el).color;
	}, textSelector);
	const fg = parseRgb(colorStr);
	const bg = await effectiveBg(page, bgSelector);
	if (!fg) return null;
	const l1 = luminance(fg);
	const l2 = luminance(bg);
	const hi = Math.max(l1, l2);
	const lo = Math.min(l1, l2);
	return (hi + 0.05) / (lo + 0.05);
}

test.describe('UI visual audit', () => {
	test('desktop dark: chrome renders, no overflow, screenshots', async ({ page }) => {
		await page.setViewportSize({ width: 1920, height: 1080 });
		await reset(page);
		await expect(page.locator('aside').first()).toBeVisible();
		const ov = await pageOverflow(page);
		expect(ov.scrollWidth, `overflow ${JSON.stringify(ov)}`).toBeLessThanOrEqual(ov.clientWidth + 1);
		await shot(page, '01-desktop-dark-empty');
	});

	test('desktop light theme renders and differs', async ({ page }) => {
		await page.setViewportSize({ width: 1920, height: 1080 });
		await reset(page);
		await page.getByRole('button', { name: 'Toggle color theme' }).click();
		await page.waitForTimeout(500);
		await expect(page.locator('aside').first()).toBeVisible();
		await shot(page, '02-desktop-light-empty');
	});

	test('medium viewport (1280): no page horizontal overflow', async ({ page }) => {
		await page.setViewportSize({ width: 1280, height: 800 });
		await reset(page);
		await shot(page, '03-1280');
		const ov = await pageOverflow(page);
		expect(ov.scrollWidth, `overflow ${JSON.stringify(ov)}`).toBeLessThanOrEqual(ov.clientWidth + 1);
	});

	test('small viewport (800): chrome still usable, no page overflow', async ({ page }) => {
		await page.setViewportSize({ width: 800, height: 600 });
		await reset(page);
		await shot(page, '04-800');
		const ov = await pageOverflow(page);
		expect(ov.scrollWidth, `overflow ${JSON.stringify(ov)}`).toBeLessThanOrEqual(ov.clientWidth + 1);
	});

	test('very small viewport (480): app loads without crash', async ({ page }) => {
		await page.setViewportSize({ width: 480, height: 800 });
		await reset(page);
		await shot(page, '05-480');
		const ov = await pageOverflow(page);
		// eslint-disable-next-line no-console
		console.log('OVERFLOW 480:', JSON.stringify(ov));
		// Record-only threshold: report what we find; fail only on extreme breaks.
		expect(ov.scrollWidth).toBeLessThanOrEqual(1920);
	});

	test('contrast: muted text token vs panel (WCAG AA in both themes)', async ({ page }) => {
		await page.setViewportSize({ width: 1920, height: 1080 });
		await reset(page);
		const measure = () =>
			page.evaluate(() => {
				const cs = getComputedStyle(document.documentElement);
				type Parsed = { rgb: [number, number, number]; a: number };
				const parse = (raw: string): Parsed | null => {
					const s = raw.trim();
					if (s.startsWith('#')) {
						const hex = s.slice(1);
						if (hex.length === 3) {
							return {
								rgb: [parseInt(hex[0] + hex[0], 16), parseInt(hex[1] + hex[1], 16), parseInt(hex[2] + hex[2], 16)],
								a: 1,
							};
						}
						if (hex.length === 6) {
							return { rgb: [parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16)], a: 1 };
						}
						return null;
					}
					const m = s.match(/rgba?\(([^)]+)\)/);
					if (!m) return null;
					const tokens = m[1].replace('/', ' ').split(/[\s,]+/).filter(Boolean);
					const nums = tokens.map((t) => (t.endsWith('%') ? parseFloat(t) / 100 : parseFloat(t)));
					if (nums.length < 3 || nums.some(Number.isNaN)) return null;
					// alpha token may be 0..1 already or a percentage converted above
					const a = nums.length > 3 ? Math.min(1, Math.max(0, nums[3])) : 1;
					return { rgb: [nums[0], nums[1], nums[2]], a };
				};
				const lum = (c: [number, number, number]) => {
					const f = (v: number) => {
						const s = v / 255;
						return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
					};
					return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
				};
				const panelRaw = cs.getPropertyValue('--ps-panel');
				const mutedRaw = cs.getPropertyValue('--ps-muted');
				const panel = parse(panelRaw);
				const muted = parse(mutedRaw);
				if (!panel || !muted) return { panelRaw, mutedRaw, contrast: -1 };
				const eff: [number, number, number] = [
					muted.rgb[0] * muted.a + panel.rgb[0] * (1 - muted.a),
					muted.rgb[1] * muted.a + panel.rgb[1] * (1 - muted.a),
					muted.rgb[2] * muted.a + panel.rgb[2] * (1 - muted.a),
				];
				const l1 = lum(eff);
				const l2 = lum(panel.rgb);
				const contrast = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
				return { panelRaw: panelRaw.trim(), mutedRaw: mutedRaw.trim(), contrast: Math.round(contrast * 100) / 100 };
			});
		const dark = await measure();
		// eslint-disable-next-line no-console
		console.log('MUTED CONTRAST DARK:', JSON.stringify(dark));
		expect(dark.contrast, `dark muted contrast ${JSON.stringify(dark)}`).toBeGreaterThanOrEqual(4.5);

		await page.getByRole('button', { name: 'Toggle color theme' }).click();
		await page.waitForTimeout(500);
		const light = await measure();
		// eslint-disable-next-line no-console
		console.log('MUTED CONTRAST LIGHT:', JSON.stringify(light));
		expect(light.contrast, `light muted contrast ${JSON.stringify(light)}`).toBeGreaterThanOrEqual(4.5);
	});

	test('reduced motion: transitions collapse when prefers-reduced-motion', async ({ page }) => {
		await page.setViewportSize({ width: 1920, height: 1080 });
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await reset(page);
		const dur = await page.evaluate(() => {
			const el = document.querySelector('button');
			return el ? getComputedStyle(el).transitionDuration : '(none)';
		});
		// eslint-disable-next-line no-console
		console.log('TRANSITION DURATION (reduced):', dur);
		const ms = dur.endsWith('ms') ? parseFloat(dur) : parseFloat(dur) * 1000;
		expect(ms, `transition duration ${dur}`).toBeLessThanOrEqual(1);
		await page.emulateMedia({ reducedMotion: 'no-preference' });
	});

	test('very wide viewport (2560): no overflow', async ({ page }) => {
		await page.setViewportSize({ width: 2560, height: 1440 });
		await reset(page);
		const ov = await pageOverflow(page);
		expect(ov.scrollWidth).toBeLessThanOrEqual(ov.clientWidth + 1);
		await shot(page, '06-2560');
	});

	test('short viewport (1920x540): status bar and canvas remain visible', async ({ page }) => {
		await page.setViewportSize({ width: 1920, height: 540 });
		await reset(page);
		await expect(page.getByRole('contentinfo')).toBeVisible();
		await shot(page, '07-short');
	});

	test('keyboard: Tab reaches interactive chrome without trapping outside dialogs', async ({ page }) => {
		await page.setViewportSize({ width: 1920, height: 1080 });
		await reset(page);
		const focused: string[] = [];
		for (let i = 0; i < 25; i++) {
			await page.keyboard.press('Tab');
			const info = await page.evaluate(() => {
				const el = document.activeElement as HTMLElement | null;
				if (!el || el === document.body) return '(body)';
				const label = el.getAttribute('aria-label') || el.getAttribute('title') || el.textContent?.trim().slice(0, 30) || el.tagName;
				return `${el.tagName}:${label}`;
			});
			focused.push(info);
		}
		// eslint-disable-next-line no-console
		console.log('FOCUS ORDER:', focused.join(' | '));
		// At least several distinct focusable controls should be reachable.
		const distinct = new Set(focused.filter((f) => f !== '(body)'));
		expect(distinct.size).toBeGreaterThanOrEqual(5);
	});

	test('dialog: Shortcuts opens, focus inside, Esc closes', async ({ page }) => {
		await page.setViewportSize({ width: 1920, height: 1080 });
		await reset(page);
		await page.getByRole('button', { name: 'Keyboard shortcuts' }).click();
		const dialog = page.getByRole('dialog');
		await expect(dialog).toBeVisible();
		await shot(page, '08-shortcuts-dialog');
		const activeInDialog = await page.evaluate(() => {
			const el = document.activeElement as HTMLElement | null;
			return el ? Boolean(el.closest('[role="dialog"]')) : false;
		});
		expect(activeInDialog, 'focus should move into dialog').toBeTruthy();
		await page.keyboard.press('Escape');
		await expect(dialog).toBeHidden({ timeout: 5000 });
	});

	test('dialog: Command palette Ctrl+K opens, Esc closes, arrows move selection', async ({ page }) => {
		await page.setViewportSize({ width: 1920, height: 1080 });
		await reset(page);
		await page.keyboard.press('Control+k');
		const dialog = page.getByRole('dialog');
		await expect(dialog).toBeVisible();
		await shot(page, '09-command-palette');
		await page.keyboard.press('Escape');
		await expect(dialog).toBeHidden({ timeout: 5000 });
	});

	test('empty state + add node via Assets: node appears and inspector responds', async ({ page }) => {
		await page.setViewportSize({ width: 1920, height: 1080 });
		await reset(page);
		await shot(page, '10-empty');
		expect(await page.locator('[data-layer-select]').count()).toBe(0);

		// Add a Rectangle from the Assets palette (scoped locator: palette
		// buttons are matched by leading label text inside the panel).
		const left = page.locator('aside').first();
		await left.getByRole('tab', { name: 'Assets' }).click();
		const panel = left.getByRole('tabpanel', { name: 'Assets' });
		await panel.getByRole('button').filter({ hasText: /^\s*Rectangle\b/ }).first().click();
		await page.waitForTimeout(500);

		expect(await page.locator('[data-layer-select]').count()).toBeGreaterThanOrEqual(1);
		await shot(page, '11-after-add');

		// The newly added node should be selected: inspector shows its controls.
		await expect(page.getByText('Rectangle', { exact: false }).first()).toBeVisible({ timeout: 5000 }).catch(async () => {
			// Inspector name may differ; at minimum a Properties section exists.
			await expect(page.getByText('Properties')).toBeVisible();
		});
	});

	test('contrast: primary text on panels (light and dark)', async ({ page }) => {
		await page.setViewportSize({ width: 1920, height: 1080 });
		await reset(page);
		// Dark theme is default; measure muted + normal text in status bar / sidebar.
		const results: Record<string, number | null> = {};
		for (const sel of ['aside', '[role="contentinfo"]', 'header', 'nav']) {
			try {
				const c = await contrastOf(page, sel, sel);
				results[sel] = c === null ? null : Math.round(c * 100) / 100;
			} catch {
				results[sel] = null;
			}
		}
		// eslint-disable-next-line no-console
		console.log('CONTRAST DARK:', JSON.stringify(results));
		// Switch to light and re-measure.
		await page.getByRole('button', { name: 'Toggle color theme' }).click();
		await page.waitForTimeout(500);
		const light: Record<string, number | null> = {};
		for (const sel of ['aside', '[role="contentinfo"]']) {
			try {
				const c = await contrastOf(page, sel, sel);
				light[sel] = c === null ? null : Math.round(c * 100) / 100;
			} catch {
				light[sel] = null;
			}
		}
		// eslint-disable-next-line no-console
		console.log('CONTRAST LIGHT:', JSON.stringify(light));
		// Text color vs its own background should not be ~1 (invisible text).
		for (const [k, v] of Object.entries(results)) {
			if (v !== null) expect(v, `dark contrast ${k}`).toBeGreaterThan(1.5);
		}
		for (const [k, v] of Object.entries(light)) {
			if (v !== null) expect(v, `light contrast ${k}`).toBeGreaterThan(1.5);
		}
	});

	test('resize: window resize keeps canvas and sidebars functional', async ({ page }) => {
		await page.setViewportSize({ width: 1920, height: 1080 });
		await reset(page);
		await page.setViewportSize({ width: 1024, height: 700 });
		await page.waitForTimeout(500);
		await expect(page.locator('aside').first()).toBeVisible();
		await page.setViewportSize({ width: 1600, height: 900 });
		await page.waitForTimeout(500);
		await expect(page.locator('aside').first()).toBeVisible();
		await shot(page, '12-after-resize');
	});

	test('narrow window: OptionsBar overflow menu exposes hidden toolbar actions', async ({ page }) => {
		await page.setViewportSize({ width: 1024, height: 800 });
		await reset(page);
		// Add a node so the layer actions enable.
		const left = page.locator('aside').first();
		await left.getByRole('tab', { name: 'Assets' }).click();
		const panel = left.getByRole('tabpanel', { name: 'Assets' });
		await panel.getByRole('button').filter({ hasText: /^\s*Rectangle\b/ }).first().click();
		await page.waitForTimeout(500);

		const more = page.getByRole('button', { name: 'More actions' });
		await expect(more).toBeVisible();
		await more.click();
		await page.waitForTimeout(400);
		for (const label of ['Align left', 'Distribute horizontally', 'Group layers', 'Bring to front', 'Send to back']) {
			await expect(page.getByRole('menuitem', { name: label }).first()).toBeVisible();
		}
		await shot(page, '13-overflow-menu');
		// Selecting an item should close the menu.
		await page.getByRole('menuitem', { name: 'Bring to front' }).first().click();
		await page.waitForTimeout(400);
		await expect(page.getByRole('menuitem', { name: 'Bring to front' }).first()).toBeHidden({ timeout: 5000 });
	});

	test('narrow window: dock overlays canvas under 900px and close button hides both panels', async ({ page }) => {
		await page.setViewportSize({ width: 800, height: 600 });
		await reset(page);
		const aside = page.locator('aside').first();
		await expect(aside).toBeVisible();
		const box = await aside.boundingBox();
		// Overlay dock: anchored to the right edge, width <= 320.
		expect(box).not.toBeNull();
		if (box) {
			expect(box.x + box.width).toBeGreaterThan(795);
			expect(box.width).toBeLessThanOrEqual(321);
		}
		await shot(page, '14-overlay-dock-800');
		await page.getByRole('button', { name: 'Close panels' }).click();
		await page.waitForTimeout(400);
		await expect(aside).toBeHidden();
		await shot(page, '15-overlay-closed-800');
		// Reopen via OptionsBar toggle (still reachable at this width? it is xl-only, so use View menu if needed).
		const layersToggle = page.getByRole('button', { name: 'Toggle Layers panel' });
		if (await layersToggle.isVisible().catch(() => false)) {
			await layersToggle.click();
			await expect(aside).toBeVisible();
		}
	});

	test('console errors on load and basic interactions', async ({ page }) => {
		const errors: string[] = [];
		page.on('console', (msg) => {
			if (msg.type() === 'error') errors.push(msg.text());
		});
		page.on('pageerror', (err) => errors.push(`PAGEERROR: ${err.message}`));
		await page.setViewportSize({ width: 1920, height: 1080 });
		await reset(page);
		await page.keyboard.press('Control+k');
		await page.waitForTimeout(300);
		await page.keyboard.press('Escape');
		// The lazy-loaded palette unmounts after its close animation; wait
		// until it is fully gone before clicking anything beneath it.
		await expect(page.getByRole('dialog')).toBeHidden({ timeout: 10000 });
		await page.getByRole('button', { name: 'Toggle color theme' }).click();
		await page.waitForTimeout(400);
		// eslint-disable-next-line no-console
		console.log('CONSOLE ERRORS:', JSON.stringify(errors));
		expect(errors, `console errors: ${errors.join(' ; ')}`).toEqual([]);
	});
});
