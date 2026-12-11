import { WidgetType } from '@codemirror/view';

export const RULE_CLASS = 'cm-sd-rule';
export const ENTITY_CLASS = 'cm-sd-entity';

/** A thematic break (`---`, `***`, `___`) drawn as a line across the text column. */
export class HorizontalRuleWidget extends WidgetType {
	eq(): boolean {
		return true;
	}

	toDOM(): HTMLElement {
		const rule = document.createElement('span');
		rule.className = RULE_CLASS;
		rule.setAttribute('role', 'separator');
		return rule;
	}
}

/** Numeric references are decoded here; named ones by the browser's own HTML parser. */
const NUMERIC = /^&#(x[0-9a-f]+|[0-9]+);$/i;
const REPLACEMENT_CHARACTER = '�';

function decodeEntity(entity: string): string {
	const numeric = NUMERIC.exec(entity)?.[1];
	if (numeric) {
		const code =
			numeric[0].toLowerCase() === 'x' ? parseInt(numeric.slice(1), 16) : Number(numeric);
		return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : REPLACEMENT_CHARACTER;
	}
	// A textarea's content is text, so parsing an entity in it can't run anything.
	const textarea = document.createElement('textarea');
	textarea.innerHTML = entity;
	return textarea.value;
}

/** An HTML entity (`&amp;`, `&copy;`, `&#x41;`) shown as the character it stands for. */
export class EntityWidget extends WidgetType {
	constructor(readonly entity: string) {
		super();
	}

	eq(other: EntityWidget): boolean {
		return other.entity === this.entity;
	}

	toDOM(): HTMLElement {
		const span = document.createElement('span');
		span.className = ENTITY_CLASS;
		span.textContent = decodeEntity(this.entity);
		return span;
	}
}
