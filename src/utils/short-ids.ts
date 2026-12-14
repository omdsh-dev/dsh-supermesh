import { createHash } from 'node:crypto'

const kinds = ['th', 'tr', 'r', 'm', 'p', 's', 'sv', 'i'] as const
type Kind = typeof kinds[number]
const minLength = 8

export function shortKind(value: string) {
  return kinds.find(kind => value.startsWith(`${kind}:`))
}

interface Candidate {
  hash: string
  id: string
  visible: boolean
}

export class ShortIds {
  private readonly buckets = new Map<string, Candidate[]>()
  private readonly tokens = new Map<string, Kind>()

  constructor(private readonly history?: ShortIds, private readonly canRead?: (kind: Kind, id: string) => boolean) {}

  private bucket(kind: Kind, hash: string) {
    const key = `${kind}:${hash.slice(0, minLength)}`
    return this.buckets.get(key) ?? this.history?.buckets.get(key)
  }

  // 不可见的对象只占用前缀，不能因权限变化把旧引用解析成另一个对象。
  private register(kind: Kind, id: string, visible?: boolean) {
    const hash = createHash('sha256').update(id).digest('hex')
    const key = `${kind}:${hash.slice(0, minLength)}`
    let bucket = this.bucket(kind, hash)
    if (bucket && this.history && !this.buckets.has(key)) {
      if (bucket.some(row => row.id === id))
        return { hash, bucket }
      bucket = [...bucket]
      this.buckets.set(key, bucket)
    }
    if (!bucket) {
      bucket = []
      this.buckets.set(key, bucket)
    }
    const existing = bucket.find(candidate => candidate.id === id)
    if (!existing)
      bucket.push({ hash, id, visible: visible ?? true })
    else if (visible)
      existing.visible = true
    if ((existing?.visible ?? visible ?? true) && id.length > 10)
      this.tokens.set(id, kind)
    return { hash, bucket }
  }

  add(kind: Kind, id: string, visible = true) {
    this.register(kind, id, visible)
  }

  short(kind: Kind, id: string): string {
    const { hash, bucket } = this.register(kind, id)
    let length = minLength
    while (bucket.some(other => other.id !== id && other.hash.startsWith(hash.slice(0, length)))) {
      if (++length > hash.length)
        throw new Error('ID 哈希冲突，请使用完整 ID')
    }
    return `${kind}:${hash.slice(0, length)}`
  }

  resolve(kind: Kind, value: string): string {
    const ref = value.trim()
    const type = shortKind(ref)
    if (!type && /^[a-z]{1,3}:[\da-f]+$/i.test(ref)) {
      const hash = createHash('sha256').update(ref).digest('hex')
      if (!this.bucket(kind, hash)?.some(row => row.id === ref && row.visible && this.canRead?.(kind, row.id) !== false))
        throw new Error('未知短 ID 类型')
    }
    if (!type)
      return value
    if (type !== kind)
      throw new Error(`短 ID 类型不符，需要 ${kind}:`)
    const prefix = ref.slice(kind.length + 1).toLowerCase()
    if (!/^[a-f0-9]{8,64}$/.test(prefix))
      throw new Error('短 ID 格式错误，需 8–64 位十六进制')
    const matches = this.bucket(kind, prefix)?.filter(candidate => candidate.hash.startsWith(prefix))
    if (!matches?.some(candidate => candidate.visible && this.canRead?.(kind, candidate.id) !== false))
      throw new Error('短 ID 不存在或无权访问')
    if (matches.length !== 1)
      throw new Error('短 ID 有歧义，请重新读取或使用完整 ID')
    return matches[0]!.id
  }

  text(text: string): string {
    return text.replace(/(thread\/|trigger\/)?([\w:./!-]{11,})/g, (token, path: string | undefined, value: string) => {
      const id = this.tokens.has(value) || this.history?.tokens.has(value) ? value : value.replace(/[.:!]+$/, '')
      const kind = this.tokens.get(id) ?? this.history?.tokens.get(id)
      return kind && this.canRead?.(kind, id) !== false ? `${path ?? ''}${this.short(kind, id)}${value.slice(id.length)}` : token
    })
  }
}
