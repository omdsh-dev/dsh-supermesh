import { describe, expect, it } from 'vitest'
import { verificationRequest } from '@/channel/git'
import { git } from '@/service/git'

describe('渠道 Token 校验请求', () => {
  it('github 使用 Bearer 请求头与 GitHub 用户端点', () => {
    const request = git.verificationRequest('github', new URL('https://github.com'), 'ghp_example')
    expect(request.endpoint.href).toBe('https://api.github.com/user')
    expect(request.headers).toEqual({ authorization: 'Bearer ghp_example', accept: 'application/vnd.github+json' })
    expect(verificationRequest('github', new URL('https://github.com'), 'ghp_example')).toEqual(request)
  })

  it('gitlab 使用 PRIVATE-TOKEN 请求头与站点用户端点', () => {
    const request = git.verificationRequest('gitlab', new URL('http://10.0.0.7'), 'glpat-example')
    expect(request.endpoint.href).toBe('http://10.0.0.7/api/v4/user')
    expect(request.headers).toEqual({ 'private-token': 'glpat-example', 'accept': 'application/json' })
    expect(request.headers).not.toHaveProperty('authorization')
    expect(verificationRequest('gitlab', new URL('http://10.0.0.7'), 'glpat-example')).toEqual(request)
  })
})
