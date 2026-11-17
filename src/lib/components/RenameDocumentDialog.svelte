<script lang="ts">
	import * as Dialog from '$lib/components/ui/dialog';
	import { Input } from '$lib/components/ui/input';
	import Button from '$lib/components/ui/button/button.svelte';

	interface Props {
		open: boolean;
		name: string;
		onRename: (name: string) => void;
	}

	let { open = $bindable(false), name, onRename }: Props = $props();

	let value = $state('');
	let error = $state('');

	$effect(() => {
		if (open) {
			value = name;
			error = '';
		}
	});

	function submit() {
		const next = value.trim();
		if (!next) {
			error = 'Enter a document name.';
			return;
		}
		if (next.length > 80) {
			error = 'Use 80 characters or fewer.';
			return;
		}
		onRename(next);
		open = false;
	}
</script>

<Dialog.Root bind:open>
	<Dialog.Content class="sm:max-w-md">
		<Dialog.Header class="gap-1">
			<Dialog.Title>Rename document</Dialog.Title>
			<Dialog.Description class="text-xs">
				This name appears in the tab, window title and exported file name.
			</Dialog.Description>
		</Dialog.Header>

		<form class="space-y-2" onsubmit={(event) => { event.preventDefault(); submit(); }}>
			<label class="text-xs font-medium" for="document-name">Document name</label>
			<Input id="document-name" bind:value maxlength={80} autofocus />
			{#if error}
				<p class="text-xs text-destructive">{error}</p>
			{/if}
			<Dialog.Footer class="gap-2">
				<Button variant="outline" type="button" onclick={() => (open = false)}>Cancel</Button>
				<Button type="submit">Rename</Button>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
