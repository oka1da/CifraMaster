'use strict';

      let currentSettingsSection = 'main';

      let cfgMicTestState = { active: false, stream: null, ctx: null, analyser: null, buf: null, rafId: null };
      function stopCfgMicTest() {
        cfgMicTestState.active = false;
        if (cfgMicTestState.rafId) { cancelAnimationFrame(cfgMicTestState.rafId); cfgMicTestState.rafId = null; }
        if (cfgMicTestState.stream) {
          cfgMicTestState.stream.getTracks().forEach(t => { try { t.stop(); } catch (e) {} });
          cfgMicTestState.stream = null;
        }
        if (cfgMicTestState.ctx) {
          try { cfgMicTestState.ctx.close(); } catch (e) {}
          cfgMicTestState.ctx = null;
        }
        cfgMicTestState.analyser = null;
        cfgMicTestState.buf = null;
        const fill = $('cfg-mic-meter-fill');
        const btn = $('btn-cfg-mic-test');
        const st = $('cfg-mic-test-status');
        if (fill) fill.style.width = '0%';
        if (btn) btn.textContent = 'Testar';
        if (st) st.textContent = 'Verifique o sinal do microfone ao vivo';
      }
      async function startCfgMicTest() {
        if (cfgMicTestState.active) { stopCfgMicTest(); return; }
        const btn = $('btn-cfg-mic-test');
        const st = $('cfg-mic-test-status');
        const fill = $('cfg-mic-meter-fill');
        try {
          if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
            throw new Error('Microfone indisponível');
          }
          const stream = await navigator.mediaDevices.getUserMedia({ audio: getMicAudioConstraints() });
          const Ctx = window.AudioContext || window.webkitAudioContext;
          const ctx = new Ctx();
          if (ctx.state === 'suspended') await ctx.resume();
          const src = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 2048;
          src.connect(analyser);
          cfgMicTestState = { active: true, stream, ctx, analyser, buf: new Float32Array(analyser.fftSize), rafId: null };
          if (btn) btn.textContent = 'Parar';
          if (st) st.textContent = 'Captando áudio ao vivo...';
          const tick = () => {
            if (!cfgMicTestState.active || !cfgMicTestState.analyser) return;
            cfgMicTestState.analyser.getFloatTimeDomainData(cfgMicTestState.buf);
            let sum = 0;
            for (let i = 0; i < cfgMicTestState.buf.length; i++) sum += cfgMicTestState.buf[i] * cfgMicTestState.buf[i];
            const rms = Math.sqrt(sum / cfgMicTestState.buf.length);
            const sens = (state.micPrefs && Number(state.micPrefs.sensitivity)) || 6;
            const gain = 0.5 + (sens / 10) * 1.5;
            const pct = Math.min(100, Math.round(rms * gain * 520));
            if (fill) fill.style.width = pct + '%';
            cfgMicTestState.rafId = requestAnimationFrame(tick);
          };
          cfgMicTestState.rafId = requestAnimationFrame(tick);
        } catch (err) {
          stopCfgMicTest();
          if (st) st.textContent = 'Permissão de microfone negada ou indisponível';
          showToast('Não foi possível acessar o microfone.', 'error');
        }
      }

      const PLAYER_BG_SWATCHES = [
        { hex: '', label: 'Padrão do tema' },
        { hex: '#000000', label: 'Preto puro (OLED)' },
        { hex: '#18181b', label: 'Grafite' },
        { hex: '#0f172a', label: 'Azul noturno' },
        { hex: '#1f1a16', label: 'Sépia escuro' },
        { hex: '#f7f5f0', label: 'Papel claro' }
      ];

      function updateAppearancePreviewOnly(sizeVal, weightVal) {
        const curSize = Number.isFinite(sizeVal) ? sizeVal : (state.fontSize || DEFAULT_FONT_SIZE);
        const curWeight = Number.isFinite(weightVal) ? weightVal : (state.fontWeight || DEFAULT_FONT_WEIGHT);
        const cfgPrev = $('cfg-cifra-preview');
        if (cfgPrev) {
          cfgPrev.style.fontSize = curSize + 'px';
          cfgPrev.style.fontWeight = String(curWeight);
          const lyr = cfgPrev.querySelector('.cfg-cifra-prev-lyrics');
          if (lyr) lyr.style.fontWeight = String(curWeight);
        }
        const cfgSizeVal = $('cfg-font-size-val');
        const cfgWeightVal = $('cfg-font-weight-val');
        if (cfgSizeVal) cfgSizeVal.textContent = formatPxLabel(curSize);
        if (cfgWeightVal) cfgWeightVal.textContent = String(curWeight);
        const cifraEl = $('cifra-content');
        if (cifraEl) {
          cifraEl.style.fontSize = curSize + 'px';
          cifraEl.style.fontWeight = String(curWeight);
        }
      }

      function syncThemePreview() {
        const frame = $('cfg-theme-preview-frame');
        const previewDoc = frame && frame.contentDocument;
        if (!previewDoc || !previewDoc.getElementById('home-view')) return;
        const root = document.documentElement;
        previewDoc.documentElement.setAttribute('data-theme', root.getAttribute('data-theme') || 'dark');
        previewDoc.documentElement.setAttribute('data-theme-variant', root.getAttribute('data-theme-variant') || '');
        previewDoc.documentElement.style.cssText = root.style.cssText;
      }

      function sizeThemePreview() {
        const frame = $('cfg-theme-preview-frame');
        const container = $('cfg-theme-live-preview');
        if (!frame || !container || !container.clientWidth) return;
        const width = window.innerWidth;
        const height = window.innerHeight;
        const scale = Math.min(container.clientWidth / width, container.clientHeight / height);
        frame.style.width = `${width}px`;
        frame.style.height = `${height}px`;
        frame.style.left = `${(container.clientWidth - width * scale) / 2}px`;
        frame.style.transform = `scale(${scale})`;
      }

      function addThemePreviewSetlist(homeCopy, activeSlide) {
        const content = activeSlide || homeCopy.querySelector('#home-content');
        if (!content) return;
        let block = content.querySelector('[data-home-block="playlists"]');
        if (!block) {
          block = document.createElement('div');
          block.className = 'home-block';
          block.dataset.homeBlock = 'playlists';
          block.innerHTML = '<section class="home-hub-section" aria-label="Setlists"><div class="hub-section-header"><h2>Meus setlists <span class="count-badge">0</span></h2></div></section>';
          content.prepend(block);
        }
        const section = block.querySelector('.home-hub-section');
        if (!section) return;
        const count = section.querySelector('.count-badge');
        if (count) count.textContent = String((parseInt(count.textContent, 10) || 0) + 1);
        const empty = section.querySelector('.hub-pl-empty-first');
        if (empty) empty.remove();
        let cards = section.querySelector('.hub-pl-cards');
        if (!cards) {
          const container = document.createElement('div');
          container.className = 'playlists-hub-card can-cols-2 pl-layout-list';
          container.innerHTML = '<div class="playlists-hub-main"><div class="playlists-hub-right"><div class="hub-pl-cards"></div></div></div>';
          section.appendChild(container);
          cards = container.querySelector('.hub-pl-cards');
        }
        cards.insertAdjacentHTML('afterbegin', `
          <div class="hub-pl-mini-card">
            <div class="hub-pl-title-row">
              <button type="button" class="hub-pl-mini-open"><span class="hub-pl-mini-name">Setlist de exemplo</span></button>
            </div>
            <div class="hub-pl-mini-actions">
              <span class="hub-pl-mini-summary"><span class="hub-pl-meta-inline"><span class="hub-pl-meta-count">8 músicas</span></span></span>
              <div class="hub-pl-art-card is-fallback" aria-hidden="true">
                <span class="hub-pl-art-fallback-ico"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="m20.5 3.5-5.8 5.8M18.6 2.6 21.4 5.4M14.7 9.3a4 4 0 0 0-5.4 1.1c-.7 1-.9 2-1.8 2.9-.9.9-2.2.7-3.2 1.7a3.8 3.8 0 0 0 0 5.4 3.8 3.8 0 0 0 5.4 0c1-1 .8-2.3 1.7-3.2.9-.9 1.9-1.1 2.9-1.8a4 4 0 0 0 1.1-5.4Z"/><circle cx="9.2" cy="14.8" r="1.1"/></svg></span>
              </div>
              <div class="hub-pl-play-btns">
                <button type="button" class="hub-pl-pill-icon hub-pl-rect-play" aria-label="Tocar setlist de exemplo">
                  <svg viewBox="0 0 24 24" fill="currentColor" stroke="none" aria-hidden="true"><path d="M5.5 5.8c0-1.15 1.25-1.86 2.24-1.28l10.2 6.2c.98.59.98 1.97 0 2.56l-10.2 6.2c-.99.58-2.24-.13-2.24-1.28V5.8z"/></svg>
                </button>
              </div>
            </div>
          </div>`);
      }

      function refreshThemePreview() {
        const frame = $('cfg-theme-preview-frame');
        const home = $('home-view');
        if (!frame || !home) return;
        const previewDoc = document.implementation.createHTMLDocument('Prévia da tela inicial');
        Array.from(document.documentElement.attributes).forEach(attr => {
          previewDoc.documentElement.setAttribute(attr.name, attr.value);
        });
        const base = previewDoc.createElement('base');
        base.href = document.baseURI;
        previewDoc.head.appendChild(base);
        const viewport = previewDoc.createElement('meta');
        viewport.name = 'viewport';
        viewport.content = 'width=device-width, initial-scale=1';
        previewDoc.head.appendChild(viewport);
        document.querySelectorAll('link[rel="stylesheet"]').forEach(link => {
          const copy = link.cloneNode();
          copy.href = link.href;
          previewDoc.head.appendChild(copy);
        });
        previewDoc.body.className = document.body.className;
        const homeCopy = home.cloneNode(false);
        const scrollPositions = [];
        homeCopy.classList.remove('view-hidden');
        home.querySelectorAll(':scope > .home-header, :scope > #home-quick-queue-bar, :scope > #home-content, :scope > #home-bottom-blur-scrim, :scope > #home-fixed-pill-toolbar, :scope > #home-dock-wrap').forEach(el => {
          const copy = el.cloneNode(true);
          const originals = [el, ...el.querySelectorAll('*')];
          const copies = [copy, ...copy.querySelectorAll('*')];
          originals.forEach((original, index) => {
            if ((!original.scrollTop && !original.scrollLeft) || original.closest('#home-content')) return;
            copies[index].setAttribute('data-preview-scroll', String(scrollPositions.length));
            scrollPositions.push({ top: original.scrollTop, left: original.scrollLeft });
          });
          homeCopy.appendChild(copy);
        });
        const wrapper = homeCopy.querySelector('#home-content .swiper-wrapper');
        const currentSlide = wrapper && wrapper.querySelector(':scope > .swiper-slide-active');
        const homeSlide = wrapper && wrapper.querySelector(':scope > [data-pager-tab="Todas"]');
        const previewSlide = homeSlide && homeSlide.querySelector('[data-home-block]') ? homeSlide : currentSlide;
        if (previewSlide) {
          Array.from(wrapper.children).forEach(slide => {
            if (slide !== previewSlide) slide.remove();
          });
          if (previewSlide !== homeSlide) previewSlide.replaceChildren();
          previewSlide.classList.remove('swiper-slide-prev', 'swiper-slide-next');
          previewSlide.classList.add('swiper-slide-active');
          previewSlide.removeAttribute('aria-hidden');
          wrapper.style.transform = 'none';
          wrapper.style.transition = 'none';
          previewSlide.style.width = '100%';
        }
        if (currentSlide && currentSlide !== homeSlide) {
          homeCopy.classList.remove('is-pill-tab-active', 'is-pill-searching', 'has-docked-pill-actions');
          const header = homeCopy.querySelector('#home-yt-header');
          if (header) header.style.setProperty('--pill-hdr-p', '0');
          homeCopy.querySelectorAll('#style-tabs [data-tab]').forEach(pill => {
            pill.classList.remove('active', 'is-indicator-covered');
            pill.setAttribute('aria-selected', 'false');
          });
          const indicator = homeCopy.querySelector('#home-tabs-sliding-indicator');
          if (indicator) indicator.style.opacity = '0';
          const toolbar = homeCopy.querySelector('#home-fixed-pill-toolbar');
          if (toolbar) toolbar.classList.add('view-hidden');
          const homeButton = homeCopy.querySelector('#btn-home-dock-home');
          if (homeButton) homeButton.classList.add('active');
        }
        addThemePreviewSetlist(homeCopy, previewSlide);
        previewDoc.body.appendChild(homeCopy);
        frame.onload = () => {
          syncThemePreview();
          sizeThemePreview();
          const doc = frame.contentDocument;
          if (!doc) return;
          doc.querySelectorAll('[data-preview-scroll]').forEach(el => {
            const pos = scrollPositions[Number(el.getAttribute('data-preview-scroll'))];
            if (pos) {
              el.scrollTop = pos.top;
              el.scrollLeft = pos.left;
            }
            el.removeAttribute('data-preview-scroll');
          });
        };
        frame.srcdoc = '<!doctype html>' + previewDoc.documentElement.outerHTML;
        sizeThemePreview();
      }

      window.addEventListener('resize', sizeThemePreview);

      function setSettingsSection(section, animDir) {
        const prevSection = currentSettingsSection;
        currentSettingsSection = section || 'main';
        if (currentSettingsSection !== 'mic') stopCfgMicTest();
        const viewMap = {
          main: $('cfg-view-main'),
          home: $('cfg-view-home'),
          theme: $('cfg-view-theme'),
          appearance: $('cfg-view-appearance'),
          player: $('cfg-view-player'),
          autoscroll: $('cfg-view-autoscroll'),
          mic: $('cfg-view-mic'),
          sync: $('cfg-view-sync')
        };
        const backBtn = $('btn-cfg-back');
        const titleEl = $('settings-modal-title');
        const isMain = currentSettingsSection === 'main';
        Object.entries(viewMap).forEach(([key, el]) => {
          if (!el) return;
          el.classList.remove('cfg-anim-forward', 'cfg-anim-back');
          el.classList.toggle('view-hidden', key !== currentSettingsSection);
        });
        const activeEl = viewMap[currentSettingsSection];
        if (activeEl && prevSection !== currentSettingsSection) {
          const dir = animDir || (isMain ? 'back' : 'forward');
          if (dir === 'forward' || dir === 'back') {
            void activeEl.offsetWidth;
            activeEl.classList.add(dir === 'back' ? 'cfg-anim-back' : 'cfg-anim-forward');
          }
        }
        if (backBtn) backBtn.classList.remove('view-hidden');
        const modalEl = $('settings-modal');
        if (modalEl) modalEl.classList.toggle('is-theme-view', currentSettingsSection === 'theme');
        const scrollerEl = modalEl && modalEl.querySelector('.drawer-content');
        if (scrollerEl) scrollerEl.scrollTop = 0;
        const themeScrollEl = $('cfg-theme-scroll-body');
        if (themeScrollEl) themeScrollEl.scrollTop = 0;
        if (currentSettingsSection === 'theme' && typeof window.syncThemeStudioUI === 'function') {
          refreshThemePreview();
          window.syncThemeStudioUI();
        }
        if (titleEl) {
          titleEl.textContent =
            currentSettingsSection === 'home'
              ? 'Tela inicial'
              : currentSettingsSection === 'theme'
                ? 'Tema'
              : currentSettingsSection === 'appearance'
                ? 'Aparência da cifra'
                : currentSettingsSection === 'player'
                  ? 'Reprodutor de cifras'
                  : currentSettingsSection === 'autoscroll'
                    ? 'Rolagem automática'
                    : currentSettingsSection === 'mic'
                      ? 'Microfone'
                      : currentSettingsSection === 'sync'
                        ? 'Contas e sincronização'
                        : 'Configurações';
        }
      }

      function syncSettingsModalUI() {
        const chk = $('cfg-auto-scroll-open');
        const delayRow = $('cfg-auto-scroll-delay-row');
        const delayVal = $('cfg-delay-val');
        const btnDec = $('btn-cfg-delay-dec');
        const btnInc = $('btn-cfg-delay-inc');
        const catSub = $('cfg-cat-autoscroll-sub');
        const enabled = !!state.autoScrollOnOpen;
        const sec = Number.isFinite(Number(state.autoScrollDelaySec))
          ? Math.max(0, Math.min(30, Math.round(Number(state.autoScrollDelaySec))))
          : 5;
        if (chk) chk.checked = enabled;
        if (delayRow) delayRow.classList.toggle('is-disabled', !enabled);
        if (delayVal) delayVal.textContent = sec + 's';
        if (btnDec) btnDec.disabled = !enabled || sec <= 0;
        if (btnInc) btnInc.disabled = !enabled || sec >= 30;
        if (catSub) {
          catSub.textContent = enabled
            ? (sec === 0 ? 'Ativada · imediato' : `Ativada · ${sec}s de espera`)
            : 'Desativada';
        }

        // Tela inicial preferences
        const hp = state.homePrefs || {
          showRecent: true,
          recentDefaultCount: 4,
          recentExpandedLimit: 10,
          showStyleTabs: true,
          showStageBtn: true,
          playlistsLimit: 3,
          looseSongsLimit: 3,
          sortMode: 'freq',
        };
        const chkRecent = $('cfg-home-show-recent');
        const showRecentSub = $('cfg-home-show-recent-sub');
        const recentCountRow = $('cfg-home-recent-count-row');
        const btnRecentCount2 = $('btn-cfg-recent-count-2');
        const btnRecentCount4 = $('btn-cfg-recent-count-4');
        const btnRecentCount6 = $('btn-cfg-recent-count-6');
        const recentFilterRow = $('cfg-home-recent-filter-row');
        const recentLimitRow = $('cfg-home-recent-limit-row');
        const recentLimitSub = $('cfg-home-recent-limit-sub');
        const recentLimitVal = $('cfg-recent-limit-val');
        const btnRecentDec = $('btn-cfg-recent-limit-dec');
        const btnRecentInc = $('btn-cfg-recent-limit-inc');
        const chkTabs = $('cfg-home-show-tabs');
        const chkStage = $('cfg-home-show-stage');
        const plLimitVal = $('cfg-pl-limit-val');
        const btnPlDec = $('btn-cfg-pl-limit-dec');
        const btnPlInc = $('btn-cfg-pl-limit-inc');
        const looseLimitVal = $('cfg-loose-limit-val');
        const btnLooseDec = $('btn-cfg-loose-limit-dec');
        const btnLooseInc = $('btn-cfg-loose-limit-inc');
        const btnSortFreq = $('btn-cfg-sort-freq');
        const btnSortAlpha = $('btn-cfg-sort-alpha');
        const showRecent = hp.showRecent !== false;
        const rawDefCnt = Number(hp.recentDefaultCount);
        const recentDefaultCount = rawDefCnt === 2 ? 2 : (rawDefCnt === 6 ? 6 : 4);
        const recentExpandedLimit = Math.max(recentDefaultCount, Math.min(20, Math.round(Number(hp.recentExpandedLimit) || 10)));
        const validRecFilters = ['all', 'songs', 'playlists', 'queues'];
        const recentFilter = validRecFilters.includes(hp.recentFilter)
          ? hp.recentFilter
          : (hp.recentShowCollections === false ? 'songs' : 'all');
        const plLimit = Math.max(1, Math.min(10, Math.round(Number(hp.playlistsLimit) || 4)));
        const looseLimit = Math.max(1, Math.min(20, Math.round(Number(hp.looseSongsLimit) || 3)));
        const sortMode = hp.sortMode === 'alpha' ? 'alpha' : 'freq';

        if (chkRecent) chkRecent.checked = showRecent;
        if (showRecentSub) showRecentSub.textContent = showRecent ? `Exibe ${recentDefaultCount} itens recentes na tela inicial` : 'Bloco oculto na tela inicial';
        if (recentCountRow) recentCountRow.classList.toggle('is-disabled', !showRecent);
        if (btnRecentCount2) {
          btnRecentCount2.classList.toggle('active', recentDefaultCount === 2);
          btnRecentCount2.disabled = !showRecent;
        }
        if (btnRecentCount4) {
          btnRecentCount4.classList.toggle('active', recentDefaultCount === 4);
          btnRecentCount4.disabled = !showRecent;
        }
        if (btnRecentCount6) {
          btnRecentCount6.classList.toggle('active', recentDefaultCount === 6);
          btnRecentCount6.disabled = !showRecent;
        }
        if (recentFilterRow) recentFilterRow.classList.toggle('is-disabled', !showRecent);
        document.querySelectorAll('#cfg-home-recent-filter-group [data-cfg-recent-filter]').forEach(btn => {
          btn.classList.toggle('active', btn.dataset.cfgRecentFilter === recentFilter);
          btn.disabled = !showRecent;
        });
        if (recentLimitRow) recentLimitRow.classList.toggle('is-disabled', !showRecent);
        if (recentLimitSub) recentLimitSub.textContent = `Total exibido ao clicar em "Ver mais" (${recentDefaultCount} por padrão)`;
        if (recentLimitVal) recentLimitVal.textContent = String(recentExpandedLimit);
        if (btnRecentDec) btnRecentDec.disabled = !showRecent || recentExpandedLimit <= recentDefaultCount;
        if (btnRecentInc) btnRecentInc.disabled = !showRecent || recentExpandedLimit >= 20;
        if (chkTabs) chkTabs.checked = hp.showStyleTabs !== false;
        if (chkStage) chkStage.checked = hp.showStageBtn !== false;
        if (plLimitVal) plLimitVal.textContent = String(plLimit);
        if (btnPlDec) btnPlDec.disabled = plLimit <= 1;
        if (btnPlInc) btnPlInc.disabled = plLimit >= 10;
        if (looseLimitVal) looseLimitVal.textContent = String(looseLimit);
        if (btnLooseDec) btnLooseDec.disabled = looseLimit <= 1;
        if (btnLooseInc) btnLooseInc.disabled = looseLimit >= 20;
        if (btnSortFreq) btnSortFreq.classList.toggle('active', sortMode === 'freq');
        if (btnSortAlpha) btnSortAlpha.classList.toggle('active', sortMode === 'alpha');

        // Tema (modo + variante)
        const curThemeMode = (document.documentElement.getAttribute('data-theme') || 'dark') === 'light' ? 'light' : 'dark';
        const curThemeVariant = document.documentElement.getAttribute('data-theme-variant')
          || (typeof getThemeVariant === 'function' ? getThemeVariant(curThemeMode) : (curThemeMode === 'light' ? 'claro' : 'obsidian'));
        document.querySelectorAll('#cfg-view-theme [data-theme-pick]').forEach(btn => {
          const isMatch = btn.dataset.themeMode === curThemeMode && btn.dataset.themeVariant === curThemeVariant;
          btn.classList.toggle('is-active', isMatch);
          btn.setAttribute('aria-pressed', isMatch ? 'true' : 'false');
        });
        const curAccent = typeof getThemeAccent === 'function' ? getThemeAccent() : 'amber';
        document.querySelectorAll('#cfg-view-theme [data-accent-pick]').forEach(btn => {
          const isAct = btn.dataset.accentPick === curAccent;
          btn.classList.toggle('is-active', isAct);
          btn.setAttribute('aria-pressed', isAct ? 'true' : 'false');
        });

        // Contas e sincronização
        const sp = state.syncPrefs || {
          autoSyncOnEdit: true,
          syncOnOpen: true,
          syncOnResume: true,
          includePrefsInBackup: true,
          showSyncToast: true
        };
        const syncAccName = $('cfg-sync-account-name');
        const syncLastEl = $('cfg-sync-last-sync');
        const syncPill = $('cfg-sync-status-pill');
        const btnSyncNow = $('btn-cfg-sync-now');
        const btnSyncOpenAcc = $('btn-cfg-sync-open-account');
        const hasToken = (typeof hasPersistentGoogleSession === 'function')
          ? hasPersistentGoogleSession()
          : !!(gdriveState.accessToken && Date.now() < gdriveState.expiresAt - 15000);
        const hasAccount = !!(hasToken || gdriveState.userEmail);

        if (syncAccName) {
          syncAccName.textContent = hasAccount
            ? (gdriveState.userName || gdriveState.userEmail || 'Conta Google')
            : 'Nenhuma conta conectada';
        }
        if (syncLastEl) {
          syncLastEl.textContent = `Última sincronização: ${formatLastSyncDateTime(gdriveState.lastSyncAt)}`;
        }
        if (syncPill) {
          syncPill.textContent = hasToken ? 'Ativado' : (hasAccount ? 'Pausada' : 'Desativado');
          syncPill.classList.toggle('is-on', hasToken);
        }
        if (btnSyncNow) btnSyncNow.classList.toggle('view-hidden', !hasAccount);
        if (btnSyncOpenAcc) btnSyncOpenAcc.textContent = hasAccount ? 'Gerenciar' : 'Conectar conta';

        const chkAutoEdit = $('cfg-sync-auto-edit');
        const chkOnOpen = $('cfg-sync-on-open');
        const chkOnResume = $('cfg-sync-on-resume');
        const chkIncludePrefs = $('cfg-sync-include-prefs');
        const chkShowToast = $('cfg-sync-show-toast');
        if (chkAutoEdit) chkAutoEdit.checked = sp.autoSyncOnEdit !== false;
        if (chkOnOpen) chkOnOpen.checked = sp.syncOnOpen !== false;
        if (chkOnResume) chkOnResume.checked = sp.syncOnResume !== false;
        if (chkIncludePrefs) chkIncludePrefs.checked = sp.includePrefsInBackup !== false;
        if (chkShowToast) chkShowToast.checked = sp.showSyncToast !== false;

        // Microfone
        const mp = state.micPrefs || loadMicPrefs();
        const sens = Math.max(1, Math.min(10, Math.round(Number(mp.sensitivity) || 6)));
        const a4 = Math.max(430, Math.min(450, Math.round(Number(mp.a4Freq) || 440)));
        const sensRange = $('cfg-mic-sens');
        const sensVal = $('cfg-mic-sens-val');
        const chkRaw = $('cfg-mic-raw-audio');
        const chkGate = $('cfg-mic-ambient-gate');
        const chkSmooth = $('cfg-mic-smooth-tuner');
        const a4Val = $('cfg-mic-a4-val');
        const btnA4Dec = $('btn-cfg-mic-a4-dec');
        const btnA4Inc = $('btn-cfg-mic-a4-inc');
        if (sensRange) sensRange.value = String(sens);
        if (sensVal) sensVal.textContent = `${sens}/10`;
        if (chkRaw) chkRaw.checked = mp.disableNoiseSuppression !== false;
        if (chkGate) chkGate.checked = mp.ambientGate !== false;
        if (chkSmooth) chkSmooth.checked = mp.smoothTuner !== false;
        if (a4Val) a4Val.textContent = `${a4}Hz`;
        if (btnA4Dec) btnA4Dec.disabled = a4 <= 430;
        if (btnA4Inc) btnA4Inc.disabled = a4 >= 450;

        // Aparência da cifra (tamanho real 1:1)
        const curSize = state.fontSize || DEFAULT_FONT_SIZE;
        const curWeight = state.fontWeight || DEFAULT_FONT_WEIGHT;
        const curFamily = state.fontFamily || 'roboto';
        updateAppearancePreviewOnly(curSize, curWeight);
        const cfgSizeSlider = $('cfg-font-size-slider');
        const cfgWeightSlider = $('cfg-font-weight-slider');
        if (cfgSizeSlider && document.activeElement !== cfgSizeSlider) cfgSizeSlider.value = String(curSize);
        if (cfgWeightSlider && document.activeElement !== cfgWeightSlider) cfgWeightSlider.value = String(curWeight);

        document.querySelectorAll('#cfg-font-grid [data-cifra-font]').forEach(btn => {
          btn.classList.toggle('active', btn.dataset.cifraFont === curFamily);
        });
        ['lyrics', 'chords', 'sections'].forEach(t => {
          const dot = $('cfg-dot-color-' + t);
          if (dot) dot.style.background = getEffectiveColorForTarget(t);
        });
        document.querySelectorAll('[data-cfg-color-target]').forEach(btn => {
          const isAct = btn.dataset.cfgColorTarget === state.activeColorTarget;
          btn.classList.toggle('active', isAct);
          btn.setAttribute('aria-selected', isAct ? 'true' : 'false');
        });
        const cfgSwRow = $('cfg-font-swatches-row');
        if (cfgSwRow) {
          const curHex = getEffectiveColorForTarget(state.activeColorTarget).toLowerCase();
          cfgSwRow.innerHTML = FONT_COLOR_PALETTE.map(hex => `
            <button type="button" class="font-swatch-btn ${curHex === hex.toLowerCase() ? 'active' : ''}" data-cfg-swatch="${hex}" style="background:${hex};" aria-label="Cor ${hex}" title="${hex}"></button>
          `).join('') + `
            <label class="font-swatch-custom" title="Escolher cor personalizada" aria-label="Cor personalizada">
              <input type="color" id="cfg-font-color-custom" value="${curHex.length === 7 ? curHex : '#ffffff'}" />
            </label>
          `;
          cfgSwRow.querySelectorAll('[data-cfg-swatch]').forEach(btn => {
            btn.addEventListener('click', () => {
              setReaderTargetColor(state.activeColorTarget, btn.dataset.cfgSwatch);
              syncSettingsModalUI();
            });
          });
          const customInp = $('cfg-font-color-custom');
          if (customInp) {
            customInp.addEventListener('input', (e) => {
              setReaderTargetColor(state.activeColorTarget, e.target.value);
              ['lyrics', 'chords', 'sections'].forEach(t => {
                const dot = $('cfg-dot-color-' + t);
                if (dot) dot.style.background = getEffectiveColorForTarget(t);
              });
            });
          }
        }

        // Formas de acordes (dentro de Aparência da cifra)
        const showDiag = state.showChordDiagrams !== false;
        const diagPos = state.chordDiagramsPosition === 'fixed' ? 'fixed' : 'scroll';
        const diagLayout = state.chordDiagramsLayout === 'grid' ? 'grid' : 'strip';
        const chkShowDiag = $('cfg-appearance-show-diagrams');
        const diagPosRow = $('cfg-appearance-diagrams-pos-row');
        const diagLayoutRow = $('cfg-appearance-diagrams-layout-row');
        const diagLayoutSub = $('cfg-diagrams-layout-sub');
        if (chkShowDiag) chkShowDiag.checked = showDiag;
        const chkLeft = $('cfg-appearance-left-handed');
        if (chkLeft) chkLeft.checked = !!state.leftHandedChords;
        if (diagPosRow) diagPosRow.classList.toggle('is-disabled', !showDiag);
        if (diagLayoutRow) diagLayoutRow.classList.toggle('is-disabled', !showDiag || diagPos === 'fixed');
        if (diagLayoutSub) {
          diagLayoutSub.textContent = diagPos === 'fixed'
            ? 'No modo fixo no topo, as formas usam faixa compacta para liberar a letra'
            : 'Faixa horizontal rolável ou grade completa acima da cifra';
        }
        document.querySelectorAll('[data-diagrams-pos]').forEach(btn => {
          btn.classList.toggle('active', btn.dataset.diagramsPos === diagPos);
          btn.disabled = !showDiag;
        });
        document.querySelectorAll('[data-diagrams-layout]').forEach(btn => {
          btn.classList.toggle('active', btn.dataset.diagramsLayout === diagLayout);
          btn.disabled = !showDiag || diagPos === 'fixed';
        });

        // Reprodutor de cifras
        const pp = state.playerPrefs || loadPlayerPrefs();
        const curBg = (pp.bgColor || '').toLowerCase();
        const playerSwRow = $('cfg-player-bg-swatches');
        if (playerSwRow) {
          playerSwRow.innerHTML = PLAYER_BG_SWATCHES.map(sw => {
            const isDef = !sw.hex;
            const isAct = curBg === sw.hex.toLowerCase();
            const bgCss = isDef ? 'linear-gradient(135deg, var(--bg) 50%, var(--bg-elev) 50%)' : sw.hex;
            return `<button type="button" class="font-swatch-btn ${isAct ? 'active' : ''}" data-player-bg="${sw.hex}" style="background:${bgCss};" aria-label="${sw.label}" title="${sw.label}"></button>`;
          }).join('') + `
            <label class="font-swatch-custom" title="Cor personalizada do reprodutor" aria-label="Cor personalizada do reprodutor">
              <input type="color" id="cfg-player-bg-custom" value="${curBg.length === 7 ? curBg : '#18181b'}" />
            </label>
          `;
          playerSwRow.querySelectorAll('[data-player-bg]').forEach(btn => {
            btn.addEventListener('click', () => {
              state.playerPrefs = Object.assign({}, state.playerPrefs || loadPlayerPrefs(), { bgColor: btn.dataset.playerBg || '' });
              savePlayerPrefs();
              applyPlayerPrefs();
              syncSettingsModalUI();
            });
          });
          const customBgInp = $('cfg-player-bg-custom');
          if (customBgInp) {
            customBgInp.addEventListener('input', (e) => {
              state.playerPrefs = Object.assign({}, state.playerPrefs || loadPlayerPrefs(), { bgColor: e.target.value });
              savePlayerPrefs();
              applyPlayerPrefs();
            });
          }
        }
        const curBtnSize = pp.btnSize || 'normal';
        document.querySelectorAll('[data-player-size]').forEach(btn => {
          btn.classList.toggle('active', btn.dataset.playerSize === curBtnSize);
        });
        const chkPZoom = $('cfg-player-show-zoom');
        const chkPTop = $('cfg-player-show-topbar');
        const chkPFocus = $('cfg-player-show-focus');
        const chkPProg = $('cfg-player-show-progress');
        const chkPAwake = $('cfg-player-keep-awake');
        const chkPTwoCol = $('cfg-player-two-columns');
        if (chkPZoom) chkPZoom.checked = pp.showZoomBtns !== false;
        if (chkPTop) chkPTop.checked = pp.showTopBar !== false;
        if (chkPFocus) chkPFocus.checked = pp.showFocusBand !== false;
        if (chkPProg) chkPProg.checked = pp.showProgressBar !== false;
        if (chkPAwake) chkPAwake.checked = pp.keepAwakeAlways !== false;
        if (chkPTwoCol) chkPTwoCol.checked = !!pp.twoColumns;
      }

      let _cfgHighlightTimer = null;
      function focusSettingsGroup(groupId) {
        const modal = $('settings-modal');
        const targetEl = groupId ? $(groupId) : null;
        if (!modal || !targetEl) return;
        const scroller = modal.querySelector('.drawer-content');
        if (_cfgHighlightTimer) {
          clearTimeout(_cfgHighlightTimer);
          _cfgHighlightTimer = null;
        }
        modal.querySelectorAll('.cfg-group-highlight').forEach(el => el.classList.remove('cfg-group-highlight'));
        const scrollToTarget = () => {
          if (scroller) {
            const sr = scroller.getBoundingClientRect();
            const tr = targetEl.getBoundingClientRect();
            const nextTop = Math.max(0, scroller.scrollTop + (tr.top - sr.top) - 10);
            scroller.scrollTo({ top: nextTop, behavior: 'smooth' });
          } else if (targetEl.scrollIntoView) {
            targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
        };
        requestAnimationFrame(() => {
          scrollToTarget();
          void targetEl.offsetWidth;
          targetEl.classList.add('cfg-group-highlight');
        });
        setTimeout(scrollToTarget, 240);
        _cfgHighlightTimer = setTimeout(() => {
          targetEl.classList.remove('cfg-group-highlight');
          _cfgHighlightTimer = null;
        }, 2600);
      }

      function openSettingsModal(initialSection, opts) {
        setSettingsSection(initialSection || 'main', 'none');
        syncSettingsModalUI();
        const modal = $('settings-modal');
        const bd = $('settings-backdrop');
        const wasOpen = !!(modal && modal.classList.contains('open'));
        if (modal) modal.classList.add('open');
        if (bd) bd.classList.add('open');
        if (!wasOpen && typeof pushNav === 'function') pushNav('settings');
        const focusId = opts && opts.focusGroupId ? opts.focusGroupId : null;
        if (focusId) {
          focusSettingsGroup(focusId);
        } else if (modal) {
          const scroller = modal.querySelector('.drawer-content');
          if (scroller) scroller.scrollTop = 0;
        }
      }

      function closeSettingsModal(skipHistory) {
        stopCfgMicTest();
        const modal = $('settings-modal');
        const bd = $('settings-backdrop');
        const wasOpen = !!(modal && modal.classList.contains('open'));
        if (modal) modal.classList.remove('open');
        if (bd) bd.classList.remove('open');
        if (!wasOpen) return;
        if (skipHistory === 'replace') {
          if (typeof markNavReplace === 'function') markNavReplace('settings');
          return;
        }
        if (skipHistory !== true && typeof popNav === 'function') popNav('settings');
      }


function initSettingsListeners() {
      if ($('btn-cfg-cat-home')) {
        $('btn-cfg-cat-home').addEventListener('click', () => {
          setSettingsSection('home');
          syncSettingsModalUI();
        });
      }
      if ($('btn-cfg-cat-theme')) {
        $('btn-cfg-cat-theme').addEventListener('click', () => {
          setSettingsSection('theme');
          syncSettingsModalUI();
        });
      }
      const matchThemePreset = (mode, cfg) => {
        const list = (typeof THEME_FINETUNE_PRESETS !== 'undefined' && THEME_FINETUNE_PRESETS[mode]) || [];
        for (let i = 0; i < list.length; i++) {
          const p = list[i];
          const c = p.cfg;
          if (
            Math.abs(c.bgL - cfg.bgL) < 0.05 &&
            Math.abs(c.cardL - cfg.cardL) < 0.05 &&
            Math.abs(c.actionL - cfg.actionL) < 0.05 &&
            Math.abs((c.focusL ?? 93) - (cfg.focusL ?? 93)) < 0.05 &&
            (c.tint || '') === (cfg.tint || '')
          ) {
            return p;
          }
        }
        return null;
      };

      const syncThemeFineTuneUI = () => {
        const mode = document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
        const isLight = mode === 'light';

        const subEl = $('cfg-ft-subtitle');
        if (subEl) {
          subEl.textContent = isLight
            ? 'Ajuste cada nível sobre o estilo selecionado'
            : 'Ajuste cada nível sobre o estilo selecionado';
        }

        if (typeof getSavedThemeFineTune !== 'function' || typeof applyThemeFineTune !== 'function') return;
        const cur = getSavedThemeFineTune(mode);
        const tokens = applyThemeFineTune(mode, cur, false);
        syncThemePreview();
        const ranges = (typeof THEME_FINETUNE_RANGES !== 'undefined' && THEME_FINETUNE_RANGES[mode])
          ? THEME_FINETUNE_RANGES[mode]
          : {};

        const activePreset = matchThemePreset(mode, tokens.cfg);
        const activeNameEl = $('cfg-theme-preset-active-name');
        if (activeNameEl) {
          activeNameEl.textContent = activePreset ? activePreset.label : 'Personalizado';
        }

        const dotsWrap = $('cfg-theme-presets-dots');
        if (dotsWrap && typeof THEME_FINETUNE_PRESETS !== 'undefined' && typeof computeThemeFineTuneTokens === 'function') {
          const presets = THEME_FINETUNE_PRESETS[mode] || [];
          const renderedMode = dotsWrap.dataset.renderedMode || '';
          if (renderedMode !== mode || !dotsWrap.children.length) {
            dotsWrap.dataset.renderedMode = mode;
            dotsWrap.innerHTML = presets.map(p => {
              const pt = computeThemeFineTuneTokens(mode, p.cfg);
              return `
                <button type="button" class="cfg-preset-item" data-theme-preset-id="${p.id}" role="radio" aria-checked="false" title="${p.label}" aria-label="Estilo ${p.label}">
                  <span class="cfg-preset-dot" style="--p-bg:${pt.bgCol};--p-card:${pt.cardCol};--p-action:${pt.actionCol};" aria-hidden="true"></span>
                  <span class="cfg-preset-lbl">${p.label}</span>
                </button>`;
            }).join('');
            dotsWrap.querySelectorAll('[data-theme-preset-id]').forEach(btn => {
              btn.addEventListener('click', () => {
                const curMode = document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
                const list = (THEME_FINETUNE_PRESETS && THEME_FINETUNE_PRESETS[curMode]) || [];
                const found = list.find(x => x.id === btn.dataset.themePresetId);
                if (!found) return;
                applyThemeFineTune(curMode, { ...found.cfg }, true);
                syncThemeFineTuneUI();
                if (typeof scheduleGoogleDriveSave === 'function') scheduleGoogleDriveSave();
              });
            });
          }
          dotsWrap.querySelectorAll('[data-theme-preset-id]').forEach(btn => {
            const isAct = !!(activePreset && btn.dataset.themePresetId === activePreset.id);
            btn.classList.toggle('is-active', isAct);
            btn.setAttribute('aria-checked', isAct ? 'true' : 'false');
          });
        }

        const gradFor = (minL, maxL) => {
          const tint = (tokens.cfg && tokens.cfg.tint) || '';
          const c0 = typeof _monoGrayColor === 'function' ? _monoGrayColor(minL, null, tint) : `hsl(240 4% ${minL}%)`;
          const c1 = typeof _monoGrayColor === 'function' ? _monoGrayColor(maxL, null, tint) : `hsl(240 4% ${maxL}%)`;
          return `linear-gradient(90deg, ${c0}, ${c1})`;
        };

        const fields = [
          { key: 'bgL',     id: 'cfg-ft-bg',     col: tokens.bgCol },
          { key: 'cardL',   id: 'cfg-ft-card',   col: tokens.cardCol },
          { key: 'actionL', id: 'cfg-ft-action', col: tokens.actionCol },
          { key: 'focusL',  id: 'cfg-ft-focus',  col: tokens.focusCol },
          { key: 'dockL',   id: 'cfg-ft-dock',   col: tokens.dockCol },
          { key: 'mutedL',  id: 'cfg-ft-muted',  col: tokens.mutedCol }
        ];
        fields.forEach(({ key, id, col }) => {
          const r = ranges[key] || { min: 0, max: 100, step: 1 };
          const inp = $(id);
          if (inp) {
            inp.min = String(r.min);
            inp.max = String(r.max);
            inp.step = String(r.step);
            inp.value = String(tokens.cfg[key]);
            inp.style.setProperty('--ft-range-bg', gradFor(r.min, r.max));
            inp.style.setProperty('--ft-thumb-color', col);
          }
        });
      };

      window.syncThemeStudioUI = syncThemeFineTuneUI;
      syncThemeFineTuneUI();

      [
        { key: 'bgL',     id: 'cfg-ft-bg' },
        { key: 'cardL',   id: 'cfg-ft-card' },
        { key: 'actionL', id: 'cfg-ft-action' },
        { key: 'focusL',  id: 'cfg-ft-focus' },
        { key: 'dockL',   id: 'cfg-ft-dock' },
        { key: 'mutedL',  id: 'cfg-ft-muted' }
      ].forEach(({ key, id }) => {
        const inp = $(id);
        if (!inp) return;
        inp.addEventListener('input', () => {
          const mode = document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
          if (typeof getSavedThemeFineTune !== 'function' || typeof applyThemeFineTune !== 'function') return;
          const next = Object.assign({}, getSavedThemeFineTune(mode), { [key]: Number(inp.value) });
          applyThemeFineTune(mode, next, true);
          syncThemeFineTuneUI();
        });
        inp.addEventListener('change', () => {
          if (typeof scheduleGoogleDriveSave === 'function') scheduleGoogleDriveSave();
        });
      });

      if ($('btn-cfg-theme-reset')) {
        $('btn-cfg-theme-reset').addEventListener('click', () => {
          const mode = document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
          if (typeof THEME_FINETUNE_DEFAULTS !== 'undefined' && typeof applyThemeFineTune === 'function') {
            applyThemeFineTune(mode, { ...THEME_FINETUNE_DEFAULTS[mode] }, true);
          }
          syncThemeFineTuneUI();
          if (typeof scheduleGoogleDriveSave === 'function') scheduleGoogleDriveSave();
          if (typeof showToast === 'function') {
            showToast('Estilo padrão restaurado!', 'success');
          }
        });
      }
      if ($('btn-cfg-cat-appearance')) {
        $('btn-cfg-cat-appearance').addEventListener('click', () => {
          setSettingsSection('appearance');
          syncSettingsModalUI();
        });
      }
      if ($('btn-cfg-cat-player')) {
        $('btn-cfg-cat-player').addEventListener('click', () => {
          setSettingsSection('player');
          syncSettingsModalUI();
        });
      }
      if ($('btn-cfg-cat-autoscroll')) {
        $('btn-cfg-cat-autoscroll').addEventListener('click', () => {
          setSettingsSection('autoscroll');
          syncSettingsModalUI();
        });
      }
      if ($('btn-cfg-cat-mic')) {
        $('btn-cfg-cat-mic').addEventListener('click', () => {
          setSettingsSection('mic');
          syncSettingsModalUI();
        });
      }
      if ($('btn-cfg-cat-sync')) {
        $('btn-cfg-cat-sync').addEventListener('click', () => {
          setSettingsSection('sync');
          syncSettingsModalUI();
        });
      }
      const swapDrawerInstant = (fn) => {
        const els = [$('settings-modal'), $('settings-backdrop'), $('side-drawer'), $('drawer-backdrop')].filter(Boolean);
        els.forEach(el => { el.style.transition = 'none'; });
        fn();
        els.forEach(el => { void el.offsetWidth; });
        requestAnimationFrame(() => {
          els.forEach(el => { el.style.transition = ''; });
        });
      };
      if ($('btn-cfg-back')) {
        $('btn-cfg-back').addEventListener('click', () => {
          const sdOpen = !!($('side-drawer') && $('side-drawer').classList.contains('open'));
          if (sdOpen) {
            if (typeof closeSettingsModal === 'function') closeSettingsModal(false);
            return;
          }
          if (currentSettingsSection === 'main') {
            swapDrawerInstant(() => {
              if (typeof closeSettingsModal === 'function') closeSettingsModal('replace');
              if (typeof openSideDrawer === 'function') openSideDrawer();
            });
            return;
          }
          setSettingsSection('main');
          syncSettingsModalUI();
        });
      }

      // Listeners da categoria Microfone
      const applyMicPrefChange = (patch, toastMsg) => {
        state.micPrefs = Object.assign({}, state.micPrefs || loadMicPrefs(), patch);
        saveMicPrefs();
        syncSettingsModalUI();
      };
      if ($('btn-cfg-mic-test')) {
        $('btn-cfg-mic-test').addEventListener('click', () => startCfgMicTest());
      }
      if ($('cfg-mic-sens')) {
        $('cfg-mic-sens').addEventListener('input', (e) => {
          const val = Math.max(1, Math.min(10, Math.round(Number(e.target.value) || 6)));
          applyMicPrefChange({ sensitivity: val });
        });
      }
      if ($('cfg-mic-raw-audio')) {
        $('cfg-mic-raw-audio').addEventListener('change', (e) => {
          const on = !!e.target.checked;
          applyMicPrefChange(
            { disableNoiseSuppression: on },
            on ? 'Cancelamento de ruído desativado (áudio puro para instrumentos).' : 'Filtros padrão do sistema ativados.'
          );
        });
      }
      if ($('cfg-mic-ambient-gate')) {
        $('cfg-mic-ambient-gate').addEventListener('change', (e) => {
          const on = !!e.target.checked;
          applyMicPrefChange({ ambientGate: on }, on ? 'Filtro de ruído ambiente ativado.' : 'Filtro de ruído ambiente desativado.');
        });
      }
      if ($('cfg-mic-smooth-tuner')) {
        $('cfg-mic-smooth-tuner').addEventListener('change', (e) => {
          const on = !!e.target.checked;
          applyMicPrefChange({ smoothTuner: on }, on ? 'Estabilização do ponteiro ativada.' : 'Modo de resposta rápida ativado.');
        });
      }
      const updateMicA4 = (delta) => {
        const cur = Math.round(Number((state.micPrefs && state.micPrefs.a4Freq) || 440));
        const next = Math.max(430, Math.min(450, cur + delta));
        applyMicPrefChange({ a4Freq: next });
      };
      if ($('btn-cfg-mic-a4-dec')) {
        $('btn-cfg-mic-a4-dec').addEventListener('click', () => updateMicA4(-1));
      }
      if ($('btn-cfg-mic-a4-inc')) {
        $('btn-cfg-mic-a4-inc').addEventListener('click', () => updateMicA4(1));
      }

      // Listeners da categoria Aparência da cifra
      if ($('cfg-font-grid')) {
        $('cfg-font-grid').addEventListener('click', (e) => {
          const btn = e.target.closest('[data-cifra-font]');
          if (!btn) return;
          applyFontFamily(btn.dataset.cifraFont);
          saveFontPrefs();
          syncSettingsModalUI();
          if (typeof syncAdjustPop === 'function') syncAdjustPop();
          if (!$('reader-view').classList.contains('view-hidden')) renderReader();
        });
      }
      if ($('cfg-font-size-slider')) {
        $('cfg-font-size-slider').addEventListener('input', (e) => {
          const v = Math.round(parseFloat(e.target.value) * 2) / 2;
          state.fontSize = Math.max(MIN_FONT_SIZE, Math.min(MAX_FONT_SIZE, v));
          state.maxAllowedFontSize = state.fontSize;
          updateAppearancePreviewOnly(state.fontSize, state.fontWeight);
        });
        $('cfg-font-size-slider').addEventListener('change', (e) => {
          applyFontSize(parseFloat(e.target.value), true);
        });
      }
      if ($('cfg-font-weight-slider')) {
        $('cfg-font-weight-slider').addEventListener('input', (e) => {
          const v = Math.round(parseInt(e.target.value, 10) / FONT_WEIGHT_STEP) * FONT_WEIGHT_STEP;
          state.fontWeight = Math.max(MIN_FONT_WEIGHT, Math.min(MAX_FONT_WEIGHT, v));
          updateAppearancePreviewOnly(state.fontSize, state.fontWeight);
        });
        $('cfg-font-weight-slider').addEventListener('change', (e) => {
          applyFontWeight(parseInt(e.target.value, 10));
        });
      }
      document.querySelectorAll('[data-cfg-color-target]').forEach(btn => {
        btn.addEventListener('click', () => {
          state.activeColorTarget = btn.dataset.cfgColorTarget;
          syncSettingsModalUI();
        });
      });
      if ($('cfg-appearance-show-diagrams')) {
        $('cfg-appearance-show-diagrams').addEventListener('change', (e) => {
          state.showChordDiagrams = !!e.target.checked;
          saveFontPrefs();
          syncSettingsModalUI();
          if (!$('reader-view').classList.contains('view-hidden')) renderReader();
        });
      }
      document.querySelectorAll('[data-diagrams-pos]').forEach(btn => {
        btn.addEventListener('click', () => {
          state.chordDiagramsPosition = btn.dataset.diagramsPos === 'fixed' ? 'fixed' : 'scroll';
          saveFontPrefs();
          syncSettingsModalUI();
          if (!$('reader-view').classList.contains('view-hidden')) renderReader();
        });
      });
      document.querySelectorAll('[data-diagrams-layout]').forEach(btn => {
        btn.addEventListener('click', () => {
          state.chordDiagramsLayout = btn.dataset.diagramsLayout === 'grid' ? 'grid' : 'strip';
          saveFontPrefs();
          syncSettingsModalUI();
          if (!$('reader-view').classList.contains('view-hidden')) renderReader();
          if ($('online-preview-modal') && !$('online-preview-modal').classList.contains('view-hidden') && typeof renderOnlinePreviewContent === 'function') {
            renderOnlinePreviewContent();
          }
        });
      });
      if ($('cfg-appearance-left-handed')) {
        $('cfg-appearance-left-handed').addEventListener('change', (e) => {
          state.leftHandedChords = !!e.target.checked;
          saveFontPrefs();
          syncSettingsModalUI();
          if (typeof scheduleGoogleDriveSave === 'function') scheduleGoogleDriveSave();
          if (!$('reader-view').classList.contains('view-hidden')) renderReader();
          if ($('online-preview-modal') && !$('online-preview-modal').classList.contains('view-hidden') && typeof renderOnlinePreviewContent === 'function') {
            renderOnlinePreviewContent();
          }
        });
      }
      if ($('btn-cfg-appearance-reset')) {
        $('btn-cfg-appearance-reset').addEventListener('click', () => {
          state.fontSize = DEFAULT_FONT_SIZE;
          state.fontWeight = DEFAULT_FONT_WEIGHT;
          state.fontColors = { lyrics: '', chords: '', sections: '' };
          state.showChordDiagrams = true;
          state.chordDiagramsPosition = 'scroll';
          state.chordDiagramsLayout = 'strip';
          state.chordDiagramsScale = 1;
          state.chordDiagramsTwoRows = false;
          state.leftHandedChords = false;
          document.documentElement.style.setProperty('--chord-diag-scale', '1');
          applyFontFamily('roboto');
          applyReaderColors();
          saveFontPrefs();
          syncFontPop();
          syncSettingsModalUI();
          if (!$('reader-view').classList.contains('view-hidden')) renderReader();
        });
      }

      // Listeners da categoria Reprodutor de cifras
      const applyPlayerPrefChange = (patch, toastMsg) => {
        state.playerPrefs = Object.assign({}, state.playerPrefs || loadPlayerPrefs(), patch);
        savePlayerPrefs();
        applyPlayerPrefs();
        if (typeof syncReaderTopLayout === 'function') syncReaderTopLayout();
        syncSettingsModalUI();
      };
      document.querySelectorAll('[data-player-size]').forEach(btn => {
        btn.addEventListener('click', () => {
          applyPlayerPrefChange({ btnSize: btn.dataset.playerSize }, `Botões do reprodutor: ${btn.textContent}.`);
        });
      });
      if ($('cfg-player-show-zoom')) {
        $('cfg-player-show-zoom').addEventListener('change', (e) => {
          const on = !!e.target.checked;
          applyPlayerPrefChange({ showZoomBtns: on }, on ? 'Botões A− / A+ visíveis no reprodutor.' : 'Botões A− / A+ ocultos no reprodutor.');
        });
      }
      if ($('cfg-player-show-topbar')) {
        $('cfg-player-show-topbar').addEventListener('change', (e) => {
          const on = !!e.target.checked;
          applyPlayerPrefChange({ showTopBar: on }, on ? 'Barra superior visível.' : 'Barra superior oculta ao tocar.');
        });
      }
      if ($('cfg-player-show-focus')) {
        $('cfg-player-show-focus').addEventListener('change', (e) => {
          const on = !!e.target.checked;
          applyPlayerPrefChange({ showFocusBand: on }, on ? 'Faixa de foco ativada.' : 'Faixa de foco oculta.');
        });
      }
      if ($('cfg-player-show-progress')) {
        $('cfg-player-show-progress').addEventListener('change', (e) => {
          const on = !!e.target.checked;
          applyPlayerPrefChange({ showProgressBar: on }, on ? 'Barra de progresso visível.' : 'Barra de progresso oculta.');
        });
      }
      if ($('cfg-player-keep-awake')) {
        $('cfg-player-keep-awake').addEventListener('change', (e) => {
          const on = !!e.target.checked;
          applyPlayerPrefChange({ keepAwakeAlways: on }, on ? 'Tela permanecerá acesa ao abrir cifras.' : 'Tela só ficará acesa no Modo Palco ou rolando.');
          if (typeof syncStageWakeLock === 'function') syncStageWakeLock();
        });
      }
      if ($('cfg-player-two-columns')) {
        $('cfg-player-two-columns').addEventListener('change', (e) => {
          const on = !!e.target.checked;
          applyPlayerPrefChange({ twoColumns: on }, on ? 'Modo 2 colunas ativado em telas largas/paisagem.' : 'Modo 1 coluna ativado.');
          if (!$('reader-view').classList.contains('view-hidden') && typeof renderReader === 'function') renderReader();
        });
      }
      if ($('btn-cfg-player-reset')) {
        $('btn-cfg-player-reset').addEventListener('click', () => {
          state.playerPrefs = {
            bgColor: '',
            btnSize: 'normal',
            showZoomBtns: true,
            showTopBar: true,
            showFocusBand: true,
            showProgressBar: true,
            keepAwakeAlways: true,
            twoColumns: false
          };
          savePlayerPrefs();
          applyPlayerPrefs();
          syncSettingsModalUI();
          renderHome();
        });
      }

      // Listeners da categoria Contas e sincronização
      const applySyncPrefChange = (patch, toastMsg) => {
        state.syncPrefs = Object.assign({}, state.syncPrefs || loadSyncPrefs(), patch);
        saveSyncPrefs();
        syncSettingsModalUI();
      };
      if ($('btn-cfg-sync-open-account')) {
        $('btn-cfg-sync-open-account').addEventListener('click', () => {
          closeSettingsModal('replace');
          openAccountModal();
        });
      }
      if ($('btn-cfg-sync-now')) {
        $('btn-cfg-sync-now').addEventListener('click', async () => {
          const ok = await pushToGoogleDriveNow(true);
          if (!ok && hasValidGoogleToken()) {
            await syncFromGoogleDrive(true);
          }
          syncSettingsModalUI();
        });
      }
      if ($('cfg-sync-auto-edit')) {
        $('cfg-sync-auto-edit').addEventListener('change', (e) => {
          const on = !!e.target.checked;
          applySyncPrefChange({ autoSyncOnEdit: on }, on ? 'Sincronização automática a cada ajuste ativada.' : 'Sincronização automática pausada (use Sincronizar agora).');
        });
      }
      if ($('cfg-sync-on-open')) {
        $('cfg-sync-on-open').addEventListener('change', (e) => {
          const on = !!e.target.checked;
          applySyncPrefChange({ syncOnOpen: on }, on ? 'Sincronização ao abrir ativada.' : 'Sincronização ao abrir desativada.');
        });
      }
      if ($('cfg-sync-on-resume')) {
        $('cfg-sync-on-resume').addEventListener('change', (e) => {
          const on = !!e.target.checked;
          applySyncPrefChange({ syncOnResume: on }, on ? 'Atualização ao voltar para o app ativada.' : 'Atualização ao voltar para o app desativada.');
        });
      }
      if ($('cfg-sync-include-prefs')) {
        $('cfg-sync-include-prefs').addEventListener('change', (e) => {
          const on = !!e.target.checked;
          applySyncPrefChange({ includePrefsInBackup: on }, on ? 'Configurações incluídas no backup do Drive.' : 'Backup salvará apenas cifras e setlists.');
        });
      }
      if ($('cfg-sync-show-toast')) {
        $('cfg-sync-show-toast').addEventListener('change', (e) => {
          const on = !!e.target.checked;
          applySyncPrefChange({ showSyncToast: on }, on ? 'Notificações de sincronização ativadas.' : 'Sincronização silenciosa ativada.');
        });
      }

      // Listeners da categoria Tela inicial
      const applyHomePrefChange = (patch, toastMsg) => {
        state.homePrefs = Object.assign({}, state.homePrefs || loadHomePrefs(), patch);
        saveHomePrefs();
        syncSettingsModalUI();
        renderHome();
      };
      if ($('cfg-home-show-recent')) {
        $('cfg-home-show-recent').addEventListener('change', (e) => {
          const on = !!e.target.checked;
          applyHomePrefChange({ showRecent: on }, on ? '"Últimas tocadas" visível na tela inicial.' : '"Últimas tocadas" oculto na tela inicial.');
        });
      }
      const setRecentDefaultCount = (count) => {
        const nextCount = count === 2 ? 2 : (count === 6 ? 6 : 4);
        const curExpanded = Math.round(Number((state.homePrefs && state.homePrefs.recentExpandedLimit) || 10));
        const nextExpanded = Math.max(nextCount, Math.min(20, curExpanded));
        if (nextExpanded <= nextCount) state.recentSongsExpanded = false;
        applyHomePrefChange({ recentDefaultCount: nextCount, recentExpandedLimit: nextExpanded });
        if (typeof syncRecentSettingsModalUI === 'function') syncRecentSettingsModalUI();
      };
      if ($('btn-cfg-recent-count-2')) {
        $('btn-cfg-recent-count-2').addEventListener('click', () => setRecentDefaultCount(2));
      }
      if ($('btn-cfg-recent-count-4')) {
        $('btn-cfg-recent-count-4').addEventListener('click', () => setRecentDefaultCount(4));
      }
      if ($('btn-cfg-recent-count-6')) {
        $('btn-cfg-recent-count-6').addEventListener('click', () => setRecentDefaultCount(6));
      }
      document.querySelectorAll('#cfg-home-recent-filter-group [data-cfg-recent-filter]').forEach(btn => {
        btn.addEventListener('click', () => {
          const val = btn.dataset.cfgRecentFilter || 'all';
          applyHomePrefChange({ recentFilter: val, recentShowCollections: val !== 'songs' });
          if (typeof syncRecentSettingsModalUI === 'function') syncRecentSettingsModalUI();
        });
      });
      const updateRecentExpandedLimit = (delta) => {
        const rawMin = Number(state.homePrefs && state.homePrefs.recentDefaultCount);
        const minCount = rawMin === 2 ? 2 : (rawMin === 6 ? 6 : 4);
        const cur = Math.round(Number((state.homePrefs && state.homePrefs.recentExpandedLimit) || 10));
        const next = Math.max(minCount, Math.min(20, cur + delta));
        if (next <= minCount) state.recentSongsExpanded = false;
        applyHomePrefChange({ recentExpandedLimit: next });
      };
      if ($('btn-cfg-recent-limit-dec')) {
        $('btn-cfg-recent-limit-dec').addEventListener('click', () => updateRecentExpandedLimit(-2));
      }
      if ($('btn-cfg-recent-limit-inc')) {
        $('btn-cfg-recent-limit-inc').addEventListener('click', () => updateRecentExpandedLimit(2));
      }
      if ($('cfg-home-show-tabs')) {
        $('cfg-home-show-tabs').addEventListener('change', (e) => {
          const on = !!e.target.checked;
          if (!on) state.homeTab = 'all';
          applyHomePrefChange({ showStyleTabs: on }, on ? 'Barra de estilos visível.' : 'Barra de estilos oculta.');
        });
      }
      if ($('cfg-home-show-stage')) {
        $('cfg-home-show-stage').addEventListener('change', (e) => {
          const on = !!e.target.checked;
          applyHomePrefChange({ showStageBtn: on }, on ? 'Botão "Modo Palco" visível.' : 'Botão "Modo Palco" oculto.');
        });
      }
      const updatePlaylistsLimit = (delta) => {
        const cur = Math.round(Number((state.homePrefs && state.homePrefs.playlistsLimit) || 3));
        const next = Math.max(1, Math.min(10, cur + delta));
        state.playlistsPanelOpen = false;
        applyHomePrefChange({ playlistsLimit: next });
      };
      if ($('btn-cfg-pl-limit-dec')) {
        $('btn-cfg-pl-limit-dec').addEventListener('click', () => updatePlaylistsLimit(-1));
      }
      if ($('btn-cfg-pl-limit-inc')) {
        $('btn-cfg-pl-limit-inc').addEventListener('click', () => updatePlaylistsLimit(1));
      }
      const updateLooseSongsLimit = (delta) => {
        const cur = Math.round(Number((state.homePrefs && state.homePrefs.looseSongsLimit) || 3));
        const next = Math.max(1, Math.min(20, cur + delta));
        state.looseSongsExpanded = false;
        applyHomePrefChange({ looseSongsLimit: next });
      };
      if ($('btn-cfg-loose-limit-dec')) {
        $('btn-cfg-loose-limit-dec').addEventListener('click', () => updateLooseSongsLimit(-1));
      }
      if ($('btn-cfg-loose-limit-inc')) {
        $('btn-cfg-loose-limit-inc').addEventListener('click', () => updateLooseSongsLimit(1));
      }
      if ($('btn-cfg-home-reorder')) {
        $('btn-cfg-home-reorder').addEventListener('click', () => {
          enterHomeReorderMode();
        });
      }
      if ($('btn-cfg-home-order-reset')) {
        $('btn-cfg-home-order-reset').addEventListener('click', () => {
          state.homePrefs = Object.assign({}, state.homePrefs || loadHomePrefs(), { sectionOrder: HOME_SECTION_KEYS.slice() });
          saveHomePrefs();
          renderHome();
        });
      }
      if ($('btn-cfg-sort-freq')) {
        $('btn-cfg-sort-freq').addEventListener('click', () => {
          applyHomePrefChange({ sortMode: 'freq' }, 'Ordenação por mais usadas.');
        });
      }
      if ($('btn-cfg-sort-alpha')) {
        $('btn-cfg-sort-alpha').addEventListener('click', () => {
          applyHomePrefChange({ sortMode: 'alpha' }, 'Ordenação alfabética (A–Z).');
        });
      }

      if ($('drawer-settings')) {
        $('drawer-settings').addEventListener('click', () => {
          if (typeof window.showDrawerSubview === 'function' && $('drawer-view-settings')) {
            window.showDrawerSubview('drawer-view-settings');
            return;
          }
          openSettingsModal();
        });
      }
      document.querySelectorAll('[data-drawer-cfg-target]').forEach(btn => {
        btn.addEventListener('click', () => {
          const targetId = btn.getAttribute('data-drawer-cfg-target');
          if (targetId && typeof window.recordDrawerRecentNav === 'function') {
            window.recordDrawerRecentNav(targetId);
          }
          const secMap = {
            'btn-cfg-cat-home': 'home',
            'btn-cfg-cat-theme': 'theme',
            'btn-cfg-cat-appearance': 'appearance',
            'btn-cfg-cat-player': 'player',
            'btn-cfg-cat-autoscroll': 'autoscroll',
            'btn-cfg-cat-mic': 'mic'
          };
          const sec = secMap[targetId] || 'main';
          openSettingsModal(sec);
        });
      });
      const closeSettingsAndDrawerAll = () => {
        const sdOpen = !!($('side-drawer') && $('side-drawer').classList.contains('open'));
        if (sdOpen) {
          closeSettingsModal(true);
          if (typeof window.showDrawerSubview === 'function') {
            window.showDrawerSubview('drawer-view-main', { skipHistory: true });
          }
          if (typeof popNavTo === 'function') popNavTo('drawer');
          if (typeof closeSideDrawer === 'function') closeSideDrawer(true);
          return;
        }
        closeSettingsModal();
      };
      if ($('btn-close-settings-modal')) {
        $('btn-close-settings-modal').addEventListener('click', closeSettingsAndDrawerAll);
      }
      if ($('settings-backdrop')) {
        $('settings-backdrop').addEventListener('click', closeSettingsAndDrawerAll);
      }
      if ($('cfg-auto-scroll-open')) {
        syncSettingsModalUI();
        $('cfg-auto-scroll-open').addEventListener('change', (e) => {
          state.autoScrollOnOpen = !!e.target.checked;
          try {
            localStorage.setItem('ciframaster_auto_scroll_on_open', state.autoScrollOnOpen ? '1' : '0');
          } catch (err) {}
          syncSettingsModalUI();
        });
      }
      const updateAutoScrollDelay = (delta) => {
        const cur = Number.isFinite(Number(state.autoScrollDelaySec)) ? Math.round(Number(state.autoScrollDelaySec)) : 5;
        const next = Math.max(0, Math.min(30, cur + delta));
        state.autoScrollDelaySec = next;
        try {
          localStorage.setItem('ciframaster_auto_scroll_delay', String(next));
        } catch (err) {}
        syncSettingsModalUI();
      };
      if ($('btn-cfg-delay-dec')) {
        $('btn-cfg-delay-dec').addEventListener('click', () => updateAutoScrollDelay(-1));
      }
      if ($('btn-cfg-delay-inc')) {
        $('btn-cfg-delay-inc').addEventListener('click', () => updateAutoScrollDelay(1));
      }
}
