import type { Kysely, Selectable } from 'kysely'
import type { DB } from '@/database/types'
import { Model } from 'kysely-model'

export class Project extends Model<DB, 'project'> {
  constructor(db: Kysely<DB>) {
    super(db, 'project', 'id')
  }

  async findByWorkspace(workspaceId: string): Promise<Selectable<DB['project']> | undefined> {
    return this.db
      .selectFrom('project')
      .selectAll()
      .where('workspaceId', '=', workspaceId)
      .executeTakeFirst()
  }

  async setManager(id: string, managerSessionId: string | null, updatedAt: string): Promise<void> {
    await this.db
      .updateTable('project')
      .set({ orchestratorSessionId: managerSessionId, updatedAt })
      .where('id', '=', id)
      .execute()
  }

  async findById(id: string): Promise<Selectable<DB['project']> | undefined> {
    return this.db.selectFrom('project').selectAll().where('id', '=', id).executeTakeFirst()
  }

  async listAll(): Promise<Selectable<DB['project']>[]> {
    return this.db.selectFrom('project').selectAll().orderBy('id').execute()
  }

  async findBySession(sessionId: string): Promise<Selectable<DB['project']> | undefined> {
    const rows = await this.db.selectFrom('project').selectAll().where('orchestratorSessionId', '=', sessionId).limit(2).execute()
    if (rows.length > 1)
      throw new Error('session_binding_conflict')
    return rows[0]
  }

  async findByRemote(remoteUrl: string): Promise<Selectable<DB['project']> | undefined> {
    return this.db.selectFrom('project').selectAll().where('remoteUrl', '=', remoteUrl).executeTakeFirst()
  }

  async setEnabled(id: string, enabled: boolean, updatedAt: string): Promise<Selectable<DB['project']> | undefined> {
    let query = this.db.updateTable('project').set({ enabled: enabled ? 1 : 0, updatedAt }).where('id', '=', id)
    if (enabled)
      query = query.where('remoteUrl', 'is not', null).where('remoteUrl', '!=', '')
    return query.returningAll().executeTakeFirst()
  }

  async setRemoteUrl(id: string, remoteUrl: string, updatedAt: string): Promise<void> {
    await this.db
      .updateTable('project')
      .set({ remoteUrl, updatedAt })
      .where('id', '=', id)
      .execute()
  }

  async disableUnavailable(workspaceIds: string[], updatedAt: string): Promise<void> {
    let query = this.db.updateTable('project').set({ enabled: 0, updatedAt }).where('enabled', '=', 1)
    if (workspaceIds.length)
      query = query.where('workspaceId', 'not in', workspaceIds)
    await query.execute()
  }

  /**
   * 同一 remoteUrl 只留一行启用项目，其余置 0：派工 worktree 也是宿主工作区，同步会给它 upsert 出同仓库的第二行，
   * 两行都启用时渠道就再也解析不出唯一项目。保留顺序确定 —— 同步前已启用的行优先，同等条件下 createdAt、id 最早的一行。
   */
  async keepSingleEnabledPerRemote(previouslyEnabledIds: readonly string[], updatedAt: string): Promise<void> {
    const enabled = await this.db.selectFrom('project').selectAll().where('enabled', '=', 1).orderBy('createdAt').orderBy('id').execute()
    const preferred = new Set(previouslyEnabledIds)
    const keep = new Map<string, Selectable<DB['project']>>()
    for (const row of enabled) {
      const remote = row.remoteUrl?.trim()
      if (!remote)
        continue
      const current = keep.get(remote)
      if (!current || (!preferred.has(current.id) && preferred.has(row.id)))
        keep.set(remote, row)
    }
    const disabled = enabled
      .filter(row => row.remoteUrl?.trim() && keep.get(row.remoteUrl.trim())!.id !== row.id)
      .map(row => row.id)
    if (!disabled.length)
      return
    await this.db.updateTable('project').set({ enabled: 0, updatedAt }).where('id', 'in', disabled).execute()
  }

  async upsertWorkspace(value: Pick<DB['project'], 'id' | 'workspaceId' | 'name' | 'directory' | 'remoteUrl'>, updatedAt: string): Promise<Selectable<DB['project']>> {
    const hasRemote = Boolean(value.remoteUrl?.trim())
    // 工作区扫描只补空缺：渠道探测到的改名是核实过的事实，本地 checkout 里还没改的 origin 不能把它盖回去。
    const existing = await this.findByWorkspace(value.workspaceId)
    const remoteUrl = !hasRemote ? null : existing?.remoteUrl?.trim() ? existing.remoteUrl : value.remoteUrl
    return this.db.insertInto('project').values({ ...value, remoteUrl, enabled: hasRemote ? 1 : 0, orchestratorSessionId: null, createdAt: updatedAt, updatedAt }).onConflict(oc => oc.column('workspaceId').doUpdateSet({ name: value.name, directory: value.directory, remoteUrl, ...(!hasRemote ? { enabled: 0 } : {}), updatedAt })).returningAll().executeTakeFirstOrThrow()
  }
}
