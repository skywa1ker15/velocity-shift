/**
 * Handing a run on: the device's own share sheet where there is one, the clipboard, or a file. The
 * game posts nothing anywhere itself. Each returns what to tell the player.
 */
export interface Sent {
  ok: boolean;
  text: string;
}
const done = (text: string): Sent => ({ ok: true, text });
const refused = (text: string): Sent => ({ ok: false, text });

const fileOf = (b: Blob) => new File([b], 'velocity-shift-run.png', { type: b.type });

/** Does this device have a share sheet that takes the link? */
export const canShare = () => typeof navigator.share === 'function';

export async function shareRun(text: string, url: string, image: Blob | null): Promise<Sent> {
  const files = image ? [fileOf(image)] : [];
  const withImage = files.length > 0 && !!navigator.canShare?.({ files, text, url });
  try {
    await navigator.share(withImage ? { files, text, url } : { text, url });
    return done(
      withImage ? 'Handed over.' : 'Link handed over. This device does not share the picture with it.',
    );
  } catch (e) {
    return (e as Error)?.name === 'AbortError'
      ? refused('Nothing was shared.')
      : refused('The browser refused to share. Copy the link instead.');
  }
}

export async function copyLink(url: string): Promise<Sent> {
  try {
    await navigator.clipboard.writeText(url);
    return done('Link copied.');
  } catch {
    return refused('The browser refused to copy. Select the link above and copy it yourself.');
  }
}

export async function copyImage(image: Blob | null): Promise<Sent> {
  if (!image) return refused('The picture is not ready.');
  try {
    await navigator.clipboard.write([new ClipboardItem({ [image.type]: image })]);
    return done('Picture copied.');
  } catch {
    return refused('The browser refused to copy the picture. Save it instead.');
  }
}

export function saveImage(image: Blob | null): Sent {
  if (!image) return refused('The picture is not ready.');
  const url = URL.createObjectURL(image);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileOf(image).name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return done('Picture sent to your downloads.');
}
