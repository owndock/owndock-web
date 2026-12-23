export type ResourceOption = { value: string; label: string }

export function resourceOptions<T extends { id: string }>(
  items: T[] | undefined,
  selectedId: string | null | undefined,
  label: (item: T) => string,
  english: boolean,
): ResourceOption[] {
  const options = (items ?? []).map((item) => ({ value: item.id, label: label(item) }))
  return preserveSelectedOption(options, selectedId, english)
}

export function preserveSelectedOption(options: ResourceOption[], selectedId: string | null | undefined, english: boolean): ResourceOption[] {
  if (!selectedId || options.some((option) => option.value === selectedId)) return options
  return [{ value: selectedId, label: `${selectedId} · ${english ? 'unavailable' : '已不可用'}` }, ...options]
}
