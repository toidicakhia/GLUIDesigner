import { describe, it, expect } from 'bun:test';
import {
	createAnimation,
	presetTracks,
	hasAnimationTracks,
	keyframeCount,
	isCustomAnimation,
	sampleTrackValue,
	sampleAnimationProperty,
	animationTransform,
	nodeAnimationTime,
	collectClickTriggers,
	clickTriggerSourceId,
	clampKeyframeTimes,
	sanitizeAnimation,
	clampAnimationValue,
	animationPropertyDisplay,
	animationPropertyFromDisplay,
	createKeyframeId,
	ANIMATION_PRESETS,
	ANIMATION_TRIGGERS,
	ANIMATION_EASINGS,
	ANIMATION_DIRECTIONS,
	ANIMATION_PROPERTIES,
	animationProperty,
	applyAnimationPreset,
	createKeyframe,
	tracksToKeyframes,
	keyframesToTracks,
	presetKeyframes,
} from '../src/lib/utils/animation';
import type { NodeAnimation, AnimationProperty, AnimationKeyframe } from '../src/lib/types/schema';

describe('Keyframe ID and Values', () => {
	it('creates valid, unique keyframe IDs', () => {
		const id1 = createKeyframeId();
		const id2 = createKeyframeId();
		expect(id1.startsWith('kf-')).toBe(true);
		expect(id2.startsWith('kf-')).toBe(true);
		expect(id1).not.toBe(id2);
	});

	it('clamps values correctly for all property types', () => {
		// opacity: [0, 1]
		expect(clampAnimationValue('opacity', -0.5)).toBe(0);
		expect(clampAnimationValue('opacity', 0.75)).toBe(0.75);
		expect(clampAnimationValue('opacity', 1.5)).toBe(1);
		expect(clampAnimationValue('opacity', NaN)).toBe(1); // identity fallback

		// scale: [0.05, 4]
		expect(clampAnimationValue('scale', 0.01)).toBe(0.05);
		expect(clampAnimationValue('scale', 2.5)).toBe(2.5);
		expect(clampAnimationValue('scale', 5)).toBe(4);
		expect(clampAnimationValue('scale', NaN)).toBe(1);

		// x: [-10000, 10000]
		expect(clampAnimationValue('x', -20000)).toBe(-10000);
		expect(clampAnimationValue('x', 50)).toBe(50);
		expect(clampAnimationValue('x', 20000)).toBe(10000);
		expect(clampAnimationValue('x', NaN)).toBe(0);

		// rotation: [-3600, 3600]
		expect(clampAnimationValue('rotation', 720)).toBe(720);
		expect(clampAnimationValue('rotation', -4000)).toBe(-3600);
		expect(clampAnimationValue('rotation', 4000)).toBe(3600);
	});

	it('converts display values to internal and back', () => {
		// opacity
		expect(animationPropertyDisplay('opacity', 0.85)).toBe(85);
		expect(animationPropertyFromDisplay('opacity', 85)).toBe(0.85);

		// scale
		expect(animationPropertyDisplay('scale', 1.25)).toBe(125);
		expect(animationPropertyFromDisplay('scale', 125)).toBe(1.25);

		// x, y, rotation
		expect(animationPropertyDisplay('x', 12.3456)).toBe(12.35);
		expect(animationPropertyFromDisplay('x', 12.35)).toBe(12.35);
		expect(animationPropertyDisplay('rotation', 90)).toBe(90);
		expect(animationPropertyFromDisplay('rotation', 90)).toBe(90);
	});

	it('retrieves property metadata', () => {
		const op = animationProperty('opacity');
		expect(op.unit).toBe('%');
		expect(op.identity).toBe(1);
		expect(op.min).toBe(0);
		expect(op.max).toBe(1);

		const rot = animationProperty('rotation');
		expect(rot.unit).toBe('°');
		expect(rot.identity).toBe(0);
	});
});

describe('Preset Tracks Generation', () => {
	it('generates full 5 property tracks for all presets', () => {
		for (const preset of ANIMATION_PRESETS) {
			for (const trigger of ANIMATION_TRIGGERS) {
				const anim = createAnimation({ preset: preset.value, trigger: trigger.value, duration: 400 });
				const tracks = presetTracks(anim);

				for (const prop of ANIMATION_PROPERTIES) {
					const track = tracks[prop.value];
					expect(track).toBeDefined();
					expect(track!.length).toBeGreaterThanOrEqual(2);

					for (const kf of track!) {
						expect(kf.id.startsWith('kf-')).toBe(true);
						expect(kf.time).toBeGreaterThanOrEqual(0);
						expect(kf.time).toBeLessThanOrEqual(400);
						expect(Number.isFinite(kf.value)).toBe(true);
					}
				}
			}
		}
	});

	it('generates correct tracks for fade (enter vs loop)', () => {
		const enterAnim = createAnimation({ preset: 'fade', trigger: 'enter', duration: 300 });
		const enterTracks = presetTracks(enterAnim);
		expect(enterTracks.opacity).toEqual([
			expect.objectContaining({ time: 0, value: 0 }),
			expect.objectContaining({ time: 300, value: 1 }),
		]);

		const loopAnim = createAnimation({ preset: 'fade', trigger: 'loop', duration: 300 });
		const loopTracks = presetTracks(loopAnim);
		expect(loopTracks.opacity).toEqual([
			expect.objectContaining({ time: 0, value: 0.3 }),
			expect.objectContaining({ time: 150, value: 1 }),
			expect.objectContaining({ time: 300, value: 0.3 }),
		]);
	});

	it('generates correct tracks for breathe (enter vs loop)', () => {
		const enterAnim = createAnimation({ preset: 'breathe', trigger: 'enter', duration: 400 });
		const enterTracks = presetTracks(enterAnim);
		expect(enterTracks.opacity).toEqual([
			expect.objectContaining({ time: 0, value: 0 }),
			expect.objectContaining({ time: 400, value: 1 }),
		]);

		const loopAnim = createAnimation({ preset: 'breathe', trigger: 'loop', duration: 400 });
		const loopTracks = presetTracks(loopAnim);
		expect(loopTracks.opacity).toEqual([
			expect.objectContaining({ time: 0, value: 0.4 }),
			expect.objectContaining({ time: 200, value: 1 }),
			expect.objectContaining({ time: 400, value: 0.4 }),
		]);
	});

	it('generates correct tracks for slide in all directions', () => {
		const directions: Array<{ dir: 'up' | 'down' | 'left' | 'right'; prop: 'x' | 'y'; sign: number }> = [
			{ dir: 'up', prop: 'y', sign: 1 },
			{ dir: 'down', prop: 'y', sign: -1 },
			{ dir: 'left', prop: 'x', sign: 1 },
			{ dir: 'right', prop: 'x', sign: -1 },
		];

		for (const { dir, prop, sign } of directions) {
			const dist = 30;
			const enterAnim = createAnimation({ preset: 'slide', direction: dir, distance: dist, duration: 200 });
			const enterTracks = presetTracks(enterAnim);
			expect(enterTracks[prop]).toEqual([
				expect.objectContaining({ time: 0, value: sign * dist }),
				expect.objectContaining({ time: 200, value: 0 }),
			]);

			const loopAnim = createAnimation({ preset: 'slide', trigger: 'loop', direction: dir, distance: dist, duration: 200 });
			const loopTracks = presetTracks(loopAnim);
			expect(loopTracks[prop]).toEqual([
				expect.objectContaining({ time: 0, value: sign * dist }),
				expect.objectContaining({ time: 100, value: 0 }),
				expect.objectContaining({ time: 200, value: sign * dist }),
			]);
		}
	});

	it('generates correct tracks for pulse and scale', () => {
		const pulseAnim = createAnimation({ preset: 'pulse', scale: 1.2, duration: 300 });
		const pulseTracks = presetTracks(pulseAnim);
		expect(pulseTracks.scale).toEqual([
			expect.objectContaining({ time: 0, value: 1 }),
			expect.objectContaining({ time: 150, value: 1.2 }),
			expect.objectContaining({ time: 300, value: 1 }),
		]);

		const scaleAnim = createAnimation({ preset: 'scale', trigger: 'enter', scale: 0.8, duration: 300 });
		const scaleTracks = presetTracks(scaleAnim);
		expect(scaleTracks.scale).toEqual([
			expect.objectContaining({ time: 0, value: 0.8 }),
			expect.objectContaining({ time: 300, value: 1 }),
		]);
	});

	it('generates correct tracks for spin (enter vs loop)', () => {
		const enterAnim = createAnimation({ preset: 'spin', trigger: 'enter', duration: 500, easing: 'easeOutCubic' });
		const enterTracks = presetTracks(enterAnim);
		expect(enterTracks.rotation).toEqual([
			expect.objectContaining({ time: 0, value: 0 }),
			expect.objectContaining({ time: 500, value: 360, easing: 'easeOutCubic' }),
		]);

		const loopAnim = createAnimation({ preset: 'spin', trigger: 'loop', duration: 500 });
		const loopTracks = presetTracks(loopAnim);
		expect(loopTracks.rotation).toEqual([
			expect.objectContaining({ time: 0, value: 0 }),
			expect.objectContaining({ time: 500, value: 360, easing: 'linear' }),
		]);
	});

	it('generates correct tracks for float', () => {
		const enterAnim = createAnimation({ preset: 'float', trigger: 'enter', distance: 20, duration: 400 });
		const enterTracks = presetTracks(enterAnim);
		expect(enterTracks.y).toEqual([
			expect.objectContaining({ time: 0, value: -20 }),
			expect.objectContaining({ time: 400, value: 0 }),
		]);

		const loopAnim = createAnimation({ preset: 'float', trigger: 'loop', distance: 20, duration: 400 });
		const loopTracks = presetTracks(loopAnim);
		expect(loopTracks.y).toEqual([
			expect.objectContaining({ time: 0, value: 0 }),
			expect.objectContaining({ time: 100, value: -20 }),
			expect.objectContaining({ time: 200, value: 0 }),
			expect.objectContaining({ time: 300, value: 20 }),
			expect.objectContaining({ time: 400, value: 0 }),
		]);
	});
});

describe('Custom Animation Detection', () => {
	it('identifies fresh presets as non-custom', () => {
		const anim = createAnimation({ preset: 'fade' });
		expect(isCustomAnimation(anim)).toBe(false);
	});

	it('detects changes in keyframe values as custom', () => {
		const anim = createAnimation({ preset: 'fade' });
		expect(isCustomAnimation(anim)).toBe(false);

		// Modify opacity value at t=300
		anim.tracks!.opacity![1].value = 0.5;
		expect(isCustomAnimation(anim)).toBe(true);
	});

	it('detects changes in keyframe times as custom', () => {
		const anim = createAnimation({ preset: 'fade' });
		anim.tracks!.opacity![1].time = 250;
		expect(isCustomAnimation(anim)).toBe(true);
	});

	it('detects changes in keyframe easing as custom', () => {
		const anim = createAnimation({ preset: 'fade' });
		anim.tracks!.opacity![1].easing = 'linear';
		expect(isCustomAnimation(anim)).toBe(true);
	});

	it('detects added keyframes as custom', () => {
		const anim = createAnimation({ preset: 'fade' });
		anim.tracks!.opacity!.push({
			id: createKeyframeId(),
			time: 150,
			value: 0.5,
			easing: 'linear',
		});
		expect(isCustomAnimation(anim)).toBe(true);
	});

	it('updates tracks when applying a new preset', () => {
		const anim = createAnimation({ preset: 'fade' });
		applyAnimationPreset(anim, 'spin');
		expect(anim.preset).toBe('spin');
		expect(isCustomAnimation(anim)).toBe(false);
		expect(anim.tracks?.rotation?.[1]?.value).toBe(360);
	});
});

describe('Keyframe Clamping and Deduplication', () => {
	it('clamps keyframe times when duration is reduced', () => {
		const anim = createAnimation({ duration: 500 });
		anim.tracks = {
			opacity: [
				{ id: '1', time: 0, value: 0, easing: 'linear' },
				{ id: '2', time: 300, value: 0.5, easing: 'linear' },
				{ id: '3', time: 500, value: 1, easing: 'linear' },
			],
		};

		// Shrink duration to 250
		anim.duration = 250;
		clampKeyframeTimes(anim);

		// Keyframes beyond 250 should be clamped to 250 and duplicate times merged
		expect(anim.tracks.opacity!.length).toBe(2);
		expect(anim.tracks.opacity![0].time).toBe(0);
		expect(anim.tracks.opacity![1].time).toBe(250);
	});

	it('deduplicates adjacent keyframes having identical times', () => {
		const anim = createAnimation({ duration: 300 });
		anim.tracks = {
			x: [
				{ id: '1', time: 100, value: 10, easing: 'linear' },
				{ id: '2', time: 100, value: 20, easing: 'linear' },
				{ id: '3', time: 200, value: 30, easing: 'linear' },
			],
		};

		clampKeyframeTimes(anim);
		expect(anim.tracks.x!.length).toBe(2);
		expect(anim.tracks.x![0].time).toBe(100);
		expect(anim.tracks.x![0].value).toBe(20); // Keep later keyframe
		expect(anim.tracks.x![1].time).toBe(200);
	});

	it('sorts keyframes chronologically', () => {
		const anim = createAnimation({ duration: 300 });
		anim.tracks = {
			x: [
				{ id: '1', time: 250, value: 25, easing: 'linear' },
				{ id: '2', time: 50, value: 5, easing: 'linear' },
				{ id: '3', time: 150, value: 15, easing: 'linear' },
			],
		};

		clampKeyframeTimes(anim);
		expect(anim.tracks.x!.map((k) => k.time)).toEqual([50, 150, 250]);
	});
});

describe('Track Sampling & Interpolation', () => {
	it('returns null for undefined or empty track', () => {
		expect(sampleTrackValue(undefined, 100, 300)).toBeNull();
		expect(sampleTrackValue([], 100, 300)).toBeNull();
	});

	it('returns constant value for single-keyframe track', () => {
		const track: AnimationKeyframe[] = [{ id: '1', time: 100, value: 42, easing: 'linear' }];
		expect(sampleTrackValue(track, 0, 300)).toBe(42);
		expect(sampleTrackValue(track, 100, 300)).toBe(42);
		expect(sampleTrackValue(track, 250, 300)).toBe(42);
	});

	it('clamps before start and after end in enter mode', () => {
		const track: AnimationKeyframe[] = [
			{ id: '1', time: 100, value: 10, easing: 'linear' },
			{ id: '2', time: 200, value: 20, easing: 'linear' },
		];
		expect(sampleTrackValue(track, 0, 300, false)).toBe(10);
		expect(sampleTrackValue(track, 50, 300, false)).toBe(10);
		expect(sampleTrackValue(track, 250, 300, false)).toBe(20);
		expect(sampleTrackValue(track, 400, 300, false)).toBe(20);
	});

	it('interpolates linearly between keyframes', () => {
		const track: AnimationKeyframe[] = [
			{ id: '1', time: 0, value: 0, easing: 'linear' },
			{ id: '2', time: 100, value: 100, easing: 'linear' },
		];
		expect(sampleTrackValue(track, 0, 100)).toBe(0);
		expect(sampleTrackValue(track, 25, 100)).toBe(25);
		expect(sampleTrackValue(track, 50, 100)).toBe(50);
		expect(sampleTrackValue(track, 75, 100)).toBe(75);
		expect(sampleTrackValue(track, 100, 100)).toBe(100);
	});

	it('handles loop mode wrapping correctly', () => {
		const track: AnimationKeyframe[] = [
			{ id: '1', time: 0, value: 0, easing: 'linear' },
			{ id: '2', time: 100, value: 100, easing: 'linear' },
		];
		// At t=150 in duration 100 with loop: (150 % 100) = 50 -> value 50
		expect(sampleTrackValue(track, 150, 100, true)).toBe(50);
		// Negative time wrapping
		expect(sampleTrackValue(track, -25, 100, true)).toBe(75);
	});

	it('interpolates correctly across all standard easing curves', () => {
		for (const easing of ANIMATION_EASINGS) {
			const track: AnimationKeyframe[] = [
				{ id: '1', time: 0, value: 0, easing: easing.value },
				{ id: '2', time: 100, value: 1, easing: easing.value },
			];
			const valStart = sampleTrackValue(track, 0, 100);
			const valMid = sampleTrackValue(track, 50, 100);
			const valEnd = sampleTrackValue(track, 100, 100);

			expect(valStart).toBeCloseTo(0, 4);
			expect(valEnd).toBeCloseTo(1, 4);
			expect(Number.isFinite(valMid)).toBe(true);
		}
	});

	it('samples animation property falling back to identity', () => {
		const anim = createAnimation();
		delete anim.tracks?.rotation; // remove rotation track

		expect(sampleAnimationProperty(anim, 'rotation', 150)).toBe(0); // identity is 0
		expect(sampleAnimationProperty(anim, 'opacity', 300)).toBe(1);
	});
});

describe('Animation Transform Resolution', () => {
	it('returns identity transform when inactive or disabled', () => {
		const anim = createAnimation({ enabled: true });
		const inactiveTransform = animationTransform(anim, 150, false);
		expect(inactiveTransform).toEqual({ dx: 0, dy: 0, scale: 1, rotate: 0, alpha: 1 });

		anim.enabled = false;
		const disabledTransform = animationTransform(anim, 150, true);
		expect(disabledTransform).toEqual({ dx: 0, dy: 0, scale: 1, rotate: 0, alpha: 1 });
	});

	it('holds initial frame during delay before animation start', () => {
		const anim = createAnimation({ preset: 'fade', delay: 200, duration: 300 });
		// At t=100 (which is < delay 200), opacity should be initial (0)
		const preStart = animationTransform(anim, 100, true);
		expect(preStart.alpha).toBe(0);

		// At t=500 (200 delay + 300 duration), opacity should be end (1)
		const postEnd = animationTransform(anim, 500, true);
		expect(postEnd.alpha).toBe(1);
	});

	it('resolves keyframe transforms accurately for custom tracks', () => {
		const anim = createAnimation({ duration: 500, delay: 0 });
		anim.tracks = {
			x: [
				{ id: '1', time: 0, value: 0, easing: 'linear' },
				{ id: '2', time: 500, value: 100, easing: 'linear' },
			],
			y: [
				{ id: '3', time: 0, value: 50, easing: 'linear' },
				{ id: '4', time: 500, value: -50, easing: 'linear' },
			],
			scale: [
				{ id: '5', time: 0, value: 1, easing: 'linear' },
				{ id: '6', time: 500, value: 2, easing: 'linear' },
			],
			rotation: [
				{ id: '7', time: 0, value: 0, easing: 'linear' },
				{ id: '8', time: 500, value: 180, easing: 'linear' },
			],
			opacity: [
				{ id: '9', time: 0, value: 0.2, easing: 'linear' },
				{ id: '10', time: 500, value: 0.8, easing: 'linear' },
			],
		};

		const mid = animationTransform(anim, 250, true);
		expect(mid.dx).toBeCloseTo(50, 4);
		expect(mid.dy).toBeCloseTo(0, 4);
		expect(mid.scale).toBeCloseTo(1.5, 4);
		expect(mid.rotate).toBeCloseTo(90, 4);
		expect(mid.alpha).toBeCloseTo(0.5, 4);
	});
});

describe('Sanitize Animation', () => {
	it('handles corrupt and invalid inputs safely', () => {
		expect(sanitizeAnimation(null)).toBeUndefined();
		expect(sanitizeAnimation('invalid')).toBeUndefined();
		expect(sanitizeAnimation({})).toBeDefined();

		const sanitized = sanitizeAnimation({
			enabled: 'not-a-bool',
			preset: 'non-existent',
			trigger: 'invalid-trigger',
			duration: -500,
			delay: 999999,
			distance: -10,
			scale: 999,
			tracks: {
				opacity: [
					{ time: -50, value: 5 },
					{ time: 100, value: -2 },
					{ time: 100, value: 0.8 }, // duplicate time
					{ invalid: true },
				],
			},
		})!;

		expect(sanitized.enabled).toBe(true);
		expect(sanitized.preset).toBe('fade');
		expect(sanitized.trigger).toBe('enter');
		expect(sanitized.duration).toBe(50); // clamped min
		expect(sanitized.delay).toBe(60000); // clamped max
		expect(sanitized.distance).toBe(0); // clamped min
		expect(sanitized.scale).toBe(4); // clamped max

		// Verify track sanitization
		expect(sanitized.tracks?.opacity?.length).toBe(2);
		expect(sanitized.tracks?.opacity?.[0].time).toBe(0); // clamped from -50
		expect(sanitized.tracks?.opacity?.[0].value).toBe(1); // clamped from 5
		expect(sanitized.tracks?.opacity?.[1].time).toBe(50); // clamped to duration 50
	});

	it('sanitizes unified keyframes list and maps to tracks', () => {
		const sanitized = sanitizeAnimation({
			duration: 400,
			keyframes: [
				{ time: -10, x: 200, opacity: 2, easing: 'linear' },
				{ time: 200, x: 50, opacity: 0.5, easing: 'easeOutQuad' },
				{ time: 200, x: 60, opacity: 0.6 }, // duplicate timestamp
				{ time: 800, x: 0, opacity: 0 },
			],
		})!;

		expect(sanitized).toBeDefined();
		expect(sanitized.keyframes?.length).toBe(3); // -10 clamped to 0, 200 deduplicated, 800 clamped to 400
		expect(sanitized.keyframes?.[0].time).toBe(0);
		expect(sanitized.keyframes?.[0].opacity).toBe(1); // clamped to 1
		expect(sanitized.keyframes?.[1].time).toBe(200);
		expect(sanitized.keyframes?.[1].x).toBe(50);
		expect(sanitized.keyframes?.[2].time).toBe(400);

		// Verified tracks synchronization
		expect(sanitized.tracks).toBeDefined();
		expect(sanitized.tracks?.x?.length).toBe(3);
		expect(sanitized.tracks?.x?.[1].value).toBe(50);
	});

	it('treats tracks as authoritative when a keyframe mirror is also present', () => {
		const sanitized = sanitizeAnimation({
			duration: 1000,
			tracks: {
				x: [
					{ id: 'a', time: 0, value: 10 },
					{ id: 'b', time: 1000, value: 20 },
				],
			},
			keyframes: [{ id: 'stale', time: 0, value: 99, x: 99 }],
		})!;

		expect(sanitized.tracks?.x?.map((k) => k.value)).toEqual([10, 20]);
		expect(sanitized.keyframes?.map((k) => k.x)).toEqual([10, 20]);
	});
});

describe('Unified Keyframes & Conversion (Cách 2)', () => {
	it('creates unified keyframe with default and custom values', () => {
		const kf = createKeyframe(120, { x: 40, opacity: 0.8 }, 'easeInQuad');
		expect(kf.time).toBe(120);
		expect(kf.x).toBe(40);
		expect(kf.y).toBe(0);
		expect(kf.scale).toBe(1);
		expect(kf.rotation).toBe(0);
		expect(kf.opacity).toBe(0.8);
		expect(kf.easing).toBe('easeInQuad');
		expect(kf.id).toBeDefined();
	});

	it('converts tracks to unified keyframes and back', () => {
		const anim = createAnimation({ preset: 'fade', duration: 300 });
		const keyframes = tracksToKeyframes(anim.tracks!);

		expect(keyframes.length).toBe(2);
		expect(keyframes[0].time).toBe(0);
		expect(keyframes[0].opacity).toBe(0);
		expect(keyframes[1].time).toBe(300);
		expect(keyframes[1].opacity).toBe(1);

		const roundtripTracks = keyframesToTracks(keyframes);
		expect(roundtripTracks.opacity?.length).toBe(2);
		expect(roundtripTracks.opacity?.[0].value).toBe(0);
		expect(roundtripTracks.opacity?.[1].value).toBe(1);
		expect(roundtripTracks.scale?.length).toBe(2);
		expect(roundtripTracks.scale?.[0].value).toBe(1);
	});

	it('keeps the literal value and never borrows a neighbour millisecond', () => {
		const keyframes = tracksToKeyframes({
			opacity: [{ id: 'o0', time: 100, value: 0.5, easing: 'linear' }],
			x: [{ id: 'x0', time: 101, value: 42, easing: 'linear' }],
		});

		expect(keyframes.length).toBe(2);
		const at100 = keyframes.find((k) => k.time === 100)!;
		const at101 = keyframes.find((k) => k.time === 101)!;
		expect(at100.opacity).toBe(0.5);
		expect(at100.x).toBe(0);
		expect(at100.value).toBe(0.5);
		expect(at101.opacity).toBe(1);
		expect(at101.x).toBe(42);
	});

	it('generates presetKeyframes correctly', () => {
		const anim = createAnimation({ preset: 'slide', direction: 'up', distance: 30, duration: 200 });
		const keyframes = presetKeyframes(anim);

		expect(keyframes.length).toBe(2);
		expect(keyframes[0].y).toBe(30);
		expect(keyframes[1].y).toBe(0);
	});

	it('supports animation playback and transform resolution when defined via keyframes', () => {
		const anim: NodeAnimation = {
			enabled: true,
			preset: 'fade',
			trigger: 'enter',
			duration: 200,
			delay: 0,
			easing: 'linear',
			direction: 'up',
			distance: 24,
			scale: 1,
			keyframes: [
				createKeyframe(0, { x: 0, y: 10, scale: 1, rotation: 0, opacity: 0 }, 'linear'),
				createKeyframe(200, { x: 100, y: 50, scale: 2, rotation: 180, opacity: 1 }, 'linear'),
			],
		};

		expect(hasAnimationTracks(anim)).toBe(true);
		expect(keyframeCount(anim)).toBe(2);

		const t0 = animationTransform(anim, 0, true);
		expect(t0.dx).toBeCloseTo(0);
		expect(t0.dy).toBeCloseTo(10);
		expect(t0.alpha).toBeCloseTo(0);

		const tMid = animationTransform(anim, 100, true);
		expect(tMid.dx).toBeCloseTo(50);
		expect(tMid.dy).toBeCloseTo(30);
		expect(tMid.scale).toBeCloseTo(1.5);
		expect(tMid.rotate).toBeCloseTo(90);
		expect(tMid.alpha).toBeCloseTo(0.5);

		const tEnd = animationTransform(anim, 200, true);
		expect(tEnd.dx).toBeCloseTo(100);
		expect(tEnd.dy).toBeCloseTo(50);
		expect(tEnd.scale).toBeCloseTo(2);
		expect(tEnd.rotate).toBeCloseTo(180);
		expect(tEnd.alpha).toBeCloseTo(1);
	});

	it('clamps keyframes times and removes duplicates on keyframes list', () => {
		const anim: NodeAnimation = {
			enabled: true,
			preset: 'fade',
			trigger: 'enter',
			duration: 150,
			delay: 0,
			easing: 'linear',
			direction: 'up',
			distance: 24,
			scale: 1,
			keyframes: [
				createKeyframe(200, { x: 50 }), // beyond duration 150
				createKeyframe(80, { x: 20 }),
				createKeyframe(80, { x: 30 }),  // duplicate time
				createKeyframe(-10, { x: 5 }),  // below 0
			],
		};

		clampKeyframeTimes(anim);
		expect(anim.keyframes!.length).toBe(3);
		expect(anim.keyframes![0].time).toBe(0);
		expect(anim.keyframes![1].time).toBe(80);
		expect(anim.keyframes![2].time).toBe(150);
	});
});

describe('On-click Triggers', () => {
	it('presets generate non-looping tracks for the click trigger', () => {
		const anim = createAnimation({ preset: 'fade', trigger: 'click', duration: 400 });
		const tracks = presetTracks(anim);
		// Click plays once like enter: fade goes 0 -> 1 and stays.
		expect(tracks.opacity).toEqual([
			expect.objectContaining({ time: 0, value: 0 }),
			expect.objectContaining({ time: 400, value: 1 }),
		]);
	});

	it('resolves the click source to self by default and to an explicit target', () => {
		const self = createAnimation({ trigger: 'click' });
		expect(clickTriggerSourceId('node-a', self)).toBe('node-a');

		const other = createAnimation({ trigger: 'click', triggerTargetId: 'node-b' });
		expect(clickTriggerSourceId('node-a', other)).toBe('node-b');
	});

	it('collects click bindings and drops sources that vanished', () => {
		const nodes = [
			{ id: 'btn', animation: undefined, children: [] },
			{
				id: 'card',
				animation: createAnimation({ trigger: 'click', triggerTargetId: 'btn' }),
				children: [],
			},
			{
				id: 'ghost-target',
				animation: createAnimation({ trigger: 'click', triggerTargetId: 'missing' }),
				children: [],
			},
			{
				id: 'plain',
				animation: createAnimation({ trigger: 'enter' }),
				children: [],
			},
		];
		expect(collectClickTriggers(nodes)).toEqual([
			{ sourceId: 'btn', targetId: 'card' },
		]);
	});

	it('runs click animations on their own clock', () => {
		const anim = createAnimation({ trigger: 'click', duration: 400 });

		// Not fired yet: resting state, inactive.
		expect(nodeAnimationTime(anim, 5000, true, null)).toEqual({
			timeMs: 5000,
			active: false,
		});

		// Fired at t=5000: local time is relative to the click.
		expect(nodeAnimationTime(anim, 5200, true, 5000)).toEqual({
			timeMs: 200,
			active: true,
		});

		// Global preview off always rests, even after firing.
		expect(nodeAnimationTime(anim, 5200, false, 5000).active).toBe(false);
	});

	it('keeps enter/loop animations on the global clock', () => {
		const loopAnim = createAnimation({ trigger: 'loop' });
		expect(nodeAnimationTime(loopAnim, 5000, true, null)).toEqual({
			timeMs: 5000,
			active: true,
		});
	});

	it('sanitizeAnimation keeps a valid click trigger target', () => {
		const anim = sanitizeAnimation({
			enabled: true,
			preset: 'fade',
			trigger: 'click',
			triggerTargetId: 'btn-1',
			duration: 300,
			delay: 0,
			easing: 'easeOutCubic',
			direction: 'up',
			distance: 24,
			scale: 0.92,
		});
		expect(anim?.trigger).toBe('click');
		expect(anim?.triggerTargetId).toBe('btn-1');

		const bad = sanitizeAnimation({
			trigger: 'click',
			triggerTargetId: 42,
			duration: 300,
		});
		expect(bad?.triggerTargetId).toBeUndefined();
	});
});
