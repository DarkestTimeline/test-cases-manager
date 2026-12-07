// The link of a list page with its filters in the query string. Empty values
// and page 1 are left out, so the plain list keeps a clean address.
//   buildListHref("/projects/DEMO/runs", { status: "completed", mine: true, page: 3 })
//   -> "/projects/DEMO/runs?status=completed&mine=true&page=3"
export function buildListHref(path, params) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === null || value === undefined || value === "" || value === false) {
      continue;
    }
    if (key === "page" && !(value > 1)) continue;
    query.set(key, value === true ? "true" : String(value));
  }
  const qs = query.toString();
  return qs ? `${path}?${qs}` : path;
}
