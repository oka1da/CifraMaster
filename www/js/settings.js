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
        const scrollerEl = modalEl && modalEl.querySelector('.drawer-content');
        if (scrollerEl) scrollerEl.scrollTop = 0;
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
        const btnThemeDark = $('btn-cfg-theme-dark');
        const btnThemeLight = $('btn-cfg-theme-light');
        if (btnThemeDark) btnThemeDark.classList.toggle('active', curThemeMode === 'dark');
        if (btnThemeLight) btnThemeLight.classList.toggle('active', curThemeMode === 'light');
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
      const THEME_BG_PALETTES = {
        dark: [
          { id: 'preto',          label: 'Preto',          bg: '#000000', card: '#141418' },
          { id: 'grafite_escuro', label: 'Grafite escuro', bg: '#09090b', card: '#161618' },
          { id: 'grafite',        label: 'Grafite',        bg: '#0f1013', card: '#1b1d22' },
          { id: 'carvao',         label: 'Carvão',         bg: '#18181b', card: '#242429' }
        ],
        light: [
          { id: 'papel', label: 'Papel', bg: '#f6f4ef', card: '#ffffff' },
          { id: 'nevoa', label: 'Névoa', bg: '#eef1f5', card: '#ffffff' },
          { id: 'sepia', label: 'Sépia', bg: '#efe6d5', card: '#f8f2e6' }
        ]
      };
      const DEFAULT_ACCENT_HSL = { h: 163, s: 66, l: 50 };
      const DEFAULT_ACCENT_INTENSITY = 25;
      const DEFAULT_ACCENT_FG_INTENSITY = 100;

      const getSavedAccentHsl = () => {
        try {
          const rh = localStorage.getItem('ciframaster_accent_h');
          const rs = localStorage.getItem('ciframaster_accent_s');
          const rl = localStorage.getItem('ciframaster_accent_l');
          if (rh !== null && rs !== null && rl !== null) {
            const h = Number(rh), s = Number(rs), l = Number(rl);
            if (Number.isFinite(h) && Number.isFinite(s) && Number.isFinite(l)) {
              return {
                h: ((Math.round(h) % 360) + 360) % 360,
                s: Math.max(0, Math.min(100, Math.round(s))),
                l: Math.max(0, Math.min(100, Math.round(l)))
              };
            }
          }
        } catch (err) {}
        return { ...DEFAULT_ACCENT_HSL };
      };

      const getSavedIntensity = () => {
        try {
          const raw = localStorage.getItem('ciframaster_accent_intensity');
          if (raw !== null) {
            const n = Number(raw);
            if (Number.isFinite(n)) return Math.max(0, Math.min(100, Math.round(n)));
          }
        } catch (err) {}
        return DEFAULT_ACCENT_INTENSITY;
      };

      const getSavedFgIntensity = () => {
        try {
          const raw = localStorage.getItem('ciframaster_accent_fg_intensity');
          if (raw !== null) {
            const n = Number(raw);
            if (Number.isFinite(n)) return Math.max(0, Math.min(100, Math.round(n)));
          }
        } catch (err) {}
        return DEFAULT_ACCENT_FG_INTENSITY;
      };

      const applyAccentAndIntensity = (hsl, intensity, persist, fgIntensityOpt) => {
        const docEl = document.documentElement;
        const mode = docEl.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
        const h = ((Math.round(hsl.h) % 360) + 360) % 360;
        const s = Math.max(0, Math.min(100, Math.round(hsl.s)));
        const l = Math.max(0, Math.min(100, Math.round(hsl.l)));
        const inten = Number.isFinite(intensity) ? Math.max(0, Math.min(100, Math.round(intensity))) : getSavedIntensity();
        const fgInten = Number.isFinite(fgIntensityOpt) ? Math.max(0, Math.min(100, Math.round(fgIntensityOpt))) : getSavedFgIntensity();

        const rawColor = `hsl(${h} ${s}% ${l}%)`;
        const sScaled = Math.round(s * (0.15 + 0.85 * (fgInten / 100)));
        const scaledColor = `hsl(${h} ${sScaled}% ${l}%)`;
        const p = +(4 + inten * 0.26).toFixed(2);
        const fgColor = mode === 'light' ? `color-mix(in srgb, ${scaledColor} 55%, #000)` : scaledColor;
        const fillColor = `color-mix(in srgb, ${rawColor} ${p}%, transparent)`;
        const borderColor = `color-mix(in srgb, ${fgColor} 42%, transparent)`;
        const contrastFg = (mode === 'light' || l < 56) ? '#ffffff' : '#09090b';

        docEl.style.setProperty('--accent-raw', rawColor);
        docEl.style.setProperty('--accent', fgColor);
        docEl.style.setProperty('--accent-hover', fgColor);
        docEl.style.setProperty('--accent-fill', fillColor);
        docEl.style.setProperty('--accent-soft', fillColor);
        docEl.style.setProperty('--accent-glow', fillColor);
        docEl.style.setProperty('--accent-border', borderColor);
        docEl.style.setProperty('--accent-fg', contrastFg);

        if (persist !== false) {
          try {
            localStorage.setItem('ciframaster_accent_h', String(h));
            localStorage.setItem('ciframaster_accent_s', String(s));
            localStorage.setItem('ciframaster_accent_l', String(l));
            localStorage.setItem('ciframaster_accent_intensity', String(inten));
            localStorage.setItem('ciframaster_accent_fg_intensity', String(fgInten));
          } catch (err) {}
        }

        const hslToHsv = (hh, ss, ll) => {
          const sn = ss / 100;
          const ln = ll / 100;
          const v = ln + sn * Math.min(ln, 1 - ln);
          const sv = v === 0 ? 0 : 2 * (1 - ln / v);
          return { h: hh, s: sv, v };
        };
        const getColorLabelPt = (hh, ss, ll) => {
          if (ll >= 92) return 'Branco';
          if (ll <= 10) return 'Preto';
          if (ss <= 10) return ll > 55 ? 'Cinza claro' : 'Cinza escuro';
          const tone = ll < 32 ? ' escuro' : (ll > 74 ? ' claro' : '');
          if (hh < 14 || hh >= 345) return 'Vermelho' + tone;
          if (hh < 34) return 'Laranja' + tone;
          if (hh < 56) return 'Amarelo' + tone;
          if (hh < 82) return 'Lima' + tone;
          if (hh < 152) return 'Verde' + tone;
          if (hh < 178) return 'Menta' + tone;
          if (hh < 205) return 'Ciano' + tone;
          if (hh < 245) return 'Azul' + tone;
          if (hh < 285) return 'Violeta' + tone;
          if (hh < 322) return 'Roxo' + tone;
          return 'Rosa' + tone;
        };
        const hsv = hslToHsv(h, s, l);
        const pureHueColor = `hsl(${h} 100% 50%)`;

        const wheelPad = $('cfg-accent-wheel');
        if (wheelPad) {
          wheelPad.style.background = pureHueColor;
        }
        const previewEl = $('cfg-accent-preview');
        if (previewEl) {
          previewEl.style.background = rawColor;
        }
        const previewNameEl = $('cfg-accent-preview-name');
        if (previewNameEl) {
          previewNameEl.textContent = getColorLabelPt(h, s, l);
          previewNameEl.style.color = l > 64 ? '#111116' : '#ffffff';
        }
        const hueRangeEl = $('cfg-accent-hue');
        if (hueRangeEl) {
          if (Number(hueRangeEl.value) !== h) hueRangeEl.value = String(h);
          hueRangeEl.style.setProperty('--hue-thumb-color', pureHueColor);
        }
        const thumb = $('cfg-accent-wheel-thumb');
        if (thumb) {
          thumb.style.left = `${Math.max(0, Math.min(100, hsv.s * 100))}%`;
          thumb.style.top = `${Math.max(0, Math.min(100, (1 - hsv.v) * 100))}%`;
        }
        const rangeEl = $('cfg-accent-intensity');
        if (rangeEl && Number(rangeEl.value) !== inten) {
          rangeEl.value = String(inten);
        }
        const fgRangeEl = $('cfg-accent-fg-intensity');
        if (fgRangeEl && Number(fgRangeEl.value) !== fgInten) {
          fgRangeEl.value = String(fgInten);
        }
        document.querySelectorAll('#cfg-accent-shortcuts .cfg-color-dot').forEach(btn => {
          const parts = (btn.dataset.hsl || '').split(',').map(Number);
          const match = parts.length === 3 && Math.abs(parts[0] - h) <= 1 && Math.abs(parts[1] - s) <= 1 && Math.abs(parts[2] - l) <= 1;
          btn.classList.toggle('is-active', match);
        });
      };

      const DARK_BG_LEVELS = [0, 2, 3, 5, 7, 9, 11, 13, 15, 18];
      const bgLToLevelIdx = (lVal) => {
        let best = 4, bestDist = 999;
        for (let i = 0; i < DARK_BG_LEVELS.length; i++) {
          const d = Math.abs(DARK_BG_LEVELS[i] - lVal);
          if (d < bestDist) { bestDist = d; best = i; }
        }
        return best;
      };
      const DARK_SURFACE_PALETTE = [
        { id: 'grafite', label: 'Grafite', h: 0, s: 0 }
      ];
      const DARK_SURFACE_MAP = Object.fromEntries(DARK_SURFACE_PALETTE.map(p => [p.id, p]));
      const DEFAULT_DARK_BG = { id: 'grafite', l: 7 };
      const DEFAULT_DARK_SURF = { id: 'grafite', l: 13 };

      const getSavedDarkSurfaces = () => {
        let bgId = DEFAULT_DARK_BG.id;
        let surfId = DEFAULT_DARK_SURF.id;
        let bgL = DEFAULT_DARK_BG.l;
        let surfL = DEFAULT_DARK_SURF.l;
        try {
          const rSurfId = localStorage.getItem('ciframaster_dark_surf_id');
          if (rSurfId && DARK_SURFACE_MAP[rSurfId]) surfId = rSurfId;
          const rBgL = localStorage.getItem('ciframaster_dark_bg_l');
          if (rBgL !== null && Number.isFinite(Number(rBgL))) bgL = Math.max(0, Math.min(18, Number(rBgL)));
          const rSurfL = localStorage.getItem('ciframaster_dark_surf_l');
          if (rSurfL !== null && Number.isFinite(Number(rSurfL))) surfL = Math.max(9, Math.min(24, Number(rSurfL)));
        } catch (err) {}
        if (surfL < bgL + 5) surfL = Math.min(24, +(bgL + 5).toFixed(1));
        return { bgId, bgL, surfId, surfL };
      };

      const computeDarkColor = (id, l, isBg) => {
        const lFixed = +Number(l).toFixed(1);
        if (isBg) {
          if (lFixed <= 0) return '#000000';
          if (Math.abs(lFixed - 7) < 0.05) return '#121212';
          return `hsl(0 0% ${lFixed}%)`;
        }
        if (id === 'grafite' && Math.abs(lFixed - 13) < 0.05) return '#212121';
        const p = DARK_SURFACE_MAP[id] || DARK_SURFACE_MAP.grafite;
        return `hsl(${p.h} ${p.s}% ${lFixed}%)`;
      };

      const applyDarkSurfaces = (cfg, persist, source) => {
        let bgL = Number.isFinite(Number(cfg.bgL)) ? Math.max(0, Math.min(18, +Number(cfg.bgL).toFixed(1))) : DEFAULT_DARK_BG.l;
        let surfL = Number.isFinite(Number(cfg.surfL)) ? Math.max(9, Math.min(24, +Number(cfg.surfL).toFixed(1))) : DEFAULT_DARK_SURF.l;
        let bgId = 'grafite';
        let surfId = DARK_SURFACE_MAP[cfg.surfId] ? cfg.surfId : DEFAULT_DARK_SURF.id;

        // Trava de contraste: surfaceL >= bgL + 5
        if (surfL < bgL + 5) {
          if (source === 'surf') {
            bgL = Math.max(0, +(surfL - 5).toFixed(1));
            if (surfL < bgL + 5) surfL = Math.min(24, +(bgL + 5).toFixed(1));
          } else {
            surfL = Math.min(24, +(bgL + 5).toFixed(1));
            if (surfL < bgL + 5) bgL = Math.max(0, +(surfL - 5).toFixed(1));
          }
        }

        const bgCol = computeDarkColor(bgId, bgL, true);
        const surfCol = computeDarkColor(surfId, surfL, false);
        const surfPal = DARK_SURFACE_MAP[surfId] || DARK_SURFACE_MAP.grafite;
        const pressCol = (surfId === 'grafite' && Math.abs(surfL - 13) < 0.05)
          ? '#2B2B2B'
          : `hsl(${surfPal.h} ${surfPal.s}% ${Math.min(32, +(surfL + 4).toFixed(1))}%)`;

        const docEl = document.documentElement;
        if (docEl.getAttribute('data-theme') !== 'light') {
          docEl.style.setProperty('--background-color', bgCol);
          docEl.style.setProperty('--surface-color', surfCol);
          docEl.style.setProperty('--surface-pressed', pressCol);
          docEl.style.setProperty('--bg', bgCol);
          docEl.style.setProperty('--home-oled-bg', bgCol);
          docEl.style.setProperty('--bg-card', surfCol);
          docEl.style.setProperty('--home-oled-card', surfCol);
          docEl.style.setProperty('--bg-elev', surfCol);
          docEl.style.setProperty('--home-oled-elev', surfCol);
          const meta = document.querySelector('meta[name="theme-color"]');
          if (meta) meta.setAttribute('content', bgCol);
        }

        if (persist !== false) {
          try {
            localStorage.setItem('ciframaster_dark_bg_id', bgId);
            localStorage.setItem('ciframaster_dark_bg_l', String(bgL));
            localStorage.setItem('ciframaster_dark_surf_id', surfId);
            localStorage.setItem('ciframaster_dark_surf_l', String(surfL));
          } catch (err) {}
        }

        const bgSlider = $('cfg-dark-bg-lightness');
        const surfSlider = $('cfg-dark-surf-lightness');
        if (bgSlider) {
          bgSlider.value = String(bgL);
          bgSlider.style.setProperty('--surf-range-bg', 'linear-gradient(90deg, #000000, #2E2E2E)');
          bgSlider.style.setProperty('--surf-thumb-color', bgCol);
        }
        if (surfSlider) {
          surfSlider.value = String(surfL);
          surfSlider.style.setProperty('--surf-range-bg', `linear-gradient(90deg, hsl(${surfPal.h} ${surfPal.s}% 9%), hsl(${surfPal.h} ${surfPal.s}% 24%))`);
          surfSlider.style.setProperty('--surf-thumb-color', surfCol);
        }
        const surfDot = $('cfg-dark-surf-preview-dot');
        if (surfDot) surfDot.style.setProperty('--preview-color', surfCol);
        const surfVal = $('cfg-dark-surf-l-val');
        if (surfVal) surfVal.textContent = `${Math.round(surfL)}%`;

        document.querySelectorAll('#cfg-surf-grid .cfg-color-dot[data-dark-surf-id]').forEach(b => {
          b.classList.toggle('is-active', b.dataset.darkSurfId === surfId);
        });
      };
      window.applySavedDarkSurfaces = () => applyDarkSurfaces(getSavedDarkSurfaces(), false);

      const renderThemeBgGrid = () => {
        const grid = $('cfg-bg-grid');
        const surfGrid = $('cfg-surf-grid');
        const bgSliderWrap = $('cfg-dark-bg-slider-wrap');
        const surfGroup = $('cfg-dark-surf-group');
        const bgTitle = $('cfg-bg-section-title');
        if (!grid) return;
        const mode = document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';

        document.querySelectorAll('#cfg-theme-mode-seg .cfg-mode-btn').forEach(btn => {
          btn.classList.toggle('is-active', btn.dataset.themeMode === mode);
        });

        if (mode === 'light') {
          if (bgTitle) bgTitle.textContent = 'Fundo';
          grid.classList.remove('view-hidden');
          if (bgSliderWrap) bgSliderWrap.classList.add('view-hidden');
          if (surfGroup) surfGroup.classList.add('view-hidden');
          const activeVar = typeof getThemeVariant === 'function' ? getThemeVariant('light') : 'papel';
          const list = THEME_BG_PALETTES.light;
          grid.innerHTML = list.map(item => `
            <button type="button" class="cfg-color-dot${item.id === activeVar ? ' is-active' : ''}" data-bg-id="${item.id}" style="--dot-color:${item.bg};" title="${item.label}" aria-label="${item.label}"></button>
          `).join('');
          grid.querySelectorAll('.cfg-color-dot').forEach(btn => {
            btn.addEventListener('click', () => {
              if (typeof applyTheme === 'function') applyTheme('light', btn.dataset.bgId, false);
            });
          });
          return;
        }

        if (bgTitle) bgTitle.textContent = 'Cor do fundo';
        grid.classList.add('view-hidden');
        grid.innerHTML = '';
        if (bgSliderWrap) bgSliderWrap.classList.remove('view-hidden');
        if (surfGroup) surfGroup.classList.remove('view-hidden');
        const cur = getSavedDarkSurfaces();

        if (surfGrid) {
          surfGrid.innerHTML = DARK_SURFACE_PALETTE.map(item => {
            const previewCol = `hsl(${item.h} ${item.s}% ${item.s === 0 ? 22 : 28}%)`;
            return `<button type="button" class="cfg-color-dot${item.id === cur.surfId ? ' is-active' : ''}" data-dark-surf-id="${item.id}" style="--dot-color:${previewCol};" title="${item.label}" aria-label="${item.label}"></button>`;
          }).join('');
          surfGrid.querySelectorAll('.cfg-color-dot').forEach(btn => {
            btn.addEventListener('click', () => {
              const latest = getSavedDarkSurfaces();
              applyDarkSurfaces({ ...latest, surfId: btn.dataset.darkSurfId }, true, 'surf');
            });
          });
        }
        applyDarkSurfaces(cur, false);
      };

      const darkBgSlider = $('cfg-dark-bg-lightness');
      if (darkBgSlider) {
        darkBgSlider.addEventListener('input', () => {
          const latest = getSavedDarkSurfaces();
          applyDarkSurfaces({ ...latest, bgL: Number(darkBgSlider.value) }, true, 'bg');
        });
      }
      const darkSurfSlider = $('cfg-dark-surf-lightness');
      if (darkSurfSlider) {
        darkSurfSlider.addEventListener('input', () => {
          const latest = getSavedDarkSurfaces();
          applyDarkSurfaces({ ...latest, surfL: Number(darkSurfSlider.value) }, true, 'surf');
        });
      }

      const hsvToHsl = (hh, sHsv, vHsv) => {
        const lNorm = vHsv * (1 - sHsv / 2);
        const sNorm = (lNorm === 0 || lNorm === 1) ? 0 : (vHsv - lNorm) / Math.min(lNorm, 1 - lNorm);
        return {
          h: ((Math.round(hh) % 360) + 360) % 360,
          s: Math.round(Math.max(0, Math.min(1, sNorm)) * 100),
          l: Math.round(Math.max(0, Math.min(1, lNorm)) * 100)
        };
      };

      window.syncThemeStudioUI = () => {
        applyAccentAndIntensity(getSavedAccentHsl(), getSavedIntensity(), false);
        renderThemeBgGrid();
      };
      window.syncThemeStudioUI();

      const wheelEl = $('cfg-accent-wheel');
      const hueSliderEl = $('cfg-accent-hue');
      if (hueSliderEl) {
        hueSliderEl.addEventListener('input', () => {
          const cur = getSavedAccentHsl();
          const sn = cur.s / 100;
          const ln = cur.l / 100;
          const v = ln + sn * Math.min(ln, 1 - ln);
          const sv = v === 0 ? 0 : 2 * (1 - ln / v);
          const nextHue = Math.max(0, Math.min(359, Number(hueSliderEl.value) || 0));
          applyAccentAndIntensity(hsvToHsl(nextHue, sv, v), getSavedIntensity(), true);
        });
        hueSliderEl.addEventListener('change', () => {
          if (typeof scheduleGoogleDriveSave === 'function') scheduleGoogleDriveSave();
        });
      }
      if (wheelEl) {
        const pickFromPointer = (clientX, clientY) => {
          const rect = wheelEl.getBoundingClientRect();
          const sHsv = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
          const vHsv = Math.max(0, Math.min(1, 1 - (clientY - rect.top) / rect.height));
          const curHue = hueSliderEl ? (Number(hueSliderEl.value) || 0) : getSavedAccentHsl().h;
          applyAccentAndIntensity(hsvToHsl(curHue, sHsv, vHsv), getSavedIntensity(), true);
        };
        let draggingWheel = false;
        wheelEl.addEventListener('pointerdown', (e) => {
          draggingWheel = true;
          try { wheelEl.setPointerCapture(e.pointerId); } catch (err) {}
          pickFromPointer(e.clientX, e.clientY);
        });
        wheelEl.addEventListener('pointermove', (e) => {
          if (!draggingWheel) return;
          pickFromPointer(e.clientX, e.clientY);
        });
        const endWheel = () => {
          if (!draggingWheel) return;
          draggingWheel = false;
          if (typeof scheduleGoogleDriveSave === 'function') scheduleGoogleDriveSave();
        };
        wheelEl.addEventListener('pointerup', endWheel);
        wheelEl.addEventListener('pointercancel', endWheel);
      }

      document.querySelectorAll('#cfg-accent-shortcuts .cfg-color-dot').forEach(btn => {
        btn.addEventListener('click', () => {
          const [h, s, l] = (btn.dataset.hsl || '163,66,50').split(',').map(Number);
          applyAccentAndIntensity({ h, s, l }, getSavedIntensity(), true);
          if (typeof scheduleGoogleDriveSave === 'function') scheduleGoogleDriveSave();
        });
      });

      const intensityRange = $('cfg-accent-intensity');
      if (intensityRange) {
        intensityRange.addEventListener('input', () => {
          applyAccentAndIntensity(getSavedAccentHsl(), Number(intensityRange.value), true, getSavedFgIntensity());
        });
        intensityRange.addEventListener('change', () => {
          if (typeof scheduleGoogleDriveSave === 'function') scheduleGoogleDriveSave();
        });
      }

      const fgIntensityRange = $('cfg-accent-fg-intensity');
      if (fgIntensityRange) {
        fgIntensityRange.addEventListener('input', () => {
          applyAccentAndIntensity(getSavedAccentHsl(), getSavedIntensity(), true, Number(fgIntensityRange.value));
        });
        fgIntensityRange.addEventListener('change', () => {
          if (typeof scheduleGoogleDriveSave === 'function') scheduleGoogleDriveSave();
        });
      }

      document.querySelectorAll('#cfg-theme-mode-seg .cfg-mode-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          const targetMode = btn.dataset.themeMode === 'light' ? 'light' : 'dark';
          if (typeof applyTheme === 'function') {
            applyTheme(targetMode, typeof getThemeVariant === 'function' ? getThemeVariant(targetMode) : undefined, false);
          }
        });
      });

      if ($('btn-cfg-theme-reset')) {
        $('btn-cfg-theme-reset').addEventListener('click', () => {
          try {
            localStorage.setItem('ciframaster_theme_dark_variant', 'preto');
            localStorage.setItem('ciframaster_theme_light_variant', 'papel');
          } catch (err) {}
          applyDarkSurfaces({ bgId: 'grafite', bgL: 7, surfId: 'grafite', surfL: 13 }, true, 'bg');
          applyAccentAndIntensity(DEFAULT_ACCENT_HSL, DEFAULT_ACCENT_INTENSITY, true, DEFAULT_ACCENT_FG_INTENSITY);
          if (typeof applyTheme === 'function') {
            applyTheme('dark', 'preto', false);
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
          swapDrawerInstant(() => {
            closeSideDrawer('replace');
            openSettingsModal();
          });
        });
      }
      if ($('btn-close-settings-modal')) {
        $('btn-close-settings-modal').addEventListener('click', closeSettingsModal);
      }
      if ($('settings-backdrop')) {
        $('settings-backdrop').addEventListener('click', closeSettingsModal);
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
