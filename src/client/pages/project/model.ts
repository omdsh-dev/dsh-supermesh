export type UiVideoDemoChoice = 'inherit' | 'on' | 'off'

export function toUiVideoDemoChoice(value: boolean | null | undefined): UiVideoDemoChoice {
  if (value === true)
    return 'on'
  if (value === false)
    return 'off'
  return 'inherit'
}

export function fromUiVideoDemoChoice(choice: UiVideoDemoChoice): boolean | null {
  if (choice === 'on')
    return true
  if (choice === 'off')
    return false
  return null
}

export type RepositoryBadgeKind = 'plain' | 'git' | 'unavailable'

export interface RepositoryBadgePlan {
  kind: RepositoryBadgeKind
  showSlug: boolean
  showSource: boolean
  showPlain: boolean
  showBranch: boolean
  showLocalOnly: boolean
  showUnavailable: boolean
}

export function repositoryBadgePlan(repo: {
  available?: boolean | null
  gitAvailable?: boolean | null
  remoteUrl?: string | null
  defaultBranch?: string | null
}): RepositoryBadgePlan {
  if (repo.available === false) {
    return {
      kind: 'unavailable',
      showSlug: true,
      showSource: true,
      showPlain: false,
      showBranch: Boolean(repo.defaultBranch),
      showLocalOnly: !repo.remoteUrl,
      showUnavailable: true,
    }
  }
  if (repo.gitAvailable === false) {
    return {
      kind: 'plain',
      showSlug: false,
      showSource: false,
      showPlain: true,
      showBranch: false,
      showLocalOnly: false,
      showUnavailable: false,
    }
  }
  return {
    kind: 'git',
    showSlug: true,
    showSource: true,
    showPlain: false,
    showBranch: Boolean(repo.defaultBranch),
    showLocalOnly: !repo.remoteUrl,
    showUnavailable: false,
  }
}
