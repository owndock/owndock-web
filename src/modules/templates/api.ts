import { apiClient } from '../../shared/api/client'
import { createApiError } from '../../shared/api/errors'
import type { components } from '../../shared/api/generated/schema'

export type ApplicationTemplate = components['schemas']['Template']
export type CreateTemplateRequest = components['schemas']['CreateTemplateRequest']
export type UpdateTemplateRequest = components['schemas']['UpdateTemplateRequest']

export async function listTemplates() {
  const { data, error, response } = await apiClient.GET('/api/v1/templates')
  if (!data) throw createApiError(error, response)
  return data.items
}

export async function getTemplate(templateId: string) {
  const { data, error, response } = await apiClient.GET('/api/v1/templates/{template_id}', {
    params: { path: { template_id: templateId } },
  })
  if (!data) throw createApiError(error, response)
  return data
}

export async function createCustomTemplate(body: CreateTemplateRequest) {
  const { data, error, response } = await apiClient.POST('/api/v1/templates', { body })
  if (!data) throw createApiError(error, response)
  return data
}

export async function updateCustomTemplate(templateId: string, body: UpdateTemplateRequest) {
  const { data, error, response } = await apiClient.PATCH('/api/v1/templates/{template_id}', {
    params: { path: { template_id: templateId } },
    body,
  })
  if (!data) throw createApiError(error, response)
  return data
}
