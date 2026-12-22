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
