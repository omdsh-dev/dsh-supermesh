import type { ChatChannelConfig, ChatChannelId, ChatScope } from '@/types/chat'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { now } from '@/channel/_shared/primitives'
import { normalizeChatConfig } from '@/channel/chat/config'
import { storage } from '@/storage'

export const ADMIN_BIND_DEFAULT_TTL_SECONDS = 600
export const ADMIN_BIND_MIN_TTL_SECONDS = 60
export const ADMIN_BIND_MAX_TTL_SECONDS = 3_600
const ADMIN_BIND_RETENTION_MS = 24 * 60 * 60_000
const ADMIN_BIND_MAX_RECORDS = 50
const ADMIN_BIND_STORAGE_KEY = 'admin-bind-tokens.json'
const CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'
const CODE_REGEX = /^(?:(?:\/?(?:bind|admin)|绑定)\s+)?(SM-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4})$/i

export type AdminBindTokenStatus = 'pending' | 'used' | 'expired' | 'revoked'

export interface StoredAdminBindToken {
  id: string
  tokenHash: string
  codeHint: string
  channelId?: ChatChannelId
  account?: string
  status: AdminBindTokenStatus
  createdAt: string
  expiresAt: string
  usedAt?: string
  boundChannelId?: ChatChannelId
  boundSenderId?: string
  boundSenderName?: string
}

export interface AdminBindTokenView {
  id: string
  codeHint: string
  channelId?: ChatChannelId
  account?: string
  status: AdminBindTokenStatus
  createdAt: string
  expiresAt: string
  usedAt?: string
  boundChannelId?: ChatChannelId
  boundSenderId?: string
  boundSenderName?: string
}

export interface CreateAdminBindTokenInput {
  channelId?: ChatChannelId
  account?: string
  ttlSeconds?: number
}

export interface RedeemAdminBindTokenInput {
  code: string
  channelId: ChatChannelId
  senderId: string
  senderName: string
  scope: ChatScope
  chatId: string
  chatTitle?: string
}

export type RedeemAdminBindOutcome
  = | { status: 'bound', token: AdminBindTokenView }
    | { status: 'invalid' | 'expired' | 'used' | 'revoked' | 'wrong_channel' }

let tokenLock: Promise<unknown> = Promise.resolve()

function serializeTokenOp<T>(fn: () => Promise<T>): Promise<T> {
  const next = tokenLock.then(fn)
  tokenLock = next.then(() => undefined, () => undefined)
  return next
}

export function generateAdminBindCode(): string {
  const bytes = randomBytes(12)
  let raw = ''
  for (let i = 0; i < 12; i++)
    raw += CODE_ALPHABET[bytes[i]! % CODE_ALPHABET.length]!
  return `SM-${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}`
}

export function normalizeAdminBindCode(raw: string): string {
  return raw.trim().toUpperCase()
}

export function hashAdminBindCode(code: string): string {
  return createHash('sha256').update(normalizeAdminBindCode(code)).digest('hex')
}

export function formatAdminBindCodeHint(code: string): string {
  const normalized = normalizeAdminBindCode(code)
  const parts = normalized.split('-')
  if (parts.length !== 4)
    return 'SM-••••-••••-••••'
  return `${parts[0]}-${parts[1]}-••••-${parts[3]}`
}

export function extractAdminBindCode(text: string): string | null {
  if (!text)
    return null
  let cleaned = text.trim()
  // Strip leading @mention tokens (e.g. Feishu "@Bot SM-XXXX-XXXX-XXXX").
  cleaned = cleaned.replace(/^(?:@\S+\s+)+/, '').trim()
  // Strip surrounding quotes or backticks if user copied with markdown formatting.
  cleaned = cleaned.replace(/^[`"'「『【]+|[`"'」』】]+$/g, '').trim()
  const match = CODE_REGEX.exec(cleaned)
  return match?.[1] ? normalizeAdminBindCode(match[1]) : null
}

function toView(record: StoredAdminBindToken): AdminBindTokenView {
  return {
    id: record.id,
    codeHint: record.codeHint,
    ...(record.channelId ? { channelId: record.channelId } : {}),
    ...(record.account ? { account: record.account } : {}),
    status: record.status,
    createdAt: record.createdAt,
    expiresAt: record.expiresAt,
    ...(record.usedAt ? { usedAt: record.usedAt } : {}),
    ...(record.boundChannelId ? { boundChannelId: record.boundChannelId } : {}),
    ...(record.boundSenderId ? { boundSenderId: record.boundSenderId } : {}),
    ...(record.boundSenderName ? { boundSenderName: record.boundSenderName } : {}),
  }
}

function parseStoredTokens(raw: unknown): StoredAdminBindToken[] {
  if (!Array.isArray(raw))
    return []
  const items: StoredAdminBindToken[] = []
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry))
      continue
    const obj = entry as Record<string, unknown>
    if (
      typeof obj.id !== 'string'
      || typeof obj.tokenHash !== 'string'
      || typeof obj.codeHint !== 'string'
      || typeof obj.createdAt !== 'string'
      || typeof obj.expiresAt !== 'string'
    ) {
      continue
    }
    const status: AdminBindTokenStatus = obj.status === 'used' || obj.status === 'expired' || obj.status === 'revoked'
      ? obj.status
      : 'pending'
    items.push({
      id: obj.id,
      tokenHash: obj.tokenHash,
      codeHint: obj.codeHint,
      ...(typeof obj.channelId === 'string' && obj.channelId ? { channelId: obj.channelId as ChatChannelId } : {}),
      ...(typeof obj.account === 'string' && obj.account ? { account: obj.account } : {}),
      status,
      createdAt: obj.createdAt,
      expiresAt: obj.expiresAt,
      ...(typeof obj.usedAt === 'string' && obj.usedAt ? { usedAt: obj.usedAt } : {}),
      ...(typeof obj.boundChannelId === 'string' && obj.boundChannelId ? { boundChannelId: obj.boundChannelId as ChatChannelId } : {}),
      ...(typeof obj.boundSenderId === 'string' && obj.boundSenderId ? { boundSenderId: obj.boundSenderId } : {}),
      ...(typeof obj.boundSenderName === 'string' && obj.boundSenderName ? { boundSenderName: obj.boundSenderName } : {}),
    })
  }
  return items
}

function refreshAndPrune(items: StoredAdminBindToken[], nowMs: number): { list: StoredAdminBindToken[], changed: boolean } {
  let changed = false
  const cutoffMs = nowMs - ADMIN_BIND_RETENTION_MS
  const next: StoredAdminBindToken[] = []
  for (const item of items) {
    const expiresMs = Date.parse(item.expiresAt)
    const createdMs = Date.parse(item.createdAt)
    let record = item
    if (record.status === 'pending' && Number.isFinite(expiresMs) && expiresMs <= nowMs) {
      record = { ...record, status: 'expired' }
      changed = true
    }
    const referenceMs = record.usedAt ? Date.parse(record.usedAt) : (Number.isFinite(expiresMs) ? expiresMs : createdMs)
    if (record.status !== 'pending' && Number.isFinite(referenceMs) && referenceMs < cutoffMs) {
      changed = true
      continue
    }
    next.push(record)
  }
  next.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  if (next.length > ADMIN_BIND_MAX_RECORDS) {
    changed = true
    next.length = ADMIN_BIND_MAX_RECORDS
  }
  return { list: next, changed }
}

async function readTokensUnlocked(): Promise<StoredAdminBindToken[]> {
  const raw: unknown = await storage.getItem(ADMIN_BIND_STORAGE_KEY)
  return parseStoredTokens(raw)
}

async function writeTokensUnlocked(items: StoredAdminBindToken[]): Promise<void> {
  await storage.setItem(ADMIN_BIND_STORAGE_KEY, items)
}

export async function createAdminBindToken(
  input: CreateAdminBindTokenInput = {},
  nowMs = Date.now(),
): Promise<{ token: AdminBindTokenView, code: string }> {
  const rawTtl = input.ttlSeconds ?? ADMIN_BIND_DEFAULT_TTL_SECONDS
  const ttlSeconds = Number.isFinite(rawTtl)
    ? Math.max(ADMIN_BIND_MIN_TTL_SECONDS, Math.min(ADMIN_BIND_MAX_TTL_SECONDS, Math.trunc(rawTtl)))
    : ADMIN_BIND_DEFAULT_TTL_SECONDS
  const account = input.account?.trim() || undefined
  const code = generateAdminBindCode()
  const createdAt = new Date(nowMs).toISOString()
  const expiresAt = new Date(nowMs + ttlSeconds * 1000).toISOString()
  const record: StoredAdminBindToken = {
    id: randomUUID(),
    tokenHash: hashAdminBindCode(code),
    codeHint: formatAdminBindCodeHint(code),
    ...(input.channelId ? { channelId: input.channelId } : {}),
    ...(account ? { account } : {}),
    status: 'pending',
    createdAt,
    expiresAt,
  }

  await serializeTokenOp(async () => {
    const existing = await readTokensUnlocked()
    const { list } = refreshAndPrune([record, ...existing], nowMs)
    await writeTokensUnlocked(list)
  })

  return { token: toView(record), code }
}

export async function listAdminBindTokens(
  channelId?: ChatChannelId,
  nowMs = Date.now(),
): Promise<AdminBindTokenView[]> {
  const existing = await readTokensUnlocked()
  const { list } = refreshAndPrune(existing, nowMs)
  const filtered = channelId
    ? list.filter(item => !item.channelId || item.channelId === channelId || item.boundChannelId === channelId)
    : list
  return filtered.map(toView)
}

export async function revokeAdminBindToken(id: string, nowMs = Date.now()): Promise<boolean> {
  const trimmed = id.trim()
  if (!trimmed)
    return false
  return serializeTokenOp(async () => {
    const existing = await readTokensUnlocked()
    const { list } = refreshAndPrune(existing, nowMs)
    const idx = list.findIndex(item => item.id === trimmed)
    if (idx < 0)
      return false
    if (list[idx]!.status !== 'pending')
      return false
    list[idx] = { ...list[idx]!, status: 'revoked' }
    await writeTokensUnlocked(list)
    return true
  })
}

export async function redeemAdminBindToken(
  input: RedeemAdminBindTokenInput,
  nowMs = Date.now(),
): Promise<RedeemAdminBindOutcome> {
  const normalized = normalizeAdminBindCode(input.code)
  if (!normalized)
    return { status: 'invalid' }
  const targetHash = hashAdminBindCode(normalized)

  return serializeTokenOp(async () => {
    const existing = await readTokensUnlocked()
    const { list, changed } = refreshAndPrune(existing, nowMs)
    const idx = list.findIndex(item => item.tokenHash === targetHash)
    if (idx < 0) {
      if (changed)
        await writeTokensUnlocked(list)
      return { status: 'invalid' }
    }
    const found = list[idx]!
    if (found.status === 'used')
      return { status: 'used' }
    if (found.status === 'revoked')
      return { status: 'revoked' }
    if (found.status === 'expired' || Date.parse(found.expiresAt) <= nowMs) {
      list[idx] = { ...found, status: 'expired' }
      await writeTokensUnlocked(list)
      return { status: 'expired' }
    }
    if (found.channelId && found.channelId !== input.channelId)
      return { status: 'wrong_channel' }

    const updated: StoredAdminBindToken = {
      ...found,
      status: 'used',
      usedAt: new Date(nowMs).toISOString(),
      boundChannelId: input.channelId,
      boundSenderId: input.senderId.trim(),
      boundSenderName: input.senderName.trim() || input.senderId.trim(),
    }
    list[idx] = updated
    await writeTokensUnlocked(list)
    return { status: 'bound', token: toView(updated) }
  })
}

export function applyAdminBindToConfig(
  config: ChatChannelConfig,
  input: { senderId: string, account?: string },
): ChatChannelConfig {
  const senderId = input.senderId.trim()
  if (!senderId)
    return config
  const senderKey = senderId.toLowerCase()
  const account = input.account?.trim()

  const allowUsers = [...config.access.allowUsers]
  let bindings = (config.access.bindings ?? []).map(binding => ({
    account: binding.account,
    userIds: [...binding.userIds],
  }))

  if (account) {
    const accountKey = account.toLowerCase()
    bindings = bindings
      .map(binding => ({
        account: binding.account,
        userIds: binding.account.toLowerCase() === accountKey
          ? binding.userIds
          : binding.userIds.filter(id => id.trim().toLowerCase() !== senderKey),
      }))
      .filter(binding => binding.userIds.length > 0 || binding.account.toLowerCase() === accountKey)

    const existingBinding = bindings.find(binding => binding.account.toLowerCase() === accountKey)
    if (existingBinding) {
      if (!existingBinding.userIds.some(id => id.trim().toLowerCase() === senderKey))
        existingBinding.userIds.push(senderId)
    }
    else {
      bindings.push({ account, userIds: [senderId] })
    }

    if (!allowUsers.some(entry => entry.trim().toLowerCase() === accountKey))
      allowUsers.push(account)
  }
  else {
    if (!allowUsers.some(entry => entry.trim().toLowerCase() === senderKey))
      allowUsers.push(senderId)
  }

  return normalizeChatConfig({
    ...config,
    access: {
      ...config.access,
      allowUsers,
      ...(bindings.length > 0 ? { bindings } : {}),
    },
    updatedAt: now(),
  })
}
