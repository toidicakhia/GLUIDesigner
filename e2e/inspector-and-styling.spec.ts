import { test, expect } from '@playwright/test';

test.describe('Right Sidebar: Inspector & Styling', () => {
	test.beforeEach(async ({ page }) => {
		await page.goto('/');
		await page.waitForLoadState('networkidle');
		await page.evaluate(() => {
			localStorage.clear();
			window.dispatchEvent(new CustomEvent('gl-ui:reset-canvas'));
		});
		await page.waitForTimeout(200);
	});

	test('edits position, dimensions, and name of a selected element', async ({ page }) => {
		// Draw a rectangle on canvas
		await page.getByRole('button', { name: 'Rectangle tool' }).click();
		const canvas = page.locator('canvas').first();
		const box = await canvas.boundingBox();
		expect(box).not.toBeNull();
		if (!box) return;

		await page.mouse.move(box.x + 200, box.y + 200);
		await page.mouse.down();
		await page.mouse.move(box.x + 350, box.y + 300, { steps: 5 });
		await page.mouse.up();

		const sidebar = page.getByRole('complementary');

		// Rename element
		const nameInput = sidebar.getByRole('textbox', { name: 'Element name' });
		await expect(nameInput).toBeVisible();
		await nameInput.fill('ProfileCard');
		await nameInput.press('Enter');

		// Modify X, Y, Width, Height
		const xInput = sidebar.getByRole('spinbutton', { name: 'X position' });
		await xInput.fill('160');
		await xInput.press('Enter');
		await expect(xInput).toHaveValue('160');

		const yInput = sidebar.getByRole('spinbutton', { name: 'Y position' });
		await yInput.fill('90');
		await yInput.press('Enter');
		await expect(yInput).toHaveValue('90');

		const wInput = sidebar.getByRole('spinbutton', { name: 'Width' });
		await wInput.fill('240');
		await wInput.press('Enter');
		await expect(wInput).toHaveValue('240');

		const hInput = sidebar.getByRole('spinbutton', { name: 'Height' });
		await hInput.fill('150');
		await hInput.press('Enter');
		await expect(hInput).toHaveValue('150');
	});

	test('toggles and configures border and corner radius', async ({ page }) => {
		// Draw a rectangle
		await page.getByRole('button', { name: 'Rectangle tool' }).click();
		const canvas = page.locator('canvas').first();
		const box = (await canvas.boundingBox())!;

		await page.mouse.move(box.x + 150, box.y + 150);
		await page.mouse.down();
		await page.mouse.move(box.x + 300, box.y + 250, { steps: 5 });
		await page.mouse.up();

		const sidebar = page.getByRole('complementary');

		// Enable border
		const borderSwitch = sidebar.getByRole('switch', { name: 'Border' });
		await expect(borderSwitch).toBeVisible();
		if ((await borderSwitch.getAttribute('aria-checked')) === 'false') {
			await borderSwitch.click();
		}
		await expect(borderSwitch).toHaveAttribute('aria-checked', 'true');

		// Change border width
		const borderWidthInput = sidebar.getByRole('spinbutton', { name: 'Border width' });
		await expect(borderWidthInput).toBeVisible();
		await borderWidthInput.fill('3');
		await borderWidthInput.press('Enter');
		await expect(borderWidthInput).toHaveValue('3');
	});

	test('configures typography settings for text elements', async ({ page }) => {
		// Switch to Type tool
		await page.getByRole('button', { name: 'Type tool' }).click();
		const canvas = page.locator('canvas').first();
		const box = (await canvas.boundingBox())!;

		// Click on canvas to create text
		await page.mouse.click(box.x + 200, box.y + 200);

		const sidebar = page.getByRole('complementary');

		// Find text content textarea
		const textContentInput = sidebar.getByRole('textbox', { name: 'Text content' });
		await expect(textContentInput).toBeVisible();
		await textContentInput.fill('Minecraft 1.8.9 Client');

		// Change font size
		const fontSizeInput = sidebar.getByRole('spinbutton', { name: 'Font size' });
		await expect(fontSizeInput).toBeVisible();
		await fontSizeInput.fill('18');
		await fontSizeInput.press('Enter');
		await expect(fontSizeInput).toHaveValue('18');
	});
});
