export function matchOption(query: string, option?: { label?: unknown; value?: unknown }) {
  const term = query.trim().toLowerCase()
  return !term || [option?.label, option?.value].some(field =>
    (typeof field === 'string' || typeof field === 'number') && String(field).toLowerCase().includes(term))
}
