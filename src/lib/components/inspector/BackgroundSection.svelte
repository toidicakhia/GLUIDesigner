<script lang="ts">
	import { editor } from '$lib/stores/editor.svelte';
	import type { DocumentBackground } from '$lib/types/schema';
	import { Paintbrush } from '@lucide/svelte';
	import ColorField from '$lib/components/inspector/ColorField.svelte';
	import InspectorSection from '$lib/components/inspector/InspectorSection.svelte';
	import Slider from '$lib/components/ui/slider/slider.svelte';

	const background = $derived(editor.background);

	const FILL_TYPES: DocumentBackground['fillType'][] = ['none', 'solid', 'gradient'];

	function segmentedClass(isActive: boolean): string {
		return `h-6 rounded-md px-1 text-[11px] font-medium capitalize transition-colors ${
			isActive
				? 'bg-background text-foreground shadow-xs dark:bg-input/70'
				: 'text-muted-foreground hover:text-foreground'
		}`;
	}

	function setFillType(type: DocumentBackground['fillType']) {
		editor.updateBackground((target) => {
			target.fillType = type;
			if (
				type === 'solid' &&
				(!target.fillColor ||
					target.fillColor === 'transparent' ||
					target.fillColor === '#00000000')
			) {
				target.fillColor = '#18181b';
			}
			if (type === 'gradient' && !target.gradient) {
				target.gradient = {
					type: 'linear',
					startColor:
						target.fillColor && target.fillColor !== '#00000000'
							? target.fillColor
							: '#18181b',
					endColor: '#00000000',
					angle: 90,
				};
			}
		});
	}
</script>

<InspectorSection title="Background" icon={Paintbrush}>
	<div class="space-y-1.5">
		<span class="block text-[10px] font-medium text-muted-foreground">Fill</span>
		<div class="grid grid-cols-3 gap-0.5 rounded-md bg-muted p-0.5">
			{#each FILL_TYPES as type (type)}
				<button
					onclick={() => setFillType(type)}
					aria-pressed={background.fillType === type}
					class={segmentedClass(background.fillType === type)}
				>
					{type}
				</button>
			{/each}
		</div>
	</div>

	{#if background.fillType === 'solid'}
		<ColorField
			value={background.fillColor}
			ariaLabel="Background color"
			onchange={(value) => editor.updateBackground((target) => (target.fillColor = value))}
		/>
	{:else if background.fillType === 'gradient' && background.gradient}
		<div class="space-y-3 rounded-md border border-border bg-card p-2.5">
			<label class="space-y-1">
				<span class="block text-[10px] text-muted-foreground">Start color</span>
				<ColorField
					value={background.gradient.startColor}
					ariaLabel="Background gradient start color"
					onchange={(value) =>
						editor.updateBackground((target) => {
							if (target.gradient) target.gradient.startColor = value;
						})}
				/>
			</label>

			<label class="space-y-1">
				<span class="block text-[10px] text-muted-foreground">End color</span>
				<ColorField
					value={background.gradient.endColor}
					ariaLabel="Background gradient end color"
					onchange={(value) =>
						editor.updateBackground((target) => {
							if (target.gradient) target.gradient.endColor = value;
						})}
				/>
			</label>

			<div class="space-y-1">
				<span class="block text-[10px] text-muted-foreground">Type</span>
				<div class="grid grid-cols-2 gap-0.5 rounded-md bg-muted p-0.5">
					{#each ['linear', 'radial'] as gradientType (gradientType)}
						<button
							onclick={() =>
								editor.updateBackground((target) => {
									if (target.gradient)
										target.gradient.type = gradientType as 'linear' | 'radial';
								})}
							aria-pressed={background.gradient.type === gradientType}
							class={segmentedClass(background.gradient.type === gradientType)}
						>
							{gradientType}
						</button>
					{/each}
				</div>
			</div>

			<div class="space-y-1">
				<div class="flex items-center justify-between text-[10px] text-muted-foreground">
					<span class="font-medium">Angle</span>
					<span class="font-mono tabular-nums">{background.gradient.angle ?? 90}°</span>
				</div>
				<Slider
					type="single"
					value={background.gradient.angle ?? 90}
					onValueChange={(value) =>
						editor.updateBackground((target) => {
							if (target.gradient) target.gradient.angle = value;
						})}
					max={360}
					step={1}
					aria-label="Background gradient angle"
				/>
			</div>
		</div>
	{/if}

	<p class="text-[10px] leading-relaxed text-muted-foreground/70">
		The background sits behind every layer and is included in PNG exports. Imported documents
		without one keep the transparent canvas.
	</p>
</InspectorSection>
