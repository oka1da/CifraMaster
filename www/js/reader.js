    // READER LOGIC
    function populateKeyAndCapoSelects() {
      const keyOptions = ALL_KEYS.map(k => `<option value="${k}">${k}</option>`).join('');
      $('ed-key').innerHTML = keyOptions;
      $('ed-trans-select').innerHTML = keyOptions;
      if (typeof SONG_TUNINGS !== 'undefined' && Array.isArray(SONG_TUNINGS)) {
        const tunOptions = SONG_TUNINGS.map(t => `<option value="${escapeHtml(t.id)}">${escapeHtml(t.label)}</option>`).join('');
        if ($('ed-tuning')) $('ed-tuning').innerHTML = tunOptions;
        if ($('adjust-song-tuning')) $('adjust-song-tuning').innerHTML = tunOptions;
      }
    }

    // PONTO ÚNICO DE ENTRADA DO REPRODUTOR.
    // Toda abertura de cifra (música solta, música dentro da playlist, ▶ Sequência,
    // 🔀 Aleatório, próxima/anterior e restauração do card) passa por aqui, então o
    // reprodutor sempre abre com: autorolagem rodando + card de rolagem aberto +
    // botões próxima/anterior apenas quando a origem é uma playlist.
    function getInitialTopScrollOffset() {
      return 0;
    }

    function getChordDiagramsScale() {
      const raw = Number(state.chordDiagramsScale);
      if (!Number.isFinite(raw)) return 1;
      const stepped = Math.round(raw * 20) / 20;
      return Math.max(0.6, Math.min(1, stepped));
    }

    function syncReaderTopLayout(opts) {
      const readerView = $('reader-view');
      const areaEl = $('reader-scroll-area');
      if (!readerView || !areaEl || readerView.classList.contains('view-hidden')) return;

      const scale = getChordDiagramsScale();
      document.documentElement.style.setProperty('--chord-diag-scale', String(scale));

      if (readerView.classList.contains('is-direct-edit-mode')) {
        readerView.style.removeProperty('--reader-scroll-top-pad');
        return;
      }

      const areaRect = areaEl.getBoundingClientRect();
      const topDock = $('floating-top-dock');
      const topbarHidden = readerView.classList.contains('player-hide-topbar')
        || readerView.classList.contains('hide-reader-header')
        || !!(state.stageMode && state.stageCleanScreen && state.zenMode);
      let dockBottomRel = 0;
      if (topDock && !topbarHidden) {
        const dr = topDock.getBoundingClientRect();
        if (dr.height > 0) {
          dockBottomRel = Math.max(0, Math.ceil(dr.bottom));
        }
      }

      const fontPx = (typeof getActiveReaderFontSize === 'function') ? getActiveReaderFontSize() : (state.fontSize || 17);
      const cifraGapPx = Math.round(12 + Math.max(0, fontPx - 10) * 0.45 + Math.max(0, scale - 0.6) * 8);
      readerView.style.setProperty('--inline-diagrams-gap', cifraGapPx + 'px');

      const fixedDiag = $('reader-chord-diagrams-fixed');
      const inlineDiag = $('reader-chord-diagrams-inline');
      const hasFixed = !!(fixedDiag && !fixedDiag.classList.contains('view-hidden'));
      const hasInline = !!(inlineDiag && !inlineDiag.classList.contains('view-hidden'));

      if (hasFixed) syncChordDiagramsTwoRows(fixedDiag);
      if (hasInline) syncChordDiagramsTwoRows(inlineDiag);

      if (hasFixed) {
        const fixedPadTop = dockBottomRel > 0 ? (dockBottomRel + 8) : 8;
        readerView.style.setProperty('--fixed-diagrams-top', fixedPadTop + 'px');
        void fixedDiag.offsetHeight;
        const fr = fixedDiag.getBoundingClientRect();
        const fixedBottomRel = Math.max(fixedPadTop + Math.round(86 * scale), Math.ceil(fr.bottom));
        const totalTopPad = fixedBottomRel + cifraGapPx;
        readerView.style.setProperty('--reader-scroll-top-pad', totalTopPad + 'px');
      } else if (hasInline) {
        const inlineTopPad = dockBottomRel > 0 ? (dockBottomRel + 10) : 12;
        readerView.style.setProperty('--reader-scroll-top-pad', inlineTopPad + 'px');
      } else {
        const baseTopPad = dockBottomRel > 0 ? (dockBottomRel + cifraGapPx) : Math.max(16, cifraGapPx);
        readerView.style.setProperty('--reader-scroll-top-pad', baseTopPad + 'px');
      }

      readerView.style.setProperty('--reader-progress-top', '0px');

      if (opts && opts.resetScrollTop) {
        lastReaderScrollTop = 0;
        areaEl.scrollTop = 0;
      }
      syncReaderProgressBar();
      syncAllChordDiagramFades();
    }

    function syncReaderScrollTopButton() {
      const btn = $('btn-reader-scroll-top');
      const areaEl = $('reader-scroll-area');
      if (!btn || !areaEl) return;
      const readerHidden = !$('reader-view') || $('reader-view').classList.contains('view-hidden');
      const scrollActive = !!(state.isScrolling || state.micScrollEnabled || state.scrollPausedInDock);
      if (readerHidden || state.directEditMode || state.stageMode || scrollActive) {
        btn.classList.add('view-hidden');
        btn.classList.remove('is-above-pop');
        btn.style.bottom = '';
        return;
      }
      const maxScroll = Math.max(0, areaEl.scrollHeight - areaEl.clientHeight);
      if (maxScroll < 180) {
        btn.classList.add('view-hidden');
        btn.classList.remove('is-above-pop');
        btn.style.bottom = '';
        return;
      }
      const top = areaEl.scrollTop;
      const nearEnd = top >= maxScroll - 160 || (top / maxScroll) >= 0.78;
      const showBtn = nearEnd || top > 380;
      btn.classList.toggle('view-hidden', !showBtn);
      if (!showBtn) {
        btn.classList.remove('is-above-pop');
        btn.style.bottom = '';
        return;
      }

      const updateScrollTopPos = () => {
        const b = $('btn-reader-scroll-top');
        if (!b || b.classList.contains('view-hidden')) return;
        if (state.zenMode) {
          b.classList.remove('is-above-pop');
          b.style.bottom = '';
          return;
        }
        const popIds = ['scroll-pop', 'key-pop', 'capo-pop', 'adjust-pop', 'adjust-scope-pop', 'font-pop', 'restore-confirm-pop'];
        let activePop = null;
        for (const pid of popIds) {
          const pEl = $(pid);
          if (pEl && !pEl.classList.contains('view-hidden') && !pEl.classList.contains('is-closing')) {
            activePop = pEl;
            break;
          }
        }
        if (activePop) {
          b.classList.add('is-above-pop');
          const rect = activePop.getBoundingClientRect();
          let desiredBottom;
          if (activePop.style.top && rect.height > 0) {
            desiredBottom = Math.round(window.innerHeight - rect.top + 10);
          } else {
            const popBottom = parseFloat(activePop.style.bottom) || parseFloat(window.getComputedStyle(activePop).bottom) || 18;
            const popH = activePop.offsetHeight || Math.round(rect.height) || 110;
            desiredBottom = Math.round(popBottom + popH + 10);
          }
          const maxBottom = Math.max(84, window.innerHeight - 90);
          b.style.bottom = Math.min(maxBottom, Math.max(14, desiredBottom)) + 'px';
          return;
        }
        b.classList.remove('is-above-pop');

        const fd = $('floating-controls-dock');
        if (fd && fd.classList.contains('visible')) {
          let minTop = Infinity;
          fd.querySelectorAll('.floating-dock-main-row > *, .floating-dock-extras-row > *').forEach(el => {
            if (el.offsetParent === null || el.classList.contains('view-hidden')) return;
            const r = el.getBoundingClientRect();
            if (r.width > 0 && r.height > 0 && r.top < minTop) minTop = r.top;
          });
          if (minTop < Infinity) {
            b.style.bottom = Math.max(14, Math.round(window.innerHeight - minTop + 10)) + 'px';
            return;
          }
        }

        const rc = $('reader-controls');
        if (rc && !rc.classList.contains('collapsed')) {
          let minTop = Infinity;
          rc.querySelectorAll('.ctrl-row').forEach(row => {
            if (row.offsetParent === null || row.classList.contains('view-hidden')) return;
            const r = row.getBoundingClientRect();
            if (r.height > 0 && r.top < minTop) minTop = r.top;
          });
          if (minTop < Infinity) {
            b.style.bottom = Math.max(14, Math.round(window.innerHeight - minTop + 10)) + 'px';
            return;
          }
        }

        b.style.bottom = '';
      };

      updateScrollTopPos();
      requestAnimationFrame(updateScrollTopPos);
    }

    let stageAutoHideTimer = null;

    function clearStageAutoHideTimer() {
      if (stageAutoHideTimer) {
        clearTimeout(stageAutoHideTimer);
        stageAutoHideTimer = null;
      }
    }

    function scheduleStageAutoHideControls() {
      clearStageAutoHideTimer();
      if (!(state.stageMode && state.stageAutoHideControls)) return;
      if (state.directEditMode || state.zenMode) return;
      const rv = $('reader-view');
      if (!rv || rv.classList.contains('view-hidden')) return;
      const delayMs = Math.max(3, Math.min(30, parseInt(state.stageAutoHideSec, 10) || 5)) * 1000;
      stageAutoHideTimer = setTimeout(() => {
        stageAutoHideTimer = null;
        if (!(state.stageMode && state.stageAutoHideControls)) return;
        if (state.directEditMode || state.zenMode) return;
        const rvNow = $('reader-view');
        if (!rvNow || rvNow.classList.contains('view-hidden')) return;
        const anyPopOpen = !!($('ctrl-pop-backdrop') && !$('ctrl-pop-backdrop').classList.contains('view-hidden'));
        const scrollOpen = !!($('scroll-pop') && !$('scroll-pop').classList.contains('view-hidden'));
        if (anyPopOpen || scrollOpen) return;
        setReaderZenMode(true);
      }, delayMs);
    }

    let headerRevealedScrollTop = 0;

    function setReaderHeaderRevealed(revealed) {
      const rv = $('reader-view');
      if (!rv) return;
      const canReveal = !state.stageMode
        && rv.classList.contains('hide-reader-header-on-scroll')
        && rv.classList.contains('is-scrolled-down')
        && !state.isScrolling
        && !state.micScrollEnabled;
      const next = !!revealed && canReveal;
      if (rv.classList.contains('is-header-revealed') === next) return;
      rv.classList.toggle('is-header-revealed', next);
      if (next) {
        const sa = $('reader-scroll-area');
        headerRevealedScrollTop = sa ? sa.scrollTop : 0;
      }
      if (typeof syncReaderTopLayout === 'function') syncReaderTopLayout();
    }

    function showCompactControlsBar() {
      if (!state.isScrolling && !state.micScrollEnabled && !state.scrollPausedInDock) {
        expandControlsBar();
        return;
      }
      state.compactControlsActive = true;
      state.restoreCompactOnWake = false;
      state.restoreCardOnWake = null;
      state.restoreExpandedScrollOnWake = false;
      if ($('reader-controls')) $('reader-controls').classList.add('collapsed');
      if ($('floating-controls-dock')) $('floating-controls-dock').classList.add('visible');
      syncFloatingScrollControls();
      syncMiniExpandScrollButton();
      syncCountdownBadgePosition();
      syncReaderScrollTopButton();
      if (typeof syncMetronomeReaderBars === 'function') syncMetronomeReaderBars();
    }

    function setReaderZenMode(enabled) {
      const next = !!enabled && !state.directEditMode;
      const wasZen = !!state.zenMode;
      state.zenMode = next;
      if (next) {
        clearStageAutoHideTimer();
        setReaderHeaderRevealed(false);
        if (!state.stageMode && !state.restoreCardOnWake && !state.restoreCompactOnWake) {
          const compactVisible = !!($('floating-controls-dock') && $('floating-controls-dock').classList.contains('visible'))
            && !!($('reader-controls') && $('reader-controls').classList.contains('collapsed'));
          if (compactVisible) {
            state.restoreCompactOnWake = true;
          }
        }
      } else if (wasZen && !state.stageMode && !state.isScrolling && !state.micScrollEnabled) {
        setReaderHeaderRevealed(true);
      }
      const rv = $('reader-view');
      if (rv) {
        rv.classList.toggle('is-zen-mode', next);
        rv.classList.toggle('is-stage-clean', !!(state.stageMode && state.stageCleanScreen));
      }
      syncReaderScrollTopButton();
      if (state.stageMode && state.stageCleanScreen) {
        syncReaderTopLayout();
      }
    }

    function toggleReaderZenMode() {
      setReaderZenMode(!state.zenMode);
    }

    function syncReaderProgressBar() {
      const fill = $('reader-progress-fill');
      const areaEl = $('reader-scroll-area');
      if (!fill || !areaEl) return;
      const maxScroll = Math.max(0, areaEl.scrollHeight - areaEl.clientHeight);
      const pct = maxScroll > 2 ? Math.max(0, Math.min(100, (areaEl.scrollTop / maxScroll) * 100)) : 0;
      fill.style.width = pct.toFixed(1) + '%';
      syncReaderScrollTopButton();
    }

    function syncChordDiagramsTwoRows(barEl) {
      if (!barEl || barEl.classList.contains('view-hidden')) return;
      const cards = barEl.querySelectorAll('.chord-mini-card');
      const count = cards.length;
      const wantTwoRows = !!state.chordDiagramsTwoRows;
      if (!wantTwoRows || count <= 2) {
        barEl.classList.remove('is-two-rows');
        barEl.style.removeProperty('--chord-diag-two-row-cols');
        return;
      }
      const scale = getChordDiagramsScale();
      const cs = window.getComputedStyle(barEl);
      const padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
      const availW = Math.max(200, (barEl.clientWidth || window.innerWidth || 360) - padX);
      const cardW = Math.max(44, 74 * scale);
      const gapX = Math.max(4, 8 * scale);
      const maxPerRow = Math.max(2, Math.floor((availW + gapX) / (cardW + gapX)));
      if (count > maxPerRow) {
        const cols = Math.max(maxPerRow, Math.ceil(count / 2));
        barEl.classList.remove('is-grid');
        barEl.classList.add('is-two-rows');
        barEl.style.setProperty('--chord-diag-two-row-cols', String(cols));
      } else {
        barEl.classList.remove('is-two-rows');
        barEl.style.removeProperty('--chord-diag-two-row-cols');
      }
    }

    function applyChordDiagramsTwoRows(enabled, shouldSave) {
      state.chordDiagramsTwoRows = !!enabled;
      if (shouldSave !== false) saveFontPrefs();
      if (!$('reader-view').classList.contains('view-hidden')) {
        renderReader();
      }
      if (typeof syncAdjustPop === 'function') syncAdjustPop();
    }

    function syncChordDiagramsFadeMask(barEl) {
      if (!barEl || barEl.classList.contains('view-hidden') || barEl.classList.contains('is-grid')) {
        if (barEl) barEl.classList.remove('has-overflow-left', 'has-overflow-right');
        return;
      }
      const maxL = Math.max(0, barEl.scrollWidth - barEl.clientWidth);
      barEl.classList.toggle('has-overflow-left', maxL > 6 && barEl.scrollLeft > 4);
      barEl.classList.toggle('has-overflow-right', maxL > 6 && barEl.scrollLeft < maxL - 4);
    }

    function syncAllChordDiagramFades() {
      syncChordDiagramsFadeMask($('reader-chord-diagrams-fixed'));
      syncChordDiagramsFadeMask($('reader-chord-diagrams-inline'));
      syncChordDiagramsFadeMask($('online-prev-diagrams'));
    }

    function renderReaderSongMetaBar(song) {
      const bar = $('reader-song-meta-bar');
      if (!bar) return;
      if (!song || state.directEditMode) {
        bar.innerHTML = '';
        bar.classList.add('view-hidden');
        return;
      }
      const curKey = state.liveKey || song.key || detectKeyFromContent(song.content) || 'C';
      const activeCapo = Number(state.liveCapo || 0);
      const shapeKey = activeCapo > 0 && typeof transposeKeyName === 'function'
        ? transposeKeyName(curKey, -activeCapo)
        : '';
      const tuningId = (song.tuning || '').trim();
      const noteText = (song.notes || '').trim();
      const songBpm = (typeof getSongBpm === 'function') ? getSongBpm(song) : (Number(song.bpm) >= 30 && Number(song.bpm) <= 240 ? Math.round(Number(song.bpm)) : 0);
      const parts = [];

      // Tom, BPM e Capotraste alinhados um abaixo do outro no mesmo estilo limpo
      const shapeSuffix = shapeKey
        ? ` <span class="reader-meta-key-shape">(forma dos acordes no tom de <strong>${escapeHtml(shapeKey)}</strong>)</span>`
        : '';
      parts.push(`<div class="reader-meta-key-line" title="Tom atual da cifra"><span class="reader-meta-key-label">Tom:</span> <span class="reader-meta-key-val">${escapeHtml(curKey)}</span>${shapeSuffix}</div>`);

      if (songBpm) {
        parts.push(`<div class="reader-meta-key-line reader-meta-bpm-line" title="BPM da música"><span class="reader-meta-key-label">BPM:</span> <span class="reader-meta-key-val">${songBpm}</span></div>`);
      }

      if (activeCapo > 0) {
        parts.push(`<div class="reader-meta-capo-line" title="Capotraste ativo na cifra"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 4v16"/><path d="M12 4v16"/><path d="M18 4v16"/><rect x="3.5" y="10" width="17" height="4" rx="2" fill="currentColor" stroke="none"/></svg><span>Capotraste na ${activeCapo}ª casa</span></div>`);
      }

      const chips = [];
      if (tuningId) {
        const meta = (typeof getSongTuningMeta === 'function') ? getSongTuningMeta(tuningId) : { shortLabel: tuningId, presetId: tuningId };
        chips.push(`<button type="button" class="reader-meta-chip reader-meta-chip-tuning" data-meta-tuner="${escapeHtml(meta.presetId || 'guitar_std')}" title="Abrir afinador em ${escapeHtml(meta.shortLabel)}"><svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3v7a3 3 0 0 0 6 0V3"/><path d="M12 13v8"/><path d="M9 21h6"/></svg><span>Afinação: ${escapeHtml(meta.shortLabel)}</span></button>`);
      }
      if (noteText) {
        chips.push(`<button type="button" class="reader-meta-chip reader-meta-chip-note" data-meta-edit-note="1" title="Editar anotação rápida"><svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg><span>${escapeHtml(noteText)}</span></button>`);
      }
      const refUrl = (song.refUrl || '').trim();
      if (refUrl && /^https?:\/\//i.test(refUrl)) {
        const refLbl = (typeof getRefUrlLabel === 'function') ? getRefUrlLabel(refUrl) : 'Referência';
        chips.push(`<a class="reader-meta-chip reader-meta-chip-ref" href="${escapeHtml(refUrl)}" target="_blank" rel="noopener noreferrer" title="Abrir referência musical (${escapeHtml(refLbl)})"><svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg><span>${escapeHtml(refLbl)}</span></a>`);
      }
      if (chips.length) {
        parts.push(`<div class="reader-meta-chips-row">${chips.join('')}</div>`);
      }

      bar.innerHTML = parts.join('');
      bar.classList.remove('view-hidden');
    }

    function resumeLastSession() {
      const s = getActiveResumeSession();
      if (!s) {
        renderHome();
        return;
      }
      const pp = state.playerPrefs || loadPlayerPrefs();
      const willRestoreScroll = pp.resumeRestoreScroll !== false && Number.isFinite(Number(s.scrollTop)) && Number(s.scrollTop) > 0;
      openSongReader(s.songId, s.playlistId || null, s.playlistIdx || 0, {
        autoscroll: false,
        keepScrollMenuOpen: false,
        keepMinimized: false,
        skipInitialScrollReset: willRestoreScroll
      });
      if (s.liveKey) state.liveKey = s.liveKey;
      state.liveCapo = Number.isFinite(Number(s.liveCapo)) ? Number(s.liveCapo) : 0;
      if (Number.isFinite(Number(s.scrollSpeed))) {
        setScrollSpeed(Number(s.scrollSpeed), true);
      }
      renderReader();
      if (pp.resumeRestoreScroll !== false && Number.isFinite(Number(s.scrollTop)) && Number(s.scrollTop) > 0) {
        requestAnimationFrame(() => {
          const areaEl = $('reader-scroll-area');
          if (areaEl) areaEl.scrollTop = Number(s.scrollTop);
        });
      }
      if (pp.resumeAutoScroll !== false) {
        const delaySec = Number.isFinite(Number(pp.resumeScrollDelaySec))
          ? Math.max(0, Math.min(15, Math.round(Number(pp.resumeScrollDelaySec))))
          : 3;
        startAutoScroll(delaySec === 0, false, true, delaySec);
      }

    }

    function resumePlaylistFromSnapshot(plId, ses) {
      const targetPlId = plId || (ses && ses.playlistId);
      const pl = (typeof getPlaylistById === 'function') ? getPlaylistById(targetPlId) : state.playlists.find(p => p.id === targetPlId);
      if (!pl) return false;
      const validIds = getPlayablePlaylistSongIds(pl);
      if (!validIds.length) return false;
      const idx = (ses && ses.songId && validIds.includes(ses.songId))
        ? validIds.indexOf(ses.songId)
        : Math.max(0, Math.min(validIds.length - 1, Number(ses && ses.playlistIdx) || 0));
      const targetSongId = validIds[idx] || validIds[0];
      const useShuf = !!(ses && ses.shuffleEnabled);
      state.sequenceEnabled = !useShuf;
      state.shuffleEnabled = useShuf;
      openPlaylistAsPlayer(targetSongId, pl.id, idx);
      if (useShuf && ses && Array.isArray(ses.shuffleOrder) && ses.shuffleOrder.length === validIds.length) {
        state.shuffleOrder = [...ses.shuffleOrder];
        const pos = state.shuffleOrder.indexOf(idx);
        state.shufflePos = pos >= 0 ? pos : Math.max(0, Math.min(validIds.length - 1, Number(ses.shufflePos) || 0));
      }
      if (ses && ses.liveKey) state.liveKey = ses.liveKey;
      if (ses && Number.isFinite(Number(ses.liveCapo))) state.liveCapo = Number(ses.liveCapo);
      if (ses && Number.isFinite(Number(ses.scrollSpeed))) {
        setScrollSpeed(Number(ses.scrollSpeed), true);
      }
      renderReader();
      if (ses && Number.isFinite(Number(ses.scrollTop)) && Number(ses.scrollTop) > 0) {
        requestAnimationFrame(() => {
          const areaEl = $('reader-scroll-area');
          if (areaEl) areaEl.scrollTop = Number(ses.scrollTop);
        });
      }
      return true;
    }

    function resumeActivePlaylistSession(plId) {
      const ses = (typeof getActivePlaylistSession === 'function') ? getActivePlaylistSession() : null;
      if (!ses || (plId && ses.playlistId !== plId)) {
        if (typeof renderHome === 'function') renderHome({ skipEntryAnim: true });
        return;
      }
      if (!resumePlaylistFromSnapshot(ses.playlistId, ses)) {
        if (typeof clearActivePlaylistSession === 'function') clearActivePlaylistSession();
        if (typeof renderHome === 'function') renderHome({ skipEntryAnim: true });
      }
    }

    function openSongAsPlayer(songId, playlistId, playlistIdx) {
      state.sequenceEnabled = false;
      state.shuffleEnabled = false;
      const stageMode = !!state.stageMode;
      const sMode = stageMode ? (state.stageScrollMode || 'padrao') : 'padrao';
      const cleanStage = !!(stageMode && state.stageCleanScreen);
      const startMin = stageMode;
      const skipCd = !!(stageMode && !state.stageWaitBeforeScroll);
      const autoStart = stageMode
        ? (sMode === 'padrao' && !!state.autoScrollOnOpen)
        : !!state.autoScrollOnOpen;
      const startSmart = stageMode && sMode === 'inteligente';
      openSongReader(songId, playlistId, playlistIdx, {
        autoscroll: autoStart,
        keepScrollMenuOpen: autoStart ? !startMin : false,
        keepMinimized: startMin,
        skipCountdown: skipCd
      });
      if (startSmart) {
        setScrollModeUI(true);
        setTimeout(() => {
          if ($('reader-view').classList.contains('view-hidden')) return;
          toggleMicAutoScroll(true);
          if (cleanStage) setReaderZenMode(true);
          else scheduleStageAutoHideControls();
        }, 80);
      }
    }

    function openPlaylistAsPlayer(songId, playlistId, playlistIdx) {
      const plp = state.playlistPrefs || loadPlaylistPrefs();
      const stageMode = !!state.stageMode;
      const sMode = stageMode ? (state.stageScrollMode || 'padrao') : 'padrao';
      const shouldScroll = stageMode
        ? (sMode === 'padrao')
        : (plp.autoScroll !== false);
      const startSmart = stageMode && sMode === 'inteligente';
      const cleanStage = !!(stageMode && state.stageCleanScreen);
      const startMin = stageMode;
      const useDelay = stageMode
        ? !!state.stageWaitBeforeScroll
        : (plp.startDelayEnabled !== false);
      const delaySec = stageMode
        ? (Number.isFinite(Number(state.autoScrollDelaySec)) ? Math.max(0, Math.round(Number(state.autoScrollDelaySec))) : 5)
        : Math.max(1, Math.min(30, Math.round(Number(plp.startDelaySec) || 5)));
      if (typeof setScrollModeUI === 'function') setScrollModeUI(startSmart);
      openSongReader(songId, playlistId, playlistIdx, {
        autoscroll: shouldScroll,
        keepScrollMenuOpen: shouldScroll ? !startMin : false,
        keepMinimized: startMin,
        skipCountdown: !useDelay || delaySec <= 0,
        customDelaySec: useDelay ? delaySec : 0
      });
      if (startSmart) {
        setTimeout(() => {
          if ($('reader-view').classList.contains('view-hidden')) return;
          toggleMicAutoScroll(true);
          if (cleanStage) setReaderZenMode(true);
          else scheduleStageAutoHideControls();
        }, 80);
      }
    }

    function openSongReader(songId, playlistId, playlistIdx, opts) {
      const song = state.songs.find(s => s.id === songId);
      if (!song) return;

      const keepHidden = !!(opts && opts.keepHidden);
      const wantScroll = !(opts && opts.autoscroll === false);
      const skipInitialScrollReset = !!(opts && opts.skipInitialScrollReset);
      const keepMinimized = !!(opts && opts.keepMinimized);
      const skipCountdown = !!(opts && opts.skipCountdown);
      const customDelaySec = (opts && typeof opts.customDelaySec === 'number') ? opts.customDelaySec : undefined;
      const cardOpen = keepMinimized ? false : !(opts && opts.keepScrollMenuOpen === false);

      stopStageNextCountdown();
      stopAutoScroll();
      const isQueuePlayback = (typeof QUEUE_PLAYLIST_ID !== 'undefined' && playlistId === QUEUE_PLAYLIST_ID);
      const isSetlistPlayback = !!(playlistId && !isQueuePlayback && (state.sequenceEnabled || state.shuffleEnabled));
      if (isQueuePlayback) {
        const curQ = state.activeQueue || (typeof loadActiveQueue === 'function' ? loadActiveQueue() : null);
        if (curQ && typeof recordRecentQueuePlayback === 'function') {
          recordRecentQueuePlayback(curQ, state.shuffleEnabled ? 'shuf' : 'seq');
        }
        if (typeof recordStyleUsage === 'function') recordStyleUsage(song.style || 'Outros');
      } else if (isSetlistPlayback) {
        if (typeof recordRecentPlaylistPlayback === 'function') {
          recordRecentPlaylistPlayback(playlistId, state.shuffleEnabled ? 'shuf' : 'seq');
        }
        recordRecentPlaylist(playlistId);
        if (typeof recordStyleUsage === 'function') recordStyleUsage(song.style || 'Outros');
      } else {
        recordRecentSong(song.id);
        if (playlistId) recordRecentPlaylist(playlistId);
      }
      state.currentSongId = song.id;
      state.currentPlaylistId = playlistId || null;
      state.currentPlaylistIndex = playlistIdx || 0;
      if (playlistId && state.shuffleEnabled) {
        buildShuffleQueue(playlistId, state.currentPlaylistIndex);
      } else {
        state.shuffleOrder = [];
        state.shufflePos = 0;
      }
      state.liveKey = song.key || detectKeyFromContent(song.content);
      state.liveCapo = song.capo || 0;
      state.liveModified = false;
      state.readerDidScroll = false;
      state.restoreExpandedScrollOnWake = false;
      state.restoreCardOnWake = null;
      state.restoreCompactOnWake = false;
      state.compactControlsActive = keepMinimized;
      if ($('reader-view')) $('reader-view').classList.remove('is-header-revealed');
      setReaderZenMode(false);
      if (Number.isFinite(Number(song.scrollSpeed))) {
        setScrollSpeed(Number(song.scrollSpeed), true, !song.scrollSpeedPct);
      }
      state.directEditMode = null;
      state.directDraftContent = null;
      state.directDirty = false;
      state.directUndoStack = [];
      state.directRedoStack = [];
      state.activeDirectChord = null;
      state.inlineEditingLineIdx = null;
      state.sessionHideDiagrams = null;
      state.sessionHideIntro = null;
      state.sessionHideTabs = null;
      state.sessionHideChords = null;
      state.sessionHideSections = null;
      state.sessionHideHeader = null;
      state.sessionHideHeaderOnScroll = null;
      state.pendingAdjustHideKind = null;
      const wasReaderOpen = !!($('reader-view') && !$('reader-view').classList.contains('view-hidden'));
      hidePencilPopups(true);
      syncEditButtonAppearance();

      if (typeof cancelHideAnim === 'function') cancelHideAnim($('reader-view'));
      if (!wasReaderOpen && window.homePager && window.homePager.isActive()) {
        window.homePager.suspendScrollMemory();
      }
      $('home-view').classList.add('view-hidden');
      $('reader-view').classList.remove('view-hidden');
      if (!wasReaderOpen) pushNav('reader');

      if (!keepHidden && !wantScroll && !keepMinimized && !cardOpen) {
        expandControlsBar();
      }
      renderReader();
      collapseTopBar();
      fitLyricsToScreen($('cifra-content').textContent);
      syncReaderTopLayout({ resetScrollTop: !skipInitialScrollReset });
      if (typeof isScrollSuggestionEnabled === 'function' && isScrollSuggestionEnabled()) {
        const sugNow = computeSuggestedScrollSpeed();
        if (sugNow && Number.isFinite(sugNow.pct)) {
          if (song.scrollTiming && typeof song.scrollTiming === 'object') {
            setScrollSpeed(sugNow.pct, true);
          } else if (!Number.isFinite(Number(song.scrollSpeed))) {
            setScrollSpeed(sugNow.pct, true);
          }
        }
      }
      requestAnimationFrame(() => {
        if (!$('reader-view').classList.contains('view-hidden')) {
          collapseTopBar();
          syncReaderTopLayout({ resetScrollTop: !skipInitialScrollReset });
        }
      });
      setTimeout(() => {
        if (!$('reader-view').classList.contains('view-hidden')) {
          syncReaderTopLayout();
        }
      }, 240);
      const bandEl = $('reader-focus-band');
      if (bandEl) bandEl.classList.add('active');

      if (typeof syncMetronomeWithCurrentSong === 'function') syncMetronomeWithCurrentSong(song);
      ensureSongHasBpm(song);
      syncStageWakeLock();
      syncScrollPopPlaylistNav();
      if (state.stageMode) {
        const sp = state.stagePrefs || (typeof loadStagePrefs === 'function' ? loadStagePrefs() : { scrollMode: 'padrao', startDelaySec: 3, startDelayAllTracks: true });
        const sMode = sp.scrollMode || 'padrao';
        if (sMode === 'inteligente') {
          if (typeof toggleMicAutoScroll === 'function' && !state.micScrollEnabled) {
            toggleMicAutoScroll(true);
          }
        } else if (sMode === 'padrao' && wantScroll && sp.autoStartScroll !== false) {
          const isAutoOrTrackChange = !!(opts && opts.fromTrackChange);
          const applyDelay = sp.startDelaySec > 0 && (!isAutoOrTrackChange || sp.startDelayAllTracks !== false);
          const dSec = applyDelay ? sp.startDelaySec : 0;
          startAutoScroll(dSec <= 0, false, false, dSec);
        }
        if (typeof syncStageHudBar === 'function') syncStageHudBar();
      } else {
        if (wantScroll) {
          startAutoScroll(skipCountdown, cardOpen, keepMinimized, customDelaySec);
        } else if (cardOpen) {
          showScrollCardLayout();
        } else if (keepMinimized) {
          collapseControlsBar(false);
          showCompactControlsBar();
        }
      }
    }

    function closeReader(skipHistory) {
      window._lastPreviewSongId = null;
      if (typeof window.stopReaderAudioPreview === 'function') window.stopReaderAudioPreview();
      // Só salva em "Continuar tocando" se a cifra realmente rolou (Padrão ou Automático/Inteligente)
      const activeSong = state.songs.find(s => s.id === state.currentSongId);
      const readerVisibleNow = !!($('reader-view') && !$('reader-view').classList.contains('view-hidden'));
      const scrollArea = $('reader-scroll-area');
      const curScrollTop = scrollArea ? Math.round(scrollArea.scrollTop) : 0;
      if (activeSong && readerVisibleNow && state.currentPlaylistId && (state.sequenceEnabled || state.shuffleEnabled)) {
        const sesSnap = {
          playlistId: state.currentPlaylistId,
          songId: activeSong.id,
          playlistIdx: Number(state.currentPlaylistIndex) || 0,
          sequenceEnabled: !!state.sequenceEnabled,
          shuffleEnabled: !!state.shuffleEnabled,
          shuffleOrder: Array.isArray(state.shuffleOrder) ? [...state.shuffleOrder] : [],
          shufflePos: Number(state.shufflePos) || 0,
          liveKey: state.liveKey || activeSong.key || 'C',
          liveCapo: Number(state.liveCapo) || 0,
          scrollSpeed: Number(state.scrollSpeed) || 3,
          scrollTop: curScrollTop,
          savedAt: Date.now()
        };
        if (typeof saveActivePlaylistSession === 'function') {
          saveActivePlaylistSession(sesSnap);
        }
        if (typeof saveRecentEntryResumeState === 'function') {
          const isQ = (typeof QUEUE_PLAYLIST_ID !== 'undefined' && state.currentPlaylistId === QUEUE_PLAYLIST_ID);
          if (isQ) {
            const curQ = state.activeQueue || (typeof loadActiveQueue === 'function' ? loadActiveQueue() : null);
            if (curQ && curQ.queueId) {
              saveRecentEntryResumeState('queue', curQ.queueId, sesSnap);
            }
          } else {
            saveRecentEntryResumeState('playlist', state.currentPlaylistId, sesSnap);
          }
        }
      }
      state.readerDidScroll = false;
      state.restoreExpandedScrollOnWake = false;
      state.restoreCardOnWake = null;
      state.restoreCompactOnWake = false;
      state.compactControlsActive = false;
      if ($('reader-view')) $('reader-view').classList.remove('is-header-revealed');
      setReaderZenMode(false);
      if (typeof closeMetronomeView === 'function') {
        closeMetronomeView(true, true);
      } else if (typeof stopMetronome === 'function') {
        stopMetronome();
      }
      stopStageNextCountdown();
      releaseStageWakeLock();
      state.directEditMode = null;
      closeCtrlPops(true);
      if (typeof clearActiveScrollSectionHighlight === 'function') clearActiveScrollSectionHighlight();
      stopMicAutoScroll(true);
      stopAutoScroll();
      $('floating-controls-dock').classList.remove('visible');
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }
      const rvEl = $('reader-view');
      rvEl.classList.remove('is-fullscreen', 'has-fixed-chord-diagrams');
      if ($('reader-chord-diagrams-fixed')) $('reader-chord-diagrams-fixed').classList.add('view-hidden');
      if ($('reader-chord-diagrams-inline')) $('reader-chord-diagrams-inline').classList.add('view-hidden');
      $('home-view').classList.remove('view-hidden');
      if (window.cmSearchCollapse) window.cmSearchCollapse.resetAll(true);
      state.searchQuery = '';
      const hs = $('home-search');
      if (hs) hs.value = '';
      const hsp = $('home-search-popup');
      if (hsp) { hsp.classList.add('view-hidden'); hsp.innerHTML = ''; }
      const hsb = $('home-search-backdrop');
      if (hsb) hsb.classList.add('view-hidden');
      $('home-view').classList.remove('is-repertoire-searching');
      const homeCancel = $('home-cancel-search');
      if (homeCancel) homeCancel.classList.add('view-hidden');
      if (hs) hs.setAttribute('aria-expanded', 'false');
      if (skipHistory !== true) {
        if (typeof popNavTo === 'function') popNavTo('reader');
        else popNav('reader');
      }
      renderHome({ skipEntryAnim: true });
      if (window.homePager) {
        window.homePager.resumeScrollMemory();
      }
      if (typeof hideWithAnim === 'function' && !rvEl.classList.contains('view-hidden')) {
        hideWithAnim(rvEl, 170);
      } else {
        rvEl.classList.add('view-hidden');
      }
    }

    function renderReader() {
      const song = state.songs.find(s => s.id === state.currentSongId);
      if (!song) return;
      if (window._lastPreviewSongId !== song.id) {
        window._lastPreviewSongId = song.id;
        if (typeof window.loadReaderAudioPreview === 'function') window.loadReaderAudioPreview(song);
      }

      const inDirectEditMode = !!state.directEditMode;
      const effectiveSimp = !inDirectEditMode && (
        typeof getEffectiveSimplifyForSong === 'function'
          ? getEffectiveSimplifyForSong(song)
          : (song.activeVersionType === 'simplified' ? true : (song.useSimplified === true || (song.useSimplified !== false && !!state.simplifyAll)))
      );
      const isDownloadedSimp = song.activeVersionType === 'simplified';
      const rawSavedMain = (isDownloadedSimp && !effectiveSimp && !inDirectEditMode && song.altVersions && song.altVersions.main && song.altVersions.main.content)
        ? song.altVersions.main
        : null;
      const savedMain = (rawSavedMain && rawSavedMain.content.trim() !== String(song.content || '').trim())
        ? rawSavedMain
        : null;
      const useSimplified = !inDirectEditMode && !isDownloadedSimp && effectiveSimp;
      const rawSavedSimp = (useSimplified && song.altVersions && song.altVersions.simplified && song.altVersions.simplified.content)
        ? song.altVersions.simplified
        : null;
      const savedSimp = (rawSavedSimp && rawSavedSimp.content.trim() !== String(song.content || '').trim())
        ? rawSavedSimp
        : null;

      let effectiveSourceContent = (state.directDraftContent !== null && (state.directEditMode || state.directDirty))
        ? state.directDraftContent
        : song.content;
      const baseKey = song.key || detectKeyFromContent(song.content);
      const userKeyShift = ((parseKeyRoot(state.liveKey).idx - parseKeyRoot(baseKey).idx) % 12 + 12) % 12;
      const capoShift = -state.liveCapo;
      let totalShift = userKeyShift + capoShift;
      let shapeKey = transposeKeyName(state.liveKey, capoShift);

      if (savedMain) {
        effectiveSourceContent = savedMain.content;
        const mainKey = savedMain.key || detectKeyFromContent(savedMain.content) || baseKey;
        shapeKey = transposeKeyName(mainKey, totalShift);
      } else if (savedSimp) {
        effectiveSourceContent = savedSimp.content;
        const simpKey = savedSimp.key || detectKeyFromContent(savedSimp.content) || baseKey;
        shapeKey = transposeKeyName(simpKey, totalShift);
      }

      let displayContent = transposeContent(effectiveSourceContent, totalShift, shapeKey);
      if (useSimplified && !savedSimp && typeof simplifyCifraContent === 'function') {
        displayContent = simplifyCifraContent(displayContent);
      }

      syncFloatingTopTitle();

      $('reader-key-val').textContent = state.liveKey || 'C';
      $('reader-capo-val').textContent = state.liveCapo > 0 ? `${state.liveCapo}ª` : '0';
      if ($('mini-key-val')) $('mini-key-val').textContent = state.liveKey || 'C';
      if ($('mini-capo-val')) $('mini-capo-val').textContent = state.liveCapo > 0 ? `C${state.liveCapo}` : 'C0';
      $('reader-capo-val').classList.toggle('view-hidden', !(state.liveCapo > 0));
      syncCtrlPops(song, baseKey);

      updateFloatingActionRowVisibility();

      // Render lines with clickable chords & paired wrapping so chords stay aligned
      function renderClickableChordSegment(seg, lineIdx, occOffset) {
        const regex = /\S+/g;
        let m, last = 0, out = '', occ = occOffset || 0;
        while ((m = regex.exec(seg)) !== null) {
          if (m.index > last) out += escapeHtml(seg.slice(last, m.index));
          const tok = m[0];
          if (isChordToken(tok)) {
            const isSelDirect = !!state.directEditMode && state.activeDirectChord &&
              state.activeDirectChord.lineIdx === lineIdx && state.activeDirectChord.occ === occ;
            out += `<span class="chord-clickable${isSelDirect ? ' direct-chord-selected' : ''}" data-line="${lineIdx}" data-occ="${occ}" data-chord="${escapeHtml(tok)}">${escapeHtml(tok)}</span>`;
            occ++;
          } else {
            out += escapeHtml(tok);
          }
          last = m.index + tok.length;
        }
        if (last < seg.length) out += escapeHtml(seg.slice(last));
        return { html: out, nextOcc: occ };
      }

      function renderSingleChordLineHtml(cleanLine, lineIdx, occOffset) {
        const startOcc = occOffset || 0;
        const mTag = cleanLine.match(/^(\s*\[[^\]]+\])(.*)$/);
        if (mTag) {
          const segRes = renderClickableChordSegment(mTag[2], lineIdx, startOcc);
          return {
            html: `<div class="chord-line"><span class="section-line">${escapeHtml(mTag[1])}</span>${segRes.html}</div>`,
            nextOcc: segRes.nextOcc
          };
        }
        const segRes = renderClickableChordSegment(cleanLine, lineIdx, startOcc);
        return {
          html: `<div class="chord-line">${segRes.html}</div>`,
          nextOcc: segRes.nextOcc
        };
      }

      const readerViewEl = $('reader-view');
      if (readerViewEl) {
        readerViewEl.classList.toggle('is-direct-edit-mode', !!state.directEditMode);
        readerViewEl.classList.toggle('is-stage-reader', !!state.stageMode);
      }
      const scrollAreaEl = $('reader-scroll-area');
      if (scrollAreaEl) scrollAreaEl.classList.toggle('is-direct-editing', !!state.directEditMode);
      if (typeof applyPlayerPrefs === 'function') applyPlayerPrefs();
      syncReaderZoomButtonsUI();
      const effectiveFontSize = getActiveReaderFontSize();
      const rawLines = displayContent.split('\n');
      const maxWrapCols = getScreenChordCols(effectiveFontSize);

      const renderedBlocks = [];
      let idxLine = 0;
      const inDirectEdit = !!state.directEditMode;
      const hiddenLineSet = new Set();
      if (!inDirectEdit) {
        const hideIntro = (typeof getEffectiveHideIntroForSong === 'function') ? getEffectiveHideIntroForSong(song) : !!song.hideIntro;
        const hideTabs = (typeof getEffectiveHideTabsForSong === 'function') ? getEffectiveHideTabsForSong(song) : !!song.hideTabs;
        const hideChords = (typeof getEffectiveHideChordsForSong === 'function') ? getEffectiveHideChordsForSong(song) : !!song.hideChords;
        const hideSections = (typeof getEffectiveHideSectionsForSong === 'function') ? getEffectiveHideSectionsForSong(song) : !!song.hideSections;
        if (hideIntro && typeof getIntroSoloLineIndices === 'function') {
          getIntroSoloLineIndices(displayContent).forEach(i => hiddenLineSet.add(i));
        }
        if (hideTabs && typeof getTabLineIndices === 'function') {
          getTabLineIndices(displayContent).forEach(i => hiddenLineSet.add(i));
        }
        if (hideChords || hideSections) {
          rawLines.forEach((rawLn, i) => {
            if (hiddenLineSet.has(i)) return;
            const cl = normalizeLineChars(rawLn);
            if (hideSections && /^\s*\[[^\]]+\]\s*$/.test(cl)) {
              hiddenLineSet.add(i);
            } else if (hideChords && isChordLine(cl)) {
              hiddenLineSet.add(i);
            }
          });
        }
      }
      let prevWasEmpty = false;
      const pushBlock = (rawIdx, kind, innerHtml, sStart, sEnd, extraAttrs) => {
        const sliceAttrs = (typeof sStart === 'number' && typeof sEnd === 'number')
          ? ` data-slice-start="${sStart}" data-slice-end="${sEnd}"`
          : '';
        const extra = extraAttrs ? ` ${extraAttrs}` : '';
        renderedBlocks.push(`<div class="cifra-row-block" data-raw-line="${rawIdx}" data-line-kind="${kind}"${sliceAttrs}${extra}>${innerHtml}</div>`);
      };
      const isPureSectionText = (lineStr) => {
        const trimmed = String(lineStr || '').trim();
        if (!trimmed) return false;
        if (/^\s*\[[^\]]+\]\s*$/.test(trimmed)) return true;
        if (inDirectEdit) return false;
        if (typeof isTabLineText === 'function' && isTabLineText(trimmed)) return false;
        return !isChordLine(trimmed) && typeof isNonSungSectionLabelText === 'function' && isNonSungSectionLabelText(trimmed);
      };
      while (idxLine < rawLines.length) {
        if (hiddenLineSet.has(idxLine)) {
          idxLine++;
          continue;
        }
        const cleanLine = normalizeLineChars(rawLines[idxLine]);
        if (!inDirectEdit && cleanLine.trim() === '') {
          const prevBlock = renderedBlocks.length > 0 ? renderedBlocks[renderedBlocks.length - 1] : '';
          const prevIsSection = prevBlock.includes('data-line-kind="section"');
          let nextNonEmpty = '';
          for (let look = idxLine + 1; look < rawLines.length; look++) {
            if (hiddenLineSet.has(look)) continue;
            const cand = normalizeLineChars(rawLines[look]);
            if (cand.trim() !== '') { nextNonEmpty = cand; break; }
          }
          if (prevWasEmpty || renderedBlocks.length === 0 || prevIsSection || isPureSectionText(nextNonEmpty)) {
            idxLine++;
            continue;
          }
          prevWasEmpty = true;
        } else {
          prevWasEmpty = false;
        }
        if (isPureSectionText(cleanLine)) {
          pushBlock(idxLine, 'section', `<div class="section-line">${escapeHtml(cleanLine)}</div>`);
          idxLine++;
          continue;
        }

        if (isChordLine(cleanLine)) {
          const nextLine = (idxLine + 1 < rawLines.length && !hiddenLineSet.has(idxLine + 1)) ? normalizeLineChars(rawLines[idxLine + 1]) : '';
          const hasLyricBelow = nextLine.trim() !== '' && !isChordLine(nextLine) && !isPureSectionText(nextLine);
          const chordLen = cleanLine.replace(/\s+$/, '').length;
          const lyricLen = hasLyricBelow ? nextLine.replace(/\s+$/, '').length : 0;
          const longerThanScreen = chordLen > maxWrapCols || lyricLen > maxWrapCols;

          if (hasLyricBelow && longerThanScreen) {
            const pairs = wrapPairedLines(cleanLine, nextLine, maxWrapCols);
            let chordOcc = 0;
            for (const p of pairs) {
              if (p.chord.trim()) {
                const res = renderSingleChordLineHtml(p.chord, idxLine, chordOcc);
                chordOcc = res.nextOcc;
                pushBlock(idxLine, 'chord', res.html, p.start, p.end);
              } else if (inDirectEdit) {
                pushBlock(idxLine, 'chord', `<div class="chord-line">&nbsp;</div>`, p.start, p.end);
              }
              pushBlock(idxLine + 1, 'lyric', `<div>${p.lyric === '' ? '&nbsp;' : escapeHtml(p.lyric)}</div>`, p.start, p.end);
            }
            idxLine += 2;
            continue;
          }

          if (chordLen > maxWrapCols) {
            const pairs = wrapPairedLines(cleanLine, '', maxWrapCols);
            let chordOcc = 0;
            for (const p of pairs) {
              if (p.chord.trim() || inDirectEdit) {
                let cHtml = `<div class="chord-line">&nbsp;</div>`;
                if (p.chord.trim()) {
                  const res = renderSingleChordLineHtml(p.chord, idxLine, chordOcc);
                  chordOcc = res.nextOcc;
                  cHtml = res.html;
                }
                pushBlock(idxLine, 'chord', cHtml, p.start, p.end);
              }
            }
            idxLine++;
            continue;
          }

          pushBlock(idxLine, 'chord', renderSingleChordLineHtml(cleanLine, idxLine, 0).html);
          idxLine++;
          continue;
        }

        const kind = cleanLine.trim() === '' ? 'empty' : 'lyric';
        const prevRawLine = idxLine > 0 ? normalizeLineChars(rawLines[idxLine - 1]) : '';
        const prevIsChord = idxLine > 0 && isChordLine(prevRawLine);
        if (cleanLine.replace(/\s+$/, '').length > maxWrapCols) {
          const wrappedLyrics = wrapPairedLines('', cleanLine, maxWrapCols);
          wrappedLyrics.forEach((wl, wIdx) => {
            if (inDirectEdit && kind === 'lyric' && (wIdx > 0 || !prevIsChord)) {
              pushBlock(idxLine, 'chord-slot', `<div class="chord-line">&nbsp;</div>`, wl.start, wl.end, `data-for-lyric-line="${idxLine}"`);
            }
            pushBlock(idxLine, kind, `<div>${wl.lyric === '' ? '&nbsp;' : escapeHtml(wl.lyric)}</div>`, wl.start, wl.end);
          });
        } else {
          if (inDirectEdit && kind === 'lyric' && !prevIsChord) {
            pushBlock(idxLine, 'chord-slot', `<div class="chord-line">&nbsp;</div>`, undefined, undefined, `data-for-lyric-line="${idxLine}"`);
          }
          pushBlock(idxLine, kind, `<div>${cleanLine === '' ? '&nbsp;' : escapeHtml(cleanLine)}</div>`);
        }
        idxLine++;
      }

      const linesHtml = renderedBlocks.join('');

      // Renderiza formas de acordes (diagramas) no topo da cifra ou fixo na tela (respeitando Modo Palco e Ajustes)
      const fixedDiagEl = $('reader-chord-diagrams-fixed');
      const inlineDiagEl = $('reader-chord-diagrams-inline');
      const shouldShowDiagrams = !state.directEditMode && (
        (typeof getEffectiveDiagramsEnabledForSong === 'function')
          ? getEffectiveDiagramsEnabledForSong(song)
          : ((state.stageMode ? (state.stageShowChordDiagrams !== false) : (state.showChordDiagrams !== false)) && song.showChordDiagrams !== false)
      );
      const visibleDisplayContent = hiddenLineSet.size > 0
        ? rawLines.filter((_, i) => !hiddenLineSet.has(i)).join('\n')
        : displayContent;
      const diagHtml = (shouldShowDiagrams && typeof renderChordDiagramsStripHtml === 'function')
        ? renderChordDiagramsStripHtml(visibleDisplayContent)
        : '';
      const activeDiagPos = state.stageMode
        ? (state.stageChordDiagramsPosition === 'fixed' ? 'fixed' : 'scroll')
        : (state.chordDiagramsPosition === 'fixed' ? 'fixed' : 'scroll');
      const activeDiagLayout = state.stageMode
        ? (state.stageChordDiagramsLayout === 'grid' ? 'grid' : 'strip')
        : (state.chordDiagramsLayout === 'grid' ? 'grid' : 'strip');
      const isFixedDiag = activeDiagPos === 'fixed';
      const isGridDiag = activeDiagLayout === 'grid';
      if (diagHtml && isFixedDiag && fixedDiagEl) {
        fixedDiagEl.innerHTML = diagHtml;
        fixedDiagEl.classList.remove('view-hidden');
        if (inlineDiagEl) { inlineDiagEl.classList.add('view-hidden'); inlineDiagEl.innerHTML = ''; }
        if (readerViewEl) readerViewEl.classList.add('has-fixed-chord-diagrams');
      } else if (diagHtml && inlineDiagEl) {
        inlineDiagEl.innerHTML = diagHtml;
        inlineDiagEl.classList.toggle('is-grid', isGridDiag && !state.chordDiagramsTwoRows);
        inlineDiagEl.classList.remove('view-hidden');
        if (fixedDiagEl) { fixedDiagEl.classList.add('view-hidden'); fixedDiagEl.innerHTML = ''; }
        if (readerViewEl) readerViewEl.classList.remove('has-fixed-chord-diagrams');
      } else {
        if (fixedDiagEl) { fixedDiagEl.classList.add('view-hidden'); fixedDiagEl.innerHTML = ''; }
        if (inlineDiagEl) { inlineDiagEl.classList.add('view-hidden'); inlineDiagEl.innerHTML = ''; }
        if (readerViewEl) readerViewEl.classList.remove('has-fixed-chord-diagrams');
      }

      if (readerViewEl) {
        const hideHeader = (typeof getEffectiveHideHeaderForSong === 'function') ? getEffectiveHideHeaderForSong(song) : false;
        const hideHeaderScroll = (typeof getEffectiveHideHeaderOnScrollForSong === 'function') ? getEffectiveHideHeaderOnScrollForSong(song) : false;
        readerViewEl.classList.toggle('hide-reader-header', !!hideHeader);
        readerViewEl.classList.toggle('hide-reader-header-on-scroll', !hideHeader && !!hideHeaderScroll);
        if (!hideHeaderScroll) readerViewEl.classList.remove('is-scrolled-down', 'is-header-revealed');
        requestAnimationFrame(() => syncReaderTopLayout());
      }
      renderReaderSongMetaBar(song);
      activeInlineCommit = null;
      if (typeof clearActiveScrollSectionHighlight === 'function') clearActiveScrollSectionHighlight();
      if (state.isScrolling) state._scrollTimelineDirty = true;
      const cifraEl = $('cifra-content');
      cifraEl.innerHTML = linesHtml;
      cifraEl.classList.toggle('reader-direct-chords', state.directEditMode === 'chords');
      cifraEl.classList.toggle('reader-direct-lyrics', state.directEditMode === 'lyrics');
      renderPlacedChordsOnReader();
      cifraEl.style.fontSize = effectiveFontSize + 'px';
      cifraEl.style.fontWeight = String(state.fontWeight || 500);

      // Playlist mini nav controls
      if (state.currentPlaylistId) {
        const pl = (typeof getPlaylistById === 'function') ? getPlaylistById(state.currentPlaylistId) : state.playlists.find(p => p.id === state.currentPlaylistId);
        if (pl) {
          const validSongs = getPlayablePlaylistSongs(pl);
          const canPrev = state.currentPlaylistIndex > 0 || (state.shuffleEnabled && state.shuffleOrder.length > 1 && state.shufflePos > 0);
          const canNext = state.shuffleEnabled ? validSongs.length > 1 : state.currentPlaylistIndex < validSongs.length - 1;
          $('mini-pl-nav-group').classList.remove('view-hidden');
          $('btn-mini-pl-prev').disabled = !canPrev;
          $('btn-mini-pl-next').disabled = !canNext;
        } else {
          $('mini-pl-nav-group').classList.add('view-hidden');
        }
      } else {
        $('mini-pl-nav-group').classList.add('view-hidden');
      }
      // card de rolagem: próxima/anterior só existem quando a origem é uma playlist
      renderStageNextBanner();
      if (typeof syncStageHudBar === 'function') syncStageHudBar();
      syncScrollPopPlaylistNav();
      syncReaderTopLayout();
      requestAnimationFrame(() => syncReaderTopLayout());
    }

    function buildShuffleQueue(playlistId, startIndex) {
      const pl = (typeof getPlaylistById === 'function') ? getPlaylistById(playlistId) : state.playlists.find(p => p.id === playlistId);
      if (!pl) return;
      const validIds = getPlayablePlaylistSongIds(pl);
      const indices = validIds.map((_, i) => i).filter(i => i !== startIndex);
      for (let i = indices.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [indices[i], indices[j]] = [indices[j], indices[i]];
      }
      state.shuffleOrder = (startIndex >= 0 && startIndex < validIds.length)
        ? [startIndex, ...indices]
        : indices;
      state.shufflePos = 0;
    }

    function getNextShuffleIndex(totalLen) {
      if (totalLen <= 1) return -1;
      if (!Array.isArray(state.shuffleOrder) || state.shuffleOrder.length !== totalLen) {
        buildShuffleQueue(state.currentPlaylistId, state.currentPlaylistIndex);
      }
      if (state.shufflePos + 1 < state.shuffleOrder.length) {
        state.shufflePos++;
        return state.shuffleOrder[state.shufflePos];
      }
      // Build a fresh shuffle avoiding immediate repetition of the current track
      const currentIdx = state.currentPlaylistIndex;
      const others = [];
      for (let i = 0; i < totalLen; i++) {
        if (i !== currentIdx) others.push(i);
      }
      for (let i = others.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [others[i], others[j]] = [others[j], others[i]];
      }
      state.shuffleOrder = [...others, currentIdx];
      state.shufflePos = 0;
      return state.shuffleOrder[0];
    }

    function goToPlaylistTrack(newIndex, fromShuffleStep, trackOpts) {
      if (!state.currentPlaylistId) return;
      const pl = (typeof getPlaylistById === 'function') ? getPlaylistById(state.currentPlaylistId) : state.playlists.find(p => p.id === state.currentPlaylistId);
      if (!pl) return;
      const validIds = getPlayablePlaylistSongIds(pl);
      if (newIndex < 0 || newIndex >= validIds.length) return;
      const isAutoNext = !!(trackOpts && trackOpts.isAutoNext);
      const slideDir = (trackOpts && trackOpts.dir)
        ? trackOpts.dir
        : (newIndex >= state.currentPlaylistIndex ? 'next' : 'prev');
      const keepShuffle = state.shuffleEnabled;
      const prevOrder = [...state.shuffleOrder];
      const prevPos = state.shufflePos;
      const wasMicActive = !!state.micScrollEnabled;
      const stageMode = !!state.stageMode;
      const sMode = stageMode ? (state.stageScrollMode || 'padrao') : 'padrao';
      const wasAutoMode = (stageMode && sMode === 'inteligente') || wasMicActive || !!($('btn-mode-auto') && $('btn-mode-auto').classList.contains('active'));
      const cleanStage = !!(stageMode && state.stageCleanScreen);
      const wasMinimized = cleanStage || !!($('floating-controls-dock') && $('floating-controls-dock').classList.contains('visible'));

      const plp = state.playlistPrefs || loadPlaylistPrefs();
      const shouldScroll = wasAutoMode
        ? false
        : (stageMode ? (sMode === 'padrao') : (plp.autoScroll !== false));
      let skipCd = false;
      let customDelay = undefined;
      if (state.stageMode) {
        skipCd = true;
        customDelay = 0;
      } else {
        const useDelay = isAutoNext
          ? (plp.autoNextScrollDelay !== false)
          : (plp.startDelayEnabled !== false);
        const sec = Math.max(1, Math.min(30, Math.round(Number(plp.startDelaySec) || 5)));
        skipCd = !useDelay || sec <= 0;
        customDelay = useDelay ? sec : 0;
      }

      stopStageNextCountdown();
      if (wasMicActive) {
        stopMicAutoScroll(true);
      }
      stopAutoScroll();
      // Troca de faixa preservando o estado minimizado quando o card estava recolhido
      openSongReader(validIds[newIndex], pl.id, newIndex, {
        autoscroll: shouldScroll,
        keepScrollMenuOpen: shouldScroll ? !wasMinimized : false,
        keepMinimized: shouldScroll ? wasMinimized : false,
        skipCountdown: skipCd,
        customDelaySec: customDelay,
        fromTrackChange: true
      });

      if (wasAutoMode) {
        setScrollModeUI(true);
      }

      if (keepShuffle) {
        state.shuffleEnabled = true;
        if (fromShuffleStep && prevOrder.length === validIds.length) {
          state.shuffleOrder = prevOrder;
          state.shufflePos = prevPos;
        } else {
          buildShuffleQueue(pl.id, newIndex);
        }
        renderReader();
        if (shouldScroll && !wasMinimized) showScrollCardLayout();
      }
      fitLyricsToScreen($('cifra-content').textContent);
      refreshTitleMarquees();
      const cifraAnimEl = $('cifra-content');
      if (cifraAnimEl) {
        cifraAnimEl.classList.remove('track-slide-next', 'track-slide-prev');
        void cifraAnimEl.offsetWidth;
        const cls = slideDir === 'prev' ? 'track-slide-prev' : 'track-slide-next';
        cifraAnimEl.classList.add(cls);
        setTimeout(() => cifraAnimEl.classList.remove(cls), 280);
      }

      // Começa a cifra sempre lá de cima em ambos os modos (mesmo padrão da abertura)
      const areaEl = $('reader-scroll-area');
      if (areaEl) {
        const topOffset = getInitialTopScrollOffset(areaEl);
        lastReaderScrollTop = topOffset;
        areaEl.scrollTop = topOffset;
      }

      if (wasAutoMode) {
        setTimeout(() => {
          if ($('reader-view').classList.contains('view-hidden')) return;
          toggleMicAutoScroll(wasMinimized);
          if (!wasMinimized) showScrollCardLayout();
        }, 60);
      } else if (shouldScroll && !wasMinimized) {
        showScrollCardLayout();
      }
    }

    // CONTROLS & TOP BAR COLLAPSE / EXPAND
    let topBarCollapsed = false;
    let topBarLockUntil = 0;
    let lastReaderScrollTop = 0;

    function formatArtistAndSong(song) {
      if (!song) return '';
      const artist = (song.artist || '').trim();
      const title = (song.title || '').trim();
      if (artist && title) return `${artist} - ${title}`;
      return title || artist;
    }

    function applyMarqueeIfNeeded(boxEl, text) {
      if (!boxEl) return;
      const safeText = text || '';
      let viewport = boxEl.querySelector('.marquee-viewport');
      let track = boxEl.querySelector('.marquee-track');
      if (!viewport || !track) {
        viewport = document.createElement('span');
        viewport.className = 'marquee-viewport';
        track = document.createElement('span');
        track.className = 'marquee-track';
        viewport.appendChild(track);
        boxEl.innerHTML = '';
        boxEl.appendChild(viewport);
      }
      track.innerHTML = `<span class="marquee-copy">${escapeHtml(safeText)}</span>`;
      boxEl.classList.remove('is-overflowing');
      boxEl.style.removeProperty('--marquee-loop-dist');
      boxEl.style.removeProperty('--marquee-dur');

      requestAnimationFrame(() => {
        const firstCopy = track.querySelector('.marquee-copy');
        if (!firstCopy) return;
        const singleW = Math.ceil(firstCopy.getBoundingClientRect().width);
        const availW = Math.max(0, viewport.clientWidth - 16);
        if (singleW > availW + 2) {
          const gap = 28;
          const loopDist = singleW + gap;
          const dur = Math.max(7.5, Math.min(24, loopDist / 24)).toFixed(1) + 's';
          track.innerHTML = `<span class="marquee-copy">${escapeHtml(safeText)}</span><span class="marquee-copy">${escapeHtml(safeText)}</span>`;
          boxEl.style.setProperty('--marquee-loop-dist', loopDist + 'px');
          boxEl.style.setProperty('--marquee-dur', dur);
          boxEl.classList.add('is-overflowing');
        }
      });
    }

    function refreshTitleMarquees() {
      syncFloatingTopTitle();
    }

    function syncFloatingTopTitle() {
      const song = state.songs.find(s => s.id === state.currentSongId);
      applyMarqueeIfNeeded($('floating-top-song-title'), formatArtistAndSong(song));
      if (typeof syncReaderAddPlBtn === 'function') syncReaderAddPlBtn();
      if (typeof syncReaderFavBtn === 'function') syncReaderFavBtn();
    }

    function collapseTopBar() {
      topBarCollapsed = true;
      syncFloatingTopTitle();
    }
    function expandTopBar() {
      topBarCollapsed = false;
      syncFloatingTopTitle();
    }
    function getDockAnchorBottomPx() {
      const dockEl = document.querySelector('.reader-dock');
      const rc = $('reader-controls');
      const rcBottom = rc ? (parseFloat(window.getComputedStyle(rc).bottom) || 10) : 10;
      const dockH = (dockEl && dockEl.offsetHeight > 0) ? dockEl.offsetHeight : 56;
      return Math.max(76, Math.round(rcBottom + dockH + 10));
    }

    function collapseControlsBar(hideFloatingDock, skipPopHistory) {
      // Fecha pop-ups de forma imediata (sem timer de 160ms) para nunca esconder o card de rolagem recém-aberto
      closeCtrlPops(skipPopHistory === true, true);
      $('reader-controls').classList.add('collapsed');
      if (hideFloatingDock) {
        $('floating-controls-dock').classList.remove('visible');
      } else {
        $('floating-controls-dock').classList.add('visible');
      }
      syncReaderScrollTopButton();
      if (typeof syncMetronomeReaderBars === 'function') syncMetronomeReaderBars();
    }
    function expandControlsBar() {
      state.compactControlsActive = false;
      state.restoreCompactOnWake = false;
      state.restoreCardOnWake = null;
      state.restoreExpandedScrollOnWake = false;
      $('reader-controls').classList.remove('collapsed');
      $('floating-controls-dock').classList.remove('visible');
      syncReaderScrollTopButton();
      if (typeof syncMetronomeReaderBars === 'function') syncMetronomeReaderBars();
    }

    // Layout único do "reprodutor": card grande de rolagem ancorado acima da dock sempre visível.
    // Permite tocar nos botões da dock e clicar fora para ocultar os menus quando tocando.
    function showScrollCardLayout() {
      if (state.zenMode) setReaderZenMode(false);
      collapseTopBar();
      const pop = $('scroll-pop');
      const wasPopOpen = !!(pop && !pop.classList.contains('view-hidden') && !pop.classList.contains('is-closing'));
      $('reader-controls').classList.remove('collapsed');
      $('floating-controls-dock').classList.remove('visible');
      const bd = $('ctrl-pop-backdrop');
      if (bd) {
        if (typeof cancelHideAnim === 'function') cancelHideAnim(bd);
        bd.classList.remove('view-hidden');
        bd.classList.toggle('is-scroll-playing', !!(state.isScrolling || state.micScrollEnabled));
      }
      if (pop) {
        if (typeof cancelHideAnim === 'function') cancelHideAnim(pop);
        pop.classList.remove('view-hidden');
        pop.style.bottom = getDockAnchorBottomPx() + 'px';
        if (!wasPopOpen && typeof pushNav === 'function') pushNav('ctrl-pop');
      }
      const scrollBtn = $('btn-open-scroll-pop');
      if (scrollBtn) scrollBtn.classList.add('active');
      state.scrollPausedInDock = false;
      state.restoreExpandedScrollOnWake = false;
      state.restoreCardOnWake = null;
      state.restoreCompactOnWake = false;
      syncStageModeUI();
      syncScrollPopPlaylistNav();
      syncScrollSpeedSuggestionUI();
      if (typeof updateFloatingActionRowVisibility === 'function') updateFloatingActionRowVisibility();
      syncCountdownBadgePosition();
      requestAnimationFrame(() => {
        syncCountdownBadgePosition();
        syncScrollSpeedSuggestionUI();
      });
      setPlayButtonIcon(!!(state.isScrolling || state.micScrollEnabled));
      syncFloatingScrollControls();
      syncMiniExpandScrollButton();
      syncReaderScrollTopButton();
      if (typeof syncMetronomeReaderBars === 'function') syncMetronomeReaderBars();
    }

    // AUTO SCROLL (SUB-PIXEL + 5s COUNTDOWN) & MODO PALCO
    let scrollCountdownTimer = null;
    let stageNextTimer = null;
    let stageWakeLock = null;

    async function requestStageWakeLock() {
      try {
        if (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.NativeGoogleAuth && window.Capacitor.Plugins.NativeGoogleAuth.setKeepScreenOn) {
          window.Capacitor.Plugins.NativeGoogleAuth.setKeepScreenOn({ enabled: true }).catch(() => {});
        }
      } catch (e) {}
      if (!('wakeLock' in navigator) || !navigator.wakeLock) return;
      try {
        if (stageWakeLock && !stageWakeLock.released) return;
        stageWakeLock = await navigator.wakeLock.request('screen');
        stageWakeLock.addEventListener('release', () => { stageWakeLock = null; });
      } catch (e) {}
    }

    function releaseStageWakeLock() {
      try {
        if (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.NativeGoogleAuth && window.Capacitor.Plugins.NativeGoogleAuth.setKeepScreenOn) {
          window.Capacitor.Plugins.NativeGoogleAuth.setKeepScreenOn({ enabled: false }).catch(() => {});
        }
      } catch (e) {}
      if (stageWakeLock) {
        try { stageWakeLock.release(); } catch (e) {}
        stageWakeLock = null;
      }
    }

    function syncStageWakeLock() {
      const readerOpen = !!($('reader-view') && !$('reader-view').classList.contains('view-hidden'));
      const pp = state.playerPrefs || (typeof loadPlayerPrefs === 'function' ? loadPlayerPrefs() : {});
      const metroOn = (typeof metronomeState !== 'undefined' && !!metronomeState.running);
      const wantAwake = metroOn || (readerOpen && (
        (state.stageMode && state.stageKeepAwake) ||
        state.isScrolling ||
        state.micScrollEnabled ||
        (pp.keepAwakeAlways !== false)
      ));
      if (wantAwake) {
        requestStageWakeLock();
      } else {
        releaseStageWakeLock();
      }
    }

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        syncStageWakeLock();
      }
    });

    function syncStageModeUI() {
      const on = !!state.stageMode;
      const homeViewEl = $('home-view');
      if (homeViewEl) homeViewEl.classList.toggle('is-stage-home', on);
      if (document.body) document.body.classList.toggle('stage-home-active', on);
      const headerPill = $('header-stage-pill');
      if (headerPill) {
        headerPill.classList.toggle('is-on', on);
        const showStage = on || !state.homePrefs || state.homePrefs.showStageBtn !== false;
        headerPill.classList.toggle('view-hidden', !showStage);
      }
      const headerBtn = $('btn-header-stage-mode');
      if (headerBtn) {
        headerBtn.classList.toggle('is-on', on);
        headerBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
        headerBtn.title = on ? 'Desativar Modo Palco' : 'Ativar Modo Palco';
      }
      const badge = $('stage-modal-status-badge');
      if (badge) {
        badge.textContent = on ? 'Ativado' : 'Desativado';
        badge.classList.toggle('is-on', on);
      }
      const mainToggle = $('btn-stage-mode-toggle');
      if (mainToggle) {
        mainToggle.classList.toggle('is-on', on);
        mainToggle.setAttribute('aria-checked', on ? 'true' : 'false');
      }
      const showStageTutorial = !!on;
      const heroToggleCard = $('stage-hero-toggle-card');
      const heroTutorialCard = $('stage-hero-tutorial-card');
      if (heroToggleCard) heroToggleCard.classList.toggle('view-hidden', showStageTutorial);
      if (heroTutorialCard) heroTutorialCard.classList.toggle('view-hidden', !showStageTutorial);
      const optList = $('stage-opt-list');
      if (optList) optList.classList.toggle('is-disabled', !on);

      const sp = state.stagePrefs || (typeof loadStagePrefs === 'function' ? loadStagePrefs() : {
        scrollMode: 'padrao', keepAwake: true, hideRecent: false, autoStartScroll: true,
        startDelaySec: 3, startDelayAllTracks: true, nextSongDelaySec: 5, showNextPrepAlert: true
      });
      const autoStartBtn = $('btn-stage-auto-start-scroll');
      if (autoStartBtn) {
        const autoOn = sp.autoStartScroll !== false;
        autoStartBtn.classList.toggle('is-on', autoOn);
        autoStartBtn.setAttribute('aria-checked', autoOn ? 'true' : 'false');
      }
      const sMode = (sp.scrollMode === 'inteligente' || sp.scrollMode === 'pedal') ? sp.scrollMode : 'padrao';
      document.querySelectorAll('[data-stage-scroll-mode]').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.stageScrollMode === sMode);
      });
      const modeSub = $('stage-scroll-mode-sub');
      if (modeSub) {
        if (sMode === 'inteligente') modeSub.textContent = 'Acompanha os acordes tocados no violão pelo microfone em tempo real.';
        else if (sMode === 'pedal') modeSub.textContent = 'Sem rolagem automática — avance e volte usando pedal Bluetooth ou setas.';
        else modeSub.textContent = 'Rolagem automática contínua pela velocidade (1 a 10) salva em cada cifra.';
      }
      const padraoOpts = $('stage-padrao-opts');
      const intOpts = $('stage-inteligente-opts');
      const pedalOpts = $('stage-pedal-opts');
      if (padraoOpts) padraoOpts.classList.toggle('view-hidden', sMode !== 'padrao');
      if (intOpts) intOpts.classList.toggle('view-hidden', sMode !== 'inteligente');
      if (pedalOpts) pedalOpts.classList.toggle('view-hidden', sMode !== 'pedal');
      const skipIntroBtn = $('btn-stage-mic-skip-intro');
      if (skipIntroBtn) {
        const sk = !!state.micSkipIntroSolos;
        skipIntroBtn.classList.toggle('is-on', sk);
        skipIntroBtn.setAttribute('aria-checked', sk ? 'true' : 'false');
      }
      const skipTabsBtn = $('btn-stage-mic-skip-tabs');
      if (skipTabsBtn) {
        const st = !!state.micSkipTabs;
        skipTabsBtn.classList.toggle('is-on', st);
        skipTabsBtn.setAttribute('aria-checked', st ? 'true' : 'false');
      }
      const startDelayVal = $('stage-start-delay-val');
      if (startDelayVal) startDelayVal.textContent = `${sp.startDelaySec}s`;
      const startDelayAllBtn = $('btn-stage-start-delay-all');
      if (startDelayAllBtn) {
        const allOn = sp.startDelayAllTracks !== false;
        startDelayAllBtn.classList.toggle('is-on', allOn);
        startDelayAllBtn.setAttribute('aria-checked', allOn ? 'true' : 'false');
      }
      const nextDelayVal = $('stage-next-delay-val');
      if (nextDelayVal) nextDelayVal.textContent = `${sp.nextSongDelaySec}s`;
      const prepAlertBtn = $('btn-stage-prep-alert');
      if (prepAlertBtn) {
        const prepOn = sp.showNextPrepAlert !== false;
        prepAlertBtn.classList.toggle('is-on', prepOn);
        prepAlertBtn.setAttribute('aria-checked', prepOn ? 'true' : 'false');
      }
      const awakeBtn = $('btn-stage-keep-awake');
      if (awakeBtn) {
        awakeBtn.classList.toggle('is-on', !!state.stageKeepAwake);
        awakeBtn.setAttribute('aria-checked', state.stageKeepAwake ? 'true' : 'false');
      }
      const showRecentBtn = $('btn-stage-show-recent');
      if (showRecentBtn) {
        const showRec = !state.stageHideRecent;
        showRecentBtn.classList.toggle('is-on', showRec);
        showRecentBtn.setAttribute('aria-checked', showRec ? 'true' : 'false');
      }
      const speedValEl = $('stage-speed-val');
      if (speedValEl) {
        speedValEl.textContent = (typeof formatScrollSpeedLabel === 'function')
          ? formatScrollSpeedLabel(state.scrollSpeed || 3)
          : String(Number(state.scrollSpeed || 3).toFixed(1));
      }

      const rv = $('reader-view');
      if (rv) {
        rv.classList.toggle('is-stage-reader', on);
        // Remove classes antigas para manter estado limpo dentro e fora do Modo Palco
        rv.classList.remove(
          'is-stage-locked', 'is-stage-clean', 'stage-highlight-notes',
          'stage-hide-playpause', 'stage-hide-speed', 'stage-hide-metronome',
          'stage-hide-plnav', 'stage-hide-lock', 'stage-hide-filter',
          'is-stage-controls-locked', 'stage-filter-lyrics', 'stage-filter-chords'
        );
      }
      if (typeof syncStageHudBar === 'function') syncStageHudBar();
      if (typeof syncFloatingScrollControls === 'function') syncFloatingScrollControls();
      if (typeof syncReaderZoomButtonsUI === 'function') syncReaderZoomButtonsUI();
    }

    function openStageModeModal() {
      syncStageModeUI();
      const modal = $('stage-mode-modal');
      if (modal) {
        if (typeof cancelHideAnim === 'function') cancelHideAnim(modal);
        const wasOpen = !modal.classList.contains('view-hidden');
        modal.classList.remove('view-hidden');
        if (!wasOpen) pushNav('stage-mode-modal');
      }
    }

    function closeStageModeModal(skipHistory) {
      const modal = $('stage-mode-modal');
      const wasOpen = !!(modal && !modal.classList.contains('view-hidden'));
      if (!wasOpen) return;
      if (typeof hideWithAnim === 'function') hideWithAnim(modal, 170);
      else modal.classList.add('view-hidden');
      if (skipHistory !== true) {
        if (state.stageMode && typeof navStack !== 'undefined' && navStack[navStack.length - 1] === 'stage-mode-modal' && !navStack.includes('stage-home')) {
          navStack[navStack.length - 1] = 'stage-home';
          try { history.replaceState({ cmNav: 'stage-home' }, ''); } catch (e) {}
          if (typeof stageHomeNavArmed !== 'undefined') stageHomeNavArmed = true;
        } else {
          popNav('stage-mode-modal');
        }
      }
    }

    function setStageDelaySec(sec) {
      const clamped = Math.max(3, Math.min(60, parseInt(sec, 10) || 10));
      state.stageDelaySec = clamped;
      try { localStorage.setItem('ciframaster_stage_delay', String(clamped)); } catch (err) {}
      syncStageModeUI();
    }

    function getNextStageTrackTarget() {
      if (!state.currentPlaylistId) return null;
      const pl = (typeof getPlaylistById === 'function') ? getPlaylistById(state.currentPlaylistId) : state.playlists.find(p => p.id === state.currentPlaylistId);
      if (!pl) return null;
      const validSongs = getPlayablePlaylistSongs(pl);
      if (state.shuffleEnabled) {
        if (validSongs.length > 1) return { mode: 'shuffle', validSongs };
        return null;
      }
      const nextIdx = state.currentPlaylistIndex + 1;
      if (nextIdx < validSongs.length && validSongs[nextIdx]) {
        return { mode: 'seq', nextIdx, validSongs };
      }
      if (state.stageLoopPlaylist && validSongs.length > 1) {
        return { mode: 'seq', nextIdx: 0, validSongs };
      }
      return null;
    }

    function peekNextStageSong() {
      const target = getNextStageTrackTarget();
      if (!target) return null;
      if (target.mode === 'shuffle') {
        if (Array.isArray(state.shuffleOrder) && state.shuffleOrder.length === target.validSongs.length && state.shufflePos + 1 < state.shuffleOrder.length) {
          const idx = state.shuffleOrder[state.shufflePos + 1];
          const song = target.validSongs[idx];
          if (song) return { song, nextIdx: idx, mode: 'shuffle' };
        }
        return { song: null, nextIdx: -1, mode: 'shuffle' };
      }
      const song = target.validSongs[target.nextIdx];
      return song ? { song, nextIdx: target.nextIdx, mode: 'seq' } : null;
    }

    function getStagePrepAlerts(nextSong) {
      const alerts = [];
      if (!nextSong) return alerts;
      const curSong = state.songs.find(s => s.id === state.currentSongId) || null;
      const curCapo = Number(state.liveCapo || 0);
      const nextCapo = Number(nextSong.capo || 0);
      if (nextCapo !== curCapo) {
        alerts.push({
          warn: true,
          short: nextCapo > 0 ? `Capo ${nextCapo}ª` : 'Sem capo',
          text: nextCapo > 0 ? `Colocar Capo na ${nextCapo}ª casa` : 'Retirar capotraste'
        });
      } else if (nextCapo > 0) {
        alerts.push({ warn: false, short: `Capo ${nextCapo}ª`, text: `Mantém Capo ${nextCapo}ª` });
      }
      const curTun = (curSong && curSong.tuning ? String(curSong.tuning) : '').trim();
      const nextTun = (nextSong.tuning ? String(nextSong.tuning) : '').trim();
      if (nextTun !== curTun) {
        const meta = (typeof getSongTuningMeta === 'function') ? getSongTuningMeta(nextTun) : { shortLabel: nextTun || 'Padrão' };
        alerts.push({
          warn: true,
          short: meta.shortLabel,
          text: nextTun ? `Mudar afinação → ${meta.shortLabel}` : 'Voltar para afinação Padrão'
        });
      } else if (nextTun) {
        const meta = (typeof getSongTuningMeta === 'function') ? getSongTuningMeta(nextTun) : { shortLabel: nextTun };
        alerts.push({ warn: false, short: meta.shortLabel, text: `Mantém ${meta.shortLabel}` });
      }
      return alerts;
    }

    function renderStageNextBanner() {
      const banner = $('stage-next-banner');
      if (!banner) return;
      if (state.directEditMode || !state.currentPlaylistId) {
        banner.classList.add('view-hidden');
        banner.innerHTML = '';
        return;
      }
      const peek = peekNextStageSong();
      if (!peek || !peek.song) {
        banner.classList.add('view-hidden');
        banner.innerHTML = '';
        return;
      }
      const nextSong = peek.song;
      const alerts = getStagePrepAlerts(nextSong);
      const hasWarn = alerts.some(a => a.warn);
      banner.classList.toggle('has-prep-alert', hasWarn);
      const pillsHtml = alerts.map(a => `
        <span class="stage-prep-pill ${a.warn ? 'is-warn' : ''}">${a.warn ? '⚠ ' : ''}${escapeHtml(a.text)}</span>
      `).join('');
      banner.innerHTML = `
        <div class="stage-next-info">
          <span class="stage-next-kicker">${state.stageMode ? 'Próxima no Modo Palco' : 'Próxima do setlist'}</span>
          <div class="stage-next-title-row">
            <span class="stage-next-title">${escapeHtml(nextSong.title)}</span>
            <span class="stage-next-key">${escapeHtml(nextSong.key || 'C')}</span>
          </div>
          ${nextSong.artist ? `<span class="stage-next-artist">${escapeHtml(nextSong.artist)}</span>` : ''}
          ${pillsHtml ? `<div class="stage-next-alerts">${pillsHtml}</div>` : ''}
        </div>
        <span class="stage-next-go" aria-hidden="true">
          <svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24"><path d="m9 18 6-6-6-6"/></svg>
        </span>
      `;
      banner.classList.remove('view-hidden');
    }

    function stopStageNextCountdown() {
      if (stageNextTimer) {
        clearInterval(stageNextTimer);
        stageNextTimer = null;
      }
      const badge = $('stage-countdown-badge');
      if (badge) badge.classList.remove('visible');
    }

    // === MODO PALCO: SINCRONIZAÇÃO DOS CONTROLES EM FORMATO _| ===
    function syncStageHudBar() {
      const sp = state.stagePrefs || (typeof loadStagePrefs === 'function' ? loadStagePrefs() : { scrollMode: 'padrao' });
      const sMode = sp.scrollMode || 'padrao';
      const playBtn = $('btn-stage-hud-playpause');
      const prevBtn = $('btn-stage-hud-prev');
      const nextBtn = $('btn-stage-hud-next');
      const speedRow = $('stage-hud-speed-row');
      const speedGroup = $('stage-hud-speed-group');
      const speedHudVal = $('stage-hud-speed-val');
      const speedValEl = $('stage-speed-val');
      const speedLabel = (typeof formatScrollSpeedLabel === 'function')
        ? formatScrollSpeedLabel(state.scrollSpeed || 3)
        : String(Number(state.scrollSpeed || 3).toFixed(1));
      if (speedValEl) speedValEl.textContent = speedLabel;
      if (speedHudVal) speedHudVal.textContent = speedLabel;
      if (speedRow) speedRow.classList.toggle('view-hidden', sMode !== 'padrao');
      if (speedGroup) speedGroup.classList.toggle('view-hidden', sMode !== 'padrao');

      const curSong = state.songs.find(s => s.id === state.currentSongId);
      const baseKey = curSong ? (curSong.key || detectKeyFromContent(curSong.content)) : 'C';
      const baseCapo = curSong ? Number(curSong.capo || 0) : 0;

      const sideKeyVal = $('stage-side-key-val');
      if (sideKeyVal) sideKeyVal.textContent = state.liveKey || 'C';
      const keyResetBtn = $('btn-stage-key-reset');
      if (keyResetBtn) {
        const keyChanged = !!(curSong && (state.liveKey || baseKey) !== baseKey);
        keyResetBtn.classList.toggle('view-hidden', !keyChanged);
      }

      const sideCapoVal = $('stage-side-capo-val');
      const capoNum = Number(state.liveCapo || 0);
      if (sideCapoVal) sideCapoVal.textContent = String(capoNum);
      const capoResetBtn = $('btn-stage-capo-reset');
      if (capoResetBtn) {
        const capoChanged = !!(curSong && capoNum !== baseCapo);
        capoResetBtn.classList.toggle('view-hidden', !capoChanged);
      }
      if (playBtn) {
        const active = !!(state.isScrolling || state.micScrollEnabled);
        if (active) {
          playBtn.innerHTML = '<svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>';
          playBtn.setAttribute('aria-label', 'Pausar rolagem');
          playBtn.title = 'Pausar rolagem';
        } else {
          playBtn.innerHTML = '<svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true" style="margin-left:2px;"><path d="M8 5v14l11-7z"/></svg>';
          playBtn.setAttribute('aria-label', 'Iniciar rolagem');
          playBtn.title = 'Iniciar rolagem';
        }
      }
      if (prevBtn && nextBtn) {
        let canPrev = false;
        let canNext = false;
        if (state.currentPlaylistId) {
          const pl = (typeof getPlaylistById === 'function') ? getPlaylistById(state.currentPlaylistId) : state.playlists.find(p => p.id === state.currentPlaylistId);
          if (pl) {
            const validSongs = getPlayablePlaylistSongs(pl);
            canPrev = state.currentPlaylistIndex > 0 || (state.shuffleEnabled && state.shuffleOrder.length > 1 && state.shufflePos > 0);
            canNext = state.shuffleEnabled ? validSongs.length > 1 : state.currentPlaylistIndex < validSongs.length - 1;
          }
        }
        prevBtn.disabled = !canPrev;
        nextBtn.disabled = !canNext;
      }
    }

    function syncPlaylistSettingsModalUI() {
      const plp = state.playlistPrefs || loadPlaylistPrefs();
      const cardLayout = (plp.cardLayout === 'list' || plp.cardLayout === 'compact') ? plp.cardLayout : 'grid';
      const showCover = plp.showCover !== false;
      const rotateCover = plp.rotateCover !== false;
      const showQueueBtn = plp.showQueueBtn !== false;
      const showDuration = plp.showDuration !== false;
      const autoScroll = plp.autoScroll !== false;
      const startDelay = plp.startDelayEnabled !== false;
      const startDelaySec = Math.max(1, Math.min(30, Math.round(Number(plp.startDelaySec) || 5)));
      const autoNext = plp.autoNext !== false;
      const autoNextDelaySec = Number.isFinite(Number(plp.autoNextDelaySec))
        ? Math.max(0, Math.min(60, Math.round(Number(plp.autoNextDelaySec))))
        : 5;
      const autoNextScrollDelay = plp.autoNextScrollDelay !== false;

      const setSw = (id, on) => {
        const el = $(id);
        if (!el) return;
        el.classList.toggle('is-on', !!on);
        el.setAttribute('aria-checked', on ? 'true' : 'false');
      };

      document.querySelectorAll('#pl-cfg-layout-group [data-pl-layout]').forEach(btn => {
        const isAct = btn.dataset.plLayout === cardLayout;
        btn.classList.toggle('active', isAct);
        btn.setAttribute('aria-pressed', isAct ? 'true' : 'false');
      });
      const layoutSub = $('pl-cfg-layout-sub');
      if (layoutSub) {
        if (cardLayout === 'list') layoutSub.textContent = '1 por linha com capa à esquerda, + Fila e Play retangular';
        else if (cardLayout === 'compact') layoutSub.textContent = '1 por linha sem capa para ver mais setlists de uma vez';
        else layoutSub.textContent = '2 cards por linha com capa quadrada, + Fila e Play retangular';
      }
      setSw('btn-pl-cfg-show-cover', showCover);
      setSw('btn-pl-cfg-rotate-cover', rotateCover);
      setSw('btn-pl-cfg-show-queue', showQueueBtn);
      setSw('btn-pl-cfg-show-duration', showDuration);

      const isCompact = cardLayout === 'compact';
      if ($('pl-cfg-show-cover-row')) $('pl-cfg-show-cover-row').classList.toggle('is-disabled', isCompact);
      if ($('pl-cfg-rotate-cover-row')) $('pl-cfg-rotate-cover-row').classList.toggle('is-disabled', isCompact || !showCover);
      if ($('pl-cfg-show-queue-row')) $('pl-cfg-show-queue-row').classList.remove('is-disabled');

      setSw('btn-pl-cfg-autoscroll', autoScroll);
      setSw('btn-pl-cfg-start-delay', startDelay);
      setSw('btn-pl-cfg-autonext', autoNext);
      setSw('btn-pl-cfg-autonext-scroll-delay', autoNextScrollDelay);

      const startSecVal = $('pl-cfg-start-delay-val');
      if (startSecVal) startSecVal.textContent = `${startDelaySec}s`;
      const autoNextVal = $('pl-cfg-autonext-delay-val');
      if (autoNextVal) autoNextVal.textContent = `${autoNextDelaySec}s`;

      const startDelayRow = $('pl-cfg-start-delay-row');
      const startDelaySecRow = $('pl-cfg-start-delay-sec-row');
      const autoNextRow = $('pl-cfg-autonext-row');
      const autoNextDelayRow = $('pl-cfg-autonext-delay-row');
      const autoNextScrollDelayRow = $('pl-cfg-autonext-scroll-delay-row');

      if (startDelayRow) startDelayRow.classList.toggle('is-disabled', !autoScroll);
      if (startDelaySecRow) startDelaySecRow.classList.toggle('is-disabled', !autoScroll || (!startDelay && !(autoNext && autoNextScrollDelay)));
      if (autoNextRow) autoNextRow.classList.toggle('is-disabled', !autoScroll);
      if (autoNextDelayRow) autoNextDelayRow.classList.toggle('is-disabled', !autoScroll || !autoNext);
      if (autoNextScrollDelayRow) autoNextScrollDelayRow.classList.toggle('is-disabled', !autoScroll || !autoNext);

      if ($('btn-pl-cfg-start-delay-down')) $('btn-pl-cfg-start-delay-down').disabled = !autoScroll || startDelaySec <= 1;
      if ($('btn-pl-cfg-start-delay-up')) $('btn-pl-cfg-start-delay-up').disabled = !autoScroll || startDelaySec >= 30;
      if ($('btn-pl-cfg-autonext-delay-down')) $('btn-pl-cfg-autonext-delay-down').disabled = !autoScroll || !autoNext || autoNextDelaySec <= 0;
      if ($('btn-pl-cfg-autonext-delay-up')) $('btn-pl-cfg-autonext-delay-up').disabled = !autoScroll || !autoNext || autoNextDelaySec >= 60;
    }

    function openPlaylistSettingsModal() {
      syncPlaylistSettingsModalUI();
      const modal = $('playlist-settings-modal');
      if (modal) {
        if (typeof cancelHideAnim === 'function') cancelHideAnim(modal);
        const wasOpen = !modal.classList.contains('view-hidden');
        modal.classList.remove('view-hidden');
        if (!wasOpen && typeof pushNav === 'function') pushNav('playlist-settings-modal');
      }
    }

    const PLAY_GEAR_TIP_KEY = 'ciframaster_play_gear_tip_seen_v1';
    function dismissPlayGearFirstUseTip() {
      try { localStorage.setItem(PLAY_GEAR_TIP_KEY, '1'); } catch (e) {}
      ['btn-pl-play-mode-settings', 'btn-queue-play-mode-settings'].forEach((id) => {
        const btn = $(id);
        if (btn) btn.classList.remove('is-first-use-highlight');
      });
      ['pl-play-gear-tip', 'queue-play-gear-tip'].forEach((id) => {
        const el = $(id);
        if (el) el.classList.add('view-hidden');
      });
    }
    function syncPlayGearFirstUseTip() {
      let seen = false;
      try { seen = localStorage.getItem(PLAY_GEAR_TIP_KEY) === '1'; } catch (e) {}
      ['btn-pl-play-mode-settings', 'btn-queue-play-mode-settings'].forEach((id) => {
        const btn = $(id);
        if (btn) btn.classList.toggle('is-first-use-highlight', !seen);
      });
      ['pl-play-gear-tip', 'queue-play-gear-tip'].forEach((id) => {
        const el = $(id);
        if (el) el.classList.toggle('view-hidden', seen);
      });
    }
    window.dismissPlayGearFirstUseTip = dismissPlayGearFirstUseTip;
    window.syncPlayGearFirstUseTip = syncPlayGearFirstUseTip;

    function openPlaylistPlaybackSettingsModal() {
      dismissPlayGearFirstUseTip();
      syncPlaylistSettingsModalUI();
      const modal = $('pl-playback-settings-modal');
      if (modal) {
        if (typeof cancelHideAnim === 'function') cancelHideAnim(modal);
        const wasOpen = !modal.classList.contains('view-hidden');
        modal.classList.remove('view-hidden');
        if (!wasOpen && typeof pushNav === 'function') pushNav('pl-playback-settings-modal');
      }
    }
    function closePlaylistPlaybackSettingsModal(skipHistory) {
      const modal = $('pl-playback-settings-modal');
      const wasOpen = !!(modal && !modal.classList.contains('view-hidden'));
      if (!wasOpen) return;
      if (typeof hideWithAnim === 'function') hideWithAnim(modal, 160);
      else modal.classList.add('view-hidden');
      if (skipHistory !== true && typeof popNav === 'function') popNav('pl-playback-settings-modal');
    }
    window.openPlaylistPlaybackSettingsModal = openPlaylistPlaybackSettingsModal;
    window.closePlaylistPlaybackSettingsModal = closePlaylistPlaybackSettingsModal;

    function syncReaderAddPlBtn() {
      const btn = $('btn-reader-add-pl');
      if (!btn) return;
      const sid = state.currentSongId;
      const inAnyPl = !!(sid && Array.isArray(state.playlists) && state.playlists.some(pl => Array.isArray(pl.songIds) && pl.songIds.includes(sid)));
      const showPlus = !!(sid && !inAnyPl && !state.stageMode);
      btn.classList.toggle('view-hidden', !showPlus);
    }

    function syncReaderFavBtn() {
      const btn = $('btn-reader-fav');
      if (!btn) return;
      const sid = state.currentSongId;
      const isFav = !!(sid && typeof isFavoriteSong === 'function' && isFavoriteSong(sid));
      btn.classList.toggle('is-fav', isFav);
      btn.setAttribute('aria-pressed', isFav ? 'true' : 'false');
      btn.title = isFav ? 'Remover dos favoritos' : 'Adicionar aos favoritos';
      btn.setAttribute('aria-label', isFav ? 'Remover dos favoritos' : 'Adicionar aos favoritos');
    }

    function syncRecentSettingsModalUI() {
      const hp = state.homePrefs || loadHomePrefs();
      const showRecent = hp.showRecent !== false;
      const layout = (hp.recentLayout === 'grid' || hp.recentLayout === 'compact') ? hp.recentLayout : 'list';
      const defCnt = Number(hp.recentDefaultCount) === 2 ? 2 : (Number(hp.recentDefaultCount) === 6 ? 6 : 4);
      const maxLim = Math.max(defCnt, Math.min(20, Math.round(Number(hp.recentExpandedLimit) || 10)));
      const validFilters = ['all', 'songs', 'playlists', 'queues'];
      const recFilter = validFilters.includes(hp.recentFilter)
        ? hp.recentFilter
        : (hp.recentShowCollections === false ? 'songs' : 'all');
      const showMeta = hp.recentShowMeta !== false;

      const setSw = (id, on) => {
        const el = $(id);
        if (!el) return;
        el.classList.toggle('is-on', !!on);
        el.setAttribute('aria-checked', on ? 'true' : 'false');
      };
      setSw('btn-recent-cfg-show', showRecent);
      setSw('btn-recent-cfg-meta', showMeta);

      if ($('recent-cfg-layout-section')) $('recent-cfg-layout-section').classList.toggle('is-disabled', !showRecent);
      if ($('recent-cfg-content-section')) $('recent-cfg-content-section').classList.toggle('is-disabled', !showRecent);

      document.querySelectorAll('#recent-cfg-layout-group [data-recent-layout]').forEach(btn => {
        const isAct = btn.dataset.recentLayout === layout;
        btn.classList.toggle('active', isAct);
        btn.setAttribute('aria-pressed', isAct ? 'true' : 'false');
        btn.disabled = !showRecent;
      });
      const subEl = $('recent-cfg-layout-sub');
      if (subEl) {
        if (layout === 'grid') subEl.textContent = 'Cards em 2 colunas com capa no estilo dos setlists';
        else if (layout === 'compact') subEl.textContent = 'Cards pequenos em 2 colunas para ver mais itens';
        else subEl.textContent = 'Lista limpa em 1 coluna com capa e altura compacta';
      }
      document.querySelectorAll('#recent-cfg-count-group [data-recent-count]').forEach(btn => {
        const isAct = Number(btn.dataset.recentCount) === defCnt;
        btn.classList.toggle('active', isAct);
        btn.setAttribute('aria-pressed', isAct ? 'true' : 'false');
        btn.disabled = !showRecent;
      });
      if ($('recent-cfg-limit-val')) $('recent-cfg-limit-val').textContent = String(maxLim);
      if ($('btn-recent-cfg-limit-down')) $('btn-recent-cfg-limit-down').disabled = !showRecent || maxLim <= defCnt;
      if ($('btn-recent-cfg-limit-up')) $('btn-recent-cfg-limit-up').disabled = !showRecent || maxLim >= 20;

      document.querySelectorAll('#recent-cfg-filter-group [data-recent-filter]').forEach(btn => {
        const isAct = btn.dataset.recentFilter === recFilter;
        btn.classList.toggle('active', isAct);
        btn.setAttribute('aria-pressed', isAct ? 'true' : 'false');
        btn.disabled = !showRecent;
      });
      const filterSub = $('recent-cfg-filter-sub');
      if (filterSub) {
        if (recFilter === 'songs') filterSub.textContent = 'Exibe apenas cifras tocadas recentemente';
        else if (recFilter === 'playlists') filterSub.textContent = 'Exibe apenas setlists tocados recentemente';
        else if (recFilter === 'queues') filterSub.textContent = 'Exibe apenas filas tocadas recentemente';
        else filterSub.textContent = 'Mostra músicas, setlists e filas juntos';
      }
    }

    function openRecentSettingsModal() {
      syncRecentSettingsModalUI();
      const modal = $('recent-settings-modal');
      if (!modal) return;
      if (typeof cancelHideAnim === 'function') cancelHideAnim(modal);
      const wasOpen = !modal.classList.contains('view-hidden');
      modal.classList.remove('view-hidden');
      if (!wasOpen && typeof pushNav === 'function') pushNav('recent-settings-modal');
    }

    function closeRecentSettingsModal(skipHistory) {
      const modal = $('recent-settings-modal');
      const wasOpen = !!(modal && !modal.classList.contains('view-hidden'));
      if (!wasOpen) return;
      if (typeof hideWithAnim === 'function') hideWithAnim(modal, 160);
      else modal.classList.add('view-hidden');
      if (skipHistory !== true && typeof popNav === 'function') popNav('recent-settings-modal');
    }

    function closePlaylistSettingsModal(skipHistory) {
      const modal = $('playlist-settings-modal');
      const wasOpen = !!(modal && !modal.classList.contains('view-hidden'));
      if (!wasOpen) return;
      if (typeof hideWithAnim === 'function') hideWithAnim(modal, 170);
      else modal.classList.add('view-hidden');
      if (skipHistory !== true && typeof popNav === 'function') popNav('playlist-settings-modal');
    }

    function startStageNextCountdown() {
      const plp = state.playlistPrefs || loadPlaylistPrefs();
      const allowedByStage = !!state.stageMode;
      const allowedByPl = !!(state.currentPlaylistId && plp.autoNext !== false);
      if (!allowedByStage && !allowedByPl) return false;
      if (stageNextTimer) return true;
      const target = getNextStageTrackTarget();
      if (!target) return false;

      const advanceNow = () => {
        const freshTarget = getNextStageTrackTarget();
        if (!freshTarget) {
          stopAutoScroll();
          return;
        }
        if (freshTarget.mode === 'shuffle') {
          const nextIdx = getNextShuffleIndex(freshTarget.validSongs.length);
          if (nextIdx !== -1 && freshTarget.validSongs[nextIdx]) {
            showToast(`Aleatório → ${freshTarget.validSongs[nextIdx].title}`);
            goToPlaylistTrack(nextIdx, true, { isAutoNext: true });
          }
        } else {
          if (freshTarget.validSongs[freshTarget.nextIdx]) {
            showToast(`Próxima → ${freshTarget.validSongs[freshTarget.nextIdx].title}`);
          }
          goToPlaylistTrack(freshTarget.nextIdx, false, { isAutoNext: true });
        }
        syncScrollPopPlaylistNav();
      };

      const spStage = state.stagePrefs || (typeof loadStagePrefs === 'function' ? loadStagePrefs() : { nextSongDelaySec: 5, showNextPrepAlert: true });
      const delaySec = allowedByStage
        ? Math.max(0, Math.min(30, parseInt(spStage.nextSongDelaySec, 10) || 0))
        : (Number.isFinite(Number(plp.autoNextDelaySec)) ? Math.max(0, Math.min(60, Math.round(Number(plp.autoNextDelaySec)))) : 5);

      if (delaySec <= 0) {
        advanceNow();
        return true;
      }

      const badge = $('stage-countdown-badge');
      const numEl = $('stage-countdown-num');
      const lblEl = $('stage-countdown-label');
      const alertEl = $('stage-countdown-alert');
      if (!badge || !numEl) return false;

      const peek = peekNextStageSong();
      if (lblEl) {
        lblEl.textContent = (peek && peek.song)
          ? `Próxima: ${peek.song.title}`
          : 'Próxima em';
      }
      if (alertEl) {
        const allowPrepAlert = !state.stageMode || (spStage.showNextPrepAlert !== false);
        const warns = (allowPrepAlert && peek && peek.song) ? getStagePrepAlerts(peek.song).filter(a => a.warn) : [];
        if (warns.length) {
          alertEl.textContent = '⚠ ' + warns.map(w => w.short).join(' · ');
          alertEl.classList.remove('view-hidden');
          if (state.stageMode && state.stageVibratePrep && navigator.vibrate) {
            try { navigator.vibrate([60, 80, 60]); } catch (e) {}
          }
        } else {
          alertEl.textContent = '';
          alertEl.classList.add('view-hidden');
        }
      }

      let remaining = delaySec;
      numEl.textContent = `${remaining}s`;
      badge.classList.add('visible');
      syncCountdownBadgePosition();

      stageNextTimer = setInterval(() => {
        const curPlp = state.playlistPrefs || loadPlaylistPrefs();
        const stillAllowed = !!state.stageMode || !!(state.currentPlaylistId && curPlp.autoNext !== false);
        if (!stillAllowed || $('reader-view').classList.contains('view-hidden')) {
          stopStageNextCountdown();
          return;
        }
        remaining--;
        if (remaining > 0) {
          numEl.textContent = `${remaining}s`;
        } else {
          stopStageNextCountdown();
          advanceNow();
        }
      }, 1000);
      return true;
    }

    function normalizeScrollSpeedPct(val, isPct) {
      const num = parseFloat(String(val).replace(',', '.'));
      if (!Number.isFinite(num)) return 30;
      const converted = (!isPct && num > 0 && num <= 10) ? Math.round(num * 10) : Math.round(num);
      return Math.max(2, Math.min(100, converted));
    }

    function formatScrollSpeedLabel(val) {
      const pct = Math.max(2, Math.min(100, Math.round(Number(val) || 30)));
      return pct + '%';
    }

    function getScrollPxPerFrame(speedVal) {
      const pct = Math.max(2, Math.min(100, Number(speedVal) || 30));
      const t = (pct - 2) / 98;
      const interp = 0.05 + 2.15 * Math.pow(t, 1.65);
      const curFont = (typeof getActiveReaderFontSize === 'function') ? getActiveReaderFontSize() : (state.fontSize || 17);
      const fontRatio = Math.max(0.7, Math.min(1.55, curFont / 17));
      return interp * fontRatio;
    }

    function pxPerSecToScrollPct(targetPxPerSec) {
      const targetPxPerFrame = Math.max(0, Number(targetPxPerSec) || 0) / 60;
      const curFont = (typeof getActiveReaderFontSize === 'function') ? getActiveReaderFontSize() : (state.fontSize || 17);
      const fontRatio = Math.max(0.7, Math.min(1.55, curFont / 17));
      const baseNeeded = targetPxPerFrame / fontRatio;
      const norm = Math.max(0, Math.min(1, (baseNeeded - 0.05) / 2.15));
      const t = Math.pow(norm, 1 / 1.65);
      return Math.max(2, Math.min(100, Math.round(2 + t * 98)));
    }

    function paceFactorToScrollPct(paceFactor, basePxPerSec) {
      const pf = Math.max(0.4, Math.min(2.5, Number(paceFactor) || 1));
      return pxPerSecToScrollPct((Number(basePxPerSec) || 12) * pf);
    }

    function estimateFallbackBpmByStyle(style) {
      const s = String(style || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      if (s.includes('adoracao')) return 72;
      if (s.includes('gospel') || s.includes('louvor')) return 76;
      if (s.includes('reggae')) return 78;
      if (s.includes('blues')) return 84;
      if (s.includes('mpb')) return 88;
      if (s.includes('modao')) return 88;
      if (s.includes('sertanejo')) return 94;
      if (s.includes('pagode')) return 94;
      if (s.includes('samba')) return 96;
      if (s.includes('folk')) return 98;
      if (s.includes('country')) return 104;
      if (s.includes('pop rock')) return 118;
      if (s.includes('pop')) return 112;
      if (s.includes('forro')) return 116;
      if (s.includes('rock')) return 122;
      if (s.includes('bossa')) return 124;
      if (s.includes('axe')) return 126;
      return 96;
    }

    const _bpmLookupInFlight = new Set();
    const _songMetaChecked = new Set();

    function ensureSongHasBpm(song) {
      if (!song || !song.id) return;
      const existingBpm = (typeof getSongBpm === 'function')
        ? getSongBpm(song)
        : (Number(song.bpm) >= 30 && Number(song.bpm) <= 240 ? Math.round(Number(song.bpm)) : 0);
      const existingDur = (typeof parseDurationToSec === 'function') ? parseDurationToSec(song.duration) : 0;
      const timingDur = (song.scrollTiming && song.scrollTiming.durationSource !== 'estimated' && Number(song.scrollTiming.durationSec) >= 30)
        ? Math.round(Number(song.scrollTiming.durationSec))
        : 0;
      const hasKnownDur = existingDur >= 30 || timingDur >= 30;
      const hasKnownBpm = existingBpm >= 30 && existingBpm <= 240;

      if (hasKnownBpm && hasKnownDur) return;
      if (_bpmLookupInFlight.has(song.id) || _songMetaChecked.has(song.id)) return;
      _bpmLookupInFlight.add(song.id);

      const q = new URLSearchParams({
        title: song.title || '',
        artist: song.artist || '',
        style: song.style || ''
      });
      fetch(`/api/bpm?${q.toString()}`)
        .then(r => (r.ok ? r.json() : null))
        .then(data => {
          _songMetaChecked.add(song.id);
          const target = state.songs.find(s => s.id === song.id);
          if (!target) return;
          let changed = false;

          if (!hasKnownBpm) {
            const b = data && Number.isFinite(Number(data.bpm)) ? Math.round(Number(data.bpm)) : 0;
            target.bpm = (b >= 30 && b <= 240) ? b : estimateFallbackBpmByStyle(target.style);
            changed = true;
          }

          const ds = data && Number.isFinite(Number(data.duration_sec)) ? Math.round(Number(data.duration_sec)) : 0;
          if (ds >= 30 && ds <= 1800) {
            if (!target.duration) {
              target.duration = `${Math.floor(ds / 60)}:${String(ds % 60).padStart(2, '0')}`;
              changed = true;
            }
            if (typeof isScrollSuggestionEnabled === 'function' && isScrollSuggestionEnabled()) {
              const prevTiming = (typeof normalizeScrollTiming === 'function')
                ? normalizeScrollTiming(target.scrollTiming, target)
                : { durationSec: 0, durationSource: 'estimated', introDelaySec: 0, paceFactor: 1, sectionPaces: {}, learnedSamples: 0, anchors: [] };
              if (prevTiming.durationSource === 'estimated' || !prevTiming.durationSec) {
                target.scrollTiming = Object.assign({}, prevTiming, {
                  durationSec: ds,
                  durationSource: (data && data.duration_source === 'html') ? 'html' : 'deezer'
                });
                changed = true;
              }
            }
          }

          if (changed) {
            if (typeof touchSong === 'function') touchSong(target);
            saveData();
            if (state.currentSongId === target.id) {
              renderReaderSongMetaBar(target);
              if (typeof syncMetronomeWithCurrentSong === 'function') syncMetronomeWithCurrentSong(target);
              if (typeof isScrollSuggestionEnabled === 'function' && isScrollSuggestionEnabled() && !state.isScrolling) {
                const sugNow = computeSuggestedScrollSpeed();
                if (sugNow && Number.isFinite(sugNow.pct)) {
                  setScrollSpeedDisplayOnly(sugNow.pct);
                }
              } else if (typeof isScrollSuggestionEnabled === 'function' && isScrollSuggestionEnabled() && state.isScrolling) {
                state._scrollTimelineDirty = true;
              }
              syncScrollSpeedSuggestionUI();
            }
          }
        })
        .catch(() => {
          const target = state.songs.find(s => s.id === song.id);
          if (!target || target.bpm) return;
          target.bpm = estimateFallbackBpmByStyle(target.style);
          if (typeof touchSong === 'function') touchSong(target);
          saveData();
          if (state.currentSongId === target.id) {
            renderReaderSongMetaBar(target);
            if (typeof syncMetronomeWithCurrentSong === 'function') syncMetronomeWithCurrentSong(target);
            syncScrollSpeedSuggestionUI();
          }
        })
        .finally(() => {
          _bpmLookupInFlight.delete(song.id);
        });
    }

    function getFixedScrollStartAnchorPx(area) {
      const h = (area && area.clientHeight) ? area.clientHeight : (window.innerHeight || 700);
      const padTop = area ? (parseFloat(getComputedStyle(area).paddingTop) || 0) : 0;
      return Math.max(padTop + 18, Math.round(h * 0.44));
    }

    function getFirstPlayableBlockScrollTop() {
      const area = $('reader-scroll-area');
      const cifraEl = $('cifra-content');
      if (!area || !cifraEl) return 0;
      const areaRect = area.getBoundingClientRect();
      const baseScroll = area.scrollTop + (state.scrollAccumulator || 0);
      const blocks = cifraEl.querySelectorAll('.cifra-row-block');
      for (const blk of blocks) {
        const kind = blk.dataset.lineKind || '';
        const txt = (blk.textContent || '').trim();
        if (!txt || kind === 'empty' || kind === 'chord-slot') continue;
        if (kind === 'section' && blk.querySelectorAll('.chord-clickable').length === 0) continue;
        if (kind !== 'chord' && isNonSungSectionLabelText(txt)) continue;
        const r = blk.getBoundingClientRect();
        if (r.height <= 0) continue;
        const blockTop = (r.top - areaRect.top) + baseScroll;
        const fixedAnchorY = getFixedScrollStartAnchorPx(area);
        return Math.max(0, Math.round(blockTop - fixedAnchorY));
      }
      return 0;
    }

    function isTabLineText(text) {
      return /^[eEBGDAa]?\s*\|[-0-9hHpPb/\\~xX|()^sS ]{6,}$/.test(String(text || '').trim());
    }

    function isInstrumentalSectionLabel(text) {
      const t = String(text || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      return /\b(intro|introducao|solo|interludio|interlude|riff|tab|tablatura|dedilhado|final|outro|instrumental)\b/.test(t);
    }

    function isNonSungSectionLabelText(text) {
      const raw = String(text || '').trim();
      if (!raw) return true;
      if (/^\[[^\]]+\]$/.test(raw)) return true;
      if (isTabLineText(raw)) return true;
      const t = raw.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .replace(/^[\(\[\s\-–—•*]+/, '')
        .replace(/[\)\]\s:\-–—.•*]+$/, '')
        .replace(/\s*\(?\s*\d+\s*x\s*\)?\s*$/i, '')
        .trim();
      if (!t) return true;
      return /^(intro|introducao|primeira parte|segunda parte|terceira parte|quarta parte|quinta parte|[1-5][aªº]?\s*parte|parte\s*[1-5]|pre[\s-]*refrao(\s*\d+)?|refrao(\s*(final|\d+))?|pos[\s-]*refrao|ponte|bridge|solo(\s*(final|\d+|de\s+\w+))?|final|outro|encerramento|verso(\s*\d+)?|estrofe(\s*\d+)?|interludio|interlude|riff(\s*\d+)?|tab|tablatura|dedilhado|base|passagem|virada|repete|bis|\d+x)$/.test(t);
    }

    function countPortugueseSyllables(text) {
      const clean = String(text || '')
        .replace(/\(\s*\d+\s*x\s*\)/gi, ' ')
        .replace(/[^a-zA-ZÀ-ÿ\s]/g, ' ')
        .trim();
      if (!clean) return 0;
      const words = clean.split(/\s+/).filter(Boolean);
      let total = 0;
      for (const w of words) {
        const groups = w.match(/[aáàâãeéêiíoóôõuúüy]+/gi);
        total += Math.max(1, groups ? groups.length : 1);
      }
      return total;
    }

    function smoothNormalizeBpm(bpm) {
      const b = Math.max(30, Math.min(240, Number(bpm) || 96));
      if (b < 75) {
        const blend = Math.max(0, Math.min(1, (75 - b) / 20));
        return b * (1 + 0.42 * blend);
      }
      if (b > 140) {
        const blend = Math.max(0, Math.min(1, (b - 140) / 35));
        return b * (1 - 0.28 * blend);
      }
      return b;
    }

    function parseSectionIdentity(rawText) {
      const cleanedRaw = String(rawText || '').trim();
      if (!cleanedRaw) return null;
      const bracketMatch = cleanedRaw.match(/^\s*\[([^\]]+)\]/);
      const source = bracketMatch ? bracketMatch[1].trim() : cleanedRaw;
      const norm = source.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .replace(/^[\(\[\s\-–—•*]+/, '')
        .replace(/[\)\]\s:\-–—.•*]+$/, '')
        .replace(/\s*\(?\s*\d+\s*x\s*\)?\s*$/i, '')
        .replace(/\s+/g, ' ')
        .trim();
      if (!norm) return null;

      if (/^(intro|introducao)(\b|\s)/.test(norm)) return { key: 'intro', label: 'Intro' };
      if (/^(pre[\s-]*refrao)(\s*\d+)?$/.test(norm)) {
        const num = norm.match(/(\d+)$/);
        return { key: num ? `pre-refrao-${num[1]}` : 'pre-refrao', label: num ? `Pré-Refrão ${num[1]}` : 'Pré-Refrão' };
      }
      if (/^refrao\s*final$/.test(norm)) return { key: 'refrao-final', label: 'Refrão Final' };
      if (/^(pos[\s-]*refrao)$/.test(norm)) return { key: 'pos-refrao', label: 'Pós-Refrão' };
      if (/^refrao(\s*\d+)?$/.test(norm)) {
        const num = norm.match(/(\d+)$/);
        return { key: num ? `refrao-${num[1]}` : 'refrao', label: num ? `Refrão ${num[1]}` : 'Refrão' };
      }
      if (/^(primeira parte|1[aªº]?\s*parte|parte\s*1)$/.test(norm)) return { key: 'primeira-parte', label: 'Primeira Parte' };
      if (/^(segunda parte|2[aªº]?\s*parte|parte\s*2)$/.test(norm)) return { key: 'segunda-parte', label: 'Segunda Parte' };
      if (/^(terceira parte|3[aªº]?\s*parte|parte\s*3)$/.test(norm)) return { key: 'terceira-parte', label: 'Terceira Parte' };
      if (/^(quarta parte|4[aªº]?\s*parte|parte\s*4)$/.test(norm)) return { key: 'quarta-parte', label: 'Quarta Parte' };
      if (/^(quinta parte|5[aªº]?\s*parte|parte\s*5)$/.test(norm)) return { key: 'quinta-parte', label: 'Quinta Parte' };
      if (/^(ponte|bridge)(\s*\d+)?$/.test(norm)) {
        const num = norm.match(/(\d+)$/);
        return { key: num ? `ponte-${num[1]}` : 'ponte', label: num ? `Ponte ${num[1]}` : 'Ponte' };
      }
      if (/^(solo)(\b|\s)/.test(norm)) {
        const num = norm.match(/(\d+)$/);
        return { key: num ? `solo-${num[1]}` : 'solo', label: num ? `Solo ${num[1]}` : 'Solo' };
      }
      if (/^(interludio|interlude)(\b|\s)/.test(norm)) return { key: 'interludio', label: 'Interlúdio' };
      if (/^(final|outro|encerramento)(\b|\s)/.test(norm)) return { key: 'final', label: 'Final' };
      const versoMatch = norm.match(/^(verso|estrofe)\s*(\d+)?$/);
      if (versoMatch) {
        const n = versoMatch[2] || '1';
        return { key: `verso-${n}`, label: `Verso ${n}` };
      }
      const slug = norm.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 36);
      if (!slug) return null;
      const pretty = source.replace(/^[\[\(\s]+|[\]\)\s:]+$/g, '').slice(0, 28) || 'Seção';
      return { key: slug, label: pretty };
    }

    function buildScrollTimeline() {
      const song = state.songs.find(s => s.id === state.currentSongId);
      const area = $('reader-scroll-area');
      const cifraEl = $('cifra-content');
      if (!song || !area || !cifraEl) return null;

      const maxScroll = Math.max(0, area.scrollHeight - area.clientHeight);
      if (maxScroll < 30) return null;

      const areaRect = area.getBoundingClientRect();
      const baseScroll = area.scrollTop + (state.scrollAccumulator || 0);
      const focusAnchorY = getFixedScrollStartAnchorPx(area);

      const songBpm = (typeof getSongBpm === 'function')
        ? getSongBpm(song)
        : (Number(song.bpm) >= 30 && Number(song.bpm) <= 240 ? Math.round(Number(song.bpm)) : 0);
      const liveMetroBpm = (typeof metronomeState !== 'undefined' && Number(metronomeState.bpm) >= 30 && Number(metronomeState.bpm) <= 240)
        ? Math.round(Number(metronomeState.bpm))
        : 0;
      const bpm = songBpm || liveMetroBpm || estimateFallbackBpmByStyle(song.style);

      const blocks = Array.from(cifraEl.querySelectorAll('.cifra-row-block'));
      const rawItems = [];
      let inInstrumentalSection = false;
      let hasExplicitSection = false;
      let implicitStanzaNum = 1;
      let sawContentInStanza = false;
      let curSectionKey = 'estrofe-1';
      let curSectionLabel = 'Estrofe 1';
      let curSectionInstId = 0;
      const sectionLabels = { 'estrofe-1': 'Estrofe 1' };
      const sectionInstances = {
        0: { instId: 0, key: 'estrofe-1', label: 'Estrofe 1', firstBlk: null, lastBlk: null, headerBlk: null }
      };

      const startSectionInstance = (sec, headerBlk) => {
        if (!sec || !sec.key) return;
        const curInst = sectionInstances[curSectionInstId];
        // Reutiliza o slot inicial 0 se ainda não recebeu nenhum conteúdo
        if (curSectionInstId === 0 && curInst && !curInst.firstBlk && !curInst.headerBlk) {
          curInst.key = sec.key;
          curInst.label = sec.label || sec.key;
          curInst.headerBlk = headerBlk || null;
          if (headerBlk) {
            curInst.firstBlk = headerBlk;
            curInst.lastBlk = headerBlk;
          }
        } else {
          curSectionInstId++;
          sectionInstances[curSectionInstId] = {
            instId: curSectionInstId,
            key: sec.key,
            label: sec.label || sec.key,
            firstBlk: headerBlk || null,
            lastBlk: headerBlk || null,
            headerBlk: headerBlk || null
          };
        }
        curSectionKey = sec.key;
        curSectionLabel = sec.label || sec.key;
        sectionLabels[curSectionKey] = curSectionLabel;
      };

      const attachBlockToCurrentSection = (blk) => {
        const inst = sectionInstances[curSectionInstId];
        if (!inst || !blk) return;
        if (!inst.firstBlk) inst.firstBlk = blk;
        inst.lastBlk = blk;
      };

      for (const blk of blocks) {
        const r = blk.getBoundingClientRect();
        if (r.height <= 0) continue;
        const top = (r.top - areaRect.top) + baseScroll;
        const bottom = top + r.height;
        const kind = blk.dataset.lineKind || '';
        const rawLine = parseInt(blk.dataset.rawLine || '-1', 10);
        const txt = (blk.textContent || '').trim();
        const chordCount = blk.querySelectorAll('.chord-clickable').length;

        if (kind === 'empty' || kind === 'chord-slot' || !txt) {
          inInstrumentalSection = false;
          if (!hasExplicitSection && sawContentInStanza) {
            implicitStanzaNum++;
            sawContentInStanza = false;
            startSectionInstance({ key: `estrofe-${implicitStanzaNum}`, label: `Estrofe ${implicitStanzaNum}` }, null);
          }
          rawItems.push({ type: 'gap', top, bottom, rawLine, txt: '', sectionKey: curSectionKey, sectionLabel: curSectionLabel, sectionInstId: curSectionInstId });
          continue;
        }
        if (isTabLineText(txt)) {
          sawContentInStanza = true;
          attachBlockToCurrentSection(blk);
          rawItems.push({ type: 'tab', top, bottom, rawLine, txt, frets: (txt.match(/\d+/g) || []).length, sectionKey: curSectionKey, sectionLabel: curSectionLabel, sectionInstId: curSectionInstId });
          continue;
        }
        if (kind === 'section') {
          const parsedSec = parseSectionIdentity(txt);
          if (parsedSec) {
            hasExplicitSection = true;
            startSectionInstance(parsedSec, blk);
          } else {
            attachBlockToCurrentSection(blk);
          }
          const isInst = isInstrumentalSectionLabel(txt);
          inInstrumentalSection = isInst;
          if (chordCount > 0) {
            sawContentInStanza = true;
            attachBlockToCurrentSection(blk);
            rawItems.push({ type: 'inst-chord', top, bottom, rawLine, txt, chords: chordCount, isIntro: /\bintro/i.test(txt), sectionKey: curSectionKey, sectionLabel: curSectionLabel, sectionInstId: curSectionInstId });
          } else {
            rawItems.push({ type: 'gap', top, bottom, rawLine, txt, isSectionGap: true, sectionKey: curSectionKey, sectionLabel: curSectionLabel, sectionInstId: curSectionInstId });
          }
          continue;
        }
        if (kind === 'chord') {
          const inlineSecMatch = txt.match(/^\s*\[([^\]]+)\]/);
          if (inlineSecMatch) {
            const parsedSec = parseSectionIdentity(`[${inlineSecMatch[1]}]`);
            if (parsedSec) {
              hasExplicitSection = true;
              startSectionInstance(parsedSec, blk);
            }
            if (isInstrumentalSectionLabel(inlineSecMatch[1])) {
              inInstrumentalSection = true;
            }
          }
          if (chordCount === 0) {
            rawItems.push({ type: 'gap', top, bottom, rawLine, txt, sectionKey: curSectionKey, sectionLabel: curSectionLabel, sectionInstId: curSectionInstId });
          } else {
            sawContentInStanza = true;
            attachBlockToCurrentSection(blk);
            rawItems.push({ type: 'chord', top, bottom, rawLine, txt, chords: chordCount, isInstHint: inInstrumentalSection, sectionKey: curSectionKey, sectionLabel: curSectionLabel, sectionInstId: curSectionInstId });
          }
          continue;
        }
        if (isNonSungSectionLabelText(txt)) {
          const parsedSec = parseSectionIdentity(txt);
          if (parsedSec) {
            hasExplicitSection = true;
            startSectionInstance(parsedSec, blk);
          } else {
            attachBlockToCurrentSection(blk);
          }
          inInstrumentalSection = isInstrumentalSectionLabel(txt);
          rawItems.push({ type: 'gap', top, bottom, rawLine, txt, isSectionGap: true, sectionKey: curSectionKey, sectionLabel: curSectionLabel, sectionInstId: curSectionInstId });
          continue;
        }

        inInstrumentalSection = false;
        sawContentInStanza = true;
        attachBlockToCurrentSection(blk);
        const words = txt.split(/\s+/).filter(Boolean).length;
        const syllables = countPortugueseSyllables(txt);
        const repeatMult = /\(\s*2\s*x\s*\)|\b2x\b/i.test(txt) ? 1.85 : 1;
        rawItems.push({ type: 'lyric', top, bottom, rawLine, txt, words, syllables, repeatMult, sectionKey: curSectionKey, sectionLabel: curSectionLabel, sectionInstId: curSectionInstId });
      }

      const units = [];
      let hasIntroBlock = false;
      let pendingGapKind = '';

      for (let i = 0; i < rawItems.length; i++) {
        const cur = rawItems[i];
        if (cur.type === 'gap') {
          if (units.length > 0) {
            pendingGapKind = cur.isSectionGap ? 'section' : (pendingGapKind || 'empty');
          }
          continue;
        }

        if (cur.type === 'tab') {
          let j = i;
          let totalFrets = 0;
          let bottom = cur.bottom;
          while (j < rawItems.length && rawItems[j].type === 'tab') {
            totalFrets += rawItems[j].frets;
            bottom = rawItems[j].bottom;
            j++;
          }
          const tabBeats = Math.max(6, Math.min(20, 4 + totalFrets * 0.45));
          units.push({
            top: cur.top,
            bottom,
            rawLine: cur.rawLine,
            sectionKey: cur.sectionKey,
            sectionLabel: cur.sectionLabel,
            sectionInstId: cur.sectionInstId,
            syllables: 0,
            chords: 0,
            repeatMult: 1,
            beats: tabBeats,
            gapBeforeKind: pendingGapKind,
            isInstrumental: true
          });
          pendingGapKind = '';
          i = j - 1;
          continue;
        }

        if (cur.type === 'inst-chord') {
          if (cur.isIntro || units.length === 0) hasIntroBlock = true;
          units.push({
            top: cur.top,
            bottom: cur.bottom,
            rawLine: cur.rawLine,
            sectionKey: cur.sectionKey,
            sectionLabel: cur.sectionLabel,
            sectionInstId: cur.sectionInstId,
            syllables: 0,
            chords: cur.chords,
            repeatMult: 1,
            beats: Math.max(4, cur.chords * 3.5),
            gapBeforeKind: pendingGapKind,
            isInstrumental: true
          });
          pendingGapKind = '';
          continue;
        }

        if (cur.type === 'chord') {
          const next = rawItems[i + 1];
          if (next && next.type === 'lyric' && !cur.isInstHint) {
            const beats = Math.max(2.6, (next.syllables * 0.36) + (cur.chords * 1.15) + 1.1) * next.repeatMult;
            units.push({
              top: cur.top,
              bottom: next.bottom,
              rawLine: next.rawLine >= 0 ? next.rawLine : cur.rawLine,
              sectionKey: next.sectionKey || cur.sectionKey,
              sectionLabel: next.sectionLabel || cur.sectionLabel,
              sectionInstId: Number.isInteger(next.sectionInstId) ? next.sectionInstId : cur.sectionInstId,
              syllables: next.syllables,
              chords: cur.chords,
              repeatMult: next.repeatMult,
              beats,
              gapBeforeKind: pendingGapKind,
              isInstrumental: false
            });
            pendingGapKind = '';
            i++;
            continue;
          }
          if (units.length === 0) hasIntroBlock = true;
          units.push({
            top: cur.top,
            bottom: cur.bottom,
            rawLine: cur.rawLine,
            sectionKey: cur.sectionKey,
            sectionLabel: cur.sectionLabel,
            sectionInstId: cur.sectionInstId,
            syllables: 0,
            chords: cur.chords,
            repeatMult: 1,
            beats: Math.max(4, cur.chords * 3.5),
            gapBeforeKind: pendingGapKind,
            isInstrumental: true
          });
          pendingGapKind = '';
          continue;
        }

        if (cur.type === 'lyric') {
          const beats = Math.max(2.0, (cur.syllables * 0.38) + 0.9) * cur.repeatMult;
          units.push({
            top: cur.top,
            bottom: cur.bottom,
            rawLine: cur.rawLine,
            sectionKey: cur.sectionKey,
            sectionLabel: cur.sectionLabel,
            sectionInstId: cur.sectionInstId,
            syllables: cur.syllables,
            chords: 0,
            repeatMult: cur.repeatMult,
            beats,
            gapBeforeKind: pendingGapKind,
            isInstrumental: false
          });
          pendingGapKind = '';
        }
      }

      if (units.length < 2) return null;

      // Agrupa pedaços quebrados da mesma linha lógica (mesmo data-raw-line) para não inflar o tempo total
      let logicalUnitCount = 0;
      for (let i = 0; i < units.length; ) {
        let j = i + 1;
        if (!units[i].isInstrumental && units[i].rawLine >= 0) {
          while (j < units.length && !units[j].isInstrumental && units[j].rawLine === units[i].rawLine) {
            j++;
          }
        }
        logicalUnitCount++;
        if (j - i > 1) {
          let sumSyl = 0, sumCh = 0, maxRep = 1;
          for (let k = i; k < j; k++) {
            sumSyl += units[k].syllables || 0;
            sumCh += units[k].chords || 0;
            maxRep = Math.max(maxRep, units[k].repeatMult || 1);
          }
          const combinedBeats = Math.max(2.6, (sumSyl * 0.36) + (sumCh * 1.15) + 1.1) * maxRep;
          let sumW = 0;
          const weights = [];
          for (let k = i; k < j; k++) {
            const w = Math.max(2.0, (units[k].syllables || 0) + (units[k].chords || 0) * 1.5);
            weights.push(w);
            sumW += w;
          }
          for (let k = i; k < j; k++) {
            units[k].beats = combinedBeats * (weights[k - i] / Math.max(1, sumW));
          }
        }
        i = j;
      }

      const timing = (typeof normalizeScrollTiming === 'function' && song.scrollTiming)
        ? normalizeScrollTiming(song.scrollTiming, song)
        : { durationSec: 0, durationSource: 'estimated', introDelaySec: 0, paceFactor: 1, sectionPaces: {}, learnedSamples: 0, anchors: [] };

      const explicitDur = (timing.durationSec >= 30 && timing.durationSource !== 'estimated')
        ? timing.durationSec
        : ((typeof parseDurationToSec === 'function') ? parseDurationToSec(song.duration) : 0);

      const totalBeats = units.reduce((acc, u) => acc + u.beats, 0);
      const effBpm = smoothNormalizeBpm(bpm);
      const estSecFromBeats = Math.max(30, Math.min(540, Math.round((totalBeats * 60) / effBpm)));

      let durationSec;
      let durationSource = 'estimated';
      if ((timing.durationSource === 'calibrated' || timing.durationSource === 'manual') && timing.durationSec >= 25) {
        durationSec = timing.durationSec;
        durationSource = timing.durationSource;
      } else if (explicitDur >= 30 && explicitDur <= 1800) {
        const activeExplicit = Math.max(25, Math.round(explicitDur * (hasIntroBlock ? 0.94 : 0.88)));
        const secPerLogicalUnit = activeExplicit / Math.max(1, logicalUnitCount);
        if (logicalUnitCount <= 24 && secPerLogicalUnit > 8.5) {
          durationSec = Math.max(25, Math.round(Math.min(activeExplicit, Math.max(estSecFromBeats * 1.08, logicalUnitCount * 5.2))));
          durationSource = 'estimated';
        } else {
          durationSec = activeExplicit;
          durationSource = timing.durationSource || 'deezer';
        }
      } else {
        durationSec = estSecFromBeats;
        durationSource = 'estimated';
      }

      // Constrói segmentos em coordenadas REAIS do documento (sem clampY para 0),
      // evitando esmagar as primeiras linhas acima da faixa central (o que desacelerava 10%–25%
      // e deslocava a leitura em relação ao início real após os 5 segundos do Play).
      const segments = [];
      const secPerBeatInit = durationSec / Math.max(1, totalBeats);
      const rawContentSpanPx = Math.max(24, units[units.length - 1].bottom - units[0].top);

      for (let i = 0; i < units.length; i++) {
        const u = units[i];
        const y0 = u.top;
        const y1 = u.bottom;
        const prevEnd = segments.length > 0 ? segments[segments.length - 1].y1 : y0;
        const gapDy = y0 - prevEnd;

        if (segments.length > 0 && gapDy > 18) {
          segments.push({
            y0: prevEnd,
            y1: y0,
            rawDur: Math.max(0.25, gapDy / Math.max(8, (rawContentSpanPx / Math.max(15, durationSec)) * 1.65)),
            kind: 'gap',
            rawLine: u.rawLine,
            sectionKey: u.sectionKey,
            sectionLabel: u.sectionLabel,
            sectionInstId: u.sectionInstId
          });
        }

        const segStart = segments.length > 0 ? segments[segments.length - 1].y1 : y0;
        const segEnd = Math.max(segStart, y1);
        segments.push({
          y0: segStart,
          y1: segEnd,
          rawDur: Math.max(0.4, u.beats * secPerBeatInit),
          kind: u.isInstrumental ? 'inst' : 'lyric',
          rawLine: u.rawLine,
          sectionKey: u.sectionKey,
          sectionLabel: u.sectionLabel,
          sectionInstId: u.sectionInstId
        });
      }

      const startY = segments[0].y0; // firstDocY (linha 1 real da música no documento)
      const endY = segments[segments.length - 1].y1; // lastDocY (fim da última linha real)
      const totalTravelPx = Math.max(0, endY - startY);
      if (totalTravelPx < 24) return null;

      // Alinhamento real entre scrollTop inicial e a 1ª linha da música (t = 0 ao fim da contagem de 5s)
      const initialScrollTop = Math.max(0, Math.min(maxScroll, Math.round(startY - focusAnchorY)));
      const readAnchorY = startY - initialScrollTop;

      const v0 = totalTravelPx / Math.max(15, durationSec);
      const stepPx = 16;
      const sampleCount = Math.max(2, Math.ceil(totalTravelPx / stepPx) + 1);
      let rawSpeedProfile = new Float64Array(sampleCount);
      const sectionAtSample = new Array(sampleCount);
      const sectionInstAtSample = new Array(sampleCount);

      let segCursor = 0;
      for (let idx = 0; idx < sampleCount; idx++) {
        const y = Math.min(endY, startY + idx * stepPx);
        while (segCursor < segments.length - 1 && y > segments[segCursor].y1) {
          segCursor++;
        }
        const seg = segments[segCursor];
        sectionAtSample[idx] = seg.sectionKey || 'estrofe-1';
        sectionInstAtSample[idx] = Number.isInteger(seg.sectionInstId) ? seg.sectionInstId : 0;
        const dy = Math.max(1, seg.y1 - seg.y0);
        const rawV = dy / Math.max(0.12, seg.rawDur);
        let lo, hi;
        if (seg.kind === 'gap') {
          lo = v0 * 1.15;
          hi = v0 * 1.75;
        } else if (seg.kind === 'inst') {
          lo = v0 * 0.55;
          hi = v0 * 1.18;
        } else {
          lo = v0 * 0.74;
          hi = v0 * 1.34;
        }
        rawSpeedProfile[idx] = Math.max(lo, Math.min(hi, rawV));
      }

      const smoothProfile = (arr, radius, passes) => {
        let curArr = arr;
        const n = curArr.length;
        for (let p = 0; p < passes; p++) {
          const nxt = new Float64Array(n);
          for (let i = 0; i < n; i++) {
            let wSum = 0;
            let vSum = 0;
            const kMin = Math.max(0, i - radius);
            const kMax = Math.min(n - 1, i + radius);
            for (let k = kMin; k <= kMax; k++) {
              const w = (radius + 1) - Math.abs(k - i);
              wSum += w;
              vSum += curArr[k] * w;
            }
            nxt[i] = vSum / Math.max(1, wSum);
          }
          curArr = nxt;
        }
        return curArr;
      };

      const integrateTime = (prof, fromIdx, toIdx) => {
        let t = 0;
        for (let i = fromIdx; i < toIdx; i++) {
          const yA = Math.min(endY, startY + i * stepPx);
          const yB = Math.min(endY, startY + (i + 1) * stepPx);
          const dy = Math.max(0, yB - yA);
          const vAvg = 0.5 * (prof[i] + prof[i + 1]);
          t += dy / Math.max(0.5, vAvg);
        }
        return t;
      };

      rawSpeedProfile = smoothProfile(rawSpeedProfile, 4, 2);

      const rawTotalTime = integrateTime(rawSpeedProfile, 0, sampleCount - 1);
      if (rawTotalTime > 0) {
        const normScale = rawTotalTime / Math.max(15, durationSec);
        for (let i = 0; i < sampleCount; i++) {
          rawSpeedProfile[i] *= normScale;
        }
      }

      // Âncoras manuais (caso existam) ajustam a linha de base antes dos fatores aprendidos
      if (Array.isArray(timing.anchors) && timing.anchors.length >= 2) {
        const mapped = [];
        for (const anc of timing.anchors) {
          const seg = segments.find(s => s.kind !== 'gap' && s.rawLine >= anc.rawLine);
          if (seg) {
            const sIdx = Math.max(0, Math.min(sampleCount - 1, Math.round((seg.y0 - startY) / stepPx)));
            mapped.push({ sIdx, sec: anc.sec });
          }
        }
        if (mapped.length >= 2) {
          for (let k = 0; k < mapped.length - 1; k++) {
            const a = mapped[k], b = mapped[k + 1];
            if (b.sIdx <= a.sIdx || b.sec <= a.sec) continue;
            const curSpanT = integrateTime(rawSpeedProfile, a.sIdx, b.sIdx);
            const targetSpanT = b.sec - a.sec;
            if (curSpanT > 0.05 && targetSpanT > 0.1) {
              const sc = Math.max(0.45, Math.min(2.2, curSpanT / targetSpanT));
              for (let m = a.sIdx; m <= b.sIdx; m++) {
                rawSpeedProfile[m] *= sc;
              }
            }
          }
          rawSpeedProfile = smoothProfile(rawSpeedProfile, 2, 1);
        }
      }

      // Velocidade média base de cada seção (antes de sectionPaces e paceFactor)
      const secRawSum = {};
      const secCount = {};
      for (let i = 0; i < sampleCount; i++) {
        const sk = sectionAtSample[i];
        secRawSum[sk] = (secRawSum[sk] || 0) + rawSpeedProfile[i];
        secCount[sk] = (secCount[sk] || 0) + 1;
      }
      const sectionRawAvgSpeed = {};
      Object.keys(secRawSum).forEach(sk => {
        sectionRawAvgSpeed[sk] = secRawSum[sk] / Math.max(1, secCount[sk]);
      });

      // Aplica ajustes aprendidos POR SEÇÃO (sem afetar outras seções)
      const savedSectionPaces = (timing.sectionPaces && typeof timing.sectionPaces === 'object') ? timing.sectionPaces : {};
      let calibratedSectionCount = 0;
      const presentSectionKeys = new Set(sectionAtSample);
      presentSectionKeys.forEach(sk => {
        const m = Number(savedSectionPaces[sk]);
        if (Number.isFinite(m) && Math.abs(m - 1) >= 0.005) calibratedSectionCount++;
      });

      let unscaledProfile = new Float64Array(sampleCount);
      for (let i = 0; i < sampleCount; i++) {
        const sk = sectionAtSample[i];
        const secMult = Number.isFinite(Number(savedSectionPaces[sk]))
          ? Math.max(0.55, Math.min(1.85, Number(savedSectionPaces[sk])))
          : 1;
        unscaledProfile[i] = rawSpeedProfile[i] * secMult;
      }
      if (calibratedSectionCount > 0) {
        // Suaviza fronteiras entre seções com velocidades diferentes (~48px de transição) para manter 0 socos
        unscaledProfile = smoothProfile(unscaledProfile, 3, 1);
      }

      const unscaledTotalSec = Math.max(15, integrateTime(unscaledProfile, 0, sampleCount - 1));
      const unscaledBasePxPerSec = totalTravelPx / unscaledTotalSec;

      // Aplica o paceFactor global seguro da música (ex.: ajuste feito pausado ou no slider)
      const globalPaceFactor = Number.isFinite(Number(timing.paceFactor))
        ? Math.max(0.55, Math.min(1.85, Number(timing.paceFactor)))
        : 1;

      const speedProfile = new Float64Array(sampleCount);
      for (let i = 0; i < sampleCount; i++) {
        speedProfile[i] = unscaledProfile[i] * globalPaceFactor;
      }

      // Velocidade efetiva média e % de exibição de cada seção (usado na pílula compacta)
      const sectionEffectivePct = {};
      Object.keys(sectionRawAvgSpeed).forEach(sk => {
        const secMult = Number.isFinite(Number(savedSectionPaces[sk]))
          ? Math.max(0.55, Math.min(1.85, Number(savedSectionPaces[sk])))
          : 1;
        const effSpeed = sectionRawAvgSpeed[sk] * secMult * globalPaceFactor;
        sectionEffectivePct[sk] = pxPerSecToScrollPct(effSpeed);
      });

      const cumSec = new Float64Array(sampleCount);
      cumSec[0] = 0;
      for (let i = 0; i < sampleCount - 1; i++) {
        const yA = Math.min(endY, startY + i * stepPx);
        const yB = Math.min(endY, startY + (i + 1) * stepPx);
        const dy = Math.max(0, yB - yA);
        const vAvg = 0.5 * (speedProfile[i] + speedProfile[i + 1]);
        cumSec[i + 1] = cumSec[i] + (dy / Math.max(0.5, vAvg));
      }

      const totalSec = Math.max(15, cumSec[sampleCount - 1]);
      const basePxPerSec = totalTravelPx / totalSec;
      const hasLearnedPace = calibratedSectionCount > 0 || Math.abs(globalPaceFactor - 1) >= 0.015;

      return {
        startY,
        endY,
        firstDocY: startY,
        lastDocY: endY,
        initialScrollTop,
        readAnchorY,
        stepPx,
        speedProfile,
        sectionAtSample,
        sectionInstAtSample,
        sectionInstances,
        sectionLabels,
        sectionRawAvgSpeed,
        sectionEffectivePct,
        cumSec,
        totalTravelPx,
        totalSec,
        basePxPerSec,
        unscaledBasePxPerSec,
        globalPaceFactor,
        calibratedSectionCount,
        hasLearnedPace,
        durationSec: Math.round(totalSec),
        durationSource,
        bpm,
        hasKnownBpm: songBpm > 0,
        scrollHeight: area.scrollHeight,
        clientHeight: area.clientHeight
      };
    }

    function getActiveScrollSection(tl, y) {
      if (!tl || !Array.isArray(tl.sectionAtSample) || !tl.sectionAtSample.length) return null;
      const clampedY = Math.max(tl.startY, Math.min(tl.endY, Number(y) || tl.startY));
      const idx = Math.max(0, Math.min(tl.sectionAtSample.length - 1, Math.round((clampedY - tl.startY) / tl.stepPx)));
      const key = tl.sectionAtSample[idx] || 'estrofe-1';
      const instId = (Array.isArray(tl.sectionInstAtSample) && Number.isInteger(tl.sectionInstAtSample[idx]))
        ? tl.sectionInstAtSample[idx]
        : 0;
      const instance = (tl.sectionInstances && tl.sectionInstances[instId]) ? tl.sectionInstances[instId] : null;
      return {
        key,
        instId,
        instance,
        label: (instance && instance.label) || (tl.sectionLabels && tl.sectionLabels[key]) || 'Seção',
        rawAvgSpeed: (tl.sectionRawAvgSpeed && tl.sectionRawAvgSpeed[key]) || tl.unscaledBasePxPerSec || tl.basePxPerSec || 12,
        effectivePct: (tl.sectionEffectivePct && tl.sectionEffectivePct[key]) || pxPerSecToScrollPct(tl.basePxPerSec)
      };
    }

    let _activeSectionHeadEl = null;
    let _sectionHighlightPulseTimer = null;

    function clearActiveScrollSectionHighlight() {
      const hl = $('reader-section-highlight');
      if (hl) {
        hl.classList.remove('is-visible', 'is-calibrating');
      }
      if (_activeSectionHeadEl) {
        _activeSectionHeadEl.classList.remove('is-active-scroll-sec-head');
        _activeSectionHeadEl = null;
      }
      clearTimeout(_sectionHighlightPulseTimer);
      _sectionHighlightPulseTimer = null;
    }

    function setActiveScrollSectionHighlight(tl, activeSec) {
      const hl = $('reader-section-highlight');
      const stageEl = $('reader-scroll-stage');
      const cifraEl = $('cifra-content');
      if (!hl || !stageEl || !cifraEl || !tl || !activeSec || !activeSec.instance || state.directEditMode) {
        clearActiveScrollSectionHighlight();
        return;
      }
      const inst = activeSec.instance;
      const firstBlk = inst.firstBlk;
      const lastBlk = inst.lastBlk || inst.firstBlk;
      if (!firstBlk || !lastBlk || !firstBlk.isConnected || !lastBlk.isConnected) {
        clearActiveScrollSectionHighlight();
        return;
      }

      const stageRect = stageEl.getBoundingClientRect();
      const cifraRect = cifraEl.getBoundingClientRect();
      const firstRect = firstBlk.getBoundingClientRect();
      const lastRect = lastBlk.getBoundingClientRect();
      if (firstRect.height <= 0 || lastRect.height <= 0) {
        clearActiveScrollSectionHighlight();
        return;
      }

      const padY = 6;
      const padX = 8;
      const topPx = Math.round((firstRect.top - stageRect.top) - padY);
      const heightPx = Math.max(28, Math.round((lastRect.bottom - firstRect.top) + padY * 2));
      const leftPx = Math.max(-padX, Math.round((cifraRect.left - stageRect.left) - padX));
      const widthPx = Math.min(stageEl.clientWidth + padX * 2, Math.round(cifraRect.width + padX * 2));

      hl.style.top = topPx + 'px';
      hl.style.height = heightPx + 'px';
      hl.style.left = leftPx + 'px';
      hl.style.width = widthPx + 'px';
      hl.classList.add('is-visible');

      const nextHead = (inst.headerBlk && inst.headerBlk.isConnected && inst.headerBlk.dataset.lineKind === 'section')
        ? inst.headerBlk
        : null;
      if (_activeSectionHeadEl !== nextHead) {
        if (_activeSectionHeadEl) _activeSectionHeadEl.classList.remove('is-active-scroll-sec-head');
        _activeSectionHeadEl = nextHead;
        if (_activeSectionHeadEl) _activeSectionHeadEl.classList.add('is-active-scroll-sec-head');
      }
    }

    function flashActiveScrollSectionHighlight() {
      const hl = $('reader-section-highlight');
      if (!hl || !hl.classList.contains('is-visible')) return;
      hl.classList.add('is-calibrating');
      clearTimeout(_sectionHighlightPulseTimer);
      _sectionHighlightPulseTimer = setTimeout(() => {
        hl.classList.remove('is-calibrating');
      }, 480);
    }

    function timelineSpeedAtY(tl, y) {
      const prof = tl && tl.speedProfile;
      if (!prof || !prof.length) return (tl && tl.basePxPerSec) || 12;
      if (y <= tl.startY) {
        return Math.min(tl.basePxPerSec * 1.40, Math.max(tl.basePxPerSec * 0.95, prof[0] * 1.25));
      }
      if (y >= tl.endY) return prof[prof.length - 1];
      const fIdx = (y - tl.startY) / tl.stepPx;
      const i0 = Math.max(0, Math.min(prof.length - 2, Math.floor(fIdx)));
      const frac = Math.max(0, Math.min(1, fIdx - i0));
      return prof[i0] + (prof[i0 + 1] - prof[i0]) * frac;
    }

    function timelineSecForY(tl, y) {
      const cum = tl && tl.cumSec;
      if (!cum || !cum.length) return 0;
      if (y <= tl.startY) return 0;
      if (y >= tl.endY) return tl.totalSec;
      const fIdx = (y - tl.startY) / tl.stepPx;
      const i0 = Math.max(0, Math.min(cum.length - 2, Math.floor(fIdx)));
      const frac = Math.max(0, Math.min(1, fIdx - i0));
      return cum[i0] + (cum[i0 + 1] - cum[i0]) * frac;
    }

    function computeSuggestedScrollSpeed() {
      const tl = buildScrollTimeline();
      if (!tl) return null;
      const pct = pxPerSecToScrollPct(tl.basePxPerSec);
      return {
        pct,
        bpm: tl.bpm,
        hasKnownBpm: tl.hasKnownBpm,
        durationSec: Math.round(tl.totalSec),
        durationSource: tl.durationSource,
        basePxPerSec: tl.basePxPerSec,
        unscaledBasePxPerSec: tl.unscaledBasePxPerSec,
        calibratedSectionCount: tl.calibratedSectionCount,
        hasLearnedPace: tl.hasLearnedPace
      };
    }

    const SCROLL_SUGGEST_PREF_KEY = 'ciframaster_use_scroll_suggest';
    const SCROLL_SUGGEST_SEEN_KEY = 'ciframaster_scroll_suggest_seen_v1';

    function isScrollSuggestionEnabled() {
      return !!state.useScrollSuggestion;
    }

    function openScrollSuggestInfoModal() {
      const modal = $('scroll-suggest-info-modal');
      if (!modal) return;
      if (typeof cancelHideAnim === 'function') cancelHideAnim(modal);
      const wasOpen = !modal.classList.contains('view-hidden');
      modal.classList.remove('view-hidden');
      if (!wasOpen && typeof pushNav === 'function') pushNav('scroll-suggest-info');
    }

    function closeScrollSuggestInfoModal(skipHistory) {
      const modal = $('scroll-suggest-info-modal');
      const wasOpen = !!(modal && !modal.classList.contains('view-hidden'));
      if (!wasOpen) return;
      if (typeof hideWithAnim === 'function') hideWithAnim(modal, 160);
      else modal.classList.add('view-hidden');
      if (skipHistory !== true && typeof popNav === 'function') popNav('scroll-suggest-info');
    }

    function openScrollAutoInfoModal() {
      const modal = $('scroll-auto-info-modal');
      if (!modal) return;
      if (typeof cancelHideAnim === 'function') cancelHideAnim(modal);
      const wasOpen = !modal.classList.contains('view-hidden');
      modal.classList.remove('view-hidden');
      if (!wasOpen && typeof pushNav === 'function') pushNav('scroll-auto-info');
    }

    function closeScrollAutoInfoModal(skipHistory) {
      const modal = $('scroll-auto-info-modal');
      const wasOpen = !!(modal && !modal.classList.contains('view-hidden'));
      if (!wasOpen) return;
      if (typeof hideWithAnim === 'function') hideWithAnim(modal, 160);
      else modal.classList.add('view-hidden');
      if (skipHistory !== true && typeof popNav === 'function') popNav('scroll-auto-info');
    }

    function setUseScrollSuggestion(enabled, opts) {
      const next = !!enabled;
      const silent = !!(opts && opts.silent);
      state.useScrollSuggestion = next;
      try { localStorage.setItem(SCROLL_SUGGEST_PREF_KEY, next ? '1' : '0'); } catch (e) {}
      if (!silent && typeof scheduleGoogleDriveSave === 'function') scheduleGoogleDriveSave();

      if (next) {
        let alreadySeen = false;
        try { alreadySeen = localStorage.getItem(SCROLL_SUGGEST_SEEN_KEY) === '1'; } catch (e) {}
        if (!silent && !alreadySeen) {
          try { localStorage.setItem(SCROLL_SUGGEST_SEEN_KEY, '1'); } catch (e) {}
          openScrollSuggestInfoModal();
        }
        const curSong = state.currentSongId ? state.songs.find(s => s.id === state.currentSongId) : null;
        if (curSong && !$('reader-view').classList.contains('view-hidden')) {
          ensureSongHasBpm(curSong);
          const applySugNow = () => {
            const sug = computeSuggestedScrollSpeed();
            if (sug && Number.isFinite(sug.pct)) {
              setScrollSpeedDisplayOnly(sug.pct);
            }
          };
          applySugNow();
          requestAnimationFrame(applySugNow);
          if (state.isScrolling) {
            state._scrollTimelineDirty = true;
          }
        }
      } else {
        state._activeScrollTimeline = null;
        state._scrollTimelineDirty = false;
        clearActiveScrollSectionHighlight();
        const curSong = state.currentSongId ? state.songs.find(s => s.id === state.currentSongId) : null;
        if (curSong && Number.isFinite(Number(curSong.scrollSpeed))) {
          setScrollSpeedDisplayOnly(normalizeScrollSpeedPct(Number(curSong.scrollSpeed), !!curSong.scrollSpeedPct));
        }
      }

      syncScrollSpeedSuggestionUI();
    }

    function syncScrollSuggestionGlowUI() {
      const isAutoMode = !!(state.micScrollEnabled || ($('btn-mode-auto') && $('btn-mode-auto').classList.contains('active')));
      const active = isScrollSuggestionEnabled() && !isAutoMode && !state.stageMode;
      const deckPill = $('scroll-deck-pill');
      if (deckPill) deckPill.classList.toggle('is-suggest-active', active);
      const miniGrp = $('mini-speed-group') || document.querySelector('#floating-controls-dock .mini-speed-group');
      if (miniGrp) miniGrp.classList.toggle('is-suggest-active', active);
    }

    function refreshSuggestedScrollAfterLayoutChange(prevProgressRatio) {
      if (!isScrollSuggestionEnabled()) return;
      const rv = $('reader-view');
      const area = $('reader-scroll-area');
      if (!rv || rv.classList.contains('view-hidden') || !area) return;

      const rebuilt = buildScrollTimeline();
      if (!rebuilt) return;

      // Mantém a mesma posição proporcional da música ao dar zoom com pinça (quando não está no topo)
      if (typeof prevProgressRatio === 'number' && Number.isFinite(prevProgressRatio) && prevProgressRatio > 0.01) {
        const targetDocY = rebuilt.firstDocY + Math.max(0, Math.min(1, prevProgressRatio)) * rebuilt.totalTravelPx;
        const maxScr = Math.max(0, area.scrollHeight - area.clientHeight);
        const nextScrollTop = Math.max(0, Math.min(maxScr, Math.round(targetDocY - rebuilt.readAnchorY)));
        area.scrollTop = nextScrollTop;
        state._activeScrollVirtualY = nextScrollTop;
        state._activeScrollDocY = targetDocY;
      }

      if (state.isScrolling) {
        state._activeScrollTimeline = rebuilt;
        state._scrollTimelineDirty = true;
        const curDocY = Number.isFinite(state._activeScrollDocY)
          ? state._activeScrollDocY
          : (area.scrollTop + rebuilt.readAnchorY);
        const curSec = getActiveScrollSection(rebuilt, curDocY);
        if (curSec) {
          setScrollSpeedDisplayOnly(curSec.effectivePct);
          setActiveScrollSectionHighlight(rebuilt, curSec);
        }
      } else {
        const nextPct = pxPerSecToScrollPct(rebuilt.basePxPerSec);
        setScrollSpeedDisplayOnly(nextPct);
      }
      syncScrollSpeedSuggestionUI();
    }

    function syncScrollSpeedSuggestionUI() {
      const row = $('scroll-suggest-pill-row');
      const chk = $('scroll-suggest-toggle');
      syncScrollSuggestionGlowUI();
      if (!row) return;
      const isAutoMode = !!(state.micScrollEnabled || ($('btn-mode-auto') && $('btn-mode-auto').classList.contains('active')));
      if (isAutoMode || state.stageMode) {
        row.classList.add('view-hidden');
        return;
      }
      const on = isScrollSuggestionEnabled();
      if (chk) chk.checked = on;
      row.classList.toggle('is-on', on);
      row.classList.remove('view-hidden');
    }

    let _miniLearnPulseTimer = null;
    function flashMiniSpeedLearning() {
      const grp = $('mini-speed-group') || document.querySelector('#floating-controls-dock .mini-speed-group');
      if (!grp) return;
      grp.classList.add('is-learning');
      clearTimeout(_miniLearnPulseTimer);
      _miniLearnPulseTimer = setTimeout(() => {
        grp.classList.remove('is-learning');
      }, 520);
    }

    function setScrollSpeedDisplayOnly(val) {
      const clamped = normalizeScrollSpeedPct(val, true);
      state.scrollSpeed = clamped;
      const label = formatScrollSpeedLabel(clamped);
      const frac = Math.max(0, Math.min(1, (clamped - 2) / 98));
      const pctStr = (frac * 100).toFixed(2) + '%';
      const speedEl = $('scroll-speed');
      if (speedEl) {
        speedEl.value = String(clamped);
        speedEl.style.setProperty('--speed-pct', pctStr);
      }
      const trackEl = $('scroll-speed-track');
      if (trackEl) {
        trackEl.setAttribute('aria-valuenow', String(clamped));
        trackEl.style.setProperty('--speed-pct', pctStr);
        trackEl.style.setProperty('--speed-frac', frac.toFixed(4));
      }
      if ($('btn-scroll-speed-down')) $('btn-scroll-speed-down').disabled = clamped <= 2;
      if ($('btn-scroll-speed-up')) $('btn-scroll-speed-up').disabled = clamped >= 100;
      if ($('btn-mini-speed-down')) $('btn-mini-speed-down').disabled = clamped <= 2;
      if ($('btn-mini-speed-up')) $('btn-mini-speed-up').disabled = clamped >= 100;
      if ($('scroll-speed-val')) $('scroll-speed-val').textContent = label;
      if ($('mini-speed-val')) $('mini-speed-val').textContent = label;
      if ($('stage-speed-val')) $('stage-speed-val').textContent = label;
      if ($('stage-hud-speed-val')) $('stage-hud-speed-val').textContent = label;
    }

    let _songSpeedSaveTimer = null;
    function scheduleSongTimingSave(song) {
      if (!song) return;
      if (typeof touchSong === 'function') touchSong(song);
      clearTimeout(_songSpeedSaveTimer);
      _songSpeedSaveTimer = setTimeout(() => {
        saveData();
      }, 700);
    }

    function nudgeScrollSpeed(deltaPct) {
      const step = Number(deltaPct) < 0 ? -1 : 1;
      const curPct = Math.round(Number(state.scrollSpeed) || 30);
      const nextPct = Math.max(2, Math.min(100, curPct + step));
      if (nextPct === curPct) return;

      // Só aprende ajuste por seção quando "Usar sugestão de rolagem?" estiver ativado
      const activeTl = state._activeScrollTimeline;
      if (isScrollSuggestionEnabled() && state.isScrolling && activeTl && state.currentSongId) {
        const curSong = state.songs.find(s => s.id === state.currentSongId);
        const area = $('reader-scroll-area');
        if (curSong && area) {
          const curDocY = Number.isFinite(state._activeScrollDocY)
            ? state._activeScrollDocY
            : (area.scrollTop + (activeTl.readAnchorY || 0));
          const activeSec = getActiveScrollSection(activeTl, curDocY);
          if (activeSec && activeSec.key) {
            const prevT = (typeof normalizeScrollTiming === 'function')
              ? normalizeScrollTiming(curSong.scrollTiming, curSong)
              : { durationSec: activeTl.durationSec, durationSource: activeTl.durationSource, introDelaySec: 0, paceFactor: 1, sectionPaces: {}, learnedSamples: 0, anchors: [] };
            const secPaces = Object.assign({}, prevT.sectionPaces || {});
            const targetPxPerSec = getScrollPxPerFrame(nextPct) * 60;
            const globalPace = Number.isFinite(Number(prevT.paceFactor)) ? Math.max(0.55, Math.min(1.85, Number(prevT.paceFactor))) : 1;
            const denom = Math.max(1, activeSec.rawAvgSpeed * globalPace);
            const rawSecMult = targetPxPerSec / denom;
            const clampedSecMult = Math.max(0.55, Math.min(1.85, Math.round(rawSecMult * 1000) / 1000));

            if (Math.abs(clampedSecMult - 1) < 0.012) {
              delete secPaces[activeSec.key];
            } else {
              secPaces[activeSec.key] = clampedSecMult;
            }

            curSong.scrollTiming = Object.assign({}, prevT, {
              durationSec: prevT.durationSec || activeTl.durationSec,
              durationSource: prevT.durationSec ? prevT.durationSource : activeTl.durationSource,
              sectionPaces: secPaces,
              learnedSamples: (prevT.learnedSamples || 0) + 1
            });

            state._scrollTimelineDirty = true;
            const updatedSug = computeSuggestedScrollSpeed();
            if (updatedSug && Number.isFinite(updatedSug.pct)) {
              curSong.scrollSpeed = updatedSug.pct;
              curSong.scrollSpeedPct = true;
            }

            const effectiveShownPct = pxPerSecToScrollPct(activeSec.rawAvgSpeed * globalPace * (secPaces[activeSec.key] || 1));
            setScrollSpeedDisplayOnly(effectiveShownPct);
            flashMiniSpeedLearning();
            flashActiveScrollSectionHighlight();
            showReaderZoomBadge(`${activeSec.label} · ${effectiveShownPct}%`);
            syncScrollSpeedSuggestionUI();
            scheduleSongTimingSave(curSong);
            return;
          }
        }
      }

      // Modo manual ou pausado: apenas altera a velocidade escolhida pelo usuário em 1%
      setScrollSpeed(nextPct);
    }

    function resetActiveScrollSectionPace() {
      if (!isScrollSuggestionEnabled()) return false;
      const activeTl = state._activeScrollTimeline;
      const curSong = state.songs.find(s => s.id === state.currentSongId);
      const area = $('reader-scroll-area');
      if (!activeTl || !curSong || !area) return false;
      const curDocY = Number.isFinite(state._activeScrollDocY)
        ? state._activeScrollDocY
        : (area.scrollTop + (activeTl.readAnchorY || 0));
      const activeSec = getActiveScrollSection(activeTl, curDocY);
      if (!activeSec || !activeSec.key) return false;
      const prevT = (typeof normalizeScrollTiming === 'function')
        ? normalizeScrollTiming(curSong.scrollTiming, curSong)
        : null;
      if (!prevT || !prevT.sectionPaces || !prevT.sectionPaces[activeSec.key]) {
        showToast(`${activeSec.label} já está no ritmo padrão.`);
        return false;
      }
      delete prevT.sectionPaces[activeSec.key];
      curSong.scrollTiming = prevT;
      state._scrollTimelineDirty = true;
      const updatedSug = computeSuggestedScrollSpeed();
      if (updatedSug && Number.isFinite(updatedSug.pct)) {
        curSong.scrollSpeed = updatedSug.pct;
        curSong.scrollSpeedPct = true;
      }
      const basePct = pxPerSecToScrollPct(activeSec.rawAvgSpeed * (prevT.paceFactor || 1));
      setScrollSpeedDisplayOnly(basePct);
      syncScrollSpeedSuggestionUI();
      scheduleSongTimingSave(curSong);
      showToast(`Ajuste de ${activeSec.label} restaurado (${basePct}%).`, 'info');
      return true;
    }

    function setScrollSpeed(val, skipSongPersist, fromLegacy) {
      const clamped = normalizeScrollSpeedPct(val, !fromLegacy);
      setScrollSpeedDisplayOnly(clamped);

      if (!skipSongPersist && state.currentSongId) {
        const curSong = state.songs.find(s => s.id === state.currentSongId);
        if (curSong) {
          curSong.scrollSpeed = clamped;
          curSong.scrollSpeedPct = true;

          // Só calcula paceFactor e aprende quando "Usar sugestão de rolagem?" estiver marcado
          if (isScrollSuggestionEnabled()) {
            const sug = computeSuggestedScrollSpeed();
            if (sug && sug.unscaledBasePxPerSec > 0) {
              const curPxPerSec = getScrollPxPerFrame(clamped) * 60;
              const rawGlobalPace = curPxPerSec / sug.unscaledBasePxPerSec;
              const safePaceFactor = Math.max(0.55, Math.min(1.85, Math.round(rawGlobalPace * 1000) / 1000));
              const prevT = (typeof normalizeScrollTiming === 'function')
                ? normalizeScrollTiming(curSong.scrollTiming, curSong)
                : { durationSec: sug.durationSec, durationSource: sug.durationSource, introDelaySec: 0, paceFactor: 1, sectionPaces: {}, learnedSamples: 0, anchors: [] };
              curSong.scrollTiming = Object.assign({}, prevT, {
                durationSec: prevT.durationSec || sug.durationSec,
                durationSource: prevT.durationSec ? prevT.durationSource : sug.durationSource,
                paceFactor: Math.abs(safePaceFactor - 1) < 0.012 ? 1 : safePaceFactor,
                learnedSamples: (prevT.learnedSamples || 0) + 1
              });
              state._scrollTimelineDirty = true;
            }
          }

          scheduleSongTimingSave(curSong);
        }
      }
    }

    // ===== MICROPHONE CHORD FOLLOWER (chroma / pitch-class based) =====
    // A strummed chord is polyphonic, so instead of guessing a single pitch we build a
    // 12-bin chromagram from the FFT and compare it with the notes of the expected chords.
    // The sounding pitch accounts for the capo (shapes shown + capo = what the mic hears).
    let micCtx = null;
    let micStream = null;
    let micAnalyser = null;
    let micFreqBuf = null;
    let micTimeBuf = null;
    let micRafId = null;
    let micTargetScrollTop = null;
    let micCenterRafId = null;
    let micLastAnalysis = 0;
    let micChroma = new Float32Array(12);
    let micBassChroma = new Float32Array(12);
    let micBassStrength = 0;
    let micMidChroma = new Float32Array(12);
    let micMidStrength = 0;
    let micNoiseFloor = 0.004;
    let micPrevLvl = 0;
    let micOnsetFrames = 0;
    let micStartedAt = 0;
    let micUserScrollUntil = 0;
    let micChordEls = [];
    let micChordInfo = [];
    let seqChordIndex = 0;
    let seqWaitingStart = true;
    let seqLastAdvanceTime = 0;
    let seqAvgChordMs = 2600;
    let seqHold = { idx: -1, frames: 0 };
    let seqGlideRafId = null;
    let seqLastGlideFrame = 0;

    const MIC_ANALYSIS_MS = 45;

    // Chord quality -> intervals (semitones from root) with weights
    function chordIntervals(core) {
      const q = core.replace(/^[A-G][#b]?/, '').split('/')[0].toLowerCase();
      let iv;
      if (/^dim|^°|^º/.test(q)) iv = [[0, 1], [3, 0.8], [6, 0.8]];
      else if (/^(m(?!aj)|min|-)/.test(q)) {
        const fifth = /b5|5-|dim/.test(q) ? 6 : 7;
        iv = [[0, 1], [3, 0.85], [fifth, 0.8]];
      }
      else if (/^aug|^\+/.test(q)) iv = [[0, 1], [4, 0.8], [8, 0.8]];
      else if (/^sus2/.test(q)) iv = [[0, 1], [2, 0.75], [7, 0.8]];
      else if (/^sus|^4|sus4|\(4\)/.test(q)) iv = [[0, 1], [5, 0.75], [7, 0.8]];
      else if (/^5/.test(q)) iv = [[0, 1], [7, 0.9]];
      else iv = [[0, 1], [4, 0.85], [7, 0.8]];
      if (/maj7|7m|7\+|∆/.test(q)) iv.push([11, 0.45]);
      else if (/7/.test(q)) iv.push([10, 0.45]);
      if (/9/.test(q)) iv.push([2, 0.3]);
      if (/6/.test(q)) iv.push([9, 0.3]);
      return iv;
    }

    function buildChordTemplate(chordText) {
      const { core } = stripChordWrap(chordText || '');
      const m = core.match(/^([A-G][#b]?)/);
      if (!m) return null;
      const capo = state.liveCapo || 0;
      const root = (noteToIndex(m[1]) + capo + 120) % 12;
      const tpl = new Float32Array(12);
      const mask = new Uint8Array(12);
      const ivs = chordIntervals(core);
      ivs.forEach(([semi, w]) => {
        const pc = (root + semi) % 12;
        tpl[pc] += w;
        mask[pc] = 1;
      });
      let bassPc = root;
      const bass = core.split('/')[1];
      if (bass) {
        const bm = bass.match(/^([A-G][#b]?)/);
        if (bm) {
          bassPc = (noteToIndex(bm[1]) + capo + 120) % 12;
          tpl[bassPc] += 0.55;
          mask[bassPc] = 1;
        }
      }
      let n = 0;
      for (let i = 0; i < 12; i++) n += tpl[i] * tpl[i];
      n = Math.sqrt(n) || 1;
      for (let i = 0; i < 12; i++) tpl[i] /= n;
      return { tpl, mask, root, bassPc, name: core };
    }

    function isIntroOrSoloBlockText(text) {
      const t = normalizeLineChars(text || '').trim();
      if (!t) return false;
      if (/^\[\s*(?:intro|introdu[çc][ãa]o|solo|riff|interl[úu]dio|tab\s*-?\s*(?:intro|solo))\b[^\]]*\]/i.test(t)) return true;
      if (/^(?:intro|introdu[çc][ãa]o|solo|riff|interl[úu]dio)(?:\s*\d*)?\s*:/i.test(t)) return true;
      return false;
    }

    function refreshMicChordCache() {
      const cifraEl = $('cifra-content');
      if (!cifraEl) { micChordEls = []; micChordInfo = []; return; }
      const allChords = Array.from(cifraEl.querySelectorAll('.chord-clickable'));
      allChords.forEach(el => el.classList.remove('chord-mic-ignored'));

      if (!state.micSkipIntroSolos && !state.micSkipTabs) {
        micChordEls = allChords;
        micChordInfo = micChordEls.map(el => buildChordTemplate(el.dataset.chord || el.textContent));
        return;
      }

      const blocks = Array.from(cifraEl.querySelectorAll('.cifra-row-block'));
      const ignoredBlockIdx = new Set();

      if (state.micSkipIntroSolos) {
        let skippingIntro = false;
        for (let i = 0; i < blocks.length; i++) {
          const blk = blocks[i];
          const kind = blk.dataset.lineKind || '';
          const txt = (blk.textContent || '').trim();
          if (isIntroOrSoloBlockText(txt)) {
            skippingIntro = true;
            ignoredBlockIdx.add(i);
            continue;
          }
          if (skippingIntro) {
            if (kind === 'empty' || kind === 'lyric' || (kind === 'section' && txt)) {
              skippingIntro = false;
            } else {
              ignoredBlockIdx.add(i);
              continue;
            }
          }
        }
      }

      if (state.micSkipTabs) {
        const isTabBlk = blocks.map(blk => {
          const txt = (blk.textContent || '').trim();
          if (!txt) return false;
          return (typeof isTabLine === 'function' && isTabLine(txt)) || isTabLineText(txt);
        });
        const tabSet = new Set();
        for (let i = 0; i < blocks.length; i++) {
          if (isTabBlk[i]) tabSet.add(i);
        }
        // Expande para linhas fracas/anotações adjacentes à tablatura
        let changed = true;
        while (changed) {
          changed = false;
          for (let i = 0; i < blocks.length; i++) {
            if (tabSet.has(i)) continue;
            const prevT = i > 0 && tabSet.has(i - 1);
            const nextT = i + 1 < blocks.length && tabSet.has(i + 1);
            if (!prevT && !nextT) continue;
            const txt = (blocks[i].textContent || '').trim();
            if ((typeof isWeakTabNeighbor === 'function' && isWeakTabNeighbor(txt)) ||
                (typeof isTabTechniqueAnnotation === 'function' && isTabTechniqueAnnotation(txt))) {
              tabSet.add(i);
              changed = true;
            }
          }
        }
        // Ignora acordes diretamente colados acima de um bloco de tab ou dentro de cabeçalhos [Tab ...]
        for (let i = 0; i < blocks.length; i++) {
          if (tabSet.has(i)) {
            ignoredBlockIdx.add(i);
            continue;
          }
          const kind = blocks[i].dataset.lineKind || '';
          const txt = (blocks[i].textContent || '').trim();
          if (kind === 'chord') {
            // Verifica se a próxima linha não-vazia é tablatura (acordes que servem de guia para a tab)
            let j = i + 1;
            while (j < blocks.length && (blocks[j].dataset.lineKind === 'empty' || !(blocks[j].textContent || '').trim())) j++;
            if (j < blocks.length && tabSet.has(j)) {
              ignoredBlockIdx.add(i);
            }
          } else if (typeof isTabHeaderLabel === 'function' && isTabHeaderLabel(txt)) {
            ignoredBlockIdx.add(i);
            let j = i + 1;
            while (j < blocks.length) {
              const k2 = blocks[j].dataset.lineKind || '';
              const t2 = (blocks[j].textContent || '').trim();
              if (tabSet.has(j) || k2 === 'chord') {
                ignoredBlockIdx.add(j);
                j++;
                continue;
              }
              if (!t2 || k2 === 'empty') {
                j++;
                continue;
              }
              break;
            }
          }
        }
      }

      const kept = [];
      for (let i = 0; i < blocks.length; i++) {
        const chordsInBlk = blocks[i].querySelectorAll('.chord-clickable');
        if (ignoredBlockIdx.has(i)) {
          chordsInBlk.forEach(el => el.classList.add('chord-mic-ignored'));
        } else {
          chordsInBlk.forEach(el => kept.push(el));
        }
      }
      micChordEls = kept.length > 0 ? kept : allChords;
      if (kept.length === 0) allChords.forEach(el => el.classList.remove('chord-mic-ignored'));
      micChordInfo = micChordEls.map(el => buildChordTemplate(el.dataset.chord || el.textContent));
    }

    function chordScore(info) {
      if (!info) return 0;
      let pos = 0;
      let nonChordSum = 0;
      let otherChordSum = 0;
      let otherMidSum = 0;
      for (let i = 0; i < 12; i++) {
        pos += info.tpl[i] * micChroma[i];
        if (!info.mask[i]) {
          nonChordSum += micChroma[i];
        } else if (i !== info.root && i !== info.bassPc) {
          otherChordSum += micChroma[i];
          otherMidSum += micMidChroma[i];
        }
      }

      // Penaliza notas fortes fora do acorde (ex.: G forte ao testar Bm)
      let score = pos - 0.16 * nonChordSum;

      // Meio-termo anti-nota-única / anti-bordão-isolado:
      // Permite formatos simplificados (ex.: G com bordão + corda Si ou Si/mizinha na casa 3),
      // mas evita que um único bordão grave ou uma única nota solta dispare sozinha.
      const hasHarmonicBody = (otherChordSum >= 0.12) || (otherMidSum >= 0.14);
      if (micBassStrength > 0.08) {
        const bassRoot = micBassChroma[info.bassPc];
        let maxForeignBass = 0;
        for (let i = 0; i < 12; i++) {
          if (!info.mask[i] && micBassChroma[i] > maxForeignBass) {
            maxForeignBass = micBassChroma[i];
          }
        }
        const bassBonus = hasHarmonicBody ? 0.18 : 0.05;
        score += bassBonus * bassRoot;
        if (info.bassPc !== info.root) score += 0.06 * micBassChroma[info.root];
        score -= 0.26 * maxForeignBass;
      }

      if (!hasHarmonicBody && micMidStrength < 0.18) {
        score -= 0.16;
      }

      // Guarda de tônica ausente: impede acorde sem tônica real vencer só por notas compartilhadas
      if (micChroma[info.root] < 0.15 && micBassChroma[info.bassPc] < 0.15) {
        score -= 0.14;
      }
      return score;
    }

    function countSharedNotes(a, b) {
      if (!a || !b || !a.mask || !b.mask) return 0;
      let shared = 0;
      for (let i = 0; i < 12; i++) {
        if (a.mask[i] && b.mask[i]) shared++;
      }
      return shared;
    }

    function distinctNotesPresence(curInfo, candInfo) {
      if (!curInfo || !candInfo || !curInfo.mask || !candInfo.mask) return 1;
      let maxDistinct = 0;
      let foundDistinct = false;
      for (let i = 0; i < 12; i++) {
        if (candInfo.mask[i] && !curInfo.mask[i]) {
          foundDistinct = true;
          const v = Math.max(micChroma[i], micBassChroma[i]);
          if (v > maxDistinct) maxDistinct = v;
        }
      }
      return foundDistinct ? maxDistinct : 1;
    }

    // Next index (after `from`) whose chord is different from chord at `from`
    function nextDistinctIdx(from) {
      const cur = micChordInfo[from];
      for (let i = from + 1; i < micChordInfo.length; i++) {
        const c = micChordInfo[i];
        if (!c) continue;
        if (!cur || c.name !== cur.name) return i;
      }
      return -1;
    }

    function computeChroma() {
      micAnalyser.getFloatFrequencyData(micFreqBuf);
      const sr = micCtx.sampleRate;
      const binHz = sr / micAnalyser.fftSize;
      const lo = Math.max(2, Math.floor(70 / binHz));
      const hi = Math.min(micFreqBuf.length - 2, Math.ceil(1350 / binHz));
      const raw = new Float32Array(12);
      const rawBass = new Float32Array(12);
      const rawMid = new Float32Array(12);
      let totalBassMag = 0;
      let totalMidMag = 0;
      let totalAllMag = 0;

      for (let b = lo; b <= hi; b++) {
        const db = micFreqBuf[b];
        if (db < -88) continue;
        const dbPrev = micFreqBuf[b - 1];
        const dbNext = micFreqBuf[b + 1];
        // Mantém apenas picos espectrais locais (parciais harmônicas), ignorando ruído de banda larga
        if (db < dbPrev || db < dbNext) continue;

        // Interpolação parabólica de 3 pontos para precisão sub-Hz nos graves do violão
        const denom = dbPrev - 2 * db + dbNext;
        const delta = denom !== 0 ? Math.max(-0.5, Math.min(0.5, 0.5 * (dbPrev - dbNext) / denom)) : 0;
        const f = (b + delta) * binHz;
        if (f < 70 || f > 1350) continue;

        const mag = Math.pow(10, db / 20);
        const midi = 69 + 12 * Math.log2(f / 440);
        const pc = ((Math.round(midi) % 12) + 12) % 12;
        const energy = Math.pow(mag, 1.5);

        // Atenua médios-agudos (>420 Hz) para voz cantada e 3ª harmônica não dominarem o acorde
        const w = f < 230 ? 1.35 : (f < 420 ? 1.0 : 420 / f);
        raw[pc] += energy * w;
        totalAllMag += energy;

        // Registro grave dedicado (70–230 Hz: bordões do violão ancoram a tônica/baixo)
        if (f <= 230) {
          rawBass[pc] += energy;
          totalBassMag += energy;
        } else if (f <= 900) {
          rawMid[pc] += energy;
          totalMidMag += energy;
        }
      }

      let n = 0;
      for (let i = 0; i < 12; i++) { raw[i] = Math.sqrt(raw[i]); n += raw[i] * raw[i]; }
      n = Math.sqrt(n);
      if (n <= 0) return false;

      const alpha = micOnsetFrames > 0 ? 0.72 : 0.45;
      for (let i = 0; i < 12; i++) micChroma[i] = micChroma[i] * (1 - alpha) + (raw[i] / n) * alpha;
      let n2 = 0;
      for (let i = 0; i < 12; i++) n2 += micChroma[i] * micChroma[i];
      n2 = Math.sqrt(n2) || 1;
      for (let i = 0; i < 12; i++) micChroma[i] /= n2;

      let nb = 0;
      for (let i = 0; i < 12; i++) { rawBass[i] = Math.sqrt(rawBass[i]); nb += rawBass[i] * rawBass[i]; }
      nb = Math.sqrt(nb);
      if (nb > 0) {
        for (let i = 0; i < 12; i++) micBassChroma[i] = micBassChroma[i] * (1 - alpha) + (rawBass[i] / nb) * alpha;
        let nb2 = 0;
        for (let i = 0; i < 12; i++) nb2 += micBassChroma[i] * micBassChroma[i];
        nb2 = Math.sqrt(nb2) || 1;
        for (let i = 0; i < 12; i++) micBassChroma[i] /= nb2;
        micBassStrength = totalAllMag > 0 ? Math.min(1, totalBassMag / totalAllMag) : 0;
      } else {
        for (let i = 0; i < 12; i++) micBassChroma[i] *= (1 - alpha);
        micBassStrength *= (1 - alpha);
      }

      let nm = 0;
      for (let i = 0; i < 12; i++) { rawMid[i] = Math.sqrt(rawMid[i]); nm += rawMid[i] * rawMid[i]; }
      nm = Math.sqrt(nm);
      if (nm > 0) {
        for (let i = 0; i < 12; i++) micMidChroma[i] = micMidChroma[i] * (1 - alpha) + (rawMid[i] / nm) * alpha;
        let nm2 = 0;
        for (let i = 0; i < 12; i++) nm2 += micMidChroma[i] * micMidChroma[i];
        nm2 = Math.sqrt(nm2) || 1;
        for (let i = 0; i < 12; i++) micMidChroma[i] /= nm2;
        micMidStrength = totalAllMag > 0 ? Math.min(1, totalMidMag / totalAllMag) : 0;
      } else {
        for (let i = 0; i < 12; i++) micMidChroma[i] *= (1 - alpha);
        micMidStrength *= (1 - alpha);
      }
      return true;
    }

    function micLevel() {
      micAnalyser.getFloatTimeDomainData(micTimeBuf);
      let s = 0;
      for (let i = 0; i < micTimeBuf.length; i++) s += micTimeBuf[i] * micTimeBuf[i];
      return Math.sqrt(s / micTimeBuf.length);
    }

    function clearActiveNoteHighlights() {
      const cifraEl = $('cifra-content');
      if (!cifraEl) return;
      cifraEl.querySelectorAll('.chord-clickable.active-played, .chord-clickable.next-expected').forEach(el => {
        el.classList.remove('active-played', 'next-expected');
      });
    }

    function getScrollTopForElementCenter(el) {
      const area = $('reader-scroll-area');
      if (!area || !el) return 0;
      const areaRect = area.getBoundingClientRect();
      const elRect = el.getBoundingClientRect();
      const fixedDiag = $('reader-chord-diagrams-fixed');
      const topDock = $('floating-top-dock');
      let safeTopY = areaRect.top + 64;
      if (topDock && !$('reader-view').classList.contains('player-hide-topbar')) {
        safeTopY = Math.max(safeTopY, topDock.getBoundingClientRect().bottom + 24);
      }
      if (fixedDiag && !fixedDiag.classList.contains('view-hidden')) {
        safeTopY = Math.max(safeTopY, fixedDiag.getBoundingClientRect().bottom + 28);
      }
      const desiredY = Math.max(safeTopY, areaRect.top + areaRect.height * 0.46);
      const delta = (elRect.top + elRect.height / 2) - desiredY;
      const maxScroll = Math.max(0, area.scrollHeight - area.clientHeight);
      return Math.max(0, Math.min(maxScroll, area.scrollTop + delta));
    }

    let _micLastCenterFrame = 0;
    let _micGlideVelPxPerSec = 0;
    function smoothCenterStep(now) {
      const area = $('reader-scroll-area');
      if (!state.micScrollEnabled || micTargetScrollTop === null || !area || performance.now() < micUserScrollUntil) {
        _micLastCenterFrame = 0;
        micCenterRafId = null;
        return;
      }
      const ts = now || performance.now();
      const dtSec = _micLastCenterFrame ? Math.min(0.06, Math.max(0.004, (ts - _micLastCenterFrame) / 1000)) : 0.016;
      _micLastCenterFrame = ts;

      const diff = micTargetScrollTop - area.scrollTop;
      if (Math.abs(diff) <= 0.6) {
        area.scrollTop = micTargetScrollTop;
        micTargetScrollTop = null;
        _micLastCenterFrame = 0;
        micCenterRafId = null;
        return;
      }
      // Amortecimento suave (~5.2/s): acompanha o meio da tela sem dar "soco" na troca de acorde
      const alpha = 1 - Math.exp(-5.2 * dtSec);
      const nextTop = area.scrollTop + diff * alpha;
      _micGlideVelPxPerSec = _micGlideVelPxPerSec * 0.65 + ((nextTop - area.scrollTop) / dtSec) * 0.35;
      area.scrollTop = nextTop;
      micCenterRafId = requestAnimationFrame(smoothCenterStep);
    }

    // Deslizamento contínuo e suave em direção ao próximo acorde sem picos bruscos
    function seqGlideLoop(now) {
      if (!state.micScrollEnabled) {
        _micGlideVelPxPerSec = 0;
        seqGlideRafId = null;
        return;
      }
      const dtSec = Math.min(0.08, Math.max(0.004, (now - (seqLastGlideFrame || now)) / 1000));
      seqLastGlideFrame = now;
      const area = $('reader-scroll-area');
      if (!seqWaitingStart && micTargetScrollTop === null && area && now >= micUserScrollUntil) {
        const cur = micChordEls[seqChordIndex];
        const nIdx = nextDistinctIdx(seqChordIndex);
        const next = nIdx >= 0 ? micChordEls[nIdx] : null;
        if (cur && next) {
          const from = getScrollTopForElementCenter(cur);
          const to = getScrollTopForElementCenter(next);
          if (to > from + 4) {
            const elapsed = now - seqLastAdvanceTime;
            const paceMs = Math.max(1200, seqAvgChordMs);
            // Avança suavemente até ~72% da distância ao próximo acorde, deixando os 28% finais para a confirmação real
            const rawProg = Math.min(0.72, Math.max(0, elapsed / paceMs));
            const easedProg = rawProg * rawProg * (3 - 2 * rawProg);
            const target = from + (to - from) * easedProg;
            if (target > area.scrollTop + 0.1) {
              const desiredVel = (target - area.scrollTop) / Math.max(0.32, paceMs / 1000);
              const cappedVel = Math.min(135, Math.max(6, desiredVel));
              const blend = 1 - Math.exp(-7.5 * dtSec);
              _micGlideVelPxPerSec = _micGlideVelPxPerSec * (1 - blend) + cappedVel * blend;
              const maxStep = Math.max(0.08, target - area.scrollTop);
              area.scrollTop = Math.min(target, area.scrollTop + Math.min(maxStep, _micGlideVelPxPerSec * dtSec));
            } else {
              _micGlideVelPxPerSec *= Math.exp(-8 * dtSec);
            }
          } else {
            _micGlideVelPxPerSec *= Math.exp(-8 * dtSec);
          }
        } else {
          _micGlideVelPxPerSec *= Math.exp(-8 * dtSec);
        }
      } else if (micTargetScrollTop !== null) {
        // Mantém velocidade contínua ao entregar o bastão do smoothCenterStep para o seqGlideLoop
      } else {
        _micGlideVelPxPerSec *= Math.exp(-10 * dtSec);
      }
      seqGlideRafId = requestAnimationFrame(seqGlideLoop);
    }

    function syncAutoScrollOptsUI() {
      const skipBtn = $('btn-auto-skip-intro');
      const tabsBtn = $('btn-auto-skip-tabs');
      if (skipBtn) {
        skipBtn.classList.toggle('active', !!state.micSkipIntroSolos);
        skipBtn.setAttribute('aria-pressed', state.micSkipIntroSolos ? 'true' : 'false');
      }
      if (tabsBtn) {
        tabsBtn.classList.toggle('active', !!state.micSkipTabs);
        tabsBtn.setAttribute('aria-pressed', state.micSkipTabs ? 'true' : 'false');
      }
    }

    function setScrollModeUI(isAuto) {
      const deckPill = $('scroll-deck-pill');
      const btnPadrao = $('btn-mode-padrao');
      const btnAuto = $('btn-mode-auto');
      const padraoStatus = $('scroll-padrao-status');
      const speedBox = $('scroll-speed-box');
      const autoWrap = $('scroll-auto-status-wrap');
      const autoBadge = $('mic-cadence-badge');
      const autoOpts = $('scroll-auto-opts');
      if (deckPill) deckPill.classList.toggle('is-auto-mode', !!isAuto);
      if (btnPadrao) btnPadrao.classList.toggle('active', !isAuto);
      if (btnAuto) btnAuto.classList.toggle('active', !!isAuto);
      if (padraoStatus) padraoStatus.classList.toggle('view-hidden', !!isAuto);
      if (speedBox) speedBox.classList.toggle('view-hidden', !!isAuto);
      if (autoWrap) autoWrap.classList.toggle('view-hidden', !isAuto);
      if (autoBadge) autoBadge.classList.toggle('view-hidden', !isAuto);
      if (autoOpts) autoOpts.classList.toggle('view-hidden', !isAuto);
      if (isAuto) syncAutoScrollOptsUI();
      syncScrollSpeedSuggestionUI();
      syncFloatingScrollControls();
      if (typeof syncMetronomeReaderBars === 'function') syncMetronomeReaderBars();
    }

    function updateSeqBadge(heard) {
      const badge = $('mic-cadence-badge');
      const txtEl = $('mic-cadence-text');
      if (!badge || !txtEl) return;
      const name = (i) => (micChordEls[i] ? (micChordEls[i].dataset.chord || micChordEls[i].textContent || '').trim() : '');
      if (!micChordEls.length) { txtEl.textContent = 'Sem acordes'; return; }
      const calibrating = performance.now() - micStartedAt < 900;
      if (calibrating) { txtEl.textContent = 'Calibrando...'; return; }
      if (seqWaitingStart) {
        txtEl.textContent = `Toque ${name(0)}`;
      } else {
        const n = nextDistinctIdx(seqChordIndex);
        txtEl.textContent = `${name(seqChordIndex)} → ${n >= 0 ? name(n) : 'Fim'}`;
      }
      badge.classList.toggle('hearing', !!heard);
    }

    function markExpected() {
      micChordEls.forEach(el => el.classList.remove('next-expected'));
      const n = seqWaitingStart ? 0 : nextDistinctIdx(seqChordIndex);
      if (n >= 0 && micChordEls[n] && (seqWaitingStart || n !== seqChordIndex)) {
        if (!seqWaitingStart) micChordEls[n].classList.add('next-expected');
      }
    }

    function activateSequentialChord(targetIdx, now, centerNow) {
      if (targetIdx < 0 || targetIdx >= micChordEls.length) return;
      if (!seqWaitingStart && seqLastAdvanceTime) {
        const gap = now - seqLastAdvanceTime;
        if (gap > 400 && gap < 9000) seqAvgChordMs = seqAvgChordMs * 0.7 + gap * 0.3;
      }
      seqChordIndex = targetIdx;
      seqWaitingStart = false;
      seqLastAdvanceTime = now;
      seqHold = { idx: -1, frames: 0 };
      micChordEls.forEach(el => el.classList.remove('active-played'));
      const el = micChordEls[targetIdx];
      el.classList.add('active-played');
      markExpected();
      if (centerNow !== false && now >= micUserScrollUntil) {
        micTargetScrollTop = getScrollTopForElementCenter(el);
        if (!micCenterRafId) micCenterRafId = requestAnimationFrame(smoothCenterStep);
      }
      if (!seqGlideRafId) {
        seqLastGlideFrame = performance.now();
        seqGlideRafId = requestAnimationFrame(seqGlideLoop);
      }
      updateSeqBadge(true);
      const plpMic = state.playlistPrefs || loadPlaylistPrefs();
      const canAutoNextMic = !!state.stageMode || !!(state.currentPlaylistId && plpMic.autoNext !== false);
      if (canAutoNextMic && nextDistinctIdx(targetIdx) === -1) {
        startStageNextCountdown();
      } else if (stageNextTimer && nextDistinctIdx(targetIdx) !== -1) {
        stopStageNextCountdown();
      }
    }

    // Decide whether the heard chroma confirms a move to an upcoming chord
    function processChroma(now) {
      if (!micChordInfo.length) return;
      if (seqWaitingStart) {
        const s0 = chordScore(micChordInfo[0]);
        if (s0 > 0.56) {
          seqHold = seqHold.idx === 0 ? { idx: 0, frames: seqHold.frames + 1 } : { idx: 0, frames: 1 };
          if (seqHold.frames >= 3) activateSequentialChord(0, now);
        } else seqHold = { idx: -1, frames: 0 };
        return;
      }
      const curInfo = micChordInfo[seqChordIndex];
      const curScore = chordScore(curInfo);
      const curLine = parseInt((micChordEls[seqChordIndex] && micChordEls[seqChordIndex].dataset.line) || '0', 10);
      const elapsedSinceAdvance = now - seqLastAdvanceTime;
      // Check immediate next chord; allow at most 1 missed chord (max 1 line down) only after a clear pause without match
      const allowLineRecovery = elapsedSinceAdvance > 1400;
      const maxCands = allowLineRecovery ? 2 : 1;
      const cands = [];
      let p = seqChordIndex;
      for (let k = 0; k < maxCands; k++) {
        p = nextDistinctIdx(p);
        if (p < 0) break;
        if (k === 1) {
          const candLine = parseInt((micChordEls[p] && micChordEls[p].dataset.line) || '0', 10);
          if (candLine - curLine > 4) break;
        }
        cands.push(p);
      }
      let best = -1, bestScore = 0, bestRank = 0;
      const hasOnset = micOnsetFrames > 0;
      // Se o acorde atual ainda está soando forte no microfone (ex.: D sustain), exige margem extra para não pular sozinho (ex.: D -> A)
      const curStillSounding = curScore > 0.46;
      cands.forEach((idx, rank) => {
        const candInfo = micChordInfo[idx];
        const s = chordScore(candInfo);
        const shared = countSharedNotes(curInfo, candInfo);
        const isConfusable = shared >= 2 || (curInfo && candInfo && ((curInfo.root + 7) % 12 === candInfo.root || (candInfo.root + 7) % 12 === curInfo.root));
        const need = (rank === 0 ? (hasOnset ? 0.54 : 0.58) : 0.68) + (curStillSounding ? 0.05 : 0);
        const margin = (rank === 0 ? (hasOnset ? 0.075 : 0.095) : 0.14) + (isConfusable ? 0.065 : 0) + (curStillSounding ? 0.05 : 0);
        // Exige presença clara de nota diferenciadora quando há notas compartilhadas ou relação de quinta (ex.: D <-> A compartilha A)
        if (isConfusable && distinctNotesPresence(curInfo, candInfo) < 0.30) return;
        // Se o acorde candidato tem sua tônica/baixo ausente enquanto o acorde atual ainda tem tônica/baixo presentes, bloqueia salto falso
        if (curInfo && micChroma[curInfo.root] > 0.24 && micChroma[candInfo.root] < 0.18 && micBassChroma[candInfo.bassPc] < 0.20) return;
        if (s > need && s > curScore + margin && s > bestScore) { best = idx; bestScore = s; bestRank = rank; }
      });
      if (best < 0) { seqHold = { idx: -1, frames: 0 }; return; }
      seqHold = seqHold.idx === best ? { idx: best, frames: seqHold.frames + 1 } : { idx: best, frames: 1 };
      const framesNeeded = rankFramesNeeded(bestRank, hasOnset) + (curStillSounding ? 1 : 0);
      const cooldown = Math.max(850, Math.min(1400, seqAvgChordMs * 0.55));
      if (seqHold.frames >= framesNeeded && elapsedSinceAdvance > cooldown) {
        activateSequentialChord(best, now);
      }
    }

    function rankFramesNeeded(bestRank, hasOnset) {
      if (bestRank === 0) return hasOnset ? 3 : 4;
      return 6;
    }

    function analyzeMicFrame(now) {
      if (!state.micScrollEnabled || !micAnalyser) return;
      micRafId = requestAnimationFrame(analyzeMicFrame);
      if (now - micLastAnalysis < MIC_ANALYSIS_MS) return;
      micLastAnalysis = now;
      if (!micChordEls.length || !micChordEls[0].isConnected) refreshMicChordCache();

      const lvl = micLevel();
      if (now - micStartedAt < 900) {
        // Calibrate the room noise before listening
        micNoiseFloor = Math.max(0.002, micNoiseFloor * 0.8 + lvl * 0.2);
        updateSeqBadge(false);
        return;
      }
      const gate = Math.min(0.025, Math.max(0.006, micNoiseFloor * 1.8));
      if (lvl > micPrevLvl * 1.65 && lvl > gate * 1.4) {
        micOnsetFrames = 3;
      }
      micPrevLvl = micPrevLvl * 0.7 + lvl * 0.3;
      if (lvl < gate) {
        // Slowly adapt to a quieter/louder room during silence
        micNoiseFloor = micNoiseFloor * 0.98 + lvl * 0.02;
        seqHold = { idx: -1, frames: 0 };
        updateSeqBadge(false);
        return;
      }
      if (computeChroma()) processChroma(now);
      if (micOnsetFrames > 0) micOnsetFrames--;
      updateSeqBadge(true);
    }

    function resetSequentialTrackingToStart() {
      refreshMicChordCache();
      seqChordIndex = 0;
      seqWaitingStart = true;
      seqLastAdvanceTime = 0;
      seqHold = { idx: -1, frames: 0 };
      micChroma = new Float32Array(12);
      micBassChroma = new Float32Array(12);
      micBassStrength = 0;
      micMidChroma = new Float32Array(12);
      micMidStrength = 0;
      clearActiveNoteHighlights();
      const area = $('reader-scroll-area');
      if (area) {
        if (micChordEls[0]) {
          micChordEls[0].classList.add('next-expected');
        }
        const topOffset = getInitialTopScrollOffset(area);
        lastReaderScrollTop = topOffset;
        area.scrollTop = topOffset;
      }
      micTargetScrollTop = null;
      updateSeqBadge(false);
    }

    // Tap a chord while the mic is on to tell the follower where you are
    function micResyncToChord(el) {
      refreshMicChordCache();
      const idx = micChordEls.indexOf(el);
      if (idx < 0) return;
      micUserScrollUntil = 0;
      activateSequentialChord(idx, performance.now());
      showToast(`Seguindo a partir de ${(el.dataset.chord || '').trim()}`);
    }

    function pauseMicForUserScroll() {
      if (!state.micScrollEnabled) return;
      micUserScrollUntil = performance.now() + 2500;
      micTargetScrollTop = null;
    }

    function stopMicAutoScroll(silent, keepMode) {
      const wasOn = state.micScrollEnabled;
      state.micScrollEnabled = false;
      state.detectedBpm = 0;
      micTargetScrollTop = null;
      seqChordIndex = 0;
      seqWaitingStart = true;
      [micRafId, micCenterRafId, seqGlideRafId].forEach(id => id && cancelAnimationFrame(id));
      micRafId = micCenterRafId = seqGlideRafId = null;
      if (micStream) { micStream.getTracks().forEach(t => t.stop()); micStream = null; }
      if (micCtx) { micCtx.close().catch(() => {}); micCtx = null; }
      micAnalyser = null;
      micChordEls = [];
      micChordInfo = [];
      clearActiveNoteHighlights();
      const badge = $('mic-cadence-badge');
      if (badge) { badge.classList.remove('hearing'); }
      if (!keepMode) setScrollModeUI(false);
      if (!state.isScrolling) {
        if (!state.zenMode) {
          state.restoreExpandedScrollOnWake = false;
          state.restoreCardOnWake = null;
        }
        setPlayButtonIcon(false);
      }
      syncScrollPopPlaylistNav();
      const dot = $('scroll-pulse-dot');
      if (dot && !state.isScrolling) dot.classList.remove('active');
      const bd = $('ctrl-pop-backdrop');
      if (bd && !state.isScrolling) bd.classList.remove('is-scroll-playing');
    }

    async function toggleMicAutoScroll(keepDockOpen) {
      if (state.micScrollEnabled) { stopMicAutoScroll(false); return; }
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        showToast('Microfone não suportado neste navegador.');
        return;
      }
      try {
        stopAutoScroll();
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        micStream = await navigator.mediaDevices.getUserMedia({
          audio: getMicAudioConstraints()
        });
        micCtx = new AudioCtx();
        if (micCtx.state === 'suspended') await micCtx.resume();
        const source = micCtx.createMediaStreamSource(micStream);
        const gainNode = micCtx.createGain();
        const sens = (state.micPrefs && Number(state.micPrefs.sensitivity)) || 6;
        gainNode.gain.value = 0.5 + (sens / 10) * 1.5;
        // Gentle high-pass removes rumble/handling noise below the guitar's low E
        const hp = micCtx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = (state.micPrefs && state.micPrefs.ambientGate !== false) ? 75 : 55;
        micAnalyser = micCtx.createAnalyser();
        micAnalyser.fftSize = 8192; // ~5Hz resolution: enough to separate low notes
        micAnalyser.smoothingTimeConstant = 0.5;
        micFreqBuf = new Float32Array(micAnalyser.frequencyBinCount);
        micTimeBuf = new Float32Array(2048);
        source.connect(gainNode);
        gainNode.connect(hp);
        hp.connect(micAnalyser);

        state.micScrollEnabled = true;
        setReaderHeaderRevealed(false);
        micStartedAt = performance.now();
        micLastAnalysis = 0;
        micNoiseFloor = 0.004;
        micUserScrollUntil = 0;
        setScrollModeUI(true);
        setPlayButtonIcon(true);
        resetSequentialTrackingToStart();
        if (!micChordEls.length) {
          stopMicAutoScroll(true);
          showToast('Essa cifra não tem acordes para seguir.');
          return;
        }
        state.readerDidScroll = true;
        $('scroll-pulse-dot').classList.add('active');
        syncStageWakeLock();
        collapseTopBar();
        const cardWasOpen = !!($('scroll-pop') && !$('scroll-pop').classList.contains('view-hidden'));
        if (cardWasOpen) {
          // card aberto: mantém a dock visível e o card ancorado acima dela
          showScrollCardLayout();
        } else {
          collapseControlsBar(!keepDockOpen);
          if (keepDockOpen) {
            $('reader-controls').classList.add('collapsed');
            $('floating-controls-dock').classList.add('visible');
          }
        }
        syncFloatingScrollControls();
        syncMiniExpandScrollButton();
        syncScrollPopPlaylistNav();
        showToast('Fique em silêncio 1s e toque o primeiro acorde. Toque num acorde para reposicionar.');
        micRafId = requestAnimationFrame(analyzeMicFrame);
      } catch (err) {
        stopMicAutoScroll(true);
        showToast('Permissão de microfone negada ou indisponível.');
      }
    }

    function clearScrollSubpixelOffset() {
      const stageEl = $('reader-scroll-stage');
      if (stageEl) stageEl.style.transform = '';
      const rv = $('reader-view');
      if (rv) rv.classList.remove('is-auto-scrolling');
    }

function beginScrollLoop(opts) {
      const isResume = !!(opts && opts.isResume);
      state.readerDidScroll = true;
      state.scrollAccumulator = 0;
      state.lastFrameTime = performance.now();
      state._scrollTimelineDirty = false;
      const rv = $('reader-view');
      if (rv) rv.classList.add('is-auto-scrolling');
      const area = $('reader-scroll-area');
      const stageEl = $('reader-scroll-stage');
      if (!area) return;

      let timeline = null;
      if (isScrollSuggestionEnabled()) {
        const prevTl = state._activeScrollTimeline;
        if (
          isResume &&
          prevTl &&
          Math.abs(area.scrollHeight - prevTl.scrollHeight) <= 8 &&
          Math.abs(area.clientHeight - prevTl.clientHeight) <= 8
        ) {
          timeline = prevTl;
        } else {
          timeline = buildScrollTimeline();
        }
      }
      state._activeScrollTimeline = timeline;
      let virtualY = area.scrollTop;
      state._activeScrollVirtualY = virtualY;
      let readDocY = timeline
        ? Math.max(timeline.firstDocY, Math.min(timeline.lastDocY, virtualY + timeline.readAnchorY))
        : virtualY;
      state._activeScrollDocY = readDocY;
      let lastAppliedIntY = area.scrollTop;
      // Começa com arranque suave e responsivo (~0.24s) sem atraso morto após o fim da contagem de 5s
      let currentV = timeline ? Math.min(timelineSpeedAtY(timeline, readDocY) * 0.55, 22) : 0;
      let lastLayoutCheckAt = performance.now();
      let lastDisplayedSecKey = '';
      let lastHighlightedInstId = -1;

      if (timeline) {
        const initSec = getActiveScrollSection(timeline, readDocY);
        if (initSec) {
          lastDisplayedSecKey = initSec.key;
          lastHighlightedInstId = initSec.instId;
          if (!isResume) setScrollSpeedDisplayOnly(initSec.effectivePct);
          setActiveScrollSectionHighlight(timeline, initSec);
        }
      } else {
        clearActiveScrollSectionHighlight();
      }

      function step(now) {
        if (!state.isScrolling) {
          if (!state.scrollPausedInDock) {
            state._activeScrollTimeline = null;
            clearActiveScrollSectionHighlight();
          }
          clearScrollSubpixelOffset();
          return;
        }
        const dtMs = Math.min(50, Math.max(0, now - state.lastFrameTime));
        state.lastFrameTime = now;
        const dtSec = dtMs / 1000;
        const useSmart = isScrollSuggestionEnabled();

        // Se o usuário desativou a sugestão no meio da rolagem, limpa o destaque e segue em velocidade fixa manual
        if (!useSmart) {
          if (timeline) {
            timeline = null;
            state._activeScrollTimeline = null;
            state._scrollTimelineDirty = false;
            lastDisplayedSecKey = '';
            lastHighlightedInstId = -1;
            clearActiveScrollSectionHighlight();
          }
        } else if (!timeline || state._scrollTimelineDirty) {
          // Reconstrói o perfil quando o usuário ativa sugestão, ajusta 1% ou dá zoom com pinça (atualizando % na hora)
          state._scrollTimelineDirty = false;
          const prevFrac = (timeline && timeline.totalTravelPx > 0)
            ? Math.max(0, Math.min(1, (readDocY - timeline.firstDocY) / timeline.totalTravelPx))
            : null;
          const rebuilt = buildScrollTimeline();
          if (rebuilt) {
            timeline = rebuilt;
            state._activeScrollTimeline = timeline;
            virtualY = area.scrollTop;
            lastAppliedIntY = area.scrollTop;
            state._activeScrollVirtualY = virtualY;
            readDocY = (prevFrac !== null && virtualY >= Math.max(0, area.scrollHeight - area.clientHeight - 2))
              ? (timeline.firstDocY + prevFrac * timeline.totalTravelPx)
              : Math.max(timeline.firstDocY, Math.min(timeline.lastDocY, virtualY + timeline.readAnchorY));
            state._activeScrollDocY = readDocY;
            const secNow = getActiveScrollSection(timeline, readDocY);
            if (secNow) {
              lastDisplayedSecKey = secNow.key;
              lastHighlightedInstId = secNow.instId;
              setScrollSpeedDisplayOnly(secNow.effectivePct);
              setActiveScrollSectionHighlight(timeline, secNow);
            }
          }
        }

        // Cede totalmente o controle enquanto o usuário arrasta verticalmente ou durante a inércia
        if (state._userTouchingScroll || now < (state._userScrollUntil || 0)) {
          virtualY = area.scrollTop;
          state._activeScrollVirtualY = virtualY;
          lastAppliedIntY = area.scrollTop;
          state.scrollAccumulator = 0;
          currentV *= Math.max(0, 1 - dtSec * 4);
          if (stageEl) stageEl.style.transform = '';
          if (useSmart && timeline) {
            readDocY = Math.max(timeline.firstDocY, Math.min(timeline.lastDocY, virtualY + timeline.readAnchorY));
            state._activeScrollDocY = readDocY;
            const dragSec = getActiveScrollSection(timeline, readDocY);
            if (dragSec) {
              if (dragSec.key !== lastDisplayedSecKey) {
                lastDisplayedSecKey = dragSec.key;
                setScrollSpeedDisplayOnly(dragSec.effectivePct);
              }
              if (dragSec.instId !== lastHighlightedInstId) {
                lastHighlightedInstId = dragSec.instId;
                setActiveScrollSectionHighlight(timeline, dragSec);
              }
            }
          }
          state.rafId = requestAnimationFrame(step);
          return;
        }

        // Se o layout mudar (ex.: barra do navegador, rotação), reconstrói a timeline somente no modo sugestão
        if (useSmart && now - lastLayoutCheckAt > 1000) {
          lastLayoutCheckAt = now;
          if (!timeline || Math.abs(area.scrollHeight - timeline.scrollHeight) > 8 || Math.abs(area.clientHeight - timeline.clientHeight) > 8) {
            const rebuilt = buildScrollTimeline();
            if (rebuilt) {
              timeline = rebuilt;
              state._activeScrollTimeline = timeline;
              virtualY = area.scrollTop;
              state._activeScrollVirtualY = virtualY;
              lastAppliedIntY = area.scrollTop;
              readDocY = Math.max(timeline.firstDocY, Math.min(timeline.lastDocY, virtualY + timeline.readAnchorY));
              state._activeScrollDocY = readDocY;
              const secRebuilt = getActiveScrollSection(timeline, readDocY);
              if (secRebuilt) {
                lastDisplayedSecKey = secRebuilt.key;
                lastHighlightedInstId = secRebuilt.instId;
                setScrollSpeedDisplayOnly(secRebuilt.effectivePct);
                setActiveScrollSectionHighlight(timeline, secRebuilt);
              }
            }
          }
        }

        // Qualquer deslocamento externo no scrollTop ressincroniza instantaneamente sem nunca puxar de volta
        if (Math.abs(area.scrollTop - lastAppliedIntY) > 3) {
          virtualY = area.scrollTop;
          state._activeScrollVirtualY = virtualY;
          lastAppliedIntY = area.scrollTop;
          state.scrollAccumulator = 0;
          if (stageEl) stageEl.style.transform = '';
          if (useSmart && timeline) {
            readDocY = Math.max(timeline.firstDocY, Math.min(timeline.lastDocY, virtualY + timeline.readAnchorY));
            state._activeScrollDocY = readDocY;
          }
        }

        // Modo manual: velocidade fixa pura escolhida pelo usuário; Modo sugestão: campo de velocidade real em coordenadas do documento
        let targetV = getScrollPxPerFrame(state.scrollSpeed) * 60;
        if (useSmart && timeline && timeline.basePxPerSec > 0) {
          targetV = timelineSpeedAtY(timeline, readDocY);
          const curSec = getActiveScrollSection(timeline, readDocY);
          if (curSec) {
            if (curSec.key !== lastDisplayedSecKey) {
              lastDisplayedSecKey = curSec.key;
              setScrollSpeedDisplayOnly(curSec.effectivePct);
            }
            if (curSec.instId !== lastHighlightedInstId) {
              lastHighlightedInstId = curSec.instId;
              setActiveScrollSectionHighlight(timeline, curSec);
            }
          }
        }

        // Filtro passa-baixa na velocidade + limitador de aceleração: garante movimento sempre contínuo e sem socos
        const alphaV = 1 - Math.exp(-dtSec / 0.24);
        const maxAccel = Math.max(24, targetV * 1.8);
        const maxDeltaV = maxAccel * dtSec;
        let nextV = currentV + (targetV - currentV) * alphaV;
        nextV = Math.max(currentV - maxDeltaV, Math.min(currentV + maxDeltaV, nextV));
        currentV = Math.max(0, nextV);

        const maxScroll = Math.max(0, area.scrollHeight - area.clientHeight);
        if (useSmart && timeline) {
          readDocY = Math.min(timeline.lastDocY, readDocY + currentV * dtSec);
          state._activeScrollDocY = readDocY;
          virtualY = Math.max(0, Math.min(maxScroll, readDocY - timeline.readAnchorY));
        } else {
          virtualY = Math.min(maxScroll, virtualY + currentV * dtSec);
        }
        state._activeScrollVirtualY = virtualY;

        const intY = Math.floor(virtualY);
        if (intY !== area.scrollTop) {
          area.scrollTop = intY;
        }
        lastAppliedIntY = area.scrollTop;
        const residualY = Math.max(0, virtualY - area.scrollTop);
        state.scrollAccumulator = residualY;

        if (stageEl) {
          stageEl.style.transform = `translate3d(0, ${(-residualY).toFixed(3)}px, 0)`;
        }

        const atEndSmart = !!(useSmart && timeline && readDocY >= timeline.lastDocY - 2);
        const atBottom = (useSmart && timeline) ? atEndSmart : (virtualY >= Math.max(0, maxScroll - 2));
        if (atBottom) {
          if (state.rafId) cancelAnimationFrame(state.rafId);
          state.rafId = null;
          state._activeScrollTimeline = null;
          clearActiveScrollSectionHighlight();
          state.scrollAccumulator = 0;
          clearScrollSubpixelOffset();
          if (state.stageMode) {
            if (startStageNextCountdown()) return;
            stopAutoScroll();
            return;
          }
          const plpEnd = state.playlistPrefs || loadPlaylistPrefs();
          if (state.currentPlaylistId && plpEnd.autoNext !== false) {
            if (startStageNextCountdown()) return;
          }
          stopAutoScroll();
          return;
        }
        state.rafId = requestAnimationFrame(step);
      }
      state.rafId = requestAnimationFrame(step);
    }


    function syncFloatingScrollControls() {
      const rvScroll = $('reader-view');
      const areaScroll = $('reader-scroll-area');
      if (rvScroll && areaScroll) {
        const autoActive = !!(state.isScrolling || state.micScrollEnabled);
        const isDown = autoActive && areaScroll.scrollTop > 36;
        rvScroll.classList.toggle('is-scrolled-down', isDown);
        if (!isDown && rvScroll.classList.contains('is-header-revealed')) {
          setReaderHeaderRevealed(false);
        }
      }
      const vc = state.stageVisibleControls || {};
      const miniKeyGroup = $('mini-key-group');
      if (miniKeyGroup) {
        miniKeyGroup.classList.toggle('view-hidden', !(state.stageMode && vc.key === true));
        const kVal = $('mini-key-val');
        if (kVal) kVal.textContent = state.liveKey || 'C';
      }
      const miniCapoGroup = $('mini-capo-group');
      if (miniCapoGroup) {
        miniCapoGroup.classList.toggle('view-hidden', !(state.stageMode && vc.capo === true));
        const cVal = $('mini-capo-val');
        if (cVal) cVal.textContent = state.liveCapo > 0 ? `C${state.liveCapo}` : 'C0';
      }
      const miniZoomGroup = $('mini-zoom-group');
      if (miniZoomGroup) {
        miniZoomGroup.classList.toggle('view-hidden', !(state.stageMode && vc.zoom === true));
        const zVal = $('mini-zoom-val');
        if (zVal) zVal.textContent = String(Math.round(getActiveReaderFontSize()));
      }
      const miniSpeedGroup = $('mini-speed-group') || document.querySelector('#floating-controls-dock .mini-speed-group');
      const floatingDockEl = $('floating-controls-dock');
      if (miniSpeedGroup) {
        const isAutoMode = !!(state.micScrollEnabled || ($('btn-mode-auto') && $('btn-mode-auto').classList.contains('active')));
        const isPedalMode = !!(state.stageMode && state.stageScrollMode === 'pedal');
        const hideSpeed = isAutoMode || isPedalMode;
        miniSpeedGroup.classList.toggle('view-hidden', hideSpeed);
        if (floatingDockEl) floatingDockEl.classList.toggle('is-compact-no-speed', hideSpeed);
        miniSpeedGroup.classList.toggle('is-suggest-active', isScrollSuggestionEnabled() && !isAutoMode && !state.stageMode);
        const curPct = Math.round(Number(state.scrollSpeed) || 30);
        if ($('btn-mini-speed-down')) $('btn-mini-speed-down').disabled = curPct <= 2;
        if ($('btn-mini-speed-up')) $('btn-mini-speed-up').disabled = curPct >= 100;
      }
      const compactToggleBtn = $('btn-mini-stop-scroll');
      if (compactToggleBtn) {
        const activeCompact = !!(state.isScrolling || state.micScrollEnabled);
        compactToggleBtn.classList.toggle('is-paused', !activeCompact);
        if (activeCompact) {
          compactToggleBtn.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4.2" height="14" rx="1.4"/><rect x="13.8" y="5" width="4.2" height="14" rx="1.4"/></svg>';
          compactToggleBtn.setAttribute('aria-label', 'Pausar rolagem');
          compactToggleBtn.title = 'Pausar rolagem';
        } else {
          compactToggleBtn.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true" style="margin-left:2px;"><path d="M8 5v14l11-7z"/></svg>';
          compactToggleBtn.setAttribute('aria-label', 'Retomar rolagem');
          compactToggleBtn.title = 'Retomar rolagem';
        }
      }
      const pauseBtn = $('btn-mini-pause-scroll');
      if (!pauseBtn) return;
      const active = !!(state.isScrolling || state.micScrollEnabled);
      // O botão play/pause faz parte do menu compacto: enquanto o menu estiver na tela
      // ele precisa continuar visível, senão o menu "some" ao retomar a rolagem.
      const dockVisible = !!($('floating-controls-dock') && $('floating-controls-dock').classList.contains('visible'));
      const readerOpen = !!($('reader-view') && !$('reader-view').classList.contains('view-hidden'));
      const showPause = active || !!state.scrollPausedInDock || (dockVisible && readerOpen);
      pauseBtn.classList.toggle('view-hidden', !showPause);
      if (active) {
        pauseBtn.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>';
        pauseBtn.setAttribute('aria-label', 'Pausar rolagem');
        pauseBtn.title = 'Pausar rolagem';
      } else {
        pauseBtn.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true" style="margin-left: 2px;"><path d="M8 5v14l11-7z"/></svg>';
        pauseBtn.setAttribute('aria-label', 'Retomar rolagem');
        pauseBtn.title = 'Retomar rolagem';
      }
      if (typeof syncMetronomeReaderBars === 'function') syncMetronomeReaderBars();
    }

    function setPlayButtonIcon(isPlaying) {
      const btn = $('btn-toggle-scroll');
      if (btn) {
        btn.classList.toggle('is-playing', !!isPlaying);
        if (isPlaying) {
          btn.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>';
          btn.setAttribute('aria-label', 'Pausar rolagem');
          btn.title = 'Pausar rolagem';
        } else {
          btn.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true" style="margin-left: 2px;"><path d="M8 5v14l11-7z"/></svg>';
          btn.setAttribute('aria-label', 'Iniciar rolagem');
          btn.title = 'Iniciar rolagem';
        }
      }
      syncFloatingScrollControls();
      if (typeof syncStageHudBar === 'function') syncStageHudBar();
    }

    function syncCountdownBadgePosition() {
      const pop = $('scroll-pop');
      const popOpen = !!(pop && !pop.classList.contains('view-hidden') && !pop.classList.contains('is-closing'));
      const fd = $('floating-controls-dock');
      const compactOpen = !popOpen && !!(fd && fd.classList.contains('visible'));
      const bottomPx = popOpen
        ? Math.max(116, Math.round(window.innerHeight - pop.getBoundingClientRect().top + 8))
        : (compactOpen ? Math.max(74, Math.round(window.innerHeight - fd.getBoundingClientRect().top + 10)) : null);
      ['scroll-countdown-badge', 'stage-countdown-badge'].forEach((id) => {
        const badge = $(id);
        if (!badge) return;
        if (popOpen) {
          badge.style.bottom = bottomPx + 'px';
          badge.classList.add('aligned-with-scroll-card');
        } else if (compactOpen && bottomPx) {
          badge.style.bottom = bottomPx + 'px';
          badge.classList.remove('aligned-with-scroll-card');
        } else {
          badge.style.bottom = '';
          badge.classList.remove('aligned-with-scroll-card');
        }
      });
    }

    function syncScrollPopPlaylistNav() {
      const navRow = $('scroll-deck-nav-row');
      const prevBtn = $('btn-scroll-pl-prev');
      const nextBtn = $('btn-scroll-pl-next');
      if (!navRow) return;
      const isAutoScrollActive = !!(state.isScrolling || state.micScrollEnabled);
      const hasPl = !!(state.currentPlaylistId && isAutoScrollActive);
      navRow.classList.toggle('view-hidden', !hasPl);
      if (!hasPl) return;
      const pl = (typeof getPlaylistById === 'function') ? getPlaylistById(state.currentPlaylistId) : state.playlists.find(p => p.id === state.currentPlaylistId);
      if (!pl) { navRow.classList.add('view-hidden'); return; }
      const validSongs = getPlayablePlaylistSongs(pl);
      const canPrev = state.currentPlaylistIndex > 0 || (state.shuffleEnabled && state.shuffleOrder.length > 1 && state.shufflePos > 0);
      const canNext = state.shuffleEnabled ? validSongs.length > 1 : state.currentPlaylistIndex < validSongs.length - 1;
      if (prevBtn) prevBtn.disabled = !canPrev;
      if (nextBtn) nextBtn.disabled = !canNext;
      if (typeof syncMetronomeReaderBars === 'function') syncMetronomeReaderBars();
    }

    function syncMiniExpandScrollButton() {
      const expBtn = $('btn-mini-expand-scroll-menu');
      if (!expBtn) return;
      const dockVisible = $('floating-controls-dock') && $('floating-controls-dock').classList.contains('visible');
      const isAutoMode = $('btn-mode-auto') && $('btn-mode-auto').classList.contains('active');
      const show = !!dockVisible;
      if (expBtn) expBtn.classList.toggle('view-hidden', !show);
    }

    function startAutoScroll(skipCountdown, keepScrollMenuOpen, keepDockOpen, customDelaySec) {
      // Preserva o estado de UI de onde o play foi disparado:
      // card aberto -> card continua aberto; card fechado/menu compacto -> menu continua na tela.
      const cardWasOpen = !!($('scroll-pop') && !$('scroll-pop').classList.contains('view-hidden'));
      const dockWasVisible = !!($('floating-controls-dock') && $('floating-controls-dock').classList.contains('visible'));
      if (cardWasOpen) { keepScrollMenuOpen = true; keepDockOpen = false; }
      else if (dockWasVisible) { keepDockOpen = true; }
      const wasRunning = !!state.isScrolling;
      if (!wasRunning) {
        state.scrollPausedInDock = false;
        state.isScrolling = true;
        setReaderHeaderRevealed(false);
        $('scroll-pulse-dot').classList.add('active');
        syncStageWakeLock();
        collapseTopBar();
        // keepDockOpen: retomar pelo menu compacto NÃO pode esconder o menu; card grande mantém a dock visível
        if (!keepScrollMenuOpen) {
          collapseControlsBar(!keepDockOpen, false);
        }

        clearInterval(scrollCountdownTimer);
        scrollCountdownTimer = null;
        const badge = $('scroll-countdown-badge');
        badge.classList.remove('visible');

        const rawDelay = (typeof customDelaySec !== 'undefined' && Number.isFinite(Number(customDelaySec)))
          ? Number(customDelaySec)
          : Number(state.autoScrollDelaySec);
        const delaySec = Number.isFinite(rawDelay)
          ? Math.max(0, Math.min(30, Math.round(rawDelay)))
          : 5;

        if (skipCountdown || delaySec <= 0) {
          beginScrollLoop();
        } else {
          const areaCd = $('reader-scroll-area');
          if (isScrollSuggestionEnabled() && areaCd) {
            const cdTl = buildScrollTimeline();
            if (cdTl) {
              if (areaCd.scrollTop < 40 && cdTl.initialScrollTop > areaCd.scrollTop + 12) {
                try { areaCd.scrollTo({ top: cdTl.initialScrollTop, behavior: 'smooth' }); } catch (e) {}
              }
              const previewDocY = Math.max(cdTl.firstDocY, Math.min(cdTl.lastDocY, Math.max(areaCd.scrollTop, cdTl.initialScrollTop) + cdTl.readAnchorY));
              const previewSec = getActiveScrollSection(cdTl, previewDocY);
              if (previewSec) {
                setScrollSpeedDisplayOnly(previewSec.effectivePct);
                setActiveScrollSectionHighlight(cdTl, previewSec);
              }
            }
          }
          let remaining = delaySec;
          const numEl = $('countdown-num');
          numEl.textContent = remaining;
          badge.classList.add('visible');

          scrollCountdownTimer = setInterval(() => {
            if (!state.isScrolling) {
              clearInterval(scrollCountdownTimer);
              scrollCountdownTimer = null;
              badge.classList.remove('visible');
              return;
            }
            remaining--;
            if (remaining > 0) {
              numEl.textContent = remaining;
            } else {
              clearInterval(scrollCountdownTimer);
              scrollCountdownTimer = null;
              badge.classList.remove('visible');
              beginScrollLoop();
            }
          }, 1000);
        }
      }
      if (keepScrollMenuOpen) {
        showScrollCardLayout();
      } else {
        if (keepDockOpen) {
          $('reader-controls').classList.add('collapsed');
          $('floating-controls-dock').classList.add('visible');
        }
        setPlayButtonIcon(true);
        syncFloatingScrollControls();
        syncMiniExpandScrollButton();
        syncScrollPopPlaylistNav();
        syncCountdownBadgePosition();
        syncReaderScrollTopButton();
      }
    }

    function pauseAutoScrollInCompact() {
      const area = $('reader-scroll-area');
      if (area && state.scrollAccumulator >= 1) {
        area.scrollTop += Math.floor(state.scrollAccumulator);
      }
      state.isScrolling = false;
      state.scrollPausedInDock = true;
      state.compactControlsActive = true;
      state.scrollAccumulator = 0;
      clearScrollSubpixelOffset();
      if (scrollCountdownTimer) {
        clearInterval(scrollCountdownTimer);
        scrollCountdownTimer = null;
      }
      if ($('scroll-countdown-badge')) $('scroll-countdown-badge').classList.remove('visible');
      if (state.rafId) cancelAnimationFrame(state.rafId);
      state.rafId = null;
      setPlayButtonIcon(false);
      syncFloatingScrollControls();
      syncScrollPopPlaylistNav();
      if ($('scroll-pulse-dot')) $('scroll-pulse-dot').classList.remove('active');
      syncStageWakeLock();
      syncReaderScrollTopButton();
    }

    function resumeAutoScrollFromCompact() {
      if (state.isScrolling) return;
      state.scrollPausedInDock = false;
      state.compactControlsActive = true;
      state.isScrolling = true;
      setReaderHeaderRevealed(false);
      if ($('scroll-pulse-dot')) $('scroll-pulse-dot').classList.add('active');
      if ($('reader-controls')) $('reader-controls').classList.add('collapsed');
      if ($('floating-controls-dock')) $('floating-controls-dock').classList.add('visible');
      syncStageWakeLock();
      beginScrollLoop({ isResume: true });
      setPlayButtonIcon(true);
      syncFloatingScrollControls();
      syncMiniExpandScrollButton();
      syncScrollPopPlaylistNav();
      syncCountdownBadgePosition();
      syncReaderScrollTopButton();
    }

    function stopAutoScroll() {
      state.isScrolling = false;
      state.scrollPausedInDock = false;
      state._activeScrollTimeline = null;
      state._scrollTimelineDirty = false;
      state.scrollAccumulator = 0;
      clearActiveScrollSectionHighlight();
      clearScrollSubpixelOffset();
      if (isScrollSuggestionEnabled() && state.currentSongId) {
        const curSong = state.songs.find(s => s.id === state.currentSongId);
        if (curSong && curSong.scrollTiming) {
          const sugAfter = computeSuggestedScrollSpeed();
          if (sugAfter && Number.isFinite(sugAfter.pct)) {
            setScrollSpeedDisplayOnly(sugAfter.pct);
          }
        }
      }
      if (!state.micScrollEnabled) {
        if (!state.zenMode) {
          state.restoreExpandedScrollOnWake = false;
          state.restoreCardOnWake = null;
        }
        const bd = $('ctrl-pop-backdrop');
        if (bd) bd.classList.remove('is-scroll-playing');
      }
      if (scrollCountdownTimer) {
        clearInterval(scrollCountdownTimer);
        scrollCountdownTimer = null;
      }
      $('scroll-countdown-badge').classList.remove('visible');
      if (state.rafId) cancelAnimationFrame(state.rafId);
      state.rafId = null;
      setPlayButtonIcon(false);
      syncScrollPopPlaylistNav();
      $('scroll-pulse-dot').classList.remove('active');
      syncStageWakeLock();
      syncReaderScrollTopButton();
      if (!state.micScrollEnabled && !state.stageMode && !state.zenMode) {
        const fd = $('floating-controls-dock');
        if (fd && fd.classList.contains('visible')) {
          expandControlsBar();
        }
      }
    }

    // Ao tocar na seta no canto (↑), expande de volta o card de rolagem + dock inferior.
    function restoreScrollCard() {
      state.scrollPausedInDock = false;
      showScrollCardLayout();
    }

    // FONT SIZE & WEIGHT ENGINE
    const DEFAULT_FONT_SIZE = 17;
    const DEFAULT_FONT_WEIGHT = 500;
    const MIN_FONT_SIZE = 10;
    const MAX_FONT_SIZE = 28;
    const MIN_FONT_WEIGHT = 100;
    const MAX_FONT_WEIGHT = 700;
    const FONT_WEIGHT_STEP = 50;

    const FONT_COLOR_PALETTE = [
      '#ffffff', '#d4d4d8', '#a1a1aa', '#52525b', '#09090b',
      '#fbbf24', '#fb923c', '#f87171', '#38bdf8', '#FFFFFF', '#a78bfa'
    ];
    let fontLivePillTimer = null;

    function showFontLivePill(text) {
      const pill = $('font-live-pill');
      if (!pill) return;
      pill.textContent = text;
      pill.classList.remove('view-hidden');
      if (fontLivePillTimer) clearTimeout(fontLivePillTimer);
      fontLivePillTimer = setTimeout(() => {
        pill.classList.add('view-hidden');
      }, 750);
    }

    function getEffectiveColorForTarget(target) {
      if (state.fontColors && state.fontColors[target]) return state.fontColors[target];
      const isLight = (document.documentElement.getAttribute('data-theme') || 'dark') === 'light';
      if (target === 'lyrics') return isLight ? '#3f3f46' : '#d4d4d8';
      if (target === 'chords') return isLight ? '#d97706' : '#f59e0b';
      return isLight ? '#52525b' : '#a1a1aa';
    }

    function applyReaderColors() {
      const rootStyle = document.documentElement.style;
      const c = state.fontColors || {};
      if (c.lyrics) rootStyle.setProperty('--user-lyrics-color', c.lyrics);
      else rootStyle.removeProperty('--user-lyrics-color');
      if (c.chords) rootStyle.setProperty('--user-chord-color', c.chords);
      else rootStyle.removeProperty('--user-chord-color');
      if (c.sections) rootStyle.setProperty('--user-section-color', c.sections);
      else rootStyle.removeProperty('--user-section-color');
    }

    function setReaderTargetColor(target, hex) {
      if (!state.fontColors) state.fontColors = { lyrics: '', chords: '', sections: '' };
      state.fontColors[target] = hex || '';
      applyReaderColors();
      saveFontPrefs();
      syncFontPop();
    }

    const DEFAULT_DIAGRAM_SCALE = 1;
    const MIN_DIAGRAM_SCALE = 0.6;
    const MAX_DIAGRAM_SCALE = 1;
    const DIAGRAM_SCALE_STEP = 0.05;

    function formatDiagramScaleLabel(scale) {
      return Math.round(scale * 100) + '%';
    }

    function applyChordDiagramsScale(scale, shouldSave) {
      const raw = Number(scale);
      const stepped = Number.isFinite(raw) ? Math.round(raw / DIAGRAM_SCALE_STEP) * DIAGRAM_SCALE_STEP : DEFAULT_DIAGRAM_SCALE;
      const clamped = Math.max(MIN_DIAGRAM_SCALE, Math.min(MAX_DIAGRAM_SCALE, Math.round(stepped * 100) / 100));
      state.chordDiagramsScale = clamped;
      document.documentElement.style.setProperty('--chord-diag-scale', String(clamped));
      if (shouldSave !== false) saveFontPrefs();
      syncReaderZoomButtonsUI();
      if (!$('reader-view').classList.contains('view-hidden')) {
        syncReaderTopLayout();
        requestAnimationFrame(() => syncReaderTopLayout());
      }
    }

    function syncReaderZoomButtonsUI() {
      const btnReset = $('btn-reader-zoom-reset');
      const btnDown = $('btn-reader-zoom-down');
      const btnUp = $('btn-reader-zoom-up');
      const valEl = $('adjust-font-size-val');
      const sz = state.fontSize || DEFAULT_FONT_SIZE;
      const isDefaultSize = Math.abs(sz - DEFAULT_FONT_SIZE) < 0.01;
      if (valEl) valEl.textContent = formatPxLabel(sz);
      const miniZoomVal = $('mini-zoom-val');
      if (miniZoomVal) miniZoomVal.textContent = String(Math.round(getActiveReaderFontSize()));
      if (btnReset) btnReset.classList.toggle('view-hidden', isDefaultSize);
      if (btnDown) btnDown.disabled = sz <= MIN_FONT_SIZE;
      if (btnUp) btnUp.disabled = sz >= MAX_FONT_SIZE;
      const sliderEl = $('adjust-font-size-slider');
      if (sliderEl) {
        sliderEl.min = String(MIN_FONT_SIZE);
        sliderEl.max = String(MAX_FONT_SIZE);
        sliderEl.value = String(sz);
        const pct = Math.max(0, Math.min(100, ((sz - MIN_FONT_SIZE) / (MAX_FONT_SIZE - MIN_FONT_SIZE)) * 100));
        sliderEl.style.setProperty('--pct', pct.toFixed(1) + '%');
      }

      const dScale = getChordDiagramsScale();
      const isDefaultDiag = Math.abs(dScale - DEFAULT_DIAGRAM_SCALE) < 0.005;
      const dReset = $('btn-diagram-zoom-reset');
      const dDown = $('btn-diagram-zoom-down');
      const dUp = $('btn-diagram-zoom-up');
      const dVal = $('adjust-diagram-size-val');
      if (dVal) dVal.textContent = formatDiagramScaleLabel(dScale);
      if (dReset) dReset.classList.toggle('view-hidden', isDefaultDiag);
      if (dDown) dDown.disabled = dScale <= MIN_DIAGRAM_SCALE + 0.001;
      if (dUp) dUp.disabled = dScale >= MAX_DIAGRAM_SCALE - 0.001;
      const dSlider = $('adjust-diagram-size-slider');
      if (dSlider) {
        dSlider.min = String(MIN_DIAGRAM_SCALE);
        dSlider.max = String(MAX_DIAGRAM_SCALE);
        dSlider.value = String(dScale);
        const dpct = Math.max(0, Math.min(100, ((dScale - MIN_DIAGRAM_SCALE) / (MAX_DIAGRAM_SCALE - MIN_DIAGRAM_SCALE)) * 100));
        dSlider.style.setProperty('--pct', dpct.toFixed(1) + '%');
      }
    }

    function applyFontSize(size, shouldRender) {
      let prevProgressRatio = null;
      const readerVisible = !!($('reader-view') && !$('reader-view').classList.contains('view-hidden'));
      if (readerVisible && isScrollSuggestionEnabled()) {
        const areaPrev = $('reader-scroll-area');
        const tlPrev = state._activeScrollTimeline || buildScrollTimeline();
        if (areaPrev && tlPrev && tlPrev.totalTravelPx > 24 && areaPrev.scrollTop > 10) {
          const prevDocY = Number.isFinite(state._activeScrollDocY)
            ? state._activeScrollDocY
            : (areaPrev.scrollTop + (tlPrev.readAnchorY || 0));
          prevProgressRatio = Math.max(0, Math.min(1, (prevDocY - tlPrev.firstDocY) / tlPrev.totalTravelPx));
        }
      }

      const clamped = Math.max(MIN_FONT_SIZE, Math.min(MAX_FONT_SIZE, Math.round((Number(size) || DEFAULT_FONT_SIZE) * 2) / 2));
      state.fontSize = clamped;
      state.maxAllowedFontSize = clamped;
      const cifraEl = $('cifra-content');
      if (cifraEl) cifraEl.style.fontSize = getActiveReaderFontSize() + 'px';
      saveFontPrefs();
      syncFontPop();
      syncReaderZoomButtonsUI();
      if (shouldRender && typeof syncSettingsModalUI === 'function') syncSettingsModalUI();
      if (readerVisible) {
        if (shouldRender) {
          renderReader();
        } else {
          syncReaderTopLayout();
        }
        if (isScrollSuggestionEnabled()) {
          refreshSuggestedScrollAfterLayoutChange(prevProgressRatio);
        } else if (typeof syncScrollSpeedSuggestionUI === 'function') {
          syncScrollSpeedSuggestionUI();
        }
      }
    }

    function applyFontWeight(weight) {
      const raw = Number(weight);
      const stepped = Number.isFinite(raw) ? Math.round(raw / FONT_WEIGHT_STEP) * FONT_WEIGHT_STEP : DEFAULT_FONT_WEIGHT;
      const clamped = Math.max(MIN_FONT_WEIGHT, Math.min(MAX_FONT_WEIGHT, stepped));
      state.fontWeight = clamped;
      const cifraEl = $('cifra-content');
      if (cifraEl) cifraEl.style.fontWeight = String(clamped);
      saveFontPrefs();
      syncFontPop();
    }

    function formatPxLabel(val) {
      return String(val).replace('.', ',') + 'px';
    }

    function syncFontPop() {
      const sizeSlider = $('font-size-slider');
      const weightSlider = $('font-weight-slider');
      if (sizeSlider) sizeSlider.value = String(state.fontSize);
      if (weightSlider) weightSlider.value = String(state.fontWeight);

      ['lyrics', 'chords', 'sections'].forEach(t => {
        const dot = $('dot-color-' + t);
        if (dot) dot.style.background = getEffectiveColorForTarget(t);
      });

      document.querySelectorAll('[data-color-target]').forEach(btn => {
        const isAct = btn.dataset.colorTarget === state.activeColorTarget;
        btn.classList.toggle('active', isAct);
        btn.setAttribute('aria-selected', isAct ? 'true' : 'false');
      });

      const swRow = $('font-swatches-row');
      if (swRow) {
        const curHex = getEffectiveColorForTarget(state.activeColorTarget).toLowerCase();
        swRow.innerHTML = FONT_COLOR_PALETTE.map(hex => `
          <button type="button" class="font-swatch-btn ${curHex === hex.toLowerCase() ? 'active' : ''}" data-font-swatch="${hex}" style="background:${hex};" aria-label="Cor ${hex}" title="${hex}"></button>
        `).join('') + `
          <label class="font-swatch-custom" title="Escolher cor personalizada" aria-label="Cor personalizada">
            <input type="color" id="font-color-custom" value="${curHex.length === 7 ? curHex : '#ffffff'}" />
          </label>
        `;
        swRow.querySelectorAll('[data-font-swatch]').forEach(btn => {
          btn.addEventListener('click', () => {
            setReaderTargetColor(state.activeColorTarget, btn.dataset.fontSwatch);
          });
        });
        const customInp = $('font-color-custom');
        if (customInp) {
          customInp.addEventListener('input', (e) => {
            setReaderTargetColor(state.activeColorTarget, e.target.value);
          });
        }
      }

      const resetBtn = $('btn-font-reset-icon');
      if (resetBtn) {
        const hasColors = !!(state.fontColors && (state.fontColors.lyrics || state.fontColors.chords || state.fontColors.sections));
        const isDefault = Math.abs(state.fontSize - DEFAULT_FONT_SIZE) < 0.01 && Number(state.fontWeight) === DEFAULT_FONT_WEIGHT && !hasColors;
        resetBtn.disabled = isDefault;
      }
    }

    function getActiveReaderFontSize() {
      const base = state.fontSize || DEFAULT_FONT_SIZE;
      if (state.directEditMode) {
        return Math.max(11.5, Math.round((base - 3) * 2) / 2);
      }
      const stageBoost = state.stageMode ? (Number(state.stageFontBoost) || 0) : 0;
      return Math.min(32, base + stageBoost);
    }

    function getScreenChordCols(fontSizePx) {
      const area = $('reader-scroll-area');
      const sidePad = state.directEditMode ? 84 : 36;
      const availW = Math.max(200, (area && area.clientWidth ? area.clientWidth : (window.innerWidth || 360)) - sidePad);
      const charW = Math.max(6.2, (fontSizePx || getActiveReaderFontSize()) * 0.60);
      return Math.max(18, Math.floor(availW / charW) - 2);
    }

    function fitLyricsToScreen(contentText) {
      const area = $('reader-scroll-area');
      const cifraEl = $('cifra-content');
      if (!area || !cifraEl) return;

      const activeSize = getActiveReaderFontSize();
      state.maxAllowedFontSize = state.fontSize || DEFAULT_FONT_SIZE;
      cifraEl.style.fontSize = activeSize + 'px';
      cifraEl.style.fontWeight = String(state.fontWeight || DEFAULT_FONT_WEIGHT);
    }

    // Paired chord + lyric line wrapper so chords stay aligned over their exact syllables
    function wrapPairedLines(chordLine, lyricLine, maxCols) {
      const cClean = normalizeLineChars(chordLine || '').replace(/\s+$/, '');
      const lClean = normalizeLineChars(lyricLine || '').replace(/\s+$/, '');
      const len = Math.max(cClean.length, lClean.length);
      if (len <= maxCols) {
        return [{ chord: cClean, lyric: lClean, start: 0, end: len }];
      }

      const cPad = cClean.padEnd(len, ' ');
      const lPad = lClean.padEnd(len, ' ');
      const hasLyric = lClean.trim().length > 0;
      const hasChord = cClean.trim().length > 0;
      const pairs = [];
      let start = 0;

      const findBreakInRange = (fromPos, minPos) => {
        if (hasLyric) {
          for (let k = fromPos; k > minPos; k--) {
            if (lPad[k] === ' ' && (!hasChord || cPad[k] === ' ' || cPad[k - 1] === ' ')) return k;
          }
          for (let k = fromPos; k > minPos; k--) {
            if (lPad[k] === ' ') return k;
          }
          if (hasChord) {
            for (let k = fromPos; k > minPos; k--) {
              if (cPad[k] === ' ' && cPad[k - 1] !== ' ') return k;
            }
          }
        } else {
          for (let k = fromPos; k > minPos; k--) {
            if (cPad[k] === ' ' && cPad[k - 1] !== ' ') return k;
          }
        }
        return -1;
      };

      while (start < len) {
        const rem = len - start;
        if (rem <= maxCols) {
          pairs.push({
            chord: cPad.slice(start).replace(/\s+$/, ''),
            lyric: lPad.slice(start).replace(/\s+$/, ''),
            start,
            end: len
          });
          break;
        }

        const limit = start + maxCols;
        const remChunks = Math.ceil(rem / maxCols);
        const tailIfGreedy = rem - maxCols;
        const orphanThreshold = Math.max(12, Math.floor(maxCols * 0.34));
        let breakPos = -1;

        if (hasLyric && remChunks === 2 && tailIfGreedy < orphanThreshold) {
          const balancedLimit = Math.min(limit, start + Math.ceil(rem / 2) + 4);
          const balancedMin = start + Math.max(8, Math.floor(rem * 0.36));
          breakPos = findBreakInRange(balancedLimit, balancedMin);
        }

        if (breakPos === -1) {
          breakPos = findBreakInRange(limit, start);
        }

        const splitAt = breakPos !== -1 ? breakPos : limit;
        const cChunk = cPad.slice(start, splitAt).replace(/\s+$/, '');
        const lChunk = lPad.slice(start, splitAt).replace(/\s+$/, '');
        if (cChunk || lChunk) {
          pairs.push({ chord: cChunk, lyric: lChunk, start, end: splitAt });
        }

        start = splitAt;
        while (start < len && cPad[start] === ' ' && lPad[start] === ' ') {
          start++;
        }
      }
      return pairs.length ? pairs : [{ chord: cClean, lyric: lClean, start: 0, end: len }];
    }

    let _zoomBadgeTimer = null;
    function showReaderZoomBadge(label) {
      const badge = $('zoom-badge');
      if (!badge) return;
      badge.textContent = label;
      badge.classList.add('visible');
      clearTimeout(_zoomBadgeTimer);
      _zoomBadgeTimer = setTimeout(() => {
        badge.classList.remove('visible');
      }, 950);
    }

    function setupReaderGestures() {
      const area = $('reader-scroll-area');
      const cifraEl = $('cifra-content');
      let pinchStartDist = 0;
      let pinchStartFont = 17;
      let pinchActive = false;
      let swipeStartX = 0;
      let swipeStartY = 0;
      let swipeLock = ''; // 'x' | 'y' | ''
      let isSwiping = false;
      let touchDragStartX = 0;
      let touchDragStartY = 0;
      let didVerticalDrag = false;

      const resetSwipeTransform = (animated) => {
        if (!cifraEl) return;
        cifraEl.style.transition = animated ? 'transform 0.2s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.2s ease' : '';
        cifraEl.style.transform = '';
        cifraEl.style.opacity = '';
        if (animated) {
          setTimeout(() => { if (cifraEl) cifraEl.style.transition = ''; }, 210);
        }
      };

      area.addEventListener('touchstart', (e) => {
        // Não pausa nem interrompe a rolagem no toque simples ou ao segurar o dedo parado na tela;
        // só cede o controle se o usuário realmente arrastar verticalmente em touchmove.
        if (e.touches.length === 1) {
          touchDragStartX = e.touches[0].clientX;
          touchDragStartY = e.touches[0].clientY;
          didVerticalDrag = false;
        }
        if (e.touches.length === 2 && !state.directEditMode) {
          isSwiping = false;
          swipeLock = '';
          resetSwipeTransform(false);
          const dx = e.touches[0].clientX - e.touches[1].clientX;
          const dy = e.touches[0].clientY - e.touches[1].clientY;
          pinchStartDist = Math.hypot(dx, dy);
          pinchStartFont = state.fontSize || DEFAULT_FONT_SIZE;
          pinchActive = pinchStartDist > 12;
        } else if (e.touches.length === 1 && state.currentPlaylistId && !state.directEditMode && !e.target.closest('.chord-diagrams-bar')) {
          swipeStartX = e.touches[0].clientX;
          swipeStartY = e.touches[0].clientY;
          swipeLock = '';
          isSwiping = true;
        }
      }, { passive: true });

      area.addEventListener('touchmove', (e) => {
        if (e.touches.length === 2 && pinchActive && pinchStartDist > 12) {
          e.preventDefault();
          const dx = e.touches[0].clientX - e.touches[1].clientX;
          const dy = e.touches[0].clientY - e.touches[1].clientY;
          const dist = Math.hypot(dx, dy);
          const ratio = dist / pinchStartDist;
          const rawNext = pinchStartFont * ratio;
          const nextSize = Math.max(MIN_FONT_SIZE, Math.min(MAX_FONT_SIZE, Math.round(rawNext * 2) / 2));
          if (Math.abs(nextSize - (state.fontSize || DEFAULT_FONT_SIZE)) >= 0.49) {
            state.fontSize = nextSize;
            state.maxAllowedFontSize = nextSize;
            if (cifraEl) cifraEl.style.fontSize = getActiveReaderFontSize() + 'px';
            syncReaderZoomButtonsUI();
            syncReaderTopLayout();
            if (isScrollSuggestionEnabled()) {
              refreshSuggestedScrollAfterLayoutChange(null);
            }
          }
          showReaderZoomBadge(
            isScrollSuggestionEnabled()
              ? `${formatPxLabel(state.fontSize)} · ${Math.round(Number(state.scrollSpeed) || 30)}%`
              : formatPxLabel(state.fontSize)
          );
          return;
        }
        if (e.touches.length === 1 && !didVerticalDrag) {
          const dDragX = e.touches[0].clientX - touchDragStartX;
          const dDragY = e.touches[0].clientY - touchDragStartY;
          if (Math.abs(dDragY) > 12 && Math.abs(dDragY) >= Math.abs(dDragX)) {
            didVerticalDrag = true;
            state._userTouchingScroll = true;
            if (state.scrollAccumulator > 1) {
              area.scrollTop += Math.floor(state.scrollAccumulator);
            }
            state.scrollAccumulator = 0;
            const stageElDrag = $('reader-scroll-stage');
            if (stageElDrag) stageElDrag.style.transform = '';
            if (state.micScrollEnabled) pauseMicForUserScroll();
          }
        }
        if (isSwiping && e.touches.length === 1 && state.currentPlaylistId && cifraEl) {
          const dx = e.touches[0].clientX - swipeStartX;
          const dy = e.touches[0].clientY - swipeStartY;
          if (!swipeLock && (Math.abs(dx) > 12 || Math.abs(dy) > 12)) {
            swipeLock = Math.abs(dx) > Math.abs(dy) * 1.35 ? 'x' : 'y';
          }
          if (swipeLock === 'x') {
            const damped = Math.max(-72, Math.min(72, dx * 0.38));
            const alpha = Math.max(0.65, 1 - Math.abs(damped) / 220);
            cifraEl.style.transition = 'none';
            cifraEl.style.transform = `translateX(${damped.toFixed(1)}px)`;
            cifraEl.style.opacity = alpha.toFixed(2);
          }
        }
      }, { passive: false });

      area.addEventListener('touchend', (e) => {
        if (e.touches.length === 0) {
          if (didVerticalDrag || state._userTouchingScroll) {
            state._userTouchingScroll = false;
            state._userScrollUntil = performance.now() + 200;
          }
          didVerticalDrag = false;
        }
        if (pinchActive && e.touches.length < 2) {
          pinchActive = false;
          pinchStartDist = 0;
          applyFontSize(state.fontSize || DEFAULT_FONT_SIZE, true);
          showReaderZoomBadge(
            isScrollSuggestionEnabled()
              ? `${formatPxLabel(state.fontSize)} · ${Math.round(Number(state.scrollSpeed) || 30)}%`
              : formatPxLabel(state.fontSize)
          );
          return;
        }
        if (isSwiping && e.changedTouches.length === 1 && state.currentPlaylistId) {
          const dx = e.changedTouches[0].clientX - swipeStartX;
          const dy = e.changedTouches[0].clientY - swipeStartY;
          const didTrigger = Math.abs(dx) > 75 && Math.abs(dx) > Math.abs(dy) * 1.5;
          if (didTrigger) {
            resetSwipeTransform(false);
            const pl = (typeof getPlaylistById === 'function') ? getPlaylistById(state.currentPlaylistId) : state.playlists.find(p => p.id === state.currentPlaylistId);
            const validSongs = pl ? getPlayablePlaylistSongs(pl) : [];
            if (dx < 0) {
              if (state.shuffleEnabled && validSongs.length > 1) {
                const nextIdx = getNextShuffleIndex(validSongs.length);
                if (nextIdx !== -1 && validSongs[nextIdx]) {
                  showToast(`Aleatório → ${validSongs[nextIdx].title}`);
                  goToPlaylistTrack(nextIdx, true, { dir: 'next' });
                }
              } else {
                goToPlaylistTrack(state.currentPlaylistIndex + 1, false, { dir: 'next' });
              }
            } else {
              if (state.shuffleEnabled && state.shuffleOrder.length > 1 && state.shufflePos > 0) {
                state.shufflePos--;
                const prevIdx = state.shuffleOrder[state.shufflePos];
                if (validSongs[prevIdx]) showToast(`Aleatório ← ${validSongs[prevIdx].title}`);
                goToPlaylistTrack(prevIdx, true, { dir: 'prev' });
              } else {
                goToPlaylistTrack(state.currentPlaylistIndex - 1, false, { dir: 'prev' });
              }
            }
          } else {
            resetSwipeTransform(true);
          }
        } else {
          resetSwipeTransform(true);
        }
        isSwiping = false;
        swipeLock = '';
      }, { passive: true });

      area.addEventListener('touchcancel', () => {
        if (didVerticalDrag || state._userTouchingScroll) {
          state._userTouchingScroll = false;
          state._userScrollUntil = performance.now() + 180;
        }
        didVerticalDrag = false;
        pinchActive = false;
        pinchStartDist = 0;
        isSwiping = false;
        swipeLock = '';
        resetSwipeTransform(true);
      }, { passive: true });

      area.addEventListener('wheel', (e) => {
        if (e.ctrlKey) {
          e.preventDefault();
          return;
        }
        state._userScrollUntil = performance.now() + 260;
        state.scrollAccumulator = 0;
        pauseMicForUserScroll();
      }, { passive: false });

      area.addEventListener('scroll', () => {
        const currentTop = area.scrollTop;
        const now = performance.now();
        if (now >= topBarLockUntil) {
          if (!topBarCollapsed && currentTop > 30 && currentTop - lastReaderScrollTop > 8) {
            collapseTopBar();
          }
        }
        lastReaderScrollTop = Math.max(0, currentTop);
        const rv = $('reader-view');
        if (rv) {
          const autoScrollActive = !!(state.isScrolling || state.micScrollEnabled);
          const isDown = autoScrollActive && currentTop > 36;
          rv.classList.toggle('is-scrolled-down', isDown);
          if (!isDown) {
            if (rv.classList.contains('is-header-revealed')) setReaderHeaderRevealed(false);
          } else if (rv.classList.contains('is-header-revealed') && Math.abs(currentTop - headerRevealedScrollTop) > 20) {
            setReaderHeaderRevealed(false);
          }
        }
        syncReaderProgressBar();
      }, { passive: true });

      // MODO ZEN: 1 toque rápido em área neutra da cifra alterna barras (leitura 100% limpa)
      let zenTapStartX = 0;
      let zenTapStartY = 0;
      let zenTapMoved = false;
      area.addEventListener('pointerdown', (e) => {
        zenTapStartX = e.clientX;
        zenTapStartY = e.clientY;
        zenTapMoved = false;
      }, { passive: true });
      area.addEventListener('pointermove', (e) => {
        if (Math.hypot(e.clientX - zenTapStartX, e.clientY - zenTapStartY) > 10) {
          zenTapMoved = true;
        }
      }, { passive: true });
      area.addEventListener('click', (e) => {
        if (zenTapMoved || state.directEditMode) return;
        const sel = window.getSelection ? String(window.getSelection() || '').trim() : '';
        if (sel) return;
        if (state.stageMode) {
          if (e.target.closest('button, a, input, select, .chord-diagrams-bar, #stage-next-banner, .reader-song-meta-bar, #stage-hud-bar, #stage-side-rail, #stage-font-top-left')) return;
          const sp = state.stagePrefs || (typeof loadStagePrefs === 'function' ? loadStagePrefs() : { scrollMode: 'padrao' });
          if (sp.scrollMode === 'inteligente') {
            if (typeof toggleMicAutoScroll === 'function') toggleMicAutoScroll(true);
            showReaderZoomBadge(state.micScrollEnabled ? 'Escutando' : 'Pausado');
          } else if (state.isScrolling || state.micScrollEnabled) {
            if (state.micScrollEnabled) stopMicAutoScroll(true);
            stopAutoScroll();
            showReaderZoomBadge('Pausado');
          } else {
            startAutoScroll(true, false, false, 0);
            showReaderZoomBadge('Rolando');
          }
          if (typeof syncStageHudBar === 'function') syncStageHudBar();
          return;
        }
        if (e.target.closest('button, a, input, select, .chord-diagrams-bar, #stage-next-banner, .reader-song-meta-bar')) return;
        const chordHit = e.target.closest('.chord-clickable');
        if (chordHit) {
          const lockedStage = !!(state.stageMode && state.stageLockChords && !state.micScrollEnabled);
          if (!lockedStage) return;
        }
        const anyPopOpen = !!($('ctrl-pop-backdrop') && !$('ctrl-pop-backdrop').classList.contains('view-hidden'));
        if (anyPopOpen) return;
        if (state.stageMode) {
          if (state.zenMode) {
            closeCtrlPops(true, true);
            $('reader-controls').classList.add('collapsed');
            $('floating-controls-dock').classList.add('visible');
            setReaderZenMode(false);
            syncFloatingScrollControls();
            syncMiniExpandScrollButton();
            syncCountdownBadgePosition();
            scheduleStageAutoHideControls();
          } else {
            closeCtrlPops(true, true);
            setReaderZenMode(true);
          }
          return;
        }
        const wakeCard = state.restoreCardOnWake || (state.restoreExpandedScrollOnWake ? 'scroll' : null);
        if (state.zenMode && wakeCard) {
          state.restoreCardOnWake = null;
          state.restoreExpandedScrollOnWake = false;
          state.restoreCompactOnWake = false;
          setReaderZenMode(false);
          if (wakeCard === 'scroll') {
            showScrollCardLayout();
          } else if (typeof openCtrlPop === 'function') {
            openCtrlPop(wakeCard);
          }
          return;
        }
        if (state.zenMode && state.restoreCompactOnWake) {
          setReaderZenMode(false);
          showCompactControlsBar();
          return;
        }
        const dockHidden = $('reader-controls') && $('reader-controls').classList.contains('collapsed');
        const miniHidden = !$('floating-controls-dock') || !$('floating-controls-dock').classList.contains('visible');
        const scrollHidden = !$('scroll-pop') || $('scroll-pop').classList.contains('view-hidden');
        if (!state.zenMode && dockHidden && miniHidden && scrollHidden) {
          if (state.compactControlsActive) {
            showCompactControlsBar();
          } else if (state.isScrolling || state.micScrollEnabled) {
            showScrollCardLayout();
          } else {
            expandControlsBar();
          }
          return;
        }
        toggleReaderZenMode();
      });

      const miniDockEl = $('floating-controls-dock');
      if (miniDockEl) {
        miniDockEl.addEventListener('pointerdown', () => {
          if (state.stageMode && state.stageAutoHideControls && !state.zenMode) {
            scheduleStageAutoHideControls();
          }
        }, { passive: true });
      }

      ['reader-chord-diagrams-fixed', 'reader-chord-diagrams-inline'].forEach(id => {
        const bar = $(id);
        if (bar) {
          bar.addEventListener('scroll', () => syncChordDiagramsFadeMask(bar), { passive: true });
        }
      });
    }


/* Controlador do mini-player de prévia 30s (Deezer API oficial) no leitor */
(function () {
  'use strict';
  const AUDIO_PREF_KEY = 'ciframaster_show_audio_preview';
  let audioEl = null;
  let currentPreviewUrl = '';
  let currentYtQuery = '';
  let previewReqSeq = 0;

  function isAudioPreviewEnabled() {
    try { return localStorage.getItem(AUDIO_PREF_KEY) !== '0'; } catch (e) { return true; }
  }
  function syncAudioPrefSwitch() {
    const sw = document.getElementById('btn-adjust-toggle-audio-preview');
    if (!sw) return;
    const on = isAudioPreviewEnabled();
    sw.setAttribute('aria-checked', on ? 'true' : 'false');
    sw.classList.toggle('is-on', on);
  }

  function setPlayIcon(playing) {
    try {
      if (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.NativeGoogleAuth && window.Capacitor.Plugins.NativeGoogleAuth.setAudioPreviewPlaying) {
        window.Capacitor.Plugins.NativeGoogleAuth.setAudioPreviewPlaying({ playing: !!playing }).catch(() => {});
      }
    } catch (e) {}
    const btn = document.getElementById('btn-reader-audio-play');
    if (!btn) return;
    btn.innerHTML = playing
      ? '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>'
      : '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><polygon points="7 5 19 12 7 19 7 5"/></svg>';
  }

  function syncReaderAudioPosition() {
    const wrap = document.getElementById('reader-audio-bar-wrap');
    if (!wrap || wrap.classList.contains('view-hidden')) return;

    let topPx = 10;
    const topDock = document.getElementById('floating-top-dock');
    if (topDock && !topDock.classList.contains('collapsed') && !topDock.classList.contains('view-hidden')) {
      const st = getComputedStyle(topDock);
      const r = topDock.getBoundingClientRect();
      if (st.display !== 'none' && parseFloat(st.opacity || '1') > 0.1 && r.height > 4 && r.bottom > 0) {
        topPx = Math.max(topPx, r.bottom + 8);
      }
    }

    const fixedDiag = document.getElementById('reader-chord-diagrams-fixed');
    if (fixedDiag && !fixedDiag.classList.contains('view-hidden')) {
      const r = fixedDiag.getBoundingClientRect();
      if (r.height > 4 && r.bottom > 0) {
        topPx = Math.max(topPx, r.bottom + 8);
      }
    }

    const inlineDiag = document.getElementById('reader-chord-diagrams-inline');
    if (inlineDiag && !inlineDiag.classList.contains('view-hidden')) {
      const r = inlineDiag.getBoundingClientRect();
      if (r.height > 4 && r.bottom > topPx) {
        topPx = Math.max(topPx, r.bottom + 8);
      }
    }

    wrap.style.top = Math.round(topPx) + 'px';
  }

  function startOrToggleAudio() {
    if (!currentPreviewUrl) return;
    if (!audioEl) {
      audioEl = new Audio();
      audioEl.addEventListener('timeupdate', () => {
        const fill = document.getElementById('reader-audio-fill');
        if (fill && audioEl.duration > 0) {
          fill.style.width = Math.min(100, (audioEl.currentTime / audioEl.duration) * 100) + '%';
        }
      });
      audioEl.addEventListener('ended', () => {
        setPlayIcon(false);
        const fill = document.getElementById('reader-audio-fill');
        if (fill) fill.style.width = '0%';
      });
    }
    if (!audioEl.paused) {
      audioEl.pause();
      setPlayIcon(false);
      return;
    }
    if (audioEl.src !== currentPreviewUrl) audioEl.src = currentPreviewUrl;
    audioEl.play().then(() => setPlayIcon(true)).catch(() => setPlayIcon(false));
  }

  window.stopReaderAudioPreview = function () {
    previewReqSeq++;
    if (audioEl) {
      try { audioEl.pause(); audioEl.currentTime = 0; } catch (e) {}
    }
    setPlayIcon(false);
    const fill = document.getElementById('reader-audio-fill');
    if (fill) fill.style.width = '0%';
    const wrap = document.getElementById('reader-audio-bar-wrap');
    if (wrap) {
      wrap.classList.add('view-hidden');
      wrap.classList.add('is-collapsed');
    }
  };

  window.loadReaderAudioPreview = async function (song) {
    window.stopReaderAudioPreview();
    syncAudioPrefSwitch();
    if (!song || !song.title || !isAudioPreviewEnabled()) return;
    const mySeq = ++previewReqSeq;
    const artist = (song.artist && song.artist !== 'Artista não informado') ? song.artist : '';
    currentYtQuery = (artist + ' ' + song.title).trim();

    try {
      const resp = await fetch('/api/preview?title=' + encodeURIComponent(song.title) + '&artist=' + encodeURIComponent(artist));
      if (!resp.ok || mySeq !== previewReqSeq) return;
      const data = await resp.json();
      if (mySeq !== previewReqSeq || !data || !data.preview) return;
      const rv = document.getElementById('reader-view');
      if (!rv || rv.classList.contains('view-hidden') || !isAudioPreviewEnabled()) return;

      currentPreviewUrl = data.preview;
      const lbl = document.getElementById('reader-audio-label');
      if (lbl) lbl.textContent = 'Prévia 30s';
      const wrap = document.getElementById('reader-audio-bar-wrap');
      if (wrap) {
        wrap.classList.add('is-collapsed');
        wrap.classList.remove('view-hidden');
        requestAnimationFrame(syncReaderAudioPosition);
        setTimeout(syncReaderAudioPosition, 160);
      }
    } catch (e) {}
  };

  document.addEventListener('DOMContentLoaded', () => {
    syncAudioPrefSwitch();
    const miniBtn = document.getElementById('btn-reader-audio-mini');
    const playBtn = document.getElementById('btn-reader-audio-play');
    const ytBtn = document.getElementById('btn-reader-audio-yt');
    const closeBtn = document.getElementById('btn-reader-audio-close');
    const toggleBtn = document.getElementById('btn-adjust-toggle-audio-preview');

    if (miniBtn) {
      miniBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const wrap = document.getElementById('reader-audio-bar-wrap');
        if (wrap) wrap.classList.remove('is-collapsed');
        requestAnimationFrame(syncReaderAudioPosition);
        startOrToggleAudio();
      });
    }
    if (playBtn) {
      playBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        startOrToggleAudio();
      });
    }
    if (ytBtn) {
      ytBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (audioEl && !audioEl.paused) { audioEl.pause(); setPlayIcon(false); }
        if (currentYtQuery) {
          window.open('https://www.youtube.com/results?search_query=' + encodeURIComponent(currentYtQuery), '_blank', 'noopener,noreferrer');
        }
      });
    }
    if (closeBtn) {
      closeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (audioEl && !audioEl.paused) { audioEl.pause(); setPlayIcon(false); }
        const wrap = document.getElementById('reader-audio-bar-wrap');
        if (wrap) wrap.classList.add('is-collapsed');
      });
    }
    if (toggleBtn) {
      toggleBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const next = !isAudioPreviewEnabled();
        try { localStorage.setItem(AUDIO_PREF_KEY, next ? '1' : '0'); } catch (err) {}
        syncAudioPrefSwitch();
        if (next) {
          const s = typeof state !== 'undefined' && Array.isArray(state.songs) ? state.songs.find(x => x.id === state.currentSongId) : null;
          if (s) window.loadReaderAudioPreview(s);
        } else {
          window.stopReaderAudioPreview();
        }
      });
    }

    const scrollArea = document.getElementById('reader-scroll-area');
    if (scrollArea) {
      scrollArea.addEventListener('scroll', () => requestAnimationFrame(syncReaderAudioPosition), { passive: true });
    }
    const obsIds = ['floating-top-dock', 'reader-chord-diagrams-fixed', 'reader-chord-diagrams-inline', 'reader-view'];
    const mo = new MutationObserver(() => {
      requestAnimationFrame(syncReaderAudioPosition);
      setTimeout(syncReaderAudioPosition, 160);
    });
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => requestAnimationFrame(syncReaderAudioPosition)) : null;
    obsIds.forEach((id) => {
      const el = document.getElementById(id);
      if (el) {
        mo.observe(el, { attributes: true, attributeFilter: ['class', 'style'], childList: true });
        if (ro) ro.observe(el);
      }
    });
    window.addEventListener('resize', syncReaderAudioPosition);
  });
})();
