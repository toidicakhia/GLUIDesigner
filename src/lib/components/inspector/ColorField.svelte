<script lang="ts">
	import { onMount } from 'svelte';
	import { Pipette } from '@lucide/svelte';
	import { editor } from '$lib/stores/editor.svelte';
	import Input from '$lib/components/ui/input/input.svelte';

	interface Props {
		value: string;
		onchange: (value: string) => void;
		ariaLabel?: string;
	}

	let { value, onchange, ariaLabel = 'Color' }: Props = $props();

	const fieldId = `color-${Math.random().toString(36).slice(2, 10)}`;
	let armed = $state(false);

	onMount(() => {
		const handler = (event: Event) => {
			const detail = (event as CustomEvent<{ targetId: string | null; color: string }>).detail;
			if (detail?.targetId !== fieldId) return;
			armed = false;
			onchange(value.length === 9 ? `${detail.color}${value.slice(7)}` : detail.color);
		};
		window.addEventListener('gl-ui:color-picked', handler);
		return () => window.removeEventListener('gl-ui:color-picked', handler);
	});

	$effect(() => {
		armed = editor.eyedropperRequest === fieldId;
	});

	const HEX_RE = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

	// svelte-ignore state_referenced_locally
	let text = $state(value);
	let invalid = $state(false);

	$effect(() => {
		text = value;
		invalid = false;
	});

	const pickerValue = $derived.by(() => {
		if (!value || value === 'transparent') return '#000000';
		let clean = value.replace('#', '');
		if (clean.length === 3) {
			clean = clean
				.split('')
				.map((char) => char + char)
				.join('');
		}
		return `#${clean.slice(0, 6)}`;
	});

	function isValidColor(candidate: string): boolean {
		return candidate === 'transparent' || HEX_RE.test(candidate);
	}

	function handleText(e: Event) {
		text = (e.currentTarget as HTMLInputElement).value;
		const candidate = text.trim();
		invalid = !isValidColor(candidate);
		if (!invalid) onchange(candidate);
	}

	function handleBlur() {
		if (!isValidColor(text.trim())) text = value;
		invalid = false;
	}

	function handlePicker(e: Event) {
		const hex = (e.currentTarget as HTMLInputElement).value;
		// Native color inputs have no alpha channel; keep the existing one.
		onchange(value.length === 9 ? `${hex}${value.slice(7)}` : hex);
	}
</script>

<div class="flex items-center gap-2">
	<input
		type="color"
		value={pickerValue}
		oninput={handlePicker}
		class="color-input"
		aria-label={`${ariaLabel} picker`}
	/>
	<button
		type="button"
		onclick={() => editor.requestEyedropper(fieldId)}
		class="grid size-8 shrink-0 place-items-center rounded-md border border-input bg-background text-muted-foreground transition-colors hover:text-foreground {armed ? 'border-ps-accent text-ps-accent' : ''}"
		aria-label={`${ariaLabel} eyedropper`}
		title="Pick color from canvas"
	>
		<Pipette class="size-3.5" />
	</button>
	<Input
		type="text"
		value={text}
		oninput={handleText}
		onblur={handleBlur}
		class="h-8 flex-1 font-mono text-xs {invalid ? 'border-destructive focus-visible:border-destructive' : ''}"
		placeholder="#RRGGBBAA"
		spellcheck="false"
		aria-label={`${ariaLabel} hex value`}
		aria-invalid={invalid}
	/>
</div>
