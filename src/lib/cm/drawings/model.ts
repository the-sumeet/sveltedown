import type { EditorState, TransactionSpec } from '@codemirror/state';
import { markdownDestination } from '../url.js';

/** Drawings are SVG images with the Excalidraw scene embedded, named the way Excalidraw does. */
const DRAWING_SRC = /\.excalidraw\.svg$/i;

/** Whether an image src is an editable drawing. */
export const isDrawingSrc = (src: string) => DRAWING_SRC.test(src.replace(/[?#].*$/, ''));

const pad = (n: number) => String(n).padStart(2, '0');

/** `drawing-YYYYMMDD-HHMMSS.excalidraw.svg`, for a drawing made at `date`. */
export function defaultDrawingSrc(date: Date): string {
	const day = `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}`;
	const time = `${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
	return `drawing-${day}-${time}.excalidraw.svg`;
}

/** `src`, or `src` numbered (`a-2.excalidraw.svg`, …) when `isTaken` says it's in use. */
export function availableDrawingSrc(src: string, isTaken: (src: string) => boolean): string {
	const stem = src.replace(DRAWING_SRC, '');
	const extension = src.slice(stem.length);
	let candidate = src;
	for (let n = 2; isTaken(candidate); n++) candidate = `${stem}-${n}${extension}`;
	return candidate;
}

/** Inserts a drawing's image as its own paragraph at the cursor, leaving the cursor after it. */
export function insertDrawingMarkdown(state: EditorState, src: string): TransactionSpec {
	const image = `![Drawing](${markdownDestination(src)})`;
	const line = state.doc.lineAt(state.selection.main.head);
	const isEmptyLine = line.text.trim() === '';
	const next = line.number < state.doc.lines ? state.doc.line(line.number + 1) : null;
	const previous = line.number > 1 ? state.doc.line(line.number - 1) : null;

	// Text right above an empty line would take the image into its paragraph.
	const before = !isEmptyLine ? '\n\n' : previous?.text.trim() ? '\n' : '';
	// After an empty line the next line follows directly, so it needs its own gap.
	const after = isEmptyLine ? (next?.text.trim() ? '\n' : '') : next ? '\n' : '';
	// An empty line (perhaps with stray spaces) is replaced; otherwise the image goes after it.
	const from = isEmptyLine ? line.from : line.to;
	const insert = `${before}${image}${after}`;
	return {
		changes: { from, to: line.to, insert },
		selection: { anchor: from + before.length + image.length },
		scrollIntoView: true,
		userEvent: 'input'
	};
}
