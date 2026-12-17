import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { ticketAllowed, ticketAuthorizationRequired } from '@/channel/_shared/admission'

const repoRoot = fileURLToPath(new URL('..', import.meta.url))

let previousDshHome: string | undefined
let isolatedDir = ''
let setting: typeof import('@/service/setting').setting
let administrator: typeof import('@/service/administrator').administrator
let admission: typeof import('@/service/admission')
let storage: typeof import('@/storage').storage

beforeAll(async () => {
  previousDshHome = process.env.DSH_HOME
  const tempRoot = resolve(repoRoot, '.temp')
  await mkdir(tempRoot, { recursive: true })
  isolatedDir = await mkdtemp(join(tempRoot, 'admission-authorized-'))
  if (!resolve(isolatedDir).startsWith(`${tempRoot}\\`) && !resolve(isolatedDir).startsWith(`${tempRoot}/`))
    throw new Error(`Refusing test directory outside owned .temp: ${isolatedDir}`)
  process.env.DSH_HOME = join(isolatedDir, 'home')

  const paths = await import('@/config/paths')
  if (!resolve(paths.DSH_PLUGIN_HOME).startsWith(resolve(isolatedDir)))
    throw new Error(`Storage path was not isolated to temp directory: ${paths.DSH_PLUGIN_HOME}`)

  const settingMod = await import('@/service/setting')
  setting = settingMod.setting
  administrator = (await import('@/service/administrator')).administrator
  admission = await import('@/service/admission')
  const storageMod = await import('@/storage')
  storage = storageMod.storage
})

afterAll(async () => {
  await administrator.setForChannel('github', [])
  await administrator.setForChannel('gitlab', [])
  await storage?.dispose()
  if (previousDshHome === undefined)
    delete process.env.DSH_HOME
  else
    process.env.DSH_HOME = previousDshHome
  if (isolatedDir)
    await rm(isolatedDir, { recursive: true, force: true })
})

describe('按来源渠道隔离的管理员身份', () => {
  it('管理员身份去空白、大小写不敏感匹配，陌生人与空值不通过', async () => {
    await administrator.setForChannel('github', ['HairyF', ' admin-two '])
    expect(await admission.isChannelAdministrator('github', 'hairyf')).toBe(true)
    expect(await admission.isChannelAdministrator('github', '  HAIRYF  ')).toBe(true)
    expect(await admission.isChannelAdministrator('github', 'admin-two')).toBe(true)
    expect(await admission.isChannelAdministrator('github', 'stranger')).toBe(false)
    expect(await admission.isChannelAdministrator('github', '')).toBe(false)
    expect(await admission.isChannelAdministrator('github', '   ')).toBe(false)
    expect(await admission.isChannelAdministrator('github', undefined)).toBe(false)
    expect(await admission.isChannelAdministrator('github', null)).toBe(false)

    await administrator.setForChannel('github', [])
    expect(await admission.isChannelAdministrator('github', 'hairyf')).toBe(false)
  })

  it('同一个显示名只属于配置了它的渠道，不会跨渠道生效', async () => {
    await administrator.setForChannel('github', ['hairyf'])
    expect(await admission.isChannelAdministrator('github', 'hairyf')).toBe(true)
    expect(await admission.isChannelAdministrator('gitlab', 'hairyf')).toBe(false)
    expect(await admission.isChannelAdministrator('feishu', 'hairyf')).toBe(false)

    await administrator.setForChannel('gitlab', ['HairyF'])
    expect(await admission.isChannelAdministrator('gitlab', 'hairyf')).toBe(true)
    await administrator.setForChannel('github', [])
    expect(await admission.isChannelAdministrator('github', 'hairyf')).toBe(false)
    expect(await admission.isChannelAdministrator('gitlab', 'hairyf')).toBe(true)
    await administrator.setForChannel('gitlab', [])
  })

  it('旧版全局名单不会自动生效，必须显式确认迁移到指定渠道', async () => {
    await setting.save({ administrators: ['legacy-owner'] })
    expect(await admission.isChannelAdministrator('github', 'legacy-owner')).toBe(false)
    expect(await admission.isChannelAdministrator('feishu', 'legacy-owner')).toBe(false)

    await expect(administrator.migrateLegacy('github', false)).rejects.toThrow('confirmation_required')
    expect(await admission.isChannelAdministrator('github', 'legacy-owner')).toBe(false)

    const migrated = await administrator.migrateLegacy('github', true)
    expect(migrated).toMatchObject({ channelId: 'github', imported: ['legacy-owner'], skipped: [], legacyCount: 1 })
    expect(await admission.isChannelAdministrator('github', 'legacy-owner')).toBe(true)
    expect(await admission.isChannelAdministrator('gitlab', 'legacy-owner')).toBe(false)

    const repeated = await administrator.migrateLegacy('github', true)
    expect(repeated).toMatchObject({ imported: [], skipped: ['legacy-owner'] })
    await setting.save({ administrators: [] })
    await administrator.setForChannel('github', [])
  })

  it('管理员 authorizedBy 在 inferred=observe 下放行建票闸，非管理员或空值仍拒绝', async () => {
    await administrator.setForChannel('github', ['hairyf'])
    await setting.save({ administrators: [], inferred: 'observe' })

    const admin = await admission.isChannelAdministrator('github', 'HairyF')
    const stranger = await admission.isChannelAdministrator('github', 'stranger')
    const empty = await admission.isChannelAdministrator('github', '  ')

    expect(admin).toBe(true)
    expect(stranger).toBe(false)
    expect(empty).toBe(false)
    expect(ticketAllowed('inferred', 'observe', admin)).toBe(true)
    expect(ticketAllowed('inferred', 'observe', stranger)).toBe(false)
    expect(ticketAllowed('inferred', 'observe', empty)).toBe(false)

    await setting.save({ administrators: [], inferred: 'off' })
    expect(ticketAllowed('inferred', 'off', admin)).toBe(true)
    expect(ticketAllowed('inferred', 'off', stranger)).toBe(false)
  })

  it('inferred=auto、explicit 与 self 行为保持不变', () => {
    expect(ticketAllowed('inferred', 'auto')).toBe(true)
    expect(ticketAllowed('inferred', 'auto', false)).toBe(true)
    expect(ticketAllowed('inferred', 'auto', true)).toBe(true)
    expect(ticketAllowed('explicit', 'off')).toBe(true)
    expect(ticketAllowed('explicit', 'observe', false)).toBe(true)
    expect(ticketAllowed('self', 'off')).toBe(true)
    expect(ticketAllowed('self', 'observe')).toBe(true)
    expect(ticketAllowed(undefined, 'observe')).toBe(true)
  })

  it('只有闸门本来会拒绝时才需要 authorizedBy：explicit / self / auto / 人工建票直接忽略该字段', () => {
    expect(ticketAuthorizationRequired('inferred', 'off')).toBe(true)
    expect(ticketAuthorizationRequired('inferred', 'observe')).toBe(true)
    expect(ticketAuthorizationRequired('inferred', 'auto')).toBe(false)
    expect(ticketAuthorizationRequired('explicit', 'off')).toBe(false)
    expect(ticketAuthorizationRequired('explicit', 'observe')).toBe(false)
    expect(ticketAuthorizationRequired('self', 'observe')).toBe(false)
    expect(ticketAuthorizationRequired(undefined, 'observe')).toBe(false)
    expect(ticketAllowed('explicit', 'observe', false)).toBe(true)
  })
})
