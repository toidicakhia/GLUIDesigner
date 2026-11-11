<script lang="ts">
  import { onMount } from 'svelte';
  import Topbar from '$lib/components/Topbar.svelte';
  import LeftSidebar from '$lib/components/LeftSidebar.svelte';
  import CanvasArea from '$lib/components/CanvasArea.svelte';
  import RightSidebar from '$lib/components/RightSidebar.svelte';
  import ExportModal from '$lib/components/ExportModal.svelte';
  import { editor } from '$lib/stores/editor.svelte';
  import { theme } from '$lib/stores/theme.svelte';

  let isExportOpen = $state(false);
  let sessionReady = $state(false);
  let saveTimer: ReturnType<typeof setTimeout> | undefined;

  onMount(() => {
    theme.init();
    editor.restoreSession();
    sessionReady = true;

    const flushSession = () => editor.saveSession();
    window.addEventListener('beforeunload', flushSession);

    return () => {
      window.removeEventListener('beforeunload', flushSession);
      if (saveTimer) clearTimeout(saveTimer);
    };
  });

  // Debounced session autosave. The snapshot getter subscribes to editor state.
  $effect(() => {
    if (!sessionReady) return;
    void editor.revision;
    void editor.sessionSnapshot;

    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => editor.saveSession(), 700);

    return () => {
      if (saveTimer) clearTimeout(saveTimer);
    };
  });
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
