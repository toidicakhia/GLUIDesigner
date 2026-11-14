import { test, expect } from '@playwright/test';

test.describe('Canvas Context Menu, Rulers, Grid & Preview Mode Interactions', () => {
	test.beforeEach(async ({ page }) => {
		await page.goto('/');
		await page.waitForLoadState('networkidle');
		await page.evaluate(() => {
			localStorage.clear();
			window.dispatchEvent(new CustomEvent('gl-ui:reset-canvas'));
		});
		await page.waitForTimeout(200);
	});

	test('opens canvas context menu on right click and executes actions', async ({ page }) => {
		// Draw a rectangle first
		await page.getByRole('button', { name: 'Rectangle tool' }).click();
		const canvas = page.locator('canvas').first();
		const box = (await canvas.boundingBox())!;

		await page.mouse.move(box.x + 150, box.y + 150);
		await page.mouse.down();
		await page.mouse.move(box.x + 250, box.y + 220, { steps: 5 });
		await page.mouse.up();

		// Switch back to Move tool
		await page.getByRole('button', { name: 'Move tool' }).click();

		// Right click on the newly drawn shape
		await page.mouse.click(box.x + 180, box.y + 180, { button: 'right' });

		const menu = page.locator('[data-canvas-context-menu]');
		await expect(menu).toBeVisible();

		// Duplicate via context menu
		const duplicateItem = menu.getByRole('menuitem', { name: 'Duplicate' });
		await expect(duplicateItem).toBeVisible();
		await duplicateItem.click();

		// Context menu should close
		await expect(menu).not.toBeVisible();

		// Total layers in tree should now be 2
		const leftSidebar = page.locator('aside').first();
		await expect(leftSidebar.locator('[role="treeitem"]')).toHaveCount(2);

		// Right click again and delete
		await page.mouse.click(box.x + 195, box.y + 195, { button: 'right' });
		await expect(menu).toBeVisible();
		const deleteItem = menu.getByRole('menuitem', { name: 'Delete' });
		await expect(deleteItem).toBeVisible();
		await deleteItem.click();

		// Total layers in tree should be back to 1
		await expect(leftSidebar.locator('[role="treeitem"]')).toHaveCount(1);
	});

	test('toggles grid, rulers, snap-to-grid, and smart guides in OptionsBar', async ({ page }) => {
		const gridBtn = page.getByRole('button', { name: 'Toggle grid' });
		const rulersBtn = page.getByRole('button', { name: 'Toggle rulers' });
		const snapBtn = page.getByRole('button', { name: 'Snap to grid' });
		const guidesBtn = page.getByRole('button', { name: 'Smart guides' });

		// Toggle Grid
		const gridInitial = await gridBtn.getAttribute('aria-pressed');
		await gridBtn.click();
		expect(await gridBtn.getAttribute('aria-pressed')).not.toBe(gridInitial);
		await gridBtn.click();
		expect(await gridBtn.getAttribute('aria-pressed')).toBe(gridInitial);

		// Toggle Rulers via button
		const rulersInitial = await rulersBtn.getAttribute('aria-pressed');
		await rulersBtn.click();
		expect(await rulersBtn.getAttribute('aria-pressed')).not.toBe(rulersInitial);

		// Toggle Rulers via Shift+R shortcut
		await page.keyboard.press('Shift+r');
		expect(await rulersBtn.getAttribute('aria-pressed')).toBe(rulersInitial);

		// Toggle Snap to Grid
		const snapInitial = await snapBtn.getAttribute('aria-pressed');
		await snapBtn.click();
		expect(await snapBtn.getAttribute('aria-pressed')).not.toBe(snapInitial);
		await snapBtn.click();
		expect(await snapBtn.getAttribute('aria-pressed')).toBe(snapInitial);

		// Toggle Smart Guides
		const guidesInitial = await guidesBtn.getAttribute('aria-pressed');
		await guidesBtn.click();
		expect(await guidesBtn.getAttribute('aria-pressed')).not.toBe(guidesInitial);
		await guidesBtn.click();
		expect(await guidesBtn.getAttribute('aria-pressed')).toBe(guidesInitial);
	});

	test('toggles Layers and Properties sidebars', async ({ page }) => {
		const layersToggleBtn = page.getByRole('button', { name: 'Toggle Layers panel' });
		const propsToggleBtn = page.getByRole('button', { name: 'Toggle Properties panel' });

		const layersTab = page.getByRole('tab', { name: 'Layers' });
		const panelsAside = page.getByRole('complementary', { name: 'Panels' });

		// Initially Layers tab is visible
		await expect(layersTab).toBeVisible();

		// Hide Layers panel
		await layersToggleBtn.click();
		await expect(layersTab).not.toBeVisible();

		// Hide Properties panel -> Both are hidden, so panels aside is not in DOM
		await propsToggleBtn.click();
		await expect(panelsAside).not.toBeVisible();

		// Re-enable Layers panel
		await layersToggleBtn.click();
		await expect(layersTab).toBeVisible();

		// Re-enable Properties panel
		await propsToggleBtn.click();
		await expect(panelsAside).toBeVisible();
	});

	test('enters and exits Preview mode', async ({ page }) => {
		// Find Preview button in OptionsBar
		const previewBtn = page.getByRole('button', { name: 'Preview' });
		await previewBtn.click();

		// In Preview mode, the preview exit button is displayed
		const exitBtn = page.getByRole('button', { name: /Exit/ });
		await expect(exitBtn).toBeVisible();

		// Tool Rail and Status Bar should be hidden in preview mode
		await expect(page.getByRole('navigation', { name: 'Tools' })).not.toBeVisible();
		await expect(page.getByRole('contentinfo')).not.toBeVisible();

		// Click Exit button
		await exitBtn.click();

		// Preview mode exited: Tool Rail and Status Bar reappear
		await expect(exitBtn).not.toBeVisible();
		await expect(page.getByRole('navigation', { name: 'Tools' })).toBeVisible();
		await expect(page.getByRole('contentinfo')).toBeVisible();
	});
});
