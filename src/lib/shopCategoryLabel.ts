/** Display a category slug without changing the underlying route/filter key. */
export function shopCategoryLabel(slug: string): string {
  return slug.split(/[-_]+/).filter(Boolean).map(word => {
    const upper = word.toUpperCase();
    return ['LED', 'USB', 'GPS', 'EV', 'AC', 'TV', 'RGB', 'COB'].includes(upper)
      ? upper : word.charAt(0).toUpperCase() + word.slice(1);
  }).join(' ');
}
