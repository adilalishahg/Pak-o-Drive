/** Load only the optional icon set actually selected; admin previews need all. */
export const ICON_STYLESHEETS = {
  material: ['https://fonts.googleapis.com/icon?family=Material+Icons+Round&display=swap'],
  remix: ['https://cdn.jsdelivr.net/npm/remixicon@4.2.0/fonts/remixicon.css'],
  phosphor: ['https://unpkg.com/@phosphor-icons/web@2.0.3/src/regular/style.css','https://unpkg.com/@phosphor-icons/web@2.0.3/src/fill/style.css'],
} as const;
export function iconStylesheetsFor(library?: string, admin = false): readonly string[] {
  if (admin) return Object.values(ICON_STYLESHEETS).flat();
  return ICON_STYLESHEETS[library as keyof typeof ICON_STYLESHEETS] || [];
}
