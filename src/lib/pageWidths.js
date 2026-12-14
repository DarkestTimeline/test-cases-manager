// Everything inside a project (dashboards, lists, forms, detail pages and
// settings) uses the one wide width, so the left edge stays put as you move
// between them. Account pages (profile, admin) are a narrower centred column.
// "standard" is kept for anything that really is a short, single-column form.
export const PAGE = {
  full: "p-8 w-full max-w-6xl mx-auto",
  wide: "p-8 w-full max-w-6xl mx-auto",
  reports: "p-8 w-full max-w-6xl mx-auto",
  medium: "p-8 w-full max-w-3xl mx-auto",
  standard: "p-8 w-full max-w-2xl mx-auto",
  narrow: "p-8 w-full max-w-md mx-auto",
};
