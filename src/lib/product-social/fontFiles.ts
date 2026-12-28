import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { INTER_BOLD_BASE64, INTER_REGULAR_BASE64 } from '../fonts/fontBase64';
import { INTER_OFL_LICENSE } from '../fonts/interOfl';

// Exact copies of the repository's original Inter fonts. A static import embeds these
// bytes in the server code even if a serverless packager discards traced loose TTFs.
const fonts = [
  { name: 'Inter-Bold.ttf', base64: INTER_BOLD_BASE64, sha256: 'e0b3cad6de618fb83ef2dec26499beb6011a90971090a63dcf904670e13c53ec' },
  { name: 'Inter-Regular.ttf', base64: INTER_REGULAR_BASE64, sha256: '7c7c718a62e315a83fb5b5b0b086028bae10fc153701cf0f0b168e5f5a0c28f9' },
] as const;
const digest = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');

let cached: { directory: string; files: string[] } | undefined;
function removePrivateDirectory(directory: string | undefined) {
  if (directory) { try { rmSync(directory, { recursive: true, force: true }); } catch {} }
}
function intact(files: string[]) {
  try { return fonts.every((font, i) => digest(readFileSync(files[i])) === font.sha256); }
  catch { return false; }
}

/** Resvg needs actual font paths. Materialize verified bundled bytes in a private,
 * writable runtime temp directory, never in the read-only app bundle or cwd.
 * Reuse only intact files; regenerate if a warm runtime's temp files disappear.
 */
export function productSocialFontFiles(): string[] {
  if (cached && intact(cached.files)) return [...cached.files];
  removePrivateDirectory(cached?.directory);
  cached = undefined;

  let directory: string | undefined;
  try {
    // mkdtemp creates a private directory; each file is exclusively created with owner-only access.
    directory = mkdtempSync(path.join(tmpdir(), 'pakodrive-social-fonts-'));
    const files = fonts.map(font => {
      const bytes = Buffer.from(font.base64, 'base64');
      if (digest(bytes) !== font.sha256) throw new Error('Embedded font integrity check failed');
      const file = path.join(directory!, font.name);
      writeFileSync(file, bytes, { mode: 0o600, flag: 'wx' });
      return file;
    });
    writeFileSync(path.join(directory, 'INTER-OFL.txt'), INTER_OFL_LICENSE, { mode: 0o600, flag: 'wx' });
    if (!intact(files)) throw new Error('Materialized font integrity check failed');
    cached = { directory, files };
    return [...files];
  } catch {
    removePrivateDirectory(directory);
    // Fail closed: do not send an unpriced photo or switch to possibly absent system glyphs.
    throw new Error('Product price artwork font unavailable');
  }
}
