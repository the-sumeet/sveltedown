import { isolateHistory } from '@codemirror/commands';
import { EditorView } from '@codemirror/view';
import { finishUpload, insertPlaceholders, usableSrc, type ImageUploader } from './upload.js';

const imageFiles = (data: DataTransfer | null) =>
	[...(data?.files ?? [])].filter((file) => file.type.startsWith('image/'));

/**
 * Whether the clipboard holds rich text. Excel, Word, Numbers and Google Sheets put a
 * picture of the copied selection next to its text; that should paste as text, not as an
 * image. A copied image's HTML is just an `<img>`, with no text.
 */
function isRichText(data: DataTransfer): boolean {
	const html = data.getData('text/html');
	if (!html) return false;
	// DOMParser documents are inert: nothing in them loads or runs.
	const body = new DOMParser().parseFromString(html, 'text/html').body;
	return (body.textContent ?? '').trim() !== '';
}

/** Inserts placeholders for `files` at `pos`, then swaps in each upload's result. */
export function uploadFiles(view: EditorView, upload: ImageUploader, files: File[], pos: number) {
	const { spec, ids } = insertPlaceholders(
		view.state,
		files.map((file) => file.name),
		pos
	);
	view.dispatch(spec);
	files.forEach((file, i) => {
		Promise.resolve()
			.then(() => upload(file))
			.then(
				(result) => {
					const src = usableSrc(result);
					if (src === null) {
						console.error(
							`sveltedown: uploadImage returned no usable src for "${file.name}"`,
							result
						);
					}
					return src;
				},
				(error: unknown) => {
					console.error(`sveltedown: uploading image "${file.name}" failed`, error);
					return null;
				}
			)
			.then((src) => {
				// The editor may have been destroyed while the file uploaded.
				if (!view.dom.isConnected) return;
				for (const spec of finishUpload(view.state, ids[i], src)) view.dispatch(spec);
			});
	});
}

/**
 * Pasted and dropped image files go to the app's uploader. Without one they are ignored:
 * the editor never decides where images are stored (nor embeds them as base64) on its own.
 */
export function uploadHandlers(upload?: ImageUploader) {
	return EditorView.domEventHandlers({
		paste(event, view) {
			const data = event.clipboardData;
			const files = imageFiles(data);
			if (!upload || !data || files.length === 0 || isRichText(data) || view.state.readOnly) {
				return false;
			}
			event.preventDefault();
			const { from, to } = view.state.selection.main;
			// Replacing a selection is its own undo step, as the uploaded image will be.
			if (from < to) {
				view.dispatch({
					changes: { from, to },
					userEvent: 'delete',
					annotations: isolateHistory.of('full')
				});
			}
			uploadFiles(view, upload, files, from);
			return true;
		},
		drop(event, view) {
			const files = imageFiles(event.dataTransfer);
			if (files.length === 0 || view.state.readOnly) return false;
			// Handled even without an uploader: CodeMirror would otherwise insert the file's bytes as text.
			event.preventDefault();
			if (!upload) return true;
			const pos =
				view.posAtCoords({ x: event.clientX, y: event.clientY }) ?? view.state.selection.main.head;
			uploadFiles(view, upload, files, pos);
			return true;
		}
	});
}
