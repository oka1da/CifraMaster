/* ═══════════════════════════════════════════════════════════
   CifraMaster — Componente Reutilizável de Bottom Sheet
   para Menus de Contexto (Long-press e Botões ⋮)
   ═══════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  const CLOSE_SVG = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>';

  let overlayEl = null;
  let sheetEl = null;
  let isOpen = false;
  let closeTimer = null;
  let currentOnClose = null;
  let dragState = null;

  function ensureDom() {
    if (overlayEl && document.body.contains(overlayEl)) return;
    overlayEl = document.createElement('div');
    overlayEl.id = 'cm-context-sheet-overlay';
    overlayEl.className = 'cm-ctx-overlay view-hidden';
    overlayEl.setAttribute('role', 'dialog');
    overlayEl.setAttribute('aria-modal', 'true');
    overlayEl.innerHTML = `
      <div class="cm-ctx-sheet" id="cm-context-sheet">
        <div class="cm-ctx-header" id="cm-ctx-header"></div>
        <div class="cm-ctx-list" id="cm-ctx-list" role="menu"></div>
      </div>
    `;
    document.body.appendChild(overlayEl);
    sheetEl = overlayEl.querySelector('#cm-context-sheet');

    // Fechar ao tocar fora
    overlayEl.addEventListener('click', (e) => {
      if (e.target === overlayEl) closeContextSheet();
    });

    // Arrastar para baixo para fechar
    const onPointerDown = (e) => {
      if (!isOpen || !sheetEl) return;
      if (e.target && e.target.closest && e.target.closest('.cm-ctx-close-btn')) return;
      const listEl = sheetEl.querySelector('#cm-ctx-list');
      const inList = e.target && e.target.closest && e.target.closest('#cm-ctx-list');
      if (inList && listEl && listEl.scrollTop > 2) return;
      dragState = {
        startY: e.clientY,
        lastY: e.clientY,
        dragging: false,
        pointerId: e.pointerId
      };
    };

    const onPointerMove = (e) => {
      if (!dragState || !sheetEl) return;
      const dy = e.clientY - dragState.startY;
      if (!dragState.dragging) {
        if (dy > 8) {
          dragState.dragging = true;
          sheetEl.style.transition = 'none';
        } else {
          return;
        }
      }
      if (dy > 0) {
        dragState.lastY = e.clientY;
        sheetEl.style.transform = `translate3d(0, ${dy}px, 0)`;
        const ratio = Math.max(0, 1 - dy / 280);
        overlayEl.style.backgroundColor = `rgba(0, 0, 0, ${(0.5 * ratio).toFixed(3)})`;
      }
    };

    const onPointerUp = () => {
      if (!dragState || !sheetEl) return;
      const wasDragging = dragState.dragging;
      const dy = dragState.lastY - dragState.startY;
      dragState = null;
      if (!wasDragging) return;
      sheetEl.style.transition = '';
      overlayEl.style.backgroundColor = '';
      if (dy > 72) {
        closeContextSheet();
      } else {
        sheetEl.style.transform = '';
      }
    };

    sheetEl.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true });
    window.addEventListener('pointercancel', onPointerUp, { passive: true });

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
    dragState = null;
    sheetEl.style.transition = '';
    sheetEl.style.transform = '';
    overlayEl.style.backgroundColor = '';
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
      }
      closeTimer = null;
    }, 210);

    if (!fromPopState && window.history && window.history.state && window.history.state.cmNav === 'cm-context-sheet') {
      try { window.history.back(); } catch (_) {}
    }
  }

  function openContextSheet(options) {
    ensureDom();
    if (closeTimer) {
      clearTimeout(closeTimer);
      closeTimer = null;
    }

    const opts = options || {};
    const header = opts.header || {};
    const items = Array.isArray(opts.items) ? opts.items : [];
    currentOnClose = typeof opts.onClose === 'function' ? opts.onClose : null;

    const headerEl = overlayEl.querySelector('#cm-ctx-header');
    const listEl = overlayEl.querySelector('#cm-ctx-list');

    const titleText = header.title || 'Opções';
    const subtitleText = header.subtitle || '';
    const coverHtml = header.coverHtml || '';

    overlayEl.setAttribute('aria-label', titleText);

    headerEl.innerHTML = `
      <div class="cm-ctx-header-main">
        ${coverHtml ? `<div class="cm-ctx-cover">${coverHtml}</div>` : ''}
        <div class="cm-ctx-titles">
          <div class="cm-ctx-title">${esc(titleText)}</div>
          ${subtitleText ? `<div class="cm-ctx-subtitle">${esc(subtitleText)}</div>` : ''}
        </div>
      </div>
      <button type="button" class="cm-ctx-close-btn" aria-label="Fechar menu" title="Fechar">${CLOSE_SVG}</button>
    `;

    const closeBtn = headerEl.querySelector('.cm-ctx-close-btn');
    if (closeBtn) {
      closeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        closeContextSheet();
      });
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
    sheetEl.style.transition = '';
    sheetEl.style.transform = '';
    overlayEl.style.backgroundColor = '';
    overlayEl.classList.remove('view-hidden');

    const wasOpen = isOpen;
    isOpen = true;

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (isOpen && overlayEl) overlayEl.classList.add('is-open');
      });
    });

    if (!wasOpen && typeof window.pushNav === 'function') {
      window.pushNav('cm-context-sheet', () => closeContextSheet(true));
    }
  }

  function openContextSheetFromMenu(menuEl, headerOpts, onClose) {
    if (!menuEl) return;
    const buttons = Array.from(menuEl.querySelectorAll('button[role="menuitem"], .song-card-menu-item, .hub-pl-more-item, .recent-kebab-item'));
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
      const isActive = btn.classList.contains('is-active') || btn.classList.contains('is-fav-active');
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

    openContextSheet({
      header: headerOpts || { title: 'Opções' },
      items,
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
