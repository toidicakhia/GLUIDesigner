<script lang="ts">
  import { onMount } from 'svelte';
  import Topbar from '$lib/components/Topbar.svelte';
  import LeftSidebar from '$lib/components/LeftSidebar.svelte';
  import CanvasArea from '$lib/components/CanvasArea.svelte';
  import RightSidebar from '$lib/components/RightSidebar.svelte';
  import ExportModal from '$lib/components/ExportModal.svelte';
  import { theme } from '$lib/stores/theme.svelte';

  let isExportOpen = $state(false);

  onMount(() => theme.init());
</script>

<div class="flex h-screen w-screen flex-col overflow-hidden bg-background font-sans text-foreground">
  <Topbar onExportClick={() => (isExportOpen = true)} />

  <main class="relative flex flex-1 overflow-hidden">
    <LeftSidebar />
    <CanvasArea />
    <RightSidebar />
  </main>

  <ExportModal open={isExportOpen} onClose={() => (isExportOpen = false)} />
</div>
