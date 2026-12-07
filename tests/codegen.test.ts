import { describe, it, expect } from 'bun:test';
import { generateKotlinNanoVG } from '../src/lib/codegen/kotlinNanoVG';
import { generateVanillaMinecraft } from '../src/lib/codegen/vanillaOpenGL';
import { analyzeFidelity } from '../src/lib/codegen/fidelity';
import { createNode } from '../src/lib/utils/nodeFactory';
import type { UINode } from '../src/lib/types/schema';

describe('Codegen: Kotlin NanoVG (BlossomClient Target)', () => {
	it('generates complete Kotlin screen class with render and event handlers', () => {
		const panel = createNode('panel');
		panel.name = 'MainHUD';

		const code = generateKotlinNanoVG([panel]);

		expect(code).toContain('package net.bloom.client.ui.screens');
		expect(code).toContain('class GeneratedScreen {');
		expect(code).toContain('fun render(mouseX: Int, mouseY: Int, partialTicks: Float) {');
		expect(code).toContain('fun mouseClicked(mouseX: Int, mouseY: Int, button: Int): Boolean');
		expect(code).toContain('fun mouseDragged(mouseX: Int, mouseY: Int, button: Int): Boolean');
		expect(code).toContain('fun mouseReleased(mouseX: Int, mouseY: Int, button: Int)');
		expect(code).toContain('fun keyTyped(typedChar: Char, keyCode: Int): Boolean');
		expect(code).toContain('NanoVGUtils.');
	});

	it('emits interactive state fields and control listener for interactive controls', () => {
		const sw = createNode('switch');
		const sl = createNode('slider');
		const input = createNode('input');

		const code = generateKotlinNanoVG([sw, sl, input]);

		// State fields with Checked, Value, Text suffixes
		expect(code).toContain('Checked: Boolean = ');
		expect(code).toContain('Value: Float = ');
		expect(code).toContain('Text: String = ');

		// ControlListener interface
		expect(code).toContain('fun interface ControlListener');
		expect(code).toContain('var listener: ControlListener? = null');
		expect(code).toContain('notifyChanged(');

		// Event handling in mouseClicked
		expect(code).toContain('notifyChanged(');
	});

	it('emits gradients, borders, and shadows in NanoVG syntax', () => {
		const rect = createNode('rect');
		rect.style.fillType = 'gradient';
		rect.style.gradient = {
			type: 'linear',
			startColor: '#ff0000',
			endColor: '#0000ff',
			angle: 90,
		};
		rect.style.border = { enabled: true, width: 2, color: '#ffffff' };
		rect.style.shadow = {
			enabled: true,
			color: '#00000088',
			blur: 10,
			spread: 2,
			offsetX: 0,
			offsetY: 4,
		};

		const code = generateKotlinNanoVG([rect]);
		expect(code).toContain('NanoVGUtils.shadowRect(');
		expect(code).toContain('NanoVGUtils.gradientRectV(');
		expect(code).toContain('NanoVGUtils.roundrectStroke(');
	});
});

describe('Codegen: Vanilla OpenGL 1.8.9 Target', () => {
	it('generates Java OpenGL class with drawRect, drawGradientRect, and McFont rendering', () => {
		const panel = createNode('panel');
		panel.name = 'VanillaPanel';

		const text = createNode('text');
		text.name = 'TitleText';
		text.textProps = {
			content: 'Vanilla Minecraft',
			fontSize: 14,
			fontFamily: 'Minecraftia',
			fontWeight: 'normal',
			textColor: '#ffff00',
			textAlign: 'left',
			hasShadow: true,
		};

		const code = generateVanillaMinecraft([panel, text]);

		expect(code).toContain('public class CustomGuiScreen extends GuiScreen {');
		expect(code).toContain('public void drawScreen(int mouseX, int mouseY, float partialTicks)');
		expect(code).toContain('drawRect(');
		expect(code).toContain('drawStringWithShadow(');
	});

	it('uses runtime font metrics for centered and right-aligned text', () => {
		const text = createNode('text');
		text.textProps = { ...text.textProps!, content: 'Hello world', textAlign: 'center' };
		const centered = generateVanillaMinecraft([text]);
		expect(centered).toContain('getStringWidth("Hello world")');

		text.textProps!.textAlign = 'right';
		const right = generateVanillaMinecraft([text]);
		expect(right).toContain('getStringWidth("Hello world")');
	});

	it('emits vertical gradient quads via drawGradientRect', () => {
		const panel = createNode('panel');
		panel.style.fillType = 'gradient';
		panel.style.gradient = {
			type: 'linear',
			startColor: '#ffffff',
			endColor: '#000000',
			angle: 90,
		};

		const code = generateVanillaMinecraft([panel]);
		expect(code).toContain('drawGradientRect(');
	});
});

describe('Fidelity Analysis (fidelity.ts)', () => {
	it('reports visual fidelity issues for Vanilla OpenGL target', () => {
		const rounded = createNode('panel');
		rounded.style.radius = [12, 12, 12, 12];
		rounded.style.shadow = { enabled: true, color: '#000', blur: 10, spread: 0, offsetX: 0, offsetY: 0 };

		const issues = analyzeFidelity([rounded], 'vanilla');
		expect(issues.length).toBeGreaterThan(0);

		const lossTexts = issues[0].losses.join(' ');
		expect(lossTexts).toContain('rounded corners render as sharp rectangles');
		expect(lossTexts).toContain('drop shadows are not emitted');
	});

	it('reports losses inside a fully faded container', () => {
		const child = createNode('panel');
		child.style.radius = [8, 8, 8, 8];
		const parent = createNode('panel');
		parent.style.opacity = 0;
		parent.children.push(child);

		const issues = analyzeFidelity([parent], 'vanilla');
		expect(issues.some((issue) => issue.nodeId === child.id)).toBe(true);
	});

	it('reports fewer fidelity issues for Kotlin NanoVG target', () => {
		const rounded = createNode('panel');
		rounded.style.radius = [8, 8, 8, 8];

		// NanoVG supports uniform rounded corners and shadows natively without loss
		const issues = analyzeFidelity([rounded], 'kotlin');
		expect(issues.length).toBe(0);
	});

	it('warns about rotation in Kotlin codegen', () => {
		const rotated = createNode('panel');
		rotated.transform.rotation = 45;

		const issues = analyzeFidelity([rotated], 'kotlin');
		expect(issues.some((i) => i.losses.includes('rotation is not emitted'))).toBe(true);
	});

	it('emits on-click animation triggers in Kotlin and flags them for Vanilla', () => {
		const button = createNode('rect');
		button.name = 'TriggerBtn';
		button.transform = { x: 10, y: 20, width: 100, height: 40, rotation: 0 };
		const card = createNode('panel');
		card.animation = {
			enabled: true,
			preset: 'scale',
			trigger: 'click',
			triggerTargetId: button.id,
			duration: 600,
			delay: 0,
			easing: 'linear',
			direction: 'up',
			distance: 24,
			scale: 1.2,
		};

		const kotlin = generateKotlinNanoVG([button, card]);
		expect(kotlin).toContain('anim1ClickStart');
		// Preset animations use clickAnimationProgress; keyframed ones use
		// clickAnimationElapsed. This card has no tracks, so Progress.
		expect(kotlin).toContain('clickAnimationProgress(this.anim1ClickStart');
		expect(kotlin).toContain('mouseX >= 10 && mouseX <= 110 && mouseY >= 20 && mouseY <= 60');
		expect(kotlin).toContain('this.anim1ClickStart = System.currentTimeMillis()');
		expect(kotlin).toContain('this.anim1ClickStart = -1L');
		// Until fired, the node must rest at identity instead of being parked
		// at the animation's first keyframe, so the transform/alpha block is
		// guarded by the click-start timestamp.
		expect(kotlin).toContain('val anim1Active = this.anim1ClickStart >= 0L');
		expect(kotlin).toContain('if (anim1Active) {');

		const vanillaIssues = analyzeFidelity([card], 'vanilla');
		expect(
			vanillaIssues.some((i) =>
				i.losses.includes('on-click triggers are not emitted in Vanilla OpenGL')
			)
		).toBe(true);

		const kotlinIssues = analyzeFidelity([card], 'kotlin');
		expect(
			kotlinIssues.some((i) => i.losses.some((loss) => loss.includes('on-click')))
		).toBe(false);
	});

	it('warns about reveal masks and feather in codegen fidelity', () => {
		const masked = createNode('panel');
		masked.style.mask = { enabled: true, shape: 'rect', inset: 10, feather: 8 };

		const kotlin = generateKotlinNanoVG([masked]);
		expect(kotlin).toContain('feather 8px');

		const vanilla = generateVanillaMinecraft([masked]);
		expect(vanilla).toContain('feather 8px');

		const kotlinIssues = analyzeFidelity([masked], 'kotlin');
		expect(kotlinIssues.some((i) => i.losses.includes('reveal mask is preview-only'))).toBe(true);
		expect(kotlinIssues.some((i) => i.losses.includes('mask feather is preview-only'))).toBe(true);

		const vanillaIssues = analyzeFidelity([masked], 'vanilla');
		expect(vanillaIssues.some((i) => i.losses.includes('mask feather is preview-only'))).toBe(true);
	});

	it('warns about anchors that are not emitted', () => {
		const anchored = createNode('panel');
		anchored.anchors = { horizontal: 'center', vertical: 'middle' };

		const kotlinIssues = analyzeFidelity([anchored], 'kotlin');
		expect(
			kotlinIssues.some((i) => i.losses.includes('anchors are resolved at design time and not emitted'))
		).toBe(true);

		const vanillaIssues = analyzeFidelity([anchored], 'vanilla');
		expect(
			vanillaIssues.some((i) => i.losses.includes('anchors are resolved at design time and not emitted'))
		).toBe(true);
	});
});
