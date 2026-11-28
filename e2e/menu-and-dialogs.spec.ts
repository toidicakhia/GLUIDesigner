import { test, expect } from '@playwright/test';

test.describe('Menu Bar, Command Palette & Modal Dialogs', () => {
	test.beforeEach(async ({ page }) => {
		await page.goto('/');
		await page.waitForLoadState('networkidle');
		await page.evaluate(() => {
			localStorage.clear();
			window.dispatchEvent(new CustomEvent('gl-ui:reset-canvas'));
		});
		await page.waitForTimeout(200);
	});

	test('opens and interacts with Export Modal across targets', async ({ page }) => {
		// Open Export modal from OptionsBar / Top bar Export button
		const exportBtn = page.getByRole('button', { name: 'Export' }).first();
		await exportBtn.click();

		const dialog = page.getByRole('dialog');
		await expect(dialog).toBeVisible();
		await expect(dialog.getByText('Export', { exact: true })).toBeVisible();

		// Kotlin / NanoVG tab should be active by default
		await expect(dialog.locator('button', { hasText: 'Kotlin / NanoVG' })).toHaveAttribute('aria-pressed', 'true');
		await expect(dialog.locator('pre')).toContainText('class GeneratedScreen');

		// Switch to Java / OpenGL tab
		await dialog.locator('button', { hasText: 'Java / OpenGL' }).click();
		await expect(dialog.locator('button', { hasText: 'Java / OpenGL' })).toHaveAttribute('aria-pressed', 'true');
		await expect(dialog.locator('pre')).toContainText('class CustomGuiScreen');

		// Switch to JSON tab
		await dialog.locator('button', { hasText: 'JSON' }).click();
		await expect(dialog.locator('button', { hasText: 'JSON' })).toHaveAttribute('aria-pressed', 'true');
		await expect(dialog.locator('pre')).toContainText('"version": 3');

		// Close dialog
		await dialog.getByRole('button', { name: 'Close' }).click();
		await expect(dialog).not.toBeVisible();
	});

	test('opens Command Palette, searches and triggers actions', async ({ page }) => {
		// Open Command Palette via Tool Rail '+' button
		const insertBtn = page.getByRole('button', { name: 'Insert component' });
		await insertBtn.click();

		const paletteDialog = page.getByRole('dialog');
		await expect(paletteDialog).toBeVisible();

		const searchInput = paletteDialog.getByRole('textbox', { name: 'Search commands' });
		await expect(searchInput).toBeVisible();

		// Type 'export'
		await searchInput.fill('export');

		// Find the export command option
		const exportOption = paletteDialog.getByRole('option', { name: /Export code or PNG/ });
		await expect(exportOption).toBeVisible();
		await exportOption.click();

		// Export modal should open as result
		await expect(page.getByRole('dialog').getByText('Export', { exact: true })).toBeVisible();
	});

	test('opens and closes Keyboard Shortcuts dialog', async ({ page }) => {
		// Open via Tool Rail shortcuts button
		const shortcutsBtn = page.getByRole('button', { name: 'Keyboard shortcuts' });
		await shortcutsBtn.click();

		const dialog = page.getByRole('dialog');
		await expect(dialog).toBeVisible();
		await expect(dialog.getByText('Keyboard shortcuts')).toBeVisible();

		// Check for shortcut sections
		await expect(dialog.getByText('Canvas', { exact: true })).toBeVisible();
		await expect(dialog.getByText('Editing', { exact: true })).toBeVisible();

		// Close dialog
		await dialog.getByRole('button', { name: 'Close' }).first().click();
		await expect(dialog).not.toBeVisible();
	});

	test('opens Menu Bar dropdown and shows Clear Canvas confirmation dialog', async ({ page }) => {
		// Draw a shape on canvas so canvas has elements to clear
		await page.getByRole('button', { name: 'Rectangle tool' }).click();
		const canvas = page.locator('canvas').first();
		const box = (await canvas.boundingBox())!;
		await page.mouse.move(box.x + 100, box.y + 100);
		await page.mouse.down();
		await page.mouse.move(box.x + 200, box.y + 200, { steps: 5 });
		await page.mouse.up();

		// Click File menu
		const fileMenu = page.getByRole('button', { name: 'File', exact: true });
		await fileMenu.click();

		// Click 'Clear canvas…'
		const clearItem = page.getByRole('menuitem', { name: /Clear canvas/ });
		await expect(clearItem).toBeVisible();
		await clearItem.click();

		// Confirmation dialog should appear
		const confirmDialog = page.getByRole('dialog');
		await expect(confirmDialog).toBeVisible();
		await expect(confirmDialog.getByText('Clear canvas?')).toBeVisible();

		// Cancel
		await confirmDialog.getByRole('button', { name: 'Cancel' }).click();
		await expect(confirmDialog).not.toBeVisible();
	});

	test('opens File menu and exposes Export to file options', async ({ page }) => {
		const fileMenu = page.getByRole('button', { name: 'File', exact: true });
		await fileMenu.click();

		const exportSubTrigger = page.locator('[data-slot="dropdown-menu-sub-trigger"]', { hasText: 'Export to file' });
		await expect(exportSubTrigger).toBeVisible();
		await exportSubTrigger.hover();

		await expect(page.getByRole('menuitem', { name: /Kotlin screen/ })).toBeVisible();
		await expect(page.getByRole('menuitem', { name: /Java GuiScreen/ })).toBeVisible();
		await expect(page.getByRole('menuitem', { name: /Document JSON/ })).toBeVisible();
		await expect(page.getByRole('menuitem', { name: /Rendered PNG/ })).toBeVisible();
	});

	test('exposes Insert, Arrange, View and Help actions in the menu bar', async ({ page }) => {
		const leftSidebar = page.locator('aside').first();
		const before = await leftSidebar.locator('[role="treeitem"]').count();

		await page.getByRole('button', { name: 'Insert', exact: true }).click();
		await expect(page.getByRole('menuitem', { name: 'Add Rectangle' })).toBeVisible();
		await expect(page.locator('[data-slot="dropdown-menu-sub-trigger"]', { hasText: 'Preset templates' })).toBeVisible();
		await page.getByRole('menuitem', { name: 'Add Rectangle' }).click();
		await expect(leftSidebar.locator('[role="treeitem"]')).toHaveCount(before + 1);

		await page.getByRole('button', { name: 'Layer', exact: true }).click();
		await expect(page.getByRole('menuitem', { name: 'Left edges' })).toHaveCount(2);
		await expect(page.getByRole('menuitem', { name: 'Horizontally', exact: true })).toBeVisible();
		await expect(page.getByRole('menuitem', { name: 'Vertically', exact: true })).toBeVisible();
		await expect(page.getByRole('menuitem', { name: 'Stagger animations' })).toBeVisible();

		await page.keyboard.press('Escape');
		await page.getByRole('button', { name: 'View', exact: true }).click();
		await expect(page.getByRole('menuitem', { name: /Zoom to selection/ })).toBeVisible();

		await page.keyboard.press('Escape');
		await page.getByRole('button', { name: 'Help', exact: true }).click();
		await expect(page.getByRole('menuitem', { name: 'Documentation (README)' })).toBeVisible();
		await expect(page.getByRole('menuitem', { name: 'View source on GitHub' })).toBeVisible();
		await expect(page.getByRole('menuitem', { name: 'Report an issue' })).toBeVisible();

		await page.keyboard.press('Escape');
		await page.getByRole('button', { name: 'File', exact: true }).click();
		const reset = page.getByRole('menuitem', { name: /Reset to starter template/ });
		await expect(reset).toBeVisible();
		await reset.click();
		const dialog = page.getByRole('dialog');
		await expect(dialog.getByText('Reset to starter template?')).toBeVisible();
		await dialog.getByRole('button', { name: 'Cancel' }).click();
	});

	test('File menu exposes New, Save and Rename document', async ({ page }) => {
		const fileMenu = page.getByRole('button', { name: 'File', exact: true });
		await fileMenu.click();
		await expect(page.getByRole('menuitem', { name: /^New/ })).toBeVisible();
		await expect(page.getByRole('menuitem', { name: /^Save/ })).toBeVisible();
		await expect(page.getByRole('menuitem', { name: /Import document/ })).toBeVisible();

		await page.getByRole('menuitem', { name: /Rename document/ }).click();
		const dialog = page.getByRole('dialog');
		await expect(dialog.getByText('Rename document')).toBeVisible();
		const input = dialog.getByLabel('Document name');
		await input.fill('My HUD');
		await dialog.getByRole('button', { name: 'Rename' }).click();
		await expect(dialog).not.toBeVisible();
		await expect(page.getByText('My HUD').first()).toBeVisible();

		// The document tab label and its persisted slot must rename too.
		await expect(page.getByRole('button', { name: 'Switch to My HUD' })).toBeVisible();
		await page.keyboard.press('Control+s');
		await expect.poll(async () =>
			page.evaluate(() => {
				const raw = localStorage.getItem('gl-ui-session');
				if (!raw) return null;
				const data = JSON.parse(raw);
				return data.documents?.[data.activeDocumentIndex]?.name ?? null;
			})
		).toBe('My HUD');
	});

	test('Paste and Paste style enable immediately after copying', async ({ page }) => {
		// Create a node so there is something to copy.
		await page.getByRole('button', { name: 'Rectangle tool' }).click();
		const canvas = page.locator('canvas').first();
		const box = await canvas.boundingBox();
		expect(box).not.toBeNull();
		if (!box) return;
		await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
		await page.mouse.down();
		await page.mouse.move(box.x + box.width / 2 + 90, box.y + box.height / 2 + 60, { steps: 5 });
		await page.mouse.up();

		await page.keyboard.press('Control+c');
		const editMenu = page.getByRole('button', { name: 'Edit', exact: true });
		await editMenu.click();
		await expect(page.getByRole('menuitem', { name: /^Paste Ctrl\+V$/ })).toBeEnabled();
		await page.keyboard.press('Escape');

		await editMenu.click();
		await page.getByRole('menuitem', { name: /Copy style/ }).click();
		await editMenu.click();
		await expect(page.getByRole('menuitem', { name: /Paste style/ })).toBeEnabled();
	});
});
