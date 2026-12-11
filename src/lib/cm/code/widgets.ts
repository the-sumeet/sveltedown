import { WidgetType, type EditorView } from '@codemirror/view';

export const HEADER_CLASS = 'cm-sd-code-header';
export const LABEL_CLASS = 'cm-sd-code-language';
export const COPY_CLASS = 'cm-sd-code-copy';

/** How long the copy button says "Copied" (or "Copy failed"). */
const FEEDBACK_MS = 1500;
const COPY_TEXT = 'Copy';

/**
 * Stands in for a code block's hidden opening fence: the language, which puts the cursor on
 * the info string when clicked, and a copy button.
 */
export class HeaderWidget extends WidgetType {
	constructor(
		readonly language: string,
		readonly code: string
	) {
		super();
	}

	eq(other: HeaderWidget): boolean {
		return other.language === this.language && other.code === this.code;
	}

	toDOM(view: EditorView): HTMLElement {
		const header = document.createElement('span');
		header.className = HEADER_CLASS;

		const label = document.createElement('span');
		label.className = LABEL_CLASS;
		label.textContent = this.language;
		label.title = 'Edit language';
		label.addEventListener('mousedown', (event) => {
			event.preventDefault();
			// The end of the fence line, after the info string.
			const anchor = view.state.doc.lineAt(view.posAtDOM(header)).to;
			view.dispatch({ selection: { anchor }, userEvent: 'select' });
			view.focus();
		});

		const copy = document.createElement('button');
		copy.type = 'button';
		copy.className = COPY_CLASS;
		copy.textContent = COPY_TEXT;
		copy.setAttribute('aria-label', 'Copy code');
		// Keep the cursor (and focus) where it is.
		copy.addEventListener('mousedown', (event) => event.preventDefault());
		copy.addEventListener('click', () => void this.copy(copy));

		header.append(label, copy);
		return header;
	}

	ignoreEvent(): boolean {
		return true;
	}

	private async copy(button: HTMLButtonElement) {
		try {
			await navigator.clipboard.writeText(this.code);
			button.textContent = 'Copied';
		} catch (error) {
			console.error('sveltedown: could not copy code', error);
			button.textContent = 'Copy failed';
		}
		setTimeout(() => (button.textContent = COPY_TEXT), FEEDBACK_MS);
	}
}
