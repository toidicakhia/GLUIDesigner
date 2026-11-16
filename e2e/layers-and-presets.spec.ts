import { test, expect } from '@playwright/test';

test.describe('Left Sidebar: Layers, Components & Presets', () => {
	test.beforeEach(async ({ page }) => {
		await page.goto('/');
		await page.waitForLoadState('networkidle');
		await page.evaluate(() => {
			localStorage.clear();
			window.dispatchEvent(new CustomEvent('gl-ui:reset-canvas'));
		});
		await page.waitForTimeout(200);
	});

	test('switches between Layers, Components, and Templates tabs', async ({ page }) => {
		const leftSidebar = page.locator('aside').first();

		const layersTab = leftSidebar.getByRole('tab', { name: 'Layers' });
		const assetsTab = leftSidebar.getByRole('tab', { name: 'Assets' });
		const presetsTab = leftSidebar.getByRole('tab', { name: 'Presets' });

		await expect(layersTab).toHaveAttribute('data-state', 'active');

		// Switch to Assets
		await assetsTab.click();
		await expect(assetsTab).toHaveAttribute('data-state', 'active');
		await expect(leftSidebar.getByText('Components', { exact: true })).toBeVisible();

		// Switch to Presets
		await presetsTab.click();
		await expect(presetsTab).toHaveAttribute('data-state', 'active');
		await expect(leftSidebar.getByText('Templates', { exact: true })).toBeVisible();
		await expect(leftSidebar.getByText('Modern Client Watermark')).toBeVisible();

		// Switch back to Layers
		await layersTab.click();
		await expect(layersTab).toHaveAttribute('data-state', 'active');
	});

	test('instantiates a preset template onto canvas and manages layers', async ({ page }) => {
		const leftSidebar = page.locator('aside').first();

		// Go to Presets tab
		await leftSidebar.getByRole('tab', { name: 'Presets' }).click();

		// Click 'Add to canvas' for the first preset (Modern Client Watermark)
		const presetsPanel = leftSidebar.getByRole('tabpanel', { name: 'Presets' });
		await presetsPanel.getByRole('button', { name: 'Add to canvas' }).first().click();

		// Switch to Layers tab
		await leftSidebar.getByRole('tab', { name: 'Layers' }).click();

		// Verify Watermark layer is present in layer tree
		const layerRow = leftSidebar.locator('[role="treeitem"]').filter({ hasText: 'Watermark HUD' }).first();
		await expect(layerRow).toBeVisible();
		await layerRow.hover();

		// Toggle layer visibility
		const hideBtn = layerRow.getByRole('button', { name: 'Hide layer' });
		await hideBtn.click({ force: true });
		const showBtn = layerRow.getByRole('button', { name: 'Show layer' });
		await expect(showBtn).toBeVisible();
		await showBtn.click({ force: true });

		// Toggle layer lock
		const lockBtn = layerRow.getByRole('button', { name: 'Lock layer' });
		await lockBtn.click({ force: true });
		const unlockBtn = layerRow.getByRole('button', { name: 'Unlock layer' });
		await expect(unlockBtn).toBeVisible();
		await unlockBtn.click({ force: true });

		// Rename element from RightSidebar
		const rightSidebar = page.getByRole('complementary').last();
		const nameInput = rightSidebar.getByRole('textbox', { name: 'Element name' });
		await expect(nameInput).toBeVisible();
		await nameInput.fill('RenamedWatermark');
		await nameInput.press('Enter');

		await expect(leftSidebar.locator('[role="treeitem"]').first()).toContainText('RenamedWatermark');
	});

	test('duplicates and deletes layers via tree row actions', async ({ page }) => {
		const leftSidebar = page.locator('aside').first();

		// Add a simple primitive component without children from Assets tab
		await leftSidebar.getByRole('tab', { name: 'Assets' }).click();
		const assetsPanel = leftSidebar.getByRole('tabpanel', { name: 'Assets' });
		await assetsPanel.getByRole('button', { name: 'Rounded rect' }).first().click();

		// Switch to Layers
		await leftSidebar.getByRole('tab', { name: 'Layers' }).click();
		const initialCount = await leftSidebar.locator('[role="treeitem"]').count();
		expect(initialCount).toBe(1);

		const layerRow = leftSidebar.locator('[role="treeitem"]').first();
		await layerRow.hover();

		// Duplicate layer
		const dupBtn = layerRow.getByRole('button', { name: 'Duplicate layer' });
		await dupBtn.click({ force: true });
		const afterDupCount = await leftSidebar.locator('[role="treeitem"]').count();
		expect(afterDupCount).toBe(2);

		// Delete layer
		const delBtn = leftSidebar.locator('[role="treeitem"]').first().getByRole('button', { name: 'Delete layer' });
		await delBtn.click({ force: true });
		const afterDelCount = await leftSidebar.locator('[role="treeitem"]').count();
		expect(afterDelCount).toBe(1);
	});

	test('adds sharp Rectangle and Rounded rect from Assets tab', async ({ page }) => {
		const leftSidebar = page.locator('aside').first();

		// Open Assets tab
		await leftSidebar.getByRole('tab', { name: 'Assets' }).click();
		const assetsPanel = leftSidebar.getByRole('tabpanel', { name: 'Assets' });

		// Click sharp Rectangle button
		const rectBtn = assetsPanel.getByRole('button', { name: 'Rectangle' }).first();
		await expect(rectBtn).toBeVisible();
		await rectBtn.click();

		// Click Rounded rect button
		const roundedRectBtn = assetsPanel.getByRole('button', { name: 'Rounded rect' }).first();
		await expect(roundedRectBtn).toBeVisible();
		await roundedRectBtn.click();

		// Switch to Layers tab and verify both exist
		await leftSidebar.getByRole('tab', { name: 'Layers' }).click();
		const items = leftSidebar.locator('[role="treeitem"]');
		await expect(items).toHaveCount(2);
		await expect(items.filter({ hasText: 'Rectangle' }).first()).toBeVisible();
		await expect(items.filter({ hasText: 'Rounded Rect' }).first()).toBeVisible();
	});
});
