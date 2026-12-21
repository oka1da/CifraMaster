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
  let isProgrammaticSlide = false;
  let onTabActivatedCb = null;
  let preloadTimer = null;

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

  function saveScrollForTab(tabKey) {
    const slide = getSlideEl(tabKey);
    if (slide) {
      scrollPositions[tabKey] = slide.scrollTop || 0;
    }
  }

  function restoreScrollForTab(tabKey) {
    const slide = getSlideEl(tabKey);
    if (slide) {
      const saved = Number(scrollPositions[tabKey] || 0);
      if (saved > 0) {
        slide.scrollTop = saved;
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
      dockHomeBtn.style.setProperty('--dock-pill-alpha', dockHomeAlpha.toFixed(3));
      dockHomeBtn.style.setProperty('--dock-text-alpha', dockTextAlpha.toFixed(3));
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
      el.style.setProperty('--pill-cover-alpha', pillTextAlpha.toFixed(3));
      if (indVis > 0.001 && m && m.width > 0) {
        const ovStart = Math.max(0, Math.min(m.width, indLeft - m.left));
        const ovEnd = Math.max(0, Math.min(m.width, indRight - m.left));
        if (ovEnd > ovStart) {
          el.style.setProperty('--pill-cover-start', `${((ovStart / m.width) * 100).toFixed(2)}%`);
          el.style.setProperty('--pill-cover-end', `${((ovEnd / m.width) * 100).toFixed(2)}%`);
        } else {
          el.style.setProperty('--pill-cover-start', '0%');
          el.style.setProperty('--pill-cover-end', '0%');
        }
      } else {
        el.style.setProperty('--pill-cover-start', '0%');
        el.style.setProperty('--pill-cover-end', '0%');
      }
    }

    // 3. Rolagem contínua da barra de pílulas (centraliza a pílula ativa interpolada)
    if (!userDraggingRail) {
      const viewW = railElRef.clientWidth || 0;
      const maxScroll = Math.max(0, railElRef.scrollWidth - viewW);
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
        railElRef.scrollLeft = targetOffset;
      }
    }

    // 4. Revelação suave da barra fixa ao sair do Início (0 -> 1) e fixa nas próximas pílulas (>= 1)
    const fixedTbSlot = document.getElementById('home-fixed-pill-toolbar');
    if (fixedTbSlot) {
      const p = Math.max(0, Math.min(1, clamped));
      const eased = p * p * (3 - 2 * p);
      fixedTbSlot.style.setProperty('--tb-p', p.toFixed(4));
      fixedTbSlot.style.setProperty('--tb-eased', eased.toFixed(4));
      const isInteractive = p >= 0.92;
      fixedTbSlot.classList.toggle('is-tb-collapsed', p <= 0.002);
      fixedTbSlot.classList.toggle('is-tb-interactive', isInteractive);
      fixedTbSlot.setAttribute('aria-hidden', p <= 0.05 ? 'true' : 'false');
    }
  }

  function stopAnimRaf() {
    if (animRafId) {
      cancelAnimationFrame(animRafId);
      animRafId = null;
    }
  }

  function startAnimRaf() {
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
    stopAnimRaf();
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
  }

  function ensurePager(tabs, activeTab, onTabActivated) {
    const host = getHost();
    if (!host || typeof window.Swiper !== 'function') return null;

    onTabActivatedCb = onTabActivated || onTabActivatedCb;
    const targetIdx = Math.max(0, tabs.indexOf(activeTab));
    const needRebuild = !swiperInstance || !tabsEqual(currentTabs, tabs) || !host.querySelector('.home-pager-wrapper');

    if (needRebuild) {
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
          scrollPositions[tabKey] = slide.scrollTop || 0;
        }, { passive: true });
        wrapper.appendChild(slide);
      });

      host.appendChild(wrapper);

      swiperInstance = new window.Swiper(host, {
        initialSlide: targetIdx,
        speed: 300,
        followFinger: true,
        longSwipes: true,
        longSwipesRatio: 0.3,
        shortSwipes: true,
        shortSwipesMs: 300,
        resistance: true,
        resistanceRatio: 0,
        threshold: 8,
        touchAngle: 35,
        simulateTouch: true,
        nested: true,
        noSwiping: true,
        noSwipingSelector: '.tabs-scroll-wrap, .recent-cards-row, .recent-strip, [data-no-tab-swipe], input, textarea, select, .hub-pl-more-menu, .song-card-menu',
        on: {
          setTranslate: function (_sw, translate) {
            const slideW = this.width || (host ? host.clientWidth : 1) || 1;
            const maxIdx = Math.max(0, currentTabs.length - 1);
            const raw = (this.rtlTranslate ? translate : -translate) / slideW;
            applyContinuousPageFloat(Math.max(0, Math.min(maxIdx, raw)), false);
          },
          transitionStart: function () {
            startAnimRaf();
          },
          transitionEnd: function () {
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
            if (typeof window._cmSyncHomeHeaderForSlide === 'function') {
              window._cmSyncHomeHeaderForSlide(getSlideEl(newTab));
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
    if (typeof window._cmSyncHomeHeaderForSlide === 'function') {
      window._cmSyncHomeHeaderForSlide(getSlideEl(tabKey));
    }
    isProgrammaticSlide = true;
    swiperInstance.slideTo(idx, instant ? 0 : 300, false);
    isProgrammaticSlide = false;
    if (instant) {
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
    const runPreload = () => {
      preloadTimer = null;
      if (!swiperInstance) return;
      const idx = swiperInstance.activeIndex;
      const neighborIndices = [idx - 1, idx + 1].filter(i => i >= 0 && i < currentTabs.length);
      neighborIndices.forEach((nIdx) => {
        const tabKey = currentTabs[nIdx];
        const slide = getSlideEl(tabKey);
        if (!slide) return;
        try {
          const html = buildPreviewHtml(tabKey);
          if (typeof html === 'string') {
            const cleaned = stripIds(html);
            if (slide.dataset.lastPreviewKey !== cleaned) {
              if (tabKey === 'Todas') restoreHomeQuickQueueBar();
              slide.dataset.lastPreviewKey = cleaned;
              slide.innerHTML = cleaned;
              if (tabKey === 'Todas') mountHomeQuickQueueBar();
              restoreScrollForTab(tabKey);
            }
          }
        } catch (_) {}
      });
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
    let qUserDraggingRail = false;
    let qRailResumeTimer = null;
    let qAnimRafId = null;
    let qMetricsRetryRafId = null;
    let qLastAppliedFloat = -1;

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
      qIndicatorEl.style.top = `${indTop}px`;
      qIndicatorEl.style.height = `${indHeight}px`;
      qIndicatorEl.style.opacity = '1';
      qIndicatorEl.style.transform = `translate3d(${indLeft.toFixed(2)}px, 0, 0)`;
      qIndicatorEl.style.width = `${indWidth.toFixed(2)}px`;

      // 2. Cor do texto fixa em todas as pílulas
      for (let i = 0; i < qPillEls.length; i++) {
        const dist = Math.abs(clamped - i);
        const el = qPillEls[i];
        if (el.style.color) el.style.color = '';
        el.classList.toggle('is-indicator-covered', Math.max(0, 1 - dist) > 0.5);
      }

      // 3. Rolagem contínua da barra de pílulas (centraliza a pílula ativa interpolada)
      if (!qUserDraggingRail) {
        const viewW = qRailEl.clientWidth || 0;
        const maxScroll = Math.max(0, qRailEl.scrollWidth - viewW);
        if (maxScroll > 0) {
          const centerCur = m0.left + (m0.width / 2);
          const centerNext = m1.left + (m1.width / 2);
          const center = centerCur + (centerNext - centerCur) * frac;
          const targetOffset = Math.max(0, Math.min(maxScroll, center - (viewW / 2)));
          qRailEl.scrollLeft = targetOffset;
        }
      }
    }

    function refreshQMetrics(retryCount) {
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
      if (qPillMetrics.length > 0 && (!qPillMetrics[0].width || !qPillMetrics[0].height) && attempt < 6) {
        qMetricsRetryRafId = requestAnimationFrame(() => {
          qMetricsRetryRafId = null;
          refreshQMetrics(attempt + 1);
        });
        return;
      }
      qLastAppliedFloat = -1;
      if (qSwiper) {
        qSwiper.update();
        applyQPageFloat(readQPageFloat(), true);
      }
    }

    function stopQAnimRaf() {
      if (qAnimRafId) {
        cancelAnimationFrame(qAnimRafId);
        qAnimRafId = null;
      }
    }

    function startQAnimRaf(onDone) {
      stopQAnimRaf();
      const startedAt = performance.now();
      const tick = () => {
        if (!qSwiper) {
          qAnimRafId = null;
          return;
        }
        applyQPageFloat(readQPageFloat(), false);
        const elapsed = performance.now() - startedAt;
        if (qSwiper.animating || (onDone && elapsed < 340)) {
          qAnimRafId = requestAnimationFrame(tick);
        } else {
          qAnimRafId = null;
          applyQPageFloat(qSwiper.activeIndex, true);
          if (onDone) {
            const cb = onDone;
            onDone = null;
            cb();
          }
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
      stopQAnimRaf();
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
          speed: 300,
          followFinger: true,
          longSwipes: true,
          longSwipesRatio: 0.3,
          shortSwipes: true,
          shortSwipesMs: 300,
          resistance: true,
          resistanceRatio: 0,
          threshold: 8,
          touchAngle: 35,
          simulateTouch: true,
          nested: true,
          preventClicks: false,
          preventClicksPropagation: false,
          touchStartPreventDefault: false,
          noSwiping: true,
          noSwipingSelector: '.queue-source-tabs, input, textarea, select, button.queue-add-btn, button.queue-add-all-pl-btn, [data-queue-add], [data-queue-add-all-pl]',
          on: {
            setTranslate: function (_sw, translate) {
              const slideW = this.width || (host ? host.clientWidth : 1) || 1;
              const maxIdx = Math.max(0, qTabs.length - 1);
              const raw = (this.rtlTranslate ? translate : -translate) / slideW;
              applyQPageFloat(Math.max(0, Math.min(maxIdx, raw)), false);
            },
            transitionStart: function () {
              startQAnimRaf();
            },
            transitionEnd: function () {
              stopQAnimRaf();
              applyQPageFloat(this.activeIndex, true);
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

      refreshQMetrics(0);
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
      qIsProgrammatic = true;
      qSwiper.slideTo(idx, instant ? 0 : 300, false);
      qIsProgrammatic = false;
      if (instant) {
        applyQPageFloat(idx, true);
        if (typeof onTransitionDone === 'function') onTransitionDone(tabKey);
      } else {
        startQAnimRaf(() => {
          if (qActiveTab === tabKey && typeof onTransitionDone === 'function') {
            onTransitionDone(tabKey);
          }
        });
      }
      return true;
    }

    function preloadQNeighbors(buildPreviewHtml, extraIndices) {
      if (!qSwiper || typeof buildPreviewHtml !== 'function') return;
      if (qPreloadTimer) {
        clearTimeout(qPreloadTimer);
        qPreloadTimer = null;
      }
      const runPreload = () => {
        qPreloadTimer = null;
        if (!qSwiper) return;
        const idx = qSwiper.activeIndex;
        const idxSet = new Set([idx - 1, idx + 1]);
        if (Array.isArray(extraIndices)) {
          extraIndices.forEach(i => idxSet.add(i));
        }
        idxSet.forEach((nIdx) => {
          if (nIdx < 0 || nIdx >= qTabs.length || nIdx === idx) return;
          const tabKey = qTabs[nIdx];
          const slide = getQSlideEl(tabKey);
          if (!slide) return;
          try {
            const html = buildPreviewHtml(tabKey);
            if (typeof html === 'string') {
              const cleaned = stripIds(html);
              if (slide.dataset.lastPreviewKey !== cleaned) {
                slide.dataset.lastPreviewKey = cleaned;
                slide.innerHTML = cleaned;
                restoreQScroll(tabKey);
              }
            }
          } catch (_) {}
        });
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

  // Cabeçalho colapsável 100% na GPU via CSS scroll-timeline + timeline-scope (zero JS durante o scroll em Chrome/WebView 116+),
  // com fallback leve (sem reflow, sem CSS var na raiz) para navegadores antigos.
  (function initCollapsibleHomeHeader() {
    const supportsScrollTimeline = (typeof CSS !== 'undefined' && typeof CSS.supports === 'function')
      && CSS.supports('timeline-scope', '--home-slide-scroll')
      && CSS.supports('animation-timeline', '--home-slide-scroll');

    let collapsePx = 0;
    let isHeaderCollapsed = false;
    let maxH = 48;
    let snapTimer = null;
    let activeSlideRef = null;

    const measureHeaderMetrics = () => {
      const hv = document.getElementById('home-view');
      if (!hv || hv.classList.contains('is-stage-home')) return maxH;
      const hdrEl = hv.querySelector('.home-header');
      const tabsEl = document.getElementById('style-tabs');
      const topEl = hv.querySelector('.home-header .header-top');
      if (!hdrEl) return maxH;
      const hdrPadTop = parseFloat(window.getComputedStyle(hdrEl).paddingTop) || 0;
      let measured = 0;
      if (tabsEl && tabsEl.offsetTop > hdrPadTop) {
        measured = Math.round(tabsEl.offsetTop - hdrPadTop);
      } else if (topEl && topEl.offsetHeight > 0) {
        measured = Math.round(topEl.offsetHeight);
      }
      if (measured >= 30 && measured <= 120) {
        maxH = measured;
        hv.style.setProperty('--home-hdr-max', `${maxH}px`);
        hv.style.setProperty('--home-hdr-pad-top', `${Math.round(hdrPadTop)}px`);
      }
      return maxH;
    };

    const setFallbackCollapse = (hv, val, animate) => {
      const clamped = Math.max(0, Math.min(maxH, val));
      collapsePx = clamped;
      if (supportsScrollTimeline) return;
      const hdrEl = hv.querySelector('.home-header');
      if (!hdrEl) return;
      if (animate) {
        hv.classList.add('is-hdr-animating');
        if (snapTimer) clearTimeout(snapTimer);
        snapTimer = setTimeout(() => {
          hv.classList.remove('is-hdr-animating');
          snapTimer = null;
        }, 220);
      } else {
        if (snapTimer) { clearTimeout(snapTimer); snapTimer = null; }
        hv.classList.remove('is-hdr-animating');
      }
      hdrEl.style.transform = `translate3d(0, ${(-clamped).toFixed(1)}px, 0)`;
    };

    const markActiveScrollSlide = (slideEl) => {
      const host = document.getElementById('home-content');
      if (host) {
        const slides = host.querySelectorAll('.home-pager-slide.is-active-scroll-slide');
        for (let i = 0; i < slides.length; i++) {
          if (slides[i] !== slideEl) slides[i].classList.remove('is-active-scroll-slide');
        }
      }
      if (slideEl) {
        slideEl.classList.add('is-active-scroll-slide');
        activeSlideRef = slideEl;
      }
    };

    window._cmBindActiveHeaderSlide = (slideEl) => {
      const hv = document.getElementById('home-view');
      if (!hv || hv.classList.contains('is-stage-home')) return;
      measureHeaderMetrics();
      if (slideEl) {
        markActiveScrollSlide(slideEl);
        const st = Math.max(0, slideEl.scrollTop || 0);
        setFallbackCollapse(hv, Math.min(maxH, st), false);
      }
    };

    const onScrollCapture = (e) => {
      const target = e.target;
      if (!target || !target.classList || !target.classList.contains('home-pager-slide')) return;
      if (activeSlideRef && target !== activeSlideRef) {
        if (window.homePager && window.homePager.getActiveSlide && window.homePager.getActiveSlide() !== target) return;
        markActiveScrollSlide(target);
      }
      const st = Math.max(0, target.scrollTop || 0);
      const next = Math.min(maxH, st);
      if (next >= maxH - 2) isHeaderCollapsed = true;
      else if (next <= 2) isHeaderCollapsed = false;
      const hv = document.getElementById('home-view');
      if (hv && hv.classList.contains('is-hdr-forced-collapsed')) {
        hv.classList.remove('is-hdr-forced-collapsed');
      }
      if (supportsScrollTimeline) {
        collapsePx = next;
        return;
      }
      if (!hv || hv.classList.contains('is-stage-home') || hv.classList.contains('view-hidden')) return;
      if (Math.abs(next - collapsePx) > 0.1) {
        setFallbackCollapse(hv, next, false);
      }
    };

    // Ao deslizar ou tocar em outra pílula, mantém o cabeçalho no mesmo estado (oculto ou expandido)
    window._cmSyncHomeHeaderForSlide = (slideEl) => {
      const hv = document.getElementById('home-view');
      if (!hv || hv.classList.contains('is-stage-home') || !slideEl) return;
      measureHeaderMetrics();
      const tabKey = slideEl.dataset ? slideEl.dataset.pagerTab : '';
      const maxScroll = Math.max(0, (slideEl.scrollHeight || 0) - (slideEl.clientHeight || 0));
      if (isHeaderCollapsed) {
        if (maxScroll >= maxH) {
          hv.classList.remove('is-hdr-forced-collapsed');
          if (slideEl.scrollTop < maxH) {
            slideEl.scrollTop = maxH;
            if (tabKey) scrollPositions[tabKey] = maxH;
          }
          collapsePx = maxH;
        } else {
          // Pílula curta (não rolável): mantém cabeçalho oculto sem perder o estado ao passar para a próxima pílula
          hv.classList.add('is-hdr-forced-collapsed');
          collapsePx = maxH;
        }
      } else {
        hv.classList.remove('is-hdr-forced-collapsed');
        if (slideEl.scrollTop > 0) {
          slideEl.scrollTop = 0;
          if (tabKey) scrollPositions[tabKey] = 0;
        }
        collapsePx = 0;
      }
      markActiveScrollSlide(slideEl);
      if (!supportsScrollTimeline) {
        setFallbackCollapse(hv, collapsePx, true);
      }
    };

    document.addEventListener('scroll', onScrollCapture, { capture: true, passive: true });
    window.addEventListener('resize', () => {
      measureHeaderMetrics();
    }, { passive: true });
    requestAnimationFrame(measureHeaderMetrics);
    setTimeout(measureHeaderMetrics, 250);
  })();
})();
