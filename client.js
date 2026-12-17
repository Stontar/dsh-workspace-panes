/**
 * Client half of the dsh-workspace-panes bundle.
 *
 * The shipped workspace browser renders every Workspace as one section in a
 * single scrolling list and hides all but the first five sessions behind a
 * "Show more" button per group. This module keeps the shipped browser, but
 * gives every expanded Workspace its own bounded, scrollable pane: the group
 * header stays pinned, all of its sessions are rendered inside the pane, and a
 * thin divider at the boundary between two expanded neighbouring panes can be
 * dragged to move that boundary. Dragged heights are remembered in
 * localStorage per Workspace key.
 *
 * The enhancement keys off the stable DOM markers the workspace browser
 * documents for tests and integrations (`data-sidebar-list-area`,
 * `role="tree"`, `data-row-key`), gates every override on a marker it sets only
 * after claiming the list, and leaves the shipped behaviour in place when those
 * markers are absent.
 */
window.__ModuleLoader__.load({
  id: 'dsh-workspace-panes',
  factory() {
    /** The sidebar browser's always-mounted list seat. */
    const LIST_AREA = '[data-sidebar-list-area]'
    /** The shipped per-group control that hides rows; aria-expanded is false while it still does. */
    const OVERFLOW = 'button[data-row-key^="overflow:"]'
    /** Session rows in the grouped tree. */
    const SESSION_ROW = '[data-row-key^="session:"]'
    /** Marker put on the list seat once it is claimed; all CSS keys off it. */
    const FULL = 'data-dsh-panes-full'
    /** Markers put on a claimed group section, its pinned header wrapper, and its divider. */
    const SECTION = 'data-dshpane-section'
    const HEADER = 'data-dshpane-header'
    const HANDLE = 'data-dshpane-handle'
    /** Present on a pane the user gave an explicit height; absent means the default 5-row cap. */
    const SIZED = 'data-dshpane-sized'
    /** Present on a folded (collapsed) Workspace section. */
    const FOLDED = 'data-dshpane-folded'
    /** Present on a divider while it is being dragged. */
    const ACTIVE = 'data-dshpane-active'
    /** Browser-local persistence of user-resized pane heights, keyed by Workspace key. */
    const STORAGE_KEY = 'dsh-workspace-panes.heights.v1'
    /** Non-blank Session rows shown per pane before the user drags it taller. */
    const DEFAULT_ROWS = 5
    /** Fallback geometry when no rendered row is available to measure. */
    const FALLBACK_HEADER = 32
    const FALLBACK_ROW = 32
    const FALLBACK_GAP = 2
    /** Height of the divider strip in CSS pixels. */
    const HANDLE_HEIGHT = 10
    /** Pixels one ArrowUp / ArrowDown press moves a divider. */
    const KEY_STEP = 16

    const STYLE = `
[data-sidebar-list-area][${FULL}] {
  --dshpane-default-max: 208px;
  --dshpane-handle-size: ${HANDLE_HEIGHT}px;
}
[data-sidebar-list-area][${FULL}] [${SECTION}] {
  position: relative;
  max-height: var(--dshpane-default-max);
  overflow-y: auto;
  overflow-x: hidden;
  scrollbar-gutter: stable;
}
[data-sidebar-list-area][${FULL}] [${SECTION}][${SIZED}] {
  max-height: none;
  height: var(--dshpane-h);
}
[data-sidebar-list-area][${FULL}] [${SECTION}][${FOLDED}] {
  max-height: none;
  height: auto;
  overflow: visible;
}
[data-sidebar-list-area][${FULL}] [${SECTION}] > [${HEADER}] {
  position: sticky;
  top: 0;
  z-index: 2;
  background-color: var(--dsw-specific-sidebar-fill, transparent);
}
[data-sidebar-list-area][${FULL}] [${SECTION}] > [${HANDLE}] {
  position: sticky;
  bottom: 0;
  z-index: 3;
  display: flex;
  align-items: center;
  justify-content: center;
  flex: none;
  height: var(--dshpane-handle-size, ${HANDLE_HEIGHT}px);
  margin-top: 0;
  cursor: ns-resize;
  touch-action: none;
  user-select: none;
  background-color: var(--dsw-specific-sidebar-fill, transparent);
}
[data-sidebar-list-area][${FULL}] [${SECTION}] > [${HANDLE}]::after {
  content: '';
  display: block;
  width: 44px;
  height: 3px;
  border-radius: 999px;
  background-color: var(--dsw-alias-label-tertiary, var(--dsw-alias-border-l2, currentColor));
  opacity: 0.9;
  transition: opacity 120ms ease, height 120ms ease;
}
[data-sidebar-list-area][${FULL}] [${SECTION}] > [${HANDLE}]:hover::after {
  height: 4px;
  opacity: 1;
  background-color: var(--dsw-alias-brand-primary, currentColor);
}
[data-sidebar-list-area][${FULL}] [${SECTION}] > [${HANDLE}][${ACTIVE}]::after {
  height: 4px;
  opacity: 1;
  background-color: var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary, currentColor));
}
[data-sidebar-list-area][${FULL}] [${SECTION}] > [${HANDLE}]:focus-visible {
  outline: 2px solid var(--dsw-focus-ring-color, var(--dsw-alias-brand-primary));
  outline-offset: -2px;
  border-radius: 4px;
}
[data-sidebar-list-area][${FULL}] [${SECTION}][${FOLDED}] > [${HANDLE}] {
  display: none;
}
[data-sidebar-list-area][${FULL}] button[data-row-key^="overflow:"] {
  display: none !important;
}
`

    /** Read a boolean persisted per Workspace key; invalid values are ignored. */
    function loadHeights() {
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY)
        if (raw === null || raw === '') return {}
        const parsed = JSON.parse(raw)
        if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
        const result = {}
        for (const [key, value] of Object.entries(parsed)) {
          if (typeof value === 'number' && Number.isFinite(value) && value > 0) result[key] = Math.round(value)
        }
        return result
      } catch {
        return {}
      }
    }

    /** Current UI language; the divider's own tooltip is the only visible copy. */
    function isChinese() {
      const lang = (document.documentElement.lang || navigator.language || '').toLowerCase()
      return lang.startsWith('zh')
    }

    /** Tooltip copy for one divider. */
    function dividerLabels() {
      return isChinese()
        ? {
          handle: '拖动调整上下分栏的高度，双击恢复默认',
          handleAria: '分隔条：上下拖动调整两侧工作区的会话窗口高度，方向键微调，Enter 或双击恢复默认',
        }
        : {
          handle: 'Drag to resize the panes above and below; double-click to reset',
          handleAria: 'Separator: drag up or down to resize the neighbouring workspace panes; arrow keys nudge, Enter or double-click resets',
        }
    }

    /** Clamp a finite number into a range. */
    function clamp(value, min, max) {
      return Math.min(max, Math.max(min, value))
    }

    /**
     * The Workspace header row inside a group section: either a direct child
     * (the ungrouped bucket) or the first child of the hover-card wrapper.
     */
    function workspaceRow(section) {
      for (const child of section.children) {
        if (child.matches('[data-row-key^="workspace:"]')) return child
        const first = child.firstElementChild
        if (first !== null && first.matches('[data-row-key^="workspace:"]')) return first
      }
      return null
    }

    /** The element that must stay pinned while the section scrolls (wrapper when one exists). */
    function headerElement(section) {
      for (const child of section.children) {
        if (child.matches('[data-row-key^="workspace:"]')) return child
        const first = child.firstElementChild
        if (first !== null && first.matches('[data-row-key^="workspace:"]')) return child
      }
      return null
    }

    /** The stored key of a group section, taken from its header row's data-row-key. */
    function workspaceKey(section) {
      const row = workspaceRow(section)
      if (row === null) return null
      const raw = row.getAttribute('data-row-key') || ''
      return raw.startsWith('workspace:') ? raw.slice('workspace:'.length) : null
    }

    /** Every group section in the grouped tree, including nested Workspaces. */
    function groupSections(area) {
      const result = []
      for (const el of area.querySelectorAll('[role="tree"] > div, [role="group"] > div')) {
        if (workspaceRow(el) !== null) result.push(el)
      }
      return result
    }

    /** Whether a section's Workspace is folded (its header aria-expanded is false). */
    function isFolded(section) {
      const row = workspaceRow(section)
      if (row === null) return true
      return row.getAttribute('aria-expanded') === 'false'
    }

    /** A neutral geometry snapshot with the same shape as a measured one. */
    function geometryFor(header, row, gap) {
      return {
        header,
        row,
        gap,
        defaultMax: header + DEFAULT_ROWS * row + (DEFAULT_ROWS - 1) * gap + HANDLE_HEIGHT,
        minWithRow: header + row + gap + HANDLE_HEIGHT,
        minNoRow: header + HANDLE_HEIGHT,
      }
    }

    return {
      /**
       * Claim the session list, turn each Workspace into a scrollable pane and
       * add draggable dividers between neighbouring panes.
       * @param ctx - Client root context; effect owns every resource.
       */
      apply(ctx) {
        let area = null
        let observer = null
        let guard = null
        let style = null
        let frame = 0
        let claimed = false
        let revealBroken = false
        let lastHidden = -1
        let lastRows = -1
        let stalled = 0
        /** User-chosen pane heights by Workspace key; persisted on drag end. */
        let heights = loadHeights()
        /** Current measured row/header geometry. */
        let geometry = geometryFor(FALLBACK_HEADER, FALLBACK_ROW, FALLBACK_GAP)
        /** Active divider drag, or null. */
        let dragState = null
        /** Last divider pressed, for recognising a double-click even when pointer capture suppresses dblclick. */
        let lastDown = { handle: null, time: 0 }

        const labels = dividerLabels()

        /** Write the persisted height map, ignoring private-mode storage errors. */
        const saveHeights = () => {
          try {
            window.localStorage.setItem(STORAGE_KEY, JSON.stringify(heights))
          } catch {
            // Storage is a convenience; the panes still work for this page view.
          }
        }

        /** Smallest sensible height for one section at the current geometry. */
        const minHeightFor = (section) => {
          const wrapper = headerElement(section) ?? workspaceRow(section)
          const headerHeight = wrapper === null
            ? geometry.header
            : (wrapper.getBoundingClientRect().height || geometry.header)
          const hasRow = section.querySelector(SESSION_ROW) !== null
          const hasHandle = section.querySelector(`:scope > [${HANDLE}]`) !== null
          return headerHeight + (hasHandle ? HANDLE_HEIGHT : 0) + (hasRow ? geometry.row + geometry.gap : 0)
        }

        /** Measure the shipped row geometry, or fall back to the known constants. */
        const measureGeometry = () => {
          if (area === null || !area.isConnected) return geometryFor(FALLBACK_HEADER, FALLBACK_ROW, FALLBACK_GAP)
          const sections = groupSections(area)
          const sample = sections.find(section => section.querySelector(SESSION_ROW) !== null)
          if (sample === undefined) return geometryFor(FALLBACK_HEADER, FALLBACK_ROW, FALLBACK_GAP)
          const wrapper = headerElement(sample) ?? workspaceRow(sample)
          const header = wrapper === null
            ? FALLBACK_HEADER
            : (wrapper.getBoundingClientRect().height || FALLBACK_HEADER)
          const rows = [...sample.querySelectorAll(SESSION_ROW)]
          const first = rows[0].getBoundingClientRect()
          const row = first.height || FALLBACK_ROW
          let gap = FALLBACK_GAP
          if (rows.length > 1) {
            const second = rows[1].getBoundingClientRect()
            const measured = second.top - first.top - row
            if (Number.isFinite(measured) && measured >= 0 && measured < 60) gap = measured
          } else {
            const parsed = Number.parseFloat(getComputedStyle(sample).rowGap)
            if (Number.isFinite(parsed)) gap = parsed
          }
          return geometryFor(header, row, gap)
        }

        /** Recompute the default pane cap so it always shows exactly five Session rows. */
        const applyGeometryStyles = () => {
          if (area === null) return
          geometry = measureGeometry()
          const value = `${geometry.defaultMax}px`
          if (area.style.getPropertyValue('--dshpane-default-max') !== value) {
            area.style.setProperty('--dshpane-default-max', value)
          }
        }

        /**
         * Re-attach the section, header and divider markers and make sure each
         * section ends with exactly one divider. Idempotent; runs every frame.
         */
        const ensureStructure = () => {
          const sections = groupSections(area)
          const seen = new Set(sections)
          for (const el of area.querySelectorAll(`[${SECTION}], [${HANDLE}]`)) {
            if (!seen.has(el) && !el.matches(`[${HANDLE}]`)) el.removeAttribute(SECTION)
          }
          for (const section of sections) {
            section.setAttribute(SECTION, '')
            const header = headerElement(section)
            if (header !== null && !header.hasAttribute(HEADER)) header.setAttribute(HEADER, '')
          }
          for (const section of sections) {
            const existing = []
            for (const child of section.children) {
              if (child.hasAttribute(HANDLE)) existing.push(child)
            }
            // Only a boundary between two expanded panes is resizable: the
            // divider belongs to the upper pane and exists while the lower
            // one is expanded below it.
            if (isFolded(section) || nextPane(section) === null || section.querySelector(SESSION_ROW) === null) {
              for (const handle of existing) handle.remove()
              continue
            }
            let handle = existing[0] ?? null
            for (const extra of existing.slice(1)) extra.remove()
            if (handle === null) {
              handle = document.createElement('div')
              handle.setAttribute(HANDLE, '')
              handle.setAttribute('role', 'separator')
              handle.setAttribute('aria-orientation', 'horizontal')
              handle.setAttribute('tabindex', '0')
              handle.setAttribute('title', labels.handle)
              handle.setAttribute('aria-label', labels.handleAria)
            }
            if (section.lastElementChild !== handle) section.append(handle)
          }
          return sections
        }

        /** Keep the separator's accessible value and keyboard hint in step with its rendered height. */
        const updateHandleAria = (section, handle) => {
          const rows = section.querySelectorAll(SESSION_ROW).length
          const wrapper = headerElement(section) ?? workspaceRow(section)
          const headerHeight = wrapper === null
            ? geometry.header
            : (wrapper.getBoundingClientRect().height || geometry.header)
          const clientHeight = section.clientHeight || section.getBoundingClientRect().height
          const usable = clientHeight - headerHeight - HANDLE_HEIGHT + geometry.gap
          let visible = usable > 0 ? Math.floor(usable / (geometry.row + geometry.gap)) : 1
          visible = clamp(visible, 1, Math.max(1, rows))
          const max = Math.max(1, rows)
          const valuetext = isChinese()
            ? `当前可见约 ${visible} 行，共 ${max} 个会话`
            : `${visible} of ${max} sessions visible`
          const attributes = {
            'aria-valuenow': String(visible),
            'aria-valuemin': '1',
            'aria-valuemax': String(max),
            'aria-valuetext': valuetext,
            'aria-label': labels.handleAria,
            title: labels.handle,
          }
          for (const [name, value] of Object.entries(attributes)) {
            if (handle.getAttribute(name) !== value) handle.setAttribute(name, value)
          }
        }

        /** Apply the saved explicit height to each expanded section. */
        const applyHeights = () => {
          const sections = ensureStructure()
          for (const section of sections) {
            const key = workspaceKey(section)
            if (key === null) continue
            const handle = section.querySelector(`:scope > [${HANDLE}]`)
            if (isFolded(section)) {
              if (!section.hasAttribute(FOLDED)) section.setAttribute(FOLDED, '')
              if (section.hasAttribute(SIZED)) section.removeAttribute(SIZED)
              if (section.style.getPropertyValue('--dshpane-h') !== '') section.style.removeProperty('--dshpane-h')
              continue
            }
            if (section.hasAttribute(FOLDED)) section.removeAttribute(FOLDED)
            // A saved height only applies while this pane still sits on a
            // resizable boundary (as the upper or lower side). Folding the
            // neighbour temporarily returns the surviving pane to its default
            // cap; unfolding restores the remembered height.
            const onBoundary = nextPane(section) !== null || previousPane(section) !== null
            const saved = heights[key]
            if (onBoundary && typeof saved === 'number' && Number.isFinite(saved)) {
              const min = minHeightFor(section)
              const clamped = Math.max(min, Math.round(saved))
              if (clamped !== saved) heights[key] = clamped
              const value = `${clamped}px`
              if (section.style.getPropertyValue('--dshpane-h') !== value) {
                section.style.setProperty('--dshpane-h', value)
              }
              if (!section.hasAttribute(SIZED)) section.setAttribute(SIZED, '')
            } else {
              if (section.hasAttribute(SIZED)) section.removeAttribute(SIZED)
              if (section.style.getPropertyValue('--dshpane-h') !== '') section.style.removeProperty('--dshpane-h')
            }
            if (handle !== null) updateHandleAria(section, handle)
          }
        }

        /** The "Show more" controls inside the claimed area that still hide rows. */
        const collapsedOverflow = () => {
          const found = []
          for (const button of area.querySelectorAll(OVERFLOW)) {
            if (button.getAttribute('aria-expanded') === 'false') found.push(button)
          }
          return found
        }

        /** Give the list back to the shipped browser: drop the claim and markers. */
        const release = () => {
          if (area !== null) area.removeAttribute(FULL)
          claimed = false
          lastHidden = -1
          lastRows = -1
          stalled = 0
        }

        /** Remove every DOM addition and marker from the current area. */
        const clearEnhancements = () => {
          if (area === null) return
          for (const handle of area.querySelectorAll(`[${HANDLE}]`)) handle.remove()
          for (const el of area.querySelectorAll(`[${SECTION}]`)) {
            el.removeAttribute(SECTION)
            el.removeAttribute(SIZED)
            el.removeAttribute(FOLDED)
            el.style.removeProperty('--dshpane-h')
          }
          for (const el of area.querySelectorAll(`[${HEADER}]`)) el.removeAttribute(HEADER)
        }

        /** Collapse every pane's watermark back to the shipped short list. */
        const restoreWatermarks = () => {
          if (area === null || !area.isConnected) return
          for (const button of area.querySelectorAll(OVERFLOW)) {
            if (button.getAttribute('aria-expanded') === 'true') button.click()
          }
        }

        const schedule = () => {
          if (frame === 0) frame = requestAnimationFrame(pump)
        }

        // One batch per frame: each click reads the row count of the render its
        // button was mounted with, so the next batch needs that render to land
        // first. The pass ends once no group hides rows.
        const pump = () => {
          frame = 0
          if (revealBroken) return
          if (area === null || !area.isConnected) {
            if (!discover()) return
          }
          if (!claimed) {
            claimed = true
            area.setAttribute(FULL, '')
          }
          applyGeometryStyles()
          applyHeights()
          const hidden = collapsedOverflow()
          if (hidden.length === 0) {
            lastHidden = 0
            lastRows = -1
            stalled = 0
            return
          }
          const rows = area.querySelectorAll(SESSION_ROW).length
          if (hidden.length === lastHidden && rows === lastRows) {
            if (++stalled > 4) {
              revealBroken = true
              release()
              clearEnhancements()
              return
            }
          } else {
            lastHidden = hidden.length
            lastRows = rows
            stalled = 0
          }
          for (const button of hidden) button.click()
          schedule()
        }

        /** Follow a newly mounted list seat. */
        const watch = (next) => {
          if (next === area) return
          if (observer !== null) observer.disconnect()
          area = next
          revealBroken = false
          claimed = false
          lastHidden = -1
          lastRows = -1
          stalled = 0
          if (next !== null) {
            observer = new MutationObserver(schedule)
            observer.observe(next, { childList: true, subtree: true })
            schedule()
          } else {
            observer = null
          }
        }

        /** The sidebar replaces its list seat between rail, wide and search states. */
        const discover = () => {
          const found = document.querySelector(LIST_AREA)
          if (found === null) return false
          watch(found)
          return true
        }

        /** The next sibling group section, when it is also a pane. */
        const nextPane = (section) => {
          const next = section.nextElementSibling
          if (next === null || !next.hasAttribute(SECTION)) return null
          if (workspaceRow(next) === null || isFolded(next)) return null
          return next
        }

        /** The previous sibling group section, when it is an expanded pane whose boundary is this one. */
        const previousPane = (section) => {
          const prev = section.previousElementSibling
          if (prev === null || !prev.hasAttribute(SECTION)) return null
          if (workspaceRow(prev) === null || isFolded(prev)) return null
          return nextPane(prev) === section ? prev : null
        }

        /** Give one pane an explicit height and record it. */
        const setPaneHeight = (section, key, height) => {
          if (key === null) return
          const rounded = Math.max(1, Math.round(height))
          heights[key] = rounded
          const value = `${rounded}px`
          if (section.style.getPropertyValue('--dshpane-h') !== value) {
            section.style.setProperty('--dshpane-h', value)
          }
          if (!section.hasAttribute(SIZED)) section.setAttribute(SIZED, '')
        }

        /** Restore the default 5-row windows for a boundary's upper and lower panes. */
        const resetSectionHeights = (section) => {
          const keyA = workspaceKey(section)
          if (keyA !== null) delete heights[keyA]
          const next = section.nextElementSibling
          if (next !== null && next.hasAttribute(SECTION)) {
            const keyB = workspaceKey(next)
            if (keyB !== null) delete heights[keyB]
          }
          saveHeights()
          applyHeights()
          schedule()
        }

        // ------------------------------------------------------------------
        // Dragging the divider between two neighbouring panes. The total of
        // the pair stays constant, so one pane grows exactly as the other
        // shrinks and the pane below the pair does not jump.
        // ------------------------------------------------------------------

        const onDragMove = (event) => {
          if (dragState === null) return
          const dy = event.clientY - dragState.startY
          if (!dragState.moved && Math.abs(dy) < 2) return
          dragState.moved = true
          const minA = Math.max(1, minHeightFor(dragState.section))
          if (dragState.next !== null) {
            const minB = Math.max(1, minHeightFor(dragState.next))
            const total = dragState.heightA + dragState.heightB
            if (total >= minA + minB) {
              const newA = clamp(dragState.heightA + dy, minA, total - minB)
              const newB = total - newA
              setPaneHeight(dragState.section, dragState.keyA, newA)
              setPaneHeight(dragState.next, dragState.keyB, newB)
            } else {
              setPaneHeight(dragState.section, dragState.keyA, Math.max(minA, dragState.heightA + dy))
            }
          } else {
            const upper = Math.max(minA, window.innerHeight * 0.92, dragState.heightA)
            setPaneHeight(dragState.section, dragState.keyA, clamp(dragState.heightA + dy, minA, upper))
          }
          event.preventDefault()
        }

        const endDragListeners = () => {
          window.removeEventListener('pointermove', onDragMove, true)
          window.removeEventListener('pointerup', onDragEnd, true)
          window.removeEventListener('pointercancel', onDragEnd, true)
        }

        const onDragEnd = (event) => {
          if (dragState === null) return
          const state = dragState
          dragState = null
          endDragListeners()
          const handle = state.section.querySelector(`:scope > [${HANDLE}]`)
          if (handle !== null) handle.removeAttribute(ACTIVE)
          document.body.style.cursor = state.previousCursor
          document.body.style.userSelect = state.previousUserSelect
          if (state.moved) saveHeights()
          if (event !== undefined && event.cancelable) event.preventDefault()
          schedule()
        }

        const startDrag = (event) => {
          if (!(event.target instanceof Element)) return
          if (event.button !== undefined && event.button !== 0) return
          const handle = event.target.closest(`[${HANDLE}]`)
          if (handle === null || !handle.closest(LIST_AREA)) return
          const section = handle.closest(`[${SECTION}]`)
          if (section === null || isFolded(section)) return
          if (dragState !== null) return
          const now = Date.now()
          if (lastDown.handle === handle && now - lastDown.time < 350) {
            lastDown = { handle: null, time: 0 }
            event.preventDefault()
            event.stopPropagation()
            resetSectionHeights(section)
            return
          }
          lastDown = { handle, time: now }
          if (section.querySelector(SESSION_ROW) === null) return
          if (area !== null) applyGeometryStyles()
          let next = nextPane(section)
          const rectA = section.getBoundingClientRect()
          const rectB = next === null ? null : next.getBoundingClientRect()
          const keyA = workspaceKey(section)
          const keyB = next === null ? null : workspaceKey(next)
          if (keyA === null) return
          dragState = {
            pointerId: event.pointerId,
            section,
            next,
            keyA,
            keyB,
            startY: event.clientY,
            heightA: rectA.height,
            heightB: rectB === null ? 0 : rectB.height,
            moved: false,
            previousCursor: document.body.style.cursor,
            previousUserSelect: document.body.style.userSelect,
          }
          event.preventDefault()
          event.stopPropagation()
          handle.setAttribute(ACTIVE, '')
          if (typeof handle.setPointerCapture === 'function' && event.pointerId !== undefined) {
            try {
              handle.setPointerCapture(event.pointerId)
            } catch {
              // Synthetic events may not have a capturable pointer; window listeners still work.
            }
          }
          document.body.style.cursor = 'ns-resize'
          document.body.style.userSelect = 'none'
          window.addEventListener('pointermove', onDragMove, true)
          window.addEventListener('pointerup', onDragEnd, true)
          window.addEventListener('pointercancel', onDragEnd, true)
        }

        /** Double-clicking a divider resets both panes at that boundary to their default. */
        const resetPane = (event) => {
          if (!(event.target instanceof Element)) return
          const handle = event.target.closest(`[${HANDLE}]`)
          if (handle === null) return
          const section = handle.closest(`[${SECTION}]`)
          if (section === null) return
          const key = workspaceKey(section)
          if (key === null) return
          event.preventDefault()
          event.stopPropagation()
          resetSectionHeights(section)
        }

        /** Arrow keys nudge the boundary; Enter resets the pane. */
        const onKeyDown = (event) => {
          if (!(event.target instanceof Element)) return
          const handle = event.target.closest(`[${HANDLE}]`)
          if (handle === null) return
          if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown' && event.key !== 'Enter') return
          const section = handle.closest(`[${SECTION}]`)
          if (section === null || isFolded(section)) return
          const keyA = workspaceKey(section)
          if (keyA === null) return
          event.preventDefault()
          event.stopPropagation()
          if (event.key === 'Enter') {
            resetSectionHeights(section)
            return
          }
          if (area !== null) applyGeometryStyles()
          const delta = event.key === 'ArrowDown' ? KEY_STEP : -KEY_STEP
          const heightA = section.getBoundingClientRect().height
          const minA = Math.max(1, minHeightFor(section))
          const next = nextPane(section)
          if (next !== null) {
            const heightB = next.getBoundingClientRect().height
            const minB = Math.max(1, minHeightFor(next))
            const total = heightA + heightB
            if (total >= minA + minB) {
              const newA = clamp(heightA + delta, minA, total - minB)
              setPaneHeight(section, keyA, newA)
              setPaneHeight(next, workspaceKey(next), total - newA)
              saveHeights()
              schedule()
              return
            }
          }
          const upper = Math.max(minA, window.innerHeight * 0.92)
          setPaneHeight(section, keyA, clamp(heightA + delta, minA, Math.max(upper, heightA)))
          saveHeights()
          schedule()
        }

        /**
         * Scroll the pane under the pointer. The sidebar's own wheel hand-off
         * treats the whole list seat as its section scroller, so a pane's wheel
         * gesture is claimed here; when the innermost pane has no room left the
         * event is not prevented and the normal outer scrolling continues.
         */
        const onWheel = (event) => {
          if (event.ctrlKey || event.defaultPrevented) return
          if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) return
          if (!(event.target instanceof Element)) return
          let pane = event.target.closest(`[${SECTION}]`)
          while (pane !== null) {
            const factor = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? pane.clientHeight : 1
            const delta = event.deltaY * factor
            if (delta !== 0 && pane.scrollHeight > pane.clientHeight + 1) {
              const room = delta > 0 ? pane.scrollHeight - pane.clientHeight - pane.scrollTop : pane.scrollTop
              if (room > 0.5) {
                event.preventDefault()
                pane.scrollTop += delta > 0 ? Math.min(room, delta) : Math.max(-room, delta)
                return
              }
            }
            pane = pane.parentElement === null ? null : pane.parentElement.closest(`[${SECTION}]`)
          }
        }

        ctx.effect(() => {
          discover()
          guard = new MutationObserver(() => {
            if (area !== null && area.isConnected) return
            discover()
          })
          guard.observe(document.body, { childList: true, subtree: true })
          style = document.createElement('style')
          style.setAttribute('data-dsh-workspace-panes', '')
          style.textContent = STYLE
          document.head.append(style)
          document.addEventListener('wheel', onWheel, { capture: true, passive: false })
          document.addEventListener('pointerdown', startDrag, true)
          document.addEventListener('dblclick', resetPane, true)
          document.addEventListener('keydown', onKeyDown, true)
          window.addEventListener('resize', schedule)
          return () => {
            if (frame !== 0) {
              cancelAnimationFrame(frame)
              frame = 0
            }
            window.removeEventListener('resize', schedule)
            document.removeEventListener('wheel', onWheel, { capture: true })
            document.removeEventListener('pointerdown', startDrag, true)
            document.removeEventListener('dblclick', resetPane, true)
            document.removeEventListener('keydown', onKeyDown, true)
            if (dragState !== null) {
              const state = dragState
              dragState = null
              endDragListeners()
              const handle = state.section.querySelector(`:scope > [${HANDLE}]`)
              if (handle !== null) handle.removeAttribute(ACTIVE)
              document.body.style.cursor = state.previousCursor
              document.body.style.userSelect = state.previousUserSelect
            }
            restoreWatermarks()
            clearEnhancements()
            release()
            if (observer !== null) observer.disconnect()
            if (guard !== null) guard.disconnect()
            if (style !== null) style.remove()
            observer = null
            guard = null
            style = null
            area = null
          }
        }, 'dsh-workspace-panes: scrollable resizable panes')
      },
    }
  },
})
