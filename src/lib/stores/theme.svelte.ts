export type Theme = 'dark' | 'light';

const STORAGE_KEY = 'gl-ui-theme';

class ThemeState {
  current = $state<Theme>('dark');

  init() {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === 'dark' || stored === 'light') {
      this.current = stored;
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
    localStorage.setItem(STORAGE_KEY, this.current);
  }
}

export const theme = new ThemeState();
