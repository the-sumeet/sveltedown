import { WidgetType, type EditorView } from '@codemirror/view';
import type { Property } from './properties.js';

export const PANEL_CLASS = 'cm-sd-properties';
export const HEADER_CLASS = 'cm-sd-properties-header';
export const CHIP_CLASS = 'cm-sd-properties-chip';

const SVG_NS = 'http://www.w3.org/2000/svg';

function chevron(): SVGSVGElement {
	const svg = document.createElementNS(SVG_NS, 'svg');
	svg.setAttribute('viewBox', '0 0 24 24');
	svg.setAttribute('aria-hidden', 'true');
	const path = document.createElementNS(SVG_NS, 'path');
	path.setAttribute('d', 'm9 18 6-6-6-6');
	for (const [key, value] of Object.entries({
		fill: 'none',
		stroke: 'currentColor',
		'stroke-width': '2',
		'stroke-linecap': 'round',
		'stroke-linejoin': 'round'
	})) {
		path.setAttribute(key, value);
	}
	svg.append(path);
	return svg;
}

/**
 * Front matter as a compact panel of its properties. A click on a row puts the cursor on that
 * property's line, which shows the raw YAML; the header folds the panel to one line.
 */
export class PropertiesWidget extends WidgetType {
	constructor(
		readonly yaml: string,
		readonly properties: readonly Property[],
		readonly isFolded: boolean,
		readonly onToggle: (view: EditorView) => void
	) {
		super();
	}

	eq(other: PropertiesWidget): boolean {
		return other.yaml === this.yaml && other.isFolded === this.isFolded;
	}

	toDOM(view: EditorView): HTMLElement {
		const panel = document.createElement('div');
		panel.className = PANEL_CLASS;

		const header = document.createElement('button');
		header.type = 'button';
		header.className = HEADER_CLASS;
		header.setAttribute('aria-expanded', String(!this.isFolded));
		const count = document.createElement('span');
		count.textContent = String(this.properties.length);
		header.append(chevron(), 'Properties', count);
		header.addEventListener('mousedown', (event) => event.preventDefault());
		header.addEventListener('click', () => this.onToggle(view));
		panel.append(header);
		if (this.isFolded) return panel;

		const list = document.createElement('dl');
		for (const property of this.properties) list.append(this.row(view, property));
		panel.append(list);
		return panel;
	}

	private row(view: EditorView, property: Property): HTMLElement {
		const row = document.createElement('div');
		const key = document.createElement('dt');
		key.textContent = property.key;
		const value = document.createElement('dd');
		const isList =
			property.values.length > 1 || (property.values.length === 1 && property.key === 'tags');
		for (const text of property.values) {
			const part = document.createElement('span');
			if (isList) part.className = CHIP_CLASS;
			part.textContent = text;
			value.append(part);
		}
		row.append(key, value);
		row.addEventListener('mousedown', (event) => {
			event.preventDefault();
			// To the end of the property's line, so editing starts where the reader clicked.
			const lineEnd = view.state.doc.lineAt(Math.min(property.offset, view.state.doc.length)).to;
			view.dispatch({ selection: { anchor: lineEnd } });
			view.focus();
		});
		return row;
	}

	ignoreEvent(): boolean {
		return true;
	}
}
