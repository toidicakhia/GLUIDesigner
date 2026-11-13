<script lang="ts">
	import { editor } from '$lib/stores/editor.svelte';
	import {
		ANIMATION_EASINGS,
		ANIMATION_PROPERTIES,
		animationProperty,
		animationPropertyDisplay,
		animationPropertyFromDisplay,
		createAnimation,
		hasAnimationTracks,
		keyframeCount,
		sampleAnimationProperty,
	} from '$lib/utils/animation';
	import type { AnimationProperty, UINode } from '$lib/types/schema';
	import {
		ChevronRight,
		Clock,
		Diamond,
		Pause,
		Play,
		Plus,
		Repeat,
		RotateCcw,
		Trash2,
		X,
	} from '@lucide/svelte';

	interface TimelineRow {
		node: UINode;
		depth: number;
	}

	interface TimelineEntry {
		kind: 'layer' | 'property';
		node: UINode;
		depth: number;
		property?: AnimationProperty;
	}

	const rows = $derived.by<TimelineRow[]>(() => {
		const list: TimelineRow[] = [];
		const visit = (nodes: UINode[], depth: number) => {
			for (const node of nodes) {
				if (!node.visible) continue;
				if (node.animation?.enabled) list.push({ node, depth });
				if (node.children.length > 0) visit(node.children, depth + 1);
			}
		};
		visit(editor.nodes, 0);
		return list;
	});

	const duration = $derived(Math.max(1000, editor.animationDuration));
	const wraps = $derived(editor.loopPlayback || editor.hasLoopingAnimation);
	const playhead = $derived(
		wraps ? editor.playhead % duration : Math.min(editor.playhead, duration)
	);
	const playheadPercent = $derived((playhead / duration) * 100);

	const ticks = $derived.by(() => {
		const spacing =
			[100, 250, 500, 1000, 2000, 5000, 10000].find(
				(candidate) => duration / candidate <= 8
			) ?? 10000;
		const list: number[] = [];
		for (let time = 0; time <= duration; time += spacing) list.push(time);
		return list;
	});

	const totalKeyframes = $derived(
		rows.reduce(
			(total, row) =>
				total + (row.node.animation ? keyframeCount(row.node.animation) : 0),
			0
		)
	);

	let staggerStep = $state(100);
	let expanded = $state<string[]>([]);
	let laneEl = $state<HTMLDivElement | null>(null);
	let labelScrollEl = $state<HTMLDivElement | null>(null);
	let laneScrollEl = $state<HTMLDivElement | null>(null);
	let scrubbing = false;
	let drag: {
		mode: 'clip' | 'resize';
		id: string;
		startX: number;
		delay: number;
		duration: number;
		msPerPx: number;
	} | null = null;
	let keyDrag: {
		nodeId: string;
		property: AnimationProperty;
		id: string;
		startX: number;
		startTime: number;
		msPerPx: number;
	} | null = null;
	let gestureStarted = false;
	let selectedKeyframe = $state<{
		nodeId: string;
		property: AnimationProperty;
		id: string;
	} | null>(null);

	const entries = $derived.by<TimelineEntry[]>(() => {
		const list: TimelineEntry[] = [];
		for (const row of rows) {
			list.push({ kind: 'layer', node: row.node, depth: row.depth });
			if (expanded.includes(row.node.id)) {
				for (const option of ANIMATION_PROPERTIES) {
					list.push({
						kind: 'property',
						node: row.node,
						depth: row.depth,
						property: option.value,
					});
				}
			}
		}
		return list;
	});

	const selectedData = $derived.by(() => {
		const selection = selectedKeyframe;
		if (!selection) return null;
		const node = editor.findNode(selection.nodeId);
		const animation = node?.animation;
		const track = animation?.tracks?.[selection.property];
		const keyframe = track?.find((item) => item.id === selection.id);
		if (!node || !animation || !track || !keyframe) return null;
		return {
			node,
			animation,
			track,
			keyframe,
			option: animationProperty(selection.property),
			property: selection.property,
		};
	});

	$effect(() => {
		const focus = editor.timelineFocusId;
		if (!focus) return;
		if (!expanded.includes(focus)) expanded = [...expanded, focus];
		editor.timelineFocusId = null;
	});

	function formatTime(ms: number): string {
		return `${(ms / 1000).toFixed(2)}s`;
	}

	function formatTick(ms: number): string {
		return ms % 1000 === 0 ? `${ms / 1000}s` : `${(ms / 1000).toFixed(2)}s`;
	}

	function toggleExpanded(nodeId: string) {
		expanded = expanded.includes(nodeId)
			? expanded.filter((id) => id !== nodeId)
			: [...expanded, nodeId];
	}

	function syncScroll(source: 'labels' | 'lanes') {
		if (!labelScrollEl || !laneScrollEl) return;
		if (source === 'labels') {
			if (laneScrollEl.scrollTop !== labelScrollEl.scrollTop) {
				laneScrollEl.scrollTop = labelScrollEl.scrollTop;
			}
		} else if (labelScrollEl.scrollTop !== laneScrollEl.scrollTop) {
			labelScrollEl.scrollTop = laneScrollEl.scrollTop;
		}
	}

	function seekFromClientX(clientX: number) {
		if (!laneEl) return;
		const rect = laneEl.getBoundingClientRect();
		const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
		editor.seekAnimation(ratio * duration);
	}

	function startScrub(event: PointerEvent) {
		event.preventDefault();
		editor.pauseAnimations();
		scrubbing = true;
		seekFromClientX(event.clientX);
	}

	function startClipDrag(
		event: PointerEvent,
		node: UINode,
		mode: 'clip' | 'resize'
	) {
		const animation = node.animation;
		if (!animation) return;
		event.preventDefault();
		event.stopPropagation();
		editor.selectNode(node.id);
		editor.pauseAnimations();
		gestureStarted = false;
		const width = laneEl?.getBoundingClientRect().width ?? 1;
		drag = {
			mode,
			id: node.id,
			startX: event.clientX,
			delay: animation.delay,
			duration: animation.duration,
			msPerPx: duration / Math.max(1, width),
		};
	}

	function startKeyframeDrag(
		event: PointerEvent,
		node: UINode,
		property: AnimationProperty,
		keyframeId: string,
		startTime: number
	) {
		event.preventDefault();
		event.stopPropagation();
		editor.selectNode(node.id);
		editor.pauseAnimations();
		selectedKeyframe = { nodeId: node.id, property, id: keyframeId };
		gestureStarted = false;
		const width = laneEl?.getBoundingClientRect().width ?? 1;
		keyDrag = {
			nodeId: node.id,
			property,
			id: keyframeId,
			startX: event.clientX,
			startTime,
			msPerPx: duration / Math.max(1, width),
		};
	}

	function handlePointerMove(event: PointerEvent) {
		if (keyDrag) {
			const delta = event.clientX - keyDrag.startX;
			if (!gestureStarted) {
				if (Math.abs(delta) < 2) return;
				editor.beginAnimationGesture();
				gestureStarted = true;
			}
			const time = Math.round(
				(keyDrag.startTime + delta * keyDrag.msPerPx) / 5
			) * 5;
			editor.updateKeyframe(keyDrag.nodeId, keyDrag.property, keyDrag.id, {
				time,
			});
			return;
		}
		if (drag) {
			if (!gestureStarted) {
				editor.beginAnimationGesture();
				gestureStarted = true;
			}
			const delta = Math.round((event.clientX - drag.startX) * drag.msPerPx);
			if (drag.mode === 'clip') {
				editor.setAnimationTiming(drag.id, drag.delay + delta, drag.duration);
			} else {
				editor.setAnimationTiming(drag.id, drag.delay, drag.duration + delta);
			}
			return;
		}
		if (scrubbing) seekFromClientX(event.clientX);
	}

	function handlePointerUp() {
		if (drag || keyDrag) editor.endAnimationGesture();
		else if (scrubbing) editor.endHistoryGesture();
		drag = null;
		keyDrag = null;
		scrubbing = false;
		gestureStarted = false;
	}

	function handleScrubKey(event: KeyboardEvent) {
		if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
		event.preventDefault();
		editor.pauseAnimations();
		const direction = event.key === 'ArrowLeft' ? -1 : 1;
		editor.seekAnimation(editor.playhead + direction * (event.shiftKey ? 250 : 50));
	}

	function openInspector(node: UINode) {
		editor.selectNode(node.id);
		editor.showRightSidebar = true;
	}

	function animateSelection() {
		const node = editor.selectedNode;
		if (!node) return;
		editor.updateNode(node.id, (target) => {
			target.animation ??= createAnimation();
		});
		editor.playAnimations(true);
	}

	function addKeyframeAt(
		event: MouseEvent,
		node: UINode,
		property: AnimationProperty
	) {
		if (!laneEl) return;
		const animation = node.animation;
		if (!animation) return;
		const rect = laneEl.getBoundingClientRect();
		const ratio = Math.min(
			1,
			Math.max(0, (event.clientX - rect.left) / rect.width)
		);
		const globalTime = Math.round((ratio * duration) / 5) * 5;
		const localTime = Math.min(
			animation.duration,
			Math.max(0, globalTime - animation.delay)
		);
		const id = editor.addKeyframe(node.id, property, localTime);
		if (id) selectedKeyframe = { nodeId: node.id, property, id };
		if (!expanded.includes(node.id)) expanded = [...expanded, node.id];
	}

	function addKeyframeAtPlayhead(node: UINode, property: AnimationProperty) {
		const animation = node.animation;
		if (!animation) return;
		const elapsed = Math.max(0, playhead - animation.delay);
		const localTime =
			animation.trigger === 'loop'
				? elapsed % animation.duration
				: Math.min(elapsed, animation.duration);
		const id = editor.addKeyframe(node.id, property, localTime);
		if (id) selectedKeyframe = { nodeId: node.id, property, id };
	}

	function convertAndExpand(node: UINode) {
		editor.convertToKeyframes(node.id);
		if (!expanded.includes(node.id)) expanded = [...expanded, node.id];
	}

	function propertyLabel(node: UINode, property: AnimationProperty): string {
		const option = animationProperty(property);
		const animation = node.animation;
		if (!animation?.tracks?.[property]) return 'preset';
		const elapsed = Math.max(0, playhead - animation.delay);
		const localTime =
			animation.trigger === 'loop'
				? elapsed % animation.duration
				: Math.min(elapsed, animation.duration);
		const value = sampleAnimationProperty(
			animation,
			property,
			localTime
		);
		return `${animationPropertyDisplay(property, value)}${option.unit}`;
	}

	function displayValue(property: AnimationProperty, value: number): number {
		return animationPropertyDisplay(property, value);
	}

	function valueMin(property: AnimationProperty): number {
		const option = animationProperty(property);
		return animationPropertyDisplay(property, option.min);
	}

	function valueMax(property: AnimationProperty): number {
		const option = animationProperty(property);
		return animationPropertyDisplay(property, option.max);
	}
</script>

<section
	class="flex h-56 shrink-0 flex-col border-t border-ps-border bg-ps-panel text-ps-text"
	aria-label="Animation timeline"
>
	<header
		class="flex h-8 shrink-0 select-none items-center gap-1 overflow-x-auto border-b border-ps-border px-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
	>
		<Clock class="size-3.5 text-ps-muted" />
		<span class="text-[11px] font-medium">Timeline</span>
		<span class="rounded-[2px] bg-ps-field px-1 py-0.5 font-mono text-[9px] text-ps-muted">
			{rows.length} {rows.length === 1 ? 'layer' : 'layers'}
		</span>
		<span class="rounded-[2px] bg-ps-field px-1 py-0.5 font-mono text-[9px] text-ps-muted">
			{totalKeyframes} keys
		</span>

		<span class="mx-1 h-3 w-px bg-ps-border"></span>

		<button
			type="button"
			class="flex size-6 items-center justify-center rounded-[2px] text-ps-text transition-colors hover:bg-ps-hover"
			onclick={() => editor.toggleAnimations()}
			title={editor.animationPreview ? 'Pause animation' : 'Play animation'}
			aria-label={editor.animationPreview ? 'Pause animation' : 'Play animation'}
			aria-pressed={editor.animationPreview}
		>
			{#if editor.animationPreview}
				<Pause class="size-3.5" />
			{:else}
				<Play class="size-3.5" />
			{/if}
		</button>
		<button
			type="button"
			class="flex size-6 items-center justify-center rounded-[2px] text-ps-muted transition-colors hover:bg-ps-hover hover:text-ps-text"
			onclick={() => editor.restartAnimations()}
			title="Restart from 0s"
			aria-label="Restart animation"
		>
			<RotateCcw class="size-3.5" />
		</button>
		<button
			type="button"
			class="flex size-6 items-center justify-center rounded-[2px] transition-colors hover:bg-ps-hover {editor.loopPlayback
				? 'bg-ps-active text-ps-text'
				: 'text-ps-muted hover:text-ps-text'}"
			onclick={() => (editor.loopPlayback = !editor.loopPlayback)}
			title="Loop playback"
			aria-label="Loop playback"
			aria-pressed={editor.loopPlayback}
		>
			<Repeat class="size-3.5" />
		</button>

		<span class="ml-1 font-mono text-[10px] tabular-nums text-ps-muted">
			<span class="text-ps-text">{formatTime(playhead)}</span>
			/ {formatTime(duration)}
		</span>

		<div class="ml-auto flex items-center gap-1">
			<label class="flex items-center gap-1 text-[10px] text-ps-muted">
				<span class="hidden lg:inline">Speed</span>
				<select
					value={String(editor.animationSpeed)}
					onchange={(e) => (editor.animationSpeed = Number(e.currentTarget.value))}
					class="h-5 rounded-[2px] border border-ps-border bg-ps-field px-1 font-mono text-[10px] text-ps-text"
					aria-label="Playback speed"
				>
					<option value="0.5">0.5x</option>
					<option value="1">1x</option>
					<option value="2">2x</option>
				</select>
			</label>

			<span class="mx-0.5 h-3 w-px bg-ps-border"></span>

			<label class="flex items-center gap-1 text-[10px] text-ps-muted">
				<span class="hidden xl:inline">Stagger</span>
				<select
					value={String(staggerStep)}
					onchange={(e) => (staggerStep = Number(e.currentTarget.value))}
					class="h-5 rounded-[2px] border border-ps-border bg-ps-field px-1 font-mono text-[10px] text-ps-text"
					aria-label="Stagger step"
				>
					<option value="50">50ms</option>
					<option value="100">100ms</option>
					<option value="200">200ms</option>
					<option value="300">300ms</option>
				</select>
			</label>
			<button
				type="button"
				class="h-5 rounded-[2px] border border-ps-border bg-ps-field px-1.5 text-[10px] text-ps-text transition-colors hover:bg-ps-hover disabled:opacity-40"
				onclick={() => editor.staggerAnimations(staggerStep)}
				disabled={rows.length < 2}
				title="Delay all animated layers (or a multi-selection) in sequence"
			>
				Stagger
			</button>
			<button
				type="button"
				class="h-5 rounded-[2px] border border-ps-border bg-ps-field px-1.5 text-[10px] text-ps-text transition-colors hover:bg-ps-hover disabled:opacity-40"
				onclick={() => editor.alignAnimationStarts()}
				disabled={rows.length === 0}
				title="Start all animations (or a multi-selection) at 0ms"
			>
				Align
			</button>

			<span class="mx-0.5 h-3 w-px bg-ps-border"></span>

			<button
				type="button"
				class="flex size-6 items-center justify-center rounded-[2px] text-ps-muted transition-colors hover:bg-ps-hover hover:text-ps-text"
				onclick={() => editor.toggleTimeline()}
				title="Close timeline"
				aria-label="Close timeline"
			>
				<X class="size-3.5" />
			</button>
		</div>
	</header>

	<div class="flex min-h-0 flex-1">
		<div class="flex w-48 shrink-0 flex-col border-r border-ps-border">
			<div
				class="flex h-6 shrink-0 items-center border-b border-ps-border bg-ps-options/60 px-2 text-[9px] uppercase tracking-wide text-ps-muted"
			>
				Layers
			</div>
			<div
				bind:this={labelScrollEl}
				onscroll={() => syncScroll('labels')}
				class="min-h-0 flex-1 overflow-y-auto"
			>
				{#each entries as entry (entry.kind + entry.node.id + (entry.property ?? ''))}
					{#if entry.kind === 'layer'}
						{@const animation = entry.node.animation}
						{@const open = expanded.includes(entry.node.id)}
						{@const keyframed = animation ? hasAnimationTracks(animation) : false}
						<div
							class="flex h-7 items-center gap-1 border-b border-ps-border/60 pr-1 {editor.selectedIds.includes(
								entry.node.id
							)
								? 'bg-ps-active'
								: ''}"
						>
							<button
								type="button"
								class="flex size-5 shrink-0 items-center justify-center rounded-[2px] text-ps-muted transition-colors hover:bg-ps-hover hover:text-ps-text disabled:opacity-30"
								onclick={() => toggleExpanded(entry.node.id)}
								disabled={!keyframed}
								title={keyframed ? 'Toggle property tracks' : 'Convert the preset to keyframes first'}
								aria-label="Toggle property tracks"
								aria-expanded={open}
							>
								<ChevronRight class="size-3 transition-transform {open ? 'rotate-90' : ''}" />
							</button>
							<span style:padding-left={`${entry.depth * 8}px`}></span>
							<button
								type="button"
								class="min-w-0 flex-1 truncate text-left text-[10px]"
								onclick={() => editor.selectNode(entry.node.id)}
								ondblclick={() => openInspector(entry.node)}
								title={entry.node.name}
							>
								{entry.node.name}
							</button>
							{#if animation && !keyframed}
								<button
									type="button"
									class="flex size-5 shrink-0 items-center justify-center rounded-[2px] text-ps-muted transition-colors hover:bg-ps-hover hover:text-ps-text"
									onclick={() => convertAndExpand(entry.node)}
									title="Convert preset to keyframes"
									aria-label="Convert preset to keyframes"
								>
									<Diamond class="size-3" />
								</button>
							{:else}
								<span class="shrink-0 font-mono text-[9px] text-ps-muted">
									{animation?.duration ?? 0}ms
								</span>
							{/if}
						</div>
					{:else}
						{@const option = animationProperty(entry.property ?? 'opacity')}
						<div
							class="flex h-[22px] items-center gap-1 border-b border-ps-border/40 pl-7 pr-1 text-[10px] text-ps-muted"
						>
							<span style:padding-left={`${entry.depth * 8}px`}></span>
							<span class="truncate">{option.label}</span>
							<span class="ml-auto shrink-0 font-mono text-[9px]">
								{propertyLabel(entry.node, entry.property ?? 'opacity')}
							</span>
							<button
								type="button"
								class="flex size-4 shrink-0 items-center justify-center rounded-[2px] text-ps-muted transition-colors hover:bg-ps-hover hover:text-ps-text"
								onclick={() =>
									addKeyframeAtPlayhead(
										entry.node,
										entry.property ?? 'opacity'
									)}
								title="Add keyframe at playhead"
								aria-label={`Add ${animationProperty(entry.property ?? 'opacity').label} keyframe at playhead`}
							>
								<Plus class="size-3" />
							</button>
						</div>
					{/if}
				{/each}
			</div>
		</div>

		<div bind:this={laneEl} class="relative flex min-w-0 flex-1 flex-col">
			<button
				type="button"
				role="slider"
				class="relative block h-6 w-full shrink-0 cursor-ew-resize border-b border-ps-border bg-ps-options/60"
				onpointerdown={startScrub}
				onkeydown={handleScrubKey}
				aria-label="Animation playhead"
				aria-valuemin={0}
				aria-valuemax={duration}
				aria-valuenow={Math.round(playhead)}
				title="Drag to scrub, arrow keys to step"
			>
				{#each ticks as tick (tick)}
					<span
						class="pointer-events-none absolute top-0 h-full border-l border-ps-border/50"
						style:left={`${(tick / duration) * 100}%`}
					>
						<span
							class="absolute top-0.5 font-mono text-[8px] text-ps-muted {tick === duration
								? 'right-1'
								: 'left-1'}"
						>
							{formatTick(tick)}
						</span>
					</span>
				{/each}
			</button>

			<div
				bind:this={laneScrollEl}
				onscroll={() => syncScroll('lanes')}
				class="min-h-0 flex-1 overflow-y-auto"
			>
				{#each entries as entry (entry.kind + entry.node.id + (entry.property ?? ''))}
					{#if entry.kind === 'layer'}
						{@const animation = entry.node.animation}
						<div
							class="relative h-7 border-b border-ps-border/60 {editor.selectedIds.includes(
								entry.node.id
							)
								? 'bg-ps-hover'
								: ''}"
						>
							{#if animation}
								<div
									class="absolute top-1.5 h-4 overflow-hidden rounded-[2px] border border-ps-border bg-ps-field shadow-sm"
									style:left={`${(animation.delay / duration) * 100}%`}
									style:width={`max(8px, ${(animation.duration / duration) * 100}%)`}
									title={`${entry.node.name} · ${animation.preset} · ${animation.duration}ms`}
								>
									<button
										type="button"
										class="absolute inset-y-0 left-0 right-1.5 flex items-center overflow-hidden px-1 text-left"
										onpointerdown={(e) => startClipDrag(e, entry.node, 'clip')}
										ondblclick={() => toggleExpanded(entry.node.id)}
										aria-label={`Move ${entry.node.name} animation clip`}
									>
										<span class="truncate text-[9px] uppercase tracking-wide text-ps-muted">
											{hasAnimationTracks(animation) ? 'keys' : animation.preset}
										</span>
									</button>
									<button
										type="button"
										class="absolute inset-y-0 right-0 w-1.5 cursor-ew-resize bg-ps-border/70 transition-colors hover:bg-ps-muted"
										onpointerdown={(e) => startClipDrag(e, entry.node, 'resize')}
										aria-label={`Resize ${entry.node.name} animation clip`}
									></button>
								</div>
							{/if}
						</div>
					{:else}
						{@const property = entry.property ?? 'opacity'}
						{@const animation = entry.node.animation}
						{@const track = animation?.tracks?.[property]}
						<div class="relative h-[22px] border-b border-ps-border/40">
							<button
								type="button"
								class="absolute inset-0 h-full w-full cursor-crosshair"
								ondblclick={(e) => addKeyframeAt(e, entry.node, property)}
								title={`Double-click to add a ${animationProperty(property).label} keyframe`}
								aria-label={`Add ${animationProperty(property).label} keyframe`}
							></button>
							{#if track}
								{#each track as keyframe (keyframe.id)}
									{@const selected =
										selectedKeyframe?.nodeId === entry.node.id &&
										selectedKeyframe.property === property &&
										selectedKeyframe.id === keyframe.id}
									<button
										type="button"
										class="absolute top-1/2 z-10 flex size-4 -translate-x-1/2 -translate-y-1/2 cursor-ew-resize items-center justify-center"
										style:left={`${((animation?.delay ?? 0) + keyframe.time) / duration * 100}%`}
										onpointerdown={(e) =>
											startKeyframeDrag(
												e,
												entry.node,
												property,
												keyframe.id,
												keyframe.time
											)}
										title={`${animationProperty(property).label} · ${keyframe.time}ms · ${animationPropertyDisplay(property, keyframe.value)}${animationProperty(property).unit}`}
										aria-label={`${animationProperty(property).label} keyframe at ${keyframe.time}ms`}
									>
										<span
											class="block size-2 rotate-45 border border-ps-text {selected
												? 'bg-ps-text'
												: 'bg-ps-panel'}"
										></span>
									</button>
								{/each}
							{/if}
						</div>
					{/if}
				{/each}

				{#if rows.length === 0}
					<div
						class="flex h-full flex-col items-center justify-center gap-2 px-4 text-center"
					>
						<span class="text-[11px] text-ps-muted">
							No animated layers yet. Select a layer and enable Animation in Properties.
						</span>
						<button
							type="button"
							class="h-6 rounded-[2px] border border-ps-border bg-ps-field px-2 text-[10px] text-ps-text transition-colors hover:bg-ps-hover disabled:opacity-40"
							onclick={animateSelection}
							disabled={!editor.selectedNode}
						>
							Animate selected layer
						</button>
					</div>
				{/if}
			</div>

			<div
				class="pointer-events-none absolute bottom-0 top-0 z-20 w-px bg-ps-text"
				style:left={`${playheadPercent}%`}
			>
				<span
					class="absolute -top-0.5 left-1/2 size-2 -translate-x-1/2 rotate-45 bg-ps-text"
				></span>
			</div>
		</div>
	</div>

	<footer
		class="flex h-7 shrink-0 items-center gap-2 overflow-x-auto border-t border-ps-border px-2 text-[10px] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
	>
		{#if selectedData}
			<span class="font-medium text-ps-text">{selectedData.option.label}</span>
			<label class="flex items-center gap-1 text-ps-muted">
				Time
				<input
					type="number"
					min="0"
					max={duration}
					step="5"
					value={selectedData.keyframe.time}
					onchange={(e) =>
						editor.updateKeyframe(
							selectedData.node.id,
							selectedData.property,
							selectedData.keyframe.id,
							{ time: Number(e.currentTarget.value) }
						)}
					class="h-5 w-16 rounded-[2px] border border-ps-border bg-ps-field px-1 font-mono text-[10px] text-ps-text"
					aria-label="Keyframe time"
				/>
				<span>ms</span>
			</label>
			<label class="flex items-center gap-1 text-ps-muted">
				Value
				<input
					type="number"
					min={valueMin(selectedData.property)}
					max={valueMax(selectedData.property)}
					step="1"
					value={displayValue(
						selectedData.property,
						selectedData.keyframe.value
					)}
					onchange={(e) =>
						editor.updateKeyframe(
							selectedData.node.id,
							selectedData.property,
							selectedData.keyframe.id,
							{
								value: animationPropertyFromDisplay(
									selectedData.property,
									Number(e.currentTarget.value)
								),
							}
						)}
					class="h-5 w-16 rounded-[2px] border border-ps-border bg-ps-field px-1 font-mono text-[10px] text-ps-text"
					aria-label="Keyframe value"
				/>
				<span>{selectedData.option.unit}</span>
			</label>
			<label class="flex items-center gap-1 text-ps-muted">
				Easing
				<select
					value={selectedData.keyframe.easing}
					onchange={(e) =>
						editor.updateKeyframe(
							selectedData.node.id,
							selectedData.property,
							selectedData.keyframe.id,
							{ easing: e.currentTarget.value as typeof selectedData.keyframe.easing }
						)}
					class="h-5 rounded-[2px] border border-ps-border bg-ps-field px-1 text-[10px] text-ps-text"
					aria-label="Keyframe easing"
				>
					{#each ANIMATION_EASINGS as option (option.value)}
						<option value={option.value}>{option.label}</option>
					{/each}
				</select>
			</label>
			<button
				type="button"
				class="flex h-5 items-center gap-1 rounded-[2px] border border-ps-border bg-ps-field px-1.5 text-[10px] text-ps-text transition-colors hover:bg-ps-hover disabled:opacity-40"
				onclick={() => {
					editor.removeKeyframe(
						selectedData.node.id,
						selectedData.property,
						selectedData.keyframe.id
					);
					selectedKeyframe = null;
				}}
				disabled={selectedData.track.length <= 1}
				title={selectedData.track.length <= 1 ? 'A track needs at least one keyframe' : 'Delete keyframe'}
			>
				<Trash2 class="size-3" />
				Delete
			</button>
			<span class="ml-auto shrink-0 font-mono text-[9px] text-ps-muted">
				{selectedData.track.findIndex((item) => item.id === selectedData.keyframe.id) + 1}
				/ {selectedData.track.length}
			</span>
		{:else}
			<span class="text-ps-muted">
				Double-click a property lane or use + to add a keyframe · drag diamonds to retime ·
				select one to tune value and easing
			</span>
			<span class="ml-auto shrink-0 font-mono text-[9px] text-ps-muted">
				{expanded.length > 0 ? '5 tracks per layer' : 'Expand a layer to edit tracks'}
			</span>
		{/if}
	</footer>
</section>

<svelte:window
	onpointermove={handlePointerMove}
	onpointerup={handlePointerUp}
	onpointercancel={handlePointerUp}
	onblur={handlePointerUp}
/>
