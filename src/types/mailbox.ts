import type {} from '@deepseek-ai/dsh-llm/types'

declare module '@deepseek-ai/dsh-llm/types' {
  interface MessageSourceMap {
    'supermesh-mailbox': { kind: 'supermesh-mailbox', form: 'notice', summary: string, revision: string }
    'supermesh-memory': { kind: 'supermesh-memory', form: 'context', summary: string }
  }
}
