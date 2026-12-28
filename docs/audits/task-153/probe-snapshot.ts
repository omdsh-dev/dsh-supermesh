import { mkdir, mkdtemp } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import process from 'node:process'

const root = resolve('.temp/task153')
await mkdir(root, { recursive: true })
const home = await mkdtemp(join(root, 'probe-home-'))
process.env.DSH_HOME = home
const at = '2026-12-29T00:00:00.000Z'
const { db } = await import('@/database')
const { bot } = await import('@/service/bot')
const { chatEnvironment } = await import('@/service/chat-environment')
await db.insertInto('channel').values({ id: 'ds-bot', name: 'DS Bot', enabled: 1, host: null, createdAt: at }).onConflict(oc => oc.column('id').doNothing()).execute()
await db.sourceState.set('ds-bot', 'configuration', JSON.stringify({ commitName: '', commitEmail: '', providerId: 'mesh', meshBot: true }), at)
bot.meshBot = async () => ({ configured: true, dsBotAvailable: true, appId: 'mesh', hasCredential: true, botName: 'Mesh' })
bot.readDirectory = () => ({
  self: { id: 'mesh', name: 'Mesh' },
  adminName: 'Chief',
  bots: [
    { id: 'mesh', name: 'Mesh', role: 'Engineering delivery', self: true, main: false },
    { id: 'chief', name: 'Chief', role: 'Chief of Staff', self: false, main: true },
    { id: 'admin-bot', name: 'admin', role: 'main', self: false, main: false },
  ],
  groups: [{
    chatId: 'room:mesh:r1',
    roomId: 'r1',
    name: 'DSH Supermesh',
    directories: [],
    adminId: 'chief',
    adminName: 'Chief',
    members: [
      { id: 'mesh', name: 'Mesh', role: 'Engineering delivery', self: true, admin: false },
      { id: 'chief', name: 'Chief', role: 'Chief of Staff', self: false, admin: true },
    ],
    rosterComplete: true,
  }],
}) as never
const injected: string[] = []
await chatEnvironment.attach({
  session: { id: 'probe-reception' },
  inject: (message: { content: { text?: string }[] }) => { injected.push(message.content.map(part => part.text ?? '').join('')) },
} as never, { role: 'reception', mainAgentId: 'default' })
process.stdout.write(`${injected.join('\n')}\n`)
await db.destroy()
