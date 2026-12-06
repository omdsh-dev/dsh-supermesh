export {}

declare module '@deepseek-ai/dsh-api-session-controller/client' {
  interface SessionReferenceSourceMap {
    /** 主视图持有的空白会话；官方 ui-session 在自身依赖位置声明，pnpm 的 peer 实例隔离会让声明落到另一份副本。 */
    mainView: unknown
  }
}
