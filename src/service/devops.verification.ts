export interface VerificationRequest {
  endpoint: URL
  headers: Record<string, string>
}

export function verificationRequest(kind: 'github' | 'gitlab', site: URL, token: string): VerificationRequest {
  return {
    endpoint: kind === 'github' ? new URL('https://api.github.com/user') : new URL('/api/v4/user', site),
    headers: kind === 'github'
      ? { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json' }
      // GitLab 11.3.5 只接受 PRIVATE-TOKEN；Authorization: Bearer 在自建实例上会 401。
      : { 'private-token': token, 'accept': 'application/json' },
  }
}
