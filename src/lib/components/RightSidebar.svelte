<script lang="ts">
	import { onDestroy } from 'svelte';
	import { editor } from '$lib/stores/editor.svelte';
	import { MC_COLOR_CODES, type NodeAnimation, type UINode } from '$lib/types/schema';
	import { nodeTypeLabel } from '$lib/types/nodeCatalog';
	import { normalizeColor } from '$lib/utils/nodes';
	import {
		ANIMATION_DIRECTIONS,
		ANIMATION_EASINGS,
		ANIMATION_PRESETS,
		ANIMATION_TRIGGERS,
		applyAnimationPreset,
		clampKeyframeTimes,
		clickTriggerSourceId,
		createAnimation,
		hasAnimationTracks,
		isCustomAnimation,
		keyframeCount,
		presetTracks,
	} from '$lib/utils/animation';
	import { MAX_EMBEDDED_IMAGE_BYTES } from '$lib/utils/limits';
	import { parseTabLabels } from '$lib/utils/tabs';
	import {
		MAX_SVG_SOURCE_LENGTH,
		downloadDataUrl,
		loadSvgImage,
		rasterizeSvg,
		svgToDataUrl,
	} from '$lib/utils/svg';
	import Button from '$lib/components/ui/button/button.svelte';
	import Badge from '$lib/components/ui/badge/badge.svelte';
	import Input from '$lib/components/ui/input/input.svelte';
	import Switch from '$lib/components/ui/switch/switch.svelte';
	import Slider from '$lib/components/ui/slider/slider.svelte';
	import { Textarea } from '$lib/components/ui/textarea';
	import * as Select from '$lib/components/ui/select';
	import InspectorSection from '$lib/components/inspector/InspectorSection.svelte';
	import BackgroundSection from '$lib/components/inspector/BackgroundSection.svelte';
	import ColorField from '$lib/components/inspector/ColorField.svelte';
	import { fontManager, BUILT_IN_FONTS, CURATED_SYSTEM_FONTS } from '$lib/stores/fonts.svelte';
	import {
		AlignCenterHorizontal,
		AlignCenterVertical,
		AlignEndHorizontal,
		AlignEndVertical,
		AlignHorizontalDistributeCenter,
		AlignStartHorizontal,
		AlignStartVertical,
		AlignVerticalDistributeCenter,
		ArrowDown,
		ArrowUp,
		BringToFront,
		ChevronDown,
		Clock,
		Component as ComponentIcon,
		Copy,
		Download,
		FileUp,
		Group,
		ImagePlus,
		Laptop,
		LayoutGrid,
		Loader2,
		Lock,
		Move,
		Paintbrush,
		Pause,
		Play,
		SendToBack,
		Sliders,
		Sparkles,
		Spline,
		TextAlignCenter,
		TextAlignEnd,
		TextAlignStart,
		Trash2,
		Type,
		Ungroup,
		Unlock,
		Upload,
		X,
	} from '@lucide/svelte';

	let imageInput = $state<HTMLInputElement | null>(null);
	let imageError = $state<string | null>(null);
	let svgInput = $state<HTMLInputElement | null>(null);
	let svgError = $state<string | null>(null);
	let svgDraft = $state('');
	let svgTimer: ReturnType<typeof setTimeout> | undefined;
	let svgPending: { nodeId: string; value: string } | null = null;
	let svgUploadToken = 0;
	let contentEl = $state<HTMLTextAreaElement | null>(null);

	const selected = $derived(editor.selectedNode);
	const selectedCount = $derived(editor.selectedIds.length);
	const isAncestorLocked = $derived(selected ? editor.hasLockedAncestor(selected.id) : false);
	const isEffectiveLocked = $derived(selected ? editor.isNodeLocked(selected) : false);
	const canUngroup = $derived(editor.selectedNodes.some((node) => node.group === true && !editor.isNodeLocked(node)));
	const selectionOpacity = $derived.by(() => {
		const values = new Set(
			editor.topLevelSelectedNodes().map((node) => Math.round((node.style.opacity ?? 1) * 100))
		);
		return values.size === 1 ? [...values][0] : null;
	});
	const alignTarget = $derived(
		selected && editor.findParent(selected.id)?.parent ? 'parent' : 'screen'
	);
	// All elements flattened for the click-trigger source picker.
	const triggerSourceOptions = $derived(editor.flattenNodes());

	const activeKeyframe = $derived.by(() => {
		const kf = editor.selectedKeyframe;
		if (!kf || !selected || kf.nodeId !== selected.id) return null;
		return kf;
	});

	const keyframeDisplayValues = $derived.by(() => {
		if (!activeKeyframe || !selected?.animation?.tracks) return null;
		const tracks = selected.animation.tracks;
		const kfItem = tracks[activeKeyframe.property]?.find((t) => t.id === activeKeyframe.id);
		if (!kfItem) return null;
		const kfTime = kfItem.time;

		const findVal = (prop: 'x' | 'y' | 'scale' | 'opacity' | 'rotation') => {
			if (activeKeyframe.property === prop) return kfItem.value;
			// Rotation is the exception: the canvas rotate handle always writes
			// transform.rotation, even while another property's keyframe at the
			// same timestamp is selected (see CanvasArea). Borrowing the
			// rotation keyframe here would hide that authored rotation behind
			// the keyframe value, so only a selected rotation keyframe overrides.
			if (prop === 'rotation') return undefined;
			const match = tracks[prop]?.find((t) => Math.abs(t.time - kfTime) <= 5);
			return match?.value;
		};

		return {
			x: findVal('x'),
			y: findVal('y'),
			scale: findVal('scale'),
			opacity: findVal('opacity'),
			rotation: findVal('rotation'),
		};
	});

	onDestroy(() => {
		if (svgTimer) clearTimeout(svgTimer);
	});

	// Focus the content field when the canvas asks for it.
	$effect(() => {
		void editor.textContentFocusRequest;
		if (!selected || selected.type !== 'text' || !selected.textProps) return;
		contentEl?.focus();
		contentEl?.select();
	});

	const componentTypes = [
		'image',
		'svg',
		'switch',
		'slider',
		'progressBar',
		'badge',
		'checkbox',
		'radio',
		'input',
		'dropdown',
		'keybind',
		'scrollbar',
		'tabs',
		'searchBar',
		'moduleRow',
		'colorSwatch',
		'line',
		'triangle',
		'rangeProgress',
		'glass',
		'concaveCorner',
	];

	function update(mutator: (node: UINode) => void) {
		const node = editor.selectedNode;
		if (node && !editor.isNodeLocked(node)) editor.updateNode(node.id, mutator);
	}

	function updateAnimation(mutator: (animation: NodeAnimation) => void) {
		const node = editor.selectedNode;
		if (!node || editor.isNodeLocked(node)) return;
		editor.updateNode(node.id, (target) => {
			target.animation ??= createAnimation();
			mutator(target.animation);
			if (target.animation.tracks) clampKeyframeTimes(target.animation);
		});
	}

	type TransformKey = 'x' | 'y' | 'width' | 'height';

	function updateTransform(key: TransformKey, raw: string) {
		const node = editor.selectedNode;
		if (!node || editor.isNodeLocked(node)) return;
		const value = parseFloat(raw);
		if (!Number.isFinite(value)) return;

		// If a keyframe for position x or y is selected, update that keyframe value
		if (activeKeyframe && (key === 'x' || key === 'y')) {
			const anim = node.animation;
			const kfItem = anim?.tracks?.[activeKeyframe.property]?.find((t) => t.id === activeKeyframe.id);
			if (kfItem) {
				const kfTime = kfItem.time;
				const otherProp = key === 'x' ? 'y' : 'x';
				let targetKeyframeId = activeKeyframe.property === key ? activeKeyframe.id : undefined;

				if (!targetKeyframeId && anim?.tracks?.[key]) {
					const matched = anim.tracks[key].find((t) => Math.abs(t.time - kfTime) <= 5);
					targetKeyframeId = matched?.id;
				}

				if (targetKeyframeId) {
					editor.updateKeyframe(node.id, key, targetKeyframeId, { value: Math.round(value) });
					return;
				}
			}
		}

		if (key === 'x' || key === 'y') {
			editor.moveNode(
				node.id,
				key === 'x' ? value : node.transform.x,
				key === 'y' ? value : node.transform.y
			);
			return;
		}

		editor.updateNode(node.id, (target) => {
			target.transform[key] = Math.max(1, value);
		});
	}

	function setFillType(type: 'solid' | 'gradient' | 'none') {
		update((node) => {
			node.style.fillType = type;
			if (
				type === 'solid' &&
				(!node.style.fillColor || node.style.fillColor === 'transparent')
			) {
				node.style.fillColor = '#2c2c2c';
			}
			if (type === 'gradient' && !node.style.gradient) {
				node.style.gradient = {
					type: 'linear',
					startColor:
						node.style.fillColor && node.style.fillColor !== 'transparent'
							? node.style.fillColor
							: '#a2a2a2',
					endColor: '#535353',
					angle: 90,
				};
			}
		});
	}

	function insertMcCode(code: string) {
		const node = editor.selectedNode;
		if (!node?.textProps || editor.isNodeLocked(node)) return;
		const current = node.textProps.content;
		const start = contentEl?.selectionStart ?? current.length;
		const end = contentEl?.selectionEnd ?? current.length;
		const next = `${current.slice(0, start)}${code}${current.slice(end)}`;
		editor.updateNode(node.id, (target) => {
			if (target.textProps) target.textProps.content = next;
		});
		requestAnimationFrame(() => {
			if (!contentEl) return;
			contentEl.focus();
			const position = start + code.length;
			contentEl.setSelectionRange(position, position);
		});
	}

	function setAnchor(axis: 'horizontal' | 'vertical', value: string) {
		const node = editor.selectedNode;
		if (node) editor.setAnchor(node.id, axis, value);
	}

	function align(horizontal?: 'left' | 'center' | 'right', vertical?: 'top' | 'middle' | 'bottom') {
		const node = editor.selectedNode;
		if (node) editor.alignNode(node.id, horizontal, vertical, 'parent');
	}

	function segmentedClass(isActive: boolean): string {
		return `h-6 rounded-md px-1 text-[11px] font-medium transition-colors ${
			isActive
				? 'bg-background text-foreground shadow-xs dark:bg-input/70'
				: 'text-muted-foreground hover:text-foreground'
		}`;
	}

	const MAX_IMAGE_FILE_BYTES = 750_000;

	let fontFileInput = $state<HTMLInputElement | null>(null);
	let customFontInputMode = $state(false);

	async function handleFontFileUpload(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		if (!file) return;
		try {
			const fontName = await fontManager.loadFontFile(file);
			update((node) => {
				if (node.textProps) node.textProps.fontFamily = fontName;
			});
		} catch (err: unknown) {
			fontManager.statusMessage = (err as Error)?.message || 'Error loading font file';
			fontManager.statusType = 'error';
		} finally {
			input.value = '';
		}
	}

	function handleCustomFontSubmit(value: string) {
		const clean = value.replace(/["\\;{}<>]/g, '').trim();
		if (!clean) return;
		fontManager.addCustomFontName(clean);
		update((node) => {
			if (node.textProps) node.textProps.fontFamily = clean;
		});
	}

	function isCustomOrUnknownFont(fontFamily: string): boolean {
		if (!fontFamily) return false;
		const lower = fontFamily.trim().toLowerCase();
		return !fontManager.allFontNames.some((f) => f.toLowerCase() === lower);
	}

	function fileToDataUrl(file: File): Promise<string> {
		return new Promise((resolve, reject) => {
			const reader = new FileReader();
			reader.onload = () => resolve(String(reader.result ?? ''));
			reader.onerror = () => reject(reader.error);
			reader.readAsDataURL(file);
		});
	}

	function embeddedImageBytes(nodes: UINode[]): number {
		let total = 0;
		for (const node of nodes) {
			if (node.imageProps?.src) total += node.imageProps.src.length;
			total += embeddedImageBytes(node.children);
		}
		return total;
	}

	function imageSize(src: string): Promise<{ width: number; height: number }> {
		return new Promise((resolve) => {
			const image = new Image();
			image.onload = () =>
				resolve({ width: image.naturalWidth, height: image.naturalHeight });
			image.onerror = () => resolve({ width: 64, height: 64 });
			image.src = src;
		});
	}

	async function handleImageFile(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		input.value = '';
		const node = editor.selectedNode;
		if (!file || !node?.imageProps) return;

		if (!file.type.startsWith('image/')) {
			imageError = 'Choose a PNG, JPEG, WebP or SVG image.';
			return;
		}
		if (file.size > MAX_IMAGE_FILE_BYTES) {
			imageError = 'Images must be under 750 KB so the saved document stays small.';
			return;
		}

		imageError = null;
		try {
			const src = await fileToDataUrl(file);
			const existing = node.imageProps.src.length;
			if (embeddedImageBytes(editor.nodes) - existing + src.length > MAX_EMBEDDED_IMAGE_BYTES) {
				imageError =
					'This document already contains too many embedded images. Keep the total under 3.5 MB so exports stay importable.';
				return;
			}
			const size = await imageSize(src);
			const base =
				file.name
					.replace(/\.[^.]+$/, '')
					.replace(/[^a-z0-9_-]+/gi, '-')
					.toLowerCase() || 'image';
			editor.updateNode(node.id, (target) => {
				if (!target.imageProps) return;
				target.imageProps.src = src;
				target.imageProps.naturalWidth = Math.max(1, size.width);
				target.imageProps.naturalHeight = Math.max(1, size.height);
				if (
					!target.imageProps.assetPath ||
					target.imageProps.assetPath === 'textures/gui/image.png'
				) {
					target.imageProps.assetPath = `textures/gui/${base}.png`;
				}
			});
		} catch {
			imageError = 'That image could not be read.';
		}
	}

	async function commitSvgPending() {
		if (svgTimer) {
			clearTimeout(svgTimer);
			svgTimer = undefined;
		}
		const pending = svgPending;
		svgPending = null;
		if (!pending) return;

		const image = await loadSvgImage(pending.value).catch(() => null);
		if (!editor.findNode(pending.nodeId)) return;
		editor.updateNode(pending.nodeId, (target) => {
			if (!target.svgProps) return;
			target.svgProps.source = pending.value;
			if (image?.naturalWidth) target.svgProps.naturalWidth = image.naturalWidth;
			if (image?.naturalHeight) target.svgProps.naturalHeight = image.naturalHeight;
		});
	}

	function queueSvgSource(value: string) {
		svgDraft = value;
		if (value.length > MAX_SVG_SOURCE_LENGTH) {
			svgError = 'SVG markup must be under 500 KB.';
			svgPending = null;
			if (svgTimer) clearTimeout(svgTimer);
			svgTimer = undefined;
			return;
		}

		svgError = null;
		const node = editor.selectedNode;
		if (!node?.svgProps) return;
		svgPending = { nodeId: node.id, value };
		if (svgTimer) clearTimeout(svgTimer);
		svgTimer = setTimeout(() => void commitSvgPending(), 350);
	}

	async function handleSvgFile(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		input.value = '';
		const node = editor.selectedNode;
		if (!file || !node?.svgProps) return;

		if (!file.name.toLowerCase().endsWith('.svg') && file.type !== 'image/svg+xml') {
			svgError = 'Choose an .svg file.';
			return;
		}
		if (file.size > MAX_SVG_SOURCE_LENGTH) {
			svgError = 'SVG files must be under 500 KB.';
			return;
		}

		await commitSvgPending();
		const ownerId = node.id;
		const token = ++svgUploadToken;
		svgError = null;
		try {
			const source = await file.text();
			if (token !== svgUploadToken) return;
			if (source.length > MAX_SVG_SOURCE_LENGTH) {
				if (editor.selectedId === ownerId) {
					svgError = 'SVG files must be under 500 KB.';
				}
				return;
			}
			if (!/<svg[\s>]/i.test(source)) {
				if (editor.selectedId === ownerId) {
					svgError = 'That file does not contain SVG markup.';
				}
				return;
			}
			const image = await loadSvgImage(source).catch(() => null);
			if (token !== svgUploadToken || !editor.findNode(ownerId)) return;
			const base =
				file.name
					.replace(/\.[^.]+$/, '')
					.replace(/[^a-z0-9_-]+/gi, '-')
					.toLowerCase() || 'vector';
			editor.updateNode(ownerId, (target) => {
				if (!target.svgProps) return;
				target.svgProps.source = source;
				target.svgProps.naturalWidth = Math.max(1, image?.naturalWidth || 64);
				target.svgProps.naturalHeight = Math.max(1, image?.naturalHeight || 64);
				if (
					!target.svgProps.assetPath ||
					target.svgProps.assetPath === 'textures/gui/vector.png'
				) {
					target.svgProps.assetPath = `textures/gui/${base}.png`;
				}
			});
		} catch {
			if (editor.selectedId === ownerId) {
				svgError = 'That SVG could not be read.';
			}
		}
	}

	async function downloadSvgPng() {
		await commitSvgPending();
		const node = editor.selectedNode;
		if (!node?.svgProps) return;
		if (!node.svgProps.source.trim()) {
			svgError = 'Add SVG markup before exporting a PNG.';
			return;
		}
		try {
			const url = await rasterizeSvg(
				node.svgProps.source,
				node.svgProps.naturalWidth,
				node.svgProps.naturalHeight
			);
			const fileName =
				node.svgProps.assetPath.split('/').pop() || `${node.name || 'vector'}.png`;
			downloadDataUrl(
				url,
				fileName.toLowerCase().endsWith('.png') ? fileName : `${fileName}.png`
			);
			svgError = null;
		} catch {
			svgError = 'SVG could not be rasterized.';
		}
	}

	$effect(() => {
		void editor.selectedId;
		void commitSvgPending();
		imageError = null;
		svgError = null;
		svgDraft = editor.selectedNode?.svgProps?.source ?? '';
		if (svgTimer) clearTimeout(svgTimer);
	});
</script>

<aside class="flex min-h-0 flex-1 select-none flex-col bg-ps-panel text-ps-text">
	<div
		class="flex h-[30px] shrink-0 items-center gap-1.5 border-b border-ps-border bg-ps-panel-header px-2.5"
	>
		<Sliders class="size-3 shrink-0 text-ps-muted" />
		<span class="text-[11px] font-medium text-ps-text">Properties</span>
		{#if selected}
			<span class="ml-auto min-w-0 truncate text-[10px] text-ps-muted">
				{selected.name || selected.type}
			</span>
		{/if}
	</div>

	<!-- Inspector -->
	<div class="m-0 min-h-0 flex-1 overflow-y-auto">
			{#if selectedCount > 1}
				<div class="flex h-full flex-col">
					<section class="border-b border-border px-4 py-3">
						<p class="text-xs font-medium text-foreground">
							{selectedCount} elements selected
						</p>
						<p class="mt-1 text-[11px] leading-relaxed text-muted-foreground">
							Align, distribute, group or duplicate the selection. Shift-click layers or drag
							a marquee on empty canvas to extend it.
						</p>
					</section>

					<InspectorSection title="Align & distribute" icon={LayoutGrid}>
						<div class="space-y-2">
							<div class="flex items-center justify-between gap-2">
								<span class="text-[10px] text-muted-foreground">Align to selection</span>
								<div class="flex items-center gap-0.5">
									<Button
										variant="ghost"
										size="icon-xs"
										onclick={() => editor.alignSelection('left', undefined, alignTarget)}
										title="Align left"
										aria-label="Align left"
									>
										<AlignStartVertical class="size-3.5" />
									</Button>
									<Button
										variant="ghost"
										size="icon-xs"
										onclick={() => editor.alignSelection('center', undefined, alignTarget)}
										title="Align horizontal center"
										aria-label="Align horizontal center"
									>
										<AlignCenterVertical class="size-3.5" />
									</Button>
									<Button
										variant="ghost"
										size="icon-xs"
										onclick={() => editor.alignSelection('right', undefined, alignTarget)}
										title="Align right"
										aria-label="Align right"
									>
										<AlignEndVertical class="size-3.5" />
									</Button>
									<span class="mx-1 h-4 w-px bg-border"></span>
									<Button
										variant="ghost"
										size="icon-xs"
										onclick={() => editor.alignSelection(undefined, 'top', alignTarget)}
										title="Align top"
										aria-label="Align top"
									>
										<AlignStartHorizontal class="size-3.5" />
									</Button>
									<Button
										variant="ghost"
										size="icon-xs"
										onclick={() => editor.alignSelection(undefined, 'middle', alignTarget)}
										title="Align vertical center"
										aria-label="Align vertical center"
									>
										<AlignCenterHorizontal class="size-3.5" />
									</Button>
									<Button
										variant="ghost"
										size="icon-xs"
										onclick={() => editor.alignSelection(undefined, 'bottom', alignTarget)}
										title="Align bottom"
										aria-label="Align bottom"
									>
										<AlignEndHorizontal class="size-3.5" />
									</Button>
								</div>
							</div>
							<div class="flex items-center justify-between gap-2">
								<span class="text-[10px] text-muted-foreground">Distribute</span>
								<div class="flex items-center gap-0.5">
									<Button
										variant="ghost"
										size="icon-xs"
										disabled={selectedCount < 3}
										onclick={() => editor.distributeSelection('horizontal')}
										title="Distribute horizontally"
										aria-label="Distribute horizontally"
									>
										<AlignHorizontalDistributeCenter class="size-3.5" />
									</Button>
									<Button
										variant="ghost"
										size="icon-xs"
										disabled={selectedCount < 3}
										onclick={() => editor.distributeSelection('vertical')}
										title="Distribute vertically"
										aria-label="Distribute vertically"
									>
										<AlignVerticalDistributeCenter class="size-3.5" />
									</Button>
								</div>
							</div>
						</div>
					</InspectorSection>

					<InspectorSection title="Appearance" icon={Paintbrush}>
						<div class="space-y-1">
							<div class="flex items-center justify-between text-[10px] text-muted-foreground">
								<span class="font-medium">Opacity</span>
								<span class="font-mono tabular-nums">
									{selectionOpacity === null ? 'Mixed' : `${selectionOpacity}%`}
								</span>
							</div>
							<Slider
								type="single"
								min={0}
								max={100}
								step={1}
								value={selectionOpacity ?? 100}
								onValueChange={(value) => editor.setSelectedOpacity(value / 100)}
								aria-label="Selection opacity"
							/>
						</div>
					</InspectorSection>

					<InspectorSection title="Selection" icon={ComponentIcon} class="border-b-0">
						<div class="grid grid-cols-2 gap-2">
							<Button
								variant="outline"
								size="sm"
								class="h-8 justify-start gap-1.5 text-xs"
								onclick={() => editor.groupSelected()}
							>
								<Group class="size-3.5" />
								Group
							</Button>
							<Button
								variant="outline"
								size="sm"
								class="h-8 justify-start gap-1.5 text-xs"
								disabled={!canUngroup}
								onclick={() => editor.ungroupSelected()}
							>
								<Ungroup class="size-3.5" />
								Ungroup
							</Button>
							<Button
								variant="outline"
								size="sm"
								class="h-8 justify-start gap-1.5 text-xs"
								onclick={() => editor.duplicateSelected()}
							>
								<Copy class="size-3.5" />
								Duplicate
							</Button>
							<Button
								variant="outline"
								size="sm"
								class="h-8 justify-start gap-1.5 text-xs text-destructive"
								onclick={() => editor.removeSelected()}
							>
								<Trash2 class="size-3.5" />
								Delete
							</Button>
						</div>
						<p class="mt-3 text-[10px] leading-relaxed text-muted-foreground/70">
							Drag a layer onto a frame/panel to reparent it. Drop near the top or bottom
							edge of a row to reorder.
						</p>
					</InspectorSection>
				</div>
			{:else if !selected}
				<div class="flex h-full flex-col">
					<section class="border-b border-border px-4 py-3">
						<p class="text-xs font-medium text-foreground">Document</p>
						<p class="mt-1 text-[11px] leading-relaxed text-muted-foreground">
							Nothing is selected. Adjust the canvas background below, or select an
							element to edit its properties.
						</p>
					</section>
					<BackgroundSection />
				</div>
			{:else}
				<!-- Identity -->
				<section class="flex items-center gap-2 border-b border-border px-4 py-3">
					<Input
						type="text"
						value={selected.name}
						disabled={isEffectiveLocked}
						oninput={(e) => {
							const value = e.currentTarget.value;
							update((node) => (node.name = value));
						}}
						class="h-8 flex-1 text-xs font-medium disabled:opacity-60"
						aria-label="Element name"
					/>
					<Badge
						variant="secondary"
						class="h-5 shrink-0 px-1.5 text-[10px] text-muted-foreground"
					>
						{nodeTypeLabel(selected.type)}
					</Badge>
					<Button
						variant={isEffectiveLocked ? 'secondary' : 'ghost'}
						size="icon-xs"
						disabled={isAncestorLocked}
						onclick={() => editor.toggleNodeLock(selected.id)}
						title={isAncestorLocked
							? 'Locked by parent layer (unlock parent to edit)'
							: selected.locked
								? 'Unlock element'
								: 'Lock element'}
						aria-label={isAncestorLocked
							? 'Locked by parent layer'
							: selected.locked
								? 'Unlock element'
								: 'Lock element'}
						aria-pressed={isEffectiveLocked}
					>
						{#if isEffectiveLocked}
							<Lock class="size-3.5" />
						{:else}
							<Unlock class="size-3.5" />
						{/if}
					</Button>
				</section>

				{#if isAncestorLocked}
					<div class="mx-3 mt-2.5 flex items-center gap-2 rounded-md border border-amber-500/25 bg-amber-500/10 px-3 py-2 text-xs text-amber-500">
						<Lock class="size-4 shrink-0" />
						<span>This layer is locked because its parent is locked. Unlock the parent to edit.</span>
					</div>
				{:else if selected.locked}
					<div class="mx-3 mt-2.5 flex items-center gap-2 rounded-md border border-border/60 bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
						<Lock class="size-4 shrink-0" />
						<span>This layer is locked. Unlock it to edit properties.</span>
					</div>
				{/if}

				<div class={isEffectiveLocked ? 'pointer-events-none opacity-50 select-none' : ''}>
				<!-- Arrange -->
				<InspectorSection title="Arrange" icon={LayoutGrid}>
					<div class="space-y-2">
						<div class="flex items-center justify-between gap-2">
							<span class="text-[10px] text-muted-foreground">Align in {alignTarget}</span>
							<div class="flex items-center gap-0.5">
								<Button
									variant="ghost"
									size="icon-xs"
									onclick={() => align('left')}
									title="Align left"
									aria-label="Align left"
								>
									<AlignStartVertical class="size-3.5" />
								</Button>
								<Button
									variant="ghost"
									size="icon-xs"
									onclick={() => align('center')}
									title="Align horizontal center"
									aria-label="Align horizontal center"
								>
									<AlignCenterVertical class="size-3.5" />
								</Button>
								<Button
									variant="ghost"
									size="icon-xs"
									onclick={() => align('right')}
									title="Align right"
									aria-label="Align right"
								>
									<AlignEndVertical class="size-3.5" />
								</Button>
								<span class="mx-1 h-4 w-px bg-border"></span>
								<Button
									variant="ghost"
									size="icon-xs"
									onclick={() => align(undefined, 'top')}
									title="Align top"
									aria-label="Align top"
								>
									<AlignStartHorizontal class="size-3.5" />
								</Button>
								<Button
									variant="ghost"
									size="icon-xs"
									onclick={() => align(undefined, 'middle')}
									title="Align vertical center"
									aria-label="Align vertical center"
								>
									<AlignCenterHorizontal class="size-3.5" />
								</Button>
								<Button
									variant="ghost"
									size="icon-xs"
									onclick={() => align(undefined, 'bottom')}
									title="Align bottom"
									aria-label="Align bottom"
								>
									<AlignEndHorizontal class="size-3.5" />
								</Button>
							</div>
						</div>

						<div class="flex items-center justify-between gap-2">
							<span class="text-[10px] text-muted-foreground">Layer order</span>
							<div class="flex items-center gap-0.5">
								<Button
									variant="ghost"
									size="icon-xs"
									onclick={() => editor.sendBackward(selected.id)}
									title="Send backward (Ctrl+[)"
									aria-label="Send backward"
								>
									<ArrowDown class="size-3.5" />
								</Button>
								<Button
									variant="ghost"
									size="icon-xs"
									onclick={() => editor.bringForward(selected.id)}
									title="Bring forward (Ctrl+])"
									aria-label="Bring forward"
								>
									<ArrowUp class="size-3.5" />
								</Button>
								<Button
									variant="ghost"
									size="icon-xs"
									onclick={() => editor.sendToBack(selected.id)}
									title="Send to back (Ctrl+Shift+[)"
									aria-label="Send to back"
								>
									<SendToBack class="size-3.5" />
								</Button>
								<Button
									variant="ghost"
									size="icon-xs"
									onclick={() => editor.bringToFront(selected.id)}
									title="Bring to front (Ctrl+Shift+])"
									aria-label="Bring to front"
								>
									<BringToFront class="size-3.5" />
								</Button>
							</div>
						</div>
					</div>
				</InspectorSection>

				<!-- Position & size -->
				<InspectorSection title="Position & size" icon={Move}>
					<div class="grid grid-cols-2 gap-2">
						<div class="relative">
							<span class="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 font-mono text-[10px] text-muted-foreground">X</span>
							<Input
								type="number"
								value={Math.round(keyframeDisplayValues?.x ?? selected.transform.x)}
								onchange={(e) => updateTransform('x', e.currentTarget.value)}
								class="h-8 pl-6 font-mono text-xs tabular-nums {keyframeDisplayValues?.x !== undefined ? 'border-primary ring-1 ring-primary/30' : ''}"
								aria-label="X position"
							/>
						</div>
						<div class="relative">
							<span class="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 font-mono text-[10px] text-muted-foreground">Y</span>
							<Input
								type="number"
								value={Math.round(keyframeDisplayValues?.y ?? selected.transform.y)}
								onchange={(e) => updateTransform('y', e.currentTarget.value)}
								class="h-8 pl-6 font-mono text-xs tabular-nums {keyframeDisplayValues?.y !== undefined ? 'border-primary ring-1 ring-primary/30' : ''}"
								aria-label="Y position"
							/>
						</div>
						<div class="relative">
							<span class="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 font-mono text-[10px] text-muted-foreground">W</span>
							<Input
								type="number"
								min="1"
								value={Math.round(selected.transform.width)}
								onchange={(e) => updateTransform('width', e.currentTarget.value)}
								class="h-8 pl-6 font-mono text-xs tabular-nums"
								aria-label="Width"
							/>
						</div>
						<div class="relative">
							<span class="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 font-mono text-[10px] text-muted-foreground">H</span>
							<Input
								type="number"
								min="1"
								value={Math.round(selected.transform.height)}
								onchange={(e) => updateTransform('height', e.currentTarget.value)}
								class="h-8 pl-6 font-mono text-xs tabular-nums"
								aria-label="Height"
							/>
						</div>
					</div>

					<div class="grid grid-cols-2 gap-2">
						<div class="relative">
							<span class="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 font-mono text-[10px] text-muted-foreground">Rot</span>
							<Input
								type="number"
								value={Math.round(keyframeDisplayValues?.rotation ?? selected.transform.rotation ?? 0)}
								onchange={(e) => {
									const val = parseFloat(e.currentTarget.value) || 0;
									// Only a selected rotation keyframe captures this field;
									// with any other keyframe selected, Rot edits the
									// authored transform, matching the canvas rotate handle.
									if (activeKeyframe?.property === 'rotation') {
										editor.updateKeyframe(selected.id, 'rotation', activeKeyframe.id, {
											value: Math.round(val),
										});
										return;
									}
									update((node) => {
										node.transform.rotation = val;
									});
								}}
								class="h-8 pl-8 font-mono text-xs tabular-nums {keyframeDisplayValues?.rotation !== undefined ? 'border-primary ring-1 ring-primary/30' : ''}"
								aria-label="Rotation angle in degrees"
							/>
						</div>
						<div class="relative">
							<span class="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 font-mono text-[10px] text-muted-foreground">Scl%</span>
							<Input
								type="number"
								min="5"
								max="400"
								value={Math.round((keyframeDisplayValues?.scale ?? 1) * 100)}
								onchange={(e) => {
									const val = parseFloat(e.currentTarget.value) || 100;
									const newScale = Math.max(0.05, Math.min(4, Math.round(val) / 100));
									if (activeKeyframe) {
										const anim = selected.animation;
										const kfItem = anim?.tracks?.[activeKeyframe.property]?.find((t) => t.id === activeKeyframe.id);
										if (kfItem) {
											const kfTime = kfItem.time;
											let targetKfId = activeKeyframe.property === 'scale' ? activeKeyframe.id : undefined;
											if (!targetKfId && anim?.tracks?.scale) {
												targetKfId = anim.tracks.scale.find((t) => Math.abs(t.time - kfTime) <= 5)?.id;
											}
											if (targetKfId) {
												editor.updateKeyframe(selected.id, 'scale', targetKfId, { value: newScale });
												return;
											}
										}
									}
								}}
								disabled={keyframeDisplayValues?.scale === undefined}
								class="h-8 pl-9 font-mono text-xs tabular-nums {keyframeDisplayValues?.scale !== undefined ? 'border-primary ring-1 ring-primary/30' : 'opacity-60'}"
								title={keyframeDisplayValues?.scale !== undefined ? 'Keyframe scale percent' : 'Select a scale keyframe in the timeline to edit'}
								aria-label="Scale percent"
							/>
						</div>
					</div>

					<div class="space-y-1.5">
						<span class="block text-[10px] font-medium text-muted-foreground">
							Horizontal anchor
						</span>
						<div class="grid grid-cols-4 gap-0.5 rounded-md bg-muted p-0.5">
							{#each [
								{ value: 'left', label: 'Left' },
								{ value: 'center', label: 'Center' },
								{ value: 'right', label: 'Right' },
								{ value: 'stretch', label: 'Stretch' },
							] as option (option.value)}
								<button
									onclick={() => setAnchor('horizontal', option.value)}
									aria-pressed={selected.anchors.horizontal === option.value}
									class={segmentedClass(selected.anchors.horizontal === option.value)}
								>
									{option.label}
								</button>
							{/each}
						</div>
						<span class="block text-[10px] text-muted-foreground/70">
							Anchors snap the element against its parent or the screen.
						</span>
					</div>

					<div class="space-y-1.5">
						<span class="block text-[10px] font-medium text-muted-foreground">
							Vertical anchor
						</span>
						<div class="grid grid-cols-4 gap-0.5 rounded-md bg-muted p-0.5">
							{#each [
								{ value: 'top', label: 'Top' },
								{ value: 'center', label: 'Middle' },
								{ value: 'bottom', label: 'Bottom' },
								{ value: 'stretch', label: 'Stretch' },
							] as option (option.value)}
								<button
									onclick={() => setAnchor('vertical', option.value)}
									aria-pressed={selected.anchors.vertical === option.value}
									class={segmentedClass(selected.anchors.vertical === option.value)}
								>
									{option.label}
								</button>
							{/each}
						</div>
					</div>

					<div class="flex items-start justify-between gap-2">
						<div>
							<span class="block text-[10px] font-medium text-muted-foreground">
								Clip content
							</span>
							<span class="block text-[10px] leading-relaxed text-muted-foreground/70">
								Hides children outside this container. Code export uses a scissor rectangle.
							</span>
						</div>
						<Switch
							checked={selected.clipContent ?? false}
							aria-label="Clip content"
							onCheckedChange={(checked) =>
								update((node) => (node.clipContent = checked))}
						/>
					</div>
					<div class="space-y-2 rounded-md border border-border bg-card p-2">
						<div class="flex items-center justify-between">
							<span class="text-[11px] font-medium text-muted-foreground">Reveal mask</span>
							<Switch
								checked={selected.style.mask?.enabled ?? false}
								aria-label="Reveal mask"
								onCheckedChange={(checked) =>
									update((node) => {
										node.style.mask = {
											enabled: checked,
											shape: node.style.mask?.shape ?? 'rect',
											inset: node.style.mask?.inset ?? 0,
											feather: node.style.mask?.feather ?? 0,
										};
									})}
							/>
						</div>
						{#if selected.style.mask?.enabled}
							<div class="grid grid-cols-2 gap-2">
								<label class="space-y-1">
									<span class="block text-[10px] text-muted-foreground">Shape</span>
									<select class="h-8 w-full rounded-md border border-input bg-background px-2 text-xs" aria-label="Mask shape" value={selected.style.mask.shape} onchange={(e) => update((node) => { if (node.style.mask) node.style.mask.shape = e.currentTarget.value as 'rect' | 'ellipse'; })}>
										<option value="rect">Rectangle</option>
										<option value="ellipse">Ellipse</option>
									</select>
								</label>
								<label class="space-y-1">
									<span class="block text-[10px] text-muted-foreground">Inset</span>
									<Input type="number" min="0" max="500" value={selected.style.mask.inset} onchange={(e) => update((node) => { if (node.style.mask) node.style.mask.inset = Math.min(500, Math.max(0, parseFloat(e.currentTarget.value) || 0)); })} class="h-8 font-mono text-xs" aria-label="Mask inset" />
								</label>
							</div>
							<label class="block space-y-1">
								<span class="block text-[10px] text-muted-foreground">Feather</span>
								<Input type="number" min="0" max="100" value={selected.style.mask.feather ?? 0} onchange={(e) => update((node) => { if (node.style.mask) node.style.mask.feather = Math.min(100, Math.max(0, parseFloat(e.currentTarget.value) || 0)); })} class="h-8 font-mono text-xs" aria-label="Mask feather" />
							</label>
						{/if}
					</div>
				</InspectorSection>

				<!-- Appearance -->
				<InspectorSection title="Appearance" icon={Paintbrush}>
					<div class="space-y-1">
						<span class="block text-[10px] font-medium text-muted-foreground">Blend mode</span>
						<select
							class="h-8 w-full rounded-md border border-input bg-background px-2 text-xs"
							value={selected.style.blendMode ?? 'normal'}
							aria-label="Blend mode"
							onchange={(e) =>
								update((node) => {
									node.style.blendMode = e.currentTarget
										.value as NonNullable<typeof node.style.blendMode>;
								})}
						>
							{#each ['normal', 'multiply', 'screen', 'overlay', 'darken', 'lighten', 'color-dodge', 'soft-light', 'difference', 'exclusion'] as mode (mode)}
								<option value={mode}>{mode}</option>
							{/each}
						</select>
					</div>

					<div class="space-y-1.5">
						<span class="block text-[10px] font-medium text-muted-foreground">Fill</span>
						<div class="grid grid-cols-3 gap-0.5 rounded-md bg-muted p-0.5">
							{#each ['solid', 'gradient', 'none'] as type (type)}
								<button
									onclick={() => setFillType(type as 'solid' | 'gradient' | 'none')}
									aria-pressed={selected.style.fillType === type}
									class="h-6 rounded-md text-[11px] font-medium capitalize transition-colors {selected.style.fillType ===
									type
										? 'bg-background text-foreground shadow-xs dark:bg-input/70'
										: 'text-muted-foreground hover:text-foreground'}"
								>
									{type}
								</button>
							{/each}
						</div>
					</div>

					{#if selected.style.fillType === 'solid'}
						<ColorField
							value={selected.style.fillColor}
							ariaLabel="Fill color"
							onchange={(value) => update((node) => (node.style.fillColor = value))}
						/>
					{:else if selected.style.fillType === 'gradient' && selected.style.gradient}
						<div class="space-y-3 rounded-md border border-border bg-card p-2.5">
							<label class="space-y-1">
								<span class="block text-[10px] text-muted-foreground">Start color</span>
								<ColorField
									value={selected.style.gradient.startColor}
									ariaLabel="Gradient start color"
									onchange={(value) =>
										update((node) => {
											if (node.style.gradient) node.style.gradient.startColor = value;
										})}
								/>
							</label>

							<label class="space-y-1">
								<span class="block text-[10px] text-muted-foreground">End color</span>
								<ColorField
									value={selected.style.gradient.endColor}
									ariaLabel="Gradient end color"
									onchange={(value) =>
										update((node) => {
											if (node.style.gradient) node.style.gradient.endColor = value;
										})}
								/>
							</label>

							<div class="space-y-1">
								<span class="block text-[10px] text-muted-foreground">Type</span>
								<div class="grid grid-cols-2 gap-0.5 rounded-md bg-muted p-0.5">
									{#each ['linear', 'radial'] as gradientType (gradientType)}
										<button
											onclick={() =>
												update((node) => {
													if (node.style.gradient)
														node.style.gradient.type = gradientType as 'linear' | 'radial';
												})}
											aria-pressed={selected.style.gradient.type === gradientType}
											class="h-6 rounded-md text-[11px] font-medium capitalize transition-colors {selected.style.gradient.type ===
											gradientType
												? 'bg-background text-foreground shadow-xs dark:bg-input/70'
												: 'text-muted-foreground hover:text-foreground'}"
										>
											{gradientType}
										</button>
									{/each}
								</div>
								{#if selected.style.gradient.type === 'radial'}
									<p class="text-[10px] leading-relaxed text-muted-foreground">
										Radial gradients render on canvas; code export falls back to the start color.
									</p>
								{/if}
							</div>

							<div class="space-y-1">
								<div class="flex items-center justify-between text-[10px] text-muted-foreground">
									<span class="font-medium">Angle</span>
									<span class="font-mono tabular-nums">
										{selected.style.gradient.angle ?? 90}°
									</span>
								</div>
								<Slider
									type="single"
									value={selected.style.gradient.angle ?? 90}
									onValueChange={(value) =>
										update((node) => {
											if (node.style.gradient) node.style.gradient.angle = value;
										})}
									max={360}
									step={1}
									aria-label="Gradient angle"
								/>
							</div>
						</div>
					{/if}

					<div class="space-y-1.5">
						<span class="block text-[10px] font-medium text-muted-foreground">Corner radius</span>
						<div class="grid grid-cols-4 gap-1">
							{#each ['TL', 'TR', 'BR', 'BL'] as label, index (label)}
								<label class="space-y-0.5">
									<span class="block text-center font-mono text-[9px] text-muted-foreground/70">
										{label}
									</span>
									<Input
										type="number"
										min="0"
										value={selected.style.radius[index]}
										onchange={(e) => {
											const value = Math.max(0, parseInt(e.currentTarget.value) || 0);
											update((node) => (node.style.radius[index] = value));
										}}
										class="h-7 px-1 text-center font-mono text-[11px]"
										aria-label={`Corner radius ${label}`}
									/>
								</label>
							{/each}
						</div>
					</div>

					<!-- Border -->
					<div class="space-y-2">
						<div class="flex items-center justify-between">
							<span class="text-[11px] font-medium text-muted-foreground">Border</span>
							<Switch
								checked={selected.style.border?.enabled ?? false}
								aria-label="Border"
								onCheckedChange={(checked) =>
									update((node) => {
										if (!node.style.border) {
											node.style.border = {
												enabled: checked,
												width: 1,
												color: '#404040',
											};
										} else {
											node.style.border.enabled = checked;
										}
									})}
							/>
						</div>

						{#if selected.style.border?.enabled}
							<div class="space-y-2 rounded-md border border-border bg-card p-2.5">
								<label class="flex items-center gap-2">
									<span class="w-12 shrink-0 text-[10px] text-muted-foreground">Width</span>
									<Input
										type="number"
										min="0"
										step="0.5"
										value={selected.style.border.width}
										onchange={(e) => {
											const value = Math.max(0, parseFloat(e.currentTarget.value) || 0);
											update((node) => {
												if (node.style.border) node.style.border.width = value;
											});
										}}
										class="h-7 font-mono text-[11px]"
										aria-label="Border width"
									/>
								</label>
								<ColorField
									value={selected.style.border.color}
									ariaLabel="Border color"
									onchange={(value) =>
										update((node) => {
											if (node.style.border) node.style.border.color = value;
										})}
								/>
							</div>
						{/if}
					</div>

					<!-- Shadow -->
					<div class="space-y-2">
						<div class="flex items-center justify-between">
							<span class="text-[11px] font-medium text-muted-foreground">Drop shadow</span>
							<Switch
								checked={selected.style.shadow?.enabled ?? false}
								aria-label="Drop shadow"
								onCheckedChange={(checked) =>
									update((node) => {
										if (!node.style.shadow) {
											node.style.shadow = {
												enabled: checked,
												color: '#000000aa',
												blur: 16,
												spread: 2,
												offsetX: 0,
												offsetY: 4,
											};
										} else {
											node.style.shadow.enabled = checked;
										}
									})}
							/>
						</div>

						{#if selected.style.shadow?.enabled}
							<div class="space-y-2 rounded-md border border-border bg-card p-2.5">
								<ColorField
									value={selected.style.shadow.color}
									ariaLabel="Shadow color"
									onchange={(value) =>
										update((node) => {
											if (node.style.shadow) node.style.shadow.color = value;
										})}
								/>

								<div class="grid grid-cols-2 gap-2">
									<label class="space-y-1">
										<span class="block text-[10px] text-muted-foreground">Blur</span>
										<Input
											type="number"
											min="0"
											value={selected.style.shadow.blur}
											onchange={(e) => {
												const value = Math.max(0, parseInt(e.currentTarget.value) || 0);
												update((node) => {
													if (node.style.shadow) node.style.shadow.blur = value;
												});
											}}
											class="h-7 font-mono text-[11px]"
											aria-label="Shadow blur"
										/>
									</label>
									<label class="space-y-1">
										<span class="block text-[10px] text-muted-foreground">Spread</span>
										<Input
											type="number"
											min="0"
											value={selected.style.shadow.spread}
											onchange={(e) => {
												const value = Math.max(0, parseInt(e.currentTarget.value) || 0);
												update((node) => {
													if (node.style.shadow) node.style.shadow.spread = value;
												});
											}}
											class="h-7 font-mono text-[11px]"
											aria-label="Shadow spread"
										/>
									</label>
									<label class="space-y-1">
										<span class="block text-[10px] text-muted-foreground">Offset X</span>
										<Input
											type="number"
											value={selected.style.shadow.offsetX}
											onchange={(e) => {
												const value = parseInt(e.currentTarget.value) || 0;
												update((node) => {
													if (node.style.shadow) node.style.shadow.offsetX = value;
												});
											}}
											class="h-7 font-mono text-[11px]"
											aria-label="Shadow offset X"
										/>
									</label>
									<label class="space-y-1">
										<span class="block text-[10px] text-muted-foreground">Offset Y</span>
										<Input
											type="number"
											value={selected.style.shadow.offsetY}
											onchange={(e) => {
												const value = parseInt(e.currentTarget.value) || 0;
												update((node) => {
													if (node.style.shadow) node.style.shadow.offsetY = value;
												});
											}}
											class="h-7 font-mono text-[11px]"
											aria-label="Shadow offset Y"
										/>
									</label>
								</div>
							</div>
						{/if}
					</div>

					<!-- Blur -->
					<div class="space-y-2">
						<div class="flex items-center justify-between">
							<span class="text-[11px] font-medium text-muted-foreground">Blur</span>
							<Switch
								checked={selected.style.blur?.enabled ?? false}
								aria-label="Layer blur"
								onCheckedChange={(checked) =>
									update((node) => {
										if (!node.style.blur) {
											node.style.blur = { enabled: checked, radius: 8 };
										} else {
											node.style.blur.enabled = checked;
										}
									})}
							/>
						</div>

						{#if selected.style.blur?.enabled}
							<div class="space-y-2 rounded-md border border-border bg-card p-2.5">
								<div class="flex items-center justify-between text-[10px] text-muted-foreground">
									<span class="font-medium">Radius</span>
									<span class="font-mono tabular-nums">
										{selected.style.blur.radius}px
									</span>
								</div>
								<Slider
									type="single"
									min={0}
									max={64}
									step={1}
									value={selected.style.blur.radius}
									onValueChange={(value) =>
										update((node) => {
											if (node.style.blur) node.style.blur.radius = value;
										})}
									aria-label="Layer blur radius"
								/>
								<p class="text-[10px] leading-relaxed text-muted-foreground/70">
									Blurs the element and its children on the canvas. Code export
									lists this effect as unsupported.
								</p>
							</div>
						{/if}
					</div>

					<div class="space-y-1">
						<div class="flex items-center justify-between text-[10px] text-muted-foreground">
							<span class="font-medium">Opacity {keyframeDisplayValues?.opacity !== undefined ? '(Keyframe)' : ''}</span>
							<span class="font-mono tabular-nums">
								{Math.round((keyframeDisplayValues?.opacity ?? selected.style.opacity ?? 1) * 100)}%
							</span>
						</div>
						<Slider
							type="single"
							min={0}
							max={100}
							step={1}
							value={Math.round((keyframeDisplayValues?.opacity ?? selected.style.opacity ?? 1) * 100)}
							onValueChange={(value) => {
								if (activeKeyframe) {
									const anim = selected.animation;
									const kfItem = anim?.tracks?.[activeKeyframe.property]?.find((t) => t.id === activeKeyframe.id);
									if (kfItem) {
										const kfTime = kfItem.time;
										let targetKfId = activeKeyframe.property === 'opacity' ? activeKeyframe.id : undefined;
										if (!targetKfId && anim?.tracks?.opacity) {
											targetKfId = anim.tracks.opacity.find((t) => Math.abs(t.time - kfTime) <= 5)?.id;
										}
										if (targetKfId) {
											editor.updateKeyframe(selected.id, 'opacity', targetKfId, {
												value: Math.min(1, Math.max(0, value / 100)),
											});
											return;
										}
									}
								}
								update((node) => {
									node.style.opacity = Math.min(1, Math.max(0, value / 100));
								});
							}}
							aria-label="Opacity"
						/>
					</div>
				</InspectorSection>

				<!-- Animation -->
				<InspectorSection title="Animation" icon={Sparkles}>
					<div class="flex items-start justify-between gap-2">
						<div>
							<span class="block text-[10px] font-medium text-muted-foreground">
								Animate this element
							</span>
							<span class="block text-[10px] leading-relaxed text-muted-foreground/70">
								Entrance or looping motion. Children follow an animated container.
							</span>
						</div>
						<div class="flex shrink-0 items-center gap-1">
							<Button
								variant={editor.timelineOpen ? 'secondary' : 'ghost'}
								size="icon-xs"
								onclick={() => editor.toggleTimeline()}
								title={editor.timelineOpen
									? 'Hide animation timeline'
									: 'Show animation timeline'}
								aria-label="Toggle animation timeline"
								aria-pressed={editor.timelineOpen}
							>
								<Clock class="size-3.5" />
							</Button>
							<Button
								variant={editor.animationPreview ? 'secondary' : 'ghost'}
								size="icon-xs"
								onclick={() => editor.toggleAnimations()}
								title={editor.animationPreview
									? 'Pause animation preview'
									: 'Play animation preview'}
								aria-label={editor.animationPreview
									? 'Pause animation preview'
									: 'Play animation preview'}
							>
								{#if editor.animationPreview}
									<Pause class="size-3.5" />
								{:else}
									<Play class="size-3.5" />
								{/if}
							</Button>
							<Switch
								checked={selected.animation?.enabled ?? false}
								aria-label="Enable animation"
								onCheckedChange={(checked) => {
									updateAnimation((animation) => {
										animation.enabled = checked;
									});
								}}
							/>
						</div>
					</div>

					{#if selected.animation?.enabled}
						{@const animation = selected.animation}
						{@const custom = isCustomAnimation(animation)}
						{#if custom}
							<div class="rounded-md border border-border bg-card p-2.5">
								<div class="flex items-center justify-between">
									<span class="text-[10px] font-medium text-foreground">
										Custom keyframes
									</span>
									<span class="font-mono text-[9px] text-muted-foreground">
										{keyframeCount(animation)} keys
									</span>
								</div>
								<p class="mt-1 text-[10px] leading-relaxed text-muted-foreground/70">
									Property tracks override the preset. Drag diamonds and edit
									values in the timeline.
								</p>
								<div class="mt-2 flex gap-1">
									<Button
										variant="secondary"
										size="xs"
										class="h-6 text-[10px]"
										onclick={() => editor.openTimeline(selected.id)}
									>
										Open timeline
									</Button>
									<Button
										variant="ghost"
										size="xs"
										class="h-6 text-[10px]"
										onclick={() =>
											updateAnimation((anim) => {
												anim.tracks = presetTracks(anim);
											})}
									>
										Reset to preset
									</Button>
								</div>
							</div>
						{/if}

						<div class="space-y-2.5 rounded-md border border-border bg-card p-2.5">
							{#if !custom}
								<label class="space-y-1">
									<span class="block text-[10px] text-muted-foreground">Preset</span>
									<div class="relative">
										<select
											value={animation.preset}
											onchange={(e) =>
												updateAnimation((anim) =>
													applyAnimationPreset(
														anim,
														e.currentTarget
															.value as NodeAnimation['preset']
													)
												)}
											class="select-field h-7 text-[11px]"
											aria-label="Animation preset"
										>
											{#each ANIMATION_PRESETS as option (option.value)}
												<option value={option.value}>{option.label}</option>
											{/each}
										</select>
										<ChevronDown
											class="pointer-events-none absolute right-2 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
										/>
									</div>
								</label>
							{/if}

							<div class="space-y-1">
								<span class="block text-[10px] text-muted-foreground">Trigger</span>
								<div class="grid grid-cols-3 gap-0.5 rounded-md bg-muted p-0.5">
									{#each ANIMATION_TRIGGERS as option (option.value)}
										<button
											onclick={() =>
												updateAnimation((anim) => {
													const wasPreset = !isCustomAnimation(anim);
													anim.trigger = option.value;
													if (option.value !== 'click') delete anim.triggerTargetId;
													if (anim.tracks && wasPreset) {
														anim.tracks = presetTracks(anim);
													}
												})}
											aria-pressed={animation.trigger === option.value}
											class={segmentedClass(animation.trigger === option.value)}
										>
											{option.label}
										</button>
									{/each}
								</div>
							</div>

							{#if animation.trigger === 'click'}
								{@const sourceId = clickTriggerSourceId(selected.id, animation)}
								<label class="space-y-1">
									<span class="block text-[10px] text-muted-foreground">Starts when clicked</span>
									<div class="relative">
										<select
											value={sourceId}
											onchange={(e) =>
												updateAnimation((anim) => {
													const target = e.currentTarget.value;
													if (!target || target === selected.id) {
														delete anim.triggerTargetId;
													} else {
														anim.triggerTargetId = target;
													}
												})}
											class="select-field h-7 text-[11px]"
											aria-label="Click trigger source"
										>
											{#each triggerSourceOptions as option (option.id)}
												<option value={option.id}>{option.label}</option>
											{/each}
										</select>
										<ChevronDown
											class="pointer-events-none absolute right-2 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
										/>
									</div>
									<span class="block text-[10px] leading-relaxed text-muted-foreground/70">
										In Preview, clicking this element plays the animation. Pick
										another element to play it from there instead.
									</span>
								</label>
								{#if editor.previewMode && selected.id in editor.clickTriggerStarts}
									<Button
										variant="ghost"
										size="xs"
										class="h-6 text-[10px]"
										onclick={() => editor.resetClickTriggers()}
									>
										Reset click animations
									</Button>
								{/if}
							{/if}

							<div class="grid grid-cols-2 gap-2">
								<label class="space-y-1">
									<span class="block text-[10px] text-muted-foreground">
										Duration (ms)
									</span>
									<Input
										type="number"
										min="50"
										max="60000"
										step="10"
										value={animation.duration}
										onchange={(e) =>
											updateAnimation((anim) => {
												const wasPreset = !isCustomAnimation(anim);
												anim.duration = Math.min(
													60000,
													Math.max(
														50,
														Math.round(
															parseFloat(e.currentTarget.value) || 300
														)
													)
												);
												if (anim.tracks && wasPreset) {
													anim.tracks = presetTracks(anim);
												}
											})}
										class="h-7 font-mono text-[11px]"
										aria-label="Animation duration"
									/>
								</label>

								<label class="space-y-1">
									<span class="block text-[10px] text-muted-foreground">
										Delay (ms)
									</span>
									<Input
										type="number"
										min="0"
										max="60000"
										step="10"
										value={animation.delay}
										onchange={(e) =>
											updateAnimation(
												(anim) =>
													(anim.delay = Math.min(
														60000,
														Math.max(
															0,
															Math.round(
																parseFloat(e.currentTarget.value) || 0
															)
														)
													))
											)}
										class="h-7 font-mono text-[11px]"
										aria-label="Animation delay"
									/>
								</label>
							</div>

							{#if !custom}
								<label class="space-y-1">
									<span class="block text-[10px] text-muted-foreground">Easing</span>
									<div class="relative">
										<select
											value={animation.easing}
											onchange={(e) =>
												updateAnimation((anim) => {
													anim.easing = e.currentTarget
														.value as NodeAnimation['easing'];
													if (anim.tracks) {
														anim.tracks = presetTracks(anim);
													}
												})}
											class="select-field h-7 text-[11px]"
											aria-label="Animation easing"
										>
											{#each ANIMATION_EASINGS as option (option.value)}
												<option value={option.value}>{option.label}</option>
											{/each}
										</select>
										<ChevronDown
											class="pointer-events-none absolute right-2 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
										/>
									</div>
								</label>

								{#if animation.preset === 'slide' || animation.preset === 'float'}
									<div class="grid grid-cols-2 gap-2">
										<label class="space-y-1">
											<span class="block text-[10px] text-muted-foreground">
												Direction
											</span>
											<div class="relative">
												<select
													value={animation.direction}
													onchange={(e) =>
														updateAnimation((anim) => {
															anim.direction = e.currentTarget
																.value as NodeAnimation['direction'];
															if (anim.tracks) {
																anim.tracks = presetTracks(anim);
															}
														})}
													class="select-field h-7 text-[11px]"
													aria-label="Animation direction"
												>
													{#each ANIMATION_DIRECTIONS as option (option.value)}
														<option value={option.value}>
															{option.label}
														</option>
													{/each}
												</select>
												<ChevronDown
													class="pointer-events-none absolute right-2 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
												/>
											</div>
										</label>

										<label class="space-y-1">
											<span class="block text-[10px] text-muted-foreground">
												Distance (px)
											</span>
											<Input
												type="number"
												min="0"
												max="2000"
												value={animation.distance}
												onchange={(e) =>
													updateAnimation((anim) => {
														anim.distance = Math.min(
															2000,
															Math.max(
																0,
																parseFloat(e.currentTarget.value) || 0
															)
														);
														if (anim.tracks) {
															anim.tracks = presetTracks(anim);
														}
													})}
												class="h-7 font-mono text-[11px]"
												aria-label="Animation distance"
											/>
										</label>
									</div>
								{/if}

								{#if animation.preset === 'scale' || animation.preset === 'pulse'}
									<div class="space-y-1">
										<div
											class="flex items-center justify-between text-[10px] text-muted-foreground"
										>
											<span class="font-medium">Scale</span>
											<span class="font-mono tabular-nums">
												{Math.round(animation.scale * 100)}%
											</span>
										</div>
										<Slider
											type="single"
											min={10}
											max={200}
											step={1}
											value={Math.round(animation.scale * 100)}
											onValueChange={(value) =>
												updateAnimation((anim) => {
													anim.scale = value / 100;
													if (anim.tracks) {
														anim.tracks = presetTracks(anim);
													}
												})}
											aria-label="Animation scale"
										/>
									</div>
								{/if}

								{#if hasAnimationTracks(animation)}
									<div
										class="flex items-center justify-between gap-2 rounded-md bg-muted px-1.5 py-1"
									>
										<span class="text-[10px] text-muted-foreground">
											Keyframed preset · {keyframeCount(animation)} keys
										</span>
										<Button
											variant="ghost"
											size="xs"
											class="h-5 px-1.5 text-[10px]"
											onclick={() => editor.openTimeline(selected.id)}
										>
											Edit
										</Button>
									</div>
								{:else}
									<Button
										variant="secondary"
										size="xs"
										class="h-6 w-full text-[10px]"
										onclick={() => {
											updateAnimation((anim) => {
												anim.tracks = presetTracks(anim);
											});
											editor.openTimeline(selected.id);
										}}
									>
										Convert to keyframes
									</Button>
								{/if}
							{/if}

							<p class="text-[10px] leading-relaxed text-muted-foreground/70">
								{custom
									? 'Keyframes export as sampled property tracks in the Kotlin target.'
									: "Kotlin export uses Blossom's Easing helpers. Call restartAnimations() when the screen opens."}
							</p>
						</div>
					{/if}
				</InspectorSection>

				<!-- Component-specific -->
				{#if componentTypes.includes(selected.type)}
					<InspectorSection title="Component" icon={ComponentIcon}>
						{#if selected.type === 'svg' && selected.svgProps}
							<div class="flex items-center gap-2">
								<div
									class="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border bg-background"
								>
									{#if selected.svgProps.source}
										<img
											src={svgToDataUrl(selected.svgProps.source)}
											alt=""
											class="size-full object-contain"
										/>
									{:else}
										<Spline class="size-4 text-muted-foreground" />
									{/if}
								</div>
								<div class="grid min-w-0 flex-1 grid-cols-2 gap-1.5">
									<Button
										variant="outline"
										size="sm"
										class="h-7 gap-1 text-[11px]"
										onclick={() => svgInput?.click()}
									>
										<Upload class="size-3" />
										Load SVG
									</Button>
									<Button
										variant="outline"
										size="sm"
										class="h-7 gap-1 text-[11px]"
										onclick={downloadSvgPng}
									>
										<Download class="size-3" />
										PNG
									</Button>
									<input
										bind:this={svgInput}
										type="file"
										accept=".svg,image/svg+xml"
										class="sr-only"
										onchange={handleSvgFile}
									/>
								</div>
							</div>
							{#if svgError}
								<p class="text-[10px] leading-relaxed text-destructive">{svgError}</p>
							{/if}
							<label class="block space-y-1">
								<span class="block text-[10px] font-medium text-muted-foreground">
									SVG markup
								</span>
								<Textarea
									rows={4}
									value={svgDraft}
									oninput={(e) => queueSvgSource(e.currentTarget.value)}
									maxlength={MAX_SVG_SOURCE_LENGTH}
									spellcheck="false"
									class="min-h-20 font-mono text-[10px]"
									aria-label="SVG markup"
								></Textarea>
								<span class="block text-[10px] leading-relaxed text-muted-foreground/70">
									Preview applies after a short delay. Code export rasterizes this to the
									PNG path below.
								</span>
							</label>
							<label class="block space-y-1">
								<span class="block text-[10px] font-medium text-muted-foreground">
									Resource path (PNG)
								</span>
								<Input
									value={selected.svgProps.assetPath}
									oninput={(e) => {
										const value = e.currentTarget.value;
										update((node) => {
											if (node.svgProps) node.svgProps.assetPath = value;
										});
									}}
									class="h-8 font-mono text-[11px]"
									aria-label="SVG resource path"
								/>
							</label>
							<div class="space-y-1.5">
								<span class="block text-[10px] font-medium text-muted-foreground">Fit</span>
								<div class="grid grid-cols-3 gap-0.5 rounded-md bg-muted p-0.5">
									{#each ['stretch', 'contain', 'cover'] as fit (fit)}
										<button
											onclick={() =>
												update((node) => {
													if (node.svgProps)
														node.svgProps.fit = fit as
															| 'stretch'
															| 'contain'
															| 'cover';
												})}
											aria-pressed={selected.svgProps.fit === fit}
											class={segmentedClass(selected.svgProps.fit === fit)}
										>
											{fit}
										</button>
									{/each}
								</div>
							</div>
							<div class="space-y-1.5">
								<span class="block text-[10px] font-medium text-muted-foreground">Tint</span>
								<ColorField
									value={selected.svgProps.tint}
									ariaLabel="SVG tint"
									onchange={(value) =>
										update((node) => {
											if (node.svgProps)
												node.svgProps.tint = normalizeColor(value, '#ffffffff');
										})}
								/>
							</div>
							<div class="flex items-center justify-between gap-2">
								<div>
									<span class="block text-[11px] font-medium text-muted-foreground">
										Smooth scaling
									</span>
									<span class="block text-[10px] leading-relaxed text-muted-foreground/70">
										Keeps vector edges smooth.
									</span>
								</div>
								<Switch
									checked={selected.svgProps.smoothing}
									aria-label="Smooth SVG scaling"
									onCheckedChange={(checked) =>
										update((node) => {
											if (node.svgProps) node.svgProps.smoothing = checked;
										})}
								/>
							</div>
							<div class="grid grid-cols-2 gap-2">
								<label class="space-y-1">
									<span class="block text-[10px] text-muted-foreground">Source W</span>
									<Input
										type="number"
										min="1"
										value={selected.svgProps.naturalWidth}
										oninput={(e) =>
											update((node) => {
												if (node.svgProps)
													node.svgProps.naturalWidth = Math.max(
														1,
														parseInt(e.currentTarget.value) || 1
													);
											})}
										class="h-8 font-mono text-[11px]"
										aria-label="SVG source width"
									/>
								</label>
								<label class="space-y-1">
									<span class="block text-[10px] text-muted-foreground">Source H</span>
									<Input
										type="number"
										min="1"
										value={selected.svgProps.naturalHeight}
										oninput={(e) =>
											update((node) => {
												if (node.svgProps)
													node.svgProps.naturalHeight = Math.max(
														1,
														parseInt(e.currentTarget.value) || 1
													);
											})}
										class="h-8 font-mono text-[11px]"
										aria-label="SVG source height"
									/>
								</label>
							</div>
						{:else if selected.type === 'image' && selected.imageProps}
							<div class="flex items-center gap-2">
								<div
									class="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border bg-background"
								>
									{#if selected.imageProps.src}
										<img
											src={selected.imageProps.src}
											alt=""
											class="size-full object-contain [image-rendering:pixelated]"
										/>
									{:else}
										<ImagePlus class="size-4 text-muted-foreground" />
									{/if}
								</div>
								<div class="min-w-0 flex-1">
									<Button
										variant="outline"
										size="sm"
										class="h-7 w-full gap-1.5 text-[11px]"
										onclick={() => imageInput?.click()}
									>
										<ImagePlus class="size-3.5" />
										Choose image…
									</Button>
									<input
										bind:this={imageInput}
										type="file"
										accept="image/png,image/jpeg,image/webp,image/svg+xml"
										class="sr-only"
										onchange={handleImageFile}
									/>
									<p class="mt-1 text-[10px] leading-relaxed text-muted-foreground/70">
										Under 750 KB. Embedded for preview and PNG export.
									</p>
								</div>
							</div>
							{#if imageError}
								<p class="text-[10px] leading-relaxed text-destructive">{imageError}</p>
							{/if}

							<label class="block space-y-1">
								<span class="block text-[10px] font-medium text-muted-foreground">
									Resource path
								</span>
								<Input
									value={selected.imageProps.assetPath}
									oninput={(e) => {
										const value = e.currentTarget.value;
										update((node) => {
											if (node.imageProps) node.imageProps.assetPath = value;
										});
									}}
									class="h-8 font-mono text-[11px]"
									aria-label="Image resource path"
								/>
								<span class="block text-[10px] leading-relaxed text-muted-foreground/70">
									Used by code export, e.g. textures/gui/logo.png
								</span>
							</label>

							<div class="space-y-1.5">
								<span class="block text-[10px] font-medium text-muted-foreground">Fit</span>
								<div class="grid grid-cols-3 gap-0.5 rounded-md bg-muted p-0.5">
									{#each ['stretch', 'contain', 'cover'] as fit (fit)}
										<button
											onclick={() =>
												update((node) => {
													if (node.imageProps)
														node.imageProps.fit = fit as
															| 'stretch'
															| 'contain'
															| 'cover';
												})}
											aria-pressed={selected.imageProps.fit === fit}
											class={segmentedClass(selected.imageProps.fit === fit)}
										>
											{fit}
										</button>
									{/each}
								</div>
							</div>

							<div class="space-y-1.5">
								<span class="block text-[10px] font-medium text-muted-foreground">Tint</span>
								<ColorField
									value={selected.imageProps.tint}
									ariaLabel="Image tint"
									onchange={(value) =>
										update((node) => {
											if (node.imageProps)
												node.imageProps.tint = normalizeColor(value, '#ffffffff');
										})}
								/>
							</div>

							<div class="flex items-center justify-between gap-2">
								<div>
									<span class="block text-[11px] font-medium text-muted-foreground">
										Smooth scaling
									</span>
									<span class="block text-[10px] leading-relaxed text-muted-foreground/70">
										Off keeps pixel art crisp.
									</span>
								</div>
								<Switch
									checked={selected.imageProps.smoothing}
									aria-label="Smooth image scaling"
									onCheckedChange={(checked) =>
										update((node) => {
											if (node.imageProps) node.imageProps.smoothing = checked;
										})}
								/>
							</div>

							<div class="grid grid-cols-2 gap-2">
								<label class="space-y-1">
									<span class="block text-[10px] text-muted-foreground">Source W</span>
									<Input
										type="number"
										min="1"
										value={selected.imageProps.naturalWidth}
										oninput={(e) =>
											update((node) => {
												if (node.imageProps)
													node.imageProps.naturalWidth = Math.max(
														1,
														parseInt(e.currentTarget.value) || 1
													);
											})}
										class="h-8 font-mono text-[11px]"
										aria-label="Image source width"
									/>
								</label>
								<label class="space-y-1">
									<span class="block text-[10px] text-muted-foreground">Source H</span>
									<Input
										type="number"
										min="1"
										value={selected.imageProps.naturalHeight}
										oninput={(e) =>
											update((node) => {
												if (node.imageProps)
													node.imageProps.naturalHeight = Math.max(
														1,
														parseInt(e.currentTarget.value) || 1
													);
											})}
										class="h-8 font-mono text-[11px]"
										aria-label="Image source height"
									/>
								</label>
							</div>
						{:else if selected.type === 'switch' && selected.switchProps}
							<div class="flex items-center justify-between">
								<span class="text-[11px] font-medium text-muted-foreground">Checked</span>
								<Switch
									checked={selected.switchProps.checked}
									aria-label="Switch checked"
									onCheckedChange={(checked) =>
										update((node) => {
											if (node.switchProps) node.switchProps.checked = checked;
										})}
								/>
							</div>
							<div class="space-y-1.5">
								<span class="block text-[10px] font-medium text-muted-foreground">Accent color</span>
								<ColorField
									value={selected.switchProps.accentColor}
									ariaLabel="Switch accent color"
									onchange={(value) =>
										update((node) => {
											if (node.switchProps) node.switchProps.accentColor = value;
										})}
								/>
							</div>
						{:else if selected.type === 'slider' && selected.sliderProps}
							<div class="space-y-1.5">
								<div class="flex items-center justify-between text-[10px] text-muted-foreground">
									<span class="font-medium">Value</span>
									<span class="font-mono tabular-nums">{selected.sliderProps.value}</span>
								</div>
								<Slider
									type="single"
									min={selected.sliderProps.min}
									max={selected.sliderProps.max}
									step={selected.sliderProps.step ?? 1}
									value={selected.sliderProps.value}
									onValueChange={(value) =>
										update((node) => {
											if (node.sliderProps) node.sliderProps.value = value;
										})}
									aria-label="Slider value"
								/>
							</div>
							<div class="grid grid-cols-3 gap-2">
								<label class="space-y-1">
									<span class="block text-[10px] text-muted-foreground">Min</span>
									<Input
										type="number"
										value={selected.sliderProps.min}
										onchange={(e) => {
											const value = parseFloat(e.currentTarget.value) || 0;
											update((node) => {
												if (node.sliderProps) node.sliderProps.min = value;
											});
										}}
										class="h-7 font-mono text-[11px]"
										aria-label="Slider minimum"
									/>
								</label>
								<label class="space-y-1">
									<span class="block text-[10px] text-muted-foreground">Max</span>
									<Input
										type="number"
										value={selected.sliderProps.max}
										onchange={(e) => {
											const value = parseFloat(e.currentTarget.value) || 0;
											update((node) => {
												if (node.sliderProps) node.sliderProps.max = value;
											});
										}}
										class="h-7 font-mono text-[11px]"
										aria-label="Slider maximum"
									/>
								</label>
								<label class="space-y-1">
									<span class="block text-[10px] text-muted-foreground">Step</span>
									<Input
										type="number"
										min="0.01"
										step="0.01"
										value={selected.sliderProps.step ?? 1}
										onchange={(e) => {
											const value = Math.max(0.01, parseFloat(e.currentTarget.value) || 1);
											update((node) => {
												if (node.sliderProps) node.sliderProps.step = value;
											});
										}}
										class="h-7 font-mono text-[11px]"
										aria-label="Slider step"
									/>
								</label>
							</div>
							<div class="space-y-1.5">
								<span class="block text-[10px] font-medium text-muted-foreground">Accent color</span>
								<ColorField
									value={selected.sliderProps.accentColor}
									ariaLabel="Slider accent color"
									onchange={(value) =>
										update((node) => {
											if (node.sliderProps) node.sliderProps.accentColor = value;
										})}
								/>
							</div>
						{:else if selected.type === 'progressBar' && selected.progressBarProps}
							<div class="space-y-1.5">
								<div class="flex items-center justify-between text-[10px] text-muted-foreground">
									<span class="font-medium">Value</span>
									<span class="font-mono tabular-nums">
										{selected.progressBarProps.value}%
									</span>
								</div>
								<Slider
									type="single"
									min={0}
									max={100}
									step={1}
									value={selected.progressBarProps.value}
									onValueChange={(value) =>
										update((node) => {
											if (node.progressBarProps) node.progressBarProps.value = value;
										})}
									aria-label="Progress value"
								/>
							</div>
							<div class="space-y-1.5">
								<span class="block text-[10px] font-medium text-muted-foreground">Bar color</span>
								<ColorField
									value={selected.progressBarProps.barColor}
									ariaLabel="Progress bar color"
									onchange={(value) =>
										update((node) => {
											if (node.progressBarProps) node.progressBarProps.barColor = value;
										})}
								/>
							</div>
						{:else if selected.type === 'badge' && selected.badgeProps}
							<label class="space-y-1">
								<span class="block text-[10px] font-medium text-muted-foreground">Label</span>
								<Input
									type="text"
									value={selected.badgeProps.label}
									oninput={(e) => {
										const value = e.currentTarget.value;
										update((node) => {
											if (node.badgeProps) node.badgeProps.label = value;
										});
									}}
									class="h-8 text-xs"
									aria-label="Badge label"
								/>
							</label>
							<div class="space-y-1.5">
								<span class="block text-[10px] font-medium text-muted-foreground">Text color</span>
								<ColorField
									value={selected.badgeProps.textColor}
									ariaLabel="Badge text color"
									onchange={(value) =>
										update((node) => {
											if (node.badgeProps) node.badgeProps.textColor = value;
										})}
								/>
							</div>
						{:else if (selected.type === 'checkbox' && selected.checkboxProps) || (selected.type === 'radio' && selected.radioProps)}
							{@const props =
								selected.type === 'checkbox' ? selected.checkboxProps : selected.radioProps}
							{#if props}
								<label class="space-y-1">
									<span class="block text-[10px] font-medium text-muted-foreground">Label</span>
									<Input
										type="text"
										value={props.label}
										oninput={(e) => {
											const value = e.currentTarget.value;
											update((node) => {
												if (node.checkboxProps) node.checkboxProps.label = value;
												if (node.radioProps) node.radioProps.label = value;
											});
										}}
										class="h-8 text-xs"
										aria-label="Option label"
									/>
								</label>
								<div class="flex items-center justify-between">
									<span class="text-[11px] font-medium text-muted-foreground">Checked</span>
									<Switch
										checked={props.checked}
										aria-label="Option checked"
										onCheckedChange={(checked) =>
											update((node) => {
												if (node.checkboxProps) node.checkboxProps.checked = checked;
												if (node.radioProps) node.radioProps.checked = checked;
											})}
									/>
								</div>
								<div class="space-y-1.5">
									<span class="block text-[10px] font-medium text-muted-foreground">Accent color</span>
									<ColorField
										value={props.accentColor}
										ariaLabel="Option accent color"
										onchange={(value) =>
											update((node) => {
												if (node.checkboxProps) node.checkboxProps.accentColor = value;
												if (node.radioProps) node.radioProps.accentColor = value;
											})}
									/>
								</div>
								<div class="space-y-1.5">
									<span class="block text-[10px] font-medium text-muted-foreground">Text color</span>
									<ColorField
										value={props.textColor}
										ariaLabel="Option text color"
										onchange={(value) =>
											update((node) => {
												if (node.checkboxProps) node.checkboxProps.textColor = value;
												if (node.radioProps) node.radioProps.textColor = value;
											})}
									/>
								</div>
							{/if}
						{:else if selected.type === 'input' && selected.inputProps}
							<label class="space-y-1">
								<span class="block text-[10px] font-medium text-muted-foreground">Value</span>
								<Input
									type="text"
									value={selected.inputProps.value}
									oninput={(e) => {
										const value = e.currentTarget.value;
										update((node) => {
											if (node.inputProps) node.inputProps.value = value;
										});
									}}
									class="h-8 text-xs"
									aria-label="Input value"
								/>
							</label>
							<label class="space-y-1">
								<span class="block text-[10px] font-medium text-muted-foreground">Placeholder</span>
								<Input
									type="text"
									value={selected.inputProps.placeholder}
									oninput={(e) => {
										const value = e.currentTarget.value;
										update((node) => {
											if (node.inputProps) node.inputProps.placeholder = value;
										});
									}}
									class="h-8 text-xs"
									aria-label="Input placeholder"
								/>
							</label>
							<div class="space-y-1.5">
								<span class="block text-[10px] font-medium text-muted-foreground">Text color</span>
								<ColorField
									value={selected.inputProps.textColor}
									ariaLabel="Input text color"
									onchange={(value) =>
										update((node) => {
											if (node.inputProps) node.inputProps.textColor = value;
										})}
								/>
							</div>
							<div class="space-y-1.5">
								<span class="block text-[10px] font-medium text-muted-foreground">Placeholder color</span>
								<ColorField
									value={selected.inputProps.placeholderColor}
									ariaLabel="Input placeholder color"
									onchange={(value) =>
										update((node) => {
											if (node.inputProps) node.inputProps.placeholderColor = value;
										})}
								/>
							</div>
						{:else if selected.type === 'dropdown' && selected.dropdownProps}
							<label class="space-y-1">
								<span class="block text-[10px] font-medium text-muted-foreground">Value</span>
								<Input
									type="text"
									value={selected.dropdownProps.value}
									oninput={(e) => {
										const value = e.currentTarget.value;
										update((node) => {
											if (node.dropdownProps) node.dropdownProps.value = value;
										});
									}}
									class="h-8 text-xs"
									aria-label="Dropdown value"
								/>
							</label>
							<label class="space-y-1">
								<span class="block text-[10px] font-medium text-muted-foreground">Placeholder</span>
								<Input
									type="text"
									value={selected.dropdownProps.placeholder}
									oninput={(e) => {
										const value = e.currentTarget.value;
										update((node) => {
											if (node.dropdownProps) node.dropdownProps.placeholder = value;
										});
									}}
									class="h-8 text-xs"
									aria-label="Dropdown placeholder"
								/>
							</label>
							<div class="space-y-1.5">
								<span class="block text-[10px] font-medium text-muted-foreground">Text color</span>
								<ColorField
									value={selected.dropdownProps.textColor}
									ariaLabel="Dropdown text color"
									onchange={(value) =>
										update((node) => {
											if (node.dropdownProps) node.dropdownProps.textColor = value;
										})}
								/>
							</div>
							<div class="space-y-1.5">
								<span class="block text-[10px] font-medium text-muted-foreground">Placeholder color</span>
								<ColorField
									value={selected.dropdownProps.placeholderColor}
									ariaLabel="Dropdown placeholder color"
									onchange={(value) =>
										update((node) => {
											if (node.dropdownProps) node.dropdownProps.placeholderColor = value;
										})}
								/>
							</div>
							<div class="space-y-1.5">
								<span class="block text-[10px] font-medium text-muted-foreground">Chevron color</span>
								<ColorField
									value={selected.dropdownProps.chevronColor}
									ariaLabel="Dropdown chevron color"
									onchange={(value) =>
										update((node) => {
											if (node.dropdownProps) node.dropdownProps.chevronColor = value;
										})}
								/>
							</div>
						{:else if selected.type === 'keybind' && selected.keybindProps}
							<label class="space-y-1">
								<span class="block text-[10px] font-medium text-muted-foreground">Label</span>
								<Input
									type="text"
									value={selected.keybindProps.label}
									oninput={(e) => {
										const value = e.currentTarget.value;
										update((node) => {
											if (node.keybindProps) node.keybindProps.label = value;
										});
									}}
									class="h-8 text-xs"
									aria-label="Keybind label"
								/>
							</label>
							<label class="space-y-1">
								<span class="block text-[10px] font-medium text-muted-foreground">Key</span>
								<Input
									type="text"
									value={selected.keybindProps.keyLabel}
									oninput={(e) => {
										const value = e.currentTarget.value;
										update((node) => {
											if (node.keybindProps) node.keybindProps.keyLabel = value;
										});
									}}
									class="h-8 font-mono text-xs"
									aria-label="Keybind key"
								/>
							</label>
							<div class="flex items-center justify-between">
								<span class="text-[11px] font-medium text-muted-foreground">Show label</span>
								<Switch
									checked={selected.keybindProps.showLabel}
									aria-label="Show keybind label"
									onCheckedChange={(checked) =>
										update((node) => {
											if (node.keybindProps) node.keybindProps.showLabel = checked;
										})}
								/>
							</div>
							<div class="space-y-1.5">
								<span class="block text-[10px] font-medium text-muted-foreground">Label color</span>
								<ColorField
									value={selected.keybindProps.labelColor}
									ariaLabel="Keybind label color"
									onchange={(value) =>
										update((node) => {
											if (node.keybindProps) node.keybindProps.labelColor = value;
										})}
								/>
							</div>
							<div class="space-y-1.5">
								<span class="block text-[10px] font-medium text-muted-foreground">Key cap color</span>
								<ColorField
									value={selected.keybindProps.keyColor}
									ariaLabel="Key cap color"
									onchange={(value) =>
										update((node) => {
											if (node.keybindProps) node.keybindProps.keyColor = value;
										})}
								/>
							</div>
							<div class="space-y-1.5">
								<span class="block text-[10px] font-medium text-muted-foreground">Key text color</span>
								<ColorField
									value={selected.keybindProps.keyTextColor}
									ariaLabel="Key text color"
									onchange={(value) =>
										update((node) => {
											if (node.keybindProps) node.keybindProps.keyTextColor = value;
										})}
								/>
							</div>
						{:else if selected.type === 'scrollbar' && selected.scrollbarProps}
							<div class="space-y-1.5">
								<span class="block text-[10px] font-medium text-muted-foreground">Orientation</span>
								<div class="grid grid-cols-2 gap-0.5 rounded-md bg-muted p-0.5">
									{#each ['vertical', 'horizontal'] as orientation (orientation)}
										<button
											onclick={() =>
												update((node) => {
													if (node.scrollbarProps)
														node.scrollbarProps.orientation = orientation as
															| 'vertical'
															| 'horizontal';
												})}
											aria-pressed={selected.scrollbarProps.orientation === orientation}
											class={segmentedClass(
												selected.scrollbarProps.orientation === orientation
											)}
										>
											{orientation}
										</button>
									{/each}
								</div>
							</div>
							<div class="space-y-1.5">
								<div class="flex items-center justify-between text-[10px] text-muted-foreground">
									<span class="font-medium">Value</span>
									<span class="font-mono tabular-nums">
										{selected.scrollbarProps.value}%
									</span>
								</div>
								<Slider
									type="single"
									min={0}
									max={100}
									step={1}
									value={selected.scrollbarProps.value}
									onValueChange={(value) =>
										update((node) => {
											if (node.scrollbarProps) node.scrollbarProps.value = value;
										})}
									aria-label="Scrollbar value"
								/>
							</div>
							<div class="space-y-1.5">
								<div class="flex items-center justify-between text-[10px] text-muted-foreground">
									<span class="font-medium">Thumb size</span>
									<span class="font-mono tabular-nums">
										{Math.round(selected.scrollbarProps.thumbRatio * 100)}%
									</span>
								</div>
								<Slider
									type="single"
									min={5}
									max={100}
									step={1}
									value={Math.round(selected.scrollbarProps.thumbRatio * 100)}
									onValueChange={(value) =>
										update((node) => {
											if (node.scrollbarProps)
												node.scrollbarProps.thumbRatio = value / 100;
										})}
									aria-label="Scrollbar thumb size"
								/>
							</div>
							<div class="space-y-1.5">
								<span class="block text-[10px] font-medium text-muted-foreground">Thumb color</span>
								<ColorField
									value={selected.scrollbarProps.thumbColor}
									ariaLabel="Scrollbar thumb color"
									onchange={(value) =>
										update((node) => {
											if (node.scrollbarProps) node.scrollbarProps.thumbColor = value;
										})}
								/>
							</div>
						{:else if selected.type === 'tabs' && selected.tabsProps}
							{@const tabCount = Math.max(1, parseTabLabels(selected.tabsProps.items).length)}
							<label class="space-y-1">
								<span class="block text-[10px] font-medium text-muted-foreground">Tabs</span>
								<Input
									type="text"
									value={selected.tabsProps.items}
									oninput={(e) => {
										const value = e.currentTarget.value;
										update((node) => {
											if (node.tabsProps) {
												node.tabsProps.items = value;
												const count = Math.max(1, parseTabLabels(value).length);
												node.tabsProps.activeIndex = Math.min(
													count - 1,
													Math.max(0, node.tabsProps.activeIndex)
												);
											}
										});
									}}
									class="h-8 text-xs"
									aria-label="Tab labels"
								/>
								<span class="block text-[10px] leading-relaxed text-muted-foreground/70">
									Separate labels with | or a new line.
								</span>
							</label>
							<div class="grid grid-cols-2 gap-2">
								<label class="space-y-1">
									<span class="block text-[10px] text-muted-foreground">Active tab</span>
									<Input
										type="number"
										min="1"
										max={tabCount}
										value={selected.tabsProps.activeIndex + 1}
										onchange={(e) => {
											const value = Math.max(
												1,
												Math.min(tabCount, Math.round(Number(e.currentTarget.value) || 1))
											);
											update((node) => {
												if (node.tabsProps) node.tabsProps.activeIndex = value - 1;
											});
										}}
										class="h-7 font-mono text-[11px]"
										aria-label="Active tab"
									/>
								</label>
								<label class="space-y-1">
									<span class="block text-[10px] text-muted-foreground">Text color</span>
									<ColorField
										value={selected.tabsProps.textColor}
										ariaLabel="Tab text color"
										onchange={(value) =>
											update((node) => {
												if (node.tabsProps) node.tabsProps.textColor = value;
											})}
									/>
								</label>
								<label class="space-y-1">
									<span class="block text-[10px] text-muted-foreground">Active text</span>
									<ColorField
										value={selected.tabsProps.activeTextColor}
										ariaLabel="Active tab text color"
										onchange={(value) =>
											update((node) => {
												if (node.tabsProps) node.tabsProps.activeTextColor = value;
											})}
									/>
								</label>
								<label class="space-y-1">
									<span class="block text-[10px] text-muted-foreground">Active fill</span>
									<ColorField
										value={selected.tabsProps.activeFillColor}
										ariaLabel="Active tab fill color"
										onchange={(value) =>
											update((node) => {
												if (node.tabsProps) node.tabsProps.activeFillColor = value;
											})}
									/>
								</label>
								<label class="col-span-2 space-y-1">
									<span class="block text-[10px] text-muted-foreground">Active border</span>
									<ColorField
										value={selected.tabsProps.activeBorderColor}
										ariaLabel="Active tab border color"
										onchange={(value) =>
											update((node) => {
												if (node.tabsProps) node.tabsProps.activeBorderColor = value;
											})}
									/>
								</label>
							</div>
						{:else if selected.type === 'searchBar' && selected.searchBarProps}
							<div class="grid grid-cols-2 gap-2">
								<label class="space-y-1">
									<span class="block text-[10px] text-muted-foreground">Placeholder</span>
									<Input
										type="text"
										value={selected.searchBarProps.placeholder}
										oninput={(e) => {
											const value = e.currentTarget.value;
											update((node) => {
												if (node.searchBarProps) node.searchBarProps.placeholder = value;
											});
										}}
										class="h-8 text-xs"
										aria-label="Search placeholder"
									/>
								</label>
								<label class="space-y-1">
									<span class="block text-[10px] text-muted-foreground">Value</span>
									<Input
										type="text"
										value={selected.searchBarProps.value}
										oninput={(e) => {
											const value = e.currentTarget.value;
											update((node) => {
												if (node.searchBarProps) node.searchBarProps.value = value;
											});
										}}
										class="h-8 text-xs"
										aria-label="Search value"
									/>
								</label>
							</div>
							<div class="flex items-center justify-between">
								<span class="text-[11px] font-medium text-muted-foreground">Search icon</span>
								<Switch
									checked={selected.searchBarProps.showIcon}
									aria-label="Show search icon"
									onCheckedChange={(checked) =>
										update((node) => {
											if (node.searchBarProps) node.searchBarProps.showIcon = checked;
										})}
								/>
							</div>
							<div class="grid grid-cols-3 gap-2">
								<label class="space-y-1">
									<span class="block text-[10px] text-muted-foreground">Text</span>
									<ColorField
										value={selected.searchBarProps.textColor}
										ariaLabel="Search text color"
										onchange={(value) =>
											update((node) => {
												if (node.searchBarProps) node.searchBarProps.textColor = value;
											})}
									/>
								</label>
								<label class="space-y-1">
									<span class="block text-[10px] text-muted-foreground">Hint</span>
									<ColorField
										value={selected.searchBarProps.placeholderColor}
										ariaLabel="Search placeholder color"
										onchange={(value) =>
											update((node) => {
												if (node.searchBarProps)
													node.searchBarProps.placeholderColor = value;
											})}
									/>
								</label>
								<label class="space-y-1">
									<span class="block text-[10px] text-muted-foreground">Icon</span>
									<ColorField
										value={selected.searchBarProps.iconColor}
										ariaLabel="Search icon color"
										onchange={(value) =>
											update((node) => {
												if (node.searchBarProps) node.searchBarProps.iconColor = value;
											})}
									/>
								</label>
							</div>
						{:else if selected.type === 'moduleRow' && selected.moduleRowProps}
							<label class="space-y-1">
								<span class="block text-[10px] font-medium text-muted-foreground">Label</span>
								<Input
									type="text"
									value={selected.moduleRowProps.label}
									oninput={(e) => {
										const value = e.currentTarget.value;
										update((node) => {
											if (node.moduleRowProps) node.moduleRowProps.label = value;
										});
									}}
									class="h-8 text-xs"
									aria-label="Module label"
								/>
							</label>
							<div class="space-y-2">
								<div class="flex items-center justify-between">
									<span class="text-[11px] font-medium text-muted-foreground">Enabled</span>
									<Switch
										checked={selected.moduleRowProps.enabled}
										aria-label="Module enabled"
										onCheckedChange={(checked) =>
											update((node) => {
												if (node.moduleRowProps) node.moduleRowProps.enabled = checked;
											})}
									/>
								</div>
								<div class="flex items-center justify-between">
									<span class="text-[11px] font-medium text-muted-foreground">Expanded</span>
									<Switch
										checked={selected.moduleRowProps.expanded}
										aria-label="Module expanded"
										onCheckedChange={(checked) =>
											update((node) => {
												if (node.moduleRowProps) node.moduleRowProps.expanded = checked;
											})}
									/>
								</div>
								<div class="flex items-center justify-between">
									<span class="text-[11px] font-medium text-muted-foreground">Show arrow</span>
									<Switch
										checked={selected.moduleRowProps.showChevron}
										aria-label="Show module expand arrow"
										onCheckedChange={(checked) =>
											update((node) => {
												if (node.moduleRowProps) node.moduleRowProps.showChevron = checked;
											})}
									/>
								</div>
							</div>
							<div class="grid grid-cols-3 gap-2">
								<label class="space-y-1">
									<span class="block text-[10px] text-muted-foreground">Text</span>
									<ColorField
										value={selected.moduleRowProps.textColor}
										ariaLabel="Module text color"
										onchange={(value) =>
											update((node) => {
												if (node.moduleRowProps) node.moduleRowProps.textColor = value;
											})}
									/>
								</label>
								<label class="space-y-1">
									<span class="block text-[10px] text-muted-foreground">Enabled</span>
									<ColorField
										value={selected.moduleRowProps.accentColor}
										ariaLabel="Module enabled color"
										onchange={(value) =>
											update((node) => {
												if (node.moduleRowProps) node.moduleRowProps.accentColor = value;
											})}
									/>
								</label>
								<label class="space-y-1">
									<span class="block text-[10px] text-muted-foreground">Arrow</span>
									<ColorField
										value={selected.moduleRowProps.chevronColor}
										ariaLabel="Module arrow color"
										onchange={(value) =>
											update((node) => {
												if (node.moduleRowProps) node.moduleRowProps.chevronColor = value;
											})}
									/>
								</label>
							</div>
						{:else if selected.type === 'colorSwatch' && selected.colorSwatchProps}
							<div class="grid grid-cols-2 gap-2">
								<label class="space-y-1">
									<span class="block text-[10px] text-muted-foreground">Label</span>
									<Input
										type="text"
										value={selected.colorSwatchProps.label}
										oninput={(e) => {
											const value = e.currentTarget.value;
											update((node) => {
												if (node.colorSwatchProps) node.colorSwatchProps.label = value;
											});
										}}
										class="h-8 text-xs"
										aria-label="Color setting label"
									/>
								</label>
								<label class="space-y-1">
									<span class="block text-[10px] text-muted-foreground">Value text</span>
									<Input
										type="text"
										value={selected.colorSwatchProps.valueText}
										oninput={(e) => {
											const value = e.currentTarget.value;
											update((node) => {
												if (node.colorSwatchProps) node.colorSwatchProps.valueText = value;
											});
										}}
										class="h-8 font-mono text-[11px]"
										aria-label="Color value text"
									/>
								</label>
							</div>
							<div class="flex items-center justify-between">
								<span class="text-[11px] font-medium text-muted-foreground">Show hex value</span>
								<Switch
									checked={selected.colorSwatchProps.showValue}
									aria-label="Show color value"
									onCheckedChange={(checked) =>
										update((node) => {
											if (node.colorSwatchProps) node.colorSwatchProps.showValue = checked;
										})}
								/>
							</div>
							<div class="space-y-1.5">
								<span class="block text-[10px] font-medium text-muted-foreground">Swatch color</span>
								<ColorField
									value={selected.colorSwatchProps.color}
									ariaLabel="Swatch color"
									onchange={(value) =>
										update((node) => {
											if (node.colorSwatchProps) node.colorSwatchProps.color = value;
										})}
								/>
							</div>
							<div class="grid grid-cols-2 gap-2">
								<label class="space-y-1">
									<span class="block text-[10px] text-muted-foreground">Label color</span>
									<ColorField
										value={selected.colorSwatchProps.textColor}
										ariaLabel="Color label color"
										onchange={(value) =>
											update((node) => {
												if (node.colorSwatchProps)
													node.colorSwatchProps.textColor = value;
											})}
									/>
								</label>
								<label class="space-y-1">
									<span class="block text-[10px] text-muted-foreground">Value color</span>
									<ColorField
										value={selected.colorSwatchProps.valueColor}
										ariaLabel="Color value color"
										onchange={(value) =>
											update((node) => {
												if (node.colorSwatchProps)
													node.colorSwatchProps.valueColor = value;
											})}
									/>
								</label>
							</div>
						{:else if selected.type === 'line' && selected.lineProps}
							<div class="grid grid-cols-2 gap-2">
								<label class="space-y-1">
									<span class="block text-[10px] text-muted-foreground">Start X %</span>
									<Input
										type="number"
										value={selected.lineProps.startX}
										onchange={(e) => {
											const value = parseFloat(e.currentTarget.value) || 0;
											update((node) => {
												if (node.lineProps) node.lineProps.startX = value;
											});
										}}
										class="h-7 font-mono text-[11px]"
										aria-label="Line start X"
									/>
								</label>
								<label class="space-y-1">
									<span class="block text-[10px] text-muted-foreground">Start Y %</span>
									<Input
										type="number"
										value={selected.lineProps.startY}
										onchange={(e) => {
											const value = parseFloat(e.currentTarget.value) || 0;
											update((node) => {
												if (node.lineProps) node.lineProps.startY = value;
											});
										}}
										class="h-7 font-mono text-[11px]"
										aria-label="Line start Y"
									/>
								</label>
								<label class="space-y-1">
									<span class="block text-[10px] text-muted-foreground">End X %</span>
									<Input
										type="number"
										value={selected.lineProps.endX}
										onchange={(e) => {
											const value = parseFloat(e.currentTarget.value) || 0;
											update((node) => {
												if (node.lineProps) node.lineProps.endX = value;
											});
										}}
										class="h-7 font-mono text-[11px]"
										aria-label="Line end X"
									/>
								</label>
								<label class="space-y-1">
									<span class="block text-[10px] text-muted-foreground">End Y %</span>
									<Input
										type="number"
										value={selected.lineProps.endY}
										onchange={(e) => {
											const value = parseFloat(e.currentTarget.value) || 0;
											update((node) => {
												if (node.lineProps) node.lineProps.endY = value;
											});
										}}
										class="h-7 font-mono text-[11px]"
										aria-label="Line end Y"
									/>
								</label>
							</div>
							<div class="grid grid-cols-2 gap-2">
								<label class="space-y-1">
									<span class="block text-[10px] text-muted-foreground">Thickness</span>
									<Input
										type="number"
										min="0.5"
										step="0.5"
										value={selected.lineProps.thickness}
										onchange={(e) => {
											const value = Math.max(0.5, parseFloat(e.currentTarget.value) || 1);
											update((node) => {
												if (node.lineProps) node.lineProps.thickness = value;
											});
										}}
										class="h-7 font-mono text-[11px]"
										aria-label="Line thickness"
									/>
								</label>
								<label class="space-y-1">
									<span class="block text-[10px] text-muted-foreground">Color</span>
									<ColorField
										value={selected.lineProps.color}
										ariaLabel="Line color"
										onchange={(value) =>
											update((node) => {
												if (node.lineProps) node.lineProps.color = value;
											})}
									/>
								</label>
							</div>
						{:else if selected.type === 'triangle' && selected.triangleProps}
							<div class="grid grid-cols-2 gap-2">
								{#each [
									['ax', 'A X %'],
									['ay', 'A Y %'],
									['bx', 'B X %'],
									['by', 'B Y %'],
									['cx', 'C X %'],
									['cy', 'C Y %'],
								] as const as [key, labelText] (key)}
									<label class="space-y-1">
										<span class="block text-[10px] text-muted-foreground">{labelText}</span>
										<Input
											type="number"
											value={selected.triangleProps[key]}
											onchange={(e) => {
												const value = parseFloat(e.currentTarget.value) || 0;
												update((node) => {
													if (node.triangleProps) node.triangleProps[key] = value;
												});
											}}
											class="h-7 font-mono text-[11px]"
											aria-label={labelText}
										/>
									</label>
								{/each}
							</div>
						{:else if selected.type === 'rangeProgress' && selected.rangeProgressProps}
							<div class="space-y-1.5">
								<div class="flex items-center justify-between text-[10px] text-muted-foreground">
									<span class="font-medium">Start</span>
									<span class="font-mono tabular-nums">
										{selected.rangeProgressProps.start}%
									</span>
								</div>
								<Slider
									type="single"
									min={0}
									max={100}
									step={1}
									value={selected.rangeProgressProps.start}
									onValueChange={(value) =>
										update((node) => {
											if (node.rangeProgressProps) {
												node.rangeProgressProps.start = Math.min(
													value,
													node.rangeProgressProps.end
												);
											}
										})}
									aria-label="Range progress start"
								/>
							</div>
							<div class="space-y-1.5">
								<div class="flex items-center justify-between text-[10px] text-muted-foreground">
									<span class="font-medium">End</span>
									<span class="font-mono tabular-nums">
										{selected.rangeProgressProps.end}%
									</span>
								</div>
								<Slider
									type="single"
									min={0}
									max={100}
									step={1}
									value={selected.rangeProgressProps.end}
									onValueChange={(value) =>
										update((node) => {
											if (node.rangeProgressProps) {
												node.rangeProgressProps.end = Math.max(
													value,
													node.rangeProgressProps.start
												);
											}
										})}
									aria-label="Range progress end"
								/>
							</div>
							<div class="space-y-1.5">
								<span class="block text-[10px] font-medium text-muted-foreground">Fill color</span>
								<ColorField
									value={selected.rangeProgressProps.barColor}
									ariaLabel="Range progress fill color"
									onchange={(value) =>
										update((node) => {
											if (node.rangeProgressProps)
												node.rangeProgressProps.barColor = value;
										})}
								/>
							</div>
						{:else if selected.type === 'glass' && selected.glassProps}
							<div class="space-y-1.5">
								<div class="flex items-center justify-between text-[10px] text-muted-foreground">
									<span class="font-medium">Blur radius</span>
									<span class="font-mono tabular-nums">
										{selected.glassProps.blurRadius}
									</span>
								</div>
								<Slider
									type="single"
									min={0}
									max={80}
									step={1}
									value={selected.glassProps.blurRadius}
									onValueChange={(value) =>
										update((node) => {
											if (node.glassProps) node.glassProps.blurRadius = value;
										})}
									aria-label="Glass blur radius"
								/>
							</div>
							<div class="grid grid-cols-2 gap-2">
								<label class="space-y-1">
									<span class="block text-[10px] text-muted-foreground">Tint color</span>
									<ColorField
										value={selected.glassProps.tintColor}
										ariaLabel="Glass tint color"
										onchange={(value) =>
											update((node) => {
												if (node.glassProps) node.glassProps.tintColor = value;
											})}
									/>
								</label>
								<label class="space-y-1">
									<span class="block text-[10px] text-muted-foreground">Border color</span>
									<ColorField
										value={selected.glassProps.borderColor}
										ariaLabel="Glass border color"
										onchange={(value) =>
											update((node) => {
												if (node.glassProps) node.glassProps.borderColor = value;
											})}
									/>
								</label>
							</div>
							<label class="space-y-1">
								<span class="block text-[10px] text-muted-foreground">Border width</span>
								<Input
									type="number"
									min="0"
									max="16"
									step="0.5"
									value={selected.glassProps.strokeWidth}
									onchange={(e) => {
										const value = Math.max(0, parseFloat(e.currentTarget.value) || 0);
										update((node) => {
											if (node.glassProps) node.glassProps.strokeWidth = value;
										});
									}}
									class="h-7 font-mono text-[11px]"
									aria-label="Glass border width"
								/>
							</label>
						{:else if selected.type === 'concaveCorner' && selected.concaveCornerProps}
							{@const corners = [
								{ value: 'topLeft', label: 'Top left' },
								{ value: 'topRight', label: 'Top right' },
								{ value: 'bottomLeft', label: 'Bottom left' },
								{ value: 'bottomRight', label: 'Bottom right' },
							] as const}
							<div class="space-y-1.5">
								<span class="block text-[10px] font-medium text-muted-foreground">Corner</span>
								<div class="grid grid-cols-2 gap-0.5 rounded-md bg-muted p-0.5">
									{#each corners as corner (corner.value)}
										<button
											onclick={() =>
												update((node) => {
													if (node.concaveCornerProps)
														node.concaveCornerProps.corner = corner.value;
												})}
											aria-pressed={selected.concaveCornerProps.corner === corner.value}
											class={segmentedClass(
												selected.concaveCornerProps.corner === corner.value
											)}
										>
											{corner.label}
										</button>
									{/each}
								</div>
							</div>
							<div class="space-y-1.5">
								<span class="block text-[10px] font-medium text-muted-foreground">Color</span>
								<ColorField
									value={selected.concaveCornerProps.color}
									ariaLabel="Concave corner color"
									onchange={(value) =>
										update((node) => {
											if (node.concaveCornerProps)
												node.concaveCornerProps.color = value;
										})}
								/>
							</div>
						{/if}
					</InspectorSection>
				{/if}

				<!-- Typography -->
				{#if selected.type === 'text' && selected.textProps}
					<InspectorSection title="Typography" icon={Type} class="border-b-0">
						<label class="block space-y-1">
							<span class="block text-[10px] font-medium text-muted-foreground">Content</span>
							<Textarea
								bind:ref={contentEl}
								rows={3}
								value={selected.textProps.content}
								oninput={(e) => {
									const value = e.currentTarget.value;
									update((node) => {
										if (node.textProps) node.textProps.content = value;
									});
								}}
								class="min-h-16 font-mono text-xs"
								aria-label="Text content"
							></Textarea>
						</label>

						<div class="space-y-1.5">
							<span class="block text-[10px] font-medium text-muted-foreground">
								§ color palette
							</span>
							<div class="grid grid-cols-8 gap-1 rounded-md border border-border bg-card p-1.5">
								{#each MC_COLOR_CODES as color (color.code)}
									<button
										onclick={() => insertMcCode(color.code)}
										title={`${color.name} (${color.code})`}
										style="background-color: {color.hex}"
										class="h-5 rounded-sm border border-black/10 transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
										aria-label={`Insert ${color.name} color code`}
									></button>
								{/each}
							</div>
						</div>

						<div class="space-y-1.5">
							<div class="flex items-center justify-between">
								<span class="text-[10px] font-medium text-muted-foreground">Font Family</span>
								<button
									type="button"
									class="text-[10px] text-muted-foreground hover:text-foreground underline underline-offset-2 transition-colors"
									onclick={() => {
										customFontInputMode = !customFontInputMode;
									}}
								>
									{customFontInputMode ? 'Select from list' : 'Enter custom...'}
								</button>
							</div>

							{#if customFontInputMode}
								<div class="flex items-center gap-1.5">
									<Input
										type="text"
										value={selected.textProps.fontFamily}
										list="font-family-datalist"
										placeholder="e.g. Arial, Segoe UI, Roboto..."
										onchange={(e) => handleCustomFontSubmit(e.currentTarget.value)}
										onkeydown={(e) => {
											if (e.key === 'Enter') {
												e.preventDefault();
												handleCustomFontSubmit(e.currentTarget.value);
											}
										}}
										class="h-8 font-mono text-xs"
										aria-label="Custom font name"
									/>
									<datalist id="font-family-datalist">
										{#each fontManager.allFontNames as f}
											<option value={f}></option>
										{/each}
									</datalist>
								</div>
							{:else}
								<Select.Root
									type="single"
									value={selected.textProps.fontFamily}
									onValueChange={(val) => {
										if (val === '__custom_prompt__') {
											customFontInputMode = true;
											return;
										}
										update((node) => {
											if (node.textProps) node.textProps.fontFamily = val;
										});
									}}
									onOpenChange={(open) => {
										if (open && fontManager.scannedLocalFonts.length === 0) {
											fontManager.autoScan();
										}
									}}
								>
									<Select.Trigger
										class="h-8 w-full justify-between rounded-md border border-input bg-transparent px-2.5 text-xs text-foreground outline-none transition-colors hover:bg-muted/40 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30"
										aria-label="Font family"
									>
										<span class="truncate font-medium">{selected.textProps.fontFamily}</span>
									</Select.Trigger>
									<Select.Content
										class="max-h-72 min-w-[220px] rounded-lg border border-border bg-popover text-popover-foreground shadow-xl"
									>
										{#if isCustomOrUnknownFont(selected.textProps.fontFamily)}
											<Select.Group>
												<Select.GroupHeading class="px-2 py-1 text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
													Current Font
												</Select.GroupHeading>
												<Select.Item value={selected.textProps.fontFamily} label={selected.textProps.fontFamily} class="text-xs">
													{selected.textProps.fontFamily}
												</Select.Item>
											</Select.Group>
										{/if}

										<Select.Group>
											<Select.GroupHeading class="px-2 py-1 text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
												Default Fonts
											</Select.GroupHeading>
											{#each BUILT_IN_FONTS as font (font)}
												<Select.Item value={font} label={font} class="text-xs">
													{font}
												</Select.Item>
											{/each}
										</Select.Group>

										{#if fontManager.displayFileFonts.length > 0}
											<Select.Group>
												<Select.GroupHeading class="px-2 py-1 text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
													Uploaded Font Files ({fontManager.displayFileFonts.length})
												</Select.GroupHeading>
												{#each fontManager.displayFileFonts as f (f.name)}
													<Select.Item value={f.name} label={f.name} class="text-xs">
														{f.name}
													</Select.Item>
												{/each}
											</Select.Group>
										{/if}

										{#if fontManager.displayLocalFonts.length > 0}
											<Select.Group>
												<Select.GroupHeading class="px-2 py-1 text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
													System / Local Fonts ({fontManager.displayLocalFonts.length})
												</Select.GroupHeading>
												{#each fontManager.displayLocalFonts as font (font)}
													<Select.Item value={font} label={font} class="text-xs">
														{font}
													</Select.Item>
												{/each}
											</Select.Group>
										{/if}

										{#if fontManager.displayCustomFonts.length > 0}
											<Select.Group>
												<Select.GroupHeading class="px-2 py-1 text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
													Recent Custom Fonts
												</Select.GroupHeading>
												{#each fontManager.displayCustomFonts as font (font)}
													<Select.Item value={font} label={font} class="text-xs">
														{font}
													</Select.Item>
												{/each}
											</Select.Group>
										{/if}

										{#if fontManager.displayPopularFonts.length > 0}
											<Select.Group>
												<Select.GroupHeading class="px-2 py-1 text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
													Popular System Fonts
												</Select.GroupHeading>
												{#each fontManager.displayPopularFonts as font (font)}
													<Select.Item value={font} label={font} class="text-xs">
														{font}
													</Select.Item>
												{/each}
											</Select.Group>
										{/if}

										<Select.Separator class="my-1 bg-border" />
										<Select.Item value="__custom_prompt__" label="+ Enter custom font name..." class="text-xs font-medium text-primary">
											+ Enter custom font name...
										</Select.Item>
									</Select.Content>
								</Select.Root>
							{/if}

							<!-- Action buttons for scanning local fonts & uploading font files -->
							<div class="flex items-center gap-1.5 pt-0.5">
								<button
									type="button"
									onclick={() => fontManager.scanLocalFonts()}
									disabled={fontManager.isScanning}
									class="flex-1 flex items-center justify-center gap-1.5 h-7 rounded-md border border-border bg-muted/60 hover:bg-muted text-[10px] font-medium text-foreground transition-colors disabled:opacity-50"
									title="Scan fonts installed on your computer (Chrome / Edge / Chromium)"
								>
									{#if fontManager.isScanning}
										<Loader2 class="size-3 animate-spin text-muted-foreground" />
										<span>Scanning...</span>
									{:else}
										<Laptop class="size-3 text-muted-foreground" />
										<span>{fontManager.localFontCount > 0 ? `Rescan (${fontManager.localFontCount})` : 'Scan Local Fonts'}</span>
									{/if}
								</button>

								<input
									type="file"
									bind:this={fontFileInput}
									accept=".ttf,.otf,.woff,.woff2"
									class="hidden"
									onchange={handleFontFileUpload}
								/>
								<button
									type="button"
									onclick={() => fontFileInput?.click()}
									class="flex-1 flex items-center justify-center gap-1.5 h-7 rounded-md border border-border bg-muted/60 hover:bg-muted text-[10px] font-medium text-foreground transition-colors"
									title="Upload font file (.ttf, .otf, .woff, .woff2) - saved locally in browser"
								>
									<FileUp class="size-3 text-muted-foreground" />
									<span>Upload Font</span>
								</button>
							</div>

							{#if fontManager.fileFonts.length > 0}
								<div class="space-y-1 pt-0.5">
									<span class="block text-[9px] text-muted-foreground">Uploaded font files ({fontManager.fileFonts.length}):</span>
									<div class="flex flex-wrap gap-1">
										{#each fontManager.fileFonts as f (f.name)}
											<div class="inline-flex items-center gap-1 rounded-md bg-secondary/80 px-1.5 py-0.5 text-[10px] font-mono border border-border">
												<button
													type="button"
													class="hover:underline {selected.textProps.fontFamily === f.name ? 'font-bold text-primary' : 'text-foreground'}"
													onclick={() =>
														update((node) => {
															if (node.textProps) node.textProps.fontFamily = f.name;
														})}
												>
													{f.name}
												</button>
												<button
													type="button"
													class="text-muted-foreground hover:text-destructive"
													onclick={() => fontManager.removeFontFile(f.name)}
													title="Remove font file from storage"
												>
													<Trash2 class="size-2.5" />
												</button>
											</div>
										{/each}
									</div>
								</div>
							{/if}

							{#if fontManager.statusMessage}
								<div class="flex items-center justify-between gap-1.5 rounded-md px-2 py-1 text-[10px] {
									fontManager.statusType === 'error'
										? 'bg-destructive/10 text-destructive border border-destructive/20'
										: fontManager.statusType === 'success'
										? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
										: 'bg-muted text-muted-foreground border border-border'
								}">
									<span class="truncate">{fontManager.statusMessage}</span>
									<button
										type="button"
										onclick={() => fontManager.clearStatus()}
										class="text-muted-foreground hover:text-foreground shrink-0"
										aria-label="Dismiss notice"
									>
										<X class="size-3" />
									</button>
								</div>
							{/if}

							{#if selected.textProps.fontFamily === 'Minecraftia'}
								<p class="text-[10px] leading-relaxed text-muted-foreground">
									Uses your installed Minecraftia font, with Silkscreen as the web fallback.
								</p>
							{/if}
						</div>

						<label class="space-y-1">
							<span class="block text-[10px] text-muted-foreground">Size</span>
							<Input
								type="number"
								min="6"
								max="120"
								value={selected.textProps.fontSize}
								onchange={(e) => {
									const value = Math.min(
										120,
										Math.max(6, parseInt(e.currentTarget.value) || 12)
									);
									update((node) => {
										if (node.textProps) node.textProps.fontSize = value;
									});
								}}
								class="h-8 font-mono text-xs tabular-nums"
								aria-label="Font size"
							/>
						</label>
						<div class="grid grid-cols-2 gap-2">
							<label class="space-y-1">
								<span class="block text-[10px] text-muted-foreground">Line height</span>
								<Input type="number" min="0.5" max="3" step="0.1" value={selected.textProps.lineHeight ?? 1.2} onchange={(e) => update((node) => { if (node.textProps) node.textProps.lineHeight = Math.min(3, Math.max(0.5, parseFloat(e.currentTarget.value) || 1.2)); })} class="h-8 font-mono text-xs tabular-nums" aria-label="Line height" />
							</label>
							<label class="space-y-1">
								<span class="block text-[10px] text-muted-foreground">Letter spacing</span>
								<Input type="number" min="-20" max="40" value={selected.textProps.letterSpacing ?? 0} onchange={(e) => update((node) => { if (node.textProps) node.textProps.letterSpacing = Math.min(40, Math.max(-20, parseFloat(e.currentTarget.value) || 0)); })} class="h-8 font-mono text-xs tabular-nums" aria-label="Letter spacing" />
							</label>
						</div>

						<div class="space-y-1">
							<span class="block text-[10px] text-muted-foreground">Vertical align</span>
							<div class="grid grid-cols-3 gap-0.5 rounded-md bg-muted p-0.5">
								{#each ['top', 'middle', 'bottom'] as align (align)}
									<button onclick={() => update((node) => { if (node.textProps) node.textProps.verticalAlign = align as 'top' | 'middle' | 'bottom'; })} aria-pressed={(selected.textProps.verticalAlign ?? 'middle') === align} class={segmentedClass((selected.textProps.verticalAlign ?? 'middle') === align)}>{align}</button>
								{/each}
							</div>
						</div>


						<div class="grid grid-cols-2 gap-2">
							<div class="space-y-1">
								<span class="block text-[10px] text-muted-foreground">Weight</span>
								<div class="grid grid-cols-2 gap-0.5 rounded-md bg-muted p-0.5">
									{#each ['normal', 'bold'] as weight (weight)}
										<button
											onclick={() =>
												update((node) => {
													if (node.textProps) node.textProps.fontWeight = weight as 'normal' | 'bold';
												})}
											aria-pressed={selected.textProps.fontWeight === weight}
											class={segmentedClass(selected.textProps.fontWeight === weight)}
										>
											{weight === 'bold' ? 'Bold' : 'Normal'}
										</button>
									{/each}
								</div>
							</div>

							<div class="space-y-1">
								<span class="block text-[10px] text-muted-foreground">Align</span>
								<div class="grid grid-cols-3 gap-0.5 rounded-md bg-muted p-0.5">
									{#each [
										{ value: 'left', icon: TextAlignStart },
										{ value: 'center', icon: TextAlignCenter },
										{ value: 'right', icon: TextAlignEnd },
									] as option (option.value)}
										<button
											onclick={() =>
												update((node) => {
													if (node.textProps)
														node.textProps.textAlign = option.value as 'left' | 'center' | 'right';
												})}
											aria-pressed={selected.textProps.textAlign === option.value}
											class="{segmentedClass(selected.textProps.textAlign === option.value)} flex items-center justify-center"
											aria-label={`Align text ${option.value}`}
										>
											<option.icon class="size-3" />
										</button>
									{/each}
								</div>
							</div>
						</div>

						<div class="space-y-1.5">
							<span class="block text-[10px] font-medium text-muted-foreground">Text color</span>
							<ColorField
								value={selected.textProps.textColor}
								ariaLabel="Text color"
								onchange={(value) =>
									update((node) => {
										if (node.textProps) node.textProps.textColor = value;
									})}
							/>
						</div>

						<div class="flex items-center justify-between">
							<span class="text-[11px] font-medium text-muted-foreground">Text shadow</span>
							<Switch
								checked={selected.textProps.hasShadow ?? false}
								aria-label="Text shadow"
								onCheckedChange={(checked) =>
									update((node) => {
										if (node.textProps) node.textProps.hasShadow = checked;
									})}
							/>
						</div>
					<div class="grid grid-cols-2 gap-2">
						<label class="space-y-1">
							<span class="block text-[10px] text-muted-foreground">Stroke width</span>
							<Input type="number" min="0" max="20" step="0.5" value={selected.textProps.strokeWidth ?? 0} onchange={(e) => update((node) => { if (node.textProps) node.textProps.strokeWidth = Math.min(20, Math.max(0, parseFloat(e.currentTarget.value) || 0)); })} class="h-8 font-mono text-xs tabular-nums" aria-label="Stroke width" />
						</label>
						<div class="space-y-1">
							<span class="block text-[10px] text-muted-foreground">Stroke color</span>
							<ColorField value={selected.textProps.strokeColor ?? '#00000000'} ariaLabel="Stroke color" onchange={(value) => update((node) => { if (node.textProps) node.textProps.strokeColor = value; })} />
						</div>
					</div>

					</InspectorSection>
				{/if}
				</div>
			{/if}
	</div>
</aside>
