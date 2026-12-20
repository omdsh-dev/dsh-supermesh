import type { Page } from '@/client/store'

export type ReturnPage = 'overview' | 'ticket' | 'activity' | 'project' | 'chat' | 'trigger' | 'trigger/detail'

export interface ParsedRoute {
  page: Page
  ticketId: string | null
  channelId: string | null
  threadId: string | null
}

function safeDecode(segment: string): string {
  try {
    return decodeURIComponent(segment)
  }
  catch {
    return segment
  }
}

export function normalizeHashPath(hash: string): string | null {
  const raw = hash.trim()
  if (!raw || raw === '#' || raw === '#/')
    return '/'
  const withoutHash = raw.startsWith('#') ? raw.slice(1) : raw
  if (!withoutHash.startsWith('/'))
    return null
  const [pathname] = withoutHash.split('?')
  return pathname || '/'
}

export function parseLocationHash(hash: string): ParsedRoute | null {
  const pathname = normalizeHashPath(hash)
  if (!pathname)
    return null
  const parts = pathname.split('/').filter(Boolean)
  if (parts.length === 0)
    return { page: 'overview', ticketId: null, channelId: null, threadId: null }

  const [head, second] = parts
  if (head === 'result' && second)
    return { page: 'result/detail', ticketId: safeDecode(second), channelId: null, threadId: null }
  if (head === 'ticket') {
    if (second)
      return { page: 'ticket/detail', ticketId: safeDecode(second), channelId: null, threadId: null }
    return { page: 'ticket', ticketId: null, channelId: null, threadId: null }
  }
  if (head === 'project')
    return { page: 'project', ticketId: null, channelId: null, threadId: null }
  if (head === 'channel') {
    if (second)
      return { page: 'channel/detail', ticketId: null, channelId: safeDecode(second), threadId: null }
    return { page: 'channel', ticketId: null, channelId: null, threadId: null }
  }
  if (head === 'activity')
    return { page: 'activity', ticketId: null, channelId: null, threadId: null }
  if (head === 'trigger') {
    if (second)
      return { page: 'trigger/detail', ticketId: null, channelId: null, threadId: safeDecode(second) }
    return { page: 'trigger', ticketId: null, channelId: null, threadId: null }
  }
  if (head === 'chat')
    return { page: 'chat', ticketId: null, channelId: null, threadId: null }
  if (head === 'setting')
    return { page: 'setting', ticketId: null, channelId: null, threadId: null }
  return null
}

export function isSupermeshDeepLinkHash(hash: string): boolean {
  const pathname = normalizeHashPath(hash)
  if (!pathname || pathname === '/')
    return false
  return parseLocationHash(hash) !== null
}

export function formatLocationHash(route: {
  page: Page
  ticketId?: string | null
  channelId?: string | null
  threadId?: string | null
}): string {
  switch (route.page) {
    case 'overview':
      return '#/'
    case 'ticket':
      return '#/ticket'
    case 'ticket/detail':
      return route.ticketId ? `#/ticket/${encodeURIComponent(route.ticketId)}` : '#/ticket'
    case 'result/detail':
      return route.ticketId ? `#/result/${encodeURIComponent(route.ticketId)}` : '#/ticket'
    case 'project':
      return '#/project'
    case 'channel':
      return '#/channel'
    case 'channel/detail':
      return route.channelId ? `#/channel/${encodeURIComponent(route.channelId)}` : '#/channel'
    case 'activity':
      return '#/activity'
    case 'trigger':
      return '#/trigger'
    case 'trigger/detail':
      return route.threadId ? `#/trigger/${encodeURIComponent(route.threadId)}` : '#/trigger'
    case 'chat':
      return '#/chat'
    case 'setting':
      return '#/setting'
  }
}

export function syncBrowserHash(route: {
  page: Page
  ticketId?: string | null
  channelId?: string | null
  threadId?: string | null
}): void {
  if (typeof window === 'undefined' || !window.history)
    return
  const nextHash = formatLocationHash(route)
  if (window.location.hash === nextHash)
    return
  try {
    window.history.replaceState(window.history.state, '', `${window.location.pathname}${window.location.search}${nextHash}`)
  }
  catch {
    window.location.hash = nextHash
  }
}
