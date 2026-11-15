import { test, expect } from '@playwright/test';

test.describe('Document background and layer blur', () => {
	test.beforeEach(async ({ page }) => {
		await page.goto('/');
		await page.waitForLoadState('networkidle');
		await page.evaluate(() => {
			localStorage.clear();
			window.dispatchEvent(new CustomEvent('gl-ui:reset-canvas'));
		});
		await page.waitForTimeout(300);
	});

	test('edits the document background from the empty-selection inspector', async ({ page }) => {
		await page.keyboard.press('Escape');

		const sidebar = page.getByRole('complementary');
		await expect(sidebar.getByText('Background', { exact: true })).toBeVisible();

		await sidebar.getByRole('button', { name: 'solid', exact: true }).click();
		const colorInput = sidebar.getByRole('textbox', {
			name: 'Background color hex value',
		});
		await expect(colorInput).toBeVisible();
		await colorInput.fill('#264653');
		await colorInput.press('Enter');

		await page.waitForTimeout(900);
		const background = await page.evaluate(() => {
			const snapshot = JSON.parse(localStorage.getItem('gl-ui-session') ?? '{}');
			return snapshot.background;
		});
		expect(background).toEqual({ fillType: 'solid', fillColor: '#264653' });

		// Switch to a gradient and back to none.
		await sidebar.getByRole('button', { name: 'gradient', exact: true }).click();
		await expect(sidebar.getByRole('slider', { name: 'Background gradient angle' })).toBeVisible();
		await sidebar.getByRole('button', { name: 'none', exact: true }).click();
		await expect(colorInput).toHaveCount(0);
	});

	test('enables a layer blur on the selected element', async ({ page }) => {
		await page.getByRole('button', { name: 'Rectangle tool' }).click();
		const canvas = page.locator('canvas').first();
		const box = (await canvas.boundingBox())!;

		await page.mouse.move(box.x + 200, box.y + 180);
		await page.mouse.down();
		await page.mouse.move(box.x + 360, box.y + 290, { steps: 5 });
		await page.mouse.up();

		const sidebar = page.getByRole('complementary');
		const blurSwitch = sidebar.getByRole('switch', { name: 'Layer blur' });
		await expect(blurSwitch).toBeVisible();
		await expect(blurSwitch).toHaveAttribute('aria-checked', 'false');

		await blurSwitch.click();
		await expect(blurSwitch).toHaveAttribute('aria-checked', 'true');
		await expect(sidebar.getByRole('slider', { name: 'Layer blur radius' })).toBeVisible();

		await page.waitForTimeout(900);
		const blur = await page.evaluate(() => {
			const snapshot = JSON.parse(localStorage.getItem('gl-ui-session') ?? '{}');
			return snapshot.nodes?.[0]?.style?.blur;
		});
		expect(blur).toEqual({ enabled: true, radius: 8 });
	});
});
