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

	test('disables child layer parameter adjustment and shows locked notice when parent is locked', async ({ page }) => {
		const leftSidebar = page.locator('aside').first();

		// Go to Presets tab and add Modern Client Watermark preset (which contains parent frame with children)
		await leftSidebar.getByRole('tab', { name: 'Presets' }).click();
		const presetsPanel = leftSidebar.getByRole('tabpanel', { name: 'Presets' });
		await presetsPanel.getByRole('button', { name: 'Add to canvas' }).first().click();

		// Switch to Layers tab
		await leftSidebar.getByRole('tab', { name: 'Layers' }).click();

		// The root parent row is "Watermark HUD"
		const parentRow = leftSidebar.locator('[role="treeitem"]').filter({ hasText: 'Watermark HUD' }).first();
		await expect(parentRow).toBeVisible();

		// Find a child row (e.g. "Status Indicator")
		const childRow = leftSidebar.locator('[role="treeitem"]').filter({ hasText: 'Status Indicator' }).first();
		await expect(childRow).toBeVisible();

		// Lock the parent frame
		await parentRow.hover();
		const parentLockBtn = parentRow.getByRole('button', { name: 'Lock layer' });
		await parentLockBtn.click({ force: true });
		await expect(parentRow.getByRole('button', { name: 'Unlock layer' })).toBeVisible();

		// Now select the child row
		await childRow.locator('[data-layer-select]').click();

		// Verify RightSidebar controls are locked
		const rightSidebar = page.getByRole('complementary').last();
		const lockNotice = rightSidebar.getByText('This layer is locked because its parent is locked. Unlock the parent to edit.');
		await expect(lockNotice).toBeVisible();

		const childNameInput = rightSidebar.getByRole('textbox', { name: 'Element name' });
		await expect(childNameInput).toBeDisabled();

		const childLockBtn = rightSidebar.getByRole('button', { name: 'Locked by parent layer' });
		await expect(childLockBtn).toBeDisabled();

		// Verify OptionsBar inputs are disabled
		const optionsX = page.locator('.bg-ps-options').getByRole('spinbutton', { name: 'X position' });
		await expect(optionsX).toBeDisabled();
		const optionsW = page.locator('.bg-ps-options').getByRole('spinbutton', { name: 'Width', exact: true });
		await expect(optionsW).toBeDisabled();

		// Verify LayerTree actions on child row
		await childRow.hover();
		const childTreeLockBtn = childRow.getByRole('button', { name: 'Locked by parent layer' });
		await expect(childTreeLockBtn).toBeDisabled();
		const childTreeDupBtn = childRow.getByRole('button', { name: 'Duplicate layer' });
		await expect(childTreeDupBtn).toBeDisabled();
		const childTreeDelBtn = childRow.getByRole('button', { name: 'Delete layer' });
		await expect(childTreeDelBtn).toBeDisabled();

		// Unlock parent frame
		await parentRow.hover();
		const parentUnlockBtn = parentRow.getByRole('button', { name: 'Unlock layer' });
		await parentUnlockBtn.click({ force: true });

		// Select child again and verify controls become active
		await childRow.locator('[data-layer-select]').click();
		await expect(lockNotice).not.toBeVisible();
		await expect(childNameInput).toBeEnabled();
		await expect(rightSidebar.getByRole('button', { name: 'Lock element' })).toBeEnabled();
		await expect(optionsX).toBeEnabled();
		await expect(optionsW).toBeEnabled();
	});

	test('requires two canvas clicks to select an element inside a group before interacting', async ({ page }) => {
		const leftSidebar = page.locator('aside').first();
		const rightSidebar = page.getByRole('complementary').last();

		// Draw a rectangle on canvas
		await page.getByRole('button', { name: 'Rectangle tool' }).click();
		const canvas = page.locator('canvas').first();
		const box = (await canvas.boundingBox())!;
		const startX = box.x + box.width / 2;
		const startY = box.y + box.height / 2;

		await page.mouse.move(startX, startY);
		await page.mouse.down();
		await page.mouse.move(startX + 150, startY + 100, { steps: 5 });
		await page.mouse.up();

		// Switch back to Move tool
		await page.getByRole('button', { name: 'Move tool' }).click();

		// Group it using Ctrl+G
		await page.keyboard.press('ControlOrMeta+g');

		const groupRow = leftSidebar.locator('[role="treeitem"]').filter({ hasText: 'Group' }).first();
		await expect(groupRow).toBeVisible();

		// Deselect by clicking on empty margin area
		await page.mouse.click(box.x + 10, box.y + 10);
		await expect(page.getByText('Nothing is selected.')).toBeVisible();

		// Click 1 on the rectangle shape inside the group
		const targetX = startX + 75;
		const targetY = startY + 50;
		await page.mouse.click(targetX, targetY);

		// First click must select the Group, NOT the child element
		const elementNameInput = rightSidebar.getByRole('textbox', { name: 'Element name' });
		await expect(elementNameInput).toHaveValue('Group');

		// Click 2 on the same rectangle shape
		await page.mouse.click(targetX, targetY);

		// Second click must select the child Rectangle element
		await expect(elementNameInput).toHaveValue('Rectangle');

		// After selection, the user can interact with the child element (edit name)
		await elementNameInput.fill('My Custom Rect');
		await elementNameInput.blur();
		await expect(leftSidebar.locator('[role="treeitem"]').filter({ hasText: 'My Custom Rect' })).toBeVisible();
	});

	test('ctrl-click toggles individual layers into the selection', async ({ page }) => {
		const leftSidebar = page.locator('aside').first();
		await leftSidebar.getByRole('tab', { name: 'Assets' }).click();
		const assets = leftSidebar.getByRole('tabpanel', { name: 'Assets' });
		for (let i = 0; i < 3; i++) {
			await assets.getByRole('button', { name: 'Rounded rect' }).first().click();
		}

		await leftSidebar.getByRole('tab', { name: 'Layers' }).click();
		const rows = leftSidebar.locator('[role="treeitem"]');
		await expect(rows).toHaveCount(3);

		await rows.nth(0).click();
		await rows.nth(2).click({ modifiers: ['Control'] });

		await expect(rows.nth(0)).toHaveAttribute('aria-selected', 'true');
		await expect(rows.nth(2)).toHaveAttribute('aria-selected', 'true');
		await expect(rows.nth(1)).toHaveAttribute('aria-selected', 'false');

		// A second ctrl-click removes the layer from the selection again.
		await rows.nth(0).click({ modifiers: ['Control'] });
		await expect(rows.nth(0)).toHaveAttribute('aria-selected', 'false');
	});
});
