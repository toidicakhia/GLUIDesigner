import {
	DOCUMENT_VERSION,
	DEFAULT_DOCUMENT_BACKGROUND,
	scaledResolution,
	type EditorTool,
	type DocumentBackground,
	type GLUIDocument,
	type GuiScale,
	type AnimationEasing,
	type AnimationKeyframe,
	type AnimationProperty,
	type NodeType,
	type ResolutionPreset,
	type ScaledResolution,
	type UINode,
} from '../types/schema';
import { PRESET_TEMPLATES } from '../templates/presets';
import { clearImageCache } from '../canvas/imageCache';
import { createNode } from '../utils/nodeFactory';
import {
	clampKeyframeTimes,
	clampAnimationValue,
	clickTriggerSourceId,
	collectClickTriggers,
	createKeyframeId,
	hasAnimationTracks,
	presetTracks,
	sampleAnimationProperty,
	syncUnifiedKeyframes,
} from '../utils/animation';
import {
	collectNodeIds,
	normalizeDocument,
	normalizeNodes,
	normalizeSingleNode,
	regenerateNodeIds,
	sanitizeBackground,
	sanitizeGuides,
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
	selectedIds: string[];
	zoom: number;
	panX: number;
	panY: number;
	guiScale: GuiScale;
	resolution: ResolutionPreset;
	background?: DocumentBackground;
	persistentGuides?: { x: number[]; y: number[] };
	documents?: { name: string; data: string }[];
	activeDocumentIndex?: number;
	showGrid: boolean;
	snapToGrid: boolean;
	smartGuides: boolean;
	showRulers: boolean;
	showLeftSidebar: boolean;
	showRightSidebar: boolean;
	gridSize: number;
}

type AlignHorizontal = 'left' | 'center' | 'right';
type AlignVertical = 'top' | 'middle' | 'bottom';
type Bounds = { x: number; y: number; width: number; height: number };

function numberOr(value: unknown, fallback: number, min = -Infinity, max = Infinity): number {
	const numeric = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
	return Math.min(max, Math.max(min, numeric));
}

class EditorState {
	nodes = $state<UINode[]>([]);
	selectedId = $state<string | null>(null);
	selectedIds = $state<string[]>([]);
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
	/** Document-level canvas background, drawn behind every node. */
	background = $state<DocumentBackground>({ ...DEFAULT_DOCUMENT_BACKGROUND });
	showGrid = $state(true);
	snapToGrid = $state(true);
	smartGuides = $state(true);
	showRulers = $state(false);
	showLeftSidebar = $state(true);
	showRightSidebar = $state(true);
	gridSize = $state(10);
	previewMode = $state(false);
	private animationPreviewBeforePreview = false;
	/** Canvas-space cursor position, shown in the status bar. */
	cursorX = $state(0);
	cursorY = $state(0);
	cursorOnCanvas = $state(false);
	/** Plays node animations on the canvas without entering preview mode. */
	animationPreview = $state(false);
	/** Timeline dock under the canvas. */
	timelineOpen = $state(false);
	/** Currently selected keyframe in the timeline. */
	selectedKeyframe = $state<{
		nodeId: string;
		property: AnimationProperty;
		id: string;
	} | null>(null);
	/** Node whose keyframes should be revealed the next time the timeline opens. */
	timelineFocusId = $state<string | null>(null);
	/** Increments to ask the inspector to focus the text content field. */
	textContentFocusRequest = $state(0);
	/** Node whose name should be edited in the layers panel. */
	renameRequestId = $state<string | null>(null);
	/** Current animation playhead, in milliseconds. */
	playhead = $state(0);
	/**
	 * When each click-triggered animation last fired, keyed by animated node
	 * id on the shared playhead clock. Absent = not fired yet. Editing the
	 * document does not clear these; only entering preview or an explicit
	 * reset does.
	 */
	clickTriggerStarts = $state<Record<string, number>>({});
	/** Repeat editor playback instead of stopping at the last animation. */
	loopPlayback = $state(false);
	/** Timeline playback speed multiplier. */
	animationSpeed = $state(1);

	/**
	 * End of the longest enabled timeline (enter/loop) animation, including
	 * its delay. Click-triggered animations run on their own clock, so they
	 * do not extend the shared timeline.
	 */
	animationDuration = $derived.by(() => {
		let end = 0;
		const visit = (list: UINode[]) => {
			for (const node of list) {
				if (!node.visible) continue;
				if (node.animation?.enabled && node.animation.trigger !== 'click') {
					end = Math.max(
						end,
						(node.animation.delay ?? 0) + (node.animation.duration ?? 0)
					);
				}
				if (node.children.length > 0) visit(node.children);
			}
		};
		visit(this.nodes);
		return Math.max(1000, Math.round(end));
	});

	/** True when any visible layer has a looping animation. */
	hasLoopingAnimation = $derived.by(() => {
		let loop = false;
		const visit = (list: UINode[]) => {
			for (const node of list) {
				if (!node.visible) continue;
				if (node.animation?.enabled && node.animation.trigger === 'loop') loop = true;
				if (node.children.length > 0) visit(node.children);
			}
		};
		visit(this.nodes);
		return loop;
	});

	/** Click bindings indexed by the clicked (source) node id. */
	clickTriggersBySource = $derived.by(() => {
		const bySource = new Map<string, string[]>();
		for (const binding of collectClickTriggers(this.nodes)) {
			const targets = bySource.get(binding.sourceId);
			if (targets) targets.push(binding.targetId);
			else bySource.set(binding.sourceId, [binding.targetId]);
		}
		return bySource;
	});

	get animationActive(): boolean {
		return this.animationPreview || this.timelineOpen || this.previewMode;
	}

	// Active design tool
	activeTool = $state<EditorTool>('select');
	documents = $state<{ name: string; data: string }[]>([]);
	activeDocumentIndex = $state(0);
	showHistoryPanel = $state(false);
	snapshots = $state<{ name: string; data: string; at: number }[]>([]);

	/** Persistent ruler guides in world coordinates. */
	persistentGuides = $state<{ x: number[]; y: number[] }>({ x: [], y: [] });
	/** Color field waiting for an eyedropper sample, if any. */
	eyedropperRequest: string | null = $state(null);
	/** Last color sampled from the canvas. */
	foregroundColor = $state('#ffffff');
	private toolBeforeEyedropper: EditorTool = 'select';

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

	// Reactive so menu items depending on hasClipboard / hasStyleClipboard
	// enable immediately after a copy, without waiting for another mutation.
	private clipboard = $state('');
	private styleClipboard = $state<{ style: UINode['style']; textProps?: UINode['textProps'] } | null>(null);
	private lastHistoryAt = 0;
	private lastHistoryKey = '';
	private playbackFrame = 0;
	private playbackLast = 0;
	private timelineBeforePreview = false;
	private animationGestureActive = false;

	constructor() {
		this.detectBackup();
		this.detectFailedSession();
		const defaultTemplate = PRESET_TEMPLATES[0];
		if (defaultTemplate) {
			this.nodes = normalizeNodes(JSON.parse(JSON.stringify(defaultTemplate.nodes)));
			this.documentName = defaultTemplate.name;
			this.selectedId = this.nodes[0]?.id ?? null;
			this.selectedIds = this.selectedId ? [this.selectedId] : [];
		}
		this.initDocuments();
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
			selectedIds: this.selectedIds,
			zoom: this.zoom,
			panX: this.panX,
			panY: this.panY,
			guiScale: this.guiScale,
			resolution: this.resolution,
			background: this.background,
			persistentGuides: JSON.parse(
				JSON.stringify(this.persistentGuides)
			) as { x: number[]; y: number[] },
			documents: this.documents.map((document) => ({ ...document })),
			activeDocumentIndex: this.activeDocumentIndex,
			showGrid: this.showGrid,
			snapToGrid: this.snapToGrid,
			smartGuides: this.smartGuides,
			showRulers: this.showRulers,
			showLeftSidebar: this.showLeftSidebar,
			showRightSidebar: this.showRightSidebar,
			gridSize: this.gridSize,
		};
	}

	private restoreGuides(raw: unknown) {
		this.persistentGuides = sanitizeGuides(raw);
	}

	/** Restores the tab strip saved with the session, keeping the active slot in sync. */
	private restoreDocuments(raw: unknown, activeIndex: unknown) {
		const documents: { name: string; data: string }[] = [];
		if (Array.isArray(raw)) {
			for (const entry of raw) {
				if (!entry || typeof entry !== 'object') continue;
				const source = entry as { name?: unknown; data?: unknown };
				const data = typeof source.data === 'string' ? source.data : null;
				if (!data) continue;
				try {
					if (!normalizeDocument(JSON.parse(data)).ok) continue;
				} catch {
					continue;
				}
				documents.push({
					name:
						typeof source.name === 'string' && source.name.trim()
							? source.name.trim().slice(0, 80)
							: 'Untitled UI',
					data,
				});
			}
		}

		if (documents.length === 0) {
			this.documents = [];
			this.activeDocumentIndex = 0;
			this.initDocuments();
			this.saveCurrentDocumentSlot();
			return;
		}

		const index =
			typeof activeIndex === 'number' && Number.isFinite(activeIndex)
				? Math.max(0, Math.min(documents.length - 1, Math.floor(activeIndex)))
				: 0;
		this.documents = documents;
		this.activeDocumentIndex = index;
		// The session body is the newest copy of the active tab.
		this.saveCurrentDocumentSlot();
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
			this.restoreSelection(data);
			if (data.persistentGuides !== undefined) this.restoreGuides(data.persistentGuides);
			this.restoreDocuments(data.documents, data.activeDocumentIndex);
			this.zoom = numberOr(data.zoom, this.zoom, 0.1, 8);
			this.panX = numberOr(data.panX, this.panX);
			this.panY = numberOr(data.panY, this.panY);
			this.showGrid = typeof data.showGrid === 'boolean' ? data.showGrid : this.showGrid;
			this.snapToGrid =
				typeof data.snapToGrid === 'boolean' ? data.snapToGrid : this.snapToGrid;
			this.smartGuides =
				typeof data.smartGuides === 'boolean' ? data.smartGuides : this.smartGuides;
			this.showRulers =
				typeof data.showRulers === 'boolean' ? data.showRulers : this.showRulers;
			this.showLeftSidebar =
				typeof data.showLeftSidebar === 'boolean' ? data.showLeftSidebar : this.showLeftSidebar;
			this.showRightSidebar =
				typeof data.showRightSidebar === 'boolean'
					? data.showRightSidebar
					: this.showRightSidebar;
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
			this.restoreSelection(data);
			if (data.persistentGuides !== undefined) this.restoreGuides(data.persistentGuides);
			this.restoreDocuments(data.documents, data.activeDocumentIndex);

			this.zoom = numberOr(data.zoom, 1, 0.1, 8);
			this.panX = numberOr(data.panX, 80);
			this.panY = numberOr(data.panY, 60);
			this.showGrid = typeof data.showGrid === 'boolean' ? data.showGrid : true;
			this.snapToGrid = typeof data.snapToGrid === 'boolean' ? data.snapToGrid : true;
			this.smartGuides = typeof data.smartGuides === 'boolean' ? data.smartGuides : true;
			this.showRulers = typeof data.showRulers === 'boolean' ? data.showRulers : false;
			this.showLeftSidebar =
				typeof data.showLeftSidebar === 'boolean' ? data.showLeftSidebar : true;
			this.showRightSidebar =
				typeof data.showRightSidebar === 'boolean' ? data.showRightSidebar : true;
			this.gridSize = numberOr(data.gridSize, 10, 1, 100);

			this.clearHistory();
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

	private applyDocument(document: GLUIDocument, syncSlotName = true) {
		clearImageCache();
		this.nodes = document.nodes;
		this.resolution = document.resolution;
		this.guiScale = document.guiScale;
		this.background = document.background ?? { ...DEFAULT_DOCUMENT_BACKGROUND };
		this.persistentGuides = sanitizeGuides(document.persistentGuides);
		if (syncSlotName) this.setDocumentName(document.name ?? 'Untitled UI');
		else this.documentName = document.name ?? 'Untitled UI';
		this.selectedId = this.nodes[0]?.id ?? null;
		this.selectedIds = this.selectedId ? [this.selectedId] : [];
		this.selectedKeyframe = null;
	}

	/** Restores selectedIds/selectedId, including pre-multi-selection snapshots. */
	private restoreSelection(data: { selectedId?: unknown; selectedIds?: unknown }) {
		const restoredIds = Array.isArray(data.selectedIds)
			? data.selectedIds.filter(
					(id): id is string =>
						typeof id === 'string' && Boolean(this.findNode(id))
				)
			: [];
		const legacySelection =
			typeof data.selectedId === 'string' && this.findNode(data.selectedId)
				? data.selectedId
				: null;
		this.selectedIds =
			restoredIds.length > 0
				? [...new Set(restoredIds)]
				: legacySelection
					? [legacySelection]
					: this.nodes[0]
						? [this.nodes[0].id]
						: [];
		this.selectedId =
			typeof data.selectedId === 'string' &&
			this.selectedIds.includes(data.selectedId)
				? data.selectedId
				: (this.selectedIds[this.selectedIds.length - 1] ?? null);
	}

	// ---------------------------------------------------------------- traversal

	sanitizeSelectedKeyframe() {
		if (!this.selectedKeyframe) return;
		const node = this.findNode(this.selectedKeyframe.nodeId);
		const track = node?.animation?.tracks?.[this.selectedKeyframe.property];
		if (!track || !track.some((kf) => kf.id === this.selectedKeyframe?.id)) {
			this.selectedKeyframe = null;
		}
	}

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
		if (!Number.isFinite(dx) || !Number.isFinite(dy)) return;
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

		this.pushHistorySnapshot(this.snapshotHistory());
		this.lastHistoryAt = now;
		this.lastHistoryKey = key;
	}

	/**
	 * Pushes an already-captured snapshot. Used when a mutation must run before
	 * we know whether it changed anything (locked-node visibility toggles).
	 */
	private pushHistorySnapshot(snapshot: string) {
		this.historyPast.push(snapshot);
		if (this.historyPast.length > 80) this.historyPast.shift();
		this.historyFuture = [];
		this.trimHistory();
		// A fresh snapshot starts a new coalescing window unless the caller
		// immediately records a continuous-edit key.
		this.lastHistoryAt = 0;
		this.lastHistoryKey = '';
	}

	/** Clears undo/redo so history cannot leak between document tabs. */
	private clearHistory() {
		this.historyPast = [];
		this.historyFuture = [];
		this.lastHistoryAt = 0;
		this.lastHistoryKey = '';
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

	/** Ends a drag/nudge so the next gesture always starts a fresh undo step. */
	endHistoryGesture() {
		this.lastHistoryAt = 0;
		this.lastHistoryKey = '';
	}

	touch() {
		this.revision++;
		this.unsavedChanges = true;
	}

	private snapshotHistory(): string {
		return JSON.stringify({
			nodes: this.nodes,
			selectedId: this.selectedId,
			selectedIds: this.selectedIds,
			documentName: this.documentName,
			resolution: { ...this.resolution },
			guiScale: this.guiScale,
			background: JSON.parse(JSON.stringify(this.background)) as DocumentBackground,
			persistentGuides: JSON.parse(
				JSON.stringify(this.persistentGuides)
			) as { x: number[]; y: number[] },
		});
	}

	private restoreHistory(entry: string) {
		const parsed = JSON.parse(entry) as {
			nodes?: unknown;
			selectedId?: unknown;
			selectedIds?: unknown;
			documentName?: unknown;
			resolution?: unknown;
			guiScale?: unknown;
			background?: unknown;
			persistentGuides?: unknown;
		};
		const nodes = Array.isArray(parsed.nodes) ? (parsed.nodes as UINode[]) : [];
		this.nodes = nodes;
		const previousSelection =
			typeof parsed.selectedId === 'string' ? parsed.selectedId : null;
		const previousSelectionList = Array.isArray(parsed.selectedIds)
			? parsed.selectedIds.filter(
					(id): id is string =>
						typeof id === 'string' && Boolean(this.findNode(id))
				)
			: [];
		this.selectedIds =
			previousSelectionList.length > 0
				? [...new Set(previousSelectionList)]
				: previousSelection && this.findNode(previousSelection)
					? [previousSelection]
					: this.nodes[0]
						? [this.nodes[0].id]
						: [];
		this.selectedId =
			previousSelection && this.selectedIds.includes(previousSelection)
				? previousSelection
				: (this.selectedIds[this.selectedIds.length - 1] ?? null);

		if (typeof parsed.documentName === 'string') {
			this.setDocumentName(parsed.documentName);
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
		this.background = sanitizeBackground(parsed.background);
		this.persistentGuides = sanitizeGuides(parsed.persistentGuides);
		this.sanitizeSelectedKeyframe();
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
		if (tool === 'eyedropper' && this.activeTool !== 'eyedropper') {
			this.toolBeforeEyedropper = this.activeTool;
		}
		this.activeTool = tool;
	}

	initDocuments(): void {
		if (this.documents.length === 0) {
			this.documents = [{ name: this.documentName, data: JSON.stringify(this.exportDocument()) }];
		}
	}

	/** Keeps the active tab label in sync with the edited document name. */
	private setDocumentName(name: string): void {
		this.documentName = name;
		const slot = this.documents[this.activeDocumentIndex];
		if (slot) slot.name = name;
	}

	private saveCurrentDocumentSlot(): void {
		const slot = this.documents[this.activeDocumentIndex];
		if (!slot) return;
		slot.name = this.documentName;
		slot.data = JSON.stringify(this.exportDocument());
	}

	newDocumentTab(): void {
		this.saveCurrentDocumentSlot();
		this.documents = [
			...this.documents,
			{ name: 'Untitled UI', data: JSON.stringify(this.exportDocument()) },
		];
		this.activeDocumentIndex = this.documents.length - 1;
		// resetCanvas snapshots the previous document first, so undo can still
		// bring it back as the dialog promises.
		this.resetCanvas();
		this.saveCurrentDocumentSlot();
	}

	switchDocument(index: number): void {
		if (index === this.activeDocumentIndex || !this.documents[index]) return;
		this.saveCurrentDocumentSlot();
		// The active index still points at the old tab here: never rename its slot.
		const error = this.loadDocument(JSON.parse(this.documents[index].data), false);
		if (!error) {
			this.activeDocumentIndex = index;
			// Undo must never replay the previous tab's document into this one.
			this.clearHistory();
		}
	}

	closeDocument(index: number): void {
		if (this.documents.length <= 1) return;
		this.documents.splice(index, 1);
		if (index === this.activeDocumentIndex) {
			const next = Math.min(index, this.documents.length - 1);
			this.activeDocumentIndex = next;
			this.loadDocument(JSON.parse(this.documents[next].data), false);
			this.clearHistory();
		} else if (index < this.activeDocumentIndex) {
			this.activeDocumentIndex -= 1;
		}
		this.touch();
	}

	createSnapshot(name = 'Snapshot'): void {
		this.snapshots = [
			...this.snapshots,
			{ name: `${name} ${this.snapshots.length + 1}`, data: JSON.stringify(this.exportDocument()), at: Date.now() },
		].slice(-20);
	}

	restoreSnapshot(index: number): string | null {
		const entry = this.snapshots[index];
		if (!entry) return 'Snapshot not found.';
		return this.loadDocument(JSON.parse(entry.data));
	}

	deleteSnapshot(index: number): void {
		this.snapshots = this.snapshots.filter((_, i) => i !== index);
	}

	addGuide(axis: 'x' | 'y', position: number): void {
		const value = Math.round(position);
		const list = axis === 'x' ? this.persistentGuides.x : this.persistentGuides.y;
		if (list.includes(value)) return;
		this.recordHistory(true);
		if (axis === 'x') this.persistentGuides.x = [...list, value].sort((a, b) => a - b);
		else this.persistentGuides.y = [...list, value].sort((a, b) => a - b);
		this.touch();
	}

	toggleGuide(axis: 'x' | 'y', position: number): void {
		const list = axis === 'x' ? this.persistentGuides.x : this.persistentGuides.y;
		const match = list.find((value) => Math.abs(value - position) <= 4);
		if (match === undefined) {
			this.addGuide(axis, position);
			return;
		}
		this.recordHistory(true);
		const next = list.filter((value) => value !== match);
		if (axis === 'x') this.persistentGuides.x = next;
		else this.persistentGuides.y = next;
		this.touch();
	}

	clearPersistentGuides(): void {
		if (this.persistentGuides.x.length === 0 && this.persistentGuides.y.length === 0) return;
		this.recordHistory(true);
		this.persistentGuides = { x: [], y: [] };
		this.touch();
	}

	requestEyedropper(targetId: string) {
		this.toolBeforeEyedropper = this.activeTool;
		this.eyedropperRequest = targetId;
		this.activeTool = 'eyedropper';
	}

	sampleColor(color: string) {
		this.foregroundColor = color;
		this.eyedropperRequest = null;
		this.activeTool = this.toolBeforeEyedropper;
	}

	enterPreview() {
		this.animationPreviewBeforePreview = this.animationPreview;
		this.timelineBeforePreview = this.timelineOpen;
		this.previewMode = true;
		this.timelineOpen = false;
		this.selectedKeyframe = null;
		this.clickTriggerStarts = {};
		this.playAnimations(true);
	}

	/**
	 * Fires every click-triggered animation bound to `sourceId` (the clicked
	 * node, or one of its ancestors in the hit chain). Each target restarts
	 * on its own clock at the current playhead. Returns true when at least
	 * one animation fired.
	 */
	fireClickTriggers(sourceIds: string[]): boolean {
		let fired = false;
		for (const sourceId of sourceIds) {
			for (const targetId of this.clickTriggersBySource.get(sourceId) ?? []) {
				this.clickTriggerStarts = {
					...this.clickTriggerStarts,
					[targetId]: this.playhead,
				};
				fired = true;
			}
		}
		return fired;
	}

	/** Whether a click on this node (or a click target inside it) starts anything. */
	hasClickTrigger(sourceId: string): boolean {
		if (this.clickTriggersBySource.has(sourceId)) return true;
		const visit = (node: UINode): boolean =>
			this.clickTriggersBySource.has(node.id) || node.children.some(visit);
		const node = this.findNode(sourceId);
		return node ? visit(node) : false;
	}

	/** Clears fired click animations back to their resting state. */
	resetClickTriggers() {
		if (Object.keys(this.clickTriggerStarts).length > 0) {
			this.clickTriggerStarts = {};
		}
	}

	/** Flattens a node tree into a name/id list for trigger-target pickers. */
	flattenNodes(list: UINode[] = this.nodes, depth = 0): Array<{ id: string; label: string }> {
		const out: Array<{ id: string; label: string }> = [];
		for (const node of list) {
			out.push({ id: node.id, label: `${'— '.repeat(depth)}${node.name || node.type}` });
			out.push(...this.flattenNodes(node.children, depth + 1));
		}
		return out;
	}

	exitPreview() {
		this.previewMode = false;
		this.timelineOpen = this.timelineBeforePreview;
		this.playhead = 0;
		if (this.animationPreviewBeforePreview) this.playAnimations(true);
		else this.pauseAnimations();
	}

	togglePreview() {
		if (this.previewMode) this.exitPreview();
		else this.enterPreview();
	}

	toggleTimeline() {
		this.timelineOpen = !this.timelineOpen;
		if (!this.timelineOpen) {
			this.pauseAnimations();
			this.selectedKeyframe = null;
		}
	}

	playAnimations(restart = false) {
		if (restart || this.playhead >= this.animationDuration - 1) this.playhead = 0;
		if (typeof window === 'undefined') {
			this.animationPreview = true;
			return;
		}
		this.animationPreview = true;
		this.runPlaybackClock();
	}

	pauseAnimations() {
		this.animationPreview = false;
		this.stopPlaybackClock();
	}

	toggleAnimations() {
		if (this.animationPreview) this.pauseAnimations();
		else this.playAnimations();
	}

	restartAnimations() {
		this.playhead = 0;
		this.clickTriggerStarts = {};
		this.playAnimations(true);
	}

	seekAnimation(ms: number) {
		const limit = Math.max(this.animationDuration, 0);
		const safeMs = Number.isFinite(ms) ? ms : 0;
		this.playhead = Math.min(limit, Math.max(0, Math.round(safeMs)));
		if (this.animationPreview) this.playbackLast = performance.now();
	}

	private stopPlaybackClock() {
		if (this.playbackFrame) cancelAnimationFrame(this.playbackFrame);
		this.playbackFrame = 0;
	}

	private runPlaybackClock() {
		this.stopPlaybackClock();
		this.playbackLast = performance.now();
		const tick = (now: number) => {
			if (!this.animationPreview) {
				this.playbackFrame = 0;
				return;
			}
			const delta = Math.min(100, Math.max(0, now - this.playbackLast));
			this.playbackLast = now;
			const next = this.playhead + delta * this.animationSpeed;
			const limit = this.animationDuration;
			if (
				!this.previewMode &&
				!this.loopPlayback &&
				!this.hasLoopingAnimation &&
				next >= limit
			) {
				this.playhead = limit;
				this.animationPreview = false;
				this.playbackFrame = 0;
				return;
			}
			this.playhead = next;
			this.playbackFrame = requestAnimationFrame(tick);
		};
		this.playbackFrame = requestAnimationFrame(tick);
	}

	/** Updates a clip's delay/duration, coalescing a drag into one undo step. */
	setAnimationTiming(nodeId: string, delay: number, duration: number) {
		const node = this.findNode(nodeId);
		if (!node?.animation) return;
		const safeDelay = Number.isFinite(delay) ? delay : 0;
		const safeDuration = Number.isFinite(duration) ? duration : 50;
		const nextDelay = Math.round(Math.min(60_000, Math.max(0, safeDelay)));
		const nextDuration = Math.round(Math.min(60_000, Math.max(50, safeDuration)));
		if (node.animation.delay === nextDelay && node.animation.duration === nextDuration) {
			return;
		}
		if (!this.animationGestureActive) {
			this.recordHistory(false, `animation:${nodeId}`);
		}
		node.animation.delay = nextDelay;
		node.animation.duration = nextDuration;
		if (node.animation.tracks) {
			clampKeyframeTimes(node.animation);
			syncUnifiedKeyframes(node.animation);
			// Clamping can merge away the keyframe that was selected.
			this.sanitizeSelectedKeyframe();
		}
		this.touch();
	}

	openTimeline(nodeId?: string) {
		this.timelineOpen = true;
		if (nodeId) this.timelineFocusId = nodeId;
	}

	/** Converts a preset animation into editable property tracks. */
	convertToKeyframes(nodeId: string) {
		if (this.isNodeLocked(nodeId)) return;
		const animation = this.findNode(nodeId)?.animation;
		if (!animation || hasAnimationTracks(animation)) return;
		this.recordHistory(true);
		animation.tracks = presetTracks(animation);
		syncUnifiedKeyframes(animation);
		this.sanitizeSelectedKeyframe();
		this.touch();
	}

	/** Adds a keyframe and returns its id. Converts the preset on first use. */
	addKeyframe(
		nodeId: string,
		property: AnimationProperty,
		time: number,
		value?: number,
		easing?: AnimationEasing
	): string | null {
		if (this.isNodeLocked(nodeId)) return null;
		const animation = this.findNode(nodeId)?.animation;
		if (!animation) return null;
		this.recordHistory(true);
		if (!hasAnimationTracks(animation)) {
			animation.tracks = presetTracks(animation);
		}
		const tracks = animation.tracks ?? {};
		animation.tracks = tracks;
		const track = (tracks[property] ??= []);
		const safeTime = Number.isFinite(time) ? time : 0;
		const nextTime = Math.round(
			Math.min(animation.duration, Math.max(0, safeTime))
		);
		const existing = track.find(
			(keyframe) => Math.abs(keyframe.time - nextTime) <= 1
		);
		if (existing) {
			if (value !== undefined) {
				existing.value = clampAnimationValue(property, value);
			}
			if (easing !== undefined) {
				existing.easing = easing;
			}
			syncUnifiedKeyframes(animation);
			this.touch();
			return existing.id;
		}
		const keyframe: AnimationKeyframe = {
			id: createKeyframeId(),
			time: nextTime,
			value: clampAnimationValue(
				property,
				value ?? sampleAnimationProperty(animation, property, nextTime)
			),
			easing: easing ?? animation.easing,
		};
		track.push(keyframe);
		track.sort((a, b) => a.time - b.time);
		syncUnifiedKeyframes(animation);
		this.touch();
		return keyframe.id;
	}

	updateKeyframe(
		nodeId: string,
		property: AnimationProperty,
		keyframeId: string,
		patch: Partial<Pick<AnimationKeyframe, 'time' | 'value' | 'easing'>>
	) {
		if (this.isNodeLocked(nodeId)) return;
		const animation = this.findNode(nodeId)?.animation;
		const track = animation?.tracks?.[property];
		const keyframe = track?.find((item) => item.id === keyframeId);
		if (!animation || !track || !keyframe) return;
		const safePatchTime =
			patch.time !== undefined && Number.isFinite(patch.time)
				? patch.time
				: undefined;
		const nextTime =
			safePatchTime === undefined
				? keyframe.time
				: Math.round(
						Math.min(animation.duration, Math.max(0, safePatchTime))
					);
		const nextValue =
			patch.value === undefined
				? keyframe.value
				: clampAnimationValue(property, patch.value);
		const nextEasing = patch.easing ?? keyframe.easing;
		if (
			nextTime === keyframe.time &&
			nextValue === keyframe.value &&
			nextEasing === keyframe.easing
		) {
			return;
		}
		if (!this.animationGestureActive) {
			this.recordHistory(false, `keyframe:${keyframeId}`);
		}
		keyframe.time = nextTime;
		keyframe.value = nextValue;
		keyframe.easing = nextEasing;
		track.sort((a, b) => a.time - b.time);
		for (let index = track.length - 1; index > 0; index--) {
			if (track[index].time === track[index - 1].time) {
				track.splice(
					track[index].id === keyframeId ? index - 1 : index,
					1
				);
			}
		}
		syncUnifiedKeyframes(animation);
		this.sanitizeSelectedKeyframe();
		this.touch();
	}

	removeKeyframe(nodeId: string, property: AnimationProperty, keyframeId: string) {
		if (this.isNodeLocked(nodeId)) return;
		const animation = this.findNode(nodeId)?.animation;
		const track = animation?.tracks?.[property];
		if (!animation || !track || track.length <= 1) return;
		const index = track.findIndex((item) => item.id === keyframeId);
		if (index < 0) return;
		this.recordHistory(true);
		track.splice(index, 1);
		if (track.length === 0 && animation.tracks) {
			delete animation.tracks[property];
		}
		if (this.selectedKeyframe?.id === keyframeId) {
			this.selectedKeyframe = null;
		}
		syncUnifiedKeyframes(animation);
		this.sanitizeSelectedKeyframe();
		this.touch();
	}

	/** Duplicates an existing keyframe with an offset time (default +100ms clamped). */
	duplicateKeyframe(
		nodeId: string,
		property: AnimationProperty,
		keyframeId: string,
		offsetMs = 100
	): string | null {
		if (this.isNodeLocked(nodeId)) return null;
		const animation = this.findNode(nodeId)?.animation;
		const track = animation?.tracks?.[property];
		const keyframe = track?.find((item) => item.id === keyframeId);
		if (!animation || !track || !keyframe) return null;
		let targetTime = Math.min(animation.duration, keyframe.time + offsetMs);
		if (track.some((k) => Math.abs(k.time - targetTime) <= 1)) {
			targetTime = Math.max(0, keyframe.time - offsetMs);
		}
		if (track.some((k) => Math.abs(k.time - targetTime) <= 1)) {
			targetTime = Math.min(animation.duration, Math.round(keyframe.time + offsetMs / 2));
		}
		if (track.some((k) => Math.abs(k.time - targetTime) <= 1)) {
			targetTime = Math.max(0, Math.round(keyframe.time - offsetMs / 2));
		}
		if (track.some((k) => Math.abs(k.time - targetTime) <= 1)) {
			// Every preferred slot is taken. Find the closest free timestamp
			// instead of falling through to addKeyframe, which would overwrite
			// an unrelated keyframe at the occupied time.
			let bestDistance = Infinity;
			for (let time = 0; time <= animation.duration; time++) {
				if (track.some((k) => Math.abs(k.time - time) <= 1)) continue;
				const distance = Math.abs(time - (keyframe.time + offsetMs));
				if (distance < bestDistance) {
					bestDistance = distance;
					targetTime = time;
				}
			}
			if (bestDistance === Infinity) return null;
		}
		return this.addKeyframe(nodeId, property, targetTime, keyframe.value, keyframe.easing);
	}

	/** Marks the start of a timeline drag so the whole gesture is one undo step. */
	beginAnimationGesture() {
		if (this.animationGestureActive) return;
		this.recordHistory(true);
		this.animationGestureActive = true;
	}

	endAnimationGesture() {
		this.animationGestureActive = false;
		this.endHistoryGesture();
	}

	private animatedNodesInOrder(): UINode[] {
		const animated: UINode[] = [];
		const visit = (list: UINode[]) => {
			for (const node of list) {
				if (!node.visible) continue;
				if (node.animation?.enabled) animated.push(node);
				if (node.children.length > 0) visit(node.children);
			}
		};
		visit(this.nodes);
		return animated;
	}

	private animationTargets(): UINode[] {
		const animated = this.animatedNodesInOrder();
		// A single selection is the common case while editing one clip, so the
		// sequence tools fall back to every animated layer unless several are
		// explicitly selected.
		if (this.selectedIds.length < 2) return animated;
		return animated.filter((node) => this.selectedIds.includes(node.id));
	}

	/** Sequences selected (or all) animated layers by delaying each one. */
	staggerAnimations(step = 100) {
		const targets = this.animationTargets();
		if (targets.length < 2) return;
		this.recordHistory(true);
		const gap = Math.max(0, Math.round(Number.isFinite(step) ? step : 100));
		targets.forEach((node, index) => {
			if (node.animation) node.animation.delay = index * gap;
		});
		this.touch();
	}

	/** Sets every selected (or all) animated layer to start at time zero. */
	alignAnimationStarts() {
		const targets = this.animationTargets();
		if (targets.length === 0) return;
		this.recordHistory(true);
		for (const node of targets) {
			if (node.animation) node.animation.delay = 0;
		}
		this.touch();
	}

	selectNode(id: string | null, additive = false) {
		if (!id) {
			if (!additive) {
				this.selectedId = null;
				this.selectedIds = [];
			}
			return;
		}
		if (!additive) {
			this.selectedId = id;
			this.selectedIds = [id];
			return;
		}
		if (this.selectedIds.includes(id)) {
			const next = this.selectedIds.filter((selected) => selected !== id);
			this.selectedIds = next;
			this.selectedId = next[next.length - 1] ?? null;
		} else {
			this.selectedIds = [...this.selectedIds, id];
			this.selectedId = id;
		}
	}

	clearSelection() {
		this.selectedId = null;
		this.selectedIds = [];
	}

	setSelection(ids: string[], primary: string | null = null) {
		const unique = [...new Set(ids)].filter((id) => Boolean(this.findNode(id)));
		this.selectedIds = unique;
		this.selectedId =
			primary && unique.includes(primary)
				? primary
				: (unique[unique.length - 1] ?? null);
	}

	get selectedNodes(): UINode[] {
		return this.selectedIds
			.map((id) => this.findNode(id))
			.filter((node): node is UINode => node !== null);
	}

	get selectionCount(): number {
		return this.selectedIds.length;
	}

	/** Selected nodes whose ancestors are not also selected, in paint order. */
	topLevelSelectedNodes(): UINode[] {
		const selected = new Set(this.selectedIds);
		const result: UINode[] = [];
		const walk = (list: UINode[]) => {
			for (const node of list) {
				if (selected.has(node.id)) result.push(node);
				else walk(node.children);
			}
		};
		walk(this.nodes);
		return result;
	}

	/**
	 * Ancestors from the node's parent up to the root, i.e. the order their
	 * transforms compose when the renderer draws the node.
	 */
	private ancestorChainOf(nodeId: string): UINode[] {
		const chain: UINode[] = [];
		let current = this.findParent(nodeId)?.parent ?? null;
		while (current) {
			chain.push(current);
			current = this.findParent(current.id)?.parent ?? null;
		}
		return chain;
	}

	/** Rotates a point around a node's centre, in that node's parent space. */
	private rotateAroundNode(node: UINode, px: number, py: number): { x: number; y: number } {
		const rotation = node.transform.rotation ?? 0;
		if (!rotation) return { x: px, y: py };
		const cx = node.transform.x + node.transform.width / 2;
		const cy = node.transform.y + node.transform.height / 2;
		const radians = (rotation * Math.PI) / 180;
		const dx = px - cx;
		const dy = py - cy;
		return {
			x: cx + dx * Math.cos(radians) - dy * Math.sin(radians),
			y: cy + dx * Math.sin(radians) + dy * Math.cos(radians),
		};
	}

	/**
	 * Maps a world point into a parent's local frame by undoing the rotations
	 * of the parent and all of its ancestors (outermost first). Used when a
	 * child is created inside a rotated container so it appears where drawn.
	 */
	worldToParentLocal(parentId: string | null, x: number, y: number): { x: number; y: number } {
		const parent = parentId ? this.findNode(parentId) : null;
		if (!parent) return { x, y };
		const chain = [parent, ...this.ancestorChainOf(parentId!)].reverse();
		let point = { x, y };
		for (const node of chain) {
			const rotation = node.transform.rotation ?? 0;
			if (!rotation) continue;
			const cx = node.transform.x + node.transform.width / 2;
			const cy = node.transform.y + node.transform.height / 2;
			const radians = (-rotation * Math.PI) / 180;
			const dx = point.x - cx;
			const dy = point.y - cy;
			point = {
				x: cx + dx * Math.cos(radians) - dy * Math.sin(radians),
				y: cy + dx * Math.sin(radians) + dy * Math.cos(radians),
			};
		}
		return point;
	}

	/** Maps a point from a node's local (unrotated) frame to world space. */
	worldPointOf(nodeId: string, localX: number, localY: number): { x: number; y: number } | null {
		const node = this.findNode(nodeId);
		if (!node) return null;
		let point = this.rotateAroundNode(node, localX, localY);
		for (const ancestor of this.ancestorChainOf(nodeId)) {
			point = this.rotateAroundNode(ancestor, point.x, point.y);
		}
		return point;
	}

	/** World-space axis-aligned bounds of one node, including rotations. */
	worldBoundsOf(nodeId: string): Bounds | null {
		const node = this.findNode(nodeId);
		if (!node) return null;
		const { x, y, width, height } = node.transform;
		const corners = [
			[x, y],
			[x + width, y],
			[x + width, y + height],
			[x, y + height],
		];
		let minX = Infinity;
		let minY = Infinity;
		let maxX = -Infinity;
		let maxY = -Infinity;
		for (const [cornerX, cornerY] of corners) {
			const point = this.worldPointOf(nodeId, cornerX, cornerY);
			if (!point) continue;
			minX = Math.min(minX, point.x);
			minY = Math.min(minY, point.y);
			maxX = Math.max(maxX, point.x);
			maxY = Math.max(maxY, point.y);
		}
		if (!Number.isFinite(minX)) return null;
		return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
	}

	/** World-space corners of a node, including its own and ancestor rotations. */
	private worldCornersOf(nodeId: string): { x: number; y: number }[] | null {
		const node = this.findNode(nodeId);
		if (!node) return null;
		const { x, y, width, height } = node.transform;
		const corners: { x: number; y: number }[] = [];
		for (const [localX, localY] of [
			[x, y],
			[x + width, y],
			[x + width, y + height],
			[x, y + height],
		]) {
			const point = this.worldPointOf(nodeId, localX, localY);
			if (!point) return null;
			corners.push(point);
		}
		return corners;
	}

	/** Separating-axis test between an axis-aligned rect and a convex quad. */
	private quadIntersectsRect(quad: { x: number; y: number }[], rect: Bounds): boolean {
		const rectCorners = [
			{ x: rect.x, y: rect.y },
			{ x: rect.x + rect.width, y: rect.y },
			{ x: rect.x + rect.width, y: rect.y + rect.height },
			{ x: rect.x, y: rect.y + rect.height },
		];
		const axes = [
			{ x: 1, y: 0 },
			{ x: 0, y: 1 },
		];
		for (let index = 0; index < quad.length; index++) {
			const a = quad[index];
			const b = quad[(index + 1) % quad.length];
			axes.push({ x: -(b.y - a.y), y: b.x - a.x });
		}
		const project = (points: { x: number; y: number }[], axis: { x: number; y: number }) => {
			let min = Infinity;
			let max = -Infinity;
			for (const point of points) {
				const value = point.x * axis.x + point.y * axis.y;
				min = Math.min(min, value);
				max = Math.max(max, value);
			}
			return { min, max };
		};
		for (const axis of axes) {
			if (axis.x === 0 && axis.y === 0) continue;
			const a = project(rectCorners, axis);
			const b = project(quad, axis);
			if (a.max < b.min || b.max < a.min) return false;
		}
		return true;
	}

	/** Bounds in the selected nodes' shared parent frame (no ancestor transforms). */
	private parentSpaceBoundsOf(nodes: UINode[]): Bounds | null {
		if (nodes.length === 0) return null;
		let minX = Infinity;
		let minY = Infinity;
		let maxX = -Infinity;
		let maxY = -Infinity;
		for (const node of nodes) {
			const { x, y, width, height } = node.transform;
			const corners = [
				[x, y],
				[x + width, y],
				[x + width, y + height],
				[x, y + height],
			];
			for (const [cornerX, cornerY] of corners) {
				const point = this.rotateAroundNode(node, cornerX, cornerY);
				minX = Math.min(minX, point.x);
				minY = Math.min(minY, point.y);
				maxX = Math.max(maxX, point.x);
				maxY = Math.max(maxY, point.y);
			}
		}
		if (!Number.isFinite(minX)) return null;
		return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
	}

	/** Moves a node by a world-space delta while keeping its local rotation. */
	private moveNodeByWorld(node: UINode, dx: number, dy: number) {
		if (dx === 0 && dy === 0) return;
		const parentRotation = this.rotationFromRootTo(this.findParent(node.id)?.parent?.id ?? null);
		const radians = (-parentRotation * Math.PI) / 180;
		const localDx = dx * Math.cos(radians) - dy * Math.sin(radians);
		const localDy = dx * Math.sin(radians) + dy * Math.cos(radians);
		this.offsetSubtree(node, localDx, localDy);
	}

	private boundsOf(nodes: UINode[]): Bounds | null {
		if (nodes.length === 0) return null;
		let minX = Infinity;
		let minY = Infinity;
		let maxX = -Infinity;
		let maxY = -Infinity;
		for (const node of nodes) {
			const bounds = this.worldBoundsOf(node.id);
			if (!bounds) continue;
			minX = Math.min(minX, bounds.x);
			minY = Math.min(minY, bounds.y);
			maxX = Math.max(maxX, bounds.x + bounds.width);
			maxY = Math.max(maxY, bounds.y + bounds.height);
		}
		if (!Number.isFinite(minX)) return null;
		return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
	}

	selectionBounds(): Bounds | null {
		return this.boundsOf(this.topLevelSelectedNodes());
	}

	hasLockedAncestor(id: string): boolean {
		let location = this.findParent(id);
		while (location?.parent) {
			if (location.parent.locked) return true;
			location = this.findParent(location.parent.id);
		}
		return false;
	}

	isNodeLocked(nodeOrId: string | UINode): boolean {
		const id = typeof nodeOrId === 'string' ? nodeOrId : nodeOrId.id;
		const node = typeof nodeOrId === 'string' ? this.findNode(nodeOrId) : nodeOrId;
		if (!node) return false;
		if (node.locked) return true;
		return this.hasLockedAncestor(id);
	}

	/**
	 * The nearest ancestor (or the node itself) that carries the lock flag.
	 * A child of a locked container cannot unlock itself, so canvas context
	 * actions need to target this ancestor instead of the hit child.
	 */
	lockedAncestorOf(nodeOrId: string | UINode): UINode | null {
		const id = typeof nodeOrId === 'string' ? nodeOrId : nodeOrId.id;
		const node = typeof nodeOrId === 'string' ? this.findNode(nodeOrId) : nodeOrId;
		if (!node) return null;
		if (node.locked) return node;
		let location = this.findParent(id);
		while (location?.parent) {
			if (location.parent.locked) return location.parent;
			location = this.findParent(location.parent.id);
		}
		return null;
	}

	setNodeLocked(id: string, locked: boolean) {
		const node = this.findNode(id);
		if (!node) return;
		if (this.hasLockedAncestor(id)) return;
		if (node.locked === locked) return;
		this.recordHistory(true);
		node.locked = locked;
		this.touch();
	}

	toggleNodeLock(id: string) {
		const node = this.findNode(id);
		if (!node) return;
		if (this.hasLockedAncestor(id)) return;
		this.setNodeLocked(id, !node.locked);
	}

	selectAll() {
		this.setSelection(
			this.nodes.filter((node) => node.visible && !this.isNodeLocked(node)).map((node) => node.id)
		);
	}

	selectInRect(
		rect: { x: number; y: number; width: number; height: number },
		additive = false
	) {
		const hits: string[] = [];
		// Walk the whole tree: nested layers are directly selectable by clicking,
		// so marquee must reach them too. Hidden and locked subtrees are skipped,
		// matching what the renderer draws and what the user can edit.
		const visit = (list: UINode[]) => {
			for (const node of list) {
				if (!node.visible || this.isNodeLocked(node)) continue;
				const corners = this.worldCornersOf(node.id);
				if (corners && this.quadIntersectsRect(corners, rect)) hits.push(node.id);
				visit(node.children);
			}
		};
		visit(this.nodes);
		if (additive) {
			this.setSelection([...this.selectedIds, ...hits], hits[hits.length - 1] ?? this.selectedId);
		} else {
			this.setSelection(hits);
		}
	}

	isDescendant(ancestorId: string, nodeId: string): boolean {
		let location = this.findParent(nodeId);
		while (location?.parent) {
			if (location.parent.id === ancestorId) return true;
			location = this.findParent(location.parent.id);
		}
		return false;
	}

	/**
	 * Resolves the selection target on the canvas when a node inside
	 * a group hierarchy is clicked/hit.
	 *
	 * - If the node has ancestor groups that are not active (selected or
	 *   containing the current selection), returns the outermost inactive group
	 *   (1st click selects the group).
	 * - If all ancestor groups are already active, returns hitNode
	 *   (2nd click selects the child element).
	 */
	resolveGroupClickTarget(hitNode: UINode): UINode {
		const chain: UINode[] = [];
		let current: UINode | null = hitNode;
		while (current) {
			chain.unshift(current);
			const loc = this.findParent(current.id);
			current = loc?.parent ?? null;
		}

		const groupAncestors = chain.slice(0, -1).filter((node) => node.group === true);
		if (groupAncestors.length === 0) return hitNode;

		for (const group of groupAncestors) {
			const isGroupActive =
				this.selectedIds.includes(group.id) ||
				this.selectedIds.some((selectedId) => this.isDescendant(group.id, selectedId));
			if (!isGroupActive) {
				return group;
			}
		}

		return hitNode;
	}

	/** Adds a node using the current selection as the target container. */
	addNodeSmart(type: NodeType): UINode {
		const selected = this.selectedNode;
		let parentId: string | undefined;

		if (selected) {
			if ((selected.type === 'panel' || selected.type === 'frame') && !this.isNodeLocked(selected)) {
				parentId = selected.id;
			} else {
				const parent = this.findParent(selected.id)?.parent;
				if ((parent?.type === 'panel' || parent?.type === 'frame') && !this.isNodeLocked(parent)) {
					parentId = parent.id;
				}
			}
		}

		return this.addNode(type, parentId);
	}

	/**
	 * Resolves where a new node may be inserted. A locked parent (directly or
	 * through an ancestor) is skipped in favour of its nearest unlocked
	 * ancestor, so insertion never silently falls back to the document root.
	 */
	private resolveInsertParent(parentId?: string | null): UINode | null {
		let current = parentId ? this.findNode(parentId) : null;
		while (current) {
			if (!this.isNodeLocked(current)) return current;
			current = this.findParent(current.id)?.parent ?? null;
		}
		return null;
	}

	/** Creates a node with explicit bounds, used by the canvas drawing tools. */
	addNodeAt(
		type: NodeType,
		bounds: { x: number; y: number; width: number; height: number },
		parentId?: string | null
	): UINode {
		this.recordHistory(true);
		const node = createNode(type);
		const baseX = node.transform.x;
		const baseY = node.transform.y;
		const targetX = Math.round(bounds.x);
		const targetY = Math.round(bounds.y);
		const width = Math.max(1, Math.round(bounds.width));
		const height = Math.max(1, Math.round(bounds.height));
		node.transform.width = width;
		node.transform.height = height;

		const parent = this.resolveInsertParent(parentId);
		if (parent) {
			// bounds are in world space; the renderer applies each ancestor's
			// rotation, so convert the centre into the parent's local frame.
			const centre = this.worldToParentLocal(parent.id, targetX + width / 2, targetY + height / 2);
			this.offsetSubtree(node, centre.x - width / 2 - baseX, centre.y - height / 2 - baseY);
			parent.children.push(node);
		} else {
			this.offsetSubtree(node, targetX - baseX, targetY - baseY);
			this.nodes.push(node);
		}

		this.selectNode(node.id);
		this.touch();
		return node;
	}

	/** Finds the deepest visible panel/frame containing a world point. */
	findContainerAt(x: number, y: number): UINode | null {
		const visit = (list: UINode[]): UINode | null => {
			for (let index = list.length - 1; index >= 0; index--) {
				const node = list[index];
				if (!node.visible || this.isNodeLocked(node)) continue;
				const deeper = visit(node.children);
				if (deeper) return deeper;
				if (node.type === 'panel' || node.type === 'frame') {
					// World bounds keep rotated containers and their ancestors correct.
					const bounds = this.worldBoundsOf(node.id);
					if (
						bounds &&
						x >= bounds.x &&
						x <= bounds.x + bounds.width &&
						y >= bounds.y &&
						y <= bounds.y + bounds.height
					) {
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
		if (this.selectedId && !this.isNodeLocked(this.selectedId)) {
			this.alignNode(this.selectedId, horizontal, vertical, relativeTo);
		}
	}

	orderSelected(action: 'forward' | 'backward' | 'front' | 'back') {
		if (!this.selectedId || this.isNodeLocked(this.selectedId)) return;
		if (action === 'forward') this.bringForward(this.selectedId);
		else if (action === 'backward') this.sendBackward(this.selectedId);
		else if (action === 'front') this.bringToFront(this.selectedId);
		else this.sendToBack(this.selectedId);
	}

	/** Z-order action across the whole selection, preserving relative order. */
	orderSelection(action: 'forward' | 'backward' | 'front' | 'back') {
		const selected = this.topLevelSelectedNodes().filter((node) => !this.isNodeLocked(node));
		if (selected.length === 0) return;
		if (selected.length === 1) {
			this.orderSelected(action);
			return;
		}

		const lists = new Map<UINode[], Set<string>>();
		for (const node of selected) {
			const location = this.findParent(node.id);
			const list = location?.parent ? location.parent.children : this.nodes;
			let ids = lists.get(list);
			if (!ids) {
				ids = new Set<string>();
				lists.set(list, ids);
			}
			ids.add(node.id);
		}

		this.recordHistory(true);
		for (const [list, ids] of lists) {
			if (action === 'front' || action === 'back') {
				const moved = list.filter((node) => ids.has(node.id));
				for (const node of moved) list.splice(list.indexOf(node), 1);
				if (action === 'front') list.push(...moved);
				else list.unshift(...moved);
			} else if (action === 'forward') {
				for (let index = list.length - 2; index >= 0; index--) {
					if (ids.has(list[index].id) && !ids.has(list[index + 1].id)) {
						const [node] = list.splice(index, 1);
						list.splice(index + 1, 0, node);
					}
				}
			} else {
				for (let index = 1; index < list.length; index++) {
					if (ids.has(list[index].id) && !ids.has(list[index - 1].id)) {
						const [node] = list.splice(index, 1);
						list.splice(index - 1, 0, node);
					}
				}
			}
		}
		this.touch();
	}

	/** Locks the selection when any node is unlocked, otherwise unlocks it. */
	toggleSelectionLock() {
		const nodes = this.topLevelSelectedNodes().filter((node) => !this.hasLockedAncestor(node.id));
		if (nodes.length === 0) return;
		const unlock = nodes.every((node) => node.locked);
		this.recordHistory(true);
		for (const node of nodes) node.locked = !unlock;
		this.touch();
	}

	moveNode(id: string, x: number, y: number) {
		const node = this.findNode(id);
		if (!node || this.isNodeLocked(node) || !Number.isFinite(x) || !Number.isFinite(y)) return;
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
		const isAncestorLocked = this.hasLockedAncestor(id);
		const isLocked = target.locked || isAncestorLocked;

		if (isLocked) {
			// A locked node (or child of locked ancestor) only permits toggling visibility,
			// or unlocking if the lock is directly on this node (not inherited from ancestor).
			let changed = false;
			const createReadonlyProxy = <T extends object>(targetObj: T): T => {
				return new Proxy(targetObj, {
					get(obj, prop) {
						const val = Reflect.get(obj, prop);
						if (typeof val === 'object' && val !== null) {
							return createReadonlyProxy(val);
						}
						return val;
					},
					set() {
						return true;
					}
				});
			};

			const proxy = new Proxy(target, {
				get(obj, prop) {
					if (prop === 'visible' || (prop === 'locked' && !isAncestorLocked)) {
						return Reflect.get(obj, prop);
					}
					const val = Reflect.get(obj, prop);
					if (typeof val === 'object' && val !== null) {
						return createReadonlyProxy(val);
					}
					return val;
				},
				set(obj, prop, value) {
					if (prop === 'visible' && typeof value === 'boolean') {
						if (obj.visible !== value) {
							obj.visible = value;
							changed = true;
						}
						return true;
					}
					if (prop === 'locked' && typeof value === 'boolean' && !isAncestorLocked) {
						if (obj.locked !== value) {
							obj.locked = value;
							changed = true;
						}
						return true;
					}
					// Reject any other parameter modifications
					return true;
				}
			});
			// The updater may mutate the allowed fields, so capture the state
			// before it runs; otherwise undo would restore the already-changed
			// visibility/lock value.
			const before = this.snapshotHistory();
			updater(proxy as UINode);
			if (changed) {
				this.pushHistorySnapshot(before);
				this.touch();
			}
			return;
		}

		this.recordHistory(false, `update:${id}`);
		updater(target);
		this.touch();
	}

	addNode(type: NodeType, parentId?: string): UINode {
		this.recordHistory(true);
		const node = createNode(type);

		const parent = this.resolveInsertParent(parentId);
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
			const centre = this.worldToParentLocal(
				parent.id,
				targetX + node.transform.width / 2,
				targetY + node.transform.height / 2
			);
			this.offsetSubtree(
				node,
				centre.x - node.transform.width / 2 - node.transform.x,
				centre.y - node.transform.height / 2 - node.transform.y
			);
			parent.children.push(node);
			this.selectNode(node.id);
			this.touch();
			return node;
		}

		const cascade = (this.nodes.length % 8) * 12;
		this.offsetSubtree(node, cascade, cascade);
		this.nodes.push(node);
		this.selectNode(node.id);
		this.touch();
		return node;
	}

	/**
	 * After ids are removed, click animations pointing at a vanished trigger
	 * source fall back to clicking the animated node itself. `removedIds`
	 * should contain every removed id (subtree included).
	 */
	private repairClickTriggerTargets(removedIds: Set<string>) {
		if (removedIds.size === 0) return;
		const visit = (list: UINode[]) => {
			for (const node of list) {
				const animation = node.animation;
				if (
					animation?.trigger === 'click' &&
					animation.triggerTargetId &&
					removedIds.has(animation.triggerTargetId)
				) {
					delete animation.triggerTargetId;
				}
				visit(node.children);
			}
		};
		visit(this.nodes);
		for (const removedId of removedIds) {
			if (removedId in this.clickTriggerStarts) {
				const next = { ...this.clickTriggerStarts };
				delete next[removedId];
				this.clickTriggerStarts = next;
			}
		}
	}

	private collectSubtreeIds(node: UINode, into: Set<string>) {
		into.add(node.id);
		for (const child of node.children) this.collectSubtreeIds(child, into);
	}

	private removeNodeInternal(id: string, record = true): UINode | null {
		const node = this.findNode(id);
		if (!node || this.isNodeLocked(node)) return null;
		const location = this.findSiblingList(id);
		if (!location) return null;

		const removedIds = new Set<string>();
		this.collectSubtreeIds(node, removedIds);

		if (record) this.recordHistory(true);
		location.list.splice(location.index, 1);
		this.repairClickTriggerTargets(removedIds);
		// Descendants of the removed node may also have been selected.
		this.selectedIds = this.selectedIds.filter(
			(selected) => selected !== id && Boolean(this.findNode(selected))
		);
		if (!this.selectedId || !this.selectedIds.includes(this.selectedId)) {
			this.selectedId = this.selectedIds[this.selectedIds.length - 1] ?? null;
		}
		this.sanitizeSelectedKeyframe();
		if (record) this.touch();
		return node;
	}

	removeNode(id: string) {
		return this.removeNodeInternal(id, true);
	}

	/** Removes every top-level selected node as one undoable step. */
	removeSelected() {
		const nodes = this.topLevelSelectedNodes().filter((node) => !this.isNodeLocked(node));
		if (nodes.length === 0) return;
		this.recordHistory(true);
		for (const node of nodes) this.removeNodeInternal(node.id, false);
		this.clearSelection();
		this.touch();
	}

	/** Detaches a node without recording history or touching selection. */
	private detachNode(id: string): UINode | null {
		const location = this.findSiblingList(id);
		if (!location) return null;
		const [node] = location.list.splice(location.index, 1);
		return node ?? null;
	}

	/** Moves all top-level selected nodes by a delta as one coalesced step. */
	moveSelectedBy(dx: number, dy: number, record = true) {
		if (!Number.isFinite(dx) || !Number.isFinite(dy) || (dx === 0 && dy === 0)) return;
		const nodes = this.topLevelSelectedNodes().filter((node) => !this.isNodeLocked(node));
		if (nodes.length === 0) return;
		const key = nodes
			.map((node) => node.id)
			.sort()
			.join(',');
		if (record) this.recordHistory(false, `move:${key}`);
		for (const node of nodes) this.offsetSubtree(node, dx, dy);
		this.touch();
	}

	/**
	 * Scales the selection from one bounding box to another.
	 * `from` must describe the current selection bounds, `to` the new ones.
	 */
	scaleSelectionTo(from: Bounds, to: Bounds) {
		const nodes = this.topLevelSelectedNodes().filter((node) => !this.isNodeLocked(node));
		if (nodes.length === 0) return;
		if (from.width <= 0 || from.height <= 0) return;
		if (to.width <= 0 || to.height <= 0) return;

		const scaleX = to.width / from.width;
		const scaleY = to.height / from.height;
		const key = nodes
			.map((node) => node.id)
			.sort()
			.join(',');
		this.recordHistory(false, `scale:${key}`);

		// Child coordinates live in the parent's frame, so scaling them around
		// the parent's old origin keeps the relative layout intact.
		const applyScale = (
			node: UINode,
			originOldX: number,
			originOldY: number,
			originNewX: number,
			originNewY: number,
			localScaleX: number,
			localScaleY: number,
			locked: boolean
		) => {
			const oldX = node.transform.x;
			const oldY = node.transform.y;
			const newX = originNewX + (oldX - originOldX) * localScaleX;
			const newY = originNewY + (oldY - originOldY) * localScaleY;
			if (locked) {
				// Locked descendants keep their size but follow the resized parent,
				// otherwise they would drift out of the group.
				this.offsetSubtree(node, newX - oldX, newY - oldY);
				return;
			}
			node.transform.width = Math.max(1, node.transform.width * localScaleX);
			node.transform.height = Math.max(1, node.transform.height * localScaleY);
			node.transform.x = newX;
			node.transform.y = newY;
			for (const child of node.children) {
				applyScale(
					child,
					oldX,
					oldY,
					newX,
					newY,
					localScaleX,
					localScaleY,
					this.isNodeLocked(child)
				);
			}
		};

		for (const node of nodes) {
			const before = this.worldBoundsOf(node.id);
			if (!before) continue;
			const centerBefore = {
				x: before.x + before.width / 2,
				y: before.y + before.height / 2,
			};
			const desiredCenter = {
				x: to.x + (centerBefore.x - from.x) * scaleX,
				y: to.y + (centerBefore.y - from.y) * scaleY,
			};

			// World-axis scaling cannot be represented exactly on a rotated node
			// without shearing. Axis-aligned nodes scale per axis; 90-degree
			// rotations swap axes; other angles use a uniform factor.
			const totalRotation = ((this.rotationFromRootTo(node.id) % 360) + 360) % 360;
			const near = (value: number, target: number) => Math.abs(value - target) < 0.01;
			let localScaleX = scaleX;
			let localScaleY = scaleY;
			if (near(totalRotation, 90) || near(totalRotation, 270)) {
				localScaleX = scaleY;
				localScaleY = scaleX;
			} else if (!near(totalRotation, 0) && !near(totalRotation, 180)) {
				const uniform = Math.sqrt(scaleX * scaleY);
				localScaleX = uniform;
				localScaleY = uniform;
			}

			const oldX = node.transform.x;
			const oldY = node.transform.y;
			node.transform.width = Math.max(1, node.transform.width * localScaleX);
			node.transform.height = Math.max(1, node.transform.height * localScaleY);

			const afterResize = this.worldCenterOf(node.id);
			if (afterResize) {
				this.moveNodeByWorld(
					node,
					desiredCenter.x - afterResize.x,
					desiredCenter.y - afterResize.y
				);
			}

			for (const child of node.children) {
				applyScale(
					child,
					oldX,
					oldY,
					node.transform.x,
					node.transform.y,
					localScaleX,
					localScaleY,
					this.isNodeLocked(child)
				);
			}
		}
		this.touch();
	}

	/** Asks the inspector to focus the text content field of a node. */
	focusTextContent(nodeId: string) {
		const node = this.findNode(nodeId);
		if (!node || node.type !== 'text' || !node.textProps || this.isNodeLocked(node)) return;
		this.selectNode(nodeId);
		this.textContentFocusRequest++;
	}

	/** Asks the layers panel to start renaming a node. */
	requestRename(nodeId: string) {
		if (!this.findNode(nodeId) || this.isNodeLocked(nodeId)) return;
		this.renameRequestId = nodeId;
	}

	/**
	 * World-space centre of a node, accounting for rotated ancestors.
	 * Ancestors are applied outermost first, matching the render order.
	 */
	worldCenterOf(nodeId: string): { x: number; y: number } | null {
		const node = this.findNode(nodeId);
		if (!node) return null;
		let cx = node.transform.x + node.transform.width / 2;
		let cy = node.transform.y + node.transform.height / 2;

		const chain: UINode[] = [];
		let current: UINode = node;
		for (;;) {
			const location = this.findParent(current.id);
			const parent = location?.parent;
			if (!parent) break;
			chain.push(parent);
			current = parent;
		}
		for (const ancestor of chain) {
			const radians = ((ancestor.transform.rotation ?? 0) * Math.PI) / 180;
			if (radians === 0) continue;
			const acx = ancestor.transform.x + ancestor.transform.width / 2;
			const acy = ancestor.transform.y + ancestor.transform.height / 2;
			const dx = cx - acx;
			const dy = cy - acy;
			cx = acx + dx * Math.cos(radians) - dy * Math.sin(radians);
			cy = acy + dx * Math.sin(radians) + dy * Math.cos(radians);
		}
		return { x: cx, y: cy };
	}

	/** Sum of rotations from the root down to (and including) the given node. */
	private rotationFromRootTo(id: string | null): number {
		let rotation = 0;
		let current = id;
		while (current) {
			const node = this.findNode(current);
			if (!node) break;
			rotation += node.transform.rotation ?? 0;
			current = this.findParent(current)?.parent?.id ?? null;
		}
		return rotation;
	}

	/** Clears trigger starts for a pasted/duplicated subtree (new ids). */
	private clearSubtreeTriggerStarts(node: UINode) {
		const ids = new Set<string>();
		this.collectSubtreeIds(node, ids);
		let next: Record<string, number> | null = null;
		for (const id of ids) {
			if (id in this.clickTriggerStarts) {
				next ??= { ...this.clickTriggerStarts };
				delete next[id];
			}
		}
		if (next) this.clickTriggerStarts = next;
	}

	/** Duplicates every top-level selected node and selects the copies. */
	duplicateSelected(offset = 15) {
		const nodes = this.topLevelSelectedNodes().filter((node) => !this.isNodeLocked(node));
		if (nodes.length === 0) return;
		this.recordHistory(true);
		const copies: UINode[] = [];
		for (const node of nodes) {
			const location = this.findParent(node.id);
			const copy = JSON.parse(JSON.stringify(node)) as UINode;
			regenerateNodeIds(copy);
			this.clearSubtreeTriggerStarts(copy);
			copy.name = `${copy.name} (Copy)`;
			if (offset !== 0) this.offsetSubtree(copy, offset, offset);
			if (location?.parent) {
				location.parent.children.splice(location.index + 1, 0, copy);
			} else {
				this.nodes.splice(location ? location.index + 1 : this.nodes.length, 0, copy);
			}
			copies.push(copy);
		}
		this.setSelection(
			copies.map((copy) => copy.id),
			copies[copies.length - 1]?.id ?? null
		);
		this.touch();
	}

	/** Reparents/reorders a node while preserving its absolute coordinates. */
	reparentNode(id: string, parentId: string | null, index: number) {
		const node = this.findNode(id);
		if (!node || this.isNodeLocked(node)) return;
		if (parentId === id) return;
		if (parentId && this.isDescendant(id, parentId)) return;
		if (parentId && this.isNodeLocked(parentId)) return;

		const source = this.findSiblingList(id);
		if (!source) return;
		const targetParent = parentId ? this.findNode(parentId) : null;
		if (parentId && !targetParent) return;
		const targetList = targetParent ? targetParent.children : this.nodes;
		let insertIndex = Math.max(0, Math.min(index, targetList.length));

		const worldBefore = this.worldCenterOf(id);
		const sourceRotation = this.rotationFromRootTo(this.findParent(id)?.parent?.id ?? null);
		const targetRotation = this.rotationFromRootTo(parentId);

		this.recordHistory(true);
		source.list.splice(source.index, 1);
		if (source.list === targetList && source.index < insertIndex) insertIndex -= 1;
		targetList.splice(Math.max(0, Math.min(insertIndex, targetList.length)), 0, node);

		// Local coordinates live in the parent's (possibly rotated) frame. Move
		// the node back to its original world centre and bake the rotation
		// difference into its own transform so reparenting is visually a no-op.
		const worldAfter = this.worldCenterOf(id);
		if (worldBefore && worldAfter) {
			const dx = worldBefore.x - worldAfter.x;
			const dy = worldBefore.y - worldAfter.y;
			const radians = (-targetRotation * Math.PI) / 180;
			const cos = Math.cos(radians);
			const sin = Math.sin(radians);
			this.offsetSubtree(node, dx * cos - dy * sin, dx * sin + dy * cos);
		}
		node.transform.rotation = (node.transform.rotation ?? 0) + sourceRotation - targetRotation;

		this.selectNode(id);
		this.touch();
	}

	/** Selects top-level nodes whose centre falls inside a lasso polygon. */
	selectInPolygon(points: { x: number; y: number }[]): void {
		if (points.length < 3) return;
		const inside = (px: number, py: number) => {
			let hit = false;
			for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
				const a = points[i];
				const b = points[j];
				if (
					a.y > py !== b.y > py &&
					px < ((b.x - a.x) * (py - a.y)) / (b.y - a.y) + a.x
				) hit = !hit;
			}
			return hit;
		};
		const ids = this.nodes
			.filter((node) => {
				if (!node.visible || this.isNodeLocked(node)) return false;
				const center = this.worldCenterOf(node.id);
				if (!center) return false;
				return inside(center.x, center.y);
			})
			.map((node) => node.id);
		this.setSelection(ids, ids[0] ?? null);
	}

	/** Selects nodes that share a node's fill color (magic wand). */
	selectSameColor(nodeId: string): void {
		const source = this.findNode(nodeId);
		if (!source) return;
		const color = source.style.fillColor.slice(0, 7).toLowerCase();
		const ids = this.nodes
			.filter(
				(node) =>
					node.visible &&
					!this.isNodeLocked(node) &&
					node.style.fillColor.slice(0, 7).toLowerCase() === color
			)
			.map((node) => node.id);
		if (ids.length) this.setSelection(ids, ids.includes(nodeId) ? nodeId : ids[0]);
	}

	/** Mirrors selected nodes (and their subtrees) within their own bounds. */
	flipSelection(axis: 'horizontal' | 'vertical') {
		const nodes = this.topLevelSelectedNodes().filter((node) => !this.isNodeLocked(node));
		if (nodes.length === 0) return;
		this.recordHistory(true);
		for (const node of nodes) this.flipSubtree(node, axis);
		this.touch();
	}

	private flipSubtree(
		node: UINode,
		axis: 'horizontal' | 'vertical',
		parent?: { x: number; y: number; width: number; height: number }
	) {
		if (parent) {
			if (axis === 'horizontal') {
				node.transform.x = parent.x + parent.width - node.transform.x - node.transform.width;
			} else {
				node.transform.y = parent.y + parent.height - node.transform.y - node.transform.height;
			}
		}
		// A mirror also negates the rotation angle, otherwise the shape stays
		// tilted the wrong way after the bounding box is mirrored.
		const rotation = node.transform.rotation ?? 0;
		if (rotation) {
			node.transform.rotation = (((360 - (rotation % 360)) % 360) + 360) % 360;
		}

		if (axis === 'horizontal') {
			if (node.textProps) {
				if (node.textProps.textAlign === 'left') node.textProps.textAlign = 'right';
				else if (node.textProps.textAlign === 'right') node.textProps.textAlign = 'left';
			}
			if (node.style.gradient?.angle !== undefined) {
				node.style.gradient.angle = (180 - node.style.gradient.angle + 360) % 360;
			}
			if (node.lineProps) {
				node.lineProps.startX = 100 - node.lineProps.startX;
				node.lineProps.endX = 100 - node.lineProps.endX;
			}
			if (node.triangleProps) {
				node.triangleProps.ax = 100 - node.triangleProps.ax;
				node.triangleProps.bx = 100 - node.triangleProps.bx;
				node.triangleProps.cx = 100 - node.triangleProps.cx;
			}
			if (node.concaveCornerProps) {
				const corner = node.concaveCornerProps.corner;
				node.concaveCornerProps.corner =
					corner === 'topLeft'
						? 'topRight'
						: corner === 'topRight'
							? 'topLeft'
							: corner === 'bottomLeft'
								? 'bottomRight'
								: 'bottomLeft';
			}
		} else {
			if (node.style.gradient?.angle !== undefined) {
				node.style.gradient.angle = (-node.style.gradient.angle + 360) % 360;
			}
			if (node.lineProps) {
				node.lineProps.startY = 100 - node.lineProps.startY;
				node.lineProps.endY = 100 - node.lineProps.endY;
			}
			if (node.triangleProps) {
				node.triangleProps.ay = 100 - node.triangleProps.ay;
				node.triangleProps.by = 100 - node.triangleProps.by;
				node.triangleProps.cy = 100 - node.triangleProps.cy;
			}
			if (node.concaveCornerProps) {
				const corner = node.concaveCornerProps.corner;
				node.concaveCornerProps.corner =
					corner === 'topLeft'
						? 'bottomLeft'
						: corner === 'bottomLeft'
							? 'topLeft'
							: corner === 'topRight'
								? 'bottomRight'
								: 'topRight';
			}
			if (node.textProps) {
				if (node.textProps.verticalAlign === 'top') node.textProps.verticalAlign = 'bottom';
				else if (node.textProps.verticalAlign === 'bottom') node.textProps.verticalAlign = 'top';
			}
		}
		for (const child of node.children) this.flipSubtree(child, axis, node.transform);
	}

	/** Clears rotation on the selected layers. */
	resetTransform() {
		const nodes = this.topLevelSelectedNodes().filter((node) => !this.isNodeLocked(node));
		if (nodes.length === 0) return;
		this.recordHistory(true);
		for (const node of nodes) node.transform.rotation = 0;
		this.touch();
	}

	copyStyle() {
		const node = this.selectedNode;
		if (!node) return;
		this.styleClipboard = JSON.parse(JSON.stringify({ style: node.style, textProps: node.textProps }));
	}

	pasteStyle() {
		if (!this.styleClipboard) return;
		const nodes = this.topLevelSelectedNodes().filter((n) => !this.isNodeLocked(n));
		if (nodes.length === 0) return;
		this.recordHistory(true);
		for (const node of nodes) {
			node.style = JSON.parse(JSON.stringify(this.styleClipboard.style));
			if (node.textProps && this.styleClipboard.textProps) {
				node.textProps = {
					...node.textProps,
					...JSON.parse(JSON.stringify(this.styleClipboard.textProps)),
					content: node.textProps.content,
				};
			}
		}
		this.touch();
	}

	/** Aligns selected nodes to their shared bounds, or to the screen. */
	alignSelection(
		horizontal?: AlignHorizontal,
		vertical?: AlignVertical,
		relativeTo: 'parent' | 'screen' = 'parent'
	) {
		const nodes = this.topLevelSelectedNodes().filter((node) => !this.isNodeLocked(node));
		if (nodes.length < 2) {
			this.alignSelected(horizontal, vertical, relativeTo);
			return;
		}
		const bounds =
			relativeTo === 'screen'
				? {
						x: 0,
						y: 0,
						width: this.scaledResolution.width,
						height: this.scaledResolution.height,
					}
				: this.boundsOf(nodes);
		if (!bounds) return;

		const worldBounds = new Map<string, Bounds>();
		for (const node of nodes) {
			const nodeBounds = this.worldBoundsOf(node.id);
			if (nodeBounds) worldBounds.set(node.id, nodeBounds);
		}
		if (worldBounds.size === 0) return;

		this.recordHistory(true);
		for (const node of nodes) {
			const nodeBounds = worldBounds.get(node.id);
			if (!nodeBounds) continue;
			const newX =
				horizontal === 'left'
					? bounds.x
					: horizontal === 'center'
						? bounds.x + (bounds.width - nodeBounds.width) / 2
						: horizontal === 'right'
							? bounds.x + bounds.width - nodeBounds.width
							: nodeBounds.x;
			const newY =
				vertical === 'top'
					? bounds.y
					: vertical === 'middle'
						? bounds.y + (bounds.height - nodeBounds.height) / 2
						: vertical === 'bottom'
							? bounds.y + bounds.height - nodeBounds.height
							: nodeBounds.y;
			this.moveNodeByWorld(
				node,
				Math.round(newX - nodeBounds.x),
				Math.round(newY - nodeBounds.y)
			);
		}
		this.touch();
	}

	/** Distributes 3+ selected nodes with equal gaps between the outer two. */
	distributeSelection(axis: 'horizontal' | 'vertical') {
		const nodes = this.topLevelSelectedNodes().filter((node) => !this.isNodeLocked(node));
		if (nodes.length < 3) return;
		const entries = nodes
			.map((node) => ({ node, bounds: this.worldBoundsOf(node.id) }))
			.filter(
				(entry): entry is { node: UINode; bounds: Bounds } => entry.bounds !== null
			)
			.sort((a, b) =>
				axis === 'horizontal' ? a.bounds.x - b.bounds.x : a.bounds.y - b.bounds.y
			);
		if (entries.length < 3) return;
		const start = Math.min(
			...entries.map((entry) => (axis === 'horizontal' ? entry.bounds.x : entry.bounds.y))
		);
		const end = Math.max(
			...entries.map((entry) =>
				axis === 'horizontal'
					? entry.bounds.x + entry.bounds.width
					: entry.bounds.y + entry.bounds.height
			)
		);
		const totalSize = entries.reduce(
			(sum, entry) =>
				sum + (axis === 'horizontal' ? entry.bounds.width : entry.bounds.height),
			0
		);
		const gap = (end - start - totalSize) / (entries.length - 1);
		if (!Number.isFinite(gap)) return;

		this.recordHistory(true);
		let cursor = start;
		for (const entry of entries) {
			const current = axis === 'horizontal' ? entry.bounds.x : entry.bounds.y;
			const delta = Math.round(cursor - current);
			this.moveNodeByWorld(
				entry.node,
				axis === 'horizontal' ? delta : 0,
				axis === 'horizontal' ? 0 : delta
			);
			cursor +=
				(axis === 'horizontal' ? entry.bounds.width : entry.bounds.height) + gap;
		}
		this.touch();
	}

	/** Wraps the selection in a transparent frame tagged as a group. */
	groupSelected() {
		const selected = this.topLevelSelectedNodes().filter(
			(node) => !this.isNodeLocked(node)
		);
		if (selected.length === 0) return;

		const firstParent = this.findParent(selected[0].id)?.parent ?? null;
		const sameParent = selected.every(
			(node) => (this.findParent(node.id)?.parent ?? null) === firstParent
		);
		const parent = sameParent ? firstParent : null;
		const parentList = parent ? parent.children : this.nodes;
		const indices = selected
			.map((node) => parentList.indexOf(node))
			.filter((index) => index >= 0);
		const insertIndex =
			sameParent && indices.length > 0 ? Math.min(...indices) : parentList.length;

		// Children are drawn in their parent's coordinate frame, so a group that
		// stays in the shared parent uses that frame's bounds. Mixed-parent
		// selections move to the root and are converted below.
		const bounds = parent ? this.parentSpaceBoundsOf(selected) : this.boundsOf(selected);
		if (!bounds) return;

		this.recordHistory(true);
		const group = createNode('frame');
		group.name = 'Group';
		group.group = true;
		group.clipContent = false;
		group.transform = {
			x: Math.round(bounds.x),
			y: Math.round(bounds.y),
			width: Math.max(1, Math.round(bounds.width)),
			height: Math.max(1, Math.round(bounds.height)),
		};
		group.anchors = { horizontal: 'left', vertical: 'top' };
		group.style.fillType = 'none';
		group.style.fillColor = '#00000000';
		group.style.radius = [0, 0, 0, 0];
		group.style.opacity = 1;
		group.style.border = undefined;
		group.style.shadow = undefined;

		if (parent) {
			for (const node of selected) this.detachNode(node.id);
			for (const node of selected) group.children.push(node);
			parentList.splice(Math.max(0, Math.min(insertIndex, parentList.length)), 0, group);
		} else {
			// Bake each node's inherited rotation and offset it back to its
			// previous world centre, so grouping is visually a no-op. The group
			// must already be in the tree for worldCentreOf() to resolve children.
			const worldCenters = new Map<string, { x: number; y: number }>();
			const inheritedRotations = new Map<string, number>();
			for (const node of selected) {
				const center = this.worldCenterOf(node.id);
				if (center) worldCenters.set(node.id, center);
				inheritedRotations.set(
					node.id,
					this.rotationFromRootTo(this.findParent(node.id)?.parent?.id ?? null)
				);
			}
			parentList.push(group);
			// Mutate the reactive instance stored in the tree, not the raw
			// object created above: `$state` arrays wrap inserted objects.
			const liveGroup = this.findNode(group.id) ?? group;
			for (const node of selected) this.detachNode(node.id);
			for (const node of selected) {
				const rotation = inheritedRotations.get(node.id) ?? 0;
				if (rotation !== 0) {
					node.transform.rotation =
						(((node.transform.rotation ?? 0) + rotation) % 360 + 360) % 360;
				}
				liveGroup.children.push(node);
				const before = worldCenters.get(node.id);
				const after = this.worldCenterOf(node.id);
				if (before && after) {
					this.offsetSubtree(node, before.x - after.x, before.y - after.y);
				}
			}
		}

		this.selectNode(group.id);
		this.touch();
	}

	/** Dissolves selected groups, leaving their children in the parent. */
	ungroupSelected() {
		const groups = this.topLevelSelectedNodes().filter(
			(node) => node.group === true && !this.isNodeLocked(node)
		);
		if (groups.length === 0) return;

		this.recordHistory(true);
		const released: string[] = [];
		for (const group of groups) {
			const location = this.findSiblingList(group.id);
			if (!location) continue;
			const children = [...group.children];
			const rotation = group.transform.rotation ?? 0;
			if (rotation !== 0) {
				const radians = (rotation * Math.PI) / 180;
				const cx = group.transform.x + group.transform.width / 2;
				const cy = group.transform.y + group.transform.height / 2;
				for (const child of children) {
					const childCx = child.transform.x + child.transform.width / 2;
					const childCy = child.transform.y + child.transform.height / 2;
					const dx = childCx - cx;
					const dy = childCy - cy;
					const rotatedCx = cx + dx * Math.cos(radians) - dy * Math.sin(radians);
					const rotatedCy = cy + dx * Math.sin(radians) + dy * Math.cos(radians);
					// Only the direct child changes coordinate frame. Descendants
					// keep their local coordinates: they inherit the baked-in
					// rotation from the child, so offsetting the whole subtree
					// would displace them a second time.
					child.transform.x += rotatedCx - childCx;
					child.transform.y += rotatedCy - childCy;
					child.transform.rotation = (child.transform.rotation ?? 0) + rotation;
				}
			}
			location.list.splice(location.index, 1);
			location.list.splice(location.index, 0, ...children);
			for (const child of children) released.push(child.id);
		}
		this.setSelection(released);
		this.touch();
	}

	duplicateNode(id: string) {
		const node = this.findNode(id);
		if (!node || this.isNodeLocked(node)) return;
		this.recordHistory(true);

		const copy = JSON.parse(JSON.stringify(node)) as UINode;
		regenerateNodeIds(copy);
		copy.name = `${copy.name} (Copy)`;
		this.offsetSubtree(copy, 15, 15);

		const location = this.findParent(id);
		if (location?.parent) {
			location.parent.children.splice(location.index + 1, 0, copy);
		} else {
			this.nodes.splice(location ? location.index + 1 : this.nodes.length, 0, copy);
		}
		this.selectNode(copy.id);
		this.touch();
	}

	// ---------------------------------------------------------------- clipboard

	/** True when at least one selected node can actually be cut/deleted. */
	get hasEditableSelection(): boolean {
		return this.topLevelSelectedNodes().some((node) => !this.isNodeLocked(node));
	}

	get hasClipboard(): boolean {
		return this.clipboard.length > 0;
	}

	get hasStyleClipboard(): boolean {
		return this.styleClipboard !== null;
	}

	async copySelected(nodes = this.topLevelSelectedNodes()): Promise<boolean> {
		if (nodes.length === 0) return false;
		const payload = JSON.stringify({
			kind: 'gl-ui-nodes',
			version: DOCUMENT_VERSION,
			nodes,
			// Remember the originals so pasting a copied container while it is
			// still selected does not nest the copy inside itself.
			sourceIds: nodes.map((node) => node.id),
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
		// Only copy what removeSelected() will actually delete. Otherwise a
		// locked node in a mixed selection is copied but never cut, and pasting
		// silently duplicates it.
		const nodes = this.topLevelSelectedNodes().filter((node) => !this.isNodeLocked(node));
		if (nodes.length === 0) return false;
		const copied = await this.copySelected(nodes);
		if (copied) this.removeSelected();
		return copied;
	}

	async paste(): Promise<boolean> {
		let raw = this.clipboard;
		try {
			const text = await navigator.clipboard?.readText();
			if (text) {
				// Only trust the system clipboard when it actually contains our
				// payload; unrelated text mentioning "gl-ui-node" must not replace
				// the in-memory clipboard and break paste.
				try {
					const candidate = JSON.parse(text) as {
						kind?: unknown;
						nodes?: unknown;
					};
					if (
						candidate &&
						typeof candidate === 'object' &&
						candidate.kind === 'gl-ui-nodes' &&
						Array.isArray(candidate.nodes)
					) {
						raw = text;
					}
				} catch {
					// Not JSON: keep the in-memory clipboard.
				}
			}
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

		const rawSourceIds =
			typeof parsed === 'object' && parsed !== null
				? (parsed as { sourceIds?: unknown }).sourceIds
				: undefined;
		const sourceIds = new Set(
			Array.isArray(rawSourceIds)
				? rawSourceIds.filter((id): id is string => typeof id === 'string')
				: []
		);

		let sources: unknown[];
		if (Array.isArray(parsed)) {
			sources = parsed;
		} else if (typeof parsed === 'object' && parsed !== null && 'nodes' in parsed) {
			const nodes = (parsed as { nodes?: unknown }).nodes;
			sources = Array.isArray(nodes) ? nodes : [];
		} else if (typeof parsed === 'object' && parsed !== null && 'node' in parsed) {
			sources = [(parsed as { node: unknown }).node];
		} else {
			sources = [parsed];
		}

		const ids = collectNodeIds(this.nodes);
		const pasted: UINode[] = [];
		for (const source of sources) {
			const node = normalizeSingleNode(source, ids);
			if (!node) continue;
			collectNodeIds([node], ids);
			pasted.push(node);
		}
		if (pasted.length === 0) return false;

		this.recordHistory(true);
		for (const node of pasted) {
			this.clearSubtreeTriggerStarts(node);
			this.offsetSubtree(node, 12, 12);
		}

		const selected = this.selectedNode;
		// A copied container must not become its own paste target. When the
		// selected frame is one of the copied originals, paste as its sibling
		// (one level up) instead of nesting the duplicate inside it.
		const pasteParent = (candidate: UINode | null): UINode | null => {
			if (!candidate) return null;
			if (!sourceIds.has(candidate.id)) return candidate;
			const upstream = this.findParent(candidate.id)?.parent ?? null;
			if (!upstream || this.isNodeLocked(upstream)) return null;
			return upstream;
		};

		let parent: UINode | null = null;
		if (selected && (selected.type === 'panel' || selected.type === 'frame') && !this.isNodeLocked(selected)) {
			parent = pasteParent(selected);
		} else if (selected) {
			const candidate = this.findParent(selected.id)?.parent;
			if (candidate && (candidate.type === 'panel' || candidate.type === 'frame') && !this.isNodeLocked(candidate)) {
				parent = pasteParent(candidate);
			}
		}

		if (parent) parent.children.push(...pasted);
		else this.nodes.push(...pasted);

		this.setSelection(
			pasted.map((node) => node.id),
			pasted[pasted.length - 1]?.id ?? null
		);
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
		if (!node || this.isNodeLocked(node)) return;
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
		if (!node || this.isNodeLocked(node)) return;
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
		if (!node || this.isNodeLocked(node)) return;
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
				this.offsetSubtree(node, Math.round(dx), 0);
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
				this.offsetSubtree(node, 0, Math.round(dy));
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
		if (this.isNodeLocked(id)) return;
		const location = this.findSiblingList(id);
		if (!location || location.index >= location.list.length - 1) return;
		this.recordHistory(true);
		const [node] = location.list.splice(location.index, 1);
		location.list.splice(location.index + 1, 0, node);
		this.touch();
	}

	sendBackward(id: string) {
		if (this.isNodeLocked(id)) return;
		const location = this.findSiblingList(id);
		if (!location || location.index <= 0) return;
		this.recordHistory(true);
		const [node] = location.list.splice(location.index, 1);
		location.list.splice(location.index - 1, 0, node);
		this.touch();
	}

	bringToFront(id: string) {
		if (this.isNodeLocked(id)) return;
		const location = this.findSiblingList(id);
		if (!location || location.index >= location.list.length - 1) return;
		this.recordHistory(true);
		const [node] = location.list.splice(location.index, 1);
		location.list.push(node);
		this.touch();
	}

	sendToBack(id: string) {
		if (this.isNodeLocked(id)) return;
		const location = this.findSiblingList(id);
		if (!location || location.index <= 0) return;
		this.recordHistory(true);
		const [node] = location.list.splice(location.index, 1);
		location.list.unshift(node);
		this.touch();
	}

	// ---------------------------------------------------------------- documents

	addTemplate(templateId: string) {
		const template = PRESET_TEMPLATES.find((entry) => entry.id === templateId);
		if (!template) return;

		const additions = normalizeNodes(
			JSON.parse(JSON.stringify(template.nodes)),
			collectNodeIds(this.nodes)
		);
		if (additions.length === 0) return;

		this.recordHistory(true);
		this.nodes.push(...additions);
		this.selectedId = additions[0]?.id ?? null;
		this.selectedIds = additions.map((node) => node.id);
		this.touch();
	}

	resetCanvas() {
		this.recordHistory(true);
		clearImageCache();
		this.nodes = [];
		this.selectedId = null;
		this.selectedIds = [];
		this.selectedKeyframe = null;
		this.setDocumentName('Untitled UI');
		this.background = { ...DEFAULT_DOCUMENT_BACKGROUND };
		this.persistentGuides = { x: [], y: [] };
		this.touch();
	}

	/** Empties the canvas while keeping the document name and settings. */
	clearNodes() {
		this.recordHistory(true);
		clearImageCache();
		this.nodes = [];
		this.selectedId = null;
		this.selectedIds = [];
		this.selectedKeyframe = null;
		this.touch();
	}

	/** Renames the document; undoable like other document edits. */
	renameDocument(name: string): void {
		const next = name.trim().slice(0, 80);
		if (!next || next === this.documentName) return;
		this.recordHistory(true);
		this.setDocumentName(next);
		this.touch();
	}

	exportDocument(): GLUIDocument {
		return {
			version: DOCUMENT_VERSION,
			name: this.documentName,
			savedAt: Date.now(),
			resolution: { ...this.resolution },
			guiScale: this.guiScale,
			background: JSON.parse(JSON.stringify(this.background)) as DocumentBackground,
			persistentGuides: JSON.parse(
				JSON.stringify(this.persistentGuides)
			) as { x: number[]; y: number[] },
			nodes: JSON.parse(JSON.stringify(this.nodes)) as UINode[],
		};
	}

	/** Returns an error message, or null on success. */
	loadDocument(raw: unknown, syncSlotName = true): string | null {
		const result = normalizeDocument(raw);
		if (!result.ok) return result.error;
		this.recordHistory(true);
		this.applyDocument(result.document, syncSlotName);
		this.touch();
		return null;
	}

	/** Rotates selected nodes by a delta angle (degrees), e.g. 90 or -90. */
	rotateSelectedBy(delta: number) {
		const nodes = this.topLevelSelectedNodes().filter((node) => !this.isNodeLocked(node));
		if (nodes.length === 0) return;
		this.recordHistory(true);
		for (const node of nodes) {
			const current = node.transform.rotation ?? 0;
			node.transform.rotation = (((current + delta) % 360) + 360) % 360;
		}
		this.touch();
	}

	/** Updates the document background; continuous edits coalesce into one undo step. */
	updateBackground(mutator: (background: DocumentBackground) => void) {
		this.recordHistory(false, 'background');
		mutator(this.background);
		this.touch();
	}

	/** Adjusts opacity for all selected nodes. */
	setSelectedOpacity(opacity: number) {
		const nodes = this.topLevelSelectedNodes().filter((node) => !this.isNodeLocked(node));
		if (nodes.length === 0) return;
		const key = nodes
			.map((node) => node.id)
			.sort()
			.join(',');
		this.recordHistory(false, `opacity:${key}`);
		const safeOpacity = Number.isFinite(opacity) ? opacity : 1;
		const clamped = Math.max(0, Math.min(1, safeOpacity));
		for (const node of nodes) {
			node.style.opacity = clamped;
		}
		this.touch();
	}

	/** Toggles visibility for all selected nodes. */
	toggleSelectionVisibility() {
		const nodes = this.topLevelSelectedNodes();
		if (nodes.length === 0) return;
		const hide = nodes.some((node) => node.visible);
		this.recordHistory(true);
		for (const node of nodes) node.visible = !hide;
		this.touch();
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
