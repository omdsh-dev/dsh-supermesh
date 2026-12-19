import type { Insertable, Kysely, Selectable } from 'kysely'
import type { DB } from '@/database/types'
import { Model } from 'kysely-model'

export class Thread extends Model<DB, 'thread'> {
  constructor(db: Kysely<DB>) {
    super(db, 'thread', 'id')
  }

  async findByRef(channelId: string, refId: string): Promise<Selectable<DB['thread']> | undefined> {
    return this.db
      .selectFrom('thread')
      .selectAll()
      .where('channelId', '=', channelId)
      .where('refId', '=', refId)
      .executeTakeFirst()
  }

  async listRecent(limit = 50): Promise<Selectable<DB['thread']>[]> {
    return this.db
      .selectFrom('thread')
      .selectAll()
      .orderBy('updatedAt', 'desc')
      .limit(limit)
      .execute()
  }

  async listByIds(ids: readonly string[]): Promise<Selectable<DB['thread']>[]> {
    if (!ids.length)
      return []
    return this.db.selectFrom('thread').selectAll().where('id', 'in', [...ids]).orderBy('id').execute()
  }

  async touch(id: string, updatedAt: string): Promise<void> {
    await this.db
      .updateTable('thread')
      .set({ updatedAt })
      .where('id', '=', id)
      .execute()
  }

  /** 只补标题：采集侧新建的占位标题由第一次读到远程详情时替换，不动 updatedAt 的轮询判据。 */
  async setTitle(id: string, title: string): Promise<void> {
    await this.db
      .updateTable('thread')
      .set({ title })
      .where('id', '=', id)
      .execute()
  }

  async claim(id: string, projectId: string, triagedAt: string): Promise<void> {
    await this.db
      .updateTable('thread')
      .set({ projectId, triage: 'claimed', triagedAt })
      .where('id', '=', id)
      .execute()
  }

  /** 采集侧按仓库补归属：只填还没有归属的话题，不覆盖主编排已经写下的结论。 */
  async bindProject(id: string, projectId: string): Promise<void> {
    await this.db
      .updateTable('thread')
      .set({ projectId })
      .where('id', '=', id)
      .where('projectId', 'is', null)
      .execute()
  }

  async bindMainAgent(id: string, mainAgentId: string): Promise<void> {
    await this.db
      .updateTable('thread')
      .set({ mainAgentId })
      .where('id', '=', id)
      .where('mainAgentId', 'is', null)
      .execute()
  }

  async setMainAgent(id: string, mainAgentId: string | null): Promise<void> {
    await this.db
      .updateTable('thread')
      .set({ mainAgentId })
      .where('id', '=', id)
      .execute()
  }

  async ignore(id: string, triagedAt: string): Promise<void> {
    await this.db
      .updateTable('thread')
      .set({ triage: 'ignored', triagedAt })
      .where('id', '=', id)
      .execute()
  }

  async findById(id: string): Promise<Selectable<DB['thread']> | undefined> {
    return this.db.selectFrom('thread').selectAll().where('id', '=', id).executeTakeFirst()
  }

  async record(value: Insertable<DB['thread']>): Promise<Selectable<DB['thread']>> {
    await this.db.insertInto('thread').values(value).onConflict(oc => oc.column('id').doUpdateSet({ kind: value.kind, title: value.title, url: value.url, updatedAt: value.updatedAt })).execute()
    return (await this.findById(value.id))!
  }

  /** 占位话题只在缺失时登记：采集侧已经写下的事实不能被推导出来的占位元数据覆盖。 */
  async recordPlaceholder(value: Insertable<DB['thread']>): Promise<void> {
    await this.db.insertInto('thread').values(value).onConflict(oc => oc.column('id').doNothing()).execute()
  }

  async listByChannel(channelId: string): Promise<Selectable<DB['thread']>[]> {
    return this.db.selectFrom('thread').selectAll().where('channelId', '=', channelId).orderBy('id').execute()
  }

  async listUnbound(channelId: string): Promise<Selectable<DB['thread']>[]> {
    return this.db.selectFrom('thread').selectAll().where('channelId', '=', channelId).where('projectId', 'is', null).orderBy('id').execute()
  }
}
