/** Liest aus einer WebP-Datei, was beim Aufnehmen in data/images zählt: Maße und eingebettete Angaben. */
export interface WebpInfo {
  width: number;
  height: number;
  /** EXIF- oder XMP-Block. Darin stehen oft Titel und Urheber, also die Lösung. */
  hasMetadata: boolean;
}

/** `null`, wenn es keine lesbare WebP-Datei ist. */
export function inspectWebp(bytes: Buffer): WebpInfo | null {
  if (bytes.length < 20 || bytes.toString('latin1', 0, 4) !== 'RIFF' || bytes.toString('latin1', 8, 12) !== 'WEBP') return null;
  let size: { width: number; height: number } | null = null;
  let hasMetadata = false;
  for (let at = 12; at + 8 <= bytes.length; ) {
    const type = bytes.toString('latin1', at, at + 4);
    const length = bytes.readUInt32LE(at + 4);
    const data = bytes.subarray(at + 8, at + 8 + length);
    if (type === 'EXIF' || type === 'XMP ') hasMetadata = true;
    // VP8X (erweitert) steht vor den Bilddaten und nennt die Maße der Zeichenfläche.
    if (type === 'VP8X' && data.length >= 10) size = { width: data.readUIntLE(4, 3) + 1, height: data.readUIntLE(7, 3) + 1 };
    if (type === 'VP8 ' && !size && data.length >= 10) {
      size = { width: data.readUInt16LE(6) & 0x3fff, height: data.readUInt16LE(8) & 0x3fff };
    }
    if (type === 'VP8L' && !size && data.length >= 5) {
      const bits = data.readUInt32LE(1);
      size = { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
    }
    // Blöcke ungerader Länge sind auf eine gerade Zahl aufgefüllt.
    at += 8 + length + (length % 2);
  }
  return size && { ...size, hasMetadata };
}
