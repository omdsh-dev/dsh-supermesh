import { describe, expect, it } from 'vitest'
import { ShortIds } from '@/utils/short-ids'

const first = 'qq:group:short-test-46165'
const second = 'qq:group:short-test-125538'

describe('typed agent references', () => {
  it('extends real SHA-256 collisions and never reassigns an old prefix', () => {
    const refs = new ShortIds()
    const old = refs.short('th', first)
    expect(old).toBe('th:f8e4cb49')
    expect(refs.resolve('th', old)).toBe(first)
    refs.add('th', second)
    expect(() => refs.resolve('th', old)).toThrow('歧义')
    expect(refs.short('th', first)).toBe('th:f8e4cb49b')
    expect(refs.short('th', second)).toBe('th:f8e4cb499')
    const restored = new ShortIds()
    restored.add('th', second)
    restored.add('th', first)
    expect(restored.resolve('th', refs.short('th', first))).toBe(first)
    expect(restored.resolve('th', refs.short('th', second))).toBe(second)
    expect(restored.resolve('th', 'th:F8E4CB49BC2936EE')).toBe(first)
    expect(restored.resolve('th', first)).toBe(first)
    expect(restored.short('tr', second)).toBe('tr:f8e4cb49')
  })

  it('keeps inaccessible objects out of lookup even when their prefix collides', () => {
    const refs = new ShortIds()
    refs.add('i', first, false)
    refs.add('i', second)
    expect(() => refs.resolve('i', 'i:f8e4cb49')).toThrow()
    expect(() => refs.resolve('i', refs.short('i', first))).toThrow('无权')
    expect(refs.resolve('i', refs.short('i', second))).toBe(second)
    for (const invalid of ['th:f8e4cb499', 'i:f8e4cb4', 'i:xyzxyzxy', 'i:00000000', 'xx:12345678', 'i:'])
      expect(() => refs.resolve('i', invalid)).toThrow()
  })

  it('isolates per-call additions and checks current ownership on reused history', () => {
    const history = new ShortIds()
    const old = history.short('i', first)
    const owner = new ShortIds(history, (_, id) => id === first)
    const outsider = new ShortIds(history, () => false)
    expect(() => outsider.resolve('i', outsider.short('i', first))).toThrow('无权')
    outsider.add('i', second)
    expect(owner.resolve('i', old)).toBe(first)
    history.add('i', second)
    expect(() => owner.resolve('i', old)).toThrow('歧义')
    expect(owner.resolve('i', owner.short('i', first))).toBe(first)
    expect(() => owner.resolve('i', owner.short('i', second))).toThrow('无权')
  })

  it('shortens known references without rewriting external URLs, ticket numbers or partial keys', () => {
    const refs = new ShortIds()
    const short = refs.short('th', first)
    expect(refs.text(`thread/${first} ${first}. ${first}: T-002 #187 https://x/${first} ${first}:other`))
      .toBe(`thread/${short} ${short}. ${short}: T-002 #187 https://x/${first} ${first}:other`)
  })
})
