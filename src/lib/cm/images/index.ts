import { EditorView } from '@codemirror/view';
import type { Extension } from '@codemirror/state';
import { fadeInOnMount } from '../motion.js';
import { imagePreview } from './decorations.js';
import { uploadHandlers } from './handlers.js';
import { createImageSources, type ImageResolver } from './sources.js';
import { pendingUploads, type ImageUploader } from './upload.js';
import { BROKEN_CLASS, IMAGE_CLASS, LOADING_CLASS } from './widget.js';

export interface ImageOptions {
	resolveImageUrl?: ImageResolver;
	uploadImage?: ImageUploader;
}

const RADIUS = 'var(--sd-image-radius, 4px)';

const imagesTheme = EditorView.theme({
	// Padding, not margins: CodeMirror's height map doesn't see margins.
	[`.${IMAGE_CLASS}`]: { display: 'inline-block', maxWidth: '100%', verticalAlign: 'bottom' },
	[`.${IMAGE_CLASS} img`]: {
		display: 'block',
		maxWidth: '100%',
		height: 'auto',
		paddingBlock: '0.25em',
		borderRadius: RADIUS
	},
	...fadeInOnMount(`.${IMAGE_CLASS} img`),
	[`.${LOADING_CLASS}`]: {
		width: '8em',
		height: '4.5em',
		backgroundColor: 'var(--sd-image-placeholder-bg, #f3f4f6)',
		borderRadius: RADIUS
	},
	[`.${BROKEN_CLASS}`]: {
		padding: '0 0.5em',
		border: '1px dashed var(--sd-mark-color, #9ca3af)',
		borderRadius: RADIUS,
		color: 'var(--sd-mark-color, #9ca3af)',
		fontSize: '0.9em'
	}
});

/**
 * Renders Markdown images, resolving each src through `resolveImageUrl`, and hands pasted
 * or dropped image files to `uploadImage`.
 */
export function images({ resolveImageUrl, uploadImage }: ImageOptions = {}): Extension {
	return [
		imagePreview(createImageSources(resolveImageUrl)),
		pendingUploads,
		uploadHandlers(uploadImage),
		imagesTheme
	];
}
