import { EditorView } from '@codemirror/view';
import type { Extension } from '@codemirror/state';
import { fadeInOnMount } from '../motion.js';
import { imagePreview } from './decorations.js';
import { uploadHandlers } from './handlers.js';
import { createImageSources, type ImageResolver } from './sources.js';
import { pendingUploads, type ImageUploader } from './upload.js';
import {
	BROKEN_CLASS,
	DRAWING_CLASS,
	EDIT_DRAWING_CLASS,
	IMAGE_CLASS,
	LOADING_CLASS
} from './widget.js';

export interface ImageOptions {
	resolveImageUrl?: ImageResolver;
	uploadImage?: ImageUploader;
}

const REDUCED_MOTION = '@media (prefers-reduced-motion: reduce)';
const imageFadeIn = fadeInOnMount(`.${IMAGE_CLASS} img`);

const RADIUS = 'var(--sd-image-radius, 4px)';

const imagesTheme = EditorView.theme({
	// Padding, not margins: CodeMirror's height map doesn't see margins.
	[`.${IMAGE_CLASS}`]: { display: 'inline-block', maxWidth: '100%', verticalAlign: 'bottom' },
	[`.${DRAWING_CLASS}`]: { position: 'relative' },
	[`.${EDIT_DRAWING_CLASS}`]: {
		position: 'absolute',
		top: '0.75em',
		right: '0.5em',
		padding: '0.2em 0.6em',
		border: '1px solid var(--sd-table-border, #e5e7eb)',
		borderRadius: '4px',
		background: 'var(--sd-drawing-button-bg, #fff)',
		color: 'inherit',
		font: '0.8em var(--sd-font-family, system-ui, sans-serif)',
		cursor: 'pointer',
		opacity: '0',
		transition: 'opacity 120ms ease-out'
	},
	[`.${DRAWING_CLASS}:hover .${EDIT_DRAWING_CLASS}, .${EDIT_DRAWING_CLASS}:focus-visible`]: {
		opacity: '1'
	},

	[`.${IMAGE_CLASS} img`]: {
		display: 'block',
		maxWidth: '100%',
		height: 'auto',
		paddingBlock: '0.25em',
		borderRadius: RADIUS
	},
	...imageFadeIn,
	[REDUCED_MOTION]: {
		...imageFadeIn[REDUCED_MOTION],
		[`.${EDIT_DRAWING_CLASS}`]: { transition: 'none' }
	},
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
