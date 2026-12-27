/** Match each saved caption to its actual source image, preserving form order. */
export function buildGalleryImageAltMap(primary?: string, gallery?: string[], alts?: string[]): Record<string, string> {
  const sourceImages = [primary, ...(gallery || [])].filter(Boolean) as string[];
  const map: Record<string, string> = {};
  sourceImages.forEach((url, idx) => {
    const text = alts?.[idx]?.trim();
    if (text && !Object.prototype.hasOwnProperty.call(map, url)) map[url] = text;
  });
  return map;
}
