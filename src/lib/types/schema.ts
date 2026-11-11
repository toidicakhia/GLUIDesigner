export type NodeType =
  | 'frame'
  | 'panel'
  | 'rect'
  | 'text'
  | 'button'
  | 'slider'
  | 'switch'
  | 'badge'
  | 'progressBar'
  | 'checkbox'
  | 'input';

export type AnchorHorizontal = 'left' | 'center' | 'right' | 'stretch';
export type AnchorVertical = 'top' | 'center' | 'bottom' | 'stretch';

export interface Transform {
  x: number;
  y: number;
  width: number;
  height: number;
  rotation?: number;
}

export interface Anchors {
  horizontal: AnchorHorizontal;
  vertical: AnchorVertical;
}

export interface NodeStyle {
  fillType: 'solid' | 'gradient' | 'none';
  fillColor: string; // Hex with alpha (e.g., #18181bee or rgba)
  gradient?: {
    type: 'linear' | 'radial';
    startColor: string;
    endColor: string;
    angle?: number; // degrees
  };
  radius: [number, number, number, number]; // [Top-Left, Top-Right, Bottom-Right, Bottom-Left]
  border?: {
    enabled: boolean;
    width: number;
    color: string;
  };
  shadow?: {
    enabled: boolean;
    color: string;
    blur: number;
    spread: number;
    offsetX: number;
    offsetY: number;
  };
  opacity: number;
}

export interface TextProps {
  content: string;
  fontSize: number;
  fontFamily: 'Inter' | 'Minecraftia' | 'JetBrains Mono';
  fontWeight: 'normal' | 'bold';
  textColor: string;
  textAlign: 'left' | 'center' | 'right';
  hasShadow?: boolean;
}

export interface ButtonProps {
  label: string;
  variant: 'default' | 'outline' | 'subtle';
  icon?: string;
}

export interface SliderProps {
  min: number;
  max: number;
  value: number;
  step?: number;
  accentColor: string;
}

export interface SwitchProps {
  checked: boolean;
  accentColor: string;
}

export interface ProgressBarProps {
  value: number; // 0 to 100
  barColor: string;
  backgroundColor: string;
}

export interface BadgeProps {
  label: string;
  textColor: string;
}

export interface CheckboxProps {
  label: string;
  checked: boolean;
  accentColor: string;
  textColor: string;
}

export interface InputProps {
  value: string;
  placeholder: string;
  textColor: string;
  placeholderColor: string;
}

export interface UINode {
  id: string;
  name: string;
  type: NodeType;
  visible: boolean;
  locked: boolean;
  transform: Transform;
  anchors: Anchors;
  style: NodeStyle;
  textProps?: TextProps;
  buttonProps?: ButtonProps;
  sliderProps?: SliderProps;
  switchProps?: SwitchProps;
  progressBarProps?: ProgressBarProps;
  badgeProps?: BadgeProps;
  checkboxProps?: CheckboxProps;
  inputProps?: InputProps;
  children: UINode[];
}

export type GuiScale = 1 | 2 | 3 | 4 | 'auto';

export interface ResolutionPreset {
  name: string;
  width: number;
  height: number;
}

export const RESOLUTION_PRESETS: ResolutionPreset[] = [
  { name: 'Full HD (1920x1080)', width: 1920, height: 1080 },
  { name: 'HD Ready (1280x720)', width: 1280, height: 720 },
  { name: 'Default 1.8.9 (854x480)', width: 854, height: 480 },
  { name: 'HUD Compact (640x360)', width: 640, height: 360 },
];

export const MC_COLOR_CODES: { code: string; name: string; hex: string }[] = [
  { code: '§0', name: 'Black', hex: '#000000' },
  { code: '§1', name: 'Dark Blue', hex: '#0000AA' },
  { code: '§2', name: 'Dark Green', hex: '#00AA00' },
  { code: '§3', name: 'Dark Aqua', hex: '#00AAAA' },
  { code: '§4', name: 'Dark Red', hex: '#AA0000' },
  { code: '§5', name: 'Dark Purple', hex: '#AA00AA' },
  { code: '§6', name: 'Gold', hex: '#FFAA00' },
  { code: '§7', name: 'Gray', hex: '#AAAAAA' },
  { code: '§8', name: 'Dark Gray', hex: '#555555' },
  { code: '§9', name: 'Blue', hex: '#5555FF' },
  { code: '§a', name: 'Green', hex: '#55FF55' },
  { code: '§b', name: 'Aqua', hex: '#55FFFF' },
  { code: '§c', name: 'Red', hex: '#FF5555' },
  { code: '§d', name: 'Light Purple', hex: '#FF55FF' },
  { code: '§e', name: 'Yellow', hex: '#FFFF55' },
  { code: '§f', name: 'White', hex: '#FFFFFF' },
];
