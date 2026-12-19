    // CHORD / TRANSPOSITION ENGINE
    function normalizeLineChars(line) {
      return String(line || '')
        .replace(/[\u00a0\u1680\u2000-\u200a\u202f\u205f\u3000]/g, ' ')
        .replace(/[\u200b-\u200f\ufeff\u00ad\u2060]/g, '')
        .replace(/\t/g, '  ');
    }

    function stripChordWrap(tok) {
      const clean = String(tok || '').replace(/[\u200b-\u200f\ufeff\u00ad\u2060]/g, '');
      const m = clean.match(/^([(\[{|]*)(.*?)([)\]}.,;*↓↑~!?|:]*)$/);
      if (!m) return { pre: '', core: clean, post: '' };
      let pre = m[1];
      let core = m[2];
      let post = m[3];
      // Mantém parênteses de extensões (ex: F#7(4/9), A7M(9), A5(9), Bm7(b5)) dentro do core
      let openCount = 0;
      for (let i = 0; i < core.length; i++) {
        if (core[i] === '(') openCount++;
        else if (core[i] === ')' && openCount > 0) openCount--;
      }
      while (openCount > 0 && post.startsWith(')')) {
        core += ')';
        post = post.slice(1);
        openCount--;
      }
      return { pre, core, post };
    }

    function isChordToken(tok) {
      const clean = String(tok || '').replace(/[\u200b-\u200f\ufeff\u00ad\u2060]/g, '');
      if (!clean || clean.length > 26) return false;
      const { core } = stripChordWrap(clean);
      if (!core || core.length > 22) return false;
      if (/^[A-G]$/.test(core)) return true;
      return CHORD_TOKEN_RE.test(core);
    }

    function normalizeTabChars(line) {
      return normalizeLineChars(line)
        .replace(/[–—−─━═]/g, '-')
        .replace(/[¦│┃]/g, '|');
    }

    function isTabLine(line) {
      let clean = normalizeTabChars(line).trim();
      if (!clean) return false;

      // Strip optional inline leading tag before a tab string, e.g. "[Tab - Intro] E|---0---|" or "Tab: e|---0---|"
      clean = clean
        .replace(/^\[\s*(?:tab(?:latura)?|intro|introdu[çc][ãa]o|solo|riff|dedilhado|parte\s*\d*)[^\]]*\]\s*/i, '')
        .replace(/^(?:tab(?:latura)?|intro|introdu[çc][ãa]o|solo|riff|dedilhado)\s*:\s*/i, '')
        .trim();
      if (!clean) return false;

      let body = '';
      let hasExplicitPrefix = false;
      let hasPipeSep = false;

      // 1) String label + pipe/colon/equals (e.g. e|---, E:|---, Eb|---, F#|---, C|---, 1ª|---, mi|---, e-|---)
      let m = clean.match(/^(?:[a-gA-G][#b♯♭°º]?|[1-7][ª°ºa]?|(?:mi|si|sol|r[eé]|l[aá]|d[oó]|f[aá]))\s*-?\s*[|:=]+(.*)$/i);
      if (m) {
        body = m[1];
        hasExplicitPrefix = true;
        hasPipeSep = true;
      } else if ((m = clean.match(/^[|:]+(.*)$/))) {
        // 2) Pipe-prefixed tab line (e.g. |---0---2---| or |:---0---:|)
        body = m[1];
        hasPipeSep = true;
      } else if ((m = clean.match(/^(?:[a-gA-G][#b♯♭]?|[1-7][ª°ºa]?)\s*(-{2,}.*)$/))) {
        // 3) String label directly followed by 2+ dashes, no pipe (e.g. E---0---2---, e --5h7--)
        body = m[1];
        hasExplicitPrefix = true;
      } else if (/^-{2,}/.test(clean)) {
        // 4) Pure dash continuation line without prefix (e.g. ---0---2---3---)
        body = clean;
      } else {
        return false;
      }

      if (!body || !body.trim()) return false;

      // Strip short trailing annotation after final pipe or at end of line (e.g. "| (2x)", "| Intro", "let ring")
      let mainBody = body;
      const lastPipe = body.lastIndexOf('|');
      if (lastPipe !== -1) {
        const afterPipe = body.slice(lastPipe + 1).trim();
        if (afterPipe.length <= 42) {
          mainBody = body.slice(0, lastPipe + 1);
        }
      } else {
        mainBody = body.replace(/\s+(?:\([^)]{1,32}\)|\[[^\]]{1,24}\]|\d+\s*x|x\s*\d+|let\s+ring|p\.?\s*m\.?|repita(?:\s+\d+x)?)\s*$/i, '');
      }

      // Reject accented characters inside tab body (Portuguese lyrics)
      if (/[À-ÿ]/.test(mainBody)) return false;

      // Must contain only valid tab notation characters
      if (!/^[-0-9a-zA-Z\/\\~^()\[\]<>{}|:*+=_.,;'"°º•·↓↑→←\s]+$/.test(mainBody)) return false;

      // Remove known multi-letter tab technique tokens (including adjacent to digits like 5br7, 7pb9, 12nh)
      const strippedWords = mainBody.replace(
        /(^|[^a-zA-Z])(?:p\.?\s*m\.?|let\s+ring|harm\.?|vib\.?|full|half|tap|dive|rake|mute|ring|slap|pop|nh|ah|ph|pb|br|fb|hb|qb|wb|po|ho|sl|tr|tp|bu|bd|lr|hp|pm|x\d+|\d+x)(?=[^a-zA-Z]|$)/gi,
        '$1 '
      );

      // Reject normal words (2+ consecutive letters remaining)
      if (/[a-zA-Z]{2,}/.test(strippedWords)) return false;

      const dashCount = (mainBody.match(/-/g) || []).length;
      const eqCount = (mainBody.match(/=/g) || []).length;
      const underCount = (mainBody.match(/_/g) || []).length;
      const dotCount = (mainBody.match(/\./g) || []).length;
      const pipeCount = (mainBody.match(/\|/g) || []).length;
      const digitCount = (mainBody.match(/[0-9]/g) || []).length;
      const letterCount = (strippedWords.match(/[a-zA-Z]/g) || []).length;

      if (hasExplicitPrefix && hasPipeSep) {
        if (dashCount >= 2 || eqCount >= 3 || underCount >= 3 || dotCount >= 4) return true;
        if (dashCount >= 1 && (pipeCount >= 1 || digitCount >= 1)) return true;
        if (digitCount >= 1 && pipeCount >= 1 && letterCount === 0) return true;
        return false;
      }
      if (hasPipeSep) {
        if (dashCount >= 3 || eqCount >= 4 || underCount >= 4) return true;
        if (dashCount >= 2 && (pipeCount >= 1 || digitCount >= 1)) return true;
        return false;
      }
      if (hasExplicitPrefix) {
        return dashCount >= 3;
      }
      // Pure continuation line starting with -- -> require dashes + fret/pipe/tech so "------" divider alone isn't matched
      return dashCount >= 4 && (digitCount >= 1 || pipeCount >= 1 || /[hHpPsSbBrRtTvVxX\/\\~^]/.test(mainBody));
    }

    function isWeakTabNeighbor(line) {
      const clean = normalizeTabChars(line).trim();
      if (!clean) return false;
      // Blank/spaced string line inside a tab block, e.g. "B|        |" or "E|   |" or "e|   (abafa) |"
      if (/^(?:[a-gA-G][#b♯♭°º]?|[1-7][ª°ºa]?|(?:mi|si|sol|r[eé]|l[aá]|d[oó]|f[aá]))\s*-?\s*[|:][^\n]*$/i.test(clean)) {
        if (clean.includes('|') && !/[a-zA-ZÀ-ÿ]{4,}\s+[a-zA-ZÀ-ÿ]{4,}/.test(clean)) return true;
      }
      if (/^[|:][\s\-=_.~^*0-9()\[\]<>|:/\\↓↑]*[|:]$/.test(clean)) return true;
      return false;
    }

    function isTabTechniqueAnnotation(line) {
      const clean = normalizeTabChars(line).trim();
      if (!clean) return false;
      // Palm mute, let ring, vibrato, strumming arrows, fingerpicking p i m a, repeat count
      if (/^(?:p\.?\s*m\.?|let\s*ring|harm\.?|vib\.?|rake|abafado|dedilhado)[\s._~^*|=\-]*$/i.test(clean)) return true;
      if (/[↓↑→←]/.test(clean) && /^[↓↑→←vV^|\s.,\-0-9xX()]+$/.test(clean)) return true;
      if (/^(?:[pimaPIMA]\s+){2,}[pimaPIMA]$/.test(clean)) return true;
      if (/^[-=~_*^.\s]{4,}$/.test(clean) && /[-=~_*^]/.test(clean)) return true;
      if (/^\(?\s*(?:repita\s*)?(?:\d+\s*x|x\s*\d+)\s*\)?\.?$/i.test(clean)) return true;
      return false;
    }

    function isTabHeaderLabel(trimmed) {
      if (!trimmed) return false;
      if (/^\[\s*tab(?:latura)?\b[^\]]*\]$/i.test(trimmed)) return true;
      if (/^tab(?:latura)?(?:\s*[-–—:]\s*[^:\n]{0,42}|\s*\d+)?\s*:?$/i.test(trimmed)) return true;
      if (/^\(?\s*parte\s+\d+\s*(?:de|\/)\s*\d+\s*\)?\s*:?$/i.test(trimmed)) return true;
      if (/^\[\s*parte\s+\d+\s*(?:de|\/)\s*\d+\s*\]$/i.test(trimmed)) return true;
      if (/^\[\s*(?:riff|dedilhado)\b[^\]]*\]$/i.test(trimmed)) return true;
      if (/^\(?\s*(?:riff|dedilhado)\s*\d*\s*\)?\s*:$/i.test(trimmed)) return true;
      return false;
    }

    function isTabLegendLine(line) {
      const clean = normalizeTabChars(line).trim();
      if (!clean) return false;
      if (/^\*{4,}$/.test(clean)) return true;
      if (/^\|\s*(?:h|p|\/|\\|~|\+|x|b|r|t|v|s|pb|br|pm|nh|ah)\s{2,}[a-zA-ZÀ-ÿ0-9\s()\-\/]{2,36}$/i.test(clean)) return true;
      return false;
    }

    function stripTablature(content) {
      const lines = String(content || '').replace(/\r\n?/g, '\n').split('\n');
      const hidden = getTabLineIndices(content);
      const kept = [];
      let removed = 0;

      for (let i = 0; i < lines.length; i++) {
        if (hidden.has(i)) {
          removed++;
          continue;
        }
        kept.push(lines[i]);
      }

      // Collapse 3+ consecutive blank lines into 2
      const cleaned = kept.join('\n').replace(/\n{3,}/g, '\n\n').trim();
      return { text: cleaned, removed };
    }

    function stripIntroAndSolos(content) {
      const lines = String(content || '').replace(/\r\n/g, '\n').split('\n');
      const kept = [];
      let removed = 0;
      let skippingBlock = false;

      const isIntroOrSoloHeader = (trimmed) => {
        if (/^\[\s*(?:intro|introdu[çc][ãa]o|solo|riff|interl[úu]dio|tab\s*-?\s*(?:intro|solo))\b[^\]]*\]/i.test(trimmed)) return true;
        if (/^(?:intro|introdu[çc][ãa]o|solo|riff|interl[úu]dio)(?:\s*\d*)?\s*:/i.test(trimmed)) return true;
        return false;
      };

      const isOtherSectionHeader = (trimmed) => {
        if (/^\[[^\]]+\]/.test(trimmed) && !isIntroOrSoloHeader(trimmed)) return true;
        if (/^(?:primeira|segunda|terceira|quarta|parte|verso|estrofe|refr[ãa]o|pr[ée]-refr[ãa]o|ponte|final|coda|outro|base)\b[^:]*:/i.test(trimmed)) return true;
        return false;
      };

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const trimmed = normalizeLineChars(line).trim();

        if (isIntroOrSoloHeader(trimmed)) {
          removed++;
          // If it's a single-line inline intro like "[Intro] G D Em C", only skip subsequent chord/tab lines
          skippingBlock = true;
          continue;
        }

        if (skippingBlock) {
          if (trimmed === '') {
            // Blank line ends the intro/solo block
            skippingBlock = false;
            kept.push(line);
            continue;
          }
          if (isOtherSectionHeader(trimmed)) {
            skippingBlock = false;
            kept.push(line);
            continue;
          }
          if (isChordLine(line) || isTabLine(line) || /^\(?\s*(?:\d+x|x\d+|dedilhado|batida|abafado|base|repita)[^)]*\)?$/i.test(trimmed)) {
            removed++;
            continue;
          }
          // Hit actual lyrics -> stop skipping
          skippingBlock = false;
        }

        kept.push(line);
      }

      const cleaned = kept.join('\n').replace(/\n{3,}/g, '\n\n').trim();
      return { text: cleaned, removed };
    }

    function isChordLine(line) {
      const cleanLine = normalizeLineChars(line);
      const trimmed = cleanLine.trim();
      if (!trimmed) return false;
      if (isTabLine(trimmed)) return false;
      if (/^\[[^\]]+\]$/.test(trimmed)) return false;
      if (/^(?:tom(?:\s+original)?|key|afina[çc][ãa]o|tuning|bpm|andamento)\s*:/i.test(trimmed)) return false;
      if (/^(?:sem\s+)?capo(?:traste)?\b/i.test(trimmed)) return false;

      // Remove leading section tag like "[Intro]" or "Intro:" when evaluating tokens
      const withoutTag = trimmed
        .replace(/^\[[^\]]+\]\s*/, '')
        .replace(/^(?:Intro|Introdução|Introducao|Solo|Refrão|Refrao|Ponte|Final|Base|Riff|Tab|Parte\s*\d*|Pré-Refrão|Pre-Refrao|Verso|Estrofe|Passagem|Interlúdio|Interludio|Coda|Outro)\s*:\s*/i, '')
        .replace(/\((?:\d+x|x\d+|dedilhado|solo|batida|abafado|parada|repita[^)]*|2x|3x|4x)\)/gi, ' ');
      if (!withoutTag.trim()) return false;

      const rawTokens = withoutTag.trim().split(/[\s|]+/).filter(Boolean);
      let chordCount = 0;
      let nonChordCount = 0;
      for (const t of rawTokens) {
        if (isChordToken(t)) {
          chordCount++;
        } else if (t.includes('-') && t.split('-').filter(Boolean).length >= 2 && t.split('-').filter(Boolean).every(p => isChordToken(p))) {
          chordCount += t.split('-').filter(Boolean).length;
        } else if (/^(\||\/|\\|-|–|—|->|=>|~|\*|:|x\d+|\d+x|\(\d+x\)|\(x\d+\)|\(|\)|↓|↑|\.\.\.|[0-9]+x)$/i.test(t)) {
          // allowed musical separator/annotation
        } else {
          nonChordCount++;
        }
      }
      if (chordCount === 0) return false;
      if (nonChordCount === 0) return true;
      // Allow brief annotations (e.g. "C  (dedilhado)" or "Am  D  (2x)") on chord lines
      return chordCount >= nonChordCount;
    }

    function noteToIndex(note) {
      let i = NOTES_SHARP.indexOf(note);
      if (i !== -1) return i;
      return NOTES_FLAT.indexOf(note);
    }

    function indexToNote(idx, useFlats) {
      const n = ((idx % 12) + 12) % 12;
      return useFlats ? NOTES_FLAT[n] : NOTES_SHARP[n];
    }

    function parseKeyRoot(keyStr) {
      if (!keyStr) return { root: 'C', minor: false, idx: 0 };
      const m = keyStr.match(/^([A-G][#b]?)(m?)/);
      if (!m) return { root: 'C', minor: false, idx: 0 };
      return { root: m[1], minor: m[2] === 'm', idx: Math.max(0, noteToIndex(m[1])) };
    }

    function transposeKeyName(keyStr, semitones) {
      const { idx, minor } = parseKeyRoot(keyStr);
      const nextIdx = ((idx + semitones) % 12 + 12) % 12;
      const preferFlat = FLAT_KEYS.has(keyStr) && semitones !== 0;
      const note = indexToNote(nextIdx, preferFlat);
      return note + (minor ? 'm' : '');
    }

    function transposeChordToken(token, semitones, useFlats) {
      if (!isChordToken(token) || semitones === 0) return token;
      const { pre, core, post } = stripChordWrap(token);
      const transposedCore = core
        .replace(/^([A-G][#b]?)/, (root) => {
          const idx = noteToIndex(root);
          return idx === -1 ? root : indexToNote(idx + semitones, useFlats);
        })
        .replace(/\/([A-G][#b]?)$/, (_, bass) => {
          const idx = noteToIndex(bass);
          return idx === -1 ? '/' + bass : '/' + indexToNote(idx + semitones, useFlats);
        });
      return pre + transposedCore + post;
    }

    function transposeLinePreserveSpacing(line, semitones, useFlats) {
      const cleanLine = normalizeLineChars(line);
      if (!isChordLine(cleanLine) || semitones === 0) return cleanLine;
      line = cleanLine;
      const regex = /\S+/g;
      let match;
      const items = [];
      while ((match = regex.exec(line)) !== null) {
        items.push({ text: match[0], pos: match.index });
      }
      let out = '';
      for (const item of items) {
        const transposed = transposeChordToken(item.text, semitones, useFlats);
        let pad = item.pos - out.length;
        if (pad < 1 && out.length > 0) pad = 1;
        if (pad > 0) out += ' '.repeat(pad);
        out += transposed;
      }
      return out;
    }

    function transposeContent(content, semitones, targetKey) {
      if (!semitones) return content;
      const useFlats = FLAT_KEYS.has(targetKey || '');
      return content.split('\n').map(line => transposeLinePreserveSpacing(line, semitones, useFlats)).join('\n');
    }

    function detectKeyFromContent(content) {
      const lines = (content || '').split('\n');
      for (const line of lines) {
        if (isChordLine(line)) {
          const tokens = line.trim().split(/\s+/);
          for (const t of tokens) {
            if (isChordToken(t)) {
              const m = t.match(/^([A-G][#b]?)(m(?![a-z]))?/);
              if (m) return m[1] + (m[2] || '');
            }
          }
        }
      }
      return 'C';
    }

    function getTabLineIndices(content) {
      const lines = String(content || '').replace(/\r\n?/g, '\n').split('\n');
      const isTab = lines.map(l => isTabLine(l));
      const hidden = new Set();

      // Pass 1: mark every strong tab line
      let anyTab = false;
      for (let i = 0; i < lines.length; i++) {
        if (isTab[i]) {
          hidden.add(i);
          anyTab = true;
        }
      }
      if (!anyTab) return hidden;

      // Pass 2: expand to adjacent weak tab string lines (e.g. blank string "B|      |") inside/touching a tab block
      let changed = true;
      while (changed) {
        changed = false;
        for (let i = 0; i < lines.length; i++) {
          if (hidden.has(i)) continue;
          const prevTab = i > 0 && hidden.has(i - 1);
          const nextTab = i + 1 < lines.length && hidden.has(i + 1);
          if ((prevTab || nextTab) && isWeakTabNeighbor(lines[i])) {
            hidden.add(i);
            changed = true;
          }
        }
      }

      // Pass 3: remove technique/rhythm/repeat annotations directly touching a tab block
      for (let i = 0; i < lines.length; i++) {
        if (hidden.has(i)) continue;
        const prevTab = i > 0 && hidden.has(i - 1);
        const nextTab = i + 1 < lines.length && hidden.has(i + 1);
        if ((prevTab || nextTab) && isTabTechniqueAnnotation(lines[i])) {
          hidden.add(i);
        }
      }

      // Pass 4: remove tab legend lines (e.g. "| h  Hammer-on", "*****") when tabs exist in the song
      for (let i = 0; i < lines.length; i++) {
        if (!hidden.has(i) && isTabLegendLine(lines[i])) {
          hidden.add(i);
        }
      }

      // Pass 5: walk backwards to remove stacked tab headers (e.g. "[Tab - Intro]" + "Parte 1 de 2")
      // even if a blank line or a single chord-label line sits between the tab header and the tab block
      for (let i = lines.length - 1; i >= 0; i--) {
        if (hidden.has(i)) continue;
        const trimmed = normalizeLineChars(lines[i]).trim();
        if (!isTabHeaderLabel(trimmed)) continue;
        let j = i + 1;
        let sawChordLine = false;
        while (j < lines.length) {
          if (hidden.has(j)) {
            hidden.add(i);
            break;
          }
          const t = normalizeLineChars(lines[j]).trim();
          if (!t) {
            j++;
            continue;
          }
          if (!sawChordLine && isChordLine(lines[j])) {
            sawChordLine = true;
            j++;
            continue;
          }
          break;
        }
      }

      return hidden;
    }

    function getIntroSoloLineIndices(content) {
      const lines = String(content || '').replace(/\r\n/g, '\n').split('\n');
      const hidden = new Set();
      let skippingBlock = false;

      const isIntroOrSoloHeader = (trimmed) => {
        if (/^\[\s*(?:intro|introdu[çc][ãa]o|solo|riff|interl[úu]dio|tab\s*-?\s*(?:intro|solo))\b[^\]]*\]/i.test(trimmed)) return true;
        if (/^(?:intro|introdu[çc][ãa]o|solo|riff|interl[úu]dio)(?:\s*\d*)?\s*:/i.test(trimmed)) return true;
        return false;
      };

      const isOtherSectionHeader = (trimmed) => {
        if (/^\[[^\]]+\]/.test(trimmed) && !isIntroOrSoloHeader(trimmed)) return true;
        if (/^(?:primeira|segunda|terceira|quarta|parte|verso|estrofe|refr[ãa]o|pr[ée]-refr[ãa]o|ponte|final|coda|outro|base)\b[^:]*:/i.test(trimmed)) return true;
        return false;
      };

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const trimmed = normalizeLineChars(line).trim();

        if (isIntroOrSoloHeader(trimmed)) {
          hidden.add(i);
          skippingBlock = true;
          continue;
        }

        if (skippingBlock) {
          if (trimmed === '' || isOtherSectionHeader(trimmed)) {
            skippingBlock = false;
            continue;
          }
          if (isChordLine(line) || isTabLine(line) || /^\(?\s*(?:\d+x|x\d+|dedilhado|batida|abafado|base|repita)[^)]*\)?$/i.test(trimmed)) {
            hidden.add(i);
            continue;
          }
          skippingBlock = false;
        }
      }
      return hidden;
    }

    // ---------- SIMPLIFICADOR ALGORÍTMICO DE CIFRAS (PRESERVA COLUNAS EXATAS) ----------
    const SIMP_CHORD_CORE_RE = /^[A-G][#b]?(?:m(?!aj)|maj|min|dim|aug|sus|add|M|°|o|\d|\+|\-|\([^)]+\))*(?:\/[A-G][#b]?)?$/;

    function _parseSimplifiableToken(token) {
      const raw = String(token || '');
      if (!raw) return null;
      const mOuter = raw.match(/^([(\[|"']*)([A-G][#b]?[^\s,.;:!?"'\]]*?)([.,;:!?"'\]]*)$/);
      if (!mOuter) return null;
      let pre = mOuter[1] || '';
      let core = mOuter[2] || '';
      let post = mOuter[3] || '';
      if (pre.endsWith('(') && core.endsWith(')') && !core.slice(0, -1).includes('(')) {
        core = core.slice(0, -1);
        post = ')' + post;
      }
      if (!core) return null;
      if (!isChordToken(raw) && !SIMP_CHORD_CORE_RE.test(core)) return null;
      return { pre, core, post };
    }

    function simplifyChordToken(token) {
      const parsed = _parseSimplifiableToken(token);
      if (!parsed) return token;
      const { pre, core, post } = parsed;
      // Remove baixo invertido (ex: G/B -> G, D/F# -> D, Am/G -> Am)
      const noBass = core.replace(/\/[A-G][#b]?$/i, '');
      const m = noBass.match(/^([A-G][#b]?)(.*)$/);
      if (!m) return token;
      const root = m[1];
      const qual = m[2] || '';

      // Diminuto / meio-diminuto -> menor simples (ex: B° / Bm7(b5) / Bdim7 -> Bm)
      if (/^(?:°|o|dim)/i.test(qual) || /b5|5-/.test(qual)) {
        return `${pre}${root}m${post}`;
      }
      // Acorde menor (ex: Am7, Am9, Am7(9), Am6, Am7M, Amin7 -> Am)
      if (/^m(?!aj)/i.test(qual) || /^min/i.test(qual)) {
        return `${pre}${root}m${post}`;
      }
      // Dominante com 7ª (ex: G7, G7(9), G7(13), G7(b9), G7/4, G9, G13 -> G7), exceto 7M / maj7
      if (!/(?:maj|7M|M7)/i.test(qual) && /(?:^7|7(?:\(|\/|$)|^9|^13)/.test(qual)) {
        return `${pre}${root}7${post}`;
      }
      // Demais extensões maiores / sus / add9 / 7M / 6 / 4 / 5 -> tríade maior simples
      return `${pre}${root}${post}`;
    }

    function isSimplifiableChordLine(clean) {
      if (isChordLine(clean)) return true;
      const stripped = clean.replace(/^\s*\[[^\]]+\]\s*/, '').trim();
      if (!stripped) return false;
      const toks = stripped.split(/\s+/);
      let chordCount = 0;
      for (const t of toks) {
        if (_parseSimplifiableToken(t)) chordCount++;
        else if (!/^(?:\|\|?|\/|:|\(?\d+x\)?|x\d+|–|-|—)$/i.test(t)) return false;
      }
      return chordCount > 0;
    }

    function simplifyCifraContent(content) {
      const lines = String(content || '').replace(/\r\n?/g, '\n').split('\n');
      return lines.map(line => {
        const clean = normalizeLineChars(line);
        if (!isSimplifiableChordLine(clean)) return line;
        // Preserva tag de seção no início da linha se houver (ex: "[Intro] G7M  D/F#")
        const mTag = clean.match(/^(\s*\[[^\]]+\])(.*)$/);
        const prefix = mTag ? mTag[1] : '';
        const body = mTag ? mTag[2] : clean;
        const regex = /\S+/g;
        let out = '';
        let m;
        while ((m = regex.exec(body)) !== null) {
          const tok = m[0];
          const targetCol = m.index;
          if (out.length < targetCol) {
            out += ' '.repeat(targetCol - out.length);
          } else if (out.length > 0 && !out.endsWith(' ')) {
            out += ' ';
          }
          out += simplifyChordToken(tok);
        }
        return prefix + out;
      }).join('\n');
    }
