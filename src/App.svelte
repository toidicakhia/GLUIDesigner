<script lang="ts">
  import Topbar from '$lib/components/Topbar.svelte';
  import LeftSidebar from '$lib/components/LeftSidebar.svelte';
  import CanvasArea from '$lib/components/CanvasArea.svelte';
  import RightSidebar from '$lib/components/RightSidebar.svelte';
  import ExportModal from '$lib/components/ExportModal.svelte';

  let isExportOpen = $state(false);
</script>

<div class="h-screen w-screen flex flex-col bg-background text-foreground overflow-hidden font-sans">
  <!-- Top Navigation Bar -->
  <Topbar onExportClick={() => (isExportOpen = true)} />

  <!-- Workspace Body -->
  <main class="flex-1 flex overflow-hidden relative">
    <!-- Left Panel: Elements Palette, Layers, Presets -->
    <LeftSidebar />

    <!-- Center Canvas: Interactive Viewport -->
    <CanvasArea />

    <!-- Right Panel: Inspector Properties & Live Code Generator -->
    <RightSidebar />
  </main>

  <!-- Export Code Dialog Modal -->
  <ExportModal open={isExportOpen} onClose={() => (isExportOpen = false)} />
</div>
