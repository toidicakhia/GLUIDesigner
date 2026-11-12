export interface ContextMenuItem {
	label?: string;
	shortcut?: string;
	danger?: boolean;
	disabled?: boolean;
	separator?: boolean;
	run?: () => void;
}
