import { describe, expect, it } from 'vitest'
import { dicts } from '@/client/locale'
import { fromUiVideoDemoChoice, toUiVideoDemoChoice } from '@/client/pages/project/model'
import { isVideoArtifact } from '@/client/pages/result/components/deliverable-showcase'
import { GROUPS, RECOMMENDED_RUNTIME_DEFAULTS, validSettings } from '@/client/store/setting'

describe('client UI demo video settings, project override, and artifact detection', () => {
  it('defaults uiVideoDemo to false in runtime settings and validates boolean type', () => {
    expect(RECOMMENDED_RUNTIME_DEFAULTS.uiVideoDemo).toBe(false)
    expect(GROUPS.runtime).toContain('uiVideoDemo')
    const base = {
      administrators: ['alice'],
      inferred: 'observe' as const,
      publicBaseUrl: '',
      reposBaseDir: '',
      autoArchiveWorkers: false,
      ...RECOMMENDED_RUNTIME_DEFAULTS,
    }
    expect(validSettings(base)).toBe(true)
    expect(validSettings({ ...base, uiVideoDemo: true })).toBe(true)
    expect(validSettings({ ...base, uiVideoDemo: 'yes' as unknown as boolean })).toBe(false)
  })

  it('maps tri-state project uiVideoDemo values cleanly', () => {
    expect(toUiVideoDemoChoice(null)).toBe('inherit')
    expect(toUiVideoDemoChoice(undefined)).toBe('inherit')
    expect(toUiVideoDemoChoice(true)).toBe('on')
    expect(toUiVideoDemoChoice(false)).toBe('off')

    expect(fromUiVideoDemoChoice('inherit')).toBeNull()
    expect(fromUiVideoDemoChoice('on')).toBe(true)
    expect(fromUiVideoDemoChoice('off')).toBe(false)
  })

  it('detects video artifacts by kind, mimeType, and file extension', () => {
    expect(isVideoArtifact({ kind: 'video', url: '/api/supermesh/ticket/t1/artifact/demo.bin' })).toBe(true)
    expect(isVideoArtifact({ kind: 'file', mimeType: 'video/mp4', url: '/api/supermesh/ticket/t1/artifact/blob' })).toBe(true)
    expect(isVideoArtifact({ kind: 'file', fileName: 'walkthrough.webm', url: '/api/supermesh/ticket/t1/artifact/walkthrough.webm' })).toBe(true)
    expect(isVideoArtifact({ kind: 'file', url: '/api/supermesh/ticket/t1/artifact/recording.mov?v=1' })).toBe(true)
    expect(isVideoArtifact({ kind: 'file', fileName: 'clip.m4v', url: '/api/supermesh/ticket/t1/artifact/clip.m4v' })).toBe(true)
    expect(isVideoArtifact({ kind: 'pdf', fileName: 'report.pdf', mimeType: 'application/pdf', url: '/api/supermesh/ticket/t1/artifact/report.pdf' })).toBe(false)
    expect(isVideoArtifact({ kind: 'html', fileName: 'preview.html', mimeType: 'text/html', url: '/api/supermesh/ticket/t1/artifact/preview.html' })).toBe(false)
  })

  it('provides matching zh and en translations for all UI demo video keys', () => {
    const requiredKeys = [
      'settingRuntimeSectionUiVideoDemo',
      'settingUiVideoDemo',
      'settingUiVideoDemoHelp',
      'projectUiVideoDemo',
      'projectUiVideoDemoHelp',
      'projectUiVideoDemoInherit',
      'projectUiVideoDemoOn',
      'projectUiVideoDemoOff',
      'projectUiVideoDemoBadgeOn',
      'projectUiVideoDemoBadgeOff',
      'resultPageArtifactKindVideo',
    ] as const
    for (const key of requiredKeys) {
      expect(dicts.zh[key]).toBeTruthy()
      expect(dicts.en[key]).toBeTruthy()
    }
    expect(Object.keys(dicts.zh).sort()).toEqual(Object.keys(dicts.en).sort())
  })
})
