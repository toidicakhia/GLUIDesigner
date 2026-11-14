import { test, expect } from '@playwright/test';

test.describe('GUI Scale, Component Properties & Document Import Flows', () => {
	test.beforeEach(async ({ page }) => {
		await page.goto('/');
		await page.waitForLoadState('networkidle');
		await page.evaluate(() => {
			localStorage.clear();
			window.dispatchEvent(new CustomEvent('gl-ui:reset-canvas'));
		});
		await page.waitForTimeout(200);
	});

	test('switches GUI Scale presets and updates scaled resolution', async ({ page }) => {
		const statusResolution = page.getByRole('contentinfo').getByTitle('Minecraft scaled resolution');

		// Click 1x
		await page.getByTitle('GUI scale 1x').click();
		await expect(statusResolution).toContainText('1920 × 1080');
		await expect(statusResolution).toContainText('1x');

		// Click 2x
		await page.getByTitle('GUI scale 2x').click();
		await expect(statusResolution).toContainText('960 × 540');
		await expect(statusResolution).toContainText('2x');

		// Click 4x
		await page.getByTitle('GUI scale 4x').click();
		await expect(statusResolution).toContainText('480 × 270');
		await expect(statusResolution).toContainText('4x');

		// Click 3x
		await page.getByTitle('GUI scale 3x').click();
		await expect(statusResolution).toContainText('640 × 360');
		await expect(statusResolution).toContainText('3x');
	});

	test('configures interactive component properties in RightSidebar', async ({ page }) => {
		const leftSidebar = page.locator('aside').first();
		await leftSidebar.getByRole('tab', { name: 'Assets' }).click();
		const assetsPanel = leftSidebar.getByRole('tabpanel', { name: 'Assets' });

		// Add a Switch component
		await assetsPanel.getByRole('button', { name: 'Switch' }).first().click();

		const rightSidebar = page.getByRole('complementary').last();

		// Check and toggle Switch checked property
		const switchToggle = rightSidebar.getByRole('switch', { name: 'Switch checked' });
		await expect(switchToggle).toBeVisible();
		const wasChecked = await switchToggle.getAttribute('aria-checked');
		await switchToggle.click();
		expect(await switchToggle.getAttribute('aria-checked')).not.toBe(wasChecked);

		// Switch back to Assets and add a Slider component
		await leftSidebar.getByRole('tab', { name: 'Assets' }).click();
		await assetsPanel.getByRole('button', { name: 'Slider' }).first().click();

		// Configure Slider value, min, max
		const sliderValInput = rightSidebar.getByRole('slider', { name: 'Slider value' });
		await expect(sliderValInput).toBeVisible();

		const sliderMaxInput = rightSidebar.getByRole('spinbutton', { name: 'Slider maximum' });
		await sliderMaxInput.fill('200');
		await sliderMaxInput.press('Enter');
		await expect(sliderMaxInput).toHaveValue('200');

		// Switch back to Assets and add an Input Field component
		await leftSidebar.getByRole('tab', { name: 'Assets' }).click();
		await assetsPanel.getByRole('button', { name: 'Input field' }).first().click();

		// Configure Input placeholder
		const placeholderInput = rightSidebar.getByRole('textbox', { name: 'Input placeholder', exact: true });
		await expect(placeholderInput).toBeVisible();
		await placeholderInput.fill('Enter username...');
		await placeholderInput.press('Enter');
		await expect(placeholderInput).toHaveValue('Enter username...');
	});

	test('validates document import dialog and imports valid JSON document', async ({ page }) => {
		// Open File menu -> Import document…
		const fileMenu = page.getByRole('button', { name: 'File', exact: true });
		await fileMenu.click();
		await page.getByRole('menuitem', { name: /Import document/ }).click();

		const importDialog = page.getByRole('dialog');
		await expect(importDialog).toBeVisible();
		await expect(importDialog.getByRole('heading', { name: 'Import document' })).toBeVisible();

		const textarea = importDialog.locator('textarea');
		const importBtn = importDialog.getByRole('button', { name: 'Import document' });

		// When textarea is empty, import button is disabled
		await expect(importBtn).toBeDisabled();

		// Submit invalid JSON -> error
		await textarea.fill('{ bad json: 123');
		await expect(importBtn).toBeEnabled();
		await importBtn.click();
		await expect(importDialog.getByText('That file is not valid JSON.')).toBeVisible();

		// Submit valid document JSON with a custom card node
		const validDoc = {
			version: 3,
			name: 'ImportedTestUI',
			guiScale: 2,
			resolution: { name: 'Full HD', width: 1920, height: 1080 },
			nodes: [
				{
					id: 'node-imported-custom',
					name: 'ImportedCardHUD',
					type: 'panel',
					visible: true,
					locked: false,
					transform: { x: 80, y: 80, width: 260, height: 120 },
					anchors: { horizontal: 'left', vertical: 'top' },
					style: {
						fillType: 'solid',
						fillColor: '#1a1a1aff',
						radius: [8, 8, 8, 8],
						opacity: 1,
					},
					children: [],
				},
			],
		};

		await textarea.fill(JSON.stringify(validDoc));
		await importBtn.click();

		// Dialog should close on success
		await expect(importDialog).not.toBeVisible();

		// Layer tree should show the imported node
		const leftSidebar = page.locator('aside').first();
		await leftSidebar.getByRole('tab', { name: 'Layers' }).click();
		await expect(leftSidebar.locator('[role="treeitem"]').filter({ hasText: 'ImportedCardHUD' })).toBeVisible();
	});
});
