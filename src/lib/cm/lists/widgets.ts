import { WidgetType, type EditorView } from '@codemirror/view';

export const MARKER_CLASS = 'cm-sd-list-marker';
export const BULLET_CLASS = 'cm-sd-list-bullet';
export const CHECKBOX_CLASS = 'cm-sd-task';

/** Bullet glyphs by depth, repeating: •, ◦, ▪. */
const BULLETS = ['•', '◦', '▪'];

/** A bullet list marker, drawn as a glyph for its depth. */
export class BulletWidget extends WidgetType {
	constructor(readonly depth: number) {
		super();
	}

	eq(other: BulletWidget): boolean {
		return other.depth === this.depth;
	}

	toDOM(): HTMLElement {
		const bullet = document.createElement('span');
		bullet.className = `${MARKER_CLASS} ${BULLET_CLASS}`;
		bullet.textContent = BULLETS[this.depth % BULLETS.length];
		bullet.setAttribute('aria-hidden', 'true');
		return bullet;
	}
}

/** Toggles the task whose checkbox was clicked; set by the lists extension. */
export type TaskToggle = (view: EditorView, pos: number) => void;

/** A task's `[ ]` / `[x]`, drawn as a checkbox that toggles it. */
export class CheckboxWidget extends WidgetType {
	constructor(
		readonly checked: boolean,
		/** Takes the marker's fixed width, for bullet tasks whose bullet it replaces. */
		private readonly isMarker: boolean,
		private readonly toggle: TaskToggle
	) {
		super();
	}

	eq(other: CheckboxWidget): boolean {
		return other.checked === this.checked && other.isMarker === this.isMarker;
	}

	toDOM(view: EditorView): HTMLElement {
		const wrapper = document.createElement('span');
		wrapper.className = this.isMarker ? `${MARKER_CLASS} ${CHECKBOX_CLASS}` : CHECKBOX_CLASS;
		const box = document.createElement('input');
		box.type = 'checkbox';
		box.checked = this.checked;
		box.tabIndex = -1;
		box.setAttribute('aria-label', this.checked ? 'Mark as not done' : 'Mark as done');
		// The document is the source of truth: the click only asks for a toggle, and the
		// checkbox is redrawn from the new document. The cursor stays where it was.
		box.addEventListener('mousedown', (event) => {
			event.preventDefault();
			this.toggle(view, view.posAtDOM(wrapper));
		});
		box.addEventListener('click', (event) => event.preventDefault());
		wrapper.append(box);
		return wrapper;
	}
}
