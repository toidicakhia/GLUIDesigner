import type { UINode } from '../types/schema';
import type { Rect } from '../utils/imageFit';

export type StateSuffix = 'Checked' | 'Value' | 'Text' | 'Key' | 'Index';

export interface ControlState {
	node: UINode;
	field: string;
	suffix: StateSuffix;
}

export interface RadioSibling {
	id: string;
	field: string;
}

export interface InteractiveControl extends ControlState {
	/** Ancestor clip rectangle, if the control lives inside a clipping container. */
	clip: Rect | null;
	/** Sibling radios that must be unchecked when this one is selected. */
	siblings: RadioSibling[];
}

export type HitTarget =
	| ({ kind: 'control' } & InteractiveControl)
	| { kind: 'action'; node: UINode; clip: Rect | null };

export interface RasterProps {
	assetPath: string;
	naturalWidth: number;
	naturalHeight: number;
	fit: 'stretch' | 'contain' | 'cover';
	tint: string;
	smoothing: boolean;
}

/** Image and SVG nodes share the same raster export fields. */
export function rasterPropsFor(node: UINode): RasterProps | null {
	if (node.type === 'image') return node.imageProps ?? null;
	if (node.type === 'svg') return node.svgProps ?? null;
	return null;
}

export function isInteractiveNode(node: UINode): boolean {
	return (
		node.type === 'switch' ||
		node.type === 'checkbox' ||
		node.type === 'radio' ||
		node.type === 'slider' ||
		node.type === 'scrollbar' ||
		node.type === 'input' ||
		node.type === 'dropdown' ||
		node.type === 'keybind' ||
		node.type === 'tabs' ||
		node.type === 'searchBar' ||
		node.type === 'moduleRow'
	);
}

function stateSuffix(node: UINode): StateSuffix | null {
	switch (node.type) {
		case 'switch':
		case 'checkbox':
		case 'radio':
		case 'moduleRow':
			return 'Checked';
		case 'slider':
		case 'scrollbar':
		case 'progressBar':
			return 'Value';
		case 'input':
		case 'dropdown':
		case 'searchBar':
			return 'Text';
		case 'keybind':
			return 'Key';
		case 'tabs':
			return 'Index';
		default:
			return null;
	}
}

function sanitizeId(id: string): string {
	const clean = id.replace(/[^A-Za-z0-9_]/g, '_');
	return clean.length > 0 ? clean : 'control';
}

function radioSiblings(
	node: UINode,
	siblings: UINode[],
	states: Map<string, ControlState>
): RadioSibling[] {
	if (node.type !== 'radio') return [];
	return siblings
		.filter((sibling) => sibling.type === 'radio' && sibling.id !== node.id)
		.map((sibling) => {
			const state = states.get(sibling.id);
			return state ? { id: sibling.id, field: state.field } : null;
		})
		.filter((sibling): sibling is RadioSibling => sibling !== null);
}

function intersect(a: Rect | null, b: Rect): Rect {
	if (!a) return { ...b };
	const x = Math.max(a.x, b.x);
	const y = Math.max(a.y, b.y);
	const right = Math.min(a.x + a.width, b.x + b.width);
	const bottom = Math.min(a.y + a.height, b.y + b.height);
	return { x, y, width: Math.max(0, right - x), height: Math.max(0, bottom - y) };
}

/**
 * Assigns one stable identifier per stateful node. Hidden nodes are skipped
 * because they are not emitted by the generators.
 */
export function collectControlStates(nodes: UINode[]): Map<string, ControlState> {
	const states = new Map<string, ControlState>();
	const used = new Set<string>();

	const visit = (node: UINode, inheritedAlpha: number) => {
		if (!node.visible) return;
		const alpha = inheritedAlpha * (node.style.opacity ?? 1);
		if (alpha <= 0.001) return;

		const suffix = stateSuffix(node);
		if (suffix) {
			const base = `n_${sanitizeId(node.id)}`;
			let field = `${base}${suffix}`;
			let counter = 2;
			while (used.has(field)) field = `${base}${counter++}${suffix}`;
			used.add(field);
			states.set(node.id, { node, field, suffix });
		}

		for (const child of node.children) visit(child, alpha);
	};

	for (const node of nodes) visit(node, 1);
	return states;
}

/**
 * Controls in reverse paint order (topmost first) with their ancestor clip and
 * sibling radio fields, ready for generated hit-test code.
 */
export function collectInteractiveControls(
	nodes: UINode[],
	states: Map<string, ControlState>
): InteractiveControl[] {
	const controls: InteractiveControl[] = [];

	const visit = (node: UINode, clip: Rect | null, siblings: UINode[], alpha: number) => {
		// Locked containers hide their whole subtree from canvas hit-testing, so
		// generated handlers must do the same.
		if (!node.visible || node.locked) return;
		const opacity = alpha * (node.style.opacity ?? 1);
		if (opacity <= 0.001) return;

		const bounds = {
			x: node.transform.x,
			y: node.transform.y,
			width: node.transform.width,
			height: node.transform.height,
		};
		const childClip = node.clipContent ? intersect(clip, bounds) : clip;

		for (let index = node.children.length - 1; index >= 0; index--) {
			visit(node.children[index], childClip, node.children, opacity);
		}

		const state = states.get(node.id);
		if (state && isInteractiveNode(node)) {
			controls.push({ ...state, clip, siblings: radioSiblings(node, siblings, states) });
		}
	};

	for (let index = nodes.length - 1; index >= 0; index--) {
		visit(nodes[index], null, nodes, 1);
	}

	return controls;
}

/**
 * All click targets (stateful controls and buttons) in one reverse paint order
 * so the visually topmost element wins, exactly like the editor canvas.
 */
export function collectHitTargets(
	nodes: UINode[],
	states: Map<string, ControlState>
): HitTarget[] {
	const targets: HitTarget[] = [];

	const visit = (node: UINode, clip: Rect | null, siblings: UINode[], alpha: number) => {
		if (!node.visible || node.locked) return;
		const opacity = alpha * (node.style.opacity ?? 1);
		if (opacity <= 0.001) return;

		const bounds = {
			x: node.transform.x,
			y: node.transform.y,
			width: node.transform.width,
			height: node.transform.height,
		};
		const childClip = node.clipContent ? intersect(clip, bounds) : clip;

		for (let index = node.children.length - 1; index >= 0; index--) {
			visit(node.children[index], childClip, node.children, opacity);
		}

		const state = states.get(node.id);
		if (state && isInteractiveNode(node)) {
			targets.push({
				kind: 'control',
				...state,
				clip,
				siblings: radioSiblings(node, siblings, states),
			});
		} else if (node.type === 'button') {
			targets.push({ kind: 'action', node, clip });
		}
	};

	for (let index = nodes.length - 1; index >= 0; index--) {
		visit(nodes[index], null, nodes, 1);
	}

	return targets;
}
