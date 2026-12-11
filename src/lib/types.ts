import type { ImageResolver } from './cm/images/sources.js';
import type { ImageUploader } from './cm/images/upload.js';
import type { LinkOpener } from './cm/links/open.js';
import type { MermaidLoader } from './cm/mermaid/renderer.js';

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
	loadMermaid?: MermaidLoader;
}
