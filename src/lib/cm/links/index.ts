import { EditorView } from '@codemirror/view';
import { LINK_COLOR } from '../theme.js';
import { linkPreview } from './decorations.js';
import { LINK_CLASS, MOD_HELD_SELECTOR, openHandlers } from './open.js';

const linksTheme = EditorView.theme({
	[`.${LINK_CLASS}`]: {
		color: LINK_COLOR,
		textDecoration: 'underline',
		textUnderlineOffset: '0.15em'
	},
	[MOD_HELD_SELECTOR]: { cursor: 'pointer' }
});

/**
 * Links render as their text, with the syntax revealed while the cursor is on them.
 * ⌘/Ctrl-click opens a link through the `linkOpener` facet. (Pasting a URL over a
 * selection links it via lang-markdown's `pasteURLAsLink`.)
 */
export const links = [linkPreview, openHandlers, linksTheme];
