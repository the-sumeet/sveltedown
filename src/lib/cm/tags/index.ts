import { Facet } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { isOpenClick, MOD_HELD_CLASS } from '../links/open.js';
import { tagAt } from './hashtag.js';

/** Opens a tag, e.g. to search for it; given the tag without `#` (`project/dotmd`). */
export type TagOpener = (tag: string) => void;

export const TAG_CLASS = 'cm-sd-tag';

/** How tags open: the app's `openTag`; without one, ⌘-clicking a tag does nothing. */
export const tagOpener = Facet.define<TagOpener, TagOpener | null>({
	combine: (openers) => openers[0] ?? null
});

/** ⌘/Ctrl-click opens a tag, like a link; a plain click edits it. */
const openHandler = EditorView.domEventHandlers({
	mousedown(event, view) {
		const open = view.state.facet(tagOpener);
		if (!open || !isOpenClick(event)) return false;
		const element = (event.target as Element).closest?.(`.${TAG_CLASS}`);
		const tag = element && tagAt(view.state, view.posAtDOM(element));
		if (!tag) return false;
		event.preventDefault();
		open(tag.name);
		return true;
	}
});

const tagsTheme = EditorView.theme({
	[`.${TAG_CLASS}`]: {
		padding: '0.05em 0.4em',
		borderRadius: '999px',
		backgroundColor: 'var(--sd-tag-bg, rgba(37, 99, 235, 0.1))',
		color: 'var(--sd-tag-color, #1d4ed8)',
		fontSize: '0.9em'
	},
	[`.${MOD_HELD_CLASS} .${TAG_CLASS}`]: { cursor: 'pointer' }
});

/** `#tags` as pills; ⌘/Ctrl-click opens one through the `tagOpener` facet. */
export const tags = [openHandler, tagsTheme];
