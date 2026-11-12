import type {
	AnimationDirection,
	AnimationEasing,
	AnimationPreset,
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
];

export const ANIMATION_EASINGS: AnimationOption<AnimationEasing>[] = [
	{ value: 'linear', label: 'Linear' },
	{ value: 'easeOutQuad', label: 'Ease out quad' },
	{ value: 'easeOutCubic', label: 'Ease out cubic' },
	{ value: 'easeOutBack', label: 'Ease out back' },
	{ value: 'easeOutElastic', label: 'Ease out elastic' },
	{ value: 'easeInOutSine', label: 'Ease in-out sine' },
];

export const ANIMATION_DIRECTIONS: AnimationOption<AnimationDirection>[] = [
	{ value: 'up', label: 'Up' },
	{ value: 'down', label: 'Down' },
	{ value: 'left', label: 'Left' },
	{ value: 'right', label: 'Right' },
];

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
	easeOutQuad: (t) => 1 - (1 - t) * (1 - t),
	easeOutCubic: (t) => 1 - (1 - t) ** 3,
	easeOutBack: (t) => 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2,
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
	return {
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
}

export function sanitizeAnimation(raw: unknown): NodeAnimation | undefined {
	if (!isRecord(raw)) return undefined;
	const base = createAnimation();
	const preset = String(raw.preset ?? '');
	const trigger = String(raw.trigger ?? '');
	const easing = String(raw.easing ?? '');
	const direction = String(raw.direction ?? '');
	return {
		enabled: typeof raw.enabled === 'boolean' ? raw.enabled : base.enabled,
		preset: PRESETS.has(preset) ? (preset as AnimationPreset) : base.preset,
		trigger: TRIGGERS.has(trigger) ? (trigger as AnimationTrigger) : base.trigger,
		duration: Math.round(clamp(finiteOr(raw.duration, base.duration), 50, 60_000)),
		delay: Math.round(clamp(finiteOr(raw.delay, base.delay), 0, 60_000)),
		easing: EASING_NAMES.has(easing) ? (easing as AnimationEasing) : base.easing,
		direction: DIRECTIONS.has(direction)
			? (direction as AnimationDirection)
			: base.direction,
		distance: clamp(finiteOr(raw.distance, base.distance), 0, 2000),
		scale: clamp(finiteOr(raw.scale, base.scale), 0.05, 4),
	};
}

function pingPong(value: number): number {
	const wrapped = ((value % 1) + 1) % 1;
	return 1 - Math.abs(wrapped * 2 - 1);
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
