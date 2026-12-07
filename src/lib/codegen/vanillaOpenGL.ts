import type { UINode } from '../types/schema';
import {
	commentText,
	contrastHex,
	effectiveTint,
	escapeJava,
	f,
	hexToFloats,
	hexToMCColorInt,
	indent,
	int,
	num,
} from './common';
import { fitImageRect } from '../utils/imageFit';
import { layoutTabs, parseTabLabels } from '../utils/tabs';
import {
	collectControlStates,
	collectHitTargets,
	collectInteractiveControls,
	rasterPropsFor,
	type ControlState,
	type InteractiveControl,
	type StateSuffix,
} from './runtime';

function javaFieldType(state: ControlState): string {
	if (state.suffix === 'Checked') return 'boolean';
	if (state.suffix === 'Value') return 'double';
	if (state.suffix === 'Index') return 'int';
	return 'String';
}

function javaInitial(state: ControlState): string {
	const node = state.node;
	switch (state.suffix) {
		case 'Checked': {
			const checked =
				node.type === 'switch'
					? node.switchProps?.checked
					: node.type === 'checkbox'
						? node.checkboxProps?.checked
						: node.type === 'moduleRow'
							? node.moduleRowProps?.enabled
							: node.radioProps?.checked;
			return checked ? 'true' : 'false';
		}
		case 'Value': {
			const value =
				node.type === 'slider'
					? node.sliderProps?.value
					: node.type === 'scrollbar'
						? node.scrollbarProps?.value
						: node.progressBarProps?.value;
			return num(value ?? 0);
		}
		case 'Text': {
			const text =
				node.type === 'input'
					? node.inputProps?.value
					: node.type === 'searchBar'
						? node.searchBarProps?.value
						: node.dropdownProps?.value;
			return `"${escapeJava(text ?? '')}"`;
		}
		case 'Key':
			return `"${escapeJava(node.keybindProps?.keyLabel ?? '')}"`;
		case 'Index':
			return String(
				Math.min(
					Math.max(0, parseTabLabels(node.tabsProps?.items ?? '').length - 1),
					Math.max(0, Math.round(node.tabsProps?.activeIndex ?? 0))
				)
			);
	}
}

function hitCondition(
	control: { node: UINode; clip: { x: number; y: number; width: number; height: number } | null },
	mouseX: string,
	mouseY: string
): string {
	const { x, y, width, height } = control.node.transform;
	const parts = [
		`${mouseX} >= ${Math.round(x)}`,
		`${mouseX} <= ${Math.round(x + width)}`,
		`${mouseY} >= ${Math.round(y)}`,
		`${mouseY} <= ${Math.round(y + height)}`,
	];
	if (control.clip) {
		parts.push(
			`${mouseX} >= ${Math.round(control.clip.x)}`,
			`${mouseX} <= ${Math.round(control.clip.x + control.clip.width)}`,
			`${mouseY} >= ${Math.round(control.clip.y)}`,
			`${mouseY} <= ${Math.round(control.clip.y + control.clip.height)}`
		);
	}
	return parts.join(' && ');
}

function intExpr(expression: string): string {
	return `(int) Math.round(${expression})`;
}

/** Format a Java float literal. */
function fl(value: number): string {
	const safe = Number.isFinite(value) ? value : 0;
	return `${String(Math.round(safe * 1000) / 1000)}F`;
}

function clamp(value: number, min: number, max: number): number {
	return Math.min(max, Math.max(min, value));
}

export function generateVanillaMinecraft(nodes: UINode[]): string {
	const states = collectControlStates(nodes);
	const controls = collectInteractiveControls(nodes, states);
	const hitTargets = collectHitTargets(nodes, states);
	const stateFor = (node: UINode, suffix: StateSuffix): string | null => {
		const state = states.get(node.id);
		return state && state.suffix === suffix ? state.field : null;
	};

	const lines: string[] = [
		'package net.minecraft.client.gui;',
		'',
		'import net.minecraft.client.gui.GuiScreen;',
		'import net.minecraft.client.gui.ScaledResolution;',
		'import net.minecraft.client.renderer.GlStateManager;',
		'import net.minecraft.util.ResourceLocation;',
		'import org.lwjgl.input.Keyboard;',
		'import org.lwjgl.input.Mouse;',
		'import org.lwjgl.opengl.GL11;',
		'import java.io.IOException;',
		'import java.util.ArrayDeque;',
		'import java.util.Deque;',
		'',
		'/**',
		' * Generated with GL UI Designer for Minecraft 1.8.9. ',
		' *',
		' * Vanilla GuiScreen only offers drawRect and drawGradientRect, so rounded',
		' * corners, spread shadows and arbitrary gradient angles are approximated.',
		' * Text uses the built-in 8px Minecraft font.',
		' * Clipping uses a GL scissor stack in scaled GUI coordinates.',
		' * Image paths use the "blossom" resource namespace; change it to your mod id.',
		' * State fields are public so a module/config can read and write them; wire',
		' * ControlListener to persist changes. Clicks, drags, wheel and typing are',
		' * handled by the generated overrides.',
		' */',
		'public class CustomGuiScreen extends GuiScreen {',
		...[...states.values()].map(
			(state) => `    public ${javaFieldType(state)} ${state.field} = ${javaInitial(state)};`
		),
		'',
		'    public interface ControlListener {',
		'        void onControlChanged(String id, boolean checked, double value, String text);',
		'    }',
		'',
		'    public ControlListener controlListener;',
		'',
		'    private String focusedInputId;',
		'    private String listeningKeybindId;',
		'    private String draggingControlId;',
		'',
		'    private void notifyChanged(String id, boolean checked, double value, String text) {',
		'        if (this.controlListener != null) this.controlListener.onControlChanged(id, checked, value, text);',
		'    }',
		'',
		'    private final Deque<int[]> clipStack = new ArrayDeque<>();',
		'',
		'    private void pushClip(int x, int y, int width, int height) {',
		'        ScaledResolution resolution = new ScaledResolution(this.mc);',
		'        int scale = resolution.getScaleFactor();',
		'        int sx = x * scale;',
		'        int sy = this.mc.displayHeight - (y + height) * scale;',
		'        int sw = Math.max(0, width * scale);',
		'        int sh = Math.max(0, height * scale);',
		'        if (!this.clipStack.isEmpty()) {',
		'            int[] parent = this.clipStack.peek();',
		'            int right = Math.min(sx + sw, parent[0] + parent[2]);',
		'            int top = Math.min(sy + sh, parent[1] + parent[3]);',
		'            sx = Math.max(sx, parent[0]);',
		'            sy = Math.max(sy, parent[1]);',
		'            sw = Math.max(0, right - sx);',
		'            sh = Math.max(0, top - sy);',
		'        }',
		'        this.clipStack.push(new int[]{sx, sy, sw, sh});',
		'        GL11.glEnable(GL11.GL_SCISSOR_TEST);',
		'        GL11.glScissor(sx, sy, sw, sh);',
		'    }',
		'',
		'    private void popClip() {',
		'        if (!this.clipStack.isEmpty()) this.clipStack.pop();',
		'        if (this.clipStack.isEmpty()) {',
		'            GL11.glDisable(GL11.GL_SCISSOR_TEST);',
		'        } else {',
		'            int[] parent = this.clipStack.peek();',
		'            GL11.glScissor(parent[0], parent[1], parent[2], parent[3]);',
		'        }',
		'    }',
		'',
		'    private void beginShape(int color) {',
		'        float a = (float) (color >> 24 & 255) / 255.0F;',
		'        float r = (float) (color >> 16 & 255) / 255.0F;',
		'        float g = (float) (color >> 8 & 255) / 255.0F;',
		'        float b = (float) (color & 255) / 255.0F;',
		'        GlStateManager.enableBlend();',
		'        GlStateManager.disableTexture2D();',
		'        GlStateManager.tryBlendFuncSeparate(770, 771, 1, 0);',
		'        GlStateManager.color(r, g, b, a);',
		'    }',
		'',
		'    private void endShape() {',
		'        GlStateManager.color(1.0F, 1.0F, 1.0F, 1.0F);',
		'        GlStateManager.enableTexture2D();',
		'        GlStateManager.disableBlend();',
		'    }',
		'',
		'    private void drawShapeCircle(float cx, float cy, float radius, int color) {',
		'        this.beginShape(color);',
		'        GL11.glBegin(GL11.GL_TRIANGLE_FAN);',
		'        GL11.glVertex2f(cx, cy);',
		'        for (int i = 0; i <= 48; i++) {',
		'            double angle = i * Math.PI * 2.0 / 48.0;',
		'            GL11.glVertex2f(cx + (float) Math.cos(angle) * radius, cy + (float) Math.sin(angle) * radius);',
		'        }',
		'        GL11.glEnd();',
		'        this.endShape();',
		'    }',
		'',
		'    private void drawShapeCircleStroke(float cx, float cy, float radius, float width, int color) {',
		'        this.beginShape(color);',
		'        GL11.glLineWidth(width);',
		'        GL11.glBegin(GL11.GL_LINE_LOOP);',
		'        for (int i = 0; i < 48; i++) {',
		'            double angle = i * Math.PI * 2.0 / 48.0;',
		'            GL11.glVertex2f(cx + (float) Math.cos(angle) * radius, cy + (float) Math.sin(angle) * radius);',
		'        }',
		'        GL11.glEnd();',
		'        this.endShape();',
		'    }',
		'',
		'    private void drawShapeLine(float x0, float y0, float x1, float y1, float width, int color) {',
		'        this.beginShape(color);',
		'        GL11.glLineWidth(width);',
		'        GL11.glBegin(GL11.GL_LINES);',
		'        GL11.glVertex2f(x0, y0);',
		'        GL11.glVertex2f(x1, y1);',
		'        GL11.glEnd();',
		'        this.endShape();',
		'    }',
		'',
		'    private void drawShapeTriangle(float x1, float y1, float x2, float y2, float x3, float y3, int color) {',
		'        this.beginShape(color);',
		'        GL11.glBegin(GL11.GL_TRIANGLES);',
		'        GL11.glVertex2f(x1, y1);',
		'        GL11.glVertex2f(x2, y2);',
		'        GL11.glVertex2f(x3, y3);',
		'        GL11.glEnd();',
		'        this.endShape();',
		'    }',
		'',
		'    @Override',
		'    public void drawScreen(int mouseX, int mouseY, float partialTicks) {',
		'        super.drawScreen(mouseX, mouseY, partialTicks);',
		'',
	];

	function renderNode(node: UINode, level: number, inheritedOpacity: number) {
		if (!node.visible) return;

		const alpha = clamp(inheritedOpacity * (node.style.opacity ?? 1), 0, 1);
		if (alpha <= 0.001) return;

		const p = indent(level);
		const { x, y, width, height } = node.transform;
		const { style, textProps } = node;
		const c = (hex: string) => hexToMCColorInt(hex, alpha);
		const drawsOwnBase =
			node.type === 'switch' ||
			node.type === 'checkbox' ||
			node.type === 'radio' ||
			node.type === 'circle' ||
			node.type === 'line' ||
			node.type === 'triangle' ||
			node.type === 'rangeProgress' ||
			node.type === 'glass' ||
			node.type === 'concaveCorner';

		lines.push(`${p}// ${commentText(node.name)}`);

		// Background
		if (!drawsOwnBase && style.fillType === 'solid') {
			lines.push(
				`${p}drawRect(${int(x)}, ${int(y)}, ${int(x + width)}, ${int(y + height)}, ${c(style.fillColor)});`
			);
		} else if (!drawsOwnBase && style.fillType === 'gradient' && style.gradient) {
			const degrees = (((style.gradient.angle ?? 90) % 360) + 360) % 360;
			const reversed = degrees === 270;
			const topColor = reversed ? style.gradient.endColor : style.gradient.startColor;
			const bottomColor = reversed ? style.gradient.startColor : style.gradient.endColor;
			lines.push(
				`${p}drawGradientRect(${int(x)}, ${int(y)}, ${int(x + width)}, ${int(y + height)}, ${c(topColor)}, ${c(bottomColor)}); // vertical only`
			);
		}

		const raster = rasterPropsFor(node);
		if (raster) {
			const props = raster;
			const assetPath = props.assetPath
				.replace(/^\/+/, '')
				.replace(/[\\"\r\n\t]/g, '')
				.trim();
			if (!assetPath) {
				lines.push(`${p}// Image skipped: set a resource path in the inspector.`);
			} else {
				const naturalWidth = Math.max(1, props.naturalWidth);
				const naturalHeight = Math.max(1, props.naturalHeight);
				const rect = fitImageRect(
					{ x, y, width, height },
					naturalWidth,
					naturalHeight,
					props.fit
				);
				const needsClip = props.fit === 'cover' || style.radius.some((value) => value > 0);
				const tint = hexToFloats(effectiveTint(props.tint), alpha);
				if (node.type === 'svg') {
					lines.push(
						`${p}// SVG is referenced as the PNG ${assetPath}; export it from the inspector.`
					);
				}
				if (needsClip) {
					lines.push(`${p}this.pushClip(${int(x)}, ${int(y)}, ${int(width)}, ${int(height)});`);
				}
				lines.push(
					`${p}this.mc.getTextureManager().bindTexture(new ResourceLocation("blossom", "${escapeJava(assetPath)}"));`
				);
				lines.push(`${p}GlStateManager.enableBlend();`);
				lines.push(
					`${p}GlStateManager.color(${tint.r}f, ${tint.g}f, ${tint.b}f, ${tint.a}f);`
				);
				lines.push(
					`${p}drawScaledCustomSizeModalRect(${int(rect.x)}, ${int(rect.y)}, 0, 0, ${int(naturalWidth)}, ${int(naturalHeight)}, ${int(rect.width)}, ${int(rect.height)}, ${f(naturalWidth)}, ${f(naturalHeight)});`
				);
				lines.push(`${p}GlStateManager.color(1.0f, 1.0f, 1.0f, 1.0f);`);
				if (needsClip) lines.push(`${p}this.popClip();`);
			}
		}

		// Rectangular border approximation
		if (
			!drawsOwnBase &&
			style.border?.enabled &&
			style.border.width > 0
		) {
			const bw = Math.max(1, Math.round(style.border.width));
			const color = c(style.border.color);
			lines.push(`${p}// border (corners are not rounded in vanilla)`);
			lines.push(`${p}drawRect(${int(x)}, ${int(y)}, ${int(x + width)}, ${int(y + bw)}, ${color});`);
			lines.push(
				`${p}drawRect(${int(x)}, ${int(y + height - bw)}, ${int(x + width)}, ${int(y + height)}, ${color});`
			);
			lines.push(`${p}drawRect(${int(x)}, ${int(y)}, ${int(x + bw)}, ${int(y + height)}, ${color});`);
			lines.push(
				`${p}drawRect(${int(x + width - bw)}, ${int(y)}, ${int(x + width)}, ${int(y + height)}, ${color});`
			);
		}

		if (node.type === 'switch' && node.switchProps) {
			const { checked, accentColor } = node.switchProps;
			const trackW = Math.max(2, width);
			const trackH = Math.max(2, height);
			const knobSize = Math.min(Math.max(2, trackH - 6), Math.max(2, trackW - 4));
			const pad = Math.min(3, Math.max(1, (trackH - knobSize) / 2));
			const checkedField = stateFor(node, 'Checked');
			const checkedExpr = checkedField ?? (checked ? 'true' : 'false');
			const knobXExpr = checkedField
				? `(${checkedExpr} ? ${int(x + trackW - knobSize - pad)} : ${int(x + pad)})`
				: int(checked ? x + trackW - knobSize - pad : x + pad);
			const knobY = y + (trackH - knobSize) / 2;
			const knobColorExpr = checkedField
				? `(${checkedExpr} ? ${c(contrastHex(accentColor))} : ${c('#fafafa')})`
				: c(checked ? contrastHex(accentColor) : '#fafafa');
			const trackColorExpr = checkedField
				? `(${checkedExpr} ? ${c(accentColor)} : ${c(style.fillColor)})`
				: c(checked ? accentColor : style.fillColor);
			lines.push(
				`${p}drawRect(${int(x)}, ${int(y)}, ${int(x + trackW)}, ${int(y + trackH)}, ${trackColorExpr});`
			);
			if (style.border?.enabled && style.border.width > 0) {
				const color = c(style.border.color);
				lines.push(
					`${p}drawRect(${int(x)}, ${int(y)}, ${int(x + trackW)}, ${int(y + 1)}, ${color});`
				);
				lines.push(
					`${p}drawRect(${int(x)}, ${int(y + trackH - 1)}, ${int(x + trackW)}, ${int(y + trackH)}, ${color});`
				);
				lines.push(
					`${p}drawRect(${int(x)}, ${int(y)}, ${int(x + 1)}, ${int(y + trackH)}, ${color});`
				);
				lines.push(
					`${p}drawRect(${int(x + trackW - 1)}, ${int(y)}, ${int(x + trackW)}, ${int(y + trackH)}, ${color});`
				);
			}
			lines.push(
				`${p}drawRect(${knobXExpr}, ${int(knobY)}, ${knobXExpr} + ${int(knobSize)}, ${int(knobY + knobSize)}, ${knobColorExpr});`
			);
		} else if (node.type === 'slider' && node.sliderProps) {
			const { min, max, value, accentColor } = node.sliderProps;
			const valueField = stateFor(node, 'Value');
			const valueExpr = valueField ?? num(value);
			const lo = Math.min(min, max);
			const hi = Math.max(min, max);
			const range = hi - lo || 1;
			const progressExpr = `Math.max(0.0, Math.min(1.0, (${valueExpr} - ${num(lo)}) / ${num(range)}))`;
			const knobRadius = Math.max(1, Math.min(height / 2 + 1, width / 2));
			const travel = Math.max(0, width - knobRadius * 2);
			const knobXExpr = `(${num(x + knobRadius)} + (${progressExpr}) * ${num(travel)})`;
			const knobY = y + height / 2;
			const fillWidthExpr = `Math.min(${num(width)}, Math.max(0.0, (${knobXExpr}) - ${num(x)}))`;
			lines.push(`${p}if (${fillWidthExpr} > 0.0) {`);
			lines.push(
				`${p}    drawRect(${int(x)}, ${int(y)}, ${intExpr(`${num(x)} + (${fillWidthExpr})`)}, ${int(y + height)}, ${c(accentColor)});`
			);
			lines.push(`${p}}`);
			lines.push(
				`${p}drawRect(${intExpr(`${knobXExpr} - ${num(knobRadius)}`)}, ${int(knobY - knobRadius)}, ${intExpr(`${knobXExpr} + ${num(knobRadius)}`)}, ${int(knobY + knobRadius)}, ${c(contrastHex(accentColor))});`
			);
			lines.push(
				`${p}drawRect(${intExpr(`${knobXExpr} - ${num(knobRadius)} + 1.0`)}, ${int(knobY - knobRadius + 1)}, ${intExpr(`${knobXExpr} + ${num(knobRadius)} - 1.0`)}, ${int(knobY + knobRadius - 1)}, ${c(accentColor)});`
			);
		} else if (node.type === 'progressBar' && node.progressBarProps) {
			const { value, barColor } = node.progressBarProps;
			const valueField = stateFor(node, 'Value');
			const valueExpr = valueField ?? num(value);
			const fillWidthExpr = `${num(width)} * Math.max(0.0, Math.min(1.0, (${valueExpr}) / 100.0))`;
			lines.push(`${p}if (${fillWidthExpr} > 0.0) {`);
			lines.push(
				`${p}    drawRect(${int(x)}, ${int(y)}, ${intExpr(`${num(x)} + (${fillWidthExpr})`)}, ${int(y + height)}, ${c(barColor)});`
			);
			lines.push(`${p}}`);
		} else if (node.type === 'badge' && node.badgeProps) {
			const { label, textColor } = node.badgeProps;
			if (label) {
				lines.push(
					`${p}this.drawCenteredString(this.mc.fontRendererObj, "${escapeJava(label)}", ${int(x + width / 2)}, ${int(y + (height - 8) / 2)}, ${c(textColor)});`
				);
			}
		} else if (node.type === 'checkbox' && node.checkboxProps) {
			const { label, checked, accentColor, textColor } = node.checkboxProps;
			const boxSize = Math.max(0, Math.min(height, 16, width));
			const boxY = y + (height - boxSize) / 2;
			const checkedField = stateFor(node, 'Checked');
			const checkedExpr = checkedField ?? (checked ? 'true' : 'false');
			const emitChecked = () => {
				const check = c(contrastHex(accentColor));
				lines.push(
					`${p}drawRect(${int(x)}, ${int(boxY)}, ${int(x + boxSize)}, ${int(boxY + boxSize)}, ${c(accentColor)});`
				);
				// Stepped check mark built from three rects.
				lines.push(
					`${p}drawRect(${int(x + boxSize * 0.22)}, ${int(boxY + boxSize * 0.5)}, ${int(x + boxSize * 0.38)}, ${int(boxY + boxSize * 0.66)}, ${check});`
				);
				lines.push(
					`${p}drawRect(${int(x + boxSize * 0.36)}, ${int(boxY + boxSize * 0.62)}, ${int(x + boxSize * 0.54)}, ${int(boxY + boxSize * 0.78)}, ${check});`
				);
				lines.push(
					`${p}drawRect(${int(x + boxSize * 0.5)}, ${int(boxY + boxSize * 0.28)}, ${int(x + boxSize * 0.8)}, ${int(boxY + boxSize * 0.56)}, ${check});`
				);
			};
			const emitUnchecked = () => {
				const border = c(style.border?.color ?? '#535353');
				if (style.fillType === 'solid') {
					lines.push(
						`${p}drawRect(${int(x)}, ${int(boxY)}, ${int(x + boxSize)}, ${int(boxY + boxSize)}, ${c(style.fillColor)});`
					);
				}
				const bw = Math.max(1, Math.round(style.border?.width ?? 1.5));
				lines.push(`${p}drawRect(${int(x)}, ${int(boxY)}, ${int(x + boxSize)}, ${int(boxY + bw)}, ${border});`);
				lines.push(
					`${p}drawRect(${int(x)}, ${int(boxY + boxSize - bw)}, ${int(x + boxSize)}, ${int(boxY + boxSize)}, ${border});`
				);
				lines.push(`${p}drawRect(${int(x)}, ${int(boxY)}, ${int(x + bw)}, ${int(boxY + boxSize)}, ${border});`);
				lines.push(
					`${p}drawRect(${int(x + boxSize - bw)}, ${int(boxY)}, ${int(x + boxSize)}, ${int(boxY + boxSize)}, ${border});`
				);
			};
			if (checkedField) {
				lines.push(`${p}if (${checkedExpr}) {`);
				emitChecked();
				lines.push(`${p}} else {`);
				emitUnchecked();
				lines.push(`${p}}`);
			} else if (checked) {
				emitChecked();
			} else {
				emitUnchecked();
			}
			if (label) {
				lines.push(
					`${p}this.mc.fontRendererObj.drawString("${escapeJava(label)}", ${int(x + boxSize + 8)}, ${int(y + (height - 8) / 2)}, ${c(textColor)});`
				);
			}
		} else if (node.type === 'radio' && node.radioProps) {
			const { label, checked, accentColor, textColor } = node.radioProps;
			const size = Math.max(0, Math.min(height, 16, width));
			const boxY = y + (height - size) / 2;
			const checkedField = stateFor(node, 'Checked');
			const checkedExpr = checkedField ?? (checked ? 'true' : 'false');
			const emitChecked = () => {
				lines.push(
					`${p}drawRect(${int(x)}, ${int(boxY)}, ${int(x + size)}, ${int(boxY + size)}, ${c(accentColor)});`
				);
				lines.push(
					`${p}drawRect(${int(x + size * 0.3)}, ${int(boxY + size * 0.3)}, ${int(x + size * 0.7)}, ${int(boxY + size * 0.7)}, ${c(contrastHex(accentColor))});`
				);
			};
			const emitUnchecked = () => {
				const border = c(style.border?.color ?? '#535353');
				lines.push(`${p}// radio outline`);
				lines.push(`${p}drawRect(${int(x)}, ${int(boxY)}, ${int(x + size)}, ${int(boxY + 1)}, ${border});`);
				lines.push(
					`${p}drawRect(${int(x)}, ${int(boxY + size - 1)}, ${int(x + size)}, ${int(boxY + size)}, ${border});`
				);
				lines.push(`${p}drawRect(${int(x)}, ${int(boxY)}, ${int(x + 1)}, ${int(boxY + size)}, ${border});`);
				lines.push(
					`${p}drawRect(${int(x + size - 1)}, ${int(boxY)}, ${int(x + size)}, ${int(boxY + size)}, ${border});`
				);
			};
			if (checkedField) {
				lines.push(`${p}if (${checkedExpr}) {`);
				emitChecked();
				lines.push(`${p}} else {`);
				emitUnchecked();
				lines.push(`${p}}`);
			} else if (checked) {
				emitChecked();
			} else {
				emitUnchecked();
			}
			if (label) {
				lines.push(
					`${p}this.mc.fontRendererObj.drawString("${escapeJava(label)}", ${int(x + size + 8)}, ${int(y + (height - 8) / 2)}, ${c(textColor)});`
				);
			}
		} else if (node.type === 'input' && node.inputProps) {
			const { value, placeholder, textColor, placeholderColor } = node.inputProps;
			const textField = stateFor(node, 'Text');
			if (textField) {
				const textExpr = `(${textField}.isEmpty() ? "${escapeJava(placeholder)}" : ${textField})`;
				const colorExpr = `(${textField}.isEmpty() ? ${c(placeholderColor)} : ${c(textColor)})`;
				lines.push(
					`${p}this.mc.fontRendererObj.drawString(${textExpr}, ${int(x + 10)}, ${int(y + (height - 8) / 2)}, ${colorExpr});`
				);
			} else if (value || placeholder) {
				const text = value || placeholder;
				lines.push(
					`${p}this.mc.fontRendererObj.drawString("${escapeJava(text)}", ${int(x + 10)}, ${int(y + (height - 8) / 2)}, ${c(value ? textColor : placeholderColor)});`
				);
			}
		} else if (node.type === 'dropdown' && node.dropdownProps) {
			const { value, placeholder, textColor, placeholderColor, chevronColor } =
				node.dropdownProps;
			const textField = stateFor(node, 'Text');
			if (textField) {
				const textExpr = `(${textField}.isEmpty() ? "${escapeJava(placeholder)}" : ${textField})`;
				const colorExpr = `(${textField}.isEmpty() ? ${c(placeholderColor)} : ${c(textColor)})`;
				lines.push(
					`${p}this.mc.fontRendererObj.drawString(${textExpr}, ${int(x + 10)}, ${int(y + (height - 8) / 2)}, ${colorExpr});`
				);
			} else if (value || placeholder) {
				const text = value || placeholder;
				lines.push(
					`${p}this.mc.fontRendererObj.drawString("${escapeJava(text)}", ${int(x + 10)}, ${int(y + (height - 8) / 2)}, ${c(value ? textColor : placeholderColor)});`
				);
			}
			lines.push(
				`${p}this.mc.fontRendererObj.drawString("v", ${int(x + width - 12)}, ${int(y + (height - 8) / 2)}, ${c(chevronColor)});`
			);
		} else if (node.type === 'keybind' && node.keybindProps) {
			const { label, keyLabel, labelColor, keyColor, keyTextColor, showLabel } =
				node.keybindProps;
			const keyField = stateFor(node, 'Key');
			const keyExpr = keyField ?? `"${escapeJava(keyLabel)}"`;
			const capHeight = clamp(height, 12, 18);
			const capY = y + (height - capHeight) / 2;
			const capWidthExpr = `Math.min(${num(Math.max(1, width))}, Math.max(18.0, ${keyExpr}.length() * 6.0 + 10.0))`;
			const capXExpr = showLabel
				? `${num(x + width)} - (${capWidthExpr})`
				: `${num(x)} + (${num(width)} - (${capWidthExpr})) / 2.0`;
			const keyTextExpr = `(${keyExpr}.isEmpty() ? "?" : ${keyExpr})`;
			const keyWidthExpr = `(${keyExpr}.replaceAll("§[0-9a-fk-or]", "").length() * 6.0)`;
			if (showLabel && label) {
				lines.push(
					`${p}this.mc.fontRendererObj.drawString("${escapeJava(label)}", ${int(x)}, ${int(y + (height - 8) / 2)}, ${c(labelColor)});`
				);
			}
			lines.push(
				`${p}drawRect(${intExpr(capXExpr)}, ${int(capY)}, ${intExpr(`${capXExpr} + (${capWidthExpr})`)}, ${int(capY + capHeight)}, ${c(keyColor)});`
			);
			lines.push(
				`${p}this.mc.fontRendererObj.drawString(${keyTextExpr}, ${intExpr(`${capXExpr} + ((${capWidthExpr}) - ${keyWidthExpr}) / 2.0`)}, ${int(capY + (capHeight - 8) / 2)}, ${c(keyTextColor)});`
			);
		} else if (node.type === 'scrollbar' && node.scrollbarProps) {
			const { orientation, value, thumbRatio, thumbColor } = node.scrollbarProps;
			const vertical = orientation !== 'horizontal';
			const trackLength = vertical ? height : width;
			const thickness = vertical ? width : height;
			const ratio = clamp(thumbRatio, 0.05, 1);
			const thumbLength = Math.min(
				trackLength,
				Math.max(Math.min(thickness, 12), trackLength * ratio)
			);
			const valueField = stateFor(node, 'Value');
			const valueExpr = valueField ?? num(value);
			const offsetExpr = `(Math.max(0.0, ${num(trackLength)} - ${num(thumbLength)}) * Math.max(0.0, Math.min(100.0, (${valueExpr}))) / 100.0)`;
			if (vertical) {
				lines.push(
					`${p}drawRect(${int(x)}, ${intExpr(`${num(y)} + (${offsetExpr})`)}, ${int(x + thickness)}, ${intExpr(`${num(y)} + (${offsetExpr}) + ${num(thumbLength)}`)}, ${c(thumbColor)});`
				);
			} else {
				lines.push(
					`${p}drawRect(${intExpr(`${num(x)} + (${offsetExpr})`)}, ${int(y)}, ${intExpr(`${num(x)} + (${offsetExpr}) + ${num(thumbLength)}`)}, ${int(y + thickness)}, ${c(thumbColor)});`
				);
			}
		} else if (node.type === 'tabs' && node.tabsProps) {
			const labels = parseTabLabels(node.tabsProps.items);
			const layout = layoutTabs(width, height, labels);
			if (layout) {
				const indexField = stateFor(node, 'Index');
				const active = clamp(node.tabsProps.activeIndex, 0, Math.max(0, labels.length - 1));
				const activeExpr = indexField ?? String(active);
				const textY = y + (height - 8) / 2;

				labels.forEach((label, index) => {
					const item = layout.items[index];
					const itemX = x + item.x;
					const itemY = y + layout.padding;
					const centerX = itemX + item.width / 2;
					lines.push(`${p}if (${activeExpr} == ${index}) {`);
					lines.push(
						`${p}    drawRect(${int(itemX)}, ${int(itemY)}, ${int(itemX + item.width)}, ${int(itemY + layout.itemHeight)}, ${c(node.tabsProps?.activeFillColor ?? '#2c2c2c')});`
					);
					lines.push(
						`${p}    this.drawCenteredString(this.mc.fontRendererObj, "${escapeJava(label)}", ${int(centerX)}, ${int(textY)}, ${c(node.tabsProps?.activeTextColor ?? '#fafafa')});`
					);
					lines.push(`${p}} else {`);
					lines.push(
						`${p}    this.drawCenteredString(this.mc.fontRendererObj, "${escapeJava(label)}", ${int(centerX)}, ${int(textY)}, ${c(node.tabsProps?.textColor ?? '#a2a2a2')});`
					);
					lines.push(`${p}}`);
				});
			}
		} else if (node.type === 'searchBar' && node.searchBarProps) {
			const { value, placeholder, textColor, placeholderColor, iconColor, showIcon } =
				node.searchBarProps;
			const textField = stateFor(node, 'Text');
			const left = x + (showIcon ? 26 : 12);
			const textY = y + (height - 8) / 2;

			if (showIcon) {
				const iconSize = Math.round(Math.min(8, Math.max(4, height * 0.34)));
				const iconX = x + 10;
				const iconY = y + (height - iconSize) / 2;
				const color = c(iconColor);
				lines.push(`${p}drawRect(${int(iconX)}, ${int(iconY)}, ${int(iconX + iconSize - 2)}, ${int(iconY + 1)}, ${color});`);
				lines.push(`${p}drawRect(${int(iconX)}, ${int(iconY + iconSize - 3)}, ${int(iconX + iconSize - 2)}, ${int(iconY + iconSize - 2)}, ${color});`);
				lines.push(`${p}drawRect(${int(iconX)}, ${int(iconY)}, ${int(iconX + 1)}, ${int(iconY + iconSize - 2)}, ${color});`);
				lines.push(`${p}drawRect(${int(iconX + iconSize - 3)}, ${int(iconY)}, ${int(iconX + iconSize - 2)}, ${int(iconY + iconSize - 2)}, ${color});`);
				lines.push(`${p}drawRect(${int(iconX + iconSize - 2)}, ${int(iconY + iconSize - 2)}, ${int(iconX + iconSize)}, ${int(iconY + iconSize)}, ${color});`);
			}

			if (textField) {
				const textExpr = `(${textField}.isEmpty() ? "${escapeJava(placeholder)}" : ${textField})`;
				const colorExpr = `(${textField}.isEmpty() ? ${c(placeholderColor)} : ${c(textColor)})`;
				lines.push(
					`${p}this.mc.fontRendererObj.drawString(${textExpr}, ${int(left)}, ${int(textY)}, ${colorExpr});`
				);
			} else if (value || placeholder) {
				const text = value || placeholder;
				lines.push(
					`${p}this.mc.fontRendererObj.drawString("${escapeJava(text)}", ${int(left)}, ${int(textY)}, ${c(value ? textColor : placeholderColor)});`
				);
			}
		} else if (node.type === 'moduleRow' && node.moduleRowProps) {
			const { label, enabled, expanded, textColor, accentColor, chevronColor, showChevron } =
				node.moduleRowProps;
			const checkedField = stateFor(node, 'Checked');
			const checkedExpr = checkedField ?? (enabled ? 'true' : 'false');
			const labelColorExpr = checkedField
				? `(${checkedExpr} ? ${c(accentColor)} : ${c(textColor)})`
				: c(enabled ? accentColor : textColor);
			if (label) {
				lines.push(
					`${p}this.mc.fontRendererObj.drawString("${escapeJava(label)}", ${int(x + 10)}, ${int(y + (height - 8) / 2)}, ${labelColorExpr});`
				);
			}
			if (showChevron && width > 24) {
				lines.push(
					`${p}this.mc.fontRendererObj.drawString("${expanded ? 'v' : '>'}", ${int(x + width - 14)}, ${int(y + (height - 8) / 2)}, ${c(chevronColor)});`
				);
			}
		} else if (node.type === 'colorSwatch' && node.colorSwatchProps) {
			const { label, color, valueText, textColor, valueColor, showValue } =
				node.colorSwatchProps;
			const swatchHeight = Math.max(10, height - 8);
			const swatchWidth = Math.min(30, swatchHeight * 1.35);
			const swatchX = x + width - swatchWidth - 6;
			const swatchY = y + (height - swatchHeight) / 2;
			if (label) {
				lines.push(
					`${p}this.mc.fontRendererObj.drawString("${escapeJava(label)}", ${int(x + 10)}, ${int(y + (height - 8) / 2)}, ${c(textColor)});`
				);
			}
			if (showValue) {
				const value = valueText || color.toUpperCase();
				lines.push(
					`${p}this.mc.fontRendererObj.drawString("${escapeJava(value)}", ${intExpr(`${num(swatchX - 6)} - this.mc.fontRendererObj.getStringWidth("${escapeJava(value)}")`)}, ${int(y + (height - 8) / 2)}, ${c(valueColor)});`
				);
			}
			lines.push(
				`${p}drawRect(${int(swatchX)}, ${int(swatchY)}, ${int(swatchX + swatchWidth)}, ${int(swatchY + swatchHeight)}, ${c(color)});`
			);
			lines.push(
				`${p}drawRect(${int(swatchX)}, ${int(swatchY)}, ${int(swatchX + swatchWidth)}, ${int(swatchY + 1)}, ${c('#ffffff29')});`
			);
			lines.push(
				`${p}drawRect(${int(swatchX)}, ${int(swatchY + swatchHeight - 1)}, ${int(swatchX + swatchWidth)}, ${int(swatchY + swatchHeight)}, ${c('#ffffff29')});`
			);
		} else if (node.type === 'circle') {
			const radius = Math.min(width, height) / 2;
			if (radius > 0) {
				const cx = x + width / 2;
				const cy = y + height / 2;
				if (style.fillType === 'gradient' && style.gradient) {
					lines.push(`${p}// Circle gradient is flattened to its start colour.`);
					lines.push(
						`${p}this.drawShapeCircle(${fl(cx)}, ${fl(cy)}, ${fl(radius)}, ${c(style.gradient.startColor)});`
					);
				} else if (style.fillType === 'solid') {
					lines.push(
						`${p}this.drawShapeCircle(${fl(cx)}, ${fl(cy)}, ${fl(radius)}, ${c(style.fillColor)});`
					);
				}
				if (style.border?.enabled && style.border.width > 0) {
					lines.push(
						`${p}this.drawShapeCircleStroke(${fl(cx)}, ${fl(cy)}, ${fl(radius)}, ${fl(style.border.width)}, ${c(style.border.color)});`
					);
				}
			}
		} else if (node.type === 'line' && node.lineProps) {
			const line = node.lineProps;
			const x0 = x + (width * line.startX) / 100;
			const y0 = y + (height * line.startY) / 100;
			const x1 = x + (width * line.endX) / 100;
			const y1 = y + (height * line.endY) / 100;
			lines.push(
				`${p}this.drawShapeLine(${fl(x0)}, ${fl(y0)}, ${fl(x1)}, ${fl(y1)}, ${fl(Math.max(0.1, line.thickness))}, ${c(line.color)});`
			);
		} else if (node.type === 'triangle' && node.triangleProps) {
			const t = node.triangleProps;
			const ax = x + (width * t.ax) / 100;
			const ay = y + (height * t.ay) / 100;
			const bx = x + (width * t.bx) / 100;
			const by = y + (height * t.by) / 100;
			const cx = x + (width * t.cx) / 100;
			const cy = y + (height * t.cy) / 100;
			if (style.fillType !== 'none') {
				if (style.fillType === 'gradient') {
					lines.push(`${p}// Triangle gradient is flattened to its start colour.`);
				}
				const fill =
					style.fillType === 'gradient'
						? (style.gradient?.startColor ?? style.fillColor)
						: style.fillColor;
				lines.push(
					`${p}this.drawShapeTriangle(${fl(ax)}, ${fl(ay)}, ${fl(bx)}, ${fl(by)}, ${fl(cx)}, ${fl(cy)}, ${c(fill)});`
				);
			}
			if (style.border?.enabled && style.border.width > 0) {
				const color = c(style.border.color);
				const stroke = fl(style.border.width);
				lines.push(
					`${p}this.drawShapeLine(${fl(ax)}, ${fl(ay)}, ${fl(bx)}, ${fl(by)}, ${stroke}, ${color});`
				);
				lines.push(
					`${p}this.drawShapeLine(${fl(bx)}, ${fl(by)}, ${fl(cx)}, ${fl(cy)}, ${stroke}, ${color});`
				);
				lines.push(
					`${p}this.drawShapeLine(${fl(cx)}, ${fl(cy)}, ${fl(ax)}, ${fl(ay)}, ${stroke}, ${color});`
				);
			}
		} else if (node.type === 'rangeProgress' && node.rangeProgressProps) {
			const { start, end, barColor } = node.rangeProgressProps;
			const startExpr = Math.min(100, Math.max(0, start));
			const endExpr = Math.min(100, Math.max(startExpr, end));
			if (style.fillType !== 'none') {
				lines.push(
					`${p}drawRect(${int(x)}, ${int(y)}, ${int(x + width)}, ${int(y + height)}, ${c(style.fillColor)});`
				);
			}
			if (endExpr > startExpr) {
				lines.push(
					`${p}drawRect(${intExpr(`${num(x)} + ${num(width)} * ${num(startExpr)} / 100.0`)}, ${int(y)}, ${intExpr(`${num(x)} + ${num(width)} * ${num(endExpr)} / 100.0`)}, ${int(y + height)}, ${c(barColor)});`
				);
			}
		} else if (node.type === 'glass' && node.glassProps) {
			const { tintColor, borderColor, strokeWidth } = node.glassProps;
			lines.push(
				`${p}drawRect(${int(x)}, ${int(y)}, ${int(x + width)}, ${int(y + height)}, ${c(tintColor)});`
			);
			if (strokeWidth > 0) {
				const bw = Math.max(1, Math.round(strokeWidth));
				const color = c(borderColor);
				lines.push(`${p}drawRect(${int(x)}, ${int(y)}, ${int(x + width)}, ${int(y + bw)}, ${color});`);
				lines.push(
					`${p}drawRect(${int(x)}, ${int(y + height - bw)}, ${int(x + width)}, ${int(y + height)}, ${color});`
				);
				lines.push(`${p}drawRect(${int(x)}, ${int(y)}, ${int(x + bw)}, ${int(y + height)}, ${color});`);
				lines.push(
					`${p}drawRect(${int(x + width - bw)}, ${int(y)}, ${int(x + width)}, ${int(y + height)}, ${color});`
				);
			}
		} else if (node.type === 'concaveCorner' && node.concaveCornerProps) {
			lines.push(
				`${p}// Concave corners are rasterised as a square in vanilla.`
			);
			lines.push(
				`${p}drawRect(${int(x)}, ${int(y)}, ${int(x + width)}, ${int(y + height)}, ${c(node.concaveCornerProps.color)});`
			);
		}

		if (node.type === 'text' && textProps) {
			const contentLines = String(textProps.content ?? '').split('\n');
			const lineHeight = 10 * (textProps.lineHeight ?? 1.2);
			const blockHeight = 8 + (contentLines.length - 1) * lineHeight;
			const verticalAlign = textProps.verticalAlign ?? 'middle';
			const top =
				verticalAlign === 'top'
					? y
					: verticalAlign === 'bottom'
						? y + height - blockHeight
						: y + (height - blockHeight) / 2;
			if ((textProps.letterSpacing ?? 0) !== 0) {
				lines.push(`${p}// Letter spacing (${textProps.letterSpacing}px) is preview-only.`);
			}
			if ((textProps.strokeWidth ?? 0) > 0 && textProps.strokeColor !== '#00000000') {
				lines.push(`${p}// Glyph stroke (${textProps.strokeWidth}px) is preview-only.`);
			}
			contentLines.forEach((line, index) => {
				if (!line) return;
				// Minecraft's bitmap font is variable width. Ask the runtime
				// renderer for the real width instead of guessing length * 6,
				// otherwise centered/right text drifts away from the preview.
				const textWidth = `this.mc.fontRendererObj.getStringWidth("${escapeJava(line)}")`;
				let textX = int(x);
				if (textProps.textAlign === 'center') {
					textX = `${int(x)} + ${int(width / 2)} - ${textWidth} / 2`;
				} else if (textProps.textAlign === 'right') {
					textX = `${int(x + width)} - ${textWidth}`;
				}
				const draw = `${p}this.mc.fontRendererObj.draw${textProps.hasShadow ? 'StringWithShadow' : 'String'}("${escapeJava(line)}", ${textX}, ${int(top + index * lineHeight)}, ${c(textProps.textColor)});`;
				lines.push(draw);
			});
		}

		if (node.style.mask?.enabled) {
			lines.push(`${p}// Reveal mask (${node.style.mask.shape}, inset ${node.style.mask.inset}px, feather ${node.style.mask.feather ?? 0}px) is preview-only.`);
		}
		if (node.clipContent && node.children.length > 0) {
			lines.push(
				`${p}this.pushClip(${int(x)}, ${int(y)}, ${int(width)}, ${int(height)});`
			);
			for (const child of node.children) {
				renderNode(child, level + 1, alpha);
			}
			lines.push(`${p}this.popClip();`);
		} else {
			for (const child of node.children) {
				renderNode(child, level + 1, alpha);
			}
		}
	}

	for (const rootNode of nodes) {
		renderNode(rootNode, 2, 1);
	}

	lines.push('    }');

	const draggables = controls.filter(
		(control) => control.node.type === 'slider' || control.node.type === 'scrollbar'
	);
	const scrollbars = controls.filter((control) => control.node.type === 'scrollbar');
	const keybinds = controls.filter((control) => control.node.type === 'keybind');
	const inputs = controls.filter(
		(control) => control.node.type === 'input' || control.node.type === 'searchBar'
	);
	const axisOf = (control: InteractiveControl) =>
		control.node.type === 'scrollbar' &&
		control.node.scrollbarProps?.orientation !== 'horizontal'
			? 'mouseY'
			: 'mouseX';

	for (const control of draggables) {
		const node = control.node;
		lines.push(`    private void drag_${control.field}(int position) {`);
		if (node.type === 'slider' && node.sliderProps) {
			const { min, max, step } = node.sliderProps;
			const lo = Math.min(min, max);
			const hi = Math.max(min, max);
			const range = Math.max(0.0001, hi - lo);
			lines.push(
				`        double ratio = Math.max(0.0, Math.min(1.0, (position - ${num(node.transform.x)}) / (double) ${num(Math.max(1, node.transform.width))}));`
			);
			lines.push(`        double raw = ${num(lo)} + ratio * ${num(range)};`);
			const stepValue = step ?? 0;
			if (stepValue > 0) {
				lines.push(
					`        double stepped = ${num(lo)} + Math.round((raw - ${num(lo)}) / ${num(stepValue)}) * ${num(stepValue)};`
				);
				lines.push(
					`        this.${control.field} = Math.max(${num(lo)}, Math.min(${num(hi)}, stepped));`
				);
			} else {
				lines.push(
					`        this.${control.field} = Math.max(${num(lo)}, Math.min(${num(hi)}, raw));`
				);
			}
		} else if (node.type === 'scrollbar') {
			const vertical = node.scrollbarProps?.orientation !== 'horizontal';
			const start = vertical ? node.transform.y : node.transform.x;
			const length = vertical ? node.transform.height : node.transform.width;
			lines.push(
				`        double ratio = Math.max(0.0, Math.min(1.0, (position - ${num(start)}) / (double) ${num(Math.max(1, length))}));`
			);
			lines.push(`        this.${control.field} = ratio * 100.0;`);
		}
		lines.push(
			`        this.notifyChanged("${escapeJava(node.id)}", false, this.${control.field}, "");`
		);
		lines.push('    }');
		lines.push('');
	}

	lines.push('    @Override');
	lines.push(
		'    protected void mouseClicked(int mouseX, int mouseY, int mouseButton) throws IOException {'
	);
	lines.push('        this.listeningKeybindId = null;');
	lines.push('        if (mouseButton == 0 && this.handleControlClick(mouseX, mouseY)) return;');
	lines.push('        this.focusedInputId = null;');
	lines.push('        super.mouseClicked(mouseX, mouseY, mouseButton);');
	lines.push('    }');
	lines.push('');
	lines.push('    private boolean handleControlClick(int mouseX, int mouseY) {');
	lines.push('        this.focusedInputId = null;');
	for (const target of hitTargets) {
		lines.push(`        if (${hitCondition(target, 'mouseX', 'mouseY')}) {`);
		if (target.kind === 'action') {
			lines.push(
				`            this.notifyChanged("${escapeJava(target.node.id)}", false, 0.0, "");`
			);
		} else {
			const id = escapeJava(target.node.id);
			if (target.node.type === 'switch' || target.node.type === 'checkbox') {
				lines.push(`            this.${target.field} = !this.${target.field};`);
				lines.push(
					`            this.notifyChanged("${id}", this.${target.field}, 0.0, "");`
				);
			} else if (target.node.type === 'moduleRow') {
				lines.push(`            this.${target.field} = !this.${target.field};`);
				lines.push(
					`            this.notifyChanged("${id}", this.${target.field}, 0.0, "");`
				);
			} else if (target.node.type === 'radio') {
				lines.push(`            this.${target.field} = true;`);
				for (const sibling of target.siblings) {
					lines.push(`            if (this.${sibling.field}) {`);
					lines.push(`                this.${sibling.field} = false;`);
					lines.push(
						`                this.notifyChanged("${escapeJava(sibling.id)}", false, 0.0, "");`
					);
					lines.push('            }');
				}
				lines.push(`            this.notifyChanged("${id}", true, 0.0, "");`);
			} else if (target.node.type === 'slider' || target.node.type === 'scrollbar') {
				lines.push(`            this.draggingControlId = "${id}";`);
				lines.push(`            this.drag_${target.field}(${axisOf(target)});`);
			} else if (target.node.type === 'input') {
				lines.push(`            this.focusedInputId = "${id}";`);
				lines.push(
					`            this.notifyChanged("${id}", false, 0.0, this.${target.field});`
				);
			} else if (target.node.type === 'searchBar') {
				lines.push(`            this.focusedInputId = "${id}";`);
				lines.push(
					`            this.notifyChanged("${id}", false, 0.0, this.${target.field});`
				);
			} else if (target.node.type === 'tabs' && target.node.tabsProps) {
				const labels = parseTabLabels(target.node.tabsProps.items);
				const layout = layoutTabs(
					target.node.transform.width,
					target.node.transform.height,
					labels
				);
				if (layout) {
					const boundaries = layout.items
						.slice(0, -1)
						.map(
							(item, index) =>
								`mouseX <= ${Math.round(target.node.transform.x + item.x + item.width)} ? ${index}`
						);
					const expression =
						boundaries.length > 0
							? boundaries.join(' : ') + ` : ${layout.items.length - 1}`
							: String(layout.items.length - 1);
					lines.push(`            this.${target.field} = ${expression};`);
					lines.push(
						`            this.notifyChanged("${id}", false, this.${target.field}, "");`
					);
				}
			} else if (target.node.type === 'dropdown') {
				lines.push(
					`            this.notifyChanged("${id}", false, 0.0, this.${target.field});`
				);
			} else if (target.node.type === 'keybind') {
				lines.push(`            this.listeningKeybindId = "${id}";`);
			}
		}
		lines.push('            return true;');
		lines.push('        }');
	}
	lines.push('        return false;');
	lines.push('    }');
	lines.push('');

	lines.push('    @Override');
	lines.push(
		'    protected void mouseClickMove(int mouseX, int mouseY, int clickedMouseButton, long timeSinceLastClick) {'
	);
	lines.push('        if (this.draggingControlId != null) {');
	for (const control of draggables) {
		lines.push(`            if ("${escapeJava(control.node.id)}".equals(this.draggingControlId)) {`);
		lines.push(`                this.drag_${control.field}(${axisOf(control)});`);
		lines.push('            }');
	}
	lines.push('        }');
	lines.push('        super.mouseClickMove(mouseX, mouseY, clickedMouseButton, timeSinceLastClick);');
	lines.push('    }');
	lines.push('');

	lines.push('    @Override');
	lines.push('    protected void mouseReleased(int mouseX, int mouseY, int state) {');
	lines.push('        this.draggingControlId = null;');
	lines.push('        super.mouseReleased(mouseX, mouseY, state);');
	lines.push('    }');
	lines.push('');

	lines.push('    @Override');
	lines.push('    public void handleMouseInput() throws IOException {');
	lines.push('        super.handleMouseInput();');
	lines.push('        int delta = Mouse.getEventDWheel();');
	lines.push('        if (delta != 0) {');
	lines.push('            int mouseX = Mouse.getEventX() * this.width / this.mc.displayWidth;');
	lines.push('            int mouseY = this.height - Mouse.getEventY() * this.height / this.mc.displayHeight - 1;');
	lines.push('            this.mouseScrolled(mouseX, mouseY, delta);');
	lines.push('        }');
	lines.push('    }');
	lines.push('');

	lines.push('    public void mouseScrolled(int mouseX, int mouseY, int delta) {');
	for (const control of scrollbars) {
		const id = escapeJava(control.node.id);
		lines.push(`        if (${hitCondition(control, 'mouseX', 'mouseY')}) {`);
		lines.push(
			`            this.${control.field} = Math.max(0.0, Math.min(100.0, this.${control.field} - (delta > 0 ? 5.0 : -5.0)));`
		);
		lines.push(
			`            this.notifyChanged("${id}", false, this.${control.field}, "");`
		);
		lines.push('            return;');
		lines.push('        }');
	}
	lines.push('    }');
	lines.push('');

	lines.push('    @Override');
	lines.push('    protected void keyTyped(char typedChar, int keyCode) throws IOException {');
	lines.push('        if (this.handleControlKey(typedChar, keyCode)) return;');
	lines.push('        super.keyTyped(typedChar, keyCode);');
	lines.push('    }');
	lines.push('');
	lines.push('    private boolean handleControlKey(char typedChar, int keyCode) {');
	if (keybinds.length > 0) {
		lines.push('        if (this.listeningKeybindId != null) {');
		lines.push('            if (keyCode != 1) {');
		lines.push('                String keyName = Keyboard.getKeyName(keyCode);');
		lines.push('                if (keyName == null) keyName = "";');
		for (const control of keybinds) {
			const id = escapeJava(control.node.id);
			lines.push(`                if ("${id}".equals(this.listeningKeybindId)) {`);
			lines.push(`                    this.${control.field} = keyName;`);
			lines.push(
				`                    this.notifyChanged("${id}", false, 0.0, keyName);`
			);
			lines.push('                }');
		}
		lines.push('            }');
		lines.push('            this.listeningKeybindId = null;');
		lines.push('            return true;');
		lines.push('        }');
	}
	if (inputs.length > 0) {
		lines.push('        if (this.focusedInputId != null) {');
		for (const control of inputs) {
			const id = escapeJava(control.node.id);
			lines.push(`            if ("${id}".equals(this.focusedInputId)) {`);
			lines.push('                if (keyCode == 14) {');
			lines.push(
				`                    this.${control.field} = this.${control.field}.substring(0, Math.max(0, this.${control.field}.length() - 1));`
			);
			lines.push(
				`                    this.notifyChanged("${id}", false, 0.0, this.${control.field});`
			);
			lines.push('                    return true;');
			lines.push('                }');
			lines.push('                if (keyCode == 28 || keyCode == 1) {');
			lines.push('                    this.focusedInputId = null;');
			lines.push('                    return true;');
			lines.push('                }');
			lines.push("                if (typedChar >= ' ' && typedChar != 127) {");
			lines.push(`                    this.${control.field} += typedChar;`);
			lines.push(
				`                    this.notifyChanged("${id}", false, 0.0, this.${control.field});`
			);
			lines.push('                    return true;');
			lines.push('                }');
			lines.push('            }');
		}
		lines.push('            return true;');
		lines.push('        }');
	}
	lines.push('        return false;');
	lines.push('    }');

	lines.push('}');
	lines.push('');
	return lines.join('\n');
}
