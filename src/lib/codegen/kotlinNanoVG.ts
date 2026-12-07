import type { NodeAnimation, UINode } from '../types/schema';
import {
	commentText,
	contrastHex,
	escapeKotlin,
	f,
	hexToAwtRgb,
	indent,
} from './common';
import { fitImageRect, type Rect } from '../utils/imageFit';
import {
	collectControlStates,
	collectHitTargets,
	collectInteractiveControls,
	rasterPropsFor,
	type ControlState,
	type InteractiveControl,
	type StateSuffix,
} from './runtime';
import { layoutTabs, parseTabLabels } from '../utils/tabs';
import {
	clickTriggerSourceId,
	collectClickTriggers,
	hasAnimationTracks,
} from '../utils/animation';

function kotlinFieldType(state: ControlState): string {
	if (state.suffix === 'Checked') return 'Boolean';
	if (state.suffix === 'Value') return 'Float';
	if (state.suffix === 'Index') return 'Int';
	return 'String';
}

function kotlinInitial(state: ControlState): string {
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
			return f(value ?? 0);
		}
		case 'Text': {
			const text =
				node.type === 'input'
					? node.inputProps?.value
					: node.type === 'searchBar'
						? node.searchBarProps?.value
						: node.dropdownProps?.value;
			return `"${escapeKotlin(text ?? '')}"`;
		}
		case 'Key':
			return `"${escapeKotlin(node.keybindProps?.keyLabel ?? '')}"`;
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
	control: { node: UINode; clip: Rect | null },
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

function intersectRect(a: Rect | null, b: Rect): Rect {
	if (!a) return { ...b };
	const x = Math.max(a.x, b.x);
	const y = Math.max(a.y, b.y);
	const right = Math.min(a.x + a.width, b.x + b.width);
	const bottom = Math.min(a.y + a.height, b.y + b.height);
	return { x, y, width: Math.max(0, right - x), height: Math.max(0, bottom - y) };
}

function scissorCall(p: string, rect: Rect): string {
	return `${p}NanoVGUtils.scissor(${f(rect.x)}, ${f(rect.y)}, ${f(rect.width)}, ${f(rect.height)});`;
}

function clamp(value: number, min: number, max: number): number {
	return Math.min(max, Math.max(min, value));
}

const EASING_ENUM: Record<NodeAnimation['easing'], string> = {
	linear: 'LINEAR',
	easeInQuad: 'EASE_IN_QUAD',
	easeOutQuad: 'EASE_OUT_QUAD',
	easeInOutQuad: 'EASE_IN_OUT_QUAD',
	easeInCubic: 'EASE_IN_CUBIC',
	easeOutCubic: 'EASE_OUT_CUBIC',
	easeInOutCubic: 'EASE_IN_OUT_CUBIC',
	easeInBack: 'EASE_IN_BACK',
	easeOutBack: 'EASE_OUT_BACK',
	easeInOutBack: 'EASE_IN_OUT_BACK',
	easeOutElastic: 'EASE_OUT_ELASTIC',
	easeInOutSine: 'EASE_IN_OUT_SINE',
};

function hasAnimations(nodes: UINode[]): boolean {
	for (const node of nodes) {
		if (node.animation?.enabled) return true;
		if (hasAnimations(node.children)) return true;
	}
	return false;
}

function hasKeyframedAnimations(nodes: UINode[]): boolean {
	for (const node of nodes) {
		if (node.animation?.enabled && hasAnimationTracks(node.animation)) return true;
		if (hasKeyframedAnimations(node.children)) return true;
	}
	return false;
}

function hasPresetAnimations(nodes: UINode[]): boolean {
	for (const node of nodes) {
		if (
			node.animation?.enabled &&
			!hasAnimationTracks(node.animation)
		) {
			return true;
		}
		if (hasPresetAnimations(node.children)) return true;
	}
	return false;
}

interface AnimationLines {
	lines: string[];
	alphaExpr: string | null;
}

function keyframeAnimationLines(
	animation: NodeAnimation,
	variable: string,
	p: string,
	x: number,
	y: number,
	width: number,
	height: number,
	fields: string[],
	startExpr: string
): AnimationLines {
	const loop = animation.trigger === 'loop';
	const duration = Math.max(1, Math.round(animation.duration));
	const delay = Math.max(0, Math.round(animation.delay));
	const timeVar = `${variable}Time`;
	const lines: string[] = [];
	let alphaExpr: string | null = null;
	const cx = f(x + width / 2);
	const cy = f(y + height / 2);
	const negCx = f(-(x + width / 2));
	const negCy = f(-(y + height / 2));

	const emitTrack = (property: keyof NonNullable<NodeAnimation['tracks']>, suffix: string) => {
		const track = animation.tracks?.[property];
		if (!track || track.length === 0) return null;
		const times = track.map((keyframe) => f(keyframe.time)).join(', ');
		const values = track.map((keyframe) => f(keyframe.value)).join(', ');
		const easings = track
			.map((keyframe) => `Easing.${EASING_ENUM[keyframe.easing]}`)
			.join(', ');
		const name = `${variable}${suffix}`;
		fields.push(
			`    private val ${name}Times = floatArrayOf(${times})`,
			`    private val ${name}Values = floatArrayOf(${values})`,
			`    private val ${name}Easings = arrayOf(${easings})`
		);
		lines.push(
			`${p}val ${name} = this.keyframe(${timeVar}, ${name}Times, ${name}Values, ${name}Easings)`
		);
		return name;
	};

	lines.push(
		startExpr === 'this.animationStart'
			? `${p}val ${timeVar} = this.animationElapsed(${delay}, ${duration}, ${loop})`
			: `${p}val ${timeVar} = this.clickAnimationElapsed(${startExpr}, ${delay}, ${duration}, ${loop})`
	);
	const opacity = emitTrack('opacity', 'Opacity');
	if (opacity) alphaExpr = opacity;
	const dx = emitTrack('x', 'X') ?? '0f';
	const dy = emitTrack('y', 'Y') ?? '0f';
	if (dx !== '0f' || dy !== '0f') {
		lines.push(`${p}NanoVGUtils.translate(${dx}, ${dy})`);
	}
	const scale = emitTrack('scale', 'Scale');
	if (scale) {
		lines.push(
			`${p}NanoVGUtils.translate(${cx}, ${cy})`,
			`${p}NanoVGUtils.scale(${scale})`,
			`${p}NanoVGUtils.translate(${negCx}, ${negCy})`
		);
	}
	const rotation = emitTrack('rotation', 'Rotation');
	if (rotation) {
		lines.push(`${p}NanoVGUtils.rotate(${rotation}, ${cx}, ${cy})`);
	}

	return { lines, alphaExpr };
}

function animationLines(
	animation: NodeAnimation,
	variable: string,
	p: string,
	x: number,
	y: number,
	width: number,
	height: number
): AnimationLines {
	const loop = animation.trigger === 'loop';
	const eased = `${variable}Ease`;
	const distance = Math.max(0, animation.distance);
	const scaleAmount = clamp(animation.scale, 0.05, 4);
	const scaleDelta = f(scaleAmount - 1);
	const cx = f(x + width / 2);
	const cy = f(y + height / 2);
	const negCx = f(-(x + width / 2));
	const negCy = f(-(y + height / 2));
	const lines: string[] = [];
	let alphaExpr: string | null = null;

	switch (animation.preset) {
		case 'fade':
			alphaExpr = loop ? `${f(0.3)} + ${f(0.7)} * ${eased}` : eased;
			break;
		case 'breathe':
			alphaExpr = loop ? `${f(0.4)} + ${f(0.6)} * ${eased}` : eased;
			break;
		case 'slide': {
			const remaining = `(1f - ${eased})`;
			const dx =
				animation.direction === 'left'
					? `${f(distance)} * ${remaining}`
					: animation.direction === 'right'
						? `${f(-distance)} * ${remaining}`
						: '0f';
			const dy =
				animation.direction === 'up'
					? `${f(distance)} * ${remaining}`
					: animation.direction === 'down'
						? `${f(-distance)} * ${remaining}`
						: '0f';
			if (dx !== '0f' || dy !== '0f') {
				lines.push(`${p}NanoVGUtils.translate(${dx}, ${dy})`);
			}
			break;
		}
		case 'scale': {
			const factor = `1f + (${scaleDelta}) * (1f - ${eased})`;
			lines.push(
				`${p}NanoVGUtils.translate(${cx}, ${cy})`,
				`${p}NanoVGUtils.scale(${factor})`,
				`${p}NanoVGUtils.translate(${negCx}, ${negCy})`
			);
			break;
		}
		case 'pulse': {
			const wave = loop ? eased : `kotlin.math.sin(Math.PI.toFloat() * ${eased})`;
			const factor = `1f + (${scaleDelta}) * (${wave})`;
			lines.push(
				`${p}NanoVGUtils.translate(${cx}, ${cy})`,
				`${p}NanoVGUtils.scale(${factor})`,
				`${p}NanoVGUtils.translate(${negCx}, ${negCy})`
			);
			break;
		}
		case 'spin': {
			const angle = loop ? `${variable} % 1f` : eased;
			lines.push(`${p}NanoVGUtils.rotate(360f * (${angle}), ${cx}, ${cy})`);
			break;
		}
		case 'float': {
			const dy = loop
				? `${f(-distance)} * kotlin.math.sin(2f * Math.PI.toFloat() * (${variable} % 1f))`
				: `${f(-distance)} * (1f - ${eased})`;
			lines.push(`${p}NanoVGUtils.translate(0f, ${dy})`);
			break;
		}
	}

	return { lines, alphaExpr };
}

function fontRef(fontFamily: string, fontSize: number, bold: boolean): string {
	const isMono = /mono|consolas|code|courier/i.test(fontFamily);
	const font = isMono ? 'CONSOLAS' : 'NUNITO';
	const style = bold ? 'Style.BOLD' : 'Style.REGULAR';
	return `NanoVGFonts.${font}[${f(fontSize)}, ${style}]`;
}

function alignmentRef(align: 'left' | 'center' | 'right'): string {
	if (align === 'center') return 'TOP_CENTER';
	if (align === 'right') return 'TOP_RIGHT';
	return 'TOP_LEFT';
}

export function generateKotlinNanoVG(nodes: UINode[]): string {
	const states = collectControlStates(nodes);
	const controls = collectInteractiveControls(nodes, states);
	const hitTargets = collectHitTargets(nodes, states);
	const stateFor = (node: UINode, suffix: StateSuffix): string | null => {
		const state = states.get(node.id);
		return state && state.suffix === suffix ? state.field : null;
	};
	const animated = hasAnimations(nodes);
	const keyframed = hasKeyframedAnimations(nodes);
	const presetAnimated = hasPresetAnimations(nodes);
	const animVariables = new Map<string, string>();
	const keyframeFields: string[] = [];
	const clickBindings = collectClickTriggers(nodes);
	const clickStartFields = new Map<string, string>();
	const clickStartsBySource = new Map<string, string[]>();
	for (const binding of clickBindings) {
		let variable = animVariables.get(binding.targetId);
		if (!variable) {
			variable = `anim${animVariables.size + 1}`;
			animVariables.set(binding.targetId, variable);
		}
		const field = `${variable}ClickStart`;
		clickStartFields.set(binding.targetId, field);
		const targets = clickStartsBySource.get(binding.sourceId);
		if (targets) targets.push(field);
		else clickStartsBySource.set(binding.sourceId, [field]);
	}
	const hasClickTriggers = clickStartFields.size > 0;
	let animCounter = animVariables.size;
	const animVarFor = (node: UINode): string => {
		let variable = animVariables.get(node.id);
		if (!variable) {
			animCounter += 1;
			variable = `anim${animCounter}`;
			animVariables.set(node.id, variable);
		}
		return variable;
	};
	// Click-triggered animations read their own start timestamp instead of
	// the shared animationStart; untriggered ones rest at t=0.
	const animStartExprFor = (node: UINode): string =>
		node.animation?.trigger === 'click'
			? `this.${clickStartFields.get(node.id) ?? 'animationStart'}`
			: 'this.animationStart';

	const lines: string[] = [
		'package net.bloom.client.ui.screens',
		'',
		...(animated ? ['import net.bloom.client.utils.animations.Easing'] : []),
		'import net.bloom.client.utils.render.nanovg.Alignment',
		'import net.bloom.client.utils.render.nanovg.NanoVGUtils',
		'import net.bloom.client.utils.render.nanovg.font.NanoVGFonts',
		'import net.bloom.client.utils.render.nanovg.font.Style',
		'import java.awt.Color',
		'import org.lwjgl.input.Keyboard',
		'',
		'/**',
		' * Generated with GL UI Designer for Minecraft 1.8.9.',
		' *',
		' * Targets the BlossomClient NanoVG API (NanoVGUtils + NanoVGFonts).',
		' * Inter and Minecraftia map to Nunito, JetBrains Mono maps to Consolas.',
		' * Gradient angles are approximated to horizontal or vertical fills.',
		' * Clipping and images assume NanoVGUtils.scissor/resetScissor/image;',
		' * rename those helpers if your client build exposes a different API.',
		' * Image paths are relative to your client assets and must be PNG files.',
		' * State fields are public so a module/config can read and write them.',
		' * Animations use System.currentTimeMillis(); call restartAnimations() when',
		' * the screen opens to replay entrance effects.',
		' * On-click animations rest until their trigger element is clicked,',
		' * then play from their own start timestamp (see mouseClicked).',
		' * Call render(...) from your screen/HUD hook and forward mouse/key events',
		' * to mouseClicked / mouseDragged / mouseReleased / mouseScrolled / keyTyped.',
		' */',
		'class GeneratedScreen {',
		...[...states.values()].map(
			(state) => `    var ${state.field}: ${kotlinFieldType(state)} = ${kotlinInitial(state)}`
		),
		'',
		'    fun interface ControlListener {',
		'        fun onControlChanged(id: String, checked: Boolean, value: Float, text: String)',
		'    }',
		'',
		'    var listener: ControlListener? = null',
		'',
		'    private var focusedInputId: String? = null',
		'    private var listeningKeybindId: String? = null',
		'    private var draggingControlId: String? = null',
		'',
		'    private fun notifyChanged(id: String, checked: Boolean, value: Float, text: String) {',
		'        listener?.onControlChanged(id, checked, value, text)',
		'    }',
		'',
		...(animated
			? [
					'    private var animationStart = System.currentTimeMillis()',
					...[...clickStartFields.values()].map(
						(field) => `    private var ${field}: Long = -1L`
					),
					'',
					'    fun restartAnimations() {',
					'        this.animationStart = System.currentTimeMillis()',
					...[...clickStartFields.values()].map((field) => `        this.${field} = -1L`),
					'    }',
					'',
				]
			: []),
		...(hasClickTriggers
			? [
					'    private fun clickAnimationProgress(startMs: Long, delayMs: Int, durationMs: Int, loop: Boolean): Float {',
					'        if (startMs < 0L) return 0f',
					'        val elapsed = System.currentTimeMillis() - startMs - delayMs',
					'        if (elapsed <= 0L) return 0f',
					'        val raw = elapsed.toFloat() / durationMs.coerceAtLeast(1).toFloat()',
					'        return if (loop) raw else raw.coerceIn(0f, 1f)',
					'    }',
					'',
					'    private fun clickAnimationElapsed(startMs: Long, delayMs: Int, durationMs: Int, loop: Boolean): Float {',
					'        if (startMs < 0L) return 0f',
					'        val elapsed = (System.currentTimeMillis() - startMs - delayMs).toFloat()',
					'        if (elapsed <= 0f) return 0f',
					'        return if (loop) elapsed % durationMs.coerceAtLeast(1).toFloat() else elapsed.coerceAtMost(durationMs.toFloat())',
					'    }',
					'',
				]
			: []),
		...(presetAnimated
			? [
					'    private fun animationProgress(delayMs: Int, durationMs: Int, loop: Boolean): Float {',
					'        val elapsed = System.currentTimeMillis() - this.animationStart - delayMs',
					'        if (elapsed <= 0L) return 0f',
					'        val raw = elapsed.toFloat() / durationMs.coerceAtLeast(1).toFloat()',
					'        return if (loop) raw else raw.coerceIn(0f, 1f)',
					'    }',
					'',
					'    private fun pingPong(value: Float): Float {',
					'        val wrapped = value % 1f',
					'        return 1f - kotlin.math.abs(wrapped * 2f - 1f)',
					'    }',
					'',
				]
			: []),
		...(keyframed
			? [
					'    private fun animationElapsed(delayMs: Int, durationMs: Int, loop: Boolean): Float {',
					'        val elapsed = (System.currentTimeMillis() - this.animationStart - delayMs).toFloat()',
					'        if (elapsed <= 0f) return 0f',
					'        return if (loop) elapsed % durationMs.coerceAtLeast(1).toFloat() else elapsed.coerceAtMost(durationMs.toFloat())',
					'    }',
					'',
					'    private fun keyframe(time: Float, times: FloatArray, values: FloatArray, easings: Array<Easing>): Float {',
					'        if (times.isEmpty()) return 0f',
					'        if (time <= times[0]) return values[0]',
					'        for (i in 1 until times.size) {',
					'            if (time <= times[i]) {',
					'                val span = (times[i] - times[i - 1]).coerceAtLeast(0.001f)',
					'                val progress = ((time - times[i - 1]) / span).coerceIn(0f, 1f)',
					'                val eased = easings[i].easing(progress)',
					'                return values[i - 1] + (values[i] - values[i - 1]) * eased',
					'            }',
					'        }',
					'        return values.last()',
					'    }',
					'',
				]
			: []),
		'    fun render(mouseX: Int, mouseY: Int, partialTicks: Float) {',
	];

	function renderNode(
		node: UINode,
		level: number,
		inheritedOpacity: number,
		clip: Rect | null,
		parentAnimAlpha: string | null = null
	) {
		if (!node.visible) return;

		const alpha = clamp(inheritedOpacity * (node.style.opacity ?? 1), 0, 1);
		if (alpha <= 0.001) return;

		const animation = node.animation?.enabled ? node.animation : null;
		let bodyLevel = level;
		let childAnimAlpha = parentAnimAlpha;

		if (animation) {
			const wrapperIndent = indent(level);
			const variable = animVarFor(node);
			const loop = animation.trigger === 'loop';
			const duration = Math.max(1, Math.round(animation.duration));
			const delay = Math.max(0, Math.round(animation.delay));
			const keyframed = hasAnimationTracks(animation);
			const startExpr = animStartExprFor(node);
			lines.push(
				`${wrapperIndent}// Animation: ${keyframed ? 'keyframes' : animation.preset}, ${animation.trigger}, ${duration}ms`
			);
			lines.push(`${wrapperIndent}NanoVGUtils.save {`);
			bodyLevel = level + 1;
			const bp = indent(bodyLevel);
			// Click animations rest at identity until fired. Their progress
			// helpers return 0 while unfired, which would park the node at
			// the first keyframe (e.g. opacity 0 for fade), so applying the
			// transform/alpha is guarded and the node itself always renders.
			const clickActiveVar =
				animation.trigger === 'click' ? `${variable}Active` : null;
			if (clickActiveVar) {
				lines.push(`${bp}val ${clickActiveVar} = ${startExpr} >= 0L`);
				lines.push(`${bp}if (${clickActiveVar}) {`);
			}
			const applyIndent = clickActiveVar ? indent(bodyLevel + 1) : bp;
			const applied = keyframed
				? keyframeAnimationLines(
						animation,
						variable,
						applyIndent,
						node.transform.x,
						node.transform.y,
						node.transform.width,
						node.transform.height,
						keyframeFields,
						startExpr
					)
				: (() => {
						lines.push(
							startExpr === 'this.animationStart'
								? `${applyIndent}val ${variable} = this.animationProgress(${delay}, ${duration}, ${loop})`
								: `${applyIndent}val ${variable} = this.clickAnimationProgress(${startExpr}, ${delay}, ${duration}, ${loop})`
						);
						lines.push(
							`${applyIndent}val ${variable}Ease = Easing.${EASING_ENUM[animation.easing]}.easing(${
								loop ? `this.pingPong(${variable})` : variable
							})`
						);
						return animationLines(
							animation,
							variable,
							applyIndent,
							node.transform.x,
							node.transform.y,
							node.transform.width,
							node.transform.height
						);
					})();
			lines.push(...applied.lines);
			if (applied.alphaExpr) {
				const combined = parentAnimAlpha
					? `${parentAnimAlpha} * (${applied.alphaExpr})`
					: applied.alphaExpr;
				lines.push(`${applyIndent}NanoVGUtils.alpha(${combined})`);
				childAnimAlpha = clickActiveVar
					? parentAnimAlpha
						? `${parentAnimAlpha} * (if (${clickActiveVar}) ${applied.alphaExpr} else 1f)`
						: `(if (${clickActiveVar}) ${applied.alphaExpr} else 1f)`
					: combined;
			}
			if (clickActiveVar) {
				lines.push(`${bp}}`);
			}
		}

		const p = indent(bodyLevel);
		const { x, y, width, height } = node.transform;
		const { style, textProps } = node;
		const activeClip = node.clipContent
			? intersectRect(clip, { x, y, width, height })
			: clip;
		const c = (hex: string) => hexToAwtRgb(hex, alpha);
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
		const [tl, tr, br, bl] = style.radius;
		const uniformRadius = tl === tr && tr === br && br === bl;

		lines.push(`${p}// ${commentText(node.name)} (${node.type})`);

		// 1. Shadow behind regular fills
		if (
			style.shadow?.enabled &&
			!drawsOwnBase &&
			style.fillType !== 'none' &&
			width > 0 &&
			height > 0
		) {
			const { color, blur, spread, offsetX, offsetY } = style.shadow;
			lines.push(
				`${p}NanoVGUtils.shadowRect(${f(x - spread)}, ${f(y - spread)}, ${f(width + spread * 2)}, ${f(height + spread * 2)}, radius = ${f(tl + spread)}, blur = ${f(Math.max(1, blur))}, shadowColor = ${c(color)}, offsetX = ${f(offsetX)}, offsetY = ${f(offsetY)})`
			);
		}

		// 2. Background fill
		if (!drawsOwnBase && style.fillType === 'gradient' && style.gradient) {
			const { startColor, endColor, angle, type } = style.gradient;
			if (type === 'radial') {
				lines.push(`${p}// Radial gradients fall back to the start color.`);
				lines.push(
					`${p}NanoVGUtils.roundrect(${f(x)}, ${f(y)}, ${f(width)}, ${f(height)}, ${f(tl)}, ${c(startColor)})`
				);
			} else {
				if (!uniformRadius) {
					lines.push(`${p}// Gradient corners use the top-left radius only.`);
				}
				const degrees = (((angle ?? 90) % 360) + 360) % 360;
				const radians = (degrees * Math.PI) / 180;
				const horizontal =
					Math.abs(Math.cos(radians)) >= Math.abs(Math.sin(radians));
				const reverse = horizontal
					? degrees > 90 && degrees < 270
					: degrees > 180;
				const start = reverse ? endColor : startColor;
				const end = reverse ? startColor : endColor;
				const axis = horizontal ? 'H' : 'V';
				const offAxis = Math.abs(((degrees % 90) + 90) % 90);
				if (offAxis > 1 && offAxis < 89) {
					lines.push(
						`${p}// Gradient angle ${Math.round(degrees)}° normalised to ${horizontal ? 'horizontal' : 'vertical'}.`
					);
				}
				lines.push(
					`${p}NanoVGUtils.gradientRect${axis}(${f(x)}, ${f(y)}, ${f(width)}, ${f(height)}, ${c(start)}, ${c(end)}, ${f(tl)})`
				);
			}
		} else if (!drawsOwnBase && style.fillType === 'solid') {
			if (uniformRadius) {
				lines.push(
					`${p}NanoVGUtils.roundrect(${f(x)}, ${f(y)}, ${f(width)}, ${f(height)}, ${f(tl)}, ${c(style.fillColor)})`
				);
			} else {
				lines.push(
					`${p}NanoVGUtils.roundrectComplex(${f(x)}, ${f(y)}, ${f(width)}, ${f(height)}, floatArrayOf(${f(tl)}, ${f(tr)}, ${f(br)}, ${f(bl)}), ${c(style.fillColor)})`
				);
			}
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
				if (node.type === 'svg') {
					lines.push(
						`${p}// SVG is referenced as the PNG ${assetPath}; export it from the inspector.`
					);
				}
				if (needsClip) {
					lines.push(scissorCall(p, intersectRect(activeClip, { x, y, width, height })));
				}
				lines.push(
					`${p}NanoVGUtils.image("${escapeKotlin(assetPath)}", ${f(rect.x)}, ${f(rect.y)}, ${f(rect.width)}, ${f(rect.height)});`
				);
				if (needsClip) {
					if (clip) lines.push(scissorCall(p, clip));
					else lines.push(`${p}NanoVGUtils.resetScissor();`);
				}
			}
		}

		// 3. Border (switch, checkbox and radio draw their own)
		if (
			!drawsOwnBase &&
			style.border?.enabled &&
			style.border.width > 0
		) {
			if (!uniformRadius) {
				lines.push(`${p}// Outlines use the top-left radius only.`);
			}
			lines.push(
				`${p}NanoVGUtils.roundrectStroke(${f(x)}, ${f(y)}, ${f(width)}, ${f(height)}, ${f(tl)}, ${f(style.border.width)}, ${c(style.border.color)})`
			);
		}

		// 4. Components
		if (node.type === 'switch' && node.switchProps) {
			const { checked, accentColor } = node.switchProps;
			const trackW = Math.max(2, width);
			const trackH = Math.max(2, height);
			const radius = Math.min(trackW, trackH) / 2;
			const knobSize = Math.min(Math.max(2, trackH - 6), Math.max(2, trackW - 4));
			const pad = Math.min(3, Math.max(1, (trackH - knobSize) / 2));
			const checkedField = stateFor(node, 'Checked');
			const checkedExpr = checkedField ?? (checked ? 'true' : 'false');
			const knobXExpr = checkedField
				? `(if (${checkedExpr}) ${f(x + trackW - knobSize - pad)} else ${f(x + pad)})`
				: f(checked ? x + trackW - knobSize - pad : x + pad);
			const knobY = y + (trackH - knobSize) / 2;
			const knobColorExpr = checkedField
				? `(if (${checkedExpr}) ${c(contrastHex(accentColor))} else ${c('#fafafa')})`
				: c(checked ? contrastHex(accentColor) : '#fafafa');
			const trackColorExpr = checkedField
				? `(if (${checkedExpr}) ${c(accentColor)} else ${c(style.fillColor)})`
				: c(checked ? accentColor : style.fillColor);

			if (style.shadow?.enabled) {
				const { color, blur, offsetX, offsetY } = style.shadow;
				lines.push(
					`${p}NanoVGUtils.shadowRect(${f(x)}, ${f(y)}, ${f(trackW)}, ${f(trackH)}, radius = ${f(radius)}, blur = ${f(Math.max(1, blur))}, shadowColor = ${c(color)}, offsetX = ${f(offsetX)}, offsetY = ${f(offsetY)})`
				);
			}
			lines.push(
				`${p}NanoVGUtils.roundrect(${f(x)}, ${f(y)}, ${f(trackW)}, ${f(trackH)}, ${f(radius)}, ${trackColorExpr})`
			);
			if (style.border?.enabled && style.border.width > 0) {
				lines.push(
					`${p}NanoVGUtils.roundrectStroke(${f(x)}, ${f(y)}, ${f(trackW)}, ${f(trackH)}, ${f(radius)}, ${f(style.border.width)}, ${c(style.border.color)})`
				);
			}
			lines.push(
				`${p}NanoVGUtils.roundrect(${knobXExpr}, ${f(knobY)}, ${f(knobSize)}, ${f(knobSize)}, ${f(knobSize / 2)}, ${knobColorExpr})`
			);
		} else if (node.type === 'slider' && node.sliderProps) {
			const { min, max, value, accentColor } = node.sliderProps;
			const valueField = stateFor(node, 'Value');
			const valueExpr = valueField ?? f(value);
			const lo = Math.min(min, max);
			const hi = Math.max(min, max);
			const range = hi - lo || 1;
			const progressExpr = `((${valueExpr} - ${f(lo)}) / ${f(range)}).coerceIn(0f, 1f)`;
			const knobRadius = Math.max(1, Math.min(height / 2 + 1, width / 2));
			const travel = Math.max(0, width - knobRadius * 2);
			const knobXExpr = `(${f(x + knobRadius)} + (${progressExpr}) * ${f(travel)})`;
			const knobY = y + height / 2;
			const fillWidthExpr = `minOf(${f(width)}, maxOf(0f, (${knobXExpr}) - ${f(x)}))`;
			lines.push(`${p}if (${fillWidthExpr} > 0f) {`);
			lines.push(
				`${p}    NanoVGUtils.roundrect(${f(x)}, ${f(y)}, ${fillWidthExpr}, ${f(height)}, ${f(height / 2)}, ${c(accentColor)})`
			);
			lines.push(`${p}}`);
			lines.push(
				`${p}NanoVGUtils.circle(${knobXExpr}, ${f(knobY)}, ${f(knobRadius)}, ${c(accentColor)})`
			);
			lines.push(
				`${p}NanoVGUtils.circle(${knobXExpr}, ${f(knobY)}, ${f(knobRadius)}, 1f, ${c(contrastHex(accentColor))})`
			);
		} else if (node.type === 'progressBar' && node.progressBarProps) {
			const { value, barColor } = node.progressBarProps;
			const valueField = stateFor(node, 'Value');
			const valueExpr = valueField ?? f(value);
			const fillWidthExpr = `${f(width)} * (${valueExpr}).coerceIn(0f, 100f) / 100f`;
			const radiusExpr = `minOf(${f(Math.min(width / 2, height / 2))}, (${fillWidthExpr}) / 2f)`;
			lines.push(`${p}if (${fillWidthExpr} > 0f) {`);
			lines.push(
				`${p}    NanoVGUtils.roundrect(${f(x)}, ${f(y)}, ${fillWidthExpr}, ${f(height)}, ${radiusExpr}, ${c(barColor)})`
			);
			lines.push(`${p}}`);
		} else if (node.type === 'badge' && node.badgeProps) {
			const { label, textColor } = node.badgeProps;
			if (label) {
				lines.push(
					`${p}${fontRef('Inter', 11, true)}.text("${escapeKotlin(label)}", ${f(x)}, ${f(y)}, ${f(width)}, ${f(height)}, ${c(textColor)}, Alignment.CENTER)`
				);
			}
		} else if (node.type === 'checkbox' && node.checkboxProps) {
			const { label, checked, accentColor, textColor } = node.checkboxProps;
			const boxSize = Math.max(0, Math.min(height, 16, width));
			const boxY = y + (height - boxSize) / 2;
			const boxRadius = Math.min(4, boxSize / 4);
			const borderFallback = style.border?.color ?? '#52525b';
			const checkedField = stateFor(node, 'Checked');
			const checkedExpr = checkedField ?? (checked ? 'true' : 'false');
			const borderColorExpr = checkedField
				? `(if (${checkedExpr}) ${c(accentColor)} else ${c(borderFallback)})`
				: c(checked ? accentColor : borderFallback);
			const borderWidth = style.border?.width ?? 1.5;

			if (style.shadow?.enabled) {
				const { color, blur, offsetX, offsetY } = style.shadow;
				lines.push(
					`${p}NanoVGUtils.shadowRect(${f(x)}, ${f(boxY)}, ${f(boxSize)}, ${f(boxSize)}, radius = ${f(boxRadius)}, blur = ${f(Math.max(1, blur))}, shadowColor = ${c(color)}, offsetX = ${f(offsetX)}, offsetY = ${f(offsetY)})`
				);
			}
			if (checkedField) {
				lines.push(`${p}if (${checkedExpr}) {`);
				lines.push(
					`${p}    NanoVGUtils.roundrect(${f(x)}, ${f(boxY)}, ${f(boxSize)}, ${f(boxSize)}, ${f(boxRadius)}, ${c(accentColor)})`
				);
				if (style.fillType === 'solid') {
					lines.push(`${p}} else {`);
					lines.push(
						`${p}    NanoVGUtils.roundrect(${f(x)}, ${f(boxY)}, ${f(boxSize)}, ${f(boxSize)}, ${f(boxRadius)}, ${c(style.fillColor)})`
					);
				}
				lines.push(`${p}}`);
			} else if (checked) {
				lines.push(
					`${p}NanoVGUtils.roundrect(${f(x)}, ${f(boxY)}, ${f(boxSize)}, ${f(boxSize)}, ${f(boxRadius)}, ${c(accentColor)})`
				);
			} else if (style.fillType === 'solid') {
				lines.push(
					`${p}NanoVGUtils.roundrect(${f(x)}, ${f(boxY)}, ${f(boxSize)}, ${f(boxSize)}, ${f(boxRadius)}, ${c(style.fillColor)})`
				);
			}
			lines.push(
				`${p}NanoVGUtils.roundrectStroke(${f(x)}, ${f(boxY)}, ${f(boxSize)}, ${f(boxSize)}, ${f(boxRadius)}, ${f(borderWidth)}, ${borderColorExpr})`
			);
			if (checkedField && boxSize > 4) {
				const checkColor = c(contrastHex(accentColor));
				const checkWidth = Math.max(1.5, boxSize * 0.12);
				lines.push(`${p}if (${checkedExpr}) {`);
				lines.push(
					`${p}    NanoVGUtils.line(${f(x + boxSize * 0.25)}, ${f(boxY + boxSize * 0.52)}, ${f(x + boxSize * 0.44)}, ${f(boxY + boxSize * 0.72)}, ${f(checkWidth)}, ${checkColor})`
				);
				lines.push(
					`${p}    NanoVGUtils.line(${f(x + boxSize * 0.44)}, ${f(boxY + boxSize * 0.72)}, ${f(x + boxSize * 0.78)}, ${f(boxY + boxSize * 0.3)}, ${f(checkWidth)}, ${checkColor})`
				);
				lines.push(`${p}}`);
			} else if (!checkedField && checked && boxSize > 4) {
				const checkColor = c(contrastHex(accentColor));
				const checkWidth = Math.max(1.5, boxSize * 0.12);
				lines.push(
					`${p}NanoVGUtils.line(${f(x + boxSize * 0.25)}, ${f(boxY + boxSize * 0.52)}, ${f(x + boxSize * 0.44)}, ${f(boxY + boxSize * 0.72)}, ${f(checkWidth)}, ${checkColor})`
				);
				lines.push(
					`${p}NanoVGUtils.line(${f(x + boxSize * 0.44)}, ${f(boxY + boxSize * 0.72)}, ${f(x + boxSize * 0.78)}, ${f(boxY + boxSize * 0.3)}, ${f(checkWidth)}, ${checkColor})`
				);
			}
			if (label) {
				lines.push(
					`${p}${fontRef('Inter', 12, false)}.text("${escapeKotlin(label)}", ${f(x + boxSize + 8)}, ${f(y)}, ${f(Math.max(0, width - boxSize - 8))}, ${f(height)}, ${c(textColor)}, Alignment.CENTER_LEFT)`
				);
			}
		} else if (node.type === 'radio' && node.radioProps) {
			const { label, checked, accentColor, textColor } = node.radioProps;
			const size = Math.max(0, Math.min(height, 16, width));
			const cx = x + size / 2;
			const cy = y + height / 2;
			const borderFallback = style.border?.color ?? '#52525b';
			const checkedField = stateFor(node, 'Checked');
			const checkedExpr = checkedField ?? (checked ? 'true' : 'false');
			const borderColorExpr = checkedField
				? `(if (${checkedExpr}) ${c(accentColor)} else ${c(borderFallback)})`
				: c(checked ? accentColor : borderFallback);
			const borderWidth = Math.max(1, style.border?.width ?? 1.5);

			if (style.shadow?.enabled) {
				const { color, blur, offsetX, offsetY } = style.shadow;
				lines.push(
					`${p}NanoVGUtils.shadowRect(${f(x)}, ${f(y + (height - size) / 2)}, ${f(size)}, ${f(size)}, radius = ${f(size / 2)}, blur = ${f(Math.max(1, blur))}, shadowColor = ${c(color)}, offsetX = ${f(offsetX)}, offsetY = ${f(offsetY)})`
				);
			}
			if (checkedField) {
				lines.push(`${p}if (${checkedExpr}) {`);
				lines.push(
					`${p}    NanoVGUtils.circle(${f(cx)}, ${f(cy)}, ${f(size / 2)}, ${c(accentColor)})`
				);
				lines.push(
					`${p}    NanoVGUtils.circle(${f(cx)}, ${f(cy)}, ${f(Math.max(1.5, size * 0.22))}, ${c(contrastHex(accentColor))})`
				);
				lines.push(`${p}}`);
			} else if (checked) {
				lines.push(
					`${p}NanoVGUtils.circle(${f(cx)}, ${f(cy)}, ${f(size / 2)}, ${c(accentColor)})`
				);
				lines.push(
					`${p}NanoVGUtils.circle(${f(cx)}, ${f(cy)}, ${f(Math.max(1.5, size * 0.22))}, ${c(contrastHex(accentColor))})`
				);
			}
			lines.push(
				`${p}NanoVGUtils.circle(${f(cx)}, ${f(cy)}, ${f(Math.max(0, size / 2 - borderWidth / 2))}, ${f(borderWidth)}, ${borderColorExpr})`
			);
			if (label) {
				lines.push(
					`${p}${fontRef('Inter', 12, false)}.text("${escapeKotlin(label)}", ${f(x + size + 8)}, ${f(y)}, ${f(Math.max(0, width - size - 8))}, ${f(height)}, ${c(textColor)}, Alignment.CENTER_LEFT)`
				);
			}
		} else if (node.type === 'input' && node.inputProps) {
			const { value, placeholder, textColor, placeholderColor } = node.inputProps;
			const textField = stateFor(node, 'Text');
			if (textField) {
				const textExpr = `(if (${textField}.isEmpty()) "${escapeKotlin(placeholder)}" else ${textField})`;
				const colorExpr = `(if (${textField}.isEmpty()) ${c(placeholderColor)} else ${c(textColor)})`;
				lines.push(
					`${p}${fontRef('Inter', 12, false)}.text(${textExpr}, ${f(x + 10)}, ${f(y)}, ${f(Math.max(0, width - 20))}, ${f(height)}, ${colorExpr}, Alignment.CENTER_LEFT)`
				);
			} else if (value || placeholder) {
				const text = value || placeholder;
				lines.push(
					`${p}${fontRef('Inter', 12, false)}.text("${escapeKotlin(text)}", ${f(x + 10)}, ${f(y)}, ${f(Math.max(0, width - 20))}, ${f(height)}, ${c(value ? textColor : placeholderColor)}, Alignment.CENTER_LEFT)`
				);
			}
		} else if (node.type === 'dropdown' && node.dropdownProps) {
			const { value, placeholder, textColor, placeholderColor, chevronColor } =
				node.dropdownProps;
			const textField = stateFor(node, 'Text');
			if (textField) {
				const textExpr = `(if (${textField}.isEmpty()) "${escapeKotlin(placeholder)}" else ${textField})`;
				const colorExpr = `(if (${textField}.isEmpty()) ${c(placeholderColor)} else ${c(textColor)})`;
				lines.push(
					`${p}${fontRef('Inter', 12, false)}.text(${textExpr}, ${f(x + 10)}, ${f(y)}, ${f(Math.max(0, width - 32))}, ${f(height)}, ${colorExpr}, Alignment.CENTER_LEFT)`
				);
			} else if (value || placeholder) {
				const text = value || placeholder;
				lines.push(
					`${p}${fontRef('Inter', 12, false)}.text("${escapeKotlin(text)}", ${f(x + 10)}, ${f(y)}, ${f(Math.max(0, width - 32))}, ${f(height)}, ${c(value ? textColor : placeholderColor)}, Alignment.CENTER_LEFT)`
				);
			}
			const ccx = x + width - 14;
			const ccy = y + height / 2;
			const chevron = Math.min(8, height * 0.4);
			lines.push(
				`${p}NanoVGUtils.triangle(${f(ccx - chevron / 2)}, ${f(ccy - chevron / 4)}, ${f(ccx + chevron / 2)}, ${f(ccy - chevron / 4)}, ${f(ccx)}, ${f(ccy + chevron / 4)}, ${c(chevronColor)})`
			);
		} else if (node.type === 'keybind' && node.keybindProps) {
			const { label, keyLabel, labelColor, keyColor, keyTextColor, showLabel } =
				node.keybindProps;
			const keyField = stateFor(node, 'Key');
			const keyExpr = keyField ?? `"${escapeKotlin(keyLabel)}"`;
			const capHeight = clamp(height, 12, 18);
			const capY = y + (height - capHeight) / 2;
			const capWidthExpr = `minOf(${f(Math.max(1, width))}, maxOf(18f, ${keyExpr}.length * 6f + 10f))`;
			const capXExpr = showLabel
				? `${f(x + width)} - (${capWidthExpr})`
				: `${f(x)} + (${f(width)} - (${capWidthExpr})) / 2f`;
			const keyTextExpr = `(if (${keyExpr}.isEmpty()) "?" else ${keyExpr})`;
			if (showLabel && label) {
				lines.push(
					`${p}${fontRef('Inter', 12, false)}.text("${escapeKotlin(label)}", ${f(x)}, ${f(y)}, ${f(width)} - (${capWidthExpr}) - 8f, ${f(height)}, ${c(labelColor)}, Alignment.CENTER_LEFT)`
				);
			}
			lines.push(
				`${p}NanoVGUtils.roundrect(${capXExpr}, ${f(capY)}, ${capWidthExpr}, ${f(capHeight)}, ${f(Math.min(4, capHeight / 3))}, ${c(keyColor)})`
			);
			lines.push(
				`${p}${fontRef('Inter', 10, true)}.text(${keyTextExpr}, ${capXExpr}, ${f(capY)}, ${capWidthExpr}, ${f(capHeight)}, ${c(keyTextColor)}, Alignment.CENTER)`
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
			const valueExpr = valueField ?? f(value);
			const offsetExpr = `(maxOf(0f, ${f(trackLength)} - ${f(thumbLength)}) * (${valueExpr}).coerceIn(0f, 100f) / 100f)`;
			const radius = Math.min(thickness / 2, 4);
			if (vertical) {
				lines.push(
					`${p}NanoVGUtils.roundrect(${f(x)}, ${f(y)} + (${offsetExpr}), ${f(thickness)}, ${f(thumbLength)}, ${f(radius)}, ${c(thumbColor)})`
				);
			} else {
				lines.push(
					`${p}NanoVGUtils.roundrect(${f(x)} + (${offsetExpr}), ${f(y)}, ${f(thumbLength)}, ${f(thickness)}, ${f(radius)}, ${c(thumbColor)})`
				);
			}
		} else if (node.type === 'tabs' && node.tabsProps) {
			const labels = parseTabLabels(node.tabsProps.items);
			const layout = layoutTabs(width, height, labels);
			if (layout) {
				const indexField = stateFor(node, 'Index');
				const active = clamp(node.tabsProps.activeIndex, 0, Math.max(0, labels.length - 1));
				const activeExpr = indexField ?? String(active);
				const activeFill = c(node.tabsProps.activeFillColor);
				const activeBorder = c(node.tabsProps.activeBorderColor);
				const activeText = c(node.tabsProps.activeTextColor);
				const inactiveText = c(node.tabsProps.textColor);
				const font = fontRef('Inter', layout.fontSize, true);

				labels.forEach((label, index) => {
					const item = layout.items[index];
					const itemX = x + item.x;
					const itemY = y + layout.padding;
					lines.push(`${p}if (${activeExpr} == ${index}) {`);
					lines.push(
						`${p}    NanoVGUtils.roundrect(${f(itemX)}, ${f(itemY)}, ${f(item.width)}, ${f(layout.itemHeight)}, ${f(layout.itemHeight / 2)}, ${activeFill})`
					);
					lines.push(
						`${p}    NanoVGUtils.roundrectStroke(${f(itemX)}, ${f(itemY)}, ${f(item.width)}, ${f(layout.itemHeight)}, ${f(layout.itemHeight / 2)}, 1f, ${activeBorder})`
					);
					lines.push(
						`${p}    ${font}.text("${escapeKotlin(label)}", ${f(itemX)}, ${f(itemY)}, ${f(item.width)}, ${f(layout.itemHeight)}, ${activeText}, Alignment.CENTER)`
					);
					lines.push(`${p}} else {`);
					lines.push(
						`${p}    ${font}.text("${escapeKotlin(label)}", ${f(itemX)}, ${f(itemY)}, ${f(item.width)}, ${f(layout.itemHeight)}, ${inactiveText}, Alignment.CENTER)`
					);
					lines.push(`${p}}`);
				});
			}
		} else if (node.type === 'searchBar' && node.searchBarProps) {
			const { value, placeholder, textColor, placeholderColor, iconColor, showIcon } =
				node.searchBarProps;
			const fontSize = Math.min(16, Math.max(10, height * 0.46));
			const iconSize = Math.min(8, Math.max(4, height * 0.34));
			const iconCx = x + 14;
			const iconCy = y + height / 2;
			const iconRadius = iconSize / 2;
			const textField = stateFor(node, 'Text');

			if (showIcon) {
				lines.push(
					`${p}NanoVGUtils.circle(${f(iconCx)}, ${f(iconCy - 0.5)}, ${f(iconRadius)}, ${f(Math.max(1, height * 0.05))}, ${c(iconColor)})`
				);
				lines.push(
					`${p}NanoVGUtils.line(${f(iconCx + iconRadius * 0.72)}, ${f(iconCy + iconRadius * 0.22)}, ${f(iconCx + iconRadius * 1.45)}, ${f(iconCy + iconRadius * 0.95)}, ${f(Math.max(1, height * 0.05))}, ${c(iconColor)})`
				);
			}

			const left = x + (showIcon ? 26 : 12);
			const textWidth = Math.max(0, x + width - left - 12);
			const font = fontRef('Inter', fontSize, false);
			if (textField) {
				const textExpr = `(if (${textField}.isEmpty()) "${escapeKotlin(placeholder)}" else ${textField})`;
				const colorExpr = `(if (${textField}.isEmpty()) ${c(placeholderColor)} else ${c(textColor)})`;
				lines.push(
					`${p}${font}.text(${textExpr}, ${f(left)}, ${f(y)}, ${f(textWidth)}, ${f(height)}, ${colorExpr}, Alignment.CENTER_LEFT)`
				);
			} else if (value || placeholder) {
				const text = value || placeholder;
				lines.push(
					`${p}${font}.text("${escapeKotlin(text)}", ${f(left)}, ${f(y)}, ${f(textWidth)}, ${f(height)}, ${c(value ? textColor : placeholderColor)}, Alignment.CENTER_LEFT)`
				);
			}
		} else if (node.type === 'moduleRow' && node.moduleRowProps) {
			const { label, enabled, expanded, textColor, accentColor, chevronColor, showChevron } =
				node.moduleRowProps;
			const checkedField = stateFor(node, 'Checked');
			const checkedExpr = checkedField ?? (enabled ? 'true' : 'false');
			const labelColorExpr = checkedField
				? `(if (${checkedExpr}) ${c(accentColor)} else ${c(textColor)})`
				: c(enabled ? accentColor : textColor);
			const fontSize = Math.min(13, Math.max(9, height * 0.38));
			const arrowPadding = 14;
			const labelWidth = Math.max(0, width - (showChevron ? arrowPadding + 14 : 12));

			if (label) {
				lines.push(
					`${p}${fontRef('Inter', fontSize, false)}.text("${escapeKotlin(label)}", ${f(x + 10)}, ${f(y)}, ${f(labelWidth)}, ${f(height)}, ${labelColorExpr}, Alignment.CENTER_LEFT)`
				);
			}

			if (showChevron && width > 24) {
				const size = Math.min(7, Math.max(3, height * 0.2));
				const cx = x + width - arrowPadding;
				const cy = y + height / 2;
				const x1 = expanded ? cx - size / 2 : cx - size / 4;
				const y1 = expanded ? cy - size / 4 : cy - size / 2;
				const x2 = expanded ? cx : cx + size / 4;
				const y2 = expanded ? cy + size / 4 : cy;
				const x3 = expanded ? cx + size / 2 : cx - size / 4;
				const y3 = expanded ? cy - size / 4 : cy + size / 2;
				lines.push(
					`${p}NanoVGUtils.line(${f(x1)}, ${f(y1)}, ${f(x2)}, ${f(y2)}, 1.4f, ${c(chevronColor)})`
				);
				lines.push(
					`${p}NanoVGUtils.line(${f(x2)}, ${f(y2)}, ${f(x3)}, ${f(y3)}, 1.4f, ${c(chevronColor)})`
				);
			}
		} else if (node.type === 'colorSwatch' && node.colorSwatchProps) {
			const { label, color, valueText, textColor, valueColor, showValue } =
				node.colorSwatchProps;
			const swatchHeight = Math.max(10, height - 8);
			const swatchWidth = Math.min(30, swatchHeight * 1.35);
			const swatchX = x + width - swatchWidth - 6;
			const swatchY = y + (height - swatchHeight) / 2;
			const valueTextWidth = showValue ? Math.min(72, width * 0.36) : 0;
			const labelWidth = Math.max(0, swatchX - x - 16 - valueTextWidth);

			if (label) {
				lines.push(
					`${p}${fontRef('Inter', 12, false)}.text("${escapeKotlin(label)}", ${f(x + 10)}, ${f(y)}, ${f(labelWidth)}, ${f(height)}, ${c(textColor)}, Alignment.CENTER_LEFT)`
				);
			}
			if (showValue) {
				const value = valueText || color.toUpperCase();
				lines.push(
					`${p}${fontRef('Inter', 10, true)}.text("${escapeKotlin(value)}", ${f(swatchX - 6 - valueTextWidth)}, ${f(y)}, ${f(valueTextWidth)}, ${f(height)}, ${c(valueColor)}, Alignment.CENTER_RIGHT)`
				);
			}
			lines.push(
				`${p}NanoVGUtils.roundrect(${f(swatchX)}, ${f(swatchY)}, ${f(swatchWidth)}, ${f(swatchHeight)}, 3f, ${c(color)})`
			);
			lines.push(
				`${p}NanoVGUtils.roundrectStroke(${f(swatchX)}, ${f(swatchY)}, ${f(swatchWidth)}, ${f(swatchHeight)}, 3f, 1f, ${c('#ffffff29')})`
			);
		} else if (node.type === 'circle') {
			const radius = Math.min(width, height) / 2;
			if (radius > 0) {
				const cx = x + width / 2;
				const cy = y + height / 2;
				if (style.fillType !== 'none' && style.shadow?.enabled) {
					const { color, blur, offsetX, offsetY } = style.shadow;
					lines.push(
						`${p}NanoVGUtils.shadowCircle(${f(cx)}, ${f(cy)}, ${f(radius)}, ${f(Math.max(1, blur))}, ${c(color)}, ${f(offsetX)}, ${f(offsetY)})`
					);
				}
				if (style.fillType === 'gradient' && style.gradient) {
					const gradient = style.gradient;
					if (gradient.type === 'radial') {
						lines.push(`${p}// Radial gradients fall back to the start colour.`);
						lines.push(
							`${p}NanoVGUtils.circle(${f(cx)}, ${f(cy)}, ${f(radius)}, ${c(gradient.startColor)})`
						);
					} else {
						const degrees = (((gradient.angle ?? 90) % 360) + 360) % 360;
						const radians = (degrees * Math.PI) / 180;
						const horizontal =
							Math.abs(Math.cos(radians)) >= Math.abs(Math.sin(radians));
						const reverse = horizontal
							? degrees > 90 && degrees < 270
							: degrees > 180;
						const start = reverse ? gradient.endColor : gradient.startColor;
						const end = reverse ? gradient.startColor : gradient.endColor;
						lines.push(
							`${p}NanoVGUtils.gradientCircle(${f(cx)}, ${f(cy)}, ${f(radius)}, intArrayOf(${c(start)}, ${c(end)}), ${horizontal ? 'false' : 'true'})`
						);
					}
				} else if (style.fillType === 'solid') {
					lines.push(
						`${p}NanoVGUtils.circle(${f(cx)}, ${f(cy)}, ${f(radius)}, ${c(style.fillColor)})`
					);
				}
				if (style.border?.enabled && style.border.width > 0) {
					lines.push(
						`${p}NanoVGUtils.circle(${f(cx)}, ${f(cy)}, ${f(radius)}, ${f(style.border.width)}, ${c(style.border.color)})`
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
				`${p}NanoVGUtils.line(${f(x0)}, ${f(y0)}, ${f(x1)}, ${f(y1)}, ${f(Math.max(0.1, line.thickness))}, ${c(line.color)})`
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
					lines.push(`${p}// Triangles use the gradient start colour.`);
				}
				const fill = style.fillType === 'gradient' ? (style.gradient?.startColor ?? style.fillColor) : style.fillColor;
				lines.push(
					`${p}NanoVGUtils.triangle(${f(ax)}, ${f(ay)}, ${f(bx)}, ${f(by)}, ${f(cx)}, ${f(cy)}, ${c(fill)})`
				);
			}
			if (style.border?.enabled && style.border.width > 0) {
				const color = c(style.border.color);
				const strokeWidth = f(style.border.width);
				lines.push(
					`${p}NanoVGUtils.line(${f(ax)}, ${f(ay)}, ${f(bx)}, ${f(by)}, ${strokeWidth}, ${color})`
				);
				lines.push(
					`${p}NanoVGUtils.line(${f(bx)}, ${f(by)}, ${f(cx)}, ${f(cy)}, ${strokeWidth}, ${color})`
				);
				lines.push(
					`${p}NanoVGUtils.line(${f(cx)}, ${f(cy)}, ${f(ax)}, ${f(ay)}, ${strokeWidth}, ${color})`
				);
			}
		} else if (node.type === 'rangeProgress' && node.rangeProgressProps) {
			const { start, end, barColor } = node.rangeProgressProps;
			const startExpr = Math.min(100, Math.max(0, start));
			const endExpr = Math.min(100, Math.max(startExpr, end));
			const radius = Math.max(0, Math.min(height / 2, style.radius[0] ?? height / 2));
			const trackColor =
				style.fillType === 'none' ? c('#00000000') : c(style.fillColor);
			lines.push(
				`${p}NanoVGUtils.rangeProgressRoundRect(${f(x)}, ${f(y)}, ${f(width)}, ${f(height)}, ${f(radius)}, ${f((width * startExpr) / 100)}, ${f((width * endExpr) / 100)}, ${trackColor}, ${c(barColor)})`
			);
		} else if (node.type === 'glass' && node.glassProps) {
			const { blurRadius, tintColor, borderColor, strokeWidth } = node.glassProps;
			const radius = Math.max(0, style.radius[0] ?? 0);
			lines.push(
				`${p}NanoVGUtils.glass(${f(x)}, ${f(y)}, ${f(width)}, ${f(height)}, ${f(radius)}, ${f(blurRadius)}, ${c(tintColor)}, ${c(borderColor)}, ${f(strokeWidth)})`
			);
		} else if (node.type === 'concaveCorner' && node.concaveCornerProps) {
			const { corner, color } = node.concaveCornerProps;
			const radius = Math.min(width, height);
			if (radius > 0) {
				let cornerX = x + width;
				let cornerY = y + height;
				if (corner === 'topRight') {
					cornerX = x;
					cornerY = y + height;
				} else if (corner === 'bottomLeft') {
					cornerX = x + width;
					cornerY = y;
				} else if (corner === 'bottomRight') {
					cornerX = x;
					cornerY = y;
				}
				const cornerRef: Record<typeof corner, string> = {
					topLeft: 'TOP_LEFT',
					topRight: 'TOP_RIGHT',
					bottomLeft: 'BOTTOM_LEFT',
					bottomRight: 'BOTTOM_RIGHT',
				};
				lines.push(
					`${p}NanoVGUtils.concaveFillet(${f(cornerX)}, ${f(cornerY)}, ${f(radius)}, NanoVGUtils.ConcaveCorner.${cornerRef[corner]}, ${c(color)})`
				);
			}
		}

		// 5. Text content (NVGFont parses § formatting itself)
		if (node.type === 'text' && textProps) {
			const contentLines = String(textProps.content ?? '').split('\n');
			const lineHeight = textProps.fontSize * (textProps.lineHeight ?? 1.2);
			const blockHeight = textProps.fontSize + (contentLines.length - 1) * lineHeight;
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
			const font = fontRef(
				textProps.fontFamily,
				textProps.fontSize,
				textProps.fontWeight === 'bold'
			);
			const alignment = alignmentRef(textProps.textAlign);
			const shadowColor = hexToAwtRgb('#000000a6', alpha);

			contentLines.forEach((line, index) => {
				if (!line) return;
				const boxY = top + index * lineHeight;
				if (textProps.hasShadow) {
					lines.push(
						`${p}${font}.text("${escapeKotlin(line)}", ${f(x)}, ${f(boxY + 1)}, ${f(width)}, ${f(lineHeight)}, ${shadowColor}, Alignment.${alignment})`
					);
				}
				lines.push(
					`${p}${font}.text("${escapeKotlin(line)}", ${f(x)}, ${f(boxY)}, ${f(width)}, ${f(lineHeight)}, ${c(textProps.textColor)}, Alignment.${alignment})`
				);
			});
		}

		if (node.style.mask?.enabled) {
			lines.push(`${p}// Reveal mask (${node.style.mask.shape}, inset ${node.style.mask.inset}px, feather ${node.style.mask.feather ?? 0}px) is preview-only.`);
		}
		if (node.clipContent && node.children.length > 0 && activeClip) {
			lines.push(`${p}// Clip children to this container.`);
			lines.push(scissorCall(p, activeClip));
			for (const child of node.children) {
				renderNode(child, bodyLevel + 1, alpha, activeClip, childAnimAlpha);
			}
			if (clip) lines.push(scissorCall(p, clip));
			else lines.push(`${p}NanoVGUtils.resetScissor();`);
		} else {
			for (const child of node.children) {
				renderNode(child, bodyLevel + 1, alpha, clip, childAnimAlpha);
			}
		}

		if (animation) {
			lines.push(`${indent(level)}}`);
		}
	}

	for (const rootNode of nodes) {
		renderNode(rootNode, 2, 1, null);
	}

	lines.push('    }');
	if (keyframeFields.length > 0) {
		const renderLine =
			'    fun render(mouseX: Int, mouseY: Int, partialTicks: Float) {';
		const index = lines.indexOf(renderLine);
		if (index >= 0) lines.splice(index, 0, ...keyframeFields, '');
	}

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

	// Drag helpers keep click and drag logic in one place.
	for (const control of draggables) {
		const node = control.node;
		lines.push(`    private fun drag_${control.field}(position: Int) {`);
		if (node.type === 'slider' && node.sliderProps) {
			const { min, max, step } = node.sliderProps;
			const lo = Math.min(min, max);
			const hi = Math.max(min, max);
			const range = Math.max(0.0001, hi - lo);
			lines.push(
				`        val ratio = ((position - ${Math.round(node.transform.x)}) / ${f(Math.max(1, node.transform.width))}).coerceIn(0f, 1f)`
			);
			lines.push(`        val raw = ${f(lo)} + ratio * ${f(range)}`);
			const stepValue = step ?? 0;
			if (stepValue > 0) {
				lines.push(
					`        val stepped = ${f(lo)} + Math.round((raw - ${f(lo)}) / ${f(stepValue)}) * ${f(stepValue)}`
				);
				lines.push(`        this.${control.field} = stepped.coerceIn(${f(lo)}, ${f(hi)})`);
			} else {
				lines.push(`        this.${control.field} = raw.coerceIn(${f(lo)}, ${f(hi)})`);
			}
		} else if (node.type === 'scrollbar') {
			const vertical = node.scrollbarProps?.orientation !== 'horizontal';
			const start = vertical ? node.transform.y : node.transform.x;
			const length = vertical ? node.transform.height : node.transform.width;
			lines.push(
				`        val ratio = ((position - ${Math.round(start)}) / ${f(Math.max(1, length))}).coerceIn(0f, 1f)`
			);
			lines.push(`        this.${control.field} = ratio * 100f`);
		}
		lines.push(
			`        notifyChanged("${escapeKotlin(node.id)}", false, this.${control.field}, "")`
		);
		lines.push('    }');
		lines.push('');
	}

	lines.push('    fun mouseClicked(mouseX: Int, mouseY: Int, button: Int): Boolean {');
	lines.push('        if (button != 0) return false');
	lines.push('        this.focusedInputId = null');
	lines.push('        this.listeningKeybindId = null');
	// On-click animations fire when their trigger element is clicked, even
	// when that element is not itself a control or button. Checked before
	// the controls so a trigger button still toggles and plays together.
	if (clickBindings.length > 0) {
		const nodeById = new Map<string, UINode>();
		const indexNodes = (list: UINode[]) => {
			for (const node of list) {
				nodeById.set(node.id, node);
				indexNodes(node.children);
			}
		};
		indexNodes(nodes);
		for (const [sourceId, fields] of clickStartsBySource) {
			const source = nodeById.get(sourceId);
			if (!source) continue;
			const { x, y, width, height } = source.transform;
			lines.push(
				`        if (mouseX >= ${Math.round(x)} && mouseX <= ${Math.round(x + width)} && mouseY >= ${Math.round(y)} && mouseY <= ${Math.round(y + height)}) {`
			);
			for (const field of fields) {
				lines.push(`            this.${field} = System.currentTimeMillis()`);
			}
			lines.push('        }');
		}
	}
	for (const target of hitTargets) {
		lines.push(`        if (${hitCondition(target, 'mouseX', 'mouseY')}) {`);
		if (target.kind === 'action') {
			lines.push(
				`            notifyChanged("${escapeKotlin(target.node.id)}", false, 0f, "")`
			);
		} else {
			const id = escapeKotlin(target.node.id);
			if (target.node.type === 'switch' || target.node.type === 'checkbox') {
				lines.push(`            this.${target.field} = !this.${target.field}`);
				lines.push(`            notifyChanged("${id}", this.${target.field}, 0f, "")`);
			} else if (target.node.type === 'moduleRow') {
				lines.push(`            this.${target.field} = !this.${target.field}`);
				lines.push(`            notifyChanged("${id}", this.${target.field}, 0f, "")`);
			} else if (target.node.type === 'radio') {
				lines.push(`            this.${target.field} = true`);
				for (const sibling of target.siblings) {
					lines.push(`            if (this.${sibling.field}) {`);
					lines.push(`                this.${sibling.field} = false`);
					lines.push(
						`                notifyChanged("${escapeKotlin(sibling.id)}", false, 0f, "")`
					);
					lines.push('            }');
				}
				lines.push(`            notifyChanged("${id}", true, 0f, "")`);
			} else if (target.node.type === 'slider' || target.node.type === 'scrollbar') {
				lines.push(`            this.draggingControlId = "${id}"`);
				lines.push(`            this.drag_${target.field}(${axisOf(target)})`);
			} else if (target.node.type === 'input') {
				lines.push(`            this.focusedInputId = "${id}"`);
				lines.push(
					`            notifyChanged("${id}", false, 0f, this.${target.field})`
				);
			} else if (target.node.type === 'searchBar') {
				lines.push(`            this.focusedInputId = "${id}"`);
				lines.push(
					`            notifyChanged("${id}", false, 0f, this.${target.field})`
				);
			} else if (target.node.type === 'tabs' && target.node.tabsProps) {
				const labels = parseTabLabels(target.node.tabsProps.items);
				const layout = layoutTabs(
					target.node.transform.width,
					target.node.transform.height,
					labels
				);
				if (layout) {
					lines.push('            val tabIndex = when {');
					layout.items.forEach((item, index) => {
						if (index < layout.items.length - 1) {
							lines.push(
								`                mouseX <= ${Math.round(target.node.transform.x + item.x + item.width)} -> ${index}`
							);
						}
					});
					lines.push(`                else -> ${layout.items.length - 1}`);
					lines.push('            }');
					lines.push(`            this.${target.field} = tabIndex`);
					lines.push(`            notifyChanged("${id}", false, tabIndex.toFloat(), "")`);
				}
			} else if (target.node.type === 'dropdown') {
				lines.push(
					`            notifyChanged("${id}", false, 0f, this.${target.field})`
				);
			} else if (target.node.type === 'keybind') {
				lines.push(`            this.listeningKeybindId = "${id}"`);
			}
		}
		lines.push('            return true');
		lines.push('        }');
	}
	lines.push('        return false');
	lines.push('    }');
	lines.push('');

	lines.push('    fun mouseDragged(mouseX: Int, mouseY: Int, button: Int): Boolean {');
	lines.push('        if (button != 0) return false');
	lines.push('        when (this.draggingControlId) {');
	for (const control of draggables) {
		lines.push(`            "${escapeKotlin(control.node.id)}" -> {`);
		lines.push(`                this.drag_${control.field}(${axisOf(control)})`);
		lines.push('                return true');
		lines.push('            }');
	}
	lines.push('        }');
	lines.push('        return false');
	lines.push('    }');
	lines.push('');

	lines.push('    fun mouseReleased(mouseX: Int, mouseY: Int, button: Int) {');
	lines.push('        this.draggingControlId = null');
	lines.push('    }');
	lines.push('');

	lines.push('    fun mouseScrolled(mouseX: Int, mouseY: Int, delta: Int): Boolean {');
	for (const control of scrollbars) {
		const id = escapeKotlin(control.node.id);
		lines.push(`        if (${hitCondition(control, 'mouseX', 'mouseY')}) {`);
		lines.push(
			`            this.${control.field} = (this.${control.field} + (if (delta > 0) -5f else 5f)).coerceIn(0f, 100f)`
		);
		lines.push(`            notifyChanged("${id}", false, this.${control.field}, "")`);
		lines.push('            return true');
		lines.push('        }');
	}
	lines.push('        return false');
	lines.push('    }');
	lines.push('');

	lines.push('    fun keyTyped(typedChar: Char, keyCode: Int): Boolean {');
	if (keybinds.length > 0) {
		lines.push('        if (this.listeningKeybindId != null) {');
		lines.push('            if (keyCode != 1) {');
		lines.push('                val keyName = Keyboard.getKeyName(keyCode) ?: ""');
		lines.push('                when (this.listeningKeybindId) {');
		for (const control of keybinds) {
			const id = escapeKotlin(control.node.id);
			lines.push(`                    "${id}" -> {`);
			lines.push(`                        this.${control.field} = keyName`);
			lines.push(`                        notifyChanged("${id}", false, 0f, keyName)`);
			lines.push('                    }');
		}
		lines.push('                }');
		lines.push('            }');
		lines.push('            this.listeningKeybindId = null');
		lines.push('            return true');
		lines.push('        }');
	}
	if (inputs.length > 0) {
		lines.push('        if (this.focusedInputId != null) {');
		lines.push('            when (this.focusedInputId) {');
		for (const control of inputs) {
			const id = escapeKotlin(control.node.id);
			lines.push(`                "${id}" -> {`);
			lines.push('                    if (keyCode == 14) {');
			lines.push(`                        this.${control.field} = this.${control.field}.dropLast(1)`);
			lines.push(
				`                        notifyChanged("${id}", false, 0f, this.${control.field})`
			);
			lines.push('                        return true');
			lines.push('                    }');
			lines.push('                    if (keyCode == 28 || keyCode == 1) {');
			lines.push('                        this.focusedInputId = null');
			lines.push('                        return true');
			lines.push('                    }');
			lines.push("                    if (typedChar >= ' ' && typedChar != '\\u007f') {");
			lines.push(`                        this.${control.field} += typedChar`);
			lines.push(
				`                        notifyChanged("${id}", false, 0f, this.${control.field})`
			);
			lines.push('                        return true');
			lines.push('                    }');
			lines.push('                }');
		}
		lines.push('            }');
		lines.push('            return true');
		lines.push('        }');
	}
	lines.push('        return false');
	lines.push('    }');

	lines.push('}');
	lines.push('');
	return lines.join('\n');
}
