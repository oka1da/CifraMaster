/* ═══════════════════════════════════════════════════════════
   CifraMaster — Pager Horizontal da Tela Início (Swiper)
   + Indicador Deslizante Contínuo (estilo YouTube)
   Fonte única de verdade: pageFloat contínuo em [0, N-1]
   ═══════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  let swiperInstance = null;
  let currentTabs = [];
  let currentActiveTab = 'Todas';
  const scrollPositions = Object.create(null);
  let homeScrollSuspended = false;
  let isProgrammaticSlide = false;
  let onTabActivatedCb = null;
  let preloadTimer = null;
  let homeTouchActive = false;
  let transitionMs = 0;
  // Keep Home and the song picker responsive to the same gesture.
  const PAGER_SWIPE_SPEED = 260;
  const PAGER_SWIPE_OPTIONS = {
    speed: PAGER_SWIPE_SPEED,
    followFinger: true,
    longSwipes: true,
    longSwipesRatio: 0.25,
    shortSwipes: true,
    shortSwipesMs: 300,
    resistance: true,
    resistanceRatio: 0.45,
    threshold: 4,
    touchAngle: 45,
    simulateTouch: true,
    nested: true
  };

  // Estado da barra de pílulas (métricas em cache + proteção contra briga com gesto manual)
  let pillMetrics = [];
  let pillEls = [];
  let railElRef = null;
  let indicatorElRef = null;
  let userDraggingRail = false;
  let railManualResumeTimer = null;
  let animRafId = null;
  let metricsRetryRafId = null;
  let lastAppliedFloat = -1;
  let railViewWidth = 0;
  let railMaxScroll = 0;
  let lastRailOffset = null;
  let gestureRafId = null;
  let pendingGestureFloat = null;

  // Avoid restarting CSS transitions or invalidating styles with identical values.
  function setStyleProperty(el, name, value) {
    if (el.style.getPropertyValue(name) !== value) el.style.setProperty(name, value);
  }

  function stripIds(html) {
    return String(html || '').replace(/\sid="[^"]*"/g, '').replace(/\sid='[^']*'/g, '');
  }

  function tabsEqual(a, b) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      if (a[i] !== b[i]) return false;
    }
    return true;
  }

  function getHost() {
    return document.getElementById('home-content');
  }

  function getSlideEl(tabKey) {
    const host = getHost();
    if (!host) return null;
    const slides = host.querySelectorAll('.home-pager-slide');
    for (let i = 0; i < slides.length; i++) {
      if (slides[i].dataset.pagerTab === tabKey) return slides[i];
    }
    return null;
  }

  // The fade belongs to the visible scroll viewport, never to the header controls.
  function syncHomeHeaderFade(scroller) {
    const view = document.getElementById('home-view');
    if (!view) return;
    const y = scroller ? Math.max(0, Number(scroller.scrollTop) || 0) : 0;
    const fade = Math.min(1, y / 16).toFixed(2);
    // The group detail has its own sticky subheader. When pinned, move the
    // fade to its bottom edge to keep its back button and title fully readable.
    const detail = y > 0 && scroller ? scroller.querySelector('.home-cat-detail-head') : null;
    const detailPinned = !!(detail && detail.getBoundingClientRect().top <= scroller.getBoundingClientRect().top + 1);
    if (view.style.getPropertyValue('--cm-home-header-fade') !== fade) {
      view.style.setProperty('--cm-home-header-fade', fade);
    }
    view.classList.toggle('has-pinned-home-detail-header', detailPinned);
    if (typeof window._cmSyncPillActionsOnScroll === 'function') window._cmSyncPillActionsOnScroll(scroller);
  }

  ['pointerup', 'pointercancel', 'touchend', 'touchcancel'].forEach((eventName) => {
    document.addEventListener(eventName, () => { homeTouchActive = false; }, { passive: true, capture: true });
  });

  // Also covers the plain Home scroller when the horizontal pager is inactive.
  document.addEventListener('scroll', (ev) => {
    const active = swiperInstance ? getSlideEl(currentActiveTab) : getHost();
    if (active && ev.target === active && !homeScrollSuspended) syncHomeHeaderFade(active);
  }, { capture: true, passive: true });

  function saveScrollForTab(tabKey) {
    const slide = getSlideEl(tabKey);
    if (!homeScrollSuspended && slide && slide.dataset.pagerScrollKey && slide.clientHeight > 0) {
      scrollPositions[slide.dataset.pagerScrollKey] = slide.scrollTop || 0;
    }
  }

  function restoreScrollForTab(tabKey) {
    const slide = getSlideEl(tabKey);
    if (slide && slide.dataset.pagerScrollKey && slide.clientHeight > 0) {
      const saved = Number(scrollPositions[slide.dataset.pagerScrollKey] || 0);
      slide.scrollTop = saved;
      if (tabKey === currentActiveTab) syncHomeHeaderFade(slide);
      if (tabKey === currentActiveTab && window.cmSearchCollapse && typeof window.cmSearchCollapse.syncHomeScroller === 'function') {
        window.cmSearchCollapse.syncHomeScroller(slide);
      }
    }
  }

  function bindRailManualGuard(rail) {
    if (!rail || rail.dataset.cmManualGuardBound) return;
    rail.dataset.cmManualGuardBound = '1';
    const pauseAutoScroll = () => {
      userDraggingRail = true;
      if (railManualResumeTimer) {
        clearTimeout(railManualResumeTimer);
        railManualResumeTimer = null;
      }
    };
    const resumeAutoScroll = () => {
      if (railManualResumeTimer) clearTimeout(railManualResumeTimer);
      railManualResumeTimer = setTimeout(() => {
        userDraggingRail = false;
        lastRailOffset = null;
        railManualResumeTimer = null;
      }, 260);
    };
    rail.addEventListener('touchstart', pauseAutoScroll, { passive: true });
    rail.addEventListener('pointerdown', pauseAutoScroll, { passive: true });
    rail.addEventListener('touchend', resumeAutoScroll, { passive: true });
    rail.addEventListener('touchcancel', resumeAutoScroll, { passive: true });
    rail.addEventListener('pointerup', resumeAutoScroll, { passive: true });
    rail.addEventListener('pointercancel', resumeAutoScroll, { passive: true });
  }

  function refreshTabMetrics(retryCount) {
    const attempt = typeof retryCount === 'number' ? retryCount : 0;
    if (metricsRetryRafId) {
      cancelAnimationFrame(metricsRetryRafId);
      metricsRetryRafId = null;
    }
    railElRef = document.getElementById('home-tabs-primary-row');
    indicatorElRef = document.getElementById('home-tabs-sliding-indicator');
    if (!railElRef) {
      pillEls = [];
      pillMetrics = [];
      return;
    }
    bindRailManualGuard(railElRef);
    railViewWidth = railElRef.clientWidth || 0;
    railMaxScroll = Math.max(0, railElRef.scrollWidth - railViewWidth);
    lastRailOffset = null;
    pillEls = Array.from(railElRef.querySelectorAll('.tab-pill[data-tab]'));
    pillMetrics = pillEls.map((el) => ({
      tab: el.dataset.tab,
      left: el.offsetLeft,
      top: el.offsetTop,
      width: el.offsetWidth,
      height: el.offsetHeight
    }));
    if (pillMetrics.length > 0 && (!pillMetrics[0].width || !pillMetrics[0].height) && attempt < 4) {
      metricsRetryRafId = requestAnimationFrame(() => {
        metricsRetryRafId = null;
        refreshTabMetrics(attempt + 1);
      });
      return;
    }
    lastAppliedFloat = -1;
    if (swiperInstance) {
      applyContinuousPageFloat(readCurrentPageFloat(), true);
    }
  }

  function readCurrentPageFloat() {
    if (!swiperInstance || currentTabs.length < 2) return 0;
    const maxIdx = currentTabs.length - 1;
    let tx = 0;
    const wrapper = swiperInstance.wrapperEl;
    if (wrapper && window.getComputedStyle) {
      const tr = window.getComputedStyle(wrapper).transform;
      if (tr && tr !== 'none') {
        const m = tr.match(/matrix(?:3d)?\(([^)]+)\)/);
        if (m) {
          const parts = m[1].split(',').map(Number);
          tx = tr.startsWith('matrix3d') ? parts[12] : parts[4];
        }
      }
    } else {
      tx = swiperInstance.translate || 0;
    }
    const slideW = swiperInstance.width || (getHost() ? getHost().clientWidth : 1) || 1;
    const isRtl = !!swiperInstance.rtlTranslate;
    const raw = (isRtl ? tx : -tx) / slideW;
    return Math.max(0, Math.min(maxIdx, Number.isFinite(raw) ? raw : swiperInstance.activeIndex));
  }

  function computeTargetScrollForMetric(rail, m) {
    const viewW = rail.clientWidth || 1;
    const maxScroll = Math.max(0, rail.scrollWidth - viewW);
    if (maxScroll <= 0) return 0;
    const centered = m.left + (m.width / 2) - (viewW / 2);
    return Math.max(0, Math.min(maxScroll, centered));
  }

  function applyContinuousPageFloat(pageFloat, force) {
    if (!railElRef || !indicatorElRef || !pillMetrics.length || !pillMetrics[0].width) {
      refreshTabMetrics(0);
      if (!railElRef || !indicatorElRef || !pillMetrics.length || !pillMetrics[0].width) return;
    }
    const maxSlide = Math.max(0, currentTabs.length - 1);
    const clamped = Math.max(0, Math.min(maxSlide, pageFloat));
    if (!force && Math.abs(clamped - lastAppliedFloat) < 0.0005) return;
    lastAppliedFloat = clamped;

    // Slide 0 = Início ('Todas', sem pílula); Slides 1..N-1 = pillMetrics[0..N-2]
    const pillCount = pillMetrics.length;
    const maxPillIdx = pillCount - 1;
    const pillPos = clamped - 1; // < 0 quando está em Início ou entre Início e pílula 0

    // 1. Indicador deslizante único (posição X, largura, alinhamento vertical e opacidade)
    let indLeft = pillMetrics[0].left;
    let indWidth = pillMetrics[0].width;
    const indTop = Number.isFinite(pillMetrics[0].top) ? pillMetrics[0].top : 2;
    const indHeight = pillMetrics[0].height > 0 ? pillMetrics[0].height : 36;
    indicatorElRef.style.top = `${indTop}px`;
    indicatorElRef.style.height = `${indHeight}px`;
    let indVis = 0;
    let dockHomeAlpha = 0;
    if (pillPos <= -1) {
      indVis = 0;
      dockHomeAlpha = 1;
      indicatorElRef.style.opacity = '0';
      indicatorElRef.style.transform = `translate3d(${indLeft}px, 0, 0)`;
      indicatorElRef.style.width = `${indWidth}px`;
    } else if (pillPos < 0) {
      const t = 1 + pillPos; // 0 -> 1 entrando na primeira pílula
      indVis = t;
      dockHomeAlpha = 1 - t;
      indicatorElRef.style.opacity = indVis.toFixed(3);
      indicatorElRef.style.transform = `translate3d(${indLeft}px, 0, 0)`;
      indicatorElRef.style.width = `${indWidth}px`;
    } else {
      indVis = 1;
      dockHomeAlpha = 0;
      const i0 = Math.max(0, Math.min(maxPillIdx, Math.floor(pillPos)));
      const i1 = Math.max(0, Math.min(maxPillIdx, Math.ceil(pillPos)));
      const frac = pillPos - i0;
      const m0 = pillMetrics[i0];
      const m1 = pillMetrics[i1];
      indLeft = m0.left + (m1.left - m0.left) * frac;
      indWidth = m0.width + (m1.width - m0.width) * frac;
      indicatorElRef.style.opacity = '1';
      indicatorElRef.style.transform = `translate3d(${indLeft.toFixed(2)}px, 0, 0)`;
      indicatorElRef.style.width = `${indWidth.toFixed(2)}px`;
    }

    // 1b. Sincroniza o fade da pílula e da cor do botão "Início" na Dock com a primeira pílula do topo
    // Troca instantânea em alpha >= 0.40 para o texto nunca ficar cinza sobre fundo cinza
    const textContrastCurve = (a) => (a >= 0.4 ? 1 : 0);
    const dockHomeBtn = document.getElementById('btn-home-dock-home');
    if (dockHomeBtn) {
      const dockTextAlpha = textContrastCurve(dockHomeAlpha);
      setStyleProperty(dockHomeBtn, '--dock-pill-alpha', dockHomeAlpha.toFixed(3));
      setStyleProperty(dockHomeBtn, '--dock-text-alpha', dockTextAlpha.toFixed(3));
      dockHomeBtn.classList.remove('is-dock-pill-lit', 'is-dock-pill-dim');
    }

    // 2. Cor do texto por partes conforme o indicador deslizante avança sobre cada pílula
    const indRight = indLeft + indWidth;
    const pillTextAlpha = textContrastCurve(indVis);
    for (let i = 0; i < pillEls.length; i++) {
      const dist = Math.abs(pillPos - i);
      const weight = Math.max(0, 1 - dist);
      const el = pillEls[i];
      const m = pillMetrics[i];
      if (el.style.color) el.style.color = '';
      el.classList.toggle('is-indicator-covered', weight > 0.5);
      setStyleProperty(el, '--pill-cover-alpha', pillTextAlpha.toFixed(3));
      if (indVis > 0.001 && m && m.width > 0) {
        const ovStart = Math.max(0, Math.min(m.width, indLeft - m.left));
        const ovEnd = Math.max(0, Math.min(m.width, indRight - m.left));
        if (ovEnd > ovStart) {
          setStyleProperty(el, '--pill-cover-start', `${((ovStart / m.width) * 100).toFixed(2)}%`);
          setStyleProperty(el, '--pill-cover-end', `${((ovEnd / m.width) * 100).toFixed(2)}%`);
        } else {
          setStyleProperty(el, '--pill-cover-start', '0%');
          setStyleProperty(el, '--pill-cover-end', '0%');
        }
      } else {
        setStyleProperty(el, '--pill-cover-start', '0%');
        setStyleProperty(el, '--pill-cover-end', '0%');
      }
    }

    // 3. Rolagem contínua da barra de pílulas (centraliza a pílula ativa interpolada)
    if (!userDraggingRail) {
      const viewW = railViewWidth;
      const maxScroll = railMaxScroll;
      if (maxScroll > 0) {
        const clampedPillPos = Math.max(0, Math.min(maxPillIdx, pillPos));
        const s0 = Math.floor(clampedPillPos);
        const s1 = Math.ceil(clampedPillPos);
        const sFrac = clampedPillPos - s0;
        const p0 = pillMetrics[s0];
        const p1 = pillMetrics[s1];
        const centerCur = p0.left + (p0.width / 2);
        const centerNext = p1.left + (p1.width / 2);
        const center = centerCur + (centerNext - centerCur) * sFrac;
        const targetOffset = Math.max(0, Math.min(maxScroll, center - (viewW / 2)));
        if (lastRailOffset === null || Math.abs(lastRailOffset - targetOffset) >= 0.5 || force) {
          railElRef.scrollLeft = targetOffset;
          lastRailOffset = targetOffset;
        }
      }
    }

    // 4. Sincroniza cabeçalho superior (Início <-> 1ª pílula): barra já aberta entra junto com o slide da pílula
    const hv = document.getElementById('home-view');
    const ytHeader = document.getElementById('home-yt-header');
    const tbProgress = Math.max(0, Math.min(1, clamped));
    if (hv) {
      hv.classList.remove('is-tb-in-slide');
    }
    if (ytHeader) {
      setStyleProperty(ytHeader, '--pill-hdr-p', tbProgress.toFixed(4));
      ytHeader.classList.toggle('is-pill-hdr-swiping', tbProgress > 0.001 && tbProgress < 0.999);
    }
  }

  function cancelGestureFrame() {
    if (gestureRafId !== null) cancelAnimationFrame(gestureRafId);
    gestureRafId = null;
    pendingGestureFloat = null;
  }

  function scheduleGestureFloat(pageFloat) {
    pendingGestureFloat = pageFloat;
    if (gestureRafId !== null) return;
    gestureRafId = requestAnimationFrame(() => {
      gestureRafId = null;
      const value = pendingGestureFloat;
      pendingGestureFloat = null;
      if (value !== null && !transitionMs) applyContinuousPageFloat(value, false);
    });
  }

  function stopAnimRaf() {
    if (animRafId) {
      cancelAnimationFrame(animRafId);
      animRafId = null;
    }
  }

  function startAnimRaf() {
    cancelGestureFrame();
    stopAnimRaf();
    const tick = () => {
      if (!swiperInstance) {
        animRafId = null;
        return;
      }
      applyContinuousPageFloat(readCurrentPageFloat(), false);
      if (swiperInstance.animating) {
        animRafId = requestAnimationFrame(tick);
      } else {
        transitionMs = 0;
        applyContinuousPageFloat(swiperInstance.activeIndex, true);
        animRafId = null;
      }
    };
    animRafId = requestAnimationFrame(tick);
  }

  function syncDockAndAria(tabKey) {
    pillEls.forEach((p) => {
      const act = p.dataset.tab === tabKey;
      p.classList.toggle('active', act);
      p.setAttribute('aria-selected', act ? 'true' : 'false');
    });
    const dockHomeBtn = document.getElementById('btn-home-dock-home');
    if (dockHomeBtn) {
      const hv = document.getElementById('home-view');
      const isSearching = !!(hv && (hv.classList.contains('is-search-mode') || hv.classList.contains('is-repertoire-searching')));
      const tunerView = document.getElementById('tuner-view');
      const isTunerOpen = !!(tunerView && !tunerView.classList.contains('view-hidden'));
      const metroModal = document.getElementById('metronome-modal');
      const isMetroOpen = !!(metroModal && !metroModal.classList.contains('view-hidden'));
      dockHomeBtn.classList.toggle('active', tabKey === 'Todas' && !isTunerOpen && !isMetroOpen && !isSearching);
    }
  }

  function restoreHomeQuickQueueBar() {
    const qqBar = document.getElementById('home-quick-queue-bar');
    const homeView = document.getElementById('home-view');
    const host = getHost();
    if (qqBar && homeView && host && qqBar.parentNode !== homeView) {
      homeView.insertBefore(qqBar, host);
    }
  }

  function mountHomeQuickQueueBar() {
    const qqBar = document.getElementById('home-quick-queue-bar');
    const todasSlide = getSlideEl('Todas');
    if (qqBar && todasSlide) {
      if (qqBar.parentNode !== todasSlide || todasSlide.firstElementChild !== qqBar) {
        todasSlide.prepend(qqBar);
      }
    }
  }

  function destroy() {
    saveScrollForTab(currentActiveTab);
    cancelGestureFrame();
    stopAnimRaf();
    homeTouchActive = false;
    transitionMs = 0;
    if (metricsRetryRafId) {
      cancelAnimationFrame(metricsRetryRafId);
      metricsRetryRafId = null;
    }
    if (preloadTimer) {
      clearTimeout(preloadTimer);
      preloadTimer = null;
    }
    restoreHomeQuickQueueBar();
    if (swiperInstance) {
      try { swiperInstance.destroy(true, true); } catch (_) {}
      swiperInstance = null;
    }
    const host = getHost();
    if (host) {
      host.classList.remove('is-home-pager-host', 'swiper');
    }
    currentTabs = [];
    lastAppliedFloat = -1;
    syncHomeHeaderFade(null);
  }

  function ensurePager(tabs, activeTab, onTabActivated) {
    const host = getHost();
    if (!host || typeof window.Swiper !== 'function') return null;

    onTabActivatedCb = onTabActivated || onTabActivatedCb;
    const targetIdx = Math.max(0, tabs.indexOf(activeTab));
    const needRebuild = !swiperInstance || !tabsEqual(currentTabs, tabs) || !host.querySelector('.home-pager-wrapper');

    if (needRebuild) {
      cancelGestureFrame();
      stopAnimRaf();
      homeTouchActive = false;
      transitionMs = 0;
      if (currentActiveTab) saveScrollForTab(currentActiveTab);
      restoreHomeQuickQueueBar();
      if (swiperInstance) {
        try { swiperInstance.destroy(true, true); } catch (_) {}
        swiperInstance = null;
      }

      currentTabs = tabs.slice();
      currentActiveTab = tabs[targetIdx] || 'Todas';

      host.classList.add('is-home-pager-host', 'swiper');
      host.innerHTML = '';

      const wrapper = document.createElement('div');
      wrapper.className = 'swiper-wrapper home-pager-wrapper';

      currentTabs.forEach((tabKey) => {
        const slide = document.createElement('div');
        slide.className = 'swiper-slide home-pager-slide';
        slide.dataset.pagerTab = tabKey;
        slide.addEventListener('scroll', () => {
          if (homeScrollSuspended || !slide.isConnected || !slide.dataset.pagerScrollKey || !slide.clientHeight) return;
          scrollPositions[slide.dataset.pagerScrollKey] = slide.scrollTop || 0;
          if (tabKey === currentActiveTab && window.cmSearchCollapse && typeof window.cmSearchCollapse.onHomeScroll === 'function') {
            window.cmSearchCollapse.onHomeScroll(slide);
          }
        }, { passive: true });
        wrapper.appendChild(slide);
      });

      host.appendChild(wrapper);

      swiperInstance = new window.Swiper(host, {
        initialSlide: targetIdx,
        ...PAGER_SWIPE_OPTIONS,
        noSwiping: true,
        noSwipingSelector: '.tabs-scroll-wrap, [data-no-tab-swipe], input, textarea, select, .hub-pl-more-menu, .song-card-menu',
        on: {
          touchStart: function () {
            homeTouchActive = true;
          },
          touchEnd: function () {
            homeTouchActive = false;
          },
          setTransition: function (_sw, duration) {
            transitionMs = Number(duration) || 0;
            if (!transitionMs) stopAnimRaf();
          },
          setTranslate: function (_sw, translate) {
            const slideW = this.width || (host ? host.clientWidth : 1) || 1;
            const maxIdx = Math.max(0, currentTabs.length - 1);
            const raw = (this.rtlTranslate ? translate : -translate) / slideW;
            if (!transitionMs) scheduleGestureFloat(Math.max(0, Math.min(maxIdx, raw)));
          },
          transitionStart: function () {
            startAnimRaf();
          },
          transitionEnd: function () {
            transitionMs = 0;
            cancelGestureFrame();
            stopAnimRaf();
            applyContinuousPageFloat(this.activeIndex, true);
          },
          slideChange: function () {
            const newIdx = this.activeIndex;
            const newTab = currentTabs[newIdx];
            if (!newTab || newTab === currentActiveTab) return;
            saveScrollForTab(currentActiveTab);
            currentActiveTab = newTab;
            syncDockAndAria(newTab);
            const nextSlideEl = getSlideEl(newTab);
            syncHomeHeaderFade(nextSlideEl);
            if (window.cmSearchCollapse) {
              if (window.cmSearchCollapse.isHomeCollapsedOrAnimating && window.cmSearchCollapse.isHomeCollapsedOrAnimating()) {
                window.cmSearchCollapse.expandHomeSlow(nextSlideEl);
              } else if (typeof window.cmSearchCollapse.resetHome === 'function') {
                window.cmSearchCollapse.resetHome(true, nextSlideEl);
              }
            }
            if (typeof window._cmSyncHomeHeaderForSlide === 'function') {
              window._cmSyncHomeHeaderForSlide(nextSlideEl);
            }
            if (typeof window._cmSyncFixedToolbarEarly === 'function') {
              window._cmSyncFixedToolbarEarly(nextSlideEl);
            }
            this._cmPendingHydrateTab = !isProgrammaticSlide ? newTab : null;
          },
          slideChangeTransitionEnd: function () {
            stopAnimRaf();
            applyContinuousPageFloat(this.activeIndex, true);
            const pendingTab = this._cmPendingHydrateTab;
            this._cmPendingHydrateTab = null;
            if (pendingTab && pendingTab === currentActiveTab && typeof onTabActivatedCb === 'function') {
              onTabActivatedCb(pendingTab);
            }
          }
        }
      });

      if (!window._cmHomePagerResizeBound) {
        window._cmHomePagerResizeBound = true;
        window.addEventListener('resize', () => {
          if (swiperInstance) refreshTabMetrics();
        }, { passive: true });
      }
    } else {
      currentActiveTab = tabs[targetIdx] || 'Todas';
      if (swiperInstance.activeIndex !== targetIdx) {
        isProgrammaticSlide = true;
        swiperInstance.slideTo(targetIdx, 0, false);
        isProgrammaticSlide = false;
      }
    }

    refreshTabMetrics();
    syncDockAndAria(currentActiveTab);
    const activeSlideEl = getSlideEl(currentActiveTab);
    syncHomeHeaderFade(activeSlideEl);
    if (needRebuild && window.cmSearchCollapse && typeof window.cmSearchCollapse.resetHome === 'function') {
      window.cmSearchCollapse.resetHome(true, activeSlideEl);
    }
    if (typeof window._cmBindActiveHeaderSlide === 'function') {
      window._cmBindActiveHeaderSlide(activeSlideEl);
    }
    return activeSlideEl;
  }

  function slideToTab(tabKey, instant) {
    if (!swiperInstance) return false;
    const idx = currentTabs.indexOf(tabKey);
    if (idx < 0) return false;
    if (swiperInstance.activeIndex === idx) return false;
    saveScrollForTab(currentActiveTab);
    currentActiveTab = tabKey;
    syncDockAndAria(tabKey);
    const targetSlideEl = getSlideEl(tabKey);
    syncHomeHeaderFade(targetSlideEl);
    if (window.cmSearchCollapse) {
      if (!instant && window.cmSearchCollapse.isHomeCollapsedOrAnimating && window.cmSearchCollapse.isHomeCollapsedOrAnimating()) {
        window.cmSearchCollapse.expandHomeSlow(targetSlideEl);
      } else if (typeof window.cmSearchCollapse.resetHome === 'function') {
        window.cmSearchCollapse.resetHome(true, targetSlideEl);
      }
    }
    if (typeof window._cmSyncHomeHeaderForSlide === 'function') {
      window._cmSyncHomeHeaderForSlide(targetSlideEl);
    }
    if (typeof window._cmSyncFixedToolbarEarly === 'function') {
      window._cmSyncFixedToolbarEarly(targetSlideEl);
    }
    const dist = Math.abs(idx - swiperInstance.activeIndex);
    const useInstant = !!instant || dist > 1;
    isProgrammaticSlide = true;
    swiperInstance.slideTo(idx, useInstant ? 0 : PAGER_SWIPE_SPEED, false);
    isProgrammaticSlide = false;
    if (useInstant) {
      applyContinuousPageFloat(idx, true);
    } else {
      startAnimRaf();
    }
    return true;
  }

  function preloadNeighbors(buildPreviewHtml) {
    if (!swiperInstance || typeof buildPreviewHtml !== 'function') return;
    if (preloadTimer) {
      clearTimeout(preloadTimer);
      preloadTimer = null;
    }
    const origin = swiperInstance.activeIndex;
    const neighborIndices = [origin - 1, origin + 1]
      .filter(i => i >= 0 && i < currentTabs.length)
      .sort((a, b) => Number(!!getSlideEl(currentTabs[a])?.innerHTML) - Number(!!getSlideEl(currentTabs[b])?.innerHTML));
    const runPreload = () => {
      preloadTimer = null;
      if (!swiperInstance || swiperInstance.activeIndex !== origin) return;
      if (homeTouchActive || swiperInstance.animating) {
        preloadTimer = setTimeout(runPreload, 100);
        return;
      }
      const nIdx = neighborIndices.shift();
      if (nIdx === undefined) return;
      const tabKey = currentTabs[nIdx];
      const slide = getSlideEl(tabKey);
      if (slide) {
        try {
          const preview = buildPreviewHtml(tabKey);
          if (preview && typeof preview.html === 'string' && tabKey !== currentActiveTab) {
            const cleaned = stripIds(preview.html);
            if (slide.dataset.lastPreviewKey !== cleaned || slide.dataset.pagerScrollKey !== preview.scrollKey) {
              saveScrollForTab(tabKey);
              if (tabKey === 'Todas') restoreHomeQuickQueueBar();
              slide.dataset.lastPreviewKey = cleaned;
              slide.dataset.pagerScrollKey = preview.scrollKey;
              slide.innerHTML = cleaned;
              if (tabKey === 'Todas') mountHomeQuickQueueBar();
              restoreScrollForTab(tabKey);
            }
          }
        } catch (_) {}
      }
      // Yield between pages so the next gesture can be processed first.
      if (neighborIndices.length) preloadTimer = setTimeout(runPreload, 32);
    };
    preloadTimer = setTimeout(runPreload, 45);
  }

  window.homePager = {
    ensurePager,
    refreshTabMetrics,
    getSlideEl,
    getActiveSlide: () => getSlideEl(currentActiveTab),
    slideToTab,
    preloadNeighbors,
    saveScrollForTab,
    restoreScrollForTab,
    suspendScrollMemory() {
      saveScrollForTab(currentActiveTab);
      homeScrollSuspended = true;
    },
    resumeScrollMemory() {
      restoreScrollForTab(currentActiveTab);
      homeScrollSuspended = false;
    },
    restoreHomeQuickQueueBar,
    mountHomeQuickQueueBar,
    syncPillsUi: syncDockAndAria,
    destroy,
    isActive: () => !!swiperInstance
  };

  /* ═══════════════════════════════════════════════════════════
     Pager Horizontal + Indicador Deslizante Contínuo
     para "+ Novo" (Criar Setlist — #queue-add-picker-sheet)
     Mesma fonte única de verdade (pageFloat ∈ [0, N-1]) e mesma
     regra de centralização contínua da barra de pílulas da Home.
     ═══════════════════════════════════════════════════════════ */
  function createQueueCreatePager() {
    let qSwiper = null;
    let qTabs = [];
    let qActiveTab = 'all';
    const qScrollPositions = Object.create(null);
    let qIsProgrammatic = false;
    let qOnTabActivated = null;
    let qPreloadTimer = null;
    let qPillMetrics = [];
    let qPillEls = [];
    let qRailEl = null;
    let qIndicatorEl = null;
    let qRailViewW = 0;
    let qRailMaxScroll = 0;
    let qUserDraggingRail = false;
    let qRailResumeTimer = null;
    let qAnimRafId = null;
    let qMetricsRetryRafId = null;
    let qLastAppliedFloat = -1;
    let qTouchActive = false;
    let qTransitionMs = 0;
    let qGestureRafId = null;
    let qPendingGestureFloat = null;
    let qOnAnimationDone = null;

    ['pointerup', 'pointercancel', 'touchend', 'touchcancel'].forEach((eventName) => {
      document.addEventListener(eventName, () => { qTouchActive = false; }, { passive: true, capture: true });
    });

    function getQHost() {
      return document.getElementById('queue-available-list');
    }

    function getQSlideEl(tabKey) {
      const host = getQHost();
      if (!host) return null;
      const slides = host.querySelectorAll('.queue-pager-slide');
      for (let i = 0; i < slides.length; i++) {
        if (slides[i].dataset.queuePagerTab === tabKey) return slides[i];
      }
      return null;
    }

    function saveQScroll(tabKey) {
      const slide = getQSlideEl(tabKey);
      if (slide) qScrollPositions[tabKey] = slide.scrollTop || 0;
    }

    function restoreQScroll(tabKey) {
      const slide = getQSlideEl(tabKey);
      if (slide) {
        const saved = Number(qScrollPositions[tabKey] || 0);
        if (saved > 0) slide.scrollTop = saved;
      }
    }

    function bindQRailGuard(rail) {
      if (!rail || rail.dataset.cmQueueManualGuardBound) return;
      rail.dataset.cmQueueManualGuardBound = '1';
      const pause = () => {
        qUserDraggingRail = true;
        if (qRailResumeTimer) {
          clearTimeout(qRailResumeTimer);
          qRailResumeTimer = null;
        }
      };
      const resume = () => {
        if (qRailResumeTimer) clearTimeout(qRailResumeTimer);
        qRailResumeTimer = setTimeout(() => {
          qUserDraggingRail = false;
          qRailResumeTimer = null;
        }, 260);
      };
      rail.addEventListener('touchstart', pause, { passive: true });
      rail.addEventListener('pointerdown', pause, { passive: true });
      rail.addEventListener('touchend', resume, { passive: true });
      rail.addEventListener('touchcancel', resume, { passive: true });
      rail.addEventListener('pointerup', resume, { passive: true });
      rail.addEventListener('pointercancel', resume, { passive: true });
    }

    function readQPageFloat() {
      if (!qSwiper || qTabs.length < 2) return 0;
      const maxIdx = qTabs.length - 1;
      let tx = 0;
      const wrapper = qSwiper.wrapperEl;
      if (wrapper && window.getComputedStyle) {
        const tr = window.getComputedStyle(wrapper).transform;
        if (tr && tr !== 'none') {
          const m = tr.match(/matrix(?:3d)?\(([^)]+)\)/);
          if (m) {
            const parts = m[1].split(',').map(Number);
            tx = tr.startsWith('matrix3d') ? parts[12] : parts[4];
          }
        }
      } else {
        tx = qSwiper.translate || 0;
      }
      const host = getQHost();
      const slideW = qSwiper.width || (host ? host.clientWidth : 1) || 1;
      const isRtl = !!qSwiper.rtlTranslate;
      const raw = (isRtl ? tx : -tx) / slideW;
      return Math.max(0, Math.min(maxIdx, Number.isFinite(raw) ? raw : qSwiper.activeIndex));
    }

    function applyQPageFloat(pageFloat, force) {
      if (!qRailEl || !qIndicatorEl || !qPillMetrics.length || !qPillMetrics[0].width) {
        refreshQMetrics(0);
        if (!qRailEl || !qIndicatorEl || !qPillMetrics.length || !qPillMetrics[0].width) return;
      }
      const maxPillIdx = Math.max(0, qPillMetrics.length - 1);
      const clamped = Math.max(0, Math.min(maxPillIdx, pageFloat));
      if (!force && Math.abs(clamped - qLastAppliedFloat) < 0.0005) return;
      qLastAppliedFloat = clamped;

      // 1. Indicador deslizante único (posição X, largura, alinhamento vertical)
      const i0 = Math.max(0, Math.min(maxPillIdx, Math.floor(clamped)));
      const i1 = Math.max(0, Math.min(maxPillIdx, Math.ceil(clamped)));
      const frac = clamped - i0;
      const m0 = qPillMetrics[i0];
      const m1 = qPillMetrics[i1];
      const indLeft = m0.left + (m1.left - m0.left) * frac;
      const indWidth = m0.width + (m1.width - m0.width) * frac;
      const indTop = Number.isFinite(qPillMetrics[0].top) ? qPillMetrics[0].top : 10;
      const indHeight = qPillMetrics[0].height > 0 ? qPillMetrics[0].height : 36;
      setStyleProperty(qIndicatorEl, 'top', `${indTop}px`);
      setStyleProperty(qIndicatorEl, 'height', `${indHeight}px`);
      setStyleProperty(qIndicatorEl, 'opacity', '1');
      setStyleProperty(qIndicatorEl, 'transform', `translate3d(${indLeft.toFixed(2)}px, 0, 0)`);
      setStyleProperty(qIndicatorEl, 'width', `${indWidth.toFixed(2)}px`);

      // 2. Cor do texto fixa em todas as pílulas
      for (let i = 0; i < qPillEls.length; i++) {
        const dist = Math.abs(clamped - i);
        const el = qPillEls[i];
        if (el.style.color) el.style.color = '';
        el.classList.toggle('is-indicator-covered', Math.max(0, 1 - dist) > 0.5);
      }

      // 3. Rolagem contínua da barra de pílulas (centraliza a pílula ativa interpolada)
      if (!qUserDraggingRail && qRailMaxScroll > 0) {
        const centerCur = m0.left + (m0.width / 2);
        const centerNext = m1.left + (m1.width / 2);
        const center = centerCur + (centerNext - centerCur) * frac;
        const targetOffset = Math.max(0, Math.min(qRailMaxScroll, center - (qRailViewW / 2)));
        if (Math.abs(qRailEl.scrollLeft - targetOffset) >= 0.5) qRailEl.scrollLeft = targetOffset;
      }
    }

    function refreshQMetrics(retryCount, skipSwiperUpdate) {
      const attempt = typeof retryCount === 'number' ? retryCount : 0;
      if (qMetricsRetryRafId) {
        cancelAnimationFrame(qMetricsRetryRafId);
        qMetricsRetryRafId = null;
      }
      qRailEl = document.getElementById('queue-source-tabs');
      qIndicatorEl = document.getElementById('queue-source-sliding-indicator');
      if (!qRailEl) {
        qPillEls = [];
        qPillMetrics = [];
        qRailViewW = 0;
        qRailMaxScroll = 0;
        return;
      }
      bindQRailGuard(qRailEl);
      qPillEls = Array.from(qRailEl.querySelectorAll('.queue-source-tab[data-queue-src]'));
      qPillMetrics = qPillEls.map((el) => ({
        tab: el.dataset.queueSrc,
        left: el.offsetLeft,
        top: el.offsetTop,
        width: el.offsetWidth,
        height: el.offsetHeight
      }));
      qRailViewW = qRailEl.clientWidth || 0;
      qRailMaxScroll = Math.max(0, (qRailEl.scrollWidth || 0) - qRailViewW);
      if (qPillMetrics.length > 0 && (!qPillMetrics[0].width || !qPillMetrics[0].height) && attempt < 6) {
        qMetricsRetryRafId = requestAnimationFrame(() => {
          qMetricsRetryRafId = null;
          refreshQMetrics(attempt + 1, skipSwiperUpdate);
        });
        return;
      }
      qLastAppliedFloat = -1;
      if (qSwiper) {
        if (!skipSwiperUpdate) qSwiper.update();
        applyQPageFloat(readQPageFloat(), true);
      }
    }

    function cancelQGestureFrame() {
      if (qGestureRafId !== null) cancelAnimationFrame(qGestureRafId);
      qGestureRafId = null;
      qPendingGestureFloat = null;
    }

    function scheduleQGestureFloat(pageFloat) {
      qPendingGestureFloat = pageFloat;
      if (qGestureRafId !== null) return;
      qGestureRafId = requestAnimationFrame(() => {
        qGestureRafId = null;
        const value = qPendingGestureFloat;
        qPendingGestureFloat = null;
        if (value !== null && !qTransitionMs) applyQPageFloat(value, false);
      });
    }

    function stopQAnimRaf() {
      if (qAnimRafId) {
        cancelAnimationFrame(qAnimRafId);
        qAnimRafId = null;
      }
    }

    function finishQAnimation() {
      qTransitionMs = 0;
      cancelQGestureFrame();
      stopQAnimRaf();
      if (qSwiper) applyQPageFloat(qSwiper.activeIndex, true);
      const cb = qOnAnimationDone;
      qOnAnimationDone = null;
      if (cb) cb();
    }

    function startQAnimRaf() {
      cancelQGestureFrame();
      stopQAnimRaf();
      const tick = () => {
        if (!qSwiper) {
          qAnimRafId = null;
          return;
        }
        applyQPageFloat(readQPageFloat(), false);
        if (qSwiper.animating) {
          qAnimRafId = requestAnimationFrame(tick);
        } else {
          finishQAnimation();
        }
      };
      qAnimRafId = requestAnimationFrame(tick);
    }

    function syncQAria(tabKey) {
      qPillEls.forEach((p) => {
        const act = p.dataset.queueSrc === tabKey;
        p.classList.toggle('active', act);
        p.setAttribute('aria-selected', act ? 'true' : 'false');
      });
    }

    function destroyQ() {
      cancelQGestureFrame();
      stopQAnimRaf();
      qTouchActive = false;
      qTransitionMs = 0;
      qOnAnimationDone = null;
      if (qMetricsRetryRafId) {
        cancelAnimationFrame(qMetricsRetryRafId);
        qMetricsRetryRafId = null;
      }
      if (qPreloadTimer) {
        clearTimeout(qPreloadTimer);
        qPreloadTimer = null;
      }
      if (qRailResumeTimer) {
        clearTimeout(qRailResumeTimer);
        qRailResumeTimer = null;
      }
      if (qSwiper) {
        try { qSwiper.destroy(true, true); } catch (_) {}
        qSwiper = null;
      }
      const host = getQHost();
      if (host) {
        host.classList.remove('is-queue-pager-host', 'swiper');
      }
      qTabs = [];
      qPillEls = [];
      qPillMetrics = [];
      qLastAppliedFloat = -1;
      qUserDraggingRail = false;
    }

    function ensureQPager(tabs, activeTab, onTabActivated) {
      const host = getQHost();
      if (!host || typeof window.Swiper !== 'function') return null;

      qOnTabActivated = onTabActivated || qOnTabActivated;
      const targetIdx = Math.max(0, tabs.indexOf(activeTab));
      const needRebuild = !qSwiper || !tabsEqual(qTabs, tabs) || !host.querySelector('.queue-pager-wrapper');

      if (needRebuild) {
        cancelQGestureFrame();
        stopQAnimRaf();
        qTouchActive = false;
        qTransitionMs = 0;
        qOnAnimationDone = null;
        if (qPreloadTimer) {
          clearTimeout(qPreloadTimer);
          qPreloadTimer = null;
        }
        if (qActiveTab) saveQScroll(qActiveTab);
        if (qSwiper) {
          try { qSwiper.destroy(true, true); } catch (_) {}
          qSwiper = null;
        }
        qTabs = tabs.slice();
        qActiveTab = tabs[targetIdx] || 'all';

        host.classList.add('is-queue-pager-host', 'swiper');
        host.innerHTML = '';

        const wrapper = document.createElement('div');
        wrapper.className = 'swiper-wrapper queue-pager-wrapper';

        qTabs.forEach((tabKey) => {
          const slide = document.createElement('div');
          slide.className = 'swiper-slide queue-pager-slide';
          slide.dataset.queuePagerTab = tabKey;
          slide.addEventListener('scroll', () => {
            qScrollPositions[tabKey] = slide.scrollTop || 0;
          }, { passive: true });
          wrapper.appendChild(slide);
        });

        host.appendChild(wrapper);

        qSwiper = new window.Swiper(host, {
          initialSlide: targetIdx,
          ...PAGER_SWIPE_OPTIONS,
          // Buttons keep their normal taps, but do not block a horizontal drag.
          focusableElements: 'input, select, option, textarea, video, label',
          touchStartPreventDefault: false,
          preventClicks: true,
          preventClicksPropagation: true,
          noSwiping: true,
          noSwipingSelector: '.queue-source-tabs, input, textarea, select, [data-no-tab-swipe]',
          on: {
            touchStart: function () {
              qTouchActive = true;
            },
            touchEnd: function () {
              qTouchActive = false;
            },
            setTransition: function (_sw, duration) {
              qTransitionMs = Number(duration) || 0;
              if (!qTransitionMs) stopQAnimRaf();
            },
            setTranslate: function (_sw, translate) {
              const slideW = this.width || (host ? host.clientWidth : 1) || 1;
              const maxIdx = Math.max(0, qTabs.length - 1);
              const raw = (this.rtlTranslate ? translate : -translate) / slideW;
              if (!qTransitionMs) scheduleQGestureFloat(Math.max(0, Math.min(maxIdx, raw)));
            },
            transitionStart: function () {
              startQAnimRaf();
            },
            transitionEnd: function () {
              finishQAnimation();
            },
            slideChange: function () {
              const newIdx = this.activeIndex;
              const newTab = qTabs[newIdx];
              if (!newTab || newTab === qActiveTab) return;
              saveQScroll(qActiveTab);
              qActiveTab = newTab;
              syncQAria(newTab);
              this._cmPendingHydrateTab = !qIsProgrammatic ? newTab : null;
            },
            slideChangeTransitionEnd: function () {
              stopQAnimRaf();
              applyQPageFloat(this.activeIndex, true);
              const pendingTab = this._cmPendingHydrateTab;
              this._cmPendingHydrateTab = null;
              if (pendingTab && pendingTab === qActiveTab && typeof qOnTabActivated === 'function') {
                qOnTabActivated(pendingTab);
              }
            }
          }
        });

        if (!window._cmQueuePagerResizeBound) {
          window._cmQueuePagerResizeBound = true;
          window.addEventListener('resize', () => {
            if (qSwiper) refreshQMetrics(0);
          }, { passive: true });
        }
      } else {
        qActiveTab = tabs[targetIdx] || 'all';
        if (qSwiper.activeIndex !== targetIdx) {
          qIsProgrammatic = true;
          qSwiper.slideTo(targetIdx, 0, false);
          qIsProgrammatic = false;
        }
      }

      refreshQMetrics(0, !needRebuild);
      syncQAria(qActiveTab);
      return getQSlideEl(qActiveTab);
    }

    function slideToQTab(tabKey, instant, onTransitionDone) {
      if (!qSwiper) return false;
      const idx = qTabs.indexOf(tabKey);
      if (idx < 0) return false;
      if (qSwiper.activeIndex === idx) return false;
      saveQScroll(qActiveTab);
      qActiveTab = tabKey;
      syncQAria(tabKey);
      qSwiper._cmPendingHydrateTab = null;
      const dist = Math.abs(idx - qSwiper.activeIndex);
      const useInstant = !!instant || dist > 1;
      qOnAnimationDone = null;
      qIsProgrammatic = true;
      qSwiper.slideTo(idx, useInstant ? 0 : PAGER_SWIPE_SPEED, false);
      qIsProgrammatic = false;
      if (useInstant) {
        finishQAnimation();
        if (typeof onTransitionDone === 'function') onTransitionDone(tabKey);
      } else {
        qOnAnimationDone = () => {
          if (qActiveTab === tabKey && typeof onTransitionDone === 'function') {
            onTransitionDone(tabKey);
          }
        };
        startQAnimRaf();
      }
      return true;
    }

    function preloadQNeighbors(buildPreviewHtml, extraIndices) {
      if (!qSwiper || typeof buildPreviewHtml !== 'function') return;
      if (qPreloadTimer) {
        clearTimeout(qPreloadTimer);
        qPreloadTimer = null;
      }
      const origin = qSwiper.activeIndex;
      const idxSet = new Set([origin - 1, origin + 1]);
      if (Array.isArray(extraIndices)) extraIndices.forEach(i => idxSet.add(i));
      const neighborIndices = [...idxSet]
        .filter(i => i >= 0 && i < qTabs.length && i !== origin)
        .sort((a, b) => Number(!!getQSlideEl(qTabs[a])?.innerHTML) - Number(!!getQSlideEl(qTabs[b])?.innerHTML));
      const runPreload = () => {
        qPreloadTimer = null;
        if (!qSwiper || qSwiper.activeIndex !== origin) return;
        if (qTouchActive || qSwiper.animating) {
          qPreloadTimer = setTimeout(runPreload, 100);
          return;
        }
        const nIdx = neighborIndices.shift();
        if (nIdx === undefined) return;
        const tabKey = qTabs[nIdx];
        const slide = getQSlideEl(tabKey);
        if (slide) {
          try {
            const html = buildPreviewHtml(tabKey);
            if (typeof html === 'string' && tabKey !== qActiveTab) {
              const cleaned = stripIds(html);
              if (slide.dataset.lastPreviewKey !== cleaned) {
                slide.dataset.lastPreviewKey = cleaned;
                slide.innerHTML = cleaned;
                restoreQScroll(tabKey);
              }
            }
          } catch (_) {}
        }
        if (neighborIndices.length) qPreloadTimer = setTimeout(runPreload, 32);
      };
      qPreloadTimer = setTimeout(runPreload, 45);
    }

    function populateQSlide(tabKey, html) {
      const slide = getQSlideEl(tabKey);
      if (!slide || typeof html !== 'string') return;
      const cleaned = stripIds(html);
      slide.dataset.lastPreviewKey = cleaned;
      slide.innerHTML = cleaned;
      restoreQScroll(tabKey);
    }

    return {
      ensurePager: ensureQPager,
      refreshTabMetrics: () => refreshQMetrics(0),
      getSlideEl: getQSlideEl,
      getActiveSlide: () => getQSlideEl(qActiveTab),
      getActiveTab: () => qActiveTab,
      slideToTab: slideToQTab,
      preloadNeighbors: preloadQNeighbors,
      populateSlide: populateQSlide,
      saveScrollForTab: saveQScroll,
      restoreScrollForTab: restoreQScroll,
      syncPillsUi: syncQAria,
      destroy: destroyQ,
      isActive: () => !!qSwiper
    };
  }

  window.queueCreatePager = createQueueCreatePager();

  /* ═══════════════════════════════════════════════════════════
     Controlador único de encolher/expandir da barra de pesquisa
     ao rolar (Tela Inicial, Repertório e Busca Online).
     ═══════════════════════════════════════════════════════════ */
  function createScrollSearchCollapse(cfg) {
    const SCROLL_THRESHOLD = 10;
    const MIN_SCROLLABLE_RANGE = 120;
    const TOP_EXPAND_ZONE = 2;
    const TRANSITION_CLEANUP_MS = 320;

    let collapsed = false;
    let animating = false;
    let lastExpandedW = 0;
    let lastContainerW = 0;
    let lastActionsSpace = 0;
    let lastScroller = null;
    let lastY = 0;
    let anchorY = 0;
    let lastDir = 0;
    let cleanupTimer = null;
    const boundContainers = typeof WeakSet === 'function' ? new WeakSet() : null;

    function prefersReducedMotion() {
      return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    }

    function clearCleanupTimer() {
      if (cleanupTimer) {
        clearTimeout(cleanupTimer);
        cleanupTimer = null;
      }
    }

    function isLockedExpanded() {
      const inp = cfg.getInput ? cfg.getInput() : null;
      if (!inp) return false;
      if (document.activeElement === inp) return true;
      if (String(inp.value || '').trim().length > 0) return true;
      return false;
    }

    function isInputFocused() {
      const inp = cfg.getInput ? cfg.getInput() : null;
      return !!(inp && document.activeElement === inp);
    }

    function measureTargetExpandedWidth() {
      const container = cfg.getContainer();
      const bar = cfg.getBar();
      const collapsedSize = cfg.getCollapsedSize();
      if (!container || !bar) return lastExpandedW || 0;
      const toolbar = bar.closest('.home-pill-toolbar');
      if (toolbar) {
        const tbW = Math.round(toolbar.clientWidth || 0);
        if (tbW <= 0) return lastExpandedW || 0;
        return Math.max(collapsedSize, tbW);
      }
      if (container.classList.contains('search-dual-wrap')) {
        const cw = Math.round(container.clientWidth || 0);
        const cancelBtn = container.querySelector('#home-cancel-search:not(.view-hidden)');
        const cancelW = cancelBtn ? Math.round(cancelBtn.getBoundingClientRect().width || 48) : 0;
        const gap = cancelW > 0 ? 10 : 0;
        if (cw > 0) return Math.max(collapsedSize, cw - cancelW - gap);
      }
      return lastExpandedW || 0;
    }

    function finishExpandCleanup() {
      clearCleanupTimer();
      if (collapsed) return;
      animating = false;
      const container = cfg.getContainer();
      const bar = cfg.getBar();
      if (container) container.classList.remove('is-scroll-transitioning', 'is-slow-expand');
      if (bar) {
        bar.style.width = '';
        bar.style.flex = '';
        bar.style.transition = '';
      }
    }

    function ensureContainerListeners() {
      const container = cfg.getContainer();
      if (!container) return;
      if (boundContainers) {
        if (boundContainers.has(container)) return;
        boundContainers.add(container);
      } else if (container.dataset.cmCollapseBound === '1') {
        return;
      } else {
        container.dataset.cmCollapseBound = '1';
      }

      container.addEventListener('focusin', (e) => {
        const inp = cfg.getInput ? cfg.getInput() : null;
        if (inp && (e.target === inp || (e.target && e.target.closest && e.target.closest('input') === inp))) {
          expand();
        }
      });

      container.addEventListener('input', (e) => {
        const inp = cfg.getInput ? cfg.getInput() : null;
        if (inp && e.target === inp && String(inp.value || '').trim().length > 0) {
          expand();
        }
      });

      container.addEventListener('click', (e) => {
        if (!collapsed) return;
        const bar = cfg.getBar();
        if (!bar || !e.target || !bar.contains(e.target)) return;
        if (cfg.shouldIgnoreTap && cfg.shouldIgnoreTap(e)) return;
        if (cfg.onTapCollapsed) {
          cfg.onTapCollapsed(e, { expand, resetExpanded, bar, input: cfg.getInput ? cfg.getInput() : null });
        }
      }, true);

      container.addEventListener('transitionend', (e) => {
        if (e.propertyName !== 'width') return;
        const bar = cfg.getBar();
        if (bar && e.target === bar) {
          if (!collapsed) {
            finishExpandCleanup();
          } else {
            animating = false;
          }
        }
      });
    }

    function collapse() {
      if (collapsed) return;
      if (cfg.isDisabled && cfg.isDisabled()) return;
      if (isLockedExpanded()) return;
      const container = cfg.getContainer();
      const bar = cfg.getBar();
      if (!container || !bar) return;
      ensureContainerListeners();
      clearCleanupTimer();

      const reduced = prefersReducedMotion();
      const collapsedSize = cfg.getCollapsedSize();

      if (!bar.style.width) {
        const curW = Math.round(bar.getBoundingClientRect().width);
        if (curW <= collapsedSize + 4) return;
        lastExpandedW = curW;
        lastContainerW = Math.round(container.clientWidth || 0);
        if (!reduced) {
          bar.style.transition = 'none';
          bar.style.flex = '0 0 auto';
          bar.style.width = `${curW}px`;
          void bar.offsetWidth;
          bar.style.transition = '';
        } else {
          bar.style.flex = '0 0 auto';
        }
      }

      collapsed = true;
      animating = !reduced;
      if (!reduced) {
        container.classList.add('is-scroll-transitioning');
      }
      container.classList.add('is-search-collapsed');
      bar.style.width = `${collapsedSize}px`;
    }

    function expand(opts) {
      const isSlow = !!(opts && opts.slow);
      const nextScroller = (opts && opts.scroller) || null;
      if (nextScroller) syncScrollerAnchor(nextScroller);
      if (!collapsed && !animating) return;
      clearCleanupTimer();
      collapsed = false;
      const container = cfg.getContainer();
      const bar = cfg.getBar();
      if (!container || !bar) {
        animating = false;
        return;
      }
      ensureContainerListeners();
      const reduced = prefersReducedMotion();
      if (reduced) {
        container.classList.remove('is-search-collapsed', 'is-scroll-transitioning', 'is-slow-expand');
        bar.style.width = '';
        bar.style.flex = '';
        bar.style.transition = '';
        animating = false;
        return;
      }

      const focusedNow = isInputFocused();
      const cw = Math.round(container.clientWidth || 0);
      const targetW = focusedNow
        ? measureTargetExpandedWidth()
        : ((lastExpandedW > 0 && cw === lastContainerW && !isSlow) ? lastExpandedW : measureTargetExpandedWidth());

      if (targetW > 0 && bar.style.width) {
        animating = true;
        container.classList.add('is-scroll-transitioning');
        container.classList.toggle('is-slow-expand', isSlow);
        container.classList.remove('is-search-collapsed');
        bar.style.width = `${targetW}px`;
        cleanupTimer = setTimeout(finishExpandCleanup, isSlow ? 390 : TRANSITION_CLEANUP_MS);
      } else {
        container.classList.remove('is-search-collapsed', 'is-slow-expand');
        finishExpandCleanup();
      }
    }

    function continueSlowExpandAfterSwap(fromWidth, scroller) {
      if (scroller) syncScrollerAnchor(scroller);
      const container = cfg.getContainer();
      const bar = cfg.getBar();
      if (!container || !bar) return;
      ensureContainerListeners();
      clearCleanupTimer();
      collapsed = false;
      const reduced = prefersReducedMotion();
      const collapsedSize = cfg.getCollapsedSize();
      const startW = Math.max(collapsedSize, Math.round(fromWidth || collapsedSize));
      const targetW = measureTargetExpandedWidth();
      if (reduced || !targetW || targetW <= startW + 2) {
        resetExpanded(true, scroller || null);
        return;
      }
      animating = true;
      bar.style.transition = 'none';
      bar.style.flex = '0 0 auto';
      bar.style.width = `${startW}px`;
      container.classList.remove('is-search-collapsed');
      container.classList.add('is-scroll-transitioning', 'is-slow-expand');
      void bar.offsetWidth;
      bar.style.transition = '';
      bar.style.width = `${targetW}px`;
      cleanupTimer = setTimeout(finishExpandCleanup, 390);
    }

    function syncScrollerAnchor(scroller) {
      if (!scroller) {
        lastScroller = null;
        lastY = 0;
        anchorY = 0;
        lastDir = 0;
        return;
      }
      const maxScroll = Math.max(0, Math.round(scroller.scrollHeight - scroller.clientHeight));
      const y = Math.max(0, Math.min(maxScroll, Math.round(scroller.scrollTop || 0)));
      lastScroller = scroller;
      lastY = y;
      anchorY = y;
      lastDir = 0;
    }

    function resetExpanded(instant, scroller) {
      clearCleanupTimer();
      collapsed = false;
      animating = false;
      lastActionsSpace = 0;
      const container = cfg.getContainer();
      const bar = cfg.getBar();
      if (container) {
        container.classList.remove('is-search-collapsed', 'is-scroll-transitioning', 'is-actions-floating', 'is-slow-expand');
      }
      if (bar) {
        if (instant) {
          bar.style.transition = 'none';
          bar.style.width = '';
          bar.style.flex = '';
          bar.style.marginRight = '';
          void bar.offsetWidth;
          bar.style.transition = '';
        } else {
          bar.style.width = '';
          bar.style.flex = '';
          bar.style.marginRight = '';
          bar.style.transition = '';
        }
      }
      syncScrollerAnchor(scroller || null);
    }

    function syncDomState() {
      const container = cfg.getContainer();
      const bar = cfg.getBar();
      if (!container || !bar) return;
      ensureContainerListeners();
      if (collapsed) {
        if (isLockedExpanded()) {
          resetExpanded(true);
          return;
        }
        container.classList.add('is-search-collapsed');
        bar.style.flex = '0 0 auto';
        bar.style.width = `${cfg.getCollapsedSize()}px`;
      } else if (!animating) {
        container.classList.remove('is-search-collapsed', 'is-scroll-transitioning', 'is-slow-expand');
        bar.style.width = '';
        bar.style.flex = '';
      }
    }

    function onScroll(scroller) {
      if (!scroller) return;
      if (cfg.isDisabled && cfg.isDisabled()) return;
      ensureContainerListeners();

      const maxScroll = Math.max(0, Math.round(scroller.scrollHeight - scroller.clientHeight));
      const rawY = Math.round(scroller.scrollTop || 0);
      const y = Math.max(0, Math.min(maxScroll, rawY));

      if (scroller !== lastScroller) {
        lastScroller = scroller;
        lastY = y;
        anchorY = y;
        lastDir = 0;
        if (y <= TOP_EXPAND_ZONE || maxScroll < MIN_SCROLLABLE_RANGE || isLockedExpanded()) {
          if (collapsed) expand();
        }
        return;
      }

      if (isLockedExpanded() || maxScroll < MIN_SCROLLABLE_RANGE) {
        lastY = y;
        anchorY = y;
        lastDir = 0;
        if (collapsed) expand();
        return;
      }

      if (y <= TOP_EXPAND_ZONE) {
        lastY = y;
        anchorY = y;
        lastDir = 0;
        if (collapsed) expand();
        return;
      }

      const step = y - lastY;
      if (step === 0) return;
      const dir = step > 0 ? 1 : -1;
      if (dir !== lastDir) {
        anchorY = lastY;
        lastDir = dir;
      }
      lastY = y;

      if (Math.abs(y - anchorY) < SCROLL_THRESHOLD) return;
      anchorY = y;

      if (dir > 0) {
        collapse();
      } else {
        expand();
      }
    }

    return {
      onScroll,
      collapse,
      expand,
      resetExpanded,
      continueSlowExpandAfterSwap,
      syncScrollerAnchor,
      syncDomState,
      isCollapsed: () => collapsed,
      isCollapsedOrAnimating: () => collapsed || animating,
      getLiveBarWidth: () => {
        const b = cfg.getBar();
        return b ? Math.round(b.getBoundingClientRect().width || 0) : 0;
      }
    };
  }

  // Barra de busca inferior e animação de encolher ao rolar removidas (busca agora no cabeçalho superior)
  const noopSearchCollapse = {
    onScroll: () => {},
    collapse: () => {},
    expand: () => {},
    resetExpanded: () => {},
    continueSlowExpandAfterSwap: () => {},
    syncScrollerAnchor: () => {},
    syncDomState: () => {},
    isCollapsed: () => false,
    isCollapsedOrAnimating: () => false,
    getLiveBarWidth: () => 0
  };
  const homeToolbarCollapse = noopSearchCollapse;
  const activeSearchCollapse = noopSearchCollapse;

  function syncHomeDockHeightVar() {
    const dock = document.getElementById('home-dock-wrap');
    if (!dock) return;
    const h = Math.round(dock.getBoundingClientRect().height || 0);
    if (h > 0) {
      document.documentElement.style.setProperty('--cm-home-dock-h', `${h}px`);
    }
  }

  function bindFallbackHomeContentScroll() {
    syncHomeDockHeightVar();
    requestAnimationFrame(syncHomeDockHeightVar);
    const dock = document.getElementById('home-dock-wrap');
    if (dock && dock.dataset.cmDockRoBound !== '1') {
      dock.dataset.cmDockRoBound = '1';
      if (typeof window.ResizeObserver === 'function') {
        const ro = new window.ResizeObserver(() => syncHomeDockHeightVar());
        ro.observe(dock);
      }
      window.addEventListener('resize', syncHomeDockHeightVar, { passive: true });
    }
    const contentEl = document.getElementById('home-content');
    if (contentEl && contentEl.dataset.cmScrollCollapseBound !== '1') {
      contentEl.dataset.cmScrollCollapseBound = '1';
      contentEl.addEventListener('scroll', () => {
        if (!swiperInstance) {
          homeToolbarCollapse.onScroll(contentEl);
        }
      }, { passive: true });
    }
    ['home-local-search-results', 'home-search-popup', 'home-scoped-search-overlay'].forEach((id) => {
      const el = document.getElementById(id);
      if (el && el.dataset.cmScrollCollapseBound !== '1') {
        el.dataset.cmScrollCollapseBound = '1';
        el.addEventListener('scroll', () => {
          if (!el.classList.contains('view-hidden')) {
            activeSearchCollapse.onScroll(el);
          }
        }, { passive: true });
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bindFallbackHomeContentScroll, { once: true });
  } else {
    bindFallbackHomeContentScroll();
  }

  window.cmSearchCollapse = {
    onHomeScroll: (el) => homeToolbarCollapse.onScroll(el),
    onSearchScroll: (el) => activeSearchCollapse.onScroll(el),
    expandHome: () => homeToolbarCollapse.expand(),
    expandHomeSlow: (scroller) => homeToolbarCollapse.expand({ slow: true, scroller: scroller || null }),
    expandSearch: () => activeSearchCollapse.expand(),
    resetHome: (instant, scroller) => homeToolbarCollapse.resetExpanded(instant !== false, scroller || null),
    resetSearch: (instant, scroller) => activeSearchCollapse.resetExpanded(instant !== false, scroller || null),
    resetAll: (instant) => {
      homeToolbarCollapse.resetExpanded(instant !== false, null);
      activeSearchCollapse.resetExpanded(instant !== false, null);
    },
    isHomeCollapsedOrAnimating: () => homeToolbarCollapse.isCollapsedOrAnimating(),
    getHomeLiveWidth: () => homeToolbarCollapse.getLiveBarWidth(),
    continueHomeSlowExpand: (fromW, scroller) => homeToolbarCollapse.continueSlowExpandAfterSwap(fromW, scroller || null),
    syncHomeDom: () => homeToolbarCollapse.syncDomState(),
    syncHomeScroller: (el) => homeToolbarCollapse.syncScrollerAnchor(el),
    syncSearchScroller: (el) => activeSearchCollapse.syncScrollerAnchor(el)
  };
})();
