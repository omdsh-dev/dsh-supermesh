import type { RepositorySourceKind } from '@/database/types'
import type { RepositoryMutationResult } from '@/service/repository.types'
import { defineHandler, HTTPError, readBody } from 'h3'
import { repository } from '@/service/repository'

interface CreateRepositoryBody {
  sourceKind?: RepositorySourceKind
  projectId?: string
  projectName?: string
  directory?: string
  url?: string
  remoteUrl?: string
  name?: string
  slug?: string
  defaultBranch?: string
}

const VALID_KINDS: readonly RepositorySourceKind[] = ['local', 'clone', 'init']

function isOptionalString(value: unknown): value is string | undefined {
  return value === undefined || typeof value === 'string'
}

export default defineHandler(async (event): Promise<RepositoryMutationResult> => {
  const body = await readBody<CreateRepositoryBody>(event)
  if (
    !body
    || typeof body !== 'object'
    || Array.isArray(body)
    || (body.sourceKind !== undefined && !VALID_KINDS.includes(body.sourceKind))
    || !isOptionalString(body.projectId)
    || !isOptionalString(body.projectName)
    || !isOptionalString(body.directory)
    || !isOptionalString(body.url)
    || !isOptionalString(body.remoteUrl)
    || !isOptionalString(body.name)
    || !isOptionalString(body.slug)
    || !isOptionalString(body.defaultBranch)
  ) {
    throw new HTTPError({ status: 400, message: 'invalid_repository_request' })
  }

  const resolvedUrl = body.url?.trim() || body.remoteUrl?.trim()
  const sourceKind: RepositorySourceKind | undefined = body.sourceKind
    ?? (resolvedUrl ? 'clone' : body.directory?.trim() ? 'local' : undefined)

  if (!sourceKind)
    throw new HTTPError({ status: 400, message: 'invalid_repository_request' })

  try {
    if (sourceKind === 'local') {
      if (!body.directory?.trim())
        throw new HTTPError({ status: 400, message: 'repository_directory_required' })
      return await repository.addLocal({
        projectId: body.projectId,
        projectName: body.projectName,
        directory: body.directory,
        name: body.name,
        slug: body.slug,
        defaultBranch: body.defaultBranch,
      })
    }
    if (sourceKind === 'clone') {
      if (!resolvedUrl)
        throw new HTTPError({ status: 400, message: 'repository_url_required' })
      return await repository.cloneRemote({
        projectId: body.projectId,
        projectName: body.projectName,
        url: resolvedUrl,
        name: body.name,
        slug: body.slug,
        directory: body.directory,
        defaultBranch: body.defaultBranch,
      }, event.req.signal)
    }
    const name = body.name?.trim() || body.projectName?.trim()
    if (!name)
      throw new HTTPError({ status: 400, message: 'repository_name_required' })
    return await repository.initLocal({
      projectId: body.projectId,
      projectName: body.projectName,
      name,
      slug: body.slug,
      directory: body.directory,
      defaultBranch: body.defaultBranch,
    }, event.req.signal)
  }
  catch (error) {
    if (error instanceof HTTPError)
      throw error
    const reason = error instanceof Error ? error.message : ''
    if (reason === 'project_not_found')
      throw new HTTPError({ status: 404, message: reason })
    const badRequest = [
      'project_not_group',
      'invalid_repository_remote',
      'invalid_workspace_name',
      'invalid_repository_name',
      'invalid_repository_source_kind',
      'forbidden_repository_path',
      'not_a_git_repository',
      'invalid_repository_directory',
      'repository_directory_required',
      'repository_url_required',
      'repository_name_required',
    ].includes(reason)
    if (badRequest)
      throw new HTTPError({ status: 400, message: reason })
    const conflict = [
      'repository_path_conflict',
      'repository_remote_mismatch',
      'repository_already_registered',
      'repository_remote_already_registered',
    ].includes(reason)
    if (conflict)
      throw new HTTPError({ status: 409, message: reason })
    if (reason === 'repository_clone_cancelled')
      throw new HTTPError({ status: 408, message: reason })
    if (reason === 'repository_clone_timeout')
      throw new HTTPError({ status: 504, message: reason })
    throw new HTTPError({
      status: 502,
      message: ['repository_clone_failed', 'repository_init_failed', 'repository_registration_failed'].includes(reason)
        ? reason
        : 'repository_registration_failed',
    })
  }
})
