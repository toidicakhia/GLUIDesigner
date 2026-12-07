import type {
	AnimationDirection,
	AnimationEasing,
	AnimationKeyframe,
	AnimationProperty,
	AnimationPreset,
	AnimationTracks,
	AnimationTrigger,
	NodeAnimation,
} from '../types/schema';

export interface AnimationOption<T extends string> {
	value: T;
	label: string;
}

export const ANIMATION_PRESETS: AnimationOption<AnimationPreset>[] = [
	{ value: 'fade', label: 'Fade' },
	{ value: 'slide', label: 'Slide' },
	{ value: 'scale', label: 'Scale' },
	{ value: 'pulse', label: 'Pulse' },
	{ value: 'spin', label: 'Spin' },
	{ value: 'float', label: 'Float' },
	{ value: 'breathe', label: 'Breathe' },
];

export const ANIMATION_TRIGGERS: AnimationOption<AnimationTrigger>[] = [
	{ value: 'enter', label: 'Enter' },
	{ value: 'loop', label: 'Loop' },
	{ value: 'click', label: 'On click' },
];

export const ANIMATION_EASINGS: AnimationOption<AnimationEasing>[] = [
	{ value: 'linear', label: 'Linear' },
	{ value: 'easeInQuad', label: 'Ease in quad' },
	{ value: 'easeOutQuad', label: 'Ease out quad' },
	{ value: 'easeInOutQuad', label: 'Ease in-out quad' },
	{ value: 'easeInCubic', label: 'Ease in cubic' },
	{ value: 'easeOutCubic', label: 'Ease out cubic' },
	{ value: 'easeInOutCubic', label: 'Ease in-out cubic' },
	{ value: 'easeInBack', label: 'Ease in back' },
	{ value: 'easeOutBack', label: 'Ease out back' },
	{ value: 'easeInOutBack', label: 'Ease in-out back' },
	{ value: 'easeOutElastic', label: 'Ease out elastic' },
	{ value: 'easeInOutSine', label: 'Ease in-out sine' },
];

export const ANIMATION_DIRECTIONS: AnimationOption<AnimationDirection>[] = [
	{ value: 'up', label: 'Up' },
	{ value: 'down', label: 'Down' },
	{ value: 'left', label: 'Left' },
	{ value: 'right', label: 'Right' },
];

export interface AnimationPropertyOption {
	value: AnimationProperty;
	label: string;
	unit: string;
	min: number;
	max: number;
	/** Value used when the property has no keyframes. */
	identity: number;
}

export const ANIMATION_PROPERTIES: AnimationPropertyOption[] = [
	{ value: 'opacity', label: 'Opacity', unit: '%', min: 0, max: 1, identity: 1 },
	{ value: 'x', label: 'Position X', unit: 'px', min: -10000, max: 10000, identity: 0 },
	{ value: 'y', label: 'Position Y', unit: 'px', min: -10000, max: 10000, identity: 0 },
	{ value: 'scale', label: 'Scale', unit: '%', min: 0.05, max: 4, identity: 1 },
	{ value: 'rotation', label: 'Rotation', unit: '°', min: -3600, max: 3600, identity: 0 },
];

const PROPERTY_BY_VALUE = new Map(
	ANIMATION_PROPERTIES.map((property) => [property.value, property])
);

export function animationProperty(value: AnimationProperty): AnimationPropertyOption {
	return PROPERTY_BY_VALUE.get(value) ?? ANIMATION_PROPERTIES[0];
}

export function clampAnimationValue(property: AnimationProperty, value: number): number {
	const option = animationProperty(property);
	return clamp(finiteOr(value, option.identity), option.min, option.max);
}

export function animationPropertyDisplay(
	property: AnimationProperty,
	value: number
): number {
	if (property === 'opacity' || property === 'scale') return Math.round(value * 100);
	return Math.round(value * 100) / 100;
}

export function animationPropertyFromDisplay(
	property: AnimationProperty,
	value: number
): number {
	if (property === 'opacity' || property === 'scale') return value / 100;
	return value;
}

export function createKeyframeId(): string {
	const cryptoApi = globalThis.crypto;
	if (cryptoApi?.randomUUID) return `kf-${cryptoApi.randomUUID().slice(0, 8)}`;
	return `kf-${Math.random().toString(36).slice(2, 10)}`;
}

/** Pixel transforms applied to a node and its children for the current frame. */
export interface AnimationTransform {
	dx: number;
	dy: number;
	scale: number;
	rotate: number;
	alpha: number;
}

const IDENTITY: AnimationTransform = { dx: 0, dy: 0, scale: 1, rotate: 0, alpha: 1 };

const EASINGS: Record<AnimationEasing, (t: number) => number> = {
	linear: (t) => t,
	easeInQuad: (t) => t * t,
	easeOutQuad: (t) => 1 - (1 - t) * (1 - t),
	easeInOutQuad: (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2),
	easeInCubic: (t) => t ** 3,
	easeOutCubic: (t) => 1 - (1 - t) ** 3,
	easeInOutCubic: (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2),
	easeInBack: (t) => 2.70158 * t ** 3 - 1.70158 * t ** 2,
	easeOutBack: (t) => 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2,
	easeInOutBack: (t) => {
		const c2 = 1.70158 * 1.525;
		return t < 0.5
			? ((2 * t) ** 2 * ((c2 + 1) * 2 * t - c2)) / 2
			: ((2 * t - 2) ** 2 * ((c2 + 1) * (t * 2 - 2) + c2) + 2) / 2;
	},
	easeOutElastic: (t) =>
		t <= 0 ? 0 : t >= 1 ? 1 : 1 - (Math.cos(2 * t * Math.PI * 7) * 0.5 + 0.5) * 2 ** (-10 * t),
	easeInOutSine: (t) => -(Math.cos(Math.PI * t) - 1) / 2,
};

const PRESETS = new Set<string>(ANIMATION_PRESETS.map((option) => option.value));
const TRIGGERS = new Set<string>(ANIMATION_TRIGGERS.map((option) => option.value));
const EASING_NAMES = new Set<string>(ANIMATION_EASINGS.map((option) => option.value));
const DIRECTIONS = new Set<string>(ANIMATION_DIRECTIONS.map((option) => option.value));

function clamp(value: number, min: number, max: number): number {
	return Math.min(max, Math.max(min, value));
}

function finiteOr(value: unknown, fallback: number): number {
	return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function createAnimation(overrides: Partial<NodeAnimation> = {}): NodeAnimation {
	const animation: NodeAnimation = {
		enabled: true,
		preset: 'fade',
		trigger: 'enter',
		duration: 300,
		delay: 0,
		easing: 'easeOutCubic',
		direction: 'up',
		distance: 24,
		scale: 0.92,
		...overrides,
	};
	if (animation.keyframes && !animation.tracks) {
		animation.tracks = keyframesToTracks(animation.keyframes);
	} else if (!animation.tracks) {
		animation.tracks = presetTracks(animation);
	}
	return animation;
}

export function createKeyframe(
	time = 0,
	values: Partial<Record<AnimationProperty, number>> = {},
	easing: AnimationEasing = 'easeOutCubic'
): AnimationKeyframe {
	return {
		id: createKeyframeId(),
		time: Math.round(time),
		value: values.opacity ?? 1,
		easing,
		x: values.x ?? 0,
		y: values.y ?? 0,
		scale: values.scale ?? 1,
		rotation: values.rotation ?? 0,
		opacity: values.opacity ?? 1,
	};
}

export function tracksToKeyframes(tracks: AnimationTracks): AnimationKeyframe[] {
	const timesSet = new Set<number>();
	for (const prop of ANIMATION_PROPERTIES) {
		const list = tracks[prop.value];
		if (list) {
			for (const k of list) {
				if (Number.isFinite(k.time)) timesSet.add(k.time);
			}
		}
	}
	const times = [...timesSet].sort((a, b) => a - b);
	return times.map((time) => {
		// Times come from the tracks themselves, so an exact match is always
		// available. A tolerant match stole values from a neighbouring keyframe
		// when two tracks differed by a millisecond.
		const primary = ANIMATION_PROPERTIES.map((prop) =>
			tracks[prop.value]?.find((k) => k.time === time)
		).find((k): k is AnimationKeyframe => Boolean(k));
		const kf: AnimationKeyframe = {
			id: primary?.id ?? createKeyframeId(),
			time,
			value: primary?.value ?? 0,
			easing: primary?.easing ?? 'easeOutCubic',
			x: 0,
			y: 0,
			scale: 1,
			rotation: 0,
			opacity: 1,
		};
		for (const prop of ANIMATION_PROPERTIES) {
			const match = tracks[prop.value]?.find((k) => k.time === time);
			if (match) kf[prop.value] = match.value;
		}
		return kf;
	});
}

/** Keeps the unified keyframe mirror in sync after per-property track edits. */
export function syncUnifiedKeyframes(animation: NodeAnimation): void {
	if (!animation.tracks) return;
	animation.keyframes = tracksToKeyframes(animation.tracks);
}

export function keyframesToTracks(keyframes: AnimationKeyframe[]): AnimationTracks {
	const tracks: AnimationTracks = {};
	for (const prop of ANIMATION_PROPERTIES) {
		tracks[prop.value] = keyframes.map((kf) => ({
			id: `${kf.id}-${prop.value}`,
			time: kf.time,
			value: kf[prop.value] ?? prop.identity,
			easing: kf.easing ?? 'easeOutCubic',
		}));
	}
	return tracks;
}

export function presetKeyframes(
	animation: Pick<
		NodeAnimation,
		'preset' | 'trigger' | 'duration' | 'easing' | 'direction' | 'distance' | 'scale'
	>
): AnimationKeyframe[] {
	return tracksToKeyframes(presetTracks(animation));
}

/**
 * Builds a full set of property tracks for a preset. Every property gets a
 * track so converting a preset never mixes preset and keyframe evaluation.
 */
export function presetTracks(
	animation: Pick<
		NodeAnimation,
		'preset' | 'trigger' | 'duration' | 'easing' | 'direction' | 'distance' | 'scale'
	>
): AnimationTracks {
	const duration = Math.max(50, Math.round(animation.duration));
	const loop = animation.trigger === 'loop';
	const ease = animation.easing;
	const distance = Math.max(0, animation.distance);
	const peak = clamp(animation.scale, 0.05, 4);
	const mid = Math.round(duration / 2);
	const quarter = Math.round(duration / 4);
	const make = (time: number, value: number, easing = ease): AnimationKeyframe => ({
		id: createKeyframeId(),
		time: Math.round(clamp(time, 0, duration)),
		value,
		easing,
	});
	const constant = (value: number): AnimationKeyframe[] => [
		make(0, value),
		make(duration, value),
	];

	const tracks: AnimationTracks = {
		opacity: constant(1),
		x: constant(0),
		y: constant(0),
		scale: constant(1),
		rotation: constant(0),
	};

	const dirX =
		animation.direction === 'left'
			? distance
			: animation.direction === 'right'
				? -distance
				: 0;
	const dirY =
		animation.direction === 'up'
			? distance
			: animation.direction === 'down'
				? -distance
				: 0;

	switch (animation.preset) {
		case 'fade':
			tracks.opacity = loop
				? [make(0, 0.3), make(mid, 1), make(duration, 0.3)]
				: [make(0, 0), make(duration, 1)];
			break;
		case 'breathe':
			tracks.opacity = loop
				? [make(0, 0.4), make(mid, 1), make(duration, 0.4)]
				: [make(0, 0), make(duration, 1)];
			break;
		case 'slide':
			if (dirX !== 0) {
				tracks.x = loop
					? [make(0, dirX), make(mid, 0), make(duration, dirX)]
					: [make(0, dirX), make(duration, 0)];
			}
			if (dirY !== 0) {
				tracks.y = loop
					? [make(0, dirY), make(mid, 0), make(duration, dirY)]
					: [make(0, dirY), make(duration, 0)];
			}
			break;
		case 'scale':
			tracks.scale = loop
				? [make(0, peak), make(mid, 1), make(duration, peak)]
				: [make(0, peak), make(duration, 1)];
			break;
		case 'pulse':
			tracks.scale = [make(0, 1), make(mid, peak), make(duration, 1)];
			break;
		case 'spin':
			tracks.rotation = [
				make(0, 0),
				make(duration, 360, loop ? 'linear' : ease),
			];
			break;
		case 'float':
			tracks.y = loop
				? [
						make(0, 0),
						make(quarter, -distance),
						make(mid, 0),
						make(duration - quarter, distance),
						make(duration, 0),
					]
				: [make(0, -distance), make(duration, 0)];
			break;
	}

	return tracks;
}

export function hasAnimationTracks(animation: NodeAnimation): boolean {
	if (animation.tracks) {
		return ANIMATION_PROPERTIES.some((property) => (animation.tracks?.[property.value]?.length ?? 0) > 0);
	}
	if (animation.keyframes && animation.keyframes.length > 0) return true;
	return false;
}

export function keyframeCount(animation: NodeAnimation): number {
	if (animation.tracks) {
		return ANIMATION_PROPERTIES.reduce(
			(total, property) => total + (animation.tracks?.[property.value]?.length ?? 0),
			0
		);
	}
	if (animation.keyframes && animation.keyframes.length > 0) {
		return animation.keyframes.length;
	}
	return 0;
}

export function applyAnimationPreset(
	animation: NodeAnimation,
	preset: AnimationPreset
): void {
	animation.preset = preset;
	if (animation.tracks) animation.tracks = presetTracks(animation);
	if (animation.keyframes) animation.keyframes = presetKeyframes(animation);
}

export function clampKeyframeTimes(animation: NodeAnimation): void {
	const duration = Math.max(50, animation.duration);
	if (animation.tracks) {
		for (const property of ANIMATION_PROPERTIES) {
			const track = animation.tracks[property.value];
			if (!track) continue;
			for (const keyframe of track) {
				keyframe.time = Math.round(clamp(keyframe.time, 0, duration));
				keyframe.value = clampAnimationValue(property.value, keyframe.value);
			}
			track.sort((a, b) => a.time - b.time);
			for (let index = track.length - 1; index > 0; index--) {
				if (track[index].time === track[index - 1].time) {
					track.splice(index - 1, 1);
				}
			}
		}
	}
	if (animation.keyframes && animation.keyframes.length > 0) {
		for (const kf of animation.keyframes) {
			kf.time = Math.round(clamp(kf.time, 0, duration));
			if (kf.x !== undefined) kf.x = clampAnimationValue('x', kf.x);
			if (kf.y !== undefined) kf.y = clampAnimationValue('y', kf.y);
			if (kf.scale !== undefined) kf.scale = clampAnimationValue('scale', kf.scale);
			if (kf.rotation !== undefined) kf.rotation = clampAnimationValue('rotation', kf.rotation);
			if (kf.opacity !== undefined) kf.opacity = clampAnimationValue('opacity', kf.opacity);
		}
		animation.keyframes.sort((a, b) => a.time - b.time);
		for (let index = animation.keyframes.length - 1; index > 0; index--) {
			if (animation.keyframes[index].time === animation.keyframes[index - 1].time) {
				animation.keyframes.splice(index - 1, 1);
			}
		}
	}
}

function tracksMatchPreset(animation: NodeAnimation): boolean {
	if (!animation.keyframes && !animation.tracks) return false;
	const expected = presetTracks(animation);
	const actualTracks = animation.tracks ?? (animation.keyframes ? keyframesToTracks(animation.keyframes) : {});
	for (const property of ANIMATION_PROPERTIES) {
		const actual = actualTracks[property.value] ?? [];
		const wanted = expected[property.value] ?? [];
		if (actual.length !== wanted.length) return false;
		for (let index = 0; index < actual.length; index++) {
			const left = actual[index];
			const right = wanted[index];
			if (
				Math.abs(left.time - right.time) > 1 ||
				Math.abs(left.value - right.value) > 0.0001 ||
				left.easing !== right.easing
			) {
				return false;
			}
		}
	}
	return true;
}

/** True when the layer has hand-edited keyframes that no longer match its preset. */
export function isCustomAnimation(animation: NodeAnimation | undefined): boolean {
	if (!animation || !hasAnimationTracks(animation)) return false;
	return !tracksMatchPreset(animation);
}

/** Samples one track at a local time (already relative to the animation start). */
export function sampleTrackValue(
	track: AnimationKeyframe[] | undefined,
	timeMs: number,
	duration: number,
	loop = false
): number | null {
	if (!track || track.length === 0) return null;
	const total = Math.max(1, duration);
	const time = loop
		? ((timeMs % total) + total) % total
		: clamp(timeMs, 0, total);
	if (time <= track[0].time) return track[0].value;
	for (let index = 1; index < track.length; index++) {
		const current = track[index];
		if (time <= current.time) {
			const previous = track[index - 1];
			const span = current.time - previous.time;
			if (span <= 0) return current.value;
			const progress = clamp((time - previous.time) / span, 0, 1);
			const eased = EASINGS[current.easing](progress);
			return previous.value + (current.value - previous.value) * eased;
		}
	}
	return track[track.length - 1].value;
}

/** Samples the authored keyframe value for a property, falling back to identity. */
export function sampleAnimationProperty(
	animation: NodeAnimation,
	property: AnimationProperty,
	timeMs: number
): number {
	const option = animationProperty(property);
	const track = animation.tracks?.[property];
	return (
		sampleTrackValue(
			track,
			timeMs,
			animation.duration,
			animation.trigger === 'loop'
		) ?? option.identity
	);
}

export function sanitizeAnimation(raw: unknown): NodeAnimation | undefined {
	if (!isRecord(raw)) return undefined;
	const base = createAnimation();
	const preset = String(raw.preset ?? '');
	const trigger = String(raw.trigger ?? '');
	const easing = String(raw.easing ?? '');
	const direction = String(raw.direction ?? '');
	const duration = Math.round(clamp(finiteOr(raw.duration, base.duration), 50, 60_000));
	const triggerTargetId =
		typeof raw.triggerTargetId === 'string' && raw.triggerTargetId.length > 0
			? raw.triggerTargetId.slice(0, 128)
			: undefined;
	const animation: NodeAnimation = {
		enabled: typeof raw.enabled === 'boolean' ? raw.enabled : base.enabled,
		preset: PRESETS.has(preset) ? (preset as AnimationPreset) : base.preset,
		trigger: TRIGGERS.has(trigger) ? (trigger as AnimationTrigger) : base.trigger,
		duration,
		delay: Math.round(clamp(finiteOr(raw.delay, base.delay), 0, 60_000)),
		easing: EASING_NAMES.has(easing) ? (easing as AnimationEasing) : base.easing,
		direction: DIRECTIONS.has(direction)
			? (direction as AnimationDirection)
			: base.direction,
		distance: clamp(finiteOr(raw.distance, base.distance), 0, 2000),
		scale: clamp(finiteOr(raw.scale, base.scale), 0.05, 4),
		...(triggerTargetId ? { triggerTargetId } : {}),
	};
	// `tracks` is authoritative: the editor edits per-property tracks directly.
	// Preferring a stale `keyframes` mirror discarded those edits on reload.
	const tracks = sanitizeAnimationTracks(raw.tracks, duration);
	if (tracks) {
		animation.tracks = tracks;
		animation.keyframes = tracksToKeyframes(tracks);
	} else {
		const keyframes = sanitizeAnimationKeyframes(raw.keyframes, duration);
		if (keyframes && keyframes.length > 0) {
			animation.keyframes = keyframes;
			animation.tracks = keyframesToTracks(keyframes);
		}
	}
	return animation;
}

function sanitizeAnimationKeyframes(
	raw: unknown,
	duration: number
): AnimationKeyframe[] | undefined {
	if (!Array.isArray(raw)) return undefined;
	const seenTimes = new Set<number>();
	const keyframes: AnimationKeyframe[] = [];
	for (const item of raw.slice(0, 200)) {
		if (!isRecord(item)) continue;
		const time = Math.round(
			clamp(finiteOr(item.time, 0), 0, Math.max(50, duration))
		);
		if (seenTimes.has(time)) continue;
		seenTimes.add(time);
		const easing = String(item.easing ?? '');
		keyframes.push({
			id:
				typeof item.id === 'string' && item.id.length > 0
					? item.id.slice(0, 64)
					: createKeyframeId(),
			time,
			value: finiteOr(item.value, 0),
			easing: EASING_NAMES.has(easing)
				? (easing as AnimationEasing)
				: 'easeOutCubic',
			x: clampAnimationValue('x', finiteOr(item.x, 0)),
			y: clampAnimationValue('y', finiteOr(item.y, 0)),
			scale: clampAnimationValue('scale', finiteOr(item.scale, 1)),
			rotation: clampAnimationValue('rotation', finiteOr(item.rotation, 0)),
			opacity: clampAnimationValue('opacity', finiteOr(item.opacity, 1)),
		});
	}
	if (keyframes.length > 0) {
		keyframes.sort((a, b) => a.time - b.time);
		return keyframes;
	}
	return undefined;
}

function sanitizeAnimationTracks(
	raw: unknown,
	duration: number
): AnimationTracks | undefined {
	if (!isRecord(raw)) return undefined;
	const tracks: AnimationTracks = {};
	for (const property of ANIMATION_PROPERTIES) {
		const list = raw[property.value];
		if (!Array.isArray(list)) continue;
		const seenTimes = new Set<number>();
		const track: AnimationKeyframe[] = [];
		for (const item of list.slice(0, 200)) {
			if (!isRecord(item)) continue;
			const time = Math.round(
				clamp(finiteOr(item.time, 0), 0, Math.max(50, duration))
			);
			if (seenTimes.has(time)) continue;
			seenTimes.add(time);
			const value = clampAnimationValue(
				property.value,
				finiteOr(item.value, property.identity)
			);
			const easing = String(item.easing ?? '');
			track.push({
				id:
					typeof item.id === 'string' && item.id.length > 0
						? item.id.slice(0, 64)
						: createKeyframeId(),
				time,
				value,
				easing: EASING_NAMES.has(easing)
					? (easing as AnimationEasing)
					: 'easeOutCubic',
			});
		}
		if (track.length > 0) {
			track.sort((a, b) => a.time - b.time);
			tracks[property.value] = track;
		}
	}
	return Object.keys(tracks).length > 0 ? tracks : undefined;
}

function pingPong(value: number): number {
	const wrapped = ((value % 1) + 1) % 1;
	return 1 - Math.abs(wrapped * 2 - 1);
}

/** Node whose click starts a click-triggered animation (itself by default). */
export function clickTriggerSourceId(nodeId: string, animation: NodeAnimation): string {
	return animation.triggerTargetId?.trim() ? animation.triggerTargetId : nodeId;
}

export interface ClickTriggerBinding {
	sourceId: string;
	targetId: string;
}

/**
 * Collects click-trigger bindings from a node tree in paint order (last
 * painted source wins in hit order, so callers reverse or index as needed).
 * Bindings whose source vanished are dropped; a missing or self target
 * resolves to the animated node itself.
 */
export function collectClickTriggers(
	nodes: Array<{ id: string; animation?: NodeAnimation; children: unknown[] }>
): ClickTriggerBinding[] {
	const ids = new Set<string>();
	const walkIds = (list: Array<{ id: string; children: unknown[] }>) => {
		for (const node of list) {
			ids.add(node.id);
			walkIds(node.children as Array<{ id: string; children: unknown[] }>);
		}
	};
	walkIds(nodes);

	const bindings: ClickTriggerBinding[] = [];
	const walk = (list: Array<{ id: string; animation?: NodeAnimation; children: unknown[] }>) => {
		for (const node of list) {
			const animation = node.animation;
			if (animation?.enabled && animation.trigger === 'click') {
				const sourceId = clickTriggerSourceId(node.id, animation);
				if (ids.has(sourceId)) bindings.push({ sourceId, targetId: node.id });
			}
			walk(node.children as Array<{ id: string; animation?: NodeAnimation; children: unknown[] }>);
		}
	};
	walk(nodes);
	return bindings;
}

/**
 * Local animation time (ms since the animation's own start) for a node.
 *
 * - `click` animations run on their own clock: `startedAtMs` is when the
 *   trigger last fired (null = not fired yet, so the node rests at its
 *   authored state and reports inactive).
 * - `enter`/`loop` animations share the global `timeMs` clock.
 *
 * `active` is false when the animation must rest at identity: disabled,
 * preview inactive, or a click animation that has not been triggered.
 */
export function nodeAnimationTime(
	animation: NodeAnimation,
	timeMs: number,
	active: boolean,
	startedAtMs: number | null
): { timeMs: number; active: boolean } {
	if (!animation.enabled || !active) return { timeMs, active: false };
	if (animation.trigger !== 'click') return { timeMs, active: true };
	if (startedAtMs === null) return { timeMs, active: false };
	return { timeMs: Math.max(0, timeMs - startedAtMs), active: true };
}

/**
 * Resolves a node animation for a frame. When playback is inactive, the node
 * rests at its authored position so the designer canvas stays editable.
 */
export function animationTransform(
	animation: NodeAnimation,
	timeMs: number,
	active: boolean
): AnimationTransform {
	if (!animation.enabled || !active) return { ...IDENTITY };
	if (hasAnimationTracks(animation)) return keyframeTransform(animation, timeMs);
	return presetTransform(animation, timeMs);
}

function keyframeTransform(
	animation: NodeAnimation,
	timeMs: number
): AnimationTransform {
	const duration = Math.max(1, animation.duration);
	const delay = Math.max(0, animation.delay);
	const loop = animation.trigger === 'loop';
	const elapsed = timeMs - delay;
	const local =
		elapsed <= 0
			? 0
			: loop
				? ((elapsed % duration) + duration) % duration
				: Math.min(elapsed, duration);

	const tracks =
		animation.tracks ??
		(animation.keyframes ? keyframesToTracks(animation.keyframes) : undefined);
	const transform: AnimationTransform = { ...IDENTITY };
	if (tracks) {
		const opacity = sampleTrackValue(tracks.opacity, local, duration, loop);
		if (opacity !== null) transform.alpha = clamp(opacity, 0, 1);
		transform.dx =
			sampleTrackValue(tracks.x, local, duration, loop) ?? 0;
		transform.dy =
			sampleTrackValue(tracks.y, local, duration, loop) ?? 0;
		transform.scale =
			sampleTrackValue(tracks.scale, local, duration, loop) ?? 1;
		transform.rotate =
			sampleTrackValue(tracks.rotation, local, duration, loop) ?? 0;
	}
	return transform;
}

function presetTransform(animation: NodeAnimation, timeMs: number): AnimationTransform {
	const duration = Math.max(1, animation.duration);
	const delay = Math.max(0, animation.delay);
	const loop = animation.trigger === 'loop';
	const elapsed = timeMs - delay;
	if (elapsed <= 0) {
		return resolveFrame(animation, 0, loop);
	}
	const raw = elapsed / duration;
	return resolveFrame(animation, raw, loop);
}

function resolveFrame(
	animation: NodeAnimation,
	raw: number,
	loop: boolean
): AnimationTransform {
	const cycle = loop ? raw % 1 : Math.min(1, raw);
	const eased = EASINGS[animation.easing](loop ? pingPong(cycle) : cycle);
	const distance = Math.max(0, animation.distance);
	const scaleAmount = clamp(animation.scale, 0.05, 4);
	const transform: AnimationTransform = { ...IDENTITY };

	switch (animation.preset) {
		case 'fade':
			transform.alpha = loop ? 0.3 + 0.7 * eased : eased;
			break;
		case 'breathe':
			transform.alpha = loop ? 0.4 + 0.6 * eased : eased;
			break;
		case 'slide': {
			const remaining = 1 - eased;
			if (animation.direction === 'up') transform.dy = distance * remaining;
			else if (animation.direction === 'down') transform.dy = -distance * remaining;
			else if (animation.direction === 'left') transform.dx = distance * remaining;
			else transform.dx = -distance * remaining;
			break;
		}
		case 'scale':
			transform.scale = 1 + (scaleAmount - 1) * (1 - eased);
			break;
		case 'pulse': {
			const wave = loop ? eased : Math.sin(Math.PI * eased);
			transform.scale = 1 + (scaleAmount - 1) * wave;
			break;
		}
		case 'spin':
			transform.rotate = 360 * (loop ? cycle : eased);
			break;
		case 'float':
			transform.dy = loop
				? -distance * Math.sin(2 * Math.PI * cycle)
				: -distance * (1 - eased);
			break;
	}
	return transform;
}
