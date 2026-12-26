// Only accept the explicit internal origin, not arbitrary user-provided URLs.
export function cashierReturnPath(search: string, fallback = "/"): string {
  return new URLSearchParams(search).get("from")==="kasir"?"/?section=kasir":fallback;
}
