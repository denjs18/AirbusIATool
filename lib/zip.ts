/**
 * Écriture d'une archive ZIP sans compression.
 *
 * Les fichiers Word et Excel sont des archives ZIP de fichiers XML. Les produire
 * ici, sans bibliothèque, garde l'application légère et sans dépendance de plus
 * à faire valider par l'IT. Sans compression, le format tient en trois
 * structures ; les fichiers produits font quelques dizaines de kilo-octets.
 */

export interface ZipEntry {
  name: string;
  content: string;
}

let table: Uint32Array | undefined;

function crc32(bytes: Uint8Array): number {
  if (!table) {
    table = new Uint32Array(256);
    for (let n = 0; n < 256; n += 1) {
      let c = n;
      for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[n] = c >>> 0;
    }
  }
  let crc = 0xffffffff;
  for (const byte of bytes) crc = table[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/** Date fixe : un même contenu donne toujours exactement le même fichier. */
const DOS_DATE = ((2026 - 1980) << 9) | (1 << 5) | 1;
const UTF8_NAMES = 0x0800;

export function createZip(entries: ZipEntry[]): Uint8Array<ArrayBuffer> {
  const encoder = new TextEncoder();
  const files = entries.map((entry) => {
    const data = encoder.encode(entry.content);
    return { name: encoder.encode(entry.name), data, crc: crc32(data) };
  });

  const size =
    files.reduce((sum, f) => sum + 30 + 46 + 2 * f.name.length + f.data.length, 0) + 22;
  const out = new Uint8Array(size);
  const view = new DataView(out.buffer);
  let at = 0;
  const u16 = (value: number) => {
    view.setUint16(at, value, true);
    at += 2;
  };
  const u32 = (value: number) => {
    view.setUint32(at, value, true);
    at += 4;
  };
  const bytes = (value: Uint8Array) => {
    out.set(value, at);
    at += value.length;
  };
  /** Champs communs à l'en-tête local et au répertoire central. */
  const common = (file: (typeof files)[number]) => {
    u16(20);
    u16(UTF8_NAMES);
    u16(0);
    u16(0);
    u16(DOS_DATE);
    u32(file.crc);
    u32(file.data.length);
    u32(file.data.length);
    u16(file.name.length);
    u16(0);
  };

  const offsets: number[] = [];
  for (const file of files) {
    offsets.push(at);
    u32(0x04034b50);
    common(file);
    bytes(file.name);
    bytes(file.data);
  }

  const directory = at;
  files.forEach((file, index) => {
    u32(0x02014b50);
    u16(20);
    common(file);
    u16(0);
    u16(0);
    u16(0);
    u32(0);
    u32(offsets[index]);
    bytes(file.name);
  });

  const directorySize = at - directory;
  u32(0x06054b50);
  u16(0);
  u16(0);
  u16(files.length);
  u16(files.length);
  u32(directorySize);
  u32(directory);
  u16(0);
  return out;
}

/** Échappe un texte pour du XML, en retirant les caractères que XML interdit. */
export function xml(value: string): string {
  return value
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
