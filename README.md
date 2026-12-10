# sveltedown

A seamless live-preview Markdown editor for Svelte 5, built on CodeMirror 6.

> **Work in progress.** Not published to npm yet.

## Usage

```svelte
<script lang="ts">
	import { MarkdownEditor } from '@the-sumeet/sveltedown';

	let value = $state('# Hello');
</script>

<MarkdownEditor bind:value placeholder="Start writing…" />
```

## Live preview

Syntax marks are hidden and the text is shown styled. Marks come back only for the element the cursor touches, and everything renders while the editor is unfocused. The document itself always stays plain Markdown.

| Element       | Syntax                     | Marks show when the cursor is |
| ------------- | -------------------------- | ----------------------------- |
| Headings 1–6  | `# Title` … `###### Title` | on the heading line           |
| Bold          | `**bold**`, `__bold__`     | in or next to the text        |
| Italic        | `*italic*`, `_italic_`     | in or next to the text        |
| Strikethrough | `~~gone~~`                 | in or next to the text        |

### Props

| Prop          | Type                      | Description                                             |
| ------------- | ------------------------- | ------------------------------------------------------- |
| `value`       | `string` (bindable)       | The Markdown source.                                    |
| `placeholder` | `string`                  | Shown while the document is empty.                      |
| `readonly`    | `boolean`                 | Prevents edits.                                         |
| `class`       | `string`                  | Class on the wrapper element.                           |
| `onchange`    | `(value: string) => void` | Called after each user edit (not for external updates). |

## Development

```sh
npm install
npm run dev        # playground at src/routes
npm test           # vitest (node + browser)
npm run check
```

## License

MIT
