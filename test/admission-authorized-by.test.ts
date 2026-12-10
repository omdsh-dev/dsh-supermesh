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
  admission = await import('@/service/admission')
  const storageMod = await import('@/storage')
  storage = storageMod.storage
})

afterAll(async () => {
  await storage?.dispose()
  if (previousDshHome === undefined)
    delete process.env.DSH_HOME
  else
    process.env.DSH_HOME = previousDshHome
  if (isolatedDir)
    await rm(isolatedDir, { recursive: true, force: true })
})

describe('#150 authorizedBy 按配置的管理员名单做数据校验', () => {
  it('管理员身份去空白、大小写不敏感匹配，陌生人与空值不通过', async () => {
    await setting.save({ administrators: ['HairyF', ' admin-two '], inferred: 'observe' })

    expect(await admission.isConfiguredAdministrator('hairyf')).toBe(true)
    expect(await admission.isConfiguredAdministrator('  HAIRYF  ')).toBe(true)
    expect(await admission.isConfiguredAdministrator('admin-two')).toBe(true)
    expect(await admission.isConfiguredAdministrator('stranger')).toBe(false)
    expect(await admission.isConfiguredAdministrator('')).toBe(false)
    expect(await admission.isConfiguredAdministrator('   ')).toBe(false)
    expect(await admission.isConfiguredAdministrator(undefined)).toBe(false)
    expect(await admission.isConfiguredAdministrator(null)).toBe(false)

    await setting.save({ administrators: [], inferred: 'observe' })
    expect(await admission.isConfiguredAdministrator('hairyf')).toBe(false)
  })

  it('管理员 authorizedBy 在 inferred=observe 下放行建票闸，非管理员或空值仍拒绝', async () => {
    await setting.save({ administrators: ['hairyf'], inferred: 'observe' })

    const admin = await admission.isConfiguredAdministrator('HairyF')
    const stranger = await admission.isConfiguredAdministrator('stranger')
    const empty = await admission.isConfiguredAdministrator('  ')

    expect(admin).toBe(true)
    expect(stranger).toBe(false)
    expect(empty).toBe(false)
    expect(ticketAllowed('inferred', 'observe', admin)).toBe(true)
    expect(ticketAllowed('inferred', 'observe', stranger)).toBe(false)
    expect(ticketAllowed('inferred', 'observe', empty)).toBe(false)

    await setting.save({ administrators: ['hairyf'], inferred: 'off' })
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
    expect(ticketAuthorizationRequired('self', 'off')).toBe(false)
    expect(ticketAuthorizationRequired('self', 'observe')).toBe(false)
    expect(ticketAuthorizationRequired(undefined, 'observe')).toBe(false)

    // explicit 触发即使多传了非管理员名字，也不需要校验，仍然按原逻辑放行。
    expect(ticketAuthorizationRequired('explicit', 'observe')).toBe(false)
    expect(ticketAllowed('explicit', 'observe', false)).toBe(true)
  })
})
