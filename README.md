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

Revealed marks fade in rather than pop. The caret glides between positions. All motion is turned off when the system asks for reduced motion.

### Tables

GFM tables render as a grid. Clicking a cell, or moving the cursor into the table, shows it as raw Markdown with the cursor in that cell. While the table is raw:

| Key         | Action                                                                                                |
| ----------- | ----------------------------------------------------------------------------------------------------- |
| `Tab`       | Next cell; adds a row after the last cell                                                             |
| `Shift-Tab` | Previous cell                                                                                         |
| `Enter`     | Same column in the next row; adds a row after the last row, and on an empty last row leaves the table |

These only move the cursor and never rewrite your table; an added row is a plain `|  |  |`, undoable on its own. Cells render bold, italic, strikethrough, code and links; only `http(s):`, `mailto:` and relative links get an `href`. Tables inside block quotes and lists stay as raw Markdown.

### Styling

Set these CSS custom properties on the editor or any ancestor:

| Property               | Default                   | Controls                        |
| ---------------------- | ------------------------- | ------------------------------- |
| `--sd-font-family`     | `system-ui, sans-serif`   | Text font                       |
| `--sd-font-size`       | `1rem`                    | Base font size                  |
| `--sd-line-height`     | `1.6`                     | Line height                     |
| `--sd-font-mono`       | `ui-monospace, monospace` | Inline code font                |
| `--sd-padding-block`   | `1rem`                    | Space above and below the text  |
| `--sd-mark-color`      | `#9ca3af`                 | Colour of revealed syntax marks |
| `--sd-link-color`      | `#2563eb`                 | Link colour                     |
| `--sd-table-border`    | `#e5e7eb`                 | Table cell borders              |
| `--sd-table-header-bg` | `#f9fafb`                 | Table header background         |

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
