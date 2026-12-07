import { test, expect } from '@playwright/test';

test.describe('Animation & Keyframe Timeline E2E', () => {
	test.beforeEach(async ({ page }) => {
		// Clear local storage and session to avoid lingering state
		await page.goto('/');
		await page.evaluate(() => localStorage.clear());
		await page.reload();
		await page.waitForLoadState('networkidle');
	});

	test('toggles timeline panel from status bar and close button', async ({ page }) => {
		// Initially timeline is closed
		const timeline = page.getByRole('region', { name: 'Animation timeline' });
		await expect(timeline).not.toBeVisible();

		// Click toggle timeline button in StatusBar
		const toggleBtn = page
			.getByRole('contentinfo')
			.getByRole('button', { name: 'Toggle animation timeline' });
		await expect(toggleBtn).toBeVisible();
		await toggleBtn.click();

		// Timeline panel should now be visible
		await expect(timeline).toBeVisible();

		// Click close button inside timeline header
		const closeBtn = timeline.getByRole('button', { name: 'Close timeline' });
		await expect(closeBtn).toBeVisible();
		await closeBtn.click();

		// Timeline panel should be closed
		await expect(timeline).not.toBeVisible();
	});

	test('animates a layer, expands tracks, edits and duplicates keyframes', async ({ page }) => {
		// Open timeline from status bar
		await page
			.getByRole('contentinfo')
			.getByRole('button', { name: 'Toggle animation timeline' })
			.click();
		const timeline = page.getByRole('region', { name: 'Animation timeline' });
		await expect(timeline).toBeVisible();

		// If no layer is animated yet, click 'Animate selected layer'
		const animateBtn = timeline.getByRole('button', { name: 'Animate selected layer' });
		if (await animateBtn.isVisible()) {
			await animateBtn.click();
		}

		// A layer row should now exist in the timeline
		const layerRow = timeline.locator('button[title]').first();
		await expect(layerRow).toBeVisible();

		// Expand property tracks
		const expandBtn = timeline.getByRole('button', { name: 'Toggle property tracks' });
		await expect(expandBtn).toBeVisible();
		await expandBtn.click();

		// Keyframe diamond buttons (excluding the 'add at playhead' action buttons)
		const keyframeDiamonds = timeline.locator(
			'button[aria-label*=" keyframe at "]:not([aria-label*="playhead"])'
		);
		await expect(keyframeDiamonds.first()).toBeVisible();
		const initialCount = await keyframeDiamonds.count();
		expect(initialCount).toBe(10); // 5 properties * 2 keyframes each for fade

		// Click on first keyframe diamond to select it
		await keyframeDiamonds.first().click();

		// Keyframe inspector footer should be visible
		const timeInput = timeline.getByRole('spinbutton', { name: 'Keyframe time' });
		await expect(timeInput).toBeVisible();

		const valueInput = timeline.getByRole('spinbutton', { name: 'Keyframe value' });
		await expect(valueInput).toBeVisible();

		const easingSelect = timeline.getByRole('combobox', { name: 'Keyframe easing' });
		await expect(easingSelect).toBeVisible();

		// Edit keyframe value
		await valueInput.fill('75');
		await valueInput.press('Enter');

		// Change easing
		await easingSelect.selectOption('easeInQuad');

		// Duplicate keyframe using duplicate button in timeline footer
		const duplicateBtn = timeline.locator('button[title*="Duplicate keyframe"]');
		await expect(duplicateBtn).toBeVisible();
		await duplicateBtn.click();

		// Keyframe count should increase by 1
		await expect(keyframeDiamonds).toHaveCount(initialCount + 1);

		// Delete keyframe using delete button in timeline footer
		const deleteBtn = timeline.locator('button[title*="Delete keyframe"]');
		await expect(deleteBtn).toBeVisible();
		await deleteBtn.click();

		// Keyframe count should return to original
		await expect(keyframeDiamonds).toHaveCount(initialCount);
	});

	test('playback controls, looping, speed and zoom', async ({ page }) => {
		// Open timeline from status bar
		await page
			.getByRole('contentinfo')
			.getByRole('button', { name: 'Toggle animation timeline' })
			.click();
		const timeline = page.getByRole('region', { name: 'Animation timeline' });
		await expect(timeline).toBeVisible();

		// Animate selected layer if empty
		const animateBtn = timeline.getByRole('button', { name: 'Animate selected layer' });
		if (await animateBtn.isVisible()) {
			await animateBtn.click();
		}

		// Ensure paused before testing play button
		const pauseBtnIfRunning = timeline.getByRole('button', { name: 'Pause animation', exact: true });
		if (await pauseBtnIfRunning.isVisible()) {
			await pauseBtnIfRunning.click();
		}

		// Test Play button inside timeline
		const playBtn = timeline.getByRole('button', { name: 'Play animation', exact: true });
		await expect(playBtn).toBeVisible();
		await playBtn.click();

		// Once playing, the button changes to Pause animation
		const pauseBtn = timeline.getByRole('button', { name: 'Pause animation', exact: true });
		await expect(pauseBtn).toBeVisible();

		// Pause playback
		await pauseBtn.click();
		await expect(timeline.getByRole('button', { name: 'Play animation', exact: true })).toBeVisible();

		// Test Loop toggle
		const loopBtn = timeline.getByRole('button', { name: 'Loop playback' });
		await expect(loopBtn).toBeVisible();
		await loopBtn.click();
		await expect(loopBtn).toHaveAttribute('aria-pressed', 'true');
		await loopBtn.click();
		await expect(loopBtn).toHaveAttribute('aria-pressed', 'false');

		// Test Speed selection
		const speedSelect = timeline.getByRole('combobox', { name: 'Playback speed' });
		await expect(speedSelect).toBeVisible();
		await speedSelect.selectOption('2');
		await expect(speedSelect).toHaveValue('2');

		// Test Zoom controls using specific zoom indicator span
		const zoomIndicator = timeline.locator('span.w-7');
		const zoomInBtn = timeline.getByRole('button', { name: 'Zoom in timeline' });
		const zoomOutBtn = timeline.getByRole('button', { name: 'Zoom out timeline' });

		await expect(zoomInBtn).toBeVisible();
		await zoomInBtn.click();
		await expect(zoomIndicator).toHaveText('1.5x');

		await zoomOutBtn.click();
		await expect(zoomIndicator).toHaveText('1x');
	});

	test('keyboard shortcuts: space to play/pause, arrows to seek', async ({ page }) => {
		// Open timeline
		await page
			.getByRole('contentinfo')
			.getByRole('button', { name: 'Toggle animation timeline' })
			.click();
		const timeline = page.getByRole('region', { name: 'Animation timeline' });
		await expect(timeline).toBeVisible();

		// Animate layer if empty
		const animateBtn = timeline.getByRole('button', { name: 'Animate selected layer' });
		if (await animateBtn.isVisible()) {
			await animateBtn.click();
		}

		// Ensure in paused state first
		const pauseBtnIfRunning = timeline.getByRole('button', { name: 'Pause animation', exact: true });
		if (await pauseBtnIfRunning.isVisible()) {
			await pauseBtnIfRunning.click();
		}

		// Reset playhead to 0s
		const restartBtn = timeline.getByRole('button', { name: 'Restart animation' });
		await restartBtn.click();
		await page.waitForTimeout(50);
		// Pause again if restart auto-started playback
		const pauseBtnAfterRestart = timeline.getByRole('button', { name: 'Pause animation', exact: true });
		if (await pauseBtnAfterRestart.isVisible()) {
			await pauseBtnAfterRestart.click();
		}

		// Press Space to start playback
		await page.keyboard.press('Space');
		await expect(timeline.getByRole('button', { name: 'Pause animation', exact: true })).toBeVisible();

		// Press Space to pause playback
		await page.keyboard.press('Space');
		await expect(timeline.getByRole('button', { name: 'Play animation', exact: true })).toBeVisible();

		// Step forward with ArrowRight (50ms per step)
		await page.keyboard.press('ArrowRight');
		await page.keyboard.press('ArrowRight');

		// Verify playhead text is advancing
		const timeDisplay = timeline.locator('span.tabular-nums');
		await expect(timeDisplay).not.toContainText('0.00s');
	});

	test('switches presets in RightSidebar and updates timeline tracks', async ({ page }) => {
		// Open timeline
		await page
			.getByRole('contentinfo')
			.getByRole('button', { name: 'Toggle animation timeline' })
			.click();
		const timeline = page.getByRole('region', { name: 'Animation timeline' });
		await expect(timeline).toBeVisible();

		// Animate layer
		const animateBtn = timeline.getByRole('button', { name: 'Animate selected layer' });
		if (await animateBtn.isVisible()) {
			await animateBtn.click();
		}

		// Find preset dropdown in RightSidebar
		const presetSelect = page.getByRole('combobox', { name: 'Animation preset' });
		await expect(presetSelect).toBeVisible();
		await expect(presetSelect).toHaveValue('fade');

		// Change preset to 'spin'
		await presetSelect.selectOption('spin');
		await expect(presetSelect).toHaveValue('spin');

		// Expand tracks in timeline
		const expandBtn = timeline.getByRole('button', { name: 'Toggle property tracks' });
		if (await expandBtn.isVisible()) {
			await expandBtn.click();
		}

		// Spin preset creates a keyframe at 360° on Rotation track
		const rotationKeyframe = timeline.locator('button[aria-label*="Rotation keyframe at 300ms"]');
		await expect(rotationKeyframe).toBeVisible();
	});

	test('keyframe keyboard shortcuts: Delete removes keyframe without deleting layer, Ctrl+D duplicates keyframe', async ({ page }) => {
		// Open timeline
		await page
			.getByRole('contentinfo')
			.getByRole('button', { name: 'Toggle animation timeline' })
			.click();
		const timeline = page.getByRole('region', { name: 'Animation timeline' });
		await expect(timeline).toBeVisible();

		// Animate layer if needed
		const animateBtn = timeline.getByRole('button', { name: 'Animate selected layer' });
		if (await animateBtn.isVisible()) {
			await animateBtn.click();
		}

		// Expand tracks
		const expandBtn = timeline.getByRole('button', { name: 'Toggle property tracks' });
		await expect(expandBtn).toBeVisible();
		await expandBtn.click();

		const keyframeDiamonds = timeline.locator(
			'button[aria-label*=" keyframe at "]:not([aria-label*="playhead"])'
		);
		const initialCount = await keyframeDiamonds.count();
		expect(initialCount).toBeGreaterThanOrEqual(2);

		// Click to select the first keyframe
		await keyframeDiamonds.first().click();
		const footer = timeline.getByRole('spinbutton', { name: 'Keyframe time' });
		await expect(footer).toBeVisible();

		// Duplicate with Ctrl+D
		await page.keyboard.press('Control+d');
		await expect(keyframeDiamonds).toHaveCount(initialCount + 1);

		// Layer should still exist (not duplicated)
		const canvasArea = page.locator('canvas').first();
		await expect(canvasArea).toBeVisible();

		// Delete keyframe with Delete key
		await page.keyboard.press('Delete');
		await expect(keyframeDiamonds).toHaveCount(initialCount);

		// The layer itself MUST still be present in the timeline
		const layerButton = timeline.locator('button[title]').first();
		await expect(layerButton).toBeVisible();
	});

	test('Delete removes the selected layer after closing the timeline', async ({ page }) => {
		await page.getByRole('button', { name: 'Rectangle tool' }).click();
		const canvas = page.locator('canvas').first();
		const box = (await canvas.boundingBox())!;
		await page.mouse.move(box.x + 150, box.y + 150);
		await page.mouse.down();
		await page.mouse.move(box.x + 250, box.y + 220, { steps: 5 });
		await page.mouse.up();
		await page.getByRole('button', { name: 'Move tool' }).click();

		await page
			.getByRole('contentinfo')
			.getByRole('button', { name: 'Toggle animation timeline' })
			.click();
		const timeline = page.getByRole('region', { name: 'Animation timeline' });
		await timeline.getByRole('button', { name: 'Animate selected layer' }).click();
		await timeline.getByRole('button', { name: 'Toggle property tracks' }).click();
		await timeline
			.locator('button[aria-label*=" keyframe at "]:not([aria-label*="playhead"])')
			.first()
			.click();
		await timeline.getByRole('button', { name: 'Close timeline' }).click();
		await page.keyboard.press('Delete');

		await expect(
			page.locator('aside').first().locator('[role="treeitem"][aria-label="Rectangle"]')
		).toHaveCount(0);
	});

	test('direct canvas keyframe manipulation: dragging on canvas updates selected keyframe value', async ({ page }) => {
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

		// Open timeline
		await page
			.getByRole('contentinfo')
			.getByRole('button', { name: 'Toggle animation timeline' })
			.click();
		const timeline = page.getByRole('region', { name: 'Animation timeline' });
		await expect(timeline).toBeVisible();

		// Animate the selected rectangle
		const animateBtn = timeline.getByRole('button', { name: 'Animate selected layer' });
		await expect(animateBtn).toBeVisible();
		await animateBtn.click();

		// Expand tracks
		const expandBtn = timeline.getByRole('button', { name: 'Toggle property tracks' });
		await expect(expandBtn).toBeVisible();
		await expandBtn.click();

		// Find a Position X keyframe diamond
		const xKeyframe = timeline.locator('button[aria-label*="Position X keyframe at"]').first();
		await expect(xKeyframe).toBeVisible();
		await xKeyframe.click();

		// Check initial keyframe value in timeline footer
		const valueInput = timeline.getByRole('spinbutton', { name: 'Keyframe value' });
		await expect(valueInput).toBeVisible();
		const initialVal = await valueInput.inputValue();

		// Drag the rectangle on the canvas from its center
		const nodeCenterX = box.x + 200;
		const nodeCenterY = box.y + 185;

		await page.mouse.move(nodeCenterX, nodeCenterY);
		await page.mouse.down();
		await page.mouse.move(nodeCenterX + 60, nodeCenterY, { steps: 5 });
		await page.mouse.up();

		// Verify keyframe value in footer changed to reflect the canvas drag
		const updatedVal = await valueInput.inputValue();
		expect(Number(updatedVal)).not.toBe(Number(initialVal));
	});

	test('rotate handle still rotates while a scale keyframe is selected', async ({ page }) => {
		// Draw a rectangle to animate.
		await page.getByRole('button', { name: 'Rectangle tool' }).click();
		const canvas = page.locator('canvas').first();
		const box = (await canvas.boundingBox())!;
		await page.mouse.move(box.x + 150, box.y + 150);
		await page.mouse.down();
		await page.mouse.move(box.x + 250, box.y + 220, { steps: 5 });
		await page.mouse.up();
		await page.getByRole('button', { name: 'Move tool' }).click();

		// Open timeline and enable animation with scale keyframes.
		await page
			.getByRole('contentinfo')
			.getByRole('button', { name: 'Toggle animation timeline' })
			.click();
		const timeline = page.getByRole('region', { name: 'Animation timeline' });
		await expect(timeline).toBeVisible();
		const animateBtn = timeline.getByRole('button', { name: 'Animate selected layer' });
		if (await animateBtn.isVisible()) await animateBtn.click();
		await timeline.getByRole('button', { name: 'Toggle property tracks' }).click();

		const scaleKeyframe = timeline.locator('button[aria-label*="Scale keyframe at"]').first();
		await expect(scaleKeyframe).toBeVisible();
		await scaleKeyframe.click();

		// Drag the rotate handle above the node (22 world px above its top edge).
		const rotationInput = page
			.getByRole('complementary')
			.last()
			.getByRole('spinbutton', { name: 'Rotation angle in degrees' });
		await expect(rotationInput).toHaveValue('0');
		const handleX = box.x + 200;
		const handleY = box.y + 128;
		await page.mouse.move(handleX, handleY);
		await page.mouse.down();
		await page.mouse.move(handleX + 60, handleY - 40, { steps: 5 });
		await page.mouse.up();
		expect(Number(await rotationInput.inputValue())).not.toBe(0);
	});

	test('on-click animation plays from Preview when its own element is clicked', async ({ page }) => {
		// Draw and animate a rectangle with a fade-in triggered by clicking itself.
		await page.getByRole('button', { name: 'Rectangle tool' }).click();
		const canvas = page.locator('canvas').first();
		const box = (await canvas.boundingBox())!;
		await page.mouse.move(box.x + 150, box.y + 150);
		await page.mouse.down();
		await page.mouse.move(box.x + 250, box.y + 220, { steps: 5 });
		await page.mouse.up();
		await page.getByRole('button', { name: 'Move tool' }).click();

		const inspector = page.getByRole('complementary').last();
		// Give the rectangle a distinctive fill so the Preview scan can find it
		// regardless of fit/zoom (the default #2c2c2c blends with the backdrop).
		const fillHex = inspector.getByRole('textbox', { name: 'Fill color hex value', exact: true });
		await expect(fillHex).toBeVisible();
		await fillHex.fill('#ff0000');
		await fillHex.press('Enter');
		await expect(fillHex).toHaveValue('#ff0000');

		await inspector.getByRole('switch', { name: 'Enable animation' }).click();
		await expect(inspector.getByLabel('Animation preset')).toBeVisible();
		await inspector.getByLabel('Animation preset').selectOption('fade');
		await inspector.getByRole('button', { name: 'On click', exact: true }).click();
		await expect(inspector.getByLabel('Click trigger source')).toBeVisible();
		await inspector.getByRole('spinbutton', { name: 'Animation duration' }).fill('2000');
		await inspector.getByRole('spinbutton', { name: 'Animation duration' }).blur();

		await page.getByRole('button', { name: 'Preview', exact: true }).click();
		await expect(page.getByRole('button', { name: /Exit/ })).toBeVisible();
		await page.waitForTimeout(150);

		// In Preview the fitted screen is centred in the canvas. Scan the
		// canvas for a filled pixel belonging to the rectangle instead of
		// guessing its fitted position; hover then shows the pointer cursor.
		const triggerPoint = await page.evaluate(() => {
			const el = document.querySelector('canvas')!;
			const rect = el.getBoundingClientRect();
			const probe = document.createElement('canvas');
			probe.width = el.width;
			probe.height = el.height;
			const ctx = probe.getContext('2d')!;
			ctx.drawImage(el, 0, 0);
			const data = ctx.getImageData(0, 0, el.width, el.height).data;
			// The rectangle fill was set to pure red; workspace/UI are not.
			for (let y = 0; y < el.height; y += 4) {
				for (let x = 0; x < el.width; x += 4) {
					const i = (y * el.width + x) * 4;
					if (data[i] > 200 && data[i + 1] < 80 && data[i + 2] < 80) {
						return {
							x: rect.left + ((x + 2) / el.width) * rect.width,
							y: rect.top + ((y + 2) / el.height) * rect.height,
						};
					}
				}
			}
			return null;
		});
		expect(triggerPoint).not.toBeNull();
		const triggerX = triggerPoint!.x;
		const triggerY = triggerPoint!.y;
		await page.mouse.move(triggerX, triggerY);
		await expect(canvas).toHaveCSS('cursor', 'pointer');

		const readTargetPixel = () =>
			page.evaluate(
				([x, y]) => {
					const el = document.querySelector('canvas')!;
					const rect = el.getBoundingClientRect();
					const readCanvas = document.createElement('canvas');
					readCanvas.width = el.width;
					readCanvas.height = el.height;
					const ctx = readCanvas.getContext('2d')!;
					ctx.drawImage(el, 0, 0);
					const px = Math.floor(((x - rect.left) / rect.width) * el.width);
					const py = Math.floor(((y - rect.top) / rect.height) * el.height);
					const data = ctx.getImageData(px, py, 1, 1).data;
					return [data[0], data[1], data[2]] as const;
				},
				[triggerX, triggerY]
			);
		const before = await readTargetPixel();

		await page.mouse.click(triggerX, triggerY);
		// The 2000ms fade starts at opacity 0, so the clicked point fades out
		// (the rectangle fill disappears and the background shows through).
		await page.waitForTimeout(150);
		const during = await readTargetPixel();
		expect(during).not.toEqual(before);
	});

	test('clicking one element plays another element animation in Preview', async ({ page }) => {
		const canvas = page.locator('canvas').first();
		const inspector = page.getByRole('complementary').last();
		const drawRect = async (x1: number, y1: number, x2: number, y2: number) => {
			await page.getByRole('button', { name: 'Rectangle tool' }).click();
			const box = (await canvas.boundingBox())!;
			await page.mouse.move(box.x + x1, box.y + y1);
			await page.mouse.down();
			await page.mouse.move(box.x + x2, box.y + y2, { steps: 5 });
			await page.mouse.up();
			await page.getByRole('button', { name: 'Move tool' }).click();
		};

		// Source rectangle (the "button") on the left, target rectangle on the
		// right. They must not overlap so Preview hit-testing is unambiguous.
		// Distinct names make the trigger-source dropdown deterministic, and a
		// green fill makes the source scannable in Preview.
		await drawRect(120, 170, 180, 210);
		const sourceName = inspector.getByRole('textbox', { name: 'Element name' });
		await expect(sourceName).toBeVisible();
		await sourceName.fill('ClickSource');
		await sourceName.press('Enter');
		await expect(sourceName).toHaveValue('ClickSource');
		const sourceFill = inspector.getByRole('textbox', { name: 'Fill color hex value', exact: true });
		await expect(sourceFill).toBeVisible();
		await sourceFill.fill('#00ff00');
		await sourceFill.press('Enter');
		await expect(sourceFill).toHaveValue('#00ff00');

		await drawRect(300, 170, 430, 250);
		const targetName = inspector.getByRole('textbox', { name: 'Element name' });
		await expect(targetName).toBeVisible();
		await targetName.fill('ClickTarget');
		await targetName.press('Enter');
		await expect(targetName).toHaveValue('ClickTarget');

		// The target is the selected node now. Give it a distinctive red fill,
		// a fade-in on click, and point the click trigger at the source.
		const fillHex = inspector.getByRole('textbox', { name: 'Fill color hex value', exact: true });
		await expect(fillHex).toBeVisible();
		await fillHex.fill('#ff0000');
		await fillHex.press('Enter');
		await expect(fillHex).toHaveValue('#ff0000');

		await inspector.getByRole('switch', { name: 'Enable animation' }).click();
		await expect(inspector.getByLabel('Animation preset')).toBeVisible();
		await inspector.getByLabel('Animation preset').selectOption('fade');
		await inspector.getByRole('button', { name: 'On click', exact: true }).click();
		const sourceSelect = inspector.getByLabel('Click trigger source');
		await expect(sourceSelect).toBeVisible();

		// Pick the source by its flattened picker label/name.
		const sourceOption = sourceSelect.locator('option', { hasText: 'ClickSource' }).first();
		await expect(sourceOption).toHaveCount(1);
		const sourceValue = await sourceOption.evaluate(
			(option) => (option as HTMLOptionElement).value
		);
		await sourceSelect.selectOption(sourceValue);
		await expect(sourceSelect).toHaveValue(sourceValue);

		await inspector.getByRole('spinbutton', { name: 'Animation duration' }).fill('2000');
		await inspector.getByRole('spinbutton', { name: 'Animation duration' }).blur();

		await page.getByRole('button', { name: 'Preview', exact: true }).click();
		await expect(page.getByRole('button', { name: /Exit/ })).toBeVisible();
		await page.waitForTimeout(150);

		// Find a red pixel (target) and the source centre by scanning the fitted
		// canvas, then prove hover/click acts on the source while the target fades.
		const probe = () =>
			page.evaluate(() => {
				const el = document.querySelector('canvas')!;
				const rect = el.getBoundingClientRect();
				const readCanvas = document.createElement('canvas');
				readCanvas.width = el.width;
				readCanvas.height = el.height;
				const ctx = readCanvas.getContext('2d')!;
				ctx.drawImage(el, 0, 0);
				const data = ctx.getImageData(0, 0, el.width, el.height).data;
				const toClient = (x: number, y: number) => ({
					x: rect.left + ((x + 2) / el.width) * rect.width,
					y: rect.top + ((y + 2) / el.height) * rect.height,
				});
				let target: { x: number; y: number } | null = null;
				let source: { x: number; y: number } | null = null;
				for (let y = 0; y < el.height; y += 4) {
					for (let x = 0; x < el.width; x += 4) {
						const i = (y * el.width + x) * 4;
						if (data[i] > 200 && data[i + 1] < 80 && data[i + 2] < 80) {
							target ??= toClient(x, y);
						}
						if (data[i + 1] > 200 && data[i] < 80 && data[i + 2] < 80) {
							source ??= toClient(x, y);
						}
						if (target && source) return { target, sourceCentre: source };
					}
				}
				if (!target || !source) return null;
				return { target, sourceCentre: source };
			});
		const points = await probe();
		expect(points).not.toBeNull();

		await page.mouse.move(points!.sourceCentre.x, points!.sourceCentre.y);
		await expect(canvas).toHaveCSS('cursor', 'pointer');

		const readPixel = (x: number, y: number) =>
			page.evaluate(
				([pxClient, pyClient]) => {
					const el = document.querySelector('canvas')!;
					const rect = el.getBoundingClientRect();
					const readCanvas = document.createElement('canvas');
					readCanvas.width = el.width;
					readCanvas.height = el.height;
					const ctx = readCanvas.getContext('2d')!;
					ctx.drawImage(el, 0, 0);
					const px = Math.floor(((pxClient - rect.left) / rect.width) * el.width);
					const py = Math.floor(((pyClient - rect.top) / rect.height) * el.height);
					const data = ctx.getImageData(px, py, 1, 1).data;
					return [data[0], data[1], data[2]] as const;
				},
				[x, y]
			);
		const before = await readPixel(points!.target.x, points!.target.y);

		await page.mouse.click(points!.sourceCentre.x, points!.sourceCentre.y);
		await page.waitForTimeout(150);
		const during = await readPixel(points!.target.x, points!.target.y);
		expect(during).not.toEqual(before);
	});

	test('Space with the timeline open plays animation without arming canvas pan', async ({ page }) => {
		await page
			.getByRole('contentinfo')
			.getByRole('button', { name: 'Toggle animation timeline' })
			.click();
		const timeline = page.getByRole('region', { name: 'Animation timeline' });
		await expect(timeline).toBeVisible();

		const canvas = page.locator('canvas').first();
		await page.keyboard.down('Space');

		// Timeline receives Space for playback...
		await expect(timeline.getByRole('button', { name: 'Pause animation', exact: true })).toBeVisible();
		// ...but the canvas must not enter pan mode (which would grab the next drag).
		await expect(canvas).not.toHaveCSS('cursor', 'grab');

		await page.keyboard.up('Space');
	});
});
