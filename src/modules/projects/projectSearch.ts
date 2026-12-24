import { matchOption } from '../../shared/ui/optionSearch'

export function matchesProject(query: string, name: string, id: string) {
  return matchOption(query, { label: name, value: id })
}
