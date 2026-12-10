/**
 * Reads a file as a `data:` URL. Pass it as `uploadImage` to embed pasted images in the
 * Markdown as base64: simple, but every image then lives inside the document.
 */
export function fileToDataUrl(file: Blob): Promise<string> {
	return new Promise((resolve, reject) => {
		const reader = new FileReader();
		reader.onload = () => resolve(reader.result as string);
		reader.onerror = () => reject(reader.error ?? new Error('Could not read the file'));
		reader.readAsDataURL(file);
	});
}
