import {
	MC_COLOR_CODES,
	scaledResolution,
	type DocumentBackground,
	type GuiScale,
	type NodeStyle,
	type TextProps,
	type UINode,
} from '../types/schema';
import { ensureImage, getTintedImage, isImageReady } from './imageCache';
import { fitImageRect } from '../utils/imageFit';
import {
	animationTransform,
	nodeAnimationTime,
	type AnimationTransform,
} from '../utils/animation';
import { svgToDataUrl } from '../utils/svg';
import { parseTabLabels, layoutTabs } from '../utils/tabs';
import {
	handleHitSize,
	hitGizmoHandle,
	hitRotateHandle,
	rotateHandlePoint,
	ROTATE_HANDLE_RADIUS,
	visibleGizmoHandles,
	type HandleType,
	type GizmoRect,
} from './gizmo';

export type { HandleType } from './gizmo';
export type CanvasTheme = 'dark' | 'light';

export interface HitResult {
	node: UINode | null;
	handle: HandleType | null;
}

export interface CanvasViewport {
	zoom: number;
	panX: number;
	panY: number;
	screenWidth: number;
	screenHeight: number;
	guiScale: GuiScale;
	showScreenFrame?: boolean;
	showGrid: boolean;
	gridSize?: number;
	background?: DocumentBackground;
	theme: CanvasTheme;
	showSelection?: boolean;
	guides?: { x: number | null; y: number | null };
	persistentGuides?: { x: number[]; y: number[] };
	selectedIds?: string[];
	/** Node under the pointer; drawn with a faint outline. */
	hoveredId?: string | null;
	/** Bounding box of a multi-node selection; drawn as a group gizmo. */
	selectionBounds?: GizmoRect | null;
	marquee?: { x: number; y: number; width: number; height: number } | null;
	/** Animation playhead in milliseconds. */
	animationTime?: number;
	/** When false, animated nodes are drawn in their resting state. */
	animationActive?: boolean;
	/**
	 * When each click-triggered animation last fired (playhead ms, keyed by
	 * animated node id). Click animations not in this map rest at identity.
	 */
	clickTriggerStarts?: Readonly<Record<string, number>>;
}

interface CanvasPalette {
	workspace: string;
	screen: string;
	screenBorder: string;
	screenShadow: string;
	grid: string;
	selection: string;
	badgeFill: string;
	badgeText: string;
	handleFill: string;
}

interface AnimationContext {
	timeMs: number;
	active: boolean;
	/** Per-node click start times (playhead ms), keyed by animated node id. */
	clickStarts?: Readonly<Record<string, number>>;
}

const PALETTES: Record<CanvasTheme, CanvasPalette> = {
	dark: {
		workspace: '#000000',
		screen: '#000000',
		screenBorder: 'rgba(255, 255, 255, 0.18)',
		screenShadow: 'rgba(0, 0, 0, 0.8)',
		grid: 'rgba(255, 255, 255, 0.08)',
		selection: '#ffffff',
		badgeFill: '#ffffff',
		badgeText: '#000000',
		handleFill: '#000000',
	},
	light: {
		workspace: '#ffffff',
		screen: '#ffffff',
		screenBorder: 'rgba(0, 0, 0, 0.18)',
		screenShadow: 'rgba(0, 0, 0, 0.12)',
		grid: 'rgba(0, 0, 0, 0.08)',
		selection: '#000000',
		badgeFill: '#000000',
		badgeText: '#ffffff',
		handleFill: '#ffffff',
	},
};

const HANDLE_SIZE = 7;
const COLOR_RE = /^(#|rgb|hsl|transparent$|white$|black$)/i;

interface McTextRun {
	text: string;
	color: string;
	bold: boolean;
	italic: boolean;
	underline: boolean;
	strike: boolean;
}

function safeColor(value: string | undefined, fallback: string): string {
	if (!value) return fallback;
	const trimmed = value.trim();
	return COLOR_RE.test(trimmed) ? trimmed : fallback;
}

function clamp01(value: number): number {
	if (!Number.isFinite(value)) return 1;
	return Math.min(1, Math.max(0, value));
}

function parseHexColor(hex: string): { r: number; g: number; b: number } {
	let clean = String(hex ?? '').replace('#', '').trim();
	if (clean.length === 3) {
		clean = clean
			.split('')
			.map((char) => char + char)
			.join('');
	}
	if (clean.length !== 6 && clean.length !== 8) return { r: 255, g: 255, b: 255 };
	const r = parseInt(clean.slice(0, 2), 16);
	const g = parseInt(clean.slice(2, 4), 16);
	const b = parseInt(clean.slice(4, 6), 16);
	if ([r, g, b].some((channel) => Number.isNaN(channel))) return { r: 255, g: 255, b: 255 };
	return { r, g, b };
}

export class CanvasRenderer {
	private ctx: CanvasRenderingContext2D;
	private onAssetReady?: () => void;

	constructor(ctx: CanvasRenderingContext2D, onAssetReady?: () => void) {
		this.ctx = ctx;
		this.onAssetReady = onAssetReady;
	}

	render(nodes: UINode[], selectedId: string | null, viewport: CanvasViewport) {
		const { ctx } = this;
		const canvas = ctx.canvas;
		const palette = PALETTES[viewport.theme] ?? PALETTES.dark;
		const screen = scaledResolution(
			{ width: viewport.screenWidth, height: viewport.screenHeight },
			viewport.guiScale
		);

		ctx.save();
		ctx.setTransform(1, 0, 0, 1, 0, 0);
		ctx.clearRect(0, 0, canvas.width, canvas.height);
		ctx.fillStyle = palette.workspace;
		ctx.fillRect(0, 0, canvas.width, canvas.height);
		ctx.restore();

		ctx.save();
		ctx.translate(viewport.panX, viewport.panY);
		ctx.scale(viewport.zoom, viewport.zoom);

		// Minecraft screen simulation frame
		ctx.fillStyle = palette.screen;
		if (viewport.showScreenFrame === false) {
			ctx.fillRect(0, 0, screen.width, screen.height);
		} else {
			ctx.save();
			ctx.shadowColor = palette.screenShadow;
			ctx.shadowBlur = 30;
			ctx.shadowOffsetY = 10;
			ctx.fillRect(0, 0, screen.width, screen.height);
			ctx.restore();

			ctx.strokeStyle = palette.screenBorder;
			ctx.lineWidth = 1 / viewport.zoom;
			ctx.strokeRect(0, 0, screen.width, screen.height);
		}

		this.drawDocumentBackground(viewport.background, screen.width, screen.height);

		if (viewport.showGrid) {
			this.drawGrid(
				screen.width,
				screen.height,
				viewport.gridSize ?? 10,
				viewport.zoom,
				palette.grid
			);
		}

		for (const node of nodes) {
			this.renderNode(node, 1, {
				timeMs: viewport.animationTime ?? 0,
				active: viewport.animationActive ?? false,
				clickStarts: viewport.clickTriggerStarts,
			});
		}

		if (viewport.persistentGuides) {
			const lineColor = palette.selection === '#f472b6' ? '#38bdf8' : '#0284c7';
			ctx.save();
			ctx.strokeStyle = lineColor;
			ctx.lineWidth = 1 / viewport.zoom;
			ctx.beginPath();
			for (const gx of viewport.persistentGuides.x) {
				ctx.moveTo(gx, 0);
				ctx.lineTo(gx, screen.height);
			}
			for (const gy of viewport.persistentGuides.y) {
				ctx.moveTo(0, gy);
				ctx.lineTo(screen.width, gy);
			}
			ctx.stroke();
			ctx.restore();
		}

		if (viewport.guides && (viewport.guides.x !== null || viewport.guides.y !== null)) {
			this.drawGuides(
				viewport.guides,
				screen.width,
				screen.height,
				viewport.zoom,
				palette.selection
			);
		}

		if (viewport.showSelection !== false) {
			const animCtx = {
				timeMs: viewport.animationTime ?? 0,
				active: viewport.animationActive ?? false,
				clickStarts: viewport.clickTriggerStarts,
			};
			const selectedIds =
				viewport.selectedIds ?? (selectedId ? [selectedId] : []);

			if (viewport.hoveredId && !selectedIds.includes(viewport.hoveredId)) {
				const hoverPath = this.findVisibleNodePath(viewport.hoveredId, nodes);
				if (hoverPath) {
					this.renderHoverOutline(
						hoverPath[hoverPath.length - 1],
						viewport.zoom,
						palette,
						animCtx,
						hoverPath.slice(0, -1)
					);
				}
			}

			const groupBounds = viewport.selectionBounds ?? null;
			for (const id of selectedIds) {
				if (!groupBounds && id === selectedId) continue;
				const path = this.findVisibleNodePath(id, nodes);
				if (path) {
					const node = path[path.length - 1];
					const ancestors = path.slice(0, -1);
					this.renderSelectionOutline(node, viewport.zoom, palette, animCtx, ancestors);
				}
			}
			if (groupBounds) {
				this.renderGroupGizmo(groupBounds, viewport.zoom, palette);
			} else {
				const selectedPath = selectedId ? this.findVisibleNodePath(selectedId, nodes) : null;
				if (selectedPath) {
					const selected = selectedPath[selectedPath.length - 1];
					const ancestors = selectedPath.slice(0, -1);
					this.renderGizmo(selected, viewport.zoom, palette, animCtx, ancestors);
				}
			}
		}

		if (viewport.marquee) {
			this.drawMarquee(viewport.marquee, viewport.zoom, palette.selection);
		}

		ctx.restore();
	}

	private drawMarquee(
		rect: { x: number; y: number; width: number; height: number },
		zoom: number,
		color: string
	) {
		const { ctx } = this;
		ctx.save();
		ctx.fillStyle = color;
		ctx.globalAlpha = 0.08;
		ctx.fillRect(rect.x, rect.y, rect.width, rect.height);
		ctx.globalAlpha = 1;
		ctx.strokeStyle = color;
		ctx.lineWidth = 1 / zoom;
		ctx.setLineDash([4 / zoom, 3 / zoom]);
		ctx.strokeRect(rect.x, rect.y, rect.width, rect.height);
		ctx.restore();
	}

	/** Resolves a node's animation transform honouring its click-trigger clock. */
	private nodeAnimTransform(
		node: UINode,
		animation?: AnimationContext
	): AnimationTransform | null {
		if (!node.animation) return null;
		const local = nodeAnimationTime(
			node.animation,
			animation?.timeMs ?? 0,
			animation?.active ?? false,
			animation?.clickStarts?.[node.id] ?? null
		);
		return animationTransform(node.animation, local.timeMs, local.active);
	}

	private applyNodeTransform(node: UINode, animation?: AnimationContext) {
		const { ctx } = this;
		const { x, y, width, height, rotation } = node.transform;
		const anim: AnimationTransform | null = this.nodeAnimTransform(node, animation);

		if (rotation) {
			const cx = x + width / 2;
			const cy = y + height / 2;
			ctx.translate(cx, cy);
			ctx.rotate((rotation * Math.PI) / 180);
			ctx.translate(-cx, -cy);
		}

		if (anim) {
			if (anim.dx !== 0 || anim.dy !== 0) {
				ctx.translate(anim.dx, anim.dy);
			}
			if (anim.scale !== 1) {
				const cx = x + width / 2;
				const cy = y + height / 2;
				ctx.translate(cx, cy);
				ctx.scale(anim.scale, anim.scale);
				ctx.translate(-cx, -cy);
			}
			if (anim.rotate !== 0) {
				const cx = x + width / 2;
				const cy = y + height / 2;
				ctx.translate(cx, cy);
				ctx.rotate((anim.rotate * Math.PI) / 180);
				ctx.translate(-cx, -cy);
			}
		}
	}

	private renderSelectionOutline(
		node: UINode,
		zoom: number,
		palette: CanvasPalette,
		animation?: AnimationContext,
		ancestors: UINode[] = []
	) {
		const { ctx } = this;
		const { x, y, width, height } = node.transform;

		ctx.save();
		for (const ancestor of ancestors) {
			this.applyNodeTransform(ancestor, animation);
		}
		this.applyNodeTransform(node, animation);

		ctx.strokeStyle = palette.selection;
		ctx.lineWidth = 1 / zoom;
		ctx.strokeRect(x - 1, y - 1, width + 2, height + 2);
		ctx.restore();
	}

	/** Draws a faint outline around the node under the pointer. */
	private renderHoverOutline(
		node: UINode,
		zoom: number,
		palette: CanvasPalette,
		animation?: AnimationContext,
		ancestors: UINode[] = []
	) {
		const { ctx } = this;
		const { x, y, width, height } = node.transform;

		ctx.save();
		for (const ancestor of ancestors) {
			this.applyNodeTransform(ancestor, animation);
		}
		this.applyNodeTransform(node, animation);
		ctx.strokeStyle = palette.selection;
		ctx.globalAlpha = 0.5;
		ctx.lineWidth = 1 / zoom;
		ctx.strokeRect(x - 0.5, y - 0.5, width + 1, height + 1);
		ctx.restore();
	}

	/**
	 * Renders only the UI content, without workspace, screen frame, grid or
	 * selection, using a 1:1 Minecraft coordinate space. Used for PNG export.
	 */
	renderScreenImage(
		nodes: UINode[],
		pixelRatio = 1,
		background?: DocumentBackground,
		origin?: { x: number; y: number }
	) {
		const { ctx } = this;
		const canvas = ctx.canvas;
		ctx.save();
		ctx.setTransform(1, 0, 0, 1, 0, 0);
		ctx.clearRect(0, 0, canvas.width, canvas.height);
		ctx.scale(pixelRatio, pixelRatio);
		this.drawDocumentBackground(background, canvas.width / pixelRatio, canvas.height / pixelRatio);
		// Frame exports render one subtree that may live at a non-zero world
		// position; shift it so its top-left lands on the export canvas. The
		// background stays in canvas space, above this translation.
		if (origin) ctx.translate(-origin.x, -origin.y);
		for (const node of nodes) this.renderNode(node, 1);
		ctx.restore();
	}

	private drawDocumentBackground(
		background: DocumentBackground | undefined,
		width: number,
		height: number
	) {
		if (!background || background.fillType === 'none' || width <= 0 || height <= 0) return;
		const { ctx } = this;

		ctx.save();
		if (background.fillType === 'gradient' && background.gradient) {
			const gradient = background.gradient;
			let grad: CanvasGradient;
			if (gradient.type === 'radial') {
				const cx = width / 2;
				const cy = height / 2;
				grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(width, height) / 2);
			} else {
				const rad = ((gradient.angle ?? 90) * Math.PI) / 180;
				const cx = width / 2;
				const cy = height / 2;
				const half =
					(Math.abs(width * Math.cos(rad)) + Math.abs(height * Math.sin(rad))) / 2;
				const dx = Math.cos(rad) * half;
				const dy = Math.sin(rad) * half;
				grad = ctx.createLinearGradient(cx - dx, cy - dy, cx + dx, cy + dy);
			}
			grad.addColorStop(0, safeColor(gradient.startColor, '#ffffff'));
			grad.addColorStop(1, safeColor(gradient.endColor, '#000000'));
			ctx.fillStyle = grad;
		} else {
			ctx.fillStyle = safeColor(background.fillColor, '#000000');
		}
		ctx.fillRect(0, 0, width, height);
		ctx.restore();
	}

	private drawGuides(
		guides: { x: number | null; y: number | null },
		width: number,
		height: number,
		zoom: number,
		color: string
	) {
		const { ctx } = this;
		ctx.save();
		ctx.strokeStyle = color;
		ctx.lineWidth = 1 / zoom;
		ctx.setLineDash([4 / zoom, 4 / zoom]);
		ctx.beginPath();
		if (guides.x !== null) {
			ctx.moveTo(guides.x, 0);
			ctx.lineTo(guides.x, height);
		}
		if (guides.y !== null) {
			ctx.moveTo(0, guides.y);
			ctx.lineTo(width, guides.y);
		}
		ctx.stroke();
		ctx.restore();
	}

	private drawGrid(w: number, h: number, size: number, zoom: number, color: string) {
		const { ctx } = this;
		let step = Math.max(1, size);
		// Keep grid lines at least 4 screen pixels apart at any zoom level.
		while (step * zoom < 4) step *= 2;

		ctx.save();
		ctx.beginPath();
		ctx.strokeStyle = color;
		ctx.lineWidth = 1 / zoom;

		for (let x = 0; x <= w; x += step) {
			ctx.moveTo(x, 0);
			ctx.lineTo(x, h);
		}
		for (let y = 0; y <= h; y += step) {
			ctx.moveTo(0, y);
			ctx.lineTo(w, y);
		}
		ctx.stroke();
		ctx.restore();
	}

	private renderNode(node: UINode, inheritedAlpha: number, animation?: AnimationContext) {
		if (!node.visible) return;
		const { ctx } = this;
		const { x, y, width, height } = node.transform;
		const { style } = node;
		const anim: AnimationTransform | null = this.nodeAnimTransform(node, animation);
		const alpha = clamp01(inheritedAlpha * clamp01(style.opacity) * (anim?.alpha ?? 1));
		if (alpha <= 0.001) return;

		ctx.save();
		ctx.globalAlpha = alpha;
		if (style.blendMode && style.blendMode !== 'normal') {
			ctx.globalCompositeOperation = style.blendMode;
		}

		this.applyNodeTransform(node, animation);

		// A mask with feather softens the clip edge, which ctx.clip() cannot
		// do, so the subtree is rendered into an offscreen layer and
		// composited back through a blurred alpha mask. Falls back to the
		// hard clip when an offscreen canvas is unavailable.
		const mask = node.style.mask;
		const feather = mask?.enabled ? Math.max(0, Math.min(mask.feather ?? 0, 100)) : 0;
		const feathered =
			feather > 0 && this.renderWithFeatheredMask(node, feather, animation);
		if (!feathered) {
			if (mask?.enabled) this.clipToMask(node);
			this.drawSubtreeBody(node, alpha, animation);
		}
		ctx.restore();
	}

	private clipToMask(node: UINode) {
		const { ctx } = this;
		this.traceMaskPath(ctx, node);
		ctx.clip();
	}

	private traceMaskPath(ctx: CanvasRenderingContext2D, node: UINode) {
		const mask = node.style.mask;
		if (!mask?.enabled) return;
		const { x, y, width, height } = node.transform;
		const inset = Math.max(
			0,
			Math.min(mask.inset ?? 0, Math.min(width, height) / 2)
		);
		ctx.beginPath();
		if (mask.shape === 'ellipse') {
			ctx.ellipse(
				x + width / 2,
				y + height / 2,
				Math.max(1, width / 2 - inset),
				Math.max(1, height / 2 - inset),
				0,
				0,
				Math.PI * 2
			);
		} else {
			ctx.rect(
				x + inset,
				y + inset,
				Math.max(1, width - inset * 2),
				Math.max(1, height - inset * 2)
			);
		}
	}

	/**
	 * Renders the node subtree into an offscreen layer and composites it
	 * back with the mask edge softened by `feather` GUI pixels. The layer
	 * reproduces the current transform, so drawing commands are identical
	 * to the hard-clip path; only the alpha along the mask edge differs.
	 * Returns false (hard clip fallback) when no layer can be created.
	 */
	private renderWithFeatheredMask(
		node: UINode,
		feather: number,
		animation: AnimationContext | undefined
	): boolean {
		const { ctx } = this;
		if (typeof document === 'undefined' || typeof ctx.getTransform !== 'function') {
			return false;
		}

		let layer: HTMLCanvasElement;
		try {
			layer = document.createElement('canvas');
		} catch {
			return false;
		}
		if (!layer || typeof layer.getContext !== 'function') return false;

		const { x, y, width, height } = node.transform;
		const matrix = ctx.getTransform();
		const scale = Math.max(
			Math.hypot(matrix.a, matrix.b),
			Math.hypot(matrix.c, matrix.d),
			0.01
		);
		// Pad by the feather so the soft edge is not cut off at the layer bounds.
		const pad = feather + 2;
		const corners: Array<[number, number]> = [
			[x - pad, y - pad],
			[x + width + pad, y - pad],
			[x - pad, y + height + pad],
			[x + width + pad, y + height + pad],
		].map(([cx, cy]) => [
			matrix.a * cx + matrix.c * cy + matrix.e,
			matrix.b * cx + matrix.d * cy + matrix.f,
		]);
		const minX = Math.floor(Math.min(...corners.map((corner) => corner[0])));
		const minY = Math.floor(Math.min(...corners.map((corner) => corner[1])));
		const maxX = Math.ceil(Math.max(...corners.map((corner) => corner[0])));
		const maxY = Math.ceil(Math.max(...corners.map((corner) => corner[1])));
		const layerWidth = maxX - minX;
		const layerHeight = maxY - minY;
		if (
			layerWidth <= 0 ||
			layerHeight <= 0 ||
			layerWidth * layerHeight > 268435456
		) {
			return false;
		}
		layer.width = layerWidth;
		layer.height = layerHeight;

		const layerCtx = layer.getContext('2d');
		if (!layerCtx) return false;
		layerCtx.setTransform(
			matrix.a,
			matrix.b,
			matrix.c,
			matrix.d,
			matrix.e - minX,
			matrix.f - minY
		);

		// Draw the subtree at full alpha into the layer; the node alpha is
		// still on the main context and applies to the composite below.
		const previousCtx = this.ctx;
		this.ctx = layerCtx;
		try {
			this.drawSubtreeBody(node, 1, animation);
		} finally {
			this.ctx = previousCtx;
		}

		// Keep the layer where the blurred mask shape is opaque, fading the
		// edge over roughly the feather band.
		layerCtx.save();
		layerCtx.globalCompositeOperation = 'destination-in';
		layerCtx.filter = `blur(${(feather * 0.5 * scale).toFixed(2)}px)`;
		layerCtx.fillStyle = '#ffffff';
		this.traceMaskPath(layerCtx, node);
		layerCtx.fill();
		layerCtx.restore();

		ctx.save();
		ctx.setTransform(1, 0, 0, 1, 0, 0);
		ctx.drawImage(layer, minX, minY);
		ctx.restore();
		return true;
	}

	/** Paints the node fill/component/text and its children in the current transform. */
	private drawSubtreeBody(
		node: UINode,
		inheritedAlpha: number,
		animation?: AnimationContext
	) {
		const { ctx } = this;
		const { x, y, width, height } = node.transform;
		const { style } = node;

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

		const blur = style.blur;
		if (blur?.enabled && blur.radius > 0) {
			// Canvas filter lengths are device pixels and ignore the CTM, so scale
			// the GUI-space radius to keep the effect stable while zooming/exporting.
			const matrix = ctx.getTransform();
			const scale = Math.max(
				Math.hypot(matrix.a, matrix.b),
				Math.hypot(matrix.c, matrix.d)
			);
			ctx.filter = `blur(${(blur.radius * Math.max(0.01, scale)).toFixed(2)}px)`;
		}

		if (!drawsOwnBase && style.fillType !== 'none' && width > 0 && height > 0) {
			if (style.shadow?.enabled) this.drawShadowBackdrop(node);
			this.paintFill(node);
		}

		const drawsBorder =
			!drawsOwnBase &&
			Boolean(style.border?.enabled) &&
			(style.border?.width ?? 0) > 0;
		if (drawsBorder && node.type !== 'image' && node.type !== 'svg' && style.border) {
			this.strokeRoundedRect(
				x,
				y,
				width,
				height,
				style.radius,
				style.border.color,
				style.border.width
			);
		}

		this.renderComponent(node);

		// Images paint over the fill, so their border must sit on top of them.
		if (drawsBorder && (node.type === 'image' || node.type === 'svg') && style.border) {
			this.strokeRoundedRect(
				x,
				y,
				width,
				height,
				style.radius,
				style.border.color,
				style.border.width
			);
		}

		if (node.type === 'text' && node.textProps) {
			this.renderMinecraftText(node);
		}

		if (node.clipContent && node.children.length > 0) {
			ctx.save();
			this.drawRoundedPath(x, y, width, height, style.radius);
			ctx.clip();
			for (const child of node.children) {
				this.renderNode(child, inheritedAlpha, animation);
			}
			ctx.restore();
		} else {
			for (const child of node.children) {
				this.renderNode(child, inheritedAlpha, animation);
			}
		}
	}

	/**
	 * Alpha multiplier (0..1) of the mask at a point in the node's parent
	 * frame. With feather 0 this is the hard clip (1 inside, 0 outside);
	 * with feather it ramps linearly across the feather band centred on
	 * the hard edge, matching the blurred composite in the renderer.
	 */
	private maskAlphaAt(node: UINode, localX: number, localY: number): number {
		const mask = node.style.mask;
		if (!mask?.enabled) return 1;
		const { x, y, width, height } = node.transform;
		const feather = Math.max(0, Math.min(mask.feather ?? 0, 100));
		const inset = Math.max(
			0,
			Math.min(mask.inset ?? 0, Math.min(width, height) / 2)
		);

		// Signed distance to the mask edge: positive inside, negative outside.
		let distance: number;
		if (mask.shape === 'ellipse') {
			const rx = Math.max(1, width / 2 - inset);
			const ry = Math.max(1, height / 2 - inset);
			const nx = (localX - (x + width / 2)) / rx;
			const ny = (localY - (y + height / 2)) / ry;
			distance = (1 - Math.hypot(nx, ny)) * Math.min(rx, ry);
		} else {
			const dx = Math.min(localX - (x + inset), x + width - inset - localX);
			const dy = Math.min(localY - (y + inset), y + height - inset - localY);
			distance = Math.min(dx, dy);
		}

		if (feather <= 0) return distance >= 0 ? 1 : 0;
		return clamp01(0.5 + distance / feather);
	}

	/** Draws a blurred, spread-expanded shadow copy behind the node fill. */
	private drawShadowBackdrop(node: UINode) {
		const shadow = node.style.shadow;
		if (!shadow?.enabled) return;
		const { ctx } = this;
		const { x, y, width, height } = node.transform;
		const spread = Math.max(0, shadow.spread);

		ctx.save();
		ctx.shadowColor = safeColor(shadow.color, 'rgba(0, 0, 0, 0.5)');
		// Canvas shadow lengths are device pixels and ignore the CTM, so scale
		// them with zoom/export density like the blur filter above.
		const matrix = ctx.getTransform();
		const ctmScale = Math.max(
			Math.hypot(matrix.a, matrix.b),
			Math.hypot(matrix.c, matrix.d)
		);
		ctx.shadowBlur = Math.max(0, shadow.blur) * Math.max(0.01, ctmScale);
		ctx.shadowOffsetX = shadow.offsetX * Math.max(0.01, ctmScale);
		ctx.shadowOffsetY = shadow.offsetY * Math.max(0.01, ctmScale);
		const radius = node.style.radius.map((value) => value + spread) as [
			number,
			number,
			number,
			number,
		];
		this.drawRoundedPath(
			x - spread,
			y - spread,
			width + spread * 2,
			height + spread * 2,
			radius
		);
		ctx.fillStyle = safeColor(shadow.color, 'rgba(0, 0, 0, 0.5)');
		ctx.fill();
		ctx.restore();
	}

	private paintFill(node: UINode) {
		const { ctx } = this;
		const { x, y, width, height } = node.transform;
		const { style } = node;
		this.drawRoundedPath(x, y, width, height, style.radius);

		if (style.fillType === 'gradient' && style.gradient) {
			const gradient = style.gradient;
			let grad: CanvasGradient;
			if (gradient.type === 'radial') {
				const cx = x + width / 2;
				const cy = y + height / 2;
				grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(width, height) / 2);
			} else {
				const rad = ((gradient.angle ?? 90) * Math.PI) / 180;
				const cx = x + width / 2;
				const cy = y + height / 2;
				const half =
					(Math.abs(width * Math.cos(rad)) + Math.abs(height * Math.sin(rad))) / 2;
				const dx = Math.cos(rad) * half;
				const dy = Math.sin(rad) * half;
				grad = ctx.createLinearGradient(cx - dx, cy - dy, cx + dx, cy + dy);
			}
			grad.addColorStop(0, safeColor(gradient.startColor, '#ffffff'));
			grad.addColorStop(1, safeColor(gradient.endColor, '#000000'));
			ctx.fillStyle = grad;
		} else {
			ctx.fillStyle = safeColor(style.fillColor, '#ffffff');
		}
		ctx.fill();
	}

	private strokeRoundedRect(
		x: number,
		y: number,
		width: number,
		height: number,
		radius: [number, number, number, number],
		color: string,
		borderWidth: number
	) {
		const { ctx } = this;
		const bw = Math.max(0, borderWidth);
		if (bw <= 0 || width <= bw || height <= bw) return;
		const inset = bw / 2;
		const innerRadius = radius.map((value) => Math.max(0, value - inset)) as [
			number,
			number,
			number,
			number,
		];
		this.drawRoundedPath(
			x + inset,
			y + inset,
			Math.max(1, width - bw),
			Math.max(1, height - bw),
			innerRadius
		);
		ctx.strokeStyle = safeColor(color, '#ffffff');
		ctx.lineWidth = bw;
		ctx.stroke();
	}

	private drawRoundedPath(
		x: number,
		y: number,
		w: number,
		h: number,
		radius: [number, number, number, number]
	) {
		const { ctx } = this;
		const limit = Math.max(0, Math.min(w, h) / 2);
		const [tl, tr, br, bl] = radius.map((value) =>
			Math.min(limit, Math.max(0, Number.isFinite(value) ? value : 0))
		);

		ctx.beginPath();
		ctx.moveTo(x + tl, y);
		ctx.lineTo(x + w - tr, y);
		ctx.quadraticCurveTo(x + w, y, x + w, y + tr);
		ctx.lineTo(x + w, y + h - br);
		ctx.quadraticCurveTo(x + w, y + h, x + w - br, y + h);
		ctx.lineTo(x + bl, y + h);
		ctx.quadraticCurveTo(x, y + h, x, y + h - bl);
		ctx.lineTo(x, y + tl);
		ctx.quadraticCurveTo(x, y, x + tl, y);
		ctx.closePath();
	}

	private fillCircle(cx: number, cy: number, radius: number, color: string) {
		const { ctx } = this;
		ctx.beginPath();
		ctx.arc(cx, cy, Math.max(0, radius), 0, Math.PI * 2);
		ctx.fillStyle = safeColor(color, '#ffffff');
		ctx.fill();
	}

	private contrastColor(hex: string): string {
		const { r, g, b } = parseHexColor(hex);
		const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
		return luminance > 150 ? '#000000' : '#ffffff';
	}

	private renderImage(node: UINode) {
		const props = node.imageProps;
		if (!props) return;
		this.renderRasterImage(
			node,
			props.src,
			props.naturalWidth,
			props.naturalHeight,
			props.fit,
			props.tint,
			props.smoothing,
			'IMAGE',
			false
		);
	}

	private renderSvg(node: UINode) {
		const props = node.svgProps;
		if (!props) return;
		if (!props.source.trim()) {
			const { x, y, width, height } = node.transform;
			this.drawImagePlaceholder(x, y, width, height, 'SVG');
			return;
		}
		this.renderRasterImage(
			node,
			svgToDataUrl(props.source),
			props.naturalWidth,
			props.naturalHeight,
			props.fit,
			props.tint,
			props.smoothing,
			'SVG',
			true
		);
	}

	private renderRasterImage(
		node: UINode,
		source: string,
		naturalWidth: number,
		naturalHeight: number,
		fit: 'stretch' | 'contain' | 'cover',
		tint: string,
		smoothing: boolean,
		placeholder: string,
		vector: boolean
	) {
		const { ctx } = this;
		const { x, y, width, height } = node.transform;
		const radius = node.style.radius;

		ctx.save();
		if (fit === 'cover' || radius.some((value) => value > 0)) {
			this.drawRoundedPath(x, y, width, height, radius);
			ctx.clip();
		}

		const image = source ? ensureImage(source, this.onAssetReady) : null;
		if (!image || !isImageReady(image)) {
			this.drawImagePlaceholder(x, y, width, height, placeholder);
			ctx.restore();
			return;
		}

		const widthValue = Math.max(1, naturalWidth || image.naturalWidth);
		const heightValue = Math.max(1, naturalHeight || image.naturalHeight);
		const rect = fitImageRect({ x, y, width, height }, widthValue, heightValue, fit);
		ctx.imageSmoothingEnabled = smoothing;
		const transform = ctx.getTransform();
		const drawScale = Math.max(Math.abs(transform.a), Math.abs(transform.d));
		const tintTarget = vector
			? Math.max(rect.width, rect.height) * drawScale
			: undefined;
		ctx.drawImage(
			getTintedImage(source, image, tint, tintTarget),
			rect.x,
			rect.y,
			rect.width,
			rect.height
		);
		ctx.restore();
	}

	private drawImagePlaceholder(
		x: number,
		y: number,
		width: number,
		height: number,
		label = 'IMAGE'
	) {
		if (width <= 0 || height <= 0) return;
		const { ctx } = this;
		ctx.save();
		ctx.strokeStyle = 'rgba(160, 160, 160, 0.6)';
		ctx.lineWidth = 1;
		ctx.setLineDash([4, 4]);
		ctx.strokeRect(x + 0.5, y + 0.5, Math.max(0, width - 1), Math.max(0, height - 1));
		ctx.setLineDash([]);
		ctx.beginPath();
		ctx.moveTo(x, y);
		ctx.lineTo(x + width, y + height);
		ctx.moveTo(x + width, y);
		ctx.lineTo(x, y + height);
		ctx.stroke();
		ctx.fillStyle = 'rgba(226, 226, 226, 0.85)';
		ctx.font = '600 10px Inter, sans-serif';
		ctx.textAlign = 'center';
		ctx.textBaseline = 'middle';
		ctx.fillText(label, x + width / 2, y + height / 2);
		ctx.restore();
	}

	private renderComponent(node: UINode) {
		const { ctx } = this;
		const { x, y, width, height } = node.transform;
		const style: NodeStyle = node.style;

		if (node.type === 'image' && node.imageProps) {
			this.renderImage(node);
			return;
		}

		if (node.type === 'svg' && node.svgProps) {
			this.renderSvg(node);
			return;
		}

		if (node.type === 'switch' && node.switchProps) {
			const { checked, accentColor } = node.switchProps;
			const trackW = Math.max(2, width);
			const trackH = Math.max(2, height);
			const radius = Math.min(trackW, trackH) / 2;

			ctx.save();
			if (style.shadow?.enabled) {
				ctx.shadowColor = safeColor(style.shadow.color, 'rgba(0, 0, 0, 0.4)');
				ctx.shadowBlur = Math.max(0, style.shadow.blur);
				ctx.shadowOffsetX = style.shadow.offsetX;
				ctx.shadowOffsetY = style.shadow.offsetY;
			}
			this.drawRoundedPath(x, y, trackW, trackH, [radius, radius, radius, radius]);
			ctx.fillStyle = safeColor(checked ? accentColor : style.fillColor, '#404040');
			ctx.fill();
			ctx.restore();

			if (style.border?.enabled && style.border.width > 0) {
				this.strokeRoundedRect(
					x,
					y,
					trackW,
					trackH,
					[radius, radius, radius, radius],
					style.border.color,
					style.border.width
				);
			}

			const knobSize = Math.min(
				Math.max(2, trackH - 6),
				Math.max(2, trackW - 4)
			);
			const pad = Math.min(3, Math.max(1, (trackH - knobSize) / 2));
			const knobX = checked ? x + trackW - knobSize - pad : x + pad;
			const knobY = y + (trackH - knobSize) / 2;
			const knobRadius = knobSize / 2;

			ctx.save();
			ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
			ctx.shadowBlur = 3;
			ctx.shadowOffsetY = 1;
			this.drawRoundedPath(knobX, knobY, knobSize, knobSize, [
				knobRadius,
				knobRadius,
				knobRadius,
				knobRadius,
			]);
			ctx.fillStyle = checked ? this.contrastColor(accentColor) : '#fafafa';
			ctx.fill();
			ctx.restore();
			return;
		}

		if (node.type === 'slider' && node.sliderProps) {
			const { min, max, value, accentColor } = node.sliderProps;
			const range = max - min || 1;
			const progress = Math.min(1, Math.max(0, (value - min) / range));
			const knobRadius = Math.max(1, Math.min(height / 2 + 1, width / 2));
			const travel = Math.max(0, width - knobRadius * 2);
			const knobX = x + knobRadius + progress * travel;
			const knobY = y + height / 2;
			const fillWidth = Math.min(width, Math.max(0, knobX - x));

			if (fillWidth > 0 && height > 0) {
				this.drawRoundedPath(x, y, fillWidth, height, [
					height / 2,
					height / 2,
					height / 2,
					height / 2,
				]);
				ctx.fillStyle = safeColor(accentColor, '#fafafa');
				ctx.fill();
			}

			ctx.save();
			ctx.shadowColor = 'rgba(0, 0, 0, 0.3)';
			ctx.shadowBlur = 3;
			ctx.shadowOffsetY = 1;
			this.fillCircle(knobX, knobY, knobRadius, accentColor);
			ctx.restore();
			ctx.beginPath();
			ctx.arc(knobX, knobY, Math.max(0, knobRadius - 0.75), 0, Math.PI * 2);
			ctx.lineWidth = 1.5;
			ctx.strokeStyle = this.contrastColor(accentColor);
			ctx.stroke();
			return;
		}

		if (node.type === 'progressBar' && node.progressBarProps) {
			const { value, barColor } = node.progressBarProps;
			const progress = Math.min(1, Math.max(0, value / 100));
			const fillWidth = width * progress;
			if (fillWidth <= 0) return;

			const radius = Math.min(width / 2, height / 2, fillWidth / 2);
			this.drawRoundedPath(x, y, fillWidth, height, [radius, radius, radius, radius]);
			ctx.fillStyle = safeColor(barColor, '#fafafa');
			ctx.fill();
			return;
		}

		if (node.type === 'badge' && node.badgeProps) {
			const { label, textColor } = node.badgeProps;
			if (!label) return;

			ctx.save();
			ctx.font = '600 11px Inter, sans-serif';
			ctx.textAlign = 'center';
			ctx.textBaseline = 'middle';
			ctx.fillStyle = safeColor(textColor, '#181818');
			ctx.fillText(label, x + width / 2, y + height / 2, Math.max(0, width - 12));
			ctx.restore();
			return;
		}

		if (node.type === 'checkbox' && node.checkboxProps) {
			const { label, checked, accentColor, textColor } = node.checkboxProps;
			const boxSize = Math.max(0, Math.min(height, 16, width));
			const boxY = y + (height - boxSize) / 2;
			const boxRadius = Math.min(4, boxSize / 4);
			const borderColor = checked ? accentColor : (style.border?.color ?? '#535353');
			const borderWidth = style.border?.width ?? 1.5;

			ctx.save();
			if (style.shadow?.enabled) {
				ctx.shadowColor = safeColor(style.shadow.color, 'rgba(0, 0, 0, 0.4)');
				ctx.shadowBlur = Math.max(0, style.shadow.blur);
				ctx.shadowOffsetX = style.shadow.offsetX;
				ctx.shadowOffsetY = style.shadow.offsetY;
			}
			this.drawRoundedPath(x, boxY, boxSize, boxSize, [
				boxRadius,
				boxRadius,
				boxRadius,
				boxRadius,
			]);
			if (checked) {
				ctx.fillStyle = safeColor(accentColor, '#fafafa');
				ctx.fill();
			} else if (style.fillType === 'solid') {
				ctx.fillStyle = safeColor(style.fillColor, '#181818');
				ctx.fill();
			}
			ctx.lineWidth = Math.max(0, borderWidth);
			ctx.strokeStyle = safeColor(borderColor, '#535353');
			ctx.stroke();
			ctx.restore();

			if (checked && boxSize > 4) {
				ctx.save();
				ctx.beginPath();
				ctx.strokeStyle = this.contrastColor(accentColor);
				ctx.lineWidth = Math.max(1.5, boxSize * 0.12);
				ctx.lineCap = 'round';
				ctx.lineJoin = 'round';
				ctx.moveTo(x + boxSize * 0.25, boxY + boxSize * 0.52);
				ctx.lineTo(x + boxSize * 0.44, boxY + boxSize * 0.72);
				ctx.lineTo(x + boxSize * 0.78, boxY + boxSize * 0.3);
				ctx.stroke();
				ctx.restore();
			}

			this.drawInlineLabel(label, x + boxSize + 8, y, width - boxSize - 8, height, textColor);
			return;
		}

		if (node.type === 'radio' && node.radioProps) {
			const { label, checked, accentColor, textColor } = node.radioProps;
			const size = Math.max(0, Math.min(height, 16, width));
			const cx = x + size / 2;
			const cy = y + height / 2;
			const borderColor = checked ? accentColor : (style.border?.color ?? '#535353');
			const borderWidth = Math.max(1, style.border?.width ?? 1.5);

			ctx.save();
			if (style.shadow?.enabled) {
				ctx.shadowColor = safeColor(style.shadow.color, 'rgba(0, 0, 0, 0.4)');
				ctx.shadowBlur = Math.max(0, style.shadow.blur);
			}
			this.fillCircle(cx, cy, size / 2, checked ? accentColor : '#00000000');
			ctx.beginPath();
			ctx.arc(cx, cy, Math.max(0, size / 2 - borderWidth / 2), 0, Math.PI * 2);
			ctx.lineWidth = borderWidth;
			ctx.strokeStyle = safeColor(borderColor, '#535353');
			ctx.stroke();
			if (checked) {
				this.fillCircle(cx, cy, Math.max(1.5, size * 0.22), this.contrastColor(accentColor));
			}
			ctx.restore();

			this.drawInlineLabel(label, x + size + 8, y, width - size - 8, height, textColor);
			return;
		}

		if (node.type === 'input' && node.inputProps) {
			const { value, placeholder, textColor, placeholderColor } = node.inputProps;
			const text = value || placeholder;
			if (!text) return;

			ctx.save();
			ctx.font = '400 12px Inter, sans-serif';
			ctx.textAlign = 'left';
			ctx.textBaseline = 'middle';
			ctx.fillStyle = safeColor(value ? textColor : placeholderColor, '#a2a2a2');
			ctx.fillText(text, x + 10, y + height / 2, Math.max(0, width - 20));
			ctx.restore();
			return;
		}

		if (node.type === 'dropdown' && node.dropdownProps) {
			const { value, placeholder, textColor, placeholderColor, chevronColor } =
				node.dropdownProps;
			const text = value || placeholder;

			ctx.save();
			ctx.font = '400 12px Inter, sans-serif';
			ctx.textAlign = 'left';
			ctx.textBaseline = 'middle';
			ctx.fillStyle = safeColor(value ? textColor : placeholderColor, '#a2a2a2');
			if (text) ctx.fillText(text, x + 10, y + height / 2, Math.max(0, width - 32));

			const chevronSize = Math.min(8, height * 0.4);
			const ccx = x + width - 14;
			const ccy = y + height / 2;
			ctx.beginPath();
			ctx.moveTo(ccx - chevronSize / 2, ccy - chevronSize / 4);
			ctx.lineTo(ccx, ccy + chevronSize / 4);
			ctx.lineTo(ccx + chevronSize / 2, ccy - chevronSize / 4);
			ctx.lineWidth = 1.5;
			ctx.lineCap = 'round';
			ctx.lineJoin = 'round';
			ctx.strokeStyle = safeColor(chevronColor, '#a2a2a2');
			ctx.stroke();
			ctx.restore();
			return;
		}

		if (node.type === 'keybind' && node.keybindProps) {
			const { label, keyLabel, labelColor, keyColor, keyTextColor, showLabel } =
				node.keybindProps;
			const capHeight = Math.max(12, Math.min(height, 18));
			const capY = y + (height - capHeight) / 2;
			ctx.save();
			ctx.font = '600 10px Inter, sans-serif';
			const capWidth = Math.min(
				Math.max(1, width),
				Math.max(18, ctx.measureText(keyLabel || '?').width + 10)
			);
			const capX = showLabel ? x + width - capWidth : x + (width - capWidth) / 2;

			if (showLabel && label) {
				this.drawInlineLabel(label, x, y, Math.max(0, width - capWidth - 8), height, labelColor);
			}

			const radius = Math.min(4, capHeight / 3);
			this.drawRoundedPath(capX, capY, capWidth, capHeight, [radius, radius, radius, radius]);
			ctx.fillStyle = safeColor(keyColor, '#272727');
			ctx.fill();
			ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
			ctx.lineWidth = 1;
			ctx.stroke();

			ctx.fillStyle = safeColor(keyTextColor, '#fafafa');
			ctx.font = '600 10px Inter, sans-serif';
			ctx.textAlign = 'center';
			ctx.textBaseline = 'middle';
			ctx.fillText(keyLabel || '?', capX + capWidth / 2, capY + capHeight / 2 + 0.5);
			ctx.restore();
			return;
		}

		if (node.type === 'scrollbar' && node.scrollbarProps) {
			const { orientation, value, thumbRatio, thumbColor } = node.scrollbarProps;
			const vertical = orientation !== 'horizontal';
			const trackLength = vertical ? height : width;
			const thickness = vertical ? width : height;
			if (trackLength <= 0 || thickness <= 0) return;

			const ratio = Math.min(1, Math.max(0.05, thumbRatio));
			const thumbLength = Math.min(
				trackLength,
				Math.max(Math.min(thickness, 12), trackLength * ratio)
			);
			const travel = Math.max(0, trackLength - thumbLength);
			const offset = (travel * Math.min(100, Math.max(0, value))) / 100;
			const radius = Math.min(thickness / 2, 4);

			if (vertical) {
				this.drawRoundedPath(x, y + offset, thickness, thumbLength, [
					radius,
					radius,
					radius,
					radius,
				]);
			} else {
				this.drawRoundedPath(x + offset, y, thumbLength, thickness, [
					radius,
					radius,
					radius,
					radius,
				]);
			}
			ctx.fillStyle = safeColor(thumbColor, '#fafafa');
			ctx.fill();
			return;
		}

		if (node.type === 'tabs' && node.tabsProps) {
			const labels = parseTabLabels(node.tabsProps.items);
			const layout = layoutTabs(width, height, labels);
			if (!layout) return;

			const active = Math.min(labels.length - 1, Math.max(0, node.tabsProps.activeIndex));
			const radius = layout.itemHeight / 2;

			labels.forEach((label, index) => {
				const itemX = x + layout.items[index].x;
				const itemY = y + layout.padding;
				const itemWidth = layout.items[index].width;
				if (index === active) {
					ctx.save();
					this.drawRoundedPath(itemX, itemY, itemWidth, layout.itemHeight, [
						radius,
						radius,
						radius,
						radius,
					]);
					ctx.fillStyle = safeColor(node.tabsProps?.activeFillColor, '#2c2c2c');
					ctx.fill();
					if (node.tabsProps?.activeBorderColor) {
						ctx.lineWidth = 1;
						ctx.strokeStyle = safeColor(node.tabsProps.activeBorderColor, '#434343');
						ctx.stroke();
					}
					ctx.restore();
				}

				ctx.save();
				ctx.font = `600 ${layout.fontSize}px Inter, sans-serif`;
				ctx.textAlign = 'center';
				ctx.textBaseline = 'middle';
				ctx.fillStyle = safeColor(
					index === active ? node.tabsProps?.activeTextColor : node.tabsProps?.textColor,
					index === active ? '#fafafa' : '#a2a2a2'
				);
				ctx.fillText(
					label,
					itemX + itemWidth / 2,
					itemY + layout.itemHeight / 2,
					Math.max(0, itemWidth - 8)
				);
				ctx.restore();
			});
			return;
		}

		if (node.type === 'searchBar' && node.searchBarProps) {
			const { value, placeholder, textColor, placeholderColor, iconColor, showIcon } =
				node.searchBarProps;
			const text = value || placeholder;
			const fontSize = Math.min(16, Math.max(10, height * 0.46));
			const iconSize = Math.min(8, Math.max(4, height * 0.34));
			const iconCx = x + 14;
			const iconCy = y + height / 2;
			const iconRadius = iconSize / 2;

			if (showIcon) {
				ctx.save();
				ctx.strokeStyle = safeColor(iconColor, '#a2a2a2');
				ctx.lineWidth = Math.max(1, height * 0.05);
				ctx.lineCap = 'round';
				ctx.beginPath();
				ctx.arc(iconCx, iconCy - 0.5, iconRadius, 0, Math.PI * 2);
				ctx.stroke();
				ctx.beginPath();
				ctx.moveTo(iconCx + iconRadius * 0.72, iconCy + iconRadius * 0.22);
				ctx.lineTo(iconCx + iconRadius * 1.45, iconCy + iconRadius * 0.95);
				ctx.stroke();
				ctx.restore();
			}

			if (text) {
				const left = x + (showIcon ? 26 : 12);
				ctx.save();
				ctx.font = `400 ${fontSize}px Inter, sans-serif`;
				ctx.textAlign = 'left';
				ctx.textBaseline = 'middle';
				ctx.fillStyle = safeColor(value ? textColor : placeholderColor, '#a2a2a2');
				ctx.fillText(
					text,
					left,
					y + height / 2,
					Math.max(0, x + width - left - 12)
				);
				ctx.restore();
			}
			return;
		}

		if (node.type === 'moduleRow' && node.moduleRowProps) {
			const { label, enabled, expanded, textColor, accentColor, chevronColor, showChevron } =
				node.moduleRowProps;
			const fontSize = Math.min(13, Math.max(9, height * 0.38));
			const arrowPadding = 14;
			const labelWidth = Math.max(0, width - (showChevron ? arrowPadding + 14 : 12));

			ctx.save();
			ctx.font = `500 ${fontSize}px Inter, sans-serif`;
			ctx.textAlign = 'left';
			ctx.textBaseline = 'middle';
			ctx.fillStyle = safeColor(enabled ? accentColor : textColor, '#a2a2a2');
			if (label) ctx.fillText(label, x + 10, y + height / 2, labelWidth);
			ctx.restore();

			if (showChevron && width > 24) {
				const size = Math.min(7, Math.max(3, height * 0.2));
				const cx = x + width - arrowPadding;
				const cy = y + height / 2;
				ctx.save();
				ctx.beginPath();
				if (expanded) {
					ctx.moveTo(cx - size / 2, cy - size / 4);
					ctx.lineTo(cx, cy + size / 4);
					ctx.lineTo(cx + size / 2, cy - size / 4);
				} else {
					ctx.moveTo(cx - size / 4, cy - size / 2);
					ctx.lineTo(cx + size / 4, cy);
					ctx.lineTo(cx - size / 4, cy + size / 2);
				}
				ctx.lineWidth = 1.4;
				ctx.lineCap = 'round';
				ctx.lineJoin = 'round';
				ctx.strokeStyle = safeColor(chevronColor, '#727272');
				ctx.stroke();
				ctx.restore();
			}
			return;
		}

		if (node.type === 'colorSwatch' && node.colorSwatchProps) {
			const { label, color, valueText, textColor, valueColor, showValue } =
				node.colorSwatchProps;
			const swatchHeight = Math.max(10, height - 8);
			const swatchWidth = Math.min(30, swatchHeight * 1.35);
			const swatchX = x + width - swatchWidth - 6;
			const swatchY = y + (height - swatchHeight) / 2;
			const valueTextWidth = showValue ? Math.min(72, width * 0.36) : 0;

			this.drawInlineLabel(
				label,
				x + 10,
				y,
				Math.max(0, swatchX - x - 16 - valueTextWidth),
				height,
				textColor
			);

			if (showValue) {
				const value = valueText || color.toUpperCase();
				ctx.save();
				ctx.font = '600 10px Inter, sans-serif';
				ctx.textAlign = 'right';
				ctx.textBaseline = 'middle';
				ctx.fillStyle = safeColor(valueColor, '#a2a2a2');
				ctx.fillText(value, swatchX - 6, y + height / 2, valueTextWidth);
				ctx.restore();
			}

			this.drawRoundedPath(swatchX, swatchY, swatchWidth, swatchHeight, [3, 3, 3, 3]);
			ctx.fillStyle = safeColor(color, '#727272');
			ctx.fill();
			ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
			ctx.lineWidth = 1;
			ctx.stroke();
			return;
		}

		if (node.type === 'circle') {
			const radius = Math.min(width, height) / 2;
			if (radius <= 0) return;
			const cx = x + width / 2;
			const cy = y + height / 2;

			if (style.fillType !== 'none' && style.shadow?.enabled) {
				ctx.save();
				ctx.shadowColor = safeColor(style.shadow.color, 'rgba(0, 0, 0, 0.4)');
				ctx.shadowBlur = Math.max(0, style.shadow.blur);
				ctx.shadowOffsetX = style.shadow.offsetX;
				ctx.shadowOffsetY = style.shadow.offsetY;
				this.fillCircle(cx, cy, radius, safeColor(style.shadow.color, '#00000055'));
				ctx.restore();
			}

			if (style.fillType !== 'none') {
				ctx.save();
				ctx.beginPath();
				ctx.arc(cx, cy, radius, 0, Math.PI * 2);
				if (style.fillType === 'gradient' && style.gradient) {
					const gradient = style.gradient;
					const startColor = safeColor(gradient.startColor, '#727272');
					const endColor = safeColor(gradient.endColor, '#afafaf');
					let grad: CanvasGradient;
					if (gradient.type === 'radial') {
						grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
					} else {
						const radians = ((((gradient.angle ?? 90) % 360) + 360) % 360) * (Math.PI / 180);
						const dx = Math.cos(radians) * radius;
						const dy = Math.sin(radians) * radius;
						grad = ctx.createLinearGradient(cx - dx, cy - dy, cx + dx, cy + dy);
					}
					grad.addColorStop(0, startColor);
					grad.addColorStop(1, endColor);
					ctx.fillStyle = grad;
				} else {
					ctx.fillStyle = safeColor(style.fillColor, '#727272');
				}
				ctx.fill();
				ctx.restore();
			}

			if (style.border?.enabled && style.border.width > 0) {
				ctx.save();
				ctx.beginPath();
				ctx.arc(cx, cy, radius, 0, Math.PI * 2);
				ctx.lineWidth = style.border.width;
				ctx.strokeStyle = safeColor(style.border.color, '#ffffff');
				ctx.stroke();
				ctx.restore();
			}
			return;
		}

		if (node.type === 'line' && node.lineProps) {
			const p = node.lineProps;
			const x0 = x + (width * p.startX) / 100;
			const y0 = y + (height * p.startY) / 100;
			const x1 = x + (width * p.endX) / 100;
			const y1 = y + (height * p.endY) / 100;

			ctx.save();
			ctx.beginPath();
			ctx.moveTo(x0, y0);
			ctx.lineTo(x1, y1);
			ctx.lineWidth = Math.max(0.1, p.thickness);
			ctx.lineCap = 'round';
			ctx.strokeStyle = safeColor(p.color, '#f4f4f4');
			ctx.stroke();
			ctx.restore();
			return;
		}

		if (node.type === 'triangle' && node.triangleProps) {
			const p = node.triangleProps;
			const ax = x + (width * p.ax) / 100;
			const ay = y + (height * p.ay) / 100;
			const bx = x + (width * p.bx) / 100;
			const by = y + (height * p.by) / 100;
			const cx = x + (width * p.cx) / 100;
			const cy = y + (height * p.cy) / 100;

			if (style.fillType !== 'none') {
				ctx.save();
				ctx.beginPath();
				ctx.moveTo(ax, ay);
				ctx.lineTo(bx, by);
				ctx.lineTo(cx, cy);
				ctx.closePath();
				ctx.fillStyle = safeColor(
					style.fillType === 'gradient'
						? (style.gradient?.startColor ?? style.fillColor)
						: style.fillColor,
					'#afafaf'
				);
				ctx.fill();
				ctx.restore();
			}

			if (style.border?.enabled && style.border.width > 0) {
				ctx.save();
				ctx.beginPath();
				ctx.moveTo(ax, ay);
				ctx.lineTo(bx, by);
				ctx.lineTo(cx, cy);
				ctx.closePath();
				ctx.lineWidth = style.border.width;
				ctx.lineJoin = 'round';
				ctx.strokeStyle = safeColor(style.border.color, '#ffffff');
				ctx.stroke();
				ctx.restore();
			}
			return;
		}

		if (node.type === 'rangeProgress' && node.rangeProgressProps) {
			const { start, end, barColor } = node.rangeProgressProps;
			const startX = x + (width * Math.min(100, Math.max(0, start))) / 100;
			const endX = x + (width * Math.min(100, Math.max(start, end))) / 100;
			const radius = Math.max(0, Math.min(height / 2, style.radius[0] ?? height / 2));

			if (style.fillType !== 'none') {
				this.drawRoundedPath(x, y, width, height, [radius, radius, radius, radius]);
				ctx.fillStyle = safeColor(style.fillColor, '#272727');
				ctx.fill();
			}

			if (endX > startX) {
				ctx.save();
				this.drawRoundedPath(x, y, width, height, [radius, radius, radius, radius]);
				ctx.clip();
				this.drawRoundedPath(startX, y, endX - startX, height, [
					radius,
					radius,
					radius,
					radius,
				]);
				ctx.fillStyle = safeColor(barColor, '#727272');
				ctx.fill();
				ctx.restore();
			}
			return;
		}

		if (node.type === 'glass' && node.glassProps) {
			const { tintColor, borderColor, strokeWidth } = node.glassProps;
			const radius = Math.max(0, style.radius[0] ?? 0);

			// NanoVGUtils.glass always draws its own soft shadow before the tint.
			ctx.save();
			ctx.shadowColor = 'rgba(0, 0, 0, 0.25)';
			ctx.shadowBlur = 8;
			this.drawRoundedPath(x, y, width, height, [radius, radius, radius, radius]);
			ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
			ctx.fill();
			ctx.restore();

			this.drawRoundedPath(x, y, width, height, [radius, radius, radius, radius]);
			ctx.fillStyle = safeColor(tintColor, '#ffffff20');
			ctx.fill();

			if (strokeWidth > 0) {
				this.strokeRoundedRect(
					x,
					y,
					width,
					height,
					[radius, radius, radius, radius],
					safeColor(borderColor, '#ffffff30'),
					strokeWidth
				);
			}
			return;
		}

		if (node.type === 'concaveCorner' && node.concaveCornerProps) {
			const { corner, color } = node.concaveCornerProps;
			const radius = Math.min(width, height);
			if (radius <= 0) return;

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

			ctx.save();
			ctx.beginPath();
			if (corner === 'topLeft') {
				ctx.moveTo(cornerX - radius, cornerY);
				ctx.lineTo(cornerX, cornerY);
				ctx.lineTo(cornerX, cornerY - radius);
				ctx.arc(cornerX - radius, cornerY - radius, radius, 0, Math.PI / 2, false);
			} else if (corner === 'bottomLeft') {
				ctx.moveTo(cornerX - radius, cornerY);
				ctx.lineTo(cornerX, cornerY);
				ctx.lineTo(cornerX, cornerY + radius);
				ctx.arc(cornerX - radius, cornerY + radius, radius, 0, -Math.PI / 2, true);
			} else if (corner === 'bottomRight') {
				ctx.moveTo(cornerX + radius, cornerY);
				ctx.lineTo(cornerX, cornerY);
				ctx.lineTo(cornerX, cornerY + radius);
				ctx.arc(cornerX + radius, cornerY + radius, radius, Math.PI, 1.5 * Math.PI, false);
			} else {
				ctx.moveTo(cornerX + radius, cornerY);
				ctx.lineTo(cornerX, cornerY);
				ctx.lineTo(cornerX, cornerY - radius);
				ctx.arc(cornerX + radius, cornerY - radius, radius, Math.PI, 0.5 * Math.PI, true);
			}
			ctx.closePath();
			ctx.fillStyle = safeColor(color, '#727272');
			ctx.fill();
			ctx.restore();
			return;
		}
	}

	private drawInlineLabel(
		label: string,
		x: number,
		y: number,
		maxWidth: number,
		height: number,
		color: string
	) {
		if (!label || maxWidth <= 0) return;
		const { ctx } = this;
		ctx.save();
		ctx.font = '400 12px Inter, sans-serif';
		ctx.textAlign = 'left';
		ctx.textBaseline = 'middle';
		ctx.fillStyle = safeColor(color, '#f4f4f4');
		ctx.fillText(label, x, y + height / 2, maxWidth);
		ctx.restore();
	}

	private fontStack(fontFamily: string): string {
		const font = (fontFamily || '').trim();
		if (!font || font === 'Inter') return '"Inter", sans-serif';
		if (font === 'Minecraftia') return '"Minecraftia", "Silkscreen", monospace';
		if (font === 'JetBrains Mono') return '"JetBrains Mono", monospace';
		const clean = font.replace(/["\\]/g, '').trim();
		if (/mono|code|consolas|courier/i.test(clean)) {
			return `"${clean}", monospace`;
		}
		if (/serif/i.test(clean) && !/sans/i.test(clean)) {
			return `"${clean}", serif`;
		}
		return `"${clean}", sans-serif`;
	}

	private runFont(run: McTextRun, textProps: TextProps): string {
		const italic = run.italic ? 'italic ' : '';
		const bold = run.bold ? 'bold ' : '';
		return `${italic}${bold}${textProps.fontSize}px ${this.fontStack(textProps.fontFamily)}`;
	}

	private parseMcLine(line: string, baseColor: string, baseBold: boolean): McTextRun[] {
		const runs: McTextRun[] = [];
		let color = baseColor;
		let bold = baseBold;
		let italic = false;
		let underline = false;
		let strike = false;
		let buffer = '';

		const flush = () => {
			if (!buffer) return;
			runs.push({ text: buffer, color, bold, italic, underline, strike });
			buffer = '';
		};

		for (let i = 0; i < line.length; i++) {
			const char = line[i];
			if (char === '§' && i + 1 < line.length) {
				const code = line[i + 1].toLowerCase();
				const colorCode = MC_COLOR_CODES.find(
					(entry) => entry.code.toLowerCase() === `§${code}`
				);
				flush();
				if (colorCode) {
					// Minecraft keeps active formatting when the color changes.
					color = colorCode.hex;
				} else if (code === 'l') {
					bold = true;
				} else if (code === 'o') {
					italic = true;
				} else if (code === 'n') {
					underline = true;
				} else if (code === 'm') {
					strike = true;
				} else if (code === 'r') {
					color = baseColor;
					bold = baseBold;
					italic = false;
					underline = false;
					strike = false;
				}
				i += 1;
			} else {
				buffer += char;
			}
		}
		flush();
		return runs;
	}

	private measureLine(runs: McTextRun[], textProps: TextProps): number {
		const { ctx } = this;
		const spacing = textProps.letterSpacing ?? 0;
		let width = 0;
		for (const run of runs) {
			ctx.font = this.runFont(run, textProps);
			width += ctx.measureText(run.text).width + Math.max(0, run.text.length - 1) * spacing;
		}
		return width;
	}

	private renderMinecraftText(node: UINode) {
		const { ctx } = this;
		const textProps = node.textProps;
		if (!textProps) return;
		const { transform } = node;
		const lines = String(textProps.content ?? '').split('\n');
		const spacing = textProps.letterSpacing ?? 0;
		const lineHeight = textProps.fontSize * (textProps.lineHeight ?? 1.2);
		const baseBold = textProps.fontWeight === 'bold';
		const parsed = lines.map((line) =>
			this.parseMcLine(line, safeColor(textProps.textColor, '#ffffff'), baseBold)
		);
		const widths = parsed.map((runs) => this.measureLine(runs, textProps));
		const blockHeight = textProps.fontSize + (lines.length - 1) * lineHeight;
		const top =
			textProps.verticalAlign === 'top'
				? transform.y
				: textProps.verticalAlign === 'bottom'
					? transform.y + transform.height - blockHeight
					: transform.y + (transform.height - blockHeight) / 2;
		const strokeWidth = textProps.strokeWidth ?? 0;
		const hasStroke = strokeWidth > 0 && textProps.strokeColor !== '#00000000';

		const paint = (text: string, px: number, py: number, color: string, stroke: boolean) => {
			ctx.fillStyle = color;
			ctx.strokeStyle = color;
			if (spacing === 0) {
				if (stroke) ctx.strokeText(text, px, py);
				else ctx.fillText(text, px, py);
				return;
			}
			let cursor = px;
			for (const glyph of text) {
				if (stroke) ctx.strokeText(glyph, cursor, py);
				else ctx.fillText(glyph, cursor, py);
				cursor += ctx.measureText(glyph).width + spacing;
			}
		};

		ctx.save();
		ctx.textAlign = 'left';
		ctx.textBaseline = 'top';
		if (hasStroke) ctx.lineWidth = strokeWidth;

		for (let lineIndex = 0; lineIndex < parsed.length; lineIndex++) {
			const lineWidth = widths[lineIndex];
			let cursorX = transform.x;
			if (textProps.textAlign === 'center') {
				cursorX = transform.x + (transform.width - lineWidth) / 2;
			} else if (textProps.textAlign === 'right') {
				cursorX = transform.x + transform.width - lineWidth;
			}
			const lineY = top + lineIndex * lineHeight;

			for (const run of parsed[lineIndex]) {
				ctx.font = this.runFont(run, textProps);
				const runWidth =
					ctx.measureText(run.text).width + Math.max(0, run.text.length - 1) * spacing;

				if (textProps.hasShadow) paint(run.text, cursorX + 1.2, lineY + 1.2, 'rgba(0, 0, 0, 0.65)', false);
				if (hasStroke) paint(run.text, cursorX, lineY, safeColor(textProps.strokeColor!, '#000000'), true);
				paint(run.text, cursorX, lineY, safeColor(run.color, '#ffffff'), false);

				const thickness = Math.max(1, textProps.fontSize * 0.06);
				if (run.underline) {
					ctx.fillRect(
						cursorX,
						lineY + textProps.fontSize * 0.94,
						runWidth,
						thickness
					);
				}
				if (run.strike) {
					ctx.fillRect(
						cursorX,
						lineY + textProps.fontSize * 0.55,
						runWidth,
						thickness
					);
				}

				cursorX += runWidth;
			}
		}

		ctx.restore();
	}

	/** Mirrors drawRoundedPath so clipped children ignore the rounded cut-outs. */
	private pointInClip(
		px: number,
		py: number,
		x: number,
		y: number,
		width: number,
		height: number,
		radius: [number, number, number, number]
	): boolean {
		if (px < x || px > x + width || py < y || py > y + height) return false;
		const limit = Math.max(0, Math.min(width, height) / 2);
		const [tl, tr, br, bl] = radius.map((value) =>
			Math.min(limit, Math.max(0, Number.isFinite(value) ? value : 0))
		);
		const outsideCorner = (dx: number, dy: number, r: number) =>
			r > 0 && dx < r && dy < r && (dx - r) ** 2 + (dy - r) ** 2 > r * r;
		const lx = px - x;
		const ly = py - y;
		return !(
			outsideCorner(lx, ly, tl) ||
			outsideCorner(width - lx, ly, tr) ||
			outsideCorner(width - lx, height - ly, br) ||
			outsideCorner(lx, height - ly, bl)
		);
	}

	private renderGizmo(
		node: UINode,
		zoom: number,
		palette: CanvasPalette,
		animation?: AnimationContext,
		ancestors: UINode[] = []
	) {
		const { ctx } = this;
		const { x, y, width, height } = node.transform;
		const pad = 1;

		ctx.save();
		for (const ancestor of ancestors) {
			this.applyNodeTransform(ancestor, animation);
		}
		this.applyNodeTransform(node, animation);

		ctx.strokeStyle = palette.selection;
		ctx.lineWidth = 1.5 / zoom;
		ctx.strokeRect(x - pad, y - pad, width + pad * 2, height + pad * 2);

		const hasAncestorRotation = ancestors.some((a) => Boolean(a.transform.rotation));
		const isLocked = node.locked || ancestors.some((a) => a.locked);

		if (!isLocked && !hasAncestorRotation) {
			const handles = visibleGizmoHandles({ x, y, width, height }, zoom);
			const hs = HANDLE_SIZE / zoom;
			for (const handle of handles) {
				ctx.fillStyle = palette.handleFill;
				ctx.fillRect(handle.cx - hs / 2, handle.cy - hs / 2, hs, hs);
				ctx.strokeStyle = palette.selection;
				ctx.lineWidth = 1.2 / zoom;
				ctx.strokeRect(handle.cx - hs / 2, handle.cy - hs / 2, hs, hs);
			}
		}

		// The rotate handle sits above the node and turns with it.
		if (!isLocked) {
			const anchor = rotateHandlePoint(node.transform, zoom);
			const radius = ROTATE_HANDLE_RADIUS / zoom;
			ctx.strokeStyle = palette.selection;
			ctx.lineWidth = 1.2 / zoom;
			ctx.beginPath();
			ctx.moveTo(x + width / 2, y);
			ctx.lineTo(anchor.x, anchor.y);
			ctx.stroke();
			ctx.fillStyle = palette.handleFill;
			ctx.beginPath();
			ctx.arc(anchor.x, anchor.y, radius, 0, Math.PI * 2);
			ctx.fill();
			ctx.stroke();
		}

		// Keep the dimension badge a constant size on screen at any zoom.
		const badgeText = `${Math.round(width)} × ${Math.round(height)}`;
		const fontSize = 10 / zoom;
		const padX = 4 / zoom;
		const badgeHeight = 16 / zoom;
		const gap = 6 / zoom;
		ctx.font = `${fontSize}px Inter, sans-serif`;
		const textW = ctx.measureText(badgeText).width;
		const badgeW = textW + padX * 2;
		const badgeX = x + width / 2 - badgeW / 2;
		const badgeY = y + height + gap;

		ctx.fillStyle = palette.badgeFill;
		ctx.fillRect(badgeX, badgeY, badgeW, badgeHeight);
		ctx.fillStyle = palette.badgeText;
		ctx.textAlign = 'left';
		ctx.textBaseline = 'middle';
		ctx.fillText(badgeText, badgeX + padX, badgeY + badgeHeight / 2);

		ctx.restore();
	}

	/** Draws the group gizmo that resizes a multi-node selection as one box. */
	private renderGroupGizmo(bounds: GizmoRect, zoom: number, palette: CanvasPalette) {
		const { ctx } = this;
		const { x, y, width, height } = bounds;

		ctx.save();
		ctx.strokeStyle = palette.selection;
		ctx.lineWidth = 1.5 / zoom;
		ctx.strokeRect(x, y, width, height);

		const hs = HANDLE_SIZE / zoom;
		for (const handle of visibleGizmoHandles(bounds, zoom)) {
			ctx.fillStyle = palette.handleFill;
			ctx.fillRect(handle.cx - hs / 2, handle.cy - hs / 2, hs, hs);
			ctx.strokeStyle = palette.selection;
			ctx.lineWidth = 1.2 / zoom;
			ctx.strokeRect(handle.cx - hs / 2, handle.cy - hs / 2, hs, hs);
		}

		const badgeText = `${Math.round(width)} × ${Math.round(height)}`;
		const fontSize = 10 / zoom;
		const padX = 4 / zoom;
		const badgeHeight = 16 / zoom;
		const gap = 6 / zoom;
		ctx.font = `${fontSize}px Inter, sans-serif`;
		const badgeW = ctx.measureText(badgeText).width + padX * 2;
		const badgeX = x + width / 2 - badgeW / 2;
		const badgeY = y + height + gap;

		ctx.fillStyle = palette.badgeFill;
		ctx.fillRect(badgeX, badgeY, badgeW, badgeHeight);
		ctx.fillStyle = palette.badgeText;
		ctx.textAlign = 'left';
		ctx.textBaseline = 'middle';
		ctx.fillText(badgeText, badgeX + padX, badgeY + badgeHeight / 2);
		ctx.restore();
	}

	/** Returns the group-gizmo handle under a world point, if any. */
	hitTestGroupHandle(
		bounds: GizmoRect,
		worldX: number,
		worldY: number,
		zoom: number
	): HandleType | null {
		return hitGizmoHandle(bounds, worldX, worldY, zoom);
	}

	hitTest(
		nodes: UINode[],
		selectedNode: UINode | null,
		worldX: number,
		worldY: number,
		zoom: number,
		animation?: AnimationContext,
		options?: { includeLocked?: boolean }
	): HitResult {
		// Helper to transform world coords (px, py) to node's local coords by undoing anim and rotation
		const toLocalCoords = (
			node: UINode,
			px: number,
			py: number
		): { lx: number; ly: number } => {
			let x = px;
			let y = py;
			const anim = this.nodeAnimTransform(node, animation);

			// Invert base rotation first
			if (node.transform.rotation) {
				const cx = node.transform.x + node.transform.width / 2;
				const cy = node.transform.y + node.transform.height / 2;
				const angle = (-node.transform.rotation * Math.PI) / 180;
				const dx = x - cx;
				const dy = y - cy;
				x = cx + dx * Math.cos(angle) - dy * Math.sin(angle);
				y = cy + dx * Math.sin(angle) + dy * Math.cos(angle);
			}

			// Invert animation transform
			if (anim) {
				if (anim.dx !== 0 || anim.dy !== 0) {
					x -= anim.dx;
					y -= anim.dy;
				}

				const cx = node.transform.x + node.transform.width / 2;
				const cy = node.transform.y + node.transform.height / 2;

				if (anim.scale !== 1 && anim.scale !== 0) {
					x = cx + (x - cx) / anim.scale;
					y = cy + (y - cy) / anim.scale;
				}

				if (anim.rotate !== 0) {
					const angle = (-anim.rotate * Math.PI) / 180;
					const dx = x - cx;
					const dy = y - cy;
					x = cx + dx * Math.cos(angle) - dy * Math.sin(angle);
					y = cy + dx * Math.sin(angle) + dy * Math.cos(angle);
				}
			}

			return { lx: x, ly: y };
		};

		// 1. Handles of the selected node win over everything else.
		// Rotated nodes keep their handles hidden; their resize math is not
		// implemented yet, so we do not advertise handles we cannot honour.
		const selectedPath = selectedNode ? this.findVisibleNodePath(selectedNode.id, nodes) : null;
		const ancestors = selectedPath ? selectedPath.slice(0, -1) : [];
		const isSelectedLocked = selectedNode
			? selectedNode.locked || ancestors.some((a) => a.locked)
			: false;

		if (
			selectedNode &&
			selectedNode.visible &&
			!isSelectedLocked
		) {
			// A rotated ancestor still breaks the resize maths, but the node's own
			// rotation is handled by rotating the drag along its local axes.
			const hasAncestorRotation = ancestors.some((a) => Boolean(a.transform.rotation));

			let curX = worldX;
			let curY = worldY;
			for (const ancestor of ancestors) {
				const local = toLocalCoords(ancestor, curX, curY);
				curX = local.lx;
				curY = local.ly;
			}
			const { lx, ly } = toLocalCoords(selectedNode, curX, curY);
			const { x, y, width, height } = selectedNode.transform;

			// The rotate handle is always available.
			if (hitRotateHandle(selectedNode.transform, lx, ly, zoom)) {
				return { node: selectedNode, handle: 'rotate' };
			}

			if (!hasAncestorRotation) {
				const hs = handleHitSize({ x, y, width, height }, zoom);
				const handles = visibleGizmoHandles({ x, y, width, height }, zoom);

				for (const handle of handles) {
					if (
						lx >= handle.cx - hs / 2 &&
						lx <= handle.cx + hs / 2 &&
						ly >= handle.cy - hs / 2 &&
						ly <= handle.cy + hs / 2
					) {
						return { node: selectedNode, handle: handle.type };
					}
				}
			}
		}

		// 2. Nodes, topmost first, children before their parent.
		const checkNode = (
			node: UINode,
			px: number,
			py: number,
			inheritedAlpha = 1
		): UINode | null => {
			// Locked nodes are invisible to ordinary picking so they cannot be
			// accidentally moved. Context menus opt into locked hits so a user
			// can select a locked layer on the canvas and unlock it there.
			if (!node.visible || (node.locked && !options?.includeLocked)) return null;

			const anim = this.nodeAnimTransform(node, animation);
			const alpha = clamp01(inheritedAlpha * clamp01(node.style.opacity) * (anim?.alpha ?? 1));
			if (alpha <= 0.001) return null;

			const { lx: localX, ly: localY } = toLocalCoords(node, px, py);

			const { x, y, width, height } = node.transform;

			// A mask clips the node itself and everything below it, so points
			// that the feathered mask has fully faded must not hit the subtree.
			// Points in the soft band still hit, matching the visible pixels.
			if (this.maskAlphaAt(node, localX, localY) <= 0.001) return null;

			const inside =
				localX >= x && localX <= x + width && localY >= y && localY <= y + height;
			const insideClip = !node.clipContent
				? true
				: this.pointInClip(localX, localY, x, y, width, height, node.style.radius);

			// Children live in the parent's coordinate space. A clipped container only
			// exposes children that fall inside its rounded bounds.
			if (insideClip) {
				for (let i = node.children.length - 1; i >= 0; i--) {
					const found = checkNode(node.children[i], localX, localY, alpha);
					if (found) return found;
				}
			}

			return inside ? node : null;
		};

		for (let i = nodes.length - 1; i >= 0; i--) {
			const hit = checkNode(nodes[i], worldX, worldY);
			if (hit) return { node: hit, handle: null };
		}

		return { node: null, handle: null };
	}

	/**
	 * Every node containing a world point, topmost first (children before
	 * parents). Unlike `hitTest`, this does not stop at the first hit, so
	 * Preview click triggers still fire when their source is covered by a
	 * later-painted element. Handles/selection are ignored.
	 */
	hitTestAll(
		nodes: UINode[],
		worldX: number,
		worldY: number,
		animation?: AnimationContext
	): UINode[] {
		const toLocalCoords = (node: UINode, px: number, py: number): { lx: number; ly: number } => {
			let x = px;
			let y = py;
			const anim = this.nodeAnimTransform(node, animation);
			if (node.transform.rotation) {
				const cx = node.transform.x + node.transform.width / 2;
				const cy = node.transform.y + node.transform.height / 2;
				const angle = (-node.transform.rotation * Math.PI) / 180;
				const dx = x - cx;
				const dy = y - cy;
				x = cx + dx * Math.cos(angle) - dy * Math.sin(angle);
				y = cy + dx * Math.sin(angle) + dy * Math.cos(angle);
			}
			if (anim) {
				if (anim.dx !== 0 || anim.dy !== 0) {
					x -= anim.dx;
					y -= anim.dy;
				}
				const cx = node.transform.x + node.transform.width / 2;
				const cy = node.transform.y + node.transform.height / 2;
				if (anim.scale !== 1 && anim.scale !== 0) {
					x = cx + (x - cx) / anim.scale;
					y = cy + (y - cy) / anim.scale;
				}
				if (anim.rotate !== 0) {
					const angle = (-anim.rotate * Math.PI) / 180;
					const dx = x - cx;
					const dy = y - cy;
					x = cx + dx * Math.cos(angle) - dy * Math.sin(angle);
					y = cy + dx * Math.sin(angle) + dy * Math.cos(angle);
				}
			}
			return { lx: x, ly: y };
		};

		const hits: UINode[] = [];
		const visit = (node: UINode, px: number, py: number, inheritedAlpha = 1): void => {
			if (!node.visible || node.locked) return;
			const anim = this.nodeAnimTransform(node, animation);
			const alpha = clamp01(inheritedAlpha * clamp01(node.style.opacity) * (anim?.alpha ?? 1));
			if (alpha <= 0.001) return;
			const { lx: localX, ly: localY } = toLocalCoords(node, px, py);
			const { x, y, width, height } = node.transform;
			if (this.maskAlphaAt(node, localX, localY) <= 0.001) return;
			const inside =
				localX >= x && localX <= x + width && localY >= y && localY <= y + height;
			const insideClip = !node.clipContent
				? true
				: this.pointInClip(localX, localY, x, y, width, height, node.style.radius);
			if (insideClip) {
				for (let i = node.children.length - 1; i >= 0; i--) {
					visit(node.children[i], localX, localY, alpha);
				}
			}
			if (inside) hits.push(node);
		};
		for (let i = nodes.length - 1; i >= 0; i--) visit(nodes[i], worldX, worldY);
		return hits;
	}

	findVisibleNodePath(
		targetId: string,
		list: UINode[],
		path: UINode[] = []
	): UINode[] | null {
		for (const node of list) {
			if (!node.visible) continue;
			if (node.id === targetId) return [...path, node];
			if (node.children.length > 0) {
				const found = this.findVisibleNodePath(targetId, node.children, [...path, node]);
				if (found) return found;
			}
		}
		return null;
	}

	private findVisibleNode(id: string, list: UINode[]): UINode | null {
		const path = this.findVisibleNodePath(id, list);
		return path ? path[path.length - 1] : null;
	}
}
