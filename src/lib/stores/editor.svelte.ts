import type { GuiScale, ResolutionPreset, UINode } from '../types/schema';
import { PRESET_TEMPLATES } from '../templates/presets';

const SESSION_KEY = 'gl-ui-session';
const SESSION_VERSION = 1;

interface SessionSnapshot {
  version: number;
  savedAt: number;
  nodes: UINode[];
  selectedId: string | null;
  zoom: number;
  panX: number;
  panY: number;
  guiScale: GuiScale;
  resolution: ResolutionPreset;
  showGrid: boolean;
  snapToGrid: boolean;
  gridSize: number;
}

function numberOr(value: unknown, fallback: number, min = -Infinity, max = Infinity): number {
  const n = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return Math.min(max, Math.max(min, n));
}

class EditorState {
  nodes = $state<UINode[]>([]);
  selectedId = $state<string | null>(null);

  // Canvas Viewport State
  zoom = $state<number>(1);
  panX = $state<number>(80);
  panY = $state<number>(60);
  guiScale = $state<GuiScale>(2);
  resolution = $state<ResolutionPreset>({ name: 'Full HD (1920x1080)', width: 1920, height: 1080 });
  showGrid = $state<boolean>(true);
  snapToGrid = $state<boolean>(true);
  gridSize = $state<number>(10);

  // History for Undo/Redo
  historyPast = $state<string[]>([]);
  historyFuture = $state<string[]>([]);

  // Session persistence
  lastSavedAt = $state<number | null>(null);

  // Bumped on every document mutation so autosave also reacts to nested edits.
  revision = $state(0);

  private lastHistoryAt = 0;
  private lastHistoryKey = '';

  constructor() {
    // Load default template on start
    const defaultTemplate = PRESET_TEMPLATES[0];
    if (defaultTemplate) {
      this.nodes = JSON.parse(JSON.stringify(defaultTemplate.nodes));
      this.selectedId = this.nodes[0]?.id || null;
    }
  }

  get sessionSnapshot(): SessionSnapshot {
    return {
      version: SESSION_VERSION,
      savedAt: Date.now(),
      nodes: this.nodes,
      selectedId: this.selectedId,
      zoom: this.zoom,
      panX: this.panX,
      panY: this.panY,
      guiScale: this.guiScale,
      resolution: this.resolution,
      showGrid: this.showGrid,
      snapToGrid: this.snapToGrid,
      gridSize: this.gridSize,
    };
  }

  saveSession(): boolean {
    try {
      const snapshot = this.sessionSnapshot;
      localStorage.setItem(SESSION_KEY, JSON.stringify(snapshot));
      this.lastSavedAt = snapshot.savedAt;
      return true;
    } catch (error) {
      console.error('Failed to save session', error);
      return false;
    }
  }

  restoreSession(): boolean {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      if (!raw) return false;

      const data = JSON.parse(raw) as Partial<SessionSnapshot>;
      if (
        data.version !== SESSION_VERSION ||
        !Array.isArray(data.nodes) ||
        !data.resolution ||
        typeof data.resolution.width !== 'number' ||
        typeof data.resolution.height !== 'number' ||
        typeof data.resolution.name !== 'string'
      ) {
        return false;
      }

      this.nodes = data.nodes;
      this.selectedId = typeof data.selectedId === 'string' ? data.selectedId : null;
      if (this.selectedId && !this.findNode(this.selectedId)) {
        this.selectedId = this.nodes[0]?.id ?? null;
      }

      this.zoom = numberOr(data.zoom, 1, 0.2, 4);
      this.panX = numberOr(data.panX, 80);
      this.panY = numberOr(data.panY, 60);
      this.guiScale =
        data.guiScale === 'auto' || [1, 2, 3, 4].includes(data.guiScale as number)
          ? (data.guiScale as GuiScale)
          : 2;
      this.resolution = data.resolution as ResolutionPreset;
      this.showGrid = typeof data.showGrid === 'boolean' ? data.showGrid : true;
      this.snapToGrid = typeof data.snapToGrid === 'boolean' ? data.snapToGrid : true;
      this.gridSize = numberOr(data.gridSize, 10, 1, 100);

      this.historyPast = [];
      this.historyFuture = [];
      this.lastHistoryAt = 0;
      this.lastHistoryKey = '';
      this.lastSavedAt = typeof data.savedAt === 'number' ? data.savedAt : null;
      return true;
    } catch (error) {
      console.error('Failed to restore session', error);
      return false;
    }
  }

  // Find node recursively
  findNode(id: string, list: UINode[] = this.nodes): UINode | null {
    for (const node of list) {
      if (node.id === id) return node;
      const found = this.findNode(id, node.children);
      if (found) return found;
    }
    return null;
  }

  // Find parent of node recursively
  findParent(id: string, list: UINode[] = this.nodes): { parent: UINode | null; index: number } | null {
    for (let i = 0; i < list.length; i++) {
      if (list[i].id === id) {
        return { parent: null, index: i };
      }
    }
    for (const node of list) {
      for (let i = 0; i < node.children.length; i++) {
        if (node.children[i].id === id) {
          return { parent: node, index: i };
        }
      }
      const found = this.findParent(id, node.children);
      if (found) return found;
    }
    return null;
  }

  get selectedNode(): UINode | null {
    if (!this.selectedId) return null;
    return this.findNode(this.selectedId);
  }

  private offsetSubtree(node: UINode, dx: number, dy: number) {
    node.transform.x += dx;
    node.transform.y += dy;
    for (const child of node.children) this.offsetSubtree(child, dx, dy);
  }

  // Move a node by keeping its children at the same relative offset.
  moveNode(id: string, x: number, y: number) {
    const node = this.findNode(id);
    if (!node) return;

    const dx = x - node.transform.x;
    const dy = y - node.transform.y;
    if (dx === 0 && dy === 0) return;

    this.recordHistory(false, id);
    this.offsetSubtree(node, dx, dy);
    this.revision++;
  }

  // Snapshot for Undo. Continuous edits are coalesced into one step.
  private recordHistory(force = false, key = '') {
    const now = Date.now();
    if (!force && key === this.lastHistoryKey && now - this.lastHistoryAt < 600) return;

    this.historyPast.push(JSON.stringify(this.nodes));
    if (this.historyPast.length > 50) this.historyPast.shift();
    this.historyFuture = [];
    this.lastHistoryAt = now;
    this.lastHistoryKey = key;
  }

  undo() {
    if (this.historyPast.length === 0) return;
    this.historyFuture.push(JSON.stringify(this.nodes));
    const previous = this.historyPast.pop()!;
    this.nodes = JSON.parse(previous);
    if (this.selectedId && !this.findNode(this.selectedId)) {
      this.selectedId = this.nodes[0]?.id ?? null;
    }
    this.lastHistoryAt = 0;
    this.lastHistoryKey = '';
    this.revision++;
  }

  redo() {
    if (this.historyFuture.length === 0) return;
    this.historyPast.push(JSON.stringify(this.nodes));
    const next = this.historyFuture.pop()!;
    this.nodes = JSON.parse(next);
    if (this.selectedId && !this.findNode(this.selectedId)) {
      this.selectedId = this.nodes[0]?.id ?? null;
    }
    this.lastHistoryAt = 0;
    this.lastHistoryKey = '';
    this.revision++;
  }

  selectNode(id: string | null) {
    this.selectedId = id;
  }

  updateNode(id: string, updater: (node: UINode) => void) {
    const target = this.findNode(id);
    if (!target) return;

    this.recordHistory(false, id);
    updater(target);
    this.revision++;
  }

  addNode(type: UINode['type'], parentId?: string) {
    this.recordHistory(true);
    const id = `node-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 6)}`;
    let newNode: UINode;

    const baseStyle = {
      fillType: 'solid' as const,
      fillColor: '#1e1f2b',
      radius: [6, 6, 6, 6] as [number, number, number, number],
      opacity: 1,
    };

    switch (type) {
      case 'text':
        newNode = {
          id,
          name: 'Label Text',
          type: 'text',
          visible: true,
          locked: false,
          transform: { x: 50, y: 50, width: 120, height: 18 },
          anchors: { horizontal: 'left', vertical: 'top' },
          style: { fillType: 'none', fillColor: 'transparent', radius: [0, 0, 0, 0], opacity: 1 },
          textProps: {
            content: '§fMinecraft Text',
            fontSize: 14,
            fontFamily: 'Inter',
            fontWeight: 'normal',
            textColor: '#ffffff',
            textAlign: 'left',
            hasShadow: true,
          },
          children: [],
        };
        break;

      case 'panel':
      case 'frame':
        newNode = {
          id,
          name: 'Panel Container',
          type: 'panel',
          visible: true,
          locked: false,
          transform: { x: 40, y: 40, width: 200, height: 120 },
          anchors: { horizontal: 'left', vertical: 'top' },
          style: {
            ...baseStyle,
            fillColor: '#151620fa',
            radius: [8, 8, 8, 8],
            border: { enabled: true, width: 1, color: '#2d2e40' },
            shadow: { enabled: true, color: '#00000088', blur: 16, spread: 2, offsetX: 0, offsetY: 4 },
          },
          children: [],
        };
        break;

      case 'button':
        newNode = {
          id,
          name: 'Action Button',
          type: 'button',
          visible: true,
          locked: false,
          transform: { x: 50, y: 50, width: 110, height: 32 },
          anchors: { horizontal: 'left', vertical: 'top' },
          style: {
            ...baseStyle,
            fillColor: '#7c3aed',
            radius: [6, 6, 6, 6],
            shadow: { enabled: true, color: '#7c3aed66', blur: 8, spread: 1, offsetX: 0, offsetY: 2 },
          },
          children: [
            {
              id: `${id}-label`,
              name: 'Button Text',
              type: 'text',
              visible: true,
              locked: true,
              transform: { x: 50, y: 56, width: 110, height: 20 },
              anchors: { horizontal: 'center', vertical: 'center' },
              style: { fillType: 'none', fillColor: 'transparent', radius: [0, 0, 0, 0], opacity: 1 },
              textProps: {
                content: 'Click Me',
                fontSize: 13,
                fontFamily: 'Inter',
                fontWeight: 'bold',
                textColor: '#ffffff',
                textAlign: 'center',
              },
              children: [],
            },
          ],
        };
        break;

      case 'switch':
        newNode = {
          id,
          name: 'Switch',
          type: 'switch',
          visible: true,
          locked: false,
          transform: { x: 50, y: 50, width: 44, height: 24 },
          anchors: { horizontal: 'left', vertical: 'top' },
          style: {
            fillType: 'solid',
            fillColor: '#3f3f46',
            radius: [12, 12, 12, 12],
            opacity: 1,
          },
          switchProps: {
            checked: true,
            accentColor: '#fafafa',
          },
          children: [],
        };
        break;

      case 'slider':
        newNode = {
          id,
          name: 'Slider',
          type: 'slider',
          visible: true,
          locked: false,
          transform: { x: 50, y: 50, width: 160, height: 18 },
          anchors: { horizontal: 'left', vertical: 'top' },
          style: {
            fillType: 'solid',
            fillColor: '#27272a',
            radius: [9, 9, 9, 9],
            opacity: 1,
          },
          sliderProps: {
            min: 0,
            max: 100,
            value: 65,
            step: 1,
            accentColor: '#fafafa',
          },
          children: [],
        };
        break;

      case 'progressBar':
        newNode = {
          id,
          name: 'Progress Bar',
          type: 'progressBar',
          visible: true,
          locked: false,
          transform: { x: 50, y: 50, width: 180, height: 8 },
          anchors: { horizontal: 'left', vertical: 'top' },
          style: {
            fillType: 'solid',
            fillColor: '#27272a',
            radius: [4, 4, 4, 4],
            opacity: 1,
          },
          progressBarProps: {
            value: 64,
            barColor: '#fafafa',
          },
          children: [],
        };
        break;

      case 'badge':
        newNode = {
          id,
          name: 'Badge',
          type: 'badge',
          visible: true,
          locked: false,
          transform: { x: 50, y: 50, width: 64, height: 22 },
          anchors: { horizontal: 'left', vertical: 'top' },
          style: {
            fillType: 'solid',
            fillColor: '#f4f4f5',
            radius: [11, 11, 11, 11],
            opacity: 1,
          },
          badgeProps: {
            label: 'New',
            textColor: '#18181b',
          },
          children: [],
        };
        break;

      case 'checkbox':
        newNode = {
          id,
          name: 'Checkbox',
          type: 'checkbox',
          visible: true,
          locked: false,
          transform: { x: 50, y: 50, width: 140, height: 20 },
          anchors: { horizontal: 'left', vertical: 'top' },
          style: {
            fillType: 'none',
            fillColor: 'transparent',
            radius: [0, 0, 0, 0],
            border: { enabled: true, width: 1.5, color: '#52525b' },
            opacity: 1,
          },
          checkboxProps: {
            label: 'Checkbox',
            checked: true,
            accentColor: '#fafafa',
            textColor: '#f4f4f5',
          },
          children: [],
        };
        break;

      case 'input':
        newNode = {
          id,
          name: 'Input field',
          type: 'input',
          visible: true,
          locked: false,
          transform: { x: 50, y: 50, width: 200, height: 32 },
          anchors: { horizontal: 'left', vertical: 'top' },
          style: {
            fillType: 'solid',
            fillColor: '#18181b',
            radius: [6, 6, 6, 6],
            border: { enabled: true, width: 1, color: '#3f3f46' },
            opacity: 1,
          },
          inputProps: {
            value: '',
            placeholder: 'Type something...',
            textColor: '#f4f4f5',
            placeholderColor: '#a1a1aa',
          },
          children: [],
        };
        break;

      default:
        newNode = {
          id,
          name: `Rounded Rect`,
          type: 'rect',
          visible: true,
          locked: false,
          transform: { x: 50, y: 50, width: 100, height: 60 },
          anchors: { horizontal: 'left', vertical: 'top' },
          style: { ...baseStyle, fillColor: '#2a2b3d' },
          children: [],
        };
    }

    if (parentId) {
      const parent = this.findNode(parentId);
      if (parent) {
        const offset = parent.children.length * 14;
        const maxX = Math.max(parent.transform.x + 12, parent.transform.x + parent.transform.width - newNode.transform.width - 12);
        const maxY = Math.max(parent.transform.y + 12, parent.transform.y + parent.transform.height - newNode.transform.height - 12);

        const targetX = Math.min(parent.transform.x + 20 + offset, maxX);
        const targetY = Math.min(parent.transform.y + 20 + offset, maxY);
        this.offsetSubtree(newNode, targetX - newNode.transform.x, targetY - newNode.transform.y);

        parent.children.push(newNode);
        this.selectedId = id;
        this.revision++;
        return;
      }
    }

    const cascade = (this.nodes.length % 8) * 12;
    this.offsetSubtree(newNode, cascade, cascade);

    this.nodes.push(newNode);
    this.selectedId = id;
    this.revision++;
  }

  removeNode(id: string) {
    if (!this.findNode(id)) return;
    this.recordHistory(true);

    const removeRecursive = (list: UINode[]): boolean => {
      const index = list.findIndex((n) => n.id === id);
      if (index !== -1) {
        list.splice(index, 1);
        return true;
      }
      for (const node of list) {
        if (removeRecursive(node.children)) return true;
      }
      return false;
    };
    removeRecursive(this.nodes);

    if (this.selectedId && !this.findNode(this.selectedId)) {
      this.selectedId = this.nodes[0]?.id ?? null;
    }
    this.revision++;
  }

  duplicateNode(id: string) {
    const node = this.findNode(id);
    if (!node) return;
    this.recordHistory(true);

    const copy = JSON.parse(JSON.stringify(node)) as UINode;
    const renewIds = (n: UINode) => {
      n.id = `node-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 6)}`;
      n.name = `${n.name} (Copy)`;
      n.transform.x += 15;
      n.transform.y += 15;
      n.children.forEach(renewIds);
    };
    renewIds(copy);

    const location = this.findParent(id);
    if (location?.parent) {
      location.parent.children.push(copy);
    } else {
      this.nodes.push(copy);
    }
    this.selectedId = copy.id;
    this.revision++;
  }

  loadTemplate(templateId: string) {
    const template = PRESET_TEMPLATES.find((t) => t.id === templateId);
    if (!template) return;
    this.recordHistory(true);
    this.nodes = JSON.parse(JSON.stringify(template.nodes));
    this.selectedId = this.nodes[0]?.id || null;
    this.revision++;
  }

  resetCanvas() {
    this.recordHistory(true);
    this.nodes = [];
    this.selectedId = null;
    this.revision++;
  }
}

export const editor = new EditorState();
