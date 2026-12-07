import { describe, it, expect, beforeEach } from 'bun:test';
import { editor } from '../src/lib/stores/editor.svelte';
import { createAnimation } from '../src/lib/utils/animation';

describe('Editor Store Animation & Keyframes', () => {
	beforeEach(() => {
		editor.nodes = [];
		editor.clearSelection();
		editor.timelineOpen = false;
		editor.timelineFocusId = null;
		editor.selectedKeyframe = null;
		editor.pauseAnimations();
		editor.seekAnimation(0);
	});

	it('computes total animation duration and looping state across layers', () => {
		const node1 = editor.addNodeSmart('panel');
		editor.findNode(node1.id)!.animation = createAnimation({ delay: 100, duration: 400, trigger: 'enter' });

		const node2 = editor.addNodeSmart('label');
		editor.findNode(node2.id)!.animation = createAnimation({ delay: 300, duration: 500, trigger: 'enter' });

		// Total duration minimum is 1000ms: max(1000, max(100+400, 300+500)) = 1000
		expect(editor.animationDuration).toBe(1000);
		expect(editor.hasLoopingAnimation).toBe(false);

		// Now add an animation with duration > 1000ms and looping
		const node3 = editor.addNodeSmart('button');
		editor.findNode(node3.id)!.animation = createAnimation({ delay: 200, duration: 1500, trigger: 'loop' });
		expect(editor.hasLoopingAnimation).toBe(true);
		expect(editor.animationDuration).toBe(1700);
	});

	it('opens timeline and focuses on specific layer', () => {
		const node = editor.addNodeSmart('panel');
		editor.openTimeline(node.id);

		expect(editor.timelineOpen).toBe(true);
		expect(editor.timelineFocusId).toBe(node.id);
	});

	it('converts preset animation to editable keyframe tracks', () => {
		const node = editor.addNodeSmart('panel');
		editor.findNode(node.id)!.animation = createAnimation({ preset: 'fade', duration: 300 });

		editor.convertToKeyframes(node.id);

		const updated = editor.findNode(node.id)!;
		expect(updated.animation?.tracks).toBeDefined();
		expect(updated.animation?.tracks?.opacity?.length).toBe(2);
		expect(updated.animation?.tracks?.opacity?.[0].value).toBe(0);
		expect(updated.animation?.tracks?.opacity?.[1].value).toBe(1);
	});

	it('adds keyframes at specified times and values', () => {
		const node = editor.addNodeSmart('panel');
		editor.findNode(node.id)!.animation = createAnimation({ preset: 'fade', duration: 300 });

		const kfId = editor.addKeyframe(node.id, 'opacity', 150, 0.5);
		expect(kfId).not.toBeNull();

		const updated = editor.findNode(node.id)!;
		const track = updated.animation?.tracks?.opacity;
		expect(track?.length).toBe(3);

		const added = track?.find((k) => k.id === kfId);
		expect(added).toBeDefined();
		expect(added?.time).toBe(150);
		expect(added?.value).toBe(0.5);

		// Verify track remains sorted chronologically
		expect(track?.map((k) => k.time)).toEqual([0, 150, 300]);
	});

	it('overwrites existing keyframe if time coincides within 1ms', () => {
		const node = editor.addNodeSmart('panel');
		editor.findNode(node.id)!.animation = createAnimation({ preset: 'fade', duration: 300 });

		// Track originally has keyframe at t=0 with value 0
		const existingId = editor.findNode(node.id)?.animation?.tracks?.opacity?.[0].id;
		const returnedId = editor.addKeyframe(node.id, 'opacity', 0, 0.8);

		const updated = editor.findNode(node.id)!;
		expect(returnedId).toBe(existingId);
		expect(updated.animation?.tracks?.opacity?.length).toBe(2);
		expect(updated.animation?.tracks?.opacity?.[0].value).toBe(0.8);
	});

	it('updates keyframe time, value, and easing', () => {
		const node = editor.addNodeSmart('panel');
		editor.findNode(node.id)!.animation = createAnimation({ preset: 'fade', duration: 300 });

		const kfId = editor.addKeyframe(node.id, 'x', 100, 20)!;
		editor.updateKeyframe(node.id, 'x', kfId, {
			time: 120,
			value: 45,
			easing: 'easeInOutQuad',
		});

		const updated = editor.findNode(node.id)!;
		const kf = updated.animation?.tracks?.x?.find((k) => k.id === kfId);
		expect(kf).toBeDefined();
		expect(kf?.time).toBe(120);
		expect(kf?.value).toBe(45);
		expect(kf?.easing).toBe('easeInOutQuad');
	});

	it('deduplicates when moving a keyframe onto an existing keyframe time', () => {
		const node = editor.addNodeSmart('panel');
		const anim = createAnimation({ duration: 300 });
		anim.tracks = {
			scale: [
				{ id: 'k1', time: 0, value: 1, easing: 'linear' },
				{ id: 'k2', time: 150, value: 1.5, easing: 'linear' },
				{ id: 'k3', time: 300, value: 2, easing: 'linear' },
			],
		};
		editor.findNode(node.id)!.animation = anim;

		// Move k2 to time 300 (same as k3)
		editor.updateKeyframe(node.id, 'scale', 'k2', { time: 300 });

		const updated = editor.findNode(node.id)!;
		const track = updated.animation?.tracks?.scale!;
		expect(track.length).toBe(2);
		expect(track.map((k) => k.time)).toEqual([0, 300]);
	});

	it('removes keyframe but prevents deleting below 1 keyframe', () => {
		const node = editor.addNodeSmart('panel');
		const anim = createAnimation({ duration: 300 });
		anim.tracks = {
			rotation: [
				{ id: 'r1', time: 0, value: 0, easing: 'linear' },
				{ id: 'r2', time: 300, value: 360, easing: 'linear' },
			],
		};
		editor.findNode(node.id)!.animation = anim;

		// Remove r2
		editor.removeKeyframe(node.id, 'rotation', 'r2');
		let updated = editor.findNode(node.id)!;
		expect(updated.animation?.tracks?.rotation?.length).toBe(1);

		// Attempting to remove r1 should be prevented (track has only 1 keyframe left)
		editor.removeKeyframe(node.id, 'rotation', 'r1');
		updated = editor.findNode(node.id)!;
		expect(updated.animation?.tracks?.rotation?.length).toBe(1);
	});

	it('duplicates a keyframe with offset and clamps to duration', () => {
		const node = editor.addNodeSmart('panel');
		const anim = createAnimation({ duration: 300 });
		anim.tracks = {
			opacity: [
				{ id: 'o1', time: 50, value: 0.6, easing: 'linear' },
				{ id: 'o2', time: 300, value: 1, easing: 'linear' },
			],
		};
		editor.findNode(node.id)!.animation = anim;

		// Duplicate o1 with +100ms offset -> should create keyframe at 150 with value 0.6
		const dupId = editor.duplicateKeyframe(node.id, 'opacity', 'o1', 100);
		expect(dupId).not.toBeNull();

		let updated = editor.findNode(node.id)!;
		const dup = updated.animation?.tracks?.opacity?.find((k) => k.id === dupId);
		expect(dup?.time).toBe(150);
		expect(dup?.value).toBe(0.6);

		// Duplicate o2 at end of timeline (300) -> should offset backwards to 200
		const dupEndId = editor.duplicateKeyframe(node.id, 'opacity', 'o2', 100);
		expect(dupEndId).not.toBeNull();
		updated = editor.findNode(node.id)!;
		const dupEnd = updated.animation?.tracks?.opacity?.find((k) => k.id === dupEndId);
		expect(dupEnd?.time).toBe(200);
		expect(dupEnd?.value).toBe(1);
	});

	it('staggers animation delays across layers', () => {
		const node1 = editor.addNodeSmart('panel');
		editor.findNode(node1.id)!.animation = createAnimation({ delay: 0, duration: 200 });

		const node2 = editor.addNodeSmart('label');
		editor.findNode(node2.id)!.animation = createAnimation({ delay: 0, duration: 200 });

		const node3 = editor.addNodeSmart('button');
		editor.findNode(node3.id)!.animation = createAnimation({ delay: 0, duration: 200 });

		editor.staggerAnimations(150);

		expect(editor.findNode(node1.id)?.animation?.delay).toBe(0);
		expect(editor.findNode(node2.id)?.animation?.delay).toBe(150);
		expect(editor.findNode(node3.id)?.animation?.delay).toBe(300);
	});

	it('aligns animation start delays to zero', () => {
		const node1 = editor.addNodeSmart('panel');
		editor.findNode(node1.id)!.animation = createAnimation({ delay: 100, duration: 200 });

		const node2 = editor.addNodeSmart('label');
		editor.findNode(node2.id)!.animation = createAnimation({ delay: 250, duration: 200 });

		editor.alignAnimationStarts();

		expect(editor.findNode(node1.id)?.animation?.delay).toBe(0);
		expect(editor.findNode(node2.id)?.animation?.delay).toBe(0);
	});

	it('sets animation timing and clamps keyframe times', () => {
		const node = editor.addNodeSmart('panel');
		const anim = createAnimation({ delay: 0, duration: 400 });
		anim.tracks = {
			x: [
				{ id: '1', time: 0, value: 0, easing: 'linear' },
				{ id: '2', time: 350, value: 100, easing: 'linear' },
			],
		};
		editor.findNode(node.id)!.animation = anim;

		editor.setAnimationTiming(node.id, 50, 200);

		const updated = editor.findNode(node.id)!;
		expect(updated.animation?.delay).toBe(50);
		expect(updated.animation?.duration).toBe(200);

		// The keyframe at 350 should be clamped to 200
		const lastKf = updated.animation?.tracks?.x?.[1];
		expect(lastKf?.time).toBe(200);
	});

	it('fires click triggers on their own clock and resets them', () => {
		const button = editor.addNodeSmart('button');
		const card = editor.addNodeSmart('panel');
		editor.findNode(card.id)!.animation = createAnimation({
			preset: 'scale',
			trigger: 'click',
			triggerTargetId: button.id,
			duration: 600,
		});

		// Click animations do not extend the shared timeline.
		expect(editor.animationDuration).toBe(1000);
		expect(editor.clickTriggersBySource.get(button.id)).toEqual([card.id]);
		expect(editor.hasClickTrigger(button.id)).toBe(true);
		expect(editor.hasClickTrigger(card.id)).toBe(false);

		editor.seekAnimation(300);
		expect(editor.fireClickTriggers([button.id])).toBe(true);
		expect(editor.clickTriggerStarts[card.id]).toBe(300);

		// Firing again restarts the animation at the new playhead.
		editor.seekAnimation(900);
		editor.fireClickTriggers([button.id]);
		expect(editor.clickTriggerStarts[card.id]).toBe(900);

		editor.resetClickTriggers();
		expect(editor.clickTriggerStarts).toEqual({});
	});

	it('falls back to self when the click trigger source is deleted', () => {
		const button = editor.addNodeSmart('button');
		const card = editor.addNodeSmart('panel');
		editor.findNode(card.id)!.animation = createAnimation({
			trigger: 'click',
			triggerTargetId: button.id,
		});

		editor.removeNode(button.id);
		expect(editor.findNode(card.id)?.animation?.triggerTargetId).toBeUndefined();
		expect(editor.clickTriggersBySource.get(card.id)).toEqual([card.id]);
	});

	it('controls playback: play, pause, toggle, seek', () => {
		const node = editor.addNodeSmart('panel');
		editor.findNode(node.id)!.animation = createAnimation({ duration: 500 });

		expect(editor.animationPreview).toBe(false);
		editor.playAnimations();
		expect(editor.animationPreview).toBe(true);

		editor.pauseAnimations();
		expect(editor.animationPreview).toBe(false);

		editor.toggleAnimations();
		expect(editor.animationPreview).toBe(true);

		editor.seekAnimation(250);
		expect(editor.playhead).toBe(250);

		editor.seekAnimation(9999);
		// Clamped to animationDuration (1000 minimum)
		expect(editor.playhead).toBe(1000);
	});

	it('duplicateKeyframe preserves custom easing and does not overwrite existing keyframes', () => {
		const node = editor.addNodeSmart('panel');
		const anim = createAnimation({ duration: 400 });
		anim.tracks = {
			scale: [
				{ id: 'k1', time: 0, value: 1, easing: 'linear' },
				{ id: 'k2', time: 100, value: 1.5, easing: 'easeOutElastic' },
				{ id: 'k3', time: 200, value: 2, easing: 'linear' },
			],
		};
		editor.findNode(node.id)!.animation = anim;

		// Duplicating k2 should preserve its easeOutElastic easing
		const dupId = editor.duplicateKeyframe(node.id, 'scale', 'k2', 50);
		expect(dupId).not.toBeNull();
		const updated = editor.findNode(node.id)!;
		const dup = updated.animation?.tracks?.scale?.find((k) => k.id === dupId);
		expect(dup?.easing).toBe('easeOutElastic');
		expect(dup?.time).toBe(150);
	});

	it('sanitizes selectedKeyframe when keyframe or parent node is deleted or canvas reset', () => {
		const node = editor.addNodeSmart('panel');
		const anim = createAnimation({ duration: 300 });
		anim.tracks = {
			opacity: [
				{ id: 'k1', time: 0, value: 0, easing: 'linear' },
				{ id: 'k2', time: 300, value: 1, easing: 'linear' },
			],
		};
		editor.findNode(node.id)!.animation = anim;
		editor.selectedKeyframe = { nodeId: node.id, property: 'opacity', id: 'k2' };

		// Removing the keyframe should clear selectedKeyframe
		editor.removeKeyframe(node.id, 'opacity', 'k2');
		expect(editor.selectedKeyframe).toBeNull();

		// Re-assign selectedKeyframe to k1 and remove the node
		editor.selectedKeyframe = { nodeId: node.id, property: 'opacity', id: 'k1' };
		editor.removeNode(node.id);
		expect(editor.selectedKeyframe).toBeNull();
	});

	it('guards addKeyframe and updateKeyframe against NaN times', () => {
		const node = editor.addNodeSmart('panel');
		editor.findNode(node.id)!.animation = createAnimation({ duration: 300 });

		const kfId = editor.addKeyframe(node.id, 'rotation', NaN, 45);
		expect(kfId).not.toBeNull();
		const kf = editor.findNode(node.id)?.animation?.tracks?.rotation?.find((k) => k.id === kfId);
		expect(Number.isFinite(kf?.time)).toBe(true);
		expect(kf?.time).toBe(0);

		editor.updateKeyframe(node.id, 'rotation', kfId!, { time: NaN });
		expect(Number.isFinite(kf?.time)).toBe(true);
	});
});
