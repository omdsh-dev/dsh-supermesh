export interface ProcessingState {
  paused: boolean
  updatedAt: string
}

export interface ProcessingUpdate {
  state: ProcessingState
  changed: boolean
}
