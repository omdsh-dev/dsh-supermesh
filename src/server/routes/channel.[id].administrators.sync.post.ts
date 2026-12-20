import { defineHandler, getRouterParam, HTTPError, readBody } from 'h3'
import { syncAdministrators } from '@/service/admission'

interface SyncBody {
  chatId?: string
}

export default defineHandler(async (event) => {
  const id = getRouterParam(event, 'id', { decode: true })?.trim()
  if (!id)
    throw new HTTPError({ status: 400, message: 'invalid_administrators' })
  let body: unknown
  try {
    body = await readBody<SyncBody>(event)
  }
  catch {
    body = undefined
  }
  if (body !== undefined && body !== null) {
    if (typeof body !== 'object' || Array.isArray(body) || Object.keys(body as object).some(key => key !== 'chatId'))
      throw new HTTPError({ status: 400, message: 'invalid_sync_chat' })
    const chatId = (body as SyncBody).chatId
    if (chatId !== undefined && typeof chatId !== 'string')
      throw new HTTPError({ status: 400, message: 'invalid_sync_chat' })
  }
  try {
    return await syncAdministrators(id, (body as SyncBody | null | undefined)?.chatId)
  }
  catch (error) {
    if (error instanceof TypeError && (error.message === 'invalid_sync_chat' || error.message === 'sync_unsupported' || error.message === 'invalid_administrators'))
      throw new HTTPError({ status: 400, message: error.message })
    if (error instanceof Error && error.message === 'not_logged_in')
      throw new HTTPError({ status: 409, message: 'not_logged_in' })
    const code = error && typeof error === 'object' && 'code' in error && typeof error.code === 'string' ? error.code : ''
    if (code)
      throw new HTTPError({ status: code === 'forbidden' || code === 'not_found' || code === 'gone' ? 409 : 502, message: code })
    throw new HTTPError({ status: 502, message: 'member_sync_failed' })
  }
})
