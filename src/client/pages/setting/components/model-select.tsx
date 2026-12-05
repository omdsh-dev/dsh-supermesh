import type { CSSProperties, FocusEvent, KeyboardEvent, ReactNode } from 'react'
import type { GetApiSupermeshAgentModelCatalogResponse } from '@/client/apis/index.type'
import {
  IconCheckOutlineRegular,
  IconChevronDownOutlineRegular,
  IconChevronRightOutlineRegular,
  IconCloseFillRegular,
  Input,
  isMobileDevice,
  MenuGroup,
  MenuSurface,
  observeStickyMenuGroups,
  StateDot,
  Tag,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from '@/client/hooks/use-translation'
import { rankByName } from './rank-by-name'

type Catalog = GetApiSupermeshAgentModelCatalogResponse
type CatalogGroup = Catalog['groups'][number]
type CatalogModel = CatalogGroup['models'][number]
type Pane = 'root' | 'model' | 'effort'

export interface ModelSelectionValue {
  provider: string
  model: string
  reasoningEffort?: string
}

interface EffortChoice {
  key: string
  effort: string | undefined
  label: string
}

function orderModelProviders(groups: readonly CatalogGroup[]): CatalogGroup[] {
  return [...groups].sort((left, right) =>
    (left.id === 'deepseek-account' ? 0 : left.id === 'deepseek-official' ? 1 : 2)
    - (right.id === 'deepseek-account' ? 0 : right.id === 'deepseek-official' ? 1 : 2))
}

function resolveBadgeText(text: NonNullable<CatalogModel['badge']>['text'], isZh: boolean): string {
  if (typeof text === 'string')
    return text
  return (isZh ? text.zh : text.en) ?? text.en ?? text.zh ?? Object.values(text)[0] ?? ''
}

export function ModelSelect({
  catalog,
  value,
  pending,
  disabled = false,
  loading = false,
  error = null,
  onReload,
  onSelect,
}: {
  catalog: Catalog
  value: ModelSelectionValue | null
  pending: ModelSelectionValue | null
  disabled?: boolean
  loading?: boolean
  error?: string | null
  onReload: () => void
  onSelect: (selection: ModelSelectionValue) => Promise<boolean>
}): ReactNode {
  const { t } = useTranslation()
  const isZh = t('modelMenuModel') === '模型'
  const [open, setOpen] = useState(false)
  const [pane, setPane] = useState<Pane>('root')
  const [query, setQuery] = useState('')
  const [highlightedIndex, setHighlightedIndex] = useState<number | null>(null)
  const [selectionFocus, setSelectionFocus] = useState(false)
  const rootRef = useRef<HTMLDivElement | null>(null)
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const searchRef = useRef<HTMLInputElement | null>(null)
  const menuRef = useRef<HTMLDivElement | null>(null)
  const groupsRef = useRef<HTMLDivElement | null>(null)
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([])
  const id = useId()
  const anchorName = `--dsh-sm-model-${id.replaceAll(':', '')}`

  const current: ModelSelectionValue | null = value
  const accountProviderName = t('modelProviderAccount')

  const groups = useMemo(() => orderModelProviders(catalog.groups).map(group => ({
    ...group,
    displayName: group.id === 'deepseek-account' ? accountProviderName : group.name,
  })), [catalog.groups, accountProviderName])

  const choices = useMemo(() => groups.flatMap(group =>
    group.models.map(model => ({
      group,
      model,
      selection: {
        provider: group.id,
        model: model.id,
        ...(model.reasoning?.defaultEffort === undefined
          ? {}
          : { reasoningEffort: model.reasoning.defaultEffort }),
      } satisfies ModelSelectionValue,
    }))), [groups])

  const showSearch = choices.length > 4
  const filteredGroups = useMemo(() => groups.map(group => ({
    ...group,
    models: rankByName(group.models, showSearch ? query.trim() : ''),
  })).filter(group => group.models.length > 0), [groups, query, showSearch])

  const visibleModels = useMemo(() => filteredGroups.flatMap(group => group.models.map(model => ({
    provider: group.id,
    model: model.id,
    ...(model.reasoning?.defaultEffort === undefined ? {} : { reasoningEffort: model.reasoning.defaultEffort }),
  }))), [filteredGroups])

  const currentVisibleIndex = visibleModels.findIndex(model =>
    model.provider === current?.provider && model.model === current.model)
  const activeModelIndex = Math.min(highlightedIndex ?? Math.max(0, currentVisibleIndex), visibleModels.length - 1)
  const selectedIndex = current === null
    ? -1
    : choices.findIndex(choice => choice.selection.provider === current.provider && choice.selection.model === current.model)
  const currentChoice = choices[selectedIndex]
  const reasoning = currentChoice?.model.reasoning
  const effectiveEffort = current?.reasoningEffort ?? reasoning?.defaultEffort
  const effortLabel = currentChoice === undefined || reasoning === undefined
    ? undefined
    : effectiveEffort === undefined
      ? t('modelEffortDefault')
      : reasoning.efforts.find(level => level.id === effectiveEffort)?.name ?? effectiveEffort

  const effortChoices = useMemo<readonly EffortChoice[]>(() => reasoning === undefined
    ? []
    : [
        ...(reasoning.defaultEffort === undefined
          ? [{ key: 'provider-default', effort: undefined, label: t('modelEffortDefault') }]
          : []),
        ...reasoning.efforts.map(effort => ({
          key: `effort:${effort.id}`,
          effort: effort.id,
          label: effort.name,
        })),
      ], [reasoning, t])

  const busy = pending !== null
  const paneFocus = useRef<'drill' | 'model' | 'effort' | null>(null)
  const previousShowSearch = useRef(showSearch)

  // keep:effect Dismiss the portaled model menu on outside pointer press.
  useEffect(() => {
    if (!open)
      return
    const closeOutside = (event: MouseEvent): void => {
      if (rootRef.current?.contains(event.target as Node) === true)
        return
      if (menuRef.current?.contains(event.target as Node) === true)
        return
      setOpen(false)
    }
    document.addEventListener('mousedown', closeOutside)
    return () => {
      document.removeEventListener('mousedown', closeOutside)
    }
  }, [open])

  // keep:effect Reset search filter state when catalog drops below the search threshold.
  useLayoutEffect(() => {
    if (!showSearch) {
      setQuery('')
      setHighlightedIndex(null)
    }
  }, [showSearch])

  // keep:effect Move keyboard focus into drilled panes or back to root pane cells.
  useEffect(() => {
    const changedSearchMode = previousShowSearch.current !== showSearch
    previousShowSearch.current = showSearch
    const intent = paneFocus.current ?? (changedSearchMode && pane === 'model' ? 'drill' : null)
    paneFocus.current = null
    if (!open || intent === null)
      return
    if (intent === 'drill') {
      if (pane === 'model' && showSearch && !isMobileDevice()) {
        searchRef.current?.focus()
        return
      }
      const checked = menuRef.current?.querySelector<HTMLElement>('[role="menuitemradio"][aria-checked="true"]:not([disabled])')
      const target = checked ?? itemRefs.current.find(item => item !== null && !item.disabled)
      ;(target ?? triggerRef.current)?.focus()
      return
    }
    const cell = itemRefs.current[intent === 'effort' ? 1 : 0]
    ;(cell !== null && cell !== undefined && !cell.disabled ? cell : triggerRef.current)?.focus()
  }, [open, pane, showSearch])

  // keep:effect Observe sticky MenuGroup headings inside the scrollable model list.
  useEffect(() => {
    const viewport = groupsRef.current
    if (viewport === null)
      return
    return observeStickyMenuGroups(viewport)
  }, [open, pane, filteredGroups])

  // keep:effect Scroll highlighted model option into view during keyboard traversal.
  useLayoutEffect(() => {
    if (open && pane === 'model' && activeModelIndex >= 0)
      itemRefs.current[activeModelIndex]?.scrollIntoView({ block: 'nearest' })
  }, [open, pane, activeModelIndex, visibleModels])

  const show = (): void => {
    setSelectionFocus(false)
    triggerRef.current?.focus()
    setQuery('')
    setHighlightedIndex(null)
    if (currentChoice === undefined)
      paneFocus.current = 'drill'
    setPane(currentChoice === undefined ? 'model' : 'root')
    setOpen(true)
  }

  const changeQuery = (next: string): void => {
    setQuery(next)
    setHighlightedIndex(0)
  }

  const close = (restoreFocus = false): void => {
    setOpen(false)
    setPane('root')
    if (restoreFocus)
      queueMicrotask(() => { triggerRef.current?.focus() })
  }

  const closeAfterSelection = (): void => {
    setSelectionFocus(true)
    close(true)
  }

  const drill = (next: Pane): void => {
    setQuery('')
    setHighlightedIndex(null)
    paneFocus.current = 'drill'
    setPane(next)
  }

  const back = (from: Exclude<Pane, 'root'>): void => {
    paneFocus.current = from
    setPane('root')
  }

  const submit = (selection: ModelSelectionValue): void => {
    setSelectionFocus(true)
    triggerRef.current?.focus()
    void onSelect(selection).then((ok) => {
      if (ok && rootRef.current !== null)
        closeAfterSelection()
    })
  }

  const choose = (selection: ModelSelectionValue): void => {
    if (current !== null && current.provider === selection.provider && current.model === selection.model) {
      closeAfterSelection()
      return
    }
    submit(selection)
  }

  const chooseEffort = (effort: string | undefined): void => {
    if (current === null)
      return
    if (effectiveEffort === effort) {
      closeAfterSelection()
      return
    }
    submit({
      provider: current.provider,
      model: current.model,
      ...(effort === undefined ? {} : { reasoningEffort: effort }),
    })
  }

  const moveFocus = (offset: number): void => {
    const items = Array.from(menuRef.current?.querySelectorAll<HTMLButtonElement>(
      'button[role="menuitem"]:not([disabled]), button[role="menuitemradio"]:not([disabled])',
    ) ?? [])
    if (items.length === 0)
      return
    const active = items.findIndex(item => item === document.activeElement)
    const next = active === -1
      ? (offset > 0 ? 0 : items.length - 1)
      : (active + offset + items.length) % items.length
    items[next]?.focus()
  }

  const onRootKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.nativeEvent.isComposing)
      return
    if (event.key === 'Escape' && open) {
      event.preventDefault()
      if (pane !== 'root' && currentChoice !== undefined)
        back(pane)
      else
        close(true)
      return
    }
    if (!open)
      return
    if (pane === 'model' && showSearch && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
      event.preventDefault()
      if (!busy && visibleModels.length > 0) {
        const direction = event.key === 'ArrowDown' ? 1 : -1
        setHighlightedIndex((activeModelIndex + direction + visibleModels.length) % visibleModels.length)
        searchRef.current?.focus()
      }
      return
    }
    if (pane === 'model' && showSearch && event.target instanceof HTMLInputElement
      && (event.key === 'Enter' || (event.key === 'Tab' && !event.shiftKey))) {
      if (event.key === 'Tab' && visibleModels.length === 0)
        return
      event.preventDefault()
      const highlighted = visibleModels[activeModelIndex]
      if (!busy && highlighted !== undefined)
        choose(highlighted)
      return
    }
    if (event.key === 'Tab') {
      if (event.shiftKey) {
        event.preventDefault()
        if (pane !== 'root' && currentChoice !== undefined)
          back(pane)
        else
          close(true)
        return
      }
      const focused = document.activeElement
      const rows = Array.from(menuRef.current?.querySelectorAll<HTMLButtonElement>(
        'button[role="menuitem"]:not([disabled]), button[role="menuitemradio"]:not([disabled])',
      ) ?? [])
      if (focused instanceof HTMLButtonElement && rows.includes(focused)) {
        event.preventDefault()
        focused.click()
        return
      }
      if (focused !== triggerRef.current)
        return
      event.preventDefault()
      if (pane === 'model' && showSearch) {
        setHighlightedIndex(null)
        searchRef.current?.focus()
        return
      }
      const checked = menuRef.current?.querySelector<HTMLElement>('[role="menuitemradio"][aria-checked="true"]:not([disabled])')
      ;(checked ?? rows.find(item => !item.disabled))?.focus()
      return
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      moveFocus(event.key === 'ArrowDown' ? 1 : -1)
    }
  }

  const onBlur = (event: FocusEvent<HTMLDivElement>): void => {
    if (event.relatedTarget instanceof Node && (
      rootRef.current?.contains(event.relatedTarget) === true
      || menuRef.current?.contains(event.relatedTarget) === true
    )) {
      return
    }
    close()
  }

  const waiting = currentChoice === undefined && loading
  const unset = value === null
  const modelLabel = waiting
    ? t('modelTriggerLoading')
    : unset
      ? t('modelTriggerUnset')
      : currentChoice?.model.name ?? current?.model ?? t('modelTriggerFallback')
  const triggerTitle = effortLabel === undefined ? modelLabel : `${modelLabel} · ${effortLabel}`
  const triggerAria = waiting
    ? t('modelTriggerLoading')
    : unset
      ? t('modelTriggerUnset')
      : currentChoice === undefined
        ? t('modelTriggerFallback')
        : effortLabel === undefined
          ? t('modelTriggerAria', { model: modelLabel })
          : t('modelTriggerAriaEffort', { model: modelLabel, effort: effortLabel })

  const renderModelName = (model: CatalogModel, placement: 'trigger' | 'menu' | 'option'): ReactNode => {
    if (model.badge === undefined)
      return model.name
    const badge = <Tag className="flex-none" tone={model.badge.tone}>{resolveBadgeText(model.badge.text, isZh)}</Tag>
    return (
      <span className="inline-flex max-w-full items-center gap-1 whitespace-nowrap align-baseline">
        {placement === 'trigger' ? badge : null}
        <span className="min-w-0 truncate">{model.name}</span>
        {placement === 'trigger' ? null : badge}
      </span>
    )
  }

  let itemIndex = 0
  let modelIndex = 0
  const itemRef = () => {
    const at = itemIndex++
    return (node: HTMLButtonElement | null) => {
      itemRefs.current[at] = node
    }
  }

  return (
    <div
      ref={rootRef}
      className="relative min-w-0"
      onKeyDown={onRootKeyDown}
      onBlur={onBlur}
      onMouseDown={(event) => {
        if (event.target instanceof Element && event.target.closest('button') !== null)
          event.preventDefault()
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        className="inline-flex h-8 max-w-[360px] min-w-0 cursor-pointer items-center gap-1.5 rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-2) pr-2 pl-2.5 text-xs leading-4 font-normal text-(--dsw-alias-label-primary) outline-none transition-colors hover:bg-(--dsw-alias-interactive-bg-hover) aria-[expanded=true]:bg-(--dsw-alias-interactive-bg-hover) focus-visible:ring-2 focus-visible:ring-(--dsw-alias-state-business-primary) disabled:cursor-default disabled:text-(--dsw-alias-label-dimmed) data-[selection-focus]:focus-visible:ring-0"
        style={{ anchorName } as CSSProperties}
        aria-label={triggerAria}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? `${id}-menu` : undefined}
        title={triggerTitle}
        aria-busy={busy}
        data-selection-focus={selectionFocus ? '' : undefined}
        onBlur={() => { setSelectionFocus(false) }}
        disabled={disabled}
        onClick={() => {
          if (open)
            close(true)
          else
            show()
        }}
      >
        <span className="min-w-0 truncate">
          {currentChoice === undefined ? modelLabel : renderModelName(currentChoice.model, 'trigger')}
        </span>
        {effortLabel !== undefined && (
          <span className="min-w-0 shrink-[1000] truncate text-(--dsw-alias-label-tertiary)">{effortLabel}</span>
        )}
        {busy
          ? <StateDot state="ongoing" />
          : <IconChevronDownOutlineRegular size={15} className={`flex-none translate-y-[0.5px] text-(--dsw-alias-label-tertiary) transition-transform duration-120 ${open ? 'rotate-180' : ''}`} />}
      </button>

      {open && (
        <MenuSurface
          ref={menuRef}
          id={`${id}-menu`}
          className="fixed z-[1100] m-0 box-border flex h-fit max-h-[min(360px,calc(100dvh-96px))] w-fit max-w-[min(420px,calc(100vw-24px))] min-w-[min(240px,calc(100vw-24px))] flex-col overflow-hidden border-0 p-1 text-(--dsw-alias-label-primary)"
          style={{
            'position': 'fixed',
            'positionAnchor': anchorName,
            'top': 'calc(anchor(bottom) + 4px)',
            'right': 'anchor(right)',
            'left': 'auto',
            'bottom': 'auto',
            'positionTryFallbacks': 'flip-block',
            '--dsw-elevation-stroke-color': 'var(--dsw-alias-border-l1)',
            'boxShadow': 'var(--dsw-elevation-prominent)',
            '--dsh-scrollbar-thumb': 'var(--dsw-alias-scrollbar-bg-l2)',
            '--dsh-scrollbar-thumb-hover': 'var(--dsw-alias-scrollbar-hover-l2)',
          } as CSSProperties}
          role={pane === 'model' ? 'group' : 'menu'}
          aria-label={t('modelMenuAria')}
          aria-busy={loading || busy}
        >
          {pane === 'root' && (
            <>
              <button
                ref={itemRef()}
                type="button"
                role="menuitem"
                className="box-border flex h-[34px] w-auto min-w-full cursor-pointer items-center gap-1.5 rounded-[var(--dsw-radius-md)] border-0 bg-transparent px-2 text-left text-[13px] leading-5 text-(--dsw-alias-label-primary) outline-none hover:bg-(--dsw-alias-interactive-bg-hover) focus-visible:bg-(--dsw-alias-interactive-bg-hover)"
                onClick={() => { drill('model') }}
              >
                <span className="flex-none whitespace-nowrap">{t('modelMenuModel')}</span>
                <span className="min-w-0 flex-1 truncate text-right text-(--dsw-alias-label-tertiary)">
                  {currentChoice === undefined ? modelLabel : renderModelName(currentChoice.model, 'menu')}
                </span>
                <IconChevronRightOutlineRegular className="size-3 flex-none text-(--dsw-alias-menu-icon)" />
              </button>
              {reasoning !== undefined && (
                <button
                  ref={itemRef()}
                  type="button"
                  role="menuitem"
                  className="box-border flex h-[34px] w-auto min-w-full cursor-pointer items-center gap-1.5 rounded-[var(--dsw-radius-md)] border-0 bg-transparent px-2 text-left text-[13px] leading-5 text-(--dsw-alias-label-primary) outline-none hover:bg-(--dsw-alias-interactive-bg-hover) focus-visible:bg-(--dsw-alias-interactive-bg-hover)"
                  onClick={() => { drill('effort') }}
                >
                  <span className="flex-none whitespace-nowrap">{t('modelMenuEffort')}</span>
                  <span className="min-w-0 flex-1 truncate text-right text-(--dsw-alias-label-tertiary)">{effortLabel}</span>
                  <IconChevronRightOutlineRegular className="size-3 flex-none text-(--dsw-alias-menu-icon)" />
                </button>
              )}
            </>
          )}

          {pane === 'model' && (
            <>
              {showSearch && (
                <div className="relative mt-0.5 mb-[3px] shrink-0">
                  <Input
                    ref={searchRef}
                    className={`flex h-auto rounded-[var(--dsw-radius-md)] !border-0 !bg-transparent px-[7px] py-[5px] !text-xs ${query !== '' ? 'pr-[34px]' : ''}`}
                    type="text"
                    role="searchbox"
                    aria-label={t('modelSearchPlaceholder')}
                    aria-controls={`${id}-models`}
                    aria-activedescendant={activeModelIndex < 0 ? undefined : `${id}-model-${activeModelIndex}`}
                    placeholder={t('modelSearchPlaceholder')}
                    value={query}
                    readOnly={busy}
                    onChange={(event) => { changeQuery(event.target.value) }}
                  />
                  {query !== '' && (
                    <button
                      type="button"
                      className="absolute top-1/2 right-1 inline-flex size-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0 text-(--dsw-alias-label-secondary) outline-none hover:bg-(--dsw-alias-interactive-bg-hover) focus-visible:bg-(--dsw-alias-interactive-bg-hover)"
                      aria-label={t('modelSearchClear')}
                      disabled={busy}
                      onClick={() => {
                        changeQuery('')
                        searchRef.current?.focus()
                      }}
                    >
                      <IconCloseFillRegular />
                    </button>
                  )}
                </div>
              )}
              {loading && (
                <div className="p-2 text-xs leading-[18px] text-(--dsw-alias-label-tertiary)">{t('modelStatusLoading')}</div>
              )}
              {error !== null && (
                <div className="mb-[3px] flex items-start justify-between gap-1.5 rounded-[var(--dsw-radius-md)] bg-(--dsw-alias-interactive-bg-hover-danger) px-[7px] py-1.5 text-[11px] leading-4 text-(--dsw-alias-state-error-primary)">
                  <span>{error}</span>
                  <button type="button" className="flex-none cursor-pointer border-0 bg-transparent p-0 font-[inherit] font-semibold text-inherit" onClick={onReload}>{t('modelRetry')}</button>
                </div>
              )}
              {catalog.failures.map(failure => (
                <div className="mb-[3px] flex items-start justify-between gap-1.5 rounded-[var(--dsw-radius-md)] bg-(--dsw-alias-bg-module-platform) px-[7px] py-1.5 text-[11px] leading-4 text-(--dsw-alias-state-warn-label)" key={failure.id}>
                  <span>{t('modelGroupFailed', { name: failure.id === 'deepseek-account' ? accountProviderName : failure.name, message: failure.message })}</span>
                  <button type="button" className="flex-none cursor-pointer border-0 bg-transparent p-0 font-[inherit] font-semibold text-inherit" onClick={onReload}>{t('modelRetry')}</button>
                </div>
              ))}
              <div
                ref={groupsRef}
                id={`${id}-models`}
                className="scrollable min-h-0 overflow-x-hidden overflow-y-auto"
                role="menu"
                aria-label={t('modelMenuModel')}
                hidden={filteredGroups.length === 0}
              >
                {filteredGroups.map(group => (
                  <MenuGroup key={group.id} label={group.displayName}>
                    {group.models.map((model) => {
                      const index = modelIndex++
                      const selected = current?.provider === group.id && current.model === model.id
                      const highlighted = index === activeModelIndex
                      return (
                        <button
                          ref={itemRef()}
                          type="button"
                          role="menuitemradio"
                          aria-checked={selected}
                          id={`${id}-model-${index}`}
                          tabIndex={showSearch ? -1 : 0}
                          onFocus={() => { setHighlightedIndex(index) }}
                          data-highlighted={highlighted ? '' : undefined}
                          className={`box-border flex min-h-[34px] w-auto max-w-full min-w-full cursor-pointer items-center gap-1.5 rounded-[var(--dsw-radius-md)] border-0 px-[7px] py-[5px] text-left text-inherit outline-none focus-visible:bg-(--dsw-alias-interactive-bg-hover) disabled:cursor-default disabled:text-(--dsw-alias-label-dimmed) ${highlighted && !busy ? 'bg-(--dsw-alias-interactive-bg-hover)' : 'bg-transparent'}`}
                          onMouseMove={busy || highlighted
                            ? undefined
                            : () => {
                                if (showSearch)
                                  setHighlightedIndex(index)
                                else
                                  itemRefs.current[index]?.focus()
                              }}
                          key={model.id}
                          title={model.name}
                          disabled={busy}
                          onClick={() => {
                            choose({
                              provider: group.id,
                              model: model.id,
                              ...(model.reasoning?.defaultEffort === undefined ? {} : { reasoningEffort: model.reasoning.defaultEffort }),
                            })
                          }}
                        >
                          <span className="flex min-w-0 flex-1 flex-col">
                            <span className="truncate text-[13px] leading-[18px] font-normal text-inherit">{renderModelName(model, 'option')}</span>
                          </span>
                          <span className="grid w-3.5 flex-none place-items-center text-(--dsw-alias-label-primary) [&_svg]:size-3.5">
                            {pending?.provider === group.id && pending.model === model.id
                              ? <StateDot state="ongoing" />
                              : selected ? <IconCheckOutlineRegular /> : null}
                          </span>
                        </button>
                      )
                    })}
                  </MenuGroup>
                ))}
              </div>
              {!loading && filteredGroups.length === 0 && (
                <div className="p-2 text-xs leading-[18px] text-(--dsw-alias-label-tertiary)" role="status">{t(choices.length === 0 ? 'modelEmpty' : 'modelSearchEmpty')}</div>
              )}
            </>
          )}

          {pane === 'effort' && (
            <div className="scrollable min-h-0 overflow-x-hidden overflow-y-auto">
              {effortChoices.length === 0
                ? <div className="p-2 text-xs leading-[18px] text-(--dsw-alias-label-tertiary)">{t('modelEmptyEfforts')}</div>
                : effortChoices.map(level => (
                    <button
                      ref={itemRef()}
                      type="button"
                      role="menuitemradio"
                      aria-checked={effectiveEffort === level.effort}
                      className="box-border flex min-h-[34px] w-auto min-w-full cursor-pointer items-center gap-1.5 rounded-[var(--dsw-radius-md)] border-0 bg-transparent px-[7px] py-[5px] text-left text-inherit outline-none hover:bg-(--dsw-alias-interactive-bg-hover) focus-visible:bg-(--dsw-alias-interactive-bg-hover) disabled:cursor-default disabled:text-(--dsw-alias-label-dimmed)"
                      key={level.key}
                      disabled={busy}
                      onClick={() => { chooseEffort(level.effort) }}
                    >
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate text-[13px] leading-[18px] font-normal text-inherit">{level.label}</span>
                      </span>
                      <span className="grid w-3.5 flex-none place-items-center text-(--dsw-alias-label-primary) [&_svg]:size-3.5">
                        {pending !== null && pending.provider === current?.provider
                          && pending.model === current.model && pending.reasoningEffort === level.effort
                          ? <StateDot state="ongoing" />
                          : effectiveEffort === level.effort ? <IconCheckOutlineRegular /> : null}
                      </span>
                    </button>
                  ))}
            </div>
          )}
        </MenuSurface>
      )}
    </div>
  )
}
