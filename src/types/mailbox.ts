declare module '@deepseek-ai/dsh-llm' {
  interface MessageSourceMap {
    'supermesh-mailbox': { kind: 'supermesh-mailbox', form: 'notice', summary: string, revision: string }
    'supermesh-memory': { kind: 'supermesh-memory', form: 'context', summary: string }
  }
}

export {}
