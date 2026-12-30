import { describe, expect, it } from 'vitest'
import { dicts } from '@/client/locale'
import {
  areGroupDraftsValid,
  fromGroupDrafts,
  isQuietHoursValid,
  toGroupDrafts,
} from '@/client/pages/channel/detail/components/chat-groups'
import { RECOMMENDED_RUNTIME_DEFAULTS, validSettings } from '@/client/store/setting'

describe('phase 4: settings UX, presets, group overrides & i18n parity', () => {
  it('keeps zh and en locale dictionaries strictly in key parity', () => {
    const zhKeys = Object.keys(dicts.zh).sort()
    const enKeys = Object.keys(dicts.en).sort()
    expect(zhKeys).toEqual(enKeys)
  })

  it('validates recommended runtime defaults cleanly', () => {
    expect(validSettings({
      administrators: ['alice'],
      inferred: 'observe',
      publicBaseUrl: '',
      reposBaseDir: '',
      autoArchiveWorkers: false,
      ...RECOMMENDED_RUNTIME_DEFAULTS,
    })).toBe(true)
  })

  it('round-trips group chatPersona, quietHours, and triggerKeywords through group drafts', () => {
    expect(isQuietHoursValid(true, '22:00', '09:00')).toBe(true)
    expect(isQuietHoursValid(true, '25:00', '09:00')).toBe(false)
    expect(isQuietHoursValid(false, 'invalid', 'invalid')).toBe(true)

    const drafts = toGroupDrafts([
      {
        chatId: 'oc_pay_1',
        name: '支付值班群',
        enabled: true,
        passiveGroupEnabled: true,
        chatPersona: '专业简洁，隐藏内部仓库名',
        quietHours: { enabled: true, start: '23:00', end: '08:30' },
        observerCriteria: {
          instructions: '重点关注支付超时',
          focusTopics: ['支付超时'],
          ignoreTopics: ['团建'],
          triggerKeywords: ['P0', '/50[234]/i'],
        },
      },
    ])

    expect(areGroupDraftsValid(drafts)).toBe(true)
    const serialized = fromGroupDrafts(drafts)
    expect(serialized[0]).toMatchObject({
      chatId: 'oc_pay_1',
      name: '支付值班群',
      chatPersona: '专业简洁，隐藏内部仓库名',
      quietHours: { enabled: true, start: '23:00', end: '08:30' },
      observerCriteria: {
        instructions: '重点关注支付超时',
        focusTopics: ['支付超时'],
        ignoreTopics: ['团建'],
        triggerKeywords: ['P0', '/50[234]/i'],
      },
    })
  })
})
