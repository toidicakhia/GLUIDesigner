import {
	DOCUMENT_VERSION,
	scaledResolution,
	type EditorTool,
	type GLUIDocument,
	type GuiScale,
	type NodeType,
	type ResolutionPreset,
	type ScaledResolution,
	type UINode,
} from '../types/schema';
import { PRESET_TEMPLATES } from '../templates/presets';
import { clearImageCache } from '../canvas/imageCache';
import { createNode } from '../utils/nodeFactory';
import {
	collectNodeIds,
	normalizeDocument,
	normalizeNodes,
	normalizeSingleNode,
	regenerateNodeIds,
} from '../utils/nodes';

const SESSION_KEY = 'gl-ui-session';
const SESSION_BACKUP_KEY = `${SESSION_KEY}-backup`;
const FAILED_SESSION_KEY = `${SESSION_KEY}-failed`;
/** Snapshot strings can contain embedded images; bound total undo memory. */
const MAX_HISTORY_CHARS = 16_000_000;

interface SessionSnapshot {
	version: number;
	savedAt: number;
	name: string;
	nodes: UINode[];
	selectedId: string | null;
	zoom: number;
	panX: number;
	panY: number;
	guiScale: GuiScale;
	resolution: ResolutionPreset;
	showGrid: boolean;
	snapToGrid: boolean;
	smartGuides: boolean;
	showRulers: boolean;
	gridSize: number;
}

type AlignHorizontal = 'left' | 'center' | 'right';
type AlignVertical = 'top' | 'middle' | 'bottom';

function numberOr(value: unknown, fallback: number, min = -Infinity, max = Infinity): number {
	const numeric = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
	return Math.min(max, Math.max(min, numeric));
}

class EditorState {
	nodes = $state<UINode[]>([]);
	selectedId = $state<string | null>(null);
	documentName = $state('Untitled UI');

	// Canvas viewport
	zoom = $state<number>(1);
	panX = $state(80);
	panY = $state(60);
	guiScale = $state<GuiScale>(2);
	resolution = $state<ResolutionPreset>({
		name: 'Full HD (1920x1080)',
		width: 1920,
		height: 1080,
	});
	showGrid = $state(true);
	snapToGrid = $state(true);
	smartGuides = $state(true);
	showRulers = $state(false);
	gridSize = $state(10);
	previewMode = $state(false);

	// Active design tool
	activeTool = $state<EditorTool>('select');

	// History for undo/redo
	historyPast = $state<string[]>([]);
	historyFuture = $state<string[]>([]);

	// Session persistence
	lastSavedAt = $state<number | null>(null);
	unsavedChanges = $state(false);
	sessionWarning = $state<string | null>(null);
	saveError = $state<string | null>(null);
	backupAvailable = $state(false);
	failedSessionAvailable = $state(false);

	// Bumped on every document mutation so autosave also reacts to nested edits.
	revision = $state(0);

	private clipboard = '';
	private lastHistoryAt = 0;
	private lastHistoryKey = '';

	constructor() {
		this.detectBackup();
		this.detectFailedSession();
		const defaultTemplate = PRESET_TEMPLATES[0];
		if (defaultTemplate) {
			this.nodes = normalizeNodes(JSON.parse(JSON.stringify(defaultTemplate.nodes)));
			this.documentName = defaultTemplate.name;
			this.selectedId = this.nodes[0]?.id ?? null;
		}
	}

	get scaledResolution(): ScaledResolution {
		return scaledResolution(this.resolution, this.guiScale);
	}

	get sessionSnapshot(): SessionSnapshot {
		return {
			version: DOCUMENT_VERSION,
			savedAt: Date.now(),
			name: this.documentName,
			nodes: this.nodes,
			selectedId: this.selectedId,
			zoom: this.zoom,
			panX: this.panX,
			panY: this.panY,
			guiScale: this.guiScale,
			resolution: this.resolution,
			showGrid: this.showGrid,
			snapToGrid: this.snapToGrid,
			smartGuides: this.smartGuides,
			showRulers: this.showRulers,
			gridSize: this.gridSize,
		};
	}

	saveSession(): boolean {
		const snapshot = this.sessionSnapshot;
		const serialized = JSON.stringify(snapshot);
		let previous: string | null = null;
		try {
			previous = localStorage.getItem(SESSION_KEY);
		} catch {
			previous = null;
		}

		try {
			localStorage.setItem(SESSION_KEY, serialized);
		} catch (error) {
			// Free the older restore point and retry once: the current work wins.
			try {
				localStorage.removeItem(SESSION_BACKUP_KEY);
				this.backupAvailable = false;
				localStorage.setItem(SESSION_KEY, serialized);
			} catch (retryError) {
				console.error('Failed to save session', retryError ?? error);
				this.saveError =
					'Could not save your session. Browser storage may be full or blocked — download a JSON copy to keep your work.';
				return false;
			}
		}

		this.rememberPreviousSession(previous);
		this.lastSavedAt = snapshot.savedAt;
		this.unsavedChanges = false;
		this.saveError = null;
		return true;
	}

	/** Keeps the previous stored session as a validated last-known-good restore point. */
	private rememberPreviousSession(previous: string | null) {
		if (!previous) return;
		try {
			const parsed = JSON.parse(previous) as unknown;
			if (!normalizeDocument(parsed).ok) return;
			localStorage.setItem(SESSION_BACKUP_KEY, previous);
			this.backupAvailable = true;
		} catch {
			// The primary session is already safe; a failed backup is not fatal.
		}
	}

	detectBackup(): boolean {
		try {
			const raw = localStorage.getItem(SESSION_BACKUP_KEY);
			if (!raw) {
				this.backupAvailable = false;
				return false;
			}
			const parsed = JSON.parse(raw) as unknown;
			if (!normalizeDocument(parsed).ok) {
				localStorage.removeItem(SESSION_BACKUP_KEY);
				this.backupAvailable = false;
				return false;
			}
			this.backupAvailable = true;
			return true;
		} catch {
			try {
				localStorage.removeItem(SESSION_BACKUP_KEY);
			} catch {
				// Ignore storage failures while clearing an unreadable backup.
			}
			this.backupAvailable = false;
			return false;
		}
	}

	detectFailedSession(): boolean {
		try {
			this.failedSessionAvailable = Boolean(localStorage.getItem(FAILED_SESSION_KEY));
		} catch {
			this.failedSessionAvailable = false;
		}
		return this.failedSessionAvailable;
	}

	failedSessionRaw(): string | null {
		try {
			return localStorage.getItem(FAILED_SESSION_KEY);
		} catch {
			return null;
		}
	}

	/** Restores the last known-good snapshot. Returns an error message or null. */
	restoreBackupSession(): string | null {
		try {
			const raw = localStorage.getItem(SESSION_BACKUP_KEY);
			if (!raw) {
				this.backupAvailable = false;
				return 'No backup snapshot is available.';
			}
			const data = JSON.parse(raw) as Partial<SessionSnapshot> & Record<string, unknown>;
			const result = normalizeDocument(data);
			if (!result.ok) {
				localStorage.removeItem(SESSION_BACKUP_KEY);
				this.backupAvailable = false;
				return 'The backup snapshot is not a valid document.';
			}

			this.recordHistory(true);
			this.applyDocument(result.document);
			this.selectedId =
				typeof data.selectedId === 'string' && this.findNode(data.selectedId)
					? data.selectedId
					: (this.nodes[0]?.id ?? null);
			this.zoom = numberOr(data.zoom, this.zoom, 0.2, 4);
			this.panX = numberOr(data.panX, this.panX);
			this.panY = numberOr(data.panY, this.panY);
			this.showGrid = typeof data.showGrid === 'boolean' ? data.showGrid : this.showGrid;
			this.snapToGrid =
				typeof data.snapToGrid === 'boolean' ? data.snapToGrid : this.snapToGrid;
			this.smartGuides =
				typeof data.smartGuides === 'boolean' ? data.smartGuides : this.smartGuides;
			this.showRulers =
				typeof data.showRulers === 'boolean' ? data.showRulers : this.showRulers;
			this.gridSize = numberOr(data.gridSize, this.gridSize, 1, 100);
			this.lastSavedAt =
				typeof data.savedAt === 'number' ? data.savedAt : this.lastSavedAt;
			localStorage.removeItem(SESSION_BACKUP_KEY);
			this.backupAvailable = false;
			this.sessionWarning = null;
			this.saveError = null;
			this.touch();
			return null;
		} catch (error) {
			console.error('Failed to restore session backup', error);
			try {
				localStorage.removeItem(SESSION_BACKUP_KEY);
			} catch {
				// Ignore storage failures while clearing an unreadable backup.
			}
			this.backupAvailable = false;
			return 'The backup snapshot could not be read.';
		}
	}

	restoreSession(): boolean {
		try {
			const raw = localStorage.getItem(SESSION_KEY);
			if (!raw) return false;

			const data = JSON.parse(raw) as Partial<SessionSnapshot> & Record<string, unknown>;
			const result = normalizeDocument(data);
			if (!result.ok) {
				this.preserveFailedSession(raw);
				this.sessionWarning =
					'The saved session could not be restored. The failed copy can be downloaded, and the last good backup can be restored if one exists.';
				return false;
			}

			this.applyDocument(result.document);
			this.selectedId =
				typeof data.selectedId === 'string' && this.findNode(data.selectedId)
					? data.selectedId
					: (this.nodes[0]?.id ?? null);

			this.zoom = numberOr(data.zoom, 1, 0.2, 4);
			this.panX = numberOr(data.panX, 80);
			this.panY = numberOr(data.panY, 60);
			this.showGrid = typeof data.showGrid === 'boolean' ? data.showGrid : true;
			this.snapToGrid = typeof data.snapToGrid === 'boolean' ? data.snapToGrid : true;
			this.smartGuides = typeof data.smartGuides === 'boolean' ? data.smartGuides : true;
			this.showRulers = typeof data.showRulers === 'boolean' ? data.showRulers : false;
			this.gridSize = numberOr(data.gridSize, 10, 1, 100);

			this.historyPast = [];
			this.historyFuture = [];
			this.lastHistoryAt = 0;
			this.lastHistoryKey = '';
			this.lastSavedAt = typeof data.savedAt === 'number' ? data.savedAt : null;
			this.touch();
			this.unsavedChanges = false;
			return true;
		} catch (error) {
			console.warn('Failed to restore session', error);
			try {
				const raw = localStorage.getItem(SESSION_KEY);
				if (raw) this.preserveFailedSession(raw);
			} catch {
				// Ignore storage failures while recovering.
			}
			this.sessionWarning =
				'The saved session could not be restored. The failed copy can be downloaded, and the last good backup can be restored if one exists.';
			return false;
		}
	}

	private preserveFailedSession(raw: string) {
		try {
			localStorage.setItem(FAILED_SESSION_KEY, raw);
			this.failedSessionAvailable = true;
		} catch (error) {
			console.error('Failed to keep the failed session copy', error);
		}
	}

	private applyDocument(document: GLUIDocument) {
		clearImageCache();
		this.nodes = document.nodes;
		this.resolution = document.resolution;
		this.guiScale = document.guiScale;
		this.documentName = document.name ?? 'Untitled UI';
		this.selectedId = this.nodes[0]?.id ?? null;
	}

	// ---------------------------------------------------------------- traversal

	findNode(id: string, list: UINode[] = this.nodes): UINode | null {
		for (const node of list) {
			if (node.id === id) return node;
			const found = this.findNode(id, node.children);
			if (found) return found;
		}
		return null;
	}

	findParent(
		id: string,
		list: UINode[] = this.nodes,
		parent: UINode | null = null
	): { parent: UINode | null; index: number } | null {
		for (let index = 0; index < list.length; index++) {
			const node = list[index];
			if (node.id === id) return { parent, index };
			const found = this.findParent(id, node.children, node);
			if (found) return found;
		}
		return null;
	}

	private findSiblingList(id: string): { list: UINode[]; index: number } | null {
		const location = this.findParent(id);
		if (!location) return null;
		const list = location.parent ? location.parent.children : this.nodes;
		return { list, index: location.index };
	}

	get selectedNode(): UINode | null {
		if (!this.selectedId) return null;
		return this.findNode(this.selectedId);
	}

	get canUndo(): boolean {
		return this.historyPast.length > 0;
	}

	get canRedo(): boolean {
		return this.historyFuture.length > 0;
	}

	private offsetSubtree(node: UINode, dx: number, dy: number) {
		node.transform.x += dx;
		node.transform.y += dy;
		for (const child of node.children) this.offsetSubtree(child, dx, dy);
	}

	// ---------------------------------------------------------------- history

	/** Snapshot before a mutation. Continuous edits coalesce into one step. */
	private recordHistory(force = false, key = '') {
		const now = Date.now();
		if (!force && key === this.lastHistoryKey && now - this.lastHistoryAt < 600) {
			this.lastHistoryAt = now;
			return;
		}

		this.historyPast.push(this.snapshotHistory());
		if (this.historyPast.length > 80) this.historyPast.shift();
		this.historyFuture = [];
		this.trimHistory();
		this.lastHistoryAt = now;
		this.lastHistoryKey = key;
	}

	/** Drops the oldest snapshots when embedded images make history too large. */
	private trimHistory() {
		let total =
			this.historyPast.reduce((sum, entry) => sum + entry.length, 0) +
			this.historyFuture.reduce((sum, entry) => sum + entry.length, 0);
		while (total > MAX_HISTORY_CHARS) {
			if (this.historyPast.length > 1) {
				total -= this.historyPast.shift()?.length ?? 0;
			} else if (this.historyFuture.length > 1) {
				// Keep the most recent redo steps; drop the far end of the chain.
				total -= this.historyFuture.shift()?.length ?? 0;
			} else {
				break;
			}
		}
	}

	/** Marks the document as changed for autosave/dirty tracking. */
	markDirty() {
		this.unsavedChanges = true;
	}

	private touch() {
		this.revision++;
		this.unsavedChanges = true;
	}

	private snapshotHistory(): string {
		return JSON.stringify({
			nodes: this.nodes,
			selectedId: this.selectedId,
			documentName: this.documentName,
			resolution: { ...this.resolution },
			guiScale: this.guiScale,
		});
	}

	private restoreHistory(entry: string) {
		const parsed = JSON.parse(entry) as {
			nodes?: unknown;
			selectedId?: unknown;
			documentName?: unknown;
			resolution?: unknown;
			guiScale?: unknown;
		};
		const nodes = Array.isArray(parsed.nodes) ? (parsed.nodes as UINode[]) : [];
		this.nodes = nodes;
		const previousSelection =
			typeof parsed.selectedId === 'string' ? parsed.selectedId : null;
		this.selectedId =
			previousSelection && this.findNode(previousSelection)
				? previousSelection
				: (this.nodes[0]?.id ?? null);

		if (typeof parsed.documentName === 'string') {
			this.documentName = parsed.documentName;
		}
		const resolution = parsed.resolution as Partial<ResolutionPreset> | undefined;
		if (
			resolution &&
			typeof resolution.name === 'string' &&
			typeof resolution.width === 'number' &&
			typeof resolution.height === 'number' &&
			resolution.width > 0 &&
			resolution.height > 0
		) {
			this.resolution = {
				name: resolution.name,
				width: resolution.width,
				height: resolution.height,
			};
		}
		if (
			parsed.guiScale === 'auto' ||
			(typeof parsed.guiScale === 'number' && [1, 2, 3, 4].includes(parsed.guiScale))
		) {
			this.guiScale = parsed.guiScale as GuiScale;
		}
	}

	undo() {
		if (this.historyPast.length === 0) return;
		this.historyFuture.push(this.snapshotHistory());
		const previous = this.historyPast.pop();
		if (!previous) return;
		this.restoreHistory(previous);
		this.trimHistory();
		this.lastHistoryAt = 0;
		this.lastHistoryKey = '';
		this.touch();
	}

	redo() {
		if (this.historyFuture.length === 0) return;
		this.historyPast.push(this.snapshotHistory());
		const next = this.historyFuture.pop();
		if (!next) return;
		this.restoreHistory(next);
		this.trimHistory();
		this.lastHistoryAt = 0;
		this.lastHistoryKey = '';
		this.touch();
	}

	// ---------------------------------------------------------------- mutations

	setTool(tool: EditorTool) {
		this.activeTool = tool;
	}

	selectNode(id: string | null) {
		this.selectedId = id;
	}

	/** Adds a node using the current selection as the target container. */
	addNodeSmart(type: NodeType): UINode {
		const selected = this.selectedNode;
		let parentId: string | undefined;

		if (selected) {
			if (selected.type === 'panel' || selected.type === 'frame') {
				parentId = selected.id;
			} else {
				const parent = this.findParent(selected.id)?.parent;
				if (parent?.type === 'panel' || parent?.type === 'frame') {
					parentId = parent.id;
				}
			}
		}

		return this.addNode(type, parentId);
	}

	/** Creates a node with explicit bounds, used by the canvas drawing tools. */
	addNodeAt(
		type: NodeType,
		bounds: { x: number; y: number; width: number; height: number },
		parentId?: string | null
	): UINode {
		this.recordHistory(true);
		const node = createNode(type);
		node.transform.x = bounds.x;
		node.transform.y = bounds.y;
		node.transform.width = Math.max(1, bounds.width);
		node.transform.height = Math.max(1, bounds.height);

		if (parentId) {
			const parent = this.findNode(parentId);
			if (parent) parent.children.push(node);
			else this.nodes.push(node);
		} else {
			this.nodes.push(node);
		}

		this.selectedId = node.id;
		this.touch();
		return node;
	}

	/** Finds the deepest visible panel/frame containing a world point. */
	findContainerAt(x: number, y: number): UINode | null {
		const visit = (list: UINode[]): UINode | null => {
			for (let index = list.length - 1; index >= 0; index--) {
				const node = list[index];
				if (!node.visible || node.locked) continue;
				const deeper = visit(node.children);
				if (deeper) return deeper;
				if (node.type === 'panel' || node.type === 'frame') {
					const { x: nx, y: ny, width, height } = node.transform;
					if (x >= nx && x <= nx + width && y >= ny && y <= ny + height) {
						return node;
					}
				}
			}
			return null;
		};
		return visit(this.nodes);
	}

	alignSelected(
		horizontal?: AlignHorizontal,
		vertical?: AlignVertical,
		relativeTo: 'parent' | 'screen' = 'parent'
	) {
		if (this.selectedId) this.alignNode(this.selectedId, horizontal, vertical, relativeTo);
	}

	orderSelected(action: 'forward' | 'backward' | 'front' | 'back') {
		if (!this.selectedId) return;
		if (action === 'forward') this.bringForward(this.selectedId);
		else if (action === 'backward') this.sendBackward(this.selectedId);
		else if (action === 'front') this.bringToFront(this.selectedId);
		else this.sendToBack(this.selectedId);
	}

	moveNode(id: string, x: number, y: number) {
		const node = this.findNode(id);
		if (!node) return;
		const dx = x - node.transform.x;
		const dy = y - node.transform.y;
		if (dx === 0 && dy === 0) return;

		this.recordHistory(false, `move:${id}`);
		this.offsetSubtree(node, dx, dy);
		this.touch();
	}

	updateNode(id: string, updater: (node: UINode) => void) {
		const target = this.findNode(id);
		if (!target) return;
		this.recordHistory(false, `update:${id}`);
		updater(target);
		this.touch();
	}

	addNode(type: NodeType, parentId?: string): UINode {
		this.recordHistory(true);
		const node = createNode(type);

		if (parentId) {
			const parent = this.findNode(parentId);
			if (parent) {
				const inset = 16;
				const cascade = parent.children.length * 14;
				const maxX = Math.max(
					parent.transform.x + inset,
					parent.transform.x + parent.transform.width - node.transform.width - inset
				);
				const maxY = Math.max(
					parent.transform.y + inset,
					parent.transform.y + parent.transform.height - node.transform.height - inset
				);
				const targetX = Math.min(parent.transform.x + inset + cascade, maxX);
				const targetY = Math.min(parent.transform.y + inset + cascade, maxY);
				this.offsetSubtree(
					node,
					targetX - node.transform.x,
					targetY - node.transform.y
				);
				parent.children.push(node);
				this.selectedId = node.id;
				this.touch();
				return node;
			}
		}

		const cascade = (this.nodes.length % 8) * 12;
		this.offsetSubtree(node, cascade, cascade);
		this.nodes.push(node);
		this.selectedId = node.id;
		this.touch();
		return node;
	}

	removeNode(id: string) {
		const node = this.findNode(id);
		if (!node || node.locked) return;
		const location = this.findParent(id);
		if (!location) return;
		const parent = location.parent;
		this.recordHistory(true);

		const removeRecursive = (list: UINode[]): boolean => {
			const index = list.findIndex((node) => node.id === id);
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
			this.selectedId = parent?.id ?? null;
		}
		this.touch();
	}

	duplicateNode(id: string) {
		const node = this.findNode(id);
		if (!node) return;
		this.recordHistory(true);

		const copy = JSON.parse(JSON.stringify(node)) as UINode;
		regenerateNodeIds(copy);
		copy.name = `${copy.name} (Copy)`;
		copy.transform.x += 15;
		copy.transform.y += 15;

		const location = this.findParent(id);
		if (location?.parent) {
			location.parent.children.splice(location.index + 1, 0, copy);
		} else {
			this.nodes.splice(location ? location.index + 1 : this.nodes.length, 0, copy);
		}
		this.selectedId = copy.id;
		this.touch();
	}

	// ---------------------------------------------------------------- clipboard

	async copySelected(): Promise<boolean> {
		const node = this.selectedNode;
		if (!node) return false;
		const payload = JSON.stringify({
			kind: 'gl-ui-node',
			version: DOCUMENT_VERSION,
			node,
		});
		this.clipboard = payload;
		try {
			await navigator.clipboard?.writeText(payload);
		} catch {
			// Clipboard permissions are optional; the in-memory copy still works.
		}
		return true;
	}

	async cutSelected(): Promise<boolean> {
		const copied = await this.copySelected();
		if (copied && this.selectedId) this.removeNode(this.selectedId);
		return copied;
	}

	async paste(): Promise<boolean> {
		let raw = this.clipboard;
		try {
			const text = await navigator.clipboard?.readText();
			if (text && text.includes('gl-ui-node')) raw = text;
		} catch {
			// Fall back to the in-memory clipboard.
		}
		if (!raw) return false;

		let parsed: unknown;
		try {
			parsed = JSON.parse(raw);
		} catch {
			return false;
		}

		const source =
			typeof parsed === 'object' && parsed !== null && 'node' in parsed
				? (parsed as { node: unknown }).node
				: parsed;
		const node = normalizeSingleNode(source, collectNodeIds(this.nodes));
		if (!node) return false;

		this.recordHistory(true);
		node.transform.x += 12;
		node.transform.y += 12;

		const selected = this.selectedNode;
		let parent: UINode | null = null;
		if (selected && (selected.type === 'panel' || selected.type === 'frame')) {
			parent = selected;
		} else if (selected) {
			const candidate = this.findParent(selected.id)?.parent;
			if (candidate && (candidate.type === 'panel' || candidate.type === 'frame')) {
				parent = candidate;
			}
		}

		if (parent) parent.children.push(node);
		else this.nodes.push(node);

		this.selectedId = node.id;
		this.touch();
		return true;
	}

	// ---------------------------------------------------------------- arrange

	alignNode(
		id: string,
		horizontal?: AlignHorizontal,
		vertical?: AlignVertical,
		relativeTo: 'parent' | 'screen' = 'parent'
	) {
		const node = this.findNode(id);
		if (!node) return;
		const bounds = this.boundsFor(node, relativeTo);
		if (!bounds) return;

		const newX =
			horizontal === 'left'
				? bounds.x
				: horizontal === 'center'
					? bounds.x + (bounds.width - node.transform.width) / 2
					: horizontal === 'right'
						? bounds.x + bounds.width - node.transform.width
						: node.transform.x;
		const newY =
			vertical === 'top'
				? bounds.y
				: vertical === 'middle'
					? bounds.y + (bounds.height - node.transform.height) / 2
					: vertical === 'bottom'
						? bounds.y + bounds.height - node.transform.height
						: node.transform.y;

		const dx = Math.round(newX - node.transform.x);
		const dy = Math.round(newY - node.transform.y);
		if (dx === 0 && dy === 0) return;

		this.recordHistory(true);
		this.offsetSubtree(node, dx, dy);
		this.touch();
	}

	setAnchor(id: string, axis: 'horizontal' | 'vertical', value: string) {
		const node = this.findNode(id);
		if (!node) return;
		this.recordHistory(true);
		if (axis === 'horizontal') {
			node.anchors.horizontal = value as UINode['anchors']['horizontal'];
		} else {
			node.anchors.vertical = value as UINode['anchors']['vertical'];
		}
		this.snapToAnchor(node, axis);
		this.touch();
	}

	applyAnchor(id: string, axis: 'horizontal' | 'vertical') {
		const node = this.findNode(id);
		if (!node) return;
		this.recordHistory(true);
		this.snapToAnchor(node, axis);
		this.touch();
	}

	/** Changes the screen preset and reflows anchored content as one undoable step. */
	setResolution(resolution: ResolutionPreset) {
		if (
			resolution.name === this.resolution.name &&
			resolution.width === this.resolution.width &&
			resolution.height === this.resolution.height
		) {
			return;
		}
		this.recordHistory(true);
		this.resolution = { ...resolution };
		this.reflowAnchors(false);
		this.touch();
	}

	/** Changes the GUI scale and reflows anchored content as one undoable step. */
	setGuiScale(scale: GuiScale) {
		if (scale === this.guiScale) return;
		this.recordHistory(true);
		this.guiScale = scale;
		this.reflowAnchors(false);
		this.touch();
	}

	/**
	 * Re-applies every non-default anchor after the screen resolution, GUI scale
	 * or a parent container changed size. Left/top is the free-positioning
	 * default and is deliberately left untouched. Pass record = false when the
	 * caller already recorded the surrounding mutation.
	 */
	reflowAnchors(record = true) {
		const hasAnchors = (list: UINode[]): boolean =>
			list.some(
				(node) =>
					node.anchors.horizontal !== 'left' ||
					node.anchors.vertical !== 'top' ||
					hasAnchors(node.children)
			);
		if (!hasAnchors(this.nodes)) return;

		if (record) this.recordHistory(true);
		const visit = (node: UINode) => {
			const widthBefore = node.transform.width;
			const heightBefore = node.transform.height;
			if (node.anchors.horizontal !== 'left') this.snapToAnchor(node, 'horizontal');
			if (node.anchors.vertical !== 'top') this.snapToAnchor(node, 'vertical');
			// A pure move is propagated by offsetSubtree; only a resized container
			// needs its children re-anchored.
			const resized =
				node.transform.width !== widthBefore || node.transform.height !== heightBefore;
			if (resized) {
				for (const child of node.children) visit(child);
			}
		};
		for (const node of this.nodes) visit(node);
		this.touch();
	}

	private snapToAnchor(node: UINode, axis: 'horizontal' | 'vertical') {
		const bounds = this.boundsFor(node, 'parent');
		if (!bounds) return;
		const inset = 8;

		if (axis === 'horizontal') {
			if (node.anchors.horizontal === 'left') {
				const dx = bounds.x + inset - node.transform.x;
				this.offsetSubtree(node, dx, 0);
			} else if (node.anchors.horizontal === 'center') {
				const dx = bounds.x + (bounds.width - node.transform.width) / 2 - node.transform.x;
				this.offsetSubtree(node, Math.round(dx), 0);
			} else if (node.anchors.horizontal === 'right') {
				const dx =
					bounds.x + bounds.width - node.transform.width - inset - node.transform.x;
				this.offsetSubtree(node, Math.round(dx), 0);
			} else {
				const dx = bounds.x + inset - node.transform.x;
				this.offsetSubtree(node, Math.round(dx), 0);
				node.transform.width = Math.max(8, Math.round(bounds.width - inset * 2));
			}
		} else {
			if (node.anchors.vertical === 'top') {
				const dy = bounds.y + inset - node.transform.y;
				this.offsetSubtree(node, 0, dy);
			} else if (node.anchors.vertical === 'center') {
				const dy = bounds.y + (bounds.height - node.transform.height) / 2 - node.transform.y;
				this.offsetSubtree(node, 0, Math.round(dy));
			} else if (node.anchors.vertical === 'bottom') {
				const dy =
					bounds.y + bounds.height - node.transform.height - inset - node.transform.y;
				this.offsetSubtree(node, 0, Math.round(dy));
			} else {
				const dy = bounds.y + inset - node.transform.y;
				this.offsetSubtree(node, 0, Math.round(dy));
				node.transform.height = Math.max(8, Math.round(bounds.height - inset * 2));
			}
		}
	}

	private boundsFor(
		node: UINode,
		relativeTo: 'parent' | 'screen'
	): { x: number; y: number; width: number; height: number } | null {
		if (relativeTo === 'screen') {
			const screen = this.scaledResolution;
			return { x: 0, y: 0, width: screen.width, height: screen.height };
		}
		const parent = this.findParent(node.id)?.parent;
		if (!parent) {
			const screen = this.scaledResolution;
			return { x: 0, y: 0, width: screen.width, height: screen.height };
		}
		return {
			x: parent.transform.x,
			y: parent.transform.y,
			width: parent.transform.width,
			height: parent.transform.height,
		};
	}

	bringForward(id: string) {
		const location = this.findSiblingList(id);
		if (!location || location.index >= location.list.length - 1) return;
		this.recordHistory(true);
		const [node] = location.list.splice(location.index, 1);
		location.list.splice(location.index + 1, 0, node);
		this.touch();
	}

	sendBackward(id: string) {
		const location = this.findSiblingList(id);
		if (!location || location.index <= 0) return;
		this.recordHistory(true);
		const [node] = location.list.splice(location.index, 1);
		location.list.splice(location.index - 1, 0, node);
		this.touch();
	}

	bringToFront(id: string) {
		const location = this.findSiblingList(id);
		if (!location || location.index >= location.list.length - 1) return;
		this.recordHistory(true);
		const [node] = location.list.splice(location.index, 1);
		location.list.push(node);
		this.touch();
	}

	sendToBack(id: string) {
		const location = this.findSiblingList(id);
		if (!location || location.index <= 0) return;
		this.recordHistory(true);
		const [node] = location.list.splice(location.index, 1);
		location.list.unshift(node);
		this.touch();
	}

	// ---------------------------------------------------------------- documents

	loadTemplate(templateId: string) {
		const template = PRESET_TEMPLATES.find((entry) => entry.id === templateId);
		if (!template) return;
		this.recordHistory(true);
		clearImageCache();
		this.nodes = normalizeNodes(JSON.parse(JSON.stringify(template.nodes)));
		this.documentName = template.name;
		this.selectedId = this.nodes[0]?.id ?? null;
		this.touch();
	}

	resetCanvas() {
		this.recordHistory(true);
		clearImageCache();
		this.nodes = [];
		this.selectedId = null;
		this.documentName = 'Untitled UI';
		this.touch();
	}

	exportDocument(): GLUIDocument {
		return {
			version: DOCUMENT_VERSION,
			name: this.documentName,
			savedAt: Date.now(),
			resolution: { ...this.resolution },
			guiScale: this.guiScale,
			nodes: JSON.parse(JSON.stringify(this.nodes)) as UINode[],
		};
	}

	/** Returns an error message, or null on success. */
	loadDocument(raw: unknown): string | null {
		const result = normalizeDocument(raw);
		if (!result.ok) return result.error;
		this.recordHistory(true);
		this.applyDocument(result.document);
		this.touch();
		return null;
	}

	importDocument(text: string): string | null {
		let parsed: unknown;
		try {
			parsed = JSON.parse(text);
		} catch {
			return 'That file is not valid JSON.';
		}
		return this.loadDocument(parsed);
	}
}

export const editor = new EditorState();
