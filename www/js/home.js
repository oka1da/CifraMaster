    // DRAWER
    function openSideDrawer() {
      const dr = $('side-drawer');
      if (dr && dr.classList.contains('open')) return;
      dr.classList.add('open');
      $('drawer-backdrop').classList.add('open');
      if (typeof syncMetronomeReaderBars === 'function') syncMetronomeReaderBars();
      pushNav('drawer');
    }
    function closeSideDrawer(skipHistory) {
      const dr = $('side-drawer');
      const wasOpen = !!(dr && dr.classList.contains('open'));
      if (dr) dr.classList.remove('open');
      if ($('drawer-backdrop')) $('drawer-backdrop').classList.remove('open');
      if (typeof syncMetronomeReaderBars === 'function') syncMetronomeReaderBars();
      if (!wasOpen) return;
      if (skipHistory === 'replace') {
        if (typeof markNavReplace === 'function') markNavReplace('drawer');
        return;
      }
      if (skipHistory !== true) popNav('drawer');
    }

    // HOME RENDERING
    function appendCustomTabToHomeOrder(tabKey) {
      const prefs = state.homePrefs || (typeof loadHomePrefs === 'function' ? loadHomePrefs() : {});
      const currentOrder = Array.isArray(prefs.tabsOrder) ? prefs.tabsOrder : [];
      const tabsOrder = typeof sanitizeHomeTabsOrder === 'function'
        ? sanitizeHomeTabsOrder(currentOrder, state.customTabs)
        : currentOrder;
      state.homePrefs = Object.assign({}, prefs, {
        tabsOrder: tabsOrder.filter(key => key !== tabKey).concat(tabKey)
      });
      if (typeof saveHomePrefs === 'function') saveHomePrefs(false);
    }

    function getStylesList() {
      const set = new Set(state.songs.map(s => (s.style || 'Outros').trim()));
      return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'));
    }

    function updateStyleDatalist() {
      const dl = $('styles-datalist');
      dl.innerHTML = getStylesList().map(st => `<option value="${escapeHtml(st)}"></option>`).join('');
    }

    function syncHomeCustomTabFabPortal(contentEl) {
      const homeView = $('home-view');
      if (!homeView) return;
      homeView.querySelectorAll(':scope > .home-custom-tab-fab-portal').forEach(fab => fab.remove());
      const activeKey = String(state.activeTab || '');
      if (!activeKey.startsWith('custom:')) return;
      const cTab = (Array.isArray(state.customTabs) ? state.customTabs : []).find(t => t && ('custom:' + t.id) === activeKey);
      if (!cTab) return;
      const hasSongs = Array.isArray(cTab.songIds) && cTab.songIds.some(id => state.songs.some(s => s.id === id));
      const hasPls = Array.isArray(cTab.playlistIds) && cTab.playlistIds.some(id => state.playlists.some(p => p.id === id));
      if (hasSongs || hasPls) return;
      const fab = contentEl && contentEl.querySelector('.home-custom-tab-empty-actions');
      if (!fab) return;
      fab.classList.add('home-custom-tab-fab-portal');
      homeView.appendChild(fab);
    }

    let _lastFixedToolbarTab = null;
    // Session-only navigation memory; each pill owns its filters and subview.
    const homeTabContexts = Object.create(null);

    function getHomeTabContext(tab) {
      return homeTabContexts[tab] || { group: null, query: '', style: null, searching: false };
    }

    function getHomeScrollKey(tab, group = state.homeGroupFilter) {
      return JSON.stringify([tab, group || null]);
    }

    function rememberHomeTabContext() {
      const hv = $('home-view');
      homeTabContexts[state.activeTab] = {
        group: state.homeGroupFilter || null,
        query: state.homeGroupSearchQuery || '',
        style: state.selectedHomeStyle || null,
        searching: !!(hv && hv.classList.contains('is-pill-searching'))
      };
    }

    function applyHomeTabContext(tab) {
      const ctx = getHomeTabContext(tab);
      state.activeTab = tab;
      state.homeGroupFilter = ctx.group;
      state.homeGroupSearchQuery = ctx.query;
      state.selectedHomeStyle = ctx.style;
    }

    function syncHomeTabSearchUI() {
      const hv = $('home-view');
      const inp = $('home-pill-song-search');
      const searching = state.activeTab !== 'Todas' && (getHomeTabContext(state.activeTab).searching || !!state.homeGroupSearchQuery);
      if (hv) hv.classList.toggle('is-pill-searching', searching);
      if (inp) {
        if (document.activeElement === inp) inp.blur();
        inp.value = state.homeGroupSearchQuery || '';
      }
    }

    function activateHomeTab(tab, skipHistory = false) {
      if (tab === state.activeTab) return false;
      rememberHomeTabContext();
      applyHomeTabContext(tab);
      syncHomeTabSearchUI();
      if (!skipHistory && typeof syncHomePillNavigation === 'function') syncHomePillNavigation();
      return true;
    }

    function scrollHomeToTop() {
      const pager = window.homePager;
      const scroller = pager && pager.isActive() ? pager.getActiveSlide() : $('home-content');
      if (scroller) {
        const behavior = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
        try { scroller.scrollTo({ top: 0, behavior }); } catch (_) { scroller.scrollTop = 0; }
      }
    }

    const homePillActionHandlers = new WeakMap();
    let pillActionsScope = null;
    let pillActionsToolbar = null;
    let pillActionPairs = [];
    let pillActionsDocked = false;
    let pillActionsPastTitle = false;

    function setDockedPillActions(docked) {
      const hv = $('home-view');
      const slot = $('home-header-pill-extra-actions');
      const next = !!(docked && pillActionPairs.length);
      if (next === pillActionsDocked) return;
      if (hv) hv.classList.toggle('has-docked-pill-actions', next);
      if (slot) slot.setAttribute('aria-hidden', String(!next));
      if (pillActionsToolbar) pillActionsToolbar.classList.toggle('is-home-pill-actions-docked', next);
      pillActionPairs.forEach(({ source, proxy, tabIndex }) => {
        source.tabIndex = next ? -1 : tabIndex;
        source.setAttribute('aria-hidden', String(next));
        proxy.tabIndex = next ? 0 : -1;
      });
      pillActionsDocked = next;
    }

    function syncPillActionsOnScroll(scroller) {
      const hv = $('home-view');
      if (!hv || !scroller || scroller !== pillActionsScope || !pillActionsToolbar ||
          !pillActionsToolbar.isConnected || state.activeTab === 'Todas' ||
          (scroller.dataset.pagerTab && scroller.dataset.pagerTab !== state.activeTab)) {
        pillActionsPastTitle = false;
        setDockedPillActions(false);
        return;
      }
      // A small hysteresis prevents flashing when the list rests on the fade edge.
      const remaining = pillActionsToolbar.getBoundingClientRect().bottom - scroller.getBoundingClientRect().top;
      pillActionsPastTitle = scroller.scrollTop > 0 && (pillActionsPastTitle ? remaining < 36 : remaining <= 16);
      setDockedPillActions(pillActionsPastTitle && !hv.classList.contains('is-pill-searching') &&
        !hv.classList.contains('is-repertoire-searching') && !hv.classList.contains('is-stage-home'));
    }
    window._cmSyncPillActionsOnScroll = syncPillActionsOnScroll;

    function syncHeaderPillActions(scopeEl, toolbar) {
      const slot = $('home-header-pill-extra-actions');
      if (!slot) return;
      if (scopeEl === pillActionsScope && toolbar === pillActionsToolbar && pillActionPairs.length) {
        syncPillActionsOnScroll(scopeEl);
        return;
      }
      setDockedPillActions(false);
      pillActionsPastTitle = false;
      pillActionsScope = scopeEl || null;
      pillActionsToolbar = toolbar || null;
      pillActionPairs = [];
      slot.replaceChildren();
      if (!toolbar || state.activeTab === 'Todas' || state.stageMode) return;
      const sources = [
        toolbar.querySelector('[data-pill-sort-toggle]'),
        toolbar.querySelector('.home-pill-kebab-btn:not(.home-pill-sort-btn)')
      ];
      sources.forEach(source => {
        const handler = source && homePillActionHandlers.get(source);
        if (!handler) return; // Neighbor previews do not own live menu handlers.
        const proxy = source.cloneNode(true);
        proxy.removeAttribute('id');
        proxy.removeAttribute('data-pill-sort-toggle');
        proxy.removeAttribute('aria-hidden');
        proxy.setAttribute('aria-expanded', 'false');
        proxy.tabIndex = -1;
        proxy.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          if (pillActionsDocked && source.isConnected) handler(proxy);
        });
        pillActionPairs.push({ source, proxy, tabIndex: source.tabIndex });
        slot.appendChild(proxy);
      });
      syncPillActionsOnScroll(scopeEl);
    }

    let _headerPillSearchBound = false;

    function openHeaderPillSearch() {
      const hv = $('home-view');
      const inp = $('home-pill-song-search');
      if (!hv || !inp) return;
      const wasOpen = hv.classList.contains('is-pill-searching');
      hv.classList.add('is-pill-searching');
      syncPillActionsOnScroll(pillActionsScope);
      if (!wasOpen && typeof syncHomePillNavigation === 'function') {
        syncHomePillNavigation();
      }
      if (document.activeElement !== inp) {
        inp.focus({ preventScroll: true });
      }
    }

    function closeHeaderPillSearch(skipHistory) {
      const hv = $('home-view');
      const inp = $('home-pill-song-search');
      if (!hv) return;
      if (homeVoiceButton && homeVoiceButton.closest('#home-header-pill-bar')) stopHomeVoiceSearch();
      const wasOpen = hv.classList.contains('is-pill-searching');
      hv.classList.remove('is-pill-searching');
      syncPillActionsOnScroll(pillActionsScope);
      if (inp && document.activeElement === inp) inp.blur();
      const hadQuery = !!(state.homeGroupSearchQuery && String(state.homeGroupSearchQuery).length > 0);
      if (hadQuery) {
        state.homeGroupSearchQuery = '';
        if (inp) inp.value = '';
        if (typeof renderHome === 'function') renderHome({ skipEntryAnim: true });
      }
      if (wasOpen && !skipHistory && typeof syncHomePillNavigation === 'function') {
        syncHomePillNavigation();
      }
    }
    window.openHeaderPillSearch = openHeaderPillSearch;
    window.closeHeaderPillSearch = closeHeaderPillSearch;

    let homeVoiceRecognition = null;
    let homeVoiceButton = null;
    let homeVoiceRequestId = 0;
    let homeVoiceModelReady = false;
    let homeVoiceModelProbeError = null;

    function setHomeVoiceButtonState(button, listening, label) {
      if (!button) return;
      button.classList.toggle('is-listening', listening);
      button.setAttribute('aria-pressed', String(listening));
      button.setAttribute('aria-label', label);
      button.title = label;
    }

    function stopHomeVoiceSearch() {
      if (homeVoiceRecognition) {
        homeVoiceRecognition.stop();
      }
    }

    async function startHomeVoiceSearch(input, button) {
      const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!Recognition || !Recognition.prototype ||
          !('processLocally' in Recognition.prototype) ||
          typeof Recognition.available !== 'function' ||
          typeof Recognition.install !== 'function') {
        showToast('A pesquisa por voz local não está disponível neste aparelho ou navegador.', 'error');
        return;
      }

      if (homeVoiceButton === button && !homeVoiceRecognition) {
        homeVoiceRequestId++;
        homeVoiceButton = null;
        setHomeVoiceButtonState(button, false, 'Pesquisar por voz no aparelho');
        return;
      }
      if (homeVoiceRecognition) {
        if (homeVoiceButton === button) {
          stopHomeVoiceSearch();
          return;
        }
        stopHomeVoiceSearch();
        homeVoiceRecognition = null;
        if (homeVoiceButton) {
          setHomeVoiceButtonState(homeVoiceButton, false, 'Pesquisar por voz no aparelho');
        }
        homeVoiceButton = null;
      }

      if (homeVoiceButton && homeVoiceButton !== button) {
        setHomeVoiceButtonState(homeVoiceButton, false, 'Pesquisar por voz no aparelho');
      }
      const requestId = ++homeVoiceRequestId;
      homeVoiceButton = button;
      setHomeVoiceButtonState(button, true, 'Preparando pesquisa por voz local');

      try {
        const options = { langs: ['pt-BR'], processLocally: true };
        if (!homeVoiceModelReady) {
          showToast('Preparando reconhecimento de voz no aparelho…', 'info');
          const installedPromise = Recognition.install({ langs: ['pt-BR'] });
          const installed = await installedPromise;
          if (installed) homeVoiceModelReady = true;
          if (requestId !== homeVoiceRequestId) return;
          if (!installed) {
            const availability = await Recognition.available(options);
            if (requestId !== homeVoiceRequestId) return;
            if (availability !== 'available') {
              throw new Error('O pacote de voz em português não pôde ser instalado.');
            }
            homeVoiceModelReady = true;
          }
          homeVoiceModelProbeError = null;
          homeVoiceButton = null;
          setHomeVoiceButtonState(button, false, 'Pesquisar por voz no aparelho');
          showToast('Reconhecimento local pronto. Toque novamente para iniciar a busca por voz.', 'success');
          return;
        }

        const recognition = new Recognition();
        recognition.lang = 'pt-BR';
        recognition.processLocally = true;
        recognition.interimResults = false;
        recognition.maxAlternatives = 1;
        recognition.onresult = (event) => {
          const transcript = Array.from(event.results || [])
            .filter(result => result.isFinal)
            .map(result => result[0] && result[0].transcript)
            .filter(Boolean)
            .join(' ')
            .trim();
          if (!transcript || !input.isConnected) return;
          input.value = transcript;
          input.dispatchEvent(new Event('input', { bubbles: true }));
        };
        recognition.onerror = (event) => {
          if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
            showToast('Permita o acesso ao microfone para pesquisar por voz.', 'error');
          } else if (event.error === 'no-speech') {
            showToast('Nenhuma fala foi detectada. Tente novamente.', 'error');
          } else if (event.error !== 'aborted') {
            showToast('Não foi possível concluir a pesquisa por voz local.', 'error');
          }
        };
        recognition.onend = () => {
          if (homeVoiceRecognition !== recognition) return;
          homeVoiceRecognition = null;
          setHomeVoiceButtonState(button, false, 'Pesquisar por voz no aparelho');
          homeVoiceButton = null;
        };
        homeVoiceRecognition = recognition;
        setHomeVoiceButtonState(button, true, 'Parar pesquisa por voz');
        recognition.start();
      } catch (error) {
        if (requestId !== homeVoiceRequestId) return;
        homeVoiceRecognition = null;
        homeVoiceButton = null;
        setHomeVoiceButtonState(button, false, 'Pesquisar por voz no aparelho');
        const message = (error && error.message) || (homeVoiceModelProbeError && homeVoiceModelProbeError.message) ||
          'Não foi possível iniciar a pesquisa por voz local.';
        homeVoiceModelProbeError = null;
        showToast(message, 'error');
      }
    }

    function ensurePillVoiceSearchButtons(root) {
      if (!root) return;
      const bars = [];
      if (root.nodeType === 1 && root.matches('.home-pill-song-search')) bars.push(root);
      if (root.querySelectorAll) bars.push(...root.querySelectorAll('.home-pill-song-search'));
      bars.forEach(bar => {
        if (bar.querySelector('.home-voice-search-btn')) return;
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'home-voice-search-btn';
        button.setAttribute('title', 'Pesquisar por voz no aparelho');
        button.setAttribute('aria-label', 'Pesquisar por voz no aparelho');
        button.setAttribute('aria-pressed', 'false');
        button.innerHTML = '<svg class="ico-svg" viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3m-4 0h8"/></svg>';
        bar.appendChild(button);
      });
    }

    function ensureHomeVoiceSearchBound() {
      if (window._cmHomeVoiceSearchBound) return;
      window._cmHomeVoiceSearchBound = true;
      const home = $('home-view') || document.body;
      ensurePillVoiceSearchButtons(home);
      const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (Recognition && typeof Recognition.available === 'function') {
        try {
          Recognition.available({ langs: ['pt-BR'], processLocally: true })
            .then(status => {
              if (!homeVoiceModelReady) homeVoiceModelReady = status === 'available';
              if (homeVoiceModelReady) homeVoiceModelProbeError = null;
            })
            .catch(error => { homeVoiceModelProbeError = error; });
        } catch (error) {
          homeVoiceModelProbeError = error;
        }
      }
      if (window.MutationObserver && home) {
        const observer = new MutationObserver(records => {
          records.forEach(record => record.addedNodes.forEach(node => {
            if (node.nodeType === 1) ensurePillVoiceSearchButtons(node);
          }));
        });
        observer.observe(home, { childList: true, subtree: true });
      }
      document.addEventListener('click', (event) => {
        const button = event.target.closest('.home-voice-search-btn');
        if (!button) return;
        event.preventDefault();
        event.stopPropagation();
        const searchBar = button.closest('#home-header-pill-bar, .home-pill-song-search, .search-box');
        const input = searchBar && searchBar.querySelector('input[type="search"]');
        if (!input) {
          showToast('A barra de pesquisa por voz não está disponível.', 'error');
          return;
        }
        if (button === homeVoiceButton && homeVoiceRecognition) {
          stopHomeVoiceSearch();
          return;
        }
        startHomeVoiceSearch(input, button);
      }, true);
    }

    function ensureHeaderPillSearchBound() {
      if (_headerPillSearchBound) return;
      const pillBar = $('home-header-pill-bar');
      const cancelBtn = $('btn-header-pill-search-cancel');
      const inp = $('home-pill-song-search');
      if (!pillBar || !cancelBtn || !inp) return;
      _headerPillSearchBound = true;
      ensureHomeVoiceSearchBound();

      pillBar.addEventListener('click', (e) => {
        if (e.target.closest('#home-header-pill-extra-actions, #btn-header-pill-search-cancel')) return;
        openHeaderPillSearch();
      });
      inp.addEventListener('focus', () => {
        openHeaderPillSearch();
      });
      cancelBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        closeHeaderPillSearch(false);
      });
      inp.addEventListener('input', () => {
        const value = inp.value;
        const selectionStart = inp.selectionStart;
        const selectionEnd = inp.selectionEnd;
        state.homeGroupSearchQuery = value;
        if (typeof renderHome === 'function') renderHome({ skipEntryAnim: true });
        if (document.activeElement !== inp) inp.focus({ preventScroll: true });
        if (Number.isInteger(selectionStart) && Number.isInteger(selectionEnd)) {
          try { inp.setSelectionRange(selectionStart, selectionEnd); } catch (_) {}
        }
      });
      inp.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          closeHeaderPillSearch(false);
        }
      });
    }

    function syncHomeFixedPillToolbar(scopeEl) {
      ensureHeaderPillSearchBound();
      const slot = $('home-fixed-pill-toolbar');
      if (slot) {
        slot.replaceChildren();
        slot.classList.add('view-hidden');
      }
      const hv = $('home-view');
      const pillSearchInput = $('home-pill-song-search');
      const currentTab = (scopeEl && scopeEl.dataset && scopeEl.dataset.pagerTab) || state.activeTab || 'Todas';
      const isPillTab = currentTab !== 'Todas';

      // The pager may prepare a different slide before activation commits.
      // Only activation changes the saved search state; early toolbar sync must not clear it.

      if (hv) hv.classList.toggle('is-pill-tab-active', isPillTab);
      const ytHeader = $('home-yt-header');
      if (ytHeader && !window.homePager?.isActive()) {
        ytHeader.style.setProperty('--pill-hdr-p', isPillTab ? '1' : '0');
      }
      _lastFixedToolbarTab = currentTab;

      const toolbar = scopeEl && scopeEl.querySelector('.home-pill-toolbar');
      syncHeaderPillActions(scopeEl, isPillTab ? toolbar : null);
      if (isPillTab && toolbar) {
        const searchCarrier = toolbar.querySelector('.home-pill-section-row, .home-pill-song-search');
        if (searchCarrier && pillSearchInput) {
          const ph = searchCarrier.dataset.pillSearchPlaceholder || 'Buscar músicas';
          const ar = searchCarrier.dataset.pillSearchAria || ph;
          pillSearchInput.placeholder = ph;
          pillSearchInput.setAttribute('aria-label', ar);
          if (document.activeElement !== pillSearchInput) {
            pillSearchInput.value = (currentTab === state.activeTab ? state.homeGroupSearchQuery : getHomeTabContext(currentTab).query) || '';
          }
        }
      }
    }
    window._cmSyncFixedToolbarEarly = syncHomeFixedPillToolbar;

    // Uma apresentação comum para metadados de músicas nos seletores de adição.
    function renderSongSecondaryLineHtml(song, opts = {}) {
      const artist = String(song.artist || 'Artista');
      const capo = Math.floor(Number(song.capo) || 0);
      const tuning = opts.showTuning !== false && song.tuning && typeof getSongTuningMeta === 'function'
        ? getSongTuningMeta(song.tuning) : null;
      const key = String(opts.key || song.key || 'C');
      const part = (value, kind, label = '') =>
        `<span class="cm-song-inline-part ${kind}"${label ? ` aria-label="${escapeHtml(label)}"` : ''}><span class="cm-song-inline-sep" aria-hidden="true">·</span><span class="cm-song-inline-value">${escapeHtml(value)}</span></span>`;
      const parts = [];
      if (opts.showCapo !== false && capo > 0) parts.push(part(`Capo ${capo}ª`, 'is-capo', `Capotraste casa ${capo}`));
      parts.push(part(key, 'is-key', `Tom ${key}`));
      if (tuning && tuning.id && tuning.shortLabel) parts.push(part(tuning.shortLabel, 'is-optional', `Afinação ${tuning.shortLabel}`));
      for (const extra of opts.extras || []) {
        if (extra) parts.push(part(String(extra), 'is-optional'));
      }
      return `<span class="cm-song-inline-details"><span class="cm-song-inline-artist ${escapeHtml(opts.artistClass || '')}">${escapeHtml(artist)}</span>${parts.join('')}</span>`;
    }

    function renderHome(opts) {
      updateStyleDatalist();
      const songPlaylistMap = new Map();
      state.playlists.forEach(pl => {
        (pl.songIds || []).forEach(id => {
          if (!songPlaylistMap.has(id)) songPlaylistMap.set(id, pl.name);
        });
      });
      const homeSongs = state.songs.filter(s => !songPlaylistMap.has(s.id));
      const hp = state.homePrefs || { showRecent: true, recentDefaultCount: 4, recentExpandedLimit: 10, showStyleTabs: true, showStageBtn: true, playlistsLimit: 3, looseSongsLimit: 3, sortMode: 'freq' };
      const isStageHome = !!state.stageMode;
      const homeViewEl = $('home-view');
      if (homeViewEl) homeViewEl.classList.toggle('is-stage-home', isStageHome);
      if (document.body) document.body.classList.toggle('stage-home-active', isStageHome);
      const headerStagePill = $('header-stage-pill');
      if (headerStagePill) {
        headerStagePill.classList.toggle('view-hidden', !isStageHome && hp.showStageBtn === false);
      }
      const allStyles = Array.from(new Set(state.songs.map(s => (s.style || 'Outros').trim()).filter(Boolean)))
        .sort((a, b) => {
          if (hp.sortMode === 'alpha') return a.localeCompare(b, 'pt-BR');
          const ua = state.styleUsage[a] || { count: 0, lastUsed: 0 };
          const ub = state.styleUsage[b] || { count: 0, lastUsed: 0 };
          if ((ub.count || 0) !== (ua.count || 0)) return (ub.count || 0) - (ua.count || 0);
          if ((ub.lastUsed || 0) !== (ua.lastUsed || 0)) return (ub.lastUsed || 0) - (ua.lastUsed || 0);
          return a.localeCompare(b, 'pt-BR');
        });

      const tabsEl = opts && opts._previewOnly ? null : $('style-tabs');
      if (tabsEl) tabsEl.classList.toggle('view-hidden', isStageHome || !hp.showStyleTabs);
      const CATEGORY_TABS = ['Estilo', 'Afinação', 'Tom', 'Artista'];
      const isPillsGrid2 = !isStageHome && state.activeTab === 'Todas' && hp.playlistsCardStyle === 'grid2';
      const getPillsLayoutIcon = (g2) => g2
        ? `<svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><line x1="4" y1="6" x2="20" y2="6"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="18" x2="20" y2="18"/></svg>`
        : `<svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="7.5" height="7" rx="1.5"/><rect x="13.5" y="4" width="7.5" height="7" rx="1.5"/><rect x="3" y="13" width="7.5" height="7" rx="1.5"/><rect x="13.5" y="13" width="7.5" height="7" rx="1.5"/></svg>`;
      const renderPillsLayoutToggleBtn = (extraAttrs) => (state.activeTab === 'Todas' ? `
        <button type="button" class="hub-pl-layout-toggle-btn" ${extraAttrs || ''} data-pills-layout-toggle="1" title="${isPillsGrid2 ? 'Exibir em lista' : 'Exibir em 2 colunas'}" aria-label="${isPillsGrid2 ? 'Exibir em lista' : 'Exibir em 2 colunas'}">
          ${getPillsLayoutIcon(isPillsGrid2)}
        </button>` : '');

      const PILL_SORTS_STORAGE_KEY = 'ciframaster_pill_sorts_v1';
      if (!state.pillSorts || typeof state.pillSorts !== 'object') {
        try {
          state.pillSorts = JSON.parse(localStorage.getItem(PILL_SORTS_STORAGE_KEY) || '{}') || {};
        } catch (_) {
          state.pillSorts = {};
        }
      }
      const getPillSort = (pillKey, fallback) => String(state.pillSorts[pillKey] || fallback || 'az');
      const CHROMATIC_KEY_ORDER = ['C', 'C#', 'DB', 'D', 'D#', 'EB', 'E', 'F', 'F#', 'GB', 'G', 'G#', 'AB', 'A', 'A#', 'BB', 'B'];
      const getChromaticRank = (k) => {
        const m = String(k || '').trim().toUpperCase().match(/^([A-G][#B]?)/);
        if (!m) return 999;
        const idx = CHROMATIC_KEY_ORDER.indexOf(m[1]);
        return idx >= 0 ? idx : 999;
      };
      const _recentIdsForSort = (typeof loadRecentSongIds === 'function') ? loadRecentSongIds() : [];
      const _recentRankForSort = new Map(_recentIdsForSort.map((id, i) => [String(id), i]));
      const sortSongsByMode = (arr, mode) => [...arr].sort((a, b) => {
        if (mode === 'freq') {
          const fa = Number(a.playCount || a.views || 0);
          const fb = Number(b.playCount || b.views || 0);
          if (fb !== fa) return fb - fa;
          const ra = _recentRankForSort.has(String(a.id)) ? _recentRankForSort.get(String(a.id)) : 99999;
          const rb = _recentRankForSort.has(String(b.id)) ? _recentRankForSort.get(String(b.id)) : 99999;
          if (ra !== rb) return ra - rb;
        } else if (mode === 'recent') {
          const ra = _recentRankForSort.has(String(a.id)) ? _recentRankForSort.get(String(a.id)) : 99999;
          const rb = _recentRankForSort.has(String(b.id)) ? _recentRankForSort.get(String(b.id)) : 99999;
          if (ra !== rb) return ra - rb;
          const ta = Number(a.updatedAt || a.createdAt || 0);
          const tb = Number(b.updatedAt || b.createdAt || 0);
          if (tb !== ta) return tb - ta;
        } else if (mode === 'artist') {
          const cmp = (a.artist || 'ZZZ').localeCompare(b.artist || 'ZZZ', 'pt-BR');
          if (cmp !== 0) return cmp;
        } else if (mode === 'key') {
          const ka = getChromaticRank(a.key);
          const kb = getChromaticRank(b.key);
          if (ka !== kb) return ka - kb;
          const kc = String(a.key || '').localeCompare(String(b.key || ''), 'pt-BR');
          if (kc !== 0) return kc;
        } else if (mode === 'capo') {
          const ca = Number(a.capo || 0);
          const cb = Number(b.capo || 0);
          if (ca !== cb) return ca - cb;
        } else if (mode === 'za') {
          return (b.title || '').localeCompare(a.title || '', 'pt-BR');
        }
        return (a.title || '').localeCompare(b.title || '', 'pt-BR');
      });
      const SONG_SORT_OPTIONS = [
        { id: 'freq', label: 'Mais tocadas' },
        { id: 'recent', label: 'Recentes' },
        { id: 'az', label: 'A–Z (Título)' },
        { id: 'artist', label: 'Artista (A–Z)' },
        { id: 'key', label: 'Tom (C → B)' },
        { id: 'capo', label: 'Capotraste' },
        { id: 'za', label: 'Z–A (Título)' }
      ];
      const SETLIST_SORT_OPTIONS = [
        { id: 'freq', label: 'Mais tocados' },
        { id: 'recent', label: 'Recentes' },
        { id: 'count', label: 'Mais músicas' },
        { id: 'az', label: 'A–Z (Nome)' },
        { id: 'za', label: 'Z–A (Nome)' }
      ];
      const renderPillSortControl = (pillKey, options, currentSort) => `
        <div class="recent-menu-wrap custom-tab-menu-wrap custom-tab-top-menu-wrap">
          <button type="button" class="home-pill-kebab-btn home-pill-sort-btn" data-pill-sort-toggle="${escapeHtml(pillKey)}" title="Ordenar" aria-label="Ordenar" aria-haspopup="menu" aria-expanded="false">
            <svg class="ico-svg" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3 8 4-4 4 4"/><path d="M7 4v16"/><path d="m21 16-4 4-4-4"/><path d="M17 20V4"/></svg>
          </button>
          <div class="recent-kebab-menu custom-tab-top-menu view-hidden" data-pill-sort-menu="${escapeHtml(pillKey)}" role="menu">
            ${options.map(opt => `
              <button type="button" class="recent-kebab-item ${currentSort === opt.id ? 'is-sort-active' : ''}" data-pill-sort-key="${escapeHtml(pillKey)}" data-pill-sort-opt="${escapeHtml(opt.id)}" role="menuitemradio" aria-checked="${currentSort === opt.id ? 'true' : 'false'}">
                <span>${escapeHtml(opt.label)}</span>
              </button>
            `).join('')}
          </div>
        </div>`;
      const renderSongsG2CoversHtml = (songsArr, plArtsFallback) => {
        const list = Array.isArray(songsArr) ? songsArr : [];
        const arts = Array.isArray(plArtsFallback) ? plArtsFallback : [];
        if (list.length === 0 && arts.length === 0) return '';
        const noteSvg = `<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>`;
        const seenArtUrls = new Set();
        const uniqueCovers = [];
        const pushCoverUrl = (u) => {
          const url = typeof u === 'string' ? u.trim() : '';
          if (!url || seenArtUrls.has(url)) return;
          if (typeof _isValidArtUrl === 'function' ? !_isValidArtUrl(url) : url.startsWith('data:image/svg+xml')) return;
          seenArtUrls.add(url);
          uniqueCovers.push(url);
        };
        for (let i = 0; i < list.length; i++) {
          const rawUrl = (typeof _lookupCachedSongCoverUrl === 'function' ? _lookupCachedSongCoverUrl(list[i]) : '');
          if (rawUrl) pushCoverUrl(rawUrl);
        }
        for (let i = 0; i < arts.length; i++) {
          if (arts[i] && arts[i].url) pushCoverUrl(arts[i].url);
        }
        for (let i = 0; i < list.length && uniqueCovers.length < 3; i++) {
          const artFallback = (typeof _lookupCachedArtistCoverUrl === 'function' ? _lookupCachedArtistCoverUrl(list[i] && list[i].artist) : '');
          if (artFallback) pushCoverUrl(artFallback);
        }
        const filledSlots = Math.min(3, list.length);
        let avasHtml = '';
        for (let i = 0; i < 3; i++) {
          if (i < filledSlots) {
            if (uniqueCovers[i]) {
              avasHtml += `<span class="hub-pl-g2-ava"><img src="${escapeHtml(uniqueCovers[i])}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="window._cmOnG2CoverError&&window._cmOnG2CoverError(this)"></span>`;
            } else {
              avasHtml += `<span class="hub-pl-g2-ava is-fallback" aria-hidden="true">${noteSvg}</span>`;
            }
          } else {
            avasHtml += `<span class="hub-pl-g2-ava is-ghost" aria-hidden="true"></span>`;
          }
        }
        const canRotate = uniqueCovers.length > 3;
        const rotAttr = canRotate
          ? ` data-g2-covers="${escapeHtml(JSON.stringify(uniqueCovers))}" data-g2-offset="0"`
          : '';
        return `<div class="hub-pl-g2-covers" aria-hidden="true"${rotAttr}>${avasHtml}</div>`;
      };
      const renderGroupListCoverHtml = (songsArr, groupKey) => {
        const list = Array.isArray(songsArr) ? songsArr : [];
        const noteFallback = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/></svg>`;
        const seenUrls = new Set();
        const uniqueUrls = [];
        for (let i = 0; i < list.length && uniqueUrls.length < 8; i++) {
          const u = (typeof _lookupCachedSongCoverUrl === 'function' ? _lookupCachedSongCoverUrl(list[i]) : '');
          if (u && !u.startsWith('data:image/svg+xml') && !seenUrls.has(u)) {
            seenUrls.add(u);
            uniqueUrls.push(u);
          }
        }
        if (!uniqueUrls.length) {
          return `<div class="hub-pl-art-card home-cat-list-cover is-fallback" aria-hidden="true"><span class="hub-pl-art-fallback-ico">${noteFallback}</span></div>`;
        }
        const artKey = `cat:${groupKey || ''}`;
        const savedIdx = (typeof _setlistArtActiveIdx !== 'undefined' && _setlistArtActiveIdx.get) ? (_setlistArtActiveIdx.get(artKey) || 0) : 0;
        const activeIdx = savedIdx >= 0 && savedIdx < uniqueUrls.length ? savedIdx : 0;
        const slidesHtml = uniqueUrls.map((u, idx) => `
          <span class="hub-pl-art-slide ${idx === activeIdx ? 'is-active' : ''}" data-slide-idx="${idx}">
            <img src="${escapeHtml(u)}" alt="" loading="eager" decoding="async" referrerpolicy="no-referrer" onerror="window.__cmOnArtImgError && window.__cmOnArtImgError(this)" />
          </span>
        `).join('');
        return `
          <div class="hub-pl-art-card home-cat-list-cover" data-art-pl="${escapeHtml(artKey)}" aria-hidden="true">
            ${slidesHtml}
            <span class="hub-pl-art-fallback-ico">${noteFallback}</span>
          </div>
        `;
      };
      const renderHubPlG2CoversHtml = (pl) => {
        const plSongsG2 = (pl.songIds || []).map(id => state.songs.find(s => s.id === id)).filter(Boolean);
        const plArtsG2 = Array.isArray(pl.coverArts) ? pl.coverArts.filter(a => a && a.url) : [];
        return renderSongsG2CoversHtml(plSongsG2, plArtsG2);
      };
      const customTabsList = Array.isArray(state.customTabs)
        ? state.customTabs
        : (typeof loadCustomTabs === 'function' ? loadCustomTabs() : []);
      const customTabMap = new Map(customTabsList.map(t => ['custom:' + t.id, t]));
      const orderedTabs = (typeof sanitizeHomeTabsOrder === 'function')
        ? sanitizeHomeTabsOrder(hp.tabsOrder, customTabsList)
        : ['Todas', 'Setlists', 'Favoritas', ...CATEGORY_TABS, ...customTabsList.map(t => 'custom:' + t.id)];
      if (isStageHome || !hp.showStyleTabs || !orderedTabs.includes(state.activeTab)) state.activeTab = 'Todas';
      const isTabsReorder = !isStageHome && !!state.tabsReorderMode;
      state.tabsExpanded = false;
      if (tabsEl) tabsEl.classList.toggle('is-reordering-tabs', isTabsReorder);
      const getTabLabel = (tabKey) => {
        if (tabKey === 'Todas') return 'Início';
        if (tabKey === 'TodasMusicas') return 'Todas';
        if (tabKey === 'Estilo') return 'Estilo';
        if (customTabMap.has(tabKey)) return customTabMap.get(tabKey).name;
        return tabKey;
      };
      const getTabCount = (tabKey) => {
        if (tabKey === 'Todas') return null;
        if (tabKey === 'Setlists') return state.playlists.length;
        if (tabKey === 'TodasMusicas') return state.songs.length;
        if (tabKey === 'Favoritas') {
          return state.songs.filter(s => s && s.favorite).length + state.playlists.filter(p => p && p.favorite).length;
        }
        if (tabKey === 'Estilo') {
          return new Set(state.songs.map(s => (s && s.style ? s.style.trim() : '')).filter(Boolean)).size;
        }
        if (tabKey === 'Afinação') {
          return new Set(state.songs.map(s => (s && s.tuning ? s.tuning.trim() : 'Padrão'))).size;
        }
        if (tabKey === 'Tom') {
          return new Set(state.songs.map(s => (s && s.key ? s.key.trim() : '')).filter(Boolean)).size;
        }
        if (tabKey === 'Artista') {
          return new Set(state.songs.map(s => (s && s.artist ? s.artist.trim() : '')).filter(Boolean)).size;
        }
        if (customTabMap.has(tabKey)) {
          const customTab = customTabMap.get(tabKey);
          return Array.isArray(customTab.playlistIds) ? customTab.playlistIds.length : 0;
        }
        return null;
      };
      const renderTabPillBtn = (tab) => {
        const isLocked = tab === 'Todas';
        const isCustom = customTabMap.has(tab);
        const cnt = getTabCount(tab);
        const cntHtml = cnt !== null ? `<span class="tab-pill-count">${cnt}</span>` : '';
        const homeIcoHtml = isLocked
          ? `<svg class="tab-pill-home-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="m3 10 9-7 9 7"/><path d="M5 9v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9"/><path d="M9 21v-6a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v6"/></svg>`
          : '';
        return `<button type="button" class="tab-pill ${isCustom ? 'is-custom-tab' : ''} ${isLocked ? 'is-tab-locked' : 'is-tab-movable'}" data-tab="${escapeHtml(tab)}" ${isLocked ? 'data-tab-locked="1"' : ''}>${homeIcoHtml}<span>${escapeHtml(getTabLabel(tab))}</span>${cntHtml}</button>`;
      };
      const tabsHtml = `
        <div class="tabs-smart-shell">
          <div class="tabs-scroll-wrap" id="home-tabs-scroll-wrap">
            <div class="tabs-primary-row tabs-smart-rail" id="home-tabs-primary-row">
              <span class="tabs-sliding-indicator" id="home-tabs-sliding-indicator" aria-hidden="true"></span>
              ${orderedTabs.filter(t => t !== 'Todas').map(renderTabPillBtn).join('')}
              ${!isTabsReorder ? `
                <button type="button" class="tab-pill-add-custom" id="btn-home-tabs-add-custom" title="Nova aba personalizada" aria-label="Nova aba personalizada">
                  <svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14"/><path d="M5 12h14"/></svg>
                </button>
              ` : ''}
            </div>
          </div>
          ${isTabsReorder ? `
            <div class="tabs-rail-trailing">
              <span class="tabs-reorder-hint">Arraste para reordenar • "Início" é fixa</span>
              <button type="button" class="tab-reorder-done-btn" id="btn-home-tabs-done" title="Concluir reorganização">
                <svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>
                <span>Concluir</span>
              </button>
            </div>
          ` : ''}
        </div>
      `;
      const syncSlidingTabIndicator = (instant) => {
        if (opts && opts._previewOnly) return;
        if (window.homePager && window.homePager.isActive()) {
          window.homePager.refreshTabMetrics();
          return;
        }
        const rail = tabsEl ? tabsEl.querySelector('#home-tabs-primary-row') : null;
        const ind = tabsEl ? tabsEl.querySelector('#home-tabs-sliding-indicator') : null;
        if (!rail || !ind) return;
        const pills = Array.from(rail.querySelectorAll('.tab-pill[data-tab]'));
        let activeBtn = null;
        pills.forEach(p => {
          const isAct = p.dataset.tab === state.activeTab;
          p.classList.toggle('active', isAct);
          if (isAct) activeBtn = p;
        });
        if (!activeBtn) {
          ind.style.opacity = '0';
          ind.style.width = '0px';
          if (rail.scrollLeft > 0) {
            rail.scrollTo({ left: 0, behavior: instant ? 'auto' : 'smooth' });
          }
          const dockHomeBtn = $('btn-home-dock-home');
          if (dockHomeBtn) {
            const isTunerOpen = $('tuner-view') && !$('tuner-view').classList.contains('view-hidden');
            const isMetroOpen = $('metronome-view') && !$('metronome-view').classList.contains('view-hidden');
            const isSearching = $('home-view') && $('home-view').classList.contains('is-repertoire-searching');
            dockHomeBtn.classList.toggle('active', state.activeTab === 'Todas' && !isTunerOpen && !isMetroOpen && !isSearching);
          }
          return;
        }
        const applyPos = () => {
          const left = activeBtn.offsetLeft;
          const width = activeBtn.offsetWidth;
          if (!width) return;
          if (instant) {
            ind.style.transition = 'none';
            ind.style.opacity = '1';
            ind.style.width = `${width}px`;
            ind.style.transform = `translate3d(${left}px, 0, 0)`;
            void ind.offsetWidth;
            ind.style.transition = '';
          } else {
            ind.style.opacity = '1';
            ind.style.width = `${width}px`;
            ind.style.transform = `translate3d(${left}px, 0, 0)`;
          }
          const rRect = rail.getBoundingClientRect();
          const pRect = activeBtn.getBoundingClientRect();
          if (pRect.left < rRect.left + 14 || pRect.right > rRect.right - 28) {
            const targetScroll = left - (rail.clientWidth / 2) + (width / 2);
            rail.scrollTo({ left: Math.max(0, targetScroll), behavior: instant ? 'auto' : 'smooth' });
          }
        };
        const dockHomeBtn = $('btn-home-dock-home');
        if (dockHomeBtn) {
          const isTunerOpen = $('tuner-view') && !$('tuner-view').classList.contains('view-hidden');
          const isMetroOpen = $('metronome-view') && !$('metronome-view').classList.contains('view-hidden');
          const isSearching = $('home-view') && $('home-view').classList.contains('is-repertoire-searching');
          dockHomeBtn.classList.toggle('active', state.activeTab === 'Todas' && !isTunerOpen && !isMetroOpen && !isSearching);
        }
        requestAnimationFrame(applyPos);
      };
      if (tabsEl && tabsEl.dataset.lastHtml !== tabsHtml) {
        const prevRail = tabsEl.querySelector('#home-tabs-primary-row');
        const prevScrollLeft = prevRail ? prevRail.scrollLeft : 0;
        tabsEl.dataset.lastHtml = tabsHtml;
        tabsEl.innerHTML = tabsHtml;
        const railEl = tabsEl.querySelector('#home-tabs-primary-row');
        const scrollWrapEl = tabsEl.querySelector('#home-tabs-scroll-wrap');
        const syncRailFade = () => {
          if (!railEl || !scrollWrapEl) return;
          const maxScroll = Math.max(0, railEl.scrollWidth - railEl.clientWidth);
          const hasRight = maxScroll > 4 && railEl.scrollLeft < maxScroll - 4;
          scrollWrapEl.classList.toggle('has-scroll-left', railEl.scrollLeft > 4);
          scrollWrapEl.classList.toggle('has-scroll-right', hasRight);
          scrollWrapEl.classList.toggle('has-overflow-right', hasRight);
        };
        if (railEl) {
          railEl.scrollLeft = prevScrollLeft;
          railEl.addEventListener('scroll', syncRailFade, { passive: true });
          syncSlidingTabIndicator(true);
          requestAnimationFrame(syncRailFade);
        }
        tabsEl.querySelectorAll('.tab-pill[data-tab]').forEach(btn => {
          btn.addEventListener('click', (e) => {
            if (state.tabsReorderMode) {
              e.preventDefault();
              e.stopPropagation();
              return;
            }
            const justDragged = Number(btn.dataset.justDragged || 0);
            if (justDragged && (Date.now() - justDragged) < 460) return;
            const nextTab = btn.dataset.tab;
            if (nextTab === state.activeTab) {
              scrollHomeToTop();
              return;
            }
            activateHomeTab(nextTab);
            if (window.homePager && window.homePager.isActive()) {
              window.homePager.slideToTab(nextTab, false);
              renderHome({ skipEntryAnim: true, force: true, fromPager: true });
            } else {
              renderHome({ skipEntryAnim: true });
            }
          });
        });
        const doneReorderBtn = tabsEl.querySelector('#btn-home-tabs-done');
        if (doneReorderBtn) {
          doneReorderBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (typeof exitHomeTabsReorderMode === 'function') exitHomeTabsReorderMode();
          });
        }
        const addCustomTabBtn = tabsEl.querySelector('#btn-home-tabs-add-custom');
        if (addCustomTabBtn) {
          addCustomTabBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (state.tabsReorderMode && typeof exitHomeTabsReorderMode === 'function') {
              exitHomeTabsReorderMode();
            }
            const rail = tabsEl.querySelector('#home-tabs-primary-row');
            if (!rail) return;
            const existing = rail.querySelector('.tab-pill-inline-create');
            if (existing) {
              const exInp = existing.querySelector('input');
              if (exInp) exInp.focus();
              return;
            }
            const wrap = document.createElement('span');
            wrap.className = 'tab-pill tab-pill-inline-create';
            const inp = document.createElement('input');
            inp.type = 'text';
            inp.className = 'tab-pill-inline-input';
            inp.maxLength = 28;
            inp.placeholder = 'Nome...';
            inp.setAttribute('aria-label', 'Nome da nova pílula');
            const confirmBtn = document.createElement('button');
            confirmBtn.type = 'button';
            confirmBtn.className = 'tab-pill-inline-action tab-pill-inline-confirm';
            confirmBtn.setAttribute('aria-label', 'Concluir criação de pílula');
            confirmBtn.title = 'Concluir';
            confirmBtn.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>';
            const cancelBtn = document.createElement('button');
            cancelBtn.type = 'button';
            cancelBtn.className = 'tab-pill-inline-action tab-pill-inline-cancel';
            cancelBtn.setAttribute('aria-label', 'Cancelar criação de pílula');
            cancelBtn.title = 'Cancelar';
            cancelBtn.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>';
            wrap.appendChild(inp);
            wrap.appendChild(confirmBtn);
            wrap.appendChild(cancelBtn);
            const homeViewEl = $('home-view');
            const prevScrollLeft = rail.scrollLeft || 0;
            rail.classList.add('is-creating-custom-tab');
            if (homeViewEl) homeViewEl.classList.add('is-creating-custom-tab');
            rail.insertBefore(wrap, rail.firstChild);
            rail.scrollLeft = 0;
            let finished = false;
            const finish = (commit) => {
              if (finished) return;
              finished = true;
              const name = (inp.value || '').trim();
              wrap.remove();
              rail.classList.remove('is-creating-custom-tab');
              if (homeViewEl) homeViewEl.classList.remove('is-creating-custom-tab');
              if (!commit || !name) {
                rail.scrollLeft = prevScrollLeft;
                return;
              }
              if (!Array.isArray(state.customTabs)) state.customTabs = [];
              const newId = 'ct_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
              state.customTabs.push({ id: newId, name, playlistIds: [], songIds: [], createdAt: Date.now() });
              const tabKey = 'custom:' + newId;
              appendCustomTabToHomeOrder(tabKey);
              if (typeof saveCustomTabs === 'function') saveCustomTabs(false);
              activateHomeTab(tabKey);
              renderHome({ skipEntryAnim: true });
              requestAnimationFrame(() => {
                if (window.homePager && window.homePager.isActive()) {
                  window.homePager.refreshTabMetrics();
                }
                const railEl = document.getElementById('home-tabs-primary-row');
                const newPill = railEl && railEl.querySelector(`[data-tab="${CSS.escape(tabKey)}"]`);
                if (newPill && typeof newPill.scrollIntoView === 'function') {
                  newPill.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
                }
              });
            };
            confirmBtn.addEventListener('pointerdown', (ev) => {
              ev.preventDefault();
              ev.stopPropagation();
            });
            confirmBtn.addEventListener('click', (ev) => {
              ev.preventDefault();
              ev.stopPropagation();
              finish(true);
            });
            cancelBtn.addEventListener('pointerdown', (ev) => {
              ev.preventDefault();
              ev.stopPropagation();
            });
            cancelBtn.addEventListener('click', (ev) => {
              ev.preventDefault();
              ev.stopPropagation();
              finish(false);
            });
            inp.addEventListener('keydown', (ev) => {
              if (ev.key === 'Enter') {
                ev.preventDefault();
                finish(true);
              } else if (ev.key === 'Escape') {
                ev.preventDefault();
                finish(false);
              }
            });
            inp.addEventListener('blur', () => finish(true));
            requestAnimationFrame(() => inp.focus());
          });
        }
        if (typeof bindHomeTabsDrag === 'function') {
          bindHomeTabsDrag(tabsEl);
        }
      } else if (tabsEl) {
        syncSlidingTabIndicator(false);
      }

      if (typeof syncTopOfflineIndicator === 'function') syncTopOfflineIndicator();
      const q = state.searchQuery.trim().toLowerCase();
      const normalizePillSearch = (value) => String(value || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim();
      const pillSearchQuery = normalizePillSearch(state.homeGroupSearchQuery);
      const renderPillSearchField = (placeholder, ariaLabel, inlineActionsHtml = '', sectionTitle = '', sectionCount = null) => `
        <div class="home-pill-section-row" data-pill-search-placeholder="${escapeHtml(placeholder)}" data-pill-search-aria="${escapeHtml(ariaLabel)}">
          ${sectionTitle ? `<h2 class="home-pill-section-title"><span class="home-pill-title-text">${escapeHtml(sectionTitle)}</span>${Number.isFinite(sectionCount) ? ` <span class="count-badge">${sectionCount}</span>` : ''}</h2>` : ''}
          <div class="home-pill-section-actions">${inlineActionsHtml || ''}</div>
        </div>`;
      const filteredSongs = homeSongs.filter(s => {
        if (!q) return true;
        return (s.title || '').toLowerCase().includes(q) ||
               (s.artist || '').toLowerCase().includes(q) ||
               (s.style || '').toLowerCase().includes(q);
      });

      const contentEl = $('home-content');
      const blocks = { recent: '', playlists: '', styles: '' };
      let html = '';
      const reorderMode = !isStageHome && !!state.homeReorderMode;
      if (reorderMode) {
        state.activeTab = 'Todas';
        state.searchQuery = '';
      }

      const UNIFIED_SONG_PLACEHOLDER_SVG = `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/></svg>`;
      const renderUnifiedSongThumbHtml = (song) => {
        const url = typeof _lookupCachedSongCoverUrl === 'function' ? _lookupCachedSongCoverUrl(song) : '';
        if (url) {
          return `<div class="cm-song-thumb" aria-hidden="true"><img src="${escapeHtml(url)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.parentNode.classList.add('is-fallback');this.remove()" /><span class="cm-song-thumb-fallback">${UNIFIED_SONG_PLACEHOLDER_SVG}</span></div>`;
        }
        return `<div class="cm-song-thumb is-fallback" aria-hidden="true"><span class="cm-song-thumb-fallback">${UNIFIED_SONG_PLACEHOLDER_SVG}</span></div>`;
      };
      const renderUnifiedSongRowInnerHtml = (s, opts) => {
        const o = opts || {};
        const showCapo = o.showCapo !== false && !!s.capo;
        const tunMeta = o.showTuning && s.tuning && typeof getSongTuningMeta === 'function' ? getSongTuningMeta(s.tuning) : null;
        const newDot = o.showNewDot && typeof isNewItem === 'function' && isNewItem('song', s.id)
          ? '<span class="new-item-dot" aria-label="Novo"></span> '
          : '';
        const favObjRow = state.favorites || (typeof loadFavorites === 'function' ? loadFavorites() : null);
        const favSongIds = (favObjRow && Array.isArray(favObjRow.songIds)) ? favObjRow.songIds : [];
        const favStarHtml = (state.activeTab !== 'Favoritas' && s && s.id != null && favSongIds.some(id => String(id) === String(s.id)))
          ? '<span class="cm-song-fav-badge" aria-hidden="true"><svg class="cm-song-fav-star" viewBox="0 0 24 24" width="10" height="10" fill="currentColor" stroke="none"><path d="M12 2.5l2.92 5.91 6.53.95-4.72 4.6 1.11 6.5L12 17.38 6.16 20.46l1.11-6.5-4.72-4.6 6.53-.95L12 2.5z"/></svg></span>'
          : '';
        const thumbHtmlRaw = renderUnifiedSongThumbHtml(s);
        const thumbHtmlWithFav = favStarHtml ? thumbHtmlRaw.replace(/<\/div>\s*$/, `${favStarHtml}</div>`) : thumbHtmlRaw;
        const keyLabel = escapeHtml(s.key || 'C');
        const rightMetaParts = [];
        if (showCapo) rightMetaParts.push(`<span class="cm-song-capo-inline" aria-label="Capotraste casa ${s.capo}">Capo ${s.capo}ª</span>`);
        if (tunMeta) rightMetaParts.push(`<span class="cm-song-capo-inline">${escapeHtml(tunMeta.shortLabel)}</span>`);
        rightMetaParts.push(`<span class="cm-song-key-inline" aria-label="Tom ${keyLabel}">${keyLabel}</span>`);
        return `
          ${thumbHtmlWithFav}
          <div class="cm-song-body">
            <div class="cm-song-title-row">
              <div class="cm-song-title ${o.titleClass || 'song-title'}">${newDot}${escapeHtml(s.title)}</div>
            </div>
            <div class="cm-song-sub">
              ${o.inlineMeta
                ? renderSongSecondaryLineHtml(s, { artistClass: 'cm-song-artist ' + (o.artistClass || 'song-artist'), showCapo: o.showCapo, showTuning: o.showTuning })
                : `<span class="cm-song-artist ${o.artistClass || 'song-artist'}">${escapeHtml(s.artist || 'Artista')}</span>`}
            </div>
          </div>
          ${o.inlineMeta ? '' : `<div class="cm-song-meta-col">
            <span class="cm-song-sub-meta">${rightMetaParts.join('<span class="cm-song-sub-sep" aria-hidden="true">•</span>')}</span>
          </div>`}
          ${o.extraActionsHtml ? `<div class="cm-song-right ${o.rightClass || ''}">${o.extraActionsHtml}</div>` : ''}
        `;
      };
      window.renderUnifiedSongRowInnerHtml = renderUnifiedSongRowInnerHtml;

      // 1. ÚLTIMAS TOCADAS — Histórico unificado (Cifras, Setlists e Filas)
      if (((isStageHome && !state.stageHideRecent) || (!isStageHome && hp.showRecent)) && state.activeTab === 'Todas' && !q) {
        const rawRecDef = Number(hp.recentDefaultCount);
        const recentDefaultCount = rawRecDef === 2 ? 2 : (rawRecDef === 6 ? 6 : 4);
        const recentExpandedLimit = Math.max(recentDefaultCount, Math.min(20, Math.round(Number(hp.recentExpandedLimit) || 10)));
        const recentLayout = (!isStageHome && (hp.recentLayout === 'grid' || hp.recentLayout === 'compact')) ? hp.recentLayout : 'list';
        const validRecFilters = ['all', 'songs', 'playlists', 'queues'];
        const recentFilter = isStageHome
          ? 'all'
          : (validRecFilters.includes(hp.recentFilter) ? hp.recentFilter : (hp.recentShowCollections === false ? 'songs' : 'all'));
        const recentShowMeta = isStageHome || hp.recentShowMeta !== false;
        const recentRawList = isStageHome
          ? (Array.isArray(state.stageRecentSongIds) ? state.stageRecentSongIds : [])
          : (Array.isArray(state.recentSongIds) ? state.recentSongIds : []);
        const normRecentFn = typeof normalizeRecentEntry === 'function'
          ? normalizeRecentEntry
          : (x => typeof x === 'string' ? { type: 'song', id: x } : x);

        let recentItems = [];
        const seenRecentKeys = new Set();
        for (const rawItem of recentRawList) {
          const item = normRecentFn(rawItem);
          if (!item) continue;
          const rKey = `${item.type}:${item.id}`;
          if (seenRecentKeys.has(rKey)) continue;

          if (item.type === 'song') {
            if (recentFilter !== 'all' && recentFilter !== 'songs') continue;
            const s = state.songs.find(x => x.id === item.id);
            if (!s) continue;
            seenRecentKeys.add(rKey);
            recentItems.push({ type: 'song', key: rKey, id: s.id, song: s });
          } else if (item.type === 'playlist') {
            if (recentFilter !== 'all' && recentFilter !== 'playlists') continue;
            const pl = state.playlists.find(p => p.id === item.id);
            if (!pl) continue;
            const plSongs = (pl.songIds || []).map(id => state.songs.find(s => s.id === id)).filter(Boolean);
            if (!plSongs.length) continue;
            seenRecentKeys.add(rKey);
            recentItems.push({ type: 'playlist', key: rKey, id: pl.id, playlist: pl, songs: plSongs, mode: item.mode || '', resumeState: item.resumeState || null });
          } else if (item.type === 'queue') {
            if (recentFilter !== 'all' && recentFilter !== 'queues') continue;
            const qSongs = (item.songIds || []).map(id => state.songs.find(s => s.id === id)).filter(Boolean);
            if (!qSongs.length) continue;
            seenRecentKeys.add(rKey);
            recentItems.push({ type: 'queue', key: rKey, id: item.id, queue: item, songs: qSongs, mode: item.mode || '', resumeState: item.resumeState || null });
          }
          if (recentItems.length >= recentExpandedLimit) break;
        }

        const hasStoredRecent = (() => { try { return localStorage.getItem(RECENT_SONGS_KEY) !== null; } catch (e) { return false; } })();
        if (!isStageHome && !hasStoredRecent && recentItems.length === 0 && state.songs.length > 0 && (recentFilter === 'all' || recentFilter === 'songs')) {
          recentItems = state.songs
            .slice(0, recentExpandedLimit)
            .map(s => ({ type: 'song', key: `song:${s.id}`, id: s.id, song: s }));
        }

        if (recentItems.length > 0) {
          const hasMoreRecent = recentItems.length > recentDefaultCount;
          if (!hasMoreRecent && state.recentSongsExpanded) state.recentSongsExpanded = false;
          const isRecentExpanded = hasMoreRecent && !!state.recentSongsExpanded;
          const primaryRecent = recentItems.slice(0, recentDefaultCount);
          const extraRecent = recentItems.slice(recentDefaultCount);
          const recentSongIcons = [
            `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m20.5 3.5-5.8 5.8"/><path d="M18.6 2.6 21.4 5.4"/><path d="M14.7 9.3a4 4 0 0 0-5.4 1.1c-.7 1-.9 2-1.8 2.9-.9.9-2.2.7-3.2 1.7a3.8 3.8 0 0 0 0 5.4 3.8 3.8 0 0 0 5.4 0c1-1 .8-2.3 1.7-3.2.9-.9 1.9-1.1 2.9-1.8a4 4 0 0 0 1.1-5.4Z"/><circle cx="9.2" cy="14.8" r="1.1"/></svg>`,
            `<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 18V5l6 2"/><circle cx="9" cy="18" r="3"/></svg>`,
            `<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/></svg>`
          ];
          const recentSetlistIcon = `<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15V6"/><path d="M18.5 18a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z"/><path d="M12 12H3"/><path d="M16 6H3"/><path d="M12 18H3"/></svg>`;
          const recentQueueIcon = `<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6h12"/><path d="M4 12h12"/><path d="M4 18h7"/><path d="M16 15v6"/><path d="M13 18h6"/></svg>`;
          const recentQueueEditIcon = `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/></svg>`;

          const isRecentGrid = !isStageHome && recentLayout === 'grid';
          const isRecentList = !isStageHome && recentLayout === 'list';
          const isRecentCompact = !isStageHome && recentLayout === 'compact';
          const useRecentCovers = isRecentGrid || isRecentList;

          const renderRecentCard = (item, isExtra, staggerIdx, rowIdx) => {
            if (item.type === 'playlist') {
              const pl = item.playlist;
              const cnt = item.songs.length;
              const songsWord = cnt === 1 ? 'música' : 'músicas';
              const durTxt = (typeof formatPlaylistTotalDuration === 'function') ? formatPlaylistTotalDuration(item.songs) : '';
              const durClean = durTxt ? durTxt.replace(/^~\s*/, '') : '';
              const modeLabel = item.mode === 'shuf' ? 'Aleatório' : (item.mode === 'seq' ? 'Sequência' : '');
              const metaSubHtml = isRecentCompact
                ? `<span class="recent-compact-type">Setlist</span><span class="recent-compact-sep"> · </span><span>${cnt}${durClean ? ` • ${escapeHtml(durClean)}` : ''}</span>`
                : escapeHtml(recentShowMeta
                    ? [`${cnt} ${songsWord}`, durClean, modeLabel].filter(Boolean).join(' • ')
                    : `${cnt} ${songsWord}`);
              const leftVisualHtml = isStageHome
                ? ''
                : (useRecentCovers && typeof renderRecentItemArtHtml === 'function'
                    ? renderRecentItemArtHtml(item, recentSetlistIcon)
                    : `<span class="recent-row-ico is-recent-pl-ico" aria-hidden="true">${recentSetlistIcon}</span>`);
              const isFavRecPl = typeof isFavoritePlaylist === 'function' ? isFavoritePlaylist(pl.id) : false;
              return `
                <article class="recent-card is-recent-playlist ${isExtra ? 'recent-card-extra' : ''}" ${isExtra ? `style="--stagger-i:${staggerIdx}"` : ''} data-open-recent-pl="${escapeHtml(pl.id)}" data-recent-mode="${escapeHtml(item.mode || '')}">
                  ${leftVisualHtml}
                  <div class="recent-card-body">
                    <div class="recent-card-top-row">
                      <div class="recent-card-title-wrap"><span class="recent-card-title" data-pl-name-marquee="${escapeHtml(pl.name)}">${escapeHtml(pl.name)}</span></div>
                      ${isStageHome ? `
                        <button type="button" class="recent-card-remove" data-remove-recent="${escapeHtml(item.key)}" title="Remover de Últimas tocadas" aria-label="Remover ${escapeHtml(pl.name)}">
                          <svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
                        </button>
                      ` : ''}
                    </div>
                    <div class="recent-card-bottom">
                      <div class="recent-card-artist-wrap"><span class="recent-card-artist">${metaSubHtml}</span></div>
                      ${isStageHome ? `<span class="recent-card-type-badge is-setlist">Setlist</span>` : (isRecentCompact ? `
                        <button type="button" class="hub-pl-pill-icon hub-pl-rect-queue recent-pl-queue-btn is-compact-q" data-mini-queue-pl="${escapeHtml(pl.id)}" title="Adicionar músicas à fila" aria-label="Adicionar músicas de ${escapeHtml(pl.name)} à fila">
                          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6h12"/><path d="M4 12h12"/><path d="M4 18h7"/><path d="M16 15v6"/><path d="M13 18h6"/></svg>
                          <span class="hub-pl-pill-label">Fila</span>
                        </button>
                      ` : '')}
                    </div>
                  </div>
                  ${!isStageHome && !isRecentCompact ? `
                    <div class="recent-card-right-group">
                      <button type="button" class="hub-pl-pill-icon hub-pl-resume-btn recent-resume-btn" data-recent-resume-pl="${escapeHtml(pl.id)}" data-recent-mode="${escapeHtml(item.mode || '')}" title="Continuar setlist" aria-label="Continuar ${escapeHtml(pl.name)}">
                        <svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor" stroke="none" aria-hidden="true"><polygon points="7 5 19 12 7 19 7 5"/></svg>
                        <span class="hub-pl-resume-label">Continuar</span>
                      </button>
                      <button type="button" class="hub-pl-pill-icon hub-pl-rect-queue recent-pl-queue-btn" data-mini-queue-pl="${escapeHtml(pl.id)}" title="Adicionar músicas à fila" aria-label="Adicionar músicas de ${escapeHtml(pl.name)} à fila">
                        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6h12"/><path d="M4 12h12"/><path d="M4 18h7"/><path d="M16 15v6"/><path d="M13 18h6"/></svg>
                        <span class="hub-pl-pill-label">Fila</span>
                      </button>
                    </div>
                  ` : ''}
                  ${!isStageHome ? `
                    <div class="song-card-menu recent-card-lp-menu view-hidden" data-recent-lp-menu="${escapeHtml(item.key)}" role="menu">
                      <button type="button" class="song-card-menu-item" data-mini-queue-pl="${escapeHtml(pl.id)}" role="menuitem">
                        <svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h12"/><path d="M4 12h12"/><path d="M4 18h7"/><path d="M16 15v6"/><path d="M13 18h6"/></svg>
                        <span>Montar fila</span>
                      </button>
                      <button type="button" class="song-card-menu-item ${isFavRecPl ? 'is-fav-active' : ''}" data-pl-menu-fav="${escapeHtml(pl.id)}" role="menuitem">
                        <svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
                        <span>${isFavRecPl ? 'Remover das favoritas' : 'Adicionar às favoritas'}</span>
                      </button>
                      <button type="button" class="song-card-menu-item" data-pl-menu-edit="${escapeHtml(pl.id)}" role="menuitem">
                        <svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><line x1="3" y1="6" x2="15" y2="6"/><line x1="3" y1="12" x2="11" y2="12"/><line x1="3" y1="18" x2="11" y2="18"/><path d="M18.5 11.5a2.12 2.12 0 1 1 3 3L16 20l-4 1 1-4 5.5-5.5Z"/></svg>
                        <span>Editar setlist</span>
                      </button>
                      <button type="button" class="song-card-menu-item danger" data-remove-recent="${escapeHtml(item.key)}" role="menuitem">
                        <svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/></svg>
                        <span>Remover de Últimas tocadas</span>
                      </button>
                    </div>
                  ` : ''}
                </article>
              `;
            }

            if (item.type === 'queue') {
              const qObj = item.queue;
              const qTitle = qObj.name || 'Fila de reprodução';
              const cnt = item.songs.length;
              const songsWord = cnt === 1 ? 'música' : 'músicas';
              const durTxt = (typeof formatPlaylistTotalDuration === 'function') ? formatPlaylistTotalDuration(item.songs) : '';
              const durClean = durTxt ? durTxt.replace(/^~\s*/, '') : '';
              const modeLabel = item.mode === 'shuf' ? 'Aleatório' : (item.mode === 'seq' ? 'Sequência' : '');
              const srcName = (qObj.sourcePlaylistName || '').trim();
              const showSrc = srcName && srcName.toLowerCase() !== qTitle.trim().toLowerCase() && srcName.toLowerCase() !== 'setlist';
              const metaSubHtml = isRecentCompact
                ? `<span class="recent-compact-type">Fila</span><span class="recent-compact-sep"> · </span><span>${cnt}${durClean ? ` • ${escapeHtml(durClean)}` : ''}</span>`
                : escapeHtml(recentShowMeta
                    ? [`${cnt} ${songsWord}`, durClean, showSrc ? `de ${srcName}` : modeLabel].filter(Boolean).join(' • ')
                    : `${cnt} ${songsWord}`);
              const leftVisualHtml = isStageHome
                ? ''
                : (useRecentCovers && typeof renderRecentItemArtHtml === 'function'
                    ? renderRecentItemArtHtml(item, recentQueueIcon)
                    : `<span class="recent-row-ico is-recent-q-ico" aria-hidden="true">${recentQueueIcon}</span>`);
              return `
                <article class="recent-card is-recent-queue ${isExtra ? 'recent-card-extra' : ''}" ${isExtra ? `style="--stagger-i:${staggerIdx}"` : ''} data-open-recent-queue="${escapeHtml(qObj.id)}" data-recent-mode="${escapeHtml(item.mode || '')}">
                  ${leftVisualHtml}
                  <div class="recent-card-body">
                    <div class="recent-card-top-row">
                      <div class="recent-card-title-wrap"><span class="recent-card-title" data-pl-name-marquee="${escapeHtml(qTitle)}">${escapeHtml(qTitle)}</span></div>
                      ${isStageHome ? `
                        <button type="button" class="recent-card-remove" data-remove-recent="${escapeHtml(item.key)}" title="Remover de Últimas tocadas" aria-label="Remover ${escapeHtml(qTitle)}">
                          <svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
                        </button>
                      ` : ''}
                    </div>
                    <div class="recent-card-bottom">
                      <div class="recent-card-artist-wrap"><span class="recent-card-artist">${metaSubHtml}</span></div>
                      ${isStageHome ? `<span class="recent-card-type-badge is-queue">Fila</span>` : ''}
                    </div>
                  </div>
                  ${!isStageHome ? `
                    <div class="recent-card-right-group">
                      <button type="button" class="hub-pl-pill-icon hub-pl-resume-btn recent-resume-btn" data-recent-resume-queue="${escapeHtml(qObj.id)}" data-recent-mode="${escapeHtml(item.mode || '')}" title="Continuar fila" aria-label="Continuar ${escapeHtml(qTitle)}">
                        <svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor" stroke="none" aria-hidden="true"><polygon points="7 5 19 12 7 19 7 5"/></svg>
                        <span class="hub-pl-resume-label">Continuar</span>
                      </button>
                      <div class="song-card-menu recent-queue-dropdown view-hidden" data-queue-row-menu="${escapeHtml(qObj.id)}" role="menu">
                        <button type="button" class="song-card-menu-item ${typeof isFavoriteQueue === 'function' && isFavoriteQueue(qObj.id) ? 'is-fav-active' : ''}" data-fav-queue="${escapeHtml(qObj.id)}" role="menuitem">
                          <svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
                          <span>${typeof isFavoriteQueue === 'function' && isFavoriteQueue(qObj.id) ? 'Remover das favoritas' : 'Adicionar às favoritas'}</span>
                        </button>
                        <button type="button" class="song-card-menu-item" data-edit-recent-queue="${escapeHtml(qObj.id)}" role="menuitem">
                          <svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><line x1="3" y1="6" x2="15" y2="6"/><line x1="3" y1="12" x2="11" y2="12"/><line x1="3" y1="18" x2="11" y2="18"/><path d="M18.5 11.5a2.12 2.12 0 1 1 3 3L16 20l-4 1 1-4 5.5-5.5Z"/></svg>
                          <span>Editar fila</span>
                        </button>
                        <button type="button" class="song-card-menu-item danger" data-remove-recent="${escapeHtml(item.key)}" role="menuitem">
                          <svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/></svg>
                          <span>Remover</span>
                        </button>
                      </div>
                    </div>
                  ` : ''}
                </article>
              `;
            }

            const s = item.song;
            const songIconSvg = recentSongIcons[(rowIdx || 0) % recentSongIcons.length];
            const isRecInQueue = !isStageHome && typeof isSongInFloatingQuickQueue === 'function' ? isSongInFloatingQuickQueue(s.id) : false;
            const isFavRecSong = !isStageHome && typeof isFavoriteSong === 'function' ? isFavoriteSong(s.id) : false;
            const recQueueBtnHtml = (extraCls) => `
              <button type="button" class="hub-pl-pill-icon hub-pl-rect-queue recent-song-queue-btn ${extraCls || ''} ${isRecInQueue ? 'is-in-queue' : ''}" data-recent-add-queue="${escapeHtml(s.id)}" title="${isRecInQueue ? 'Remover da fila' : 'Adicionar à fila'}" aria-label="${isRecInQueue ? 'Remover' : 'Adicionar'} ${escapeHtml(s.title)} na fila" aria-pressed="${isRecInQueue ? 'true' : 'false'}">
                ${isRecInQueue
                  ? `<svg viewBox="0 0 24 24" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>`
                  : `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6h12"/><path d="M4 12h12"/><path d="M4 18h7"/><path d="M16 15v6"/><path d="M13 18h6"/></svg>`
                }
                <span class="hub-pl-pill-label">Fila</span>
              </button>
            `;
            const recentLpMenuHtml = !isStageHome ? `
                  <div class="song-card-menu recent-card-lp-menu view-hidden" data-recent-lp-menu="${escapeHtml(item.key)}" role="menu">
                    <button type="button" class="song-card-menu-item ${isFavRecSong ? 'is-fav-active' : ''}" data-fav-song="${escapeHtml(s.id)}" role="menuitem">
                      <svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
                      <span>${isFavRecSong ? 'Remover das favoritas' : 'Adicionar às favoritas'}</span>
                    </button>
                    <button type="button" class="song-card-menu-item" data-edit-song="${escapeHtml(s.id)}" role="menuitem">
                      <svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
                      <span>Editar cifra</span>
                    </button>
                    <button type="button" class="song-card-menu-item" data-move-song-pl="${escapeHtml(s.id)}" role="menuitem">
                      <svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 15V6"/><path d="M18.5 18a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z"/><path d="M12 12H3"/><path d="M16 6H3"/><path d="M12 18H3"/></svg>
                      <span>Mover para setlist</span>
                    </button>
                    <button type="button" class="song-card-menu-item danger" data-remove-recent="${escapeHtml(item.key)}" role="menuitem">
                      <svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/></svg>
                      <span>Remover de Últimas tocadas</span>
                    </button>
                  </div>
                ` : '';
            if (!isStageHome && isRecentList) {
              return `
                <article class="recent-card is-recent-song cm-song-row ${isExtra ? 'recent-card-extra' : ''}" ${isExtra ? `style="--stagger-i:${staggerIdx}"` : ''} data-open-recent="${escapeHtml(s.id)}">
                  ${renderUnifiedSongRowInnerHtml(s, {
                    titleClass: 'recent-card-title',
                    artistClass: 'recent-card-artist-name',
                    rightClass: 'recent-card-right-group',
                    keyClass: 'recent-song-key-end',
                    showCapo: recentShowMeta,
                    showTuning: false,
                    showNewDot: false,
                    extraActionsHtml: recQueueBtnHtml('')
                  })}
                  ${recentLpMenuHtml}
                </article>
              `;
            }
            const leftVisualHtml = isStageHome
              ? ''
              : (useRecentCovers && typeof renderRecentItemArtHtml === 'function'
                  ? renderRecentItemArtHtml(item, songIconSvg)
                  : `<span class="recent-row-ico" aria-hidden="true">${songIconSvg}</span>`);
            return `
              <article class="recent-card is-recent-song ${isExtra ? 'recent-card-extra' : ''}" ${isExtra ? `style="--stagger-i:${staggerIdx}"` : ''} data-open-recent="${escapeHtml(s.id)}">
                ${leftVisualHtml}
                <div class="recent-card-body">
                  <div class="recent-card-top-row">
                    <div class="recent-card-title-wrap"><span class="recent-card-title" data-pl-name-marquee="${escapeHtml(s.title)}">${escapeHtml(s.title)}</span></div>
                    ${isStageHome ? `
                      <button type="button" class="recent-card-remove" data-remove-recent="${escapeHtml(item.key)}" title="Remover de Últimas tocadas" aria-label="Remover ${escapeHtml(s.title)}">
                        <svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
                      </button>
                    ` : ''}
                  </div>
                  <div class="recent-card-bottom">
                    <div class="recent-card-artist-wrap"><span class="recent-card-artist"><span class="recent-card-artist-name">${escapeHtml(s.artist || 'Artista')}</span>${!isStageHome ? `<span class="recent-inline-key-sep" aria-hidden="true">·</span><span class="recent-inline-key">${escapeHtml(s.key || 'C')}</span>` : ''}${(recentShowMeta && s.capo) ? `<span class="cm-song-capo-chip">C${s.capo}</span>` : ''}</span></div>
                    ${isStageHome ? `<span class="recent-card-key">${escapeHtml(s.key || 'C')}</span>` : (isRecentCompact ? recQueueBtnHtml('is-compact-q') : '')}
                  </div>
                </div>
                ${!isStageHome && !isRecentCompact ? `
                  <div class="recent-card-right-group">
                    <span class="recent-song-key-end" aria-label="Tom ${escapeHtml(s.key || 'C')}">${escapeHtml(s.key || 'C')}</span>
                    ${recQueueBtnHtml('')}
                  </div>
                ` : ''}
                ${recentLpMenuHtml}
              </article>
            `;
          };
          html += `
            <section class="recent-section recent-layout-${recentLayout}" aria-label="Últimas tocadas">
              <div class="recent-header">
                <h2>Últimas tocadas</h2>
                <div class="recent-header-actions">
                  ${!isStageHome ? `
                    <div class="recent-menu-wrap">
                      <button type="button" class="recent-kebab-btn" id="btn-recent-kebab" title="Opções de Últimas tocadas" aria-label="Opções de Últimas tocadas" aria-haspopup="menu" aria-expanded="false">
                        <svg class="ico-svg" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="5" r="1.9" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.9" fill="currentColor" stroke="none"/><circle cx="12" cy="19" r="1.9" fill="currentColor" stroke="none"/></svg>
                      </button>
                      <div class="recent-kebab-menu view-hidden" id="recent-kebab-menu" role="menu">
                        <button type="button" class="recent-kebab-item" id="btn-hub-recent-settings" role="menuitem">
                          <svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l-.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
                          <span>Configurar últimas tocadas</span>
                        </button>
                        <button type="button" class="recent-kebab-item is-danger" id="btn-clear-recent-all" role="menuitem">
                          <svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
                          <span>Limpar histórico</span>
                        </button>
                      </div>
                    </div>
                  ` : `
                    <button type="button" class="recent-hide-stage-btn" id="btn-stage-hide-recent" title="Ocultar Últimas tocadas no Modo Palco" aria-label="Ocultar Últimas tocadas no Modo Palco">
                      <svg class="ico-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><line x1="2" y1="2" x2="22" y2="22"/></svg>
                    </button>
                    <button type="button" class="recent-clear-btn" id="btn-clear-recent-all" title="Limpar Últimas tocadas" aria-label="Limpar Últimas tocadas">
                      <svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
                    </button>
                  `}
                </div>
              </div>
              <div class="recent-list-card">
                <div class="recent-strip" id="recent-songs-strip">
                  ${primaryRecent.map((it, idx) => renderRecentCard(it, false, 0, idx)).join('')}
                </div>
                ${extraRecent.length > 0 ? `
                  <div class="recent-extra-collapse ${isRecentExpanded ? 'is-open' : ''}" id="recent-extra-collapse" aria-hidden="${isRecentExpanded ? 'false' : 'true'}">
                    <div class="recent-extra-inner">
                      <div class="recent-strip recent-strip-extra">
                        ${extraRecent.map((it, i) => renderRecentCard(it, true, i, primaryRecent.length + i)).join('')}
                      </div>
                    </div>
                  </div>
                ` : ''}
              </div>
              ${hasMoreRecent ? `
                <div class="recent-footer">
                  <button type="button" class="recent-more-btn ${isRecentExpanded ? 'is-expanded' : ''}" id="btn-toggle-recent-all" data-remaining-count="${extraRecent.length}" aria-expanded="${isRecentExpanded ? 'true' : 'false'}">
                    <span>${isRecentExpanded ? 'Ver menos' : `Ver mais (${extraRecent.length})`}</span>
                    <svg class="ico-svg ico-svg-sm recent-toggle-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
                  </button>
                </div>
              ` : ''}
            </section>
          `;
        } else if (!isStageHome && recentFilter !== 'all') {
          const filterEmptyTxt = recentFilter === 'songs'
            ? 'Nenhuma música tocada recentemente.'
            : (recentFilter === 'playlists' ? 'Nenhum setlist tocado recentemente.' : 'Nenhuma fila tocada recentemente.');
          html += `
            <section class="recent-section recent-layout-${recentLayout}" aria-label="Últimas tocadas">
              <div class="recent-header">
                <h2>Últimas tocadas</h2>
                <div class="recent-header-actions">
                  <button type="button" class="hub-icon-btn" id="btn-hub-recent-settings" title="Configurações de Últimas tocadas" aria-label="Configurações de Últimas tocadas">
                    <svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l-.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
                  </button>
                </div>
              </div>
              <div class="recent-filter-empty">${filterEmptyTxt}</div>
            </section>
          `;
        }
      }

      blocks.recent = html;
      html = '';

      // 2. SEÇÃO E CARD DE PLAYLISTS
      if (state.activeTab === 'Todas' || state.activeTab === 'Setlists') {
        const stageHiddenSet = new Set(Array.isArray(state.stageHiddenPlaylistIds) ? state.stageHiddenPlaylistIds : []);
        const hiddenStageCount = isStageHome
          ? state.playlists.filter(pl => stageHiddenSet.has(pl.id)).length
          : 0;
        const playlistSearchQuery = state.activeTab === 'Setlists' ? pillSearchQuery : normalizePillSearch(q);
        const filteredPls = state.playlists.filter(pl => {
          if (isStageHome && stageHiddenSet.has(pl.id)) return false;
          if (!playlistSearchQuery) return true;
          if (normalizePillSearch(pl.name).includes(playlistSearchQuery)) return true;
          return pl.songIds.some(id => {
            const s = state.songs.find(x => x.id === id);
            return s && normalizePillSearch(`${s.title || ''} ${s.artist || ''}`).includes(playlistSearchQuery);
          });
        });

        const activePlSession = (typeof getActivePlaylistSession === 'function') ? getActivePlaylistSession() : null;
        const pinnedIds = Array.isArray(state.pinnedPlaylistIds) ? state.pinnedPlaylistIds : [];
        const pinnedSet = new Set(pinnedIds);
        const pinnedOrderMap = new Map(pinnedIds.map((id, i) => [id, i]));
        const pinnedCount = state.playlists.filter(pl => pinnedSet.has(pl.id)).length;
        const recentOrderMap = new Map(state.recentPlaylistIds.map((id, i) => [id, i]));
        const sortedRecentPls = [...filteredPls].sort((a, b) => {
          const aPin = pinnedOrderMap.has(a.id);
          const bPin = pinnedOrderMap.has(b.id);
          if (aPin !== bPin) return aPin ? -1 : 1;
          if (aPin && bPin) return pinnedOrderMap.get(a.id) - pinnedOrderMap.get(b.id);
          const aActive = !!(activePlSession && activePlSession.playlistId === a.id);
          const bActive = !!(activePlSession && activePlSession.playlistId === b.id);
          if (aActive !== bActive) return aActive ? -1 : 1;
          if (hp.sortMode === 'alpha') return (a.name || '').localeCompare(b.name || '', 'pt-BR');
          const ua = state.playlistUsage[a.id] || { count: 0, lastUsed: 0 };
          const ub = state.playlistUsage[b.id] || { count: 0, lastUsed: 0 };
          if ((ub.count || 0) !== (ua.count || 0)) return (ub.count || 0) - (ua.count || 0);
          if ((ub.lastUsed || 0) !== (ua.lastUsed || 0)) return (ub.lastUsed || 0) - (ua.lastUsed || 0);
          const ra = recentOrderMap.has(a.id) ? recentOrderMap.get(a.id) : 9999;
          const rb = recentOrderMap.has(b.id) ? recentOrderMap.get(b.id) : 9999;
          if (ra !== rb) return ra - rb;
          return 0;
        });

        const showAllPlaylistsTab = state.activeTab === 'Setlists';
        const plLimit = isStageHome ? 5 : Math.max(1, Math.min(10, Number(hp.playlistsLimit) || 4));
        const topThreePls = showAllPlaylistsTab ? sortedRecentPls : sortedRecentPls.slice(0, plLimit);
        const remainingPls = showAllPlaylistsTab ? [] : sortedRecentPls.slice(plLimit);
        if (remainingPls.length === 0 && state.playlistsPanelOpen) {
          state.playlistsPanelOpen = false;
        }
        const isPanelOpen = remainingPls.length > 0 && !!state.playlistsPanelOpen;
        const visiblePls = isPanelOpen ? sortedRecentPls : topThreePls;

        const pinSvgIcon = `<svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><line x1="12" y1="17" x2="12" y2="22"/><path d="M5 17h14v-2l-2-2V5h1V3H6v2h1v8l-2 2z"/></svg>`;
        const eyeOffSvgIcon = `<svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><line x1="2" y1="2" x2="22" y2="22"/></svg>`;
        const stagePencilMiniSvg = `<svg class="ico-svg stage-lock-pencil-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/></svg>`;
        const stageLockClosedSvg = `<svg class="ico-svg" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>`;
        const stageLockOpenSvg = `<svg class="ico-svg" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/></svg>`;
        const stageHideMode = isStageHome && !!state.stageHideEditMode;
        const stagePinMode = isStageHome && !!state.stagePinEditMode;
        const stageEditLocked = !isStageHome || state.stageEditLocked !== false;
        const stageEditUnlocked = isStageHome && !stageEditLocked;
        const hasStageQuickAction = stageHideMode || stagePinMode;
        const plDecoGuitarWaveSvg = `
          <span class="hub-pl-deco" aria-hidden="true">
            <svg class="hub-pl-deco-guitar" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="m20.5 3.5-5.8 5.8"/><path d="M18.6 2.6 21.4 5.4"/><path d="M14.7 9.3a4 4 0 0 0-5.4 1.1c-.7 1-.9 2-1.8 2.9-.9.9-2.2.7-3.2 1.7a3.8 3.8 0 0 0 0 5.4 3.8 3.8 0 0 0 5.4 0c1-1 .8-2.3 1.7-3.2.9-.9 1.9-1.1 2.9-1.8a4 4 0 0 0 1.1-5.4Z"/><circle cx="9.2" cy="14.8" r="1.1"/></svg>
            <svg class="hub-pl-deco-wave" viewBox="0 0 36 24" width="34" height="22" fill="none">
              <line x1="2" y1="10" x2="2" y2="14" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
              <line x1="7" y1="7" x2="7" y2="17" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
              <line x1="12" y1="4" x2="12" y2="20" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
              <line x1="17" y1="2" x2="17" y2="22" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
              <line x1="22" y1="5" x2="22" y2="19" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
              <line x1="27" y1="8" x2="27" y2="16" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
              <line x1="32" y1="10" x2="32" y2="14" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
            </svg>
          </span>
        `;
        const plPrefs = state.playlistPrefs || (typeof loadPlaylistPrefs === 'function' ? loadPlaylistPrefs() : {});
        if (showAllPlaylistsTab && Array.isArray(filteredPls) && filteredPls.length > 1) {
          const slSortMode = getPillSort('Setlists', 'freq');
          filteredPls.sort((a, b) => {
            if (slSortMode === 'count') {
              const ca = Array.isArray(a.songIds) ? a.songIds.length : 0;
              const cb = Array.isArray(b.songIds) ? b.songIds.length : 0;
              if (cb !== ca) return cb - ca;
            } else if (slSortMode === 'recent') {
              const ta = Number(a.updatedAt || a.createdAt || 0);
              const tb = Number(b.updatedAt || b.createdAt || 0);
              if (tb !== ta) return tb - ta;
            } else if (slSortMode === 'za') {
              return (b.name || '').localeCompare(a.name || '', 'pt-BR');
            } else if (slSortMode === 'az') {
              return (a.name || '').localeCompare(b.name || '', 'pt-BR');
            }
            return 0;
          });
        }
        const plLayout = isStageHome ? 'grid' : 'list';
        const isPlGrid2 = !isStageHome && !showAllPlaylistsTab && hp.playlistsCardStyle === 'grid2';
        const plShowCover = !isStageHome && plLayout !== 'compact' && plPrefs.showCover !== false;
        const plShowDuration = isStageHome || plPrefs.showDuration !== false;
        const plShowQueueOnCard = !isStageHome && plPrefs.showQueueBtn !== false;
        const plListFallbackCoverHtml = `
          <div class="hub-pl-art-card is-fallback" aria-hidden="true">
            <span class="hub-pl-art-fallback-ico">
              <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="m20.5 3.5-5.8 5.8"/><path d="M18.6 2.6 21.4 5.4"/><path d="M14.7 9.3a4 4 0 0 0-5.4 1.1c-.7 1-.9 2-1.8 2.9-.9.9-2.2.7-3.2 1.7a3.8 3.8 0 0 0 0 5.4 3.8 3.8 0 0 0 5.4 0c1-1 .8-2.3 1.7-3.2.9-.9 1.9-1.1 2.9-1.8a4 4 0 0 0 1.1-5.4Z"/><circle cx="9.2" cy="14.8" r="1.1"/></svg>
            </span>
          </div>
        `;
        const renderHubMiniCard = (pl, extraIdx) => {
          const plSongs = (isStageHome && typeof getPlayablePlaylistSongs === 'function')
            ? getPlayablePlaylistSongs(pl)
            : (pl.songIds || []).map(id => state.songs.find(s => s.id === id)).filter(Boolean);
          const cnt = plSongs.length;
          const durTxt = (plShowDuration && cnt > 0 && typeof formatPlaylistTotalDuration === 'function') ? formatPlaylistTotalDuration(plSongs) : '';
          const durClean = durTxt ? durTxt.replace(/^~\s*/, '') : '';
          const songsWord = cnt === 1 ? 'música' : 'músicas';
          const countLabel = `${cnt} ${songsWord}`;
          const summaryTxt = cnt > 0
            ? (durClean ? `${countLabel} • ${durClean}` : countLabel)
            : '0 músicas';
          const isActivePl = !!(activePlSession && activePlSession.playlistId === pl.id);
          const isPinnedPl = pinnedSet.has(pl.id);
          const offlineMetaHtml = '';
          const offlineBtnHtml = '';
          return `
            <div class="hub-pl-mini-card ${typeof extraIdx === 'number' ? 'hub-pl-mini-extra' : ''} ${isActivePl ? 'has-active-session' : ''} ${isPinnedPl ? 'is-pinned-pl' : ''} ${hasStageQuickAction ? 'has-stage-quick-btn' : ''} ${stageEditUnlocked ? 'is-stage-editable' : ''}" ${typeof extraIdx === 'number' ? `style="--stagger-i:${extraIdx}"` : ''} data-mini-pl-card="${escapeHtml(pl.id)}">
              ${!isStageHome ? `
                <div class="hub-pl-title-row">
                  <button type="button" class="hub-pl-mini-open" data-open-hub-pl="${escapeHtml(pl.id)}" title="Abrir setlist${durClean ? ' · ' + durClean : ''}">
                    <span class="hub-pl-mini-name">${escapeHtml(pl.name)}</span>
                    ${isPinnedPl ? `<span class="hub-pl-pin-ico" title="Setlist fixada no topo" aria-hidden="true">${pinSvgIcon}</span>` : ''}
                  </button>
                </div>
              ` : `
                <button type="button" class="hub-pl-mini-open" data-open-hub-pl="${escapeHtml(pl.id)}" title="${stageEditLocked ? 'Tocar setlist' : 'Editar setlist'}${durClean ? ' · ' + durClean : ''}">
                  <span class="hub-pl-mini-name" data-pl-name-marquee="${escapeHtml(pl.name)}">${escapeHtml(pl.name)}</span>
                </button>
              `}
              ${stageHideMode ? `
                <button type="button" class="stage-card-quick-btn is-hide-btn" data-stage-hide-pl="${escapeHtml(pl.id)}" title="Ocultar setlist no Modo Palco" aria-label="Ocultar setlist ${escapeHtml(pl.name)}">
                  ${eyeOffSvgIcon}
                </button>
              ` : (stagePinMode ? `
                <button type="button" class="stage-card-quick-btn is-pin-btn ${isPinnedPl ? 'is-pinned' : ''}" data-stage-toggle-pin-pl="${escapeHtml(pl.id)}" title="${isPinnedPl ? 'Desafixar setlist' : 'Fixar setlist no topo'}" aria-label="${isPinnedPl ? 'Desafixar' : 'Fixar'} ${escapeHtml(pl.name)}" aria-pressed="${isPinnedPl ? 'true' : 'false'}">
                  ${pinSvgIcon}
                </button>
              ` : (stageEditUnlocked ? `
                <span class="stage-pl-edit-corner" title="Toque no card para editar" aria-hidden="true">${stagePencilMiniSvg}</span>
              ` : (isStageHome && isPinnedPl ? `
                <span class="stage-pl-pin-corner" title="Setlist fixada no topo" aria-hidden="true">${pinSvgIcon}</span>
              ` : '')))}
              ${!isStageHome ? `
                <div class="hub-pl-more-menu" data-mini-pl-dropdown="${escapeHtml(pl.id)}" role="menu" aria-label="Opções do setlist" aria-hidden="true">
                  ${!plShowQueueOnCard ? `
                    <button type="button" class="hub-pl-more-item" data-mini-queue-pl="${escapeHtml(pl.id)}" role="menuitem">
                      <svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h12"/><path d="M4 12h12"/><path d="M4 18h7"/><path d="M16 15v6"/><path d="M13 18h6"/></svg>
                      <span>Montar fila</span>
                    </button>
                  ` : ''}
                  <button type="button" class="hub-pl-more-item ${typeof isFavoritePlaylist === 'function' && isFavoritePlaylist(pl.id) ? 'is-active' : ''}" data-pl-menu-fav="${escapeHtml(pl.id)}" role="menuitem">
                    <svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
                    <span>${typeof isFavoritePlaylist === 'function' && isFavoritePlaylist(pl.id) ? 'Remover das favoritas' : 'Adicionar às favoritas'}</span>
                  </button>
                  <button type="button" class="hub-pl-more-item ${isPinnedPl ? 'is-active' : ''}" data-pl-menu-pin="${escapeHtml(pl.id)}" role="menuitem">
                    ${pinSvgIcon}
                    <span>${isPinnedPl ? 'Desafixar' : 'Fixar'}</span>
                  </button>
                  <button type="button" class="hub-pl-more-item" data-rename-pl="${escapeHtml(pl.id)}" role="menuitem">
                    <svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h1a3 3 0 0 1 3 3 3 3 0 0 1 3-3h1"/><path d="M13 20h-1a3 3 0 0 1-3-3 3 3 0 0 1-3 3H5"/><path d="M5 16H4a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h1"/><path d="M13 8h7a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-7"/><path d="M9 7v10"/></svg>
                    <span>Renomear</span>
                  </button>
                  <button type="button" class="hub-pl-more-item" data-pl-menu-share="${escapeHtml(pl.id)}" role="menuitem">
                    <svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><polyline points="16 6 12 2 8 6"/><line x1="12" y1="2" x2="12" y2="15"/></svg>
                    <span>Exportar</span>
                  </button>
                  <button type="button" class="hub-pl-more-item" data-pl-menu-edit="${escapeHtml(pl.id)}" role="menuitem">
                    <svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><line x1="3" y1="6" x2="15" y2="6"/><line x1="3" y1="12" x2="11" y2="12"/><line x1="3" y1="18" x2="11" y2="18"/><path d="M18.5 11.5a2.12 2.12 0 1 1 3 3L16 20l-4 1 1-4 5.5-5.5Z"/></svg>
                    <span>Editar setlist</span>
                  </button>
                  <button type="button" class="hub-pl-more-item is-danger" data-pl-menu-delete="${escapeHtml(pl.id)}" role="menuitem">
                    <svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                    <span>Deletar</span>
                  </button>
                </div>
              ` : ''}
              <div class="hub-pl-mini-actions">
                <span class="hub-pl-mini-summary" title="${escapeHtml(summaryTxt)}">
                  ${isStageHome
                    ? `<span class="stage-summary-count stage-summary-marquee" data-pl-name-marquee="${escapeHtml(countLabel)}">${countLabel}</span>${durClean ? `<span class="stage-summary-dur stage-summary-marquee" data-pl-name-marquee="${escapeHtml(durClean)}">${escapeHtml(durClean)}</span>` : ''}`
                    : `<span class="hub-pl-meta-inline"><span class="hub-pl-meta-count">${escapeHtml(countLabel)}</span>${durClean ? `<span class="hub-pl-meta-sep" aria-hidden="true">•</span><span class="hub-pl-meta-dur">${escapeHtml(durClean)}</span>` : ''}${offlineMetaHtml}</span>`
                  }
                </span>
                ${!isStageHome
                  ? (plShowCover
                      ? (typeof renderSetlistArtThumbHtml === 'function'
                          ? renderSetlistArtThumbHtml(pl, (plLayout === 'list' || plLayout === 'grid2') ? plListFallbackCoverHtml : plDecoGuitarWaveSvg)
                          : ((plLayout === 'list' || plLayout === 'grid2') ? plListFallbackCoverHtml : plDecoGuitarWaveSvg))
                      : (plLayout === 'grid' ? plDecoGuitarWaveSvg : ''))
                  : ''}
                ${!isStageHome ? renderHubPlG2CoversHtml(pl) : ''}
                ${isActivePl ? `
                  <div class="hub-pl-resume-group" role="group" aria-label="Continuar ou cancelar setlist">
                    <button type="button" class="hub-pl-pill-icon hub-pl-resume-btn" data-mini-resume-pl="${escapeHtml(pl.id)}" title="Continuar setlist" aria-label="Continuar setlist">
                      <svg viewBox="0 0 24 24" fill="currentColor" stroke="none" aria-hidden="true"><polygon points="7 5 19 12 7 19 7 5"/></svg>
                      <span class="hub-pl-resume-label">Continuar</span>
                    </button>
                    <button type="button" class="hub-pl-pill-icon danger hub-pl-stop-btn" data-mini-stop-pl="${escapeHtml(pl.id)}" title="Cancelar setlist" aria-label="Cancelar setlist">
                      <svg viewBox="0 0 24 24" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
                    </button>
                  </div>
                ` : `
                  ${!isStageHome ? `
                    <div class="hub-pl-play-btns">
                      ${plShowQueueOnCard ? `
                        <button type="button" class="hub-pl-pill-icon hub-pl-rect-queue" data-mini-queue-pl="${escapeHtml(pl.id)}" title="Montar fila com este setlist" aria-label="Montar fila de ${escapeHtml(pl.name)}">
                          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6h12"/><path d="M4 12h12"/><path d="M4 18h7"/><path d="M16 15v6"/><path d="M13 18h6"/></svg>
                          <span class="hub-pl-pill-label">Fila</span>
                        </button>
                      ` : ''}
                      ${offlineBtnHtml}
                      <button type="button" class="hub-pl-pill-icon hub-pl-rect-play" data-mini-play-toggle="${escapeHtml(pl.id)}" title="Tocar setlist" aria-label="Tocar setlist ${escapeHtml(pl.name)}">
                        <svg viewBox="0 0 24 24" fill="currentColor" stroke="none" aria-hidden="true"><path d="M5.5 5.8c0-1.15 1.25-1.86 2.24-1.28l10.2 6.2c.98.59.98 1.97 0 2.56l-10.2 6.2c-.99.58-2.24-.13-2.24-1.28V5.8z"/></svg>
                      </button>
                    </div>
                  ` : `
                    <button type="button" class="hub-pl-pill-icon" data-mini-play-toggle="${escapeHtml(pl.id)}" title="Opções de reprodução" aria-label="Opções de reprodução">
                      <svg viewBox="0 0 24 24" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="6 4 20 12 6 20 6 4"/></svg>
                      <span class="hub-pl-pill-label">Tocar</span>
                    </button>
                  `}
                `}
              </div>
              <div class="hub-pl-play-popover view-hidden" data-mini-play-pop="${escapeHtml(pl.id)}" data-mini-pop="play" role="group" aria-label="Modo de reprodução">
                <button type="button" class="hub-pl-pill-icon" data-mini-seq-pl="${escapeHtml(pl.id)}" title="Tocar em sequência com rolagem" aria-label="Tocar em sequência">
                  <svg viewBox="0 0 24 24" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6h16"/><path d="M4 12h16"/><path d="M4 18h11"/><path d="m18 15 3 3-3 3"/></svg>
                  <span class="hub-pl-pill-label">Sequência</span>
                </button>
                <button type="button" class="hub-pl-pill-icon" data-mini-shuf-pl="${escapeHtml(pl.id)}" title="Tocar aleatório com rolagem" aria-label="Tocar aleatório">
                  <svg viewBox="0 0 24 24" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 3h5v5"/><path d="M4 20 21 3"/><path d="M21 16v5h-5"/><path d="m15 15 6 6"/><path d="m4 4 5 5"/></svg>
                  <span class="hub-pl-pill-label">Aleatório</span>
                </button>
                <button type="button" class="hub-pl-pill-icon danger" data-mini-cancel-pl="${escapeHtml(pl.id)}" title="Cancelar" aria-label="Cancelar">
                  <svg viewBox="0 0 24 24" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
                </button>
              </div>
            </div>
          `;
        };
        window._renderHomePlaylistCardItem = renderHubMiniCard;

        const hiddenStagePls = isStageHome
          ? state.playlists.filter(pl => stageHiddenSet.has(pl.id))
          : [];
        if (hiddenStagePls.length === 0 && state.stageHiddenPopupOpen) {
          state.stageHiddenPopupOpen = false;
        }
        const stageHiddenPopupOpen = isStageHome && !!state.stageHiddenPopupOpen && hiddenStagePls.length > 0;
        html += `
          <section class="home-hub-section" aria-label="Setlists">
            ${showAllPlaylistsTab ? `
              <div class="hub-section-header home-pill-toolbar">
                ${renderPillSearchField('Buscar setlist ou música', 'Buscar setlist ou música', `
                  ${renderPillSortControl('Setlists', SETLIST_SORT_OPTIONS, getPillSort('Setlists', 'freq'))}
                  <div class="recent-menu-wrap custom-tab-menu-wrap custom-tab-top-menu-wrap">
                    <button type="button" class="home-pill-kebab-btn" id="btn-custom-tab-kebab" title="Opções de Setlists" aria-label="Opções de Setlists" aria-haspopup="menu" aria-expanded="false">
                      <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" stroke="none" aria-hidden="true"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg>
                    </button>
                    <div class="recent-kebab-menu custom-tab-top-menu view-hidden" id="custom-tab-kebab-menu" role="menu">
                      <button type="button" class="recent-kebab-item" id="btn-hub-new-playlist" role="menuitem">
                        <svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14"/><path d="M5 12h14"/></svg>
                        <span>Novo setlist</span>
                      </button>
                      <button type="button" class="recent-kebab-item danger" id="btn-hub-delete-setlists" role="menuitem">
                        <svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>
                        <span>Deletar setlists</span>
                      </button>
                    </div>
                  </div>
                `, 'Meus setlists', filteredPls.length)}
              </div>
            ` : ''}
            ${(isStageHome || !showAllPlaylistsTab) ? `
            <div class="hub-section-header ${isStageHome ? 'is-stage-actions-header' : ''}">
              ${!isStageHome ? `<h2>Meus setlists <span class="count-badge">${filteredPls.length}</span></h2>` : ''}
              <div class="hub-header-actions">
                ${isStageHome ? `
                  <button type="button" class="stage-home-filter-btn ${stageHideMode ? 'is-open' : ''}" id="btn-stage-filter-playlists" title="${stageHideMode ? 'Concluir ocultação' : 'Ocultar setlists nos cards'}" aria-label="Ocultar setlists nos cards" aria-pressed="${stageHideMode ? 'true' : 'false'}">
                    <svg class="ico-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>
                  </button>
                  ${hiddenStageCount > 0 ? `
                    <button type="button" class="stage-home-filter-btn ${stageHiddenPopupOpen ? 'is-open' : ''}" id="btn-stage-view-hidden" title="Ver setlists ocultos para restaurar" aria-label="Ver setlists ocultos (${hiddenStageCount})">
                      ${eyeOffSvgIcon}
                      <span class="stage-filter-badge">${hiddenStageCount}</span>
                    </button>
                  ` : ''}
                  <button type="button" class="stage-home-filter-btn stage-home-pin-btn ${stagePinMode ? 'is-open' : ''}" id="btn-stage-pin-playlists" title="${stagePinMode ? 'Concluir fixação' : 'Fixar setlists nos cards'}" aria-label="Fixar setlists nos cards" aria-pressed="${stagePinMode ? 'true' : 'false'}">
                    ${pinSvgIcon}
                  </button>
                  <button type="button" class="stage-home-filter-btn stage-home-edit-lock-btn ${stageEditUnlocked ? 'is-unlocked' : 'is-locked'}" id="btn-stage-edit-lock" title="${stageEditLocked ? 'Edição bloqueada — toque para liberar edição dos setlists' : 'Edição liberada — toque para travar novamente'}" aria-label="${stageEditLocked ? 'Edição bloqueada' : 'Edição liberada'}" aria-pressed="${stageEditLocked ? 'true' : 'false'}">
                    ${stagePencilMiniSvg}
                    ${stageEditLocked ? stageLockClosedSvg : stageLockOpenSvg}
                  </button>
                  <button type="button" class="stage-home-filter-btn stage-home-gear-btn" id="btn-stage-home-settings" title="Configurações do Modo Palco" aria-label="Configurações do Modo Palco">
                    <svg class="ico-svg" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l-.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
                  </button>
                  <button type="button" class="stage-home-filter-btn stage-home-power-icon-btn" id="btn-stage-home-power" title="Desativar Modo Palco" aria-label="Desativar Modo Palco">
                    <svg class="ico-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2v10"/><path d="M18.4 6.6a9 9 0 1 1-12.77.04"/></svg>
                  </button>
                ` : `
                  ${showAllPlaylistsTab ? '' : `
                    ${renderPillsLayoutToggleBtn('id="btn-hub-pl-layout-toggle"')}
                    <button type="button" class="hub-new-amber-btn" id="btn-hub-new-playlist" title="Novo setlist" aria-label="Novo setlist"><svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14"/><path d="M5 12h14"/></svg><span>Novo</span></button>
                  `}
                `}
              </div>
            </div>
            ` : ''}
            ${stageHiddenPopupOpen ? `
              <div class="stage-hidden-popup-backdrop" id="stage-hidden-popup-backdrop" role="dialog" aria-modal="true" aria-label="Setlists ocultos no Modo Palco">
                <div class="stage-hidden-popup-card">
                  <div class="stage-hidden-popup-hdr">
                    <div class="stage-hidden-popup-title-wrap">
                      ${eyeOffSvgIcon}
                      <span>Setlists ocultos (${hiddenStagePls.length})</span>
                    </div>
                    <button type="button" class="stage-hidden-popup-close" id="btn-close-stage-hidden-popup" aria-label="Fechar">
                      <svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
                    </button>
                  </div>
                  <div class="stage-hidden-popup-list">
                    ${hiddenStagePls.map(pl => {
                      const cnt = (pl.songIds || []).filter(id => state.songs.some(s => s.id === id)).length;
                      return `
                        <div class="stage-hidden-popup-row">
                          <div class="stage-hidden-popup-info">
                            <span class="stage-hidden-popup-name">${escapeHtml(pl.name)}</span>
                            <span class="stage-hidden-popup-meta">${cnt} ${cnt === 1 ? 'música' : 'músicas'}</span>
                          </div>
                          <button type="button" class="stage-hidden-restore-btn" data-stage-restore-pl="${escapeHtml(pl.id)}">Restaurar</button>
                        </div>
                      `;
                    }).join('')}
                  </div>
                  <div class="stage-hidden-popup-foot">
                    <button type="button" class="stage-hidden-restore-all-btn" id="btn-stage-show-all-pls">Restaurar todos</button>
                  </div>
                </div>
              </div>
            ` : ''}
            ${state.playlists.length === 0 && !isStageHome ? `
              <div class="hub-pl-empty-first">
                <svg class="ico-svg" viewBox="0 0 24 24" width="28" height="28" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.8-3.8"/></svg>
                <p>Toque na lupa abaixo ou no menu lateral para adicionar suas primeiras cifras.</p>
              </div>
            ` : `
            <div class="playlists-hub-card can-cols-2 pl-layout-${plLayout} ${isPlGrid2 ? 'pl-cols-2' : ''} ${!plShowCover ? 'pl-no-cover' : ''} ${isPanelOpen ? 'open' : ''}" id="playlists-hub-card">
              ${isStageHome ? `
                <div class="stage-hub-card-title">
                  <h2>Setlists <span class="count-badge">${filteredPls.length}</span></h2>
                </div>
              ` : ''}
              <div class="playlists-hub-main">
                <div class="playlists-hub-right">
                  ${topThreePls.length === 0
                    ? (isStageHome && hiddenStageCount > 0
                        ? `<div class="hub-pl-empty stage-pl-all-hidden"><span>Todos os setlists estão ocultos neste modo</span><button type="button" class="stage-pl-filter-action" id="btn-stage-empty-show-all">Mostrar setlists</button></div>`
                        : `<div class="hub-pl-empty">${showAllPlaylistsTab && playlistSearchQuery ? 'Nenhum resultado encontrado.' : 'Nenhum setlist ainda'}</div>`)
                    : `<div class="hub-pl-cards">${topThreePls.map(pl => renderHubMiniCard(pl)).join('')}</div>${remainingPls.length > 0 ? `<div class="hub-pl-extra-collapse ${isPanelOpen ? 'is-open' : ''}" id="hub-pl-extra-collapse" aria-hidden="${isPanelOpen ? 'false' : 'true'}"><div class="hub-pl-extra-inner"><div class="hub-pl-cards hub-pl-extra-cards" id="hub-pl-extra-cards">${remainingPls.map((pl, idx) => renderHubMiniCard(pl, idx)).join('')}</div></div></div>` : ''}`
                  }
                </div>
              </div>
              ${remainingPls.length > 0 ? `
                <div class="playlists-hub-footer">
                  <button type="button" class="playlists-hub-more-btn" id="btn-toggle-playlists-pill" data-remaining-count="${remainingPls.length}" aria-expanded="${isPanelOpen ? 'true' : 'false'}">
                    <span>${isPanelOpen ? 'Ver menos' : `Ver mais (${remainingPls.length})`}</span>
                    <svg class="ico-svg ico-svg-sm playlists-hub-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
                  </button>
                </div>
              ` : ''}
            </div>
            `}
          </section>
        `;
      }

      // 3. CIFRAS (TODAS = SEM PLAYLIST POR ESTILO; ABAS ESTILO/AFINAÇÃO/TOM/ARTISTA = CARDS + ADICIONAR À PLAYLIST)
      blocks.playlists = html;
      html = '';
      if (!isStageHome && state.activeTab !== 'Setlists') {
        const renderSongCardItem = (s, extraIdx, cardOpts) => {
          const extraCls = typeof extraIdx === 'number' ? ' loose-song-extra' : '';
          const extraStyle = typeof extraIdx === 'number' ? ` style="--stagger-i:${extraIdx}"` : '';
          const showQuickPlus = !!(cardOpts && cardOpts.showQuickPlus);
          const isLooseSection = !!(cardOpts && cardOpts.isLooseSection);
          const isInQuickQueue = typeof isSongInFloatingQuickQueue === 'function' ? isSongInFloatingQuickQueue(s.id) : false;
          const isFavSong = typeof isFavoriteSong === 'function' ? isFavoriteSong(s.id) : false;
          const queueBtnHtml = `
            <button type="button" class="hub-pl-pill-icon hub-pl-rect-queue ${isLooseSection ? 'loose-song-queue-btn' : 'song-card-queue-btn'} ${isInQuickQueue ? 'is-in-queue' : ''}" data-loose-add-queue="${escapeHtml(s.id)}" title="${isInQuickQueue ? 'Remover da fila rápida' : 'Adicionar à fila'}" aria-label="${isInQuickQueue ? 'Remover' : 'Adicionar'} ${escapeHtml(s.title)} na fila" aria-pressed="${isInQuickQueue ? 'true' : 'false'}">
              ${isInQuickQueue
                ? `<svg viewBox="0 0 24 24" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>`
                : `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6h12"/><path d="M4 12h12"/><path d="M4 18h7"/><path d="M16 15v6"/><path d="M13 18h6"/></svg>`
              }
              <span class="hub-pl-pill-label">Fila</span>
            </button>`;
          const quickPlusHtml = showQuickPlus ? `
            <button type="button" class="song-quick-add-pl-btn" data-move-song-pl="${escapeHtml(s.id)}" title="Adicionar ao setlist" aria-label="Adicionar ${escapeHtml(s.title)} ao setlist">
              <svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14"/><path d="M5 12h14"/></svg>
            </button>` : '';
          return `
            <article class="song-card cm-song-row${extraCls}${isLooseSection ? ' is-loose-song-card' : ''}"${extraStyle} data-open-song="${escapeHtml(s.id)}">
              ${renderUnifiedSongRowInnerHtml(s, {
                titleClass: 'song-title',
                artistClass: 'song-artist',
                rightClass: isLooseSection ? '' : 'song-badges-right',
                keyClass: isLooseSection ? 'loose-song-key-end' : '',
                showCapo: true,
                showTuning: true,
                showNewDot: true,
                extraActionsHtml: queueBtnHtml + quickPlusHtml
              })}
              <div class="song-card-menu view-hidden" data-song-menu="${escapeHtml(s.id)}" role="menu">
                <button type="button" class="song-card-menu-item ${isFavSong ? 'is-fav-active' : ''}" data-fav-song="${escapeHtml(s.id)}" role="menuitem">
                  <svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
                  <span>${isFavSong ? 'Remover das favoritas' : 'Adicionar às favoritas'}</span>
                </button>
                <button type="button" class="song-card-menu-item" data-edit-song="${escapeHtml(s.id)}" role="menuitem">
                  <svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
                  <span>Editar cifra</span>
                </button>
                <button type="button" class="song-card-menu-item" data-move-song-pl="${escapeHtml(s.id)}" role="menuitem">
                  <svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 15V6"/><path d="M18.5 18a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z"/><path d="M12 12H3"/><path d="M16 6H3"/><path d="M12 18H3"/></svg>
                  <span>Mover para setlist</span>
                </button>
                <button type="button" class="song-card-menu-item danger" data-del-song="${escapeHtml(s.id)}" role="menuitem">
                  <svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/></svg>
                  <span>Excluir cifra</span>
                </button>
              </div>
            </article>`;
        };
        window._renderHomeSongCardItem = renderSongCardItem;

        if (String(state.activeTab || '').startsWith('custom:')) {
          const activeCustomId = String(state.activeTab).slice(7);
          const activeCustomTab = customTabsList.find(t => t.id === activeCustomId);
          if (activeCustomTab) {
            const cPls = (activeCustomTab.playlistIds || [])
              .map(id => state.playlists.find(p => p.id === id))
              .filter(pl => pl && (!pillSearchQuery || normalizePillSearch(pl.name).includes(pillSearchQuery)));
            const cSongs = (activeCustomTab.songIds || [])
              .map(id => state.songs.find(s => s.id === id))
              .filter(s => s && (!pillSearchQuery || normalizePillSearch(`${s.title || ''} ${s.artist || ''}`).includes(pillSearchQuery)));
            const totalC = cPls.length + cSongs.length;
            const customAllSongIds = [];
            const customSongSeen = new Set();
            cSongs.forEach(s => {
              if (s && s.id && !customSongSeen.has(s.id)) {
                customSongSeen.add(s.id);
                customAllSongIds.push(s.id);
              }
            });
            cPls.forEach(pl => {
              (pl.songIds || []).forEach(id => {
                if (id && !customSongSeen.has(id) && state.songs.some(s => s.id === id)) {
                  customSongSeen.add(id);
                  customAllSongIds.push(id);
                }
              });
            });
            const customIdsCsv = customAllSongIds.join(',');
            const customTabFabHtml = `
              <div class="home-custom-tab-empty-actions">
                <button type="button" class="home-custom-tab-del-fab" data-del-custom-tab="${escapeHtml(activeCustomTab.id)}" title="Excluir seção" aria-label="Excluir ${escapeHtml(activeCustomTab.name)}">
                  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/></svg>
                </button>
                <button type="button" class="home-custom-tab-add-fab" data-edit-custom-tab="${escapeHtml(activeCustomTab.id)}" title="Adicionar itens" aria-label="Adicionar itens em ${escapeHtml(activeCustomTab.name)}">
                  <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14"/><path d="M5 12h14"/></svg>
                </button>
              </div>`;
            const customTabKebabHtml = `
              <div class="recent-menu-wrap custom-tab-menu-wrap custom-tab-top-menu-wrap">
                <button type="button" class="home-pill-kebab-btn" id="btn-custom-tab-kebab" title="Opções da seção" aria-label="Opções da seção" aria-haspopup="menu" aria-expanded="false">
                  <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" stroke="none" aria-hidden="true"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg>
                </button>
                <div class="recent-kebab-menu custom-tab-top-menu view-hidden" id="custom-tab-kebab-menu" role="menu">
                  <button type="button" class="recent-kebab-item" data-edit-custom-tab="${escapeHtml(activeCustomTab.id)}" role="menuitem">
                    <svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14"/><path d="M5 12h14"/></svg>
                    <span>Adicionar itens</span>
                  </button>
                  ${customIdsCsv ? `
                    <button type="button" class="recent-kebab-item" data-col-play-ids="${escapeHtml(customIdsCsv)}" data-col-play-label="${escapeHtml(activeCustomTab.name)}" role="menuitem">
                      <svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" fill="currentColor" stroke="none" aria-hidden="true"><path d="M5.5 5.8c0-1.15 1.25-1.86 2.24-1.28l10.2 6.2c.98.59.98 1.97 0 2.56l-10.2 6.2c-.99.58-2.24-.13-2.24-1.28V5.8z"/></svg>
                      <span>Tocar</span>
                    </button>
                    <button type="button" class="recent-kebab-item" data-col-create-setlist="${escapeHtml(customIdsCsv)}" data-col-label="${escapeHtml(activeCustomTab.name)}" role="menuitem">
                      <svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 15V6"/><path d="M18.5 18a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z"/><path d="M12 12H3"/><path d="M16 6H3"/><path d="M12 18H3"/></svg>
                      <span>Criar setlist</span>
                    </button>
                    <button type="button" class="recent-kebab-item" data-col-create-queue="${escapeHtml(customIdsCsv)}" data-col-label="${escapeHtml(activeCustomTab.name)}" role="menuitem">
                      <svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h12"/><path d="M4 12h12"/><path d="M4 18h7"/><path d="M16 15v6"/><path d="M13 18h6"/></svg>
                      <span>Fila rápida</span>
                    </button>
                  ` : ''}
                  <button type="button" class="recent-kebab-item" data-rename-custom-tab="${escapeHtml(activeCustomTab.id)}" role="menuitem">
                    <svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
                    <span>Renomear</span>
                  </button>
                  <button type="button" class="recent-kebab-item is-danger" data-del-custom-tab="${escapeHtml(activeCustomTab.id)}" role="menuitem">
                    <svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/></svg>
                    <span>Excluir seção</span>
                  </button>
                </div>
              </div>`;

            const customSortKey = 'custom:' + activeCustomTab.id;
            const customSortMode = getPillSort(customSortKey, 'az');
            const cSongsSorted = sortSongsByMode(cSongs, customSortMode);
            const isCustomEmpty = (totalC === 0 && !pillSearchQuery);
            if (!isCustomEmpty) {
              html += `
                <section class="section-block home-custom-tab-toolbar-sec">
                  <div class="hub-section-header home-pill-toolbar">
                    ${renderPillSearchField('Buscar músicas ou setlists', 'Buscar músicas ou setlists', `
                      ${renderPillSortControl(customSortKey, SONG_SORT_OPTIONS, customSortMode)}
                      ${customTabKebabHtml}
                    `, activeCustomTab.name || 'Minha seção', totalC)}
                  </div>
                </section>`;
            }

            if (totalC === 0) {
              html += `
                <section class="home-fav-empty" aria-label="${escapeHtml(activeCustomTab.name)}">
                  <p class="home-fav-empty-desc">${pillSearchQuery ? 'Nenhum resultado encontrado.' : 'Adicione setlists ou músicas para acessar tudo rapidamente por aqui.'}</p>
                </section>
                ${isCustomEmpty ? customTabFabHtml : ''}`;
            } else {
              if (cPls.length > 0) {
                const plPrefsC = state.playlistPrefs || (typeof loadPlaylistPrefs === 'function' ? loadPlaylistPrefs() : {});
                const plLayoutC = 'list';
                const plShowCoverC = plLayoutC !== 'compact' && plPrefsC.showCover !== false;
                const plShowDurC = plPrefsC.showDuration !== false;
                const plShowQueueC = plPrefsC.showQueueBtn !== false;
                const activePlSesC = (typeof getActivePlaylistSession === 'function') ? getActivePlaylistSession() : null;
                const pinnedSetC = new Set(Array.isArray(state.pinnedPlaylistIds) ? state.pinnedPlaylistIds : []);
                const pinSvgC = `<svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/></svg>`;
                const decoCSvg = `<span class="hub-pl-deco" aria-hidden="true"><svg class="hub-pl-deco-guitar" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="m20.5 3.5-5.8 5.8"/><path d="M18.6 2.6 21.4 5.4"/><path d="M14.7 9.3a4 4 0 0 0-5.4 1.1c-.7 1-.9 2-1.8 2.9-.9.9-2.2.7-3.2 1.7a3.8 3.8 0 0 0 0 5.4 3.8 3.8 0 0 0 5.4 0c1-1 .8-2.3 1.7-3.2.9-.9 1.9-1.1 2.9-1.8a4 4 0 0 0 1.1-5.4Z"/><circle cx="9.2" cy="14.8" r="1.1"/></svg></span>`;
                const listFallbackC = `<div class="hub-pl-art-card is-fallback" aria-hidden="true"><span class="hub-pl-art-fallback-ico"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="m20.5 3.5-5.8 5.8"/><path d="M18.6 2.6 21.4 5.4"/><path d="M14.7 9.3a4 4 0 0 0-5.4 1.1c-.7 1-.9 2-1.8 2.9-.9.9-2.2.7-3.2 1.7a3.8 3.8 0 0 0 0 5.4 3.8 3.8 0 0 0 5.4 0c1-1 .8-2.3 1.7-3.2.9-.9 1.9-1.1 2.9-1.8a4 4 0 0 0 1.1-5.4Z"/><circle cx="9.2" cy="14.8" r="1.1"/></svg></span></div>`;

                const cPlCardsHtml = cPls.map(pl => {
                  const plSongs = (pl.songIds || []).map(id => state.songs.find(s => s.id === id)).filter(Boolean);
                  const cnt = plSongs.length;
                  const songsWord = cnt === 1 ? 'música' : 'músicas';
                  const countLabel = `${cnt} ${songsWord}`;
                  const durTxt = (plShowDurC && cnt > 0 && typeof formatPlaylistTotalDuration === 'function') ? formatPlaylistTotalDuration(plSongs) : '';
                  const durClean = durTxt ? durTxt.replace(/^~\s*/, '') : '';
                  const summaryTxt = cnt > 0 ? (durClean ? `${countLabel} • ${durClean}` : countLabel) : '0 músicas';
                  const isActivePl = !!(activePlSesC && activePlSesC.playlistId === pl.id);
                  const isPinnedPl = pinnedSetC.has(pl.id);
                  const isFavPl = typeof isFavoritePlaylist === 'function' ? isFavoritePlaylist(pl.id) : false;
                  return `
                    <div class="hub-pl-mini-card ${isActivePl ? 'has-active-session' : ''} ${isPinnedPl ? 'is-pinned-pl' : ''}" data-mini-pl-card="${escapeHtml(pl.id)}">
                      <div class="hub-pl-title-row">
                        <button type="button" class="hub-pl-mini-open" data-open-hub-pl="${escapeHtml(pl.id)}" title="Abrir setlist">
                          <span class="hub-pl-mini-name">${escapeHtml(pl.name)}</span>
                          ${isPinnedPl ? `<span class="hub-pl-pin-ico" aria-hidden="true">${pinSvgC}</span>` : ''}
                        </button>
                      </div>
                      <div class="hub-pl-more-menu" data-mini-pl-dropdown="${escapeHtml(pl.id)}" role="menu" aria-label="Opções do setlist" aria-hidden="true">
                        ${!plShowQueueC ? `
                          <button type="button" class="hub-pl-more-item" data-mini-queue-pl="${escapeHtml(pl.id)}" role="menuitem">
                            <svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h12"/><path d="M4 12h12"/><path d="M4 18h7"/><path d="M16 15v6"/><path d="M13 18h6"/></svg>
                            <span>Montar fila</span>
                          </button>
                        ` : ''}
                        <button type="button" class="hub-pl-more-item ${isFavPl ? 'is-active' : ''}" data-pl-menu-fav="${escapeHtml(pl.id)}" role="menuitem">
                          <svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
                          <span>${isFavPl ? 'Remover das favoritas' : 'Adicionar às favoritas'}</span>
                        </button>
                        <button type="button" class="hub-pl-more-item" data-rename-pl="${escapeHtml(pl.id)}" role="menuitem">
                          <svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h1a3 3 0 0 1 3 3 3 3 0 0 1 3-3h1"/><path d="M13 20h-1a3 3 0 0 1-3-3 3 3 0 0 1-3 3H5"/><path d="M5 16H4a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h1"/><path d="M13 8h7a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-7"/><path d="M9 7v10"/></svg>
                          <span>Renomear</span>
                        </button>
                        <button type="button" class="hub-pl-more-item" data-pl-menu-edit="${escapeHtml(pl.id)}" role="menuitem">
                          <svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><line x1="3" y1="6" x2="15" y2="6"/><line x1="3" y1="12" x2="11" y2="12"/><line x1="3" y1="18" x2="11" y2="18"/><path d="M18.5 11.5a2.12 2.12 0 1 1 3 3L16 20l-4 1 1-4 5.5-5.5Z"/></svg>
                          <span>Editar setlist</span>
                        </button>
                      </div>
                      <div class="hub-pl-mini-actions">
                        <span class="hub-pl-mini-summary" title="${escapeHtml(summaryTxt)}">
                          <span class="hub-pl-meta-inline"><span class="hub-pl-meta-count">${escapeHtml(countLabel)}</span>${durClean ? `<span class="hub-pl-meta-sep" aria-hidden="true">•</span><span class="hub-pl-meta-dur">${escapeHtml(durClean)}</span>` : ''}</span>
                        </span>
                        ${plShowCoverC
                          ? (typeof renderSetlistArtThumbHtml === 'function' ? renderSetlistArtThumbHtml(pl, plLayoutC === 'list' ? listFallbackC : decoCSvg) : decoCSvg)
                          : (plLayoutC === 'grid' ? decoCSvg : '')
                        }
                        ${renderHubPlG2CoversHtml(pl)}
                        ${isActivePl ? `
                          <div class="hub-pl-resume-group" role="group">
                            <button type="button" class="hub-pl-pill-icon hub-pl-resume-btn" data-mini-resume-pl="${escapeHtml(pl.id)}" title="Continuar setlist">
                              <svg viewBox="0 0 24 24" fill="currentColor" stroke="none" aria-hidden="true"><polygon points="7 5 19 12 7 19 7 5"/></svg>
                              <span class="hub-pl-resume-label">Continuar</span>
                            </button>
                            <button type="button" class="hub-pl-pill-icon danger hub-pl-stop-btn" data-mini-stop-pl="${escapeHtml(pl.id)}" title="Cancelar setlist">
                              <svg viewBox="0 0 24 24" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
                            </button>
                          </div>
                        ` : `
                          <div class="hub-pl-play-btns">
                            ${plShowQueueC ? `
                              <button type="button" class="hub-pl-pill-icon hub-pl-rect-queue" data-mini-queue-pl="${escapeHtml(pl.id)}" title="Montar fila">
                                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6h12"/><path d="M4 12h12"/><path d="M4 18h7"/><path d="M16 15v6"/><path d="M13 18h6"/></svg>
                                <span class="hub-pl-pill-label">Fila</span>
                              </button>
                            ` : ''}
                            <button type="button" class="hub-pl-pill-icon hub-pl-rect-play" data-mini-play-toggle="${escapeHtml(pl.id)}" title="Tocar setlist">
                              <svg viewBox="0 0 24 24" fill="currentColor" stroke="none" aria-hidden="true"><path d="M5.5 5.8c0-1.15 1.25-1.86 2.24-1.28l10.2 6.2c.98.59.98 1.97 0 2.56l-10.2 6.2c-.99.58-2.24-.13-2.24-1.28V5.8z"/></svg>
                            </button>
                          </div>
                        `}
                      </div>
                    </div>`;
                }).join('');
                html += `
                  <section class="home-hub-section home-fav-section" aria-label="Setlists">
                    <div class="hub-section-header">
                      <h2>Setlists</h2>
                    </div>
                    <div class="playlists-hub-card can-cols-2 pl-layout-${plLayoutC} ${isPillsGrid2 ? 'pl-cols-2' : ''} ${!plShowCoverC ? 'pl-no-cover' : ''}">
                      <div class="playlists-hub-main">
                        <div class="playlists-hub-right">
                          <div class="hub-pl-cards">${cPlCardsHtml}</div>
                        </div>
                      </div>
                    </div>
                  </section>`;
              }

              if (cSongsSorted.length > 0) {
                html += `
                  <section class="home-hub-section home-fav-section" aria-label="Músicas">
                    <div class="songs-grid can-cols-2 home-custom-tab-songs ${isPillsGrid2 ? 'pl-cols-2' : ''}">${cSongsSorted.map(s => renderSongCardItem(s)).join('')}</div>
                  </section>`;
              }
              html += customTabFabHtml;
            }
          }
        } else if (state.activeTab === 'TodasMusicas') {
          const sortMode = getPillSort('TodasMusicas', 'az');
          const allSongsFiltered = sortSongsByMode(
            state.songs.filter(s => !pillSearchQuery || normalizePillSearch(`${s.title || ''} ${s.artist || ''} ${s.key || ''} ${s.style || ''}`).includes(pillSearchQuery)),
            sortMode
          );
          const allSongsIdsCsv = allSongsFiltered.map(s => s.id).join(',');
          html += `
            <section class="section-block home-custom-tab-toolbar-sec">
              <div class="hub-section-header home-pill-toolbar">
                ${renderPillSearchField('Buscar músicas', 'Buscar músicas', `
                  ${renderPillSortControl('TodasMusicas', SONG_SORT_OPTIONS, sortMode)}
                  <div class="recent-menu-wrap custom-tab-menu-wrap custom-tab-top-menu-wrap">
                    <button type="button" class="home-pill-kebab-btn" id="btn-custom-tab-kebab" title="Opções de Todas" aria-label="Opções de Todas" aria-haspopup="menu" aria-expanded="false">
                      <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" stroke="none" aria-hidden="true"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg>
                    </button>
                    <div class="recent-kebab-menu custom-tab-top-menu view-hidden" id="custom-tab-kebab-menu" role="menu">
                      ${allSongsIdsCsv ? `
                        <button type="button" class="recent-kebab-item" data-col-play-ids="${escapeHtml(allSongsIdsCsv)}" data-col-play-label="Todas as músicas" role="menuitem">
                          <svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" fill="currentColor" stroke="none" aria-hidden="true"><path d="M5.5 5.8c0-1.15 1.25-1.86 2.24-1.28l10.2 6.2c.98.59.98 1.97 0 2.56l-10.2 6.2c-.99.58-2.24-.13-2.24-1.28V5.8z"/></svg>
                          <span>Tocar</span>
                        </button>
                        <button type="button" class="recent-kebab-item" data-col-create-setlist="${escapeHtml(allSongsIdsCsv)}" data-col-label="Todas as músicas" role="menuitem">
                          <svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 15V6"/><path d="M18.5 18a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z"/><path d="M12 12H3"/><path d="M16 6H3"/><path d="M12 18H3"/></svg>
                          <span>Criar setlist</span>
                        </button>
                        <button type="button" class="recent-kebab-item" data-col-create-queue="${escapeHtml(allSongsIdsCsv)}" data-col-label="Todas as músicas" role="menuitem">
                          <svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h12"/><path d="M4 12h12"/><path d="M4 18h7"/><path d="M16 15v6"/><path d="M13 18h6"/></svg>
                          <span>Fila rápida</span>
                        </button>
                      ` : `
                        <button type="button" class="recent-kebab-item" disabled role="menuitem">
                          <span>Nenhuma música disponível</span>
                        </button>
                      `}
                    </div>
                  </div>
                `, 'Repertório', allSongsFiltered.length)}
              </div>
            </section>`;
          if (allSongsFiltered.length === 0) {
            html += `<section class="home-fav-empty" aria-label="Todas"><p class="home-fav-empty-desc">${pillSearchQuery ? 'Nenhuma música encontrada.' : 'Nenhuma música no repertório.'}</p></section>`;
          } else {
            html += `
              <section class="home-hub-section home-fav-section" aria-label="Todas as músicas">
                <div class="songs-grid can-cols-2 home-custom-tab-songs">${allSongsFiltered.map(s => renderSongCardItem(s)).join('')}</div>
              </section>`;
          }
        } else if (state.activeTab === 'Favoritas') {
          const favObj = state.favorites || (typeof loadFavorites === 'function' ? loadFavorites() : { songIds: [], playlistIds: [], queues: [] });
          const favoriteSearchQuery = pillSearchQuery;
          const matchesFavoriteSearch = (value) => !favoriteSearchQuery
            || normalizePillSearch(value).includes(favoriteSearchQuery);
          const favPls = (favObj.playlistIds || [])
            .map(id => state.playlists.find(p => p.id === id))
            .filter(pl => pl && matchesFavoriteSearch(pl.name));
          const favQueues = (favObj.queues || [])
            .map(qItem => {
              const qSongs = (qItem.songIds || []).map(id => state.songs.find(s => s.id === id)).filter(Boolean);
              return qSongs.length ? { queue: qItem, songs: qSongs } : null;
            })
            .filter(item => item && matchesFavoriteSearch(item.queue.name || 'Fila de reprodução'));
          const favSongs = (favObj.songIds || [])
            .map(id => state.songs.find(s => s.id === id))
            .filter(s => s && matchesFavoriteSearch(`${s.title || ''} ${s.artist || ''}`));

          const favSortMode = getPillSort('Favoritas', 'az');
          const favSongsSorted = sortSongsByMode(favSongs, favSortMode);
          const favSongIdsCsvTop = favSongsSorted.map(s => s.id).join(',');
          html += `
            <section class="section-block home-custom-tab-toolbar-sec">
              <div class="hub-section-header home-pill-toolbar">
                ${renderPillSearchField('Buscar nas favoritas', 'Buscar nas favoritas', `
                  ${renderPillSortControl('Favoritas', SONG_SORT_OPTIONS, favSortMode)}
                  <div class="recent-menu-wrap custom-tab-menu-wrap custom-tab-top-menu-wrap">
                    <button type="button" class="home-pill-kebab-btn" id="btn-custom-tab-kebab" title="Opções das favoritas" aria-label="Opções das favoritas" aria-haspopup="menu" aria-expanded="false">
                      <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" stroke="none" aria-hidden="true"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg>
                    </button>
                    <div class="recent-kebab-menu custom-tab-top-menu view-hidden" id="custom-tab-kebab-menu" role="menu">
                      ${favSongsSorted.length > 0 ? `
                        <button type="button" class="recent-kebab-item" data-col-play-ids="${escapeHtml(favSongIdsCsvTop)}" data-col-play-label="Músicas favoritas" role="menuitem">
                          <svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" fill="currentColor" stroke="none" aria-hidden="true"><path d="M5.5 5.8c0-1.15 1.25-1.86 2.24-1.28l10.2 6.2c.98.59.98 1.97 0 2.56l-10.2 6.2c-.99.58-2.24-.13-2.24-1.28V5.8z"/></svg>
                          <span>Tocar</span>
                        </button>
                        <button type="button" class="recent-kebab-item" data-col-create-setlist="${escapeHtml(favSongIdsCsvTop)}" data-col-label="Músicas favoritas" role="menuitem">
                          <svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 15V6"/><path d="M18.5 18a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z"/><path d="M12 12H3"/><path d="M16 6H3"/><path d="M12 18H3"/></svg>
                          <span>Criar setlist</span>
                        </button>
                        <button type="button" class="recent-kebab-item" data-col-create-queue="${escapeHtml(favSongIdsCsvTop)}" data-col-label="Músicas favoritas" role="menuitem">
                          <svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h12"/><path d="M4 12h12"/><path d="M4 18h7"/><path d="M16 15v6"/><path d="M13 18h6"/></svg>
                          <span>Fila rápida</span>
                        </button>
                      ` : `
                        <button type="button" class="recent-kebab-item" disabled role="menuitem">
                          <span>Nenhuma favorita</span>
                        </button>
                      `}
                    </div>
                  </div>
                `, 'Músicas favoritas', favSongsSorted.length)}
              </div>
            </section>`;

          if (favSongsSorted.length === 0) {
            html += `
              <section class="home-fav-empty" aria-label="Favoritas">
                <div class="home-fav-empty-ico" aria-hidden="true">
                  <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
                </div>
                <div class="home-fav-empty-title">${favoriteSearchQuery ? 'Nenhuma favorita encontrada' : 'Nenhuma favorita ainda'}</div>
                <p class="home-fav-empty-desc">${favoriteSearchQuery ? 'Tente buscar por outro nome.' : 'Use os 3 pontinhos (⋮) em qualquer Música para adicionar aqui.'}</p>
              </section>`;
          } else {
            html += `
              <section class="home-hub-section home-fav-section" aria-label="Favoritas">
                <div class="songs-grid can-cols-2 home-custom-tab-songs ${isPillsGrid2 ? 'pl-cols-2' : ''}">${favSongsSorted.map(s => renderSongCardItem(s)).join('')}</div>
              </section>`;
          }
        } else if (CATEGORY_TABS.includes(state.activeTab)) {
          const allMatchedSongs = state.songs.filter(s => {
            if (!q) return true;
            return (s.title || '').toLowerCase().includes(q) ||
                   (s.artist || '').toLowerCase().includes(q) ||
                   (s.style || '').toLowerCase().includes(q);
          });

          const formatKeyDisplay = (key) => {
            const value = String(key || 'C').trim();
            const match = value.match(/^([A-G](?:#|b)?)(m?)$/i);
            if (!match) return value;
            const root = match[1][0].toUpperCase() + match[1].slice(1);
            const noteNames = {
              C: 'Dó',
              'C#': 'Dó#',
              Db: 'Réb',
              D: 'Ré',
              'D#': 'Ré#',
              Eb: 'Mib',
              E: 'Mi',
              F: 'Fá',
              'F#': 'Fá#',
              Gb: 'Solb',
              G: 'Sol',
              'G#': 'Sol#',
              Ab: 'Láb',
              A: 'Lá',
              'A#': 'Lá#',
              Bb: 'Sib',
              B: 'Si'
            };
            const noteName = noteNames[root];
            if (!noteName) return value;
            return `${value} • (${noteName}${match[2] ? ' menor' : ''})`;
          };

          const buildSuggestedPlName = (tabName, grpKey) => {
            if (tabName === 'Afinação') return `Afinação ${grpKey}`;
            if (tabName === 'Tom') return `Cifras no Tom ${grpKey}`;
            if (tabName === 'Estilo') return `Estilo ${grpKey}`;
            if (tabName === 'Artista') return `Cifras de ${grpKey}`;
            return grpKey;
          };

          const grouped = {};
          const songGroupNames = new Map();
          for (const s of allMatchedSongs) {
            let grpKey = (s.style || 'Outros').trim() || 'Outros';
            if (state.activeTab === 'Afinação') {
              const tMeta = (typeof getSongTuningMeta === 'function')
                ? getSongTuningMeta(s.tuning || '')
                : { label: 'Padrão (E A D G B E)' };
              grpKey = tMeta.label || 'Padrão (E A D G B E)';
            } else if (state.activeTab === 'Tom') {
              grpKey = s.key || 'C';
            } else if (state.activeTab === 'Artista') {
              grpKey = (s.artist || 'Sem artista').trim() || 'Sem artista';
            }
            if (!grouped[grpKey]) grouped[grpKey] = [];
            grouped[grpKey].push(s);
            songGroupNames.set(s.id, grpKey);
          }

          const catSortMode = getPillSort(state.activeTab, 'count');
          const groupNames = Object.keys(grouped).sort((a, b) => {
            if (catSortMode === 'count') {
              const diff = grouped[b].length - grouped[a].length;
              if (diff !== 0) return diff;
              return a.localeCompare(b, 'pt-BR');
            }
            if (catSortMode === 'za') {
              return b.localeCompare(a, 'pt-BR');
            }
            if (state.activeTab === 'Tom') {
              const ka = getChromaticRank(a);
              const kb = getChromaticRank(b);
              if (ka !== kb) return ka - kb;
            }
            if (state.activeTab === 'Afinação') {
              if (a.startsWith('Padrão')) return -1;
              if (b.startsWith('Padrão')) return 1;
            }
            return a.localeCompare(b, 'pt-BR');
          });
          const categorySearchQuery = pillSearchQuery;
          const isTomTab = state.activeTab === 'Tom';
          const matchingCategorySongs = categorySearchQuery
            ? allMatchedSongs.filter(s => normalizePillSearch(`${s.title || ''} ${s.artist || ''}`).includes(categorySearchQuery))
            : [];
          const matchingCategoryGroups = categorySearchQuery
            ? groupNames.filter(grp => normalizePillSearch(`${grp} ${isTomTab ? formatKeyDisplay(grp) : grp}`).includes(categorySearchQuery))
            : [];
          const categorySearchGroupSet = new Set(matchingCategoryGroups);
          matchingCategorySongs.forEach(song => {
            const group = songGroupNames.get(song.id);
            if (group) categorySearchGroupSet.add(group);
          });
          const categorySearchGroupNames = groupNames.filter(grp => categorySearchGroupSet.has(grp));
          const categoryResultSongIds = new Set(matchingCategorySongs.map(song => song.id));
          matchingCategoryGroups.forEach(grp => {
            grouped[grp].forEach(song => categoryResultSongIds.add(song.id));
          });
          const categoryResultSongs = categorySearchQuery
            ? allMatchedSongs.filter(song => categoryResultSongIds.has(song.id))
            : [];

          if (state.homeGroupFilter && !grouped[state.homeGroupFilter]) {
            state.homeGroupFilter = null;
          }

          if (groupNames.length === 0) {
            html += `<div class="empty-state">Nenhuma cifra encontrada.</div>`;
          } else if (state.homeGroupFilter && grouped[state.homeGroupFilter]) {
            const selKey = state.homeGroupFilter;
            const detailSortKey = `${state.activeTab}:detail`;
            const detailSortMode = getPillSort(detailSortKey, 'az');
            const selSongsRaw = grouped[selKey].filter(s => !pillSearchQuery || normalizePillSearch(`${s.title || ''} ${s.artist || ''} ${s.key || ''} ${s.style || ''}`).includes(pillSearchQuery));
            const selSongs = sortSongsByMode(selSongsRaw, detailSortMode);
            const selTitle = state.activeTab === 'Tom' ? formatKeyDisplay(selKey) : selKey;
            const selSuggest = buildSuggestedPlName(state.activeTab, selKey);
            const selIdsCsv = selSongs.map(x => x.id).join(',');
            html += `
              <section class="section-block home-custom-tab-toolbar-sec">
                <div class="hub-section-header home-pill-toolbar">
                  ${renderPillSearchField(`Buscar em ${selTitle}`, `Buscar músicas em ${selTitle}`, `
                    ${renderPillSortControl(detailSortKey, SONG_SORT_OPTIONS, detailSortMode)}
                    <div class="recent-menu-wrap custom-tab-menu-wrap custom-tab-top-menu-wrap">
                      <button type="button" class="home-pill-kebab-btn" id="btn-custom-tab-kebab" title="Opções de ${escapeHtml(selTitle)}" aria-label="Opções de ${escapeHtml(selTitle)}" aria-haspopup="menu" aria-expanded="false">
                        <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" stroke="none" aria-hidden="true"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg>
                      </button>
                      <div class="recent-kebab-menu custom-tab-top-menu view-hidden" id="custom-tab-kebab-menu" role="menu">
                        ${selIdsCsv ? `
                          <button type="button" class="recent-kebab-item" data-col-play-ids="${escapeHtml(selIdsCsv)}" data-col-play-label="${escapeHtml(selTitle)}" role="menuitem">
                            <svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" fill="currentColor" stroke="none" aria-hidden="true"><path d="M5.5 5.8c0-1.15 1.25-1.86 2.24-1.28l10.2 6.2c.98.59.98 1.97 0 2.56l-10.2 6.2c-.99.58-2.24-.13-2.24-1.28V5.8z"/></svg>
                            <span>Tocar</span>
                          </button>
                          <button type="button" class="recent-kebab-item" data-col-create-setlist="${escapeHtml(selIdsCsv)}" data-col-label="${escapeHtml(selSuggest)}" role="menuitem">
                            <svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 15V6"/><path d="M18.5 18a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z"/><path d="M12 12H3"/><path d="M16 6H3"/><path d="M12 18H3"/></svg>
                            <span>Criar setlist</span>
                          </button>
                          <button type="button" class="recent-kebab-item" data-col-create-queue="${escapeHtml(selIdsCsv)}" data-col-label="${escapeHtml(selTitle)}" role="menuitem">
                            <svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h12"/><path d="M4 12h12"/><path d="M4 18h7"/><path d="M16 15v6"/><path d="M13 18h6"/></svg>
                            <span>Fila rápida</span>
                          </button>
                        ` : `
                          <button type="button" class="recent-kebab-item" disabled role="menuitem">
                            <span>Nenhuma música disponível</span>
                          </button>
                        `}
                      </div>
                    </div>
                  `, selTitle, selSongs.length)}
                </div>
              </section>
              <section class="section-block">
                <div class="home-cat-detail-head">
                  <div class="home-cat-detail-left">
                    <button type="button" class="home-cat-back-btn" id="btn-home-cat-back" aria-label="Voltar">
                      <svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>
                      <span>${escapeHtml(state.activeTab)}</span>
                    </button>
                    <span class="home-cat-detail-pill" title="${escapeHtml(selTitle)}">${escapeHtml(selTitle)}</span>
                  </div>
                </div>
                <div class="songs-grid can-cols-2 home-cat-detail-songs ${isPillsGrid2 ? 'pl-cols-2' : ''}">${selSongs.map(s => renderSongCardItem(s)).join('')}</div>
              </section>`;
          } else {
            const isTuningTab = state.activeTab === 'Afinação';
            const renderCategoryGroupCard = (grp) => {
              const list = grouped[grp];
              const label = isTomTab ? formatKeyDisplay(grp) : grp;
              const suggestName = buildSuggestedPlName(state.activeTab, grp);
              const cnt = list.length;
              const songsWord = cnt === 1 ? 'música' : 'músicas';
              const durTxt = (typeof formatPlaylistTotalDuration === 'function') ? formatPlaylistTotalDuration(list) : '';
              const durClean = durTxt ? durTxt.replace(/^~\s*/, '') : '';
              const catSubTxt = durClean ? `${cnt} ${songsWord} • ${durClean}` : `${cnt} ${songsWord}`;
              const idsCsv = list.map(x => x.id).join(',');
              let titleHtml = `<span class="home-cat-card-name" data-pl-name-marquee="${escapeHtml(label)}">${escapeHtml(label)}</span>`;
              if (isTuningTab) {
                const match = grp.match(/^(.+?)\s*(\([^)]+\))$/);
                if (match) {
                  titleHtml = `<span class="home-cat-card-name is-tuning-name">${escapeHtml(match[1])} <span class="home-cat-tuning-notes">${escapeHtml(match[2])}</span></span>`;
                }
              }
              return `
                <div class="home-cat-card ${isTuningTab ? 'is-tuning-card' : ''} ${isTomTab ? 'is-key-card' : ''}" data-home-group-pick="${escapeHtml(grp)}" role="button" tabindex="0">
                  ${renderGroupListCoverHtml(list, `${state.activeTab}:${grp}`)}
                  <div class="home-cat-card-main">
                    ${titleHtml}
                    <span class="home-cat-card-sub">${escapeHtml(catSubTxt)}</span>
                  </div>
                  ${renderSongsG2CoversHtml(list)}
                  <div class="home-cat-actions">
                    <button type="button" class="hub-pl-pill-icon hub-pl-rect-play home-col-play-btn" data-col-play-ids="${escapeHtml(idsCsv)}" data-col-play-label="${escapeHtml(label)}" title="Tocar ${escapeHtml(label)}" aria-label="Tocar ${escapeHtml(label)}">
                      <svg viewBox="0 0 24 24" fill="currentColor" stroke="none" aria-hidden="true"><path d="M5.5 5.8c0-1.15 1.25-1.86 2.24-1.28l10.2 6.2c.98.59.98 1.97 0 2.56l-10.2 6.2c-.99.58-2.24-.13-2.24-1.28V5.8z"/></svg>
                    </button>
                  </div>
                  <div class="song-card-menu home-col-plus-menu view-hidden" data-col-plus-menu="cat:${escapeHtml(state.activeTab)}:${escapeHtml(grp)}" role="menu">
                    <button type="button" class="song-card-menu-item" data-col-create-setlist="${escapeHtml(idsCsv)}" data-col-label="${escapeHtml(suggestName)}" role="menuitem">
                      <svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 15V6"/><path d="M18.5 18a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z"/><path d="M12 12H3"/><path d="M16 6H3"/><path d="M12 18H3"/></svg>
                      <span>Criar setlist</span>
                    </button>
                    <button type="button" class="song-card-menu-item" data-col-create-queue="${escapeHtml(idsCsv)}" data-col-label="${escapeHtml(label)}" role="menuitem">
                      <svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h12"/><path d="M4 12h12"/><path d="M4 18h7"/><path d="M16 15v6"/><path d="M13 18h6"/></svg>
                      <span>Fila rápida</span>
                    </button>
                  </div>
                </div>`;
            };
            const categoryGridClass = `home-cat-grid can-cols-2 ${isPillsGrid2 ? 'pl-cols-2' : ''} ${isTomTab ? 'is-key-grid' : ((isTuningTab || state.activeTab === 'Estilo' || state.activeTab === 'Estilos' || state.activeTab === 'Artista') ? 'is-tuning-grid' : '')}`;
            const renderCategoryGrid = (groups) => groups.length
              ? `<div class="${categoryGridClass}">${groups.map(renderCategoryGroupCard).join('')}</div>`
              : '';
            const searchResultsHtml = categorySearchQuery
              ? `${renderCategoryGrid(categorySearchGroupNames)}${categoryResultSongs.length
                ? `<div class="songs-grid can-cols-2 ${isPillsGrid2 ? 'pl-cols-2' : ''}">${categoryResultSongs.map(s => renderSongCardItem(s)).join('')}</div>`
                : ''}${!categorySearchGroupNames.length && !categoryResultSongs.length
                  ? '<div class="empty-state">Nenhum resultado encontrado.</div>'
                  : ''}`
              : renderCategoryGrid(groupNames);
            const catAllIdsCsv = state.songs.map(s => s.id).join(',');
            const catTabLabel = getTabLabel(state.activeTab);
            const catSectionTitleMap = {
              Estilo: 'Estilos musicais',
              Artista: 'Artistas',
              Tom: 'Tons musicais',
              'Afinação': 'Afinações'
            };
            const catSectionTitle = catSectionTitleMap[state.activeTab] || catTabLabel;
            html += `
              <section class="section-block home-cat-list-sec">
                <div class="hub-section-header home-pill-toolbar">
                  ${renderPillSearchField(`Buscar música ou ${catTabLabel.toLocaleLowerCase('pt-BR')}`, `Filtrar músicas ou ${catTabLabel.toLocaleLowerCase('pt-BR')} em ${catTabLabel}`, `
                    ${renderPillSortControl(state.activeTab, state.activeTab === 'Tom' ? [{ id: 'count', label: 'Mais músicas' }, { id: 'az', label: 'Tom (C → B)' }, { id: 'za', label: 'Z–A' }] : [{ id: 'count', label: 'Mais músicas' }, { id: 'az', label: 'A–Z' }, { id: 'za', label: 'Z–A' }], getPillSort(state.activeTab, 'count'))}
                    <div class="recent-menu-wrap custom-tab-menu-wrap custom-tab-top-menu-wrap">
                      <button type="button" class="home-pill-kebab-btn" id="btn-custom-tab-kebab" title="Opções de ${escapeHtml(catTabLabel)}" aria-label="Opções de ${escapeHtml(catTabLabel)}" aria-haspopup="menu" aria-expanded="false">
                        <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" stroke="none" aria-hidden="true"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg>
                      </button>
                      <div class="recent-kebab-menu custom-tab-top-menu view-hidden" id="custom-tab-kebab-menu" role="menu">
                        ${catAllIdsCsv ? `
                          <button type="button" class="recent-kebab-item" data-col-play-ids="${escapeHtml(catAllIdsCsv)}" data-col-play-label="${escapeHtml(catTabLabel)}" role="menuitem">
                            <svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" fill="currentColor" stroke="none" aria-hidden="true"><path d="M5.5 5.8c0-1.15 1.25-1.86 2.24-1.28l10.2 6.2c.98.59.98 1.97 0 2.56l-10.2 6.2c-.99.58-2.24-.13-2.24-1.28V5.8z"/></svg>
                            <span>Tocar</span>
                          </button>
                          <button type="button" class="recent-kebab-item" data-col-create-setlist="${escapeHtml(catAllIdsCsv)}" data-col-label="${escapeHtml(catTabLabel)}" role="menuitem">
                            <svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 15V6"/><path d="M18.5 18a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z"/><path d="M12 12H3"/><path d="M16 6H3"/><path d="M12 18H3"/></svg>
                            <span>Criar setlist</span>
                          </button>
                          <button type="button" class="recent-kebab-item" data-col-create-queue="${escapeHtml(catAllIdsCsv)}" data-col-label="${escapeHtml(catTabLabel)}" role="menuitem">
                            <svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h12"/><path d="M4 12h12"/><path d="M4 18h7"/><path d="M16 15v6"/><path d="M13 18h6"/></svg>
                            <span>Fila rápida</span>
                          </button>
                        ` : `
                          <button type="button" class="recent-kebab-item" disabled role="menuitem">
                            <span>Nenhuma música disponível</span>
                          </button>
                        `}
                      </div>
                    </div>
                  `, catSectionTitle, categorySearchQuery ? categorySearchGroupNames.length : groupNames.length)}
                </div>
                ${searchResultsHtml}
              </section>`;
          }
        } else {
          // Aba "Todas": bloco unificado no padrão de Playlists e Últimas tocadas
          const looseSorted = [...filteredSongs].sort((a, b) => a.title.localeCompare(b.title, 'pt-BR'));
          if (looseSorted.length === 0) {
            // Mensagem inicial já exibida no bloco superior quando não há setlists/cifras
          } else {
            const looseLimit = Math.max(1, Math.min(20, Math.round(Number(hp.looseSongsLimit) || 3)));
            const primaryLoose = looseSorted.slice(0, looseLimit);
            const extraLoose = looseSorted.slice(looseLimit);
            if (extraLoose.length === 0 && state.looseSongsExpanded) {
              state.looseSongsExpanded = false;
            }
            const isLooseOpen = extraLoose.length > 0 && !!state.looseSongsExpanded;
            html += `
              <section class="home-hub-section" aria-label="Sem setlist">
                <div class="hub-section-header">
                  <h2>Sem setlist <span class="count-badge">${looseSorted.length}</span></h2>
                </div>
                <div class="loose-hub-card ${isLooseOpen ? 'open' : ''}" id="loose-hub-card">
                  <div class="loose-hub-body">
                    <div class="songs-grid">${primaryLoose.map(s => renderSongCardItem(s, undefined, { isLooseSection: true })).join('')}</div>
                    ${extraLoose.length > 0 ? `
                      <div class="loose-extra-collapse ${isLooseOpen ? 'is-open' : ''}" id="loose-extra-collapse" aria-hidden="${isLooseOpen ? 'false' : 'true'}">
                        <div class="loose-extra-inner">
                          <div class="songs-grid loose-extra-grid">${extraLoose.map((s, idx) => renderSongCardItem(s, idx, { isLooseSection: true })).join('')}</div>
                        </div>
                      </div>
                    ` : ''}
                  </div>
                </div>
                ${extraLoose.length > 0 ? `
                  <div class="recent-footer loose-hub-footer">
                    <button type="button" class="recent-more-btn ${isLooseOpen ? 'is-expanded' : ''}" id="btn-toggle-loose-songs" data-remaining-count="${extraLoose.length}" aria-expanded="${isLooseOpen ? 'true' : 'false'}">
                      <span>${isLooseOpen ? 'Ver menos' : `Ver mais (${extraLoose.length})`}</span>
                      <svg class="ico-svg ico-svg-sm recent-toggle-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
                    </button>
                  </div>
                ` : ''}
              </section>`;
          }
        }
      }

      blocks.styles = html;
      html = '';

      const order = isStageHome ? ['playlists', 'resume', 'recent'] : sanitizeHomeSectionOrder(hp.sectionOrder);
      const firstIdxWithContent = order.findIndex(k => !!blocks[k]);
      const lastIdxWithContent = order.reduce((acc, k, i) => (blocks[k] ? i : acc), -1);
      if (reorderMode) {
        html += `
          <div class="home-reorder-banner" role="status">
            <div class="home-reorder-banner-text">
              <strong>Modo de reorganização</strong>
              <span>Arraste pelo ícone <b>⠿</b> ou use ▲ ▼ para trocar os cards de lugar</span>
            </div>
            <button type="button" class="btn-primary btn-sm" id="btn-home-reorder-done">Concluir</button>
          </div>`;
      }
      order.forEach((key, i) => {
        if (!blocks[key]) return;
        if (!reorderMode) {
          html += `<div class="home-block" data-home-block="${key}">${blocks[key]}</div>`;
          return;
        }
        html += `
          <div class="home-block is-reorderable" data-home-block="${key}">
            <div class="home-block-handle" data-reorder-handle="${key}">
              <span class="home-block-grip" aria-hidden="true">⠿</span>
              <span class="home-block-label">${escapeHtml(HOME_SECTION_LABELS[key] || key)}</span>
              <span class="home-block-arrows">
                <button type="button" class="home-block-arrow" data-reorder-move="up" data-reorder-key="${key}" aria-label="Mover para cima" ${i === firstIdxWithContent ? 'disabled' : ''}>▲</button>
                <button type="button" class="home-block-arrow" data-reorder-move="down" data-reorder-key="${key}" aria-label="Mover para baixo" ${i === lastIdxWithContent ? 'disabled' : ''}>▼</button>
              </span>
            </div>
            <div class="home-block-body">${blocks[key]}</div>
          </div>`;
      });

      if (opts && opts._previewOnly) {
        return html;
      }

      const usePager = !isStageHome && !reorderMode && !q && typeof window.homePager === 'object' && window.homePager && typeof window.Swiper === 'function';
      const forceRedraw = !!(opts && opts.force);
      const htmlKey = (isStageHome ? 'S:' : '') + (reorderMode ? 'R:' : 'N:') + (usePager ? ('P:' + state.activeTab + ':') : '') + html;

      if (usePager) {
        const pagerTabs = orderedTabs.slice();
        const activeSlide = window.homePager.ensurePager(pagerTabs, state.activeTab, (newTab) => {
          activateHomeTab(newTab);
          renderHome({ skipEntryAnim: true, force: true, fromPager: true });
        });
        if (activeSlide) {
          if (!forceRedraw && contentEl.dataset.lastHomeHtml === htmlKey && activeSlide.innerHTML) {
            window.homePager.mountHomeQuickQueueBar();
            window.homePager.restoreScrollForTab(state.activeTab);
            return;
          }
          contentEl.dataset.lastHomeHtml = htmlKey;
          contentEl.classList.toggle('is-reordering', reorderMode);
          contentEl.classList.add('no-entry-anim');
          if (state.activeTab === 'Todas') {
            window.homePager.restoreHomeQuickQueueBar();
          }
          window.homePager.saveScrollForTab(state.activeTab);
          activeSlide.dataset.pagerScrollKey = getHomeScrollKey(state.activeTab);
          activeSlide.innerHTML = html;
          // Force a fresh preview when this slide next becomes a neighbor.
          delete activeSlide.dataset.lastPreviewKey;
          window.homePager.mountHomeQuickQueueBar();
          window.homePager.restoreScrollForTab(state.activeTab);
          bindHomeEvents();
          syncHomeCustomTabFabPortal(activeSlide);
          syncHomeFixedPillToolbar(activeSlide);
          window.homePager.preloadNeighbors((neighborTab) => {
            const savedTab = state.activeTab;
            const savedGroup = state.homeGroupFilter;
            const savedSearch = state.homeGroupSearchQuery;
            const savedStyle = state.selectedHomeStyle;
            applyHomeTabContext(neighborTab);
            let previewHtml = '';
            try {
              previewHtml = { html: renderHome({ _previewOnly: true }) || '', scrollKey: getHomeScrollKey(neighborTab) };
            } finally {
              state.activeTab = savedTab;
              state.homeGroupFilter = savedGroup;
              state.homeGroupSearchQuery = savedSearch;
              state.selectedHomeStyle = savedStyle;
            }
            return previewHtml;
          });
          if (state.activeTab === 'Todas') {
            syncHomeFixedPillToolbar(activeSlide);
          }
          if (typeof hydrateSetlistsArtInBackground === 'function') {
            hydrateSetlistsArtInBackground();
          }
          return;
        }
      } else if (window.homePager && window.homePager.isActive()) {
        window.homePager.destroy();
      }

      if (!forceRedraw && contentEl.dataset.lastHomeHtml === htmlKey) {
        return;
      }
      contentEl.dataset.lastHomeHtml = htmlKey;
      contentEl.classList.toggle('is-reordering', reorderMode);
      contentEl.classList.add('no-entry-anim');
      contentEl.innerHTML = html;
      bindHomeEvents();
      syncHomeFixedPillToolbar(contentEl);
      syncHomeCustomTabFabPortal(contentEl);
      if (reorderMode) bindHomeReorderEvents();
      if (!isStageHome && typeof hydrateSetlistsArtInBackground === 'function') {
        hydrateSetlistsArtInBackground();
      }
    }

    function enterHomeReorderMode() {
      state.homeReorderMode = true;
      if (typeof closeSettingsModal === 'function') closeSettingsModal();
      renderHome();
      const el = $('home-content');
      if (el && el.scrollIntoView) el.scrollIntoView({ block: 'start', behavior: 'smooth' });
    }

    function exitHomeReorderMode() {
      state.homeReorderMode = false;
      saveHomePrefs();
      if (typeof gdriveState !== 'undefined' && gdriveState.syncTimer) {
        clearTimeout(gdriveState.syncTimer);
        gdriveState.syncTimer = null;
      }
      if (typeof pushToGoogleDriveNow === 'function' && (!state.syncPrefs || state.syncPrefs.autoSyncOnEdit !== false)) {
        if ((typeof hasValidGoogleToken === 'function' && hasValidGoogleToken()) || (typeof gdriveState !== 'undefined' && gdriveState.userEmail)) {
          pushToGoogleDriveNow(false);
        }
      }
      renderHome();
    }

    function moveHomeSection(key, delta) {
      const hp = state.homePrefs || loadHomePrefs();
      const order = sanitizeHomeSectionOrder(hp.sectionOrder);
      const visible = order.filter(k => document.querySelector(`[data-home-block="${k}"]`));
      const vi = visible.indexOf(key);
      const target = visible[vi + delta];
      if (vi < 0 || !target) return;
      const a = order.indexOf(key);
      const b = order.indexOf(target);
      order.splice(a, 1);
      order.splice(order.indexOf(target) + (delta > 0 ? 1 : 0), 0, key);
      state.homePrefs = Object.assign({}, hp, { sectionOrder: order });
      saveHomePrefs();
      if (typeof cmHaptic === 'function') cmHaptic(8);
      renderHome();
    }

    function bindHomeReorderEvents() {
      const contentEl = $('home-content');
      const done = $('btn-home-reorder-done');
      if (done) done.addEventListener('click', exitHomeReorderMode);

      contentEl.querySelectorAll('[data-reorder-move]').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          moveHomeSection(btn.dataset.reorderKey, btn.dataset.reorderMove === 'up' ? -1 : 1);
        });
        btn.addEventListener('pointerdown', (e) => e.stopPropagation());
      });

      contentEl.querySelectorAll('[data-reorder-handle]').forEach(handle => {
        handle.addEventListener('pointerdown', (e) => {
          if (e.target.closest('[data-reorder-move]')) return;
          if (e.button !== undefined && e.button !== 0) return;
          e.preventDefault();

          const block = handle.closest('.home-block.is-reorderable');
          if (!block) return;

          const rect = block.getBoundingClientRect();
          const startY = e.clientY;
          let lastClientY = e.clientY;
          let active = true;
          let scrollRafId = null;

          // Cria espaço reservado com a altura exata do card para o layout não colapsar
          const placeholder = document.createElement('div');
          placeholder.className = 'home-block-placeholder';
          placeholder.style.height = rect.height + 'px';
          block.parentNode.insertBefore(placeholder, block);

          // Destaca o card em position: fixed para não quebrar o fluxo nem perder o gesto
          block.classList.add('is-dragging');
          block.style.position = 'fixed';
          block.style.left = rect.left + 'px';
          block.style.top = rect.top + 'px';
          block.style.width = rect.width + 'px';
          block.style.height = rect.height + 'px';
          block.style.margin = '0';
          block.style.zIndex = '1000';
          block.style.pointerEvents = 'none';
          block.style.transform = 'translate3d(0, 0, 0)';

          if (typeof cmHaptic === 'function') cmHaptic(10);

          const updatePlaceholderPosition = (clientY) => {
            const others = Array.from(contentEl.querySelectorAll('.home-block.is-reorderable')).filter(b => b !== block);
            for (const other of others) {
              const r = other.getBoundingClientRect();
              const mid = r.top + r.height / 2;
              const otherIsBefore = !!(other.compareDocumentPosition(placeholder) & Node.DOCUMENT_POSITION_FOLLOWING);
              if (otherIsBefore && clientY < mid) {
                contentEl.insertBefore(placeholder, other);
                if (typeof cmHaptic === 'function') cmHaptic(6);
                break;
              } else if (!otherIsBefore && clientY > mid) {
                contentEl.insertBefore(placeholder, other.nextSibling);
                if (typeof cmHaptic === 'function') cmHaptic(6);
                break;
              }
            }
          };

          const autoScrollStep = () => {
            if (!active) { scrollRafId = null; return; }
            const edge = 84;
            const vh = window.innerHeight || 600;
            let delta = 0;
            if (lastClientY < edge) {
              delta = -Math.ceil(((edge - lastClientY) / edge) * 14);
            } else if (lastClientY > vh - edge) {
              delta = Math.ceil(((lastClientY - (vh - edge)) / edge) * 14);
            }
            if (delta !== 0) {
              window.scrollBy(0, delta);
              updatePlaceholderPosition(lastClientY);
            }
            scrollRafId = requestAnimationFrame(autoScrollStep);
          };

          const onMove = (ev) => {
            if (!active) return;
            ev.preventDefault();
            lastClientY = ev.clientY;
            const dy = ev.clientY - startY;
            block.style.transform = `translate3d(0, ${dy}px, 0)`;
            updatePlaceholderPosition(ev.clientY);
          };

          const finish = () => {
            if (!active) return;
            active = false;
            if (scrollRafId) {
              cancelAnimationFrame(scrollRafId);
              scrollRafId = null;
            }
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', finish);
            window.removeEventListener('pointercancel', finish);

            if (placeholder.parentNode) {
              placeholder.parentNode.insertBefore(block, placeholder);
              placeholder.remove();
            }

            block.classList.remove('is-dragging');
            block.style.position = '';
            block.style.left = '';
            block.style.top = '';
            block.style.width = '';
            block.style.height = '';
            block.style.margin = '';
            block.style.zIndex = '';
            block.style.pointerEvents = '';
            block.style.transform = '';

            const newVisible = Array.from(contentEl.querySelectorAll('.home-block.is-reorderable')).map(b => b.dataset.homeBlock);
            const hp = state.homePrefs || loadHomePrefs();
            const hidden = sanitizeHomeSectionOrder(hp.sectionOrder).filter(k => !newVisible.includes(k));
            state.homePrefs = Object.assign({}, hp, { sectionOrder: sanitizeHomeSectionOrder([...newVisible, ...hidden]) });
            saveHomePrefs();
            renderHome({ force: true });
          };

          window.addEventListener('pointermove', onMove, { passive: false });
          window.addEventListener('pointerup', finish);
          window.addEventListener('pointercancel', finish);
          scrollRafId = requestAnimationFrame(autoScrollStep);
        });
      });
    }

    function bindHomeEvents() {
      const contentEl = (window.homePager && window.homePager.isActive() && window.homePager.getActiveSlide()) || $('home-content');

      contentEl.querySelectorAll('[data-edit-custom-tab]').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const cid = btn.dataset.editCustomTab;
          if (!cid) return;
          if (typeof openQueueBuilderModal === 'function') {
            openQueueBuilderModal(null, false, {
              fromFloatingQuickQueue: true,
              customTabTargetId: cid
            });
            if (typeof window.openQueuePickerSheet === 'function') {
              window.openQueuePickerSheet();
            }
          } else if (typeof openCustomTabModal === 'function') {
            openCustomTabModal(cid);
          }
        });
      });

      const btnCustomTabKebab = (contentEl && contentEl.querySelector('#btn-custom-tab-kebab')) || $('btn-custom-tab-kebab');
      const customTabKebabMenu = (contentEl && contentEl.querySelector('#custom-tab-kebab-menu')) || $('custom-tab-kebab-menu');
      if (contentEl) {
        contentEl.querySelectorAll('[data-pill-sort-toggle]').forEach(sortBtn => {
          const pKey = sortBtn.dataset.pillSortToggle;
          const sortMenu = contentEl.querySelector(`[data-pill-sort-menu="${CSS.escape(pKey)}"]`);
          if (!sortMenu) return;
          const openSort = (anchor = sortBtn) => {
            if (customTabKebabMenu) customTabKebabMenu.classList.add('view-hidden');
            if (typeof openContextSheetFromMenu === 'function') {
              anchor.setAttribute('aria-expanded', 'true');
              openContextSheetFromMenu(sortMenu, 'Ordenar', anchor, () => {
                anchor.setAttribute('aria-expanded', 'false');
              });
              return;
            }
            const willOpen = sortMenu.classList.contains('view-hidden');
            sortMenu.classList.toggle('view-hidden', !willOpen);
            anchor.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
          };
          homePillActionHandlers.set(sortBtn, openSort);
          sortBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            openSort();
          });
          sortMenu.querySelectorAll('[data-pill-sort-opt]').forEach(item => {
            item.addEventListener('click', (e) => {
              e.stopPropagation();
              const nextSort = item.dataset.pillSortOpt || 'az';
              if (!state.pillSorts || typeof state.pillSorts !== 'object') state.pillSorts = {};
              state.pillSorts[pKey] = nextSort;
              try { localStorage.setItem('ciframaster_pill_sorts_v1', JSON.stringify(state.pillSorts)); } catch (_) {}
              sortMenu.classList.add('view-hidden');
              sortBtn.setAttribute('aria-expanded', 'false');
              if (typeof renderHome === 'function') renderHome({ skipEntryAnim: true });
            });
          });
        });
      }
      if (btnCustomTabKebab && customTabKebabMenu) {
        const openKebab = (anchor = btnCustomTabKebab) => {
          const activeCustomId = String(state.activeTab || '').startsWith('custom:') ? String(state.activeTab).slice(7) : '';
          const activeCustomTab = (Array.isArray(state.customTabs) ? state.customTabs : []).find(tab => tab && tab.id === activeCustomId);
          let secTitle = '';
          if (activeCustomTab) {
            secTitle = activeCustomTab.name;
          } else if (state.homeGroupFilter) {
            const detailPill = contentEl && contentEl.querySelector('.home-cat-detail-pill');
            secTitle = (detailPill && detailPill.textContent ? detailPill.textContent.trim() : '') || String(state.homeGroupFilter);
          } else if (typeof getTabLabel === 'function' && state.activeTab) {
            secTitle = getTabLabel(state.activeTab);
          } else {
            secTitle = String(state.activeTab || 'Opções');
          }
          if (typeof openContextSheetFromMenu === 'function') {
            anchor.setAttribute('aria-expanded', 'true');
            openContextSheetFromMenu(customTabKebabMenu, { title: secTitle }, anchor, () => {
              anchor.setAttribute('aria-expanded', 'false');
            });
          }
        };
        homePillActionHandlers.set(btnCustomTabKebab, openKebab);
        btnCustomTabKebab.addEventListener('click', (e) => {
          e.stopPropagation();
          openKebab();
        });
      }

      contentEl.querySelectorAll('[data-rename-custom-tab]').forEach(btn => {
        btn.addEventListener('click', async (e) => {
          e.stopPropagation();
          if (customTabKebabMenu) customTabKebabMenu.classList.add('view-hidden');
          const cid = btn.dataset.renameCustomTab;
          const target = (Array.isArray(state.customTabs) ? state.customTabs : []).find(t => t && t.id === cid);
          if (!target) return;
          const nextName = typeof cmPrompt === 'function'
            ? await cmPrompt('Renomear seção', target.name || '', { placeholder: 'Nome da seção', maxLength: 28 })
            : window.prompt('Renomear seção:', target.name || '');
          const clean = String(nextName || '').trim().slice(0, 28);
          if (clean && clean !== target.name) {
            target.name = clean;
            if (typeof saveCustomTabs === 'function') saveCustomTabs(false);
            renderHome({ skipEntryAnim: true });
          }
        });
      });

      contentEl.querySelectorAll('[data-del-custom-tab]').forEach(btn => {
        btn.addEventListener('click', async (e) => {
          e.stopPropagation();
          const cid = btn.dataset.delCustomTab;
          if (!cid || typeof deleteCustomTabById !== 'function') return;
          await deleteCustomTabById(cid);
        });
      });

      // Portal unificado no <body> para menus ⋮ (músicas, filas, favoritas e pílula custom),
      // garantindo exatamente o mesmo Blur/vidro fosco do menu ⋮ dos Setlists.
      if (!window.__homeDropdownPortalCtl) {
        const dd = { menu: null, parent: null, nextSibling: null, btn: null, owners: [], timer: null };
        const restoreMenu = (m, parent, nextSibling) => {
          m.classList.remove('is-portal', 'is-open', 'open-up');
          m.classList.add('view-hidden');
          m.style.left = '';
          m.style.top = '';
          if (parent && parent.isConnected) {
            if (nextSibling && nextSibling.parentNode === parent) {
              parent.insertBefore(m, nextSibling);
            } else {
              parent.appendChild(m);
            }
          } else {
            m.remove();
          }
        };
        dd.close = (immediate) => {
          const m = dd.menu;
          if (!m) return;
          const parent = dd.parent;
          const nextSibling = dd.nextSibling;
          const btn = dd.btn;
          const owners = dd.owners || [];
          dd.menu = dd.parent = dd.nextSibling = dd.btn = null;
          dd.owners = [];
          m.classList.remove('is-open');
          if (btn) btn.setAttribute('aria-expanded', 'false');
          owners.forEach(({ el, cls }) => { if (el && cls) el.classList.remove(cls); });
          if (dd.timer) { clearTimeout(dd.timer); dd.timer = null; }
          if (immediate) { restoreMenu(m, parent, nextSibling); return; }
          dd.timer = setTimeout(() => {
            dd.timer = null;
            if (dd.menu === m) return;
            restoreMenu(m, parent, nextSibling);
          }, 160);
        };
        dd.openedAt = 0;
        dd.open = (btn, menu, owners, point) => {
          if (dd.timer) { clearTimeout(dd.timer); dd.timer = null; }
          if (dd.menu) dd.close(true);
          if (window.__plMoreMenuCtl) window.__plMoreMenuCtl.close(true);

          const parent = menu.parentNode;
          const nextSibling = menu.nextSibling;
          const btnRect = btn ? btn.getBoundingClientRect() : null;
          const dockEl = $('home-dock-wrap');
          const fixedTbEl = $('home-fixed-pill-toolbar');
          const dockTop = Math.min(
            (dockEl && dockEl.offsetParent !== null) ? dockEl.getBoundingClientRect().top : window.innerHeight,
            (fixedTbEl && fixedTbEl.offsetParent !== null) ? fixedTbEl.getBoundingClientRect().top : window.innerHeight
          );
          const headerEl = document.querySelector('.home-header');
          const safeTop = (headerEl ? headerEl.getBoundingClientRect().bottom : 0) + 8;
          const safeBottom = Math.min(window.innerHeight, dockTop) - 10;

          document.body.appendChild(menu);
          menu.classList.remove('view-hidden', 'open-up', 'is-open');
          menu.classList.add('is-portal');
          const mw = menu.offsetWidth || 204;
          const mh = menu.offsetHeight || 180;
          const vw = document.documentElement.clientWidth;

          let left, top, openUp;
          if (point && Number.isFinite(point.x) && Number.isFinite(point.y)) {
            const spaceBelow = safeBottom - point.y;
            const spaceAbove = point.y - safeTop;
            openUp = spaceBelow < mh + 12 && spaceAbove > spaceBelow;
            left = Math.max(8, Math.min(vw - mw - 8, point.x - mw * 0.5));
            top = openUp
              ? Math.max(safeTop, point.y - mh - 10)
              : Math.min(safeBottom - mh, Math.max(safeTop, point.y + 10));
          } else {
            const spaceBelow = safeBottom - btnRect.bottom;
            const spaceAbove = btnRect.top - safeTop;
            openUp = spaceBelow < mh + 8 && spaceAbove > spaceBelow;
            left = Math.max(8, Math.min(vw - mw - 8, btnRect.right - mw));
            top = openUp ? Math.max(safeTop, btnRect.top - mh - 4) : btnRect.bottom + 4;
          }
          menu.style.left = `${Math.round(left)}px`;
          menu.style.top = `${Math.round(top)}px`;
          menu.classList.toggle('open-up', openUp);

          dd.menu = menu;
          dd.parent = parent;
          dd.nextSibling = nextSibling;
          dd.btn = btn;
          dd.openedAt = performance.now();
          dd.owners = Array.isArray(owners) ? owners : [];
          dd.owners.forEach(({ el, cls }) => { if (el && cls) el.classList.add(cls); });
          if (btn && btn.setAttribute && btn.tagName === 'BUTTON') btn.setAttribute('aria-expanded', 'true');
          void menu.offsetWidth;
          menu.classList.add('is-open');
        };
        document.addEventListener('click', (ev) => {
          if (!dd.menu) return;
          if (performance.now() - (dd.openedAt || 0) < 420) return;
          if (ev.target && ev.target.closest && ev.target.closest('.song-card-menu.is-portal, [data-song-menu-toggle], [data-queue-row-menu-toggle], [data-col-plus-toggle]')) return;
          dd.close(false);
        });
        const closeOnMove = () => { if (dd.menu) dd.close(false); };
        window.addEventListener('scroll', closeOnMove, { capture: true, passive: true });
        window.addEventListener('resize', closeOnMove, { passive: true });
        window.__homeDropdownPortalCtl = dd;
      }
      const homeDdCtl = window.__homeDropdownPortalCtl;
      homeDdCtl.close(true);
      document.querySelectorAll('body > .song-card-menu.is-portal').forEach(m => m.remove());

      const closeAllColPlusMenus = (exceptKey) => {
        if (homeDdCtl.menu && homeDdCtl.menu.hasAttribute('data-col-plus-menu')) {
          if (!exceptKey || homeDdCtl.menu.dataset.colPlusMenu !== exceptKey) {
            homeDdCtl.close(true);
          }
        }
      };

      contentEl.querySelectorAll('[data-col-plus-toggle]').forEach(btn => {
        const wrap = btn.closest('.home-col-plus-wrap');
        const menu = wrap && wrap.querySelector('[data-col-plus-menu]');
        if (!wrap || !menu) return;
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const headEl = btn.closest('.home-custom-tab-head, .hub-section-header, .home-cat-card, .home-cat-detail-head');
          const headingEl = headEl && headEl.querySelector('.home-cat-card-name, .home-custom-tab-titles h2, h2');
          const headingClone = headingEl ? headingEl.cloneNode(true) : null;
          if (headingClone) headingClone.querySelectorAll('.count-badge').forEach(badge => badge.remove());
          const heading = headingClone ? headingClone.textContent.trim() : '';
          if (typeof openContextSheetFromMenu === 'function') {
            btn.setAttribute('aria-expanded', 'true');
            openContextSheetFromMenu(menu, {
              title: heading || 'Criar setlist ou fila rápida',
              subtitle: 'Criar setlist ou fila rápida'
            }, () => btn.setAttribute('aria-expanded', 'false'));
            return;
          }
          const secEl = btn.closest('.home-hub-section, .home-block, .section-block');
          homeDdCtl.open(btn, menu, [
            { el: wrap, cls: 'is-open' },
            { el: headEl, cls: 'has-col-plus-open' },
            { el: secEl, cls: 'has-col-plus-open' }
          ]);
        });
      });

      contentEl.querySelectorAll('[data-col-create-setlist]').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          closeAllColPlusMenus();
          const ids = (btn.dataset.colCreateSetlist || '').split(',').filter(Boolean);
          const lbl = (btn.dataset.colLabel || 'Novo Setlist').trim();
          if (!ids.length) {
            showToast('Nenhuma música disponível para criar setlist.', 'info');
            return;
          }
          if (typeof openQueueBuilderModal === 'function') {
            openQueueBuilderModal(null, false, {
              prefillSongIds: ids,
              sourceLabel: lbl,
              suggestedName: lbl,
              createPlaylistMode: true,
              fromFloatingQuickQueue: true
            });
            return;
          }
          if (typeof openPlaylistModal === 'function') {
            openPlaylistModal(null, {
              allowedSongIds: ids,
              prefillSongIds: ids,
              suggestedName: lbl,
              sourceLabel: lbl
            });
          }
        });
      });

      contentEl.querySelectorAll('[data-col-create-queue]').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          closeAllColPlusMenus();
          const ids = (btn.dataset.colCreateQueue || '').split(',').filter(Boolean);
          const lbl = (btn.dataset.colLabel || 'Fila').trim();
          if (!ids.length) {
            showToast('Nenhuma música disponível para criar fila.', 'info');
            return;
          }
          if (typeof openQueueBuilderModal === 'function') {
            openQueueBuilderModal(null, false, {
              prefillSongIds: ids,
              sourceLabel: lbl,
              suggestedName: lbl,
              fromFloatingQuickQueue: true
            });
          }
        });
      });

      contentEl.querySelectorAll('[data-col-play-ids]').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          closeAllColPlusMenus();
          const ids = (btn.dataset.colPlayIds || '').split(',').filter(Boolean);
          const lbl = (btn.dataset.colPlayLabel || 'Tocar').trim();
          if (typeof openCollectionPlayModePopup === 'function') {
            openCollectionPlayModePopup(ids, lbl);
          }
        });
      });

      contentEl.querySelectorAll('[data-bulk-add-pl-ids]').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const ids = (btn.dataset.bulkAddPlIds || '').split(',').filter(Boolean);
          const lbl = btn.dataset.bulkAddPlLabel || 'Grupo';
          const sug = btn.dataset.bulkAddPlSuggest || lbl;
          if (typeof openBulkAddToPlaylistModal === 'function') {
            openBulkAddToPlaylistModal(ids, lbl, sug);
          }
        });
      });

      contentEl.querySelectorAll('[data-home-group-pick]').forEach(card => {
        const openGrp = () => {
          const val = card.dataset.homeGroupPick;
          if (!val) return;
          const wasEmpty = !state.homeGroupFilter;
          state.homeGroupFilter = val;
          state.homeGroupSearchQuery = '';
          if ($('home-view')) $('home-view').classList.remove('is-pill-searching');
          const input = $('home-pill-song-search');
          if (input && document.activeElement === input) input.blur();
          if (window.cmSearchCollapse) window.cmSearchCollapse.resetHome(true);
          if (wasEmpty && typeof syncHomePillNavigation === 'function') syncHomePillNavigation();
          renderHome({ skipEntryAnim: true });
        };
        card.addEventListener('click', (e) => {
          if (e.target.closest('button, [data-bulk-add-pl-ids], .song-card-menu')) return;
          openGrp();
        });
        card.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            openGrp();
          }
        });
      });

      const catBackBtn = $('btn-home-cat-back');
      if (catBackBtn) {
        catBackBtn.addEventListener('click', () => {
          state.homeGroupFilter = null;
          state.homeGroupSearchQuery = '';
          if ($('home-view')) $('home-view').classList.remove('is-pill-searching');
          if (window.cmSearchCollapse) window.cmSearchCollapse.resetHome(true);
          if (typeof syncHomePillNavigation === 'function') syncHomePillNavigation();
          renderHome({ skipEntryAnim: true });
        });
      }

      const categorySearchInput = contentEl.querySelector('#home-pill-song-search');
      if (categorySearchInput) {
        const categorySearchBar = categorySearchInput.closest('.home-pill-song-search');
        ensurePillVoiceSearchButtons(categorySearchBar);
        ensureHomeVoiceSearchBound();
        categorySearchInput.addEventListener('input', () => {
          const value = categorySearchInput.value;
          const selectionStart = categorySearchInput.selectionStart;
          const selectionEnd = categorySearchInput.selectionEnd;
          state.homeGroupSearchQuery = value;
          renderHome({ skipEntryAnim: true });
          const updatedInput = document.querySelector('#home-fixed-pill-toolbar #home-pill-song-search') || contentEl.querySelector('#home-pill-song-search');
          if (updatedInput) {
            updatedInput.focus({ preventScroll: true });
            if (Number.isInteger(selectionStart) && Number.isInteger(selectionEnd)) {
              updatedInput.setSelectionRange(selectionStart, selectionEnd);
            }
          }
        });
      }
      const categorySearchClear = contentEl.querySelector('#btn-home-pill-clear');
      if (categorySearchClear) {
        categorySearchClear.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          state.homeGroupSearchQuery = '';
          renderHome({ skipEntryAnim: true });
          const updatedInput = document.querySelector('#home-fixed-pill-toolbar #home-pill-song-search') || contentEl.querySelector('#home-pill-song-search');
          if (updatedInput) updatedInput.focus({ preventScroll: true });
        });
      }
      const categorySearchIco = contentEl.querySelector('.home-pill-search-ico-btn');
      if (categorySearchIco && categorySearchInput) {
        categorySearchIco.addEventListener('click', (e) => {
          e.preventDefault();
          categorySearchInput.focus({ preventScroll: true });
        });
      }

      const toggleLooseBtn = $('btn-toggle-loose-songs');
      if (toggleLooseBtn) {
        toggleLooseBtn.addEventListener('click', () => {
          state.looseSongsExpanded = !state.looseSongsExpanded;
          const isOpen = !!state.looseSongsExpanded;
          if (isOpen) {
            if (typeof pushNav === 'function') pushNav('home-expand');
          } else if (typeof hasAnyHomeExpanded === 'function' && !hasAnyHomeExpanded() && typeof popNav === 'function') {
            popNav('home-expand');
          }
          const card = $('loose-hub-card');
          const extra = $('loose-extra-collapse');
          const rem = toggleLooseBtn.dataset.remainingCount || '';
          if (card) card.classList.toggle('open', isOpen);
          if (extra) {
            extra.classList.toggle('is-open', isOpen);
            extra.setAttribute('aria-hidden', isOpen ? 'false' : 'true');
          }
          toggleLooseBtn.classList.toggle('is-expanded', isOpen);
          toggleLooseBtn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
          if (typeof toggleLooseBtn.blur === 'function') toggleLooseBtn.blur();
          const lbl = toggleLooseBtn.querySelector('span');
          if (lbl) lbl.textContent = isOpen ? 'Ver menos' : `Ver mais (${rem})`;
          if (isOpen) {
            if (typeof scrollExpandedSectionIntoView === 'function') {
              scrollExpandedSectionIntoView(toggleLooseBtn.closest('.home-hub-section, .home-block') || card, extra);
            }
            setTimeout(() => {
              if (!state.looseSongsExpanded) return;
              if (extra && typeof syncPlaylistNameMarquees === 'function') syncPlaylistNameMarquees(extra);
              if (typeof hydrateRecentArtInBackground === 'function') hydrateRecentArtInBackground();
            }, 360);
          }
        });
      }

      contentEl.querySelectorAll('[data-home-style-card]').forEach(btn => {
        btn.addEventListener('click', () => {
          const st = btn.dataset.homeStyleCard;
          if (!st) return;
          state.selectedHomeStyle = st;
          if (window.cmSearchCollapse) window.cmSearchCollapse.resetHome(true);
          renderHome();
        });
      });

      const homeStyleBackBtn = $('btn-home-style-back');
      if (homeStyleBackBtn) {
        homeStyleBackBtn.addEventListener('click', () => {
          state.selectedHomeStyle = null;
          if (window.cmSearchCollapse) window.cmSearchCollapse.resetHome(true);
          renderHome();
        });
      }

      const togglePlPill = $('btn-toggle-playlists-pill');
      if (togglePlPill) {
        togglePlPill.addEventListener('click', () => {
          state.playlistsPanelOpen = !state.playlistsPanelOpen;
          const isOpen = !!state.playlistsPanelOpen;
          if (isOpen) {
            if (typeof pushNav === 'function') pushNav('home-expand');
          } else if (typeof hasAnyHomeExpanded === 'function' && !hasAnyHomeExpanded() && typeof popNav === 'function') {
            popNav('home-expand');
          }
          const hubCard = $('playlists-hub-card');
          const extraCollapse = $('hub-pl-extra-collapse');
          const extraWrap = $('hub-pl-extra-cards');
          const remCount = togglePlPill.dataset.remainingCount || '';
          if (hubCard) hubCard.classList.toggle('open', isOpen);
          if (extraCollapse) {
            extraCollapse.classList.toggle('is-open', isOpen);
            extraCollapse.setAttribute('aria-hidden', isOpen ? 'false' : 'true');
          }
          togglePlPill.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
          if (typeof togglePlPill.blur === 'function') togglePlPill.blur();
          const lbl = togglePlPill.querySelector('span');
          if (lbl) lbl.textContent = isOpen ? 'Ver menos' : `Ver mais (${remCount})`;
          if (isOpen) {
            if (typeof scrollExpandedSectionIntoView === 'function') {
              scrollExpandedSectionIntoView(togglePlPill.closest('.home-hub-section, .home-block') || hubCard, extraCollapse);
            }
            if (extraWrap && typeof syncPlaylistNameMarquees === 'function') {
              setTimeout(() => { if (state.playlistsPanelOpen) syncPlaylistNameMarquees(extraWrap); }, 360);
            }
          }
        });
      }

      const stageHomeSettingsBtn = $('btn-stage-home-settings');
      if (stageHomeSettingsBtn) {
        stageHomeSettingsBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (typeof openStageModeModal === 'function') openStageModeModal();
        });
      }

      const stageHomePowerBtn = $('btn-stage-home-power');
      if (stageHomePowerBtn) {
        stageHomePowerBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (typeof confirmExitStageMode === 'function') {
            confirmExitStageMode(false);
          } else {
            state.stageMode = false;
            if (typeof syncStageModeUI === 'function') syncStageModeUI();
            renderHome({ skipEntryAnim: true });
          }
        });
      }

      const stageFilterBtn = $('btn-stage-filter-playlists');
      if (stageFilterBtn) {
        stageFilterBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          state.stageHideEditMode = !state.stageHideEditMode;
          if (state.stageHideEditMode) {
            state.stagePinEditMode = false;
            state.stageHiddenPopupOpen = false;
          }
          renderHome({ skipEntryAnim: true });
        });
      }
      if ($('btn-stage-view-hidden')) {
        $('btn-stage-view-hidden').addEventListener('click', (e) => {
          e.stopPropagation();
          state.stageHiddenPopupOpen = !state.stageHiddenPopupOpen;
          renderHome({ skipEntryAnim: true });
        });
      }
      if ($('btn-stage-edit-lock')) {
        $('btn-stage-edit-lock').addEventListener('click', (e) => {
          e.stopPropagation();
          state.stageEditLocked = state.stageEditLocked === false ? true : false;
          if (!state.stageEditLocked) {
            state.stageHideEditMode = false;
            state.stagePinEditMode = false;
            state.stageHiddenPopupOpen = false;
          }
          renderHome({ skipEntryAnim: true });
          showToast(state.stageEditLocked ? 'Edição de setlists travada.' : 'Edição liberada — toque em um setlist para editar.');
        });
      }
      if ($('btn-stage-pin-playlists')) {
        $('btn-stage-pin-playlists').addEventListener('click', (e) => {
          e.stopPropagation();
          state.stagePinEditMode = !state.stagePinEditMode;
          if (state.stagePinEditMode) {
            state.stageHideEditMode = false;
            state.stageHiddenPopupOpen = false;
          }
          renderHome({ skipEntryAnim: true });
        });
      }
      contentEl.querySelectorAll('[data-stage-hide-pl]').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const plId = btn.dataset.stageHidePl;
          if (!plId) return;
          const set = new Set(Array.isArray(state.stageHiddenPlaylistIds) ? state.stageHiddenPlaylistIds : []);
          set.add(plId);
          state.stageHiddenPlaylistIds = Array.from(set);
          state.stageHideEditMode = false;
          if (typeof saveStageHiddenPlaylistIds === 'function') saveStageHiddenPlaylistIds();
          renderHome({ skipEntryAnim: true });
        });
      });
      contentEl.querySelectorAll('[data-stage-toggle-pin-pl]').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const plId = btn.dataset.stageTogglePinPl;
          if (!plId) return;
          const list = Array.isArray(state.pinnedPlaylistIds) ? [...state.pinnedPlaylistIds] : [];
          const idx = list.indexOf(plId);
          if (idx === -1) list.push(plId);
          else list.splice(idx, 1);
          state.pinnedPlaylistIds = list;
          state.stagePinEditMode = false;
          if (typeof savePinnedPlaylistIds === 'function') savePinnedPlaylistIds();
          renderHome({ skipEntryAnim: true });
        });
      });

      // Menu de 3 pontinhos dos cards de setlist — renderizado em "portal" no <body>.
      // Fica fora da árvore da Home: abrir/fechar não muda overflow/z-index de seções
      // inteiras (sem repaint da lista) e só existe 1 camada de GPU, só enquanto aberto.
      if (!window.__plMoreMenuCtl) {
        const ctl = { menu: null, card: null, btn: null, timer: null };
        const restore = (m, card) => {
          m.classList.remove('is-portal', 'is-open', 'open-up');
          m.style.left = '';
          m.style.top = '';
          if (card && card.isConnected) card.appendChild(m);
          else m.remove();
          if (!document.querySelector('.hub-pl-more-menu.is-portal')) {
            document.body.classList.remove('pl-menu-active');
          }
        };
        ctl.close = (immediate) => {
          const m = ctl.menu;
          if (!m) return;
          const card = ctl.card;
          const btn = ctl.btn;
          ctl.menu = ctl.card = ctl.btn = null;
          m.classList.remove('is-open');
          m.setAttribute('aria-hidden', 'true');
          if (btn) btn.setAttribute('aria-expanded', 'false');
          if (card) card.classList.remove('has-menu-open');
          if (ctl.timer) { clearTimeout(ctl.timer); ctl.timer = null; }
          if (immediate) { restore(m, card); return; }
          ctl.timer = setTimeout(() => {
            ctl.timer = null;
            if (ctl.menu === m) return;
            restore(m, card);
          }, 160);
        };
        ctl.openedAt = 0;
        ctl.open = (btn, card, menu, point) => {
          if (ctl.timer) { clearTimeout(ctl.timer); ctl.timer = null; }
          document.querySelectorAll('.hub-pl-more-menu.is-portal:not(.is-open)').forEach(m => {
            const homeCard = document.querySelector(`[data-mini-pl-card="${CSS.escape(m.dataset.miniPlDropdown || '')}"]`);
            restore(m, homeCard);
          });
          if (ctl.menu) ctl.close(true);
          if (window.__homeDropdownPortalCtl) window.__homeDropdownPortalCtl.close(true);

          const anchorRect = (btn || card).getBoundingClientRect();
          const dockEl = $('home-dock-wrap');
          const fixedTbEl = $('home-fixed-pill-toolbar');
          const dockTop = Math.min(
            (dockEl && dockEl.offsetParent !== null) ? dockEl.getBoundingClientRect().top : window.innerHeight,
            (fixedTbEl && fixedTbEl.offsetParent !== null) ? fixedTbEl.getBoundingClientRect().top : window.innerHeight
          );
          const headerEl = document.querySelector('.home-header');
          const safeTop = (headerEl ? headerEl.getBoundingClientRect().bottom : 0) + 8;
          const safeBottom = Math.min(window.innerHeight, dockTop) - 10;

          document.body.appendChild(menu);
          menu.classList.add('is-portal');
          const mw = menu.offsetWidth || 210;
          const mh = menu.offsetHeight || 220;
          const vw = document.documentElement.clientWidth;

          let left, top, openUp;
          if (point && Number.isFinite(point.x) && Number.isFinite(point.y)) {
            const spaceBelow = safeBottom - point.y;
            const spaceAbove = point.y - safeTop;
            openUp = spaceBelow < mh + 12 && spaceAbove > spaceBelow;
            left = Math.max(8, Math.min(vw - mw - 8, point.x - mw * 0.5));
            top = openUp
              ? Math.max(safeTop, point.y - mh - 10)
              : Math.min(safeBottom - mh, Math.max(safeTop, point.y + 10));
          } else {
            const spaceBelow = safeBottom - anchorRect.bottom;
            const spaceAbove = anchorRect.top - safeTop;
            openUp = spaceBelow < mh + 8 && spaceAbove > spaceBelow;
            left = Math.max(8, Math.min(vw - mw - 8, anchorRect.right - mw));
            top = openUp ? Math.max(safeTop, anchorRect.top - mh - 4) : anchorRect.bottom + 4;
          }
          menu.style.left = `${Math.round(left)}px`;
          menu.style.top = `${Math.round(top)}px`;
          menu.classList.toggle('open-up', openUp);

          ctl.menu = menu; ctl.card = card; ctl.btn = btn;
          ctl.openedAt = performance.now();
          card.classList.add('has-menu-open');
          if (btn && btn.setAttribute && btn.tagName === 'BUTTON') btn.setAttribute('aria-expanded', 'true');
          menu.setAttribute('aria-hidden', 'false');
          document.body.classList.add('pl-menu-active');
          void menu.offsetWidth;
          menu.classList.add('is-open');
        };
        document.addEventListener('click', (e) => {
          if (!ctl.menu) return;
          if (performance.now() - (ctl.openedAt || 0) < 420) return;
          if (e.target && e.target.closest && e.target.closest('.hub-pl-more-menu, [data-mini-pl-menu]')) return;
          ctl.close(false);
        });
        // Menu fixo na tela: qualquer rolagem/redimensionamento fecha para não "descolar" do card
        const closeOnMove = () => { if (ctl.menu) ctl.close(false); };
        window.addEventListener('scroll', closeOnMove, { capture: true, passive: true });
        window.addEventListener('resize', closeOnMove, { passive: true });
        window.__plMoreMenuCtl = ctl;
      }
      const plMenuCtl = window.__plMoreMenuCtl;
      // A Home foi re-renderizada: um menu que ainda estava no body pertence a um card que não existe mais
      plMenuCtl.close(true);
      document.querySelectorAll('body > .hub-pl-more-menu').forEach(m => m.remove());
      const closeAllPlMenus = () => plMenuCtl.close(false);


      // ========================================================================
      // SEGURAR PRESSIONADO NOS CARDS DA TELA INICIAL PARA ABRIR MENU DE OPÇÕES
      // ========================================================================
      const LP_IGNORE_SEL = '[data-mini-offline-pl], [data-loose-add-queue], [data-recent-add-queue], [data-mini-queue-pl], [data-mini-play-toggle], [data-mini-resume-pl], [data-mini-stop-pl], [data-mini-seq-pl], [data-mini-shuf-pl], [data-mini-cancel-pl], [data-move-song-pl], [data-remove-recent], [data-col-play-ids], .stage-card-quick-btn, .hub-pl-more-menu, .song-card-menu, input';
      const bindCardLongPress = (card, onOpen) => {
        if (!card || card.dataset.lpBound === '1') return;
        card.dataset.lpBound = '1';
        let lpTimer = null;
        let holdVisualTimer = null;
        let sx = 0, sy = 0;
        let active = false;
        let suppressUntil = 0;

        const clearLp = () => {
          active = false;
          if (lpTimer) { clearTimeout(lpTimer); lpTimer = null; }
          if (holdVisualTimer) { clearTimeout(holdVisualTimer); holdVisualTimer = null; }
          card.classList.remove('is-longpress-holding');
        };

        card.addEventListener('pointerdown', (e) => {
          if (state.stageMode || state.homeReorderMode) return;
          if (card.classList.contains('is-renaming')) return;
          if (e.button !== undefined && e.button !== 0) return;
          if (e.target && e.target.closest && e.target.closest(LP_IGNORE_SEL)) return;
          active = true;
          sx = e.clientX;
          sy = e.clientY;
          clearTimeout(holdVisualTimer);
          holdVisualTimer = setTimeout(() => {
            if (active) card.classList.add('is-longpress-holding');
          }, 120);
          clearTimeout(lpTimer);
          lpTimer = setTimeout(() => {
            if (!active) return;
            active = false;
            lpTimer = null;
            card.classList.remove('is-longpress-holding');
            suppressUntil = performance.now() + 480;
            if (typeof cmHaptic === 'function') cmHaptic(16);
            onOpen({ x: sx, y: sy });
          }, 420);
        }, { passive: true });

        card.addEventListener('pointermove', (e) => {
          if (!active) return;
          if (Math.hypot(e.clientX - sx, e.clientY - sy) > 10) clearLp();
        }, { passive: true });

        card.addEventListener('pointerup', clearLp, { passive: true });
        card.addEventListener('pointercancel', clearLp, { passive: true });
        card.addEventListener('pointerleave', clearLp, { passive: true });

        // Bloqueia o click sintético logo após soltar o dedo do long-press
        card.addEventListener('click', (e) => {
          if (performance.now() < suppressUntil) {
            e.preventDefault();
            e.stopPropagation();
          }
        }, true);

        // Suporte a clique direito no desktop e bloqueio do menu nativo do navegador no toque longo
        card.addEventListener('contextmenu', (e) => {
          if (state.stageMode || state.homeReorderMode) return;
          if (e.target && e.target.closest && e.target.closest(LP_IGNORE_SEL)) return;
          e.preventDefault();
          e.stopPropagation();
          clearLp();
          if (performance.now() < suppressUntil) return;
          suppressUntil = performance.now() + 300;
          if (typeof cmHaptic === 'function') cmHaptic(14);
          onOpen({ x: e.clientX, y: e.clientY });
        });
      };

      // Long-press nos cards de Setlists (Meus Setlists, Custom, Favoritas)
      if (!state.stageMode) {
        const syncCustomTabRemoveBtn = (menuEl, itemType, itemId) => {
          if (!menuEl) return;
          menuEl.querySelectorAll('[data-custom-tab-remove]').forEach(el => el.remove());
          const tabKey = String(state.activeTab || '');
          if (!tabKey.startsWith('custom:')) return;
          const cTab = (Array.isArray(state.customTabs) ? state.customTabs : []).find(t => t && ('custom:' + t.id) === tabKey);
          if (!cTab) return;
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'danger';
          btn.dataset.customTabRemove = '1';
          btn.innerHTML = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg><span>Remover de ${escapeHtml(cTab.name)}</span>`;
          btn.addEventListener('click', (ev) => {
            ev.stopPropagation();
            if (itemType === 'playlist' && Array.isArray(cTab.playlistIds)) {
              cTab.playlistIds = cTab.playlistIds.filter(id => id !== itemId);
            } else if (itemType === 'song' && Array.isArray(cTab.songIds)) {
              cTab.songIds = cTab.songIds.filter(id => id !== itemId);
            }
            if (typeof saveCustomTabs === 'function') saveCustomTabs(false);
            if (typeof showToast === 'function') showToast(`Removido de "${cTab.name}".`, 'success');
            if (typeof renderHome === 'function') renderHome({ skipEntryAnim: true });
          });
          menuEl.appendChild(btn);
        };

        contentEl.querySelectorAll('[data-mini-pl-card]').forEach(card => {
          const plId = card.dataset.miniPlCard;
          if (!plId) return;
          bindCardLongPress(card, () => {
            const menu = card.querySelector(`[data-mini-pl-dropdown="${CSS.escape(plId)}"]`)
              || document.querySelector(`body > [data-mini-pl-dropdown="${CSS.escape(plId)}"]`);
            if (!menu) return;
            syncCustomTabRemoveBtn(menu, 'playlist', plId);
            const pl = (state.playlists || []).find(p => p.id === plId);
            const coverEl = card.querySelector('.hub-pl-mini-cover, .hub-pl-cover-box, .pl-cover-mosaic');
            const count = pl && Array.isArray(pl.songIds) ? pl.songIds.length : 0;
            if (typeof openContextSheetFromMenu === 'function') {
              openContextSheetFromMenu(menu, {
                title: pl ? pl.name : 'Setlist',
                subtitle: `${count} ${count === 1 ? 'música' : 'músicas'}`,
                coverHtml: coverEl ? coverEl.outerHTML : ''
              }, card);
            }
          });
        });

        // Long-press nos cards de música (No repertório sem setlist, Favoritas, Estilo/Tom/Artista, Custom)
        contentEl.querySelectorAll('.song-card[data-open-song]').forEach(card => {
          const sid = card.dataset.openSong;
          if (!sid) return;
          bindCardLongPress(card, () => {
            const menu = card.querySelector('[data-song-menu]')
              || document.querySelector(`body > .song-card-menu[data-song-menu="${CSS.escape(sid)}"]`);
            if (!menu) return;
            syncCustomTabRemoveBtn(menu, 'song', sid);
            const s = (state.songs || []).find(x => x.id === sid);
            const coverEl = card.querySelector('.cm-song-thumb, .song-cover, .recent-cover, .hub-song-cover');
            if (typeof openContextSheetFromMenu === 'function') {
              openContextSheetFromMenu(menu, {
                title: s ? s.title : 'Música',
                subtitle: s ? (s.artist || '') : '',
                coverHtml: coverEl ? coverEl.outerHTML : ''
              }, card);
            }
          });
        });

        // Long-press nos cards de Últimas tocadas e Filas favoritas
        contentEl.querySelectorAll('.recent-card').forEach(card => {
          const qMenu = card.querySelector('[data-queue-row-menu]');
          const lpMenu = card.querySelector('[data-recent-lp-menu]');
          const qId = qMenu ? qMenu.dataset.queueRowMenu : '';
          const rKey = lpMenu ? lpMenu.dataset.recentLpMenu : '';
          if (!qMenu && !lpMenu) return;
          bindCardLongPress(card, () => {
            const menu = qId
              ? (card.querySelector(`[data-queue-row-menu="${CSS.escape(qId)}"]`) || document.querySelector(`body > .song-card-menu[data-queue-row-menu="${CSS.escape(qId)}"]`))
              : (card.querySelector(`[data-recent-lp-menu="${CSS.escape(rKey)}"]`) || document.querySelector(`body > .song-card-menu[data-recent-lp-menu="${CSS.escape(rKey)}"]`));
            if (!menu) return;
            const titleEl = card.querySelector('.recent-card-title, .song-title');
            const subEl = card.querySelector('.cm-song-artist, .recent-card-sub, .recent-card-artist-name, .song-artist');
            const coverEl = card.querySelector('.cm-song-thumb, .recent-art-card, .recent-cover, .song-cover, .hub-pl-mini-cover');
            if (typeof openContextSheetFromMenu === 'function') {
              openContextSheetFromMenu(menu, {
                title: titleEl ? titleEl.textContent.trim() : 'Opções',
                subtitle: subEl ? subEl.textContent.trim() : '',
                coverHtml: coverEl ? coverEl.outerHTML : ''
              }, card);
            }
          });
        });

        // Long-press nos cards das pílulas de categoria (Estilo, Afinação, Tom, Artista)
        contentEl.querySelectorAll('.home-cat-card[data-home-group-pick]').forEach(card => {
          const menu = card.querySelector('[data-col-plus-menu]');
          if (!menu) return;
          bindCardLongPress(card, () => {
            const headingEl = card.querySelector('.home-cat-card-name');
            const heading = headingEl
              ? ((headingEl.dataset && headingEl.dataset.plNameMarquee) || headingEl.textContent || '').trim()
              : '';
            if (typeof openContextSheetFromMenu === 'function') {
              openContextSheetFromMenu(menu, {
                title: heading || 'Criar setlist ou fila rápida',
                subtitle: 'Criar setlist ou fila rápida'
              });
            }
          });
        });
      }

      contentEl.querySelectorAll('[data-mini-pl-menu]').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const plId = btn.dataset.miniPlMenu;
          const card = btn.closest('.hub-pl-mini-card');
          if (!card) return;
          if (plMenuCtl.menu && plMenuCtl.card === card) {
            plMenuCtl.close(false);
            return;
          }
          const menu = card.querySelector(`[data-mini-pl-dropdown="${CSS.escape(plId)}"]`)
            || document.querySelector(`body > [data-mini-pl-dropdown="${CSS.escape(plId)}"]`);
          if (!menu) return;
          plMenuCtl.open(btn, card, menu);
        });
      });
      contentEl.querySelectorAll('[data-pl-menu-fav]').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          closeAllPlMenus();
          const plId = btn.dataset.plMenuFav;
          if (!plId || typeof toggleFavoritePlaylist !== 'function') return;
          const added = toggleFavoritePlaylist(plId);
          renderHome({ skipEntryAnim: true });
          showToast(added ? 'Setlist adicionado às favoritas!' : 'Setlist removido das favoritas.', 'success');
        });
      });
      contentEl.querySelectorAll('[data-pl-menu-pin]').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const plId = btn.dataset.plMenuPin;
          if (!plId) return;
          closeAllPlMenus(null);
          const list = Array.isArray(state.pinnedPlaylistIds) ? [...state.pinnedPlaylistIds] : [];
          const idx = list.indexOf(plId);
          const pinning = idx === -1;
          if (pinning) list.push(plId);
          else list.splice(idx, 1);
          state.pinnedPlaylistIds = list;
          if (typeof savePinnedPlaylistIds === 'function') savePinnedPlaylistIds();
          setTimeout(() => {
            renderHome({ skipEntryAnim: true });
            showToast(pinning ? 'Setlist fixado no topo!' : 'Setlist desafixado.', 'success');
          }, 160);
        });
      });
      contentEl.querySelectorAll('[data-pl-menu-share]').forEach(btn => {
        btn.addEventListener('click', async (e) => {
          e.stopPropagation();
          closeAllPlMenus();
          const plId = btn.dataset.plMenuShare;
          const pl = state.playlists.find(p => p.id === plId);
          if (!pl) return;
          const validIds = (pl.songIds || []).filter(id => state.songs.some(s => s.id === id));
          const songs = validIds.map(id => state.songs.find(s => s.id === id)).filter(Boolean);
          if (!songs.length) {
            showToast('Adicione pelo menos uma música antes de exportar.', 'error');
            return;
          }
          const name = pl.name || 'setlist';
          const slug = name
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/[^a-zA-Z0-9_-]+/g, '-')
            .replace(/^-+|-+$/g, '')
            .toLowerCase() || 'setlist';
          const uniqueSongs = [];
          const seen = new Set();
          songs.forEach(s => { if (!seen.has(s.id)) { seen.add(s.id); uniqueSongs.push(s); } });
          const exportObj = { songs: uniqueSongs, playlists: [{ id: pl.id, name, songIds: validIds }] };
          const jsonStr = JSON.stringify(exportObj, null, 2);
          try {
            if (navigator.share) {
              const file = new File([jsonStr], `${slug}.json`, { type: 'application/json' });
              if (navigator.canShare && navigator.canShare({ files: [file] })) {
                await navigator.share({ title: `Setlist: ${name}`, files: [file] });
                return;
              }
            }
          } catch (err) {
            if (err && err.name === 'AbortError') return;
          }
          const blob = new Blob([jsonStr], { type: 'application/json' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `${slug}.json`;
          a.click();
          URL.revokeObjectURL(url);
          showToast(`Setlist "${name}" exportado em JSON!`, 'success');
        });
      });
      contentEl.querySelectorAll('[data-pl-menu-edit]').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          closeAllPlMenus();
          const plId = btn.dataset.plMenuEdit;
          if (!plId) return;
          if (!state.stageMode && typeof openPlaylistViewModal === 'function') {
            openPlaylistViewModal(plId, { editMode: true });
          } else {
            openPlaylistModal(plId);
          }
        });
      });
      contentEl.querySelectorAll('[data-pl-menu-delete]').forEach(btn => {
        btn.addEventListener('click', async (e) => {
          e.stopPropagation();
          closeAllPlMenus();
          const plId = btn.dataset.plMenuDelete;
          const pl = state.playlists.find(p => p.id === plId);
          if (!pl) return;
          const ok = await cmConfirm(`Deseja excluir o setlist "${pl.name}"?`, { title: 'Excluir setlist', confirmLabel: 'Excluir', danger: true });
          if (!ok) return;
          if (typeof markPlaylistDeleted === 'function') markPlaylistDeleted(pl.id);
          state.playlists = state.playlists.filter(p => p.id !== pl.id);
          if (typeof pruneDeletedFromRecent === 'function') pruneDeletedFromRecent({ playlistId: pl.id });
          state.recentPlaylistIds = state.recentPlaylistIds.filter(pid => pid !== pl.id);
          state.pinnedPlaylistIds = (state.pinnedPlaylistIds || []).filter(pid => pid !== pl.id);
          try { localStorage.setItem(RECENT_PLAYLISTS_KEY, JSON.stringify(state.recentPlaylistIds)); } catch (err) {}
          if (typeof savePinnedPlaylistIds === 'function') savePinnedPlaylistIds();
          if (state.activePlaylistSession && state.activePlaylistSession.playlistId === pl.id && typeof clearActivePlaylistSession === 'function') {
            clearActivePlaylistSession();
          }
          saveData();
          renderHome({ skipEntryAnim: true });
          showToast(`Setlist "${pl.name}" excluído.`, 'success');
        });
      });
      const closeStageHiddenPopup = () => {
        state.stageHiddenPopupOpen = false;
        renderHome({ skipEntryAnim: true });
      };
      if ($('btn-close-stage-hidden-popup')) {
        $('btn-close-stage-hidden-popup').addEventListener('click', (e) => {
          e.stopPropagation();
          closeStageHiddenPopup();
        });
      }
      if ($('stage-hidden-popup-backdrop')) {
        $('stage-hidden-popup-backdrop').addEventListener('click', (e) => {
          if (e.target === $('stage-hidden-popup-backdrop')) {
            e.stopPropagation();
            closeStageHiddenPopup();
          }
        });
      }
      contentEl.querySelectorAll('[data-stage-restore-pl]').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const plId = btn.dataset.stageRestorePl;
          if (!plId) return;
          const set = new Set(Array.isArray(state.stageHiddenPlaylistIds) ? state.stageHiddenPlaylistIds : []);
          set.delete(plId);
          state.stageHiddenPlaylistIds = Array.from(set);
          if (typeof saveStageHiddenPlaylistIds === 'function') saveStageHiddenPlaylistIds();
          if (state.stageHiddenPlaylistIds.length === 0) state.stageHiddenPopupOpen = false;
          renderHome({ skipEntryAnim: true });
        });
      });
      const showAllStagePls = () => {
        state.stageHiddenPlaylistIds = [];
        state.stageHiddenPopupOpen = false;
        if (typeof saveStageHiddenPlaylistIds === 'function') saveStageHiddenPlaylistIds();
        renderHome({ skipEntryAnim: true });
      };
      if ($('btn-stage-show-all-pls')) {
        $('btn-stage-show-all-pls').addEventListener('click', (e) => {
          e.stopPropagation();
          showAllStagePls();
        });
      }
      if ($('btn-stage-empty-show-all')) {
        $('btn-stage-empty-show-all').addEventListener('click', (e) => {
          e.stopPropagation();
          showAllStagePls();
        });
      }

      const hubPlSettingsBtn = $('btn-hub-playlist-settings');
      if (hubPlSettingsBtn) {
        hubPlSettingsBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (typeof openPlaylistSettingsModal === 'function') openPlaylistSettingsModal();
        });
      }

      contentEl.querySelectorAll('[data-pills-layout-toggle]').forEach(toggleBtn => {
        toggleBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (!state.homePrefs) state.homePrefs = {};
          const nextStyle = state.homePrefs.playlistsCardStyle === 'grid2' ? 'list' : 'grid2';
          state.homePrefs.playlistsCardStyle = nextStyle;
          if (typeof saveHomePrefs === 'function') saveHomePrefs(state.homePrefs);
          const isGrid2 = nextStyle === 'grid2';
          const iconSvg = isGrid2
            ? `<svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><line x1="4" y1="6" x2="20" y2="6"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="18" x2="20" y2="18"/></svg>`
            : `<svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="7.5" height="7" rx="1.5"/><rect x="13.5" y="4" width="7.5" height="7" rx="1.5"/><rect x="3" y="13" width="7.5" height="7" rx="1.5"/><rect x="13.5" y="13" width="7.5" height="7" rx="1.5"/></svg>`;
          const rootScope = document.getElementById('home-content') || contentEl;
          rootScope.querySelectorAll('.playlists-hub-card.can-cols-2').forEach(el => {
            el.classList.toggle('pl-cols-2', isGrid2);
          });
          rootScope.querySelectorAll('[data-pills-layout-toggle]').forEach(b => {
            b.title = isGrid2 ? 'Exibir em lista' : 'Exibir em 2 colunas';
            b.setAttribute('aria-label', isGrid2 ? 'Exibir em lista' : 'Exibir em 2 colunas');
            b.innerHTML = iconSvg;
          });
        });
      });

      const hubNewPlBtn = (contentEl && contentEl.querySelector('#btn-hub-new-playlist')) || $('btn-hub-new-playlist');
      if (hubNewPlBtn) {
        hubNewPlBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (typeof openQueueBuilderModal === 'function') {
            openQueueBuilderModal(null, false, { createPlaylistMode: true });
            if (typeof window.openQueuePickerSheet === 'function') window.openQueuePickerSheet();
          }
        });
      }

      const hubDeletePlsBtn = (contentEl && contentEl.querySelector('#btn-hub-delete-setlists')) || $('btn-hub-delete-setlists');
      if (hubDeletePlsBtn) {
        hubDeletePlsBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          const allPls = Array.isArray(state.playlists) ? state.playlists : [];
          if (!allPls.length) {
            showToast('Nenhum setlist para deletar.', 'info');
            return;
          }
          const existing = document.getElementById('cm-bulk-delete-setlists-modal');
          if (existing) existing.remove();
          const overlay = document.createElement('div');
          overlay.id = 'cm-bulk-delete-setlists-modal';
          overlay.style.cssText = 'position:fixed;inset:0;z-index:1200;background:rgba(0,0,0,0.62);display:flex;align-items:center;justify-content:center;padding:16px;';
          const selected = new Set();
          overlay.innerHTML = `
            <div style="width:100%;max-width:420px;max-height:80vh;display:flex;flex-direction:column;background:var(--bg-card,#1e1e24);color:var(--text,#fff);border:1px solid var(--border,rgba(255,255,255,0.12));border-radius:16px;overflow:hidden;box-shadow:0 18px 44px rgba(0,0,0,0.45);">
              <div style="padding:16px 16px 12px;border-bottom:1px solid var(--border,rgba(255,255,255,0.1));display:flex;align-items:center;justify-content:space-between;gap:8px;">
                <strong style="font-size:1rem;">Deletar setlists</strong>
                <button type="button" id="cm-bds-toggle-all" style="background:transparent;border:0;color:var(--accent,#f59e0b);font-size:0.82rem;font-weight:600;cursor:pointer;padding:4px 6px;">Selecionar todos</button>
              </div>
              <div id="cm-bds-list" style="overflow-y:auto;padding:8px 12px;display:flex;flex-direction:column;gap:4px;">
                ${allPls.map(pl => {
                  const cnt = (pl.songIds || []).length;
                  const sub = cnt === 1 ? '1 música' : `${cnt} músicas`;
                  return `
                    <label style="display:flex;align-items:center;gap:10px;padding:10px 8px;border-radius:10px;cursor:pointer;">
                      <input type="checkbox" data-bds-id="${escapeHtml(pl.id)}" style="width:18px;height:18px;accent-color:var(--danger,#ef4444);flex-shrink:0;" />
                      <span style="min-width:0;flex:1;display:flex;flex-direction:column;">
                        <span style="font-weight:600;font-size:0.92rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(pl.name)}</span>
                        <span style="font-size:0.76rem;color:var(--text-muted,#9ca3af);">${escapeHtml(sub)}</span>
                      </span>
                    </label>`;
                }).join('')}
              </div>
              <div style="padding:12px 16px;border-top:1px solid var(--border,rgba(255,255,255,0.1));display:flex;justify-content:flex-end;gap:10px;">
                <button type="button" id="cm-bds-cancel" style="padding:9px 14px;border-radius:10px;border:1px solid var(--border,rgba(255,255,255,0.14));background:transparent;color:var(--text,#fff);font-weight:600;cursor:pointer;">Cancelar</button>
                <button type="button" id="cm-bds-confirm" disabled style="padding:9px 16px;border-radius:10px;border:0;background:var(--danger,#ef4444);color:#fff;font-weight:700;cursor:pointer;opacity:0.45;">Deletar</button>
              </div>
            </div>`;
          document.body.appendChild(overlay);
          const confirmBtn = overlay.querySelector('#cm-bds-confirm');
          const toggleAllBtn = overlay.querySelector('#cm-bds-toggle-all');
          const checkboxes = Array.from(overlay.querySelectorAll('input[data-bds-id]'));
          const updateUi = () => {
            const n = selected.size;
            confirmBtn.disabled = n === 0;
            confirmBtn.style.opacity = n === 0 ? '0.45' : '1';
            confirmBtn.textContent = n > 0 ? `Deletar (${n})` : 'Deletar';
            toggleAllBtn.textContent = n === checkboxes.length ? 'Desmarcar todos' : 'Selecionar todos';
          };
          checkboxes.forEach(cb => {
            cb.addEventListener('change', () => {
              if (cb.checked) selected.add(cb.dataset.bdsId);
              else selected.delete(cb.dataset.bdsId);
              updateUi();
            });
          });
          toggleAllBtn.addEventListener('click', () => {
            const selectAll = selected.size !== checkboxes.length;
            selected.clear();
            checkboxes.forEach(cb => {
              cb.checked = selectAll;
              if (selectAll) selected.add(cb.dataset.bdsId);
            });
            updateUi();
          });
          const close = () => overlay.remove();
          overlay.querySelector('#cm-bds-cancel').addEventListener('click', close);
          overlay.addEventListener('click', (ev) => { if (ev.target === overlay) close(); });
          confirmBtn.addEventListener('click', async () => {
            if (!selected.size) return;
            const count = selected.size;
            const msg = count === 1 ? 'Deseja excluir o setlist selecionado?' : `Deseja excluir ${count} setlists selecionados?`;
            const ok = await cmConfirm(msg, { title: 'Deletar setlists', confirmLabel: 'Deletar', danger: true });
            if (!ok) return;
            const idsToRemove = new Set(selected);
            idsToRemove.forEach(pid => {
              if (typeof markPlaylistDeleted === 'function') markPlaylistDeleted(pid);
              if (typeof pruneDeletedFromRecent === 'function') pruneDeletedFromRecent({ playlistId: pid });
              if (state.activePlaylistSession && state.activePlaylistSession.playlistId === pid && typeof clearActivePlaylistSession === 'function') {
                clearActivePlaylistSession();
              }
            });
            state.playlists = state.playlists.filter(p => !idsToRemove.has(p.id));
            state.recentPlaylistIds = (state.recentPlaylistIds || []).filter(pid => !idsToRemove.has(pid));
            state.pinnedPlaylistIds = (state.pinnedPlaylistIds || []).filter(pid => !idsToRemove.has(pid));
            try { localStorage.setItem(RECENT_PLAYLISTS_KEY, JSON.stringify(state.recentPlaylistIds)); } catch (err) {}
            if (typeof savePinnedPlaylistIds === 'function') savePinnedPlaylistIds();
            saveData();
            close();
            renderHome({ skipEntryAnim: true });
            showToast(count === 1 ? '1 setlist excluído.' : `${count} setlists excluídos.`, 'success');
          });
        });
      }

      const addPlPill = $('btn-pill-add-playlist');
      if (addPlPill) {
        addPlPill.addEventListener('click', (e) => {
          e.stopPropagation();
          openPlaylistModal(null);
        });
      }

      contentEl.querySelectorAll('[data-mini-pl-card]').forEach(card => {
        card.addEventListener('click', (e) => {
          if (card.classList.contains('is-renaming')) return;
          if (e.target.closest('[data-mini-play-toggle], [data-mini-play-pop], [data-mini-resume-pl], [data-mini-stop-pl], [data-mini-queue-pl], .hub-pl-inline-rename-wrap, .stage-card-quick-btn')) return;
          e.stopPropagation();
          const pid = card.dataset.miniPlCard;
          if (!pid) return;
          if (state.stageMode) {
            if (state.stageEditLocked !== false) {
              const resumeBtn = card.querySelector('[data-mini-resume-pl]');
              if (resumeBtn) { resumeBtn.click(); return; }
              const playBtn = card.querySelector('[data-mini-play-toggle]');
              if (playBtn) { playBtn.click(); return; }
              return;
            }
            openPlaylistModal(pid);
            return;
          }
          if (typeof openPlaylistViewModal === 'function') openPlaylistViewModal(pid);
          else openPlaylistModal(pid);
        });
      });

      contentEl.querySelectorAll('[data-mini-resume-pl]').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const pid = btn.dataset.miniResumePl;
          if (typeof resumeActivePlaylistSession === 'function') resumeActivePlaylistSession(pid);
        });
      });

      contentEl.querySelectorAll('[data-mini-stop-pl]').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (typeof clearActivePlaylistSession === 'function') clearActivePlaylistSession();
          if (typeof cmHaptic === 'function') cmHaptic(8);
          renderHome({ skipEntryAnim: true });
        });
      });

      const MINI_TOGGLES = '[data-mini-play-toggle]';
      const miniToggleId = (tBtn) => tBtn.dataset.miniPlayToggle;

      const closeAllMiniPlayPops = (exceptId) => {
        contentEl.querySelectorAll('[data-mini-play-pop]').forEach(pop => {
          if (!exceptId || pop.dataset.miniPlayPop !== exceptId) {
            pop.classList.add('view-hidden');
          }
        });
        contentEl.querySelectorAll('[data-mini-pl-card]').forEach(card => {
          if (!exceptId || card.dataset.miniPlCard !== exceptId) {
            card.classList.remove('has-play-open');
          }
        });
        contentEl.querySelectorAll(MINI_TOGGLES).forEach(tBtn => {
          if (!exceptId || miniToggleId(tBtn) !== exceptId) {
            tBtn.classList.remove('active');
          }
        });
      };

      if (!window._cmMiniPlayOutsideBound) {
        window._cmMiniPlayOutsideBound = true;
        document.addEventListener('click', (ev) => {
          if (!ev.target.closest('[data-mini-pl-card]')) {
            const hadOpen = !!document.querySelector('[data-mini-pl-card].has-play-open');
            document.querySelectorAll('[data-mini-play-pop]').forEach(p => p.classList.add('view-hidden'));
            document.querySelectorAll('[data-mini-pl-card]').forEach(c => c.classList.remove('has-play-open'));
            document.querySelectorAll('[data-mini-play-toggle]').forEach(b => b.classList.remove('active'));
            if (hadOpen) syncPlaylistNameMarquees();
          }
        });
      }

      contentEl.querySelectorAll('[data-mini-play-toggle]').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const pid = miniToggleId(btn);
          if (!state.stageMode && typeof openPlaylistPlayModePopup === 'function') {
            plMenuCtl.close(false);
            closeAllMiniPlayPops(null);
            openPlaylistPlayModePopup(pid);
            return;
          }
          const card = btn.closest('[data-mini-pl-card]');
          const pop = card && card.querySelector('[data-mini-pop="play"]');
          if (!card || !pop) return;
          const willOpen = pop.classList.contains('view-hidden');
          closeAllMiniPlayPops(willOpen ? pid : null);
          pop.classList.toggle('view-hidden', !willOpen);
          card.classList.toggle('has-play-open', willOpen);
          btn.classList.toggle('active', willOpen);
          syncPlaylistNameMarquees();
        });
      });

      contentEl.querySelectorAll('[data-mini-cancel-pl]').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          closeAllMiniPlayPops(null);
          syncPlaylistNameMarquees();
        });
      });

      syncPlaylistNameMarquees();

      const launchPlaylistWithScrollMenu = (pl, idx, seq, shuf) => {
        const validIds = (typeof getPlayablePlaylistSongIds === 'function')
          ? getPlayablePlaylistSongIds(pl)
          : pl.songIds.filter(id => state.songs.some(s => s.id === id));
        if (!validIds.length) {
          const hasAny = (pl.songIds || []).some(id => state.songs.some(s => s.id === id));
          showToast(hasAny ? 'Nenhuma música marcada para tocar neste setlist.' : 'Setlist vazio.');
          return;
        }
        const safeIdx = Math.max(0, Math.min(validIds.length - 1, idx || 0));
        closeAllMiniPlayPops(null);
        state.sequenceEnabled = !!seq;
        state.shuffleEnabled = !!shuf;
        openPlaylistAsPlayer(validIds[safeIdx], pl.id, safeIdx);
      };

      contentEl.querySelectorAll('[data-mini-queue-pl]').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          closeAllPlMenus();
          closeAllMiniPlayPops(null);
          const pid = btn.dataset.miniQueuePl;
          if (!pid) return;
          if (typeof openSetlistQuickQueueModal === 'function') {
            openSetlistQuickQueueModal(pid);
          } else if (typeof openQueueBuilderModal === 'function') {
            openQueueBuilderModal(pid, false);
          }
        });
      });

      contentEl.querySelectorAll('[data-rename-pl]').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          plMenuCtl.close(true);
          closeAllMiniPlayPops(null);
          const plId = btn.dataset.renamePl;
          const pl = state.playlists.find(p => p.id === plId);
          if (!pl) return;
          openPlaylistRenamePopup(pl.name, 'Nome do setlist...', (clean) => {
            pl.name = clean;
            delete pl.coverArtsSig;
            if (typeof touchPlaylist === 'function') touchPlaylist(pl);
            saveData();
            renderHome({ skipEntryAnim: true, force: true });
            if (typeof fetchSetlistCoverArt === 'function') fetchSetlistCoverArt(pl, true);
            showToast(`Setlist renomeado para "${clean}"!`, 'success');
          });
        });
      });

      contentEl.querySelectorAll('[data-mini-seq-pl]').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const pid = btn.dataset.miniSeqPl;
          const pl = (typeof getPlaylistById === 'function') ? getPlaylistById(pid) : state.playlists.find(p => p.id === pid);
          if (pl) launchPlaylistWithScrollMenu(pl, 0, true, false);
        });
      });

      contentEl.querySelectorAll('[data-mini-shuf-pl]').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const pid = btn.dataset.miniShufPl;
          const pl = (typeof getPlaylistById === 'function') ? getPlaylistById(pid) : state.playlists.find(p => p.id === pid);
          if (pl) {
            const validIds = (typeof getPlayablePlaylistSongIds === 'function')
              ? getPlayablePlaylistSongIds(pl)
              : pl.songIds.filter(id => state.songs.some(s => s.id === id));
            const startIdx = validIds.length ? Math.floor(Math.random() * validIds.length) : 0;
            launchPlaylistWithScrollMenu(pl, startIdx, false, true);
          }
        });
      });

      const btnStageHideRecent = $('btn-stage-hide-recent');
      if (btnStageHideRecent) {
        btnStageHideRecent.addEventListener('click', (e) => {
          e.stopPropagation();
          state.stageHideRecent = true;
          try { localStorage.setItem('ciframaster_stage_hide_recent', '1'); } catch (err) {}
          if (typeof syncStageModeUI === 'function') syncStageModeUI();
          renderHome({ skipEntryAnim: true });
          showToast('Últimas tocadas ocultadas. Reative nas configurações do Modo Palco.');
        });
      }

      const btnClearRecentAll = $('btn-clear-recent-all');
      if (btnClearRecentAll) {
        btnClearRecentAll.addEventListener('click', (e) => {
          e.stopPropagation();
          if (state.stageMode) {
            if (typeof resetStageRecentSongs === 'function') resetStageRecentSongs();
          } else {
            state.recentSongIds = [];
            try { localStorage.setItem(RECENT_SONGS_KEY, '[]'); } catch (err) {}
          }
          state.recentSongsExpanded = false;
          if (typeof cmHaptic === 'function') cmHaptic(8);
          renderHome({ skipEntryAnim: true });
        });
      }

      contentEl.querySelectorAll('[data-remove-recent]').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          homeDdCtl.close(true);
          plMenuCtl.close(true);
          const key = btn.dataset.removeRecent;
          if (!key) return;
          if (typeof removeRecentEntryByKey === 'function') {
            removeRecentEntryByKey(key, !!state.stageMode);
          }
          if (typeof cmHaptic === 'function') cmHaptic(6);
          renderHome({ skipEntryAnim: true });
        });
      });

      contentEl.querySelectorAll('[data-recent-add-queue]').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          homeDdCtl.close(true);
          const sid = btn.dataset.recentAddQueue;
          if (sid && typeof toggleSongInFloatingQuickQueue === 'function') {
            toggleSongInFloatingQuickQueue(sid);
          }
        });
      });

      // Botão de download offline nos cards de setlist
      contentEl.querySelectorAll('[data-mini-offline-pl]').forEach(btn => {
        btn.addEventListener('pointerdown', (e) => { e.stopPropagation(); });
        btn.addEventListener('click', async (e) => {
          e.preventDefault();
          e.stopPropagation();
          const plId = btn.dataset.miniOfflinePl;
          if (!plId || btn.classList.contains('is-downloading') || typeof downloadSetlistOffline !== 'function') return;
          const circ = 62.83;
          btn.classList.add('is-downloading');
          btn.disabled = true;
          btn.innerHTML = `<svg class="hub-pl-offline-ring" viewBox="0 0 24 24" aria-hidden="true"><circle class="hub-pl-offline-ring-track" cx="12" cy="12" r="10"/><circle class="hub-pl-offline-ring-fill" cx="12" cy="12" r="10" stroke-dasharray="${circ}" stroke-dashoffset="${(circ * 0.94).toFixed(2)}"/></svg>`;
          try {
            await downloadSetlistOffline(plId, (pct) => {
              const fill = btn.querySelector('.hub-pl-offline-ring-fill');
              if (fill) {
                fill.setAttribute('stroke-dashoffset', (circ * (1 - Math.max(0.05, Math.min(1, pct)))).toFixed(2));
              }
            });
            renderHome({ skipEntryAnim: true });
          } catch (err) {
            renderHome({ skipEntryAnim: true });
            if (typeof showToast === 'function') {
              showToast((err && err.message) || 'Não foi possível baixar offline.', 'error');
            }
          }
        });
      });

      const btnRecentKebab = $('btn-recent-kebab');
      const recentKebabMenu = $('recent-kebab-menu');
      if (btnRecentKebab && recentKebabMenu) {
        btnRecentKebab.addEventListener('click', (e) => {
          e.stopPropagation();
          if (typeof openContextSheetFromMenu === 'function') {
            btnRecentKebab.setAttribute('aria-expanded', 'true');
            openContextSheetFromMenu(recentKebabMenu, { title: 'Últimas tocadas' }, () => {
              btnRecentKebab.setAttribute('aria-expanded', 'false');
            });
          }
        });
      }

      const btnHubRecentSettings = $('btn-hub-recent-settings');
      if (btnHubRecentSettings) {
        btnHubRecentSettings.addEventListener('click', (e) => {
          e.stopPropagation();
          if (recentKebabMenu) recentKebabMenu.classList.add('view-hidden');
          if (typeof openRecentSettingsModal === 'function') openRecentSettingsModal();
        });
      }

      const recentCollapse = $('recent-extra-collapse');
      const btnToggleRecentAll = $('btn-toggle-recent-all');
      if (btnToggleRecentAll) {
        btnToggleRecentAll.addEventListener('click', () => {
          state.recentSongsExpanded = !state.recentSongsExpanded;
          const expanded = !!state.recentSongsExpanded;
          if (expanded) {
            if (typeof pushNav === 'function') pushNav('home-expand');
          } else if (typeof hasAnyHomeExpanded === 'function' && !hasAnyHomeExpanded() && typeof popNav === 'function') {
            popNav('home-expand');
          }
          btnToggleRecentAll.classList.toggle('is-expanded', expanded);
          btnToggleRecentAll.setAttribute('aria-expanded', expanded ? 'true' : 'false');
          if (typeof btnToggleRecentAll.blur === 'function') btnToggleRecentAll.blur();
          const remCnt = Number(btnToggleRecentAll.dataset.remainingCount) || 0;
          const lbl = btnToggleRecentAll.querySelector('span');
          if (lbl) lbl.textContent = expanded ? 'Ver menos' : (remCnt > 0 ? `Ver mais (${remCnt})` : 'Ver mais');
          if (recentCollapse) {
            recentCollapse.classList.toggle('is-open', expanded);
            recentCollapse.setAttribute('aria-hidden', expanded ? 'false' : 'true');
            if (expanded) {
              if (typeof scrollExpandedSectionIntoView === 'function') {
                scrollExpandedSectionIntoView(btnToggleRecentAll.closest('.recent-section, .home-block') || recentCollapse, recentCollapse);
              }
              if (typeof syncPlaylistNameMarquees === 'function') {
                setTimeout(() => { if (state.recentSongsExpanded) syncPlaylistNameMarquees(recentCollapse); }, 360);
              }
            }
          }
        });
      }

      const findRecentEntryByTypeId = (type, id) => {
        const src = state.stageMode
          ? (Array.isArray(state.stageRecentSongIds) ? state.stageRecentSongIds : [])
          : (Array.isArray(state.recentSongIds) ? state.recentSongIds : []);
        for (const raw of src) {
          const item = typeof normalizeRecentEntry === 'function' ? normalizeRecentEntry(raw) : raw;
          if (item && item.type === type && item.id === id) return item;
        }
        return null;
      };

      const findAnyQueueById = (qid) => {
        const fromRec = findRecentEntryByTypeId('queue', qid);
        if (fromRec) return fromRec;
        const favs = state.favorites && Array.isArray(state.favorites.queues) ? state.favorites.queues : [];
        const fromFav = favs.find(q => q && q.id === qid);
        if (fromFav) return fromFav;
        return null;
      };

      const closeAllQueueRowMenus = (exceptId) => {
        if (homeDdCtl.menu && homeDdCtl.menu.hasAttribute('data-queue-row-menu')) {
          if (!exceptId || homeDdCtl.menu.dataset.queueRowMenu !== exceptId) {
            homeDdCtl.close(true);
          }
        }
      };

      contentEl.querySelectorAll('[data-queue-row-menu-toggle]').forEach(btn => {
        const card = btn.closest('.recent-card');
        const menu = card && card.querySelector('[data-queue-row-menu]');
        if (!card || !menu) return;
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (homeDdCtl.menu === menu) {
            homeDdCtl.close(false);
            return;
          }
          homeDdCtl.open(btn, menu, [{ el: card, cls: 'has-menu-open' }]);
        });
      });

      contentEl.querySelectorAll('[data-fav-queue]').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          closeAllQueueRowMenus();
          const qid = btn.dataset.favQueue;
          const qItem = findAnyQueueById(qid);
          if (!qItem || typeof toggleFavoriteQueue !== 'function') return;
          const added = toggleFavoriteQueue(qItem);
          renderHome({ skipEntryAnim: true });
          showToast(added ? 'Fila adicionada às favoritas!' : 'Fila removida das favoritas.', 'success');
        });
      });

      contentEl.querySelectorAll('[data-open-recent]').forEach(el => {
        el.addEventListener('click', (e) => {
          if (e.target.closest('button, [data-remove-recent], [data-recent-add-queue], [data-recent-lp-menu]')) return;
          const sid = el.dataset.openRecent;
          const pl = state.playlists.find(p => (p.songIds || []).includes(sid));
          if (pl) {
            const validIds = pl.songIds.filter(id => state.songs.some(x => x.id === id));
            const idx = Math.max(0, validIds.indexOf(sid));
            openSongAsPlayer(sid, pl.id, idx);
          } else {
            openSongAsPlayer(sid, null, 0);
          }
        });
      });

      contentEl.querySelectorAll('[data-open-recent-pl]').forEach(el => {
        el.addEventListener('click', (e) => {
          if (e.target.closest('button, [data-remove-recent], [data-mini-queue-pl], [data-recent-lp-menu]')) return;
          const pid = el.dataset.openRecentPl;
          const pl = state.playlists.find(p => p.id === pid);
          if (!pl) return;
          const recEntry = findRecentEntryByTypeId('playlist', pid);
          if (!state.stageMode && typeof openPlaylistViewModal === 'function') {
            openPlaylistViewModal(pl.id, {
              fromRecent: true,
              resumeState: (recEntry && recEntry.resumeState) || null,
              recentMode: (recEntry && recEntry.mode) || el.dataset.recentMode || ''
            });
            return;
          }
          const isShuf = el.dataset.recentMode === 'shuf';
          const validIds = (typeof getPlayablePlaylistSongIds === 'function')
            ? getPlayablePlaylistSongIds(pl)
            : (pl.songIds || []).filter(id => state.songs.some(s => s.id === id));
          const startIdx = isShuf && validIds.length ? Math.floor(Math.random() * validIds.length) : 0;
          launchPlaylistWithScrollMenu(pl, startIdx, !isShuf, isShuf);
        });
      });

      contentEl.querySelectorAll('[data-recent-resume-pl]').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const plId = btn.dataset.recentResumePl;
          const activeSess = typeof getActivePlaylistSession === 'function' ? getActivePlaylistSession() : null;
          if (activeSess && activeSess.playlistId === plId && typeof resumeActivePlaylistSession === 'function') {
            resumeActivePlaylistSession(plId);
            return;
          }
          const pl = (state.playlists || []).find(p => p.id === plId);
          if (!pl) return;
          const validIds = (pl.songIds || []).filter(id => state.songs.some(s => s.id === id));
          if (!validIds.length) return;
          const isShuf = btn.dataset.recentMode === 'shuf';
          const startIdx = isShuf ? Math.floor(Math.random() * validIds.length) : 0;
          launchPlaylistWithScrollMenu(pl, startIdx, !isShuf, isShuf);
        });
      });

      contentEl.querySelectorAll('[data-recent-resume-queue]').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const qItem = findAnyQueueById(btn.dataset.recentResumeQueue);
          if (!qItem) return;
          const validIds = (qItem.songIds || []).filter(id => state.songs.some(s => s.id === id));
          if (!validIds.length) {
            showToast('As músicas desta fila não estão mais no repertório.', 'info');
            return;
          }
          if (typeof saveActiveQueue === 'function') {
            saveActiveQueue({ ...qItem, queueId: qItem.id, songIds: validIds });
          }
          const isShuf = btn.dataset.recentMode === 'shuf';
          const startIdx = (qItem.resumeState && Number.isFinite(qItem.resumeState.index) && qItem.resumeState.index >= 0 && qItem.resumeState.index < validIds.length)
            ? qItem.resumeState.index
            : (isShuf ? Math.floor(Math.random() * validIds.length) : 0);
          const qPl = typeof getPlaylistById === 'function' ? getPlaylistById(QUEUE_PLAYLIST_ID) : null;
          if (qPl) launchPlaylistWithScrollMenu(qPl, startIdx, !isShuf, isShuf);
        });
      });

      contentEl.querySelectorAll('[data-edit-recent-queue]').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          closeAllQueueRowMenus();
          const qItem = findAnyQueueById(btn.dataset.editRecentQueue);
          if (!qItem) return;
          if (typeof openPlaylistViewModal === 'function') {
            openPlaylistViewModal(QUEUE_PLAYLIST_ID, {
              queueItem: qItem,
              editMode: true,
              fromRecent: !!findRecentEntryByTypeId('queue', qItem.id),
              resumeState: qItem.resumeState || null,
              recentMode: qItem.mode || ''
            });
          }
        });
      });

      contentEl.querySelectorAll('[data-open-recent-queue]').forEach(el => {
        el.addEventListener('click', (e) => {
          if (e.target.closest('button, [data-remove-recent], [data-edit-recent-queue], [data-queue-row-menu], [data-queue-row-menu-toggle]')) return;
          const qItem = findAnyQueueById(el.dataset.openRecentQueue);
          if (!qItem) return;
          if (!state.stageMode && typeof openPlaylistViewModal === 'function') {
            openPlaylistViewModal(QUEUE_PLAYLIST_ID, {
              queueItem: qItem,
              fromRecent: true,
              resumeState: qItem.resumeState || null,
              recentMode: qItem.mode || el.dataset.recentMode || ''
            });
            return;
          }
          const validIds = (qItem.songIds || []).filter(id => state.songs.some(s => s.id === id));
          if (!validIds.length) {
            showToast('As músicas desta fila não estão mais no repertório.', 'info');
            return;
          }
          if (typeof saveActiveQueue === 'function') {
            saveActiveQueue({ ...qItem, queueId: qItem.id, songIds: validIds });
          }
          const isShuf = el.dataset.recentMode === 'shuf';
          const startIdx = isShuf && validIds.length ? Math.floor(Math.random() * validIds.length) : 0;
          const qPl = typeof getPlaylistById === 'function' ? getPlaylistById(QUEUE_PLAYLIST_ID) : null;
          if (qPl) launchPlaylistWithScrollMenu(qPl, startIdx, !isShuf, isShuf);
        });
      });

      contentEl.querySelectorAll('[data-open-fav-queue]').forEach(el => {
        el.addEventListener('click', (e) => {
          if (e.target.closest('button, [data-queue-row-menu], [data-queue-row-menu-toggle]')) return;
          const qItem = findAnyQueueById(el.dataset.openFavQueue);
          if (!qItem || typeof openPlaylistViewModal !== 'function') return;
          const recMatch = findRecentEntryByTypeId('queue', qItem.id);
          openPlaylistViewModal(QUEUE_PLAYLIST_ID, {
            queueItem: qItem,
            fromRecent: !!recMatch,
            resumeState: (recMatch && recMatch.resumeState) || null,
            recentMode: (recMatch && recMatch.mode) || ''
          });
        });
      });

      const closeAllSongMenus = (exceptId) => {
        if (homeDdCtl.menu && homeDdCtl.menu.hasAttribute('data-song-menu')) {
          if (!exceptId || homeDdCtl.menu.dataset.songMenu !== exceptId) {
            homeDdCtl.close(true);
          }
        }
      };

      contentEl.querySelectorAll('[data-song-menu-toggle]').forEach(btn => {
        const card = btn.closest('.song-card');
        const menu = card && card.querySelector('[data-song-menu]');
        if (!card || !menu) return;
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (homeDdCtl.menu === menu) {
            homeDdCtl.close(false);
            return;
          }
          const secEl = card.closest('.section-block, .home-hub-section');
          const blkEl = card.closest('.home-block');
          homeDdCtl.open(btn, menu, [
            { el: card, cls: 'has-menu-open' },
            { el: secEl, cls: 'has-song-menu-open' },
            { el: blkEl, cls: 'has-song-menu-open' }
          ]);
        });
      });

      contentEl.querySelectorAll('[data-loose-add-queue]').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          closeAllSongMenus(null);
          const sid = btn.dataset.looseAddQueue;
          if (sid && typeof toggleSongInFloatingQuickQueue === 'function') {
            toggleSongInFloatingQuickQueue(sid);
          }
        });
      });

      contentEl.querySelectorAll('[data-open-song]').forEach(el => {
        el.addEventListener('click', (e) => {
          if (e.target.closest('button, [data-song-menu], [data-loose-add-queue]')) return;
          closeAllSongMenus(null);
          openSongAsPlayer(el.dataset.openSong, null, 0);
        });
      });

      contentEl.querySelectorAll('[data-fav-song]').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          closeAllSongMenus();
          const sid = btn.dataset.favSong;
          const s = state.songs.find(x => x.id === sid);
          if (!sid || typeof toggleFavoriteSong !== 'function') return;
          const added = toggleFavoriteSong(sid);
          renderHome({ skipEntryAnim: true });
          showToast(added ? `"${s ? s.title : 'Música'}" adicionada às favoritas!` : `"${s ? s.title : 'Música'}" removida das favoritas.`, 'success');
        });
      });
      contentEl.querySelectorAll('[data-edit-song]').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          closeAllSongMenus(null);
          const sid = btn.dataset.editSong;
          if (sid && typeof openSongAsPlayer === 'function') {
            openSongAsPlayer(sid, null, 0);
            state.directEditReturnToHome = true;
            if (typeof setDirectEditMode === 'function') setDirectEditMode('lyrics');
          } else {
            openSongModal(sid);
          }
        });
      });

      contentEl.querySelectorAll('[data-move-song-pl]').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          closeAllSongMenus(null);
          openMoveToPlaylistModal(btn.dataset.moveSongPl);
        });
      });

      contentEl.querySelectorAll('[data-dup-song]').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          closeAllSongMenus(null);
          if (typeof duplicateSongById === 'function') duplicateSongById(btn.dataset.dupSong, false);
        });
      });

      contentEl.querySelectorAll('[data-export-song]').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          closeAllSongMenus(null);
          if (typeof exportOrShareSongById === 'function') exportOrShareSongById(btn.dataset.exportSong, false);
        });
      });

      contentEl.querySelectorAll('[data-del-song]').forEach(btn => {
        btn.addEventListener('click', async (e) => {
          e.stopPropagation();
          closeAllSongMenus(null);
          const id = btn.dataset.delSong;
          const song = state.songs.find(s => s.id === id);
          if (!song) return;
          const ok = await cmConfirm(`Deseja excluir a cifra "${song.title}"?`, { title: 'Excluir cifra', confirmLabel: 'Excluir', danger: true });
          if (!ok) return;
          if (typeof markSongDeleted === 'function') markSongDeleted(id);
          state.songs = state.songs.filter(s => s.id !== id);
          state.playlists.forEach(p => { p.songIds = p.songIds.filter(sid => sid !== id); });
          if (typeof pruneDeletedFromRecent === 'function') pruneDeletedFromRecent({ songId: id });
          saveData();
          renderHome();
          showToast('Cifra excluída.');
        });
      });

      contentEl.querySelectorAll('[data-toggle-pl]').forEach(el => {
        el.addEventListener('click', (e) => {
          if (e.target.closest('button')) return;
          const id = el.dataset.togglePl;
          state.expandedPlaylists[id] = !state.expandedPlaylists[id];
          renderHome();
        });
      });

      contentEl.querySelectorAll('[data-edit-pl]').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          openPlaylistModal(btn.dataset.editPl);
        });
      });

      contentEl.querySelectorAll('[data-del-pl]').forEach(btn => {
        btn.addEventListener('click', async (e) => {
          e.stopPropagation();
          const id = btn.dataset.delPl;
          const pl = state.playlists.find(p => p.id === id);
          if (pl && await cmConfirm(`Excluir o setlist "${pl.name}"?`, { title: 'Excluir setlist', confirmLabel: 'Excluir', danger: true })) {
            if (typeof markPlaylistDeleted === 'function') markPlaylistDeleted(id);
            state.playlists = state.playlists.filter(p => p.id !== id);
            if (typeof pruneDeletedFromRecent === 'function') pruneDeletedFromRecent({ playlistId: id });
            state.recentPlaylistIds = state.recentPlaylistIds.filter(pid => pid !== id);
            try { localStorage.setItem(RECENT_PLAYLISTS_KEY, JSON.stringify(state.recentPlaylistIds)); } catch (err) {}
            saveData();
            renderHome();
            showToast('Setlist excluído.');
          }
        });
      });

      contentEl.querySelectorAll('[data-play-pl]').forEach(btn => {
        btn.addEventListener('click', () => {
          const pl = state.playlists.find(p => p.id === btn.dataset.playPl);
          if (!pl) return;
          const validIds = pl.songIds.filter(id => state.songs.some(s => s.id === id));
          if (!validIds.length) return;
          state.sequenceEnabled = true;
          state.shuffleEnabled = false;
          openPlaylistAsPlayer(validIds[0], pl.id, 0);
        });
      });

      contentEl.querySelectorAll('[data-shuffle-pl]').forEach(btn => {
        btn.addEventListener('click', () => {
          const pl = state.playlists.find(p => p.id === btn.dataset.shufflePl);
          if (!pl) return;
          const validIds = pl.songIds.filter(id => state.songs.some(s => s.id === id));
          if (!validIds.length) return;
          state.sequenceEnabled = false;
          state.shuffleEnabled = true;
          const startIdx = Math.floor(Math.random() * validIds.length);
          openPlaylistAsPlayer(validIds[startIdx], pl.id, startIdx);
        });
      });

      contentEl.querySelectorAll('[data-play-pl-idx]').forEach(el => {
        el.addEventListener('click', () => {
          const [plId, idxStr] = el.dataset.playPlIdx.split('::');
          const pl = state.playlists.find(p => p.id === plId);
          if (!pl) return;
          const validIds = pl.songIds.filter(id => state.songs.some(s => s.id === id));
          const idx = parseInt(idxStr, 10) || 0;
          if (validIds[idx]) {
            state.sequenceEnabled = false;
            state.shuffleEnabled = false;
            openSongAsPlayer(validIds[idx], pl.id, idx);
          }
        });
      });

      contentEl.querySelectorAll('[data-move-pl]').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const [plId, idxStr, dirStr] = btn.dataset.movePl.split('::');
          const pl = state.playlists.find(p => p.id === plId);
          if (!pl) return;
          const validIds = pl.songIds.filter(id => state.songs.some(s => s.id === id));
          const idx = parseInt(idxStr, 10);
          const dir = parseInt(dirStr, 10);
          const target = idx + dir;
          if (target < 0 || target >= validIds.length) return;
          const tmp = validIds[idx];
          validIds[idx] = validIds[target];
          validIds[target] = tmp;
          pl.songIds = validIds;
          saveData();
          renderHome();
        });
      });
    }



    // POP-UP COMPACTO DE REPRODUÇÃO DO SETLIST (SEQUÊNCIA / ALEATÓRIO)
    let _activePlayModePlId = null;
    let _activePlayModeCollection = null;

    function closePlaylistPlayModePopup(skipHistory) {
      const modal = $('pl-play-mode-modal');
      _activePlayModePlId = null;
      _activePlayModeCollection = null;
      const wasOpen = !!(modal && !modal.classList.contains('view-hidden'));
      if (!wasOpen) return;
      if (typeof hideWithAnim === 'function') hideWithAnim(modal, 150);
      else modal.classList.add('view-hidden');
      if (skipHistory !== true && typeof popNav === 'function') popNav('pl-play-mode-modal');
    }

    function _bindPlaylistPlayModePopupActions() {
      if (window._cmPlPlayPopBound) return;
      window._cmPlPlayPopBound = true;
      const launchChosen = (shuffle) => {
        const targetId = _activePlayModePlId;
        const targetCol = _activePlayModeCollection;
        closePlaylistPlayModePopup(true);
        if (targetCol && Array.isArray(targetCol.ids) && targetCol.ids.length) {
          const validIds = targetCol.ids.filter(id => state.songs.some(s => s.id === id));
          if (!validIds.length) return;
          const saved = (typeof saveActiveQueue === 'function')
            ? saveActiveQueue({
                name: targetCol.title || 'Fila rápida',
                nameEdited: true,
                songIds: [...validIds]
              })
            : null;
          if (!saved || !saved.songIds.length) return;
          const startIdx = shuffle ? Math.floor(Math.random() * saved.songIds.length) : 0;
          state.sequenceEnabled = !shuffle;
          state.shuffleEnabled = !!shuffle;
          if (typeof openPlaylistAsPlayer === 'function') {
            openPlaylistAsPlayer(saved.songIds[startIdx], QUEUE_PLAYLIST_ID, startIdx);
          }
          return;
        }
        if (!targetId) return;
        const targetPl = (typeof getPlaylistById === 'function')
          ? getPlaylistById(targetId)
          : state.playlists.find(p => p.id === targetId);
        if (!targetPl) return;
        const ids = (typeof getPlayablePlaylistSongIds === 'function')
          ? getPlayablePlaylistSongIds(targetPl)
          : (targetPl.songIds || []).filter(id => state.songs.some(s => s.id === id));
        if (!ids.length) return;
        const startIdx = shuffle ? Math.floor(Math.random() * ids.length) : 0;
        state.sequenceEnabled = !shuffle;
        state.shuffleEnabled = !!shuffle;
        if (typeof openPlaylistAsPlayer === 'function') {
          openPlaylistAsPlayer(ids[startIdx], targetPl.id, startIdx);
        }
      };
      if ($('btn-pl-play-mode-seq')) {
        $('btn-pl-play-mode-seq').addEventListener('click', (e) => {
          e.stopPropagation();
          launchChosen(false);
        });
      }
      if ($('btn-pl-play-mode-shuf')) {
        $('btn-pl-play-mode-shuf').addEventListener('click', (e) => {
          e.stopPropagation();
          launchChosen(true);
        });
      }
      if ($('btn-pl-play-mode-add-queue')) {
        $('btn-pl-play-mode-add-queue').addEventListener('click', (e) => {
          e.stopPropagation();
          const plId = _activePlayModePlId;
          const col = _activePlayModeCollection;
          closePlaylistPlayModePopup();
          if (plId && typeof openQueueBuilderModal === 'function') {
            openQueueBuilderModal(plId);
          } else if (col && Array.isArray(col.ids) && typeof openQueueBuilderModal === 'function') {
            openQueueBuilderModal(null, false, { presetIds: col.ids, presetName: col.title || 'Fila rápida' });
          }
        });
      }
      if ($('btn-pl-play-mode-stage')) {
        $('btn-pl-play-mode-stage').addEventListener('click', (e) => {
          e.stopPropagation();
          if (typeof setStageMode === 'function' && !state.stageMode) {
            setStageMode(true);
          } else if ($('btn-header-stage-mode') && !state.stageMode) {
            $('btn-header-stage-mode').click();
          }
          launchChosen(false);
        });
      }
      if ($('btn-pl-play-mode-close')) {
        $('btn-pl-play-mode-close').addEventListener('click', (e) => {
          e.stopPropagation();
          closePlaylistPlayModePopup();
        });
      }
      const modalEl = $('pl-play-mode-modal');
      if (modalEl) {
        modalEl.addEventListener('click', (e) => {
          if (e.target === modalEl) closePlaylistPlayModePopup();
        });
        if (typeof window.attachBottomSheetDrag === 'function') {
          window.attachBottomSheetDrag(modalEl, modalEl.querySelector('.cm-bs-box'), () => closePlaylistPlayModePopup());
        }
      }
    }

    function openCollectionPlayModePopup(songIds, title) {
      const validIds = (Array.isArray(songIds) ? songIds : []).filter(id => state.songs.some(s => s.id === id));
      if (!validIds.length) {
        showToast('Nenhuma cifra disponível para tocar.');
        return;
      }
      const modal = $('pl-play-mode-modal');
      if (!modal) return;
      _activePlayModePlId = null;
      _activePlayModeCollection = { ids: validIds, title: title || 'Tocar' };

      const plSongs = validIds.map(id => state.songs.find(s => s.id === id)).filter(Boolean);
      const cnt = plSongs.length;
      const durTxt = (cnt > 0 && typeof formatPlaylistTotalDuration === 'function') ? formatPlaylistTotalDuration(plSongs) : '';
      const durClean = durTxt ? durTxt.replace(/^~\s*/, '') : '';
      const songsWord = cnt === 1 ? 'música' : 'músicas';

      if ($('pl-play-mode-title')) $('pl-play-mode-title').textContent = title || 'Tocar';
      if ($('pl-play-mode-sub')) {
        $('pl-play-mode-sub').textContent = durClean ? `${cnt} ${songsWord} • ${durClean}` : `${cnt} ${songsWord}`;
      }
      _bindPlaylistPlayModePopupActions();
      if (typeof showWithAnim === 'function') showWithAnim(modal);
      else modal.classList.remove('view-hidden');
      if (typeof pushNav === 'function') pushNav('pl-play-mode-modal', () => closePlaylistPlayModePopup(true));
    }

    function openPlaylistPlayModePopup(plId) {
      const pl = (typeof getPlaylistById === 'function')
        ? getPlaylistById(plId)
        : state.playlists.find(p => p.id === plId);
      if (!pl) return;
      const validIds = (typeof getPlayablePlaylistSongIds === 'function')
        ? getPlayablePlaylistSongIds(pl)
        : (pl.songIds || []).filter(id => state.songs.some(s => s.id === id));
      if (!validIds.length) {
        const hasAny = (pl.songIds || []).some(id => state.songs.some(s => s.id === id));
        showToast(hasAny ? 'Nenhuma música marcada para tocar neste setlist.' : 'Setlist vazio.');
        return;
      }

      const modal = $('pl-play-mode-modal');
      if (!modal) return;
      _activePlayModeCollection = null;
      _activePlayModePlId = pl.id;

      const plSongs = validIds.map(id => state.songs.find(s => s.id === id)).filter(Boolean);
      const cnt = plSongs.length;
      const durTxt = (cnt > 0 && typeof formatPlaylistTotalDuration === 'function') ? formatPlaylistTotalDuration(plSongs) : '';
      const durClean = durTxt ? durTxt.replace(/^~\s*/, '') : '';
      const songsWord = cnt === 1 ? 'música' : 'músicas';

      if ($('pl-play-mode-title')) $('pl-play-mode-title').textContent = pl.name || 'Tocar setlist';
      if ($('pl-play-mode-sub')) {
        $('pl-play-mode-sub').textContent = durClean ? `${cnt} ${songsWord} • ${durClean}` : `${cnt} ${songsWord}`;
      }
      _bindPlaylistPlayModePopupActions();

      if (typeof cancelHideAnim === 'function') cancelHideAnim(modal);
      const wasOpen = !modal.classList.contains('view-hidden');
      modal.classList.remove('view-hidden');
      if (typeof syncPlayGearFirstUseTip === 'function') syncPlayGearFirstUseTip();
      if (!wasOpen && typeof pushNav === 'function') pushNav('pl-play-mode-modal');
    }


    // POP-UP COMPACTO DE RENOMEAR (APENAS CAIXA + CONFIRMAR, TECLADO ABRE NA HORA)
    let _renamePopupCallback = null;
    let _renamePopupInitial = '';

    function closePlaylistRenamePopup(skipHistory) {
      const modal = $('pl-rename-modal');
      const inp = $('pl-rename-input');
      _renamePopupCallback = null;
      _renamePopupInitial = '';
      if (inp && document.activeElement === inp) inp.blur();
      const wasOpen = !!(modal && !modal.classList.contains('view-hidden'));
      if (!wasOpen) return;
      if (typeof hideWithAnim === 'function') hideWithAnim(modal, 140);
      else modal.classList.add('view-hidden');
      if (skipHistory !== true && typeof popNav === 'function') popNav('pl-rename-modal');
    }

    function openPlaylistRenamePopup(currentName, placeholder, onConfirm) {
      const modal = $('pl-rename-modal');
      const inp = $('pl-rename-input');
      if (!modal || !inp) return;

      _renamePopupInitial = String(currentName || '').trim();
      _renamePopupCallback = typeof onConfirm === 'function' ? onConfirm : null;

      if (!window._cmPlRenamePopBound) {
        window._cmPlRenamePopBound = true;
        const submitRename = () => {
          const val = String((inp && inp.value) || '').trim();
          const cb = _renamePopupCallback;
          const prev = _renamePopupInitial;
          closePlaylistRenamePopup();
          if (val && val !== prev && typeof cb === 'function') {
            cb(val);
          }
        };
        if ($('btn-pl-rename-confirm')) {
          $('btn-pl-rename-confirm').addEventListener('pointerdown', (ev) => ev.preventDefault());
          $('btn-pl-rename-confirm').addEventListener('mousedown', (ev) => ev.preventDefault());
          $('btn-pl-rename-confirm').addEventListener('click', (ev) => {
            ev.stopPropagation();
            submitRename();
          });
        }
        inp.addEventListener('keydown', (ev) => {
          if (ev.key === 'Enter') {
            ev.preventDefault();
            submitRename();
          } else if (ev.key === 'Escape') {
            ev.preventDefault();
            closePlaylistRenamePopup();
          }
        });
        modal.addEventListener('click', (ev) => {
          if (ev.target === modal) closePlaylistRenamePopup();
        });
      }

      if (typeof cancelHideAnim === 'function') cancelHideAnim(modal);
      const wasOpen = !modal.classList.contains('view-hidden');
      inp.placeholder = placeholder || 'Nome do setlist...';
      inp.value = String(currentName || '');
      modal.classList.remove('view-hidden');

      // Foco síncrono dentro do clique para abrir o teclado e posicionar o cursor imediatamente
      inp.focus();
      try {
        const endPos = inp.value.length;
        inp.setSelectionRange(endPos, endPos);
      } catch (err) {}

      if (!wasOpen && typeof pushNav === 'function') pushNav('pl-rename-modal');
    }

    // ARTE AUTOMÁTICA DOS SETLISTS (COVERS DAS MÚSICAS COM ROTAÇÃO SUAVE A CADA 3,5s)
    const SETLIST_ART_CACHE_KEY = 'ciframaster_setlist_art_cache_v2';
    const _setlistArtInFlight = new Set();
    const _setlistArtCooldown = new Map();
    const _setlistArtActiveIdx = new Map();
    let _setlistArtRotatorTimer = null;

    const _CLIENT_STYLE_ARTISTS = [
      [['sertanejo', 'modao', 'viola', 'caipira', 'sofr'], ['Chitãozinho & Xororó', 'Bruno & Marrone', 'Jorge & Mateus']],
      [['rock nacional', 'rock', 'pop rock', 'indie', 'alternativo'], ['Legião Urbana', 'Skank', 'Capital Inicial']],
      [['mpb', 'bossa', 'brasil'], ['Djavan', 'Alceu Valença', 'Marisa Monte']],
      [['gospel', 'louvor', 'worship', 'igreja', 'religioso', 'harpa', 'adoracao'], ['Gabriela Rocha', 'Fernandinho', 'Aline Barros']],
      [['pagode', 'samba'], ['Grupo Revelação', 'Raça Negra', 'Zeca Pagodinho']],
      [['forro', 'xote', 'piseiro', 'arrocha'], ['Falamansa', 'Luiz Gonzaga', 'João Gomes']],
      [['reggae', 'roots', 'luau', 'praia'], ['Natiruts', 'Armandinho', 'Bob Marley']],
      [['pop', 'hits'], ['ANAVITÓRIA', 'Melim', 'Jota Quest']],
      [['acustico', 'barzinho', 'voz e violao', 'violao', 'ensaio'], ['Seu Jorge', 'Nando Reis', 'Tiago Iorc']],
      [['metal', 'heavy', 'hard rock', 'grunge', 'punk'], ['Metallica', 'Nirvana', 'Iron Maiden']],
      [['blues', 'jazz', 'soul'], ['B.B. King', 'John Mayer', 'Frank Sinatra']],
      [['country', 'folk'], ['Johnny Cash', 'Ed Sheeran', 'Bob Dylan']],
      [['internacional', 'classic', 'anos 80', '80s', '90s'], ['Coldplay', 'Queen', 'The Beatles']],
      [['axe', 'carnaval'], ['Ivete Sangalo', 'Chiclete com Banana', 'Banda Eva']],
      [['rap', 'hip hop', 'trap', 'funk'], ['Charlie Brown Jr.', 'Emicida', "Racionais MC's"]]
    ];

    function _normArtStr(s) {
      return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
    }

    function _cleanSongTitleForArt(title) {
      return String(title || '')
        .replace(/\s*[\(\[].*?[\)\]]/g, '')
        .replace(/\s*[-–]\s*(?:cifra.*|simplificada.*|ao vivo.*|ac[uú]stic[oa].*)$/i, '')
        .replace(/\s+/g, ' ')
        .trim() || String(title || '').trim();
    }

    function _loadSetlistArtCacheMap() {
      try {
        const raw = localStorage.getItem(SETLIST_ART_CACHE_KEY);
        if (!raw) return {};
        const parsed = JSON.parse(raw);
        return (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) ? parsed : {};
      } catch (err) {
        return {};
      }
    }

    function _saveSetlistArtCacheEntry(sig, images) {
      if (!sig || !Array.isArray(images) || !images.length) return;
      try {
        const map = _loadSetlistArtCacheMap();
        map[sig] = { ts: Date.now(), images: images.slice(0, 8) };
        const keys = Object.keys(map);
        if (keys.length > 40) {
          keys.sort((a, b) => (map[a].ts || 0) - (map[b].ts || 0))
            .slice(0, keys.length - 40)
            .forEach(k => { delete map[k]; });
        }
        localStorage.setItem(SETLIST_ART_CACHE_KEY, JSON.stringify(map));
      } catch (err) {}
    }

    function _getCachedSetlistArtBySig(sig) {
      if (!sig) return null;
      const map = _loadSetlistArtCacheMap();
      const entry = map[sig];
      if (entry && Array.isArray(entry.images) && entry.images.length > 0) {
        return entry.images;
      }
      return null;
    }

    function computeSetlistArtMeta(pl) {
      if (!pl) return { songs: [], artists: [], style: '', name: '', sig: '' };
      const plSongs = (pl.songIds || []).map(id => state.songs.find(s => s.id === id)).filter(Boolean);
      const songList = [];
      const seenSongs = new Set();
      const artistCounts = new Map();
      const artistDisplay = new Map();
      const styleCounts = new Map();
      const genericSet = new Set(['', 'artista', 'importado', 'online', 'desconhecido', 'sem artista', 'outros']);

      for (const s of plSongs) {
        const tClean = _cleanSongTitleForArt(s.title);
        const aRaw = String(s.artist || '').trim();
        const aKey = _normArtStr(aRaw);
        const aClean = (aKey && !genericSet.has(aKey)) ? aRaw : '';
        const sk = `${_normArtStr(tClean)}::${_normArtStr(aClean)}`;
        if (tClean && !seenSongs.has(sk) && songList.length < 8) {
          seenSongs.add(sk);
          songList.push({ title: tClean, artist: aClean });
        }
        if (aClean) {
          artistCounts.set(aKey, (artistCounts.get(aKey) || 0) + 1);
          if (!artistDisplay.has(aKey)) artistDisplay.set(aKey, aClean);
        }
        const stRaw = String(s.style || '').trim();
        const stKey = _normArtStr(stRaw);
        if (stKey && !genericSet.has(stKey)) {
          styleCounts.set(stRaw, (styleCounts.get(stRaw) || 0) + 1);
        }
      }

      const topArtists = Array.from(artistCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 4)
        .map(([k]) => artistDisplay.get(k));

      const topStyle = Array.from(styleCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .map(([st]) => st)[0] || '';

      const name = String(pl.name || '').trim();
      const songsSig = songList.map(x => `${_normArtStr(x.title)}:${_normArtStr(x.artist)}`).join(',');
      const sig = `v3:${songsSig}|${_normArtStr(topStyle)}|${_normArtStr(name)}`;
      return { songs: songList, artists: topArtists, style: topStyle, name, sig };
    }

    function _pickFallbackClientArtists(style, name) {
      const hay = `${_normArtStr(style)} ${_normArtStr(name)}`.trim();
      for (const [keys, list] of _CLIENT_STYLE_ARTISTS) {
        if (keys.some(k => hay.includes(k))) return list.slice();
      }
      return ['Legião Urbana', 'Djavan', 'Jorge & Mateus'];
    }

    async function _fetchSetlistArtClientFallback(meta) {
      const out = [];
      const seen = new Set();
      const cacheMap = typeof _loadSongArtCacheMap === 'function' ? _loadSongArtCacheMap() : {};
      let cacheDirty = false;

      if (Array.isArray(meta.songs) && meta.songs.length > 0) {
        await Promise.all(meta.songs.slice(0, 8).map(async (sg) => {
          try {
            const url = await _resolveSingleSongCoverUrl({ title: sg.title, artist: sg.artist }, true);
            if (url && _isValidArtUrl(url)) {
              const sk = _getSongArtKey({ title: sg.title, artist: sg.artist });
              if (sk) {
                cacheMap[sk] = { url, ts: Date.now() };
                cacheDirty = true;
              }
              if (!seen.has(url)) {
                seen.add(url);
                out.push({ name: sg.title, artist: sg.artist, url });
              }
            }
          } catch (err) {}
        }));
      }

      if (out.length < 3 && Array.isArray(meta.artists) && meta.artists.length > 0) {
        await Promise.all(meta.artists.slice(0, 4).map(async (artistName) => {
          try {
            const url = await _fetchOfficialArtistCoverUrl(artistName);
            if (url && _isValidArtUrl(url) && !seen.has(url)) {
              seen.add(url);
              out.push({ name: artistName, artist: artistName, url });
            }
          } catch (err) {}
        }));
      }

      if (!out.length) {
        const targets = _pickFallbackClientArtists(meta.style, meta.name);
        await Promise.all(targets.slice(0, 3).map(async (artistName) => {
          try {
            const url = await _fetchOfficialArtistCoverUrl(artistName);
            if (url && _isValidArtUrl(url) && !seen.has(url)) {
              seen.add(url);
              out.push({ name: artistName, artist: artistName, url });
            }
          } catch (err) {}
        }));
      }

      if (cacheDirty && typeof _saveSongArtCacheMap === 'function') {
        _saveSongArtCacheMap(cacheMap);
      }
      return out.slice(0, 8);
    }

    async function fetchSetlistCoverArt(pl, persistRemote) {
      if (!pl || !pl.id) return;
      const meta = computeSetlistArtMeta(pl);
      if (!meta.sig) return;

      // Restaura instantaneamente do cache local se o sync do Drive tiver sobrescrito o objeto em memória
      const cachedLocal = _getCachedSetlistArtBySig(meta.sig);
      if (cachedLocal && cachedLocal.length > 0) {
        const livePl = state.playlists.find(p => p.id === pl.id);
        if (livePl && (livePl.coverArtsSig !== meta.sig || !Array.isArray(livePl.coverArts) || !livePl.coverArts.length)) {
          livePl.coverArts = cachedLocal;
          livePl.coverArtsSig = meta.sig;
          saveData(true);
          if ($('home-view') && !$('home-view').classList.contains('view-hidden')) {
            renderHome({ skipEntryAnim: true });
          }
        }
        return;
      }

      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      if (pl.coverArtsSig === meta.sig && Array.isArray(pl.coverArts) && pl.coverArts.length > 0) return;
      if (_setlistArtInFlight.has(pl.id)) return;
      const lastTry = _setlistArtCooldown.get(pl.id);
      if (lastTry && lastTry.sig === meta.sig && (Date.now() - lastTry.ts) < 30000) return;

      _setlistArtInFlight.add(pl.id);
      _setlistArtCooldown.set(pl.id, { sig: meta.sig, ts: Date.now() });

      try {
        let images = [];
        try {
          const qs = new URLSearchParams({
            songs: meta.songs.map(s => `${s.title}::${s.artist}`).join('||'),
            artists: meta.artists.join(','),
            style: meta.style,
            name: meta.name
          });
          const resp = await fetch(`/api/setlist-art?${qs.toString()}`);
          if (resp.ok) {
            const data = await resp.json();
            if (Array.isArray(data.images) && data.images.length > 0) {
              images = data.images.filter(x => x && x.url).slice(0, 8);
            }
          }
        } catch (err) {}

        if (!images.length) {
          images = await _fetchSetlistArtClientFallback(meta);
        }

        if (images.length > 0) {
          _saveSetlistArtCacheEntry(meta.sig, images);
          const livePl = state.playlists.find(p => p.id === pl.id);
          if (livePl) {
            livePl.coverArts = images;
            livePl.coverArtsSig = meta.sig;
            saveData(!persistRemote);
            if ($('home-view') && !$('home-view').classList.contains('view-hidden')) {
              renderHome({ skipEntryAnim: true });
            }
          }
        }
      } finally {
        _setlistArtInFlight.delete(pl.id);
      }
    }

    function ensureSetlistArtRotator() {
      if (_setlistArtRotatorTimer) return;
      _setlistArtRotatorTimer = setInterval(() => {
        if (document.hidden) return;
        const homeEl = $('home-view');
        if (!homeEl || homeEl.classList.contains('view-hidden') || homeEl.classList.contains('is-stage-home')) return;
        if (document.body && document.body.classList.contains('pl-menu-active')) return;
        const _plp = state.playlistPrefs || {};
        const skipSetlists = _plp.rotateCover === false || _plp.showCover === false || _plp.cardLayout === 'compact';
        const cards = homeEl.querySelectorAll('.hub-pl-art-card[data-art-pl]');
        cards.forEach(card => {
          const isCatOrRecent = card.classList.contains('recent-art-card') || card.classList.contains('home-cat-list-cover');
          if (skipSetlists && !isCatOrRecent) return;
          if (!isCatOrRecent && _plp.rotateCover === false) return;
          const slides = Array.from(card.querySelectorAll('.hub-pl-art-slide:not(.is-broken)'));
          if (slides.length < 2) return;
          const plId = card.dataset.artPl;
          let curPos = slides.findIndex(s => s.classList.contains('is-active'));
          if (curPos < 0) curPos = 0;
          const nextPos = (curPos + 1) % slides.length;
          const curSlide = slides[curPos];
          const nextSlide = slides[nextPos];
          if (!curSlide || !nextSlide || curSlide === nextSlide) return;

          // Posiciona o próximo slide à direita sem transição antes de deslizar
          nextSlide.classList.remove('is-sliding', 'is-leaving', 'is-active');
          curSlide.classList.remove('is-leaving');
          void nextSlide.offsetWidth;

          // Desliza os dois suavemente para a esquerda (estilo carrossel)
          curSlide.classList.add('is-sliding', 'is-leaving');
          curSlide.classList.remove('is-active');
          nextSlide.classList.add('is-sliding', 'is-active');

          const origIdx = Number(nextSlide.dataset.slideIdx || nextPos);
          if (plId) _setlistArtActiveIdx.set(plId, origIdx);

          setTimeout(() => {
            curSlide.classList.remove('is-sliding', 'is-leaving');
            nextSlide.classList.remove('is-sliding');
          }, 780);
        });
      }, 5000);
    }

    window.__cmOnArtImgError = function (imgEl) {
      if (!imgEl) return;
      const slide = imgEl.closest('.hub-pl-art-slide');
      const card = imgEl.closest('.hub-pl-art-card');
      if (slide) {
        slide.classList.remove('is-active', 'is-leaving', 'is-sliding');
        slide.classList.add('is-broken');
      }
      if (!card) return;
      const validSlides = Array.from(card.querySelectorAll('.hub-pl-art-slide:not(.is-broken)'));
      if (validSlides.length > 0) {
        if (!validSlides.some(s => s.classList.contains('is-active'))) {
          validSlides[0].classList.add('is-active');
        }
      } else {
        card.classList.add('is-fallback');
      }
    };

    function hydrateSetlistsArtInBackground() {
      ensureSetlistArtRotator();
      if (typeof hydrateRecentArtInBackground === 'function') hydrateRecentArtInBackground();
      if (!Array.isArray(state.playlists) || !state.playlists.length) return;
      let started = 0;
      for (const pl of state.playlists) {
        const meta = computeSetlistArtMeta(pl);
        const hasValid = pl.coverArtsSig === meta.sig && Array.isArray(pl.coverArts) && pl.coverArts.length > 0;
        if (hasValid) continue;
        // Primeiro tenta restaurar do cache local (funciona até offline)
        const cached = _getCachedSetlistArtBySig(meta.sig);
        if (cached && cached.length > 0) {
          pl.coverArts = cached;
          pl.coverArtsSig = meta.sig;
          continue;
        }
        if (typeof navigator !== 'undefined' && navigator.onLine === false) continue;
        if (started >= 6) break;
        const lastTry = _setlistArtCooldown.get(pl.id);
        const inCooldown = lastTry && lastTry.sig === meta.sig && (Date.now() - lastTry.ts) < 30000;
        if (!_setlistArtInFlight.has(pl.id) && !inCooldown) {
          started++;
          fetchSetlistCoverArt(pl, false);
        }
      }
    }

    function renderSetlistArtThumbHtml(pl, fallbackHtml) {
      if (!pl) return fallbackHtml;
      const meta = computeSetlistArtMeta(pl);
      let arts = (Array.isArray(pl.coverArts) && pl.coverArts.length > 0)
        ? pl.coverArts.filter(a => a && a.url).slice(0, 8)
        : [];
      if (!arts.length && meta.sig) {
        const cached = _getCachedSetlistArtBySig(meta.sig);
        if (cached && cached.length > 0) {
          arts = cached.filter(a => a && a.url && _isValidArtUrl(a.url)).slice(0, 8);
          pl.coverArts = arts;
          pl.coverArtsSig = meta.sig;
        }
      }
      if (!arts.length && Array.isArray(pl.songIds) && pl.songIds.length > 0) {
        const seenFallback = new Set();
        for (const sid of pl.songIds) {
          const sg = state.songs.find(s => s.id === sid);
          if (!sg) continue;
          const u = _lookupCachedSongCoverUrl(sg);
          if (u && _isValidArtUrl(u) && !seenFallback.has(u)) {
            seenFallback.add(u);
            arts.push({ name: sg.title || '', artist: sg.artist || '', url: u });
          }
          if (arts.length >= 6) break;
        }
      }
      if (!arts.length) return fallbackHtml;

      const savedIdx = _setlistArtActiveIdx.get(pl.id) || 0;
      const activeIdx = savedIdx >= 0 && savedIdx < arts.length ? savedIdx : 0;
      const slidesHtml = arts.map((a, idx) => `
        <span class="hub-pl-art-slide ${idx === activeIdx ? 'is-active' : ''}" data-slide-idx="${idx}">
          <img src="${escapeHtml(a.url)}" alt="${escapeHtml(a.name || pl.name || 'Capa da música')}" loading="eager" decoding="async" referrerpolicy="no-referrer" onerror="window.__cmOnArtImgError && window.__cmOnArtImgError(this)" />
        </span>
      `).join('');

      return `
        <div class="hub-pl-art-card" data-art-pl="${escapeHtml(pl.id)}" aria-hidden="true">
          ${slidesHtml}
          <span class="hub-pl-art-fallback-ico">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="m20.5 3.5-5.8 5.8"/><path d="M18.6 2.6 21.4 5.4"/><path d="M14.7 9.3a4 4 0 0 0-5.4 1.1c-.7 1-.9 2-1.8 2.9-.9.9-2.2.7-3.2 1.7a3.8 3.8 0 0 0 0 5.4 3.8 3.8 0 0 0 5.4 0c1-1 .8-2.3 1.7-3.2.9-.9 1.9-1.1 2.9-1.8a4 4 0 0 0 1.1-5.4Z"/><circle cx="9.2" cy="14.8" r="1.1"/></svg>
          </span>
        </div>
      `;
    }


    // COVERS PARA CARDS EM MODO GRADE DE ÚLTIMAS TOCADAS (SETLISTS, FILAS E MÚSICAS)
    const RECENT_SONG_ART_CACHE_KEY = 'ciframaster_song_art_cache_v1';
    const _recentSongArtTried = new Set();
    let _recentSongArtInFlight = false;
    let _recentSongArtPending = false;

    function _loadSongArtCacheMap() {
      try {
        const raw = localStorage.getItem(RECENT_SONG_ART_CACHE_KEY);
        if (!raw) return {};
        const parsed = JSON.parse(raw);
        return (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) ? parsed : {};
      } catch (e) {
        return {};
      }
    }

    function _saveSongArtCacheMap(map) {
      try {
        const keys = Object.keys(map);
        if (keys.length > 120) {
          keys.sort((a, b) => ((map[a] && map[a].ts) || 0) - ((map[b] && map[b].ts) || 0))
            .slice(0, keys.length - 120)
            .forEach(k => { delete map[k]; });
        }
        localStorage.setItem(RECENT_SONG_ART_CACHE_KEY, JSON.stringify(map));
      } catch (e) {}
    }

    function _getSongArtKey(song) {
      if (!song) return '';
      const t = _normArtStr(_cleanSongTitleForArt(song.title));
      const a = _normArtStr(song.artist || '');
      return t ? `${t}::${a}` : '';
    }

    const RECENT_ARTIST_ART_CACHE_KEY = 'ciframaster_artist_art_cache_v1';

    function _isValidArtUrl(url) {
      const u = String(url || '').trim();
      if (!u || u.startsWith('data:image/svg+xml')) return false;
      if (!/^https?:\/\//i.test(u) && !u.startsWith('data:image/')) return false;
      if (u.includes('d41d8cd98f00b204e9800998ecf8427e')) return false;
      if (/\/images\/(?:artist|cover)\/\//.test(u)) return false;
      return true;
    }

    function _loadArtistArtCacheMap() {
      try {
        const raw = localStorage.getItem(RECENT_ARTIST_ART_CACHE_KEY);
        if (!raw) return {};
        const parsed = JSON.parse(raw);
        return (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) ? parsed : {};
      } catch (e) {
        return {};
      }
    }

    function _saveArtistArtCacheMap(map) {
      try {
        const keys = Object.keys(map);
        if (keys.length > 150) {
          keys.sort((a, b) => ((map[a] && map[a].ts) || 0) - ((map[b] && map[b].ts) || 0))
            .slice(0, keys.length - 150)
            .forEach(k => { delete map[k]; });
        }
        localStorage.setItem(RECENT_ARTIST_ART_CACHE_KEY, JSON.stringify(map));
      } catch (e) {}
    }

    function _normalizeArtistCandidates(rawArtist) {
      const genericA = new Set(['', 'artista', 'importado', 'online', 'desconhecido', 'sem artista', 'outros', 'dominio publico']);
      const base = String(rawArtist || '').replace(/\s*[\(\[][^)\]]*[\)\]]\s*/g, ' ').replace(/\s+/g, ' ').trim();
      if (!base || genericA.has(_normArtStr(base))) return [];
      const out = [];
      const add = (cand) => {
        const c = String(cand || '').trim();
        if (!c || c.length < 2) return;
        const n = _normArtStr(c);
        if (!n || genericA.has(n)) return;
        if (!out.some(x => _normArtStr(x) === n)) out.push(c);
      };
      add(base);
      const noFeat = base.split(/\s+(?:part\.?|feat\.?|ft\.?|participa[cç][aã]o|com)/i)[0];
      add(noFeat);
      const firstSplit = noFeat.split(/\s*(?:,|\/|;|\sx\s)\s*/i)[0];
      add(firstSplit);
      return out;
    }

    function _lookupCachedArtistCoverUrl(rawArtist) {
      const cands = _normalizeArtistCandidates(rawArtist);
      if (!cands.length) return '';
      const map = _loadArtistArtCacheMap();
      for (const c of cands) {
        const k = _normArtStr(c);
        if (_artistCoverMemCache.has(k)) {
          const memU = _artistCoverMemCache.get(k);
          if (_isValidArtUrl(memU)) return memU;
        }
        if (map[k] && _isValidArtUrl(map[k].url)) {
          _artistCoverMemCache.set(k, map[k].url);
          return map[k].url;
        }
      }
      return '';
    }

    function _hasCachedExactSongCover(song) {
      if (!song) return false;
      const key = _getSongArtKey(song);
      if (!key) return false;
      const map = _loadSongArtCacheMap();
      return !!(map[key] && _isValidArtUrl(map[key].url));
    }

    function _lookupCachedSongCoverUrl(song) {
      if (!song) return '';
      const key = _getSongArtKey(song);
      if (key) {
        const map = _loadSongArtCacheMap();
        if (map[key] && _isValidArtUrl(map[key].url)) return map[key].url;
      }
      if (typeof _findSongCoverInPlaylist === 'function') {
        const fromPl = _findSongCoverInPlaylist(song, null);
        if (_isValidArtUrl(fromPl)) return fromPl;
      }
      const fromArtist = _lookupCachedArtistCoverUrl(song.artist);
      if (_isValidArtUrl(fromArtist)) return fromArtist;
      return '';
    }

    window._cmOnG2CoverError = function _cmOnG2CoverError(imgEl) {
      if (!imgEl) return;
      const badSrc = imgEl.getAttribute('src') || '';
      const wrap = imgEl.closest('.hub-pl-g2-covers');
      let replacementUrl = '';
      if (wrap && wrap.dataset.g2Covers && badSrc) {
        try {
          const arr = JSON.parse(wrap.dataset.g2Covers);
          if (Array.isArray(arr)) {
            const filtered = arr.filter(u => u && u !== badSrc);
            const activeSrcs = new Set(Array.from(wrap.querySelectorAll('.hub-pl-g2-ava > img')).map(i => i.getAttribute('src') || ''));
            replacementUrl = filtered.find(u => !activeSrcs.has(u)) || '';
            if (filtered.length > 3) {
              wrap.dataset.g2Covers = JSON.stringify(filtered);
            } else {
              delete wrap.dataset.g2Covers;
            }
          }
        } catch (_) {}
      }
      if (replacementUrl) {
        imgEl.src = replacementUrl;
        return;
      }
      const ava = imgEl.parentNode;
      if (wrap && ava) {
        const remainingReal = wrap.querySelectorAll('.hub-pl-g2-ava:not(.is-fallback)').length;
        if (remainingReal > 1) {
          ava.remove();
          return;
        }
      }
      if (ava && ava.classList) {
        ava.classList.add('is-fallback');
        ava.innerHTML = `<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>`;
      }
    };

    (function initG2CoversSyncRotation() {
      if (window._cmG2RotateTimer) return;
      const preloadUrl = (url) => new Promise((resolve) => {
        const img = new Image();
        let done = false;
        const finish = (ok) => { if (!done) { done = true; resolve(ok ? url : ''); } };
        img.onload = () => finish(true);
        img.onerror = () => finish(false);
        img.decoding = 'async';
        img.src = url;
        if (img.complete && img.naturalWidth > 0) finish(true);
        setTimeout(() => finish(false), 3000);
      });
      const rotateGroup = (wrap) => {
        if (!wrap || wrap.offsetParent === null) return;
        const raw = wrap.dataset.g2Covers;
        if (!raw) return;
        let pool;
        try { pool = JSON.parse(raw); } catch (_) { return; }
        if (!Array.isArray(pool) || pool.length <= 3) return;
        const imgs = wrap.querySelectorAll('.hub-pl-g2-ava:not(.is-fallback) > img');
        if (imgs.length !== 3) return;
        const curOff = parseInt(wrap.dataset.g2Offset || '0', 10) || 0;
        const step = Math.min(3, pool.length - 3);
        const nextOff = (curOff + step) % pool.length;
        const nextUrls = [
          pool[nextOff % pool.length],
          pool[(nextOff + 1) % pool.length],
          pool[(nextOff + 2) % pool.length]
        ];
        Promise.all(nextUrls.map(preloadUrl)).then((loaded) => {
          if (!wrap.isConnected || wrap.offsetParent === null) return;
          if (loaded.some(u => !u)) return;
          wrap.classList.add('is-swapping');
          setTimeout(() => {
            if (!wrap.isConnected) return;
            const curImgs = wrap.querySelectorAll('.hub-pl-g2-ava:not(.is-fallback) > img');
            if (curImgs.length === 3) {
              for (let i = 0; i < 3; i++) {
                curImgs[i].src = loaded[i];
              }
              wrap.dataset.g2Offset = String(nextOff);
            }
            wrap.classList.add('is-entering');
            wrap.classList.remove('is-swapping');
            void wrap.offsetWidth;
            requestAnimationFrame(() => {
              if (wrap.isConnected) wrap.classList.remove('is-entering');
            });
          }, 340);
        });
      };
      window._cmG2RotateTimer = setInterval(() => {
        if (document.hidden) return;
        const hv = document.getElementById('home-view');
        if (!hv || hv.classList.contains('view-hidden') || hv.classList.contains('is-stage-home')) return;
        const wraps = hv.querySelectorAll('.hub-pl-g2-covers[data-g2-covers]');
        if (!wraps.length) return;
        wraps.forEach(rotateGroup);
      }, 4500);
    })();

    function renderRecentItemArtHtml(item, fallbackIconSvg) {
      const fallbackBox = `
        <div class="hub-pl-art-card recent-art-card is-fallback" aria-hidden="true">
          <span class="hub-pl-art-fallback-ico">${fallbackIconSvg}</span>
        </div>
      `;
      if (!item) return fallbackBox;

      if (item.type === 'playlist' && item.playlist) {
        const rawPlHtml = renderSetlistArtThumbHtml(item.playlist, fallbackBox);
        if (rawPlHtml === fallbackBox) return fallbackBox;
        return rawPlHtml.replace('class="hub-pl-art-card"', 'class="hub-pl-art-card recent-art-card"');
      }

      if (item.type === 'queue' && Array.isArray(item.songs) && item.songs.length) {
        const arts = [];
        const seen = new Set();
        for (const sg of item.songs) {
          const u = _lookupCachedSongCoverUrl(sg);
          if (u && !seen.has(u)) {
            seen.add(u);
            arts.push({ name: sg.title || '', url: u });
          }
          if (arts.length >= 6) break;
        }
        if (!arts.length) return fallbackBox;
        const artKey = `recent-q-${item.id}`;
        const savedIdx = _setlistArtActiveIdx.get(artKey) || 0;
        const activeIdx = savedIdx >= 0 && savedIdx < arts.length ? savedIdx : 0;
        const slidesHtml = arts.map((a, idx) => `
          <span class="hub-pl-art-slide ${idx === activeIdx ? 'is-active' : ''}" data-slide-idx="${idx}">
            <img src="${escapeHtml(a.url)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="window.__cmOnArtImgError && window.__cmOnArtImgError(this)" />
          </span>
        `).join('');
        return `
          <div class="hub-pl-art-card recent-art-card" data-art-pl="${escapeHtml(artKey)}" aria-hidden="true">
            ${slidesHtml}
            <span class="hub-pl-art-fallback-ico">${fallbackIconSvg}</span>
          </div>
        `;
      }

      if (item.type === 'song' && item.song) {
        const url = _lookupCachedSongCoverUrl(item.song);
        if (!url) return fallbackBox;
        return `
          <div class="hub-pl-art-card recent-art-card" aria-hidden="true">
            <span class="hub-pl-art-slide is-active" data-slide-idx="0">
              <img src="${escapeHtml(url)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="window.__cmOnArtImgError && window.__cmOnArtImgError(this)" />
            </span>
            <span class="hub-pl-art-fallback-ico">${fallbackIconSvg}</span>
          </div>
        `;
      }

      return fallbackBox;
    }

    const _artistCoverMemCache = new Map();
    let _setlistArtApiUnavailable = false;
    let _recentSongArtNextBatchTimer = null;

    function _stripSongTitleNoise(rawTitle) {
      return String(rawTitle || '')
        .replace(/\s*[\(\[][^)\]]*[\)\]]\s*/g, ' ')
        .replace(/\s*[-–—|]\s*(ao vivo|ac[úu]stic[oa]|version|vers[ãa]o|live|remaster|remix|part\.?|feat\.?).*$/i, '')
        .replace(/\s+/g, ' ')
        .trim();
    }

    async function _fetchItunesArtwork(term, entity) {
      if (!term) return '';
      try {
        const resp = await fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(term)}&entity=${encodeURIComponent(entity)}&country=BR&limit=3`);
        if (!resp.ok) return '';
        const data = await resp.json();
        const results = data && Array.isArray(data.results) ? data.results : [];
        for (const item of results) {
          const u = item && (item.artworkUrl100 || item.artworkUrl60);
          if (u) {
            const hi = u.replace('100x100bb', '250x250bb').replace('60x60bb', '250x250bb');
            if (_isValidArtUrl(hi)) return hi;
          }
        }
      } catch (e) {}
      return '';
    }

    async function _fetchDeezerTrackArtwork(artistName, songTitle) {
      if (!artistName && !songTitle) return '';
      const q = artistName && songTitle ? `${artistName} ${songTitle}` : (songTitle || artistName);
      try {
        const resp = await fetch(`https://api.deezer.com/search/track?q=${encodeURIComponent(q)}&limit=4`);
        if (resp.ok) {
          const data = await resp.json();
          const list = data && Array.isArray(data.data) ? data.data : [];
          for (const item of list) {
            const albumArt = item && item.album && (item.album.cover_medium || item.album.cover_big || item.album.cover);
            if (_isValidArtUrl(albumArt)) return albumArt;
          }
          for (const item of list) {
            const artistArt = item && item.artist && (item.artist.picture_medium || item.artist.picture_big || item.artist.picture);
            if (_isValidArtUrl(artistArt)) return artistArt;
          }
        }
      } catch (e) {}
      return '';
    }

    const _artistCoverInFlight = new Map();

    async function _fetchOfficialArtistCoverUrl(rawArtist) {
      const cands = _normalizeArtistCandidates(rawArtist);
      if (!cands.length) return '';
      const primaryKey = _normArtStr(cands[0]);
      const cached = _lookupCachedArtistCoverUrl(rawArtist);
      if (cached) return cached;
      if (_artistCoverMemCache.has(primaryKey)) {
        return _artistCoverMemCache.get(primaryKey) || '';
      }
      if (_artistCoverInFlight.has(primaryKey)) {
        return _artistCoverInFlight.get(primaryKey);
      }

      const promise = (async () => {
        let artistUrl = '';
        // 1) Foto oficial do artista na Deezer (tenta nome completo e artista principal)
        for (const cand of cands) {
          try {
            const resp = await fetch(`https://api.deezer.com/search/artist?q=${encodeURIComponent(cand)}&limit=5`);
            if (resp.ok) {
              const data = await resp.json();
              const list = data && Array.isArray(data.data) ? data.data : [];
              const normCand = _normArtStr(cand);
              const exact = list.find(a => a && _normArtStr(a.name) === normCand);
              const ordered = exact ? [exact, ...list.filter(a => a !== exact)] : list;
              for (const item of ordered) {
                const pic = item && (item.picture_medium || item.picture_big || item.picture_xl || item.picture);
                if (_isValidArtUrl(pic)) {
                  artistUrl = pic;
                  break;
                }
              }
            }
          } catch (e) {}
          if (artistUrl) break;
        }

        // 2) Foto oficial do artista ou capa de álbum principal via busca de faixas na Deezer
        if (!artistUrl) {
          for (const cand of cands) {
            try {
              const resp = await fetch(`https://api.deezer.com/search/track?q=${encodeURIComponent('artist:"' + cand + '"')}&limit=4`);
              if (resp.ok) {
                const data = await resp.json();
                const list = data && Array.isArray(data.data) ? data.data : [];
                for (const item of list) {
                  const pic = item && item.artist && (item.artist.picture_medium || item.artist.picture_big || item.artist.picture);
                  if (_isValidArtUrl(pic)) { artistUrl = pic; break; }
                }
                if (!artistUrl) {
                  for (const item of list) {
                    const cov = item && item.album && (item.album.cover_medium || item.album.cover_big || item.album.cover);
                    if (_isValidArtUrl(cov)) { artistUrl = cov; break; }
                  }
                }
              }
            } catch (e) {}
            if (artistUrl) break;
          }
        }

        // 3) Fallback iTunes oficial do artista (álbum / música)
        if (!artistUrl) {
          for (const cand of cands) {
            artistUrl = await _fetchItunesArtwork(cand, 'album');
            if (!artistUrl) artistUrl = await _fetchItunesArtwork(cand, 'song');
            if (artistUrl) break;
          }
        }

        if (_isValidArtUrl(artistUrl)) {
          const map = _loadArtistArtCacheMap();
          const nowTs = Date.now();
          cands.forEach(c => {
            const k = _normArtStr(c);
            _artistCoverMemCache.set(k, artistUrl);
            map[k] = { url: artistUrl, ts: nowTs };
          });
          _saveArtistArtCacheMap(map);
          return artistUrl;
        }
        _artistCoverMemCache.set(primaryKey, '');
        return '';
      })();

      _artistCoverInFlight.set(primaryKey, promise);
      try {
        return await promise;
      } finally {
        _artistCoverInFlight.delete(primaryKey);
      }
    }

    async function _resolveSingleSongCoverUrl(song, skipSetlistApi) {
      if (!song) return '';
      const cleanT = _cleanSongTitleForArt(song.title);
      const strippedT = _stripSongTitleNoise(cleanT);
      const cleanA = String(song.artist || '').trim();
      const artistCands = _normalizeArtistCandidates(cleanA);
      const safeA = artistCands[0] || '';
      const primaryA = artistCands[artistCands.length - 1] || safeA;
      let foundUrl = '';

      if (!skipSetlistApi && !_setlistArtApiUnavailable) {
        try {
          const qs = new URLSearchParams({
            songs: `${cleanT}::${safeA}`,
            artists: safeA,
            name: cleanT
          });
          const resp = await fetch(`/api/setlist-art?${qs.toString()}`);
          if (resp.status === 404 || resp.status === 405) {
            _setlistArtApiUnavailable = true;
          } else if (resp.ok) {
            const data = await resp.json();
            const first = data && Array.isArray(data.images) ? data.images[0] : null;
            if (first && _isValidArtUrl(first.url)) foundUrl = first.url;
          }
        } catch (e) {
          _setlistArtApiUnavailable = true;
        }
      }

      // 1) Capa exata da música no iTunes
      if (!foundUrl && cleanT) {
        foundUrl = await _fetchItunesArtwork(safeA ? `${safeA} ${cleanT}` : cleanT, 'song');
      }

      // 2) Título limpo (sem "(Ao Vivo)", "[Intro]", etc.) no iTunes
      if (!foundUrl && strippedT && strippedT !== cleanT) {
        foundUrl = await _fetchItunesArtwork(safeA ? `${safeA} ${strippedT}` : strippedT, 'song');
      }

      // 3) Capa da música/álbum na Deezer
      if (!foundUrl && (strippedT || cleanT)) {
        foundUrl = await _fetchDeezerTrackArtwork(safeA || primaryA, strippedT || cleanT);
      }

      // 4) Álbum no iTunes combinando artista + título
      if (!foundUrl && (strippedT || cleanT)) {
        foundUrl = await _fetchItunesArtwork(safeA ? `${safeA} ${strippedT || cleanT}` : (strippedT || cleanT), 'album');
      }

      // 5) Se a música não tiver cover próprio, busca o cover oficial do artista (Deezer / iTunes)
      if (!foundUrl && safeA) {
        foundUrl = await _fetchOfficialArtistCoverUrl(cleanA);
      }

      // 6) Último recurso se não houver artista válido: busca apenas pelo título
      if (!foundUrl && !safeA && (strippedT || cleanT)) {
        foundUrl = await _fetchDeezerTrackArtwork('', strippedT || cleanT);
        if (!foundUrl) foundUrl = await _fetchItunesArtwork(strippedT || cleanT, 'album');
      }

      return _isValidArtUrl(foundUrl) ? foundUrl : '';
    }

    async function fetchSingleSongCoverArt(song) {
      if (!song) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      const key = _getSongArtKey(song);
      if (!key || _hasCachedExactSongCover(song)) return;
      _recentSongArtTried.add(key);
      const url = await _resolveSingleSongCoverUrl(song);
      if (!url) return;
      const cacheMap = _loadSongArtCacheMap();
      cacheMap[key] = { url, ts: Date.now() };
      _saveSongArtCacheMap(cacheMap);
      if ($('home-view') && !$('home-view').classList.contains('view-hidden')) {
        renderHome({ skipEntryAnim: true });
      }
    }

    async function hydrateRecentArtInBackground() {
      const hp = state.homePrefs || (typeof loadHomePrefs === 'function' ? loadHomePrefs() : {});
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      if (_recentSongArtInFlight) {
        _recentSongArtPending = true;
        return;
      }

      const BATCH_MAX = 12;
      const missingSongs = [];
      const seenKeys = new Set();

      const enqueueIfMissing = (song) => {
        if (!song || missingSongs.length >= BATCH_MAX) return;
        const key = _getSongArtKey(song);
        if (!key || seenKeys.has(key) || _recentSongArtTried.has(key)) return;
        if (_hasCachedExactSongCover(song)) return;
        seenKeys.add(key);
        missingSongs.push({ song, key });
      };

      // 1) Prioridade máxima: "No repertório sem setlist" (visíveis no card, em ordem alfabética + mais recentes)
      if (Array.isArray(state.songs)) {
        const assignedIds = new Set();
        (state.playlists || []).forEach(pl => (pl.songIds || []).forEach(id => assignedIds.add(id)));
        const looseList = state.songs
          .filter(s => s && !assignedIds.has(s.id))
          .sort((a, b) => (a.title || '').localeCompare(b.title || '', 'pt-BR'));
        const looseVisCount = state.looseSongsExpanded
          ? looseList.length
          : Math.max(1, Math.min(20, Math.round(Number(hp.looseSongsLimit) || 3)));
        for (const s of looseList.slice(0, Math.max(looseVisCount, 6))) {
          enqueueIfMissing(s);
          if (missingSongs.length >= BATCH_MAX) break;
        }
      }

      // 2) Capas de Últimas tocadas (quando em Grade ou Lista)
      if (missingSongs.length < BATCH_MAX && (hp.recentLayout === 'grid' || hp.recentLayout === 'list')) {
        const rawList = Array.isArray(state.recentSongIds) ? state.recentSongIds : [];
        const normFn = typeof normalizeRecentEntry === 'function' ? normalizeRecentEntry : (x => typeof x === 'string' ? { type: 'song', id: x } : x);
        for (const raw of rawList.slice(0, 10)) {
          const entry = normFn(raw);
          if (!entry) continue;
          if (entry.type === 'song') {
            const s = state.songs.find(x => x.id === entry.id);
            enqueueIfMissing(s);
          } else if (entry.type === 'queue' && Array.isArray(entry.songIds)) {
            for (const sid of entry.songIds.slice(0, 3)) {
              const s = state.songs.find(x => x.id === sid);
              enqueueIfMissing(s);
            }
          }
          if (missingSongs.length >= BATCH_MAX) break;
        }
      }

      // 3) Restante das músicas sem setlist + Pílula personalizada + Favoritas + Categorias
      if (missingSongs.length < BATCH_MAX && String(state.activeTab || '').startsWith('custom:') && Array.isArray(state.customTabs)) {
        const curC = state.customTabs.find(t => t && ('custom:' + t.id) === state.activeTab);
        if (curC && Array.isArray(curC.songIds)) {
          for (const sid of curC.songIds.slice(0, 12)) {
            const s = state.songs.find(x => x.id === sid);
            enqueueIfMissing(s);
            if (missingSongs.length >= BATCH_MAX) break;
          }
        }
      }
      if (missingSongs.length < BATCH_MAX && state.activeTab === 'Favoritas' && state.favorites && Array.isArray(state.favorites.songIds)) {
        for (const sid of state.favorites.songIds.slice(0, 12)) {
          const s = state.songs.find(x => x.id === sid);
          enqueueIfMissing(s);
          if (missingSongs.length >= BATCH_MAX) break;
        }
      }
      // 4) Todas as músicas dentro de setlists e todo o restante do repertório
      if (missingSongs.length < BATCH_MAX && Array.isArray(state.playlists)) {
        for (const pl of state.playlists) {
          if (!pl || !Array.isArray(pl.songIds)) continue;
          for (const sid of pl.songIds) {
            const s = state.songs.find(x => x.id === sid);
            enqueueIfMissing(s);
            if (missingSongs.length >= BATCH_MAX) break;
          }
          if (missingSongs.length >= BATCH_MAX) break;
        }
      }
      if (missingSongs.length < BATCH_MAX && Array.isArray(state.songs)) {
        for (const s of state.songs) {
          enqueueIfMissing(s);
          if (missingSongs.length >= BATCH_MAX) break;
        }
      }

      if (!missingSongs.length) return;
      _recentSongArtInFlight = true;
      _recentSongArtPending = false;
      missingSongs.forEach(m => _recentSongArtTried.add(m.key));

      let hasMoreMissing = false;
      try {
        const cacheMap = _loadSongArtCacheMap();
        let addedAny = false;
        await Promise.all(missingSongs.map(async ({ song, key }) => {
          const foundUrl = await _resolveSingleSongCoverUrl(song);
          if (foundUrl) {
            cacheMap[key] = { url: foundUrl, ts: Date.now() };
            addedAny = true;
          }
        }));

        if (addedAny) {
          _saveSongArtCacheMap(cacheMap);
          if ($('home-view') && !$('home-view').classList.contains('view-hidden')) {
            renderHome({ skipEntryAnim: true });
          }
        }

        if (Array.isArray(state.songs)) {
          for (const s of state.songs) {
            if (!s) continue;
            const k = _getSongArtKey(s);
            if (k && !_recentSongArtTried.has(k) && !_hasCachedExactSongCover(s)) {
              hasMoreMissing = true;
              break;
            }
          }
        }
      } finally {
        _recentSongArtInFlight = false;
        if (_recentSongArtNextBatchTimer) {
          clearTimeout(_recentSongArtNextBatchTimer);
          _recentSongArtNextBatchTimer = null;
        }
        if (_recentSongArtPending) {
          _recentSongArtPending = false;
          _recentSongArtNextBatchTimer = setTimeout(() => {
            _recentSongArtNextBatchTimer = null;
            hydrateRecentArtInBackground();
          }, 150);
        } else if (hasMoreMissing && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
          _recentSongArtNextBatchTimer = setTimeout(() => {
            _recentSongArtNextBatchTimer = null;
            hydrateRecentArtInBackground();
          }, 900);
        }
      }
    }


    // ROLAGEM INTELIGENTE AO EXPANDIR "VER MAIS" NA TELA INICIAL
    // Sobe o bloco para não ficar atrás da dock, limitando o início um pouco acima do meio da tela.
    let _expandScrollRafId = null;
    let _expandScrollCleanupTimer = null;
    let _expandScrollCancelFn = null;

    function scrollExpandedSectionIntoView(sectionEl, extraEl) {
      if (!sectionEl || typeof window === 'undefined') return;
      if (_expandScrollRafId) { cancelAnimationFrame(_expandScrollRafId); _expandScrollRafId = null; }
      clearTimeout(_expandScrollCleanupTimer);
      if (typeof _expandScrollCancelFn === 'function') {
        _expandScrollCancelFn();
        _expandScrollCancelFn = null;
      }

      const homeMain = $('home-content');
      const slideHost = sectionEl.closest ? sectionEl.closest('.home-pager-slide') : null;
      const getScrollHost = () => {
        if (slideHost && slideHost.scrollHeight > slideHost.clientHeight + 4) {
          const ov = window.getComputedStyle(slideHost).overflowY;
          if (ov === 'auto' || ov === 'scroll') return slideHost;
        }
        if (homeMain && homeMain.scrollHeight > homeMain.clientHeight + 8) {
          const ov = window.getComputedStyle(homeMain).overflowY;
          if (ov === 'auto' || ov === 'scroll') return homeMain;
        }
        return window;
      };

      const startSingleSmoothScroll = () => {
        if (!sectionEl || !document.body.contains(sectionEl)) return;
        const host = getScrollHost();
        if (host !== window && host) {
          const hostRect = host.getBoundingClientRect();
          const secRect = sectionEl.getBoundingClientRect();
          const targetY = Math.max(0, Math.round(host.scrollTop + (secRect.top - hostRect.top) - 10));
          if (Math.abs(targetY - host.scrollTop) < 4) return;
          try {
            host.scrollTo({ top: targetY, behavior: 'smooth' });
          } catch (err) {
            host.scrollTop = targetY;
          }
          return;
        }

        const headerEl = document.querySelector('#home-view .home-header');
        const headerBottom = headerEl ? Math.round(headerEl.getBoundingClientRect().bottom) : 0;
        const targetTopY = headerBottom + 16;
        const secRect = sectionEl.getBoundingClientRect();
        const startY = window.scrollY || window.pageYOffset || 0;
        const finalTargetY = Math.max(0, Math.round(startY + (secRect.top - targetTopY)));
        if (Math.abs(finalTargetY - startY) < 4) return;

        try {
          window.scrollTo({ top: finalTargetY, behavior: 'smooth' });
        } catch (err) {
          window.scrollTo(0, finalTargetY);
        }
      };

      _expandScrollRafId = requestAnimationFrame(() => {
        _expandScrollRafId = requestAnimationFrame(startSingleSmoothScroll);
      });
    }

    // SEGURAR E ARRASTAR PARA REORDENAR PÍLULAS DA TELA INICIAL (#style-tabs)
    // - Ao segurar uma pílula, todas as pílulas movíveis aparecem selecionadas para mover.
    // - "Todas" é fixa no primeiro lugar (nunca pode ser movida nem substituída).
    // - Clone flutuante em document.body (evita bug de position:fixed dentro do header com backdrop-filter).
    let _tabsReorderLastTouchEnd = 0;

    function exitHomeTabsReorderMode() {
      if (!state.tabsReorderMode) return;
      state.tabsReorderMode = false;
      const tabsEl = $('style-tabs');
      if (tabsEl) {
        tabsEl.classList.remove('is-reordering-tabs');
        tabsEl.dataset.lastHtml = '';
      }
      if (typeof renderHome === 'function') renderHome({ skipEntryAnim: true });
    }

    function bindHomeTabsDrag(tabsEl) {
      if (!tabsEl) return;
      const HOLD_MS = 280;
      const MOVE_CANCEL_PX = 10;

      if (!window._cmTabsReorderOutsideBound) {
        window._cmTabsReorderOutsideBound = true;
        document.addEventListener('click', (ev) => {
          if (!state.tabsReorderMode) return;
          if ((Date.now() - _tabsReorderLastTouchEnd) < 380) return;
          if (ev.target && ev.target.closest && ev.target.closest('#style-tabs')) return;
          exitHomeTabsReorderMode();
        });
      }

      const syncRowsBalanceLive = () => {
        const primaryRow = tabsEl.querySelector('#home-tabs-primary-row');
        if (!primaryRow) return;
        const todasPill = primaryRow.querySelector('.tab-pill[data-tab="Todas"]');
        if (todasPill && primaryRow.firstElementChild !== todasPill) {
          primaryRow.insertBefore(todasPill, primaryRow.firstElementChild);
        }
      };

      const startDrag = (pill, startX, startY, isTouch) => {
        if (!pill || pill.dataset.tab === 'Todas' || pill.dataset.tabLocked === '1') return;

        // Ativa o modo de reorganização: expande em grade completa para mostrar todas as pílulas
        if (!state.tabsReorderMode) {
          state.tabsReorderMode = true;
          tabsEl.classList.add('is-reordering-tabs');
          const trailing = tabsEl.querySelector('.tabs-rail-trailing');
          if (trailing) {
            trailing.innerHTML = '<span class="tabs-reorder-hint">Arraste para reordenar • "Todas" é fixa</span><button type="button" class="tab-reorder-done-btn" id="btn-home-tabs-done" title="Concluir reorganização"><svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg><span>Concluir</span></button>';
            const doneBtn = trailing.querySelector('#btn-home-tabs-done');
            if (doneBtn) {
              doneBtn.addEventListener('click', (ev) => {
                ev.stopPropagation();
                exitHomeTabsReorderMode();
              });
            }
          }
          tabsEl.dataset.lastHtml = '';
        }

        let active = true;
        const rect = pill.getBoundingClientRect();

        // Cria um clone flutuante direto no <body> centralizado no toque para acompanhar suavemente
        const ghost = document.createElement('div');
        ghost.className = 'tab-pill-drag-ghost';
        ghost.textContent = pill.textContent || '';
        ghost.style.left = Math.round(startX - rect.width / 2) + 'px';
        ghost.style.top = Math.round(startY - rect.height / 2) + 'px';
        ghost.style.width = Math.ceil(rect.width) + 'px';
        ghost.style.height = Math.ceil(rect.height) + 'px';
        document.body.appendChild(ghost);

        pill.classList.remove('is-holding');
        pill.classList.add('is-drag-source');
        document.body.classList.add('is-dragging-home-tab');

        if (typeof cmHaptic === 'function') cmHaptic(16);
        else if (navigator.vibrate) { try { navigator.vibrate(16); } catch (e) {} }

        const primaryRow = tabsEl.querySelector('#home-tabs-primary-row');
        let lastSwapEl = null;
        let lastSwapX = 0;
        let lastSwapY = 0;
        let dragRafId = null;
        let pendingPtX = startX;
        let pendingPtY = startY;

        // Posição de layout pura (imune a transform/FLIP em andamento)
        const getLayoutRect = (el, rowRect) => {
          const left = rowRect.left + el.offsetLeft;
          const top = rowRect.top + el.offsetTop;
          return {
            left,
            top,
            right: left + el.offsetWidth,
            bottom: top + el.offsetHeight,
            width: el.offsetWidth,
            height: el.offsetHeight
          };
        };

        const animateFlipMove = (doMove) => {
          if (!primaryRow) return;
          const siblings = Array.from(primaryRow.querySelectorAll('.tab-pill[data-tab]')).filter(el => el !== pill);
          const firstVisual = new Map();
          siblings.forEach(el => firstVisual.set(el, el.getBoundingClientRect()));

          doMove();
          syncRowsBalanceLive();

          const rowRectAfter = primaryRow.getBoundingClientRect();
          siblings.forEach(el => {
            const first = firstVisual.get(el);
            if (!first) return;
            const targetLayout = getLayoutRect(el, rowRectAfter);
            const dx = first.left - targetLayout.left;
            const dy = first.top - targetLayout.top;
            if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
            clearTimeout(el._flipTimer);
            el.style.transition = 'none';
            el.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
            void el.offsetWidth;
            el.style.transition = 'transform 180ms cubic-bezier(0.2, 0.9, 0.2, 1)';
            el.style.transform = 'translate3d(0, 0, 0)';
            el._flipTimer = setTimeout(() => {
              el.style.transition = '';
              el.style.transform = '';
            }, 190);
          });
        };

        const moveSlotToPointer = (clientX, clientY) => {
          if (!primaryRow) return;
          const allPills = Array.from(primaryRow.querySelectorAll('.tab-pill[data-tab]'));
          const pillIdx = allPills.indexOf(pill);
          if (pillIdx < 0) return;

          const rowRect = primaryRow.getBoundingClientRect();

          // Libera trava do último alvo assim que o dedo sair da área dele ou deslocar >= 20px
          if (lastSwapEl) {
            const lr = getLayoutRect(lastSwapEl, rowRect);
            const outsideLast = clientX < lr.left || clientX > lr.right || clientY < lr.top || clientY > lr.bottom;
            const movedFar = Math.hypot(clientX - lastSwapX, clientY - lastSwapY) >= 20;
            if (outsideLast || movedFar) {
              lastSwapEl = null;
            }
          }

          // Hit-test preciso usando apenas layout estático (zero leitura de transform animado)
          let hit = null;
          for (let i = 0; i < allPills.length; i++) {
            const el = allPills[i];
            if (el === pill) continue;
            const r = getLayoutRect(el, rowRect);
            const padX = Math.min(5, r.width * 0.15);
            if (clientX >= r.left + padX && clientX <= r.right - padX && clientY >= r.top && clientY <= r.bottom) {
              hit = { el, idx: i, rect: r, locked: el.dataset.tab === 'Todas' };
              break;
            }
          }

          // Se o dedo passou do final da última linha, move para a última posição
          if (!hit && allPills.length > 1) {
            const lastEl = allPills[allPills.length - 1];
            if (lastEl !== pill) {
              const lastR = getLayoutRect(lastEl, rowRect);
              if (clientY >= lastR.top - 6 && clientY <= lastR.bottom + 24 && clientX > lastR.right + 4) {
                animateFlipMove(() => primaryRow.appendChild(pill));
                lastSwapEl = lastEl;
                lastSwapX = clientX;
                lastSwapY = clientY;
                if (typeof cmHaptic === 'function') cmHaptic(5);
              }
            }
            return;
          }

          if (!hit || hit.el === lastSwapEl) return;

          if (hit.locked) {
            if (pillIdx !== 1) {
              const afterTodas = hit.el.nextSibling;
              if (afterTodas !== pill) {
                animateFlipMove(() => {
                  if (afterTodas) primaryRow.insertBefore(pill, afterTodas);
                  else primaryRow.appendChild(pill);
                });
                lastSwapEl = hit.el;
                lastSwapX = clientX;
                lastSwapY = clientY;
                if (typeof cmHaptic === 'function') cmHaptic(5);
              }
            }
            return;
          }

          // Troca por índice: move pílulas grandes para o lugar de pequenas sem oscilar
          if (pillIdx < hit.idx) {
            const nextSib = hit.el.nextSibling;
            if (nextSib !== pill) {
              animateFlipMove(() => {
                if (nextSib) primaryRow.insertBefore(pill, nextSib);
                else primaryRow.appendChild(pill);
              });
              lastSwapEl = hit.el;
              lastSwapX = clientX;
              lastSwapY = clientY;
              if (typeof cmHaptic === 'function') cmHaptic(5);
            }
          } else if (pillIdx > hit.idx) {
            if (hit.el.previousSibling !== pill) {
              animateFlipMove(() => {
                primaryRow.insertBefore(pill, hit.el);
              });
              lastSwapEl = hit.el;
              lastSwapX = clientX;
              lastSwapY = clientY;
              if (typeof cmHaptic === 'function') cmHaptic(5);
            }
          }
        };

        const flushDragFrame = () => {
          dragRafId = null;
          if (!active) return;
          ghost.style.transform = `translate3d(${(pendingPtX - startX).toFixed(1)}px, ${(pendingPtY - startY).toFixed(1)}px, 0) scale(1.04)`;
          moveSlotToPointer(pendingPtX, pendingPtY);
        };

        const onMove = (ev) => {
          if (!active) return;
          if (ev.cancelable) ev.preventDefault();
          const pt = (ev.touches && ev.touches[0]) ? ev.touches[0] : ev;
          if (typeof pt.clientX !== 'number' || typeof pt.clientY !== 'number') return;
          pendingPtX = pt.clientX;
          pendingPtY = pt.clientY;
          if (!dragRafId) {
            dragRafId = requestAnimationFrame(flushDragFrame);
          }
        };

        const finish = () => {
          if (!active) return;
          active = false;
          if (dragRafId) {
            cancelAnimationFrame(dragRafId);
            dragRafId = null;
          }
          _tabsReorderLastTouchEnd = Date.now();
          if (isTouch) {
            window.removeEventListener('touchmove', onMove);
            window.removeEventListener('touchend', finish);
            window.removeEventListener('touchcancel', finish);
          } else {
            window.removeEventListener('mousemove', onMove);
            window.removeEventListener('mouseup', finish);
          }

          if (ghost.parentNode) ghost.remove();
          pill.classList.remove('is-drag-source');
          document.body.classList.remove('is-dragging-home-tab');
          syncRowsBalanceLive();

          const domOrder = Array.from(tabsEl.querySelectorAll('.tab-pill[data-tab]'))
            .map(el => el.dataset.tab)
            .filter(Boolean);
          if (domOrder.length) {
            const hpCur = state.homePrefs || (typeof loadHomePrefs === 'function' ? loadHomePrefs() : {});
            state.homePrefs = Object.assign({}, hpCur, {
              tabsOrder: typeof sanitizeHomeTabsOrder === 'function'
                ? sanitizeHomeTabsOrder(domOrder, state.customTabs)
                : domOrder
            });
            if (typeof saveHomePrefs === 'function') saveHomePrefs();
            tabsEl.dataset.lastHtml = '';
            if (typeof renderHome === 'function') renderHome({ skipEntryAnim: true });
          }
        };

        if (isTouch) {
          window.addEventListener('touchmove', onMove, { passive: false });
          window.addEventListener('touchend', finish);
          window.addEventListener('touchcancel', finish);
        } else {
          window.addEventListener('mousemove', onMove, { passive: false });
          window.addEventListener('mouseup', finish);
        }
      };

      tabsEl.querySelectorAll('.tab-pill[data-tab]').forEach(pill => {
        const isLocked = pill.dataset.tab === 'Todas' || pill.dataset.tabLocked === '1';
        let holdTimer = null;
        let sx = 0, sy = 0;

        pill.addEventListener('contextmenu', (e) => {
          e.preventDefault();
        });

        const attachPress = (startX, startY, isTouch) => {
          if (isLocked) {
            // Limite: "Todas" não pode ser movida nem substituída
            const lockTimer = setTimeout(() => {
              if (typeof cmHaptic === 'function') cmHaptic(10);
              showToast('"Todas" é fixa na primeira posição.', 'info');
            }, HOLD_MS + 60);
            const clearLock = () => {
              clearTimeout(lockTimer);
              if (isTouch) {
                window.removeEventListener('touchmove', checkLockMove);
                window.removeEventListener('touchend', clearLock);
                window.removeEventListener('touchcancel', clearLock);
              } else {
                window.removeEventListener('mousemove', checkLockMove);
                window.removeEventListener('mouseup', clearLock);
              }
            };
            const checkLockMove = (ev) => {
              const pt = (ev.touches && ev.touches[0]) ? ev.touches[0] : ev;
              if (Math.hypot(pt.clientX - startX, pt.clientY - startY) > MOVE_CANCEL_PX) clearLock();
            };
            if (isTouch) {
              window.addEventListener('touchmove', checkLockMove, { passive: true });
              window.addEventListener('touchend', clearLock);
              window.addEventListener('touchcancel', clearLock);
            } else {
              window.addEventListener('mousemove', checkLockMove, { passive: true });
              window.addEventListener('mouseup', clearLock);
            }
            return;
          }

          // Se já está no modo de reordenação, arrasta imediatamente ao mover o dedo/mouse!
          if (state.tabsReorderMode) {
            let started = false;
            const onPreMove = (ev) => {
              const pt = (ev.touches && ev.touches[0]) ? ev.touches[0] : ev;
              if (!started && Math.hypot(pt.clientX - startX, pt.clientY - startY) >= 4) {
                started = true;
                cleanupPre();
                pill.dataset.justDragged = String(Date.now());
                startDrag(pill, startX, startY, isTouch);
              }
            };
            const cleanupPre = () => {
              if (isTouch) {
                window.removeEventListener('touchmove', onPreMove);
                window.removeEventListener('touchend', cleanupPre);
                window.removeEventListener('touchcancel', cleanupPre);
              } else {
                window.removeEventListener('mousemove', onPreMove);
                window.removeEventListener('mouseup', cleanupPre);
              }
            };
            if (isTouch) {
              window.addEventListener('touchmove', onPreMove, { passive: false });
              window.addEventListener('touchend', cleanupPre);
              window.addEventListener('touchcancel', cleanupPre);
            } else {
              window.addEventListener('mousemove', onPreMove);
              window.addEventListener('mouseup', cleanupPre);
            }
            return;
          }

          // Modo normal: segurar por 280ms ativa a seleção de todas as pílulas e inicia o arraste
          const clearHold = () => {
            if (holdTimer) { clearTimeout(holdTimer); holdTimer = null; }
            pill.classList.remove('is-holding');
            if (isTouch) {
              window.removeEventListener('touchmove', checkCancel);
              window.removeEventListener('touchend', clearHold);
              window.removeEventListener('touchcancel', clearHold);
            } else {
              window.removeEventListener('mousemove', checkCancel);
              window.removeEventListener('mouseup', clearHold);
            }
            window.removeEventListener('scroll', clearHold, true);
          };

          const checkCancel = (ev) => {
            const pt = (ev.touches && ev.touches[0]) ? ev.touches[0] : ev;
            if (Math.hypot(pt.clientX - sx, pt.clientY - sy) > MOVE_CANCEL_PX) {
              clearHold();
            }
          };

          clearHold();
          sx = startX;
          sy = startY;
          pill.classList.add('is-holding');

          if (isTouch) {
            window.addEventListener('touchmove', checkCancel, { passive: true });
            window.addEventListener('touchend', clearHold);
            window.addEventListener('touchcancel', clearHold);
          } else {
            window.addEventListener('mousemove', checkCancel, { passive: true });
            window.addEventListener('mouseup', clearHold);
          }
          window.addEventListener('scroll', clearHold, true);

          holdTimer = setTimeout(() => {
            pill.dataset.justDragged = String(Date.now());
            clearHold();
            startDrag(pill, sx, sy, isTouch);
          }, HOLD_MS);
        };

        let lastTouchTs = 0;
        pill.addEventListener('touchstart', (e) => {
          if (!e.touches || e.touches.length !== 1) return;
          lastTouchTs = Date.now();
          const t = e.touches[0];
          attachPress(t.clientX, t.clientY, true);
        }, { passive: true });

        pill.addEventListener('mousedown', (e) => {
          if (e.button !== 0) return;
          if ((Date.now() - lastTouchTs) < 500) return;
          attachPress(e.clientX, e.clientY, false);
        });
      });
    }

    // MODAL DE PÍLULA PERSONALIZADA (#custom-tab-modal)
    let _customTabDraft = null;

    function _renderCustomTabPickList() {
      if (!_customTabDraft) return;
      const listEl = $('custom-tab-pick-list');
      const sCountEl = $('ctab-songs-count');
      const pCountEl = $('ctab-pls-count');
      if (sCountEl) sCountEl.textContent = String(_customTabDraft.songIds.size);
      if (pCountEl) pCountEl.textContent = String(_customTabDraft.playlistIds.size);

      document.querySelectorAll('#custom-tab-pick-tabs [data-ctab-src]').forEach(btn => {
        const isAct = btn.dataset.ctabSrc === _customTabDraft.src;
        btn.classList.toggle('active', isAct);
        btn.setAttribute('aria-selected', isAct ? 'true' : 'false');
      });

      if (!listEl) return;
      const q = (_customTabDraft.query || '').toLowerCase().trim();
      const checkSvg = '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>';

      if (_customTabDraft.src === 'playlists') {
        const pls = (state.playlists || []).filter(pl => !q || (pl.name || '').toLowerCase().includes(q));
        if (!pls.length) {
          listEl.innerHTML = `<div class="ctab-empty-pick">${q ? 'Nenhum setlist encontrado.' : 'Nenhum setlist criado ainda.'}</div>`;
          return;
        }
        listEl.innerHTML = pls.map(pl => {
          const sel = _customTabDraft.playlistIds.has(pl.id);
          const cnt = (pl.songIds || []).filter(id => state.songs.some(s => s.id === id)).length;
          return `
            <button type="button" class="ctab-pick-row ${sel ? 'is-selected' : ''}" data-ctab-toggle-pl="${escapeHtml(pl.id)}">
              <div class="ctab-pick-info">
                <div class="ctab-pick-title">${escapeHtml(pl.name)}</div>
                <div class="ctab-pick-sub">${cnt} ${cnt === 1 ? 'música' : 'músicas'}</div>
              </div>
              <span class="ctab-pick-check" aria-hidden="true">${checkSvg}</span>
            </button>`;
        }).join('');
        listEl.querySelectorAll('[data-ctab-toggle-pl]').forEach(btn => {
          btn.addEventListener('click', () => {
            const id = btn.dataset.ctabTogglePl;
            if (!id) return;
            if (_customTabDraft.playlistIds.has(id)) _customTabDraft.playlistIds.delete(id);
            else _customTabDraft.playlistIds.add(id);
            _renderCustomTabPickList();
          });
        });
      } else {
        const songs = (state.songs || [])
          .filter(s => !q || (s.title || '').toLowerCase().includes(q) || (s.artist || '').toLowerCase().includes(q))
          .sort((a, b) => (a.title || '').localeCompare(b.title || '', 'pt-BR'));
        if (!songs.length) {
          listEl.innerHTML = `<div class="ctab-empty-pick">${q ? 'Nenhuma música encontrada.' : 'Nenhuma música no repertório.'}</div>`;
          return;
        }
        listEl.innerHTML = songs.map(s => {
          const sel = _customTabDraft.songIds.has(s.id);
          return `
            <button type="button" class="ctab-pick-row ${sel ? 'is-selected' : ''}" data-ctab-toggle-song="${escapeHtml(s.id)}">
              <div class="ctab-pick-info">
                <div class="ctab-pick-title">${escapeHtml(s.title)}</div>
                <div class="ctab-pick-sub">${escapeHtml(s.artist || 'Artista')}${s.key ? ` · ${escapeHtml(s.key)}` : ''}</div>
              </div>
              <span class="ctab-pick-check" aria-hidden="true">${checkSvg}</span>
            </button>`;
        }).join('');
        listEl.querySelectorAll('[data-ctab-toggle-song]').forEach(btn => {
          btn.addEventListener('click', () => {
            const id = btn.dataset.ctabToggleSong;
            if (!id) return;
            if (_customTabDraft.songIds.has(id)) _customTabDraft.songIds.delete(id);
            else _customTabDraft.songIds.add(id);
            _renderCustomTabPickList();
          });
        });
      }
    }

    async function deleteCustomTabById(tabId) {
      const list = Array.isArray(state.customTabs) ? state.customTabs : [];
      const target = list.find(t => t && t.id === tabId);
      if (!target) return false;
      const ok = await cmConfirm(`Deseja excluir "${target.name}"?`, {
        title: 'Excluir seção',
        confirmLabel: 'Excluir',
        danger: true
      });
      if (!ok) return false;
      state.customTabs = list.filter(t => t && t.id !== tabId);
      if (typeof saveCustomTabs === 'function') saveCustomTabs(false);
      const tabKey = 'custom:' + tabId;
      if (state.homePrefs && Array.isArray(state.homePrefs.tabsOrder)) {
        state.homePrefs.tabsOrder = state.homePrefs.tabsOrder.filter(k => k !== tabKey);
        if (typeof saveHomePrefs === 'function') saveHomePrefs();
      }
      if (state.activeTab === tabKey) activateHomeTab('Todas');
      delete homeTabContexts[tabKey];
      if ($('style-tabs')) $('style-tabs').dataset.lastHtml = '';
      if (typeof renderHome === 'function') renderHome({ skipEntryAnim: true });
      showToast(`"${target.name}" foi excluído.`, 'success');
      return true;
    }

    function closeCustomTabModal(skipHistory) {
      const modal = $('custom-tab-modal');
      _customTabDraft = null;
      const wasOpen = !!(modal && !modal.classList.contains('view-hidden'));
      if (!wasOpen) return;
      if (typeof hideWithAnim === 'function') hideWithAnim(modal, 160);
      else modal.classList.add('view-hidden');
      if (skipHistory !== true && typeof popNav === 'function') popNav('custom-tab-modal');
    }

    function openCustomTabModal(editTabId) {
      const modal = $('custom-tab-modal');
      if (!modal) return;
      const list = Array.isArray(state.customTabs) ? state.customTabs : [];
      const existing = editTabId ? list.find(t => t && t.id === editTabId) : null;

      _customTabDraft = {
        editId: existing ? existing.id : null,
        src: 'songs',
        query: '',
        songIds: new Set(existing && Array.isArray(existing.songIds) ? existing.songIds.filter(id => state.songs.some(s => s.id === id)) : []),
        playlistIds: new Set(existing && Array.isArray(existing.playlistIds) ? existing.playlistIds.filter(id => state.playlists.some(p => p.id === id)) : [])
      };

      if ($('custom-tab-modal-title')) $('custom-tab-modal-title').textContent = existing ? 'Editar seção' : 'Nova seção';
      if ($('custom-tab-name-input')) $('custom-tab-name-input').value = existing ? existing.name : '';
      if ($('custom-tab-filter-input')) $('custom-tab-filter-input').value = '';
      if ($('btn-custom-tab-delete')) $('btn-custom-tab-delete').classList.toggle('view-hidden', !existing);

      if (!window._cmCustomTabModalBound) {
        window._cmCustomTabModalBound = true;
        if ($('btn-close-custom-tab-modal')) {
          $('btn-close-custom-tab-modal').addEventListener('click', () => closeCustomTabModal());
        }
        if ($('btn-custom-tab-cancel')) {
          $('btn-custom-tab-cancel').addEventListener('click', () => closeCustomTabModal());
        }
        modal.addEventListener('click', (e) => {
          if (e.target === modal) closeCustomTabModal();
        });
        document.querySelectorAll('#custom-tab-pick-tabs [data-ctab-src]').forEach(btn => {
          btn.addEventListener('click', () => {
            if (!_customTabDraft) return;
            _customTabDraft.src = btn.dataset.ctabSrc === 'playlists' ? 'playlists' : 'songs';
            _renderCustomTabPickList();
          });
        });
        if ($('custom-tab-filter-input')) {
          $('custom-tab-filter-input').addEventListener('input', (e) => {
            if (!_customTabDraft) return;
            _customTabDraft.query = e.target.value || '';
            _renderCustomTabPickList();
          });
        }
        if ($('btn-custom-tab-delete')) {
          $('btn-custom-tab-delete').addEventListener('click', async () => {
            if (!_customTabDraft || !_customTabDraft.editId) return;
            const idToDel = _customTabDraft.editId;
            const deleted = await deleteCustomTabById(idToDel);
            if (deleted) closeCustomTabModal();
          });
        }
        if ($('btn-custom-tab-save')) {
          $('btn-custom-tab-save').addEventListener('click', () => {
            if (!_customTabDraft) return;
            const inp = $('custom-tab-name-input');
            const name = String((inp && inp.value) || '').trim().slice(0, 32);
            if (!name) {
              showToast('Digite um nome.');
              if (inp) inp.focus();
              return;
            }
            if (!Array.isArray(state.customTabs)) state.customTabs = [];
            const songIds = Array.from(_customTabDraft.songIds);
            const playlistIds = Array.from(_customTabDraft.playlistIds);
            let targetKey = '';
            if (_customTabDraft.editId) {
              const cur = state.customTabs.find(t => t && t.id === _customTabDraft.editId);
              if (cur) {
                cur.name = name;
                cur.songIds = songIds;
                cur.playlistIds = playlistIds;
                targetKey = 'custom:' + cur.id;
              }
            } else {
              const newId = uid('ctab');
              state.customTabs.push({
                id: newId,
                name,
                songIds,
                playlistIds,
                createdAt: Date.now()
              });
              targetKey = 'custom:' + newId;
              appendCustomTabToHomeOrder(targetKey);
            }
            if (typeof saveCustomTabs === 'function') saveCustomTabs(false);
            closeCustomTabModal();
            if (targetKey) {
              activateHomeTab(targetKey);
            }
            if ($('style-tabs')) $('style-tabs').dataset.lastHtml = '';
            if (typeof renderHome === 'function') renderHome({ skipEntryAnim: true });
            showToast(`"${name}" salva!`, 'success');
          });
        }
      }

      _renderCustomTabPickList();
      if (typeof cancelHideAnim === 'function') cancelHideAnim(modal);
      const wasOpen = !modal.classList.contains('view-hidden');
      modal.classList.remove('view-hidden');
      if (!wasOpen && typeof pushNav === 'function') pushNav('custom-tab-modal');
      if (!existing && $('custom-tab-name-input')) {
        setTimeout(() => {
          const inp = $('custom-tab-name-input');
          if (inp) inp.focus();
        }, 60);
      }
    }
