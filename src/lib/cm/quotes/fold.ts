import { syntaxTree } from '@codemirror/language';
import {
	type Extension,
	MapMode,
	StateEffect,
	StateField,
	type EditorState,
	type Range,
	type Text,
	type TransactionSpec
} from '@codemirror/state';
import { Decoration, EditorView, type DecorationSet } from '@codemirror/view';
import { touches } from '../selection.js';
import { calloutsIn, type Callout } from './model.js';

/** Folds or unfolds the callout whose quote starts at the given position. */
export const toggleCalloutFold = StateEffect.define<number>({
	map: (start, mapping) => mapping.mapPos(start, 1)
});

type FoldSign = '+' | '-';

/** A callout the reader folded or unfolded against its sign, and the sign it had then. */
interface Flip {
	readonly start: number;
	readonly sign: FoldSign;
}

/** The fold sign of the callout whose quote starts at `start` (`> [!type]-`), if any. */
function signAt(doc: Text, start: number): FoldSign | null {
	const line = doc.lineAt(start);
	const sign = /^(?:>[ \t]*)+\[![^\]\s]+\]([+-])/.exec(doc.sliceString(start, line.to))?.[1];
	return sign === '+' || sign === '-' ? sign : null;
}

/**
 * Callouts whose fold the reader flipped from what their sign says. Kept in the editor, never
 * written to the file, and moved along with edits. A flip is forgotten once its callout is
 * deleted or its sign is edited, so a new or changed callout starts as its sign says.
 */
const flipped = StateField.define<readonly Flip[]>({
	create: () => [],
	update(flips, tr) {
		let next = flips;
		if (tr.docChanged) {
			next = flips.flatMap((flip) => {
				const start = tr.changes.mapPos(flip.start, 1, MapMode.TrackDel);
				return start !== null && signAt(tr.newDoc, start) === flip.sign ? [{ ...flip, start }] : [];
			});
		}
		for (const effect of tr.effects) {
			if (!effect.is(toggleCalloutFold)) continue;
			const start = effect.value;
			const sign = signAt(tr.newDoc, start);
			if (next.some((flip) => flip.start === start))
				next = next.filter((flip) => flip.start !== start);
			else if (sign) next = [...next, { start, sign }];
		}
		return next;
	}
});

/** Whether a foldable callout is folded: `-` starts folded, `+` open, until toggled. */
export function isFolded(state: EditorState, callout: Callout): boolean {
	if (callout.fold === null) return false;
	const isFlipped =
		state.field(flipped, false)?.some((flip) => flip.start === callout.start) ?? false;
	return (callout.fold === '-') !== isFlipped;
}

/** Whether a callout's body is out of sight: folded, and the selection isn't in it. */
export function isBodyHidden(state: EditorState, callout: Callout): boolean {
	const { body } = callout;
	return !!body && isFolded(state, callout) && !touches(state, body.from, body.to);
}

/**
 * Toggles a callout's fold. Folding with the selection in the body moves the cursor to the end
 * of the title, or the body would stay open around it.
 */
export function foldToggle(state: EditorState, start: number): TransactionSpec {
	const callout = calloutsIn(state, start, start).find((c) => c.start === start);
	if (!callout?.body) return {};
	// Go by what the reader sees: a body the selection opened looks open, so this folds it.
	if (isBodyHidden(state, callout)) return { effects: toggleCalloutFold.of(start) };
	const toTitle = touches(state, callout.body.from, callout.body.to)
		? { selection: { anchor: callout.titleLine.to } }
		: {};
	// Already folded (the selection had it open): moving the cursor out is enough.
	return isFolded(state, callout) ? toTitle : { effects: toggleCalloutFold.of(start), ...toTitle };
}

const foldedBody = Decoration.replace({ block: true });

interface Folds {
	/** Callouts that can fold (a sign and a body), found when the document or tree changes. */
	readonly foldable: readonly Callout[];
	/** Their hidden bodies. */
	readonly decorations: DecorationSet;
}

const foldableIn = (state: EditorState) =>
	calloutsIn(state, 0, state.doc.length).filter((c) => c.fold !== null && c.body !== null);

/** Hidden bodies as whole lines; a callout inside a folded one is hidden with it. */
function hiddenBodies(state: EditorState, foldable: readonly Callout[]): DecorationSet {
	const ranges: Range<Decoration>[] = [];
	let hiddenTo = -1;
	for (const callout of foldable) {
		const { body } = callout;
		if (!body || body.from <= hiddenTo || !isBodyHidden(state, callout)) continue;
		ranges.push(foldedBody.range(body.from, body.to));
		hiddenTo = body.to;
	}
	return Decoration.set(ranges, true);
}

const folds = StateField.define<Folds>({
	create(state) {
		const foldable = foldableIn(state);
		return { foldable, decorations: hiddenBodies(state, foldable) };
	},
	update(value, tr) {
		const hasToggle = tr.effects.some((effect) => effect.is(toggleCalloutFold));
		// Finding callouts walks the tree, so it's done only when the document or tree changes;
		// a moved cursor only rechecks which bodies it's in.
		if (tr.docChanged || syntaxTree(tr.startState) !== syntaxTree(tr.state)) {
			const foldable = foldableIn(tr.state);
			return { foldable, decorations: hiddenBodies(tr.state, foldable) };
		}
		if (hasToggle || tr.selection) {
			return { foldable: value.foldable, decorations: hiddenBodies(tr.state, value.foldable) };
		}
		return value;
	},
	// Block decorations (which can hide whole lines) must come from state, not a plugin.
	provide: (field) => EditorView.decorations.from(field, (value) => value.decorations)
});

/** The fold field (exported for tests). */
export const calloutFolds = folds;

/** Callout folding: the toggles and the hidden bodies. */
export const calloutFolding: Extension = [flipped, folds];
