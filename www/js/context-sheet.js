/* ═══════════════════════════════════════════════════════════
   CifraMaster — Componente Reutilizável de Bottom Sheet
   para Menus de Contexto (Long-press e Botões ⋮)
   ═══════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  const CLOSE_SVG = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>';

  let overlayEl = null;
  let backdropEl = null;
  let iconSpotlightEl = null;
  let sheetEl = null;
  let isOpen = false;
  let closeTimer = null;
  let currentOnClose = null;
  let lastPointer = { x: 0, y: 0, target: null, ts: 0 };

  const recordPointer = (e) => {
    if (!e) return;
    const cx = typeof e.clientX === 'number' ? e.clientX : 0;
    const cy = typeof e.clientY === 'number' ? e.clientY : 0;
    if (cx || cy) {
      lastPointer = { x: cx, y: cy, target: e.target || null, ts: Date.now() };
    }
  };
  document.addEventListener('pointerdown', recordPointer, { capture: true, passive: true });
  document.addEventListener('click', recordPointer, { capture: true, passive: true });

  function ensureDom() {
    if (overlayEl && document.body.contains(overlayEl)) return;
    overlayEl = document.createElement('div');
    overlayEl.id = 'cm-context-sheet-overlay';
    overlayEl.className = 'cm-ctx-overlay cm-ctx-popup-mode view-hidden';
    overlayEl.setAttribute('role', 'dialog');
    overlayEl.setAttribute('aria-modal', 'true');
    overlayEl.innerHTML = `
      <div class="cm-ctx-backdrop" id="cm-ctx-backdrop" aria-hidden="true"></div>
      <div class="cm-ctx-icon-spot view-hidden" id="cm-ctx-icon-spot" aria-hidden="true"></div>
      <div class="cm-ctx-sheet cm-ctx-popup" id="cm-context-sheet">
        <div class="cm-ctx-header" id="cm-ctx-header"></div>
        <div class="cm-ctx-list" id="cm-ctx-list" role="menu"></div>
      </div>
    `;
    document.body.appendChild(overlayEl);
    backdropEl = overlayEl.querySelector('#cm-ctx-backdrop');
    iconSpotlightEl = overlayEl.querySelector('#cm-ctx-icon-spot');
    sheetEl = overlayEl.querySelector('#cm-context-sheet');

    // Fechar ao tocar fora
    overlayEl.addEventListener('click', (e) => {
      if (e.target === overlayEl || e.target === backdropEl) closeContextSheet();
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && isOpen) {
        e.preventDefault();
        closeContextSheet();
      }
    });
  }

  function esc(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function closeContextSheet(fromPopState) {
    if (!overlayEl || !sheetEl) return;
    if (!isOpen) return;
    isOpen = false;
    overlayEl.classList.remove('is-open');

    const cb = currentOnClose;
    currentOnClose = null;
    if (typeof cb === 'function') {
      try { cb(); } catch (_) {}
    }

    if (closeTimer) clearTimeout(closeTimer);
    closeTimer = setTimeout(() => {
      if (!isOpen && overlayEl) {
        overlayEl.classList.add('view-hidden');
        if (backdropEl) {
          backdropEl.style.clipPath = '';
          backdropEl.style.webkitClipPath = '';
        }
        if (iconSpotlightEl) {
          iconSpotlightEl.classList.add('view-hidden');
          iconSpotlightEl.innerHTML = '';
        }
      }
      closeTimer = null;
    }, 240);

    if (!fromPopState && window.history && window.history.state && window.history.state.cmNav === 'cm-context-sheet') {
      try { window.history.back(); } catch (_) {}
    }
  }

  const ROW_CARD_SELECTOR = '.cm-song-row, .recent-card, .song-card, .hub-pl-mini-card, .home-cat-card';
  const MENU_TRIGGER_SELECTOR = '.home-pill-kebab-btn, .home-pill-sort-btn, .recent-kebab-btn, .song-menu-btn, .home-col-plus-btn, .hub-pl-more-btn, #btn-custom-tab-kebab, [data-pill-sort-toggle]';

  function resolveTriggerTarget(anchorEl) {
    let targetEl = (anchorEl && anchorEl.getBoundingClientRect) ? anchorEl : null;
    if (!targetEl && lastPointer.target && Date.now() - lastPointer.ts < 1200) {
      const triggerBtn = lastPointer.target.closest && lastPointer.target.closest(MENU_TRIGGER_SELECTOR);
      const row = lastPointer.target.closest && lastPointer.target.closest(ROW_CARD_SELECTOR);
      const anyBtn = lastPointer.target.closest && lastPointer.target.closest('button, [role="button"]');
      targetEl = triggerBtn || row || anyBtn;
    }
    const isRowCard = !!(targetEl && targetEl.matches && targetEl.matches(ROW_CARD_SELECTOR));
    return { targetEl, isRowCard };
  }

  function applyBackdropHighlight(targetEl, isRowCard) {
    if (backdropEl) {
      backdropEl.style.clipPath = '';
      backdropEl.style.webkitClipPath = '';
    }
    if (iconSpotlightEl) {
      iconSpotlightEl.classList.add('view-hidden');
      iconSpotlightEl.innerHTML = '';
    }
    if (!targetEl || !targetEl.getBoundingClientRect) return;
    const r = targetEl.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return;

    if (isRowCard && backdropEl) {
      const vw = window.innerWidth || document.documentElement.clientWidth || 360;
      const vh = window.innerHeight || document.documentElement.clientHeight || 640;
      const cs = window.getComputedStyle(targetEl);
      const isPillListSong = !!(targetEl.closest && targetEl.closest('.home-custom-tab-songs, .home-cat-detail-songs'));
      const padX = isPillListSong ? 5 : 0;
      const padY = isPillListSong ? 2 : 0;
      const L = Math.max(0, Math.round(r.left - padX));
      const T = Math.max(0, Math.round(r.top - padY));
      const R = Math.min(vw, Math.round(r.right + padX));
      const B = Math.min(vh, Math.round(r.bottom + padY));
      const maxR = Math.max(0, Math.min(Math.floor((R - L) / 2), Math.floor((B - T) / 2)));

      let rTL = parseFloat(cs.borderTopLeftRadius) || 0;
      let rTR = parseFloat(cs.borderTopRightRadius) || 0;
      let rBR = parseFloat(cs.borderBottomRightRadius) || 0;
      let rBL = parseFloat(cs.borderBottomLeftRadius) || 0;

      // Se a linha está dentro de um card agrupado arredondado (Últimas tocadas / Sem setlist), herda os cantos do pai
      if (!isPillListSong && rTL === 0 && rTR === 0 && rBR === 0 && rBL === 0) {
        const groupedParent = targetEl.closest && targetEl.closest('.recent-list-card, .loose-hub-card');
        if (groupedParent) {
          const pRect = groupedParent.getBoundingClientRect();
          const pRad = parseFloat(window.getComputedStyle(groupedParent).borderRadius) || 16;
          if (Math.abs(r.top - pRect.top) <= 3) {
            rTL = pRad;
            rTR = pRad;
          }
          if (Math.abs(r.bottom - pRect.bottom) <= 3) {
            rBL = pRad;
            rBR = pRad;
          }
        }
      }

      rTL = Math.max(0, Math.min(rTL, maxR));
      rTR = Math.max(0, Math.min(rTR, maxR));
      rBR = Math.max(0, Math.min(rBR, maxR));
      rBL = Math.max(0, Math.min(rBL, maxR));

      let clip;
      if (rTL > 0 || rTR > 0 || rBR > 0 || rBL > 0) {
        clip = `path(evenodd, "M 0 0 H ${vw} V ${vh} H 0 Z M ${L + rTL} ${T} H ${R - rTR} A ${rTR} ${rTR} 0 0 1 ${R} ${T + rTR} V ${B - rBR} A ${rBR} ${rBR} 0 0 1 ${R - rBR} ${B} H ${L + rBL} A ${rBL} ${rBL} 0 0 1 ${L} ${B - rBL} V ${T + rTL} A ${rTL} ${rTL} 0 0 1 ${L + rTL} ${T} Z")`;
      } else {
        clip = `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${L}px ${T}px, ${R}px ${T}px, ${R}px ${B}px, ${L}px ${B}px, ${L}px ${T}px)`;
      }
      backdropEl.style.clipPath = clip;
      backdropEl.style.webkitClipPath = clip;
      return;
    }

    // Para botões de ícone (3 pontinhos, ordenar, +), exibe apenas o ícone limpo no tamanho exato sem fundo
    if (!isRowCard && iconSpotlightEl) {
      const svg = targetEl.querySelector && targetEl.querySelector('svg');
      if (svg) {
        const cs = window.getComputedStyle(targetEl);
        const svgCs = window.getComputedStyle(svg);
        const svgRect = svg.getBoundingClientRect();
        const svgClone = svg.cloneNode(true);
        if (svgRect.width > 0 && svgRect.height > 0) {
          svgClone.style.width = `${svgRect.width}px`;
          svgClone.style.height = `${svgRect.height}px`;
        }
        if (svgCs.strokeWidth) svgClone.style.strokeWidth = svgCs.strokeWidth;
        iconSpotlightEl.innerHTML = '';
        iconSpotlightEl.appendChild(svgClone);
        iconSpotlightEl.style.left = `${Math.round(r.left)}px`;
        iconSpotlightEl.style.top = `${Math.round(r.top)}px`;
        iconSpotlightEl.style.width = `${Math.round(r.width)}px`;
        iconSpotlightEl.style.height = `${Math.round(r.height)}px`;
        iconSpotlightEl.style.color = cs.color || 'var(--text, #FFFFFF)';
        iconSpotlightEl.classList.remove('view-hidden');
      }
    }
  }

  function positionPopupNearAnchor(targetEl, isRowCard) {
    if (!sheetEl) return;
    const vw = window.innerWidth || document.documentElement.clientWidth || 360;
    const vh = window.innerHeight || document.documentElement.clientHeight || 640;
    const margin = 12;

    applyBackdropHighlight(targetEl, isRowCard);

    let ax = vw / 2;
    let aLeft = ax;
    let aRight = ax;
    let aTop = vh / 2;
    let aBottom = vh / 2;

    if (targetEl && targetEl.getBoundingClientRect) {
      const r = targetEl.getBoundingClientRect();
      if (r.width > 0 || r.height > 0) {
        aLeft = r.left;
        aRight = r.right;
        aTop = r.top;
        aBottom = r.bottom;
        ax = isRowCard ? aRight : (r.left + r.width / 2);
      }
    } else if (lastPointer.x || lastPointer.y) {
      ax = lastPointer.x;
      aLeft = ax;
      aRight = ax;
      aTop = lastPointer.y;
      aBottom = lastPointer.y;
    }

    sheetEl.style.left = '0px';
    sheetEl.style.top = '0px';
    sheetEl.style.visibility = 'hidden';
    sheetEl.style.transform = 'scale(1)';
    const popW = Math.min(sheetEl.offsetWidth || 216, vw - margin * 2);
    const popH = Math.min(sheetEl.offsetHeight || 200, vh - margin * 2);

    // Em cards/músicas, alinha pela borda direita do card para encaixe limpo no layout
    let left = (isRowCard || ax > vw * 0.5) ? (aRight - popW) : aLeft;
    left = Math.max(margin, Math.min(vw - popW - margin, left));

    // Abre para baixo por padrão; se estiver muito embaixo, abre para cima
    const spaceBelow = vh - aBottom - margin;
    const spaceAbove = aTop - margin;
    const openUp = spaceBelow < popH + 8 && spaceAbove > spaceBelow;
    let top = openUp ? (aTop - popH - 8) : (aBottom + 8);
    top = Math.max(margin, Math.min(vh - popH - margin, top));

    const originX = isRowCard ? (popW - 18) : Math.max(12, Math.min(popW - 12, ax - left));
    const originY = openUp ? popH : 0;

    sheetEl.style.left = `${Math.round(left)}px`;
    sheetEl.style.top = `${Math.round(top)}px`;
    sheetEl.style.transformOrigin = `${Math.round(originX)}px ${Math.round(originY)}px`;
    sheetEl.style.transform = '';
    sheetEl.style.visibility = '';
  }

  function openContextSheet(options) {
    ensureDom();
    if (closeTimer) {
      clearTimeout(closeTimer);
      closeTimer = null;
    }

    const opts = options || {};
    const header = typeof opts.header === 'string' ? { title: opts.header } : (opts.header || {});
    const items = Array.isArray(opts.items) ? opts.items : [];
    currentOnClose = typeof opts.onClose === 'function' ? opts.onClose : null;

    const headerEl = overlayEl.querySelector('#cm-ctx-header');
    const listEl = overlayEl.querySelector('#cm-ctx-list');

    const { targetEl, isRowCard } = resolveTriggerTarget(opts.anchorEl || null);

    const titleText = header.title || '';
    const subtitleText = header.subtitle || '';
    const coverHtml = header.coverHtml || '';
    // Em música ou setlist, não exibe cabeçalho no topo do pop-up (o próprio card já fica aceso)
    const showHeader = !isRowCard && !coverHtml && !subtitleText && !!(titleText && titleText !== 'Opções');

    overlayEl.setAttribute('aria-label', titleText || 'Opções');

    if (showHeader) {
      headerEl.classList.remove('view-hidden');
      headerEl.innerHTML = `
        <div class="cm-ctx-header-main" style="display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;">
          <div class="cm-ctx-titles" style="min-width:0;flex:1;">
            <div class="cm-ctx-title">${esc(titleText)}</div>
          </div>
          <button type="button" class="cm-ctx-close-btn" id="cm-ctx-close-btn" title="Fechar" aria-label="Fechar" style="width:28px;height:28px;border:0;border-radius:8px;background:transparent;color:var(--text-muted);display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;cursor:pointer;padding:0;">${CLOSE_SVG}</button>
        </div>
      `;
      const closeBtn = headerEl.querySelector('#cm-ctx-close-btn');
      if (closeBtn) {
        closeBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          closeContextSheet();
        });
      }
    } else {
      headerEl.classList.add('view-hidden');
      headerEl.innerHTML = '';
    }

    // Separar ações normais e destrutivas (destrutivas sempre por último com divisória)
    const normalItems = items.filter(it => !it.danger);
    const dangerItems = items.filter(it => !!it.danger);

    listEl.innerHTML = '';

    const appendItem = (it) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cm-ctx-item' + (it.danger ? ' is-danger' : '') + (it.active ? ' is-active' : '');
      btn.setAttribute('role', 'menuitem');
      btn.innerHTML = `
        <span class="cm-ctx-item-ico">${it.iconHtml || ''}</span>
        <span class="cm-ctx-item-label">${esc(it.label || '')}</span>
      `;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        closeContextSheet();
        if (typeof it.onClick === 'function') {
          setTimeout(() => {
            try { it.onClick(); } catch (_) {}
          }, 10);
        }
      });
      listEl.appendChild(btn);
    };

    normalItems.forEach(appendItem);

    if (dangerItems.length > 0) {
      if (normalItems.length > 0) {
        const div = document.createElement('div');
        div.className = 'cm-ctx-divider';
        div.setAttribute('role', 'separator');
        listEl.appendChild(div);
      }
      dangerItems.forEach(appendItem);
    }

    listEl.scrollTop = 0;
    overlayEl.classList.remove('is-open');
    overlayEl.classList.remove('view-hidden');
    positionPopupNearAnchor(targetEl, isRowCard);

    const wasOpen = isOpen;
    isOpen = true;

    void sheetEl.offsetWidth;
    requestAnimationFrame(() => {
      if (isOpen && overlayEl) overlayEl.classList.add('is-open');
    });

    if (!wasOpen && typeof window.pushNav === 'function') {
      window.pushNav('cm-context-sheet', () => closeContextSheet(true));
    }
  }

  function openContextSheetFromMenu(menuEl, headerOpts, onCloseOrAnchor, onCloseWithAnchor) {
    if (!menuEl) return;
    const buttons = Array.from(menuEl.querySelectorAll('button[role="menuitem"], button[role="menuitemradio"], .song-card-menu-item, .hub-pl-more-item, .recent-kebab-item'));
    const items = [];
    buttons.forEach((btn) => {
      if (btn.classList.contains('view-hidden') || btn.hidden || btn.style.display === 'none') return;
      const svg = btn.querySelector('svg');
      const iconHtml = svg ? svg.outerHTML : '';
      // Extrair texto limpo do botão (sem o SVG)
      const clone = btn.cloneNode(true);
      clone.querySelectorAll('svg').forEach(s => s.remove());
      const label = (clone.textContent || '').replace(/\s+/g, ' ').trim();
      if (!label) return;
      const isDanger = btn.classList.contains('danger') || btn.classList.contains('is-danger');
      const isActive = btn.classList.contains('is-active') || btn.classList.contains('is-fav-active') || btn.classList.contains('is-sort-active');
      items.push({
        label,
        iconHtml,
        danger: isDanger,
        active: isActive,
        onClick: () => {
          btn.click();
        }
      });
    });

    const isAnchor = onCloseOrAnchor && typeof onCloseOrAnchor === 'object' && typeof onCloseOrAnchor.getBoundingClientRect === 'function';
    const onClose = typeof onCloseOrAnchor === 'function' ? onCloseOrAnchor : (typeof onCloseWithAnchor === 'function' ? onCloseWithAnchor : null);
    const header = typeof headerOpts === 'string' ? { title: headerOpts } : (headerOpts || { title: 'Opções' });

    openContextSheet({
      header,
      items,
      anchorEl: isAnchor ? onCloseOrAnchor : null,
      onClose
    });
  }

  function attachBottomSheetDrag(overlay, sheet, onClose) {
    if (!overlay || !sheet || sheet.dataset.cmBsDragBound) return;
    sheet.dataset.cmBsDragBound = '1';
    let st = null;
    sheet.addEventListener('pointerdown', (e) => {
      if (e.target && e.target.closest && e.target.closest('button, input, textarea, select, a')) return;
      const scroller = sheet.querySelector('.cm-bs-scroll, .modal-body, .queue-v2-body');
      if (scroller && scroller.contains(e.target) && scroller.scrollTop > 2) return;
      st = { startY: e.clientY, lastY: e.clientY, dragging: false };
    }, { passive: true });
    window.addEventListener('pointermove', (e) => {
      if (!st) return;
      const dy = e.clientY - st.startY;
      if (!st.dragging) {
        if (dy > 8) {
          st.dragging = true;
          sheet.style.transition = 'none';
        } else {
          return;
        }
      }
      if (dy > 0) {
        st.lastY = e.clientY;
        sheet.style.transform = `translate3d(0, ${dy}px, 0)`;
      }
    }, { passive: true });
    const end = () => {
      if (!st) return;
      const was = st.dragging;
      const dy = st.lastY - st.startY;
      st = null;
      if (!was) return;
      sheet.style.transition = '';
      sheet.style.transform = '';
      if (dy > 72 && typeof onClose === 'function') {
        onClose();
      }
    };
    window.addEventListener('pointerup', end, { passive: true });
    window.addEventListener('pointercancel', end, { passive: true });
  }

  window.attachBottomSheetDrag = attachBottomSheetDrag;
  window.openContextSheet = openContextSheet;
  window.openContextSheetFromMenu = openContextSheetFromMenu;
  window.closeContextSheet = closeContextSheet;
  window.isContextSheetOpen = () => isOpen;
})();
