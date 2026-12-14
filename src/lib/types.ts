import type { ImageResolver } from './cm/images/sources.js';
import type { ImageUploader } from './cm/images/upload.js';
import type { LinkOpener } from './cm/links/open.js';
import type { DrawingEditorLoader, DrawingSaver } from './cm/drawings/editor.js';
import type { KatexLoader } from './cm/math/renderer.js';
import type { FormatState } from './cm/format/state.js';
import type { DrawingSession } from './drawingSession.svelte.js';
import type { MermaidLoader } from './cm/mermaid/renderer.js';
import type { TagOpener } from './cm/tags/index.js';

export interface MarkdownEditorProps {
	/** The Markdown source. Bindable. */
	value?: string;
	/** Text shown while the document is empty. */
	placeholder?: string;
	/** Prevents edits when true. */
	readonly?: boolean;
	/** Class added to the wrapper element. */
	class?: string;
	/** Called with the new document after each user edit (not for external `value` updates). */
	onchange?: (value: string) => void;
	/**
	 * Maps an image src from the Markdown to a URL the browser can load, e.g. a relative path
	 * to your app's file route. May be async; return null to not load it. Defaults to allowing
	 * relative, http(s), blob and `data:image/` sources.
	 */
	resolveImageUrl?: ImageResolver;
	/**
	 * Stores a pasted or dropped image and returns the src to write into the Markdown.
	 * Without it, pasted images are ignored. Use `fileToDataUrl` to embed them as base64.
	 */
	uploadImage?: ImageUploader;
	/**
	 * Opens a link on ⌘-click (Ctrl-click elsewhere). `kind` is `wiki` for `[[note]]` links and
	 * `url` otherwise. Without it, safe URLs open in a new tab and wiki links do nothing.
	 */
	openLink?: LinkOpener;
	/**
	 * Loads Mermaid to render ```mermaid code blocks as diagrams, e.g.
	 * `() => import('mermaid')` (install `mermaid` yourself). Called once, when the first
	 * diagram shows. Without it, diagrams stay code.
	 */
	/**
	 * Called with a tag (without `#`, e.g. `project/dotmd`) when it's ⌘/Ctrl-clicked, e.g. to
	 * search for it. Without it, tags are only styled.
	 */
	openTag?: TagOpener;
	loadMermaid?: MermaidLoader;
	/**
	 * Loads KaTeX to render `$…$`, `$$…$$` and ```math as formulas, e.g. `() => import('katex')`
	 * (install `katex` and import `katex/dist/katex.min.css` yourself). Called once, when the
	 * first formula shows. Without it, math stays as its source.
	 */
	loadKatex?: KatexLoader;
	/**
	 * Loads the drawing editor, e.g. `() => import('@the-sumeet/sveltedown/drawings')`
	 * (install `react`, `react-dom` and `@excalidraw/excalidraw`). With `saveDrawing`, images
	 * ending in `.excalidraw.svg` get an Edit button that opens them full screen.
	 */
	loadDrawingEditor?: DrawingEditorLoader;
	/** Writes a drawing's SVG (with its scene embedded) to where its src points. */
	saveDrawing?: DrawingSaver;
	/** The src for a drawing made with `insertDrawing()`. Defaults to `drawing-<time>.excalidraw.svg`. */
	newDrawingSrc?: () => string | Promise<string>;
	/**
	 * Applies outside changes to `value` as edits instead of replacing the document, keeping the
	 * cursor, scroll and undo history: for the same note open in several editors. Off by default,
	 * where a new `value` is a fresh document (no undo back into the previous one).
	 */
	mergeExternalChanges?: boolean;
	/** Called with the styles at the cursor (marks and block type) whenever they change, e.g. for a toolbar. */
	onformatchange?: (state: FormatState) => void;
	/** Called with `true` when a drawing opens full screen and `false` when it closes. */
	ondrawingchange?: (isOpen: boolean) => void;
	/**
	 * Shows the drawing editor in the app's own window instead of the editor's full-screen
	 * one. Called with the open drawing's session (mount its editor, show its status and
	 * error, call `done` or `discard`); return a cleanup, called when the drawing closes.
	 */
	hostDrawing?: (session: DrawingSession) => void | (() => void);
	/**
	 * Room (px) to keep between the cursor and the edges of the scrolling area when the editor
	 * scrolls it into view, e.g. `{ bottom: 96 }` for a toolbar floating over the bottom.
	 */
	scrollMargins?: ScrollMargins;
}

/** Room around the cursor, in pixels, when scrolling it into view. */
export interface ScrollMargins {
	top?: number;
	bottom?: number;
	left?: number;
	right?: number;
}
