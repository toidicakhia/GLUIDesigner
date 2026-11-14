import { describe, it, expect } from 'bun:test';
import { generateKotlinNanoVG } from '../src/lib/codegen/kotlinNanoVG';
import { createAnimation } from '../src/lib/utils/animation';
import { createNode } from '../src/lib/utils/nodeFactory';

describe('Codegen Kotlin/NanoVG Animations & Keyframes', () => {
	it('emits keyframe arrays and runtime helpers for keyframed animation', () => {
		const node = createNode('panel');
		node.name = 'AnimatedPanel';
		const anim = createAnimation({ duration: 500, delay: 50 });
		anim.tracks = {
			opacity: [
				{ id: '1', time: 0, value: 0, easing: 'easeOutCubic' },
				{ id: '2', time: 500, value: 1, easing: 'easeOutCubic' },
			],
			x: [
				{ id: '3', time: 0, value: 0, easing: 'linear' },
				{ id: '4', time: 500, value: 50, easing: 'linear' },
			],
			scale: [
				{ id: '5', time: 0, value: 0.8, easing: 'easeInOutQuad' },
				{ id: '6', time: 500, value: 1.2, easing: 'easeInOutQuad' },
			],
		};
		node.animation = anim;

		const code = generateKotlinNanoVG([node], {
			screenName: 'TestScreen',
			packageName: 'net.bloom.client.ui.screens',
		});

		// 1. Should import Easing
		expect(code).toContain('import net.bloom.client.utils.animations.Easing');

		// 2. Should emit animationStart variable and restartAnimations()
		expect(code).toContain('private var animationStart = System.currentTimeMillis()');
		expect(code).toContain('fun restartAnimations()');

		// 3. Should emit helper functions animationElapsed and keyframe
		expect(code).toContain('private fun animationElapsed(delayMs: Int, durationMs: Int, loop: Boolean): Float');
		expect(code).toContain('private fun keyframe(time: Float, times: FloatArray, values: FloatArray, easings: Array<Easing>): Float');

		// 4. Should emit track arrays for opacity, x, scale
		expect(code).toContain('Times = floatArrayOf(0f, 500f)');
		expect(code).toContain('Values = floatArrayOf(0f, 1f)');
		expect(code).toContain('Easings = arrayOf(Easing.EASE_OUT_CUBIC, Easing.EASE_OUT_CUBIC)');

		// 5. Should emit runtime calls inside render
		expect(code).toContain('this.animationElapsed(50, 500, false)');
		expect(code).toContain('this.keyframe(');
		expect(code).toContain('NanoVGUtils.translate(');
		expect(code).toContain('NanoVGUtils.scale(');
		expect(code).toContain('NanoVGUtils.alpha(');
	});

	it('emits preset animation progress and easing when tracks are absent', () => {
		const node = createNode('panel');
		node.name = 'PresetPanel';
		const anim = createAnimation({ preset: 'fade', duration: 400, delay: 0 });
		delete anim.tracks; // Preset without tracks
		node.animation = anim;

		const code = generateKotlinNanoVG([node], {
			screenName: 'PresetScreen',
			packageName: 'net.bloom.client.ui.screens',
		});

		expect(code).toContain('private fun animationProgress(delayMs: Int, durationMs: Int, loop: Boolean): Float');
		expect(code).toContain('this.animationProgress(0, 400, false)');
		expect(code).toContain('Easing.EASE_OUT_CUBIC.easing(');
	});
});
