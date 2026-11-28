import { test, expect } from '@playwright/test';

test.describe('Keyboard Shortcuts, Nudging & History (Undo/Redo)', () => {
	test.beforeEach(async ({ page }) => {
		await page.goto('/');
		await page.waitForLoadState('networkidle');
		await page.evaluate(() => {
			localStorage.clear();
			window.dispatchEvent(new CustomEvent('gl-ui:reset-canvas'));
		});
		await page.waitForTimeout(200);
	});

	test('nudges selected elements with Arrow keys (1px) and Shift+Arrows (5px)', async ({ page }) => {
		// Draw a rectangle
		await page.getByRole('button', { name: 'Rectangle tool' }).click();
		const canvas = page.locator('canvas').first();
		const box = (await canvas.boundingBox())!;

		await page.mouse.move(box.x + 100, box.y + 100);
		await page.mouse.down();
		await page.mouse.move(box.x + 200, box.y + 200, { steps: 5 });
		await page.mouse.up();

		const rightSidebar = page.getByRole('complementary').last();
		const xInput = rightSidebar.getByRole('spinbutton', { name: 'X position' });
		const yInput = rightSidebar.getByRole('spinbutton', { name: 'Y position' });

		const initialX = Number(await xInput.inputValue());
		const initialY = Number(await yInput.inputValue());

		// Nudge Right by 1px
		await page.keyboard.press('ArrowRight');
		await expect(xInput).toHaveValue(String(initialX + 1));

		// Nudge Down by 1px
		await page.keyboard.press('ArrowDown');
		await expect(yInput).toHaveValue(String(initialY + 1));

		// Nudge Left with Shift (5px)
		await page.keyboard.press('Shift+ArrowLeft');
		await expect(xInput).toHaveValue(String(initialX + 1 - 5));

		// Nudge Up with Shift (5px)
		await page.keyboard.press('Shift+ArrowUp');
		await expect(yInput).toHaveValue(String(initialY + 1 - 5));
	});

	test('undo and redo via keyboard shortcuts Ctrl+Z and Ctrl+Y', async ({ page }) => {
		// Draw a rectangle
		await page.getByRole('button', { name: 'Rectangle tool' }).click();
		const canvas = page.locator('canvas').first();
		const box = (await canvas.boundingBox())!;

		await page.mouse.move(box.x + 120, box.y + 120);
		await page.mouse.down();
		await page.mouse.move(box.x + 220, box.y + 220, { steps: 5 });
		await page.mouse.up();

		const leftSidebar = page.locator('aside').first();
		await expect(leftSidebar.locator('[role="treeitem"]')).toHaveCount(1);

		// Undo creation -> canvas empty
		await page.keyboard.press('ControlOrMeta+z');
		await expect(leftSidebar.locator('[role="treeitem"]')).toHaveCount(0);

		// Redo creation -> rectangle reappears
		await page.keyboard.press('ControlOrMeta+y');
		await expect(leftSidebar.locator('[role="treeitem"]')).toHaveCount(1);
	});

	test('duplicates selected node with Ctrl+D and deletes with Delete key', async ({ page }) => {
		// Add a Rounded Rect from Assets tab
		const leftSidebar = page.locator('aside').first();
		await leftSidebar.getByRole('tab', { name: 'Assets' }).click();
		await leftSidebar.getByRole('tabpanel', { name: 'Assets' }).getByRole('button', { name: 'Rounded rect' }).first().click();

		await leftSidebar.getByRole('tab', { name: 'Layers' }).click();
		await expect(leftSidebar.locator('[role="treeitem"]')).toHaveCount(1);

		// Focus the layer row
		await leftSidebar.locator('[data-layer-select]').first().click();

		// Duplicate with Ctrl+D
		await page.keyboard.press('ControlOrMeta+d');
		await expect(leftSidebar.locator('[role="treeitem"]')).toHaveCount(2);

		// Focus the layer row and delete with Delete key
		await leftSidebar.locator('[data-layer-select]').first().click();
		await page.keyboard.press('Delete');
		await expect(leftSidebar.locator('[role="treeitem"]')).toHaveCount(1);
	});

	test('groups and ungroups multiple selected nodes with Ctrl+G and Ctrl+Shift+G', async ({ page }) => {
		const leftSidebar = page.locator('aside').first();
		await leftSidebar.getByRole('tab', { name: 'Assets' }).click();
		const assets = leftSidebar.getByRole('tabpanel', { name: 'Assets' });

		// Add two rounded rects
		await assets.getByRole('button', { name: 'Rounded rect' }).first().click();
		await assets.getByRole('button', { name: 'Rounded rect' }).first().click();

		// Switch to Layers tab and select all (Ctrl+A)
		await leftSidebar.getByRole('tab', { name: 'Layers' }).click();
		await expect(leftSidebar.locator('[role="treeitem"]')).toHaveCount(2);

		await page.keyboard.press('ControlOrMeta+a');

		// Group with Ctrl+G
		await page.keyboard.press('ControlOrMeta+g');

		// There should now be a Group layer with children
		const groupRow = leftSidebar.locator('[role="treeitem"]').filter({ hasText: 'Group' }).first();
		await expect(groupRow).toBeVisible();

		// Ungroup with Ctrl+Shift+G
		await page.keyboard.press('ControlOrMeta+Shift+g');

		// Group should be dissolved back to individual items
		await expect(leftSidebar.locator('[role="treeitem"]').filter({ hasText: 'Group' })).toHaveCount(0);
	});

	test('ungroup preserves the rotation of a rotated group', async ({ page }) => {
		const leftSidebar = page.locator('aside').first();
		await leftSidebar.getByRole('tab', { name: 'Assets' }).click();
		const assets = leftSidebar.getByRole('tabpanel', { name: 'Assets' });
		await assets.getByRole('button', { name: 'Rounded rect' }).first().click();
		await assets.getByRole('button', { name: 'Rounded rect' }).first().click();

		await leftSidebar.getByRole('tab', { name: 'Layers' }).click();
		await page.keyboard.press('ControlOrMeta+a');
		await page.keyboard.press('ControlOrMeta+g');

		const rotation = page
			.getByRole('complementary')
			.last()
			.getByRole('spinbutton', { name: 'Rotation angle in degrees' });
		await rotation.fill('45');
		await rotation.press('Enter');
		await rotation.blur();
		await page.waitForTimeout(700);

		await page.keyboard.press('ControlOrMeta+Shift+g');
		await page.waitForTimeout(700);
		const session = await page.evaluate(() =>
			JSON.parse(localStorage.getItem('gl-ui-session') ?? 'null')
		);
		expect(session.nodes).toHaveLength(2);
		expect(session.nodes.every((node: { transform: { rotation?: number } }) => node.transform.rotation === 45)).toBe(true);
	});

	test('Ctrl+R toggles rulers and Ctrl+1 resets zoom to 100%', async ({ page }) => {
		const rulerToggle = page.getByRole('button', { name: 'Toggle rulers' });
		await expect(rulerToggle).toHaveAttribute('aria-pressed', 'false');
		await page.keyboard.press('Control+r');
		await expect(rulerToggle).toHaveAttribute('aria-pressed', 'true');

		await page.getByRole('button', { name: 'Zoom in' }).first().click();
		await page.keyboard.press('Control+1');
		await expect(page.getByRole('contentinfo')).toContainText('100%');
	});

	test('pasting a copied frame keeps it as a sibling', async ({ page }) => {
		const leftSidebar = page.locator('aside').first();
		await leftSidebar.getByRole('tab', { name: 'Assets' }).click();
		await leftSidebar.getByRole('tabpanel', { name: 'Assets' }).getByRole('button', { name: 'Frame' }).first().click();
		await leftSidebar.getByRole('tab', { name: 'Layers' }).click();

		const rows = leftSidebar.locator('[role="treeitem"]');
		await expect(rows).toHaveCount(1);
		await rows.first().click();
		await page.keyboard.press('ControlOrMeta+c');
		await page.keyboard.press('ControlOrMeta+v');

		await expect(rows).toHaveCount(2);
		const sameLevel = await page.evaluate(() => {
			const items = document.querySelectorAll('[role="treeitem"]');
			return items[0]?.closest('ul') === items[1]?.closest('ul');
		});
		expect(sameLevel).toBe(true);
	});

});
