import { describe, expect, it } from 'vitest'
import { parseResponse } from '@/channel/git/github/response'

describe('gh --include 响应解析', () => {
  it('解析状态、响应头与 JSON 正文', () => {
    const parsed = parseResponse('HTTP/2.0 200 OK\r\nEtag: W/"abc"\r\nX-Poll-Interval: 60\r\nContent-Type: application/json\r\n\r\n[{"id":1}]')
    expect(parsed.status).toBe(200)
    expect(parsed.headers).toMatchObject({ 'etag': 'W/"abc"', 'x-poll-interval': '60' })
    expect(parsed.body).toEqual([{ id: 1 }])
  })

  it('304 只有响应头，正文为 null', () => {
    const parsed = parseResponse('HTTP/2.0 304 Not Modified\nEtag: "abc"\nX-Ratelimit-Remaining: 42\n')
    expect(parsed.status).toBe(304)
    expect(parsed.headers.etag).toBe('"abc"')
    expect(parsed.body).toBeNull()
  })

  it('没有状态行或正文不是 JSON 时按无效响应拒绝', () => {
    expect(() => parseResponse('not http')).toThrow('invalid_response')
    expect(() => parseResponse('HTTP/2.0 200 OK\n\nnot json')).toThrow('invalid_response')
  })
})
