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

### Images

`![alt](src "title")` renders the image right after its source. The source is hidden until the cursor touches it; the image stays put while you edit, so it never flickers or reloads. Obsidian's size suffix sets the size: `![cat|300](cat.png)` is 300px wide, `![cat|300x200](cat.png)` 300×200. An image that can't be loaded shows its alt text.

The editor doesn't decide where images live. Two props hand that to your app:

```svelte
<script lang="ts">
	import { MarkdownEditor, fileToDataUrl } from '@the-sumeet/sveltedown';

	// Relative paths in the note -> a route your app serves files from.
	const resolveImageUrl = (src: string) =>
		/^[a-z]+:/i.test(src) ? src : `/files/${encodeURIComponent(src)}`;

	// Save the file next to the note and write a relative path into the Markdown.
	const uploadImage = async (file: File) => {
		const name = await saveAttachment(file); // your app's storage
		return `attachments/${name}`;
	};
</script>

<MarkdownEditor bind:value {resolveImageUrl} {uploadImage} />
<!-- Or embed pasted images as base64: <MarkdownEditor uploadImage={fileToDataUrl} /> -->
```

- **`resolveImageUrl(src)`** maps the src written in the Markdown to a URL the browser can load: a file route, an `asset://` URL, a `blob:` URL. It may be async, and returning `null` skips the image. Each src is resolved once and cached; if your resolver throws, the image is tried again the next time it renders. While you edit an image's source, a new src isn't loaded until the cursor leaves it. Without it, only relative, `http(s):`, `blob:` and `data:image/` sources load; `javascript:`, `file:` and other schemes never do. Whatever your resolver returns is trusted.
- **`uploadImage(file)`** receives pasted or dropped image files and returns the src to write. A `![Uploading name…]()` placeholder shows while it runs and is replaced by `![name](src)`. One undo removes the finished image. If it rejects, the placeholder is removed and the error is logged, so show your own error UI from inside it. Text copied from spreadsheets and word processors still pastes as text, and images pasted into a table stay in their cell. Without it, pasted and dropped images are ignored.

### Styling

Set these CSS custom properties on the editor or any ancestor:

| Property                    | Default                   | Controls                          |
| --------------------------- | ------------------------- | --------------------------------- |
| `--sd-font-family`          | `system-ui, sans-serif`   | Text font                         |
| `--sd-font-size`            | `1rem`                    | Base font size                    |
| `--sd-line-height`          | `1.6`                     | Line height                       |
| `--sd-font-mono`            | `ui-monospace, monospace` | Inline code font                  |
| `--sd-padding-block`        | `1rem`                    | Space above and below the text    |
| `--sd-mark-color`           | `#9ca3af`                 | Colour of revealed syntax marks   |
| `--sd-link-color`           | `#2563eb`                 | Link colour                       |
| `--sd-table-border`         | `#e5e7eb`                 | Table cell borders                |
| `--sd-table-header-bg`      | `#f9fafb`                 | Table header background           |
| `--sd-image-radius`         | `4px`                     | Image corner radius               |
| `--sd-image-placeholder-bg` | `#f3f4f6`                 | Box shown while an image resolves |

### Props

| Prop              | Type                                                         | Description                                                                 |
| ----------------- | ------------------------------------------------------------ | --------------------------------------------------------------------------- |
| `value`           | `string` (bindable)                                          | The Markdown source.                                                        |
| `placeholder`     | `string`                                                     | Shown while the document is empty.                                          |
| `readonly`        | `boolean`                                                    | Prevents edits.                                                             |
| `class`           | `string`                                                     | Class on the wrapper element.                                               |
| `onchange`        | `(value: string) => void`                                    | Called after each user edit (not for external updates).                     |
| `resolveImageUrl` | `(src: string) => string \| null \| Promise<string \| null>` | Maps an image src to a loadable URL. See [Images](#images).                 |
| `uploadImage`     | `(file: File) => Promise<string>`                            | Stores a pasted or dropped image, returning its src. See [Images](#images). |

## Development

```sh
npm install
npm run dev        # playground at src/routes
npm test           # vitest (node + browser)
npm run check
```

## License

MIT
