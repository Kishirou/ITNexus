/** Copies text. The clipboard API only exists on https, so plain http uses the old way. */
export async function copyText(text: string): Promise<boolean> {
  try { if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(text); return true; } } catch { /* fall through */ }
  const el = document.createElement('textarea');
  el.value = text; el.setAttribute('readonly', ''); el.style.position = 'fixed'; el.style.opacity = '0';
  document.body.appendChild(el); el.select();
  try { return document.execCommand('copy'); } finally { el.remove(); }
}
