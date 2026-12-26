export const cloudinaryLoader = ({ src, width, quality }: { src: string; width: number; quality?: number }) => {
  // If the image is not hosted on Cloudinary, return as-is
  if (!src || !src.startsWith('https://res.cloudinary.com/')) {
    return src;
  }

  // Use smaller encodings for thumbnails. Keep the original quality for detail views.
  const qParam = quality ? `q_${quality}` : width <= 640 ? 'q_auto:eco' : 'q_auto:good';
  // f_auto auto-serves AVIF (or WebP fallback), dpr_auto handles retina screens
  const transformations = `f_auto,${qParam},c_limit,w_${width || 800},fl_immutable_cache`;

  // Insert transformations into Cloudinary URL
  const uploadIndex = src.indexOf('/upload/');
  if (uploadIndex !== -1) {
    const prefix = src.substring(0, uploadIndex + 8);
    const suffix = src.substring(uploadIndex + 8);
    if (suffix.startsWith('s--') || /^f_auto(?:,|\/)/.test(suffix)) return src;
    return `${prefix}${transformations}/${suffix}`;
  }

  return src;
};

// A bounded set of responsive widths. Skip signed or already transformed URLs
// when the loader returns the same URL, so the browser never gets false sizes.
export function responsiveCloudinarySrcSet(src: string, quality?: number): string | undefined {
  const widths = [160, 240, 320, 480, 640, 828, 1080, 1280, 1600];
  const candidates = widths.map(width => cloudinaryLoader({ src, width, quality }));
  if (candidates.every(candidate => candidate === src)) return undefined;
  return candidates.map((candidate, i) => `${candidate} ${widths[i]}w`).join(', ');
}
