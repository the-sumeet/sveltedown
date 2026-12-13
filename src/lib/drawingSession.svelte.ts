import { untrack } from 'svelte';
import type { Attachment } from 'svelte/attachments';
import type { DrawingEditorHandle, DrawingEditorModule } from './cm/drawings/editor.js';

export type DrawingStatus = 'loading' | 'ready' | 'saving' | 'failed';

/**
 * An open drawing: what a window for it shows and does. The editor shows one full screen,
 * or hands it to the app's `hostDrawing` to show in a window of its own. Its `status` and
 * `error` are reactive ($state).
 */
export interface DrawingSession {
	/** The drawing's src. */
	readonly title: string;
	/** A new drawing, inserted at the cursor once saved (left empty, it is not saved). */
	readonly isNew: boolean;
	readonly status: DrawingStatus;
	/** Why it could not open or save, to show; null otherwise. */
	readonly error: string | null;
	/** Mounts the drawing editor in an element (which needs a size); returns its cleanup. */
	readonly mount: Attachment<HTMLElement>;
	/** Saves the drawing if it changed (unless new and empty), then closes it. */
	done(): Promise<void>;
	/** Closes the drawing without saving. */
	discard(): void;
	/**
	 * Cmd/Ctrl-S saves (as `done`). Listen in the capture phase on the window's element:
	 * Excalidraw keeps its shortcuts to itself and would otherwise offer to save a file.
	 */
	handleKeydown(event: KeyboardEvent): void;
}

interface Options {
	title: string;
	isNew: boolean;
	/** Loads the editor module and the drawing's SVG (none for a new drawing). */
	load: () => Promise<{ module: DrawingEditorModule; svg?: string }>;
	save: (svg: string) => Promise<void>;
	close: () => void;
}

const message = (cause: unknown) => (cause instanceof Error ? cause.message : String(cause));
const systemTheme = () =>
	window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';

export class Session implements DrawingSession {
	status = $state<DrawingStatus>('loading');
	error = $state<string | null>(null);
	readonly title: string;
	readonly isNew: boolean;
	#options: Options;
	#handle: DrawingEditorHandle | null = null;

	constructor(options: Options) {
		this.#options = options;
		this.title = options.title;
		this.isNew = options.isNew;
	}

	readonly mount: Attachment<HTMLElement> = (container) => {
		let isClosed = false;
		untrack(async () => {
			try {
				const { module, svg } = await this.#options.load();
				const mounted = await module.mountDrawingEditor(container, { svg, theme: systemTheme() });
				if (isClosed) return mounted.destroy();
				this.#handle = mounted;
				this.status = 'ready';
			} catch (cause) {
				console.error('sveltedown: could not open drawing', cause);
				this.error = `Could not open the drawing: ${message(cause)}`;
				this.status = 'failed';
			}
		});
		return () => {
			isClosed = true;
			this.#handle?.destroy();
			this.#handle = null;
		};
	};

	done = async (): Promise<void> => {
		const handle = this.#handle;
		if (!handle) return this.#options.close();
		if (this.status === 'saving') return;
		if (!handle.isDirty() || (this.isNew && handle.isEmpty())) return this.#options.close();
		this.status = 'saving';
		this.error = null;
		try {
			await this.#options.save(await handle.exportSvg());
			this.#options.close();
		} catch (cause) {
			console.error('sveltedown: could not save drawing', cause);
			this.error = `Could not save the drawing: ${message(cause)}`;
			this.status = 'ready';
		}
	};

	discard = (): void => this.#options.close();

	handleKeydown = (event: KeyboardEvent): void => {
		if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
			event.preventDefault();
			event.stopPropagation();
			void this.done();
		}
	};
}
