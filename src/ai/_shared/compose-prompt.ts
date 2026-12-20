import { promptFile } from '@/ai/_shared/prompt-file'

export type AgentRole = 'reception' | 'orchestrator' | 'manager' | 'worker'

const ROLE_SECTIONS: Record<AgentRole, readonly string[]> = {
  reception: ['shared', 'channels', 'replies', 'reception'],
  orchestrator: ['shared', 'channels', 'replies', 'orchestrator', 'query', 'subscriptions'],
  manager: ['shared', 'channels', 'replies', 'manager', 'query', 'subscriptions', 'team/communication', 'team/scope', 'team/delivery', 'cli'],
  worker: ['shared', 'channels', 'worker', 'subscriptions', 'team/communication', 'team/scope', 'team/delivery', 'work', 'cli'],
}

export function composePrompt(role: AgentRole): string {
  return ROLE_SECTIONS[role].map(name => promptFile(name)).join('\n\n')
}
