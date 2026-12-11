import { Facet } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { safeHref } from '../url.js';
import { linkAt, type LinkKind } from './target.js';

/** Opens a link's target. `kind` is `wiki` for `[[note]]` links, otherwise `url`. */
export type LinkOpener = (target: string, kind: LinkKind) => void;

export const LINK_CLASS = 'cm-sd-link';
/** On the scroller while ⌘/Ctrl is held: links and tags show a pointer. */
export const MOD_HELD_CLASS = 'cm-sd-mod';

const IS_APPLE =
	typeof navigator !== 'undefined' && /Mac|iPhone|iPad|iPod/.test(navigator.platform);

/** The modifier that turns a click into "open": ⌘ on Apple platforms, Ctrl elsewhere. */
export const MOD_KEY_LABEL = IS_APPLE ? '⌘' : 'Ctrl';
const isModHeld = (event: MouseEvent | KeyboardEvent) => (IS_APPLE ? event.metaKey : event.ctrlKey);

/** A primary-button click with the open modifier held. */
export const isOpenClick = (event: MouseEvent) => event.button === 0 && isModHeld(event);

/** Without an app opener, safe URLs open in a new tab and wiki links do nothing. */
const openInNewTab: LinkOpener = (target, kind) => {
	const href = kind === 'url' ? safeHref(target) : null;
	if (href) window.open(href, '_blank', 'noopener,noreferrer');
};

/** How links open: the app's `openLink`, or `openInNewTab`. */
export const linkOpener = Facet.define<LinkOpener, LinkOpener>({
	combine: (openers) => openers[0] ?? openInNewTab
});

/** Shows a pointer over links while the open modifier is held. */
const syncModHeld = (event: MouseEvent | KeyboardEvent, view: EditorView) => {
	view.scrollDOM.classList.toggle(MOD_HELD_CLASS, isModHeld(event));
	return false;
};

/** A plain click edits a link (and reveals its syntax); an open-click opens it. */
export const openHandlers = EditorView.domEventHandlers({
	mousedown(event, view) {
		if (!isOpenClick(event)) return false;
		const text = (event.target as Element).closest?.(`.${LINK_CLASS}`);
		const link = text && linkAt(view.state, view.posAtDOM(text));
		if (!link) return false;
		event.preventDefault();
		view.state.facet(linkOpener)(link.target, link.kind);
		return true;
	},
	mousemove: syncModHeld,
	keydown: syncModHeld,
	keyup: syncModHeld,
	blur(_event, view) {
		view.scrollDOM.classList.remove(MOD_HELD_CLASS);
		return false;
	}
});

export const MOD_HELD_SELECTOR = `.${MOD_HELD_CLASS} .${LINK_CLASS}`;
