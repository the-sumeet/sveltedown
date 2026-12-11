import { syntaxTree } from '@codemirror/language';
import { StateEffect, StateField, type EditorState, type Range } from '@codemirror/state';
import { Decoration, EditorView, type DecorationSet } from '@codemirror/view';
import { editorFocus } from '../focus.js';
import { touches } from '../selection.js';
import { parseProperties } from './properties.js';
import { PropertiesWidget } from './widget.js';

export const LINE_CLASS = 'cm-sd-frontmatter-line';
export const FIRST_CLASS = 'cm-sd-frontmatter-first';
export const LAST_CLASS = 'cm-sd-frontmatter-last';
export const FENCE_CLASS = 'cm-sd-frontmatter-fence';
export const KEY_CLASS = 'cm-sd-frontmatter-key';

/** Folds or unfolds the properties panel (in the editor only; the note doesn't change). */
export const toggleFrontMatterFold = StateEffect.define<null>();

const isFolded = StateField.define<boolean>({
	create: () => false,
	update: (folded, tr) =>
		tr.effects.reduce(
			(value, effect) => (effect.is(toggleFrontMatterFold) ? !value : value),
			folded
		)
});

const fence = Decoration.mark({ class: FENCE_CLASS });
const key = Decoration.mark({ class: KEY_CLASS });
const TOP_LEVEL_KEY = /^(?!-[ \t])[^\s#:][^:]*:/;

const toggle = (view: EditorView) => view.dispatch({ effects: toggleFrontMatterFold.of(null) });

/** The front matter block, if the document starts with one. */
export function frontMatterBlock(state: EditorState) {
	const node = syntaxTree(state).topNode.firstChild;
	return node?.name === 'FrontMatter' ? node : null;
}

/** Raw YAML, tinted, with fences muted and top-level keys marked. */
function rawDecorations(state: EditorState, from: number, to: number): Range<Decoration>[] {
	const decorations: Range<Decoration>[] = [];
	const first = state.doc.lineAt(from).number;
	const last = state.doc.lineAt(to).number;
	for (let n = first; n <= last; n++) {
		const line = state.doc.line(n);
		const classes = [LINE_CLASS];
		if (n === first) classes.push(FIRST_CLASS);
		if (n === last) classes.push(LAST_CLASS);
		decorations.push(Decoration.line({ class: classes.join(' ') }).range(line.from));
		if (n === first || n === last) {
			const text = line.text.trimEnd();
			if (text) decorations.push(fence.range(line.from, line.from + text.length));
			continue;
		}
		const keyMatch = TOP_LEVEL_KEY.exec(line.text);
		if (keyMatch) decorations.push(key.range(line.from, line.from + keyMatch[0].length));
	}
	return decorations;
}

function build(state: EditorState): DecorationSet {
	const block = frontMatterBlock(state);
	if (!block) return Decoration.none;
	const isFocused = state.field(editorFocus, false) ?? false;
	if (isFocused && touches(state, block.from, block.to)) {
		return Decoration.set(rawDecorations(state, block.from, block.to), true);
	}
	const content = block.getChild('FrontMatterContent');
	const yaml = content ? state.sliceDoc(content.from, content.to) : '';
	const properties = parseProperties(yaml, content?.from ?? block.from);
	const widget = new PropertiesWidget(yaml, properties, state.field(isFolded), toggle);
	return Decoration.set([Decoration.replace({ widget, block: true }).range(block.from, block.to)]);
}

/** The front matter: a properties panel, or raw YAML while the focused selection is in it. */
export const frontMatterDecorations = StateField.define<DecorationSet>({
	create: build,
	update: (decorations, tr) =>
		tr.docChanged ||
		tr.selection ||
		tr.effects.length > 0 ||
		tr.startState.field(editorFocus, false) !== tr.state.field(editorFocus, false) ||
		syntaxTree(tr.startState) !== syntaxTree(tr.state)
			? build(tr.state)
			: decorations,
	provide: (field) => EditorView.decorations.from(field)
});

export const frontMatterState = [editorFocus, isFolded, frontMatterDecorations];
