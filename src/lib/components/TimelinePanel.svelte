<script lang="ts">
	import { editor } from '$lib/stores/editor.svelte';
	import { createAnimation } from '$lib/utils/animation';
	import type { UINode } from '$lib/types/schema';
	import { Clock, Pause, Play, Repeat, RotateCcw, X } from '@lucide/svelte';

	interface TimelineRow {
		node: UINode;
		depth: number;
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

	let staggerStep = $state(100);
	let laneEl = $state<HTMLDivElement | null>(null);
	let labelScrollEl = $state<HTMLDivElement | null>(null);
	let laneScrollEl = $state<HTMLDivElement | null>(null);
	let scrubbing = false;
	let gestureStarted = false;
	let drag: {
		mode: 'clip' | 'resize';
		id: string;
		startX: number;
		delay: number;
		duration: number;
		msPerPx: number;
	} | null = null;

	function formatTime(ms: number): string {
		return `${(ms / 1000).toFixed(2)}s`;
	}

	function formatTick(ms: number): string {
		return ms % 1000 === 0 ? `${ms / 1000}s` : `${(ms / 1000).toFixed(2)}s`;
	}

	function syncScroll(source: 'labels' | 'lanes') {
		if (source === 'labels' && labelScrollEl && laneScrollEl) {
			if (laneScrollEl.scrollTop !== labelScrollEl.scrollTop) {
				laneScrollEl.scrollTop = labelScrollEl.scrollTop;
			}
		} else if (source === 'lanes' && labelScrollEl && laneScrollEl) {
			if (labelScrollEl.scrollTop !== laneScrollEl.scrollTop) {
				labelScrollEl.scrollTop = laneScrollEl.scrollTop;
			}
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

	function handlePointerMove(event: PointerEvent) {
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
		if (drag) editor.endAnimationGesture();
		else if (scrubbing) editor.endHistoryGesture();
		drag = null;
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
</script>

<section
	class="flex h-48 shrink-0 flex-col border-t border-ps-border bg-ps-panel text-ps-text"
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
		<div class="flex w-44 shrink-0 flex-col border-r border-ps-border">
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
				{#each rows as row (row.node.id)}
					<button
						type="button"
						class="flex h-7 w-full items-center gap-1 border-b border-ps-border/60 px-2 text-left transition-colors hover:bg-ps-hover {editor.selectedIds.includes(
							row.node.id
						)
							? 'bg-ps-active'
							: ''}"
						onclick={() => editor.selectNode(row.node.id)}
						ondblclick={() => openInspector(row.node)}
						title={row.node.name}
					>
						<span style:padding-left={`${row.depth * 10}px`}></span>
						<span class="min-w-0 flex-1 truncate text-[10px]">{row.node.name}</span>
						<span class="shrink-0 font-mono text-[9px] text-ps-muted">
							{row.node.animation?.duration ?? 0}ms
						</span>
					</button>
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
				{#each rows as row (row.node.id)}
					{@const animation = row.node.animation}
					<div
						class="relative h-7 border-b border-ps-border/60 {editor.selectedIds.includes(
							row.node.id
						)
							? 'bg-ps-hover'
							: ''}"
					>
						{#if animation}
							<div
								class="absolute top-1.5 h-4 overflow-hidden rounded-[2px] border border-ps-border bg-ps-field shadow-sm"
								style:left={`${(animation.delay / duration) * 100}%`}
								style:width={`max(8px, ${(animation.duration / duration) * 100}%)`}
								title={`${row.node.name} · ${animation.preset} · ${animation.duration}ms`}
							>
								<button
									type="button"
									class="absolute inset-y-0 left-0 right-1.5 flex items-center overflow-hidden px-1 text-left"
									onpointerdown={(e) => startClipDrag(e, row.node, 'clip')}
									ondblclick={() => openInspector(row.node)}
									aria-label={`Move ${row.node.name} animation clip`}
								>
									<span class="truncate text-[9px] uppercase tracking-wide text-ps-muted">
										{animation.preset}
									</span>
								</button>
								<button
									type="button"
									class="absolute inset-y-0 right-0 w-1.5 cursor-ew-resize bg-ps-border/70 transition-colors hover:bg-ps-muted"
									onpointerdown={(e) => startClipDrag(e, row.node, 'resize')}
									aria-label={`Resize ${row.node.name} animation clip`}
								></button>
							</div>
						{/if}
					</div>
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
</section>

<svelte:window
	onpointermove={handlePointerMove}
	onpointerup={handlePointerUp}
	onpointercancel={handlePointerUp}
	onblur={handlePointerUp}
/>
