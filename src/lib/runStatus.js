// How many results have each status. Used wherever a run's progress is shown.
export function countByStatus(results) {
  const counts = { pass: 0, fail: 0, blocked: 0, skipped: 0, pending: 0 };
  for (const result of results) {
    if (result.status in counts) counts[result.status] += 1;
  }
  return counts;
}
