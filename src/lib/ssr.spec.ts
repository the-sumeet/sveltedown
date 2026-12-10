import { expect, test } from 'vitest';
import { render } from 'svelte/server';
import MarkdownEditor from './MarkdownEditor.svelte';

test('renders on the server without touching the DOM', () => {
	// Act
	const { body } = render(MarkdownEditor, { props: { value: '# Hi', class: 'notes' } });

	// Assert
	expect(body).toContain('sveltedown');
	expect(body).toContain('notes');
});
