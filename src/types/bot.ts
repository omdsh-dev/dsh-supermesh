export type BotPlatformId = 'ds-bot'

export type BotChannelId = BotPlatformId | `${BotPlatformId}:${string}`

export type BotCapability
  = | 'text'
    | 'mention'
    | 'history'
    | 'native_question'
    | 'room_workspace'
    | 'bot_delegation'
