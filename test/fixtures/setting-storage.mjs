import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import process from 'node:process'
import { register } from 'tsx/esm/api'

register()
const { setting } = await import('@/service/setting.ts')
const { storage } = await import('@/storage/index.ts')
const { channelTriggerStrength } = await import('@/channel/_shared/admission.ts')

assert.equal(process.env.DSH_HOME, join(process.cwd(), 'home'))
try {
  assert.deepEqual((await setting.load()).administrators, [])
  await storage.setItem('setting.json', { maxWorkers: 4 })
  assert.deepEqual((await setting.load()).administrators, [])
  assert.equal((await setting.load()).maxWorkers, 4)
  assert.equal((await setting.load()).humanReservedSlots, 1)
  assert.equal((await setting.save({ humanReservedSlots: 2 })).humanReservedSlots, 2)
  for (const humanReservedSlots of [-1, 17, 0.5, '1']) {
    await assert.rejects(setting.save({ humanReservedSlots }), { message: 'invalid_config' })
  }
  assert.equal((await setting.load()).humanReservedSlots, 2)
  const source = [' Owner ', 'owner', 'Team.Owner', 'other_user']
  const saving = setting.save({ administrators: source })
  source[0] = 'changed-after-save'
  const saved = await saving
  assert.deepEqual(saved.administrators, ['Owner', 'Team.Owner', 'other_user'])
  assert.equal(saved.maxWorkers, 4)
  assert.equal(typeof saved.updatedAt, 'string')
  const file = JSON.parse(await readFile(join(process.env.DSH_HOME, '.supermesh', 'setting.json'), 'utf8'))
  assert.deepEqual(file.administrators, ['Owner', 'Team.Owner', 'other_user'])
  await Promise.all([setting.save({ maxWorkers: 5 }), setting.save({ administrators: ['Shared.Owner'] })])
  assert.equal((await setting.load()).maxWorkers, 5)
  assert.deepEqual((await setting.load()).administrators, ['Shared.Owner'])
  const base = { human: true, historical: false, subscribed: false, mentioned: true, kind: 'comment', ignored: false, inferred: 'observe' }
  for (const actorName of ['shared.owner', 'SHARED.OWNER']) {
    const admin = (await setting.load()).administrators.some(name => name.toLowerCase() === actorName.toLowerCase())
    assert.equal(channelTriggerStrength({ ...base, admin }), 'explicit')
  }
  await setting.save({ administrators: [] })
  assert.deepEqual((await setting.load()).administrators, [])
  const admin = (await setting.load()).administrators.some(name => name.toLowerCase() === 'legacy-owner')
  assert.equal(channelTriggerStrength({ ...base, admin }), null)
  assert.equal(channelTriggerStrength({ ...base, admin, subscribed: true }), 'inferred')
  assert.equal(channelTriggerStrength({ ...base, admin: true, human: false }), null)
  for (const administrators of [['@owner'], ['Display Name'], ['https://github.com/owner'], [''], [null], 'owner', Array.from({ length: 101 }).fill('owner')]) {
    await assert.rejects(setting.save({ administrators }), { message: 'invalid_config' })
    assert.deepEqual((await setting.load()).administrators, [])
  }
  for (const autoMergeMaxLines of [0, 10001, 1.5, '200']) {
    await assert.rejects(setting.save({ autoMergeMaxLines }), { message: 'invalid_config' })
  }
  assert.equal((await setting.load()).autoArchiveWorkers, false)
  assert.equal((await setting.save({ autoArchiveWorkers: true })).autoArchiveWorkers, true)
  assert.equal((await setting.save({ autoArchiveWorkers: false })).autoArchiveWorkers, false)
  assert.equal((await setting.save({ autoMerge: true })).autoMerge, true)
  assert.equal((await setting.load()).autoMerge, true)
  assert.equal((await setting.load()).inboxPush, true, 'Inbox 推送默认开启')
  assert.equal((await setting.save({ inboxPush: false })).inboxPush, false)
  assert.equal((await setting.load()).inboxPush, false, '关闭后的开关必须落盘保留')
  assert.equal(JSON.parse(await readFile(join(process.env.DSH_HOME, '.supermesh', 'setting.json'), 'utf8')).inboxPush, false)
  assert.equal((await setting.save({ inboxPush: true })).inboxPush, true)
  for (const inboxPush of ['yes', 1, null]) {
    await assert.rejects(setting.save({ inboxPush }), { message: 'invalid_config' })
  }
  assert.equal((await setting.load()).inboxPush, true, '非法取值不得改动已保存的开关')
  assert.equal((await setting.load()).workerPreset, null)
  assert.equal((await setting.save({ workerPreset: 'ptc' })).workerPreset, 'ptc')
  assert.equal((await setting.load()).workerPreset, 'ptc')
  assert.equal((await setting.save({ workerPreset: null })).workerPreset, null)
  for (const workerPreset of ['', '   ', 123, {}]) {
    await assert.rejects(setting.save({ workerPreset }), { message: 'invalid_config' })
  }
  const orchestrator = { provider: 'deepseek-official', model: 'deepseek-chat' }
  const manager = { provider: 'deepseek-official', model: 'deepseek-reasoner' }
  await storage.setItem('setting.json', { models: { main: orchestrator, project: manager } })
  const migrated = await setting.load()
  assert.deepEqual(migrated.models.orchestrator, orchestrator)
  assert.deepEqual(migrated.models.manager, manager)
  assert.equal('main' in migrated.models, false)
  assert.equal('project' in migrated.models, false)
  await setting.save({ maxWorkers: 4 })
  const persisted = JSON.parse(await readFile(join(process.env.DSH_HOME, '.supermesh', 'setting.json'), 'utf8'))
  assert.deepEqual(persisted.models, migrated.models)
  await storage.setItem('setting.json', { models: { main: manager, project: orchestrator, orchestrator: null, manager } })
  const current = await setting.load()
  assert.equal(current.models.orchestrator, null)
  assert.deepEqual(current.models.manager, manager)
  await storage.setItem('setting.json', { autoMerge: 'yes' })
  await assert.rejects(setting.load(), { message: 'invalid_stored_settings' })
  await storage.setItem('setting.json', { administrators: ['@invalid'] })
  await assert.rejects(setting.load(), { message: 'invalid_stored_settings' })
  process.stdout.write('SETTING_STORAGE_PASS\n')
}
finally {
  await storage.dispose()
}
