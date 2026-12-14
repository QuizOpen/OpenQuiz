/** Kopiert in die Zwischenablage; `false`, wenn der Browser beide Wege verweigert. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Ohne Clipboard-API (etwa über http im Heimnetz): über ein unsichtbares Textfeld klassisch kopieren.
    const area = document.createElement('textarea');
    area.value = text;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.append(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  }
}
