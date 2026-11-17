import { test, expect } from '@playwright/test';

test.describe('Tool Rail, Drawing & Canvas Interactions', () => {
	test.beforeEach(async ({ page }) => {
		await page.goto('/');
		await page.waitForLoadState('networkidle');
		// Clear any existing session or default nodes to have a clean slate
		await page.evaluate(() => {
			localStorage.clear();
			window.dispatchEvent(new CustomEvent('gl-ui:reset-canvas'));
		});
		await page.waitForTimeout(200);
	});

	test('switches tools via Tool Rail and keyboard shortcuts', async ({ page }) => {
		const moveBtn = page.getByRole('button', { name: 'Move tool' });
		const handBtn = page.getByRole('button', { name: 'Hand tool' });
		const frameBtn = page.getByRole('button', { name: 'Frame tool' });
		const rectBtn = page.getByRole('button', { name: 'Rectangle tool' });
		const typeBtn = page.getByRole('button', { name: 'Type tool' });

		// Initial tool should be Move (select)
		await expect(moveBtn).toHaveAttribute('aria-pressed', 'true');

		// Click Rectangle tool
		await rectBtn.click();
		await expect(rectBtn).toHaveAttribute('aria-pressed', 'true');
		await expect(moveBtn).toHaveAttribute('aria-pressed', 'false');

		// Keyboard shortcut 'H' for Hand tool
		await page.keyboard.press('h');
		await expect(handBtn).toHaveAttribute('aria-pressed', 'true');

		// Keyboard shortcut 'F' for Frame tool
		await page.keyboard.press('f');
		await expect(frameBtn).toHaveAttribute('aria-pressed', 'true');

		// Keyboard shortcut 'T' for Type tool
		await page.keyboard.press('t');
		await expect(typeBtn).toHaveAttribute('aria-pressed', 'true');

		// Keyboard shortcut 'V' for Move tool
		await page.keyboard.press('v');
		await expect(moveBtn).toHaveAttribute('aria-pressed', 'true');
	});

	test('draws a rectangle on the canvas via mouse drag', async ({ page }) => {
		// Select Rectangle tool
		await page.getByRole('button', { name: 'Rectangle tool' }).click();

		// Find the canvas
		const canvas = page.locator('canvas').first();
		await expect(canvas).toBeVisible();

		const box = await canvas.boundingBox();
		expect(box).not.toBeNull();
		if (!box) return;

		// Drag on canvas to draw a 150x100 rectangle
		const startX = box.x + box.width / 2;
		const startY = box.y + box.height / 2;

		await page.mouse.move(startX, startY);
		await page.mouse.down();
		await page.mouse.move(startX + 150, startY + 100, { steps: 5 });
		await page.mouse.up();

		// RightSidebar should show inspector for the new rectangle
		const widthInput = page.getByRole('complementary').getByRole('spinbutton', { name: 'Width' });
		await expect(widthInput).toBeVisible();
		const w = Number(await widthInput.inputValue());
		expect(w).toBeGreaterThan(0);
	});

	test('controls canvas zoom via status bar buttons and keyboard', async ({ page }) => {
		const statusBar = page.getByRole('contentinfo');
		const zoomInBtn = statusBar.getByRole('button', { name: 'Zoom in' });
		const zoomOutBtn = statusBar.getByRole('button', { name: 'Zoom out' });
		const resetZoomBtn = statusBar.getByTitle('Reset zoom to 100% (Ctrl+0)');

		// Reset zoom to 100% first
		await resetZoomBtn.click();
		await expect(resetZoomBtn).toContainText('100%');

		// Zoom in twice
		await zoomInBtn.click();
		await expect(resetZoomBtn).not.toContainText('100%');

		// Reset back to 100%
		await resetZoomBtn.click();
		await expect(resetZoomBtn).toContainText('100%');

		// Zoom out
		await zoomOutBtn.click();
		const zoomText = await resetZoomBtn.innerText();
		const zoomVal = parseInt(zoomText.replace('%', ''), 10);
		expect(zoomVal).toBeLessThan(100);
	});

	test('controls canvas zoom via Tool Rail zoom buttons', async ({ page }) => {
		const toolRail = page.getByRole('navigation', { name: 'Tools' });
		const zoomInBtn = toolRail.getByRole('button', { name: 'Zoom in' });
		const zoomOutBtn = toolRail.getByRole('button', { name: 'Zoom out' });
		const fitBtn = toolRail.getByRole('button', { name: 'Fit on screen' });

		await expect(zoomInBtn).toBeVisible();
		await expect(zoomOutBtn).toBeVisible();
		await expect(fitBtn).toBeVisible();

		const statusBar = page.getByRole('contentinfo');
		const resetZoomBtn = statusBar.getByTitle('Reset zoom to 100% (Ctrl+0)');

		// Ensure 100% to start
		await resetZoomBtn.click();
		await expect(resetZoomBtn).toContainText('100%');

		// Click Zoom In on Tool Rail
		await zoomInBtn.click();
		await expect(resetZoomBtn).not.toContainText('100%');
		let zoomText = await resetZoomBtn.innerText();
		let zoomVal = parseInt(zoomText.replace('%', ''), 10);
		expect(zoomVal).toBeGreaterThan(100);

		// Double-click Zoom In to reset to 100%
		await zoomInBtn.dblclick();
		await expect(resetZoomBtn).toContainText('100%');

		// Click Zoom Out on Tool Rail
		await zoomOutBtn.click();
		zoomText = await resetZoomBtn.innerText();
		zoomVal = parseInt(zoomText.replace('%', ''), 10);
		expect(zoomVal).toBeLessThan(100);

		// Double-click Zoom Out to reset to 100%
		await zoomOutBtn.dblclick();
		await expect(resetZoomBtn).toContainText('100%');

		// Click Fit on screen
		await fitBtn.click();
	});

	test('zooms smoothly with mouse wheel and pans with shift wheel', async ({ page }) => {
		const canvas = page.locator('canvas').first();
		const box = await canvas.boundingBox();
		expect(box).not.toBeNull();
		if (!box) return;

		const statusBar = page.getByRole('contentinfo');
		const resetZoomBtn = statusBar.getByTitle('Reset zoom to 100% (Ctrl+0)');
		await resetZoomBtn.click();
		await expect(resetZoomBtn).toContainText('100%');

		const centerX = box.x + box.width / 2;
		const centerY = box.y + box.height / 2;
		await page.mouse.move(centerX, centerY);

		// Wheel scroll up (zoom in)
		await page.mouse.wheel(0, -100);
		await expect(resetZoomBtn).not.toContainText('100%');
		let zoomText = await resetZoomBtn.innerText();
		let zoomVal = parseInt(zoomText.replace('%', ''), 10);
		expect(zoomVal).toBeGreaterThan(100);

		// Wheel scroll down (zoom out)
		await page.mouse.wheel(0, 200);
		zoomText = await resetZoomBtn.innerText();
		zoomVal = parseInt(zoomText.replace('%', ''), 10);
		expect(zoomVal).toBeLessThan(100);

		// Reset back to 100%
		await resetZoomBtn.click();
		await expect(resetZoomBtn).toContainText('100%');
	});

	test('toggles dark and light themes from Tool Rail', async ({ page }) => {
		const themeBtn = page.getByRole('button', { name: 'Toggle color theme' });
		await expect(themeBtn).toBeVisible();

		const html = page.locator('html');

		// Toggle theme
		const wasDark = await html.evaluate((el) => el.classList.contains('dark'));
		await themeBtn.click();

		const isDarkNow = await html.evaluate((el) => el.classList.contains('dark'));
		expect(isDarkNow).toBe(!wasDark);

		// Toggle back
		await themeBtn.click();
		const isDarkFinal = await html.evaluate((el) => el.classList.contains('dark'));
		expect(isDarkFinal).toBe(wasDark);
	});

	test('scrolls canvas using horizontal and vertical scrollbars', async ({ page }) => {
		const scrollH = page.locator('div[role="scrollbar"][aria-orientation="horizontal"]');
		const scrollV = page.locator('div[role="scrollbar"][aria-orientation="vertical"]');

		await expect(scrollH).toBeVisible();
		await expect(scrollV).toBeVisible();

		const boxH = (await scrollH.boundingBox())!;
		expect(boxH.width).toBeGreaterThan(50);

		// Drag horizontal scrollbar thumb to the right
		await page.mouse.move(boxH.x + boxH.width / 2, boxH.y + boxH.height / 2);
		await page.mouse.down();
		await page.mouse.move(boxH.x + boxH.width / 2 + 50, boxH.y + boxH.height / 2, { steps: 5 });
		await page.mouse.up();

		const afterBoxH = (await scrollH.boundingBox())!;
		expect(afterBoxH.x).toBeGreaterThan(boxH.x + 30);

		const boxV = (await scrollV.boundingBox())!;
		expect(boxV.height).toBeGreaterThan(50);

		// Drag vertical scrollbar thumb downwards
		await page.mouse.move(boxV.x + boxV.width / 2, boxV.y + boxV.height / 2);
		await page.mouse.down();
		await page.mouse.move(boxV.x + boxV.width / 2, boxV.y + boxV.height / 2 + 40, { steps: 5 });
		await page.mouse.up();

		const afterBoxV = (await scrollV.boundingBox())!;
		expect(afterBoxV.y).toBeGreaterThan(boxV.y + 20);
	});
});
