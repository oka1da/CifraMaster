(function installTouchScrollInertia() {
  const STOP_DURATION_MS = 2500;
  const GESTURE_THRESHOLD_PX = 7;
  const MIN_FLING_VELOCITY = 45;
  const MAX_FLING_VELOCITY = 2200;
  const VERTICAL_TOUCH_ACTION = 'pan-x pinch-zoom';
  const HORIZONTAL_TOUCH_ACTION = 'pan-y pinch-zoom';
  const BOTH_AXES_TOUCH_ACTION = 'pinch-zoom';
  const SCROLLABLE_OVERFLOW = new Set(['auto', 'scroll', 'overlay']);
  const previousTouchActions = new WeakMap();
  const managedScrollers = new WeakSet();
  let gesture = null;
  let flingFrameId = 0;

  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  function isExcluded(element) {
    return !!(element && element.closest && element.closest('#reader-view, #side-drawer'));
  }

  function isScrollableElement(element) {
    if (!(element instanceof HTMLElement) || isExcluded(element)) return false;
    const style = getComputedStyle(element);
    return element.matches('#home-content.is-home-pager-host')
      || SCROLLABLE_OVERFLOW.has(style.overflowY)
      || SCROLLABLE_OVERFLOW.has(style.overflowX);
  }

  function restoreTouchAction(element) {
    const previous = previousTouchActions.get(element);
    if (!previous) return;
    if (previous.value) element.style.setProperty('touch-action', previous.value, previous.priority);
    else element.style.removeProperty('touch-action');
    previousTouchActions.delete(element);
    managedScrollers.delete(element);
  }

  function updateScroller(element) {
    if (!(element instanceof HTMLElement)) return;
    if (!isScrollableElement(element)) {
      restoreTouchAction(element);
      return;
    }
    if (!previousTouchActions.has(element)) {
      previousTouchActions.set(element, {
        value: element.style.getPropertyValue('touch-action'),
        priority: element.style.getPropertyPriority('touch-action')
      });
    }
    const style = getComputedStyle(element);
    const canScrollVertically = SCROLLABLE_OVERFLOW.has(style.overflowY);
    const canScrollHorizontally = SCROLLABLE_OVERFLOW.has(style.overflowX);
    const touchAction = element.matches('#home-content.is-home-pager-host')
      || (canScrollVertically && canScrollHorizontally)
      ? BOTH_AXES_TOUCH_ACTION
      : (canScrollVertically ? VERTICAL_TOUCH_ACTION : HORIZONTAL_TOUCH_ACTION);
    element.style.setProperty('touch-action', touchAction, 'important');
    managedScrollers.add(element);
  }

  function scanSubtree(root) {
    if (!(root instanceof HTMLElement)) return;
    updateScroller(root);
    root.querySelectorAll('*').forEach(updateScroller);
  }

  function isScrollable(element, axis) {
    if (!managedScrollers.has(element)) return false;
    const style = getComputedStyle(element);
    return axis === 'y'
      ? SCROLLABLE_OVERFLOW.has(style.overflowY) && element.scrollHeight > element.clientHeight + 1
      : SCROLLABLE_OVERFLOW.has(style.overflowX) && element.scrollWidth > element.clientWidth + 1;
  }

  function canScrollInDirection(element, delta, axis) {
    if (!isScrollable(element, axis)) return false;
    const position = axis === 'y' ? element.scrollTop : element.scrollLeft;
    const extent = axis === 'y' ? element.scrollHeight - element.clientHeight : element.scrollWidth - element.clientWidth;
    return delta > 0 ? position < extent : position > 0;
  }

  function getScrollChain(target, axis) {
    const chain = [];
    const start = target instanceof HTMLElement ? target : (target instanceof Element ? target.parentElement : null);
    for (let element = start; element; element = element.parentElement) {
      if (isExcluded(element)) return [];
      if (isScrollable(element, axis)) chain.push(element);
    }
    return chain;
  }

  function applyScrollDelta(chain, delta, axis) {
    let remaining = delta;
    let consumed = 0;
    for (const element of chain) {
      if (Math.abs(remaining) < 0.01) break;
      const position = axis === 'y' ? 'scrollTop' : 'scrollLeft';
      const maxScroll = axis === 'y'
        ? Math.max(0, element.scrollHeight - element.clientHeight)
        : Math.max(0, element.scrollWidth - element.clientWidth);
      const previousPosition = element[position];
      element[position] = Math.max(0, Math.min(maxScroll, previousPosition + remaining));
      const moved = element[position] - previousPosition;
      consumed += moved;
      remaining -= moved;
    }
    return consumed;
  }

  function cancelFling() {
    if (flingFrameId) cancelAnimationFrame(flingFrameId);
    flingFrameId = 0;
  }

  function startFling(chain, velocity, axis) {
    cancelFling();
    if (!chain.length || Math.abs(velocity) < MIN_FLING_VELOCITY) return;

    const startTime = performance.now();
    let lastTime = startTime;
    function tick(now) {
      const progress = Math.max(0, Math.min(1, (now - startTime) / STOP_DURATION_MS));
      const smoothProgress = progress * progress * (3 - 2 * progress);
      const dt = Math.min(50, Math.max(0, now - lastTime)) / 1000;
      lastTime = now;
      const consumed = applyScrollDelta(chain, velocity * (1 - smoothProgress) * dt, axis);

      if (progress >= 1 || (Math.abs(consumed) < 0.01 && !chain.some(element => canScrollInDirection(element, velocity, axis)))) {
        flingFrameId = 0;
        return;
      }
      flingFrameId = requestAnimationFrame(tick);
    }
    flingFrameId = requestAnimationFrame(tick);
  }

  function onTouchStart(event) {
    if (event.touches.length !== 1) {
      gesture = null;
      cancelFling();
      return;
    }
    cancelFling();
    const touch = event.touches[0];
    const verticalChain = getScrollChain(event.target, 'y');
    const horizontalChain = getScrollChain(event.target, 'x');
    gesture = verticalChain.length || horizontalChain.length ? {
      verticalChain,
      horizontalChain,
      startX: touch.clientX,
      startY: touch.clientY,
      lastX: touch.clientX,
      lastY: touch.clientY,
      startedAt: performance.now(),
      axis: null,
      samples: []
    } : null;
  }

  function onTouchMove(event) {
    if (!gesture || event.touches.length !== 1) {
      gesture = null;
      return;
    }
    const touch = event.touches[0];
    const dx = touch.clientX - gesture.startX;
    const dy = touch.clientY - gesture.startY;
    if (!gesture.axis && Math.max(Math.abs(dx), Math.abs(dy)) >= GESTURE_THRESHOLD_PX) {
      gesture.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
      if (gesture.axis === 'x' && !gesture.horizontalChain.length) {
        gesture = null;
        return;
      }
    }
    if (!gesture.axis) return;
    const axis = gesture.axis;
    const chain = axis === 'y' ? gesture.verticalChain : gesture.horizontalChain;
    if (!chain.length) return;

    event.preventDefault();
    if (axis === 'x') event.stopPropagation();
    const currentPosition = axis === 'y' ? touch.clientY : touch.clientX;
    const lastPosition = axis === 'y' ? gesture.lastY : gesture.lastX;
    const delta = lastPosition - currentPosition;
    if (axis === 'y') gesture.lastY = currentPosition;
    else gesture.lastX = currentPosition;
    const moved = applyScrollDelta(chain, delta, axis);
    const now = performance.now();
    if (Math.abs(moved) > 0.01) {
      gesture.samples.push({ time: now, delta: moved });
      gesture.samples = gesture.samples.filter(sample => now - sample.time <= 120);
    }
  }

  function onTouchEnd() {
    if (!gesture || !gesture.axis || !gesture.samples.length) {
      gesture = null;
      return;
    }
    const endTime = performance.now();
    const samples = gesture.samples;
    const totalDelta = samples.reduce((sum, sample) => sum + sample.delta, 0);
    const sampleDuration = Math.max(24, endTime - Math.max(gesture.startedAt, samples[0].time - 24));
    const velocity = Math.max(-MAX_FLING_VELOCITY, Math.min(MAX_FLING_VELOCITY, totalDelta * 1000 / sampleDuration));
    const axis = gesture.axis;
    const chain = axis === 'y' ? gesture.verticalChain : gesture.horizontalChain;
    gesture = null;
    startFling(chain, velocity, axis);
  }

  scanSubtree(document.body);
  const observer = new MutationObserver(records => {
    const roots = new Set();
    for (const record of records) {
      if (record.type === 'childList') {
        record.addedNodes.forEach(node => {
          if (node instanceof HTMLElement) roots.add(node);
        });
      } else if (record.target instanceof HTMLElement) {
        roots.add(record.target);
      }
    }
    roots.forEach(scanSubtree);
  });
  observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });

  document.addEventListener('touchstart', onTouchStart, { capture: true, passive: true });
  document.addEventListener('touchmove', onTouchMove, { capture: true, passive: false });
  document.addEventListener('touchend', onTouchEnd, { capture: true, passive: true });
  document.addEventListener('touchcancel', () => {
    gesture = null;
    cancelFling();
  }, { capture: true, passive: true });
})();
