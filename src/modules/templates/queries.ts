import { queryOptions } from '@tanstack/react-query'

import { getTemplate, listTemplates } from './api'

export const templateKeys = {
  all: ['templates'] as const,
  detail: (templateId: string) => ['templates', templateId] as const,
}

export const templatesQuery = () => queryOptions({
  queryKey: templateKeys.all,
  queryFn: listTemplates,
})

export const templateQuery = (templateId: string) => queryOptions({
  queryKey: templateKeys.detail(templateId),
  queryFn: () => getTemplate(templateId),
  enabled: Boolean(templateId),
})
