    // Interceptador global de 401 para o PWA: quando o controle de acesso opcional (APP_ACCESS_KEY) estiver ativo
    // e a sessão expirar, redireciona para a tela de autenticação sem afetar o uso offline.
    (function installAuthFetchGuard() {
      if (typeof window === 'undefined' || typeof window.fetch !== 'function' || window.__cmAuthFetchWrapped) return;
      window.__cmAuthFetchWrapped = true;
      const origFetch = window.fetch.bind(window);
      let reloadingForAuth = false;
      window.fetch = function (input, init) {
        return origFetch(input, init).then((resp) => {
          try {
            if (resp && resp.status === 401 && !reloadingForAuth && navigator.onLine !== false) {
              const rawUrl = typeof input === 'string' ? input : (input && input.url ? input.url : '');
              const parsed = new URL(rawUrl, window.location.origin);
              if (
                parsed.origin === window.location.origin &&
                parsed.pathname.startsWith('/api/') &&
                !parsed.pathname.startsWith('/api/auth/') &&
                parsed.pathname !== '/api/health'
              ) {
                reloadingForAuth = true;
                window.location.replace('/');
              }
            }
          } catch (e) {}
          return resp;
        });
      };
    })();

    // INIT & EVENT LISTENERS
    document.addEventListener('DOMContentLoaded', async () => {
      initTheme();
      applyPlayerPrefs();
      populateKeyAndCapoSelects();
      await loadData();
      // ========================================================================
      // POP-UP REDONDO FLUTUANTE DE FILA + POP-UP QUASE EM TELA CHEIA DO SETLIST
      // Inicializado ANTES de renderHome() e sem depender de nenhuma rede!
      // ========================================================================
      const FLOATING_QUEUE_STORAGE_KEY = 'ciframaster_floating_quick_queue_v1';
      let floatingQuickQueueIds = (() => {
        try {
          const parsed = JSON.parse(sessionStorage.getItem(FLOATING_QUEUE_STORAGE_KEY) || '[]');
          return Array.isArray(parsed) ? parsed.filter(id => typeof id === 'string' && id) : [];
        } catch (e) {
          return [];
        }
      })();
      let floatingQuickQueueSourcePlId = null;
      let floatingQuickQueueSourceLabel = '';
      let activeSqqPlaylistId = null;
      let activeSqqGroup = null;

      function ensureFloatingQueueDom() {
        let fab = $('floating-queue-fab');
        if (!fab) {
          fab = document.createElement('div');
          fab.id = 'floating-queue-fab';
          fab.className = 'floating-queue-fab view-hidden';
          fab.setAttribute('role', 'button');
          fab.setAttribute('tabindex', '0');
          fab.setAttribute('aria-label', 'Abrir fila montada');
          fab.title = 'Toque para abrir a fila · Segure e arraste para mover ou cancelar';
          fab.innerHTML = `
            <span class="fq-fab-badge" id="floating-queue-fab-count">0</span>
            <svg class="ico-svg fq-fab-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h12"/><path d="M4 12h12"/><path d="M4 18h7"/><path d="M16 15v6"/><path d="M13 18h6"/></svg>
            <span class="fq-fab-lbl">Fila</span>
          `;
          document.body.appendChild(fab);
        } else if (fab.parentElement !== document.body) {
          document.body.appendChild(fab);
        }

        let backdrop = $('floating-queue-drag-backdrop');
        if (!backdrop) {
          backdrop = document.createElement('div');
          backdrop.id = 'floating-queue-drag-backdrop';
          backdrop.className = 'floating-queue-drag-backdrop view-hidden';
          backdrop.setAttribute('aria-hidden', 'true');
          document.body.appendChild(backdrop);
        } else if (backdrop.parentElement !== document.body) {
          document.body.appendChild(backdrop);
        }

        let trash = $('floating-queue-trash');
        if (!trash) {
          trash = document.createElement('div');
          trash.id = 'floating-queue-trash';
          trash.className = 'floating-queue-trash view-hidden';
          trash.setAttribute('aria-hidden', 'true');
          trash.innerHTML = `
            <div class="fq-trash-circle" id="floating-queue-trash-circle">
              <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
            </div>
            <span class="fq-trash-hint">Arraste aqui para cancelar</span>
          `;
          document.body.appendChild(trash);
        } else if (trash.parentElement !== document.body) {
          document.body.appendChild(trash);
        }
        return { fab, trash, backdrop };
      }

      function _persistFloatingQuickQueue() {
        try {
          sessionStorage.setItem(FLOATING_QUEUE_STORAGE_KEY, JSON.stringify(floatingQuickQueueIds));
        } catch (e) {}
      }

      window.isSongInFloatingQuickQueue = function isSongInFloatingQuickQueue(songId) {
        return !!songId && floatingQuickQueueIds.includes(songId);
      };

      function syncAllQuickQueueButtonsUI() {
        const set = new Set(floatingQuickQueueIds);
        document.querySelectorAll('[data-loose-add-queue], [data-recent-add-queue]').forEach(btn => {
          const sid = btn.dataset.looseAddQueue || btn.dataset.recentAddQueue || '';
          const active = set.has(sid);
          btn.classList.toggle('is-in-queue', active);
          btn.setAttribute('aria-pressed', active ? 'true' : 'false');
          btn.title = active ? 'Remover da fila' : 'Adicionar à fila';
          const svg = btn.querySelector('svg');
          if (svg) {
            svg.innerHTML = active
              ? '<path d="M20 6 9 17l-5-5"/>'
              : '<path d="M4 6h12"/><path d="M4 12h12"/><path d="M4 18h7"/><path d="M16 15v6"/><path d="M13 18h6"/>';
          }
        });
        document.querySelectorAll('[data-sqq-toggle-song]').forEach(row => {
          const sid = row.dataset.sqqToggleSong || '';
          const active = set.has(sid);
          row.classList.toggle('is-in-queue', active);
          const btn = row.querySelector('.sqq-add-btn');
          if (btn) {
            btn.classList.toggle('is-in-queue', active);
            btn.setAttribute('aria-pressed', active ? 'true' : 'false');
            btn.setAttribute('aria-label', active ? 'Remover da fila' : 'Adicionar à fila');
            const svg = btn.querySelector('svg');
            if (svg) {
              svg.innerHTML = active
                ? '<path d="M20 6 9 17l-5-5"/>'
                : '<path d="M4 6h12"/><path d="M4 12h12"/><path d="M4 18h7"/><path d="M16 15v6"/><path d="M13 18h6"/>';
            }
          }
        });
      }

      window.syncFloatingQueueFab = function syncFloatingQueueFab(animateBump) {
        floatingQuickQueueIds = floatingQuickQueueIds.filter(id => state.songs.some(s => s.id === id));
        _persistFloatingQuickQueue();
        const { fab, trash, backdrop } = ensureFloatingQueueDom();
        const cntEl = $('floating-queue-fab-count');
        const count = floatingQuickQueueIds.length;
        syncAllQuickQueueButtonsUI();
        if (!fab) return;
        if (cntEl) cntEl.textContent = String(count);
        if (count > 0) {
          const wasHidden = fab.classList.contains('view-hidden');
          fab.classList.remove('view-hidden');
          fab.style.display = 'flex';
          fab.setAttribute('aria-label', `Abrir fila com ${count} ${count === 1 ? 'música' : 'músicas'}`);
          if (wasHidden || animateBump) {
            fab.classList.remove('is-bump');
            void fab.offsetWidth;
            fab.classList.add('is-bump');
          }
        } else {
          fab.classList.add('view-hidden');
          fab.style.display = '';
          fab.classList.remove('is-dragging', 'is-over-trash', 'is-bump');
          fab.style.left = '';
          fab.style.top = '';
          fab.style.right = '';
          fab.style.bottom = '';
          floatingQuickQueueSourcePlId = null;
          floatingQuickQueueSourceLabel = '';
          if (trash) {
            trash.classList.add('view-hidden');
            trash.classList.remove('is-visible', 'is-hot');
          }
          if (backdrop) {
            backdrop.classList.add('view-hidden');
            backdrop.classList.remove('is-visible');
          }
        }
      };

      window.setFloatingQuickQueueIds = function setFloatingQuickQueueIds(ids) {
        floatingQuickQueueIds = Array.from(new Set((ids || []).filter(id => state.songs.some(s => s.id === id))));
        syncFloatingQueueFab(false);
      };

      window.clearFloatingQuickQueue = function clearFloatingQuickQueue(silent) {
        floatingQuickQueueIds = [];
        syncFloatingQueueFab(false);
        if (!silent) showToast('Fila cancelada.');
      };

      window.toggleSongInFloatingQuickQueue = function toggleSongInFloatingQuickQueue(songId, opts) {
        if (!songId || !state.songs.some(s => s.id === songId)) return;
        const song = state.songs.find(s => s.id === songId);
        const idx = floatingQuickQueueIds.indexOf(songId);
        if (typeof cmHaptic === 'function') cmHaptic(10);
        if (opts && opts.sourcePlId) {
          floatingQuickQueueSourcePlId = opts.sourcePlId;
          floatingQuickQueueSourceLabel = opts.sourceLabel || '';
        }
        if (idx >= 0) {
          floatingQuickQueueIds.splice(idx, 1);
          syncFloatingQueueFab(true);
          showToast(`"${song ? song.title : 'Música'}" removida da fila.`);
        } else {
          floatingQuickQueueIds.push(songId);
          syncFloatingQueueFab(true);
          showToast(`"${song ? song.title : 'Música'}" adicionada à fila (${floatingQuickQueueIds.length})!`, 'success');
        }
      };

      // ---- POP-UP LIMPO QUASE EM TELA CHEIA: MÚSICAS DO SETLIST OU GRUPO COM "+" PARA A FILA ----
      function renderSetlistQuickQueueList() {
        const listEl = $('sqq-songs-list');
        if (!listEl) return;
        let modalTitle = 'Músicas';
        let rawIds = [];
        if (activeSqqPlaylistId) {
          const pl = state.playlists.find(p => p.id === activeSqqPlaylistId);
          if (!pl) return;
          modalTitle = pl.name || 'Setlist';
          rawIds = Array.isArray(pl.songIds) ? pl.songIds : [];
        } else if (activeSqqGroup && Array.isArray(activeSqqGroup.songIds)) {
          modalTitle = activeSqqGroup.title || 'Músicas';
          rawIds = activeSqqGroup.songIds;
        } else {
          return;
        }
        const allSongs = rawIds.map(id => state.songs.find(s => s.id === id)).filter(Boolean);
        const q = ($('sqq-search-input') && $('sqq-search-input').value || '').trim().toLowerCase();
        const filtered = q
          ? allSongs.filter(s =>
              (s.title || '').toLowerCase().includes(q) ||
              (s.artist || '').toLowerCase().includes(q)
            )
          : allSongs;

        const searchWrap = $('sqq-search-wrap');
        if (searchWrap) searchWrap.classList.toggle('view-hidden', allSongs.length <= 8);

        if ($('sqq-modal-title')) $('sqq-modal-title').textContent = modalTitle;
        if ($('sqq-modal-sub')) {
          $('sqq-modal-sub').textContent = `${allSongs.length} ${allSongs.length === 1 ? 'música' : 'músicas'} · Toque no + para montar a fila`;
        }

        if (!filtered.length) {
          listEl.innerHTML = `<div class="sqq-empty">${allSongs.length ? 'Nenhuma música encontrada neste filtro.' : 'Nenhuma música disponível aqui.'}</div>`;
          return;
        }

        const noteFallbackSvg = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/></svg>';
        listEl.innerHTML = filtered.map(s => {
          const inQ = isSongInFloatingQuickQueue(s.id);
          const covUrl = typeof _lookupCachedSongCoverUrl === 'function' ? _lookupCachedSongCoverUrl(s) : '';
          const covHtml = covUrl
            ? `<div class="sqq-song-cover" aria-hidden="true"><img src="${escapeHtml(covUrl)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.parentNode.classList.add('is-fallback');this.remove()" /><span class="sqq-song-cover-fallback">${noteFallbackSvg}</span></div>`
            : `<div class="sqq-song-cover is-fallback" aria-hidden="true"><span class="sqq-song-cover-fallback">${noteFallbackSvg}</span></div>`;
          return `
            <div class="sqq-song-row ${inQ ? 'is-in-queue' : ''}" data-sqq-toggle-song="${escapeHtml(s.id)}" role="button" tabindex="0">
              ${covHtml}
              <div class="sqq-song-info">
                <div class="sqq-song-title">${escapeHtml(s.title)}</div>
                <div class="sqq-song-sub">
                  <span class="sqq-song-artist">${escapeHtml(s.artist || 'Artista')}</span>
                  <span class="sqq-song-sep" aria-hidden="true">·</span>
                  <span class="sqq-song-key">${escapeHtml(s.key || 'C')}</span>
                  ${s.capo ? `<span class="sqq-song-capo">· C${s.capo}</span>` : ''}
                </div>
              </div>
              <button type="button" class="sqq-add-btn ${inQ ? 'is-in-queue' : ''}" aria-label="${inQ ? 'Remover da fila' : 'Adicionar à fila'}" aria-pressed="${inQ ? 'true' : 'false'}">
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inQ ? '<path d="M20 6 9 17l-5-5"/>' : '<path d="M12 5v14"/><path d="M5 12h14"/>'}</svg>
              </button>
            </div>
          `;
        }).join('');
      }

      window.openSetlistQuickQueueModal = function openSetlistQuickQueueModal(playlistId) {
        const pl = state.playlists.find(p => p.id === playlistId);
        const modal = $('setlist-quick-queue-modal');
        if (!pl || !modal) return;
        activeSqqGroup = null;
        activeSqqPlaylistId = pl.id;
        if ($('sqq-search-input')) $('sqq-search-input').value = '';
        renderSetlistQuickQueueList();
        const listEl = $('sqq-songs-list');
        if (listEl) listEl.scrollTop = 0;
        if (typeof cancelHideAnim === 'function') cancelHideAnim(modal);
        const wasOpen = !modal.classList.contains('view-hidden');
        modal.classList.remove('view-hidden');
        if (!wasOpen && typeof pushNav === 'function') pushNav('setlist-quick-queue');
        syncFloatingQueueFab(false);
      };

      window.openGroupQuickQueueModal = function openGroupQuickQueueModal(songIds, title) {
        const modal = $('setlist-quick-queue-modal');
        const validIds = Array.isArray(songIds) ? songIds.filter(id => state.songs.some(s => s.id === id)) : [];
        if (!modal || !validIds.length) return;
        activeSqqPlaylistId = null;
        activeSqqGroup = { title: title || 'Músicas', songIds: validIds };
        if ($('sqq-search-input')) $('sqq-search-input').value = '';
        renderSetlistQuickQueueList();
        const listEl = $('sqq-songs-list');
        if (listEl) listEl.scrollTop = 0;
        if (typeof cancelHideAnim === 'function') cancelHideAnim(modal);
        const wasOpen = !modal.classList.contains('view-hidden');
        modal.classList.remove('view-hidden');
        if (!wasOpen && typeof pushNav === 'function') pushNav('setlist-quick-queue');
        syncFloatingQueueFab(false);
      };

      window.closeSetlistQuickQueueModal = function closeSetlistQuickQueueModal(skipHistory) {
        const modal = $('setlist-quick-queue-modal');
        const wasOpen = !!(modal && !modal.classList.contains('view-hidden'));
        if (!wasOpen) return;
        if (typeof hideWithAnim === 'function') hideWithAnim(modal, 160);
        else modal.classList.add('view-hidden');
        activeSqqPlaylistId = null;
        activeSqqGroup = null;
        if (skipHistory === 'replace') {
          if (typeof markNavReplace === 'function') markNavReplace('setlist-quick-queue');
        } else if (skipHistory !== true && typeof popNav === 'function') {
          popNav('setlist-quick-queue');
        }
      };

      (function bindSetlistQuickQueueModalEvents() {
        const modal = $('setlist-quick-queue-modal');
        const closeBtn = $('btn-close-sqq-modal');
        const listEl = $('sqq-songs-list');
        const searchInp = $('sqq-search-input');
        if (closeBtn) {
          closeBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            closeSetlistQuickQueueModal(false);
          });
        }
        if (modal) {
          modal.addEventListener('click', (e) => {
            if (e.target === modal) closeSetlistQuickQueueModal(false);
          });
        }
        if (searchInp) {
          searchInp.addEventListener('input', () => renderSetlistQuickQueueList());
        }
        if (listEl) {
          listEl.addEventListener('click', (e) => {
            const row = e.target.closest('[data-sqq-toggle-song]');
            if (!row) return;
            e.stopPropagation();
            const sid = row.dataset.sqqToggleSong;
            const pl = activeSqqPlaylistId ? state.playlists.find(p => p.id === activeSqqPlaylistId) : null;
            toggleSongInFloatingQuickQueue(sid, pl ? { sourcePlId: pl.id, sourceLabel: pl.name } : undefined);
          });
        }
      })();

      (function initFloatingQueueFabInteractions() {
        const { fab, trash, backdrop } = ensureFloatingQueueDom();
        if (!fab || fab.dataset.fqBound === '1') return;
        fab.dataset.fqBound = '1';

        let pointerActive = false;
        let pointerId = null;
        let startX = 0;
        let startY = 0;
        let origLeft = 0;
        let origTop = 0;
        let curLeft = 0;
        let curTop = 0;
        let isDragging = false;
        let holdTimer = null;
        let overTrash = false;
        let suppressClickUntil = 0;

        const showTrashZone = (show) => {
          const tr = $('floating-queue-trash') || trash;
          const bd = $('floating-queue-drag-backdrop') || backdrop;
          if (show) {
            if (bd) {
              bd.classList.remove('view-hidden');
              void bd.offsetWidth;
              bd.classList.add('is-visible');
            }
            if (tr) {
              tr.classList.remove('view-hidden');
              tr.setAttribute('aria-hidden', 'false');
              void tr.offsetWidth;
              tr.classList.add('is-visible');
            }
          } else {
            if (bd) {
              bd.classList.remove('is-visible');
              setTimeout(() => {
                if (bd && !bd.classList.contains('is-visible')) bd.classList.add('view-hidden');
              }, 200);
            }
            if (tr) {
              tr.classList.remove('is-visible', 'is-hot');
              tr.setAttribute('aria-hidden', 'true');
              setTimeout(() => {
                if (tr && !tr.classList.contains('is-visible')) tr.classList.add('view-hidden');
              }, 200);
            }
          }
        };

        const enterDragMode = () => {
          if (isDragging) return;
          isDragging = true;
          const rect = fab.getBoundingClientRect();
          origLeft = rect.left;
          origTop = rect.top;
          curLeft = origLeft;
          curTop = origTop;
          fab.style.transition = 'none';
          fab.style.right = 'auto';
          fab.style.bottom = 'auto';
          fab.style.left = `${Math.round(curLeft)}px`;
          fab.style.top = `${Math.round(curTop)}px`;
          fab.classList.add('is-dragging');
          showTrashZone(true);
          if (typeof cmHaptic === 'function') cmHaptic(14);
        };

        const checkOverTrash = (cx, cy) => {
          const tc = $('floating-queue-trash-circle');
          if (!tc) return false;
          const tr = tc.getBoundingClientRect();
          const tx = tr.left + tr.width / 2;
          const ty = tr.top + tr.height / 2;
          return Math.hypot(cx - tx, cy - ty) <= Math.max(58, tr.width * 0.95);
        };

        const snapFabToEdge = () => {
          const rect = fab.getBoundingClientRect();
          const vw = window.innerWidth || 360;
          const vh = window.innerHeight || 700;
          const margin = 14;
          const minTop = 64;
          const maxTop = Math.max(minTop, vh - rect.height - 82);
          const snappedTop = Math.max(minTop, Math.min(maxTop, curTop));
          const snappedLeft = (curLeft + rect.width / 2) < (vw / 2)
            ? margin
            : Math.max(margin, vw - rect.width - margin);
          fab.style.transition = 'left 0.24s cubic-bezier(0.22, 1, 0.36, 1), top 0.24s cubic-bezier(0.22, 1, 0.36, 1), transform 0.18s ease';
          fab.style.left = `${Math.round(snappedLeft)}px`;
          fab.style.top = `${Math.round(snappedTop)}px`;
          setTimeout(() => { if (fab) fab.style.transition = ''; }, 260);
        };

        const onPointerDown = (e) => {
          if (e.button !== undefined && e.button !== 0) return;
          e.stopPropagation();
          pointerActive = true;
          pointerId = e.pointerId;
          isDragging = false;
          overTrash = false;
          startX = e.clientX;
          startY = e.clientY;
          try { fab.setPointerCapture(e.pointerId); } catch (_) {}
          clearTimeout(holdTimer);
          holdTimer = setTimeout(() => {
            if (pointerActive) enterDragMode();
          }, 220);
        };

        const onPointerMove = (e) => {
          if (!pointerActive || (pointerId !== null && e.pointerId !== pointerId)) return;
          const dx = e.clientX - startX;
          const dy = e.clientY - startY;
          if (!isDragging && Math.hypot(dx, dy) > 10) {
            clearTimeout(holdTimer);
            enterDragMode();
          }
          if (!isDragging) return;
          e.preventDefault();
          const w = fab.offsetWidth || 62;
          const h = fab.offsetHeight || 62;
          const vw = window.innerWidth || 360;
          const vh = window.innerHeight || 700;
          curLeft = Math.max(6, Math.min(vw - w - 6, origLeft + dx));
          curTop = Math.max(12, Math.min(vh - h - 12, origTop + dy));
          fab.style.left = `${Math.round(curLeft)}px`;
          fab.style.top = `${Math.round(curTop)}px`;

          const hit = checkOverTrash(curLeft + w / 2, curTop + h / 2);
          if (hit !== overTrash) {
            overTrash = hit;
            fab.classList.toggle('is-over-trash', overTrash);
            const tr = $('floating-queue-trash') || trash;
            if (tr) tr.classList.toggle('is-hot', overTrash);
            if (overTrash && typeof cmHaptic === 'function') cmHaptic(18);
          }
        };

        const finishPointer = (cancelled) => {
          if (!pointerActive) return;
          pointerActive = false;
          clearTimeout(holdTimer);
          holdTimer = null;
          if (pointerId !== null) {
            try { fab.releasePointerCapture(pointerId); } catch (_) {}
          }
          pointerId = null;

          if (isDragging) {
            suppressClickUntil = performance.now() + 350;
            fab.classList.remove('is-dragging', 'is-over-trash');
            showTrashZone(false);
            const dropCancel = !cancelled && overTrash;
            isDragging = false;
            overTrash = false;
            if (dropCancel) {
              if (typeof cmHaptic === 'function') cmHaptic(22);
              clearFloatingQuickQueue(false);
            } else {
              snapFabToEdge();
            }
          }
        };

        fab.addEventListener('pointerdown', onPointerDown);
        fab.addEventListener('pointermove', onPointerMove);
        fab.addEventListener('pointerup', () => finishPointer(false));
        fab.addEventListener('pointercancel', () => finishPointer(true));
        fab.addEventListener('contextmenu', (e) => e.preventDefault());

        const openQuickQueueModal = () => {
          if (!floatingQuickQueueIds.length) return;
          const sqqModal = $('setlist-quick-queue-modal');
          if (sqqModal && !sqqModal.classList.contains('view-hidden')) {
            closeSetlistQuickQueueModal('replace');
          }
          if (typeof openQueueBuilderModal === 'function') {
            openQueueBuilderModal(floatingQuickQueueSourcePlId || null, false, {
              prefillSongIds: [...floatingQuickQueueIds],
              sourceLabel: floatingQuickQueueSourceLabel || 'Fila rápida',
              suggestedName: '',
              fromFloatingQuickQueue: true
            });
          }
        };

        fab.addEventListener('click', (e) => {
          e.stopPropagation();
          if (performance.now() < suppressClickUntil) return;
          if (typeof cmHaptic === 'function') cmHaptic(8);
          openQuickQueueModal();
        });
        fab.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            openQuickQueueModal();
          }
        });
      })();

      renderHome();
      syncFloatingQueueFab(false);
      setupReaderGestures();
      (function initEdgeSwipeGestures() {
        let sx = 0, sy = 0, activeKind = '';
        document.addEventListener('touchstart', (e) => {
          if (e.touches.length !== 1) { activeKind = ''; return; }
          if (e.target.closest('input[type="range"], .chord-diagrams-bar, .tabs-bar')) { activeKind = ''; return; }
          const t = e.touches[0];
          sx = t.clientX;
          sy = t.clientY;
          const dr = $('side-drawer');
          const cfg = $('settings-modal');
          if (cfg && cfg.classList.contains('open')) {
            activeKind = 'close-settings';
          } else if (dr && dr.classList.contains('open')) {
            activeKind = 'close-drawer';
          } else {
            const homeVis = $('home-view') && !$('home-view').classList.contains('view-hidden');
            const homeSearching = $('home-view') && $('home-view').classList.contains('is-repertoire-searching');
            const anyOverlay =
              (typeof tunerState !== 'undefined' && tunerState.open) ||
              (typeof metronomeState !== 'undefined' && metronomeState.open) ||
              !!document.querySelector('.modal-overlay:not(.view-hidden)');
            if (homeVis && !homeSearching && !anyOverlay && sx <= 26) {
              activeKind = state.stageMode ? 'exit-stage-mode' : 'open-drawer';
            } else {
              activeKind = '';
            }
          }
        }, { passive: true });

        document.addEventListener('touchend', (e) => {
          if (!activeKind || !e.changedTouches || !e.changedTouches[0]) return;
          const t = e.changedTouches[0];
          const dx = t.clientX - sx;
          const dy = t.clientY - sy;
          const kind = activeKind;
          activeKind = '';
          if (Math.abs(dx) < 54 || Math.abs(dx) < Math.abs(dy) * 1.35) return;
          if (kind === 'exit-stage-mode' && dx > 54) {
            if (typeof confirmExitStageMode === 'function') confirmExitStageMode(false);
          } else if (kind === 'open-drawer' && dx > 54) {
            openSideDrawer();
            if (typeof cmHaptic === 'function') cmHaptic(8);
          } else if (kind === 'close-drawer' && dx < -54) {
            closeSideDrawer(false);
          } else if (kind === 'close-settings' && dx < -54) {
            if (typeof currentSettingsSection !== 'undefined' && currentSettingsSection !== 'main' && typeof setSettingsSection === 'function') {
              setSettingsSection('main', 'back');
              if (typeof syncSettingsModalUI === 'function') syncSettingsModalUI();
            } else {
              closeSettingsModal(false);
            }
          }
        }, { passive: true });
      })();
      setupPWA();
      // Remove parâmetro temporário de bust pós-atualização
      try {
        const curUrl = new URL(location.href);
        if (curUrl.searchParams.has('_upd')) {
          curUrl.searchParams.delete('_upd');
          history.replaceState(history.state, '', curUrl.pathname + curUrl.search + curUrl.hash);
        }
      } catch (e) {}

      // Detector de atualização após upload no Git + redeploy no Render
      const APP_VERSION_KEY = 'ciframaster_installed_version';
      let pendingServerVersion = '';
      let lastUpdateCheckAt = 0;

      function openAppUpdateModal(newVer, shortCommit) {
        const modal = $('app-update-modal');
        if (!modal) return;
        const homeVis = $('home-view') && !$('home-view').classList.contains('view-hidden');
        if (!homeVis) return;
        pendingServerVersion = newVer || '';
        const badge = $('app-update-version-badge');
        if (badge) {
          badge.textContent = shortCommit ? `Build ${shortCommit}` : (newVer ? `Versão ${newVer}` : '');
          badge.classList.toggle('view-hidden', !badge.textContent);
        }
        modal.classList.remove('view-hidden');
      }

      async function applyAppUpdateAndReload() {
        const btn = $('btn-app-update-now');
        if (btn) {
          btn.disabled = true;
          btn.textContent = 'Limpando cache...';
        }
        try {
          if (pendingServerVersion) {
            localStorage.setItem(APP_VERSION_KEY, pendingServerVersion);
          }
        } catch (e) {}
        try {
          if ('caches' in window) {
            const keys = await caches.keys();
            await Promise.all(keys.map(k => caches.delete(k)));
          }
        } catch (e) {}
        try {
          if ('serviceWorker' in navigator) {
            const regs = await navigator.serviceWorker.getRegistrations();
            await Promise.all(regs.map(r => r.unregister()));
          }
        } catch (e) {}
        try {
          const nextUrl = new URL(location.href);
          nextUrl.searchParams.set('_upd', String(Date.now()));
          location.replace(nextUrl.toString());
        } catch (e) {
          location.reload();
        }
      }

      async function checkAppUpdateAvailable(force) {
        const now = Date.now();
        if (!force && now - lastUpdateCheckAt < 45000) return;
        lastUpdateCheckAt = now;
        try {
          const resp = await fetch(`/api/version?t=${now}`, { cache: 'no-store' });
          if (!resp.ok) return;
          const data = await resp.json();
          const serverVer = String((data && data.version) || '').trim();
          if (!serverVer) return;
          let installedVer = '';
          try { installedVer = localStorage.getItem(APP_VERSION_KEY) || ''; } catch (e) {}
          if (!installedVer) {
            try { localStorage.setItem(APP_VERSION_KEY, serverVer); } catch (e) {}
            return;
          }
          if (installedVer !== serverVer) {
            openAppUpdateModal(serverVer, (data && data.commit) || '');
          }
        } catch (e) {}
      }

      if ($('btn-app-update-now')) {
        $('btn-app-update-now').addEventListener('click', (e) => {
          e.stopPropagation();
          applyAppUpdateAndReload();
        });
      }
      if ($('btn-app-update-later')) {
        $('btn-app-update-later').addEventListener('click', (e) => {
          e.stopPropagation();
          if ($('app-update-modal')) $('app-update-modal').classList.add('view-hidden');
        });
      }
      setTimeout(() => { checkAppUpdateAvailable(true); }, 900);

      updateGoogleDriveUI();
      (async () => {
        try {
          await fetchServerGoogleClientId();
          if (typeof handleGoogleOAuthRedirectCallback === 'function') {
            const handledRedirect = await handleGoogleOAuthRedirectCallback();
            if (handledRedirect) {
              updateGoogleDriveUI();
              return;
            }
          }
          updateGoogleDriveUI();
          if (hasValidGoogleToken()) {
            scheduleSilentGoogleRefresh();
            if (gdriveState.pendingPush) {
              pushToGoogleDriveNow(false);
            } else if (!state.syncPrefs || state.syncPrefs.syncOnOpen !== false) {
              syncFromGoogleDrive(false);
            }
          } else if (gdriveState.refreshToken && gdriveState.offlineRefreshSupported) {
            const bgRefreshed = await refreshGoogleTokenViaBackend();
            if (bgRefreshed) {
              if (gdriveState.pendingPush) {
                pushToGoogleDriveNow(false);
              } else if (!state.syncPrefs || state.syncPrefs.syncOnOpen !== false) {
                syncFromGoogleDrive(false);
              }
            }
          }
        } catch (e) {}
      })();

      let _pendingHomeExpandNavClean = false;
      const _collapseHomeExpandOnBackground = () => {
        if (typeof hasAnyHomeExpanded === 'function' && hasAnyHomeExpanded()) {
          if (typeof collapseAllHomeExpanded === 'function') collapseAllHomeExpanded(true);
          _pendingHomeExpandNavClean = true;
        }
      };
      const _cleanupHomeExpandOnForeground = () => {
        const hadAny = (typeof hasAnyHomeExpanded === 'function' && hasAnyHomeExpanded());
        if (hadAny && typeof collapseAllHomeExpanded === 'function') {
          collapseAllHomeExpanded(true);
        }
        if ((hadAny || _pendingHomeExpandNavClean) && typeof popNav === 'function') {
          _pendingHomeExpandNavClean = false;
          popNav('home-expand');
        }
      };
      window.addEventListener('pagehide', _collapseHomeExpandOnBackground);
      window.addEventListener('pageshow', _cleanupHomeExpandOnForeground);
      try {
        const capApp = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App;
        if (capApp && typeof capApp.addListener === 'function') {
          capApp.addListener('appStateChange', (st) => {
            if (st && st.isActive === false) _collapseHomeExpandOnBackground();
            else if (st && st.isActive === true) _cleanupHomeExpandOnForeground();
          });
        }
      } catch (e) {}

      document.addEventListener('visibilitychange', async () => {
        if (document.hidden) {
          _collapseHomeExpandOnBackground();
          return;
        }
        _cleanupHomeExpandOnForeground();
        if (state.micScrollEnabled && micCtx && micCtx.state === 'suspended') {
          micCtx.resume().catch(() => {});
        }
        if (typeof metronomeState !== 'undefined' && metronomeState.running && metronomeState.audioCtx && metronomeState.audioCtx.state === 'suspended') {
          metronomeState.audioCtx.resume().catch(() => {});
        }
        if (!hasValidGoogleToken() && gdriveState.refreshToken && gdriveState.offlineRefreshSupported) {
          await refreshGoogleTokenViaBackend();
        }
        if (hasValidGoogleToken()) {
          if (gdriveState.pendingPush) {
            pushToGoogleDriveNow(false);
          } else if (!state.syncPrefs || state.syncPrefs.syncOnResume !== false) {
            syncFromGoogleDrive(false);
          }
        }
        checkAppUpdateAvailable(false);
      });


      // Drawer & Home Dock
      $('btn-open-drawer').addEventListener('click', openSideDrawer);
      const navigateToHomeAllTab = () => {
        if (typeof closeMetronomeView === 'function' && (
          (typeof metronomeState !== 'undefined' && metronomeState.open) ||
          ($('metronome-view') && !$('metronome-view').classList.contains('view-hidden'))
        )) {
          closeMetronomeView();
        }
        if (typeof closeTunerView === 'function' && (
          (typeof tunerState !== 'undefined' && tunerState.open) ||
          ($('tuner-view') && !$('tuner-view').classList.contains('view-hidden'))
        )) {
          closeTunerView();
        }
        if (typeof closeSideDrawer === 'function') closeSideDrawer();
        if (typeof closeSettingsModal === 'function' && $('settings-modal') && $('settings-modal').classList.contains('open')) {
          closeSettingsModal();
        }
        if (typeof closeAccountModal === 'function') closeAccountModal();
        if (typeof closePlaylistSettingsModal === 'function') closePlaylistSettingsModal();
        if (typeof closeRecentSettingsModal === 'function') closeRecentSettingsModal();
        if (typeof closeCustomTabModal === 'function') closeCustomTabModal();
        if (typeof closePlaylistViewModal === 'function') closePlaylistViewModal();
        if (typeof closeQueueBuilderModal === 'function') closeQueueBuilderModal();
        if (typeof closeOnlineModal === 'function') closeOnlineModal();
        if ($('home-view') && $('home-view').classList.contains('is-repertoire-searching')) {
          if (typeof exitRepertoireSearchMode === 'function') {
            exitRepertoireSearchMode(true);
          } else {
            $('home-view').classList.remove('is-repertoire-searching');
            if ($('home-search')) $('home-search').value = '';
            if ($('home-search-popup')) $('home-search-popup').classList.add('view-hidden');
            if ($('home-search-backdrop')) $('home-search-backdrop').classList.add('view-hidden');
            if ($('home-cancel-search')) $('home-cancel-search').classList.add('view-hidden');
            state.searchQuery = '';
          }
        }
        const needTabReset = state.activeTab !== 'Todas' || !!state.homeGroupFilter || !!state.tabsExpanded || !!state.tabsReorderMode;
        state.activeTab = 'Todas';
        state.homeGroupFilter = null;
        state.tabsExpanded = false;
        state.tabsReorderMode = false;
        if (needTabReset && typeof renderHome === 'function') {
          renderHome({ skipEntryAnim: true });
        }
        if (window.cmSearchCollapse) window.cmSearchCollapse.resetHome(true);
        const mainEl = $('home-content');
        if (mainEl && mainEl.scrollTop > 0) {
          try { mainEl.scrollTo({ top: 0, behavior: 'smooth' }); } catch (e) { mainEl.scrollTop = 0; }
        }
        if (window.scrollY > 0) {
          try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch (e) { window.scrollTo(0, 0); }
        }
        if (typeof cmHaptic === 'function') cmHaptic(6);
      };

      if ($('btn-home-dock-home')) {
        $('btn-home-dock-home').addEventListener('click', (e) => {
          e.stopPropagation();
          const hadExpanded = (typeof collapseAllHomeExpanded === 'function')
            ? collapseAllHomeExpanded(false)
            : !!(state.playlistsPanelOpen || state.looseSongsExpanded || state.recentSongsExpanded);
          state.playlistsPanelOpen = false;
          state.looseSongsExpanded = false;
          state.recentSongsExpanded = false;
          if (typeof tunerState !== 'undefined' && tunerState.open && typeof closeTunerView === 'function') {
            closeTunerView(true);
          }
          if (typeof metronomeState !== 'undefined' && metronomeState.open && typeof closeMetronomeView === 'function') {
            closeMetronomeView(true);
          }
          if ($('queue-builder-modal') && !$('queue-builder-modal').classList.contains('view-hidden') && typeof closeQueueBuilderModal === 'function') {
            closeQueueBuilderModal(false, true);
          }
          navigateToHomeAllTab();
          if ($('btn-home-tuner')) $('btn-home-tuner').classList.remove('active');
          if ($('btn-home-metronome')) $('btn-home-metronome').classList.remove('active');
          if ($('btn-create-quick-queue')) $('btn-create-quick-queue').classList.remove('active');
          if ($('btn-home-search')) $('btn-home-search').classList.remove('active');
          if ($('btn-home-dock-home')) $('btn-home-dock-home').classList.add('active');
          const homeTabsRail = $('home-tabs-primary-row');
          if (homeTabsRail && homeTabsRail.scrollLeft > 0) {
            homeTabsRail.scrollTo({ left: 0, behavior: 'smooth' });
          }
          const homeTabsInd = $('home-tabs-sliding-indicator');
          if (homeTabsInd) {
            homeTabsInd.style.opacity = '0';
            homeTabsInd.style.width = '0px';
          }
          if (hadExpanded && typeof renderHome === 'function') {
            renderHome({ skipEntryAnim: true });
          }
        });
      }
      initTunerListeners();
      if (typeof initMetronomeListeners === 'function') initMetronomeListeners();
      if (typeof syncOfflineStatusUI === 'function') {
        syncOfflineStatusUI();
        window.addEventListener('online', () => {
          syncOfflineStatusUI();
          if (typeof syncTopOfflineIndicator === 'function') syncTopOfflineIndicator();
        });
        window.addEventListener('offline', () => {
          syncOfflineStatusUI();
          if (typeof syncTopOfflineIndicator === 'function') syncTopOfflineIndicator();
        });
      }
      if ($('btn-home-offline-pending')) {
        $('btn-home-offline-pending').addEventListener('click', (e) => {
          e.stopPropagation();
          if (typeof openOfflinePendingSheet === 'function') openOfflinePendingSheet();
        });
      }
      if ($('btn-close-offline-pending')) {
        $('btn-close-offline-pending').addEventListener('click', (e) => {
          e.stopPropagation();
          if (typeof closeOfflinePendingSheet === 'function') closeOfflinePendingSheet();
        });
      }
      if ($('offline-pending-modal')) {
        $('offline-pending-modal').addEventListener('click', (e) => {
          if (e.target === $('offline-pending-modal') && typeof closeOfflinePendingSheet === 'function') {
            closeOfflinePendingSheet();
          }
        });
      }
      if ($('btn-offline-download-all')) {
        $('btn-offline-download-all').addEventListener('click', (e) => {
          e.stopPropagation();
          if (typeof downloadAllMissingOfflineSongs === 'function') downloadAllMissingOfflineSongs();
        });
      }
      if ($('btn-home-tuner')) {
        $('btn-home-tuner').addEventListener('click', () => {
          if ($('btn-home-dock-home')) $('btn-home-dock-home').classList.remove('active');
          if ($('btn-create-quick-queue')) $('btn-create-quick-queue').classList.remove('active');
          if ($('queue-builder-modal') && !$('queue-builder-modal').classList.contains('view-hidden') && typeof closeQueueBuilderModal === 'function') {
            closeQueueBuilderModal(false, true);
          }
          if ($('home-view') && $('home-view').classList.contains('is-repertoire-searching') && typeof exitRepertoireSearchMode === 'function') {
            exitRepertoireSearchMode(true, true);
          }
          if (typeof metronomeState !== 'undefined' && metronomeState.open && typeof closeMetronomeView === 'function') {
            closeMetronomeView(true);
          }
        }, true);
      }
      if ($('btn-home-metronome')) {
        $('btn-home-metronome').addEventListener('click', () => {
          if ($('btn-home-dock-home')) $('btn-home-dock-home').classList.remove('active');
          if ($('btn-create-quick-queue')) $('btn-create-quick-queue').classList.remove('active');
          if ($('queue-builder-modal') && !$('queue-builder-modal').classList.contains('view-hidden') && typeof closeQueueBuilderModal === 'function') {
            closeQueueBuilderModal(false, true);
          }
          if ($('home-view') && $('home-view').classList.contains('is-repertoire-searching') && typeof exitRepertoireSearchMode === 'function') {
            exitRepertoireSearchMode(true, true);
          }
          if (typeof tunerState !== 'undefined' && tunerState.open && typeof closeTunerView === 'function') {
            closeTunerView(true);
          }
          if (typeof openMetronomeView === 'function') openMetronomeView();
        });
      }
      if ($('btn-home-account')) {
        const syncDrawerAccountPanel = () => {
          const hasAcc = !!(typeof gdriveState !== 'undefined' && (gdriveState.accessToken || gdriveState.userEmail));
          const discEl = $('drawer-acc-disconnected');
          const connEl = $('drawer-acc-connected');
          if (discEl) discEl.classList.toggle('view-hidden', hasAcc);
          if (connEl) connEl.classList.toggle('view-hidden', !hasAcc);
          if (typeof updateGoogleDriveUI === 'function') {
            try { updateGoogleDriveUI(); } catch (_) {}
          }
        };
        $('btn-home-account').addEventListener('click', () => {
          const accWrap = $('drawer-account-accordion');
          const panel = $('drawer-account-panel');
          if (!accWrap || !panel) {
            openAccountModal();
            return;
          }
          const nextOpen = !accWrap.classList.contains('is-expanded');
          accWrap.classList.toggle('is-expanded', nextOpen);
          $('btn-home-account').setAttribute('aria-expanded', nextOpen ? 'true' : 'false');
          panel.setAttribute('aria-hidden', nextOpen ? 'false' : 'true');
          if (nextOpen) syncDrawerAccountPanel();
        });
        if ($('btn-drawer-acc-connect')) {
          $('btn-drawer-acc-connect').addEventListener('click', (e) => {
            e.stopPropagation();
            if (typeof connectGoogleDrive === 'function') {
              connectGoogleDrive(false);
            } else {
              openAccountModal();
            }
          });
        }
        if ($('btn-drawer-acc-primary')) {
          $('btn-drawer-acc-primary').addEventListener('click', (e) => {
            e.stopPropagation();
            if (typeof syncGoogleDriveNow === 'function') {
              syncGoogleDriveNow();
            } else {
              openAccountModal();
            }
          });
        }
        if ($('btn-drawer-acc-details')) {
          $('btn-drawer-acc-details').addEventListener('click', (e) => {
            e.stopPropagation();
            openAccountModal();
          });
        }
      }
      if ($('btn-close-account-modal')) {
        $('btn-close-account-modal').addEventListener('click', closeAccountModal);
      }
      if ($('account-modal')) {
        $('account-modal').addEventListener('click', (e) => {
          if (e.target === $('account-modal')) closeAccountModal();
        });
      }
      if ($('btn-acc-connect')) {
        $('btn-acc-connect').addEventListener('click', () => {
          connectGoogleDrive(false);
        });
      }
      if ($('btn-acc-sync')) {
        $('btn-acc-sync').addEventListener('click', async () => {
          const ok = await pushToGoogleDriveNow(true);
          if (!ok && hasValidGoogleToken()) {
            await syncFromGoogleDrive(true);
          }
          syncAccountModalUI();
        });
      }
      if ($('btn-acc-disconnect')) {
        $('btn-acc-disconnect').addEventListener('click', () => {
          disconnectGoogleDrive();
          syncAccountModalUI();
        });
      }
      if ($('btn-acc-open-sync-cfg')) {
        $('btn-acc-open-sync-cfg').addEventListener('click', () => {
          closeAccountModal('replace');
          openSettingsModal('sync');
        });
      }
      if ($('acc-modal-avatar')) {
        $('acc-modal-avatar').addEventListener('error', () => {
          $('acc-modal-avatar').classList.add('view-hidden');
          if ($('acc-modal-icon')) $('acc-modal-icon').classList.remove('view-hidden');
        });
      }
      if ($('home-dock-account-avatar')) {
        $('home-dock-account-avatar').addEventListener('error', () => {
          $('home-dock-account-avatar').classList.add('view-hidden');
          if ($('home-dock-account-icon')) $('home-dock-account-icon').classList.remove('view-hidden');
        });
      }
      if ($('header-account-avatar')) {
        $('header-account-avatar').addEventListener('error', () => {
          $('header-account-avatar').classList.add('view-hidden');
          if ($('header-account-icon')) $('header-account-icon').classList.remove('view-hidden');
        });
      }
      if ($('btn-header-account')) {
        $('btn-header-account').addEventListener('click', () => {
          if (typeof openAccountModal === 'function') openAccountModal();
        });
      }
      let currentDrawerSubview = 'drawer-view-main';
      const showDrawerSubview = (viewId, opts) => {
        const skipHistory = !!(opts && opts.skipHistory);
        const prevView = currentDrawerSubview;
        currentDrawerSubview = viewId || 'drawer-view-main';
        ['drawer-view-main', 'drawer-view-add-import', 'drawer-view-backup', 'drawer-view-settings'].forEach(id => {
          const el = $(id);
          if (el) el.classList.toggle('view-hidden', id !== currentDrawerSubview);
        });
        const sd = $('side-drawer');
        if (sd) sd.classList.toggle('is-in-subview', currentDrawerSubview !== 'drawer-view-main');
        if (!skipHistory) {
          if (currentDrawerSubview !== 'drawer-view-main' && prevView === 'drawer-view-main') {
            if (typeof pushNav === 'function') pushNav('drawer-subview');
          } else if (currentDrawerSubview === 'drawer-view-main' && prevView !== 'drawer-view-main') {
            if (typeof popNav === 'function') popNav('drawer-subview');
          }
        }
      };
      window.showDrawerSubview = showDrawerSubview;
      if ($('drawer-nav-add-import')) {
        $('drawer-nav-add-import').addEventListener('click', () => showDrawerSubview('drawer-view-add-import'));
      }
      if ($('drawer-nav-backup')) {
        $('drawer-nav-backup').addEventListener('click', () => showDrawerSubview('drawer-view-backup'));
      }
      document.querySelectorAll('[data-drawer-back]').forEach(btn => {
        btn.addEventListener('click', () => showDrawerSubview('drawer-view-main'));
      });
      document.querySelectorAll('[data-drawer-close]').forEach(btn => {
        btn.addEventListener('click', () => {
          showDrawerSubview('drawer-view-main', { skipHistory: true });
          if (typeof popNavTo === 'function') popNavTo('drawer');
          closeSideDrawer(true);
        });
      });
      const DRAWER_RECENT_KEY = 'ciframaster_drawer_recent_v1';
      const DRAWER_RECENT_CATALOG = {
        'drawer-new-song': { label: 'Colar cifra', cfgSection: null },
        'drawer-import-file': { label: 'Importar cifras em PDF / TXT', cfgSection: null },
        'drawer-export-json': { label: 'Exportar Backup JSON', cfgSection: null },
        'drawer-export-zip': { label: 'Exportar Cifras (.ZIP de TXT)', cfgSection: null },
        'drawer-import-json': { label: 'Importar Backup JSON', cfgSection: null },
        'btn-cfg-cat-home': { label: 'Tela inicial', cfgSection: 'home' },
        'btn-cfg-cat-theme': { label: 'Tema', cfgSection: 'theme' },
        'btn-cfg-cat-appearance': { label: 'Aparência da cifra', cfgSection: 'appearance' },
        'btn-cfg-cat-player': { label: 'Reprodutor de cifras', cfgSection: 'player' },
        'btn-cfg-cat-autoscroll': { label: 'Rolagem automática', cfgSection: 'autoscroll' },
        'btn-cfg-cat-mic': { label: 'Microfone', cfgSection: 'mic' }
      };
      const loadDrawerRecentNav = () => {
        try {
          const arr = JSON.parse(localStorage.getItem(DRAWER_RECENT_KEY) || '[]');
          return Array.isArray(arr) ? arr.filter(id => typeof id === 'string' && DRAWER_RECENT_CATALOG[id]).slice(0, 3) : [];
        } catch (_) { return []; }
      };
      const renderDrawerRecentNav = () => {
        const sec = $('drawer-recent-nav-section');
        const list = $('drawer-recent-nav-list');
        if (!sec || !list) return;
        const items = loadDrawerRecentNav();
        if (!items.length) {
          sec.classList.add('view-hidden');
          list.innerHTML = '';
          return;
        }
        sec.classList.remove('view-hidden');
        list.innerHTML = items.map(id => {
          const meta = DRAWER_RECENT_CATALOG[id];
          const srcBtn = $(id) || document.querySelector(`[data-drawer-cfg-target="${id}"]`);
          const svgEl = srcBtn ? srcBtn.querySelector('svg') : null;
          const icoHtml = svgEl ? svgEl.outerHTML : '<svg class="ico-svg" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 15"/></svg>';
          return `<button type="button" class="drawer-item drawer-recent-nav-item" data-drawer-recent-id="${escapeHtml(id)}">${icoHtml}<span>${escapeHtml(meta.label)}</span></button>`;
        }).join('');
        list.querySelectorAll('[data-drawer-recent-id]').forEach(btn => {
          btn.addEventListener('click', () => {
            const targetId = btn.getAttribute('data-drawer-recent-id');
            const meta = DRAWER_RECENT_CATALOG[targetId];
            if (!meta) return;
            window.recordDrawerRecentNav(targetId);
            if (meta.cfgSection && typeof openSettingsModal === 'function') {
              openSettingsModal(meta.cfgSection);
            } else if ($(targetId)) {
              $(targetId).click();
            }
          });
        });
      };
      window.recordDrawerRecentNav = (id) => {
        if (!id || !DRAWER_RECENT_CATALOG[id]) return;
        const next = [id, ...loadDrawerRecentNav().filter(x => x !== id)].slice(0, 3);
        try { localStorage.setItem(DRAWER_RECENT_KEY, JSON.stringify(next)); } catch (_) {}
        renderDrawerRecentNav();
      };
      ['drawer-new-song', 'drawer-new-playlist', 'drawer-import-file', 'drawer-export-json', 'drawer-export-zip', 'drawer-import-json'].forEach(id => {
        const el = $(id);
        if (el) {
          el.addEventListener('click', () => window.recordDrawerRecentNav(id), true);
        }
      });
      renderDrawerRecentNav();

      if ($('btn-open-drawer')) {
        $('btn-open-drawer').addEventListener('click', () => {
          showDrawerSubview('drawer-view-main', { skipHistory: true });
          renderDrawerRecentNav();
        });
      }
      $('btn-close-drawer').addEventListener('click', () => {
        showDrawerSubview('drawer-view-main', { skipHistory: true });
        if (typeof popNavTo === 'function') popNavTo('drawer');
        closeSideDrawer(true);
      });
      $('drawer-backdrop').addEventListener('click', () => {
        showDrawerSubview('drawer-view-main', { skipHistory: true });
        if (typeof popNavTo === 'function') popNavTo('drawer');
        closeSideDrawer(true);
      });
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          if ($('cm-dialog-modal') && !$('cm-dialog-modal').classList.contains('view-hidden')) {
            closeCmDialog();
            return;
          }
          const cfgModal = $('settings-modal');
          if (cfgModal && cfgModal.classList.contains('open')) {
            closeSettingsModal();
            return;
          }
          closeSideDrawer();
          closeAccountModal();
          if (typeof closePlaylistSettingsModal === 'function') closePlaylistSettingsModal();
          if (typeof closeRecentSettingsModal === 'function') closeRecentSettingsModal();
          if (typeof closeCustomTabModal === 'function') closeCustomTabModal();
          if (state.tabsReorderMode && typeof exitHomeTabsReorderMode === 'function') exitHomeTabsReorderMode();
          if (typeof closePlaylistPlayModePopup === 'function') closePlaylistPlayModePopup();
          if (typeof closePlaylistRenamePopup === 'function') closePlaylistRenamePopup();
          if (typeof metronomeState !== 'undefined' && metronomeState.open) closeMetronomeView();
          if (tunerState.open) closeTunerView();
          if (state.zenMode && typeof setReaderZenMode === 'function') {
            setReaderZenMode(false);
            return;
          }
          const homeVisEsc = $('home-view') && !$('home-view').classList.contains('view-hidden');
          const anyModalEsc = !!document.querySelector('.modal-overlay:not(.view-hidden)');
          if (homeVisEsc && !anyModalEsc && state.stageMode && typeof confirmExitStageMode === 'function') {
            confirmExitStageMode(false);
            return;
          }
        }
        if (!$('song-modal').classList.contains('view-hidden') && !$('ed-visual-pane').classList.contains('view-hidden') && state.selectedChordRef) {
          if (e.key === 'ArrowLeft') { e.preventDefault(); shiftSelectedChord(-1); }
          if (e.key === 'ArrowRight') { e.preventDefault(); shiftSelectedChord(1); }
          return;
        }

        // PEDAL BLUETOOTH & ATALHOS DE TECLADO NO LEITOR
        const readerOpen = !!($('reader-view') && !$('reader-view').classList.contains('view-hidden'));
        if (!readerOpen || state.directEditMode) return;
        const activeTag = (document.activeElement && document.activeElement.tagName || '').toLowerCase();
        if (activeTag === 'input' || activeTag === 'textarea' || activeTag === 'select' || (document.activeElement && document.activeElement.isContentEditable)) return;
        const anyBlockingOverlay =
          ($('chord-modal') && !$('chord-modal').classList.contains('view-hidden')) ||
          ($('song-modal') && !$('song-modal').classList.contains('view-hidden')) ||
          ($('cm-dialog-modal') && !$('cm-dialog-modal').classList.contains('view-hidden')) ||
          ($('stage-mode-modal') && !$('stage-mode-modal').classList.contains('view-hidden')) ||
          (typeof tunerState !== 'undefined' && tunerState.open) ||
          (typeof metronomeState !== 'undefined' && metronomeState.open);
        if (anyBlockingOverlay) return;

        const scrollArea = $('reader-scroll-area');
        if (e.code === 'Space' || e.key === ' ') {
          e.preventDefault();
          const isAutoMode = $('btn-mode-auto') && $('btn-mode-auto').classList.contains('active');
          if (isAutoMode) {
            if (state.micScrollEnabled) stopMicAutoScroll(false);
            else toggleMicAutoScroll(true);
          } else {
            if (state.isScrolling) {
              state.scrollPausedInDock = true;
              stopAutoScroll();
              syncFloatingScrollControls();
            } else {
              startAutoScroll(true, false, true);
            }
          }
        } else if (e.key === 'PageDown' || e.key === 'ArrowDown') {
          if (!scrollArea) return;
          e.preventDefault();
          const maxScroll = Math.max(0, scrollArea.scrollHeight - scrollArea.clientHeight);
          if (state.stageMode && state.stageScrollMode === 'pedal' && state.currentPlaylistId && scrollArea.scrollTop >= Math.max(0, maxScroll - 6)) {
            const nextBtn = $('btn-mini-pl-next');
            if (nextBtn && !nextBtn.disabled) { nextBtn.click(); return; }
          }
          const stepPx = Math.max(140, Math.round(scrollArea.clientHeight * 0.58));
          scrollArea.scrollBy({ top: stepPx, behavior: 'smooth' });
        } else if (e.key === 'PageUp' || e.key === 'ArrowUp') {
          if (!scrollArea) return;
          e.preventDefault();
          const stepPx = Math.max(140, Math.round(scrollArea.clientHeight * 0.58));
          scrollArea.scrollBy({ top: -stepPx, behavior: 'smooth' });
        } else if (e.key === 'ArrowRight' && state.currentPlaylistId) {
          e.preventDefault();
          const nextBtn = $('btn-mini-pl-next');
          if (nextBtn && !nextBtn.disabled) nextBtn.click();
        } else if (e.key === 'ArrowLeft' && state.currentPlaylistId) {
          e.preventDefault();
          const prevBtn = $('btn-mini-pl-prev');
          if (prevBtn && !prevBtn.disabled) prevBtn.click();
        } else if (e.key === 'Home' && scrollArea) {
          e.preventDefault();
          stopStageNextCountdown();
          scrollArea.scrollTo({ top: 0, behavior: 'smooth' });
        } else if (e.key === '+' || e.key === '=') {
          e.preventDefault();
          if (typeof nudgeScrollSpeed === 'function') nudgeScrollSpeed(1);
          else setScrollSpeed((Number(state.scrollSpeed) || 30) + 1);
        } else if (e.key === '-' || e.key === '_') {
          e.preventDefault();
          if (typeof nudgeScrollSpeed === 'function') nudgeScrollSpeed(-1);
          else setScrollSpeed((Number(state.scrollSpeed) || 30) - 1);
        } else if (e.key === 'z' || e.key === 'Z') {
          e.preventDefault();
          if (typeof toggleReaderZenMode === 'function') toggleReaderZenMode();
        }
      });

      const openPasteCifraModal = () => {
        const modal = $('paste-cifra-modal');
        if (!modal) { openSongModal(null); return; }
        if ($('paste-cifra-title')) $('paste-cifra-title').value = '';
        if ($('paste-cifra-artist')) $('paste-cifra-artist').value = '';
        if ($('paste-cifra-text')) $('paste-cifra-text').value = '';
        modal.classList.remove('view-hidden');
        setTimeout(() => {
          if ($('paste-cifra-text')) $('paste-cifra-text').focus();
        }, 60);
      };
      const closePasteCifraModal = () => {
        const modal = $('paste-cifra-modal');
        if (modal) modal.classList.add('view-hidden');
      };
      const submitPastedCifraToOnlinePreview = (rawText) => {
        const content = String(rawText || '').trim();
        if (!content) {
          showToast('Cole a cifra antes de continuar.', 'info');
          return;
        }
        let title = $('paste-cifra-title') ? $('paste-cifra-title').value.trim() : '';
        let artist = $('paste-cifra-artist') ? $('paste-cifra-artist').value.trim() : '';
        // Tenta extrair título/artista das primeiras linhas caso o usuário não tenha preenchido
        if (!title) {
          const firstLines = content.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
          const candidate = firstLines.find(l => !/^\[.*\]$/.test(l) && !/^(tom|capo|capotraste|afina[çc][ãa]o)\s*:/i.test(l) && l.length <= 80);
          if (candidate) {
            const parts = candidate.split(/\s+[-–—]\s+/);
            if (parts.length >= 2 && !artist) {
              title = parts[0].trim();
              artist = parts.slice(1).join(' - ').trim();
            } else {
              title = candidate;
            }
          }
        }
        closePasteCifraModal();
        if (typeof window.openImportedCifraPreview === 'function') {
          window.openImportedCifraPreview({
            title: title || 'Nova cifra',
            artist: artist || '',
            content
          });
        } else {
          openSongModal(null);
        }
      };
      if ($('btn-close-paste-cifra')) $('btn-close-paste-cifra').addEventListener('click', closePasteCifraModal);
      if ($('btn-cancel-paste-cifra')) $('btn-cancel-paste-cifra').addEventListener('click', closePasteCifraModal);
      if ($('paste-cifra-modal')) {
        $('paste-cifra-modal').addEventListener('click', (e) => {
          if (e.target === $('paste-cifra-modal')) closePasteCifraModal();
        });
      }
      if ($('btn-confirm-paste-cifra')) {
        $('btn-confirm-paste-cifra').addEventListener('click', () => {
          submitPastedCifraToOnlinePreview($('paste-cifra-text') ? $('paste-cifra-text').value : '');
        });
      }
      if ($('btn-paste-cifra-clip')) {
        $('btn-paste-cifra-clip').addEventListener('click', async () => {
          try {
            const clip = navigator.clipboard && navigator.clipboard.readText ? await navigator.clipboard.readText() : '';
            if (!clip || !clip.trim()) {
              showToast('Área de transferência vazia.', 'info');
              return;
            }
            if ($('paste-cifra-text')) $('paste-cifra-text').value = clip;
            submitPastedCifraToOnlinePreview(clip);
          } catch (_) {
            showToast('Cole manualmente no campo abaixo.', 'info');
            if ($('paste-cifra-text')) $('paste-cifra-text').focus();
          }
        });
      }
      if ($('drawer-new-song')) {
        $('drawer-new-song').addEventListener('click', () => {
          showDrawerSubview('drawer-view-main', { skipHistory: true });
          if (typeof popNavTo === 'function') popNavTo('drawer');
          closeSideDrawer(true);
          if (typeof window.openEmptyPasteCifraPreview === 'function') {
            window.openEmptyPasteCifraPreview();
          } else {
            openPasteCifraModal();
          }
        });
      }
      if ($('btn-header-new-song')) {
        $('btn-header-new-song').addEventListener('click', () => {
          if (typeof window.openEmptyPasteCifraPreview === 'function') {
            window.openEmptyPasteCifraPreview();
          } else {
            openPasteCifraModal();
          }
        });
      }
      if ($('drawer-new-playlist')) {
        $('drawer-new-playlist').addEventListener('click', () => { closeSideDrawer('replace'); openPlaylistModal(null); });
      }

      let importIntoEditor = false;
      $('drawer-import-file').addEventListener('click', () => {
        closeSideDrawer();
        importIntoEditor = false;
        $('file-import-input').value = '';
        $('file-import-input').click();
      });
      $('ed-import-btn').addEventListener('click', () => {
        importIntoEditor = true;
        $('file-import-input').value = '';
        $('file-import-input').click();
      });
      $('file-import-input').addEventListener('change', (e) => {
        if (e.target.files && e.target.files[0]) handleFileImport(e.target.files[0], importIntoEditor);
      });

      const saveBlobToDevice = async (blob, filename, mimeType) => {
        const nativePlugin = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.NativeGoogleAuth;
        if (nativePlugin && typeof nativePlugin.saveFile === 'function') {
          const base64 = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => {
              const res = String(reader.result || '');
              const idx = res.indexOf(',');
              resolve(idx >= 0 ? res.slice(idx + 1) : res);
            };
            reader.onerror = () => reject(new Error('Falha ao preparar arquivo.'));
            reader.readAsDataURL(blob);
          });
          await nativePlugin.saveFile({ filename, mimeType: mimeType || 'application/octet-stream', base64 });
          return true;
        }
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        a.click();
        URL.revokeObjectURL(url);
        return false;
      };
      window.saveBlobToDevice = saveBlobToDevice;

      $('drawer-export-json').addEventListener('click', async () => {
        closeSideDrawer();
        try {
          const payload = {
            version: 2,
            exportedAt: new Date().toISOString(),
            songs: state.songs,
            playlists: state.playlists
          };
          const jsonStr = JSON.stringify(payload, null, 2);
          const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8' });
          const d = new Date();
          const stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
          const fname = `ciframaster-backup-${stamp}.json`;
          const savedNatively = await saveBlobToDevice(blob, fname, 'application/json');
          if (!savedNatively) showToast('Backup JSON exportado!', 'success');
        } catch (err) {
          showToast('Erro ao salvar backup JSON.', 'error');
        }
      });

      if ($('drawer-export-zip')) {
        $('drawer-export-zip').addEventListener('click', async () => {
          closeSideDrawer();
          if (!state.songs.length || typeof buildZipBlob !== 'function') {
            showToast('Nenhuma cifra para exportar.', 'error');
            return;
          }
          const slugify = (s) => String(s || 'sem-nome')
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/[^a-zA-Z0-9 _-]+/g, '')
            .trim()
            .replace(/\s+/g, '-') || 'cifra';
          const usedPaths = new Set();
          const entries = state.songs.map((s) => {
            const folder = slugify(s.style || 'Outros');
            const baseName = slugify(`${s.title || 'Cifra'}-${s.artist || ''}`);
            let path = `${folder}/${baseName}.txt`;
            let n = 2;
            while (usedPaths.has(path.toLowerCase())) {
              path = `${folder}/${baseName}-${n++}.txt`;
            }
            usedPaths.add(path.toLowerCase());
            const tunMeta = s.tuning && typeof getSongTuningMeta === 'function' ? getSongTuningMeta(s.tuning) : null;
            const head = [
              `${s.title || 'Sem título'} — ${s.artist || 'Artista'}`,
              `Tom: ${s.key || 'C'}${Number(s.capo || 0) > 0 ? ` | Capo: ${s.capo}ª casa` : ''}${tunMeta && s.tuning ? ` | Afinação: ${tunMeta.shortLabel}` : ''}${Number(s.bpm || 0) >= 30 ? ` | ${s.bpm} BPM` : ''}`,
              s.notes ? `Nota: ${s.notes}` : '',
              s.refUrl ? `Referência: ${s.refUrl}` : '',
              '='.repeat(42),
              ''
            ].filter(Boolean).join('\n');
            return { name: path, content: head + '\n' + String(s.content || '').trim() + '\n' };
          });
          try {
            const blob = buildZipBlob(entries);
            const savedNatively = await saveBlobToDevice(blob, 'ciframaster-cifras-txt.zip', 'application/zip');
            if (!savedNatively) showToast(`${entries.length} cifra(s) exportadas em ZIP!`, 'success');
          } catch (err) {
            showToast('Erro ao salvar arquivo ZIP.', 'error');
          }
        });
      }

      $('drawer-import-json').addEventListener('click', () => {
        closeSideDrawer();
        $('json-import-input').value = '';
        $('json-import-input').click();
      });
      $('json-import-input').addEventListener('change', async (e) => {
        const f = e.target.files && e.target.files[0];
        if (!f) return;
        try {
          const data = JSON.parse(await f.text());
          const impSongs = Array.isArray(data.songs) ? data.songs : null;
          const impPls = Array.isArray(data.playlists) ? data.playlists : null;
          if (!impSongs && !impPls) {
            showToast('Arquivo JSON inválido.', 'error');
            return;
          }
          const songCount = impSongs ? impSongs.length : 0;
          const plCount = impPls ? impPls.length : 0;
          const mode = await cmChoice(
            'Importar backup JSON',
            `O arquivo contém ${songCount} cifra(s) e ${plCount} setlist(s). Como deseja importar?`,
            [
              { label: 'Mesclar com o repertório atual (recomendado)', value: 'merge', primary: true },
              { label: 'Substituir todo o repertório', value: 'replace', danger: true }
            ]
          );
          if (!mode) return;
          if (mode === 'merge') {
            const existingSongIds = new Set(state.songs.map(s => s.id));
            let addedSongs = 0;
            (impSongs || []).forEach(s => {
              if (!s || !s.id) return;
              if (!existingSongIds.has(s.id)) {
                state.songs.push(ensureSongOriginals({ ...s }));
                existingSongIds.add(s.id);
                addedSongs++;
              } else {
                const idx = state.songs.findIndex(x => x.id === s.id);
                if (idx >= 0 && Number(s.updatedAt || 0) > Number(state.songs[idx].updatedAt || 0)) {
                  state.songs[idx] = ensureSongOriginals({ ...s });
                }
              }
            });
            const existingPlIds = new Set(state.playlists.map(p => p.id));
            let addedPls = 0;
            (impPls || []).forEach(p => {
              if (!p || !p.id) return;
              if (!existingPlIds.has(p.id)) {
                state.playlists.push({ ...p, songIds: Array.isArray(p.songIds) ? p.songIds.filter(id => existingSongIds.has(id)) : [] });
                existingPlIds.add(p.id);
                addedPls++;
              } else {
                const cur = state.playlists.find(x => x.id === p.id);
                if (cur && Array.isArray(p.songIds)) {
                  const setIds = new Set(cur.songIds || []);
                  p.songIds.forEach(id => { if (existingSongIds.has(id) && !setIds.has(id)) cur.songIds.push(id); });
                }
              }
            });
            saveData();
            renderHome();
            showToast(`Mesclado: +${addedSongs} cifra(s) e +${addedPls} setlist(s)`, 'success');
          } else {
            if (impSongs) state.songs = impSongs.map(ensureSongOriginals);
            if (impPls) state.playlists = impPls;
            saveData();
            renderHome();
            showToast('Backup JSON restaurado!', 'success');
          }
        } catch {
          showToast('Arquivo JSON inválido.', 'error');
        }
      });

      if ($('drawer-google-connect')) {
        $('drawer-google-connect').addEventListener('click', () => {
          connectGoogleDrive(false);
        });
      }
      if ($('drawer-google-sync')) {
        $('drawer-google-sync').addEventListener('click', async () => {
          closeSideDrawer();
          const ok = await pushToGoogleDriveNow(true);
          if (!ok && hasValidGoogleToken()) {
            await syncFromGoogleDrive(true);
          }
        });
      }
      if ($('drawer-google-disconnect')) {
        $('drawer-google-disconnect').addEventListener('click', () => {
          disconnectGoogleDrive();
        });
      }

      initSettingsListeners();
      if ($('drawer-toggle-theme')) {
        $('drawer-toggle-theme').addEventListener('click', () => { toggleTheme(); });
      }
      if ($('btn-header-toggle-theme')) {
        $('btn-header-toggle-theme').addEventListener('click', (e) => { e.stopPropagation(); toggleTheme(); });
      }
      if ($('drawer-force-update')) $('drawer-force-update').addEventListener('click', async () => {
        closeSideDrawer();
        showToast('Atualizando aplicativo...');
        try {
          if ('caches' in window) {
            const keys = await caches.keys();
            await Promise.all(keys.map(k => caches.delete(k)));
          }
          if ('serviceWorker' in navigator) {
            const regs = await navigator.serviceWorker.getRegistrations();
            await Promise.all(regs.map(r => r.unregister()));
          }
        } catch (e) {}
        location.reload();
      });

      initHomeSearchListeners();
      // Reader controls
      $('btn-back-home').addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        closeReader(false);
      });
      if ($('btn-dock-home')) {
        $('btn-dock-home').addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          state.activeTab = 'Todas';
          state.homeGroupFilter = null;
          closeReader(false);
          if (typeof navigateToHomeAllTab === 'function') navigateToHomeAllTab();
        });
      }
      $('cifra-content').addEventListener('click', (e) => {
        const el = e.target.closest('.chord-clickable');
        if (!el) return;
        if (state.micScrollEnabled) { micResyncToChord(el); return; }
        if (state.stageMode && state.stageLockChords && !state.directEditMode) return;
        const lineIdx = parseInt(el.dataset.line, 10);
        const occIdx = parseInt(el.dataset.occ, 10);
        const chord = el.dataset.chord || el.textContent.trim();
        openChordModal(lineIdx, occIdx, chord);
      });
      if ($('reader-song-meta-bar')) {
        $('reader-song-meta-bar').addEventListener('click', (e) => {
          const tunerBtn = e.target.closest('[data-meta-tuner]');
          if (tunerBtn) {
            e.stopPropagation();
            if (typeof openTunerView === 'function') openTunerView(tunerBtn.dataset.metaTuner || 'guitar_std');
            return;
          }
          const noteBtn = e.target.closest('[data-meta-edit-note]');
          if (noteBtn && state.currentSongId) {
            e.stopPropagation();
            openSongModal(state.currentSongId);
            setTimeout(() => { if ($('ed-notes')) $('ed-notes').focus(); }, 80);
          }
        });
      }
      ['reader-chord-diagrams-inline', 'reader-chord-diagrams-fixed'].forEach(id => {
        const box = $(id);
        if (!box) return;
        box.addEventListener('click', (e) => {
          const card = e.target.closest('.chord-mini-card');
          if (!card) return;
          e.stopPropagation();
          const lineIdx = parseInt(card.dataset.line, 10) || 0;
          const occIdx = parseInt(card.dataset.occ, 10) || 0;
          const chord = card.dataset.miniChord || '';
          if (chord) openChordModal(lineIdx, occIdx, chord, { fromDiagramBar: true });
        });
      });
      $('btn-close-chord-modal').addEventListener('click', () => closeChordModal());
      const triggerActiveChordSound = () => {
        if (!activeChordModalCtx || !Array.isArray(activeChordModalCtx.voicings) || !activeChordModalCtx.voicings.length) return;
        const frets = activeChordModalCtx.voicings[activeChordModalCtx.varIdx] || activeChordModalCtx.voicings[0];
        const capo = activeChordModalCtx.isOnline
          ? Number((state.selectedOnlineSong && state.selectedOnlineSong.capo) || 0)
          : Number(state.liveCapo || 0);
        if (typeof playChordStrum === 'function') playChordStrum(frets, capo);
      };
      if ($('btn-chord-play-sound')) {
        $('btn-chord-play-sound').addEventListener('click', (e) => {
          e.stopPropagation();
          triggerActiveChordSound();
        });
      }
      if ($('chord-svg-container')) {
        $('chord-svg-container').addEventListener('click', (e) => {
          e.stopPropagation();
          triggerActiveChordSound();
        });
      }
      $('btn-chord-var-prev').addEventListener('click', () => {
        if (!activeChordModalCtx || activeChordModalCtx.voicings.length < 2) return;
        const len = activeChordModalCtx.voicings.length;
        activeChordModalCtx.varIdx = (activeChordModalCtx.varIdx - 1 + len) % len;
        updateChordModalDiagram($('chord-replace-input').value.trim() || activeChordModalCtx.originalDisplayChord);
      });
      $('btn-chord-var-next').addEventListener('click', () => {
        if (!activeChordModalCtx || activeChordModalCtx.voicings.length < 2) return;
        const len = activeChordModalCtx.voicings.length;
        activeChordModalCtx.varIdx = (activeChordModalCtx.varIdx + 1) % len;
        updateChordModalDiagram($('chord-replace-input').value.trim() || activeChordModalCtx.originalDisplayChord);
      });
      $('chord-replace-input').addEventListener('input', (e) => {
        if (!activeChordModalCtx) return;
        activeChordModalCtx.varIdx = 0;
        const val = e.target.value.trim();
        if (val) updateChordModalDiagram(val);
      });
      $('btn-chord-replace-one').addEventListener('click', () => applyChordReplacement(false));
      $('btn-chord-replace-all').addEventListener('click', () => applyChordReplacement(true));
      if ($('btn-chord-toggle-replace')) {
        $('btn-chord-toggle-replace').addEventListener('click', (e) => {
          e.stopPropagation();
          const panel = $('chord-replace-panel');
          if (!panel) return;
          const open = panel.classList.toggle('view-hidden') === false;
          $('btn-chord-toggle-replace').classList.toggle('is-active', open);
          if (open && activeChordModalCtx && typeof renderChordModalReplacePills === 'function') {
            renderChordModalReplacePills($('chord-replace-input').value.trim() || activeChordModalCtx.originalDisplayChord);
          }
        });
      }
      let pendingInlineTap = null;

      {
        $('btn-open-capo-pop').addEventListener('click', (e) => { e.stopPropagation(); toggleCtrlPop('capo'); });
        $('btn-open-key-pop').addEventListener('click', (e) => { e.stopPropagation(); toggleCtrlPop('key'); });
        $('btn-open-scroll-pop').addEventListener('click', (e) => { e.stopPropagation(); toggleCtrlPop('scroll'); });
        $('btn-close-capo-pop').addEventListener('click', closeCtrlPops);
        $('btn-close-key-pop').addEventListener('click', closeCtrlPops);
        $('ctrl-pop-backdrop').addEventListener('click', () => closeCtrlPops(false, false, true));
        $('btn-key-cancel').addEventListener('click', cancelCtrlPopChanges);
        $('btn-key-reset-icon').addEventListener('click', restoreLiveKey);
        $('btn-capo-cancel').addEventListener('click', cancelCtrlPopChanges);
        $('btn-capo-reset-icon').addEventListener('click', restoreLiveCapo);
        document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeCtrlPops(); });
      }

      if ($('btn-open-adjust-pop')) {
        $('btn-open-adjust-pop').addEventListener('click', (e) => {
          e.stopPropagation();
          state._adjustReturnSubView = 'main';
          toggleCtrlPop('adjust');
        });
      }
      if ($('btn-close-adjust-pop')) {
        $('btn-close-adjust-pop').addEventListener('click', closeCtrlPops);
      }
      if ($('btn-adjust-open-hide')) {
        $('btn-adjust-open-hide').addEventListener('click', (e) => {
          e.stopPropagation();
          if (typeof setAdjustSubView === 'function') setAdjustSubView('hide');
          if (typeof syncAdjustPop === 'function') syncAdjustPop();
        });
      }
      if ($('adjust-simplify-song-toggle')) {
        $('adjust-simplify-song-toggle').addEventListener('change', (e) => {
          const song = state.songs.find(s => s.id === state.currentSongId);
          if (!song) return;
          const hasMainAlt = typeof songHasSavedMainVersion === 'function' ? songHasSavedMainVersion(song) : false;
          if (song.activeVersionType === 'simplified' && !hasMainAlt) return;
          const on = !!e.target.checked;
          if (on) {
            song.useSimplified = true;
          } else if (state.simplifyAll || (song.activeVersionType === 'simplified' && hasMainAlt)) {
            song.useSimplified = false;
          } else {
            delete song.useSimplified;
          }
          if (typeof touchSong === 'function') touchSong(song);
          if (typeof saveData === 'function') saveData();
          if (typeof renderReader === 'function') renderReader();
          if (typeof syncAdjustPop === 'function') syncAdjustPop();
          const hasSavedSimp = !!(song.altVersions && song.altVersions.simplified && song.altVersions.simplified.content);
          showToast(
            on
              ? (hasSavedSimp ? 'Versão simplificada ativada nesta música!' : 'Cifra simplificada nesta música!')
              : 'Versão original restaurada nesta música!'
          );
        });
      }
      if ($('adjust-simplify-all-toggle')) {
        $('adjust-simplify-all-toggle').addEventListener('change', (e) => {
          const on = !!e.target.checked;
          state.simplifyAll = on;
          state.songs.forEach(s => { delete s.useSimplified; });
          if (typeof saveFontPrefs === 'function') saveFontPrefs();
          if (typeof saveData === 'function') saveData();
          if (typeof renderReader === 'function') renderReader();
          if (typeof syncAdjustPop === 'function') syncAdjustPop();
          showToast(
            on
              ? 'Simplificação ativada para todo o repertório!'
              : 'Versão original restaurada em todo o repertório!'
          );
        });
      }
      if ($('adjust-diagrams-tworows-toggle')) {
        $('adjust-diagrams-tworows-toggle').addEventListener('change', (e) => {
          const on = !!e.target.checked;
          if (typeof applyChordDiagramsTwoRows === 'function') applyChordDiagramsTwoRows(on, true);
        });
      }
      if ($('adjust-diagrams-sticky-toggle')) {
        $('adjust-diagrams-sticky-toggle').addEventListener('change', (e) => {
          const on = !!e.target.checked;
          state.chordDiagramsPosition = on ? 'fixed' : 'scroll';
          try { localStorage.setItem('ciframaster_diagrams_pos', state.chordDiagramsPosition); } catch (err) {}
          if (typeof saveData === 'function') saveData();
          if (typeof syncSettingsModalUI === 'function') syncSettingsModalUI();
          if (typeof renderReader === 'function') renderReader();
          if (typeof syncReaderTopLayout === 'function') syncReaderTopLayout();
        });
      }
      if ($('adjust-metronome-toggle')) {
        $('adjust-metronome-toggle').addEventListener('change', (e) => {
          const on = !!e.target.checked;
          if (typeof setMetronomeShowInReader === 'function') setMetronomeShowInReader(on);
        });
      }
      if ($('btn-adjust-open-tuner')) {
        $('btn-adjust-open-tuner').addEventListener('click', (e) => {
          e.stopPropagation();
          const song = state.songs.find(s => s.id === state.currentSongId);
          const meta = (song && song.tuning && typeof getSongTuningMeta === 'function')
            ? getSongTuningMeta(song.tuning)
            : { presetId: 'guitar_std' };
          const hadCtrlPop = typeof navStack !== 'undefined' && navStack[navStack.length - 1] === 'ctrl-pop';
          closeCtrlPops(true, true);
          if (hadCtrlPop && typeof markNavReplace === 'function') markNavReplace('ctrl-pop');
          if (typeof openTunerView === 'function') openTunerView(meta.presetId || 'guitar_std');
        });
      }
      if ($('adjust-twocol-toggle')) {
        $('adjust-twocol-toggle').addEventListener('change', (e) => {
          const on = !!e.target.checked;
          state.playerPrefs = Object.assign({}, state.playerPrefs || loadPlayerPrefs(), { twoColumns: on });
          savePlayerPrefs();
          applyPlayerPrefs();
          if (typeof syncSettingsModalUI === 'function') syncSettingsModalUI();
          renderReader();
        });
      }
      if ($('btn-adjust-export')) {
        $('btn-adjust-export').addEventListener('click', (e) => {
          e.stopPropagation();
          const sid = state.currentSongId;
          closeCtrlPops();
          if (sid && typeof exportOrShareSongById === 'function') exportOrShareSongById(sid, true);
        });
      }
      if ($('btn-adjust-back')) {
        $('btn-adjust-back').addEventListener('click', (e) => {
          e.stopPropagation();
          if (typeof setAdjustSubView === 'function') setAdjustSubView('main');
          if (typeof syncAdjustPop === 'function') syncAdjustPop();
        });
      }
      ['diagrams', 'intro', 'tabs', 'chords', 'sections', 'header', 'headerScroll'].forEach(kind => {
        const row = $('adjust-vis-row-' + kind);
        const rowHead = row ? row.querySelector('.adjust-vis-row-head') : $('btn-adjust-vis-' + kind);
        if (!rowHead) return;
        rowHead.addEventListener('click', (e) => {
          e.stopPropagation();
          if (typeof toggleAdjustVisibilityItem === 'function') toggleAdjustVisibilityItem(kind);
        });
      });
      if ($('btn-adjust-inline-once')) {
        $('btn-adjust-inline-once').addEventListener('click', (e) => {
          e.stopPropagation();
          if (typeof applyAdjustHideScope === 'function') applyAdjustHideScope('once');
        });
      }
      if ($('btn-adjust-inline-always')) {
        $('btn-adjust-inline-always').addEventListener('click', (e) => {
          e.stopPropagation();
          if (typeof applyAdjustHideScope === 'function') applyAdjustHideScope('always');
        });
      }
      if ($('btn-adjust-inline-all')) {
        $('btn-adjust-inline-all').addEventListener('click', (e) => {
          e.stopPropagation();
          if (typeof applyAdjustHideScope === 'function') applyAdjustHideScope('all');
        });
      }
      // Remove foco residual de botões após toque (evita ficar selecionado/colorido após fechar cards/menus)
      document.addEventListener('pointerup', (e) => {
        if (e.pointerType !== 'touch' && e.pointerType !== 'pen') return;
        const btn = e.target && e.target.closest ? e.target.closest('button, [role="button"], label') : null;
        if (btn && typeof btn.blur === 'function') {
          setTimeout(() => { try { btn.blur(); } catch (_) {} }, 0);
        }
      }, { passive: true, capture: true });

      document.querySelectorAll('#adjust-hide-scope-bar [data-hide-scope]').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (typeof setAdjustHideScope === 'function') setAdjustHideScope(btn.dataset.hideScope);
        });
      });

      if ($('btn-adjust-scope-once')) {
        $('btn-adjust-scope-once').addEventListener('click', (e) => {
          e.stopPropagation();
          if (typeof applyAdjustHideScope === 'function') applyAdjustHideScope('once');
        });
      }
      if ($('btn-adjust-scope-always')) {
        $('btn-adjust-scope-always').addEventListener('click', (e) => {
          e.stopPropagation();
          if (typeof applyAdjustHideScope === 'function') applyAdjustHideScope('always');
        });
      }
      if ($('btn-adjust-scope-all')) {
        $('btn-adjust-scope-all').addEventListener('click', (e) => {
          e.stopPropagation();
          if (typeof applyAdjustHideScope === 'function') applyAdjustHideScope('all');
        });
      }
      if ($('btn-adjust-scope-cancel')) {
        $('btn-adjust-scope-cancel').addEventListener('click', (e) => {
          e.stopPropagation();
          state.pendingAdjustHideKind = null;
          state._adjustReturnSubView = 'hide';
          openCtrlPop('adjust');
        });
      }
      if ($('btn-close-adjust-scope')) {
        $('btn-close-adjust-scope').addEventListener('click', closeCtrlPops);
      }
      if ($('btn-adjust-edit-direct')) {
        $('btn-adjust-edit-direct').addEventListener('click', (e) => {
          state.directEditReturnToHome = false;
          e.stopPropagation();
          stopAutoScroll();
          if (document.fullscreenElement) {
            document.exitFullscreen().catch(() => {});
          }
          hideInlineTapUI();
          const hadCtrlPop = typeof navStack !== 'undefined' && navStack[navStack.length - 1] === 'ctrl-pop';
          closeCtrlPops(true);
          if (hadCtrlPop && typeof markNavReplace === 'function') markNavReplace('ctrl-pop');
          setDirectEditMode('lyrics');
        });
      }

      if ($('btn-reader-zoom-reset')) {
        $('btn-reader-zoom-reset').addEventListener('click', (e) => {
          e.stopPropagation();
          applyFontSize(DEFAULT_FONT_SIZE, true);
          showFontLivePill(formatPxLabel(DEFAULT_FONT_SIZE));
        });
      }
      if ($('btn-reader-zoom-down')) {
        $('btn-reader-zoom-down').addEventListener('click', (e) => {
          e.stopPropagation();
          applyFontSize((state.fontSize || DEFAULT_FONT_SIZE) - 1, true);
          showFontLivePill(formatPxLabel(state.fontSize));
          if (typeof triggerAdjustFontFocus === 'function') triggerAdjustFontFocus();
        });
      }
      if ($('btn-reader-zoom-up')) {
        $('btn-reader-zoom-up').addEventListener('click', (e) => {
          e.stopPropagation();
          applyFontSize((state.fontSize || DEFAULT_FONT_SIZE) + 1, true);
          showFontLivePill(formatPxLabel(state.fontSize));
          if (typeof triggerAdjustFontFocus === 'function') triggerAdjustFontFocus();
        });
      }
      const adjustFontSlider = $('adjust-font-size-slider');
      if (adjustFontSlider) {
        let sliderHolding = false;
        let lastAppliedHalfPx = null;
        let fontReflowTimer = null;
        let pendingRawVal = null;
        const applyCifraFontOnly = (rawVal) => {
          const halfPx = Math.max(MIN_FONT_SIZE, Math.min(MAX_FONT_SIZE, Math.round((Number(rawVal) || DEFAULT_FONT_SIZE) * 2) / 2));
          if (halfPx === lastAppliedHalfPx) return;
          lastAppliedHalfPx = halfPx;
          state.fontSize = halfPx;
          state.maxAllowedFontSize = halfPx;
          const cifraEl = $('cifra-content');
          if (cifraEl) cifraEl.style.fontSize = getActiveReaderFontSize() + 'px';
        };
        const updateSliderVisualInstant = (rawVal) => {
          const v = Math.max(MIN_FONT_SIZE, Math.min(MAX_FONT_SIZE, Number(rawVal) || DEFAULT_FONT_SIZE));
          const pct = Math.max(0, Math.min(100, ((v - MIN_FONT_SIZE) / (MAX_FONT_SIZE - MIN_FONT_SIZE)) * 100));
          adjustFontSlider.style.setProperty('--pct', pct.toFixed(2) + '%');
          const rounded = Math.round(v * 2) / 2;
          const valEl = $('adjust-font-size-val');
          if (valEl) valEl.textContent = formatPxLabel(rounded);
        };
        const startSliderHold = (e) => {
          e.stopPropagation();
          sliderHolding = true;
          lastAppliedHalfPx = state.fontSize || DEFAULT_FONT_SIZE;
          if (typeof enterAdjustFontFocusHold === 'function') enterAdjustFontFocusHold();
        };
        const endSliderHold = () => {
          if (!sliderHolding) return;
          sliderHolding = false;
          if (fontReflowTimer) {
            clearTimeout(fontReflowTimer);
            fontReflowTimer = null;
          }
          const finalRaw = pendingRawVal !== null ? pendingRawVal : Number(adjustFontSlider.value);
          pendingRawVal = null;
          lastAppliedHalfPx = null;
          const snapped = Math.max(MIN_FONT_SIZE, Math.min(MAX_FONT_SIZE, Math.round((Number(finalRaw) || DEFAULT_FONT_SIZE) * 2) / 2));
          applyFontSize(snapped, true);
          if (typeof clearAdjustFontFocus === 'function') clearAdjustFontFocus();
        };
        adjustFontSlider.addEventListener('pointerdown', startSliderHold);
        adjustFontSlider.addEventListener('touchstart', startSliderHold, { passive: true });
        adjustFontSlider.addEventListener('input', (e) => {
          e.stopPropagation();
          pendingRawVal = Number(adjustFontSlider.value);
          if (!sliderHolding) {
            sliderHolding = true;
            if (typeof enterAdjustFontFocusHold === 'function') enterAdjustFontFocusHold();
          }
          // Atualiza a barra e o valor instantaneamente em 120Hz (zero reflow)
          updateSliderVisualInstant(pendingRawVal);
          // Redimensiona a cifra de forma leve sem travar o deslize do dedo
          if (!fontReflowTimer) {
            fontReflowTimer = setTimeout(() => {
              fontReflowTimer = null;
              if (pendingRawVal !== null) applyCifraFontOnly(pendingRawVal);
            }, 45);
          }
        });
        adjustFontSlider.addEventListener('pointerup', endSliderHold);
        adjustFontSlider.addEventListener('pointercancel', endSliderHold);
        adjustFontSlider.addEventListener('touchend', endSliderHold, { passive: true });
        adjustFontSlider.addEventListener('touchcancel', endSliderHold, { passive: true });
        adjustFontSlider.addEventListener('change', endSliderHold);
      }
      if ($('btn-diagram-zoom-reset')) {
        $('btn-diagram-zoom-reset').addEventListener('click', (e) => {
          e.stopPropagation();
          applyChordDiagramsScale(DEFAULT_DIAGRAM_SCALE, true);
          showFontLivePill('Formas ' + formatDiagramScaleLabel(getChordDiagramsScale()));
        });
      }
      if ($('btn-diagram-zoom-down')) {
        $('btn-diagram-zoom-down').addEventListener('click', (e) => {
          e.stopPropagation();
          applyChordDiagramsScale(getChordDiagramsScale() - DIAGRAM_SCALE_STEP, true);
          showFontLivePill('Formas ' + formatDiagramScaleLabel(getChordDiagramsScale()));
          if (typeof triggerAdjustDiagramFocus === 'function') triggerAdjustDiagramFocus();
        });
      }
      if ($('btn-diagram-zoom-up')) {
        $('btn-diagram-zoom-up').addEventListener('click', (e) => {
          e.stopPropagation();
          applyChordDiagramsScale(getChordDiagramsScale() + DIAGRAM_SCALE_STEP, true);
          showFontLivePill('Formas ' + formatDiagramScaleLabel(getChordDiagramsScale()));
          if (typeof triggerAdjustDiagramFocus === 'function') triggerAdjustDiagramFocus();
        });
      }
      const adjustDiagSlider = $('adjust-diagram-size-slider');
      if (adjustDiagSlider) {
        let diagHolding = false;
        let diagTimer = null;
        let pendingDiagRaw = null;
        let lastAppliedDiag = null;
        const applyDiagScaleOnly = (rawVal) => {
          const clamped = Math.max(MIN_DIAGRAM_SCALE, Math.min(MAX_DIAGRAM_SCALE, Math.round(Number(rawVal) * 100) / 100));
          if (clamped === lastAppliedDiag) return;
          lastAppliedDiag = clamped;
          state.chordDiagramsScale = clamped;
          document.documentElement.style.setProperty('--chord-diag-scale', String(clamped));
        };
        const updateDiagVisualInstant = (rawVal) => {
          const v = Math.max(MIN_DIAGRAM_SCALE, Math.min(MAX_DIAGRAM_SCALE, Number(rawVal) || DEFAULT_DIAGRAM_SCALE));
          const pct = Math.max(0, Math.min(100, ((v - MIN_DIAGRAM_SCALE) / (MAX_DIAGRAM_SCALE - MIN_DIAGRAM_SCALE)) * 100));
          adjustDiagSlider.style.setProperty('--pct', pct.toFixed(2) + '%');
          const dVal = $('adjust-diagram-size-val');
          if (dVal) dVal.textContent = formatDiagramScaleLabel(v);
        };
        const startDiagHold = (e) => {
          e.stopPropagation();
          diagHolding = true;
          lastAppliedDiag = getChordDiagramsScale();
          if (typeof enterAdjustDiagramFocusHold === 'function') enterAdjustDiagramFocusHold();
        };
        const endDiagHold = () => {
          if (!diagHolding) return;
          diagHolding = false;
          if (diagTimer) {
            clearTimeout(diagTimer);
            diagTimer = null;
          }
          const finalRaw = pendingDiagRaw !== null ? pendingDiagRaw : Number(adjustDiagSlider.value);
          pendingDiagRaw = null;
          lastAppliedDiag = null;
          applyChordDiagramsScale(finalRaw, true);
          if (typeof clearAdjustFontFocus === 'function') clearAdjustFontFocus();
        };
        adjustDiagSlider.addEventListener('pointerdown', startDiagHold);
        adjustDiagSlider.addEventListener('touchstart', startDiagHold, { passive: true });
        adjustDiagSlider.addEventListener('input', (e) => {
          e.stopPropagation();
          pendingDiagRaw = Number(adjustDiagSlider.value);
          if (!diagHolding) {
            diagHolding = true;
            if (typeof enterAdjustDiagramFocusHold === 'function') enterAdjustDiagramFocusHold();
          }
          updateDiagVisualInstant(pendingDiagRaw);
          if (!diagTimer) {
            diagTimer = setTimeout(() => {
              diagTimer = null;
              if (pendingDiagRaw !== null) applyDiagScaleOnly(pendingDiagRaw);
            }, 40);
          }
        });
        adjustDiagSlider.addEventListener('pointerup', endDiagHold);
        adjustDiagSlider.addEventListener('pointercancel', endDiagHold);
        adjustDiagSlider.addEventListener('touchend', endDiagHold, { passive: true });
        adjustDiagSlider.addEventListener('touchcancel', endDiagHold, { passive: true });
        adjustDiagSlider.addEventListener('change', endDiagHold);
      }
      window.addEventListener('resize', () => {
        if ($('reader-view') && !$('reader-view').classList.contains('view-hidden')) {
          applyPlayerPrefs();
          if (typeof syncReaderTopLayout === 'function') syncReaderTopLayout();
          if (typeof syncAdjustPop === 'function') syncAdjustPop();
          if (typeof syncMetronomeReaderBars === 'function') syncMetronomeReaderBars();
        }
      });

      $('btn-cancel-direct-edit').addEventListener('click', () => {
        setDirectEditMode(null, true);
      });
      $('btn-direct-undo').addEventListener('mousedown', (e) => {
        e.preventDefault();
        suppressBlurUntil = performance.now() + 300;
      });
      $('btn-direct-redo').addEventListener('mousedown', (e) => {
        e.preventDefault();
        suppressBlurUntil = performance.now() + 300;
      });
      $('btn-direct-undo').addEventListener('click', (e) => {
        e.stopPropagation();
        performDirectUndo();
      });
      $('btn-direct-redo').addEventListener('click', (e) => {
        e.stopPropagation();
        performDirectRedo();
      });


      if ($('font-size-slider')) {
        $('font-size-slider').addEventListener('input', (e) => {
          const v = parseFloat(e.target.value);
          applyFontSize(v, false);
          showFontLivePill(formatPxLabel(state.fontSize));
        });
        $('font-size-slider').addEventListener('change', (e) => {
          applyFontSize(parseFloat(e.target.value), true);
          showFontLivePill(formatPxLabel(state.fontSize));
        });
      }
      if ($('font-weight-slider')) {
        $('font-weight-slider').addEventListener('input', (e) => {
          const v = parseInt(e.target.value, 10);
          applyFontWeight(v);
          showFontLivePill(`Peso ${state.fontWeight}`);
        });
      }
      document.querySelectorAll('[data-color-target]').forEach(btn => {
        btn.addEventListener('click', () => {
          state.activeColorTarget = btn.dataset.colorTarget;
          syncFontPop();
        });
      });
      $('btn-font-reset-icon').addEventListener('click', () => {
        state.fontSize = DEFAULT_FONT_SIZE;
        state.fontWeight = DEFAULT_FONT_WEIGHT;
        state.fontColors = { lyrics: '', chords: '', sections: '' };
        applyReaderColors();
        saveFontPrefs();
        syncFontPop();
        renderReader();
      });
      $('btn-close-font-pop').addEventListener('click', closeCtrlPops);




      // Prevent premature blur/DOM-rebuild when tapping another line so the keyboard & cursor stay active
      $('cifra-content').addEventListener('mousedown', (e) => {
        if (!state.directEditMode || !activeInlineCommit) return;
        if (e.target.closest('.inline-direct-editable')) return;
        if (e.target.closest('.cifra-row-block')) {
          e.preventDefault();
          suppressBlurUntil = performance.now() + 450;
        }
      }, true);

      $('cifra-content').addEventListener('touchstart', (e) => {
        if (!state.directEditMode || !activeInlineCommit) return;
        if (e.target.closest('.inline-direct-editable')) return;
        if (e.target.closest('.cifra-row-block')) {
          suppressBlurUntil = performance.now() + 450;
        }
      }, { capture: true, passive: true });

      $('cifra-content').addEventListener('click', (e) => {
        if (!state.directEditMode) return;
        if (e.target.closest('.inline-line-editor-box') || e.target.closest('.inline-direct-editable')) return;

        // 1. Clicking an existing chord shows the mover/delete/close pill controls
        const chordEl = e.target.closest('.chord-clickable');
        if (chordEl) {
          e.stopPropagation();
          if (activeInlineCommit) activeInlineCommit(true);
          suppressBlurUntil = 0;
          hideInlineTapUI();
          state.activeDirectChord = {
            lineIdx: parseInt(chordEl.dataset.line, 10) || 0,
            occ: parseInt(chordEl.dataset.occ, 10) || 0
          };
          renderReader();
          return;
        }

        const block = e.target.closest('.cifra-row-block');
        if (!block) return;
        e.stopPropagation();
        handleDirectEditBlockTap(block, e.clientX, e.clientY);
      }, true);

      function handleDirectEditBlockTap(block, clientX, clientY) {
        if (!block) return;
        let rawLineIdx = parseInt(block.dataset.rawLine, 10) || 0;
        let lineKind = block.dataset.lineKind || 'lyric';
        const sliceStart = block.dataset.sliceStart;
        const sliceEnd = block.dataset.sliceEnd;
        const sliceOffset = sliceStart !== undefined ? (parseInt(sliceStart, 10) || 0) : 0;

        // If another line was being edited, commit it cleanly before switching
        let needsRerender = false;
        if (activeInlineCommit) {
          activeInlineCommit(true);
          suppressBlurUntil = 0;
          needsRerender = true;
        }
        if (state.activeDirectChord) {
          state.activeDirectChord = null;
          $('direct-chord-mover').classList.add('view-hidden');
          needsRerender = true;
        }

        // If user clicked a virtual chord slot above a lyric line that has no chord line yet,
        // insert a real chord line above that lyric line so they can type or add chords freely
        if (lineKind === 'chord-slot') {
          const song = state.songs.find(s => s.id === state.currentSongId);
          if (song) {
            const draftLines = (state.directDraftContent !== null ? state.directDraftContent : song.content || '')
              .replace(/\r\n/g, '\n').split('\n');
            const lyricIdx = Math.max(0, Math.min(draftLines.length, rawLineIdx));
            if (lyricIdx > 0 && draftLines[lyricIdx - 1].trim() === '') {
              rawLineIdx = lyricIdx - 1;
            } else {
              draftLines.splice(lyricIdx, 0, '');
              state.directDraftContent = draftLines.join('\n');
              rawLineIdx = lyricIdx;
            }
            lineKind = 'chord';
            needsRerender = true;
          }
        }

        if (needsRerender) {
          renderReader();
        }

        // Re-locate the exact clicked block (matching lineKind & slice if wrapped)
        let freshBlock = block;
        if (needsRerender || !block.isConnected) {
          let selector = `.cifra-row-block[data-raw-line="${rawLineIdx}"][data-line-kind="${lineKind}"]`;
          if (sliceStart !== undefined && sliceEnd !== undefined) {
            selector += `[data-slice-start="${sliceStart}"][data-slice-end="${sliceEnd}"]`;
          }
          freshBlock = $('cifra-content').querySelector(selector) ||
            $('cifra-content').querySelector(`.cifra-row-block[data-raw-line="${rawLineIdx}"][data-line-kind="${lineKind}"]`) ||
            $('cifra-content').querySelector(`.cifra-row-block[data-raw-line="${rawLineIdx}"]:not([data-line-kind="chord-slot"])`) ||
            block;
        }
        const isChordArea = (lineKind === 'chord' || lineKind === 'empty' || lineKind === 'chord-slot');

        if (isChordArea) {
          pendingInlineTap = { rawLineIdx, clientX, clientY, block: freshBlock, lineKind, sliceOffset };
        } else {
          pendingInlineTap = null;
          hideInlineTapUI();
        }

        // Open inline cursor synchronously inside the click gesture so mobile keyboard stays open
        openInlineLineEditor(rawLineIdx, freshBlock, clientX, isChordArea, (newX) => {
          if (pendingInlineTap) pendingInlineTap.clientX = newX;
        });
      }

      $('btn-direct-chord-left').addEventListener('click', (e) => {
        e.stopPropagation();
        if (onlineDirectEditing) shiftOnlineDirectChord(-1);
        else shiftActiveDirectChord(-1);
      });
      $('btn-direct-chord-right').addEventListener('click', (e) => {
        e.stopPropagation();
        if (onlineDirectEditing) shiftOnlineDirectChord(1);
        else shiftActiveDirectChord(1);
      });
      if ($('btn-direct-chord-replace')) {
        $('btn-direct-chord-replace').addEventListener('click', (e) => {
          e.stopPropagation();
          const selEl = onlineDirectEditing
            ? ($('online-prev-content') && $('online-prev-content').querySelector('.chord-clickable.direct-chord-selected'))
            : ($('cifra-content') && $('cifra-content').querySelector('.chord-clickable.direct-chord-selected'));
          const rect = selEl ? selEl.getBoundingClientRect() : e.currentTarget.getBoundingClientRect();
          openInlineChordPicker({
            mode: 'replace',
            isOnline: !!onlineDirectEditing,
            clientX: rect.left + rect.width / 2,
            clientY: rect.top
          });
        });
      }
      $('btn-direct-chord-delete').addEventListener('click', (e) => {
        e.stopPropagation();
        if (onlineDirectEditing) deleteOnlineDirectChord();
        else deleteActiveDirectChord();
      });
      $('btn-direct-chord-close').addEventListener('click', (e) => {
        e.stopPropagation();
        if (onlineDirectEditing) {
          onlineActiveChord = null;
          $('direct-chord-mover').classList.add('view-hidden');
          renderOnlinePreviewContent();
        } else {
          state.activeDirectChord = null;
          $('direct-chord-mover').classList.add('view-hidden');
          renderReader();
        }
      });
      $('reader-scroll-area').addEventListener('scroll', () => {
        if (state.directEditMode && state.activeDirectChord) {
          renderPlacedChordsOnReader();
        }
        hideInlineTapUI();
      }, { passive: true });

      // Forward clicks anywhere from edge to edge of #reader-scroll-area (margins, zoom overflow, gaps)
      $('reader-scroll-area').addEventListener('click', (e) => {
        if (!state.directEditMode) return;
        if (e.target.closest('#direct-meta-row, input, textarea, .cifra-row-block, .inline-direct-editable')) return;
        const blocks = Array.from($('cifra-content').querySelectorAll('.cifra-row-block'));
        if (!blocks.length) return;
        let best = null;
        let bestDist = Infinity;
        for (const b of blocks) {
          const r = b.getBoundingClientRect();
          if (e.clientY >= r.top && e.clientY <= r.bottom) {
            best = b;
            bestDist = 0;
            break;
          }
          const distToBand = e.clientY < r.top ? (r.top - e.clientY) : (e.clientY - r.bottom);
          if (distToBand < bestDist) {
            bestDist = distToBand;
            best = b;
          }
        }
        if (best && bestDist < 80) {
          e.stopPropagation();
          handleDirectEditBlockTap(best, e.clientX, e.clientY);
        }
      });

      $('btn-inline-add-chord').addEventListener('mousedown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        suppressBlurUntil = performance.now() + 500;
      });
      $('btn-inline-add-chord').addEventListener('touchstart', () => {
        suppressBlurUntil = performance.now() + 500;
      }, { passive: true });
      $('btn-inline-add-chord').addEventListener('click', (e) => {
        e.stopPropagation();
        const tap = onlineDirectEditing ? pendingOnlineInlineTap : pendingInlineTap;
        pendingInlineTap = null;
        pendingOnlineInlineTap = null;
        if (onlineDirectEditing && onlineActiveInlineCommit) {
          onlineActiveInlineCommit(true);
          suppressBlurUntil = 0;
        } else if (activeInlineCommit) {
          activeInlineCommit(true);
          suppressBlurUntil = 0;
        }
        const pills = $('inline-tap-pills');
        if (pills) pills.classList.add('view-hidden');
        if (!tap) return;
        openInlineChordPicker(tap);
      });

      function submitManualInlineChord() {
        const inp = $('inline-chord-manual-input');
        const val = inp ? inp.value.trim() : '';
        const t = activeChordPickerTap;
        if (!val || !t) return;
        activeChordPickerTap = null;
        hideInlineChordPicker();
        if (t.mode === 'replace') {
          if (t.isOnline) replaceOnlineDirectChord(val);
          else replaceActiveDirectChord(val);
        } else if (t.isOnline) {
          addOnlineInlineChordAtClick(t.rawLineIdx, t.clientX, t.sliceOffset, val);
        } else {
          addInlineChordAtClick(t.rawLineIdx, t.clientX, t.sliceOffset, val);
        }
      }
      $('btn-inline-chord-manual-ok').addEventListener('click', (e) => {
        e.stopPropagation();
        submitManualInlineChord();
      });
      $('inline-chord-manual-input').addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          submitManualInlineChord();
        } else if (e.key === 'Escape') {
          e.preventDefault();
          activeChordPickerTap = null;
          hideInlineChordPicker();
        }
      });

      $('btn-inline-edit-line').addEventListener('click', (e) => {
        e.stopPropagation();
        hideInlineTapUI();
        if (!pendingInlineTap) return;
        openInlineLineEditor(pendingInlineTap.rawLineIdx, pendingInlineTap.block, pendingInlineTap.clientX);
      });

      document.addEventListener('click', (e) => {
        if (!e.target.closest('#pencil-menu-popover') && e.target.id !== 'btn-edit-current') {
          const menu = $('pencil-menu-popover');
          if (menu && !menu.classList.contains('view-hidden')) menu.classList.add('view-hidden');
        }
        if (!e.target.closest('#inline-tap-pills') && !e.target.closest('#inline-chord-picker') && !e.target.closest('.cifra-row-block') && !((state.directEditMode && e.target.closest('#reader-scroll-area')) || (onlineDirectEditing && e.target.closest('#online-prev-scroll')))) {
          hideInlineTapUI();
        }
        if (!e.target.closest('#direct-chord-mover') && !e.target.closest('.chord-clickable') && !e.target.closest('#inline-chord-picker')) {
          const mover = $('direct-chord-mover');
          if (mover && !mover.classList.contains('view-hidden')) {
            mover.classList.add('view-hidden');
            if (onlineDirectEditing) {
              onlineActiveChord = null;
              renderOnlinePreviewContent();
            } else {
              state.activeDirectChord = null;
              renderReader();
            }
          }
        }
      });
      function triggerPlaylistPrev() {
        if (state.shuffleEnabled && state.shuffleOrder.length > 1 && state.shufflePos > 0) {
          state.shufflePos--;
          goToPlaylistTrack(state.shuffleOrder[state.shufflePos], true, { dir: 'prev' });
        } else {
          goToPlaylistTrack(state.currentPlaylistIndex - 1, false, { dir: 'prev' });
        }
      }
      function triggerPlaylistNext() {
        if (state.shuffleEnabled && state.currentPlaylistId) {
          const pl = (typeof getPlaylistById === 'function') ? getPlaylistById(state.currentPlaylistId) : state.playlists.find(p => p.id === state.currentPlaylistId);
          const validSongs = pl ? getPlayablePlaylistSongs(pl) : [];
          const nextIdx = getNextShuffleIndex(validSongs.length);
          if (nextIdx !== -1 && validSongs[nextIdx]) {
            showToast(`Aleatório → ${validSongs[nextIdx].title}`);
            goToPlaylistTrack(nextIdx, true, { dir: 'next' });
          }
        } else {
          goToPlaylistTrack(state.currentPlaylistIndex + 1, false, { dir: 'next' });
        }
      }
      $('btn-mini-pl-prev').addEventListener('click', triggerPlaylistPrev);
      $('btn-mini-pl-next').addEventListener('click', triggerPlaylistNext);

      $('btn-capo-down').addEventListener('click', () => {
        if (state.liveCapo > 0) { state.liveCapo--; state.liveModified = true; renderReader(); }
      });
      $('btn-capo-up').addEventListener('click', () => {
        if (state.liveCapo < 12) { state.liveCapo++; state.liveModified = true; renderReader(); }
      });


      $('btn-key-down').addEventListener('click', () => {
        state.liveKey = transposeKeyName(state.liveKey, -1);
        state.liveModified = true;
        renderReader();
      });
      $('btn-key-up').addEventListener('click', () => {
        state.liveKey = transposeKeyName(state.liveKey, 1);
        state.liveModified = true;
        renderReader();
      });


      function handleBottomRestore(e) {
        if (e) { e.preventDefault(); e.stopPropagation(); }
        const song = state.songs.find(s => s.id === state.currentSongId);
        if (!song) return;
        ensureSongOriginals(song);
        openCtrlPop('restoreConfirm');
      }

      function executeFullSongRestore(e) {
        if (e) { e.preventDefault(); e.stopPropagation(); }
        const song = state.songs.find(s => s.id === state.currentSongId);
        if (!song) return;
        ensureSongOriginals(song);
        const origKey = song.originalKey || song.key || detectKeyFromContent(song.originalContent || song.content);
        const origCapo = Number(song.originalCapo || 0);
        song.content = song.originalContent || song.content;
        song.key = origKey;
        song.capo = origCapo;
        song.showChordDiagrams = true;
        delete song.diagramsForceShow;
        delete song.useSimplified;
        delete song.hideIntro;
        delete song.hideTabs;
        state.sessionHideDiagrams = null;
        state.sessionHideIntro = null;
        state.sessionHideTabs = null;
        state.liveKey = origKey;
        state.liveCapo = origCapo;
        state.liveModified = false;
        state.directDirty = false;
        state.directUndoStack = [];
        state.directRedoStack = [];
        state.activeDirectChord = null;
        const wasDirectEdit = !!state.directEditMode;
        if (wasDirectEdit) {
          state.directDraftContent = song.content || '';
          const titleInp = $('direct-edit-title-inp');
          const artistInp = $('direct-edit-artist-inp');
          if (titleInp) titleInp.value = song.title || '';
          if (artistInp) artistInp.value = song.artist || '';
          closeCtrlPops();
          hidePencilPopups(true);
        } else {
          state.directDraftContent = null;
          state.directEditMode = null;
          hidePencilPopups(false);
        }
        syncEditButtonAppearance();
        saveData();
        renderReader();
        showToast(`Música restaurada ao original (Tom ${origKey}${origCapo > 0 ? ' • Capo ' + origCapo + 'ª' : ''})`);
      }

      $('btn-bottom-restore-live').addEventListener('click', handleBottomRestore);
      $('btn-confirm-restore-no').addEventListener('click', closeCtrlPops);
      $('btn-confirm-restore-yes').addEventListener('click', executeFullSongRestore);

      function handleBottomSave(e) {
        if (e) { e.preventDefault(); e.stopPropagation(); }
        const song = state.songs.find(s => s.id === state.currentSongId);
        if (!song) return;
        const metaRow = $('direct-meta-row');
        if (metaRow && !metaRow.classList.contains('view-hidden')) {
          const titleInp = $('direct-edit-title-inp');
          const artistInp = $('direct-edit-artist-inp');
          const nextTitle = titleInp ? titleInp.value.trim() : '';
          const nextArtist = artistInp ? artistInp.value.trim() : '';
          if (nextTitle) song.title = nextTitle;
          if (artistInp) song.artist = nextArtist;
          metaRow.classList.add('view-hidden');
        }
        if (state.directDirty && state.directDraftContent !== null) {
          song.content = state.directDraftContent;
        }
        const baseKey = song.key || detectKeyFromContent(song.content);
        const shift = ((parseKeyRoot(state.liveKey).idx - parseKeyRoot(baseKey).idx) % 12 + 12) % 12;
        if (shift !== 0) {
          song.content = transposeContent(song.content, shift, state.liveKey);
        }
        song.key = state.liveKey;
        song.capo = Number(state.liveCapo || 0);
        if (typeof touchSong === 'function') touchSong(song);
        state.liveModified = false;
        state.directDirty = false;
        state.directDraftContent = null;
        state.directUndoStack = [];
        state.directRedoStack = [];
        state.activeDirectChord = null;
        state.directEditMode = null;
        const shouldReturnHome = !!state.directEditReturnToHome;
        state.directEditReturnToHome = false;
        if ($('reader-view')) $('reader-view').classList.remove('is-direct-editing', 'is-kbd-open');
        hidePencilPopups();
        syncEditButtonAppearance();
        saveData();
        if (shouldReturnHome && typeof closeReader === 'function') {
          if (typeof popNav === 'function') popNav('direct-edit');
          closeReader(false);
          if (typeof renderHome === 'function') renderHome({ skipEntryAnim: true });
        } else {
          renderReader();
        }
        showToast(`Salvo: "${song.title}" em ${song.key}${song.capo > 0 ? ' (Capo ' + song.capo + 'ª)' : ''}`);
      }
      $('btn-save-live-key').addEventListener('click', handleBottomSave);
      $('btn-key-save').addEventListener('click', handleBottomSave);
      $('btn-capo-save').addEventListener('click', handleBottomSave);

      $('btn-toggle-scroll').addEventListener('click', () => {
        const isAutoMode = $('btn-mode-auto') && $('btn-mode-auto').classList.contains('active');
        if (isAutoMode) {
          if (state.micScrollEnabled) {
            stopMicAutoScroll(false, true);
          } else {
            state.restoreExpandedScrollOnWake = false;
            state.restoreCardOnWake = null;
            state.restoreCompactOnWake = false;
            state.compactControlsActive = true;
            closeCtrlPops(false, true);
            toggleMicAutoScroll(true);
          }
          return;
        }
        if (state.isScrolling) {
          stopAutoScroll();
          return;
        }
        if (typeof cmHaptic === 'function') cmHaptic(8);
        state.restoreExpandedScrollOnWake = false;
        state.restoreCardOnWake = null;
        state.restoreCompactOnWake = false;
        state.compactControlsActive = true;
        closeCtrlPops(false, true);
        const delaySec = (Number.isFinite(Number(state.autoScrollDelaySec)) && Number(state.autoScrollDelaySec) > 0)
          ? Math.max(1, Math.min(30, Math.round(Number(state.autoScrollDelaySec))))
          : 5;
        startAutoScroll(false, false, true, delaySec);
        if (typeof showCompactControlsBar === 'function') showCompactControlsBar();
      });
            $('btn-mode-padrao').addEventListener('click', () => {
        if (state.micScrollEnabled) stopMicAutoScroll(false);
        setScrollModeUI(false);
      });
      $('btn-mode-auto').addEventListener('click', () => {
        setScrollModeUI(true);
        syncMiniExpandScrollButton();
        if (!state.micScrollEnabled) toggleMicAutoScroll();
      });
      if ($('btn-auto-skip-intro')) {
        $('btn-auto-skip-intro').addEventListener('click', (e) => {
          e.stopPropagation();
          state.micSkipIntroSolos = !state.micSkipIntroSolos;
          try { localStorage.setItem('ciframaster_mic_skip_intro', state.micSkipIntroSolos ? '1' : '0'); } catch (err) {}
          syncAutoScrollOptsUI();
          if (state.micScrollEnabled) {
            refreshMicChordCache();
            if (seqWaitingStart) {
              clearActiveNoteHighlights();
              if (micChordEls[0]) micChordEls[0].classList.add('next-expected');
            } else {
              seqChordIndex = Math.min(seqChordIndex, Math.max(0, micChordEls.length - 1));
              markExpected();
            }
            updateSeqBadge(false);
          }
        });
      }
      if ($('btn-auto-skip-tabs')) {
        $('btn-auto-skip-tabs').addEventListener('click', (e) => {
          e.stopPropagation();
          state.micSkipTabs = !state.micSkipTabs;
          try { localStorage.setItem('ciframaster_mic_skip_tabs', state.micSkipTabs ? '1' : '0'); } catch (err) {}
          syncAutoScrollOptsUI();
          if (typeof syncStageModeUI === 'function') syncStageModeUI();
          if (state.micScrollEnabled) {
            refreshMicChordCache();
            if (seqWaitingStart) {
              clearActiveNoteHighlights();
              if (micChordEls[0]) micChordEls[0].classList.add('next-expected');
            } else {
              seqChordIndex = Math.min(seqChordIndex, Math.max(0, micChordEls.length - 1));
              markExpected();
            }
            updateSeqBadge(false);
          }
        });
      }
      if ($('btn-stage-mic-skip-intro')) {
        $('btn-stage-mic-skip-intro').addEventListener('click', (e) => {
          e.stopPropagation();
          state.micSkipIntroSolos = !state.micSkipIntroSolos;
          try { localStorage.setItem('ciframaster_mic_skip_intro', state.micSkipIntroSolos ? '1' : '0'); } catch (err) {}
          if (typeof syncAutoScrollOptsUI === 'function') syncAutoScrollOptsUI();
          if (typeof syncStageModeUI === 'function') syncStageModeUI();
          if (state.micScrollEnabled && typeof refreshMicChordCache === 'function') {
            refreshMicChordCache();
          }
        });
      }
      if ($('btn-stage-mic-skip-tabs')) {
        $('btn-stage-mic-skip-tabs').addEventListener('click', (e) => {
          e.stopPropagation();
          state.micSkipTabs = !state.micSkipTabs;
          try { localStorage.setItem('ciframaster_mic_skip_tabs', state.micSkipTabs ? '1' : '0'); } catch (err) {}
          if (typeof syncAutoScrollOptsUI === 'function') syncAutoScrollOptsUI();
          if (typeof syncStageModeUI === 'function') syncStageModeUI();
          if (state.micScrollEnabled && typeof refreshMicChordCache === 'function') {
            refreshMicChordCache();
          }
        });
      }
      if ($('btn-reader-add-pl')) {
        $('btn-reader-add-pl').addEventListener('click', (e) => {
          e.stopPropagation();
          const sid = state.currentSongId;
          if (!sid || typeof openMoveToPlaylistModal !== 'function') return;
          openMoveToPlaylistModal(sid, {
            onMoved: () => {
              if (typeof syncReaderAddPlBtn === 'function') syncReaderAddPlBtn();
            }
          });
        });
      }
      if ($('btn-reader-fav')) {
        $('btn-reader-fav').addEventListener('click', (e) => {
          e.stopPropagation();
          const sid = state.currentSongId;
          if (!sid || typeof toggleFavoriteSong !== 'function') return;
          const added = toggleFavoriteSong(sid);
          if (typeof syncReaderFavBtn === 'function') syncReaderFavBtn();
          if (typeof cmHaptic === 'function') cmHaptic(8);
          const s = state.songs.find(x => x.id === sid);
          showToast(added ? `"${s ? s.title : 'Música'}" adicionada aos favoritos!` : `"${s ? s.title : 'Música'}" removida dos favoritos.`, 'success');
        });
      }
      syncPlaylistSettingsModalUI();
      if (typeof syncRecentSettingsModalUI === 'function') syncRecentSettingsModalUI();
      if ($('btn-close-recent-settings-modal')) {
        $('btn-close-recent-settings-modal').addEventListener('click', () => closeRecentSettingsModal());
      }
      if ($('btn-close-recent-settings-footer')) {
        $('btn-close-recent-settings-footer').addEventListener('click', () => closeRecentSettingsModal());
      }
      if ($('recent-settings-modal')) {
        $('recent-settings-modal').addEventListener('click', (e) => {
          if (e.target === $('recent-settings-modal')) closeRecentSettingsModal();
        });
      }
      const updateRecentHomePref = (patch) => {
        const cur = state.homePrefs || loadHomePrefs();
        const next = Object.assign({}, cur, patch);
        if (next.recentExpandedLimit < next.recentDefaultCount) {
          next.recentExpandedLimit = next.recentDefaultCount;
        }
        state.homePrefs = next;
        saveHomePrefs();
        if (typeof syncRecentSettingsModalUI === 'function') syncRecentSettingsModalUI();
        if (typeof syncSettingsModalUI === 'function') syncSettingsModalUI();
        if (typeof renderHome === 'function') renderHome({ skipEntryAnim: true, force: true });
      };
      document.querySelectorAll('#recent-cfg-layout-group [data-recent-layout]').forEach(btn => {
        btn.addEventListener('click', () => {
          updateRecentHomePref({ recentLayout: btn.dataset.recentLayout || 'list' });
        });
      });
      document.querySelectorAll('#recent-cfg-count-group [data-recent-count]').forEach(btn => {
        btn.addEventListener('click', () => {
          const v = Number(btn.dataset.recentCount);
          const clean = v === 2 ? 2 : (v === 6 ? 6 : 4);
          updateRecentHomePref({ recentDefaultCount: clean });
        });
      });
      if ($('btn-recent-cfg-limit-down')) {
        $('btn-recent-cfg-limit-down').addEventListener('click', (e) => {
          e.stopPropagation();
          const hp = state.homePrefs || loadHomePrefs();
          const minL = Number(hp.recentDefaultCount) || 4;
          const cur = Math.round(Number(hp.recentExpandedLimit) || 10);
          updateRecentHomePref({ recentExpandedLimit: Math.max(minL, cur - 1) });
        });
      }
      if ($('btn-recent-cfg-limit-up')) {
        $('btn-recent-cfg-limit-up').addEventListener('click', (e) => {
          e.stopPropagation();
          const hp = state.homePrefs || loadHomePrefs();
          const cur = Math.round(Number(hp.recentExpandedLimit) || 10);
          updateRecentHomePref({ recentExpandedLimit: Math.min(20, cur + 1) });
        });
      }
      if ($('btn-recent-cfg-show')) {
        $('btn-recent-cfg-show').addEventListener('click', () => {
          const cur = (state.homePrefs || loadHomePrefs()).showRecent !== false;
          updateRecentHomePref({ showRecent: !cur });
          showToast(!cur ? '"Últimas tocadas" visível na tela inicial.' : '"Últimas tocadas" oculto. Reative em Configurações → Tela inicial.');
        });
      }
      document.querySelectorAll('#recent-cfg-filter-group [data-recent-filter]').forEach(btn => {
        btn.addEventListener('click', () => {
          const val = btn.dataset.recentFilter || 'all';
          updateRecentHomePref({ recentFilter: val, recentShowCollections: val !== 'songs' });
        });
      });
      if ($('btn-recent-cfg-meta')) {
        $('btn-recent-cfg-meta').addEventListener('click', () => {
          const cur = (state.homePrefs || loadHomePrefs()).recentShowMeta !== false;
          updateRecentHomePref({ recentShowMeta: !cur });
        });
      }
      if ($('btn-close-pl-settings-modal')) {
        $('btn-close-pl-settings-modal').addEventListener('click', () => closePlaylistSettingsModal());
      }
      if ($('btn-close-pl-settings-footer')) {
        $('btn-close-pl-settings-footer').addEventListener('click', () => closePlaylistSettingsModal());
      }
      if ($('playlist-settings-modal')) {
        $('playlist-settings-modal').addEventListener('click', (e) => {
          if (e.target === $('playlist-settings-modal')) closePlaylistSettingsModal();
        });
      }
      if ($('btn-pl-play-mode-settings')) {
        $('btn-pl-play-mode-settings').addEventListener('click', (e) => {
          e.stopPropagation();
          if (typeof openPlaylistPlaybackSettingsModal === 'function') openPlaylistPlaybackSettingsModal();
        });
      }
      if ($('btn-queue-play-mode-settings')) {
        $('btn-queue-play-mode-settings').addEventListener('click', (e) => {
          e.stopPropagation();
          if (typeof openPlaylistPlaybackSettingsModal === 'function') openPlaylistPlaybackSettingsModal();
        });
      }
      if ($('btn-pl-play-gear-tip-ok')) {
        $('btn-pl-play-gear-tip-ok').addEventListener('click', (e) => {
          e.stopPropagation();
          if (typeof dismissPlayGearFirstUseTip === 'function') dismissPlayGearFirstUseTip();
        });
      }
      if ($('btn-queue-play-gear-tip-ok')) {
        $('btn-queue-play-gear-tip-ok').addEventListener('click', (e) => {
          e.stopPropagation();
          if (typeof dismissPlayGearFirstUseTip === 'function') dismissPlayGearFirstUseTip();
        });
      }
      if ($('btn-close-pl-playback-modal')) {
        $('btn-close-pl-playback-modal').addEventListener('click', () => {
          if (typeof closePlaylistPlaybackSettingsModal === 'function') closePlaylistPlaybackSettingsModal();
        });
      }
      if ($('btn-close-pl-playback-footer')) {
        $('btn-close-pl-playback-footer').addEventListener('click', () => {
          if (typeof closePlaylistPlaybackSettingsModal === 'function') closePlaylistPlaybackSettingsModal();
        });
      }
      if ($('pl-playback-settings-modal')) {
        $('pl-playback-settings-modal').addEventListener('click', (e) => {
          if (e.target === $('pl-playback-settings-modal') && typeof closePlaylistPlaybackSettingsModal === 'function') {
            closePlaylistPlaybackSettingsModal();
          }
        });
      }
      const updatePlaylistPref = (patch, msg, rerenderHome) => {
        state.playlistPrefs = Object.assign({}, state.playlistPrefs || loadPlaylistPrefs(), patch);
        savePlaylistPrefs();
        syncPlaylistSettingsModalUI();
        if (rerenderHome && typeof renderHome === 'function') {
          renderHome({ skipEntryAnim: true, force: true });
        }
      };
      document.querySelectorAll('#pl-cfg-layout-group [data-pl-layout]').forEach(btn => {
        btn.addEventListener('click', () => {
          const nextLayout = btn.dataset.plLayout || 'grid';
          updatePlaylistPref({ cardLayout: nextLayout }, '', true);
        });
      });
      if ($('btn-pl-cfg-show-cover')) {
        $('btn-pl-cfg-show-cover').addEventListener('click', () => {
          const cur = (state.playlistPrefs || loadPlaylistPrefs()).showCover !== false;
          updatePlaylistPref({ showCover: !cur }, '', true);
        });
      }
      if ($('btn-pl-cfg-rotate-cover')) {
        $('btn-pl-cfg-rotate-cover').addEventListener('click', () => {
          const cur = (state.playlistPrefs || loadPlaylistPrefs()).rotateCover !== false;
          updatePlaylistPref({ rotateCover: !cur }, '', false);
        });
      }
      if ($('btn-pl-cfg-show-queue')) {
        $('btn-pl-cfg-show-queue').addEventListener('click', () => {
          const cur = (state.playlistPrefs || loadPlaylistPrefs()).showQueueBtn !== false;
          updatePlaylistPref({ showQueueBtn: !cur }, '', true);
        });
      }
      if ($('btn-pl-cfg-show-duration')) {
        $('btn-pl-cfg-show-duration').addEventListener('click', () => {
          const cur = (state.playlistPrefs || loadPlaylistPrefs()).showDuration !== false;
          updatePlaylistPref({ showDuration: !cur }, '', true);
        });
      }
      if ($('btn-pl-cfg-autoscroll')) {
        $('btn-pl-cfg-autoscroll').addEventListener('click', () => {
          const cur = (state.playlistPrefs || loadPlaylistPrefs()).autoScroll !== false;
          updatePlaylistPref(
            { autoScroll: !cur },
            !cur ? 'Setlists iniciarão com rolagem automática.' : 'Setlists abrirão sem rolagem automática.'
          );
        });
      }
      if ($('btn-pl-cfg-start-delay')) {
        $('btn-pl-cfg-start-delay').addEventListener('click', () => {
          const cur = (state.playlistPrefs || loadPlaylistPrefs()).startDelayEnabled !== false;
          updatePlaylistPref({ startDelayEnabled: !cur });
        });
      }
      if ($('btn-pl-cfg-start-delay-down')) {
        $('btn-pl-cfg-start-delay-down').addEventListener('click', (e) => {
          e.stopPropagation();
          const cur = Math.round(Number((state.playlistPrefs || loadPlaylistPrefs()).startDelaySec) || 5);
          updatePlaylistPref({ startDelaySec: Math.max(1, cur - 1) });
        });
      }
      if ($('btn-pl-cfg-start-delay-up')) {
        $('btn-pl-cfg-start-delay-up').addEventListener('click', (e) => {
          e.stopPropagation();
          const cur = Math.round(Number((state.playlistPrefs || loadPlaylistPrefs()).startDelaySec) || 5);
          updatePlaylistPref({ startDelaySec: Math.min(30, cur + 1) });
        });
      }
      if ($('btn-pl-cfg-autonext')) {
        $('btn-pl-cfg-autonext').addEventListener('click', () => {
          const cur = (state.playlistPrefs || loadPlaylistPrefs()).autoNext !== false;
          updatePlaylistPref({ autoNext: !cur });
        });
      }
      if ($('btn-pl-cfg-autonext-delay-down')) {
        $('btn-pl-cfg-autonext-delay-down').addEventListener('click', (e) => {
          e.stopPropagation();
          const raw = (state.playlistPrefs || loadPlaylistPrefs()).autoNextDelaySec;
          const cur = Number.isFinite(Number(raw)) ? Math.round(Number(raw)) : 5;
          updatePlaylistPref({ autoNextDelaySec: Math.max(0, cur - 1) });
        });
      }
      if ($('btn-pl-cfg-autonext-delay-up')) {
        $('btn-pl-cfg-autonext-delay-up').addEventListener('click', (e) => {
          e.stopPropagation();
          const raw = (state.playlistPrefs || loadPlaylistPrefs()).autoNextDelaySec;
          const cur = Number.isFinite(Number(raw)) ? Math.round(Number(raw)) : 5;
          updatePlaylistPref({ autoNextDelaySec: Math.min(60, cur + 1) });
        });
      }
      if ($('btn-pl-cfg-autonext-scroll-delay')) {
        $('btn-pl-cfg-autonext-scroll-delay').addEventListener('click', () => {
          const cur = (state.playlistPrefs || loadPlaylistPrefs()).autoNextScrollDelay !== false;
          updatePlaylistPref({ autoNextScrollDelay: !cur });
        });
      }
      syncStageModeUI();
      const ensureStageNavOnGesture = () => {
        if (!state.stageMode) return;
        if (typeof stageHomeNavArmed !== 'undefined' && stageHomeNavArmed && typeof navStack !== 'undefined' && navStack.includes('stage-home')) return;
        const homeVisNow = $('home-view') && !$('home-view').classList.contains('view-hidden');
        const anyModNow = !!document.querySelector('.modal-overlay:not(.view-hidden)');
        if (homeVisNow && !anyModNow && typeof armStageHomeNav === 'function') {
          armStageHomeNav();
        }
      };
      document.addEventListener('pointerdown', ensureStageNavOnGesture, { capture: true, passive: true });
      document.addEventListener('keydown', ensureStageNavOnGesture, { capture: true });
      if ($('btn-header-stage-mode')) {
        $('btn-header-stage-mode').addEventListener('click', (e) => {
          e.stopPropagation();
          if (state.stageMode) {
            if (typeof confirmExitStageMode === 'function') confirmExitStageMode(false);
            return;
          }
          if (typeof collapseAllHomeExpanded === 'function') collapseAllHomeExpanded(true);
          state.stageMode = true;
          try { localStorage.setItem('ciframaster_stage_mode', '1'); } catch (err) {}
          if (typeof resetStageRecentSongs === 'function') resetStageRecentSongs();
          if (typeof syncStageWakeLock === 'function') syncStageWakeLock();
          syncStageModeUI();
          if (typeof renderHome === 'function') renderHome({ skipEntryAnim: true });
          if (typeof armStageHomeNav === 'function') armStageHomeNav();
          if (typeof cmHaptic === 'function') cmHaptic(10);
          showToast('Modo Palco ativado. Use o gesto de voltar para sair.', 'success');
        });
      }
      if ($('btn-header-stage-settings')) {
        $('btn-header-stage-settings').addEventListener('click', (e) => {
          e.stopPropagation();
          openStageModeModal();
        });
      }
      if ($('btn-close-stage-modal')) {
        $('btn-close-stage-modal').addEventListener('click', () => closeStageModeModal());
      }
      if ($('btn-close-stage-modal-footer')) {
        $('btn-close-stage-modal-footer').addEventListener('click', () => closeStageModeModal());
      }
      if ($('stage-mode-modal')) {
        $('stage-mode-modal').addEventListener('click', (e) => {
          if (e.target === $('stage-mode-modal')) closeStageModeModal();
        });
      }
      if ($('btn-stage-mode-toggle')) {
        $('btn-stage-mode-toggle').addEventListener('click', () => {
          state.stageMode = !state.stageMode;
          try { localStorage.setItem('ciframaster_stage_mode', state.stageMode ? '1' : '0'); } catch (err) {}
          if (typeof resetStageRecentSongs === 'function') resetStageRecentSongs();
          if (!state.stageMode) {
            stopStageNextCountdown();
            setReaderZenMode(false);
          }
          syncStageWakeLock();
          syncStageModeUI();
          if (typeof renderHome === 'function') renderHome({ skipEntryAnim: true });
          if (!$('reader-view').classList.contains('view-hidden')) {
            renderReader();
            if (!state.stageMode) {
              if (state.isScrolling) {
                $('reader-controls').classList.add('collapsed');
                $('floating-controls-dock').classList.add('visible');
                syncFloatingScrollControls();
              } else {
                expandControlsBar();
              }
            }
          }
        });
      }
      if ($('btn-stage-speed-down')) {
        $('btn-stage-speed-down').addEventListener('click', (e) => {
          e.stopPropagation();
          if (typeof nudgeScrollSpeed === 'function') nudgeScrollSpeed(-1);
          else setScrollSpeed((Number(state.scrollSpeed) || 30) - 1);
          if (typeof syncStageHudBar === 'function') syncStageHudBar();
        });
      }
      if ($('btn-stage-speed-up')) {
        $('btn-stage-speed-up').addEventListener('click', (e) => {
          e.stopPropagation();
          if (typeof nudgeScrollSpeed === 'function') nudgeScrollSpeed(1);
          else setScrollSpeed((Number(state.scrollSpeed) || 30) + 1);
          if (typeof syncStageHudBar === 'function') syncStageHudBar();
        });
      }
      document.querySelectorAll('[data-stage-scroll-mode]').forEach(btn => {
        btn.addEventListener('click', () => {
          const val = btn.dataset.stageScrollMode;
          const sp = state.stagePrefs || loadStagePrefs();
          sp.scrollMode = (val === 'inteligente' || val === 'pedal') ? val : 'padrao';
          state.stagePrefs = sp;
          saveStagePrefs();
          syncStageModeUI();
        });
      });
      if ($('btn-stage-auto-start-scroll')) {
        $('btn-stage-auto-start-scroll').addEventListener('click', () => {
          const sp = state.stagePrefs || loadStagePrefs();
          sp.autoStartScroll = sp.autoStartScroll === false ? true : false;
          state.stagePrefs = sp;
          saveStagePrefs();
          syncStageModeUI();
        });
      }
      if ($('btn-stage-start-delay-down')) {
        $('btn-stage-start-delay-down').addEventListener('click', (e) => {
          e.stopPropagation();
          const sp = state.stagePrefs || loadStagePrefs();
          sp.startDelaySec = Math.max(0, (Number(sp.startDelaySec) || 0) - 1);
          state.stagePrefs = sp;
          saveStagePrefs();
          syncStageModeUI();
        });
      }
      if ($('btn-stage-start-delay-up')) {
        $('btn-stage-start-delay-up').addEventListener('click', (e) => {
          e.stopPropagation();
          const sp = state.stagePrefs || loadStagePrefs();
          sp.startDelaySec = Math.min(30, (Number(sp.startDelaySec) || 0) + 1);
          state.stagePrefs = sp;
          saveStagePrefs();
          syncStageModeUI();
        });
      }
      if ($('btn-stage-start-delay-all')) {
        $('btn-stage-start-delay-all').addEventListener('click', () => {
          const sp = state.stagePrefs || loadStagePrefs();
          sp.startDelayAllTracks = sp.startDelayAllTracks === false ? true : false;
          state.stagePrefs = sp;
          saveStagePrefs();
          syncStageModeUI();
        });
      }
      if ($('btn-stage-next-delay-down')) {
        $('btn-stage-next-delay-down').addEventListener('click', (e) => {
          e.stopPropagation();
          const sp = state.stagePrefs || loadStagePrefs();
          sp.nextSongDelaySec = Math.max(0, (Number(sp.nextSongDelaySec) || 0) - 1);
          state.stagePrefs = sp;
          saveStagePrefs();
          syncStageModeUI();
        });
      }
      if ($('btn-stage-next-delay-up')) {
        $('btn-stage-next-delay-up').addEventListener('click', (e) => {
          e.stopPropagation();
          const sp = state.stagePrefs || loadStagePrefs();
          sp.nextSongDelaySec = Math.min(30, (Number(sp.nextSongDelaySec) || 0) + 1);
          state.stagePrefs = sp;
          saveStagePrefs();
          syncStageModeUI();
        });
      }
      if ($('btn-stage-prep-alert')) {
        $('btn-stage-prep-alert').addEventListener('click', () => {
          const sp = state.stagePrefs || loadStagePrefs();
          sp.showNextPrepAlert = sp.showNextPrepAlert === false ? true : false;
          state.stagePrefs = sp;
          saveStagePrefs();
          syncStageModeUI();
        });
      }
      if ($('btn-stage-keep-awake')) {
        $('btn-stage-keep-awake').addEventListener('click', () => {
          const sp = state.stagePrefs || loadStagePrefs();
          sp.keepAwake = !sp.keepAwake;
          state.stagePrefs = sp;
          saveStagePrefs();
          syncStageWakeLock();
          syncStageModeUI();
        });
      }
      if ($('btn-stage-show-recent')) {
        $('btn-stage-show-recent').addEventListener('click', () => {
          const sp = state.stagePrefs || loadStagePrefs();
          sp.hideRecent = !sp.hideRecent;
          state.stagePrefs = sp;
          saveStagePrefs();
          syncStageModeUI();
          if (typeof renderHome === 'function') renderHome({ skipEntryAnim: true });
        });
      }
      if ($('btn-stage-hud-speed-down')) {
        $('btn-stage-hud-speed-down').addEventListener('click', (e) => {
          e.stopPropagation();
          if (typeof nudgeScrollSpeed === 'function') nudgeScrollSpeed(-1);
          else setScrollSpeed((Number(state.scrollSpeed) || 30) - 1);
          if (typeof syncStageHudBar === 'function') syncStageHudBar();
        });
      }
      if ($('btn-stage-hud-speed-up')) {
        $('btn-stage-hud-speed-up').addEventListener('click', (e) => {
          e.stopPropagation();
          if (typeof nudgeScrollSpeed === 'function') nudgeScrollSpeed(1);
          else setScrollSpeed((Number(state.scrollSpeed) || 30) + 1);
          if (typeof syncStageHudBar === 'function') syncStageHudBar();
        });
      }
      if ($('btn-stage-side-font-down')) {
        $('btn-stage-side-font-down').addEventListener('click', (e) => {
          e.stopPropagation();
          applyFontSize((state.fontSize || DEFAULT_FONT_SIZE) - 1, true);
          showReaderZoomBadge(formatPxLabel(getActiveReaderFontSize()));
        });
      }
      if ($('btn-stage-side-font-up')) {
        $('btn-stage-side-font-up').addEventListener('click', (e) => {
          e.stopPropagation();
          applyFontSize((state.fontSize || DEFAULT_FONT_SIZE) + 1, true);
          showReaderZoomBadge(formatPxLabel(getActiveReaderFontSize()));
        });
      }
      if ($('btn-stage-side-key-down')) {
        $('btn-stage-side-key-down').addEventListener('click', (e) => {
          e.stopPropagation();
          state.liveKey = transposeKeyName(state.liveKey, -1);
          state.liveModified = true;
          renderReader();
          showReaderZoomBadge(`Tom ${state.liveKey}`);
        });
      }
      if ($('btn-stage-side-key-up')) {
        $('btn-stage-side-key-up').addEventListener('click', (e) => {
          e.stopPropagation();
          state.liveKey = transposeKeyName(state.liveKey, 1);
          state.liveModified = true;
          renderReader();
          showReaderZoomBadge(`Tom ${state.liveKey}`);
        });
      }
      if ($('btn-stage-capo-down')) {
        $('btn-stage-capo-down').addEventListener('click', (e) => {
          e.stopPropagation();
          if (state.liveCapo > 0) {
            state.liveCapo--;
            state.liveModified = true;
            renderReader();
            showReaderZoomBadge(state.liveCapo > 0 ? `Capo ${state.liveCapo}ª` : 'Sem capo');
          }
        });
      }
      if ($('btn-stage-capo-up')) {
        $('btn-stage-capo-up').addEventListener('click', (e) => {
          e.stopPropagation();
          if (state.liveCapo < 12) {
            state.liveCapo++;
            state.liveModified = true;
            renderReader();
            showReaderZoomBadge(`Capo ${state.liveCapo}ª`);
          }
        });
      }
      if ($('btn-stage-capo-reset')) {
        $('btn-stage-capo-reset').addEventListener('click', (e) => {
          e.stopPropagation();
          const song = state.songs.find(s => s.id === state.currentSongId);
          const baseCapo = song ? Number(song.capo || 0) : 0;
          state.liveCapo = baseCapo;
          renderReader();
          showReaderZoomBadge(baseCapo > 0 ? `Capo ${baseCapo}ª` : 'Sem capo');
        });
      }
      if ($('btn-stage-key-reset')) {
        $('btn-stage-key-reset').addEventListener('click', (e) => {
          e.stopPropagation();
          const song = state.songs.find(s => s.id === state.currentSongId);
          if (!song) return;
          const baseKey = song.key || detectKeyFromContent(song.content);
          state.liveKey = baseKey;
          renderReader();
          showReaderZoomBadge(`Tom ${baseKey}`);
        });
      }
      if ($('btn-stage-side-metro')) {
        $('btn-stage-side-metro').addEventListener('click', (e) => {
          e.stopPropagation();
          const card = $('stage-metro-card');
          if (!card) return;
          const isOpen = card.classList.toggle('is-open');
          $('btn-stage-side-metro').setAttribute('aria-expanded', isOpen ? 'true' : 'false');
        });
      }
      if ($('btn-stage-side-metro-cfg')) {
        $('btn-stage-side-metro-cfg').addEventListener('click', (e) => {
          e.stopPropagation();
          const card = $('stage-metro-card');
          if (card) card.classList.remove('is-open');
          const core = $('btn-stage-side-metro');
          if (core) core.setAttribute('aria-expanded', 'false');
          if (typeof openMetronomeView === 'function') openMetronomeView();
        });
      }
      if ($('btn-stage-side-metro-autobpm')) {
        $('btn-stage-side-metro-autobpm').addEventListener('click', (e) => {
          e.stopPropagation();
          if (typeof metronomeState === 'undefined') return;
          metronomeState.autoSyncSongBpm = (metronomeState.autoSyncSongBpm === false);
          if (typeof saveMetronomePrefs === 'function') saveMetronomePrefs(true);
          if (metronomeState.autoSyncSongBpm) {
            const curSong = state.songs.find(s => s.id === state.currentSongId);
            const sb = (curSong && typeof getSongBpm === 'function') ? getSongBpm(curSong) : 0;
            if (sb >= 30 && sb <= 240) {
              metronomeState.bpm = sb;
              if (typeof syncMetronomeUI === 'function') syncMetronomeUI();
              showReaderZoomBadge(`Auto BPM: ${sb}`);
            } else {
              if (typeof syncMetronomeReaderBars === 'function') syncMetronomeReaderBars();
              showReaderZoomBadge('Auto BPM ligado');
            }
          } else {
            if (typeof syncMetronomeReaderBars === 'function') syncMetronomeReaderBars();
            showReaderZoomBadge('Auto BPM desligado');
          }
        });
      }
      if ($('btn-stage-side-metro-sound')) {
        $('btn-stage-side-metro-sound').addEventListener('click', (e) => {
          e.stopPropagation();
          if (typeof metronomeState === 'undefined') return;
          metronomeState.silentVisual = !metronomeState.silentVisual;
          if (typeof saveMetronomePrefs === 'function') saveMetronomePrefs();
          if (typeof syncMetronomeUI === 'function') syncMetronomeUI();
          showReaderZoomBadge(metronomeState.silentVisual ? 'Som desligado' : 'Som ligado');
        });
      }
      if ($('btn-stage-side-metro-visual')) {
        $('btn-stage-side-metro-visual').addEventListener('click', (e) => {
          e.stopPropagation();
          if (typeof metronomeState === 'undefined') return;
          metronomeState.visualFlash = (metronomeState.visualFlash === false);
          if (typeof saveMetronomePrefs === 'function') saveMetronomePrefs();
          if (typeof syncMetronomeReaderBars === 'function') syncMetronomeReaderBars();
          showReaderZoomBadge(metronomeState.visualFlash ? 'Visual ligado' : 'Visual desligado');
        });
      }
      if ($('btn-stage-side-metro-toggle')) {
        $('btn-stage-side-metro-toggle').addEventListener('click', (e) => {
          e.stopPropagation();
          if (typeof toggleMetronomeRunning === 'function') toggleMetronomeRunning();
          if (typeof metronomeState !== 'undefined' && metronomeState.running) {
            const card = $('stage-metro-card');
            if (card) card.classList.remove('is-open');
            const core = $('btn-stage-side-metro');
            if (core) core.setAttribute('aria-expanded', 'false');
          }
        });
      }
      if ($('btn-stage-side-metro-up')) {
        $('btn-stage-side-metro-up').addEventListener('click', (e) => {
          e.stopPropagation();
          if (typeof setMetronomeBpm === 'function' && typeof metronomeState !== 'undefined') {
            setMetronomeBpm((Number(metronomeState.bpm) || 100) + 2);
          }
        });
      }
      if ($('btn-stage-side-metro-down')) {
        $('btn-stage-side-metro-down').addEventListener('click', (e) => {
          e.stopPropagation();
          if (typeof setMetronomeBpm === 'function' && typeof metronomeState !== 'undefined') {
            setMetronomeBpm((Number(metronomeState.bpm) || 100) - 2);
          }
        });
      }
      if ($('btn-stage-top-settings')) {
        $('btn-stage-top-settings').addEventListener('click', (e) => {
          e.stopPropagation();
          openStageModeModal();
        });
      }
      if ($('btn-stage-hud-prev')) {
        $('btn-stage-hud-prev').addEventListener('click', (e) => {
          e.stopPropagation();
          triggerPlaylistPrev();
        });
      }
      if ($('btn-stage-hud-next')) {
        $('btn-stage-hud-next').addEventListener('click', (e) => {
          e.stopPropagation();
          triggerPlaylistNext();
        });
      }
      if ($('btn-stage-hud-playpause')) {
        $('btn-stage-hud-playpause').addEventListener('click', (e) => {
          e.stopPropagation();
          const sp = state.stagePrefs || (typeof loadStagePrefs === 'function' ? loadStagePrefs() : { scrollMode: 'padrao' });
          if (sp.scrollMode === 'inteligente') {
            if (typeof toggleMicAutoScroll === 'function') toggleMicAutoScroll(true);
          } else if (state.isScrolling || state.micScrollEnabled) {
            if (state.micScrollEnabled) stopMicAutoScroll(true);
            stopAutoScroll();
          } else {
            startAutoScroll(true, false, false, 0);
          }
          if (typeof syncStageHudBar === 'function') syncStageHudBar();
        });
      }
      if ($('btn-cancel-stage-countdown')) {
        $('btn-cancel-stage-countdown').addEventListener('click', (e) => {
          e.stopPropagation();
          stopStageNextCountdown();
          if (!state.micScrollEnabled && state.isScrolling && !state.rafId) {
            stopAutoScroll();
          }
          showToast('Troca automática cancelada.');
        });
      }
      $('scroll-speed').addEventListener('input', (e) => setScrollSpeed(e.target.value));
      {
        const trackEl = $('scroll-speed-track');
        if (trackEl) {
          let draggingSpeed = false;
          let lastHapticDecade = -1;
          const applyPointerSpeed = (clientX) => {
            const rect = trackEl.getBoundingClientRect();
            const pad = 11;
            const usable = Math.max(1, rect.width - pad * 2);
            const frac = Math.max(0, Math.min(1, (clientX - (rect.left + pad)) / usable));
            const nextVal = Math.round(2 + frac * 98);
            setScrollSpeed(nextVal);
            const decade = Math.floor(nextVal / 10);
            if (decade !== lastHapticDecade) {
              lastHapticDecade = decade;
              if (typeof cmHaptic === 'function') cmHaptic(4);
            }
          };
          trackEl.addEventListener('pointerdown', (e) => {
            e.preventDefault();
            e.stopPropagation();
            draggingSpeed = true;
            trackEl.classList.add('is-dragging');
            if (trackEl.setPointerCapture) { try { trackEl.setPointerCapture(e.pointerId); } catch (_) {} }
            applyPointerSpeed(e.clientX);
          });
          trackEl.addEventListener('pointermove', (e) => {
            if (!draggingSpeed) return;
            e.preventDefault();
            applyPointerSpeed(e.clientX);
          });
          const endDrag = () => {
            if (!draggingSpeed) return;
            draggingSpeed = false;
            trackEl.classList.remove('is-dragging');
            lastHapticDecade = -1;
          };
          trackEl.addEventListener('pointerup', endDrag);
          trackEl.addEventListener('pointercancel', endDrag);
          trackEl.addEventListener('keydown', (e) => {
            if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
              e.preventDefault();
              if (typeof nudgeScrollSpeed === 'function') nudgeScrollSpeed(1);
              else setScrollSpeed((Number(state.scrollSpeed) || 30) + 1);
            } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
              e.preventDefault();
              if (typeof nudgeScrollSpeed === 'function') nudgeScrollSpeed(-1);
              else setScrollSpeed((Number(state.scrollSpeed) || 30) - 1);
            }
          });
        }
        const applySpeedStep = (delta) => {
          if (typeof nudgeScrollSpeed === 'function') nudgeScrollSpeed(delta);
          else setScrollSpeed((Number(state.scrollSpeed) || 30) + delta);
          if (typeof cmHaptic === 'function') cmHaptic(4);
        };
        const bindRepeatSpeedBtn = (btn, delta) => {
          if (!btn) return;
          let holdDelay = null;
          let holdInterval = null;
          let didRepeat = false;
          const stopHold = () => {
            clearTimeout(holdDelay);
            clearInterval(holdInterval);
            holdDelay = null;
            holdInterval = null;
          };
          btn.addEventListener('pointerdown', (e) => {
            if (btn.disabled) return;
            e.stopPropagation();
            didRepeat = false;
            stopHold();
            holdDelay = setTimeout(() => {
              didRepeat = true;
              holdInterval = setInterval(() => {
                if (btn.disabled) { stopHold(); return; }
                applySpeedStep(delta);
              }, 115);
            }, 340);
          });
          btn.addEventListener('pointerup', stopHold);
          btn.addEventListener('pointercancel', stopHold);
          btn.addEventListener('pointerleave', stopHold);
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (didRepeat) { didRepeat = false; return; }
            applySpeedStep(delta);
          });
        };
        bindRepeatSpeedBtn($('btn-scroll-speed-down'), -1);
        bindRepeatSpeedBtn($('btn-scroll-speed-up'), 1);
        bindRepeatSpeedBtn($('btn-mini-speed-down'), -1);
        bindRepeatSpeedBtn($('btn-mini-speed-up'), 1);
        if ($('mini-speed-val')) {
          let miniValHoldTimer = null;
          let miniValDidLong = false;
          const clearMiniValHold = () => {
            clearTimeout(miniValHoldTimer);
            miniValHoldTimer = null;
          };
          $('mini-speed-val').addEventListener('pointerdown', (e) => {
            e.stopPropagation();
            miniValDidLong = false;
            clearMiniValHold();
            if (typeof isScrollSuggestionEnabled !== 'function' || !isScrollSuggestionEnabled()) return;
            miniValHoldTimer = setTimeout(() => {
              miniValDidLong = true;
              if (typeof cmHaptic === 'function') cmHaptic(10);
              if (typeof resetActiveScrollSectionPace === 'function') resetActiveScrollSectionPace();
            }, 680);
          });
          $('mini-speed-val').addEventListener('pointerup', clearMiniValHold);
          $('mini-speed-val').addEventListener('pointercancel', clearMiniValHold);
          $('mini-speed-val').addEventListener('pointerleave', clearMiniValHold);
          $('mini-speed-val').addEventListener('click', (e) => {
            e.stopPropagation();
            if (miniValDidLong) { miniValDidLong = false; return; }
            if (typeof isScrollSuggestionEnabled === 'function' && isScrollSuggestionEnabled() && state._activeScrollTimeline && typeof getActiveScrollSection === 'function') {
              const area = $('reader-scroll-area');
              const y = Number.isFinite(state._activeScrollVirtualY) ? state._activeScrollVirtualY : (area ? area.scrollTop : 0);
              const sec = getActiveScrollSection(state._activeScrollTimeline, y);
              if (sec) showReaderZoomBadge(`${sec.label} · ${Math.round(Number(state.scrollSpeed) || 30)}%`);
            }
          });
        }
        if ($('scroll-suggest-toggle')) {
          $('scroll-suggest-toggle').addEventListener('change', (e) => {
            e.stopPropagation();
            if (typeof cmHaptic === 'function') cmHaptic(6);
            if (typeof setUseScrollSuggestion === 'function') {
              setUseScrollSuggestion(!!e.target.checked);
            }
          });
        }
        if ($('btn-scroll-suggest-info')) {
          $('btn-scroll-suggest-info').addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (typeof openScrollSuggestInfoModal === 'function') openScrollSuggestInfoModal();
          });
        }
        if ($('btn-close-scroll-suggest-info')) {
          $('btn-close-scroll-suggest-info').addEventListener('click', (e) => {
            e.stopPropagation();
            if (typeof closeScrollSuggestInfoModal === 'function') closeScrollSuggestInfoModal();
          });
        }
        if ($('btn-ok-scroll-suggest-info')) {
          $('btn-ok-scroll-suggest-info').addEventListener('click', (e) => {
            e.stopPropagation();
            if (typeof closeScrollSuggestInfoModal === 'function') closeScrollSuggestInfoModal();
          });
        }
        if ($('scroll-suggest-info-modal')) {
          $('scroll-suggest-info-modal').addEventListener('click', (e) => {
            if (e.target === $('scroll-suggest-info-modal') && typeof closeScrollSuggestInfoModal === 'function') {
              closeScrollSuggestInfoModal();
            }
          });
        }
        if ($('btn-scroll-auto-info')) {
          $('btn-scroll-auto-info').addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (typeof openScrollAutoInfoModal === 'function') openScrollAutoInfoModal();
          });
        }
        if ($('btn-close-scroll-auto-info')) {
          $('btn-close-scroll-auto-info').addEventListener('click', (e) => {
            e.stopPropagation();
            if (typeof closeScrollAutoInfoModal === 'function') closeScrollAutoInfoModal();
          });
        }
        if ($('btn-ok-scroll-auto-info')) {
          $('btn-ok-scroll-auto-info').addEventListener('click', (e) => {
            e.stopPropagation();
            if (typeof closeScrollAutoInfoModal === 'function') closeScrollAutoInfoModal();
          });
        }
        if ($('scroll-auto-info-modal')) {
          $('scroll-auto-info-modal').addEventListener('click', (e) => {
            if (e.target === $('scroll-auto-info-modal') && typeof closeScrollAutoInfoModal === 'function') {
              closeScrollAutoInfoModal();
            }
          });
        }
      }
      setScrollSpeed(state.scrollSpeed, true);
      if ($('btn-mini-key-down')) {
        $('btn-mini-key-down').addEventListener('click', (e) => {
          e.stopPropagation();
          state.liveKey = transposeKeyName(state.liveKey, -1);
          state.liveModified = true;
          renderReader();
          showReaderZoomBadge(`Tom ${state.liveKey}`);
        });
      }
      if ($('btn-mini-key-up')) {
        $('btn-mini-key-up').addEventListener('click', (e) => {
          e.stopPropagation();
          state.liveKey = transposeKeyName(state.liveKey, 1);
          state.liveModified = true;
          renderReader();
          showReaderZoomBadge(`Tom ${state.liveKey}`);
        });
      }
      if ($('btn-mini-capo-down')) {
        $('btn-mini-capo-down').addEventListener('click', (e) => {
          e.stopPropagation();
          if (state.liveCapo > 0) {
            state.liveCapo--;
            state.liveModified = true;
            renderReader();
            showReaderZoomBadge(state.liveCapo > 0 ? `Capo ${state.liveCapo}ª` : 'Sem capo');
          }
        });
      }
      if ($('btn-mini-capo-up')) {
        $('btn-mini-capo-up').addEventListener('click', (e) => {
          e.stopPropagation();
          if (state.liveCapo < 12) {
            state.liveCapo++;
            state.liveModified = true;
            renderReader();
            showReaderZoomBadge(`Capo ${state.liveCapo}ª`);
          }
        });
      }
      if ($('btn-mini-zoom-down')) {
        $('btn-mini-zoom-down').addEventListener('click', (e) => {
          e.stopPropagation();
          applyFontSize((state.fontSize || DEFAULT_FONT_SIZE) - 1, true);
          showReaderZoomBadge(formatPxLabel(getActiveReaderFontSize()));
        });
      }
      if ($('btn-mini-zoom-up')) {
        $('btn-mini-zoom-up').addEventListener('click', (e) => {
          e.stopPropagation();
          applyFontSize((state.fontSize || DEFAULT_FONT_SIZE) + 1, true);
          showReaderZoomBadge(formatPxLabel(getActiveReaderFontSize()));
        });
      }
      if ($('btn-reader-scroll-top')) {
        $('btn-reader-scroll-top').addEventListener('click', (e) => {
          e.stopPropagation();
          stopStageNextCountdown();
          const areaEl = $('reader-scroll-area');
          if (areaEl) areaEl.scrollTo({ top: 0, behavior: 'smooth' });
          if (typeof cmHaptic === 'function') cmHaptic(8);
        });
      }
      if ($('stage-next-banner')) {
        const triggerNextBanner = (e) => {
          e.stopPropagation();
          triggerPlaylistNext();
        };
        $('stage-next-banner').addEventListener('click', triggerNextBanner);
        $('stage-next-banner').addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            triggerNextBanner(e);
          }
        });
      }

      if ($('btn-minimize-scroll')) {
        $('btn-minimize-scroll').addEventListener('click', () => {
          state.restoreExpandedScrollOnWake = false;
          state.restoreCardOnWake = null;
          state.restoreCompactOnWake = false;
          const scrollActive = !!(state.isScrolling || state.micScrollEnabled);
          state.compactControlsActive = scrollActive;
          closeCtrlPops();
          if (scrollActive) {
            if (typeof showCompactControlsBar === 'function') {
              showCompactControlsBar();
            } else {
              syncCountdownBadgePosition();
              $('reader-controls').classList.add('collapsed');
              $('floating-controls-dock').classList.add('visible');
              syncFloatingScrollControls();
              syncMiniExpandScrollButton();
              if (typeof syncReaderScrollTopButton === 'function') syncReaderScrollTopButton();
              if (typeof syncMetronomeReaderBars === 'function') syncMetronomeReaderBars();
            }
          } else {
            expandControlsBar();
          }
        });
      }
      $('btn-collapse-controls').addEventListener('click', () => {
        state.scrollPausedInDock = false;
        state.restoreExpandedScrollOnWake = false;
        state.restoreCardOnWake = null;
        state.restoreCompactOnWake = false;
        state.compactControlsActive = false;
        stopStageNextCountdown();
        if (state.micScrollEnabled) stopMicAutoScroll(true);
        if (state.isScrolling) stopAutoScroll();
        closeCtrlPops();
        syncCountdownBadgePosition();
        syncFloatingScrollControls();
        expandControlsBar();
      });
      if ($('btn-scroll-pl-prev')) {
        $('btn-scroll-pl-prev').addEventListener('click', (e) => {
          e.stopPropagation();
          triggerPlaylistPrev();
          syncScrollPopPlaylistNav();
        });
      }
      if ($('btn-scroll-pl-next')) {
        $('btn-scroll-pl-next').addEventListener('click', (e) => {
          e.stopPropagation();
          triggerPlaylistNext();
          syncScrollPopPlaylistNav();
        });
      }
      if ($('btn-mini-stop-scroll')) {
        $('btn-mini-stop-scroll').addEventListener('click', (e) => {
          e.stopPropagation();
          if (typeof cmHaptic === 'function') cmHaptic(8);
          stopStageNextCountdown();
          if (state.micScrollEnabled) {
            state.scrollPausedInDock = true;
            state.compactControlsActive = true;
            stopMicAutoScroll(false, true);
            syncFloatingScrollControls();
            return;
          }
          if (state.isScrolling) {
            if (typeof pauseAutoScrollInCompact === 'function') pauseAutoScrollInCompact();
            return;
          }
          const isAutoMode = $('btn-mode-auto') && $('btn-mode-auto').classList.contains('active');
          if (isAutoMode) {
            state.scrollPausedInDock = false;
            toggleMicAutoScroll(true);
            return;
          }
          if (typeof resumeAutoScrollFromCompact === 'function') {
            resumeAutoScrollFromCompact();
          }
        });
      }
      // Navegação horizontal entre filtros da tela inicial gerenciada por Swiper em home-pager.js
      if ($('pl-cfg-limit-seg')) {
        const syncPlLimitSeg = () => {
          const cur = Math.max(1, Math.min(10, Number(state.homePrefs && state.homePrefs.playlistsLimit) || 3));
          document.querySelectorAll('#pl-cfg-limit-seg [data-pl-limit]').forEach((b) => {
            const act = Number(b.dataset.plLimit) === cur;
            b.classList.toggle('active', act);
            b.setAttribute('aria-pressed', act ? 'true' : 'false');
          });
        };
        syncPlLimitSeg();
        document.querySelectorAll('#pl-cfg-limit-seg [data-pl-limit]').forEach((b) => {
          b.addEventListener('click', () => {
            const val = Number(b.dataset.plLimit) || 3;
            if (!state.homePrefs) state.homePrefs = {};
            state.homePrefs.playlistsLimit = val;
            if (typeof saveHomePrefs === 'function') saveHomePrefs(state.homePrefs);
            syncPlLimitSeg();
            if (typeof renderHome === 'function') renderHome({ force: true, skipEntryAnim: true });
          });
        });
      }
      if ($('legal-doc-modal')) {
        const LEGAL_DOCS = {
          termos: {
            title: 'Termos de Uso',
            html: `<div class="legal-doc-content">
              <h3>1. Finalidade do CifraMaster</h3>
              <p>O CifraMaster é uma ferramenta pessoal para organização, leitura, transposição, afinação e metrônomo voltada a músicos. Todo conteúdo de cifras inserido, importado ou colado pelo usuário permanece sob sua responsabilidade e uso pessoal.</p>
              <h3>2. Conteúdo de terceiros</h3>
              <p>O aplicativo não hospeda nem realiza raspagem automática de cifras protegidas. Links externos e buscas na web são acessados diretamente pelo usuário. Metadados públicos de música (títulos, artistas, capas e BPM) são fornecidos pela API pública da Deezer.</p>
              <h3>3. Backup e disponibilidade</h3>
              <p>O app armazena seus dados localmente no dispositivo e oferece sincronização opcional via Google Drive pessoal. Recomenda-se manter backups periódicos do seu repertório.</p>
            </div>`
          },
          privacidade: {
            title: 'Política de Privacidade',
            html: `<div class="legal-doc-content">
              <h3>1. Dados coletados</h3>
              <p>O CifraMaster funciona localmente no seu aparelho (IndexedDB e localStorage). Não coletamos, vendemos nem compartilhamos seus dados pessoais com terceiros.</p>
              <h3>2. Conta Google e Google Drive</h3>
              <p>Se você optar por conectar sua Conta Google, o app utiliza apenas o escopo restrito <code>drive.file</code> (além do seu nome, e-mail e foto para exibir no perfil) exclusivamente para salvar e restaurar o arquivo de backup criado pelo próprio CifraMaster no seu Google Drive.</p>
              <h3>3. Microfone e Armazenamento</h3>
              <p>O acesso ao microfone é usado somente em tempo real no aparelho para o Afinador e a Rolagem Inteligente — nenhum áudio é gravado ou transmitido. O acesso a pastas de armazenamento é usado apenas quando você importa ou exporta arquivos de backup.</p>
              <h3>4. Metadados musicais</h3>
              <p>Consultas de busca musical, sugestões, capas e BPM utilizam a API pública da Deezer diretamente a partir do dispositivo.</p>
            </div>`
          }
        };
        const openLegalDoc = (key) => {
          if (typeof closeSideDrawer === 'function') closeSideDrawer(true);
          const doc = LEGAL_DOCS[key] || LEGAL_DOCS.termos;
          if ($('legal-doc-title')) $('legal-doc-title').textContent = doc.title;
          if ($('legal-doc-body')) $('legal-doc-body').innerHTML = doc.html;
          const modal = $('legal-doc-modal');
          if (modal) {
            modal.style.zIndex = '100120';
            modal.classList.remove('view-hidden');
          }
        };
        document.querySelectorAll('[data-open-legal]').forEach((el) => {
          el.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            openLegalDoc(el.dataset.openLegal);
          });
        });
        if ($('btn-close-legal-doc')) {
          $('btn-close-legal-doc').addEventListener('click', () => $('legal-doc-modal').classList.add('view-hidden'));
        }
      }
      if ($('onboarding-login-modal')) {
        const ONBOARDING_KEY = 'ciframaster_onboarding_done';
        const setOnbStep = (stepName) => {
          document.querySelectorAll('#onboarding-login-modal .onboarding-step').forEach((el) => {
            el.classList.toggle('active', el.dataset.onbStep === stepName);
          });
        };
        let done = false;
        try { done = localStorage.getItem(ONBOARDING_KEY) === '1'; } catch (e) {}
        const hasGoogle = !!(typeof gdriveState !== 'undefined' && gdriveState && gdriveState.accessToken);
        if (!done && !hasGoogle) {
          setOnbStep('login');
          $('onboarding-login-modal').classList.remove('view-hidden');
        }
        if ($('btn-onboarding-google')) {
          $('btn-onboarding-google').addEventListener('click', async () => {
            if (typeof connectGoogleDrive === 'function') {
              try { await connectGoogleDrive(); } catch (e) {}
            }
            setOnbStep('terms');
          });
        }
        if ($('btn-onboarding-skip')) {
          $('btn-onboarding-skip').addEventListener('click', () => setOnbStep('terms'));
        }
        if ($('chk-onb-accept-terms') && $('btn-onb-accept-terms')) {
          $('chk-onb-accept-terms').addEventListener('change', () => {
            $('btn-onb-accept-terms').disabled = !$('chk-onb-accept-terms').checked;
          });
          $('btn-onb-accept-terms').addEventListener('click', () => {
            if ($('chk-onb-accept-terms').checked) setOnbStep('setup');
          });
        }
        if ($('btn-onb-perm-mic')) {
          $('btn-onb-perm-mic').addEventListener('click', async () => {
            const btn = $('btn-onb-perm-mic');
            try {
              if (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.NativeGoogleAuth && window.Capacitor.Plugins.NativeGoogleAuth.requestMicPermission) {
                const res = await window.Capacitor.Plugins.NativeGoogleAuth.requestMicPermission();
                if (res && res.granted) {
                  btn.textContent = 'Permitido';
                  btn.classList.add('is-granted');
                } else {
                  btn.textContent = 'Tentar novamente';
                }
                return;
              }
              if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
                const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
                stream.getTracks().forEach((t) => t.stop());
              }
              btn.textContent = 'Permitido';
              btn.classList.add('is-granted');
            } catch (e) {
              btn.textContent = 'Tentar novamente';
            }
          });
        }
        if ($('btn-onb-perm-storage')) {
          $('btn-onb-perm-storage').addEventListener('click', async () => {
            const btn = $('btn-onb-perm-storage');
            try {
              if (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.NativeGoogleAuth && window.Capacitor.Plugins.NativeGoogleAuth.requestStoragePermission) {
                const res = await window.Capacitor.Plugins.NativeGoogleAuth.requestStoragePermission();
                if (res && res.granted) {
                  btn.textContent = 'Permitido';
                  btn.classList.add('is-granted');
                } else {
                  btn.textContent = 'Tentar novamente';
                }
                return;
              }
              if (navigator.storage && navigator.storage.persist) {
                await navigator.storage.persist();
              }
              btn.textContent = 'Permitido';
              btn.classList.add('is-granted');
            } catch (e) {
              btn.textContent = 'Permitido';
              btn.classList.add('is-granted');
            }
          });
        }
        if ($('btn-onb-start-app')) {
          $('btn-onb-start-app').addEventListener('click', () => {
            setOnbStep('preparing');
            const fill = $('onboarding-progress-fill');
            const statusEl = $('onb-prep-status');
            if (statusEl) statusEl.textContent = 'Carregando preferências...';
            setTimeout(() => { if (statusEl) statusEl.textContent = 'Configurando leitor e áudio...'; }, 1700);
            setTimeout(() => { if (statusEl) statusEl.textContent = 'Tudo pronto'; }, 3600);
            if (fill) {
              fill.style.width = '0%';
              requestAnimationFrame(() => {
                requestAnimationFrame(() => { fill.style.width = '100%'; });
              });
            }
            setTimeout(() => {
              try { localStorage.setItem(ONBOARDING_KEY, '1'); } catch (e) {}
              $('onboarding-login-modal').classList.add('view-hidden');
            }, 5000);
          });
        }
      }
      // Fluxo direto de Montar Fila (sem tela intermediária com + FAB e sem pop-up circular)
      const queuePickerSheet = $('queue-add-picker-sheet');
      const openQueuePickerSheet = () => {
        if (queuePickerSheet) queuePickerSheet.classList.remove('view-hidden');
        document.body.classList.add('is-queue-picker-open');
        if (typeof queueDraftState !== 'undefined' && queueDraftState) {
          queueDraftState._viewingQueueFromPicker = false;
        }
        if (typeof renderQueueBuilderLists === 'function') {
          renderQueueBuilderLists();
        }
        if (queuePickerSheet && queuePickerSheet.classList.contains('is-pl-create-pager') && window.queueCreatePager) {
          requestAnimationFrame(() => {
            if (window.queueCreatePager && window.queueCreatePager.isActive()) {
              window.queueCreatePager.refreshTabMetrics();
            }
          });
        }
      };
      const showQueueReviewFromPicker = () => {
        if (queuePickerSheet) queuePickerSheet.classList.add('view-hidden');
        document.body.classList.remove('is-queue-picker-open');
        if (typeof queueDraftState !== 'undefined' && queueDraftState) {
          queueDraftState._viewingQueueFromPicker = true;
        }
      };
      window.openQueuePickerSheet = openQueuePickerSheet;
      if ($('btn-queue-add-more')) {
        $('btn-queue-add-more').addEventListener('click', (e) => {
          e.stopPropagation();
          openQueuePickerSheet();
        });
      }
      if (queuePickerSheet) {
        const switchQueuePickerTab = (targetSrc, slideDir) => {
          const tabs = Array.from(queuePickerSheet.querySelectorAll('#queue-source-tabs .queue-source-tab'));
          const targetBtn = tabs.find(b => b.dataset.queueSrc === targetSrc);
          if (!targetBtn) return false;
          targetBtn.click();
          if (queuePickerSheet.classList.contains('is-pl-create-pager') && window.queueCreatePager && window.queueCreatePager.isActive()) {
            return true;
          }
          requestAnimationFrame(() => {
            const activeAfter = queuePickerSheet.querySelector('#queue-source-tabs .queue-source-tab.active');
            if (activeAfter && typeof activeAfter.scrollIntoView === 'function') {
              activeAfter.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
            }
            const availList = $('queue-available-list');
            if (availList && slideDir) {
              const cls = slideDir > 0 ? 'is-slide-next' : 'is-slide-prev';
              availList.classList.remove('is-slide-next', 'is-slide-prev');
              void availList.offsetWidth;
              availList.classList.add(cls);
              clearTimeout(availList._qSlideT);
              availList._qSlideT = setTimeout(() => availList.classList.remove(cls), 260);
            }
          });
          return true;
        };
        if ($('btn-queue-close-picker')) {
          $('btn-queue-close-picker').addEventListener('click', () => {
            const subBack = $('btn-queue-other-back');
            if (subBack && !subBack.closest('.view-hidden')) {
              subBack.click();
              return;
            }
            const activeTab = queuePickerSheet.querySelector('#queue-source-tabs .queue-source-tab.active');
            if (activeTab && activeTab.dataset.queueSrc && activeTab.dataset.queueSrc !== 'all') {
              if (switchQueuePickerTab('all', -1)) return;
            }
            if (typeof closeQueueBuilderModal === 'function') closeQueueBuilderModal();
          });
        }
        // Gestos laterais (swipe esquerda/direita) para navegar nas abas de Montar fila
        const pickerBody = queuePickerSheet.querySelector('.queue-picker-body');
        if (pickerBody) {
          let qSwipeStartX = 0, qSwipeStartY = 0, qSwipeTracking = false;
          pickerBody.addEventListener('touchstart', (e) => {
            if (queuePickerSheet.classList.contains('is-pl-create-pager')) { qSwipeTracking = false; return; }
            if (!e.touches || e.touches.length !== 1) { qSwipeTracking = false; return; }
            if (e.target && e.target.closest && e.target.closest('#queue-source-tabs, input, textarea')) {
              qSwipeTracking = false;
              return;
            }
            qSwipeStartX = e.touches[0].clientX;
            qSwipeStartY = e.touches[0].clientY;
            qSwipeTracking = true;
          }, { passive: true });
          pickerBody.addEventListener('touchend', (e) => {
            if (!qSwipeTracking || !e.changedTouches || !e.changedTouches.length) return;
            qSwipeTracking = false;
            const dx = e.changedTouches[0].clientX - qSwipeStartX;
            const dy = e.changedTouches[0].clientY - qSwipeStartY;
            if (Math.abs(dx) < 54 || Math.abs(dx) < Math.abs(dy) * 1.35) return;
            const tabs = Array.from(queuePickerSheet.querySelectorAll('#queue-source-tabs .queue-source-tab'));
            if (tabs.length < 2) return;
            const curIdx = tabs.findIndex(t => t.classList.contains('active'));
            if (curIdx < 0) return;
            const dir = dx < 0 ? 1 : -1;
            const nextIdx = curIdx + dir;
            if (nextIdx >= 0 && nextIdx < tabs.length) {
              switchQueuePickerTab(tabs[nextIdx].dataset.queueSrc, dir);
            }
          }, { passive: true });
        }
        if ($('btn-queue-picker-view')) {
          $('btn-queue-picker-view').addEventListener('click', (e) => {
            e.stopPropagation();
            showQueueReviewFromPicker();
          });
        }
        if ($('btn-queue-picker-play')) {
          $('btn-queue-picker-play').addEventListener('click', (e) => {
            e.stopPropagation();
            if (typeof queueDraftState !== 'undefined' && queueDraftState && queueDraftState.createPlaylistMode) {
              showQueueReviewFromPicker();
              if (typeof createSetlistFromDraftQueue === 'function') createSetlistFromDraftQueue();
              return;
            }
            if (typeof queueDraftState !== 'undefined' && queueDraftState && queueDraftState.customTabTargetId) {
              if (typeof closeQueueBuilderModal === 'function') closeQueueBuilderModal(true);
              if (typeof renderHome === 'function') renderHome({ skipEntryAnim: true });
              return;
            }
            if (typeof openQueuePlayModeModal === 'function') openQueuePlayModeModal();
          });
        }
      }
      // Ao voltar da revisão da fila ("Ver"), retorna direto para "Montar fila"
      if ($('btn-close-queue-modal')) {
        $('btn-close-queue-modal').addEventListener('click', (e) => {
          if (
            typeof queueDraftState !== 'undefined' &&
            queueDraftState &&
            queueDraftState._viewingQueueFromPicker &&
            queuePickerSheet &&
            queuePickerSheet.classList.contains('view-hidden')
          ) {
            e.stopImmediatePropagation();
            e.preventDefault();
            openQueuePickerSheet();
          }
        }, true);
      }
      // Menu de Novo/Editar Setlist em 2 níveis: botão + abre picker sobreposto
      const btnPlOpenPicker = $('btn-pl-open-picker');
      const plPickerSheet = $('pl-add-picker-sheet');
      const closePlPickerSheet = () => {
        if (plPickerSheet) plPickerSheet.classList.add('view-hidden');
      };
      if (btnPlOpenPicker && plPickerSheet) {
        btnPlOpenPicker.addEventListener('click', (e) => {
          e.stopPropagation();
          plPickerSheet.classList.remove('view-hidden');
        });
        if ($('btn-pl-close-picker')) {
          $('btn-pl-close-picker').addEventListener('click', closePlPickerSheet);
        }
        if ($('btn-pl-done-picker')) {
          $('btn-pl-done-picker').addEventListener('click', closePlPickerSheet);
        }
      }
      // Botão "Fila rápida" na Tela Inicial: abre diretamente a tela "Montar fila"
      const btnCreateQuickQueue = $('btn-create-quick-queue');
      if (btnCreateQuickQueue) {
        btnCreateQuickQueue.addEventListener('click', () => {
          if (typeof cmHaptic === 'function') cmHaptic(8);
          if (typeof openQueueBuilderModal === 'function') {
            openQueueBuilderModal(floatingQuickQueueSourcePlId || null, false, {
              prefillSongIds: Array.isArray(floatingQuickQueueIds) ? [...floatingQuickQueueIds] : [],
              sourceLabel: floatingQuickQueueSourceLabel || 'Fila rápida',
              suggestedName: '',
              fromFloatingQuickQueue: true
            });
            openQueuePickerSheet();
          }
        });
      }
      // Cabeçalho colapsável é gerenciado via CSS scroll-timeline / home-pager.js
      // Handler nativo para abrir arquivos .txt / .json direto do Android ("Abrir com CifraMaster")
      window.__cmHandleIncomingFile = (filename, content) => {
        try {
          const name = String(filename || 'arquivo.txt');
          const text = String(content || '');
          if (!text.trim()) return;
          if (/\.json$/i.test(name) || text.trim().startsWith('{')) {
            try {
              const parsed = JSON.parse(text, (k, v) => (k === '__proto__' || k === 'constructor' || k === 'prototype') ? undefined : v);
              if (parsed && typeof parsed === 'object' && (Array.isArray(parsed.songs) || Array.isArray(parsed.playlists))) {
                const safeJson = JSON.stringify(parsed);
                const file = new File([safeJson], name, { type: 'application/json' });
                const dt = new DataTransfer();
                dt.items.add(file);
                const inp = $('json-import-input');
                if (inp) {
                  inp.files = dt.files;
                  inp.dispatchEvent(new Event('change', { bubbles: true }));
                  return;
                }
              }
            } catch (e) {}
          }
          const cleanName = name.replace(/\.[^.]+$/, '').trim();
          let title = cleanName || 'Cifra Importada';
          let artist = '';
          if (cleanName.includes(' - ')) {
            const parts = cleanName.split(' - ');
            artist = parts[0].trim();
            title = parts.slice(1).join(' - ').trim() || title;
          }
          if (typeof openSongModal === 'function') {
            openSongModal(null);
            if ($('inp-title')) $('inp-title').value = title;
            if ($('inp-artist')) $('inp-artist').value = artist;
            if ($('inp-content')) $('inp-content').value = text;
            if (typeof showToast === 'function') showToast('Cifra carregada! Confira os dados e salve.');
          }
        } catch (err) {}
      };
      if ($('btn-home-help')) {
        let helpStep = 0;
        const setHelpStep = (idx) => {
          const tabs = document.querySelectorAll('#home-help-tabs .home-help-tab');
          const panels = document.querySelectorAll('#home-help-body .home-help-panel');
          const dots = document.querySelectorAll('#home-help-dots .home-help-dot');
          helpStep = Math.max(0, Math.min(idx, panels.length - 1));
          tabs.forEach((t, i) => {
            const act = i === helpStep;
            t.classList.toggle('active', act);
            t.setAttribute('aria-selected', act ? 'true' : 'false');
          });
          panels.forEach((p, i) => p.classList.toggle('active', i === helpStep));
          dots.forEach((d, i) => d.classList.toggle('active', i === helpStep));
          if ($('btn-help-prev')) $('btn-help-prev').style.visibility = helpStep === 0 ? 'hidden' : 'visible';
          if ($('btn-help-next')) $('btn-help-next').textContent = helpStep === panels.length - 1 ? 'Concluir' : 'Próximo';
        };
        $('btn-home-help').addEventListener('click', () => {
          if (typeof closeSideDrawer === 'function') closeSideDrawer(true);
          setHelpStep(0);
          const helpModal = $('home-help-modal');
          if (helpModal) {
            helpModal.style.zIndex = '100120';
            helpModal.classList.remove('view-hidden');
          }
        });
        if ($('btn-close-home-help')) {
          $('btn-close-home-help').addEventListener('click', () => $('home-help-modal').classList.add('view-hidden'));
        }
        document.querySelectorAll('#home-help-tabs .home-help-tab').forEach((tab) => {
          tab.addEventListener('click', () => setHelpStep(Number(tab.dataset.helpStep) || 0));
        });
        if ($('btn-help-prev')) {
          $('btn-help-prev').addEventListener('click', () => setHelpStep(helpStep - 1));
        }
        if ($('btn-help-next')) {
          $('btn-help-next').addEventListener('click', () => {
            const total = document.querySelectorAll('#home-help-body .home-help-panel').length;
            if (helpStep >= total - 1) $('home-help-modal').classList.add('view-hidden');
            else setHelpStep(helpStep + 1);
          });
        }
      }
      if ($('btn-mini-hard-stop-scroll')) {
        $('btn-mini-hard-stop-scroll').addEventListener('click', (e) => {
          e.stopPropagation();
          if (typeof cmHaptic === 'function') cmHaptic(10);
          state.scrollPausedInDock = false;
          state.restoreExpandedScrollOnWake = false;
          state.restoreCardOnWake = null;
          state.restoreCompactOnWake = false;
          state.compactControlsActive = false;
          stopStageNextCountdown();
          if (state.micScrollEnabled) stopMicAutoScroll(true);
          if (state.isScrolling) stopAutoScroll();
          syncFloatingScrollControls();
          expandControlsBar();
        });
      }
      if ($('btn-mini-expand-scroll-menu')) {
        $('btn-mini-expand-scroll-menu').addEventListener('click', (e) => {
          e.stopPropagation();
          // Volta ao card de rolagem exatamente como na abertura da cifra
          restoreScrollCard();
        });
      }
      $('btn-mini-pause-scroll').addEventListener('click', () => {
        if (state.micScrollEnabled) {
          state.scrollPausedInDock = true;
          stopMicAutoScroll(false, true);
          syncFloatingScrollControls();
        } else if (state.isScrolling) {
          state.scrollPausedInDock = true;
          stopAutoScroll();
          syncFloatingScrollControls();
        } else {
          // Retomar pelo menu compacto: rolagem volta E o menu continua na tela
          state.scrollPausedInDock = false;
          const isAutoMode = $('btn-mode-auto') && $('btn-mode-auto').classList.contains('active');
          if (isAutoMode) toggleMicAutoScroll(true);
          else startAutoScroll(true, false, true);
          $('reader-controls').classList.add('collapsed');
          $('floating-controls-dock').classList.add('visible');
          syncFloatingScrollControls();
          syncMiniExpandScrollButton();
        }
      });
      $('btn-expand-controls').addEventListener('click', () => {
        state.scrollPausedInDock = false;
        state.restoreExpandedScrollOnWake = false;
        state.restoreCardOnWake = null;
        state.restoreCompactOnWake = false;
        state.compactControlsActive = false;
        stopStageNextCountdown();
        if (state.micScrollEnabled) stopMicAutoScroll(true);
        if (state.isScrolling) stopAutoScroll();
        syncFloatingScrollControls();
        expandControlsBar();
      });

      // Editor modal
      $('btn-close-song-modal').addEventListener('click', () => closeSongModal());
      $('btn-cancel-song').addEventListener('click', () => closeSongModal());
      $('tab-ed-visual').addEventListener('click', () => switchEditorTab('visual'));
      $('tab-ed-raw').addEventListener('click', () => switchEditorTab('raw'));

      $('ed-trans-down').addEventListener('click', () => editorTransposeTo(transposeKeyName($('ed-key').value, -1)));
      $('ed-trans-up').addEventListener('click', () => editorTransposeTo(transposeKeyName($('ed-key').value, 1)));
      $('ed-trans-select').addEventListener('change', (e) => editorTransposeTo(e.target.value));
      $('ed-strip-tabs-btn').addEventListener('click', () => {
        const res = stripTablature($('ed-content').value);
        if (res.removed === 0) {
          showToast('Nenhuma tablatura encontrada nesta cifra.');
          return;
        }
        $('ed-content').value = res.text;
        state.selectedChordRef = null;
        if (!$('ed-visual-pane').classList.contains('view-hidden')) renderVisualAdjuster();
        showToast(`${res.removed} linha(s) de tablatura removida(s)! Clique em Salvar Cifra.`);
      });

      $('adj-left').addEventListener('click', () => shiftSelectedChord(-1));
      $('adj-right').addEventListener('click', () => shiftSelectedChord(1));
      $('adj-rename').addEventListener('click', async () => {
        const ref = state.selectedChordRef;
        if (!ref) return;
        const lines = $('ed-content').value.split('\n');
        const oldTok = lines[ref.line].slice(ref.start, ref.start + ref.len);
        const nextTok = await cmPrompt('Digite o novo acorde:', oldTok, { title: 'Renomear acorde', placeholder: 'Ex: G, Am7, D/F#', confirmLabel: 'Renomear' });
        if (!nextTok || !nextTok.trim()) return;
        lines[ref.line] = lines[ref.line].slice(0, ref.start) + nextTok.trim() + lines[ref.line].slice(ref.start + ref.len);
        ref.len = nextTok.trim().length;
        $('ed-content').value = lines.join('\n');
        renderVisualAdjuster();
      });
      $('adj-remove').addEventListener('click', () => {
        const ref = state.selectedChordRef;
        if (!ref) return;
        const lines = $('ed-content').value.split('\n');
        lines[ref.line] = lines[ref.line].slice(0, ref.start) + ' '.repeat(ref.len) + lines[ref.line].slice(ref.start + ref.len);
        state.selectedChordRef = null;
        $('ed-content').value = lines.join('\n');
        renderVisualAdjuster();
      });
      $('adj-add').addEventListener('click', async () => {
        const cur = state.selectedCursor;
        const ref = state.selectedChordRef;
        const targetLine = cur ? cur.line : (ref ? ref.line : 0);
        const targetCol = cur ? cur.col : (ref ? ref.start + ref.len + 2 : 0);
        const chord = await cmPrompt(`Linha ${targetLine + 1}, Coluna ${targetCol + 1}`, 'G', { title: 'Adicionar acorde', placeholder: 'Ex: G, Am7, D/F#', confirmLabel: 'Adicionar' });
        if (!chord || !chord.trim()) return;
        insertChordAtPosition(targetLine, targetCol, chord.trim());
      });

      $('btn-save-song').addEventListener('click', () => {
        const title = $('ed-title').value.trim();
        const artist = $('ed-artist').value.trim();
        const style = $('ed-style').value.trim() || 'Outros';
        const key = $('ed-key').value || 'C';
        const tuning = $('ed-tuning') ? ($('ed-tuning').value || '') : '';
        const rawBpm = $('ed-bpm') ? parseInt($('ed-bpm').value, 10) : 0;
        const bpm = (Number.isFinite(rawBpm) && rawBpm >= 30 && rawBpm <= 240) ? rawBpm : 0;
        const notes = $('ed-notes') ? $('ed-notes').value.trim() : '';
        const duration = $('ed-duration') ? $('ed-duration').value.trim() : '';
        const refUrl = $('ed-ref-url') ? $('ed-ref-url').value.trim() : '';
        const content = $('ed-content').value;
        if (!title || !artist) { showToast('Preencha o título e o artista.'); return; }

        if (state.editingSongId) {
          const song = state.songs.find(s => s.id === state.editingSongId);
          if (song) {
            song.title = title;
            song.artist = artist;
            song.style = style;
            song.key = key;
            song.tuning = tuning;
            if (bpm) song.bpm = bpm;
            else delete song.bpm;
            song.notes = notes;
            if (duration) song.duration = duration;
            else delete song.duration;
            if (refUrl && /^https?:\/\//i.test(refUrl)) song.refUrl = refUrl;
            else delete song.refUrl;
            song.content = content;
            if (typeof touchSong === 'function') touchSong(song);
          }
          if (state.currentSongId === state.editingSongId) {
            state.liveKey = key;
            state.liveModified = false;
            renderReader();
          }
          if (typeof viewingPlaylistId !== 'undefined' && viewingPlaylistId && $('playlist-view-modal') && !$('playlist-view-modal').classList.contains('view-hidden')) {
            if (typeof openPlaylistViewModal === 'function') {
              openPlaylistViewModal(viewingPlaylistId, { editMode: !!viewingPlaylistEditMode, preserveScroll: true });
            }
          }
        } else {
          const newObj = { id: uid('song'), title, artist, style, key, originalKey: key, capo: 0, originalCapo: 0, tuning, notes, showChordDiagrams: true, content, originalContent: content, updatedAt: Date.now() };
          if (bpm) newObj.bpm = bpm;
          if (duration) newObj.duration = duration;
          if (refUrl && /^https?:\/\//i.test(refUrl)) newObj.refUrl = refUrl;
          state.songs.push(newObj);
        }
        saveData();
        renderHome();
        closeSongModal();
        showToast('Cifra salva com sucesso!');
      });

      $('btn-delete-song').addEventListener('click', async () => {
        if (!state.editingSongId) return;
        const ok = await cmConfirm('Deseja realmente excluir esta cifra?', { title: 'Excluir cifra', confirmLabel: 'Excluir', danger: true });
        if (!ok) return;
        if (typeof markSongDeleted === 'function') markSongDeleted(state.editingSongId);
        state.songs = state.songs.filter(s => s.id !== state.editingSongId);
        state.playlists.forEach(p => { p.songIds = p.songIds.filter(id => id !== state.editingSongId); });
        saveData();
        closeSongModal();
        if (state.currentSongId === state.editingSongId) closeReader();
        else renderHome();
        showToast('Cifra excluída.');
      });

      // Move song to playlist modal
      $('btn-close-move-pl-modal').addEventListener('click', () => closeMoveToPlaylistModal());
      if ($('move-pl-modal')) {
        $('move-pl-modal').addEventListener('click', (e) => {
          if (e.target === $('move-pl-modal')) closeMoveToPlaylistModal();
        });
      }
      $('btn-move-pl-create').addEventListener('click', () => {
        completeMoveToNewPlaylist($('move-pl-new-name').value);
      });
      if ($('move-pl-new-name')) {
        $('move-pl-new-name').addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            completeMoveToNewPlaylist($('move-pl-new-name').value);
          }
        });
      }

      // Fullscreen setlist view modal
      if ($('btn-close-pl-view-modal')) {
        $('btn-close-pl-view-modal').addEventListener('click', () => closePlaylistViewModal());
      }
      if ($('btn-close-pl-view-footer')) {
        $('btn-close-pl-view-footer').addEventListener('click', () => closePlaylistViewModal());
      }
      if ($('playlist-view-modal')) {
        $('playlist-view-modal').addEventListener('click', (e) => {
          if (e.target === $('playlist-view-modal')) closePlaylistViewModal();
        });
      }
      if ($('btn-pl-view-fav')) {
        $('btn-pl-view-fav').addEventListener('click', () => {
          if (typeof toggleCurrentPlaylistViewFavorite === 'function') {
            toggleCurrentPlaylistViewFavorite();
          }
        });
      }
      if ($('btn-pl-view-edit')) {
        $('btn-pl-view-edit').addEventListener('click', () => {
          if (typeof togglePlaylistViewEditMode === 'function') {
            togglePlaylistViewEditMode();
          }
        });
      }

      // Queue builder modal (fila a partir de um setlist)
      if ($('btn-close-queue-modal')) {
        $('btn-close-queue-modal').addEventListener('click', () => {
          if (typeof closeQueueBuilderModal === 'function') closeQueueBuilderModal();
        });
      }
      if ($('queue-builder-modal')) {
        $('queue-builder-modal').addEventListener('click', (e) => {
          if (e.target === $('queue-builder-modal') && typeof closeQueueBuilderModal === 'function') {
            closeQueueBuilderModal();
          }
        });
      }
      if ($('btn-queue-clear')) {
        $('btn-queue-clear').addEventListener('click', () => {
          if (typeof queueDraftState !== 'undefined' && queueDraftState) {
            queueDraftState.songIds = [];
            queueDraftState.expanded = false;
            queueDraftState.nameEdited = false;
            queueDraftState.customName = '';
            queueDraftState.linkedPlaylistId = null;
            queueDraftState.linkedPlaylistName = '';
            if (typeof syncLiveQueueIfActive === 'function') syncLiveQueueIfActive();
            if (typeof renderQueueBuilderLists === 'function') renderQueueBuilderLists();
          }
        });
      }
      if ($('queue-name-input')) {
        $('queue-name-input').addEventListener('input', (e) => {
          if (typeof queueDraftState === 'undefined' || !queueDraftState) return;
          const raw = e.target.value || '';
          const clean = raw.trim();
          if (!clean) {
            queueDraftState.nameEdited = false;
            queueDraftState.customName = '';
          } else {
            queueDraftState.nameEdited = true;
            queueDraftState.customName = clean;
          }
          const badge = $('queue-name-auto-badge');
          if (badge) badge.textContent = queueDraftState.nameEdited ? 'Personalizado' : 'Automático';
          if (typeof syncLiveQueueIfActive === 'function') syncLiveQueueIfActive();
        });
      }
      const queueSourceTabsEl = $('queue-source-tabs') || document.querySelector('#queue-builder-modal .queue-source-tabs');
      if (queueSourceTabsEl) {
        queueSourceTabsEl.addEventListener('click', (e) => {
          const tab = e.target.closest('.queue-source-tab');
          if (!tab) return;
          if (typeof queueDraftState !== 'undefined' && queueDraftState) {
            const nextSrc = tab.dataset.queueSrc || 'current';
            const pickerSheetEl = $('queue-add-picker-sheet');
            const isPager = !!(pickerSheetEl && pickerSheetEl.classList.contains('is-pl-create-pager') && window.queueCreatePager && window.queueCreatePager.isActive());
            queueDraftState.sourceMode = nextSrc;
            if (nextSrc === 'others' || nextSrc === 'all-setlists') {
              queueDraftState.otherPlaylistId = '';
            } else if (String(nextSrc).startsWith('cat:')) {
              if (queueDraftState.otherCategoryMode !== nextSrc) {
                queueDraftState.otherCategoryVal = '';
                queueDraftState.otherCategoryMode = nextSrc;
              }
            }
            if (isPager) {
              if (typeof window._cmPrepareQueueCreateSlide === 'function') {
                window._cmPrepareQueueCreateSlide(nextSrc);
              }
              const moved = window.queueCreatePager.slideToTab(nextSrc, false, () => {
                if (typeof renderQueueBuilderLists === 'function') renderQueueBuilderLists();
              });
              if (!moved && typeof renderQueueBuilderLists === 'function') {
                renderQueueBuilderLists();
              }
              return;
            }
            if (typeof renderQueueBuilderLists === 'function') renderQueueBuilderLists();
          }
        });
      }

      // Pop-up explicativo do Modo Fila (botão '?' no canto superior direito + 1ª abertura pelo pop-up redondo)
      window.openQueueHelpModal = function openQueueHelpModal() {
        const modal = $('queue-help-modal');
        if (!modal) return;
        if (typeof cancelHideAnim === 'function') cancelHideAnim(modal);
        const wasOpen = !modal.classList.contains('view-hidden');
        modal.classList.remove('view-hidden');
        if (!wasOpen && typeof pushNav === 'function') pushNav('queue-help-modal');
      };
      window.closeQueueHelpModal = function closeQueueHelpModal(skipHistory) {
        const modal = $('queue-help-modal');
        const wasOpen = !!(modal && !modal.classList.contains('view-hidden'));
        if (!wasOpen) return;
        if (typeof hideWithAnim === 'function') hideWithAnim(modal, 160);
        else modal.classList.add('view-hidden');
        if (skipHistory !== true && typeof popNav === 'function') popNav('queue-help-modal');
      };
      if ($('btn-queue-help-info')) {
        $('btn-queue-help-info').addEventListener('click', (e) => {
          e.stopPropagation();
          openQueueHelpModal();
        });
      }
      if ($('btn-close-queue-help')) {
        $('btn-close-queue-help').addEventListener('click', (e) => {
          e.stopPropagation();
          closeQueueHelpModal(false);
        });
      }
      if ($('btn-ok-queue-help')) {
        $('btn-ok-queue-help').addEventListener('click', (e) => {
          e.stopPropagation();
          closeQueueHelpModal(false);
        });
      }
      if ($('queue-help-modal')) {
        $('queue-help-modal').addEventListener('click', (e) => {
          if (e.target === $('queue-help-modal')) closeQueueHelpModal(false);
        });
      }
      if ($('queue-filter-songs')) {
        $('queue-filter-songs').addEventListener('input', (e) => {
          if (typeof queueDraftState !== 'undefined' && queueDraftState) {
            queueDraftState.searchQuery = e.target.value || '';
            if (typeof renderQueueBuilderLists === 'function') renderQueueBuilderLists();
          }
        });
      }
      if ($('btn-queue-toggle-more')) {
        $('btn-queue-toggle-more').addEventListener('click', () => {
          if (typeof queueDraftState !== 'undefined' && queueDraftState) {
            queueDraftState.expanded = !queueDraftState.expanded;
            if (typeof renderQueueBuilderLists === 'function') renderQueueBuilderLists();
          }
        });
      }
      if ($('btn-queue-create-pl')) {
        $('btn-queue-create-pl').addEventListener('click', () => {
          if (typeof createSetlistFromDraftQueue === 'function') createSetlistFromDraftQueue();
        });
      }
      const cancelQueueBuilderFlow = () => {
        if (typeof queueDraftState !== 'undefined' && queueDraftState && queueDraftState._fromFloatingQuickQueue) {
          queueDraftState.songIds = [];
          if (typeof clearFloatingQuickQueue === 'function') clearFloatingQuickQueue(true);
        }
        if (typeof closeQueueBuilderModal === 'function') closeQueueBuilderModal();
      };
      if ($('btn-queue-cancel-pl')) {
        $('btn-queue-cancel-pl').addEventListener('click', () => {
          cancelQueueBuilderFlow();
        });
      }
      if ($('btn-queue-picker-cancel')) {
        $('btn-queue-picker-cancel').addEventListener('click', (e) => {
          e.stopPropagation();
          cancelQueueBuilderFlow();
        });
      }
      if ($('pl-name-input')) {
        $('pl-name-input').addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            $('pl-name-input').blur();
          }
        });
      }
      if ($('btn-queue-play-seq')) {
        $('btn-queue-play-seq').addEventListener('click', () => {
          if (typeof queueDraftState !== 'undefined' && queueDraftState && queueDraftState.customTabTargetId) {
            if (typeof closeQueueBuilderModal === 'function') closeQueueBuilderModal(true);
            if (typeof renderHome === 'function') renderHome({ skipEntryAnim: true });
            return;
          }
          if (typeof queueDraftState !== 'undefined' && queueDraftState && queueDraftState.createPlaylistMode) {
            if (typeof createSetlistFromDraftQueue === 'function') createSetlistFromDraftQueue();
            return;
          }
          if (typeof openQueuePlayModeModal === 'function') openQueuePlayModeModal();
        });
      }
      if ($('btn-queue-mode-seq')) {
        $('btn-queue-mode-seq').addEventListener('click', () => {
          if (typeof closeQueuePlayModeModal === 'function') closeQueuePlayModeModal(true);
          if (typeof launchCustomQueue === 'function') launchCustomQueue(false);
        });
      }
      if ($('btn-queue-mode-shuf')) {
        $('btn-queue-mode-shuf').addEventListener('click', () => {
          if (typeof closeQueuePlayModeModal === 'function') closeQueuePlayModeModal(true);
          if (typeof launchCustomQueue === 'function') launchCustomQueue(true);
        });
      }
      if ($('btn-queue-mode-cancel')) {
        $('btn-queue-mode-cancel').addEventListener('click', () => {
          if (typeof closeQueuePlayModeModal === 'function') closeQueuePlayModeModal();
        });
      }
      if ($('queue-play-mode-modal')) {
        $('queue-play-mode-modal').addEventListener('click', (e) => {
          if (e.target === $('queue-play-mode-modal') && typeof closeQueuePlayModeModal === 'function') {
            closeQueuePlayModeModal();
          }
        });
      }

      // Playlist modal (tela cheia)
      $('btn-close-pl-modal').addEventListener('click', () => closePlaylistModal());
      $('btn-cancel-pl').addEventListener('click', () => closePlaylistModal());
      $('pl-filter-songs').addEventListener('input', renderPlaylistModalLists);
      if ($('btn-delete-pl')) {
        $('btn-delete-pl').addEventListener('click', () => deleteEditingPlaylist());
      }
      if ($('btn-pl-export-toggle')) {
        $('btn-pl-export-toggle').addEventListener('click', (e) => {
          e.stopPropagation();
          const pop = $('pl-export-popover');
          if (!pop) return;
          const willOpen = pop.classList.contains('view-hidden');
          pop.classList.toggle('view-hidden', !willOpen);
          $('btn-pl-export-toggle').setAttribute('aria-expanded', willOpen ? 'true' : 'false');
        });
      }
      if ($('btn-pl-export-json')) {
        $('btn-pl-export-json').addEventListener('click', (e) => {
          e.stopPropagation();
          exportCurrentPlaylist('json');
        });
      }
      if ($('btn-pl-export-txt')) {
        $('btn-pl-export-txt').addEventListener('click', (e) => {
          e.stopPropagation();
          exportCurrentPlaylist('txt');
        });
      }
      if ($('btn-pl-export-pdf')) {
        $('btn-pl-export-pdf').addEventListener('click', (e) => {
          e.stopPropagation();
          exportCurrentPlaylist('pdf');
        });
      }
      document.addEventListener('click', (e) => {
        if (!e.target.closest('#pl-export-wrap')) {
          if (typeof closePlaylistExportPopover === 'function') closePlaylistExportPopover();
        }
      });
      $('btn-save-pl').addEventListener('click', () => {
        const name = $('pl-name-input').value.trim();
        if (!name) { showToast('Digite o nome do setlist.'); return; }
        const cleanSkipped = (Array.isArray(state.plDraftSkippedIds) ? state.plDraftSkippedIds : [])
          .filter(id => state.plDraftSongIds.includes(id));
        let savedPlRef = null;
        if (state.editingPlaylistId) {
          const pl = state.playlists.find(p => p.id === state.editingPlaylistId);
          if (pl) {
            pl.name = name;
            pl.songIds = [...state.plDraftSongIds];
            pl.skippedSongIds = cleanSkipped;
            delete pl.coverArtsSig;
            if (typeof touchPlaylist === 'function') touchPlaylist(pl);
            savedPlRef = pl;
          }
        } else {
          savedPlRef = { id: uid('pl'), name, songIds: [...state.plDraftSongIds], skippedSongIds: cleanSkipped, updatedAt: Date.now() };
          state.playlists.push(savedPlRef);
        }
        if (state.stageMode) {
          state.stageEditLocked = true;
        }
        saveData();
        renderHome();
        if (savedPlRef && typeof fetchSetlistCoverArt === 'function') {
          fetchSetlistCoverArt(savedPlRef, true);
        }
        closePlaylistModal();
        showToast('Setlist salvo!');
      });

      // Online search modal & preview fullscreen
      $('btn-close-online-modal').addEventListener('click', () => closeOnlineModal());
      $('btn-close-online-preview').addEventListener('click', () => closeOnlinePreviewModal());
      $('btn-back-online-preview').addEventListener('click', () => closeOnlinePreviewModal());
      if ($('btn-online-playlist-picker')) {
        $('btn-online-playlist-picker').addEventListener('click', (e) => {
          e.stopPropagation();
          const pop = $('online-playlist-popover');
          if (pop && !pop.classList.contains('view-hidden')) closeOnlinePlaylistPopover();
          else openOnlinePlaylistPopover();
        });
      }
      if ($('btn-close-online-pl-pop')) {
        $('btn-close-online-pl-pop').addEventListener('click', () => closeOnlinePlaylistPopover());
      }
      if ($('online-pl-backdrop')) {
        $('online-pl-backdrop').addEventListener('click', () => closeOnlinePlaylistPopover());
      }
      if ($('btn-online-pl-create')) {
        $('btn-online-pl-create').addEventListener('click', () => createAndSelectOnlinePlaylist());
      }
      if ($('online-new-playlist-name')) {
        $('online-new-playlist-name').addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            createAndSelectOnlinePlaylist();
          } else if (e.key === 'Escape') {
            e.preventDefault();
            closeOnlinePlaylistPopover();
          }
        });
      }
      $('online-search-form').addEventListener('submit', (e) => {
        e.preventDefault();
        hideOnlineSuggestions();
        performOnlineSearch();
      });
      $('online-search-input').addEventListener('input', (e) => {
        const val = e.target.value || '';
        clearTimeout(onlineSuggestTimer);
        if (val.trim().length < 3) {
          hideOnlineSuggestions();
          if (!val.trim()) loadOnlineTopSongs();
          return;
        }
        onlineSuggestTimer = setTimeout(() => fetchOnlineSuggestions(val), 380);
      });
      $('online-search-input').addEventListener('keydown', (e) => {
        if (!onlineSuggestItems.length) return;
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          onlineSuggestActiveIdx = (onlineSuggestActiveIdx + 1) % onlineSuggestItems.length;
          updateActiveSuggestionVisual();
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          onlineSuggestActiveIdx = (onlineSuggestActiveIdx - 1 + onlineSuggestItems.length) % onlineSuggestItems.length;
          updateActiveSuggestionVisual();
        } else if (e.key === 'Enter' && onlineSuggestActiveIdx >= 0) {
          e.preventDefault();
          selectOnlineSuggestion(onlineSuggestActiveIdx);
        } else if (e.key === 'Escape') {
          e.preventDefault();
          hideOnlineSuggestions();
        }
      });
      $('online-search-input').addEventListener('blur', () => {
        setTimeout(() => hideOnlineSuggestions(), 160);
      });

      $('btn-online-strip-tabs').addEventListener('click', () => {
        const item = state.selectedOnlineSong;
        if (!item) return;
        if (onlineDirectEditing && onlineActiveInlineCommit) onlineActiveInlineCommit(true);
        if (!item.hideTabs) {
          const res = stripTablature(item.content);
          if (res.removed === 0) {
            showToast('Nenhuma tablatura encontrada nesta cifra.');
            return;
          }
          item.hideTabs = true;
          renderOnlinePreviewContent();
          showToast('Tablaturas ocultadas (você pode reexibir depois em Ajustes).');
        } else {
          item.hideTabs = false;
          renderOnlinePreviewContent();
          showToast('Tablaturas reexibidas!');
        }
      });

      $('btn-online-strip-intro').addEventListener('click', () => {
        const item = state.selectedOnlineSong;
        if (!item) return;
        if (onlineDirectEditing && onlineActiveInlineCommit) onlineActiveInlineCommit(true);
        if (!item.hideIntro) {
          const res = stripIntroAndSolos(item.content);
          if (res.removed === 0) {
            showToast('Nenhuma seção de Intro ou Solo encontrada nesta cifra.');
            return;
          }
          item.hideIntro = true;
          renderOnlinePreviewContent();
          showToast('Intro/Solo ocultados (você pode reexibir depois em Ajustes).');
        } else {
          item.hideIntro = false;
          renderOnlinePreviewContent();
          showToast('Intro/Solo reexibidos!');
        }
      });

      if ($('btn-online-toggle-diagrams')) {
        $('btn-online-toggle-diagrams').addEventListener('click', () => {
          const item = state.selectedOnlineSong;
          if (!item) return;
          item.showChordDiagrams = item.showChordDiagrams === false;
          renderOnlinePreviewContent();
        });
      }

      if ($('online-prev-diagrams')) {
        $('online-prev-diagrams').addEventListener('click', (e) => {
          if (onlineDirectEditing) return;
          const card = e.target.closest('.chord-mini-card');
          if (!card) return;
          e.stopPropagation();
          const lineIdx = parseInt(card.dataset.line, 10) || 0;
          const occIdx = parseInt(card.dataset.occ, 10) || 0;
          const chord = card.dataset.miniChord || '';
          if (chord) openChordModal(lineIdx, occIdx, chord, { isOnline: true, fromDiagramBar: true });
        });
      }

      if ($('btn-online-edit-dock')) {
        $('btn-online-edit-dock').addEventListener('click', (e) => {
          e.stopPropagation();
          if (onlineDirectEditing) exitOnlineDirectEdit(true);
          else enterOnlineDirectEdit();
        });
      }
      $('btn-online-direct-save').addEventListener('click', () => exitOnlineDirectEdit(false));
      $('btn-online-direct-cancel').addEventListener('click', () => exitOnlineDirectEdit(true));
      $('btn-online-direct-restore').addEventListener('click', () => restoreOnlineOriginal());
      $('btn-online-undo').addEventListener('mousedown', (e) => {
        e.preventDefault();
        suppressBlurUntil = performance.now() + 300;
      });
      $('btn-online-redo').addEventListener('mousedown', (e) => {
        e.preventDefault();
        suppressBlurUntil = performance.now() + 300;
      });
      $('btn-online-undo').addEventListener('click', (e) => {
        e.stopPropagation();
        performOnlineUndo();
      });
      $('btn-online-redo').addEventListener('click', (e) => {
        e.stopPropagation();
        performOnlineRedo();
      });

      // Mesma interação de edição direta do leitor (sem duplicar touchend + click)
      $('online-prev-content').addEventListener('mousedown', (e) => {
        if (!onlineDirectEditing || !onlineActiveInlineCommit) return;
        if (e.target.closest('.inline-direct-editable')) return;
        if (e.target.closest('.cifra-row-block')) {
          e.preventDefault();
          suppressBlurUntil = performance.now() + 450;
        }
      }, true);
      $('online-prev-content').addEventListener('touchstart', (e) => {
        if (!onlineDirectEditing || !onlineActiveInlineCommit) return;
        if (e.target.closest('.inline-direct-editable')) return;
        if (e.target.closest('.cifra-row-block')) {
          suppressBlurUntil = performance.now() + 450;
        }
      }, { capture: true, passive: true });
      $('online-prev-content').addEventListener('click', (e) => {
        if (!onlineDirectEditing) {
          const chordEl = e.target.closest('.chord-clickable');
          if (!chordEl) return;
          e.stopPropagation();
          const lineIdx = parseInt(chordEl.dataset.line, 10);
          const occIdx = parseInt(chordEl.dataset.occ, 10);
          const chord = chordEl.dataset.chord || chordEl.textContent.trim();
          openChordModal(lineIdx, occIdx, chord, { isOnline: true });
          return;
        }
        if (e.target.closest('.inline-line-editor-box') || e.target.closest('.inline-direct-editable')) return;

        const chordEl = e.target.closest('.chord-clickable');
        if (chordEl) {
          e.stopPropagation();
          if (onlineActiveInlineCommit) onlineActiveInlineCommit(true);
          suppressBlurUntil = 0;
          hideInlineTapUI();
          onlineActiveChord = {
            lineIdx: parseInt(chordEl.dataset.line, 10) || 0,
            occ: parseInt(chordEl.dataset.occ, 10) || 0
          };
          renderOnlinePreviewContent();
          return;
        }

        const block = e.target.closest('.cifra-row-block');
        if (!block) return;
        e.stopPropagation();
        handleOnlineDirectBlockTap(block, e.clientX, e.clientY);
      }, true);

      // Encaminha toques nas margens laterais (42px) para a linha mais próxima — igual ao #reader-scroll-area
      if ($('online-prev-diagrams')) {
        $('online-prev-diagrams').addEventListener('scroll', () => {
          if (typeof syncChordDiagramsFadeMask === 'function') syncChordDiagramsFadeMask($('online-prev-diagrams'));
        }, { passive: true });
      }
      const onlinePrevScrollEl = $('online-prev-scroll');
      if (onlinePrevScrollEl) {
        onlinePrevScrollEl.addEventListener('scroll', () => {
          if (onlineDirectEditing && onlineActiveChord) positionOnlineDirectChordMover();
          hideInlineTapUI();
        }, { passive: true });
        onlinePrevScrollEl.addEventListener('click', (e) => {
          if (!onlineDirectEditing) return;
          if (e.target.closest('.cifra-row-block') || e.target.closest('.inline-direct-editable')) return;
          const blocks = Array.from($('online-prev-content').querySelectorAll('.cifra-row-block'));
          if (!blocks.length) return;
          let best = null, bestDist = Infinity;
          for (const b of blocks) {
            const r = b.getBoundingClientRect();
            if (e.clientY >= r.top && e.clientY <= r.bottom) { best = b; bestDist = 0; break; }
            const d = e.clientY < r.top ? (r.top - e.clientY) : (e.clientY - r.bottom);
            if (d < bestDist) { bestDist = d; best = b; }
          }
          if (best && bestDist < 80) {
            e.stopPropagation();
            handleOnlineDirectBlockTap(best, e.clientX, e.clientY);
          }
        });
      }

      function transposeOnlineSong(semitones) {
        const item = state.selectedOnlineSong;
        if (!item) return;
        if (onlineDirectEditing && onlineActiveInlineCommit) onlineActiveInlineCommit(true);
        if (onlineDirectEditing) pushOnlineUndoSnapshot(item.content || '');
        const curKey = item.key || detectKeyFromContent(item.content);
        const nextKey = transposeKeyName(curKey, semitones);
        item.content = transposeContent(item.content, semitones, nextKey);
        item.key = nextKey;
        renderOnlinePreviewContent();
      }
      $('btn-online-key-down').addEventListener('click', () => transposeOnlineSong(-1));
      $('btn-online-key-up').addEventListener('click', () => transposeOnlineSong(1));
      $('btn-online-capo-down').addEventListener('click', () => {
        const item = state.selectedOnlineSong;
        if (!item) return;
        const cur = Number(item.capo || 0);
        if (cur > 0) {
          item.capo = cur - 1;
          renderOnlinePreviewContent();
        }
      });
      $('btn-online-capo-up').addEventListener('click', () => {
        const item = state.selectedOnlineSong;
        if (!item) return;
        const cur = Number(item.capo || 0);
        if (cur < 12) {
          item.capo = cur + 1;
          renderOnlinePreviewContent();
        }
      });

      window.commitSaveOnlineSong = function commitSaveOnlineSong(targetPlaylistId) {
        const item = state.selectedOnlineSong;
        if (!item || item.awaitingPaste || !String(item.content || '').trim()) return;
        if (onlineActiveInlineCommit) onlineActiveInlineCommit(true);
        const folder = resolveSongStyle(item.style, item.artist, item.title);
        const plChoice = typeof targetPlaylistId === 'string' ? targetPlaylistId : '';

        const newSongId = uid('song');
        const chosenCapo = Number(item.capo || 0);
        const downloadedBpm = (Number.isFinite(Number(item.bpm)) && Number(item.bpm) >= 30 && Number(item.bpm) <= 240)
          ? Math.round(Number(item.bpm))
          : (typeof estimateFallbackBpmByStyle === 'function' ? estimateFallbackBpmByStyle(folder) : 96);
        const newSongObj = {
          id: newSongId,
          title: item.title,
          artist: item.artist,
          style: folder,
          key: item.key,
          originalKey: item.originalKey || item.key || detectKeyFromContent(item.content),
          capo: chosenCapo,
          originalCapo: chosenCapo,
          showChordDiagrams: item.showChordDiagrams !== false,
          content: item.content,
          originalContent: item.originalContent || item.content,
          bpm: downloadedBpm,
          updatedAt: Date.now()
        };
        if (item.duration) newSongObj.duration = item.duration;
        if (item.hideTabs) newSongObj.hideTabs = true;
        if (item.hideIntro) newSongObj.hideIntro = true;
        if (item.activeVersionType) newSongObj.activeVersionType = item.activeVersionType;
        if (item.altVersions && typeof item.altVersions === 'object' && Object.keys(item.altVersions).length) {
          newSongObj.altVersions = JSON.parse(JSON.stringify(item.altVersions));
        }
        state.songs.push(newSongObj);


        let msg = `"${item.title}" salva em ${folder}!`;
        if (plChoice) {
          const pl = state.playlists.find(p => p.id === plChoice);
          if (pl) {
            if (!Array.isArray(pl.songIds)) pl.songIds = [];
            if (!pl.songIds.includes(newSongId)) pl.songIds.push(newSongId);
            pl.updatedAt = Date.now();
            try { localStorage.setItem(LAST_ONLINE_PLAYLIST_KEY, pl.id); } catch (err) {}
            msg = `"${item.title}" adicionada ao setlist "${pl.name}"!`;
          }
        } else {
          try { localStorage.setItem(LAST_ONLINE_PLAYLIST_KEY, ''); } catch (err) {}
        }

        saveData();
        renderHome({ skipEntryAnim: true });
        if (typeof fetchSingleSongCoverArt === 'function') {
          fetchSingleSongCoverArt(newSongObj);
        }
        closeOnlinePreviewModal(false);
        showToast(msg, 'success');
      };

      $('btn-save-online-song').addEventListener('click', (e) => {
        e.stopPropagation();
        if (!state.selectedOnlineSong || state.selectedOnlineSong.awaitingPaste || !String(state.selectedOnlineSong.content || '').trim()) return;
        if (onlineActiveInlineCommit) onlineActiveInlineCommit(true);
        openOnlinePlaylistPopover();
      });
    });


      // Remove foco residual de botões após clique/toque para evitar destaque preso ao fechar menus
      document.addEventListener('click', (ev) => {
        const btn = ev.target && ev.target.closest ? ev.target.closest('button') : null;
        if (btn && typeof btn.blur === 'function') {
          setTimeout(() => {
            if (document.activeElement === btn) btn.blur();
          }, 0);
        }
      }, true);
