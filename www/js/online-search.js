    function pushOnlineUndoSnapshot(prevContent) {
      if (typeof prevContent !== 'string') return;
      const last = onlineUndoStack[onlineUndoStack.length - 1];
      if (last === prevContent) return;
      onlineUndoStack.push(prevContent);
      if (onlineUndoStack.length > 50) onlineUndoStack.shift();
      onlineRedoStack = [];
    }

    function updateOnlineDirectBarUI() {
      const bar = $('online-direct-bottom-bar');
      const undoRow = $('online-direct-undo-row');
      const undoBtn = $('btn-online-undo');
      const redoBtn = $('btn-online-redo');
      const restoreBtn = $('btn-online-direct-restore');
      if (!bar) return;
      bar.classList.toggle('view-hidden', !onlineDirectEditing);
      if (!onlineDirectEditing) return;

      const hasUndo = onlineUndoStack.length > 0;
      const hasRedo = onlineRedoStack.length > 0;
      if (undoRow) undoRow.classList.toggle('view-hidden', !(hasUndo || hasRedo));
      if (undoBtn) undoBtn.disabled = !hasUndo;
      if (redoBtn) redoBtn.disabled = !hasRedo;

      const item = state.selectedOnlineSong;
      if (restoreBtn && item) {
        const diffOrig = (item.content || '') !== (item.originalContent || '') ||
                         (item.key || '') !== (item.originalKey || '') ||
                         Number(item.capo || 0) !== Number(item.originalCapo || 0);
        restoreBtn.disabled = !diffOrig;
      }
    }

    function positionOnlineDirectChordMover() {
      const mover = $('direct-chord-mover');
      if (!mover) return;
      if (!onlineDirectEditing || !onlineActiveChord) {
        if (!state.directEditMode) mover.classList.add('view-hidden');
        return;
      }
      const selEl = $('online-prev-content') && $('online-prev-content').querySelector('.chord-clickable.direct-chord-selected');
      if (!selEl) {
        mover.classList.add('view-hidden');
        return;
      }
      const rect = selEl.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      mover.style.visibility = 'hidden';
      mover.classList.remove('view-hidden');
      const halfW = Math.ceil((mover.offsetWidth || 180) / 2);
      const margin = 10;
      const clampedX = Math.max(halfW + margin, Math.min(window.innerWidth - halfW - margin, centerX));
      mover.style.left = clampedX + 'px';
      mover.style.top = Math.max(54, rect.top - 8) + 'px';
      mover.style.visibility = '';
    }

    function updateOnlinePreviewCoverUI(coverUrl) {
      const coverEl = $('online-prev-cover');
      if (!coverEl) return;
      const cleanCover = (coverUrl && /^https?:\/\//i.test(coverUrl)) ? coverUrl : '';
      if (cleanCover) {
        coverEl.innerHTML = `<img src="${escapeHtml(cleanCover)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.remove()" />`;
        coverEl.classList.remove('view-hidden');
      } else {
        coverEl.innerHTML = '<svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>';
        coverEl.classList.remove('view-hidden');
      }
    }

    function renderOnlinePreviewContent() {
      const item = state.selectedOnlineSong;
      if (!item) return;
      const modal = $('online-preview-modal');
      const saveBtn = $('btn-save-online-song');
      updateOnlinePreviewCoverUI(item.cover || '');
      if (item.awaitingPaste) {
        if (modal) modal.classList.add('is-online-awaiting-paste');
        if (saveBtn) saveBtn.disabled = true;
        if ($('online-prev-title')) $('online-prev-title').textContent = item.title || 'Nova cifra';
        const styleLbl = resolveSongStyle(item.style, item.artist, item.title);
        if ($('online-prev-artist')) {
          $('online-prev-artist').textContent = `${item.artist || 'Artista não informado'} · ${styleLbl}`;
        }
        if ($('online-prev-diagrams')) {
          $('online-prev-diagrams').innerHTML = '';
          $('online-prev-diagrams').classList.add('view-hidden');
        }
        if ($('online-prev-meta-bar')) {
          $('online-prev-meta-bar').innerHTML = '';
          $('online-prev-meta-bar').classList.add('view-hidden');
        }
        return;
      }
      if (modal) modal.classList.remove('is-online-awaiting-paste');
      if (saveBtn) saveBtn.disabled = !String(item.content || '').trim();
      const capo = Number(item.capo || 0);
      $('online-key-val').textContent = item.key || 'C';
      const capoValEl = $('online-capo-val');
      if (capoValEl) capoValEl.textContent = capo > 0 ? `${capo}ª` : '0';
      $('online-prev-artist').textContent = `${item.artist || 'Artista não informado'} · ${item.key || 'C'}${capo > 0 ? ' · Capo ' + capo + 'ª' : ''}${item.bpm ? ' · ' + item.bpm + ' BPM' : ''}`;
      const stripTabsBtn = $('btn-online-strip-tabs');
      if (stripTabsBtn) {
        stripTabsBtn.textContent = item.hideTabs ? 'Adicionar Tabs' : 'Remover Tabs';
        stripTabsBtn.classList.toggle('is-removed', !!item.hideTabs);
        stripTabsBtn.classList.toggle('btn-primary', !!item.hideTabs);
        stripTabsBtn.setAttribute('aria-pressed', item.hideTabs ? 'true' : 'false');
      }
      const stripIntroBtn = $('btn-online-strip-intro');
      if (stripIntroBtn) {
        stripIntroBtn.textContent = item.hideIntro ? 'Adicionar Intro/Solo' : 'Remover Intro/Solo';
        stripIntroBtn.classList.toggle('is-removed', !!item.hideIntro);
        stripIntroBtn.classList.toggle('btn-primary', !!item.hideIntro);
        stripIntroBtn.setAttribute('aria-pressed', item.hideIntro ? 'true' : 'false');
      }

      syncOnlinePreviewViewport();
      const container = $('online-prev-content');
      const scrollWrap = $('online-prev-scroll');
      const baseFont = (!onlineDirectEditing && typeof getActiveReaderFontSize === 'function')
        ? getActiveReaderFontSize()
        : ((typeof state !== 'undefined' && state.fontSize) ? state.fontSize : 17);
      const fontSizePx = onlineDirectEditing
        ? Math.max(11.5, Math.round((baseFont - 3) * 2) / 2)
        : baseFont;
      const sidePad = onlineDirectEditing ? 84 : 36;
      const wrapW = (scrollWrap && scrollWrap.clientWidth) || window.innerWidth || 360;
      const availW = Math.max(200, Math.min(960, wrapW - sidePad));
      const approxCharW = Math.max(6.2, fontSizePx * 0.6);
      const maxWrapCols = Math.max(18, Math.floor(availW / approxCharW) - 2);

      const shapeKey = transposeKeyName(item.key || 'C', -capo);
      let previewText = capo > 0 ? transposeContent(String(item.content || ''), -capo, shapeKey) : String(item.content || '');
      if (!onlineDirectEditing) {
        if (item.hideTabs && typeof stripTablature === 'function') {
          previewText = stripTablature(previewText).text;
        }
        if (item.hideIntro && typeof stripIntroAndSolos === 'function') {
          previewText = stripIntroAndSolos(previewText).text;
        }
      }
      const rawLines = previewText.split('\n');
      const blocks = [];
      let idxLine = 0;

      function renderOnlineChordSeg(seg, lineIdx, occOffset) {
        const regex = /\S+/g;
        let m, last = 0, out = '', occ = occOffset || 0;
        while ((m = regex.exec(seg)) !== null) {
          if (m.index > last) out += escapeHtml(seg.slice(last, m.index));
          const tok = m[0];
          if (isChordToken(tok)) {
            const isSel = onlineDirectEditing && onlineActiveChord &&
              onlineActiveChord.lineIdx === lineIdx && onlineActiveChord.occ === occ;
            out += `<span class="chord-clickable${isSel ? ' direct-chord-selected' : ''}" data-line="${lineIdx}" data-occ="${occ}" data-chord="${escapeHtml(tok)}">${escapeHtml(tok)}</span>`;
            occ++;
          } else {
            out += escapeHtml(tok);
          }
          last = m.index + tok.length;
        }
        if (last < seg.length) out += escapeHtml(seg.slice(last));
        return { html: out, nextOcc: occ };
      }

      function renderOnlineSingleChordLine(cleanLine, lineIdx, occOffset) {
        const startOcc = occOffset || 0;
        const mTag = cleanLine.match(/^(\s*\[[^\]]+\])(.*)$/);
        if (mTag) {
          const segRes = renderOnlineChordSeg(mTag[2], lineIdx, startOcc);
          return {
            html: `<div class="chord-line"><span class="section-line">${escapeHtml(mTag[1])}</span>${segRes.html}</div>`,
            nextOcc: segRes.nextOcc
          };
        }
        const segRes = renderOnlineChordSeg(cleanLine, lineIdx, startOcc);
        return {
          html: `<div class="chord-line">${segRes.html}</div>`,
          nextOcc: segRes.nextOcc
        };
      }

      const pushBlock = (rawIdx, kind, innerHtml, sStart, sEnd, extraAttrs) => {
        const sliceAttrs = (typeof sStart === 'number' && typeof sEnd === 'number')
          ? ` data-slice-start="${sStart}" data-slice-end="${sEnd}"`
          : '';
        const extra = extraAttrs ? ` ${extraAttrs}` : '';
        blocks.push(`<div class="cifra-row-block" data-raw-line="${rawIdx}" data-line-kind="${kind}"${sliceAttrs}${extra}>${innerHtml}</div>`);
      };
      const isOnlinePureSectionText = (lineStr) => {
        const trimmed = String(lineStr || '').trim();
        if (!trimmed) return false;
        if (/^\s*\[[^\]]+\]\s*$/.test(trimmed)) return true;
        if (onlineDirectEditing) return false;
        if (typeof isTabLineText === 'function' && isTabLineText(trimmed)) return false;
        return !isChordLine(trimmed) && typeof isNonSungSectionLabelText === 'function' && isNonSungSectionLabelText(trimmed);
      };

      while (idxLine < rawLines.length) {
        const cleanLine = normalizeLineChars(rawLines[idxLine]);
        if (isOnlinePureSectionText(cleanLine)) {
          pushBlock(idxLine, 'section', `<div class="section-line">${escapeHtml(cleanLine)}</div>`);
          idxLine++;
          continue;
        }
        if (isChordLine(cleanLine)) {
          const nextLine = idxLine + 1 < rawLines.length ? normalizeLineChars(rawLines[idxLine + 1]) : '';
          const hasLyricBelow = nextLine.trim() !== '' && !isChordLine(nextLine) && !isOnlinePureSectionText(nextLine);
          const chordLen = cleanLine.replace(/\s+$/, '').length;
          const lyricLen = hasLyricBelow ? nextLine.replace(/\s+$/, '').length : 0;
          const longer = chordLen > maxWrapCols || lyricLen > maxWrapCols;
          if (hasLyricBelow && longer) {
            const pairs = wrapPairedLines(cleanLine, nextLine, maxWrapCols);
            let chordOcc = 0;
            for (const p of pairs) {
              if (p.chord.trim()) {
                const res = renderOnlineSingleChordLine(p.chord, idxLine, chordOcc);
                chordOcc = res.nextOcc;
                pushBlock(idxLine, 'chord', res.html, p.start, p.end);
              } else if (onlineDirectEditing) {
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
              if (p.chord.trim() || onlineDirectEditing) {
                let cHtml = `<div class="chord-line">&nbsp;</div>`;
                if (p.chord.trim()) {
                  const res = renderOnlineSingleChordLine(p.chord, idxLine, chordOcc);
                  chordOcc = res.nextOcc;
                  cHtml = res.html;
                }
                pushBlock(idxLine, 'chord', cHtml, p.start, p.end);
              }
            }
            idxLine++;
            continue;
          }
          pushBlock(idxLine, 'chord', renderOnlineSingleChordLine(cleanLine, idxLine, 0).html);
          idxLine++;
          continue;
        }
        const kind = cleanLine.trim() === '' ? 'empty' : 'lyric';
        const prevRawLine = idxLine > 0 ? normalizeLineChars(rawLines[idxLine - 1]) : '';
        const prevIsChord = idxLine > 0 && isChordLine(prevRawLine);
        if (cleanLine.replace(/\s+$/, '').length > maxWrapCols) {
          const wrapped = wrapPairedLines('', cleanLine, maxWrapCols);
          wrapped.forEach((wl, wIdx) => {
            if (onlineDirectEditing && kind === 'lyric' && (wIdx > 0 || !prevIsChord)) {
              pushBlock(idxLine, 'chord-slot', `<div class="chord-line">&nbsp;</div>`, wl.start, wl.end, `data-for-lyric-line="${idxLine}"`);
            }
            pushBlock(idxLine, kind, `<div>${wl.lyric === '' ? '&nbsp;' : escapeHtml(wl.lyric)}</div>`, wl.start, wl.end);
          });
        } else {
          if (onlineDirectEditing && kind === 'lyric' && !prevIsChord) {
            pushBlock(idxLine, 'chord-slot', `<div class="chord-line">&nbsp;</div>`, undefined, undefined, `data-for-lyric-line="${idxLine}"`);
          }
          pushBlock(idxLine, kind, `<div>${cleanLine === '' ? '&nbsp;' : escapeHtml(cleanLine)}</div>`);
        }
        idxLine++;
      }

      const onlineDiagEl = $('online-prev-diagrams');
      const toggleDiagBtn = $('btn-online-toggle-diagrams');
      const includeDiag = item.showChordDiagrams !== false;
      if (toggleDiagBtn) {
        toggleDiagBtn.textContent = includeDiag ? 'Remover Formas' : 'Adicionar Formas';
        toggleDiagBtn.classList.toggle('is-removed', !includeDiag);
        toggleDiagBtn.classList.toggle('btn-primary', !includeDiag);
        toggleDiagBtn.setAttribute('aria-pressed', !includeDiag ? 'true' : 'false');
      }
      if (onlineDiagEl) {
        const diagHtml = (!onlineDirectEditing && includeDiag && typeof renderChordDiagramsStripHtml === 'function')
          ? renderChordDiagramsStripHtml(previewText)
          : '';
        if (diagHtml) {
          onlineDiagEl.innerHTML = diagHtml;
          onlineDiagEl.classList.toggle('is-grid', state.chordDiagramsLayout === 'grid');
          onlineDiagEl.classList.remove('view-hidden');
        } else {
          onlineDiagEl.innerHTML = '';
          onlineDiagEl.classList.add('view-hidden');
        }
      }

      const onlineMetaBarEl = $('online-prev-meta-bar');
      if (onlineMetaBarEl) {
        if (onlineDirectEditing || item.awaitingPaste) {
          onlineMetaBarEl.innerHTML = '';
          onlineMetaBarEl.classList.add('view-hidden');
        } else {
          const curKey = item.key || detectKeyFromContent(item.content) || 'C';
          const shapeSuffix = capo > 0
            ? ` <span class="reader-meta-key-shape">(forma dos acordes no tom de <strong>${escapeHtml(shapeKey)}</strong>)</span>`
            : '';
          const itemBpm = Number.isFinite(Number(item.bpm)) && Number(item.bpm) >= 30 && Number(item.bpm) <= 240
            ? Math.round(Number(item.bpm))
            : 0;
          const metaParts = [
            `<div class="reader-meta-key-line" title="Tom atual da cifra"><span class="reader-meta-key-label">Tom:</span> <span class="reader-meta-key-val">${escapeHtml(curKey)}</span>${shapeSuffix}</div>`
          ];
          if (itemBpm) {
            metaParts.push(`<div class="reader-meta-key-line reader-meta-bpm-line" title="BPM da música"><span class="reader-meta-key-label">BPM:</span> <span class="reader-meta-key-val">${itemBpm}</span></div>`);
          }
          if (capo > 0) {
            metaParts.push(`<div class="reader-meta-capo-line" title="Capotraste ativo na cifra"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 4v16"/><path d="M12 4v16"/><path d="M18 4v16"/><rect x="3.5" y="10" width="17" height="4" rx="2" fill="currentColor" stroke="none"/></svg><span>Capotraste na ${capo}ª casa</span></div>`);
          }
          onlineMetaBarEl.innerHTML = metaParts.join('');
          onlineMetaBarEl.classList.remove('view-hidden');
        }
      }

      onlineActiveInlineCommit = null;
      container.innerHTML = blocks.join('');
      container.style.fontSize = fontSizePx + 'px';
      container.style.fontWeight = String((typeof state !== 'undefined' && state.fontWeight) || 500);
      container.classList.toggle('reader-direct-lyrics', onlineDirectEditing);
      container.classList.toggle('reader-direct-chords', onlineDirectEditing);
      positionOnlineDirectChordMover();
      updateOnlineDirectBarUI();
    }

    function getOnlineDirectFontSize() {
      const base = (typeof state !== 'undefined' && state.fontSize) ? state.fontSize : 16;
      return Math.max(11.5, Math.round((base - 3) * 2) / 2);
    }

    function enterOnlineDirectEdit() {
      const item = state.selectedOnlineSong;
      if (!item || item.awaitingPaste) return;
      const wasEditing = !!onlineDirectEditing;
      closeOnlinePlaylistPopover(true);
      onlineDirectEditing = true;
      onlineEditSnapshotBefore = {
        content: item.content || '',
        key: item.key || 'C',
        capo: Number(item.capo || 0)
      };
      onlineUndoStack = [];
      onlineRedoStack = [];
      onlineActiveChord = null;
      onlineActiveInlineCommit = null;
      pendingOnlineInlineTap = null;
      hideInlineTapUI();
      $('online-preview-modal').classList.add('is-online-direct-editing');
      if (!wasEditing && typeof pushNav === 'function') pushNav('online-direct-edit');
      renderOnlinePreviewContent();
      showToast('Edição direta ativada: toque na letra para digitar, na área de acordes para digitar ou adicionar (＋), ou em um acorde para mover/deletar.');
    }

    function exitOnlineDirectEdit(cancelChanges, skipHistory) {
      const wasEditing = !!onlineDirectEditing;
      const item = state.selectedOnlineSong;
      if (onlineActiveInlineCommit) {
        onlineActiveInlineCommit(true);
        suppressBlurUntil = 0;
      }
      if (cancelChanges && item && onlineEditSnapshotBefore) {
        item.content = onlineEditSnapshotBefore.content;
        item.key = onlineEditSnapshotBefore.key;
        item.capo = onlineEditSnapshotBefore.capo;
        showToast('Edição cancelada.');
      } else if (!cancelChanges) {
        showToast('Alterações aplicadas!');
      }
      onlineDirectEditing = false;
      onlineEditSnapshotBefore = null;
      onlineUndoStack = [];
      onlineRedoStack = [];
      onlineActiveChord = null;
      onlineActiveInlineCommit = null;
      pendingOnlineInlineTap = null;
      hideInlineTapUI();
      const mover = $('direct-chord-mover');
      if (mover) mover.classList.add('view-hidden');
      $('online-preview-modal').classList.remove('is-online-direct-editing');
      renderOnlinePreviewContent();
      if (wasEditing && skipHistory !== true && typeof popNav === 'function') {
        popNav('online-direct-edit');
      }
    }

    function performOnlineUndo() {
      const item = state.selectedOnlineSong;
      if (!item) return;
      if (onlineActiveInlineCommit) {
        onlineActiveInlineCommit(true);
        suppressBlurUntil = 0;
      }
      if (!onlineUndoStack.length) return;
      const cur = item.content || '';
      const prev = onlineUndoStack.pop();
      onlineRedoStack.push(cur);
      item.content = prev;
      onlineActiveChord = null;
      hideInlineTapUI();
      renderOnlinePreviewContent();
    }

    function performOnlineRedo() {
      const item = state.selectedOnlineSong;
      if (!item) return;
      if (onlineActiveInlineCommit) {
        onlineActiveInlineCommit(true);
        suppressBlurUntil = 0;
      }
      if (!onlineRedoStack.length) return;
      const cur = item.content || '';
      const next = onlineRedoStack.pop();
      onlineUndoStack.push(cur);
      item.content = next;
      onlineActiveChord = null;
      hideInlineTapUI();
      renderOnlinePreviewContent();
    }

    function restoreOnlineOriginal() {
      const item = state.selectedOnlineSong;
      if (!item) return;
      if (onlineActiveInlineCommit) {
        onlineActiveInlineCommit(true);
        suppressBlurUntil = 0;
      }
      pushOnlineUndoSnapshot(item.content || '');
      item.content = item.originalContent || item.content || '';
      item.key = item.originalKey || item.key || 'C';
      item.capo = Number(item.originalCapo || 0);
      item.hideTabs = false;
      item.hideIntro = false;
      item.showChordDiagrams = true;
      onlineActiveChord = null;
      hideInlineTapUI();
      renderOnlinePreviewContent();
      showToast('Cifra restaurada ao original!');
    }

    function addOnlineInlineChordAtClick(rawLineIdx, clientX, sliceOffset, chosenChord) {
      const item = state.selectedOnlineSong;
      if (!item) return;
      const rawChord = (typeof chosenChord === 'string' ? chosenChord : '').trim();
      if (!rawChord) return;
      const capo = Number(item.capo || 0);
      const cleanChord = capo > 0 ? transposeChordToken(rawChord, capo, FLAT_KEYS.has(item.key || 'C')) : rawChord;

      const baseLines = (item.content || '').replace(/\r\n/g, '\n').split('\n');
      while (baseLines.length <= rawLineIdx) baseLines.push('');
      const targetLineIdx = getTargetChordLineIndex(baseLines, rawLineIdx);
      const contEl = $('online-prev-content');
      const rect = contEl ? contEl.getBoundingClientRect() : { left: 42 };
      const charW = Math.max(6.5, getOnlineDirectFontSize() * 0.6);
      const baseOffset = (typeof sliceOffset === 'number' && !Number.isNaN(sliceOffset)) ? sliceOffset : 0;
      let col = Math.max(0, baseOffset + Math.round((clientX - rect.left) / charW));

      let line = normalizeLineChars(baseLines[targetLineIdx] || '');
      if (col >= line.length) {
        if (line.length > 0 && col === line.length && !line.endsWith(' ')) {
          line += ' ';
          col = line.length;
        }
        line = line.padEnd(col, ' ') + cleanChord;
      } else {
        if (col > 0 && line[col - 1] !== ' ' && line[col] !== ' ') {
          while (col < line.length && line[col] !== ' ') col++;
        }
        const before = line.slice(0, col);
        const after = line.slice(col);
        const padL = (before.length > 0 && !before.endsWith(' ')) ? ' ' : '';
        col = before.length + padL.length;
        const leadingSpaces = (after.match(/^ +/) || [''])[0].length;
        let consume = 0;
        if (leadingSpaces >= cleanChord.length + 1) consume = cleanChord.length;
        else if (leadingSpaces > 0) consume = Math.max(0, leadingSpaces - 1);
        const rest = after.slice(consume);
        const padR = (rest.length > 0 && !rest.startsWith(' ')) ? ' ' : '';
        line = before + padL + cleanChord + padR + rest;
      }

      pushOnlineUndoSnapshot(item.content || '');
      baseLines[targetLineIdx] = line;
      item.content = baseLines.join('\n');
      const tokens = findChordTokensInLine(line);
      const addedTok = tokens.find(t => t.start === col) || tokens[tokens.length - 1];
      onlineActiveChord = addedTok ? { lineIdx: targetLineIdx, occ: addedTok.occ } : null;
      renderOnlinePreviewContent();
    }

    function shiftOnlineDirectChord(delta) {
      const item = state.selectedOnlineSong;
      if (!item || !onlineActiveChord) return;
      const lines = (item.content || '').replace(/\r\n/g, '\n').split('\n');
      const { lineIdx, occ } = onlineActiveChord;
      if (lineIdx < 0 || lineIdx >= lines.length) return;
      let line = normalizeLineChars(lines[lineIdx] || '');
      const tokens = findChordTokensInLine(line);
      const target = tokens.find(t => t.occ === occ);
      if (!target) return;

      const { start, len, text: tok } = target;
      if (delta < 0) {
        if (start <= 0) return;
        if (line[start - 1] !== ' ') return;
        if (start >= 2 && line[start - 2] !== ' ') return;
        line = line.slice(0, start - 1) + tok + ' ' + line.slice(start + len);
      } else {
        const after = line.slice(start + len);
        if (after.startsWith('  ')) line = line.slice(0, start) + ' ' + tok + after.slice(1);
        else if (after === '' || after === ' ') line = line.slice(0, start) + ' ' + tok;
        else if (after.startsWith(' ')) line = line.slice(0, start) + ' ' + tok + after;
        else line = line.slice(0, start) + ' ' + tok + ' ' + after;
      }

      pushOnlineUndoSnapshot(item.content || '');
      lines[lineIdx] = line;
      item.content = lines.join('\n');
      renderOnlinePreviewContent();
    }

    function deleteOnlineDirectChord() {
      const item = state.selectedOnlineSong;
      if (!item || !onlineActiveChord) return;
      const lines = (item.content || '').replace(/\r\n/g, '\n').split('\n');
      const { lineIdx, occ } = onlineActiveChord;
      if (lineIdx < 0 || lineIdx >= lines.length) return;
      let line = normalizeLineChars(lines[lineIdx] || '');
      const tokens = findChordTokensInLine(line);
      const target = tokens.find(t => t.occ === occ);
      if (!target) return;

      pushOnlineUndoSnapshot(item.content || '');
      lines[lineIdx] = (line.slice(0, target.start) + ' '.repeat(target.len) + line.slice(target.start + target.len)).replace(/\s+$/, '');
      item.content = lines.join('\n');
      onlineActiveChord = null;
      const mover = $('direct-chord-mover');
      if (mover) mover.classList.add('view-hidden');
      renderOnlinePreviewContent();
    }

    function replaceOnlineDirectChord(newChord) {
      const rawChord = String(newChord || '').trim();
      const item = state.selectedOnlineSong;
      if (!rawChord || !item || !onlineActiveChord) return;
      const capo = Number(item.capo || 0);
      const cleanChord = capo > 0 ? transposeChordToken(rawChord, capo, FLAT_KEYS.has(item.key || 'C')) : rawChord;
      const lines = (item.content || '').replace(/\r\n/g, '\n').split('\n');
      const { lineIdx, occ } = onlineActiveChord;
      if (lineIdx < 0 || lineIdx >= lines.length) return;
      const line = normalizeLineChars(lines[lineIdx] || '');
      const tokens = findChordTokensInLine(line);
      const target = tokens.find(t => t.occ === occ);
      if (!target) return;

      pushOnlineUndoSnapshot(item.content || '');
      lines[lineIdx] = replaceLineChordToken(line, target, cleanChord);
      item.content = lines.join('\n');
      renderOnlinePreviewContent();
    }

    function openOnlineDirectLineEditor(rawLineIdx, blockEl, clientX, isChordArea, onCaretMove) {
      const item = state.selectedOnlineSong;
      if (!item || !blockEl) return;
      onlineActiveChord = null;
      const mover = $('direct-chord-mover');
      if (mover) mover.classList.add('view-hidden');

      const initialSnapshot = (item.content || '').replace(/\r\n/g, '\n');
      const lines = initialSnapshot.split('\n');
      const idx = Math.max(0, Math.min(lines.length - 1, rawLineIdx));

      const fullLine = normalizeLineChars(lines[idx] || '');
      const hasSlice = blockEl.dataset.sliceStart !== undefined && blockEl.dataset.sliceEnd !== undefined;
      const sStart = hasSlice ? Math.max(0, Math.min(fullLine.length, parseInt(blockEl.dataset.sliceStart, 10) || 0)) : 0;
      const sEnd = hasSlice ? Math.max(sStart, Math.min(fullLine.length, parseInt(blockEl.dataset.sliceEnd, 10) || fullLine.length)) : fullLine.length;
      const initialSegment = hasSlice ? fullLine.slice(sStart, sEnd).replace(/\s+$/, '') : fullLine;

      const buildUpdatedLine = (editedSeg) => {
        if (!hasSlice) return editedSeg;
        const prefix = fullLine.slice(0, sStart);
        const suffix = fullLine.slice(sEnd);
        const needSpaceAfter = suffix.length > 0 && !suffix.startsWith(' ') && editedSeg.length > 0 && !editedSeg.endsWith(' ');
        return prefix + editedSeg + (needSpaceAfter ? ' ' : '') + suffix;
      };

      const editable = document.createElement('div');
      editable.className = 'inline-direct-editable' + (isChordArea ? ' is-chord-editable' : '');
      editable.contentEditable = 'true';
      editable.spellcheck = false;
      blockEl.innerHTML = '';
      blockEl.appendChild(editable);

      const rect = editable.getBoundingClientRect();
      const charW = Math.max(6.5, getOnlineDirectFontSize() * 0.6);
      const tappedCol = (typeof clientX === 'number')
        ? Math.max(0, Math.round((clientX - rect.left) / charW))
        : initialSegment.length;

      const fullWidthCols = Math.max(tappedCol, Math.ceil((Math.max(rect.width, window.innerWidth - 84)) / charW));
      let displaySegment = initialSegment;
      if (isChordArea && fullWidthCols > displaySegment.length) {
        displaySegment = displaySegment.padEnd(Math.min(fullWidthCols, 180), ' ');
      }
      editable.textContent = displaySegment;
      editable.focus();

      try {
        const textNode = editable.firstChild;
        if (textNode && textNode.nodeType === 3) {
          const pos = Math.max(0, Math.min(textNode.length, tappedCol));
          const range = document.createRange();
          const sel = window.getSelection();
          range.setStart(textNode, pos);
          range.collapse(true);
          sel.removeAllRanges();
          sel.addRange(range);
        }
      } catch (e) {}

      const syncCaretPill = (evX) => {
        if (!isChordArea) return;
        const cx = positionAddChordPillAtCaret(editable, idx, evX);
        if (typeof onCaretMove === 'function' && typeof cx === 'number') onCaretMove(cx);
      };
      if (isChordArea) requestAnimationFrame(() => syncCaretPill(clientX));

      let committed = false;
      const commitLine = (skipRender) => {
        if (committed) return;
        committed = true;
        onlineActiveInlineCommit = null;
        let newSeg = (editable.textContent || '').replace(/\u00a0/g, ' ');
        if (isChordArea) newSeg = newSeg.replace(/\s+$/, '');
        lines[idx] = buildUpdatedLine(newSeg);
        const finalText = lines.join('\n');
        if (finalText !== initialSnapshot) {
          pushOnlineUndoSnapshot(initialSnapshot);
          item.content = finalText;
          updateOnlineDirectBarUI();
        }
        if (!skipRender) renderOnlinePreviewContent();
      };
      onlineActiveInlineCommit = commitLine;

      editable.addEventListener('input', () => {
        const newSeg = (editable.textContent || '').replace(/\u00a0/g, ' ');
        lines[idx] = buildUpdatedLine(newSeg);
        item.content = lines.join('\n');
        syncCaretPill();
      });

      const placeCaretAtClientX = (cx) => {
        if (!isChordArea || typeof cx !== 'number') return;
        const r = editable.getBoundingClientRect();
        const col = Math.max(0, Math.round((cx - r.left) / charW));
        let txt = (editable.textContent || '').replace(/\u00a0/g, ' ');
        if (col > txt.length) {
          txt = txt.padEnd(Math.min(col, 180), ' ');
          editable.textContent = txt;
        }
        try {
          const tn = editable.firstChild;
          if (tn && tn.nodeType === 3) {
            const pos = Math.max(0, Math.min(tn.length, col));
            const rng = document.createRange();
            const sel = window.getSelection();
            rng.setStart(tn, pos);
            rng.collapse(true);
            sel.removeAllRanges();
            sel.addRange(rng);
          }
        } catch (e) {}
      };

      const trySelectChordAtClientX = (cx) => {
        if (!isChordArea || typeof cx !== 'number') return false;
        const r = editable.getBoundingClientRect();
        const colInSeg = Math.floor((cx - r.left) / charW);
        if (colInSeg < 0) return false;
        const curSeg = (editable.textContent || '').replace(/\u00a0/g, ' ').replace(/\s+$/, '');
        const fullCurrentLine = buildUpdatedLine(curSeg);
        const absCol = (hasSlice ? sStart : 0) + colInSeg;
        const tokens = findChordTokensInLine(fullCurrentLine);
        const hit = tokens.find(t => absCol >= t.start && absCol < t.start + t.len);
        if (!hit) return false;
        commitLine(true);
        suppressBlurUntil = 0;
        hideInlineTapUI();
        onlineActiveChord = { lineIdx: idx, occ: hit.occ };
        renderOnlinePreviewContent();
        return true;
      };

      editable.addEventListener('click', (ev) => {
        if (trySelectChordAtClientX(ev.clientX)) {
          ev.preventDefault();
          ev.stopPropagation();
          return;
        }
        placeCaretAtClientX(ev.clientX);
        syncCaretPill(ev.clientX);
      });
      editable.addEventListener('keyup', () => syncCaretPill());
      editable.addEventListener('touchend', (ev) => {
        const touchX = ev.changedTouches && ev.changedTouches[0] ? ev.changedTouches[0].clientX : undefined;
        setTimeout(() => {
          if (!editable.isConnected) return;
          placeCaretAtClientX(touchX);
          syncCaretPill(touchX);
        }, 15);
      }, { passive: true });
      editable.addEventListener('blur', () => {
        if (!editable.isConnected) { onlineActiveInlineCommit = null; return; }
        if (performance.now() < suppressBlurUntil) return;
        commitLine(false);
      });
      editable.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter') { ev.preventDefault(); editable.blur(); }
        else if (ev.key === 'Escape') {
          ev.preventDefault();
          committed = true;
          onlineActiveInlineCommit = null;
          renderOnlinePreviewContent();
        }
      });
    }

    function handleOnlineDirectBlockTap(block, clientX, clientY) {
      if (!block || !onlineDirectEditing) return;
      const item = state.selectedOnlineSong;
      if (!item) return;
      let rawLineIdx = parseInt(block.dataset.rawLine, 10) || 0;
      let lineKind = block.dataset.lineKind || 'lyric';
      const sliceStart = block.dataset.sliceStart;
      const sliceEnd = block.dataset.sliceEnd;
      const sliceOffset = sliceStart !== undefined ? (parseInt(sliceStart, 10) || 0) : 0;

      let needsRerender = false;
      if (onlineActiveInlineCommit) {
        onlineActiveInlineCommit(true);
        suppressBlurUntil = 0;
        needsRerender = true;
      }
      if (onlineActiveChord) {
        onlineActiveChord = null;
        $('direct-chord-mover').classList.add('view-hidden');
        needsRerender = true;
      }

      if (lineKind === 'chord-slot') {
        const draftLines = (item.content || '').replace(/\r\n/g, '\n').split('\n');
        const lyricIdx = Math.max(0, Math.min(draftLines.length, rawLineIdx));
        if (lyricIdx > 0 && draftLines[lyricIdx - 1].trim() === '') {
          rawLineIdx = lyricIdx - 1;
        } else {
          pushOnlineUndoSnapshot(item.content || '');
          draftLines.splice(lyricIdx, 0, '');
          item.content = draftLines.join('\n');
          rawLineIdx = lyricIdx;
        }
        lineKind = 'chord';
        needsRerender = true;
      }

      if (needsRerender) renderOnlinePreviewContent();

      let selector = `.cifra-row-block[data-raw-line="${rawLineIdx}"]`;
      if (sliceStart !== undefined && sliceEnd !== undefined) {
        selector += `[data-slice-start="${sliceStart}"][data-slice-end="${sliceEnd}"]`;
      }
      const cont = $('online-prev-content');
      const freshBlock = (cont && cont.querySelector(selector)) ||
        (cont && cont.querySelector(`.cifra-row-block[data-raw-line="${rawLineIdx}"]`)) || block;
      const isChordArea = (lineKind === 'chord' || lineKind === 'empty' || lineKind === 'chord-slot');

      if (isChordArea) {
        pendingOnlineInlineTap = { rawLineIdx, clientX, clientY, block: freshBlock, lineKind, sliceOffset, isOnline: true };
      } else {
        pendingOnlineInlineTap = null;
        hideInlineTapUI();
      }

      openOnlineDirectLineEditor(rawLineIdx, freshBlock, clientX, isChordArea, (newX) => {
        if (pendingOnlineInlineTap) pendingOnlineInlineTap.clientX = newX;
      });
    }

    let _onlinePreviewVpBound = false;
    function syncOnlinePreviewViewport() {
      const modal = $('online-preview-modal');
      if (!modal || modal.classList.contains('view-hidden')) return;
      const vv = window.visualViewport;
      if (vv && vv.height > 120) {
        modal.style.top = `${Math.max(0, Math.round(vv.offsetTop))}px`;
        modal.style.bottom = 'auto';
        modal.style.height = `${Math.round(vv.height)}px`;
      } else {
        modal.style.top = '0px';
        modal.style.bottom = '0px';
        modal.style.height = '';
      }
    }

    function ensureOnlinePreviewViewportListeners() {
      if (_onlinePreviewVpBound) return;
      _onlinePreviewVpBound = true;
      const onResize = () => syncOnlinePreviewViewport();
      window.addEventListener('resize', onResize, { passive: true });
      if (window.visualViewport) {
        window.visualViewport.addEventListener('resize', onResize, { passive: true });
        window.visualViewport.addEventListener('scroll', onResize, { passive: true });
      }
    }

    function openOnlinePreviewModal() {
      ensureOnlinePreviewViewportListeners();
      const modal = $('online-preview-modal');
      if (typeof cancelHideAnim === 'function') cancelHideAnim(modal);
      const wasOpen = !!(modal && !modal.classList.contains('view-hidden'));
      onlineDirectEditing = false;
      onlineEditSnapshotBefore = null;
      onlineUndoStack = [];
      onlineRedoStack = [];
      onlineActiveChord = null;
      onlineActiveInlineCommit = null;
      pendingOnlineInlineTap = null;
      closeOnlinePlaylistPopover(true, true);
      modal.classList.remove('is-online-direct-editing');
      modal.classList.remove('view-hidden');
      syncOnlinePreviewViewport();
      const scrollEl = $('online-prev-scroll');
      if (scrollEl) scrollEl.scrollTop = 0;
      renderOnlinePreviewContent();
      requestAnimationFrame(() => {
        syncOnlinePreviewViewport();
        renderOnlinePreviewContent();
        if (typeof syncChordDiagramsFadeMask === 'function') syncChordDiagramsFadeMask($('online-prev-diagrams'));
      });
      if (!wasOpen && typeof pushNav === 'function') pushNav('online-preview-modal');
    }

    function closeOnlinePreviewModal(skipHistory) {
      closeOnlinePlaylistPopover(true, true);
      if (onlineDirectEditing) {
        exitOnlineDirectEdit(true, true);
      }
      const modal = $('online-preview-modal');
      const wasOpen = !!(modal && !modal.classList.contains('view-hidden'));
      if (!wasOpen) return;
      if (typeof hideWithAnim === 'function') hideWithAnim(modal, 170);
      else modal.classList.add('view-hidden');
      if (skipHistory !== true) {
        if (typeof popNavTo === 'function') popNavTo('online-preview-modal');
        else if (typeof popNav === 'function') popNav('online-preview-modal');
      }
    }

    function closeOnlineModal(skipHistory) {
      hideOnlineSuggestions();
      const prevM = $('online-preview-modal');
      const onlM = $('online-modal');
      if (typeof hideWithAnim === 'function') {
        hideWithAnim(prevM, 160);
        hideWithAnim(onlM, 170);
      } else {
        if (prevM) prevM.classList.add('view-hidden');
        if (onlM) onlM.classList.add('view-hidden');
      }
      if (skipHistory !== true) popNav('online-modal');
    }

    function bindPlaylistTrackDrag(selEl, opts) {
      if (!selEl) return;
      const scrollBody = (opts && opts.scrollBody) ? opts.scrollBody : $('pl-editor-body');
      const handleSelector = (opts && opts.handleSelector) ? opts.handleSelector : '[data-pld-drag]';
      const idAttr = (opts && opts.idAttr) ? opts.idAttr : 'pldSongId';
      const onOrder = (opts && typeof opts.onOrder === 'function') ? opts.onOrder : null;
      const HOLD_MS = 280;
      const MOVE_CANCEL_PX = 8;

      const startDrag = (row, startClientY) => {
        if (!row) return;
        let active = true;
        let lastClientY = startClientY;
        let scrollRafId = null;

        const rect = row.getBoundingClientRect();
        const placeholder = document.createElement('div');
        placeholder.className = 'pl-edit-row-placeholder';
        placeholder.style.height = rect.height + 'px';
        row.parentNode.insertBefore(placeholder, row);

        row.classList.remove('is-holding');
        row.classList.add('is-dragging');
        row.style.position = 'fixed';
        row.style.left = rect.left + 'px';
        row.style.top = rect.top + 'px';
        row.style.width = rect.width + 'px';
        row.style.height = rect.height + 'px';
        row.style.margin = '0';
        row.style.zIndex = '100050';
        row.style.pointerEvents = 'none';
        row.style.transform = 'translate3d(0, 0, 0)';

        if (typeof cmHaptic === 'function') cmHaptic(14);
        else if (navigator.vibrate) { try { navigator.vibrate(14); } catch (err) {} }

        const prevTouchAction = scrollBody ? scrollBody.style.touchAction : '';
        if (scrollBody) scrollBody.style.touchAction = 'none';

        const updateVisualNumbers = () => {
          let num = 1;
          Array.from(selEl.children).forEach((child) => {
            if (child === row) return;
            if (child === placeholder) {
              const numEl = row.querySelector('.track-num');
              if (numEl) numEl.textContent = String(num);
              num++;
            } else if (child.classList.contains('pl-edit-row')) {
              const numEl = child.querySelector('.track-num');
              if (numEl) numEl.textContent = String(num);
              num++;
            }
          });
        };

        const updatePlaceholderPosition = (clientY) => {
          const rows = Array.from(selEl.querySelectorAll('.pl-edit-row')).filter(r => r !== row);
          for (const other of rows) {
            const r = other.getBoundingClientRect();
            const mid = r.top + r.height / 2;
            const otherIsBefore = !!(other.compareDocumentPosition(placeholder) & Node.DOCUMENT_POSITION_FOLLOWING);
            if (otherIsBefore && clientY < mid) {
              selEl.insertBefore(placeholder, other);
              updateVisualNumbers();
              if (typeof cmHaptic === 'function') cmHaptic(6);
              break;
            } else if (!otherIsBefore && clientY > mid) {
              selEl.insertBefore(placeholder, other.nextSibling);
              updateVisualNumbers();
              if (typeof cmHaptic === 'function') cmHaptic(6);
              break;
            }
          }
        };

        const autoScrollStep = () => {
          if (!active) { scrollRafId = null; return; }
          if (scrollBody) {
            const sr = scrollBody.getBoundingClientRect();
            const edge = 64;
            let delta = 0;
            if (lastClientY < sr.top + edge) {
              delta = -Math.ceil(((sr.top + edge - lastClientY) / edge) * 11);
            } else if (lastClientY > sr.bottom - edge) {
              delta = Math.ceil(((lastClientY - (sr.bottom - edge)) / edge) * 11);
            }
            if (delta !== 0) {
              scrollBody.scrollTop += delta;
              updatePlaceholderPosition(lastClientY);
            }
          }
          scrollRafId = requestAnimationFrame(autoScrollStep);
        };

        const onMove = (ev) => {
          if (!active) return;
          if (ev.cancelable) ev.preventDefault();
          const clientY = ev.touches && ev.touches[0] ? ev.touches[0].clientY : ev.clientY;
          if (typeof clientY !== 'number') return;
          lastClientY = clientY;
          const dy = clientY - startClientY;
          row.style.transform = `translate3d(0, ${dy}px, 0)`;
          updatePlaceholderPosition(clientY);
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
          window.removeEventListener('touchmove', onMove);
          window.removeEventListener('touchend', finish);
          window.removeEventListener('touchcancel', finish);
          if (scrollBody) scrollBody.style.touchAction = prevTouchAction;

          if (placeholder.parentNode) {
            placeholder.parentNode.insertBefore(row, placeholder);
            placeholder.remove();
          }

          row.classList.remove('is-dragging');
          row.style.position = '';
          row.style.left = '';
          row.style.top = '';
          row.style.width = '';
          row.style.height = '';
          row.style.margin = '';
          row.style.zIndex = '';
          row.style.pointerEvents = '';
          row.style.transform = '';

          const newOrder = Array.from(selEl.querySelectorAll('.pl-edit-row'))
            .map(r => r.dataset[idAttr])
            .filter(Boolean);
          if (onOrder) {
            onOrder(newOrder);
            return;
          }
          if (newOrder.length === state.plDraftSongIds.length) {
            state.plDraftSongIds = newOrder;
          }
          renderPlaylistModalLists();
        };

        window.addEventListener('pointermove', onMove, { passive: false });
        window.addEventListener('pointerup', finish);
        window.addEventListener('pointercancel', finish);
        window.addEventListener('touchmove', onMove, { passive: false });
        window.addEventListener('touchend', finish);
        window.addEventListener('touchcancel', finish);
        scrollRafId = requestAnimationFrame(autoScrollStep);
      };

      const attachHoldToDrag = (triggerEl, row, isDragButton) => {
        let holdTimer = null;
        let startX = 0, startY = 0;
        let movedTooMuch = false;
        let didStartDrag = false;

        const clearHold = () => {
          if (holdTimer) { clearTimeout(holdTimer); holdTimer = null; }
          row.classList.remove('is-holding');
          window.removeEventListener('pointermove', checkCancel);
          window.removeEventListener('pointerup', onReleaseEarly);
          window.removeEventListener('pointercancel', clearHold);
          window.removeEventListener('scroll', clearHold, true);
        };

        const checkCancel = (ev) => {
          if (Math.hypot(ev.clientX - startX, ev.clientY - startY) > MOVE_CANCEL_PX) {
            movedTooMuch = true;
            clearHold();
          }
        };

        const onReleaseEarly = () => {
          const wasQuickTap = isDragButton && !movedTooMuch && !didStartDrag;
          clearHold();
          if (wasQuickTap) {
            showToast('Segure o botão para arrastar a música.', 'info');
          }
        };

        triggerEl.addEventListener('contextmenu', (e) => {
          if (holdTimer || row.classList.contains('is-dragging')) e.preventDefault();
        });

        triggerEl.addEventListener('pointerdown', (e) => {
          if (e.button !== undefined && e.button !== 0) return;
          if (isDragButton) {
            if (triggerEl.disabled) return;
            e.stopPropagation();
          } else {
            if (e.target.closest('button, [data-pld-drag], [data-queue-drag], .pl-edit-row-menu')) return;
          }
          clearHold();
          startX = e.clientX;
          startY = e.clientY;
          movedTooMuch = false;
          didStartDrag = false;
          row.classList.add('is-holding');

          window.addEventListener('pointermove', checkCancel, { passive: true });
          window.addEventListener('pointerup', onReleaseEarly);
          window.addEventListener('pointercancel', clearHold);
          window.addEventListener('scroll', clearHold, true);

          holdTimer = setTimeout(() => {
            didStartDrag = true;
            clearHold();
            startDrag(row, startY);
          }, HOLD_MS);
        });
      };

      selEl.querySelectorAll('.pl-edit-row').forEach(row => {
        const handle = row.querySelector(handleSelector);
        if (handle) attachHoldToDrag(handle, row, true);
        attachHoldToDrag(row, row, false);
      });
    }

    function closeAllPlaylistRowMenus(exceptIdx) {
      const selEl = $('pl-selected-list');
      if (!selEl) return;
      selEl.querySelectorAll('.pl-edit-row').forEach(row => {
        const idxStr = row.dataset.pldIdx;
        if (exceptIdx !== undefined && exceptIdx !== null && String(exceptIdx) === idxStr) return;
        row.classList.remove('has-menu-open');
        const btn = row.querySelector('[data-pld-menu]');
        const menu = row.querySelector('[data-pld-dropdown]');
        if (btn) btn.setAttribute('aria-expanded', 'false');
        if (menu) {
          menu.classList.add('view-hidden');
          menu.classList.remove('open-up');
        }
      });
    }

    function renderPlaylistModalLists() {
      const selEl = $('pl-selected-list');
      const validDraftIds = state.plDraftSongIds.filter(id => state.songs.some(x => x.id === id));
      state.plDraftSongIds = validDraftIds;

      const skippedSet = new Set(Array.isArray(state.plDraftSkippedIds) ? state.plDraftSkippedIds : []);
      const countBadge = $('pl-modal-count-badge');
      if (countBadge) {
        const activeDraftIds = state.stageMode
          ? validDraftIds.filter(id => !skippedSet.has(id))
          : validDraftIds;
        const draftSongs = activeDraftIds.map(id => state.songs.find(s => s.id === id)).filter(Boolean);
        const durTxt = (draftSongs.length && typeof formatPlaylistTotalDuration === 'function') ? formatPlaylistTotalDuration(draftSongs) : '';
        const countTxt = (state.stageMode && activeDraftIds.length !== validDraftIds.length)
          ? `${activeDraftIds.length}/${validDraftIds.length} músicas`
          : `${validDraftIds.length} ${validDraftIds.length === 1 ? 'música' : 'músicas'}`;
        countBadge.textContent = `${countTxt}${durTxt ? ' · ' + durTxt : ''}`;
      }

      const reorderSvg = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m8 7 4-4 4 4"/><line x1="6" y1="12" x2="18" y2="12"/><path d="m8 17 4 4 4-4"/></svg>';
      const moreDotsSvg = '<svg class="ico-svg song-menu-ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="5" r="2.1" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="2.1" fill="currentColor" stroke="none"/><circle cx="12" cy="19" r="2.1" fill="currentColor" stroke="none"/></svg>';
      const playStandaloneSvg = '<svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><polygon points="6 4 20 12 6 20 6 4"/></svg>';
      const movePlSvg = '<svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h12"/><path d="M3 12h8"/><path d="M3 18h8"/><path d="M14 15h7"/><path d="m18 12 3 3-3 3"/></svg>';
      const trashSvg = '<svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/></svg>';
      const playOnSvg = '<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true"><polygon points="6 4 20 12 6 20 6 4"/></svg>';
      const playSkipSvg = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="6 5 16 12 6 19 6 5" opacity="0.45"/><line x1="3" y1="3" x2="21" y2="21"/></svg>';

      if (validDraftIds.length === 0) {
        selEl.innerHTML = `<div style="color:var(--text-muted);font-size:0.84rem;padding:8px 2px;">Nenhuma música adicionada ainda. Adicione faixas abaixo.</div>`;
      } else {
        const canReorder = validDraftIds.length > 1;
        selEl.innerHTML = validDraftIds.map((id, idx) => {
          const s = state.songs.find(x => x.id === id);
          if (!s) return '';
          const isSkipped = !!state.stageMode && skippedSet.has(s.id);
          return `<div class="pl-edit-row${isSkipped ? ' is-pl-song-skipped' : ''}" data-pld-idx="${idx}" data-pld-song-id="${escapeHtml(s.id)}">
            <div class="pl-edit-info">
              <div class="pl-edit-text">
                <div class="pl-edit-title">${escapeHtml(s.title)}</div>
                <div class="pl-edit-sub">${escapeHtml(s.artist || 'Artista')}${s.key ? ` · ${escapeHtml(s.key)}` : ''}${isSkipped ? ' · Pulada' : ''}</div>
              </div>
            </div>
            <div class="pl-edit-actions">
              <button type="button" class="btn-sm pl-act-btn pl-drag-btn" data-pld-drag="${idx}" ${!canReorder ? 'disabled' : ''} title="Segure e arraste para mover" aria-label="Segure e arraste para mover">${reorderSvg}</button>
              ${state.stageMode
                ? `<button type="button" class="btn-sm pl-act-btn pl-play-toggle-btn ${isSkipped ? 'is-skipped' : 'is-active'}" data-pld-toggle-play="${escapeHtml(s.id)}" title="${isSkipped ? 'Música pulada — toque para tocar no setlist' : 'Será tocada — toque para pular no setlist'}" aria-label="${isSkipped ? 'Incluir na reprodução' : 'Pular na reprodução'}" aria-pressed="${isSkipped ? 'false' : 'true'}">${isSkipped ? playSkipSvg : playOnSvg}</button>`
                : ''
              }
              <button type="button" class="btn-sm pl-act-btn pl-row-more-btn" data-pld-menu="${idx}" title="Mais ações" aria-label="Mais ações para ${escapeHtml(s.title)}" aria-haspopup="menu" aria-expanded="false">${moreDotsSvg}</button>
            </div>
            <div class="song-card-menu pl-edit-row-menu view-hidden" data-pld-dropdown="${idx}" role="menu">
              <button type="button" class="song-card-menu-item" data-pld-play="${escapeHtml(s.id)}" role="menuitem">
                ${playStandaloneSvg}
                <span>Tocar cifra</span>
              </button>
              <button type="button" class="song-card-menu-item" data-pld-move="${idx}" role="menuitem">
                ${movePlSvg}
                <span>Mover para setlist</span>
              </button>
              <button type="button" class="song-card-menu-item danger" data-pld-rem="${idx}" role="menuitem">
                ${trashSvg}
                <span>Remover do setlist</span>
              </button>
            </div>
          </div>`;
        }).join('');
      }

      const inDraftSet = new Set(validDraftIds);
      const isScopedPl = Array.isArray(state.plDraftAllowedSongIds) && state.plDraftAllowedSongIds.length > 0;
      const poolSongs = isScopedPl
        ? state.plDraftAllowedSongIds.map(id => state.songs.find(s => s.id === id)).filter(Boolean)
        : state.songs;
      const filterField = $('pl-filter-songs');
      const q = (filterField ? filterField.value : '').toLowerCase();
      const avail = poolSongs.filter(s =>
        !inDraftSet.has(s.id) &&
        (!q || (s.title || '').toLowerCase().includes(q) || (s.artist || '').toLowerCase().includes(q))
      );
      if (filterField) {
        filterField.classList.toggle('view-hidden', isScopedPl && poolSongs.length <= 8);
      }
      const availEl = $('pl-available-list');
      if (!avail.length) {
        const emptyAvailMsg = (!q && poolSongs.length > 0)
          ? (isScopedPl
              ? `Todas as cifras de "${escapeHtml(state.plDraftSourceLabel || 'esta pílula')}" já estão neste setlist.`
              : 'Todas as cifras do repertório já estão neste setlist.')
          : 'Nenhuma cifra encontrada.';
        availEl.innerHTML = `<div style="color:var(--text-muted);font-size:0.82rem;padding:6px 2px;">${emptyAvailMsg}</div>`;
      } else {
        availEl.innerHTML = avail.map(s => `
            <div class="pl-avail-row">
              <div class="pl-edit-text">
                <div class="pl-edit-title">${escapeHtml(s.title)}</div>
                <div class="pl-edit-sub">${escapeHtml(s.artist || 'Artista')}${s.key ? ` · ${escapeHtml(s.key)}` : ''}</div>
              </div>
              <button type="button" class="btn-sm pl-avail-add-btn" data-pld-add="${escapeHtml(s.id)}" title="Adicionar ao setlist" aria-label="Adicionar ${escapeHtml(s.title)} ao setlist">
                <svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14"/><path d="M5 12h14"/></svg>
              </button>
            </div>
          `).join('');
      }

      if (!window._cmPlEditMenuBound) {
        window._cmPlEditMenuBound = true;
        document.addEventListener('click', (ev) => {
          if (!ev.target.closest('.pl-edit-row-menu') && !ev.target.closest('[data-pld-menu]')) {
            closeAllPlaylistRowMenus();
          }
        });
      }

      selEl.querySelectorAll('[data-pld-menu]').forEach(b => b.addEventListener('click', (e) => {
        e.stopPropagation();
        const idx = b.dataset.pldMenu;
        const row = b.closest('.pl-edit-row');
        const menu = row ? row.querySelector(`[data-pld-dropdown="${idx}"]`) : null;
        if (!row || !menu) return;
        const titleEl = row.querySelector('.pl-edit-row-title, .song-title');
        const subEl = row.querySelector('.pl-edit-row-artist, .pl-edit-row-sub, .song-artist');
        const coverEl = row.querySelector('.pl-edit-row-cover, .song-cover');
        if (typeof openContextSheetFromMenu === 'function') {
          b.setAttribute('aria-expanded', 'true');
          openContextSheetFromMenu(menu, {
            title: titleEl ? titleEl.textContent.trim() : 'Música',
            subtitle: subEl ? subEl.textContent.trim() : '',
            coverHtml: coverEl ? coverEl.outerHTML : ''
          }, () => {
            b.setAttribute('aria-expanded', 'false');
          });
        }
      }));
      selEl.querySelectorAll('[data-pld-play]').forEach(b => b.addEventListener('click', (e) => {
        e.stopPropagation();
        const sid = b.dataset.pldPlay;
        closeAllPlaylistRowMenus();
        if (!sid) return;
        if (typeof closePlaylistModal === 'function') closePlaylistModal();
        if (typeof openSongAsPlayer === 'function') openSongAsPlayer(sid, null, 0);
      }));
      selEl.querySelectorAll('[data-pld-move]').forEach(b => b.addEventListener('click', (e) => {
        e.stopPropagation();
        closeAllPlaylistRowMenus();
        const i = parseInt(b.dataset.pldMove, 10);
        const sid = state.plDraftSongIds[i];
        if (sid) {
          openMoveToPlaylistModal(sid, {
            sourcePlaylistId: state.editingPlaylistId || null,
            sourceDraftIndex: i,
            onMoved: () => renderPlaylistModalLists()
          });
        }
      }));
      selEl.querySelectorAll('[data-pld-rem]').forEach(b => b.addEventListener('click', (e) => {
        e.stopPropagation();
        closeAllPlaylistRowMenus();
        state.plDraftSongIds.splice(parseInt(b.dataset.pldRem, 10), 1);
        renderPlaylistModalLists();
      }));
      selEl.querySelectorAll('[data-pld-toggle-play]').forEach(b => b.addEventListener('click', (e) => {
        e.stopPropagation();
        const sid = b.dataset.pldTogglePlay;
        if (!sid) return;
        const list = Array.isArray(state.plDraftSkippedIds) ? [...state.plDraftSkippedIds] : [];
        const idx = list.indexOf(sid);
        if (idx === -1) list.push(sid);
        else list.splice(idx, 1);
        state.plDraftSkippedIds = list;
        renderPlaylistModalLists();
      }));
      availEl.querySelectorAll('[data-pld-add]').forEach(b => b.addEventListener('click', () => {
        const sid = b.dataset.pldAdd;
        if (!state.plDraftSongIds.includes(sid)) {
          state.plDraftSongIds.push(sid);
          renderPlaylistModalLists();
        } else {
          showToast('Essa música já está no setlist.', 'info');
        }
      }));

      bindPlaylistTrackDrag(selEl);
    }

    // ONLINE SEARCH MODAL (REAL BACKEND API + OFFLINE FALLBACK)
    let onlineResultsCache = [];

    let onlineSelectedPlaylistId = '';

    function syncOnlinePlaylistTriggerUI() {
      const btn = $('btn-online-playlist-picker');
      const lbl = $('online-pl-trigger-label');
      if (!btn || !lbl) return;
      const pl = onlineSelectedPlaylistId
        ? state.playlists.find(p => p.id === onlineSelectedPlaylistId)
        : null;
      if (!pl && onlineSelectedPlaylistId) onlineSelectedPlaylistId = '';
      if (pl) {
        lbl.textContent = pl.name;
        btn.classList.add('has-playlist');
        btn.title = `Salvar no setlist: ${pl.name}`;
      } else {
        lbl.textContent = 'Sem setlist';
        btn.classList.remove('has-playlist');
        btn.title = 'Salvar apenas no repertório (toque para escolher setlist)';
      }
    }

    function renderOnlinePlaylistPopoverList() {
      const listEl = $('online-pl-pop-list');
      if (!listEl) return;
      const item = state.selectedOnlineSong;
      const folder = item ? resolveSongStyle(item.style, item.artist, item.title) : 'Repertório';
      const saveIcoSvg = '<svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>';
      const plIcoSvg = '<svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 15V6"/><path d="M18.5 18a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z"/><path d="M12 12H3"/><path d="M16 6H3"/><path d="M12 18H3"/></svg>';
      const chevSvg = '<svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>';

      let lastPlId = onlineSelectedPlaylistId || '';
      if (!lastPlId) {
        try { lastPlId = localStorage.getItem(LAST_ONLINE_PLAYLIST_KEY) || ''; } catch (e) {}
      }

      // Coloca o último setlist usado no topo para salvar em 1 toque ainda mais rápido
      const orderedPlaylists = [...state.playlists].sort((a, b) => {
        if (a.id === lastPlId) return -1;
        if (b.id === lastPlId) return 1;
        return 0;
      });

      let html = `
        <button type="button" class="online-pl-opt is-repo-quick" data-online-pl-id="">
          <span class="online-pl-opt-ico is-accent" aria-hidden="true">${saveIcoSvg}</span>
          <div class="online-pl-opt-info">
            <span class="online-pl-opt-name">Apenas no repertório</span>
            <span class="online-pl-opt-sub">Salvar direto em ${escapeHtml(folder)}</span>
          </div>
          <span class="online-pl-opt-right">${chevSvg}</span>
        </button>
      `;

      if (orderedPlaylists.length) {
        html += `<div class="online-pl-pop-divider"><span>Ou salvar em um setlist</span></div>`;
        for (const pl of orderedPlaylists) {
          const cnt = (pl.songIds || []).filter(id => state.songs.some(s => s.id === id)).length;
          const isLast = !!(lastPlId && pl.id === lastPlId);
          html += `
            <button type="button" class="online-pl-opt ${isLast ? 'is-last-used' : ''}" data-online-pl-id="${escapeHtml(pl.id)}">
              <span class="online-pl-opt-ico" aria-hidden="true">${plIcoSvg}</span>
              <div class="online-pl-opt-info">
                <span class="online-pl-opt-name">${escapeHtml(pl.name)}</span>
                <span class="online-pl-opt-sub">${cnt} ${cnt === 1 ? 'música' : 'músicas'}${isLast ? ' · Último usado' : ''}</span>
              </div>
              <span class="online-pl-opt-right">${chevSvg}</span>
            </button>
          `;
        }
      }

      listEl.innerHTML = html;
      listEl.querySelectorAll('[data-online-pl-id]').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const chosen = btn.dataset.onlinePlId || '';
          onlineSelectedPlaylistId = chosen;
          try { localStorage.setItem(LAST_ONLINE_PLAYLIST_KEY, onlineSelectedPlaylistId); } catch (err) {}
          closeOnlinePlaylistPopover(true, true);
          if (typeof commitSaveOnlineSong === 'function') {
            commitSaveOnlineSong(chosen);
          }
        });
      });
    }

    function openOnlinePlaylistPopover() {
      const pop = $('online-playlist-popover');
      const bd = $('online-pl-backdrop');
      if (!pop) return;
      if (typeof cancelHideAnim === 'function') {
        cancelHideAnim(pop);
        cancelHideAnim(bd);
      }
      const wasOpen = !pop.classList.contains('view-hidden');
      renderOnlinePlaylistPopoverList();
      pop.classList.remove('view-hidden');
      if (bd) bd.classList.remove('view-hidden');
      const newInp = $('online-new-playlist-name');
      if (newInp) newInp.value = '';
      if (!wasOpen && typeof pushNav === 'function') pushNav('online-pl-pop');
    }

    function closeOnlinePlaylistPopover(skipHistory, instant) {
      const pop = $('online-playlist-popover');
      const bd = $('online-pl-backdrop');
      const wasOpen = !!(pop && !pop.classList.contains('view-hidden'));
      if (!wasOpen) return;
      if (instant || typeof hideWithAnim !== 'function') {
        if (typeof cancelHideAnim === 'function') { cancelHideAnim(pop); cancelHideAnim(bd); }
        if (pop) pop.classList.add('view-hidden');
        if (bd) bd.classList.add('view-hidden');
      } else {
        hideWithAnim(pop, 160);
        hideWithAnim(bd, 160);
      }
      if (skipHistory !== true && typeof popNav === 'function') {
        popNav('online-pl-pop');
      }
    }

    function createAndSelectOnlinePlaylist() {
      const inp = $('online-new-playlist-name');
      const name = inp ? inp.value.trim() : '';
      if (!name) {
        showToast('Digite o nome do novo setlist.');
        if (inp) inp.focus();
        return;
      }
      const existing = state.playlists.find(p => (p.name || '').trim().toLowerCase() === name.toLowerCase());
      if (existing) {
        onlineSelectedPlaylistId = existing.id;
      } else {
        const newPlId = uid('pl');
        state.playlists.push({ id: newPlId, name, songIds: [] });
        onlineSelectedPlaylistId = newPlId;
        saveData();
        renderHome();
      }
      try { localStorage.setItem(LAST_ONLINE_PLAYLIST_KEY, onlineSelectedPlaylistId); } catch (err) {}
      if (inp) inp.value = '';
      closeOnlinePlaylistPopover(true, true);
      if (typeof commitSaveOnlineSong === 'function') {
        commitSaveOnlineSong(onlineSelectedPlaylistId);
      }
    }

    function populateOnlinePlaylistSelect() {
      if (onlineSelectedPlaylistId && state.playlists.some(p => p.id === onlineSelectedPlaylistId)) {
        syncOnlinePlaylistTriggerUI();
        return;
      }
      let savedPl = '';
      try { savedPl = localStorage.getItem(LAST_ONLINE_PLAYLIST_KEY) || ''; } catch (e) {}
      const stillExists = savedPl && state.playlists.some(p => p.id === savedPl);
      onlineSelectedPlaylistId = stillExists ? savedPl : '';
      syncOnlinePlaylistTriggerUI();
    }

    function renderOnlineVersions(versions, meta) {
      const bar = $('online-versions-bar');
      if (!bar) return;
      bar.innerHTML = '';
      bar.classList.add('view-hidden');
    }

    function resolveSongStyle(rawStyle, artist, title) {
      const clean = (rawStyle || '').trim();
      if (clean && clean.toLowerCase() !== 'online' && clean.toLowerCase() !== 'outros') {
        return clean;
      }
      const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
      const artNorm = norm(artist);
      const titleNorm = norm(title);

      // 1) Reaproveita estilo de músicas salvas do mesmo artista
      if (artNorm) {
        const sameArtist = state.songs.find(s => norm(s.artist) === artNorm && s.style && norm(s.style) !== 'online' && norm(s.style) !== 'outros');
        if (sameArtist) return sameArtist.style.trim();
      }

      // 2) Inferência por palavras-chave/artistas conhecidos
      const hay = `${artNorm} ${titleNorm}`;
      const rules = [
        { style: 'Gospel', keys: ['worship', 'harpa', 'louvor', 'diante do trono', 'gabriela rocha', 'isaias saad', 'anderson freire', 'aline barros', 'fernandinho', 'morada', 'casa worship', 'preto no branco', 'thalles', 'bruna karla', 'cassiane', 'hillsong', 'elevation', 'jesus', 'deus', 'aleluia', 'santo espirito'] },
        { style: 'Sertanejo', keys: ['chitaozinho', 'xororo', 'bruno & marrone', 'bruno e marrone', 'zeze di camargo', 'jorge & mateus', 'jorge e mateus', 'henrique & juliano', 'henrique e juliano', 'marilia mendonca', 'gusttavo lima', 'luan santana', 'matheus & kauan', 'maiara', 'milionario', 'trio parada dura', 'joao mineiro', 'leandro & leonardo', 'leonardo', 'daniel', 'ana castela', 'ze neto', 'hugo & guilherme', 'modao', 'boate azul', 'evidencias'] },
        { style: 'Rock', keys: ['legiao urbana', 'capital inicial', 'charlie brown', 'los hermanos', 'raimundos', 'titas', 'paralamas', 'barao vermelho', 'engenheiros do hawaii', 'cazuza', 'cassia eller', 'skank', 'jota quest', 'pitty', 'cpm 22', 'detonautas', 'biquini', 'ira!', 'nirvana', 'queen', 'beatles', 'pink floyd', 'metallica', 'guns n roses', 'coldplay', 'oasis', 'red hot', 'linkin park', 'ac/dc'] },
        { style: 'MPB', keys: ['alceu valenca', 'caetano veloso', 'djavan', 'chicobuarque', 'chico buarque', 'marisa monte', 'tribalistas', 'ze ramalho', 'gilberto gil', 'milton nascimento', 'elis regina', 'tim maia', 'seu jorge', 'maria gadu', 'lenine', 'nando reis', 'vanessa da mata', 'fagner', 'belchior', 'raul seixas', 'toquinho', 'adriana calcanhotto'] },
        { style: 'Bossa Nova', keys: ['tom jobim', 'vinicius de moraes', 'joao gilberto', 'garota de ipanema', 'chega de saudade', 'corcovado'] },
        { style: 'Pagode', keys: ['revelacao', 'raca negra', 'sorriso maroto', 'turma do pagode', 'exaltasamba', 'pericles', 'thiaguinho', 'dilsinho', 'ferrugem', 'mumuzinho', 'pixote', 'belo', 'menos e mais', 'jeito moleque', 'fundo de quintal', 'os morenos', 'soweto', 'katinguele'] },
        { style: 'Samba', keys: ['zeca pagodinho', 'cartola', 'beth carvalho', 'alcione', 'jorge aragao', 'martinho da vila', 'bezerra da silva', 'paulinho da viola', 'adoniran'] },
        { style: 'Forró', keys: ['falamansa', 'luiz gonzaga', 'dominguinhos', 'wesley safadao', 'joao gomes', 'calcinha preta', 'limao com mel', 'mastruz', 'xote', 'baiao'] },
        { style: 'Reggae', keys: ['natiruts', 'armandinho', 'cidade negra', 'maneva', 'planta e raiz', 'bob marley', 'o rappa', 'chimarruts'] },
        { style: 'Pop', keys: ['anavitoria', 'melim', 'vitor kley', 'tiago iorc', 'ana vilela', 'kell smith', 'sandy', 'jao', 'luisa sonza', 'anitta', 'lulu santos', 'roberto carlos', 'ed sheeran', 'bruno mars', 'taylor swift', 'adele'] }
      ];
      for (const r of rules) {
        if (r.keys.some(k => hay.includes(k))) return r.style;
      }
      return 'Outros';
    }

    const onlineCifraCache = {};
    let onlineCifraLoadReqId = 0;

    function classifyOnlineVersionType(label, url) {
      const hay = `${String(label || '')} ${String(url || '')}`.toLowerCase();
      if (/simplificad/.test(hay)) return 'simplified';
      return 'main';
    }

    async function prefetchCompanionOnlineVersion() {
      // Desativado: sem pré-carregamento de versões externas.
      return null;
    }

    function normalizePastedCifraText(rawText) {
      if (typeof rawText !== 'string') return '';
      // Preserva espaços iniciais/internos (alinhamento dos acordes) e normaliza quebras de linha e espaços especiais.
      return rawText
        .replace(/\r\n/g, '\n')
        .replace(/\r/g, '\n')
        .replace(/[\u200b-\u200f\u2060\ufeff\u00ad]/g, '')
        .replace(/[\u00a0\u1680\u2000-\u200a\u202f\u205f\u3000]/g, ' ')
        .replace(/^(?:[ \t]*\n)+/, '')
        .replace(/(?:\n[ \t]*)+$/, '');
    }

    function isOnlyUrlText(text) {
      const trimmed = String(text || '').trim();
      if (!trimmed) return false;
      const urlLineRe = /^(?:https?:\/\/|www\.)\S+$/i;
      const bareDomainUrlRe = /^(?:[a-z0-9-]+\.)+(?:com|com\.br|net|org|mus\.br|br|io|app)(?:\/\S*)?$/i;
      if (urlLineRe.test(trimmed) || bareDomainUrlRe.test(trimmed)) return true;
      const nonEmptyLines = trimmed.split('\n').map(l => l.trim()).filter(Boolean);
      return nonEmptyLines.length > 0 && nonEmptyLines.every(l => urlLineRe.test(l) || bareDomainUrlRe.test(l));
    }

    function detectExplicitKeyInPastedText(text) {
      const m = String(text || '').match(/(?:^|\n)\s*Tom(?:\s+original)?\s*:\s*([A-Ga-g][#b]?m?)\b/i);
      if (!m || !m[1]) return '';
      const cand = m[1][0].toUpperCase() + m[1].slice(1);
      return ALL_KEYS.includes(cand) ? cand : '';
    }

    function parseCapoNumberFromLine(line) {
      const trimmed = String(line || '').trim();
      if (!trimmed) return null;
      if (/^sem\s+capo(?:traste)?\b/i.test(trimmed)) return 0;
      const numMatch = trimmed.match(/\bcapo(?:traste)?\b[^\n\d]{0,18}(\d{1,2})(?:\s*[ªºa]|\s*(?:st|nd|rd|th))?(?:\s*(?:casa|traste|fret))?/i);
      if (numMatch && numMatch[1]) {
        const n = parseInt(numMatch[1], 10);
        if (Number.isFinite(n) && n >= 0 && n <= 12) return n;
      }
      const norm = trimmed.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      if (/\bcapo(?:traste)?\b/.test(norm)) {
        const ordMap = [
          ['decima segunda', 12], ['decima primeira', 11], ['decima', 10],
          ['nona', 9], ['oitava', 8], ['setima', 7], ['sexta', 6],
          ['quinta', 5], ['quarta', 4], ['terceira', 3], ['segunda', 2], ['primeira', 1]
        ];
        for (const [word, val] of ordMap) {
          if (norm.includes(word)) return val;
        }
      }
      return null;
    }

    function parsePastedCifraHeader(rawText, expectedTitle, expectedArtist) {
      const normalized = normalizePastedCifraText(rawText);
      if (!normalized) {
        return { content: '', explicitKey: '', explicitShapeKey: '', capo: 0, bpm: 0 };
      }

      const normCompare = (s) => String(s || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/\s*[\(\[]\s*(?:cifra(?:\s+verificada)?|chords?|tabs?|simplificada|principal|ao\s+vivo|live|acustico|acustica|remaster[^\)\]]*|versao[^\)\]]*|part\.?[^\)\]]*|feat\.?[^\)\]]*)\s*[\)\]]/gi, '')
        .replace(/\s*[-–—]\s*(?:ao\s+vivo|live|acustico|acustica|remaster.*|versao.*|part\.?.*|feat\.?.*)$/gi, '')
        .replace(/\bcifra\s+verificada\b/gi, '')
        .replace(/&/g, ' e ')
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();

      const normTitle = normCompare(expectedTitle);
      const normArtist = (expectedArtist && expectedArtist !== 'Artista não informado') ? normCompare(expectedArtist) : '';

      const extractShapeKey = (line) => {
        const m = String(line || '').match(/forma\s+dos\s+acordes\s+no\s+tom\s+de\s+([A-Ga-g][#b]?m?)\b/i);
        if (!m || !m[1]) return '';
        const cand = m[1][0].toUpperCase() + m[1].slice(1);
        return ALL_KEYS.includes(cand) ? cand : '';
      };

      const isSectionStart = (trimmed) => {
        if (!trimmed) return false;
        if (/^\[[^\]]+\]/.test(trimmed)) return true;
        if (typeof isNonSungSectionLabelText === 'function' && isNonSungSectionLabelText(trimmed)) return true;
        if (/^(?:intro|introdu[çc][ãa]o|primeira\s+parte|segunda\s+parte|terceira\s+parte|quarta\s+parte|parte\s*\d+|verso\s*\d*|estrofe\s*\d*|refr[ãa]o|pr[ée]-refr[ãa]o|ponte|solo|final|outro)\b[^:\n]{0,20}:/i.test(trimmed)) {
          return true;
        }
        return false;
      };

      const isMetaHeaderLine = (trimmed) => {
        if (!trimmed) return false;
        if (/^(?:tom(?:\s+original)?|key|afina[çc][ãa]o|tuning|bpm|andamento|tempo|velocidade)\s*[:=\-–]?\s*/i.test(trimmed) &&
            (/^(?:tom(?:\s+original)?|key)\s*(?:[:=\-–]\s*|\s+)[A-Ga-g][#b]?m?(?:\b|$)/i.test(trimmed) ||
             /^(?:afina[çc][ãa]o|tuning)\s*:/i.test(trimmed) ||
             /^(?:bpm|andamento|tempo|velocidade)\s*[:=\-–]?\s*\d{2,3}\b/i.test(trimmed))) {
          return true;
        }
        if (/^(?:\d{2,3}\s*bpm|♩\s*=\s*\d{2,3})\b/i.test(trimmed)) return true;
        if (/^(?:sem\s+)?capo(?:traste)?\b/i.test(trimmed)) return true;
        if (/^\(?\s*forma\s+dos\s+acordes\b/i.test(trimmed)) return true;
        // Linha combinada de metadados (ex: "Artista · Tom: G · Capo 2ª · 94 BPM" ou "Tom: A | 122 BPM")
        if (/[·|•]/.test(trimmed) && /(?:\btom\s*:|\bcapo(?:traste)?\b|\b\d{2,3}\s*bpm\b|\bbpm\s*[:=]?\s*\d{2,3}\b)/i.test(trimmed)) {
          return true;
        }
        return false;
      };

      const isRealCifraLine = (rawLine, trimmed) => {
        if (!trimmed) return false;
        if (isMetaHeaderLine(trimmed)) return false;
        if (isSectionStart(trimmed)) return true;
        if (typeof isTabLine === 'function' && isTabLine(rawLine)) return true;
        if (typeof isChordLine === 'function' && isChordLine(rawLine)) return true;
        return false;
      };

      const isUiNoiseHeader = (trimmed) => {
        const n = trimmed.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
        if (/^(?:cifra|versao|instrumento|composicao|compositor|enviado\s+por|revisao|colaboracao|publicado\s+por)\s*:/i.test(n)) {
          return true;
        }
        if (/^(?:cifra|cifra\s+verificada|cifra\s+club|principal|simplificada|violao\s*(?:&|e)\s*guitarra|violao|guitarra|ukulele|teclado|cavaco|baixo|viola\s+caipira|exibir|ocultar|versao\s+principal|versao\s+simplificada|auto\s*rolagem|rolagem|afinador|ouvir|imprimir|corrigir|compartilhar|salvar|favoritar|baixar)(?:\s*\([^)]*\))?$/.test(n)) {
          return true;
        }
        if (/^[\d.,]+\s*(?:mil|k|m)?\s*(?:exibicoes|exibicao|acessos|visualizacoes|views)$/.test(n)) {
          return true;
        }
        return false;
      };

      const hasTokenOverlap = (a, b) => {
        if (!a || !b) return false;
        if (a === b) return true;
        if (a.length >= 4 && b.length >= 4 && (a.includes(b) || b.includes(a))) return true;
        const ta = a.split(' ').filter(t => t.length >= 2);
        const tb = b.split(' ').filter(t => t.length >= 2);
        if (!ta.length || !tb.length) return false;
        const setB = new Set(tb);
        const hits = ta.filter(t => setB.has(t)).length;
        return hits / Math.min(ta.length, tb.length) >= 0.6;
      };

      const matchesTitleOrArtistLine = (trimmed) => {
        if (!trimmed || trimmed.length > 120) return false;
        if (isSectionStart(trimmed)) return false;
        if (typeof isTabLine === 'function' && isTabLine(trimmed)) return false;
        if (/^(?:m[uú]sica|t[ií]tulo|artista|cantor|banda|int[eé]rprete|composi[çc][ãa]o|compositor|por|by)\s*:/i.test(trimmed)) {
          return true;
        }
        const nLine = normCompare(trimmed);
        if (!nLine || nLine.length < 2) return false;
        if (normTitle && normTitle.length >= 2) {
          if (hasTokenOverlap(nLine, normTitle) || nLine === `${normTitle} cifra` || nLine === `cifra ${normTitle}`) return true;
        }
        if (normArtist && normArtist.length >= 2) {
          if (hasTokenOverlap(nLine, normArtist) || nLine === `por ${normArtist}` || nLine === `by ${normArtist}`) return true;
        }
        if (normTitle && normArtist) {
          if (hasTokenOverlap(nLine, `${normTitle} ${normArtist}`)) return true;
          const parts = trimmed.split(/\s*(?:-|–|—|\||\/)\s*/).map(normCompare).filter(Boolean);
          if (parts.length >= 2 && parts.some(p => hasTokenOverlap(p, normTitle)) && parts.some(p => hasTokenOverlap(p, normArtist))) {
            return true;
          }
        }
        return false;
      };

      const lines = normalized.split('\n');
      let explicitKey = '';
      let explicitShapeKey = '';
      let capo = 0;
      let bpm = 0;

      const extractBpmInline = (str) => {
        const s = String(str || '');
        const m1 = s.match(/(?:\bbpm|andamento|tempo|velocidade)\s*[:=\-–]?\s*(\d{2,3})\b/i);
        const m2 = s.match(/\b(\d{2,3})\s*bpm\b/i);
        const m3 = s.match(/♩\s*=\s*(\d{2,3})\b/);
        const raw = (m1 && m1[1]) || (m2 && m2[1]) || (m3 && m3[1]) || '';
        if (!raw) return 0;
        const v = parseInt(raw, 10);
        return (v >= 30 && v <= 240) ? v : 0;
      };

      const tryConsumeMetaLine = (trimmed) => {
        // 1) Linha de Tom (com ou sem ':', pode incluir forma dos acordes, capo e/ou BPM na mesma linha)
        const keyMatch = trimmed.match(/^(?:tom(?:\s+original)?|key)\s*(?:[:=\-–]\s*|\s+)([A-Ga-g][#b]?m?)(?:\b|$)/i);
        if (keyMatch) {
          const cand = keyMatch[1][0].toUpperCase() + keyMatch[1].slice(1);
          if (ALL_KEYS.includes(cand)) explicitKey = cand;
          const sk = extractShapeKey(trimmed);
          if (sk) explicitShapeKey = sk;
          const cVal = parseCapoNumberFromLine(trimmed);
          if (cVal !== null) capo = cVal;
          const bVal = extractBpmInline(trimmed);
          if (bVal) bpm = bVal;
          return true;
        }
        // 2) Linha de Capotraste / Capo (pode conter BPM ou forma na mesma linha)
        if (/^(?:sem\s+)?capo(?:traste)?\b/i.test(trimmed)) {
          const cVal = parseCapoNumberFromLine(trimmed);
          if (cVal !== null) capo = cVal;
          const sk = extractShapeKey(trimmed);
          if (sk) explicitShapeKey = sk;
          const bVal = extractBpmInline(trimmed);
          if (bVal) bpm = bVal;
          return true;
        }
        // 3) Linha isolada "(forma dos acordes no tom de X)"
        const standaloneShape = extractShapeKey(trimmed);
        if (standaloneShape && /^\(?\s*forma\s+dos\s+acordes\b/i.test(trimmed)) {
          explicitShapeKey = standaloneShape;
          return true;
        }
        // 4) Linha de Afinação ou BPM no cabeçalho (aceita "BPM: 94", "BPM 94", "94 BPM", "♩ = 94")
        if (/^(?:afina[çc][ãa]o|tuning)\s*:/i.test(trimmed)) {
          return true;
        }
        if (/^(?:(?:bpm|andamento|tempo|velocidade)\s*[:=\-–]?\s*\d{2,3}|\d{2,3}\s*bpm|♩\s*=\s*\d{2,3})\b/i.test(trimmed)) {
          const bVal = extractBpmInline(trimmed);
          if (bVal) bpm = bVal;
          return true;
        }
        // 5) Linha combinada de metadados (ex: "Artista · Tom: G · Capo 2ª · 94 BPM")
        if (/[·|•]/.test(trimmed) && /(?:\btom\s*:|\bcapo(?:traste)?\b|\b\d{2,3}\s*bpm\b|\bbpm\s*[:=]?\s*\d{2,3}\b)/i.test(trimmed)) {
          const kmInline = trimmed.match(/\btom(?:\s+original)?\s*:\s*([A-Ga-g][#b]?m?)\b/i);
          if (kmInline && kmInline[1]) {
            const cand = kmInline[1][0].toUpperCase() + kmInline[1].slice(1);
            if (ALL_KEYS.includes(cand)) explicitKey = cand;
          }
          const sk = extractShapeKey(trimmed);
          if (sk) explicitShapeKey = sk;
          const cVal = parseCapoNumberFromLine(trimmed);
          if (cVal !== null) capo = cVal;
          const bVal = extractBpmInline(trimmed);
          if (bVal) bpm = bVal;
          return true;
        }
        return false;
      };

      // Passo 1: procura metadados (Tom / Capo / Afinação / BPM) antes do início real da cifra.
      // Tudo o que vier acima da última linha de metadado é cabeçalho do site (título, cantor, UI) e é descartado.
      let lastMetaIdx = -1;
      let scanned = 0;
      for (let i = 0; i < lines.length && scanned < 30; i++) {
        const trimmed = lines[i].trim();
        if (!trimmed) continue;
        if (tryConsumeMetaLine(trimmed)) {
          lastMetaIdx = i;
          scanned++;
          continue;
        }
        // Caso "Tom:" esteja em uma linha e o acorde do tom (ex.: "G") na linha seguinte
        if (/^(?:tom(?:\s+original)?|key)\s*:?\s*$/i.test(trimmed)) {
          let nextIdx = i + 1;
          while (nextIdx < lines.length && !lines[nextIdx].trim()) nextIdx++;
          if (nextIdx < lines.length) {
            const nextTrim = lines[nextIdx].trim();
            const km = nextTrim.match(/^([A-Ga-g][#b]?m?)(?:\s|$|\()/);
            if (km && km[1]) {
              const cand = km[1][0].toUpperCase() + km[1].slice(1);
              if (ALL_KEYS.includes(cand)) explicitKey = cand;
              const sk = extractShapeKey(nextTrim);
              if (sk) explicitShapeKey = sk;
              const cVal = parseCapoNumberFromLine(nextTrim);
              if (cVal !== null) capo = cVal;
              lastMetaIdx = nextIdx;
              i = nextIdx;
              scanned++;
              continue;
            }
          }
          lastMetaIdx = i;
          scanned++;
          continue;
        }
        if (isRealCifraLine(lines[i], trimmed)) break;
        scanned++;
      }

      let idx = lastMetaIdx !== -1 ? lastMetaIdx + 1 : 0;

      // Localiza a primeira linha real da cifra após `idx` (seção, acorde ou tab)
      let firstCifraIdx = -1;
      let firstCifraIsSection = false;
      let lookNonEmpty = 0;
      for (let i = idx; i < lines.length && lookNonEmpty < 10; i++) {
        const t = lines[i].trim();
        if (!t) continue;
        if (isRealCifraLine(lines[i], t)) {
          firstCifraIdx = i;
          firstCifraIsSection = isSectionStart(t);
          break;
        }
        lookNonEmpty++;
      }

      // Passo 2: limpa título, cantor e ruído de cabeçalho restantes antes da cifra
      let nonEmptySkipped = 0;
      while (idx < lines.length && nonEmptySkipped < 12) {
        const rawLine = lines[idx];
        const trimmed = rawLine.trim();
        if (!trimmed) {
          idx++;
          continue;
        }
        if (isRealCifraLine(rawLine, trimmed)) break;
        if (tryConsumeMetaLine(trimmed) || matchesTitleOrArtistLine(trimmed) || isUiNoiseHeader(trimmed)) {
          idx++;
          nonEmptySkipped++;
          continue;
        }
        // Linhas curtas de cabeçalho (título/cantor que diferem do esperado) logo acima de [Intro]/[Primeira Parte] ou separadas antes do 1º acorde
        if (firstCifraIdx !== -1 && idx < firstCifraIdx) {
          let remNonEmpty = 0;
          let hasBlankBeforeCifra = false;
          for (let k = idx; k < firstCifraIdx; k++) {
            if (!lines[k].trim()) hasBlankBeforeCifra = true;
            else remNonEmpty++;
          }
          if (firstCifraIsSection && remNonEmpty <= 5) {
            idx++;
            nonEmptySkipped++;
            continue;
          }
          if (!firstCifraIsSection && remNonEmpty <= 3 && trimmed.length <= 75 && (hasBlankBeforeCifra || !/[?!,;.]/.test(trimmed))) {
            idx++;
            nonEmptySkipped++;
            continue;
          }
        }
        break;
      }

      while (idx < lines.length && !lines[idx].trim()) {
        idx++;
      }

      const bodyLines = lines.slice(idx);
      const cleanedBody = bodyLines.length ? bodyLines.join('\n') : '';
      return {
        content: cleanedBody,
        explicitKey,
        explicitShapeKey,
        capo,
        bpm
      };
    }

    function openImportedCifraPreview(data) {
      ++onlineCifraLoadReqId;
      if ($('online-paste-empty-box')) $('online-paste-empty-box').classList.add('view-hidden');
      const saveBtn = $('btn-save-online-song');
      if (saveBtn) saveBtn.disabled = false;
      const statusEl = $('online-status-msg');
      const rawLoadedTitle = (data && data.title) || 'Nova cifra';
      const loadedTitle = (typeof cleanSongTitleText === 'function' ? cleanSongTitleText(rawLoadedTitle) : rawLoadedTitle) || rawLoadedTitle;
      const loadedArtist = (data && data.artist) ? String(data.artist).trim() : '';
      const rawContent = normalizePastedCifraText((data && data.content) ? data.content : '');
      const parsed = parsePastedCifraHeader(rawContent, loadedTitle, loadedArtist);
      let content = parsed.content || rawContent;

      const detectedCapo = (data && Number.isFinite(Number(data.capo)) && Number(data.capo) > 0)
        ? Math.min(12, Math.round(Number(data.capo)))
        : Math.max(0, Math.min(12, Number(parsed.capo || 0)));

      const chordsKey = detectKeyFromContent(content);
      const explicitKey = (data && data.key) || parsed.explicitKey || '';
      let resolvedKey = ALL_KEYS.includes(explicitKey) ? explicitKey : chordsKey;

      if (detectedCapo > 0) {
        const shapeKeyFromHeader = parsed.explicitShapeKey || '';
        const soundingKey = shapeKeyFromHeader
          ? (ALL_KEYS.includes(explicitKey) ? explicitKey : transposeKeyName(shapeKeyFromHeader, detectedCapo))
          : (ALL_KEYS.includes(explicitKey) && parseKeyRoot(transposeKeyName(explicitKey, -detectedCapo)).idx === parseKeyRoot(chordsKey).idx
              ? explicitKey
              : transposeKeyName(chordsKey, detectedCapo));
        resolvedKey = ALL_KEYS.includes(soundingKey) ? soundingKey : transposeKeyName(chordsKey, detectedCapo);
        content = transposeContent(content, detectedCapo, resolvedKey);
      }

      const loadedStyle = resolveSongStyle(
        (data && data.style) || '',
        loadedArtist,
        loadedTitle
      );
      const loadedCover = (data && data.cover) ||
        (typeof lookupSearchSongCover === 'function' ? lookupSearchSongCover({ title: loadedTitle, artist: loadedArtist }) : '') ||
        (typeof _lookupCachedSongCoverUrl === 'function' ? _lookupCachedSongCoverUrl({ title: loadedTitle, artist: loadedArtist }) : '') || '';
      const rawBpm = Number((data && data.bpm) || parsed.bpm || 0);
      let resolvedBpm = (Number.isFinite(rawBpm) && rawBpm >= 30 && rawBpm <= 240) ? Math.round(rawBpm) : 0;
      if (!resolvedBpm && typeof extractBpmFromText === 'function') {
        resolvedBpm = extractBpmFromText(content);
      }

      const item = {
        title: loadedTitle,
        artist: loadedArtist,
        style: loadedStyle,
        cover: loadedCover,
        key: resolvedKey,
        originalKey: resolvedKey,
        bpm: resolvedBpm || 0,
        duration: '',
        capo: detectedCapo,
        originalCapo: detectedCapo,
        hideTabs: false,
        hideIntro: false,
        showChordDiagrams: true,
        source: (data && data.source) || 'Importado',
        url: '',
        versions: [],
        activeVersionType: 'main',
        altVersions: {
          main: {
            label: 'Principal',
            url: '',
            key: resolvedKey,
            bpm: resolvedBpm || 0,
            content
          }
        },
        awaitingPaste: false,
        content,
        originalContent: content,
        _companionPromise: null
      };

      state.selectedOnlineSong = item;
      if ($('online-prev-title')) $('online-prev-title').textContent = item.title;
      if ($('online-prev-artist')) {
        $('online-prev-artist').textContent = `${item.artist || 'Artista não informado'} · ${item.key}${detectedCapo > 0 ? ` · Capo ${detectedCapo}ª` : ''}${item.bpm ? ` · ${item.bpm} BPM` : ''}`;
      }
      populateOnlinePlaylistSelect();
      renderOnlineVersions([], item);
      const scrollEl = $('online-prev-scroll');
      if (scrollEl) scrollEl.scrollTop = 0;
      openOnlinePreviewModal();
      syncOnlinePreviewViewport();
      renderOnlinePreviewContent();
      requestAnimationFrame(() => {
        syncOnlinePreviewViewport();
        if (typeof syncChordDiagramsFadeMask === 'function') syncChordDiagramsFadeMask($('online-prev-diagrams'));
      });
      if (saveBtn) saveBtn.disabled = !String(content || '').trim();
      if (statusEl) statusEl.textContent = 'Arquivo importado. Revise, edite se quiser e toque em Salvar.';
    }

    function syncOnlinePreviewArtistField() {
      const artistSpan = $('online-prev-artist');
      const artistInp = $('online-prev-artist-input');
      if (!artistSpan || !artistInp) return;
      const hasArtist = !!(onlinePreviewSong && String(onlinePreviewSong.artist || '').trim());
      if (hasArtist) {
        artistSpan.classList.remove('view-hidden');
        artistInp.classList.add('view-hidden');
        artistInp.value = onlinePreviewSong.artist;
      } else {
        artistSpan.classList.add('view-hidden');
        artistInp.classList.remove('view-hidden');
        artistInp.value = '';
      }
    }

    function openEmptyPasteCifraPreview() {
      ++onlineCifraLoadReqId;
      onlinePreviewSong = {
        title: 'Colar cifra',
        artist: '',
        style: '',
        key: 'C',
        capo: 0,
        bpm: 0,
        cover: '',
        content: '',
        baseContent: '',
        baseKey: 'C',
        transposeSteps: 0,
        stripTabs: false,
        stripIntro: false,
        hideDiagrams: false
      };
      if ($('online-prev-title')) $('online-prev-title').textContent = 'Colar cifra';
      if ($('online-prev-artist')) $('online-prev-artist').textContent = '';
      if ($('online-prev-cover')) $('online-prev-cover').classList.add('view-hidden');
      if ($('online-versions-bar')) $('online-versions-bar').classList.add('view-hidden');
      if ($('online-prev-diagrams')) $('online-prev-diagrams').classList.add('view-hidden');
      if ($('online-prev-meta-bar')) $('online-prev-meta-bar').classList.add('view-hidden');
      if ($('online-prev-content')) $('online-prev-content').innerHTML = '';
      if ($('online-paste-empty-box')) $('online-paste-empty-box').classList.remove('view-hidden');
      if ($('online-paste-direct-pill')) {
        $('online-paste-direct-pill').value = '';
        $('online-paste-direct-pill').classList.add('view-hidden');
      }
      if ($('btn-save-online-song')) $('btn-save-online-song').disabled = true;
      syncOnlinePreviewArtistField();
      const modal = $('online-preview-modal');
      if (modal) {
        const wasHidden = modal.classList.contains('view-hidden');
        modal.classList.remove('view-hidden');
        if (wasHidden && typeof pushNav === 'function') pushNav('online-preview-modal');
      }
    }

    function openPasteMetaSheet(missingTitle, missingArtist) {
      const ov = $('paste-meta-sheet-overlay');
      const titleField = $('paste-meta-title-field');
      const artistField = $('paste-meta-artist-field');
      const titleInp = $('paste-meta-title-inp');
      const artistInp = $('paste-meta-artist-inp');
      if (!ov || !titleInp || !artistInp) return;

      const curTitle = (onlinePreviewSong && onlinePreviewSong.title && onlinePreviewSong.title !== 'Nova cifra' && onlinePreviewSong.title !== 'Colar cifra')
        ? onlinePreviewSong.title
        : '';
      const curArtist = (onlinePreviewSong && onlinePreviewSong.artist) ? onlinePreviewSong.artist : '';

      titleInp.value = curTitle;
      artistInp.value = curArtist;
      if (titleField) titleField.classList.toggle('view-hidden', !missingTitle);
      if (artistField) artistField.classList.toggle('view-hidden', !missingArtist);

      ov.classList.remove('view-hidden');
      setTimeout(() => {
        if (missingTitle) titleInp.focus();
        else if (missingArtist) artistInp.focus();
      }, 80);
    }

    function closePasteMetaSheet() {
      const ov = $('paste-meta-sheet-overlay');
      if (ov) ov.classList.add('view-hidden');
    }

    function confirmPasteMetaSheet() {
      const titleInp = $('paste-meta-title-inp');
      const artistInp = $('paste-meta-artist-inp');
      const nextTitle = titleInp ? titleInp.value.trim() : '';
      const nextArtist = artistInp ? artistInp.value.trim() : '';
      if (onlinePreviewSong) {
        if (nextTitle) {
          onlinePreviewSong.title = nextTitle;
          if ($('online-prev-title')) $('online-prev-title').textContent = nextTitle;
        }
        if (nextArtist) {
          onlinePreviewSong.artist = nextArtist;
          if ($('online-prev-artist')) $('online-prev-artist').textContent = nextArtist;
        }
        if (typeof resolveSongStyle === 'function' && !onlinePreviewSong.style) {
          onlinePreviewSong.style = resolveSongStyle('', onlinePreviewSong.artist, onlinePreviewSong.title);
        }
      }
      syncOnlinePreviewArtistField();
      closePasteMetaSheet();
    }

    if ($('btn-paste-meta-confirm')) $('btn-paste-meta-confirm').addEventListener('click', confirmPasteMetaSheet);
    if ($('btn-close-paste-meta-sheet')) $('btn-close-paste-meta-sheet').addEventListener('click', closePasteMetaSheet);
    if ($('paste-meta-sheet-overlay')) {
      $('paste-meta-sheet-overlay').addEventListener('click', (e) => {
        if (e.target === $('paste-meta-sheet-overlay')) closePasteMetaSheet();
      });
    }
    ['paste-meta-title-inp', 'paste-meta-artist-inp'].forEach(id => {
      const el = $(id);
      if (el) {
        el.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            if (id === 'paste-meta-title-inp' && $('paste-meta-artist-field') && !$('paste-meta-artist-field').classList.contains('view-hidden')) {
              $('paste-meta-artist-inp').focus();
            } else {
              confirmPasteMetaSheet();
            }
          }
        });
      }
    });

    function extractPastedTitleArtist(rawText) {
      const lines = String(rawText || '').split(/\r?\n/).map(l => l.trim());
      const headerCandidates = [];
      for (let i = 0; i < lines.length && headerCandidates.length < 2; i++) {
        const l = lines[i];
        if (!l) {
          if (headerCandidates.length > 0) break;
          continue;
        }
        // Para ao encontrar seção [Intro]/[Verso], metadados ou linha de acordes
        if (/^\[.*\]$/.test(l)) break;
        if (typeof isChordLine === 'function' && isChordLine(l)) break;
        if (/^(tom|capo|capotraste|afina[çc][ãa]o|cifra\s*club|vers[ãa]o)\b/i.test(l)) continue;
        if (l.length > 80) break;
        headerCandidates.push(l);
      }
      let title = '';
      let artist = '';
      if (headerCandidates.length >= 1) {
        const parts = headerCandidates[0].split(/\s+[-–—]\s+/);
        if (parts.length >= 2) {
          title = parts[0].trim();
          artist = parts.slice(1).join(' - ').trim();
        } else {
          title = headerCandidates[0];
          if (headerCandidates.length >= 2) {
            artist = headerCandidates[1];
          }
        }
      }
      return { title, artist };
    }

    function applyRawPastedCifraText(rawText) {
      const content = String(rawText || '').trim();
      if (!content) {
        showToast('Nenhuma cifra encontrada na área de transferência.', 'info');
        return;
      }
      const extracted = extractPastedTitleArtist(content);
      const title = extracted.title;
      const artist = extracted.artist || (($('online-prev-artist-input') && $('online-prev-artist-input').value.trim()) || '');

      if ($('online-paste-empty-box')) $('online-paste-empty-box').classList.add('view-hidden');
      if ($('btn-save-online-song')) $('btn-save-online-song').disabled = false;
      openImportedCifraPreview({
        title: title || 'Nova cifra',
        artist: artist || '',
        content
      });
      syncOnlinePreviewArtistField();

      const missingTitle = !title;
      const missingArtist = !artist;
      if (missingTitle || missingArtist) {
        openPasteMetaSheet(missingTitle, missingArtist);
      }
    }

    if ($('btn-online-center-paste')) {
      $('btn-online-center-paste').addEventListener('click', async () => {
        let clip = '';
        let permError = false;
        const isNativeCap = !!(window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform());
        if (isNativeCap && window.Capacitor.Plugins && window.Capacitor.Plugins.Clipboard && typeof window.Capacitor.Plugins.Clipboard.read === 'function') {
          try {
            const res = await window.Capacitor.Plugins.Clipboard.read();
            if (res && res.value) clip = String(res.value);
          } catch (_) {
            permError = true;
          }
        } else if (navigator.clipboard && typeof navigator.clipboard.readText === 'function') {
          // Chama readText() diretamente no clique do usuário para disparar o pedido nativo de permissão "Colar" do navegador
          try {
            clip = await navigator.clipboard.readText();
          } catch (_) {
            permError = true;
          }
        } else {
          permError = true;
        }
        if (!clip) {
          try {
            const tmp = document.createElement('textarea');
            tmp.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;';
            document.body.appendChild(tmp);
            tmp.focus();
            document.execCommand('paste');
            clip = tmp.value || '';
            tmp.remove();
          } catch (_) {}
        }
        if (clip && clip.trim()) {
          applyRawPastedCifraText(clip);
        } else if (permError) {
          const pill = $('online-paste-direct-pill');
          if (pill) {
            pill.value = '';
            pill.classList.remove('view-hidden');
            pill.focus();
            showToast('Toque na cifra copiada no teclado (ou segure e clique em Colar).', 'info');
          }
        } else {
          showToast('Nenhuma cifra encontrada na área de transferência.', 'info');
        }
      });
    }
    if ($('online-paste-direct-pill')) {
      const handlePillPaste = () => {
        const pill = $('online-paste-direct-pill');
        if (!pill) return;
        const txt = pill.value || '';
        if (txt.trim()) {
          pill.blur();
          pill.value = '';
          pill.classList.add('view-hidden');
          applyRawPastedCifraText(txt);
        }
      };
      $('online-paste-direct-pill').addEventListener('paste', () => setTimeout(handlePillPaste, 20));
      $('online-paste-direct-pill').addEventListener('input', () => {
        const v = $('online-paste-direct-pill').value || '';
        if (v.includes('\n') || v.length >= 25) handlePillPaste();
      });
    }
    window.addEventListener('paste', (e) => {
      const box = $('online-paste-empty-box');
      if (!box || box.classList.contains('view-hidden')) return;
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      const text = e.clipboardData ? e.clipboardData.getData('text/plain') : '';
      if (text && text.trim()) {
        e.preventDefault();
        applyRawPastedCifraText(text);
      }
    });
    if ($('online-prev-artist-input')) {
      $('online-prev-artist-input').addEventListener('input', (e) => {
        if (onlinePreviewSong) {
          onlinePreviewSong.artist = e.target.value.trim();
        }
      });
    }

    window.openImportedCifraPreview = openImportedCifraPreview;
    window.openEmptyPasteCifraPreview = openEmptyPasteCifraPreview;

    function loadOnlineCifraByUrl(url, fallbackMeta) {
      ++onlineCifraLoadReqId;
      const statusEl = $('online-status-msg');
      const saveBtn = $('btn-save-online-song');
      const previewEl = $('online-prev-content');
      const hasMeta = !!(fallbackMeta && (fallbackMeta.title || fallbackMeta.artist));
      if (!hasMeta && /^https?:\/\//i.test(String(url || '').trim())) {
        showToast('Copie a cifra completa e tente de novo', 'error');
        return;
      }

      const rawTitle = (fallbackMeta && fallbackMeta.title) || 'Nova cifra';
      const finalTitle = (typeof cleanSongTitleText === 'function' ? cleanSongTitleText(rawTitle) : rawTitle) || rawTitle;
      const finalArtist = (fallbackMeta && fallbackMeta.artist) || '';
      const resolvedStyle = resolveSongStyle(
        (fallbackMeta && fallbackMeta.style) || '',
        finalArtist,
        finalTitle
      );
      const resolvedCover = (fallbackMeta && fallbackMeta.cover) ||
        (typeof lookupSearchSongCover === 'function' ? lookupSearchSongCover({ title: finalTitle, artist: finalArtist }) : '') ||
        (typeof _lookupCachedSongCoverUrl === 'function' ? _lookupCachedSongCoverUrl({ title: finalTitle, artist: finalArtist }) : '');

      // 1) No mesmo toque, de forma síncrona (para não ser bloqueado), abre busca no Google em nova aba.
      const cleanArtistForQuery = (finalArtist && finalArtist !== 'Artista não informado') ? finalArtist : '';
      const googleQuery = `${finalTitle} ${cleanArtistForQuery} cifra`.replace(/\s+/g, ' ').trim();
      const googleUrl = 'https://www.google.com/search?q=' + encodeURIComponent(googleQuery);
      window.open(googleUrl, '_blank', 'noopener,noreferrer');

      const applyLoadedData = (data) => {
        const rawLoadedTitle = (data && data.title) || finalTitle || 'Cifra Online';
        const loadedTitle = (typeof cleanSongTitleText === 'function' ? cleanSongTitleText(rawLoadedTitle) : rawLoadedTitle) || rawLoadedTitle;
        const loadedArtist = (data && data.artist) || finalArtist || '';
        const parsed = parsePastedCifraHeader(data && data.content ? data.content : '', loadedTitle, loadedArtist);
        let content = parsed.content;
        const detectedCapo = (data && Number.isFinite(Number(data.capo)) && Number(data.capo) > 0)
          ? Math.min(12, Math.round(Number(data.capo)))
          : Math.max(0, Math.min(12, Number(parsed.capo || 0)));

        const chordsKey = detectKeyFromContent(content);
        const explicitKey = (data && data.key) || parsed.explicitKey || '';
        let resolvedKey = ALL_KEYS.includes(explicitKey) ? explicitKey : chordsKey;

        if (detectedCapo > 0) {
          // No padrão do app, song.content fica no tom real (soando) e o leitor transpõe por -capo ao exibir.
          // Como cifras coladas com capo trazem as formas tocadas, ajustamos para manter as formas idênticas na tela.
          const shapeKeyFromHeader = parsed.explicitShapeKey || '';
          const soundingKey = shapeKeyFromHeader
            ? (ALL_KEYS.includes(explicitKey) ? explicitKey : transposeKeyName(shapeKeyFromHeader, detectedCapo))
            : (ALL_KEYS.includes(explicitKey) && parseKeyRoot(transposeKeyName(explicitKey, -detectedCapo)).idx === parseKeyRoot(chordsKey).idx
                ? explicitKey
                : transposeKeyName(chordsKey, detectedCapo));
          resolvedKey = ALL_KEYS.includes(soundingKey) ? soundingKey : transposeKeyName(chordsKey, detectedCapo);
          content = transposeContent(content, detectedCapo, resolvedKey);
        }

        const loadedStyle = resolveSongStyle(
          (data && data.style) || resolvedStyle || '',
          loadedArtist,
          loadedTitle
        );
        const loadedCover = (data && data.cover) || resolvedCover || '';
        const rawBpm = Number((data && data.bpm) || parsed.bpm || 0);
        let resolvedBpm = (Number.isFinite(rawBpm) && rawBpm >= 30 && rawBpm <= 240) ? Math.round(rawBpm) : 0;
        if (!resolvedBpm && typeof extractBpmFromText === 'function') {
          resolvedBpm = extractBpmFromText(content);
        }
        if (!resolvedBpm && typeof estimateFallbackBpmByStyle === 'function') {
          resolvedBpm = estimateFallbackBpmByStyle(loadedStyle || (data && data.style) || '');
        }
        const rawDurSec = Number((data && data.duration_sec) || 0);
        const resolvedDurStr = (Number.isFinite(rawDurSec) && rawDurSec >= 30 && rawDurSec <= 1800)
          ? `${Math.floor(rawDurSec / 60)}:${String(Math.round(rawDurSec) % 60).padStart(2, '0')}`
          : '';
        const item = {
          title: loadedTitle,
          artist: loadedArtist,
          style: loadedStyle,
          cover: loadedCover,
          key: resolvedKey,
          originalKey: resolvedKey,
          bpm: resolvedBpm || 0,
          duration: resolvedDurStr || '',
          capo: detectedCapo,
          originalCapo: detectedCapo,
          hideTabs: false,
          hideIntro: false,
          showChordDiagrams: true,
          source: (data && data.source) || 'Colada',
          url: '',
          versions: [],
          activeVersionType: 'main',
          altVersions: {
            main: {
              label: 'Principal',
              url: '',
              key: resolvedKey,
              bpm: resolvedBpm || 0,
              content
            }
          },
          awaitingPaste: false,
          content,
          originalContent: content,
          _companionPromise: null
        };
        state.selectedOnlineSong = item;
        if ($('online-prev-title')) $('online-prev-title').textContent = item.title;
        if ($('online-prev-artist')) $('online-prev-artist').textContent = `${item.artist || 'Artista não informado'} · ${item.key}${detectedCapo > 0 ? ` · Capo ${detectedCapo}ª` : ''}${item.bpm ? ` · ${item.bpm} BPM` : ''}`;
        populateOnlinePlaylistSelect();
        renderOnlineVersions([], item);
        const scrollEl = $('online-prev-scroll');
        if (scrollEl) scrollEl.scrollTop = 0;
        syncOnlinePreviewViewport();
        renderOnlinePreviewContent();
        requestAnimationFrame(() => {
          syncOnlinePreviewViewport();
          if (typeof syncChordDiagramsFadeMask === 'function') syncChordDiagramsFadeMask($('online-prev-diagrams'));
        });
        if (saveBtn) saveBtn.disabled = false;
        if (statusEl) statusEl.textContent = 'Cifra colada com sucesso. Revise, edite se quiser e toque em Salvar.';
      };

      // 2) Abre imediatamente a tela de salvar (#online-preview-modal) em modo "Colar cifra", com Salvar desativado.
      const pendingItem = {
        title: finalTitle,
        artist: finalArtist,
        style: resolvedStyle,
        cover: resolvedCover || '',
        key: 'C',
        originalKey: 'C',
        bpm: 0,
        duration: '',
        capo: 0,
        originalCapo: 0,
        hideTabs: false,
        hideIntro: false,
        showChordDiagrams: true,
        source: 'Colada',
        url: '',
        versions: [],
        activeVersionType: 'main',
        altVersions: {},
        awaitingPaste: true,
        content: '',
        originalContent: '',
        _companionPromise: null
      };

      state.selectedOnlineSong = pendingItem;
      populateOnlinePlaylistSelect();
      renderOnlineVersions([], pendingItem);

      if (saveBtn) saveBtn.disabled = true;
      if ($('online-prev-title')) $('online-prev-title').textContent = pendingItem.title;
      if ($('online-prev-artist')) $('online-prev-artist').textContent = `${pendingItem.artist || 'Artista não informado'} · ${resolvedStyle}`;
      if ($('online-prev-diagrams')) {
        $('online-prev-diagrams').innerHTML = '';
        $('online-prev-diagrams').classList.add('view-hidden');
      }

      if (previewEl) {
        const cleanCover = (pendingItem.cover && /^https?:\/\//i.test(pendingItem.cover)) ? pendingItem.cover : '';
        const noteSvg = '<svg class="ico-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>';
        const clipSvg = '<svg class="ico-svg" viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="2" width="8" height="4" rx="1" ry="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/></svg>';
        const coverHtml = cleanCover
          ? `<div class="online-paste-cover"><img src="${escapeHtml(cleanCover)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.remove()" /></div>`
          : `<div class="online-paste-cover">${noteSvg}</div>`;
        const plOptions = [
          `<option value="">Apenas no repertório (${escapeHtml(resolvedStyle)})</option>`,
          ...state.playlists.map(pl => `<option value="${escapeHtml(pl.id)}"${pl.id === onlineSelectedPlaylistId ? ' selected' : ''}>${escapeHtml(pl.name)}</option>`)
        ].join('');

        previewEl.innerHTML = `
          <div class="online-paste-stage">
            <div class="online-paste-song-card">
              ${coverHtml}
              <div class="online-paste-meta">
                <strong>${escapeHtml(pendingItem.title)}</strong>
                <span>${escapeHtml(pendingItem.artist || 'Artista não informado')}</span>
                <span class="online-paste-style-badge">${escapeHtml(resolvedStyle)}</span>
              </div>
            </div>

            <div class="online-paste-field">
              <label for="online-paste-playlist-select">Setlist para salvar</label>
              <select id="online-paste-playlist-select" class="online-paste-select">${plOptions}</select>
            </div>

            <button type="button" class="btn-primary online-paste-big-btn" id="btn-online-paste-cifra">
              ${clipSvg}
              <span>Colar cifra</span>
            </button>

            <div id="online-paste-hint" class="online-paste-hint">
              Copie a cifra na aba aberta, feche no X e toque em "Colar cifra".
            </div>

            <div id="online-paste-manual-wrap" class="online-paste-manual-wrap view-hidden">
              <textarea id="online-paste-manual-textarea" class="online-paste-manual-textarea" placeholder="Cole a cifra completa aqui..." spellcheck="false" autocapitalize="off" autocomplete="off" wrap="off"></textarea>
              <button type="button" class="btn-primary online-paste-big-btn" id="btn-online-apply-manual-paste">Usar cifra colada</button>
            </div>
          </div>
        `;

        const plSelect = $('online-paste-playlist-select');
        if (plSelect) {
          plSelect.value = onlineSelectedPlaylistId || '';
          plSelect.addEventListener('change', () => {
            onlineSelectedPlaylistId = plSelect.value || '';
            try { localStorage.setItem(LAST_ONLINE_PLAYLIST_KEY, onlineSelectedPlaylistId); } catch (err) {}
            syncOnlinePlaylistTriggerUI();
          });
        }

        const hintEl = $('online-paste-hint');
        const manualWrap = $('online-paste-manual-wrap');
        const manualTextarea = $('online-paste-manual-textarea');

        const setHint = (msg, isError) => {
          if (!hintEl) return;
          hintEl.textContent = msg;
          hintEl.classList.toggle('is-error', !!isError);
        };

        const showManualFallback = (msg) => {
          setHint(msg || 'Cole a cifra manualmente no campo abaixo:', false);
          if (manualWrap) manualWrap.classList.remove('view-hidden');
          if (manualTextarea) manualTextarea.focus();
        };

        const processPastedText = (rawText) => {
          const normalized = normalizePastedCifraText(rawText);
          if (!normalized.trim() || isOnlyUrlText(normalized)) {
            setHint('Copie a cifra completa e tente de novo', true);
            showToast('Copie a cifra completa e tente de novo', 'error');
            return false;
          }
          const previewParsed = parsePastedCifraHeader(normalized, pendingItem.title, pendingItem.artist);
          if (!previewParsed.content.trim() || isOnlyUrlText(previewParsed.content)) {
            setHint('Copie a cifra completa e tente de novo', true);
            showToast('Copie a cifra completa e tente de novo', 'error');
            return false;
          }
          applyLoadedData({
            title: pendingItem.title,
            artist: pendingItem.artist,
            style: pendingItem.style,
            cover: pendingItem.cover,
            source: 'Colada',
            content: normalized
          });
          return true;
        };

        const pasteBtn = $('btn-online-paste-cifra');
        if (pasteBtn) {
          pasteBtn.addEventListener('click', async () => {
            if (!navigator.clipboard || typeof navigator.clipboard.readText !== 'function') {
              showManualFallback('Permissão de área de transferência indisponível. Cole a cifra manualmente abaixo:');
              return;
            }
            try {
              const clipText = await navigator.clipboard.readText();
              processPastedText(clipText);
            } catch (err) {
              showManualFallback('Não foi possível ler a área de transferência. Cole a cifra manualmente abaixo:');
            }
          });
        }

        const applyManualBtn = $('btn-online-apply-manual-paste');
        if (applyManualBtn && manualTextarea) {
          applyManualBtn.addEventListener('click', () => {
            processPastedText(manualTextarea.value);
          });
        }
      }

      if (statusEl) statusEl.textContent = 'Copie a cifra na aba aberta e toque em "Colar cifra".';
      openOnlinePreviewModal();
    }

    function renderOnlineList(items, isRemote) {
      onlineResultsCache = items;
      const el = $('online-results-list');
      if (!items.length) {
        el.innerHTML = `<div class="empty-state" style="padding:20px;">Nenhum resultado encontrado. Tente outro termo.</div>`;
        return;
      }
      el.innerHTML = items.map((item, idx) => `
        <div class="online-item" data-online-idx="${idx}">
          <div>
            <strong>${escapeHtml(item.title)}</strong>
            <div style="font-size:0.82rem;color:var(--text-muted);">${escapeHtml(item.artist)}</div>
          </div>
        </div>
      `).join('');

      el.querySelectorAll('[data-online-idx]').forEach(row => {
        row.addEventListener('click', () => {
          const item = onlineResultsCache[parseInt(row.dataset.onlineIdx, 10)];
          if (!item) return;
          if (isRemote && item.url) {
            loadOnlineCifraByUrl(item.url, item);
          } else {
            if (typeof item.showChordDiagrams !== 'boolean') item.showChordDiagrams = true;
            state.selectedOnlineSong = item;
            $('online-prev-title').textContent = item.title;
            $('online-prev-artist').textContent = '— ' + item.artist;
            populateOnlinePlaylistSelect();
            renderOnlineVersions([], item);
            renderOnlinePreviewContent();
            openOnlinePreviewModal();
          }
        });
      });
    }

    let onlineTopCache = null;
    let onlineSuggestItems = [];
    let onlineSuggestActiveIdx = -1;
    let onlineSuggestTimer = null;
    let onlineSuggestAbort = null;

    function hideOnlineSuggestions() {
      const box = $('online-suggest-box');
      if (box) {
        box.classList.add('view-hidden');
        box.innerHTML = '';
      }
      onlineSuggestItems = [];
      onlineSuggestActiveIdx = -1;
    }

    function highlightMatchHtml(text, query) {
      const safe = escapeHtml(text || '');
      const q = (query || '').trim();
      if (!q) return safe;
      const escQ = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      try {
        return safe.replace(new RegExp(`(${escQ})`, 'ig'), '<mark>$1</mark>');
      } catch (e) {
        return safe;
      }
    }

    function renderOnlineSuggestions(items, query) {
      const box = $('online-suggest-box');
      if (!box) return;
      onlineSuggestItems = Array.isArray(items) ? items : [];
      onlineSuggestActiveIdx = -1;
      if (!onlineSuggestItems.length) {
        box.classList.add('view-hidden');
        box.innerHTML = '';
        return;
      }
      box.innerHTML = onlineSuggestItems.map((it, idx) => {
        const isArtist = it.type === 'artist';
        const ico = isArtist
          ? '<svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="22"/></svg>'
          : '<svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>';
        const badge = isArtist ? 'Cantor' : 'Música';
        return `
          <button type="button" class="online-suggest-item" role="option" data-sug-idx="${idx}">
            <div class="online-suggest-left">
              <span class="online-suggest-ico" aria-hidden="true">${ico}</span>
              <div class="online-suggest-text">
                <div class="online-suggest-main">${highlightMatchHtml(it.label, query)}</div>
                ${it.sub && !isArtist ? `<div class="online-suggest-sub">${escapeHtml(it.sub)}</div>` : ''}
              </div>
            </div>
            <span class="online-suggest-badge">${badge}</span>
          </button>
        `;
      }).join('');
      box.classList.remove('view-hidden');

      box.querySelectorAll('[data-sug-idx]').forEach(btn => {
        btn.addEventListener('mousedown', (ev) => {
          ev.preventDefault();
          const i = parseInt(btn.dataset.sugIdx, 10);
          selectOnlineSuggestion(i);
        });
      });
    }

    function selectOnlineSuggestion(idx) {
      const it = onlineSuggestItems[idx];
      if (!it) return;
      $('online-search-input').value = it.query || it.label || '';
      hideOnlineSuggestions();
      performOnlineSearch();
    }

    function updateActiveSuggestionVisual() {
      const box = $('online-suggest-box');
      if (!box) return;
      box.querySelectorAll('.online-suggest-item').forEach((el, idx) => {
        el.classList.toggle('active', idx === onlineSuggestActiveIdx);
        if (idx === onlineSuggestActiveIdx) el.scrollIntoView({ block: 'nearest' });
      });
    }

    async function fetchOnlineSuggestions(q) {
      const trimmed = (q || '').trim();
      if (trimmed.length < 2 || /^https?:\/\//i.test(trimmed)) {
        hideOnlineSuggestions();
        return;
      }
      if (onlineSuggestAbort) {
        try { onlineSuggestAbort.abort(); } catch (e) {}
      }
      onlineSuggestAbort = new AbortController();
      try {
        const resp = await fetch(`/api/suggest?q=${encodeURIComponent(trimmed)}`, {
          signal: onlineSuggestAbort.signal
        });
        if (!resp.ok) {
          hideOnlineSuggestions();
          return;
        }
        const data = await resp.json();
        if (($('online-search-input').value || '').trim() !== trimmed) return;
        renderOnlineSuggestions(Array.isArray(data.suggestions) ? data.suggestions : [], trimmed);
      } catch (err) {
        if (err && err.name !== 'AbortError') hideOnlineSuggestions();
      }
    }

    async function loadOnlineTopSongs() {
      const statusEl = $('online-status-msg');
      const listEl = $('online-results-list');
      if (Array.isArray(onlineTopCache) && onlineTopCache.length > 0) {
        statusEl.textContent = 'Mais tocadas — clique em uma música para pesquisar e colar a cifra:';
        renderOnlineList(onlineTopCache, true);
        return;
      }
      statusEl.textContent = 'Carregando mais tocadas...';
      listEl.innerHTML = '';
      try {
        const resp = await fetch('/api/top');
        if (!resp.ok) throw new Error('Falha ao carregar mais tocadas');
        const data = await resp.json();
        const results = Array.isArray(data.results) ? data.results : [];
        if (results.length > 0) {
          onlineTopCache = results;
          statusEl.textContent = 'Mais tocadas — clique em uma música para pesquisar e colar a cifra:';
          renderOnlineList(results, true);
        } else {
          statusEl.textContent = 'Digite o nome da música ou cantor acima para pesquisar cifras online.';
          listEl.innerHTML = '';
        }
      } catch (err) {
        statusEl.textContent = 'Digite o nome da música ou cantor acima para pesquisar cifras online.';
        listEl.innerHTML = '';
      }
    }

    async function performOnlineSearch() {
      const q = ($('online-search-input').value || '').trim();
      const statusEl = $('online-status-msg');
      hideOnlineSuggestions();
      $('online-preview-modal').classList.add('view-hidden');

      if (!q) {
        await loadOnlineTopSongs();
        return;
      }

      if (/^https?:\/\//i.test(q)) {
        showToast('Copie a cifra completa e tente de novo', 'error');
        return;
      }

      const btn = $('btn-run-online-search');
      btn.disabled = true;
      btn.textContent = 'Buscando...';
      statusEl.textContent = `Pesquisando "${q}" online...`;

      try {
        const resp = await fetch(`/api/search?q=${encodeURIComponent(q)}`);
        if (!resp.ok) throw new Error('Servidor de busca indisponível');
        const data = await resp.json();
        const results = Array.isArray(data.results) ? data.results : [];
        statusEl.textContent = `${results.length} resultado(s) encontrado(s) online. Clique em uma música para carregar a cifra.`;
        renderOnlineList(results, true);
      } catch (err) {
        statusEl.textContent = 'Não foi possível pesquisar online no momento. Verifique sua conexão e tente novamente.';
        $('online-results-list').innerHTML = '';
      } finally {
        btn.disabled = false;
        btn.textContent = 'Buscar';
      }
    }

    function renderOnlineResults() {
      performOnlineSearch();
    }

    // PWA INSTALL & SERVICE WORKER (desativado no APK nativo para nunca travar atualizações em cache)
    function setupPWA() {
      const isNative = !!(window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform());
      if (isNative) {
        if ('serviceWorker' in navigator) {
          navigator.serviceWorker.getRegistrations().then((regs) => {
            if (!regs || !regs.length) return;
            Promise.all(regs.map((r) => r.unregister())).then(() => {
              if ('caches' in window) {
                caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k)))).finally(() => {
                  if (!sessionStorage.getItem('cm_sw_cleared_v2')) {
                    sessionStorage.setItem('cm_sw_cleared_v2', '1');
                    location.reload();
                  }
                });
              }
            });
          }).catch(() => {});
        }
        return;
      }
      if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
        navigator.serviceWorker.register('./sw.js').catch(() => {});
      }
      window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault();
        state.deferredInstallPrompt = e;
      });
    }

