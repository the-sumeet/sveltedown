import { WidgetType, type EditorView } from '@codemirror/view';
import type { CalloutKind } from './callouts.js';
import { foldToggle } from './fold.js';

export const ICON_CLASS = 'cm-sd-callout-icon';
export const LABEL_CLASS = 'cm-sd-callout-label';
export const FOLD_CLASS = 'cm-sd-callout-fold';

/** Lucide icons (ISC licence), inlined so the editor needs no icon library. */
const ICONS: Readonly<Record<CalloutKind | 'chevron', string>> = {
	note: '<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/>',
	tip: '<path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6"/><path d="M10 22h4"/>',
	important:
		'<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M12 7v2"/><path d="M12 13h.01"/>',
	warning:
		'<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
	caution:
		'<path d="M12 16h.01"/><path d="M12 8v4"/><path d="M15.312 2a2 2 0 0 1 1.414.586l4.688 4.688A2 2 0 0 1 22 8.688v6.624a2 2 0 0 1-.586 1.414l-4.688 4.688a2 2 0 0 1-1.414.586H8.688a2 2 0 0 1-1.414-.586l-4.688-4.688A2 2 0 0 1 2 15.312V8.688a2 2 0 0 1 .586-1.414l4.688-4.688A2 2 0 0 1 8.688 2z"/>',
	abstract:
		'<rect width="8" height="4" x="8" y="2" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M12 11h4"/><path d="M12 16h4"/><path d="M8 11h.01"/><path d="M8 16h.01"/>',
	info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
	todo: '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',
	success: '<path d="M20 6 9 17l-5-5"/>',
	question:
		'<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><path d="M12 17h.01"/>',
	failure: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
	danger:
		'<path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"/>',
	bug: '<path d="m8 2 1.88 1.88"/><path d="M14.12 3.88 16 2"/><path d="M9 7.13v-1a3.003 3.003 0 1 1 6 0v1"/><path d="M12 20c-3.3 0-6-2.7-6-6v-3a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v3c0 3.3-2.7 6-6 6"/><path d="M12 20v-9"/><path d="M6.53 9C4.6 8.8 3 7.1 3 5"/><path d="M6 13H2"/><path d="M3 21c0-2.1 1.7-3.9 3.8-4"/><path d="M20.97 5c0 2.1-1.6 3.8-3.5 4"/><path d="M22 13h-4"/><path d="M17.2 17c2.1.1 3.8 1.9 3.8 4"/>',
	example:
		'<path d="M3 12h.01"/><path d="M3 18h.01"/><path d="M3 6h.01"/><path d="M8 12h13"/><path d="M8 18h13"/><path d="M8 6h13"/>',
	quote:
		'<path d="M16 3a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2 1 1 0 0 1 1 1v1a2 2 0 0 1-2 2 1 1 0 0 0-1 1v2a1 1 0 0 0 1 1 6 6 0 0 0 6-6V5a2 2 0 0 0-2-2z"/><path d="M5 3a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2 1 1 0 0 1 1 1v1a2 2 0 0 1-2 2 1 1 0 0 0-1 1v2a1 1 0 0 0 1 1 6 6 0 0 0 6-6V5a2 2 0 0 0-2-2z"/>',
	chevron: '<path d="m9 18 6-6-6-6"/>'
};

const SVG_NS = 'http://www.w3.org/2000/svg';

function icon(name: keyof typeof ICONS): SVGSVGElement {
	const svg = document.createElementNS(SVG_NS, 'svg');
	for (const [key, value] of Object.entries({
		viewBox: '0 0 24 24',
		fill: 'none',
		stroke: 'currentColor',
		'stroke-width': '2',
		'stroke-linecap': 'round',
		'stroke-linejoin': 'round',
		'aria-hidden': 'true'
	})) {
		svg.setAttribute(key, value);
	}
	svg.innerHTML = ICONS[name]; // Constant markup above, never user input.
	return svg;
}

/** A callout's `[!type]` marker: its icon, and its type as the title when there is no custom one. */
export class CalloutIconWidget extends WidgetType {
	constructor(
		readonly kind: CalloutKind,
		readonly label: string | null
	) {
		super();
	}

	eq(other: CalloutIconWidget): boolean {
		return other.kind === this.kind && other.label === this.label;
	}

	toDOM(): HTMLElement {
		const wrapper = document.createElement('span');
		wrapper.className = ICON_CLASS;
		wrapper.append(icon(this.kind));
		if (this.label) {
			const label = document.createElement('span');
			label.className = LABEL_CLASS;
			label.textContent = this.label;
			wrapper.append(label);
		}
		return wrapper;
	}
}

/** The chevron that folds and unfolds a callout (never touching the file). */
export class FoldWidget extends WidgetType {
	constructor(
		readonly start: number,
		readonly isFolded: boolean
	) {
		super();
	}

	eq(other: FoldWidget): boolean {
		return other.start === this.start && other.isFolded === this.isFolded;
	}

	toDOM(view: EditorView): HTMLElement {
		const button = document.createElement('button');
		button.type = 'button';
		button.className = FOLD_CLASS;
		button.setAttribute('aria-expanded', String(!this.isFolded));
		button.setAttribute('aria-label', this.isFolded ? 'Unfold callout' : 'Fold callout');
		button.append(icon('chevron'));
		// Not a click on the line, which would move the cursor and reveal the marker.
		button.addEventListener('mousedown', (event) => event.preventDefault());
		button.addEventListener('click', () => view.dispatch(foldToggle(view.state, this.start)));
		return button;
	}

	ignoreEvent(): boolean {
		return true;
	}
}
