/** Downloads a rejected session verbatim so its data can be recovered manually. */
export function downloadFailedSession(raw: string | null): void {
	if (!raw) return;
	const blob = new Blob([raw], { type: 'application/json' });
	const url = URL.createObjectURL(blob);
	const link = document.createElement('a');
	link.href = url;
	link.download = 'gl-ui-session-failed.json';
	link.click();
	setTimeout(() => URL.revokeObjectURL(url), 1000);
}
