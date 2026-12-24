    // SONG EDITOR & VISUAL CHORD ADJUSTER
    function openSongModal(songId) {
      state.editingSongId = songId || null;
      state.selectedChordRef = null;
      state.selectedCursor = null;
      const song = songId ? state.songs.find(s => s.id === songId) : null;

      $('song-modal-title').textContent = song ? 'Editar Cifra' : 'Nova Cifra';
      if ($('se-modal-sub')) {
        $('se-modal-sub').textContent = song ? (song.artist || 'Edite dados, tom e acordes') : 'Preencha os dados e a cifra';
      }
      $('ed-title').value = song ? song.title : '';
      $('ed-artist').value = song ? song.artist : '';
      $('ed-style').value = song ? song.style : '';
      const k = song ? (song.key || 'C') : 'C';
      $('ed-key').value = ALL_KEYS.includes(k) ? k : 'C';
      $('ed-trans-select').value = ALL_KEYS.includes(k) ? k : 'C';
      if ($('ed-tuning')) $('ed-tuning').value = (song && song.tuning) ? song.tuning : '';
      if ($('ed-bpm')) $('ed-bpm').value = (song && Number(song.bpm) >= 30) ? String(song.bpm) : '';
      if ($('ed-notes')) $('ed-notes').value = (song && song.notes) ? song.notes : '';
      if ($('ed-duration')) $('ed-duration').value = (song && song.duration) ? song.duration : '';
      if ($('ed-ref-url')) $('ed-ref-url').value = (song && song.refUrl) ? song.refUrl : '';
      $('ed-content').value = song ? song.content : '';

      $('btn-delete-song').classList.toggle('view-hidden', !song);
      switchEditorTab('raw');
      const modal = $('song-modal');
      if (typeof cancelHideAnim === 'function') cancelHideAnim(modal);
      const wasOpen = !!(modal && !modal.classList.contains('view-hidden'));
      if (modal) modal.classList.remove('view-hidden');
      if (!wasOpen) pushNav('song-modal');
    }

    function closeSongModal(skipHistory) {
      const modal = $('song-modal');
      const wasOpen = !!(modal && !modal.classList.contains('view-hidden'));
      if (!wasOpen) return;
      if (typeof hideWithAnim === 'function') hideWithAnim(modal, 170);
      else modal.classList.add('view-hidden');
      if (skipHistory !== true) popNav('song-modal');
    }

    function switchEditorTab(mode) {
      const isVis = mode === 'visual';
      $('ed-visual-pane').classList.toggle('view-hidden', !isVis);
      $('ed-raw-pane').classList.toggle('view-hidden', isVis);
      $('tab-ed-visual').classList.toggle('btn-primary', isVis);
      $('tab-ed-raw').classList.toggle('btn-primary', !isVis);
      if (isVis) renderVisualAdjuster();
    }

    function measureAdjCharWidth(canvas) {
      const probe = document.createElement('span');
      probe.textContent = '0000000000';
      probe.style.cssText = 'position:absolute;visibility:hidden;white-space:pre;font-family:var(--mono);font-size:14px;';
      canvas.appendChild(probe);
      const w = probe.getBoundingClientRect().width / 10;
      probe.remove();
      return w > 0 ? w : 8.4;
    }

    function insertChordAtPosition(targetLine, col, chordText) {
      const chord = (chordText || '').trim();
      if (!chord) return;
      const lines = ($('ed-content').value || '').replace(/\r\n/g, '\n').split('\n');
      let lineIdx = Math.max(0, Math.min(lines.length - 1, targetLine));
      const safeCol = Math.max(0, col || 0);

      // Se clicou em uma linha de letra, coloca o acorde na linha de acordes acima (ou cria uma)
      const curLine = lines[lineIdx] || '';
      if (curLine.trim() !== '' && !isChordLine(curLine)) {
        if (lineIdx > 0 && (lines[lineIdx - 1].trim() === '' || isChordLine(lines[lineIdx - 1]))) {
          lineIdx = lineIdx - 1;
        } else {
          lines.splice(lineIdx, 0, '');
        }
      }

      let line = lines[lineIdx] || '';
      let insertCol = safeCol;

      if (insertCol >= line.length) {
        if (line.length > 0 && insertCol === line.length && !line.endsWith(' ')) {
          line += ' ';
          insertCol = line.length;
        }
        line = line.padEnd(insertCol, ' ') + chord;
      } else {
        // Evita colar no meio de um acorde existente
        if (insertCol > 0 && line[insertCol - 1] !== ' ' && line[insertCol] !== ' ') {
          while (insertCol < line.length && line[insertCol] !== ' ') insertCol++;
        }
        const before = line.slice(0, insertCol);
        const after = line.slice(insertCol);
        const needLeftSpace = before.length > 0 && !before.endsWith(' ');
        const padLeft = needLeftSpace ? ' ' : '';
        insertCol = before.length + padLeft.length;

        // Consome espaços à direita equivalentes ao tamanho do acorde para não deslocar os próximos acordes
        const leadingSpaces = (after.match(/^ +/) || [''])[0].length;
        let consume = 0;
        if (leadingSpaces >= chord.length + 1) {
          consume = chord.length;
        } else if (leadingSpaces > 0) {
          consume = Math.max(0, leadingSpaces - 1);
        }
        const rest = after.slice(consume);
        const needRightSpace = rest.length > 0 && !rest.startsWith(' ');
        line = before + padLeft + chord + (needRightSpace ? ' ' : '') + rest;
      }

      lines[lineIdx] = line;
      $('ed-content').value = lines.join('\n');
      state.selectedCursor = null;
      state.selectedChordRef = { line: lineIdx, start: insertCol, len: chord.length };
      renderVisualAdjuster();
    }

    function renderVisualAdjuster() {
      const rawText = $('ed-content').value || '';
      const normalizedLines = rawText.replace(/\r\n/g, '\n').split('\n').map(l => normalizeLineChars(l));
      const normalizedText = normalizedLines.join('\n');
      if (normalizedText !== rawText) {
        $('ed-content').value = normalizedText;
      }
      const lines = normalizedLines;
      const canvas = $('adj-canvas');
      let html = '';

      function renderChordSpan(lIdx, start, tokText) {
        const isSel = state.selectedChordRef && state.selectedChordRef.line === lIdx && state.selectedChordRef.start === start;
        return `<span class="adj-chord-token ${isSel ? 'selected' : ''}" data-line="${lIdx}" data-start="${start}" data-len="${tokText.length}">${escapeHtml(tokText)}</span>`;
      }

      function renderPlainWithCaret(text, caretCol) {
        if (caretCol === null || caretCol === undefined) {
          return text === '' ? '&nbsp;' : escapeHtml(text);
        }
        const padded = caretCol > text.length ? text.padEnd(caretCol, ' ') : text;
        return escapeHtml(padded.slice(0, caretCol)) + '<span class="adj-cursor-caret"></span>' + escapeHtml(padded.slice(caretCol));
      }

      lines.forEach((line, lIdx) => {
        const isCursorRow = state.selectedCursor && state.selectedCursor.line === lIdx;
        const caretCol = isCursorRow ? state.selectedCursor.col : null;

        if (isChordLine(line)) {
          const regex = /[^\s|]+/g;
          let m, last = 0, rowHtml = '';
          let caretPlaced = false;
          const placeCaretInGap = (segStart, segText) => {
            if (caretCol !== null && !caretPlaced && caretCol >= segStart && caretCol <= segStart + segText.length) {
              const rel = caretCol - segStart;
              caretPlaced = true;
              return escapeHtml(segText.slice(0, rel)) + '<span class="adj-cursor-caret"></span>' + escapeHtml(segText.slice(rel));
            }
            return escapeHtml(segText);
          };

          while ((m = regex.exec(line)) !== null) {
            if (m.index > last) rowHtml += placeCaretInGap(last, line.slice(last, m.index));
            const tok = m[0];
            if (isChordToken(tok)) {
              const { pre, core, post } = stripChordWrap(tok);
              if (pre) rowHtml += escapeHtml(pre);
              rowHtml += renderChordSpan(lIdx, m.index + pre.length, core);
              if (post) rowHtml += escapeHtml(post);
            } else if (tok.includes('-')) {
              const parts = tok.split('-');
              const nonEmpty = parts.filter(Boolean);
              if (nonEmpty.length >= 2 && nonEmpty.every(p => isChordToken(p))) {
                let offset = m.index;
                parts.forEach((part, idx) => {
                  if (idx > 0) { rowHtml += '-'; offset += 1; }
                  if (part) {
                    const { pre, core, post } = stripChordWrap(part);
                    if (pre) rowHtml += escapeHtml(pre);
                    rowHtml += renderChordSpan(lIdx, offset + pre.length, core);
                    if (post) rowHtml += escapeHtml(post);
                    offset += part.length;
                  }
                });
              } else {
                rowHtml += escapeHtml(tok);
              }
            } else {
              rowHtml += escapeHtml(tok);
            }
            last = m.index + tok.length;
          }
          if (last < line.length) rowHtml += placeCaretInGap(last, line.slice(last));
          if (caretCol !== null && !caretPlaced) {
            const extra = Math.max(0, caretCol - line.length);
            rowHtml += ' '.repeat(extra) + '<span class="adj-cursor-caret"></span>';
          }
          html += `<div class="adj-line-row ${isCursorRow ? 'cursor-line' : ''}" data-line="${lIdx}">${rowHtml || '&nbsp;'}</div>`;
        } else {
          html += `<div class="adj-line-row ${isCursorRow ? 'cursor-line' : ''}" data-line="${lIdx}">${renderPlainWithCaret(line, caretCol)}</div>`;
        }
      });

      canvas.innerHTML = html;
      canvas.querySelectorAll('.adj-chord-token').forEach(el => {
        el.addEventListener('click', (e) => {
          e.stopPropagation();
          state.selectedCursor = null;
          state.selectedChordRef = {
            line: parseInt(el.dataset.line, 10),
            start: parseInt(el.dataset.start, 10),
            len: parseInt(el.dataset.len, 10)
          };
          updateAdjusterButtons();
          renderVisualAdjuster();
        });
      });

      canvas.querySelectorAll('.adj-line-row').forEach(rowEl => {
        rowEl.addEventListener('click', (e) => {
          if (e.target.closest('.adj-chord-token')) return;
          const lIdx = parseInt(rowEl.dataset.line, 10);
          const rect = rowEl.getBoundingClientRect();
          const charW = measureAdjCharWidth(canvas);
          const relX = Math.max(0, e.clientX - rect.left);
          const col = Math.max(0, Math.round(relX / charW));
          state.selectedChordRef = null;
          state.selectedCursor = { line: lIdx, col };
          updateAdjusterButtons();
          renderVisualAdjuster();
        });
        rowEl.addEventListener('dblclick', async (e) => {
          if (e.target.closest('.adj-chord-token')) return;
          const lIdx = parseInt(rowEl.dataset.line, 10);
          const rect = rowEl.getBoundingClientRect();
          const charW = measureAdjCharWidth(canvas);
          const relX = Math.max(0, e.clientX - rect.left);
          const col = Math.max(0, Math.round(relX / charW));
          const chord = await cmPrompt(`Linha ${lIdx + 1}, Coluna ${col + 1}`, 'G', { title: 'Adicionar acorde', placeholder: 'Ex: G, Am7, D/F#', confirmLabel: 'Adicionar' });
          if (chord && chord.trim()) insertChordAtPosition(lIdx, col, chord.trim());
        });
      });
      updateAdjusterButtons();
    }

    function updateAdjusterButtons() {
      const ref = state.selectedChordRef;
      const cur = state.selectedCursor;
      const has = !!ref;
      $('adj-left').disabled = !has;
      $('adj-right').disabled = !has;
      $('adj-rename').disabled = !has;
      $('adj-remove').disabled = !has;
      if (has) {
        const lines = $('ed-content').value.split('\n');
        const tok = (lines[ref.line] || '').slice(ref.start, ref.start + ref.len);
        $('adj-selected-label').textContent = `Selecionado: ${tok} (Linha ${ref.line + 1}, Col ${ref.start + 1})`;
      } else if (cur) {
        $('adj-selected-label').textContent = `Posição: Linha ${cur.line + 1}, Col ${cur.col + 1} — clique em ＋ Add Acorde`;
      } else {
        $('adj-selected-label').textContent = 'Clique em um acorde para mover ou em qualquer lugar para adicionar';
      }
    }

    function shiftSelectedChord(delta) {
      const ref = state.selectedChordRef;
      if (!ref) return;
      const lines = $('ed-content').value.split('\n');
      let line = lines[ref.line] || '';
      const tok = line.slice(ref.start, ref.start + ref.len);
      if (delta < 0) {
        if (ref.start <= 0) return;
        if (line[ref.start - 1] !== ' ') return;
        line = line.slice(0, ref.start - 1) + tok + ' ' + line.slice(ref.start + ref.len);
        ref.start -= 1;
      } else {
        const after = line.slice(ref.start + ref.len);
        if (after.startsWith(' ')) {
          line = line.slice(0, ref.start) + ' ' + tok + after.slice(1);
        } else {
          line = line.slice(0, ref.start) + ' ' + tok + after;
        }
        ref.start += 1;
      }
      lines[ref.line] = line;
      $('ed-content').value = lines.join('\n');
      renderVisualAdjuster();
    }

    function editorTransposeTo(newKey) {
      const oldKey = $('ed-key').value || 'C';
      const semitones = ((parseKeyRoot(newKey).idx - parseKeyRoot(oldKey).idx) % 12 + 12) % 12;
      if (semitones === 0) {
        $('ed-key').value = newKey;
        $('ed-trans-select').value = newKey;
        return;
      }
      $('ed-content').value = transposeContent($('ed-content').value, semitones, newKey);
      $('ed-key').value = newKey;
      $('ed-trans-select').value = newKey;
      state.selectedChordRef = null;
      if (!$('ed-visual-pane').classList.contains('view-hidden')) renderVisualAdjuster();
      showToast(`Cifra transposta para ${newKey}`);
    }

    // PDF / TXT LOSSLESS IMPORT
    let pdfJsLoaded = false;
    function loadPdfJs() {
      return new Promise((resolve, reject) => {
        if (pdfJsLoaded && window.pdfjsLib) return resolve(window.pdfjsLib);
        const s = document.createElement('script');
        s.src = './vendor/pdfjs/pdf.min.js';
        s.onload = () => {
          if (!window.pdfjsLib) {
            reject(new Error('Leitor de PDF indisponível.'));
            return;
          }
          window.pdfjsLib.GlobalWorkerOptions.workerSrc = './vendor/pdfjs/pdf.worker.min.js';
          pdfJsLoaded = true;
          resolve(window.pdfjsLib);
        };
        s.onerror = () => reject(new Error('Falha ao carregar leitor de PDF local.'));
        document.head.appendChild(s);
      });
    }

    function _expandTabsToSpaces(text, tabSize) {
      const size = tabSize || 4;
      return String(text || '').split('\n').map(line => {
        if (!line.includes('\t')) return line;
        let out = '';
        for (let i = 0; i < line.length; i++) {
          if (line[i] === '\t') {
            const spaces = size - (out.length % size);
            out += ' '.repeat(spaces);
          } else {
            out += line[i];
          }
        }
        return out;
      }).join('\n');
    }

    async function _readTextFileSmart(file) {
      const buf = await file.arrayBuffer();
      let decoded = '';
      try {
        decoded = new TextDecoder('utf-8', { fatal: false }).decode(buf);
        if (decoded.includes('\uFFFD')) {
          decoded = new TextDecoder('windows-1252').decode(buf);
        }
      } catch (e) {
        decoded = await file.text();
      }
      const norm = decoded
        .replace(/\r\n/g, '\n')
        .replace(/\r/g, '\n')
        .replace(/[\u200b-\u200f\u2060\ufeff\u00ad]/g, '')
        .replace(/[\u00a0\u1680\u2000-\u200a\u202f\u205f\u3000]/g, ' ');
      return _expandTabsToSpaces(norm, 4);
    }

    function _medianNumber(arr, fallback) {
      if (!arr || !arr.length) return fallback;
      const sorted = arr.slice().sort((a, b) => a - b);
      const mid = Math.floor(sorted.length / 2);
      return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
    }

    function _percentileNumber(arr, p, fallback) {
      if (!arr || !arr.length) return fallback;
      const sorted = arr.slice().sort((a, b) => a - b);
      const idx = Math.max(0, Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * p)));
      return sorted[idx];
    }

    function _isPdfRunningHeaderOrFooter(text, y, pageHeight) {
      const trimmed = String(text || '').trim();
      if (!trimmed) return true;
      const nearTop = pageHeight > 0 && y > pageHeight * 0.93;
      const nearBottom = pageHeight > 0 && y < pageHeight * 0.075;
      if (!nearTop && !nearBottom) return false;
      // Números de página (ex: "1/3", "2 de 3", "Página 1", "Page 2 of 3", "- 2 -")
      if (/^(?:p[áa]g(?:ina)?\.?|page)?\s*\d{1,3}(?:\s*(?:\/|de|of)\s*\d{1,3})?\s*$/i.test(trimmed)) return true;
      if (/^[-–—•]\s*\d{1,3}\s*[-–—•]$/.test(trimmed)) return true;
      // URLs e rodapés de impressão de sites
      if (/^(?:https?:\/\/|www\.)\S+$/i.test(trimmed)) return true;
      if (/\b(?:cifraclub\.com|letras\.mus\.br|ultimate-guitar\.com|cifras\.com\.br)\b/i.test(trimmed)) return true;
      if (/^cifra\s*club$/i.test(trimmed)) return true;
      // Data/hora automática de impressão do navegador (ex: "13/12/2026, 15:40")
      if (/^\d{1,2}\/\d{1,2}\/\d{2,4}(?:[,\s]+\d{1,2}:\d{2}(?::\d{2})?(?:\s*[AP]M)?)?$/i.test(trimmed)) return true;
      return false;
    }

    function _groupPdfItemsIntoRows(items, yTol) {
      const rows = [];
      const sorted = items.slice().sort((a, b) => (b.y - a.y) || (a.x - b.x));
      for (const it of sorted) {
        let bestRow = null;
        let bestDy = Infinity;
        for (const r of rows) {
          const dy = Math.abs(r.y - it.y);
          if (dy <= yTol && dy < bestDy) {
            bestDy = dy;
            bestRow = r;
          }
        }
        if (!bestRow) {
          rows.push({ y: it.y, items: [it] });
        } else {
          bestRow.items.push(it);
        }
      }
      rows.sort((a, b) => b.y - a.y);
      for (const r of rows) {
        r.items.sort((a, b) => a.x - b.x);
        r.minX = r.items.length ? r.items[0].x : 0;
        r.maxX = r.items.length ? Math.max(...r.items.map(i => i.right)) : 0;
      }
      return rows;
    }

    function _detectPdfTwoColumns(items, pageWidth) {
      if (!items || items.length < 12 || !pageWidth || pageWidth < 200) return null;
      const heights = items.map(it => it.h).filter(h => h > 3 && h < 40);
      const medH = _medianNumber(heights, 10);
      const yTol = Math.max(2.4, Math.min(4.8, medH * 0.42));
      const allRows = _groupPdfItemsIntoRows(items, yTol);
      if (allRows.length < 8) return null;

      // Procura o melhor eixo vertical de separação entre 38% e 62% da largura da página
      const loX = pageWidth * 0.38;
      const hiX = pageWidth * 0.62;
      let bestSplitX = -1;
      let bestScore = Infinity;

      for (let sx = loX; sx <= hiX; sx += 2) {
        let crossing = 0;
        let leftRows = 0;
        let rightRows = 0;
        let overlapRows = 0;
        for (const r of allRows) {
          let hasL = false, hasR = false, hasCross = false;
          for (const it of r.items) {
            if (it.x < sx - 2 && it.right > sx + 2) {
              hasCross = true;
              break;
            }
            if (it.right <= sx + 2) hasL = true;
            if (it.x >= sx - 2) hasR = true;
          }
          if (hasCross) crossing++;
          else {
            if (hasL) leftRows++;
            if (hasR) rightRows++;
            if (hasL && hasR) overlapRows++;
          }
        }
        if (leftRows < 4 || rightRows < 4 || overlapRows < 3) continue;
        // Prefere mínimo de cruzamentos e mais linhas simultâneas nas duas colunas
        const score = crossing * 10 - overlapRows;
        if (score < bestScore) {
          bestScore = score;
          bestSplitX = sx;
        }
      }

      if (bestSplitX < 0) return null;

      // Separa eventual cabeçalho de largura total no topo (acima do início das 2 colunas)
      let firstTwoColY = -Infinity;
      for (const r of allRows) {
        const hasL = r.items.some(it => it.right <= bestSplitX + 2);
        const hasR = r.items.some(it => it.x >= bestSplitX - 2);
        const hasCross = r.items.some(it => it.x < bestSplitX - 2 && it.right > bestSplitX + 2);
        if (hasL && hasR && !hasCross) {
          firstTwoColY = r.y;
          break;
        }
      }
      if (!Number.isFinite(firstTwoColY)) return null;

      const topHeaderItems = [];
      const leftItems = [];
      const rightItems = [];
      let bodyRowCount = 0;
      let bodyCrossCount = 0;

      for (const r of allRows) {
        if (r.y > firstTwoColY + yTol) {
          topHeaderItems.push(...r.items);
          continue;
        }
        bodyRowCount++;
        const hasCross = r.items.some(it => it.x < bestSplitX - 2 && it.right > bestSplitX + 2);
        if (hasCross) {
          bodyCrossCount++;
          // Atribui cada item do corpo ao lado onde está seu centro
          for (const it of r.items) {
            const cx = (it.x + it.right) / 2;
            if (cx <= bestSplitX) leftItems.push(it);
            else rightItems.push(it);
          }
        } else {
          for (const it of r.items) {
            if (it.right <= bestSplitX + 2) leftItems.push(it);
            else rightItems.push(it);
          }
        }
      }

      if (bodyRowCount < 6 || (bodyCrossCount / bodyRowCount) > 0.14) return null;

      // Valida se a coluna da direita tem uma margem esquerda consistente (evita falso positivo em 1 coluna)
      const rightRows = _groupPdfItemsIntoRows(rightItems, yTol);
      const leftRows = _groupPdfItemsIntoRows(leftItems, yTol);
      if (leftRows.length < 4 || rightRows.length < 4) return null;

      const rightStarts = rightRows.map(r => r.minX);
      const rightMarginX = _percentileNumber(rightStarts, 0.25, bestSplitX);
      const alignedRight = rightStarts.filter(x => Math.abs(x - rightMarginX) <= 16).length;
      if (alignedRight < 3 || (alignedRight / rightRows.length) < 0.35) return null;

      // Confirma que existe um corredor visual real entre coluna esquerda e direita
      const leftEnds = leftRows.map(r => r.maxX);
      const leftP80End = _percentileNumber(leftEnds, 0.80, bestSplitX);
      if (rightMarginX - leftP80End < 6) return null;

      return { topHeaderItems, leftItems, rightItems };
    }

    function _extractPdfColumnLines(items) {
      if (!items || !items.length) return [];

      const heights = items.map(it => it.h).filter(h => h > 3 && h < 40);
      const medH = _medianNumber(heights, 10);
      const yTol = Math.max(2.4, Math.min(4.8, medH * 0.42));

      // Calibra a largura média real de caractere a partir dos itens de texto da coluna
      const charWidthSamples = [];
      for (const it of items) {
        const len = it.str.length;
        if (len >= 2 && it.w > 0) {
          const cw = it.w / len;
          if (cw >= 2.2 && cw <= 22) {
            const weight = Math.min(len, 12);
            for (let k = 0; k < weight; k++) charWidthSamples.push(cw);
          }
        }
      }
      const charW = _medianNumber(charWidthSamples, Math.max(4.5, medH * 0.58));

      const rows = _groupPdfItemsIntoRows(items, yTol);
      if (!rows.length) return [];

      // Margem esquerda global da coluna (10º percentil dos inícios de linha) — NUNCA por linha!
      const rowStarts = rows.map(r => r.minX);
      const colMinX = _percentileNumber(rowStarts, 0.10, rowStarts[0]);

      // Constrói cada linha preservando texto, coordenadas X por caractere e tokens individuais
      const builtRows = rows.map(r => {
        let text = '';
        const charXs = [];
        const tokens = [];

        let prevEndX = null;
        for (let idx = 0; idx < r.items.length; idx++) {
          const it = r.items[idx];
          const str = it.str;
          const len = str.length;
          if (!len) continue;
          const itemCw = (it.w > 0 && len > 0) ? (it.w / len) : charW;

          if (idx === 0) {
            const dx = it.x - colMinX;
            const indent = dx > charW * 1.15 ? Math.max(0, Math.round(dx / charW)) : 0;
            for (let s = 0; s < indent; s++) {
              text += ' ';
              charXs.push(colMinX + s * charW);
            }
          } else if (prevEndX !== null) {
            const gapPx = it.x - prevEndX;
            const prevEndsSpace = text.length > 0 && text[text.length - 1] === ' ';
            const curStartsSpace = str[0] === ' ';
            if (gapPx > charW * 0.38) {
              const targetCol = Math.max(text.length + (prevEndsSpace || curStartsSpace ? 0 : 1), Math.round((it.x - colMinX) / charW));
              const addSpaces = Math.max(0, targetCol - text.length);
              for (let s = 0; s < addSpaces; s++) {
                text += ' ';
                charXs.push(prevEndX + (gapPx * (s + 0.5)) / Math.max(1, addSpaces));
              }
            }
          }

          // Registra os caracteres e suas posições X reais no PDF
          for (let c = 0; c < len; c++) {
            text += str[c];
            charXs.push(it.x + c * itemCw);
          }

          // Extrai tokens individuais (acordes/palavras) com sua coordenada X exata no PDF
          const tokRe = /\S+/g;
          let m;
          while ((m = tokRe.exec(str)) !== null) {
            tokens.push({
              text: m[0],
              x: it.x + m.index * itemCw,
              right: it.x + (m.index + m[0].length) * itemCw
            });
          }

          prevEndX = Math.max(it.right, it.x + len * itemCw);
        }

        // Junta tokens colados que vieram divididos entre dois items adjacentes (ex: "F#7" + "(4/9)")
        const mergedTokens = [];
        for (const tk of tokens) {
          if (mergedTokens.length > 0) {
            const prev = mergedTokens[mergedTokens.length - 1];
            if (tk.x - prev.right <= charW * 0.38) {
              prev.text += tk.text;
              prev.right = Math.max(prev.right, tk.right);
              continue;
            }
          }
          mergedTokens.push({ text: tk.text, x: tk.x, right: tk.right });
        }

        const trimmedRight = text.replace(/\s+$/, '');
        return {
          y: r.y,
          text: trimmedRight,
          charXs: charXs.slice(0, trimmedRight.length),
          tokens: mergedTokens
        };
      });

      // Calcula espaçamento vertical padrão entre linhas para detectar quebras de estrofe
      const dys = [];
      for (let i = 1; i < builtRows.length; i++) {
        const dy = builtRows[i - 1].y - builtRows[i].y;
        if (dy > 2 && dy < medH * 3.5) dys.push(dy);
      }
      const medDy = _medianNumber(dys, medH * 1.35);

      const isPureSec = (str) => {
        const t = String(str || '').trim();
        if (!t) return false;
        if (/^\[[^\]]+\]$/.test(t)) return true;
        return typeof isNonSungSectionLabelText === 'function' && isNonSungSectionLabelText(t);
      };

      // Passo 2: projeta cada acorde diretamente na coluna exata da sílaba/letra logo abaixo usando as coordenadas X reais
      for (let i = 0; i < builtRows.length - 1; i++) {
        const cur = builtRows[i];
        const nxt = builtRows[i + 1];
        const dy = cur.y - nxt.y;
        if (dy > medDy * 1.65) continue; // Há linha em branco entre eles
        if (!cur.text.trim() || !nxt.text.trim()) continue;
        if (typeof isChordLine !== 'function' || !isChordLine(cur.text)) continue;
        if (isChordLine(nxt.text) || (typeof isTabLine === 'function' && isTabLine(nxt.text)) || isPureSec(nxt.text)) continue;
        if (!nxt.charXs.length || !cur.tokens.length) continue;

        let aligned = '';
        const lastLyricCol = nxt.charXs.length - 1;
        const lastLyricX = nxt.charXs[lastLyricCol];

        for (const tk of cur.tokens) {
          let targetCol = 0;
          if (tk.x >= lastLyricX + charW * 0.5) {
            targetCol = lastLyricCol + Math.max(1, Math.round((tk.x - lastLyricX) / charW));
          } else {
            let bestCol = 0;
            let bestDist = Infinity;
            for (let c = 0; c < nxt.charXs.length; c++) {
              const d = Math.abs(nxt.charXs[c] - tk.x);
              if (d < bestDist) {
                bestDist = d;
                bestCol = c;
              }
            }
            targetCol = bestCol;
          }

          let pad = targetCol - aligned.length;
          if (aligned.length > 0 && pad < 1) pad = 1;
          if (pad > 0) aligned += ' '.repeat(pad);
          aligned += tk.text;
        }
        cur.text = aligned.replace(/\s+$/, '');
      }

      // Monta saída final preservando quebras de estrofe
      const outLines = [];
      for (let i = 0; i < builtRows.length; i++) {
        if (i > 0) {
          const dy = builtRows[i - 1].y - builtRows[i].y;
          if (dy > Math.max(medDy * 1.55, medH * 1.6)) {
            if (outLines.length && outLines[outLines.length - 1] !== '') {
              outLines.push('');
            }
          }
        }
        outLines.push(builtRows[i].text);
      }
      return outLines;
    }

    function _joinCifraLineChunks(chunks) {
      const cleanChunks = chunks.filter(arr => Array.isArray(arr) && arr.some(l => String(l || '').trim() !== ''));
      if (!cleanChunks.length) return '';
      const out = [];
      for (let i = 0; i < cleanChunks.length; i++) {
        const cur = cleanChunks[i].slice();
        while (cur.length && !cur[0].trim()) cur.shift();
        while (cur.length && !cur[cur.length - 1].trim()) cur.pop();
        if (!cur.length) continue;

        if (out.length > 0) {
          const prevLast = out[out.length - 1] || '';
          const curFirst = cur[0] || '';
          const prevIsChord = typeof isChordLine === 'function' && isChordLine(prevLast);
          const curIsLyric = curFirst.trim() !== '' && !(typeof isChordLine === 'function' && isChordLine(curFirst)) && !/^\[[^\]]+\]$/.test(curFirst.trim());
          // Se uma página/coluna terminou exatamente com linha de acordes e a próxima começa com a letra, mantém pareado sem linha vazia
          if (!(prevIsChord && curIsLyric)) {
            out.push('');
          }
        }
        out.push(...cur);
      }
      return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
    }

    async function extractPdfTextExact(arrayBuffer) {
      const pdfjsLib = await loadPdfJs();
      const rawBytes = new Uint8Array(arrayBuffer);
      let pdf;
      try {
        pdf = await pdfjsLib.getDocument({
          data: rawBytes.slice(),
          isEvalSupported: false,
          disableFontFace: true,
          useSystemFonts: false
        }).promise;
      } catch (workerErr) {
        pdf = await pdfjsLib.getDocument({
          data: rawBytes.slice(),
          disableWorker: true,
          isEvalSupported: false,
          disableFontFace: true,
          useSystemFonts: false
        }).promise;
      }
      const allChunks = [];

      for (let p = 1; p <= pdf.numPages; p++) {
        const page = await pdf.getPage(p);
        const viewport = page.getViewport({ scale: 1 });
        const pageWidth = viewport.width || 595;
        const pageHeight = viewport.height || 842;
        const tc = await page.getTextContent();

        const items = [];
        for (const item of tc.items) {
          if (!item || typeof item.str !== 'string') continue;
          const cleanStr = item.str
            .replace(/[\u200b-\u200f\u2060\ufeff\u00ad]/g, '')
            .replace(/[\u00a0\u1680\u2000-\u200a\u202f\u205f\u3000]/g, ' ');
          if (!cleanStr.trim()) continue;
          const tr = item.transform || [1, 0, 0, 1, 0, 0];
          const x = Number(tr[4]) || 0;
          const y = Number(tr[5]) || 0;
          const h = Math.hypot(Number(tr[2]) || 0, Number(tr[3]) || 0) || Math.abs(Number(item.height) || 0) || 10;
          const w = Math.abs(Number(item.width) || 0) || (cleanStr.length * h * 0.58);
          if (_isPdfRunningHeaderOrFooter(cleanStr, y, pageHeight)) continue;
          items.push({ x, y, w, h, right: x + w, str: cleanStr });
        }

        if (!items.length) continue;

        const twoCol = _detectPdfTwoColumns(items, pageWidth);
        if (twoCol) {
          if (twoCol.topHeaderItems.length) {
            allChunks.push(_extractPdfColumnLines(twoCol.topHeaderItems));
          }
          if (twoCol.leftItems.length) {
            allChunks.push(_extractPdfColumnLines(twoCol.leftItems));
          }
          if (twoCol.rightItems.length) {
            allChunks.push(_extractPdfColumnLines(twoCol.rightItems));
          }
        } else {
          allChunks.push(_extractPdfColumnLines(items));
        }
      }

      return _joinCifraLineChunks(allChunks);
    }

    function _parseFileNameMeta(fileName) {
      const base = String(fileName || '')
        .replace(/\.(txt|pdf)$/i, '')
        .replace(/_/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (!base) return { title: 'Nova cifra', artist: '' };
      const parts = base.split(/\s+[-–—]\s+/).map(s => s.trim()).filter(Boolean);
      if (parts.length >= 2) {
        return { artist: parts[0], title: parts.slice(1).join(' - ') };
      }
      return { title: base, artist: '' };
    }

    async function handleFileImport(file, intoOpenEditor) {
      if (!file) return;
      const isPdf = /\.pdf$/i.test(file.name);
      const nameMeta = _parseFileNameMeta(file.name);
      try {
        let rawText = '';
        if (isPdf) {
          showToast('Lendo PDF preservando alinhamento e colunas...');
          const buf = await file.arrayBuffer();
          rawText = await extractPdfTextExact(buf);
        } else {
          rawText = await _readTextFileSmart(file);
        }

        const normalized = (typeof normalizePastedCifraText === 'function')
          ? normalizePastedCifraText(rawText)
          : String(rawText || '').replace(/\r\n?/g, '\n').trim();

        if (!normalized || !normalized.trim()) {
          showToast('Não foi possível extrair texto deste arquivo.', 'error');
          return;
        }

        // Fora do editor aberto: abre a mesma prévia de colagem/salvar (Tom, BPM, Capo, acordes, diagramas e ações)
        if (!intoOpenEditor && typeof openImportedCifraPreview === 'function') {
          openImportedCifraPreview({
            title: nameMeta.title,
            artist: nameMeta.artist,
            content: normalized,
            source: isPdf ? 'PDF' : 'TXT'
          });
          showToast(isPdf ? 'PDF importado com alinhamento preservado!' : 'TXT importado com sucesso!');
          return;
        }

        // Dentro do editor aberto: aplica a mesma limpeza e detecção de Tom/Capo/BPM do colar
        const parsed = (typeof parsePastedCifraHeader === 'function')
          ? parsePastedCifraHeader(normalized, $('ed-title').value || nameMeta.title, $('ed-artist').value || nameMeta.artist)
          : { content: normalized, explicitKey: '', explicitShapeKey: '', capo: 0, bpm: 0 };

        let content = parsed.content || normalized;
        const detectedCapo = Math.max(0, Math.min(12, Number(parsed.capo || 0)));
        const chordsKey = detectKeyFromContent(content);
        const explicitKey = parsed.explicitKey || '';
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

        if (!intoOpenEditor) openSongModal(null);
        if (!$('ed-title').value) $('ed-title').value = nameMeta.title;
        if (!$('ed-artist').value) $('ed-artist').value = nameMeta.artist || 'Importado';
        if (!$('ed-style').value) {
          $('ed-style').value = (typeof resolveSongStyle === 'function')
            ? resolveSongStyle('', $('ed-artist').value, $('ed-title').value)
            : 'Importadas';
        }
        $('ed-key').value = ALL_KEYS.includes(resolvedKey) ? resolvedKey : 'C';
        $('ed-trans-select').value = $('ed-key').value;
        if ($('ed-bpm') && !$('ed-bpm').value && parsed.bpm >= 30 && parsed.bpm <= 240) {
          $('ed-bpm').value = String(parsed.bpm);
        }
        $('ed-content').value = content;
        switchEditorTab('raw');
        showToast(isPdf ? 'PDF importado com alinhamento preservado!' : 'TXT importado com sucesso!');
      } catch (err) {
        showToast('Erro ao importar arquivo: ' + (err && err.message ? err.message : 'falha na leitura'), 'error');
      }
    }

    // PLAYLIST MODAL
    let viewingPlaylistId = null;
    let viewingPlaylistIsQueue = false;
    let viewingQueueRef = null;
    let viewingPlaylistFromRecent = false;
    let viewingPlaylistResumeSnap = null;
    let viewingPlaylistRecentMode = '';
    let viewingPlaylistEditMode = false;
    let viewingPlaylistAddQuery = '';

    function _normPvStr(s) {
      return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
    }

    function _findSongCoverInPlaylist(song, pl) {
      if (!song) return '';
      const cleanT = (typeof _cleanSongTitleForArt === 'function') ? _cleanSongTitleForArt(song.title) : String(song.title || '');
      const tNorm = _normPvStr(cleanT);
      const aNorm = _normPvStr(song.artist || '');
      const pools = [];
      if (pl && Array.isArray(pl.coverArts) && pl.coverArts.length) pools.push(pl.coverArts);
      else if (Array.isArray(state.playlists)) {
        for (const p of state.playlists) {
          if (p && Array.isArray(p.coverArts) && p.coverArts.length) pools.push(p.coverArts);
        }
      }
      for (const arts of pools) {
        for (const art of arts) {
          if (!art || !art.url) continue;
          const an = _normPvStr(art.name || '');
          if (tNorm && an && (an === tNorm || an.includes(tNorm) || tNorm.includes(an))) {
            return art.url;
          }
        }
      }
      if (aNorm) {
        for (const arts of pools) {
          for (const art of arts) {
            if (!art || !art.url) continue;
            const aa = _normPvStr(art.artist || art.name || '');
            if (aa && (aa === aNorm || aa.includes(aNorm) || aNorm.includes(aa))) {
              return art.url;
            }
          }
        }
      }
      return '';
    }

    function _persistViewingQueueChanges(qObj) {
      if (!qObj) return;
      const validIds = (qObj.songIds || []).filter(id => state.songs.some(s => s.id === id));
      qObj.songIds = validIds;
      const normPayload = {
        queueId: qObj.id || qObj.queueId,
        name: qObj.name || 'Fila de reprodução',
        nameEdited: !!qObj.nameEdited,
        sourcePlaylistId: qObj.sourcePlaylistId || null,
        sourcePlaylistName: qObj.sourcePlaylistName || '',
        songIds: [...validIds],
        createdAt: Number(qObj.createdAt) || Date.now()
      };
      if (typeof saveActiveQueue === 'function') {
        if (validIds.length) saveActiveQueue(normPayload);
        else {
          if (normPayload.queueId && typeof removeRecentEntryByKey === 'function') {
            removeRecentEntryByKey(`queue:${normPayload.queueId}`, false);
          }
          if (typeof clearActiveQueue === 'function') clearActiveQueue();
        }
      }
      if (typeof updateRecentQueueEntry === 'function') updateRecentQueueEntry(normPayload);
      if (typeof updateFavoriteQueueEntry === 'function') updateFavoriteQueueEntry(normPayload);
    }

    function closeAllPlViewRowMenus(exceptIdx) {
      const listBox = $('pl-view-tracks-list');
      if (!listBox) return;
      listBox.querySelectorAll('.pl-view-song-row').forEach(row => {
        const idxStr = row.dataset.popPlIdx;
        if (exceptIdx !== undefined && exceptIdx !== null && String(exceptIdx) === idxStr) return;
        row.classList.remove('has-menu-open');
        const btn = row.querySelector('[data-pv-song-menu]');
        const menu = row.querySelector('[data-pv-song-dropdown]');
        if (btn) btn.setAttribute('aria-expanded', 'false');
        if (menu) {
          menu.classList.add('view-hidden');
          menu.classList.remove('open-up');
        }
      });
    }

    function bindPlViewTrackDrag(listBox, targetObj, isQueueView) {
      if (!listBox || !targetObj) return;
      const scrollBody = $('pl-view-modal-scroll');
      const HOLD_MS = 260;
      const MOVE_CANCEL_PX = 8;

      const startDrag = (row, startClientY) => {
        if (!row) return;
        closeAllPlViewRowMenus();
        let active = true;
        let lastClientY = startClientY;
        let scrollRafId = null;

        const rect = row.getBoundingClientRect();
        const placeholder = document.createElement('div');
        placeholder.className = 'pl-view-row-placeholder';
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

        const updatePlaceholderPosition = (clientY) => {
          const rows = Array.from(listBox.querySelectorAll('.pl-view-song-row')).filter(r => r !== row);
          for (const other of rows) {
            const r = other.getBoundingClientRect();
            const mid = r.top + r.height / 2;
            const otherIsBefore = !!(other.compareDocumentPosition(placeholder) & Node.DOCUMENT_POSITION_FOLLOWING);
            if (otherIsBefore && clientY < mid) {
              listBox.insertBefore(placeholder, other);
              if (typeof cmHaptic === 'function') cmHaptic(6);
              break;
            } else if (!otherIsBefore && clientY > mid) {
              listBox.insertBefore(placeholder, other.nextSibling);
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
          row.style.transform = `translate3d(0, ${clientY - startClientY}px, 0)`;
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

          const newOrder = Array.from(listBox.querySelectorAll('.pl-view-song-row'))
            .map(r => r.dataset.pvSongId)
            .filter(Boolean);
          const validCount = (targetObj.songIds || []).filter(id => state.songs.some(s => s.id === id)).length;
          if (newOrder.length === validCount) {
            targetObj.songIds = newOrder;
            if (isQueueView) {
              _persistViewingQueueChanges(targetObj);
              if (typeof renderHome === 'function') renderHome({ skipEntryAnim: true });
              openPlaylistViewModal(QUEUE_PLAYLIST_ID, {
                queueItem: targetObj,
                editMode: viewingPlaylistEditMode,
                fromRecent: viewingPlaylistFromRecent,
                resumeState: viewingPlaylistResumeSnap,
                recentMode: viewingPlaylistRecentMode,
                preserveScroll: true
              });
            } else {
              if (typeof touchPlaylist === 'function') touchPlaylist(targetObj);
              saveData();
              if (typeof renderHome === 'function') renderHome({ skipEntryAnim: true });
              openPlaylistViewModal(targetObj.id, {
                editMode: viewingPlaylistEditMode,
                fromRecent: viewingPlaylistFromRecent,
                resumeState: viewingPlaylistResumeSnap,
                recentMode: viewingPlaylistRecentMode,
                preserveScroll: true
              });
            }
          }
        };

        window.addEventListener('pointermove', onMove, { passive: false });
        window.addEventListener('pointerup', finish);
        window.addEventListener('pointercancel', finish);
        window.addEventListener('touchmove', onMove, { passive: false });
        window.addEventListener('touchend', finish);
        window.addEventListener('touchcancel', finish);
        scrollRafId = requestAnimationFrame(autoScrollStep);
      };

      listBox.querySelectorAll('.pl-view-song-row').forEach(row => {
        let holdTimer = null;
        let startX = 0, startY = 0;

        const clearHold = () => {
          if (holdTimer) { clearTimeout(holdTimer); holdTimer = null; }
          row.classList.remove('is-holding');
          window.removeEventListener('pointermove', checkCancel);
          window.removeEventListener('pointerup', clearHold);
          window.removeEventListener('pointercancel', clearHold);
          window.removeEventListener('scroll', clearHold, true);
        };

        const checkCancel = (ev) => {
          if (Math.hypot(ev.clientX - startX, ev.clientY - startY) > MOVE_CANCEL_PX) {
            clearHold();
          }
        };

        row.addEventListener('contextmenu', (e) => {
          if (holdTimer || row.classList.contains('is-dragging')) e.preventDefault();
        });

        row.addEventListener('pointerdown', (e) => {
          if (e.button !== undefined && e.button !== 0) return;
          if (e.target.closest('button, .pl-view-row-menu')) return;
          const filterInp = $('pl-view-filter-input');
          if (filterInp && (filterInp.value || '').trim()) return;
          clearHold();
          startX = e.clientX;
          startY = e.clientY;
          row.classList.add('is-holding');

          window.addEventListener('pointermove', checkCancel, { passive: true });
          window.addEventListener('pointerup', clearHold);
          window.addEventListener('pointercancel', clearHold);
          window.addEventListener('scroll', clearHold, true);

          holdTimer = setTimeout(() => {
            row.dataset.pvJustDragged = String(Date.now());
            clearHold();
            startDrag(row, startY);
          }, HOLD_MS);
        });
      });
    }

    function syncPlViewHeaderFavBtn() {
      const btn = $('btn-pl-view-fav');
      if (!btn) return;
      const isFav = viewingPlaylistIsQueue
        ? (viewingQueueRef && typeof isFavoriteQueue === 'function' ? isFavoriteQueue(viewingQueueRef.id) : false)
        : (viewingPlaylistId && typeof isFavoritePlaylist === 'function' ? isFavoritePlaylist(viewingPlaylistId) : false);
      btn.classList.toggle('is-fav', !!isFav);
      btn.setAttribute('aria-pressed', isFav ? 'true' : 'false');
      btn.title = isFav ? 'Remover das favoritas' : 'Adicionar às favoritas';
      btn.setAttribute('aria-label', isFav ? 'Remover das favoritas' : 'Adicionar às favoritas');
    }

    function toggleCurrentPlaylistViewFavorite() {
      if (viewingPlaylistIsQueue) {
        if (!viewingQueueRef || typeof toggleFavoriteQueue !== 'function') return;
        const added = toggleFavoriteQueue(viewingQueueRef);
        syncPlViewHeaderFavBtn();
        if (typeof renderHome === 'function') renderHome({ skipEntryAnim: true });
        showToast(added ? 'Fila adicionada às favoritas!' : 'Fila removida das favoritas.', 'success');
      } else if (viewingPlaylistId && typeof toggleFavoritePlaylist === 'function') {
        const added = toggleFavoritePlaylist(viewingPlaylistId);
        syncPlViewHeaderFavBtn();
        if (typeof renderHome === 'function') renderHome({ skipEntryAnim: true });
        showToast(added ? 'Setlist adicionado às favoritas!' : 'Setlist removido das favoritas.', 'success');
      }
    }

    function togglePlaylistViewEditMode() {
      if (!viewingPlaylistId && !viewingQueueRef) return;
      viewingPlaylistEditMode = !viewingPlaylistEditMode;
      if (viewingPlaylistIsQueue && viewingQueueRef) {
        openPlaylistViewModal(QUEUE_PLAYLIST_ID, {
          queueItem: viewingQueueRef,
          editMode: viewingPlaylistEditMode,
          fromRecent: viewingPlaylistFromRecent,
          resumeState: viewingPlaylistResumeSnap,
          recentMode: viewingPlaylistRecentMode,
          preserveScroll: true
        });
      } else if (viewingPlaylistId) {
        openPlaylistViewModal(viewingPlaylistId, {
          editMode: viewingPlaylistEditMode,
          fromRecent: viewingPlaylistFromRecent,
          resumeState: viewingPlaylistResumeSnap,
          recentMode: viewingPlaylistRecentMode,
          preserveScroll: true
        });
      }
    }

    function syncPlViewHeaderEditBtn() {
      const btn = $('btn-pl-view-edit');
      const kicker = $('pl-view-top-kicker');
      if (kicker) kicker.textContent = viewingPlaylistIsQueue ? 'Fila' : 'Setlist';
      if (!btn) return;
      btn.classList.toggle('is-editing', !!viewingPlaylistEditMode);
      if (viewingPlaylistEditMode) {
        btn.innerHTML = `<svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg><span>Concluir</span>`;
        btn.title = 'Concluir edição';
      } else {
        btn.innerHTML = `<svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><line x1="3" y1="6" x2="15" y2="6"/><line x1="3" y1="12" x2="11" y2="12"/><line x1="3" y1="18" x2="11" y2="18"/><path d="M18.5 11.5a2.12 2.12 0 1 1 3 3L16 20l-4 1 1-4 5.5-5.5Z"/></svg><span>Editar</span>`;
        btn.title = viewingPlaylistIsQueue ? 'Editar fila' : 'Editar setlist';
      }
    }

    function openPlaylistViewModal(plId, opts) {
      const isQueueView = !!(
        (opts && opts.queueItem) ||
        (typeof QUEUE_PLAYLIST_ID !== 'undefined' && plId === QUEUE_PLAYLIST_ID)
      );

      let targetObj = null;
      if (isQueueView) {
        if (opts && opts.queueItem) {
          targetObj = { ...opts.queueItem, songIds: [...(opts.queueItem.songIds || [])] };
        } else {
          const curQ = state.activeQueue || (typeof loadActiveQueue === 'function' ? loadActiveQueue() : null);
          if (!curQ) return;
          targetObj = {
            id: curQ.queueId || ('q-' + (Number(curQ.createdAt) || Date.now()).toString(36)),
            name: curQ.name || 'Fila de reprodução',
            nameEdited: !!curQ.nameEdited,
            sourcePlaylistId: curQ.sourcePlaylistId || null,
            sourcePlaylistName: curQ.sourcePlaylistName || '',
            songIds: [...(curQ.songIds || [])],
            createdAt: Number(curQ.createdAt) || Date.now()
          };
        }
      } else {
        targetObj = state.playlists.find(p => p.id === plId);
      }
      if (!targetObj) return;

      const prevKey = viewingPlaylistIsQueue ? ('q:' + (viewingQueueRef && viewingQueueRef.id)) : ('p:' + viewingPlaylistId);
      const nextKey = isQueueView ? ('q:' + targetObj.id) : ('p:' + targetObj.id);

      viewingPlaylistIsQueue = isQueueView;
      viewingQueueRef = isQueueView ? targetObj : null;
      viewingPlaylistId = isQueueView ? QUEUE_PLAYLIST_ID : targetObj.id;

      if (opts && typeof opts.fromRecent === 'boolean') {
        viewingPlaylistFromRecent = opts.fromRecent;
      } else if (prevKey !== nextKey) {
        viewingPlaylistFromRecent = false;
      }
      if (opts && opts.resumeState !== undefined) {
        viewingPlaylistResumeSnap = opts.resumeState || null;
      } else if (prevKey !== nextKey) {
        viewingPlaylistResumeSnap = null;
      }
      if (opts && typeof opts.recentMode === 'string') {
        viewingPlaylistRecentMode = opts.recentMode;
      } else if (prevKey !== nextKey) {
        viewingPlaylistRecentMode = '';
      }

      if (opts && typeof opts.editMode === 'boolean') {
        viewingPlaylistEditMode = opts.editMode;
      } else if (prevKey !== nextKey) {
        viewingPlaylistEditMode = false;
        viewingPlaylistAddQuery = '';
      }

      syncPlViewHeaderEditBtn();
      syncPlViewHeaderFavBtn();
      if (!isQueueView) recordRecentPlaylist(targetObj.id);

      const scroller = $('pl-view-modal-scroll');
      const savedScrollTop = (opts && opts.preserveScroll && scroller) ? scroller.scrollTop : 0;

      const validSongs = (targetObj.songIds || []).map(id => state.songs.find(s => s.id === id)).filter(Boolean);
      const cnt = validSongs.length;
      const songsWord = cnt === 1 ? 'música' : 'músicas';
      const pvDur = (cnt > 0 && typeof formatPlaylistTotalDuration === 'function') ? formatPlaylistTotalDuration(validSongs) : '';
      const durClean = pvDur ? pvDur.replace(/^~\s*/, '') : '';
      const srcLabel = isQueueView && targetObj.sourcePlaylistName && targetObj.sourcePlaylistName.toLowerCase() !== (targetObj.name || '').toLowerCase() && targetObj.sourcePlaylistName.toLowerCase() !== 'setlist'
        ? `de ${targetObj.sourcePlaylistName}`
        : '';
      const metaSummary = cnt > 0
        ? [`${cnt} ${songsWord}`, durClean, srcLabel].filter(Boolean).join(' • ')
        : 'Nenhuma música ainda';

      const activeSes = (typeof getActivePlaylistSession === 'function') ? getActivePlaylistSession() : null;
      const isLiveActiveSes = isQueueView
        ? !!(activeSes && activeSes.playlistId === QUEUE_PLAYLIST_ID && state.activeQueue && state.activeQueue.queueId === targetObj.id)
        : !!(activeSes && activeSes.playlistId === targetObj.id);

      const effectiveResumeSnap = isLiveActiveSes ? activeSes : viewingPlaylistResumeSnap;
      const showContinueBtn = !!(cnt > 0 && (isLiveActiveSes || viewingPlaylistFromRecent || effectiveResumeSnap));

      const noteFallbackSvg = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/></svg>`;
      const moreDotsSvg = `<svg class="ico-svg song-menu-ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="5" r="2.1" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="2.1" fill="currentColor" stroke="none"/><circle cx="12" cy="19" r="2.1" fill="currentColor" stroke="none"/></svg>`;
      const starSvg = `<svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`;
      const renameSongSvg = `<svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h1a3 3 0 0 1 3 3 3 3 0 0 1 3-3h1"/><path d="M13 20h-1a3 3 0 0 1-3-3 3 3 0 0 1-3 3H5"/><path d="M5 16H4a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h1"/><path d="M13 8h7a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-7"/><path d="M9 7v10"/></svg>`;
      const editCifraSvg = `<svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z"/><path d="m15 5 3 3"/></svg>`;
      const movePlSvg = `<svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h12"/><path d="M3 12h8"/><path d="M3 18h8"/><path d="M14 15h7"/><path d="m18 12 3 3-3 3"/></svg>`;
      const trashSvg = `<svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/></svg>`;

      const renderTrackRows = (songsList) => {
        if (!songsList.length) {
          return `<div class="pl-view-empty-filter">Nenhuma música encontrada com esse filtro.</div>`;
        }
        return songsList.map(({ song: s, origIdx }) => {
          const songCover = _findSongCoverInPlaylist(s, isQueueView ? null : targetObj);
          const bpm = (typeof getSongBpm === 'function') ? getSongBpm(s) : (Number(s.bpm) >= 30 && Number(s.bpm) <= 240 ? Math.round(Number(s.bpm)) : 0);
          const tunMeta = (s.tuning && typeof getSongTuningMeta === 'function') ? getSongTuningMeta(s.tuning) : null;
          const extras = [];
          if (s.capo) extras.push(`Capo ${s.capo}ª`);
          if (bpm) extras.push(`${bpm} BPM`);
          if (tunMeta && s.tuning) extras.push(tunMeta.shortLabel);
          const extrasHtml = extras.length ? `<span class="pl-view-song-extras">• ${escapeHtml(extras.join(' • '))}</span>` : '';
          const isSongFav = typeof isFavoriteSong === 'function' ? isFavoriteSong(s.id) : false;
          return `
            <article class="pl-view-song-row" data-pop-pl-idx="${origIdx}" data-pv-song-id="${escapeHtml(s.id)}" role="button" tabindex="0">
              <div class="pl-view-song-cover" aria-hidden="true">
                ${songCover
                  ? `<img src="${escapeHtml(songCover)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.remove()" />`
                  : noteFallbackSvg
                }
              </div>
              <div class="pl-view-song-info">
                <div class="pl-view-song-title" data-pl-name-marquee="${escapeHtml(s.title)}">${escapeHtml(s.title)}</div>
                <div class="pl-view-song-sub">
                  <span class="pl-view-song-artist">${escapeHtml(s.artist || 'Artista')}</span>
                  <span class="pl-view-song-key-inline">${escapeHtml(s.key || 'C')}</span>
                  ${extrasHtml}
                </div>
              </div>
              <button type="button" class="pl-view-row-more-btn" data-pv-song-menu="${origIdx}" title="Opções da música" aria-label="Opções de ${escapeHtml(s.title)}" aria-haspopup="menu" aria-expanded="false">
                ${moreDotsSvg}
              </button>
              <div class="song-card-menu pl-view-row-menu view-hidden" data-pv-song-dropdown="${origIdx}" role="menu">
                <button type="button" class="song-card-menu-item ${isSongFav ? 'is-fav-active' : ''}" data-pv-song-fav="${origIdx}" role="menuitem">
                  ${starSvg}
                  <span>${isSongFav ? 'Remover das favoritas' : 'Adicionar às favoritas'}</span>
                </button>
                <button type="button" class="song-card-menu-item" data-pv-song-rename="${origIdx}" role="menuitem">
                  ${renameSongSvg}
                  <span>Renomear</span>
                </button>
                <button type="button" class="song-card-menu-item" data-pv-song-edit="${origIdx}" role="menuitem">
                  ${editCifraSvg}
                  <span>Editar cifra</span>
                </button>
                <button type="button" class="song-card-menu-item" data-pv-song-move="${origIdx}" role="menuitem">
                  ${movePlSvg}
                  <span>Mover</span>
                </button>
                <button type="button" class="song-card-menu-item danger" data-pv-song-rem="${origIdx}" role="menuitem">
                  ${trashSvg}
                  <span>${isQueueView ? 'Remover da fila' : 'Deletar do setlist'}</span>
                </button>
              </div>
            </article>
          `;
        }).join('');
      };

      const renderEditAddList = () => {
        const inSet = new Set(targetObj.songIds || []);
        const q = (viewingPlaylistAddQuery || '').toLowerCase().trim();
        const avail = state.songs.filter(s =>
          !inSet.has(s.id) &&
          (!q || (s.title || '').toLowerCase().includes(q) || (s.artist || '').toLowerCase().includes(q))
        );
        if (!avail.length) {
          const msg = (!q && state.songs.length > 0)
            ? `Todas as cifras do repertório já estão ${isQueueView ? 'nesta fila' : 'neste setlist'}.`
            : 'Nenhuma cifra encontrada.';
          return `<div class="pl-view-empty-filter">${msg}</div>`;
        }
        return avail.map(s => `
          <div class="pl-avail-row">
            <div class="pl-edit-text">
              <div class="pl-edit-title">${escapeHtml(s.title)}</div>
              <div class="pl-edit-sub">${renderSongSecondaryLineHtml(s)}</div>
            </div>
            <button type="button" class="btn-sm pl-avail-add-btn pl-view-add-song-btn" data-pv-add-song="${escapeHtml(s.id)}" title="Adicionar" aria-label="Adicionar ${escapeHtml(s.title)}">
              <svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14"/><path d="M5 12h14"/></svg>
            </button>
          </div>
        `).join('');
      };

      const headTitleEl = $('pl-view-modal-title');
      if (headTitleEl) headTitleEl.textContent = targetObj.name || (isQueueView ? 'Fila' : 'Setlist');
      const headSubEl = $('pl-view-modal-sub');
      if (headSubEl) headSubEl.textContent = metaSummary;

      const bodyEl = $('pl-view-modal-body');
      bodyEl.innerHTML = `
        ${viewingPlaylistEditMode ? `
          <section class="pl-view-hero pl-view-hero-clean is-editing">
            <div class="pl-view-hero-info">
              <input type="text" id="pl-view-name-input" class="pl-view-name-input" value="${escapeHtml(targetObj.name)}" placeholder="${isQueueView ? 'Nome da fila...' : 'Nome do setlist...'}" maxlength="80" autocomplete="off" aria-label="${isQueueView ? 'Nome da fila' : 'Nome do setlist'}" />
            </div>
          </section>
        ` : ''}

        ${!viewingPlaylistEditMode ? `
          <div class="pl-view-actions" role="group" aria-label="Ações">
            <button type="button" class="pl-view-act-btn is-primary" id="pl-pop-play-seq" ${cnt === 0 ? 'disabled' : ''}>
              <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><polygon points="7 5 19 12 7 19 7 5"/></svg>
              <span>${showContinueBtn ? 'Continuar' : 'Tocar'}</span>
            </button>
            <button type="button" class="pl-view-act-btn" id="pl-pop-play-shuf" ${cnt === 0 ? 'disabled' : ''}>
              <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 3h5v5"/><path d="M4 20 21 3"/><path d="M21 16v5h-5"/><path d="m15 15 6 6"/><path d="m4 4 5 5"/></svg>
              <span>Aleatório</span>
            </button>
            ${isQueueView ? `
              <button type="button" class="pl-view-act-btn" id="pl-pop-save-as-setlist" ${cnt === 0 ? 'disabled' : ''}>
                <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14"/><path d="M5 12h14"/></svg>
                <span>Setlist</span>
              </button>
            ` : `
              <button type="button" class="pl-view-act-btn" id="pl-pop-open-queue" ${cnt === 0 ? 'disabled' : ''}>
                <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6h12"/><path d="M4 12h12"/><path d="M4 18h7"/><path d="M16 15v6"/><path d="M13 18h6"/></svg>
                <span>Fila</span>
              </button>
            `}
          </div>
        ` : `
          <div class="pl-view-edit-tools">
            ${isQueueView ? `
              <button type="button" class="pl-view-act-btn" id="pl-pop-save-as-setlist" ${cnt === 0 ? 'disabled' : ''}>
                <svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14"/><path d="M5 12h14"/></svg>
                <span>Salvar setlist</span>
              </button>
              <button type="button" class="pl-view-act-btn is-danger" id="btn-pv-delete-pl">
                ${trashSvg}
                <span>Excluir fila</span>
              </button>
            ` : `
              <button type="button" class="pl-view-act-btn" id="btn-pv-export-json">
                <svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                <span>Exportar</span>
              </button>
              <button type="button" class="pl-view-act-btn is-danger" id="btn-pv-delete-pl">
                ${trashSvg}
                <span>Excluir setlist</span>
              </button>
            `}
          </div>
        `}

        ${!viewingPlaylistEditMode && cnt >= 6 ? `
          <div class="pl-view-search-wrap">
            <svg class="pl-view-search-ico" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.8-3.8"/></svg>
            <input type="search" id="pl-view-filter-input" class="pl-view-search-input" placeholder="Filtrar músicas..." autocomplete="off" />
          </div>
        ` : ''}

        ${cnt === 0 ? `
          <div class="pl-view-empty-card">
            <div class="pl-view-empty-title">${isQueueView ? 'Fila vazia' : 'Setlist vazio'}</div>
            <p class="pl-view-empty-desc">Adicione cifras do seu repertório para montar ${isQueueView ? 'esta fila' : 'este setlist'}.</p>
            ${!viewingPlaylistEditMode ? `
              <button type="button" class="btn-primary pl-view-empty-btn" id="btn-pl-view-empty-edit">
                <svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14"/><path d="M5 12h14"/></svg>
                <span>Adicionar músicas</span>
              </button>
            ` : ''}
          </div>
        ` : `
          <div class="pl-view-list-head">
            <span>Músicas</span>
            <span class="pl-view-drag-tip">Segure para reordenar</span>
          </div>
          <div class="pl-view-list-card" id="pl-view-tracks-list">
            ${renderTrackRows(validSongs.map((song, origIdx) => ({ song, origIdx })))}
          </div>
        `}

        ${viewingPlaylistEditMode ? `
          <section class="pl-editor-section pl-view-edit-add-section">
            <div class="pl-section-head">
              <span class="pl-section-label">Adicionar do repertório</span>
            </div>
            <input type="search" id="pl-view-add-filter" class="pl-filter-field" value="${escapeHtml(viewingPlaylistAddQuery)}" placeholder="Filtrar músicas por nome ou artista..." autocomplete="off" />
            <div id="pl-view-avail-list" class="pl-available-list">
              ${renderEditAddList()}
            </div>
          </section>
        ` : ''}
      `;

      const reopenSelf = (extraOpts) => {
        if (isQueueView) {
          openPlaylistViewModal(QUEUE_PLAYLIST_ID, Object.assign({
            queueItem: targetObj,
            editMode: viewingPlaylistEditMode,
            fromRecent: viewingPlaylistFromRecent,
            resumeState: viewingPlaylistResumeSnap,
            recentMode: viewingPlaylistRecentMode,
            preserveScroll: true
          }, extraOpts || {}));
        } else {
          openPlaylistViewModal(targetObj.id, Object.assign({
            editMode: viewingPlaylistEditMode,
            fromRecent: viewingPlaylistFromRecent,
            resumeState: viewingPlaylistResumeSnap,
            recentMode: viewingPlaylistRecentMode,
            preserveScroll: true
          }, extraOpts || {}));
        }
      };

      const activateQueueBeforePlay = () => {
        if (!isQueueView) return targetObj.id;
        _persistViewingQueueChanges(targetObj);
        return QUEUE_PLAYLIST_ID;
      };

      if (!window._cmPlViewMenuBound) {
        window._cmPlViewMenuBound = true;
        document.addEventListener('click', (ev) => {
          if (!ev.target.closest('.pl-view-row-menu') && !ev.target.closest('[data-pv-song-menu]')) {
            closeAllPlViewRowMenus();
          }
        });
      }

      const bindSongRowEvents = () => {
        const listBox = $('pl-view-tracks-list');
        if (!listBox) return;
        listBox.querySelectorAll('[data-pop-pl-idx]').forEach(el => {
          const openRow = (e) => {
            if (e && e.target && e.target.closest('button, .pl-view-row-menu')) return;
            const justDragged = Number(el.dataset.pvJustDragged || 0);
            if (justDragged && (Date.now() - justDragged) < 420) return;
            const idx = parseInt(el.dataset.popPlIdx, 10) || 0;
            if (validSongs[idx]) {
              closeAllPlViewRowMenus();
              const playPlId = activateQueueBeforePlay();
              closePlaylistViewModal(true);
              state.sequenceEnabled = false;
              state.shuffleEnabled = false;
              openSongAsPlayer(validSongs[idx].id, playPlId, idx);
            }
          };
          el.addEventListener('click', openRow);
          el.addEventListener('keydown', (ev) => {
            if (ev.key === 'Enter' || ev.key === ' ') {
              ev.preventDefault();
              openRow(ev);
            }
          });
        });

        listBox.querySelectorAll('[data-pv-song-menu]').forEach(btn => {
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const idx = btn.dataset.pvSongMenu;
            const row = btn.closest('.pl-view-song-row');
            const menu = row ? row.querySelector(`[data-pv-song-dropdown="${idx}"]`) : null;
            if (!row || !menu) return;
            const song = validSongs[parseInt(idx, 10)];
            const coverEl = row.querySelector('.pl-view-song-cover, .song-cover, .recent-cover');
            if (typeof openContextSheetFromMenu === 'function') {
              btn.setAttribute('aria-expanded', 'true');
              openContextSheetFromMenu(menu, {
                title: song ? song.title : 'Música',
                subtitle: song ? (song.artist || '') : '',
                coverHtml: coverEl ? coverEl.outerHTML : ''
              }, () => {
                btn.setAttribute('aria-expanded', 'false');
              });
            }
          });
        });

        listBox.querySelectorAll('[data-pv-song-fav]').forEach(btn => {
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            closeAllPlViewRowMenus();
            const idx = parseInt(btn.dataset.pvSongFav, 10);
            const song = validSongs[idx];
            if (!song || typeof toggleFavoriteSong !== 'function') return;
            const added = toggleFavoriteSong(song.id);
            if (typeof renderHome === 'function') renderHome({ skipEntryAnim: true });
            reopenSelf();
            showToast(added ? `"${song.title}" adicionada às favoritas!` : `"${song.title}" removida das favoritas.`, 'success');
          });
        });

        listBox.querySelectorAll('[data-pv-song-rename]').forEach(btn => {
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            closeAllPlViewRowMenus();
            const idx = parseInt(btn.dataset.pvSongRename, 10);
            const song = validSongs[idx];
            if (!song) return;
            if (typeof openPlaylistRenamePopup === 'function') {
              openPlaylistRenamePopup(song.title, 'Nome da música...', (clean) => {
                song.title = clean;
                if (typeof touchSong === 'function') touchSong(song);
                if (!isQueueView) delete targetObj.coverArtsSig;
                saveData();
                if (typeof renderHome === 'function') renderHome({ skipEntryAnim: true });
                reopenSelf();
                showToast(`Música renomeada para "${clean}"!`, 'success');
              });
            }
          });
        });

        listBox.querySelectorAll('[data-pv-song-edit]').forEach(btn => {
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            closeAllPlViewRowMenus();
            const idx = parseInt(btn.dataset.pvSongEdit, 10);
            const song = validSongs[idx];
            if (!song) return;
            if (typeof openSongModal === 'function') {
              openSongModal(song.id);
            }
          });
        });

        listBox.querySelectorAll('[data-pv-song-move]').forEach(btn => {
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            closeAllPlViewRowMenus();
            const idx = parseInt(btn.dataset.pvSongMove, 10);
            const song = validSongs[idx];
            if (!song) return;
            openMoveToPlaylistModal(song.id, {
              sourcePlaylistId: isQueueView ? null : targetObj.id,
              onMoved: () => reopenSelf()
            });
          });
        });

        listBox.querySelectorAll('[data-pv-song-rem]').forEach(btn => {
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            closeAllPlViewRowMenus();
            const idx = parseInt(btn.dataset.pvSongRem, 10);
            const song = validSongs[idx];
            if (!song) return;
            targetObj.songIds = (targetObj.songIds || []).filter(id => id !== song.id);
            if (isQueueView) {
              _persistViewingQueueChanges(targetObj);
              if (typeof renderHome === 'function') renderHome({ skipEntryAnim: true });
              reopenSelf();
              showToast(`"${song.title}" removida da fila.`);
            } else {
              delete targetObj.coverArtsSig;
              if (typeof touchPlaylist === 'function') touchPlaylist(targetObj);
              saveData();
              if (typeof renderHome === 'function') renderHome({ skipEntryAnim: true });
              reopenSelf();
              showToast(`"${song.title}" removida do setlist.`);
            }
          });
        });

        bindPlViewTrackDrag(listBox, targetObj, isQueueView);
      };
      bindSongRowEvents();

      const filterInp = $('pl-view-filter-input');
      if (filterInp) {
        filterInp.addEventListener('input', () => {
          const q = (filterInp.value || '').trim().toLowerCase();
          const filtered = validSongs
            .map((song, origIdx) => ({ song, origIdx }))
            .filter(({ song }) => !q || (song.title || '').toLowerCase().includes(q) || (song.artist || '').toLowerCase().includes(q));
          const listBox = $('pl-view-tracks-list');
          if (listBox) {
            listBox.innerHTML = renderTrackRows(filtered);
            bindSongRowEvents();
            if (typeof syncPlaylistNameMarquees === 'function') {
              requestAnimationFrame(() => syncPlaylistNameMarquees(listBox));
            }
          }
        });
      }

      const nameInp = $('pl-view-name-input');
      if (nameInp) {
        const commitName = () => {
          const clean = String(nameInp.value || '').trim();
          if (!clean || clean === targetObj.name) return;
          targetObj.name = clean;
          if (isQueueView) {
            targetObj.nameEdited = true;
            _persistViewingQueueChanges(targetObj);
            if (typeof renderHome === 'function') renderHome({ skipEntryAnim: true });
          } else {
            delete targetObj.coverArtsSig;
            if (typeof touchPlaylist === 'function') touchPlaylist(targetObj);
            saveData();
            if (typeof renderHome === 'function') renderHome({ skipEntryAnim: true });
            if (typeof fetchSetlistCoverArt === 'function') fetchSetlistCoverArt(targetObj, true);
          }
        };
        nameInp.addEventListener('blur', commitName);
        nameInp.addEventListener('keydown', (ev) => {
          if (ev.key === 'Enter') {
            ev.preventDefault();
            nameInp.blur();
          }
        });
      }

      const bindAvailAddButtons = () => {
        const availBox = $('pl-view-avail-list');
        if (!availBox) return;
        availBox.querySelectorAll('[data-pv-add-song]').forEach(btn => {
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const sid = btn.dataset.pvAddSong;
            if (!sid) return;
            if (!Array.isArray(targetObj.songIds)) targetObj.songIds = [];
            if (!targetObj.songIds.includes(sid)) {
              targetObj.songIds.push(sid);
              if (isQueueView) {
                _persistViewingQueueChanges(targetObj);
                if (typeof renderHome === 'function') renderHome({ skipEntryAnim: true });
                reopenSelf({ editMode: true });
              } else {
                delete targetObj.coverArtsSig;
                if (typeof touchPlaylist === 'function') touchPlaylist(targetObj);
                saveData();
                if (typeof renderHome === 'function') renderHome({ skipEntryAnim: true });
                if (typeof fetchSetlistCoverArt === 'function') fetchSetlistCoverArt(targetObj, true);
                reopenSelf({ editMode: true });
              }
            }
          });
        });
      };
      bindAvailAddButtons();

      const addFilterInp = $('pl-view-add-filter');
      if (addFilterInp) {
        addFilterInp.addEventListener('input', () => {
          viewingPlaylistAddQuery = addFilterInp.value || '';
          const availBox = $('pl-view-avail-list');
          if (availBox) {
            availBox.innerHTML = renderEditAddList();
            bindAvailAddButtons();
          }
        });
      }

      if ($('btn-pv-export-json') && !isQueueView) {
        $('btn-pv-export-json').addEventListener('click', () => {
          state.editingPlaylistId = targetObj.id;
          state.plDraftSongIds = [...(targetObj.songIds || [])];
          if ($('pl-name-input')) $('pl-name-input').value = targetObj.name || 'setlist';
          if (typeof exportCurrentPlaylist === 'function') exportCurrentPlaylist('json');
        });
      }

      if ($('pl-pop-save-as-setlist') && isQueueView) {
        $('pl-pop-save-as-setlist').addEventListener('click', async () => {
          if (!validSongs.length) return;
          const nextName = await cmPrompt('Nome do novo setlist:', targetObj.name || 'Nova Fila', {
            title: 'Salvar fila como setlist',
            confirmLabel: 'Salvar'
          });
          if (!nextName) return;
          const clean = String(nextName).trim();
          if (!clean) return;
          const newPl = { id: uid('pl'), name: clean, songIds: validSongs.map(s => s.id), updatedAt: Date.now() };
          state.playlists.push(newPl);
          saveData();
          if (typeof fetchSetlistCoverArt === 'function') fetchSetlistCoverArt(newPl, true);
          if (typeof renderHome === 'function') renderHome({ skipEntryAnim: true });
          showToast(`Setlist "${clean}" criado!`, 'success');
        });
      }

      if ($('btn-pv-delete-pl')) {
        $('btn-pv-delete-pl').addEventListener('click', async () => {
          if (isQueueView) {
            const ok = await cmConfirm(`Deseja excluir a fila "${targetObj.name}"?`, { title: 'Excluir fila', confirmLabel: 'Excluir', danger: true });
            if (!ok) return;
            if (typeof removeRecentEntryByKey === 'function') removeRecentEntryByKey(`queue:${targetObj.id}`, false);
            if (typeof isFavoriteQueue === 'function' && isFavoriteQueue(targetObj.id) && typeof toggleFavoriteQueue === 'function') {
              toggleFavoriteQueue(targetObj);
            }
            if (state.activeQueue && state.activeQueue.queueId === targetObj.id && typeof clearActiveQueue === 'function') {
              clearActiveQueue();
            }
            closePlaylistViewModal();
            if (typeof renderHome === 'function') renderHome({ skipEntryAnim: true });
            showToast('Fila excluída.', 'success');
            return;
          }
          const ok = await cmConfirm(`Deseja excluir o setlist "${targetObj.name}"?`, { title: 'Excluir setlist', confirmLabel: 'Excluir', danger: true });
          if (!ok) return;
          if (typeof markPlaylistDeleted === 'function') markPlaylistDeleted(targetObj.id);
          if (typeof pruneDeletedFromRecent === 'function') pruneDeletedFromRecent({ playlistId: targetObj.id });
          state.playlists = state.playlists.filter(p => p.id !== targetObj.id);
          state.recentPlaylistIds = state.recentPlaylistIds.filter(pid => pid !== targetObj.id);
          state.pinnedPlaylistIds = (state.pinnedPlaylistIds || []).filter(pid => pid !== targetObj.id);
          try { localStorage.setItem(RECENT_PLAYLISTS_KEY, JSON.stringify(state.recentPlaylistIds)); } catch (err) {}
          if (typeof savePinnedPlaylistIds === 'function') savePinnedPlaylistIds();
          saveData();
          closePlaylistViewModal();
          if (typeof renderHome === 'function') renderHome({ skipEntryAnim: true });
          showToast(`Setlist "${targetObj.name}" excluído.`, 'success');
        });
      }

      const seqBtn = $('pl-pop-play-seq');
      if (seqBtn) {
        seqBtn.addEventListener('click', () => {
          if (!validSongs.length) return;
          const playPlId = activateQueueBeforePlay();
          const snapToResume = effectiveResumeSnap;
          const useRecentShuf = viewingPlaylistRecentMode === 'shuf';
          closePlaylistViewModal(true);
          if (snapToResume && typeof resumePlaylistFromSnapshot === 'function') {
            if (resumePlaylistFromSnapshot(playPlId, snapToResume)) return;
          }
          const startIdx = useRecentShuf ? Math.floor(Math.random() * validSongs.length) : 0;
          state.sequenceEnabled = !useRecentShuf;
          state.shuffleEnabled = useRecentShuf;
          openPlaylistAsPlayer(validSongs[startIdx].id, playPlId, startIdx);
        });
      }
      const shufBtn = $('pl-pop-play-shuf');
      if (shufBtn) {
        shufBtn.addEventListener('click', () => {
          if (!validSongs.length) return;
          const playPlId = activateQueueBeforePlay();
          closePlaylistViewModal(true);
          state.sequenceEnabled = false;
          state.shuffleEnabled = true;
          const startIdx = Math.floor(Math.random() * validSongs.length);
          openPlaylistAsPlayer(validSongs[startIdx].id, playPlId, startIdx);
        });
      }
      const queueBtn = $('pl-pop-open-queue');
      if (queueBtn && !isQueueView) {
        queueBtn.addEventListener('click', () => {
          if (typeof markNavReplace === 'function') markNavReplace('playlist-view-modal');
          closePlaylistViewModal(true);
          if (typeof openQueueBuilderModal === 'function') openQueueBuilderModal(targetObj.id, false);
        });
      }
      const emptyEditBtn = $('btn-pl-view-empty-edit');
      if (emptyEditBtn) {
        emptyEditBtn.addEventListener('click', () => {
          viewingPlaylistEditMode = true;
          reopenSelf({ editMode: true });
        });
      }

      if (scroller) scroller.scrollTop = savedScrollTop;

      const pvModal = $('playlist-view-modal');
      if (typeof cancelHideAnim === 'function') cancelHideAnim(pvModal);
      const pvWasOpen = !!(pvModal && !pvModal.classList.contains('view-hidden'));
      if (pvModal) pvModal.classList.remove('view-hidden');
      if (typeof syncPlaylistNameMarquees === 'function') {
        requestAnimationFrame(() => syncPlaylistNameMarquees($('pl-view-tracks-list')));
      }
      if (!pvWasOpen) pushNav('playlist-view-modal');
    }

    function closePlaylistViewModal(skipHistory) {
      closeAllPlViewRowMenus();
      const modal = $('playlist-view-modal');
      const wasOpen = !!(modal && !modal.classList.contains('view-hidden'));
      viewingPlaylistId = null;
      viewingPlaylistIsQueue = false;
      viewingQueueRef = null;
      viewingPlaylistFromRecent = false;
      viewingPlaylistResumeSnap = null;
      viewingPlaylistRecentMode = '';
      viewingPlaylistEditMode = false;
      viewingPlaylistAddQuery = '';
      if (!wasOpen) return;
      if (typeof hideWithAnim === 'function') hideWithAnim(modal, 170);
      else modal.classList.add('view-hidden');
      if (skipHistory !== true) popNav('playlist-view-modal');
    }

    function syncPlaylistNameMarquees(rootEl) {
      const scope = rootEl && rootEl.querySelectorAll ? rootEl : document;
      scope.querySelectorAll('[data-pl-name-marquee]').forEach(el => {
        if (el.offsetParent === null) return;
        const raw = el.dataset.plNameMarquee || '';
        el.classList.remove('is-overflowing');
        el.style.removeProperty('--pl-marquee-dist');
        el.style.removeProperty('--pl-marquee-dur');
        el.innerHTML = `<span class="hub-pl-mini-name-track"><span>${escapeHtml(raw)}</span></span>`;

        requestAnimationFrame(() => {
          const track = el.querySelector('.hub-pl-mini-name-track');
          const firstCopy = track && track.firstElementChild;
          if (!track || !firstCopy) return;
          const singleW = Math.ceil(firstCopy.getBoundingClientRect().width);
          const availW = el.clientWidth;
          if (availW > 20 && singleW > availW + 2) {
            const gap = 32;
            const dist = singleW + gap;
            const dur = Math.max(8, Math.min(28, dist / 22)).toFixed(1) + 's';
            track.innerHTML = `<span>${escapeHtml(raw)}</span><span>${escapeHtml(raw)}</span>`;
            el.style.setProperty('--pl-marquee-dist', dist + 'px');
            el.style.setProperty('--pl-marquee-dur', dur);
            el.classList.add('is-overflowing');
          }
        });
      });
    }

    function syncRecentCardTitleMarquees() {
      document.querySelectorAll('[data-recent-marquee]').forEach(el => {
        const raw = el.dataset.recentMarquee || '';
        const wrap = el.parentElement;
        if (!wrap) return;
        el.classList.remove('is-scrolling');
        el.style.removeProperty('--recent-dist');
        el.style.removeProperty('--recent-dur');
        el.innerHTML = escapeHtml(raw);

        requestAnimationFrame(() => {
          const fullW = el.scrollWidth;
          const availW = wrap.clientWidth - 10;
          if (fullW > availW + 2 && availW > 20) {
            const gap = 20;
            const dist = fullW + gap;
            const dur = Math.max(3.6, Math.min(9, dist / 24)).toFixed(1) + 's';
            el.innerHTML = `<span>${escapeHtml(raw)}</span><span>${escapeHtml(raw)}</span>`;
            el.style.setProperty('--recent-dist', dist + 'px');
            el.style.setProperty('--recent-dur', dur);
            el.classList.add('is-scrolling');
          }
        });
      });
    }

    function closePlaylistExportPopover() {
      const pop = $('pl-export-popover');
      const btn = $('btn-pl-export-toggle');
      if (pop) pop.classList.add('view-hidden');
      if (btn) btn.setAttribute('aria-expanded', 'false');
    }

    function openPlaylistModal(plId, opts) {
      state.editingPlaylistId = plId || null;
      const pl = plId ? state.playlists.find(p => p.id === plId) : null;
      if (pl) recordRecentPlaylist(pl.id);
      const allowedIds = (!pl && opts && Array.isArray(opts.allowedSongIds))
        ? Array.from(new Set(opts.allowedSongIds.filter(id => state.songs.some(s => s.id === id))))
        : null;
      const prefillIds = (!pl && opts && Array.isArray(opts.prefillSongIds))
        ? Array.from(new Set(opts.prefillSongIds.filter(id => state.songs.some(s => s.id === id))))
        : null;
      state.plDraftAllowedSongIds = (allowedIds && allowedIds.length > 0) ? allowedIds : null;
      state.plDraftSourceLabel = (!pl && opts && opts.sourceLabel) ? String(opts.sourceLabel).trim() : '';
      $('playlist-modal-title').textContent = pl ? 'Editar Setlist' : 'Novo Setlist';
      $('pl-name-input').value = pl ? pl.name : ((opts && opts.suggestedName) ? String(opts.suggestedName).trim() : '');
      state.plDraftSongIds = pl
        ? pl.songIds.filter(id => state.songs.some(s => s.id === id))
        : (prefillIds ? [...prefillIds] : []);
      state.plDraftSkippedIds = (pl && Array.isArray(pl.skippedSongIds))
        ? pl.skippedSongIds.filter(id => state.plDraftSongIds.includes(id))
        : [];
      $('pl-filter-songs').value = '';
      const delBtn = $('btn-delete-pl');
      if (delBtn) delBtn.classList.toggle('view-hidden', !pl);
      closePlaylistExportPopover();
      renderPlaylistModalLists();
      const bodyEl = $('pl-editor-body');
      if (bodyEl) bodyEl.scrollTop = 0;
      const modal = $('playlist-modal');
      if (typeof cancelHideAnim === 'function') cancelHideAnim(modal);
      const wasOpen = !!(modal && !modal.classList.contains('view-hidden'));
      if (modal) modal.classList.remove('view-hidden');
      if (!wasOpen) pushNav('playlist-modal');
    }

    function closePlaylistModal(skipHistory) {
      const plPicker = $('pl-add-picker-sheet');
      if (plPicker) plPicker.classList.add('view-hidden');
      closePlaylistExportPopover();
      if (typeof closeAllPlaylistRowMenus === 'function') closeAllPlaylistRowMenus();
      state.plDraftAllowedSongIds = null;
      state.plDraftSourceLabel = '';
      const modal = $('playlist-modal');
      const wasOpen = !!(modal && !modal.classList.contains('view-hidden'));
      if (!wasOpen) return;
      if (typeof hideWithAnim === 'function') hideWithAnim(modal, 170);
      else modal.classList.add('view-hidden');
      if (skipHistory !== true) popNav('playlist-modal');
    }

    async function deleteEditingPlaylist() {
      if (!state.editingPlaylistId) return;
      const pl = state.playlists.find(p => p.id === state.editingPlaylistId);
      if (!pl) return;
      const ok = await cmConfirm(`Deseja excluir o setlist "${pl.name}"?`, { title: 'Excluir setlist', confirmLabel: 'Excluir', danger: true });
      if (!ok) return;
      if (typeof markPlaylistDeleted === 'function') markPlaylistDeleted(pl.id);
      state.playlists = state.playlists.filter(p => p.id !== pl.id);
      state.recentPlaylistIds = state.recentPlaylistIds.filter(pid => pid !== pl.id);
      try { localStorage.setItem(RECENT_PLAYLISTS_KEY, JSON.stringify(state.recentPlaylistIds)); } catch (err) {}
      state.editingPlaylistId = null;
      saveData();
      closePlaylistModal();
      renderHome();
      showToast(`Setlist "${pl.name}" excluído.`, 'success');
    }

    function exportCurrentPlaylist(format) {
      closePlaylistExportPopover();
      const name = ($('pl-name-input') && $('pl-name-input').value.trim()) || 'setlist';
      const validIds = (state.plDraftSongIds || []).filter(id => state.songs.some(s => s.id === id));
      const songs = validIds.map(id => state.songs.find(s => s.id === id)).filter(Boolean);
      if (!songs.length) {
        showToast('Adicione pelo menos uma música antes de exportar.', 'error');
        return;
      }
      const slug = name
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-zA-Z0-9_-]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .toLowerCase() || 'setlist';

      if (format === 'pdf') {
        if (typeof printCifraSheet === 'function') {
          const entries = songs.map(s => {
            const tunMeta = s.tuning && typeof getSongTuningMeta === 'function' ? getSongTuningMeta(s.tuning) : null;
            return {
              title: s.title,
              artist: s.artist,
              key: s.key || 'C',
              capo: Number(s.capo || 0),
              bpm: s.bpm,
              tuningLabel: (tunMeta && s.tuning) ? tunMeta.shortLabel : '',
              notes: s.notes || '',
              content: s.content || ''
            };
          });
          printCifraSheet(entries, { twoColumns: false, docTitle: `Setlist - ${name}` });
        }
        return;
      }

      if (format === 'txt') {
        const blocks = [
          `SETLIST: ${name}`,
          `TOTAL: ${songs.length} ${songs.length === 1 ? 'música' : 'músicas'}`,
          '='.repeat(48),
          ''
        ];
        songs.forEach((s, i) => {
          const capoTxt = Number(s.capo || 0) > 0 ? ` | Capo ${s.capo}ª` : '';
          blocks.push(`${i + 1}. ${s.title} — ${s.artist} (Tom: ${s.key || 'C'}${capoTxt})`);
          blocks.push('-'.repeat(48));
          blocks.push(String(s.content || '').trim());
          blocks.push('');
          blocks.push('');
        });
        const blob = new Blob([blocks.join('\n')], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${slug}.txt`;
        a.click();
        URL.revokeObjectURL(url);
        showToast(`Setlist "${name}" exportado em TXT!`, 'success');
      } else {
        const uniqueSongs = [];
        const seen = new Set();
        songs.forEach(s => {
          if (!seen.has(s.id)) { seen.add(s.id); uniqueSongs.push(s); }
        });
        const exportObj = {
          songs: uniqueSongs,
          playlists: [{
            id: state.editingPlaylistId || uid('pl'),
            name,
            songIds: validIds
          }]
        };
        const blob = new Blob([JSON.stringify(exportObj, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${slug}.json`;
        a.click();
        URL.revokeObjectURL(url);
        showToast(`Setlist "${name}" exportado em JSON!`, 'success');
      }
    }

    let movingSongId = null;
    let movingSongIds = null;
    let movingSongCtx = null;

    function applyMoveSongToPlaylist(targetPl) {
      if (!targetPl) return;
      if (Array.isArray(movingSongIds) && movingSongIds.length > 0) {
        let added = 0;
        for (const sid of movingSongIds) {
          if (!targetPl.songIds.includes(sid)) {
            targetPl.songIds.push(sid);
            added++;
          }
        }
        if (typeof touchPlaylist === 'function') touchPlaylist(targetPl);
        const onMovedCb = movingSongCtx && typeof movingSongCtx.onMoved === 'function' ? movingSongCtx.onMoved : null;
        saveData();
        closeMoveToPlaylistModal();
        if (onMovedCb) onMovedCb();
        renderHome();
        if (added > 0) {
          showToast(`${added} ${added === 1 ? 'cifra adicionada' : 'cifras adicionadas'} em "${targetPl.name}"!`, 'success');
        } else {
          showToast(`Todas essas cifras já estão em "${targetPl.name}".`, 'info');
        }
        return;
      }
      if (!movingSongId) return;
      if (!targetPl.songIds.includes(movingSongId)) {
        targetPl.songIds.push(movingSongId);
      }
      if (typeof touchPlaylist === 'function') touchPlaylist(targetPl);
      const ctx = movingSongCtx;
      if (ctx) {
        if (typeof ctx.sourceDraftIndex === 'number' && ctx.sourceDraftIndex >= 0 && ctx.sourceDraftIndex < state.plDraftSongIds.length) {
          if (state.plDraftSongIds[ctx.sourceDraftIndex] === movingSongId) {
            state.plDraftSongIds.splice(ctx.sourceDraftIndex, 1);
          } else {
            const altIdx = state.plDraftSongIds.indexOf(movingSongId);
            if (altIdx !== -1) state.plDraftSongIds.splice(altIdx, 1);
          }
        }
        if (ctx.sourcePlaylistId && ctx.sourcePlaylistId !== targetPl.id) {
          const srcPl = state.playlists.find(p => p.id === ctx.sourcePlaylistId);
          if (srcPl) {
            srcPl.songIds = (srcPl.songIds || []).filter(id => id !== movingSongId);
            if (typeof touchPlaylist === 'function') touchPlaylist(srcPl);
          }
        }
      }
      const onMovedCb = ctx && typeof ctx.onMoved === 'function' ? ctx.onMoved : null;
      saveData();
      closeMoveToPlaylistModal();
      if (onMovedCb) onMovedCb();
      renderHome();
      showToast(`Movida para "${targetPl.name}"!`, 'success');
    }

    function completeMoveToNewPlaylist(name) {
      const clean = (name || '').trim();
      if (!clean) {
        showToast('Digite o nome do novo setlist.');
        if ($('move-pl-new-name')) $('move-pl-new-name').focus();
        return;
      }
      if (!movingSongId && (!Array.isArray(movingSongIds) || !movingSongIds.length)) return;
      const newPl = { id: uid('pl'), name: clean, songIds: [], updatedAt: Date.now() };
      state.playlists.push(newPl);
      applyMoveSongToPlaylist(newPl);
    }

    function openMoveToPlaylistModal(songId, opts) {
      const song = state.songs.find(s => s.id === songId);
      if (!song) return;
      movingSongId = songId;
      movingSongIds = null;
      movingSongCtx = opts ? { ...opts } : null;
      const excludePlId = opts && opts.sourcePlaylistId ? opts.sourcePlaylistId : null;
      $('move-pl-modal-title').textContent = excludePlId ? 'Mover para outro Setlist' : 'Mover para Setlist';
      $('move-pl-song-label').textContent = `Cifra: ${song.title} — ${song.artist}`;
      $('move-pl-new-name').value = '';
      $('move-pl-new-name').placeholder = 'Ou criar novo setlist...';
      const listEl = $('move-pl-list');
      const targetPls = state.playlists.filter(pl => !excludePlId || pl.id !== excludePlId);
      if (targetPls.length === 0) {
        listEl.innerHTML = `<div style="color:var(--text-muted);font-size:0.84rem;padding:8px 0;">${excludePlId ? 'Nenhum outro setlist disponível. Crie um novo abaixo.' : 'Nenhum setlist criado ainda. Crie um abaixo.'}</div>`;
      } else {
        listEl.innerHTML = targetPls.map(pl => `
          <button type="button" class="playlist-track-row move-pl-pick-row" data-pick-move-pl="${escapeHtml(pl.id)}">
            <span class="track-title move-pl-pick-title" data-pl-name-marquee="${escapeHtml(pl.name)}">${escapeHtml(pl.name)}</span>
            <span class="move-pl-plus-ico" aria-hidden="true"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14"/><path d="M5 12h14"/></svg></span>
          </button>
        `).join('');
        listEl.querySelectorAll('[data-pick-move-pl]').forEach(btn => {
          btn.addEventListener('click', () => {
            const pl = state.playlists.find(p => p.id === btn.dataset.pickMovePl);
            if (pl) applyMoveSongToPlaylist(pl);
          });
        });
      }
      const mvModal = $('move-pl-modal');
      if (mvModal && typeof window.attachBottomSheetDrag === 'function') {
        window.attachBottomSheetDrag(mvModal, mvModal.querySelector('.cm-bs-box'), () => closeMoveToPlaylistModal());
      }
      if (typeof cancelHideAnim === 'function') cancelHideAnim(mvModal);
      const mvWasOpen = !!(mvModal && !mvModal.classList.contains('view-hidden'));
      if (mvModal) mvModal.classList.remove('view-hidden');
      if (typeof syncPlaylistNameMarquees === 'function') requestAnimationFrame(() => syncPlaylistNameMarquees($('move-pl-list')));
      if (!mvWasOpen) pushNav('move-pl-modal');
    }

    function openBulkAddToPlaylistModal(songIds, groupLabel, suggestedName) {
      const validIds = (Array.isArray(songIds) ? songIds : []).filter(id => state.songs.some(s => s.id === id));
      if (!validIds.length) {
        showToast('Nenhuma cifra disponível neste grupo.', 'info');
        return;
      }
      movingSongId = null;
      movingSongIds = validIds;
      movingSongCtx = null;
      const cleanLabel = String(groupLabel || 'Grupo').trim();
      const defaultPlName = String(suggestedName || cleanLabel).trim();
      $('move-pl-modal-title').textContent = 'Adicionar ao Setlist';
      $('move-pl-song-label').textContent = `${cleanLabel} · ${validIds.length} ${validIds.length === 1 ? 'cifra' : 'cifras'}`;
      $('move-pl-new-name').value = defaultPlName;
      $('move-pl-new-name').placeholder = 'Nome do novo setlist...';
      const listEl = $('move-pl-list');
      if (state.playlists.length === 0) {
        listEl.innerHTML = `<div style="color:var(--text-muted);font-size:0.84rem;padding:8px 0;">Nenhum setlist criado ainda. Toque em "Criar" abaixo para criar com estas cifras.</div>`;
      } else {
        listEl.innerHTML = state.playlists.map(pl => {
          const cnt = (pl.songIds || []).filter(id => state.songs.some(s => s.id === id)).length;
          return `
            <button type="button" class="playlist-track-row move-pl-pick-row" data-pick-move-pl="${escapeHtml(pl.id)}">
              <span class="track-title move-pl-pick-title" data-pl-name-marquee="${escapeHtml(pl.name)} (${cnt})">${escapeHtml(pl.name)} <span style="font-size:0.75rem;color:var(--text-muted);font-weight:600;">(${cnt})</span></span>
              <span class="move-pl-plus-ico" aria-hidden="true"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14"/><path d="M5 12h14"/></svg></span>
            </button>
          `;
        }).join('');
        listEl.querySelectorAll('[data-pick-move-pl]').forEach(btn => {
          btn.addEventListener('click', () => {
            const pl = state.playlists.find(p => p.id === btn.dataset.pickMovePl);
            if (pl) applyMoveSongToPlaylist(pl);
          });
        });
      }
      const mvModal = $('move-pl-modal');
      if (mvModal && typeof window.attachBottomSheetDrag === 'function') {
        window.attachBottomSheetDrag(mvModal, mvModal.querySelector('.cm-bs-box'), () => closeMoveToPlaylistModal());
      }
      if (typeof cancelHideAnim === 'function') cancelHideAnim(mvModal);
      const mvWasOpen = !!(mvModal && !mvModal.classList.contains('view-hidden'));
      if (mvModal) mvModal.classList.remove('view-hidden');
      if (typeof syncPlaylistNameMarquees === 'function') requestAnimationFrame(() => syncPlaylistNameMarquees($('move-pl-list')));
      if (!mvWasOpen) pushNav('move-pl-modal');
    }

    function closeMoveToPlaylistModal(skipHistory) {
      const modal = $('move-pl-modal');
      const wasOpen = !!(modal && !modal.classList.contains('view-hidden'));
      movingSongId = null;
      movingSongIds = null;
      movingSongCtx = null;
      if (!wasOpen) return;
      if (typeof hideWithAnim === 'function') hideWithAnim(modal, 170);
      else modal.classList.add('view-hidden');
      if (skipHistory !== true) popNav('move-pl-modal');
    }

    let queueDraftState = null;

    function formatSongMinutesCompact(song) {
      const sec = (typeof estimateSongDurationSec === 'function') ? estimateSongDurationSec(song) : 210;
      return Math.max(1, Math.round(sec / 60)) + 'm';
    }

    function computeAutoQueueName(songIds) {
      const songs = (Array.isArray(songIds) ? songIds : [])
        .map(id => state.songs.find(s => s.id === id))
        .filter(Boolean);
      if (!songs.length) return '';
      const styles = [];
      const seen = new Set();
      let hasGeneric = false;
      for (const s of songs) {
        const st = String(s.style || '').trim();
        const key = st.toLowerCase();
        if (!st || key === 'online' || key === 'outros') {
          hasGeneric = true;
          continue;
        }
        if (!seen.has(key)) {
          seen.add(key);
          styles.push(st);
        }
      }
      return (!hasGeneric && styles.length === 1) ? styles[0] : 'Variadas';
    }

    function getResolvedDraftQueueName() {
      if (!queueDraftState) return 'Fila de reprodução';
      const custom = String(queueDraftState.customName || '').trim();
      if (queueDraftState.nameEdited && custom) return custom;
      return computeAutoQueueName(queueDraftState.songIds) || 'Fila de reprodução';
    }

    function syncQueueNameInputUI() {
      const inp = $('queue-name-input');
      const badge = $('queue-name-auto-badge');
      if (!queueDraftState) return;
      const autoName = computeAutoQueueName(queueDraftState.songIds);
      const isCustom = !!(queueDraftState.nameEdited && String(queueDraftState.customName || '').trim());
      if (inp && document.activeElement !== inp) {
        inp.value = isCustom ? String(queueDraftState.customName).trim() : autoName;
      }
      if (badge) {
        badge.textContent = isCustom ? 'Personalizado' : 'Automático';
      }
    }

    function openQueueBuilderModal(sourcePlId, useExistingQueue, opts) {
      const existingQ = state.activeQueue || (typeof loadActiveQueue === 'function' ? loadActiveQueue() : null);
      const allowedIds = (opts && Array.isArray(opts.allowedSongIds))
        ? Array.from(new Set(opts.allowedSongIds.filter(id => state.songs.some(s => s.id === id))))
        : null;
      const hasScopedPool = !!(allowedIds && allowedIds.length > 0);
      const prefillIds = (opts && Array.isArray(opts.prefillSongIds))
        ? Array.from(new Set(opts.prefillSongIds.filter(id => state.songs.some(s => s.id === id))))
        : null;
      const hasPrefill = !!(prefillIds && prefillIds.length > 0);
      const targetPlId = (hasPrefill || hasScopedPool) ? null : (sourcePlId || (existingQ && existingQ.sourcePlaylistId) || null);
      const srcPl = targetPlId ? state.playlists.find(p => p.id === targetPlId) : null;
      const srcName = (opts && opts.sourceLabel)
        ? String(opts.sourceLabel).trim()
        : ((srcPl && srcPl.name) || (existingQ && existingQ.sourcePlaylistName) || 'Setlist');
      const isEditingExisting = !hasPrefill && !hasScopedPool && !!(useExistingQueue && existingQ);
      const initialSongs = hasPrefill
        ? prefillIds
        : (isEditingExisting && Array.isArray(existingQ.songIds)
            ? existingQ.songIds.filter(id => state.songs.some(s => s.id === id))
            : []);
      const prefillName = (opts && opts.suggestedName) ? String(opts.suggestedName).trim() : '';
      const hasCustomExisting = hasPrefill
        ? !!prefillName
        : (isEditingExisting && !!existingQ.nameEdited && !!String(existingQ.name || '').trim());
      const isFromFloatingFab = !!(opts && opts.fromFloatingQuickQueue);
      const createPlaylistMode = !!(opts && opts.createPlaylistMode);
      const customTabTargetId = (opts && opts.customTabTargetId) ? String(opts.customTabTargetId) : null;
      const targetCustomTab = customTabTargetId && Array.isArray(state.customTabs)
        ? state.customTabs.find(t => t && t.id === customTabTargetId)
        : null;
      const resolvedInitialSongs = targetCustomTab
        ? (Array.isArray(targetCustomTab.songIds) ? targetCustomTab.songIds.filter(id => state.songs.some(s => s.id === id)) : [])
        : initialSongs;
      queueDraftState = {
        queueId: (isEditingExisting && existingQ && existingQ.queueId) ? existingQ.queueId : uid('q'),
        sourcePlaylistId: srcPl ? srcPl.id : targetPlId,
        sourcePlaylistName: srcName,
        allowedSongIds: hasScopedPool ? allowedIds : null,
        songIds: resolvedInitialSongs,
        expanded: false,
        editingActiveQueue: isEditingExisting,
        nameEdited: hasCustomExisting,
        customName: hasPrefill ? prefillName : (hasCustomExisting ? String(existingQ.name).trim() : ''),
        sourceMode: hasScopedPool ? 'scoped' : (isFromFloatingFab ? 'all' : (srcPl ? 'current' : 'all')),
        otherPlaylistId: '',
        searchQuery: '',
        linkedPlaylistId: null,
        linkedPlaylistName: '',
        createPlaylistMode,
        customTabTargetId: customTabTargetId,
        _fromFloatingQuickQueue: isFromFloatingFab
      };
      const pickerTitleEl = document.querySelector('#queue-add-picker-sheet .queue-picker-head h3');
      if (pickerTitleEl) {
        pickerTitleEl.textContent = customTabTargetId
          ? 'Adicionar itens'
          : (createPlaylistMode ? 'Novo Setlist' : 'Montar fila');
      }
      const qModalEl = $('queue-builder-modal');
      if (qModalEl) {
        qModalEl.classList.toggle('is-custom-tab-mode', !!customTabTargetId);
        qModalEl.classList.toggle('is-create-playlist-mode', !!createPlaylistMode);
        qModalEl.classList.toggle('is-floating-quick-queue-mode', isFromFloatingFab && !customTabTargetId && !createPlaylistMode);
      }
      const qSep = document.querySelector('#queue-builder-modal .queue-head-title-sep');
      const qNameInp = $('queue-name-input');
      const qHelpBtn = $('btn-queue-help-info');
      const qCreatePlBtn = $('btn-queue-create-pl');
      const qCancelPlBtn = $('btn-queue-cancel-pl');
      const hideQueueOnlyControls = !!customTabTargetId || createPlaylistMode;
      if (qSep) qSep.classList.toggle('view-hidden', hideQueueOnlyControls);
      if (qNameInp) qNameInp.classList.toggle('view-hidden', hideQueueOnlyControls);
      if (qHelpBtn) qHelpBtn.classList.toggle('view-hidden', hideQueueOnlyControls);
      if (qCreatePlBtn) qCreatePlBtn.classList.toggle('view-hidden', hideQueueOnlyControls);
      if (qCancelPlBtn) qCancelPlBtn.classList.toggle('view-hidden', !(createPlaylistMode || isFromFloatingFab));
      if ($('queue-modal-title')) {
        $('queue-modal-title').textContent = customTabTargetId
          ? (targetCustomTab ? targetCustomTab.name : 'Seção')
          : (createPlaylistMode ? 'Novo Setlist' : (isEditingExisting ? 'Editar Fila' : 'Montar Fila'));
      }
      if (isFromFloatingFab) {
        const QUEUE_HELP_SEEN_KEY = 'ciframaster_queue_help_seen_v1';
        let alreadySeen = false;
        try { alreadySeen = localStorage.getItem(QUEUE_HELP_SEEN_KEY) === '1'; } catch (e) {}
        if (!alreadySeen) {
          try { localStorage.setItem(QUEUE_HELP_SEEN_KEY, '1'); } catch (e) {}
          setTimeout(() => {
            const qm = $('queue-builder-modal');
            if (qm && !qm.classList.contains('view-hidden') && typeof openQueueHelpModal === 'function') {
              openQueueHelpModal();
            }
          }, 180);
        }
      }
      if ($('queue-modal-title') && !customTabTargetId) {
        $('queue-modal-title').textContent = createPlaylistMode
          ? 'Novo Setlist'
          : (isEditingExisting ? 'Editar Fila' : 'Montar Fila');
      }
      if ($('queue-source-pl-name')) $('queue-source-pl-name').textContent = srcName;
      if ($('queue-filter-songs')) $('queue-filter-songs').value = '';
      renderQueueBuilderLists();
      const bodyEl = $('queue-editor-body');
      if (bodyEl) bodyEl.scrollTop = 0;
      const modal = $('queue-builder-modal');
      if (typeof cancelHideAnim === 'function') cancelHideAnim(modal);
      const wasOpen = !!(modal && !modal.classList.contains('view-hidden'));
      if (modal) modal.classList.remove('view-hidden');
      const dockBar = document.querySelector('#home-dock-wrap .home-dock') || $('home-dock-wrap');
      if (dockBar) {
        const dockRect = dockBar.getBoundingClientRect();
        const dockFromBottom = Math.max(0, Math.round(window.innerHeight - dockRect.top));
        if (dockFromBottom > 0) document.documentElement.style.setProperty('--cm-dock-h', `${dockFromBottom}px`);
      }
      document.body.classList.add('is-queue-builder-open');
      if (!createPlaylistMode && !customTabTargetId) {
        if (typeof tunerState !== 'undefined' && tunerState.open && typeof closeTunerView === 'function') closeTunerView(true);
        if (typeof metronomeState !== 'undefined' && metronomeState.open && typeof closeMetronomeView === 'function') closeMetronomeView(true);
        if ($('btn-home-tuner')) $('btn-home-tuner').classList.remove('active');
        if ($('btn-home-metronome')) $('btn-home-metronome').classList.remove('active');
        if ($('btn-create-quick-queue')) $('btn-create-quick-queue').classList.add('active');
        if ($('btn-home-dock-home')) $('btn-home-dock-home').classList.remove('active');
      }
      if (!wasOpen && typeof pushNav === 'function') pushNav('queue-modal');
    }

    function syncLiveQueueIfActive() {
      if (!queueDraftState || !queueDraftState.editingActiveQueue) return;
      if (!queueDraftState.songIds.length) {
        if (queueDraftState.queueId && typeof removeRecentEntryByKey === 'function') {
          removeRecentEntryByKey(`queue:${queueDraftState.queueId}`, false);
        }
        if (typeof clearActiveQueue === 'function') clearActiveQueue();
      } else if (typeof saveActiveQueue === 'function') {
        const isCustom = !!(queueDraftState.nameEdited && String(queueDraftState.customName || '').trim());
        saveActiveQueue({
          queueId: queueDraftState.queueId,
          name: getResolvedDraftQueueName(),
          nameEdited: isCustom,
          sourcePlaylistId: queueDraftState.sourcePlaylistId || null,
          sourcePlaylistName: queueDraftState.sourcePlaylistName || '',
          songIds: [...queueDraftState.songIds]
        });
      }
      if (typeof renderHome === 'function') renderHome({ skipEntryAnim: true });
    }

    function addSongIdToDraftQueue(sid) {
      if (!queueDraftState || !sid || !state.songs.some(s => s.id === sid)) return false;
      if (queueDraftState.songIds.includes(sid)) return false;
      queueDraftState.songIds.push(sid);
      if (queueDraftState.customTabTargetId) {
        const targetTab = (Array.isArray(state.customTabs) ? state.customTabs : []).find(t => t && t.id === queueDraftState.customTabTargetId);
        if (targetTab) {
          if (!Array.isArray(targetTab.songIds)) targetTab.songIds = [];
          if (!targetTab.songIds.includes(sid)) {
            targetTab.songIds.push(sid);
            if (typeof saveCustomTabs === 'function') saveCustomTabs(false);
            if (typeof renderHome === 'function') renderHome({ skipEntryAnim: true });
          }
        }
      }
      if (queueDraftState.linkedPlaylistId) {
        const targetPl = state.playlists.find(p => p.id === queueDraftState.linkedPlaylistId);
        if (targetPl && !targetPl.songIds.includes(sid)) {
          targetPl.songIds.push(sid);
          if (typeof touchPlaylist === 'function') touchPlaylist(targetPl);
          saveData();
          if (typeof renderHome === 'function') renderHome({ skipEntryAnim: true });
          const addedSong = state.songs.find(x => x.id === sid);
          showToast(`"${addedSong ? addedSong.title : 'Música'}" adicionada à fila e em "${targetPl.name}"!`, 'success');
        }
      }
      syncLiveQueueIfActive();
      renderQueueBuilderLists();
      return true;
    }

    function closeQueuePlayModeModal(skipHistory) {
      const modal = $('queue-play-mode-modal');
      const wasOpen = !!(modal && !modal.classList.contains('view-hidden'));
      if (!wasOpen) return;
      if (typeof hideWithAnim === 'function') hideWithAnim(modal, 150);
      else modal.classList.add('view-hidden');
      if (skipHistory !== true && typeof popNav === 'function') popNav('queue-mode-modal');
    }

    function openQueuePlayModeModal() {
      if (!queueDraftState || !Array.isArray(queueDraftState.songIds) || !queueDraftState.songIds.length) {
        showToast('Adicione pelo menos uma música na fila.', 'info');
        return;
      }
      const subEl = $('queue-play-mode-sub');
      if (subEl) {
        const n = queueDraftState.songIds.length;
        subEl.textContent = `${n} ${n === 1 ? 'música selecionada' : 'músicas selecionadas'} na fila. Escolha como reproduzir:`;
      }
      const modal = $('queue-play-mode-modal');
      if (!modal) {
        launchCustomQueue(false);
        return;
      }
      if (typeof cancelHideAnim === 'function') cancelHideAnim(modal);
      const wasOpen = !modal.classList.contains('view-hidden');
      modal.classList.remove('view-hidden');
      if (typeof syncPlayGearFirstUseTip === 'function') syncPlayGearFirstUseTip();
      if (!wasOpen && typeof pushNav === 'function') pushNav('queue-mode-modal');
    }

    function closeQueueBuilderModal(skipHistory, instantSwitch) {
      closeQueuePlayModeModal(true);
      if (typeof closeQueueHelpModal === 'function') closeQueueHelpModal(true);
      if ($('btn-create-quick-queue')) $('btn-create-quick-queue').classList.remove('active');
      if (!instantSwitch && $('btn-home-dock-home')) $('btn-home-dock-home').classList.add('active');
      if (queueDraftState && queueDraftState._fromFloatingQuickQueue) {
        if (!queueDraftState.customTabTargetId && !queueDraftState.createPlaylistMode && typeof setFloatingQuickQueueIds === 'function') {
          setFloatingQuickQueueIds(Array.isArray(queueDraftState.songIds) ? queueDraftState.songIds : []);
        }
        queueDraftState._fromFloatingQuickQueue = false;
      }
      const modal = $('queue-builder-modal');
      const wasOpen = !!(modal && !modal.classList.contains('view-hidden'));
      const cleanupAfterClose = () => {
        if (modal && !modal.classList.contains('view-hidden')) return;
        const pickerSheet = $('queue-add-picker-sheet');
        if (window.queueCreatePager && window.queueCreatePager.isActive()) {
          window.queueCreatePager.destroy();
        }
        if (pickerSheet) {
          pickerSheet.classList.add('view-hidden');
          pickerSheet.classList.remove('is-pl-create-pager');
        }
        document.body.classList.remove('is-queue-picker-open');
        document.body.classList.remove('is-queue-builder-open');
      };
      if (!wasOpen) {
        cleanupAfterClose();
        return;
      }
      if (!instantSwitch && typeof hideWithAnim === 'function') {
        hideWithAnim(modal, 240, cleanupAfterClose);
      } else {
        modal.classList.add('view-hidden');
        cleanupAfterClose();
      }
      if (skipHistory !== true && typeof popNav === 'function') {
        popNav('queue-subview');
        popNav('queue-modal');
      }
    }

    // Destaca o trecho filtrado usando a mesma comparação (minúsculas, substring) que filtra a lista.
    function highlightQueuePickerMatches(rootEl, query) {
      if (!rootEl) return;
      rootEl.querySelectorAll('mark.queue-match-hl').forEach(m => m.replaceWith(document.createTextNode(m.textContent)));
      rootEl.normalize();
      if (!query) return;
      rootEl.querySelectorAll('.cm-song-title, .song-title, .cm-song-artist, .song-artist, .pl-edit-title, .queue-row-sub-artist').forEach(el => {
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null);
        const nodes = [];
        let n;
        while ((n = walker.nextNode())) nodes.push(n);
        nodes.forEach(node => {
          if (!node.parentNode || node.parentNode.classList.contains('queue-match-hl')) return;
          const orig = node.nodeValue || '';
          const lower = orig.toLowerCase();
          if (lower.length !== orig.length || !lower.includes(query)) return;
          if (query.length === 1 && !(nodes[0] === node && lower.startsWith(query))) return;
          const frag = document.createDocumentFragment();
          let cursor = 0;
          let pos = lower.indexOf(query);
          while (pos !== -1) {
            if (query.length === 1 && pos > 0) break;
            if (pos > cursor) frag.appendChild(document.createTextNode(orig.slice(cursor, pos)));
            const mark = document.createElement('mark');
            mark.className = 'queue-match-hl';
            mark.textContent = orig.slice(pos, pos + query.length);
            frag.appendChild(mark);
            cursor = pos + query.length;
            pos = lower.indexOf(query, cursor);
          }
          if (cursor < orig.length) frag.appendChild(document.createTextNode(orig.slice(cursor)));
          node.parentNode.replaceChild(frag, node);
        });
      });
    }

    function renderQueueBuilderLists() {
      if (!queueDraftState) return;
      const selEl = $('queue-selected-list');
      const availEl = $('queue-available-list');
      const moreWrap = $('queue-selected-more-wrap');
      const moreBtn = $('btn-queue-toggle-more');
      const countBadge = $('queue-modal-count-badge');
      const playSeqBtn = $('btn-queue-play-seq');
      const createPlBtn = $('btn-queue-create-pl');
      const clearBtn = $('btn-queue-clear');
      if (!selEl || !availEl) return;

      const validQueueIds = (queueDraftState.songIds || []).filter(id => state.songs.some(s => s.id === id));
      queueDraftState.songIds = validQueueIds;
      syncQueueNameInputUI();
      const queueSongs = validQueueIds.map(id => state.songs.find(s => s.id === id)).filter(Boolean);
      const durTxt = (queueSongs.length && typeof formatPlaylistTotalDuration === 'function')
        ? formatPlaylistTotalDuration(queueSongs)
        : '';

      if (countBadge) {
        const cntLabel = queueDraftState.customTabTargetId
          ? `${queueSongs.length} ${queueSongs.length === 1 ? 'música' : 'músicas'}`
          : (queueDraftState.createPlaylistMode
              ? `${queueSongs.length} ${queueSongs.length === 1 ? 'música selecionada' : 'músicas selecionadas'}`
              : `${queueSongs.length} ${queueSongs.length === 1 ? 'música na fila' : 'músicas na fila'}`);
        countBadge.textContent = durTxt ? `${cntLabel} · ${durTxt}` : cntLabel;
      }
      if (playSeqBtn) {
        playSeqBtn.textContent = (queueDraftState.customTabTargetId || queueDraftState.createPlaylistMode) ? 'Concluir' : 'Tocar Fila';
        playSeqBtn.classList.remove('view-hidden');
      }
      if ($('queue-v2-empty')) {
        $('queue-v2-empty').classList.toggle('view-hidden', queueSongs.length > 0);
      }
      const isCustomTabPicker = !!queueDraftState.customTabTargetId;
      const targetCustomTabObj = isCustomTabPicker
        ? (Array.isArray(state.customTabs) ? state.customTabs : []).find(t => t && t.id === queueDraftState.customTabTargetId)
        : null;
      const customPlCnt = targetCustomTabObj && Array.isArray(targetCustomTabObj.playlistIds) ? targetCustomTabObj.playlistIds.length : 0;
      const pickerAddedTotal = isCustomTabPicker ? (queueSongs.length + customPlCnt) : queueSongs.length;

      const pickerBottomBar = $('queue-picker-bottom-bar');
      const pickerBottomCnt = $('queue-picker-bottom-count');
      const pickerPlayBtn = $('btn-queue-picker-play');
      const pickerCancelBtn = $('btn-queue-picker-cancel');
      if (pickerBottomBar) {
        pickerBottomBar.classList.toggle('view-hidden', pickerAddedTotal === 0);
      }
      if (pickerCancelBtn) {
        pickerCancelBtn.classList.toggle(
          'view-hidden',
          !(queueDraftState.createPlaylistMode || queueDraftState._fromFloatingQuickQueue)
        );
      }
      if (pickerBottomCnt) {
        if (isCustomTabPicker) {
          pickerBottomCnt.textContent = `Ver adicionadas (${pickerAddedTotal})`;
        } else if (queueDraftState.createPlaylistMode) {
          pickerBottomCnt.textContent = `Ver adicionadas (${queueSongs.length})`;
        } else {
          pickerBottomCnt.textContent = `Ver fila (${queueSongs.length})`;
        }
      }
      if (pickerPlayBtn) {
        if (isCustomTabPicker || queueDraftState.createPlaylistMode) {
          pickerPlayBtn.innerHTML = `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg><span>Concluir</span>`;
        } else {
          pickerPlayBtn.innerHTML = `<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" stroke="none" aria-hidden="true"><polygon points="6 4 20 12 6 20 6 4"/></svg><span>Tocar</span>`;
        }
      }
      if (playSeqBtn) playSeqBtn.disabled = queueSongs.length === 0;
      if (clearBtn) clearBtn.disabled = queueSongs.length === 0;

      const linkedPl = queueDraftState.linkedPlaylistId
        ? state.playlists.find(p => p.id === queueDraftState.linkedPlaylistId)
        : null;
      if (!linkedPl) {
        queueDraftState.linkedPlaylistId = null;
        queueDraftState.linkedPlaylistName = '';
      }
      if (createPlBtn) {
        createPlBtn.disabled = queueSongs.length === 0 && !linkedPl;
        createPlBtn.classList.toggle('is-linked', !!linkedPl);
        createPlBtn.textContent = linkedPl ? `Setlist: ${linkedPl.name}` : 'Criar setlist';
      }

      const reorderSvg = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m8 7 4-4 4 4"/><line x1="6" y1="12" x2="18" y2="12"/><path d="m8 17 4 4 4-4"/></svg>';
      const visibleQueueSongs = queueSongs;
      if (moreWrap) {
        moreWrap.classList.add('view-hidden');
      }

      const selWrap = $('queue-selected-wrap');
      if (selWrap) selWrap.classList.toggle('view-hidden', queueSongs.length === 0);
      if (queueSongs.length === 0) {
        selEl.innerHTML = '';
      } else {
        selEl.innerHTML = visibleQueueSongs.map((s, idx) => {
          const removeBtnHtml = `
            <button type="button" class="btn-sm btn-danger pl-act-btn queue-rem-btn" data-queue-rem-idx="${idx}" title="Remover da fila" aria-label="Remover ${escapeHtml(s.title)} da fila">
              <svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
            </button>`;
          if (typeof window.renderUnifiedSongRowInnerHtml === 'function') {
            return `
              <div class="pl-edit-row queue-row-item cm-song-row is-loose-song-card" data-queue-song-id="${escapeHtml(s.id)}">
                ${window.renderUnifiedSongRowInnerHtml(s, {
                  titleClass: 'song-title',
                  artistClass: 'song-artist',
                  rightClass: '',
                  keyClass: 'loose-song-key-end',
                  showCapo: true,
                  showTuning: true,
                  showNewDot: false,
                  extraActionsHtml: removeBtnHtml
                })}
              </div>
            `;
          }
          const minsTxt = formatSongMinutesCompact(s);
          const keyTxt = s.key || (typeof detectKeyFromContent === 'function' ? detectKeyFromContent(s.content) : 'C') || 'C';
          return `
            <div class="pl-edit-row queue-row-item" data-queue-song-id="${escapeHtml(s.id)}">
              <div class="pl-edit-info">
                <div class="pl-edit-text">
                  <div class="pl-edit-title">${escapeHtml(s.title)}</div>
                  <div class="pl-edit-sub queue-row-sub">
                    <span class="queue-row-sub-artist">${escapeHtml(s.artist || 'Artista')}</span>
                    <span aria-hidden="true">·</span>
                    <span class="queue-row-sub-meta">${escapeHtml(keyTxt)}</span>
                    <span aria-hidden="true">·</span>
                    <span class="queue-row-sub-meta">${escapeHtml(minsTxt)}</span>
                  </div>
                </div>
              </div>
              <div class="pl-edit-actions">
                ${removeBtnHtml}
              </div>
            </div>
          `;
        }).join('');
      }

      const srcPl = queueDraftState.sourcePlaylistId
        ? state.playlists.find(p => p.id === queueDraftState.sourcePlaylistId)
        : null;
      const isScopedPool = Array.isArray(queueDraftState.allowedSongIds) && queueDraftState.allowedSongIds.length > 0;
      const isQuickFabMode = !!(queueDraftState._fromFloatingQuickQueue || queueDraftState.createPlaylistMode) && !isScopedPool;
      const customTabsList = Array.isArray(state.customTabs)
        ? state.customTabs.filter(t => t && t.id && String(t.name || '').trim())
        : [];

      const otherBar = $('queue-other-pls-bar');
      const filterInp = $('queue-filter-songs');
      const sourceTabsEl = $('queue-source-tabs') || document.querySelector('#queue-builder-modal .queue-source-tabs');
      const pickerSheetEl = $('queue-add-picker-sheet');
      const isCreatePager = !!(isQuickFabMode && window.queueCreatePager && typeof window.Swiper === 'function');
      if (pickerSheetEl) {
        pickerSheetEl.classList.toggle('is-pl-create-pager', isCreatePager);
      }

      let mode = isScopedPool
        ? 'scoped'
        : (queueDraftState.sourceMode || (isQuickFabMode ? 'all' : (srcPl ? 'current' : 'all')));

      if (isQuickFabMode) {
        const validQuickModes = new Set([
          'all', 'all-setlists', 'favorites', 'cat:style', 'cat:tuning', 'cat:key', 'cat:artist',
          ...customTabsList.map(t => `custom:${t.id}`)
        ]);
        if (!validQuickModes.has(mode)) {
          mode = 'all';
          queueDraftState.sourceMode = mode;
        }
      }

      const inQueueSet = new Set(validQueueIds);

      let tabsDef = [];
      if (sourceTabsEl) {
        sourceTabsEl.classList.toggle('view-hidden', isScopedPool);
        sourceTabsEl.classList.toggle('is-quick-mode', isQuickFabMode);
        if (!isScopedPool) {
          const customTabHasRemaining = (t) => {
            const ids = new Set();
            (Array.isArray(t.songIds) ? t.songIds : []).forEach(id => {
              if (id && state.songs.some(s => s.id === id)) ids.add(id);
            });
            (Array.isArray(t.playlistIds) ? t.playlistIds : []).forEach(pid => {
              const pl = state.playlists.find(p => p.id === pid);
              if (pl && Array.isArray(pl.songIds)) {
                pl.songIds.forEach(id => { if (id && state.songs.some(s => s.id === id)) ids.add(id); });
              }
            });
            if (ids.size === 0) return false;
            for (const id of ids) {
              if (!inQueueSet.has(id)) return true;
            }
            return false;
          };
          tabsDef = isQuickFabMode
            ? [
                { id: 'all', label: 'Todas' },
                { id: 'all-setlists', label: 'Setlists' },
                { id: 'favorites', label: 'Favoritos' },
                { id: 'cat:style', label: 'Estilo' },
                { id: 'cat:tuning', label: 'Afinação' },
                { id: 'cat:key', label: 'Tom' },
                { id: 'cat:artist', label: 'Artista' },
                ...customTabsList
                  .filter(t => (!queueDraftState.customTabTargetId || t.id !== queueDraftState.customTabTargetId) && (mode === `custom:${t.id}` || customTabHasRemaining(t)))
                  .map(t => ({ id: `custom:${t.id}`, label: t.name }))
              ]
            : [
                { id: 'all', label: 'Todas' },
                { id: 'current', label: 'Setlist' },
                { id: 'others', label: 'Outros setlists' }
              ];
          if (isCreatePager) {
            const availTabsSet = new Set(tabsDef.map(t => t.id));
            if (!availTabsSet.has(mode)) {
              mode = 'all';
              queueDraftState.sourceMode = mode;
            }
            const sig = tabsDef.map(t => `${t.id}\x1f${t.label}`).join('\x1e');
            const hasInd = !!sourceTabsEl.querySelector('#queue-source-sliding-indicator');
            if (sourceTabsEl.dataset.cmTabsSig !== sig || !hasInd) {
              sourceTabsEl.dataset.cmTabsSig = sig;
              sourceTabsEl.innerHTML = `<span class="queue-source-sliding-indicator" id="queue-source-sliding-indicator" aria-hidden="true"></span>` +
                tabsDef.map(t => {
                  const isAct = t.id === mode;
                  return `<button type="button" class="queue-source-tab ${isAct ? 'active' : ''}" data-queue-src="${escapeHtml(t.id)}" role="tab" aria-selected="${isAct ? 'true' : 'false'}">${escapeHtml(t.label)}</button>`;
                }).join('');
            }
          } else {
            sourceTabsEl.dataset.cmTabsSig = '';
            sourceTabsEl.innerHTML = tabsDef.map(t => {
              const isAct = t.id === mode;
              return `<button type="button" class="queue-source-tab ${isAct ? 'active' : ''}" data-queue-src="${escapeHtml(t.id)}" role="tab" aria-selected="${isAct ? 'true' : 'false'}">${escapeHtml(t.label)}</button>`;
            }).join('');
          }
        }
      }

      const sortPickerSongs = (arr) => {
        const mode = (queueDraftState && queueDraftState.sortMode) || 'az';
        const list = [...arr];
        if (mode === 'za') return list.sort((a, b) => (b.title || '').localeCompare(a.title || '', 'pt-BR'));
        if (mode === 'freq') {
          return list.sort((a, b) =>
            (Number(b.playCount || b.views || 0) - Number(a.playCount || a.views || 0)) ||
            (a.title || '').localeCompare(b.title || '', 'pt-BR')
          );
        }
        if (mode === 'artist') return list.sort((a, b) => (a.artist || '').localeCompare(b.artist || '', 'pt-BR') || (a.title || '').localeCompare(b.title || '', 'pt-BR'));
        if (mode === 'recent') return list.sort((a, b) => (Number(b.updatedAt || b.createdAt || 0) - Number(a.updatedAt || a.createdAt || 0)));
        if (mode === 'key') {
          const chromaticRank = (rawKey) => {
            const k = String(rawKey || '').trim();
            const m = k.match(/^([A-G])([#b]?)(m?)/i);
            if (!m) return 999;
            const base = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1].toUpperCase()];
            if (base === undefined) return 999;
            const acc = m[2] === '#' ? 1 : (m[2] === 'b' ? -1 : 0);
            const semi = (base + acc + 12) % 12;
            const minor = m[3] ? 0.5 : 0;
            return semi + minor;
          };
          return list.sort((a, b) =>
            (chromaticRank(a.key) - chromaticRank(b.key)) ||
            (a.title || '').localeCompare(b.title || '', 'pt-BR')
          );
        }
        return list.sort((a, b) => (a.title || '').localeCompare(b.title || '', 'pt-BR'));
      };

      // Uma única capa já disponível no repertório; sem buscar novas imagens.
      const pickerCoverCache = new Map();
      const renderPickerGroupCover = (songs, playlist = null) => {
        const validUrl = url => typeof _isValidArtUrl === 'function' && _isValidArtUrl(url);
        const arts = playlist && Array.isArray(playlist.coverArts) ? playlist.coverArts : [];
        let url = (arts.find(a => a && validUrl(a.url)) || {}).url || '';
        if (!url && typeof _lookupCachedSongCoverUrl === 'function') {
          // Limita a consulta ao cache para manter a lista responsiva em repertórios grandes.
          for (const song of songs.slice(0, 8)) {
            if (!pickerCoverCache.has(song.id)) pickerCoverCache.set(song.id, _lookupCachedSongCoverUrl(song));
            const cached = pickerCoverCache.get(song.id);
            if (validUrl(cached)) {
              url = cached;
              break;
            }
          }
        }
        const icon = playlist
          ? '<path d="M4 6h12M4 10h12M4 14h7m9-5v9m-3-3h6"/>'
          : '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>';
        return `<span class="queue-picker-cover" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${icon}</svg>
          ${url ? `<img src="${escapeHtml(url)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.remove()"/>` : ''}
        </span>`;
      };

      const renderSongsHtml = (songsArr, emptyMsg) => {
        if (!songsArr.length) {
          return `<div style="color:var(--text-muted);font-size:0.84rem;padding:8px 2px;">${emptyMsg}</div>`;
        }
        return sortPickerSongs(songsArr).map(s => {
          const addBtnHtml = `
            <button type="button" class="btn-sm queue-add-btn" data-queue-add="${escapeHtml(s.id)}" title="Adicionar à fila" aria-label="Adicionar ${escapeHtml(s.title)} à fila">
              <svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14"/><path d="M5 12h14"/></svg>
            </button>`;
          if (typeof window.renderUnifiedSongRowInnerHtml === 'function') {
            return `
              <div class="pl-avail-row queue-avail-row cm-song-row is-loose-song-card">
                ${window.renderUnifiedSongRowInnerHtml(s, {
                  titleClass: 'song-title',
                  artistClass: 'song-artist',
                  rightClass: '',
                  keyClass: 'loose-song-key-end',
                  showCapo: true,
                  showTuning: true,
                  showNewDot: false,
                  inlineMeta: true,
                  extraActionsHtml: addBtnHtml
                })}
              </div>
            `;
          }
          const minsTxt = formatSongMinutesCompact(s);
          const keyTxt = s.key || (typeof detectKeyFromContent === 'function' ? detectKeyFromContent(s.content) : 'C') || 'C';
          return `
            <div class="pl-avail-row queue-avail-row">
              ${renderPickerGroupCover([s])}
              <div class="pl-edit-text">
                <div class="pl-edit-title">${escapeHtml(s.title)}</div>
                <div class="pl-edit-sub queue-row-sub">
                  ${renderSongSecondaryLineHtml(s, { artistClass: 'queue-row-sub-artist', key: keyTxt, extras: [minsTxt] })}
                </div>
              </div>
              ${addBtnHtml}
            </div>
          `;
        }).join('');
      };

      const queueFilterQuery = (queueDraftState.searchQuery || (filterInp ? filterInp.value : '') || '').toLowerCase().trim();

      const buildQueueModePayload = (tabMode, isPreview) => {
        let html = '';
        let otherBarHtml = '';
        let showOtherBar = false;
        let showFilter = true;
        let filterPlaceholder = 'Filtrar músicas...';
        let targetPls = [];
        const qTxt = !isPreview ? (queueDraftState.searchQuery || (filterInp ? filterInp.value : '') || '').toLowerCase().trim() : '';
        // 1 letra: apenas itens que começam com ela; 2 ou mais: contém o texto.
        const qMatch = (text) => {
          const t = String(text || '').toLowerCase();
          return qTxt.length === 1 ? t.startsWith(qTxt) : t.includes(qTxt);
        };

        if (tabMode === 'scoped') {
          const scopedSongs = queueDraftState.allowedSongIds
            .filter(id => !inQueueSet.has(id))
            .map(id => state.songs.find(s => s.id === id))
            .filter(Boolean);
          const availSongs = scopedSongs.filter(s =>
            !qTxt || qMatch(s.title) || qMatch(s.artist)
          );
          const srcLbl = queueDraftState.sourcePlaylistName || 'esta seção';
          const emptyMsg = qTxt
            ? `Nenhuma música encontrada em "${escapeHtml(srcLbl)}".`
            : `Todas as músicas de "${escapeHtml(srcLbl)}" já estão na fila.`;
          html = renderSongsHtml(availSongs, emptyMsg);
        } else if (tabMode === 'others' || tabMode === 'all-setlists') {
          const showAllPls = tabMode === 'all-setlists';
          targetPls = showAllPls
            ? state.playlists
            : state.playlists.filter(p => !srcPl || p.id !== srcPl.id);
          const chosenOther = (!isPreview && queueDraftState.otherPlaylistId)
            ? targetPls.find(p => p.id === queueDraftState.otherPlaylistId)
            : null;
          if (!chosenOther) {
            filterPlaceholder = 'Filtrar setlists...';
            if (!isPreview) queueDraftState.otherPlaylistId = '';
            const availPls = targetPls.filter(p => {
              const pSongs = (p.songIds || []).map(id => state.songs.find(s => s.id === id)).filter(Boolean);
              if (!pSongs.some(s => !inQueueSet.has(s.id))) return false;
              return !qTxt || qMatch(p.name);
            });
            if (targetPls.length === 0) {
              html = `<div style="color:var(--text-muted);font-size:0.84rem;padding:8px 2px;">${showAllPls ? 'Você ainda não tem setlists criados.' : 'Você ainda não tem outros setlists.'}</div>`;
            } else if (availPls.length === 0) {
              html = `<div style="color:var(--text-muted);font-size:0.84rem;padding:8px 2px;">${qTxt ? 'Nenhum setlist encontrado.' : 'Todos os setlists já foram adicionados.'}</div>`;
            } else {
              html = availPls.map(p => {
                const pSongs = (p.songIds || []).map(id => state.songs.find(s => s.id === id)).filter(Boolean);
                const remainingSongs = pSongs.filter(s => !inQueueSet.has(s.id));
                const pDur = (remainingSongs.length && typeof formatPlaylistTotalDuration === 'function') ? formatPlaylistTotalDuration(remainingSongs) : '';
                const pCntTxt = `${remainingSongs.length} ${remainingSongs.length === 1 ? 'música' : 'músicas'}`;
                return `
                  <div class="queue-other-pl-row">
                    <button type="button" class="queue-other-pl-card" data-queue-pick-other="${escapeHtml(p.id)}">
                      ${renderPickerGroupCover(remainingSongs, p)}
                      <div class="pl-edit-text">
                        <div class="pl-edit-title">${escapeHtml(p.name)}</div>
                        <div class="pl-edit-sub">${pCntTxt}${pDur ? ' · ' + escapeHtml(pDur) : ''}</div>
                      </div>
                      <svg class="ico-svg ico-svg-sm queue-other-pl-card-chev" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>
                    </button>
                    <button type="button" class="btn-sm queue-add-btn queue-add-all-pl-btn" data-queue-add-all-pl="${escapeHtml(p.id)}" title="Adicionar setlist inteiro" aria-label="Adicionar setlist ${escapeHtml(p.name)}">
                      <svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14"/><path d="M5 12h14"/></svg>
                    </button>
                  </div>
                `;
              }).join('');
            }
          } else {
            showOtherBar = true;
            otherBarHtml = `
              <button type="button" class="queue-other-back-btn" id="btn-queue-other-back">
                <svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>
                <span>${showAllPls ? 'Setlists' : 'Outros setlists'}</span>
              </button>
              <strong class="queue-other-picked-name">${escapeHtml(chosenOther.name)}</strong>
            `;
            const otherIds = Array.isArray(chosenOther.songIds)
              ? chosenOther.songIds.filter(id => state.songs.some(s => s.id === id))
              : [];
            const availSongs = otherIds
              .filter(id => !inQueueSet.has(id))
              .map(id => state.songs.find(s => s.id === id))
              .filter(Boolean)
              .filter(s => !qTxt || qMatch(s.title) || qMatch(s.artist));
            const emptyMsg = otherIds.length
              ? (qTxt ? 'Nenhuma música encontrada neste setlist.' : 'Todas as músicas deste setlist já estão na fila.')
              : 'Este setlist não possui músicas.';
            html = renderSongsHtml(availSongs, emptyMsg);
          }
        } else if (tabMode === 'favorites') {
          filterPlaceholder = 'Filtrar favoritas...';
          const favObj = state.favorites || (typeof loadFavorites === 'function' ? loadFavorites() : { songIds: [], playlistIds: [] });
          const favPoolIds = [];
          const seenFav = new Set();
          const pushFavId = (id) => {
            if (id && !seenFav.has(id) && state.songs.some(s => s.id === id)) {
              seenFav.add(id);
              favPoolIds.push(id);
            }
          };
          (Array.isArray(favObj.songIds) ? favObj.songIds : []).forEach(pushFavId);
          (Array.isArray(favObj.playlistIds) ? favObj.playlistIds : []).forEach(pid => {
            const pl = state.playlists.find(p => p.id === pid);
            if (pl && Array.isArray(pl.songIds)) pl.songIds.forEach(pushFavId);
          });
          const remainingFav = favPoolIds
            .filter(id => !inQueueSet.has(id))
            .map(id => state.songs.find(s => s.id === id))
            .filter(Boolean);
          const availSongs = remainingFav.filter(s =>
            !qTxt || qMatch(s.title) || qMatch(s.artist)
          );
          const emptyMsg = favPoolIds.length
            ? (qTxt ? 'Nenhuma cifra favorita encontrada.' : 'Todas as suas músicas favoritas já estão na fila.')
            : 'Você ainda não marcou nenhuma cifra ou setlist como favorito.';
          html = renderSongsHtml(availSongs, emptyMsg);
        } else if (String(tabMode).startsWith('custom:')) {
          const cId = String(tabMode).slice(7);
          const cTab = customTabsList.find(t => t.id === cId);
          const customPoolIds = [];
          const seenCustom = new Set();
          const pushCustomId = (id) => {
            if (id && !seenCustom.has(id) && state.songs.some(s => s.id === id)) {
              seenCustom.add(id);
              customPoolIds.push(id);
            }
          };
          if (cTab) {
            (Array.isArray(cTab.songIds) ? cTab.songIds : []).forEach(pushCustomId);
            (Array.isArray(cTab.playlistIds) ? cTab.playlistIds : []).forEach(pid => {
              const pl = state.playlists.find(p => p.id === pid);
              if (pl && Array.isArray(pl.songIds)) pl.songIds.forEach(pushCustomId);
            });
          }
          const remainingCustom = customPoolIds
            .filter(id => !inQueueSet.has(id))
            .map(id => state.songs.find(s => s.id === id))
            .filter(Boolean);
          const availSongs = remainingCustom.filter(s =>
            !qTxt || qMatch(s.title) || qMatch(s.artist)
          );
          const cName = cTab ? cTab.name : 'esta seção';
          const emptyMsg = customPoolIds.length
            ? (qTxt ? `Nenhuma cifra encontrada em "${escapeHtml(cName)}".` : `Todas as músicas de "${escapeHtml(cName)}" já estão na fila.`)
            : `Nenhuma música adicionada em "${escapeHtml(cName)}".`;
          html = renderSongsHtml(availSongs, emptyMsg);
        } else if (String(tabMode).startsWith('cat:')) {
          const catType = String(tabMode).slice(4);
          const catTitleMap = { style: 'Estilo', tuning: 'Afinação', key: 'Tom', artist: 'Artista' };
          const catFilterPlaceholderMap = { style: 'Filtrar estilos...', tuning: 'Filtrar afinações...', key: 'Filtrar tons...', artist: 'Filtrar artistas...' };
          const catLabel = catTitleMap[catType] || 'Categoria';
          const getVal = (s) => {
            if (catType === 'style') return (s && s.style ? String(s.style).trim() : '') || 'Sem estilo';
            if (catType === 'tuning') return (s && s.tuning ? String(s.tuning).trim() : '') || 'Padrão';
            if (catType === 'key') return (s && s.key ? String(s.key).trim() : '') || (typeof detectKeyFromContent === 'function' ? detectKeyFromContent(s.content) : '') || 'Sem tom';
            if (catType === 'artist') return (s && s.artist ? String(s.artist).trim() : '') || 'Sem artista';
            return 'Outros';
          };
          const groupsMap = new Map();
          state.songs.forEach(s => {
            const val = getVal(s);
            if (!groupsMap.has(val)) groupsMap.set(val, []);
            groupsMap.get(val).push(s);
          });
          const groupEntries = Array.from(groupsMap.entries())
            .map(([name, list]) => [name, list.filter(s => !inQueueSet.has(s.id))])
            .filter(([, rem]) => rem.length > 0)
            .sort((a, b) => a[0].localeCompare(b[0], 'pt-BR'));
          const chosenCat = (!isPreview && queueDraftState.otherCategoryMode === tabMode && queueDraftState.otherCategoryVal && groupsMap.has(queueDraftState.otherCategoryVal))
            ? queueDraftState.otherCategoryVal
            : '';
          if (!chosenCat) {
            filterPlaceholder = catFilterPlaceholderMap[catType] || 'Filtrar...';
            if (!isPreview) {
              queueDraftState.otherCategoryVal = '';
              queueDraftState.otherCategoryMode = tabMode;
            }
            const filteredGroups = qTxt
              ? groupEntries.filter(([name]) => qMatch(name))
              : groupEntries;
            if (groupsMap.size === 0) {
              html = `<div style="color:var(--text-muted);font-size:0.84rem;padding:8px 2px;">Nenhuma cifra encontrada.</div>`;
            } else if (filteredGroups.length === 0) {
              html = `<div style="color:var(--text-muted);font-size:0.84rem;padding:8px 2px;">${qTxt ? 'Nenhum grupo encontrado.' : 'Todas as cifras desta categoria já foram adicionadas.'}</div>`;
            } else {
              html = filteredGroups.map(([name, list]) => {
                const cntTxt = `${list.length} ${list.length === 1 ? 'música' : 'músicas'}`;
                return `
                  <button type="button" class="queue-other-pl-card" data-queue-pick-cat="${escapeHtml(name)}">
                    ${renderPickerGroupCover(list)}
                    <div class="pl-edit-text">
                      <div class="pl-edit-title">${escapeHtml(name)}</div>
                      <div class="pl-edit-sub">${cntTxt}</div>
                    </div>
                    <svg class="ico-svg ico-svg-sm queue-other-pl-card-chev" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>
                  </button>
                `;
              }).join('');
            }
          } else {
            showOtherBar = true;
            otherBarHtml = `
              <button type="button" class="queue-other-back-btn" id="btn-queue-other-back">
                <svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>
                <span>${escapeHtml(catLabel)}</span>
              </button>
              <strong class="queue-other-picked-name">${escapeHtml(chosenCat)}</strong>
            `;
            const catSongs = groupsMap.get(chosenCat) || [];
            const availSongs = catSongs.filter(s =>
              !inQueueSet.has(s.id) &&
              (!qTxt || qMatch(s.title) || qMatch(s.artist))
            );
            const emptyMsg = catSongs.length
              ? (qTxt ? `Nenhuma música encontrada em "${escapeHtml(chosenCat)}".` : `Todas as músicas de "${escapeHtml(chosenCat)}" já estão na fila.`)
              : 'Nenhuma música neste grupo.';
            html = renderSongsHtml(availSongs, emptyMsg);
          }
        } else if (tabMode === 'all') {
          const availSongs = state.songs.filter(s =>
            !inQueueSet.has(s.id) &&
            (!qTxt || qMatch(s.title) || qMatch(s.artist))
          );
          const emptyMsg = qTxt ? 'Nenhuma cifra encontrada no repertório.' : 'Todas as cifras do repertório já estão na fila.';
          html = renderSongsHtml(availSongs, emptyMsg);
        } else {
          const sourceIds = srcPl && Array.isArray(srcPl.songIds)
            ? srcPl.songIds.filter(id => state.songs.some(s => s.id === id))
            : [];
          const availSongs = sourceIds
            .filter(id => !inQueueSet.has(id))
            .map(id => state.songs.find(s => s.id === id))
            .filter(Boolean)
            .filter(s => !qTxt || qMatch(s.title) || qMatch(s.artist));
          const emptyMsg = sourceIds.length
            ? (qTxt ? 'Nenhuma música encontrada neste setlist.' : 'Todas as músicas deste setlist já foram adicionadas à fila.')
            : 'Este setlist não possui músicas.';
          html = renderSongsHtml(availSongs, emptyMsg);
        }

        return { html, otherBarHtml, showOtherBar, showFilter, filterPlaceholder, targetPls };
      };

      const bindQueueDelegatedOnce = (hostEl) => {
        if (!hostEl || hostEl.dataset.cmQueueDelegated === '1') return;
        hostEl.dataset.cmQueueDelegated = '1';
        hostEl.addEventListener('click', (e) => {
          if (!queueDraftState) return;
          const addBtn = e.target.closest('[data-queue-add]');
          if (addBtn && hostEl.contains(addBtn)) {
            e.stopPropagation();
            if (addBtn.dataset.adding === '1') return;
            const sid = addBtn.dataset.queueAdd;
            if (!sid) return;
            addBtn.dataset.adding = '1';
            addBtn.classList.add('is-done');
            addBtn.innerHTML = `<span class="queue-add-done-badge" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg></span>`;
            const rowEl = addBtn.closest('.queue-avail-row');
            setTimeout(() => {
              if (rowEl && rowEl.isConnected) rowEl.classList.add('is-removing');
              setTimeout(() => {
                if (queueDraftState) addSongIdToDraftQueue(sid);
              }, 220);
            }, 600);
            return;
          }
          const addAllBtn = e.target.closest('[data-queue-add-all-pl]');
          if (addAllBtn && hostEl.contains(addAllBtn)) {
            e.stopPropagation();
            if (addAllBtn.dataset.adding === '1') return;
            const pid = addAllBtn.dataset.queueAddAllPl || '';
            const pl = (state.playlists || []).find(p => p.id === pid);
            if (!pl || !Array.isArray(pl.songIds)) return;
            addAllBtn.dataset.adding = '1';
            addAllBtn.classList.add('is-done');
            addAllBtn.innerHTML = `<span class="queue-add-done-badge" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg></span>`;
            const plRowEl = addAllBtn.closest('.queue-other-pl-row');
            const commitAddAll = () => {
              if (!queueDraftState) return;
              if (queueDraftState.customTabTargetId) {
                const targetTab = (Array.isArray(state.customTabs) ? state.customTabs : []).find(t => t && t.id === queueDraftState.customTabTargetId);
                if (targetTab) {
                  if (!Array.isArray(targetTab.playlistIds)) targetTab.playlistIds = [];
                  if (!targetTab.playlistIds.includes(pid)) {
                    targetTab.playlistIds.push(pid);
                    if (typeof saveCustomTabs === 'function') saveCustomTabs(false);
                    if (typeof renderHome === 'function') renderHome({ skipEntryAnim: true });
                    showToast(`Setlist "${pl.name}" adicionado em "${targetTab.name}"!`, 'success');
                  }
                  renderQueueBuilderLists();
                  return;
                }
              }
              const currentSet = new Set(queueDraftState.songIds || []);
              let addedCount = 0;
              pl.songIds.forEach(sid => {
                if (sid && !currentSet.has(sid) && state.songs.some(s => s.id === sid)) {
                  queueDraftState.songIds.push(sid);
                  currentSet.add(sid);
                  addedCount++;
                }
              });
              if (addedCount > 0) {
                if (typeof cmHaptic === 'function') cmHaptic(10);
                showToast(`"${pl.name}": ${addedCount} ${addedCount === 1 ? 'música adicionada' : 'músicas adicionadas'}${queueDraftState.createPlaylistMode ? ' ao setlist' : ' à fila'}.`, 'success');
                renderQueueBuilderLists();
              }
            };
            setTimeout(() => {
              if (plRowEl && plRowEl.isConnected) plRowEl.classList.add('is-removing');
              setTimeout(commitAddAll, 220);
            }, 600);
            return;
          }
          const pickOtherBtn = e.target.closest('[data-queue-pick-other]');
          if (pickOtherBtn && hostEl.contains(pickOtherBtn)) {
            const slideEl = pickOtherBtn.closest('[data-queue-pager-tab]');
            if (slideEl && slideEl.dataset.queuePagerTab) {
              queueDraftState.sourceMode = slideEl.dataset.queuePagerTab;
            }
            const wasInSub = !!(queueDraftState.otherPlaylistId || queueDraftState.otherCategoryVal);
            queueDraftState.otherPlaylistId = pickOtherBtn.dataset.queuePickOther || '';
            if (!wasInSub && typeof pushNav === 'function') pushNav('queue-subview');
            renderQueueBuilderLists();
            return;
          }
          const pickCatBtn = e.target.closest('[data-queue-pick-cat]');
          if (pickCatBtn && hostEl.contains(pickCatBtn)) {
            const slideEl = pickCatBtn.closest('[data-queue-pager-tab]');
            const tabMode = (slideEl && slideEl.dataset.queuePagerTab) ? slideEl.dataset.queuePagerTab : (queueDraftState.sourceMode || 'all');
            const wasInSub = !!(queueDraftState.otherPlaylistId || queueDraftState.otherCategoryVal);
            queueDraftState.sourceMode = tabMode;
            queueDraftState.otherCategoryMode = tabMode;
            queueDraftState.otherCategoryVal = pickCatBtn.dataset.queuePickCat || '';
            if (!wasInSub && typeof pushNav === 'function') pushNav('queue-subview');
            renderQueueBuilderLists();
          }
        });
      };
      bindQueueDelegatedOnce(availEl);

      const bindQueueAvailListeners = () => {};

      const activePayload = buildQueueModePayload(mode, false);

      if (otherBar) {
        if (activePayload.showOtherBar) {
          otherBar.classList.remove('view-hidden');
          otherBar.innerHTML = activePayload.otherBarHtml;
          const backBtn = $('btn-queue-other-back');
          if (backBtn) {
            backBtn.addEventListener('click', () => {
              if (mode === 'others' || mode === 'all-setlists') {
                queueDraftState.otherPlaylistId = '';
              } else if (String(mode).startsWith('cat:')) {
                queueDraftState.otherCategoryVal = '';
              }
              if (typeof popNav === 'function') popNav('queue-subview');
              renderQueueBuilderLists();
            });
          }
        } else {
          otherBar.classList.add('view-hidden');
          otherBar.innerHTML = '';
        }
      }
      const filterRow = $('queue-filter-row');
      if (filterRow) {
        filterRow.classList.toggle('view-hidden', !activePayload.showFilter);
      }
      if (filterInp) {
        filterInp.classList.toggle('view-hidden', !activePayload.showFilter);
        if (activePayload.filterPlaceholder) {
          filterInp.placeholder = 'Pesquisar';
          filterInp.setAttribute('aria-label', activePayload.filterPlaceholder);
        }
      }
      const pickerSortBtn = $('btn-queue-picker-sort');
      const pickerSortBtnDocked = $('btn-queue-picker-sort-docked');
      if (pickerSortBtn && !pickerSortBtn.dataset.sortBound) {
        pickerSortBtn.dataset.sortBound = '1';
        const openPickerSort = (e) => {
          e.stopPropagation();
          const sortAnchor = e.currentTarget;
          const curMode = (queueDraftState && queueDraftState.sortMode) || 'az';
          const opts = [
            { id: 'az', label: 'A–Z' },
            { id: 'za', label: 'Z–A' },
            { id: 'freq', label: 'Mais tocadas' },
            { id: 'recent', label: 'Mais recentes' },
            { id: 'artist', label: 'Artista (A–Z)' },
            { id: 'key', label: 'Tom (C–B)' }
          ];
          if (typeof openContextSheet === 'function') {
            sortAnchor.setAttribute('aria-expanded', 'true');
            openContextSheet({
              header: 'Ordenar',
              anchorEl: sortAnchor,
              items: opts.map(o => ({
                label: o.label,
                active: curMode === o.id,
                onClick: () => {
                  if (queueDraftState) {
                    queueDraftState.sortMode = o.id;
                    renderQueueBuilderLists();
                  }
                }
              })),
              onClose: () => sortAnchor.setAttribute('aria-expanded', 'false')
            });
          }
        };
        pickerSortBtn.addEventListener('click', openPickerSort);
        if (pickerSortBtnDocked) pickerSortBtnDocked.addEventListener('click', openPickerSort);
      }
      if (typeof window._cmSyncQueueFilterDock === 'function') window._cmSyncQueueFilterDock(true);

      if (isCreatePager) {
        const tabIds = tabsDef.map(t => t.id);
        window._cmPrepareQueueCreateSlide = (tabKey) => {
          const preview = buildQueueModePayload(tabKey, true);
          window.queueCreatePager.populateSlide(tabKey, preview.html);
        };
        const activeSlide = window.queueCreatePager.ensurePager(tabIds, mode, (activatedTab) => {
          if (!queueDraftState) return;
          queueDraftState.sourceMode = activatedTab;
          if (activatedTab === 'others' || activatedTab === 'all-setlists') {
            queueDraftState.otherPlaylistId = '';
          } else if (String(activatedTab).startsWith('cat:')) {
            if (queueDraftState.otherCategoryMode !== activatedTab) {
              queueDraftState.otherCategoryVal = '';
              queueDraftState.otherCategoryMode = activatedTab;
            }
          }
          renderQueueBuilderLists();
        });
        if (activeSlide) {
          if (activeSlide.dataset.lastPreviewKey !== activePayload.html) {
            const prevScrollTop = activeSlide.scrollTop || 0;
            activeSlide.innerHTML = activePayload.html;
            activeSlide.dataset.lastPreviewKey = activePayload.html;
            if (prevScrollTop > 0) activeSlide.scrollTop = prevScrollTop;
          }
          bindQueueAvailListeners(activeSlide, mode, activePayload);
          highlightQueuePickerMatches(activeSlide, queueFilterQuery);
        }
        window.queueCreatePager.preloadNeighbors((tabKey) => buildQueueModePayload(tabKey, true).html);
      } else {
        window._cmPrepareQueueCreateSlide = null;
        if (window.queueCreatePager && window.queueCreatePager.isActive()) {
          window.queueCreatePager.destroy();
        }
        availEl.innerHTML = activePayload.html;
        bindQueueAvailListeners(availEl, mode, activePayload);
        highlightQueuePickerMatches(availEl, queueFilterQuery);
      }

      selEl.querySelectorAll('[data-queue-rem-idx]').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const idx = parseInt(btn.dataset.queueRemIdx, 10);
          if (!Number.isNaN(idx)) {
            const removedId = queueDraftState.songIds[idx];
            queueDraftState.songIds.splice(idx, 1);
            if (queueDraftState.customTabTargetId && removedId) {
              const tTab = (Array.isArray(state.customTabs) ? state.customTabs : []).find(t => t && t.id === queueDraftState.customTabTargetId);
              if (tTab && Array.isArray(tTab.songIds)) {
                tTab.songIds = tTab.songIds.filter(id => id !== removedId);
                if (typeof saveCustomTabs === 'function') saveCustomTabs(false);
                if (typeof renderHome === 'function') renderHome({ skipEntryAnim: true });
              }
            }
            syncLiveQueueIfActive();
            renderQueueBuilderLists();
          }
        });
      });

      if (typeof bindPlaylistTrackDrag === 'function') {
        bindPlaylistTrackDrag(selEl, {
          scrollBody: $('queue-editor-body'),
          handleSelector: '.cm-song-thumb, .cm-song-body, .cm-song-right, .pl-edit-info',
          idAttr: 'queueSongId',
          onOrder: (newOrder) => {
            if (!queueDraftState) return;
            if (newOrder.length > 0 && newOrder.length <= queueDraftState.songIds.length) {
              const tail = queueDraftState.songIds.slice(visibleQueueSongs.length);
              const merged = [...newOrder, ...tail];
              if (merged.length === queueDraftState.songIds.length) {
                queueDraftState.songIds = merged;
                syncLiveQueueIfActive();
              }
            }
            renderQueueBuilderLists();
          }
        });
      }
    }

    async function createSetlistFromDraftQueue() {
      if (!queueDraftState || !Array.isArray(queueDraftState.songIds) || !queueDraftState.songIds.length) {
        showToast('Adicione pelo menos uma música antes de criar o setlist.', 'info');
        return;
      }
      if (queueDraftState.customTabTargetId) {
        const targetTab = (Array.isArray(state.customTabs) ? state.customTabs : []).find(t => t && t.id === queueDraftState.customTabTargetId);
        if (targetTab) {
          if (!Array.isArray(targetTab.songIds)) targetTab.songIds = [];
          if (!targetTab.songIds.includes(sid)) {
            targetTab.songIds.push(sid);
            if (typeof saveCustomTabs === 'function') saveCustomTabs(false);
            if (typeof renderHome === 'function') renderHome({ skipEntryAnim: true });
          }
        }
      }
      if (queueDraftState.linkedPlaylistId) {
        const existingPl = state.playlists.find(p => p.id === queueDraftState.linkedPlaylistId);
        if (existingPl) {
          showToast(`As próximas músicas adicionadas também vão para "${existingPl.name}".`, 'info');
          return;
        }
      }
      const validIds = queueDraftState.songIds.filter(id => state.songs.some(s => s.id === id));
      if (!validIds.length) return;
      const defaultName = getResolvedDraftQueueName() !== 'Fila de reprodução'
        ? getResolvedDraftQueueName()
        : (queueDraftState.createPlaylistMode
            ? 'Novo Setlist'
            : (queueDraftState.sourcePlaylistName ? `Fila - ${queueDraftState.sourcePlaylistName}` : 'Novo Setlist'));
      const chosenName = await cmPrompt('Nome do novo setlist:', defaultName, {
        title: 'Criar setlist da fila',
        confirmLabel: 'Criar setlist'
      });
      if (!chosenName) return;
      const cleanName = String(chosenName).trim();
      if (!cleanName) return;
      const newPl = {
        id: uid('pl'),
        name: cleanName,
        songIds: [...validIds],
        skippedSongIds: [],
        updatedAt: Date.now()
      };
      state.playlists.push(newPl);
      if (typeof touchPlaylist === 'function') touchPlaylist(newPl);
      saveData();
      queueDraftState.linkedPlaylistId = newPl.id;
      queueDraftState.linkedPlaylistName = cleanName;
      if (queueDraftState.createPlaylistMode) {
        closeQueueBuilderModal();
        if (typeof renderHome === 'function') renderHome({ skipEntryAnim: true });
        showToast(`Setlist "${cleanName}" criado com ${validIds.length} ${validIds.length === 1 ? 'música' : 'músicas'}!`, 'success');
        return;
      }
      if (typeof renderHome === 'function') renderHome({ skipEntryAnim: true });
      renderQueueBuilderLists();
      showToast(`Setlist "${cleanName}" criado! Novas músicas adicionadas aqui irão para ele.`, 'success');
    }

    function launchCustomQueue(shuffle) {
      if (!queueDraftState || !Array.isArray(queueDraftState.songIds) || !queueDraftState.songIds.length) {
        showToast('Adicione pelo menos uma música na fila.', 'info');
        return;
      }
      const isCustom = !!(queueDraftState.nameEdited && String(queueDraftState.customName || '').trim());
      const saved = (typeof saveActiveQueue === 'function')
        ? saveActiveQueue({
            queueId: queueDraftState.queueId,
            name: getResolvedDraftQueueName(),
            nameEdited: isCustom,
            sourcePlaylistId: queueDraftState.sourcePlaylistId || null,
            sourcePlaylistName: queueDraftState.sourcePlaylistName || '',
            songIds: [...queueDraftState.songIds]
          })
        : null;
      if (!saved || !saved.songIds.length) return;
      if (queueDraftState) queueDraftState._fromFloatingQuickQueue = false;
      if (typeof clearFloatingQuickQueue === 'function') clearFloatingQuickQueue(true);
      closeQueueBuilderModal(true);
      if (typeof renderHome === 'function') renderHome({ skipEntryAnim: true });
      const validIds = saved.songIds;
      const startIdx = shuffle ? Math.floor(Math.random() * validIds.length) : 0;
      state.sequenceEnabled = !shuffle;
      state.shuffleEnabled = !!shuffle;
      if (typeof openPlaylistAsPlayer === 'function') {
        openPlaylistAsPlayer(validIds[startIdx], QUEUE_PLAYLIST_ID, startIdx);
      }
    }

    async function createPlaylistFromQueue() {
      const q = state.activeQueue || (typeof loadActiveQueue === 'function' ? loadActiveQueue() : null);
      if (!q || !Array.isArray(q.songIds) || !q.songIds.length) return;
      const validIds = q.songIds.filter(id => state.songs.some(s => s.id === id));
      if (!validIds.length) return;
      const defaultName = (q.name && q.name !== 'Fila de reprodução')
        ? q.name
        : (computeAutoQueueName(validIds) || (q.sourcePlaylistName ? `Fila - ${q.sourcePlaylistName}` : 'Nova Fila'));
      const chosenName = await cmPrompt('Nome do novo setlist:', defaultName, {
        title: 'Criar setlist da fila',
        confirmLabel: 'Criar setlist'
      });
      if (!chosenName) return;
      const cleanName = String(chosenName).trim();
      if (!cleanName) return;
      const newPl = {
        id: uid('pl'),
        name: cleanName,
        songIds: [...validIds],
        skippedSongIds: [],
        updatedAt: Date.now()
      };
      state.playlists.push(newPl);
      if (typeof touchPlaylist === 'function') touchPlaylist(newPl);
      saveData();
      if (typeof renderHome === 'function') renderHome({ skipEntryAnim: true });
      showToast(`Setlist "${cleanName}" criado com ${validIds.length} ${validIds.length === 1 ? 'música' : 'músicas'}!`, 'success');
    }

    let onlineDirectEditing = false;
    let onlineEditSnapshotBefore = null;
    let onlineUndoStack = [];
    let onlineRedoStack = [];
    let onlineActiveChord = null;
    let onlineActiveInlineCommit = null;
    let pendingOnlineInlineTap = null;

