/**
 * Copies text to the clipboard. Some browsers refuse (no permission, an embedded page): then the
 * field showing the text is selected instead, so the person can copy it by hand, and nothing is
 * reported as an app error.
 */
export function copyText(text: string, field?: HTMLInputElement | null): Promise<boolean> {
  const refused = () => {
    field?.focus();
    field?.select();
    return false;
  };
  if (!navigator.clipboard) return Promise.resolve(refused());
  return navigator.clipboard.writeText(text).then(() => true, refused);
}
