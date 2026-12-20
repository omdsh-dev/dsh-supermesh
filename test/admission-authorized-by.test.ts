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
  for (const channel of ['github', 'gitlab', 'qq', 'ds-bot'])
    await administrator?.setForChannel(channel, [])
  await setting?.save({ administrators: [] })
  await storage?.dispose()
  if (previousDshHome === undefined)
    delete process.env.DSH_HOME
  else
    process.env.DSH_HOME = previousDshHome
  if (isolatedDir)
    await rm(isolatedDir, { recursive: true, force: true })
})

describe('管理员名单（全部渠道 + 渠道专属追加）', () => {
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

  it('全局管理员在 GitHub、QQ、飞书、DS Bot 等渠道都生效，渠道专属管理员只在该渠道追加', async () => {
    await setting.save({ administrators: ['global-owner'] })
    await administrator.setForChannel('github', ['github-only'])
    await administrator.setForChannel('feishu', ['feishu-only'])
    expect(await admission.isChannelAdministrator('github', 'global-owner')).toBe(true)
    expect(await admission.isChannelAdministrator('qq', 'global-owner')).toBe(true)
    expect(await admission.isChannelAdministrator('feishu', 'global-owner')).toBe(true)
    expect(await admission.isChannelAdministrator('ds-bot', 'global-owner')).toBe(true)
    expect(await admission.isChannelAdministrator('github', 'github-only')).toBe(true)
    expect(await admission.isChannelAdministrator('qq', 'github-only')).toBe(false)
    expect(await admission.isChannelAdministrator('feishu', 'github-only')).toBe(false)
    const feishu = await admission.chatAdministratorsFor('feishu')
    expect(feishu).toEqual(expect.arrayContaining(['global-owner', 'feishu-only']))
    expect(feishu).not.toContain('github-only')
    expect(await admission.chatAdministratorsFor('qq', 'qq-user')).toEqual(['global-owner'])
    expect(await admission.chatAdministratorsFor('ds-bot', 'ds-bot:someone:user')).toEqual(expect.arrayContaining(['global-owner']))
    expect(await admission.chatAdministratorsFor('ds-bot', 'ds-bot:mesh:bot:chief')).toEqual([])

    await administrator.setForChannel('github', [])
    await administrator.setForChannel('feishu', [])
    await administrator.setForChannel('ds-bot', [])
    await setting.save({ administrators: [] })
  })

  it('全局名单无需迁移直接生效，修改后各渠道准入立即使用新名单', async () => {
    await setting.save({ administrators: ['legacy-owner'] })
    expect(await admission.isChannelAdministrator('github', 'legacy-owner')).toBe(true)
    expect(await admission.isChannelAdministrator('qq', 'legacy-owner')).toBe(true)
    expect(await admission.isChannelAdministrator('ds-bot', 'legacy-owner')).toBe(true)
    expect('migrateLegacy' in administrator).toBe(false)

    await setting.save({ administrators: [] })
    expect(await admission.isChannelAdministrator('github', 'legacy-owner')).toBe(false)
    expect(await admission.isChannelAdministrator('qq', 'legacy-owner')).toBe(false)
    expect(await admission.isChannelAdministrator('ds-bot', 'legacy-owner')).toBe(false)
  })

  it('管理员 authorizedBy 在 inferred=observe 下放行建票闸，非管理员或空值仍拒绝', async () => {
    await setting.save({ administrators: ['hairyf'], inferred: 'observe' })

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

  it('inferred=auto 必须命中启用规则，explicit、self 与管理员授权保持不变', () => {
    expect(ticketAllowed('inferred', 'auto')).toBe(false)
    expect(ticketAllowed('inferred', 'auto', false)).toBe(false)
    expect(ticketAllowed('inferred', 'auto', false, 1)).toBe(true)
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
    expect(ticketAuthorizationRequired('inferred', 'auto')).toBe(true)
    expect(ticketAuthorizationRequired('inferred', 'auto', 1)).toBe(false)
    expect(ticketAuthorizationRequired('explicit', 'off')).toBe(false)
    expect(ticketAuthorizationRequired('explicit', 'observe')).toBe(false)
    expect(ticketAuthorizationRequired('self', 'observe')).toBe(false)
    expect(ticketAuthorizationRequired(undefined, 'observe')).toBe(false)
    expect(ticketAllowed('explicit', 'observe', false)).toBe(true)
  })
})
