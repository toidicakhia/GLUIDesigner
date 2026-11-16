import { test, expect, type Page } from '@playwright/test';

async function resetCanvas(page: Page) {
	await page.goto('/');
	await page.waitForLoadState('networkidle');
	await page.evaluate(() => {
		localStorage.clear();
		window.dispatchEvent(new CustomEvent('gl-ui:reset-canvas'));
	});
	await page.waitForTimeout(200);
}

/** Reads the transform of every node from the autosaved session. */
async function readNodes(page: Page) {
	return page.evaluate(() => {
		const raw = localStorage.getItem('gl-ui-session');
		if (!raw) return [];
		const parsed = JSON.parse(raw) as {
			nodes: { transform: Record<string, number> }[];
		};
		return parsed.nodes.map((node) => node.transform);
	});
}

/** Waits until the autosaved session has the expected node count and size. */
async function waitForNodes(
	page: Page,
	count: number,
	options: { minWidth?: number; rotated?: boolean } = {}
) {
	const { minWidth = 0, rotated = false } = options;
	await page.waitForFunction(
		({ count, minWidth, rotated }) => {
			const raw = localStorage.getItem('gl-ui-session');
			if (!raw) return false;
			const parsed = JSON.parse(raw) as {
				nodes: { transform: Record<string, number> }[];
			};
			if (parsed.nodes.length !== count) return false;
			return parsed.nodes.every(
				(node) =>
					node.transform.width > minWidth &&
					(!rotated || (node.transform.rotation ?? 0) !== 0)
			);
		},
		{ count, minWidth, rotated },
		{ timeout: 8000 }
	);
	return readNodes(page);
}

test.describe('Canvas multi-selection gizmo and resize modifiers', () => {
	test.beforeEach(async ({ page }) => {
		await resetCanvas(page);
	});

	test('resizes a multi-node selection through the group gizmo', async ({ page }) => {
		const canvas = page.locator('canvas').first();
		const box = (await canvas.boundingBox())!;

		// Draw two rectangles. The tool falls back to Move after each shape.
		await page.getByRole('button', { name: 'Rectangle tool' }).click();
		await page.mouse.move(box.x + 150, box.y + 150);
		await page.mouse.down();
		await page.mouse.move(box.x + 220, box.y + 210, { steps: 5 });
		await page.mouse.up();

		await page.getByRole('button', { name: 'Rectangle tool' }).click();
		await page.mouse.move(box.x + 300, box.y + 150);
		await page.mouse.down();
		await page.mouse.move(box.x + 370, box.y + 210, { steps: 5 });
		await page.mouse.up();

		await page.getByRole('button', { name: 'Move tool' }).click();

		// Marquee-select both rectangles.
		await page.mouse.move(box.x + 120, box.y + 120);
		await page.mouse.down();
		await page.mouse.move(box.x + 420, box.y + 250, { steps: 8 });
		await page.mouse.up();

		await expect(page.getByText('layers selected')).toBeVisible();

		const before = await waitForNodes(page, 2);
		expect(before.length).toBe(2);

		// The group gizmo sits at the bottom-right corner of the selection
		// bounds. Drag it further out and both nodes must grow.
		await page.mouse.move(box.x + 370, box.y + 210);
		await page.mouse.down();
		await page.mouse.move(box.x + 430, box.y + 250, { steps: 8 });
		await page.mouse.up();

		const after = await waitForNodes(page, 2, { minWidth: before[0].width });
		expect(after[0].width).toBeGreaterThan(before[0].width);
		expect(after[1].width).toBeGreaterThan(before[1].width);
		expect(after[0].height).toBeGreaterThan(before[0].height);
	});

	test('rotates the selected node with the rotate handle', async ({ page }) => {
		await page.getByRole('button', { name: 'Rectangle tool' }).click();
		const canvas = page.locator('canvas').first();
		const box = (await canvas.boundingBox())!;

		await page.mouse.move(box.x + 150, box.y + 150);
		await page.mouse.down();
		await page.mouse.move(box.x + 250, box.y + 230, { steps: 5 });
		await page.mouse.up();

		await page.getByRole('button', { name: 'Move tool' }).click();
		await waitForNodes(page, 1);

		// The rotate handle sits above the middle of the top edge.
		const handleX = box.x + 200;
		const handleY = box.y + 150 - 22;
		await page.mouse.move(handleX, handleY);
		await page.mouse.down();
		await page.mouse.move(handleX + 80, handleY - 30, { steps: 8 });
		await page.mouse.up();

		const after = await waitForNodes(page, 1, { rotated: true });
		expect(after[0].rotation ?? 0).not.toBe(0);
	});

	test('focuses the text content field on double click', async ({ page }) => {
		await page.getByRole('button', { name: 'Type tool' }).click();
		const canvas = page.locator('canvas').first();
		const box = (await canvas.boundingBox())!;

		await page.mouse.move(box.x + 150, box.y + 150);
		await page.mouse.down();
		await page.mouse.move(box.x + 260, box.y + 180, { steps: 5 });
		await page.mouse.up();

		await page.getByRole('button', { name: 'Move tool' }).click();
		await waitForNodes(page, 1);

		await page.mouse.dblclick(box.x + 200, box.y + 165);

		const field = page.getByLabel('Text content');
		await expect(field).toBeFocused();
	});

	test('keeps the aspect ratio while resizing with shift held', async ({ page }) => {
		await page.getByRole('button', { name: 'Rectangle tool' }).click();
		const canvas = page.locator('canvas').first();
		const box = (await canvas.boundingBox())!;

		await page.mouse.move(box.x + 150, box.y + 150);
		await page.mouse.down();
		await page.mouse.move(box.x + 250, box.y + 250, { steps: 5 });
		await page.mouse.up();

		await page.getByRole('button', { name: 'Move tool' }).click();

		const before = await waitForNodes(page, 1);
		const ratio = before[0].width / before[0].height;

		// Drag the bottom-right handle while holding shift.
		await page.keyboard.down('Shift');
		await page.mouse.move(box.x + 250, box.y + 250);
		await page.mouse.down();
		await page.mouse.move(box.x + 350, box.y + 250, { steps: 8 });
		await page.mouse.up();
		await page.keyboard.up('Shift');

		const after = await waitForNodes(page, 1, { minWidth: before[0].width });
		expect(after[0].width / after[0].height).toBeCloseTo(ratio, 1);
	});
});
