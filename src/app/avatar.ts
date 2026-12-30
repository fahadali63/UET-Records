/** Makes a chosen picture into a small square avatar, on this device. */
const SIDE = 256;
export async function makeAvatar(f: Blob): Promise<string> {
  const img = await createImageBitmap(f), side = Math.min(img.width, img.height);
  const c = Object.assign(document.createElement('canvas'), { width: SIDE, height: SIDE }), g = c.getContext('2d')!;
  g.fillStyle = '#fff'; g.fillRect(0, 0, SIDE, SIDE);
  g.imageSmoothingQuality = 'high';
  // faces sit above the middle of a tall picture
  g.drawImage(img, (img.width - side) / 2, (img.height - side) * 0.3, side, side, 0, 0, SIDE, SIDE);
  img.close();
  return c.toDataURL('image/jpeg', 0.85);
}
