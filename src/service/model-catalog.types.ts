import type { ModelSelection } from '@deepseek-ai/dsh-agent'
import type { LlmModelBadge } from '@deepseek-ai/dsh-llm'

export interface ModelCatalogEffort {
  id: string
  name: string
  description?: string
}

export interface ModelCatalogReasoning {
  efforts: ModelCatalogEffort[]
  defaultEffort?: string
}

export interface ModelCatalogModel {
  id: string
  name: string
  description?: string
  reasoning?: ModelCatalogReasoning
  badge?: LlmModelBadge
}

export interface ModelCatalogGroup {
  id: string
  name: string
  models: ModelCatalogModel[]
}

export interface ModelCatalogFailure {
  id: string
  name: string
  message: string
}

export interface ModelCatalog {
  default: ModelSelection
  routableProviders: string[]
  groups: ModelCatalogGroup[]
  failures: ModelCatalogFailure[]
}
