const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const PROJECT_CODE_PATTERN = /^[A-Z0-9]{2,10}$/;

// Next gives a repeated query parameter (?search=a&search=b) as an array.
// Pages expect strings, so keep the first value of any repeated parameter.
export async function readSearchParams(searchParams) {
  const raw = (await searchParams) || {};
  const result = {};
  for (const [key, value] of Object.entries(raw)) {
    result[key] = Array.isArray(value) ? value[0] : value;
  }
  return result;
}

export function parseIdParam(value) {
  return UUID_PATTERN.test(value || "") ? value : null;
}

export function parseDateParam(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value || "") ? value : null;
}

// Project codes are stored uppercase; URLs are matched case-insensitively.
export function parseProjectCode(value) {
  const code = typeof value === "string" ? value.toUpperCase() : "";
  return PROJECT_CODE_PATTERN.test(code) ? code : null;
}
