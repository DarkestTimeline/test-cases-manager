// Supabase returns at most 1000 rows per request, however many match. This reads
// a whole result by asking page by page. Pass a function that builds a FRESH
// query each time (a query can only be sent once), without .range():
//
//   const { data, error } = await fetchAllRows(() =>
//     supabase.from("run_results").select("*").eq("test_run_id", id).order("position").order("id"),
//   );
//
// Give the query a full ordering (end with a unique column such as id), or rows
// can repeat or go missing between pages.
export async function fetchAllRows(buildQuery, pageSize = 1000) {
  const rows = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await buildQuery().range(from, from + pageSize - 1);
    if (error) return { data: null, error };
    rows.push(...data);
    if (data.length < pageSize) return { data: rows, error: null };
  }
}
