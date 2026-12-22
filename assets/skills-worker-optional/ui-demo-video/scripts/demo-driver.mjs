function easeInOutCubic(t) {
  return t < 0.5
    ? 4 * t * t * t
    : 1 - (-2 * t + 2) ** 3 / 2
}

function wait(ms) {
  return new Promise(resolve => globalThis.setTimeout(resolve, ms))
}

export async function installDemoCursor(context, options = {}) {
  const config = {
    storageKey: options.storageKey ?? '__supermesh_demo_cursor__',
    haloSize: options.haloSize ?? 34,
    pointerSize: options.pointerSize ?? 22,
    rippleSize: options.rippleSize ?? 38,
    rippleDurationMs: options.rippleDurationMs ?? 420,
    pressDurationMs: options.pressDurationMs ?? 110,
  }

  await context.addInitScript((cfg) => {
    const win = globalThis
    if (win.top !== win || win.__supermeshDemoCursorInstalled__)
      return
    win.__supermeshDemoCursorInstalled__ = true

    const doc = win.document
    const SVG_NS = 'http://www.w3.org/2000/svg'
    const host = doc.createElement('div')
    host.id = 'supermesh-demo-cursor-host'
    host.setAttribute('data-supermesh-demo-cursor', '1')
    host.style.cssText = [
      'position:fixed!important',
      'inset:0!important',
      'width:100vw!important',
      'height:100vh!important',
      'pointer-events:none!important',
      'z-index:2147483647!important',
      'overflow:hidden!important',
      'margin:0!important',
      'padding:0!important',
      'border:0!important',
      'background:transparent!important',
    ].join(';')

    const shadow = host.attachShadow({ mode: 'open' })
    const halfHalo = cfg.haloSize / 2
    const tipOffset = (1.5 / 24) * cfg.pointerSize

    const style = doc.createElement('style')
    style.textContent = `
      .layer {
        position: fixed;
        inset: 0;
        pointer-events: none;
        overflow: hidden;
      }
      .cursor {
        position: fixed;
        left: 0;
        top: 0;
        width: 0;
        height: 0;
        pointer-events: none;
        opacity: 0;
        transform: translate3d(-100px, -100px, 0);
        will-change: transform, opacity;
      }
      .cursor.visible {
        opacity: 1;
      }
      .halo {
        position: absolute;
        left: -${halfHalo}px;
        top: -${halfHalo}px;
        width: ${cfg.haloSize}px;
        height: ${cfg.haloSize}px;
        border-radius: 9999px;
        box-sizing: border-box;
        background: rgba(59, 130, 246, 0.20);
        border: 1.5px solid rgba(59, 130, 246, 0.65);
        box-shadow: 0 0 12px rgba(59, 130, 246, 0.28);
        transition:
          transform ${cfg.pressDurationMs}ms cubic-bezier(0.22, 1, 0.36, 1),
          background-color ${cfg.pressDurationMs}ms ease,
          border-color ${cfg.pressDurationMs}ms ease,
          box-shadow ${cfg.pressDurationMs}ms ease;
      }
      .cursor.pressed .halo {
        transform: scale(0.92);
        background: rgba(59, 130, 246, 0.34);
        border-color: rgba(37, 99, 235, 0.92);
        box-shadow: 0 0 16px rgba(37, 99, 235, 0.45);
      }
      .arrow {
        position: absolute;
        left: -${tipOffset}px;
        top: -${tipOffset}px;
        width: ${cfg.pointerSize}px;
        height: ${cfg.pointerSize}px;
        overflow: visible;
        transform-origin: ${tipOffset}px ${tipOffset}px;
        filter: drop-shadow(0 2px 4px rgba(15, 23, 42, 0.35));
        transition: transform ${cfg.pressDurationMs}ms cubic-bezier(0.22, 1, 0.36, 1);
      }
      .cursor.pressed .arrow {
        transform: scale(0.86);
      }
      .ripple {
        position: fixed;
        width: ${cfg.rippleSize}px;
        height: ${cfg.rippleSize}px;
        border-radius: 9999px;
        box-sizing: border-box;
        border: 2.5px solid rgba(37, 99, 235, 0.85);
        background: rgba(59, 130, 246, 0.22);
        pointer-events: none;
        will-change: transform, opacity;
        animation: supermesh-demo-ripple ${cfg.rippleDurationMs}ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
      }
      @keyframes supermesh-demo-ripple {
        0% {
          transform: scale(0.35);
          opacity: 0.9;
        }
        100% {
          transform: scale(1.95);
          opacity: 0;
        }
      }
    `

    const layer = doc.createElement('div')
    layer.className = 'layer'

    const cursor = doc.createElement('div')
    cursor.className = 'cursor'

    const halo = doc.createElement('div')
    halo.className = 'halo'

    const svg = doc.createElementNS(SVG_NS, 'svg')
    svg.setAttribute('class', 'arrow')
    svg.setAttribute('viewBox', '0 0 24 24')
    svg.setAttribute('width', String(cfg.pointerSize))
    svg.setAttribute('height', String(cfg.pointerSize))

    const path = doc.createElementNS(SVG_NS, 'path')
    path.setAttribute('d', 'M 1.5 1.5 L 1.5 19.5 L 6.4 15.1 L 9.8 22 L 12.6 20.6 L 9.2 13.8 L 15.6 13.8 Z')
    path.setAttribute('fill', '#2563EB')
    path.setAttribute('stroke', '#FFFFFF')
    path.setAttribute('stroke-width', '1.75')
    path.setAttribute('stroke-linejoin', 'round')
    path.setAttribute('stroke-linecap', 'round')

    svg.appendChild(path)
    cursor.appendChild(halo)
    cursor.appendChild(svg)
    layer.appendChild(cursor)
    shadow.appendChild(style)
    shadow.appendChild(layer)

    let observer = null
    const observeRoot = () => {
      if (!doc.documentElement || observer || typeof win.MutationObserver !== 'function')
        return
      observer = new win.MutationObserver(() => {
        if (!host.isConnected && doc.documentElement)
          doc.documentElement.appendChild(host)
      })
      observer.observe(doc.documentElement, { childList: true })
    }

    const ensureMounted = () => {
      if (!doc.documentElement)
        return false
      if (!host.isConnected || host.parentNode !== doc.documentElement)
        doc.documentElement.appendChild(host)
      observeRoot()
      return true
    }

    let lastX = Number.NaN
    let lastY = Number.NaN
    let visible = false
    let pressTimer = null
    let lastPressAt = Number.NEGATIVE_INFINITY

    const savePosition = (x, y) => {
      try {
        win.sessionStorage.setItem(cfg.storageKey, JSON.stringify({ x, y }))
      }
      catch {}
    }

    const applyPosition = (x, y, persist) => {
      if (!Number.isFinite(x) || !Number.isFinite(y))
        return
      ensureMounted()
      if (x === lastX && y === lastY && visible)
        return
      lastX = x
      lastY = y
      cursor.style.transform = `translate3d(${x}px, ${y}px, 0)`
      if (!visible) {
        visible = true
        cursor.classList.add('visible')
      }
      if (persist)
        savePosition(x, y)
    }

    const onMove = (event) => {
      applyPosition(event.clientX, event.clientY, true)
    }

    const onPress = (event) => {
      const now = win.performance.now()
      if (now - lastPressAt < 45)
        return
      lastPressAt = now

      const x = Number.isFinite(event.clientX) ? event.clientX : lastX
      const y = Number.isFinite(event.clientY) ? event.clientY : lastY
      if (Number.isFinite(x) && Number.isFinite(y))
        applyPosition(x, y, true)

      cursor.classList.add('pressed')
      if (pressTimer !== null)
        win.clearTimeout(pressTimer)
      pressTimer = win.setTimeout(() => {
        cursor.classList.remove('pressed')
        pressTimer = null
      }, cfg.pressDurationMs)

      if (!Number.isFinite(x) || !Number.isFinite(y))
        return

      const ripple = doc.createElement('div')
      ripple.className = 'ripple'
      ripple.style.left = `${x - cfg.rippleSize / 2}px`
      ripple.style.top = `${y - cfg.rippleSize / 2}px`
      const removeRipple = () => {
        ripple.remove()
      }
      ripple.addEventListener('animationend', removeRipple, { once: true })
      win.setTimeout(removeRipple, cfg.rippleDurationMs + 120)
      layer.appendChild(ripple)
    }

    if (!ensureMounted()) {
      doc.addEventListener('DOMContentLoaded', () => {
        ensureMounted()
      }, { once: true })
    }

    try {
      const raw = win.sessionStorage.getItem(cfg.storageKey)
      if (raw) {
        const saved = JSON.parse(raw)
        if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.y))
          applyPosition(saved.x, saved.y, false)
      }
    }
    catch {}

    win.addEventListener('pointermove', onMove, { capture: true, passive: true })
    win.addEventListener('mousemove', onMove, { capture: true, passive: true })
    win.addEventListener('pointerdown', onPress, { capture: true, passive: true })
    win.addEventListener('mousedown', onPress, { capture: true, passive: true })
  }, config)
}

export function createDemoDriver(page, options = {}) {
  const storageKey = options.storageKey ?? '__supermesh_demo_cursor__'
  const timeoutMs = options.timeoutMs ?? 15000
  let current = options.start
    ? { x: options.start.x, y: options.start.y }
    : { x: 260, y: 200 }
  let initialized = false

  const isInsideViewport = (rect, viewport) => {
    if (!rect)
      return false
    const cx = rect.x + rect.width / 2
    const cy = rect.y + rect.height / 2
    return cx >= 12 && cx <= viewport.width - 12 && cy >= 12 && cy <= viewport.height - 12
  }

  const waitForStableBox = async (locator, maxWaitMs = 500) => {
    const deadline = Date.now() + maxWaitMs
    let prev = await locator.boundingBox()
    while (Date.now() < deadline) {
      await wait(60)
      const next = await locator.boundingBox()
      if (prev && next && Math.abs(prev.x - next.x) < 1 && Math.abs(prev.y - next.y) < 1)
        return next
      prev = next
    }
    return prev
  }

  const ensureInitialized = async () => {
    if (initialized)
      return
    if (!options.start) {
      try {
        const saved = await page.evaluate((key) => {
          const raw = globalThis.sessionStorage.getItem(key)
          return raw ? JSON.parse(raw) : null
        }, storageKey)
        if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.y))
          current = { x: saved.x, y: saved.y }
      }
      catch {}
    }
    await page.mouse.move(current.x, current.y)
    initialized = true
  }

  const resolveTarget = async (target) => {
    if (target && typeof target === 'object' && typeof target.x === 'number' && typeof target.y === 'number')
      return { x: target.x, y: target.y }

    const locator = typeof target === 'string' ? page.locator(target) : target
    await locator.waitFor({ state: 'visible', timeout: timeoutMs })

    const viewport = page.viewportSize() ?? { width: 1280, height: 720 }
    let box = await locator.boundingBox()
    if (!isInsideViewport(box, viewport)) {
      await locator.evaluate((el) => {
        el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' })
      })
      box = await waitForStableBox(locator)
      if (!isInsideViewport(box, viewport)) {
        await locator.scrollIntoViewIfNeeded()
        await wait(120)
        box = await locator.boundingBox()
      }
    }

    if (!box)
      throw new Error('Target element has no visible bounding box')

    const left = Math.max(0, box.x)
    const top = Math.max(0, box.y)
    const right = Math.min(viewport.width, box.x + box.width)
    const bottom = Math.min(viewport.height, box.y + box.height)
    if (right > left && bottom > top)
      return { x: (left + right) / 2, y: (top + bottom) / 2 }

    return {
      x: box.x + box.width / 2,
      y: box.y + box.height / 2,
    }
  }

  const moveTo = async (target, moveOptions = {}) => {
    const dest = await resolveTarget(target)
    await ensureInitialized()

    const dx = dest.x - current.x
    const dy = dest.y - current.y
    const distance = Math.hypot(dx, dy)
    if (distance < 1) {
      await page.mouse.move(dest.x, dest.y)
      current = { x: dest.x, y: dest.y }
      return { ...current }
    }

    const duration = moveOptions.durationMs ?? Math.round(Math.min(420, Math.max(200, distance * 0.45)))
    const steps = Math.max(1, Math.round(duration / 16))
    const startX = current.x
    const startY = current.y
    const startTime = globalThis.performance.now()

    for (let i = 1; i <= steps; i++) {
      const eased = easeInOutCubic(i / steps)
      const nx = startX + dx * eased
      const ny = startY + dy * eased
      await page.mouse.move(nx, ny)
      const remaining = startTime + (duration * i) / steps - globalThis.performance.now()
      if (remaining > 1)
        await wait(remaining)
    }

    current = { x: dest.x, y: dest.y }
    return { ...current }
  }

  const click = async (target, clickOptions = {}) => {
    const pauseMs = clickOptions.pauseMs ?? 260
    await moveTo(target, { durationMs: clickOptions.durationMs })
    await wait(55)
    await page.mouse.down()
    await wait(85)
    await page.mouse.up()
    if (pauseMs > 0)
      await wait(pauseMs)
  }

  const hover = async (target, hoverOptions = {}) => {
    const pauseMs = hoverOptions.pauseMs ?? 300
    await moveTo(target, { durationMs: hoverOptions.durationMs })
    if (pauseMs > 0)
      await wait(pauseMs)
  }

  const fill = async (target, text, fillOptions = {}) => {
    const clear = fillOptions.clear ?? true
    const charDelayMs = fillOptions.charDelayMs ?? 38
    const pauseMs = fillOptions.pauseMs ?? 220
    await click(target, { pauseMs: 120, durationMs: fillOptions.durationMs })
    if (clear) {
      await page.keyboard.press('ControlOrMeta+A')
      await page.keyboard.press('Backspace')
    }
    if (text)
      await page.keyboard.type(String(text), { delay: charDelayMs })
    if (pauseMs > 0)
      await wait(pauseMs)
  }

  const scroll = async (deltaY, scrollOptions = {}) => {
    const steps = Math.max(1, Math.round(scrollOptions.steps ?? 12))
    const pauseMs = scrollOptions.pauseMs ?? 240
    await ensureInitialized()
    let prev = 0
    for (let i = 1; i <= steps; i++) {
      const next = deltaY * easeInOutCubic(i / steps)
      await page.mouse.wheel(0, next - prev)
      prev = next
      await wait(16)
    }
    if (pauseMs > 0)
      await wait(pauseMs)
  }

  const hold = async (ms = 900) => {
    if (ms > 0)
      await wait(ms)
  }

  return {
    moveTo,
    click,
    hover,
    fill,
    scroll,
    hold,
  }
}
