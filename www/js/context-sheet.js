/* ═══════════════════════════════════════════════════════════
   CifraMaster — Componente Reutilizável de Bottom Sheet
   para Menus de Contexto (Long-press e Botões ⋮)
   ═══════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  const CLOSE_SVG = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>';

  let overlayEl = null;
  let sheetEl = null;
  let spotlightEl = null;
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
      <div class="cm-ctx-spotlight view-hidden" id="cm-ctx-spotlight" aria-hidden="true"></div>
      <div class="cm-ctx-sheet cm-ctx-popup" id="cm-context-sheet">
        <div class="cm-ctx-header" id="cm-ctx-header"></div>
        <div class="cm-ctx-list" id="cm-ctx-list" role="menu"></div>
      </div>
    `;
    document.body.appendChild(overlayEl);
    sheetEl = overlayEl.querySelector('#cm-context-sheet');
    spotlightEl = overlayEl.querySelector('#cm-ctx-spotlight');

    // Fechar ao tocar fora
    overlayEl.addEventListener('click', (e) => {
      if (e.target === overlayEl) closeContextSheet();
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
        if (spotlightEl) {
          spotlightEl.classList.add('view-hidden');
          spotlightEl.innerHTML = '';
        }
      }
      closeTimer = null;
    }, 150);

    if (!fromPopState && window.history && window.history.state && window.history.state.cmNav === 'cm-context-sheet') {
      try { window.history.back(); } catch (_) {}
    }
  }

  function renderSpotlightForTarget(targetEl) {
    if (!spotlightEl) return;
    if (!targetEl || !targetEl.getBoundingClientRect) {
      spotlightEl.classList.add('view-hidden');
      spotlightEl.innerHTML = '';
      return;
    }
    const r = targetEl.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) {
      spotlightEl.classList.add('view-hidden');
      spotlightEl.innerHTML = '';
      return;
    }
    const cs = window.getComputedStyle(targetEl);
    const isRowCard = !!(targetEl.matches && targetEl.matches('.cm-song-row, .recent-card, .song-card, .hub-pl-mini-card, .home-cat-card'));
    const clone = targetEl.cloneNode(true);
    if (clone.removeAttribute) clone.removeAttribute('id');
    clone.querySelectorAll('[id]').forEach(n => n.removeAttribute('id'));
    clone.querySelectorAll('.song-card-menu, .recent-kebab-menu, .hub-pl-more-menu, .view-hidden').forEach(n => n.remove());
    clone.style.margin = '0';
    clone.style.width = '100%';
    clone.style.height = '100%';
    clone.style.boxSizing = 'border-box';
    clone.style.pointerEvents = 'none';

    spotlightEl.innerHTML = '';
    spotlightEl.appendChild(clone);
    spotlightEl.style.left = `${Math.round(r.left)}px`;
    spotlightEl.style.top = `${Math.round(r.top)}px`;
    spotlightEl.style.width = `${Math.round(r.width)}px`;
    spotlightEl.style.height = `${Math.round(r.height)}px`;
    const rad = cs.borderRadius && cs.borderRadius !== '0px' ? cs.borderRadius : (isRowCard ? '14px' : '10px');
    spotlightEl.style.borderRadius = rad;
    const bg = cs.backgroundColor;
    const isTransparentBg = !bg || bg === 'transparent' || bg === 'rgba(0, 0, 0, 0)';
    spotlightEl.style.background = isTransparentBg ? 'var(--bg-card, #1F2937)' : bg;
    spotlightEl.classList.toggle('is-row-spotlight', isRowCard);
    spotlightEl.classList.remove('view-hidden');
  }

  function positionPopupNearAnchor(anchorEl) {
    if (!sheetEl) return;
    const vw = window.innerWidth || document.documentElement.clientWidth || 360;
    const vh = window.innerHeight || document.documentElement.clientHeight || 640;
    const margin = 12;

    let ax = vw / 2;
    let ay = vh / 2;
    let aLeft = ax;
    let aRight = ax;
    let aTop = ay;
    let aBottom = ay;

    let targetEl = (anchorEl && anchorEl.getBoundingClientRect) ? anchorEl : null;
    if (!targetEl && lastPointer.target && Date.now() - lastPointer.ts < 1200) {
      const btn = lastPointer.target.closest && lastPointer.target.closest('button, [role="button"]');
      const row = lastPointer.target.closest && lastPointer.target.closest('.cm-song-row, .recent-card, .song-card, .hub-pl-mini-card, .home-cat-card');
      targetEl = (btn && (!row || btn !== row)) ? btn : (row || btn);
    }

    renderSpotlightForTarget(targetEl);

    if (targetEl) {
      const r = targetEl.getBoundingClientRect();
      if (r.width > 0 || r.height > 0) {
        aLeft = r.left;
        aRight = r.right;
        aTop = r.top;
        aBottom = r.bottom;
        ax = (lastPointer.x && Date.now() - lastPointer.ts < 1200) ? lastPointer.x : (r.left + r.width / 2);
        ay = r.top + r.height / 2;
      }
    } else if (lastPointer.x || lastPointer.y) {
      ax = lastPointer.x;
      ay = lastPointer.y;
      aLeft = ax;
      aRight = ax;
      aTop = ay;
      aBottom = ay;
    }

    sheetEl.style.left = '0px';
    sheetEl.style.top = '0px';
    sheetEl.style.visibility = 'hidden';
    sheetEl.style.transform = 'scale(1)';
    const popW = Math.min(sheetEl.offsetWidth || 216, vw - margin * 2);
    const popH = Math.min(sheetEl.offsetHeight || 200, vh - margin * 2);

    // Alinhamento horizontal: se clicou na metade direita, ancora pela direita; senão pela esquerda
    let left = (ax > vw * 0.5) ? (aRight - popW) : aLeft;
    left = Math.max(margin, Math.min(vw - popW - margin, left));

    // Alinhamento vertical: abre para baixo por padrão; se estiver muito embaixo, abre para cima
    const spaceBelow = vh - aBottom - margin;
    const spaceAbove = aTop - margin;
    const openUp = spaceBelow < popH + 6 && spaceAbove > spaceBelow;
    let top = openUp ? (aTop - popH - 6) : (aBottom + 6);
    top = Math.max(margin, Math.min(vh - popH - margin, top));

    const originX = Math.max(12, Math.min(popW - 12, ax - left));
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

    const titleText = header.title || '';
    const subtitleText = header.subtitle || '';
    const coverHtml = header.coverHtml || '';
    const showHeader = !!(coverHtml || subtitleText || (titleText && titleText !== 'Opções'));

    overlayEl.setAttribute('aria-label', titleText || 'Opções');

    if (showHeader) {
      headerEl.classList.remove('view-hidden');
      headerEl.innerHTML = `
        <div class="cm-ctx-header-main">
          ${coverHtml ? `<div class="cm-ctx-cover">${coverHtml}</div>` : ''}
          <div class="cm-ctx-titles">
            <div class="cm-ctx-title">${esc(titleText)}</div>
            ${subtitleText ? `<div class="cm-ctx-subtitle">${esc(subtitleText)}</div>` : ''}
          </div>
        </div>
      `;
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
    positionPopupNearAnchor(opts.anchorEl || null);

    const wasOpen = isOpen;
    isOpen = true;

    requestAnimationFrame(() => {
      if (isOpen && overlayEl) overlayEl.classList.add('is-open');
    });

    if (!wasOpen && typeof window.pushNav === 'function') {
      window.pushNav('cm-context-sheet', () => closeContextSheet(true));
    }
  }

  function openContextSheetFromMenu(menuEl, headerOpts, onCloseOrAnchor) {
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
    const onClose = typeof onCloseOrAnchor === 'function' ? onCloseOrAnchor : null;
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
