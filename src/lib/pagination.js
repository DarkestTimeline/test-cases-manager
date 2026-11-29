// Page numbers come from the URL, so they can be anything: "-3", "abc",
// "99999999999". This always gives a sensible page.
export const MAX_PAGE = 10000;

export function parsePage(value) {
  const n = Number.parseInt(value, 10);
  if (!Number.isFinite(n) || n < 1) return 1;
  return Math.min(n, MAX_PAGE);
}
