import { el } from './dom.js';

/** Saving a file from the page and letting a person choose one. Nothing is sent anywhere. */

/**
 * Hands a text file to the browser to save, as if it had been downloaded.
 * @param {string} filename
 * @param {string} text
 * @param {string} [type] MIME type of the file.
 */
export function saveTextFile(filename, text, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = el('a', { attrs: { href: url, download: filename, hidden: true } });
  document.body.append(link);
  link.click();
  link.remove();
  // The browser starts the download at once; the address is let go a little later, not while it is still being used.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/**
 * A hidden file input with a way to open it, for a button of the caller's own.
 * @param {{ accept: string, onFile: (file: File) => void }} options `accept` as for `<input type="file">`.
 * @returns {{ el: HTMLInputElement, open: () => void }} Put `el` on the page, and call `open` from a click.
 */
export function createFileChooser({ accept, onFile }) {
  const input = el('input', { attrs: { type: 'file', accept, hidden: true, tabindex: -1 } });
  input.addEventListener('change', () => {
    const file = input.files?.[0];
    // Cleared so that choosing the same file again (after fixing something) still counts as a choice.
    input.value = '';
    if (file) onFile(file);
  });
  return { el: input, open: () => input.click() };
}
