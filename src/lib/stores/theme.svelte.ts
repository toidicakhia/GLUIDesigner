export type Theme = 'dark' | 'light';

const STORAGE_KEY = 'gl-ui-theme';

class ThemeState {
	current = $state<Theme>('dark');

	init() {
		try {
			const stored = localStorage.getItem(STORAGE_KEY);
			if (stored === 'dark' || stored === 'light') this.current = stored;
		} catch {
			// Storage can be unavailable (private mode, blocked cookies).
		}
		this.apply();
	}

	toggle() {
		this.current = this.current === 'dark' ? 'light' : 'dark';
		this.apply();
	}

	apply() {
		document.documentElement.classList.toggle('dark', this.current === 'dark');
		document.documentElement.style.colorScheme = this.current;
		try {
			localStorage.setItem(STORAGE_KEY, this.current);
		} catch {
			// The theme still applies for this session.
		}
	}
}

export const theme = new ThemeState();
