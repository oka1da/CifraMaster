    // FULLSCREEN
    document.addEventListener('fullscreenchange', () => {
      if (!$('reader-view').classList.contains('view-hidden')) {
        fitLyricsToScreen($('cifra-content').textContent);
        refreshTitleMarquees();
      }
    });
    window.addEventListener('resize', () => {
      if (!$('reader-view').classList.contains('view-hidden')) {
        fitLyricsToScreen($('cifra-content').textContent);
        refreshTitleMarquees();
      } else {
        syncPlaylistNameMarquees();
      }
    });

    // CHORD DIAGRAM ENGINE & REPLACE MODAL (100% OFFLINE)
    const OPEN_CHORDS = {
      'C':      [[-1,3,2,0,1,0]],
      'Cm':     [[-1,3,5,5,4,3]],
      'C7':     [[-1,3,2,3,1,0]],
      'Cm7':    [[-1,3,5,3,4,3]],
      'C7M':    [[-1,3,2,0,0,0]],
      'C9':     [[-1,3,2,0,3,0], [-1,3,2,3,3,0]],
      'Cadd9':  [[-1,3,2,0,3,0]],
      'Csus4':  [[-1,3,3,0,1,1]],
      'C/G':    [[3,3,2,0,1,0]],
      'C/E':    [[0,3,2,0,1,0]],
      'D':      [[-1,-1,0,2,3,2]],
      'Dm':     [[-1,-1,0,2,3,1]],
      'D7':     [[-1,-1,0,2,1,2]],
      'Dm7':    [[-1,-1,0,2,1,1]],
      'D7M':    [[-1,-1,0,2,2,2]],
      'D9':     [[-1,-1,0,2,3,0]],
      'Dadd9':  [[-1,-1,0,2,3,0]],
      'Dsus4':  [[-1,-1,0,2,3,3]],
      'Dsus2':  [[-1,-1,0,2,3,0]],
      'D4':     [[-1,-1,0,2,3,3]],
      'D/F#':   [[2,0,0,2,3,2]],
      'D/A':    [[-1,0,0,2,3,2]],
      'E':      [[0,2,2,1,0,0]],
      'Em':     [[0,2,2,0,0,0]],
      'E7':     [[0,2,0,1,0,0], [0,2,2,1,3,0]],
      'Em7':    [[0,2,2,0,3,0], [0,2,0,0,0,0]],
      'E7M':    [[0,2,1,1,0,0]],
      'Esus4':  [[0,2,2,2,0,0]],
      'E4':     [[0,2,2,2,0,0]],
      'E/G#':   [[4,2,2,1,0,0]],
      'F':      [[1,3,3,2,1,1], [-1,-1,3,2,1,1]],
      'Fm':     [[1,3,3,1,1,1]],
      'F7':     [[1,3,1,2,1,1]],
      'Fm7':    [[1,3,1,1,1,1]],
      'F7M':    [[-1,-1,3,2,1,0], [1,-1,2,2,1,0]],
      'F#':     [[2,4,4,3,2,2]],
      'F#m':    [[2,4,4,2,2,2]],
      'F#7':    [[2,4,2,3,2,2]],
      'F#m7':   [[2,4,2,2,2,2], [2,-1,2,2,2,0]],
      'G':      [[3,2,0,0,0,3], [3,2,0,0,3,3]],
      'Gm':     [[3,5,5,3,3,3]],
      'G7':     [[3,2,0,0,0,1]],
      'Gm7':    [[3,5,3,3,3,3], [3,-1,3,3,3,-1]],
      'G7M':    [[3,2,0,0,0,2], [3,-1,4,4,3,-1]],
      'G6':     [[3,2,0,0,0,0]],
      'G9':     [[3,0,0,2,0,3]],
      'G/B':    [[-1,2,0,0,3,3], [-1,2,0,0,0,3]],
      'A':      [[-1,0,2,2,2,0]],
      'Am':     [[-1,0,2,2,1,0]],
      'A7':     [[-1,0,2,0,2,0]],
      'Am7':    [[-1,0,2,0,1,0]],
      'A7M':    [[-1,0,2,1,2,0]],
      'A9':     [[-1,0,2,2,0,0]],
      'Aadd9':  [[-1,0,2,2,0,0]],
      'Asus4':  [[-1,0,2,2,3,0]],
      'A4':     [[-1,0,2,2,3,0]],
      'A7sus4': [[-1,0,2,0,3,0]],
      'A/C#':   [[-1,4,2,2,2,0]],
      'Am/G':   [[3,0,2,2,1,0]],
      'Bb':     [[-1,1,3,3,3,1]],
      'Bbm':    [[-1,1,3,3,2,1]],
      'B':      [[-1,2,4,4,4,2]],
      'Bm':     [[-1,2,4,4,3,2]],
      'B7':     [[-1,2,1,2,0,2], [-1,2,4,2,4,2]],
      'Bm7':    [[-1,2,4,2,3,2], [-1,2,0,2,0,2]],
      'B/D#':   [[-1,-1,1,4,4,2]],
      // Voicings brasileiros & baixos invertidos populares no violão
      'C/B':     [[-1,2,2,0,1,0], [-1,2,0,0,1,0]],
      'C7(9)':   [[-1,3,2,3,3,-1]],
      'C7(b9)':  [[-1,3,2,3,2,-1]],
      'C7(13)':  [[-1,3,2,3,3,5]],
      'C7M(9)':  [[-1,3,2,4,3,-1], [-1,3,0,0,0,0]],
      'C6(9)':   [[-1,3,2,2,3,3]],
      'Cm7(11)': [[-1,3,3,3,4,-1]],
      'Cm7(b5)': [[-1,3,4,3,4,-1]],
      'D/C':     [[-1,3,0,2,3,2]],
      'D/B':     [[-1,2,0,2,3,2]],
      'D7(9)':   [[-1,5,4,5,5,-1], [-1,-1,0,2,1,0]],
      'D7(b9)':  [[-1,5,4,5,4,-1]],
      'D7(13)':  [[-1,-1,0,2,1,2]],
      'D7M(9)':  [[-1,5,4,6,5,-1], [-1,-1,0,2,2,0]],
      'D6(9)':   [[-1,5,4,4,5,5]],
      'Dm/C':    [[-1,3,0,2,3,1]],
      'Dm7(9)':  [[-1,5,3,5,5,-1], [-1,-1,0,2,1,0]],
      'Dm7(11)': [[-1,-1,0,0,1,1], [-1,5,5,5,6,-1]],
      'Dm7(b5)': [[-1,-1,0,1,1,1]],
      'E/D':     [[-1,-1,0,1,0,0]],
      'E7(9)':   [[0,2,0,1,0,2], [-1,7,6,7,7,-1]],
      'E7(b9)':  [[0,2,0,1,0,1]],
      'E7(13)':  [[0,2,0,1,2,0]],
      'Em/D':    [[-1,-1,0,0,0,0]],
      'Em/B':    [[-1,2,2,0,0,0]],
      'Em7(9)':  [[0,2,0,0,0,2], [0,2,2,0,3,2]],
      'Em7(11)': [[0,0,0,0,0,0], [0,2,2,0,3,0]],
      'Em7(b5)': [[0,1,2,0,3,0]],
      'F/G':     [[3,-1,3,2,1,1], [3,3,3,2,1,1]],
      'F/A':     [[-1,0,3,2,1,1]],
      'F/C':     [[-1,3,3,2,1,1]],
      'F7M/C':   [[-1,3,3,2,1,0]],
      'F7M(9)':  [[-1,-1,3,2,1,3], [1,-1,2,0,1,0]],
      'F7(9)':   [[1,-1,1,2,1,3]],
      'F7(13)':  [[1,-1,1,2,3,-1]],
      'F#m7(11)':[ [2,0,2,2,0,0], [2,-1,2,2,0,0] ],
      'F#m7(b5)':[ [2,-1,2,2,1,-1] ],
      'G/F#':    [[2,2,0,0,0,3], [2,2,0,0,3,3]],
      'G/D':     [[-1,-1,0,0,0,3]],
      'G/A':     [[-1,0,0,0,0,3]],
      'G7(9)':   [[3,-1,3,2,0,1], [3,2,0,2,0,1]],
      'G7(b9)':  [[3,-1,3,1,0,1]],
      'G7(13)':  [[3,-1,3,4,5,-1], [3,2,0,0,0,0]],
      'G7M(9)':  [[3,-1,4,2,3,-1]],
      'G6(9)':   [[3,2,0,2,0,0]],
      'Gm7(11)': [[3,-1,3,3,1,-1]],
      'A/G':     [[3,0,2,2,2,0]],
      'A/E':     [[0,0,2,2,2,0]],
      'A7(9)':   [[-1,0,2,0,2,3], [5,-1,5,4,2,-1]],
      'A7(b9)':  [[-1,0,2,3,2,3]],
      'A7(13)':  [[-1,0,2,0,2,2], [5,-1,5,6,7,-1]],
      'A7M(9)':  [[-1,0,2,1,0,0]],
      'A6(9)':   [[-1,0,4,4,5,5]],
      'Am/F#':   [[2,0,2,2,1,0]],
      'Am7(9)':  [[-1,0,2,4,1,0], [5,-1,5,5,5,7]],
      'Am7(11)': [[-1,0,0,0,1,0], [5,-1,5,5,3,-1]],
      'Am7(b5)': [[-1,0,1,0,1,-1]],
      'B7(9)':   [[-1,2,1,2,2,-1]],
      'B7(b9)':  [[-1,2,1,2,1,-1]],
      'B7(13)':  [[-1,2,1,2,2,4]],
      'Bm/A':    [[-1,0,4,4,3,2]],
      'Bm7(11)': [[-1,2,0,2,2,0], [7,-1,7,7,5,-1]],
      'Bm7(b5)': [[-1,2,3,2,3,-1]],
      'C#m7(b5)':[ [-1,4,5,4,5,-1] ],
      'C#m7':    [[-1,4,6,4,5,4]],
      'G#m7':    [[4,6,4,4,4,4]],
      'Eb7M':    [[-1,6,5,3,3,3]],
      'Bb7M':    [[-1,1,3,2,3,1]]
    };

    function getMovableShapes(rootIdx, suffix) {
      const shapes = [];
      const eFret = ((rootIdx - 4) % 12 + 12) % 12; // E = 4
      const aFret = ((rootIdx - 9) % 12 + 12) % 12; // A = 9
      const s = (suffix || '').replace(/\s+/g, '');

      const eMap = {
        '':       [0,2,2,1,0,0],
        'm':      [0,2,2,0,0,0],
        '7':      [0,2,0,1,0,0],
        'm7':     [0,2,0,0,0,0],
        '7M':     [0,-1,1,1,0,-1],
        'maj7':   [0,-1,1,1,0,-1],
        'sus4':   [0,2,2,2,0,0],
        '4':      [0,2,2,2,0,0],
        'dim':    [0,-1,2,0,2,-1],
        '°':      [0,-1,2,0,2,-1],
        'º':      [0,-1,2,0,2,-1],
        'aug':    [0,3,2,1,1,0],
        '6':      [0,-1,2,1,2,-1],
        '7(13)':  [0,-1,0,1,2,-1],
        'm7(11)': [0,-1,0,0,0,-1],
        'm7(b5)': [0,-1,0,0,-1,-1]
      };
      const aMap = {
        '':       [-1,0,2,2,2,0],
        'm':      [-1,0,2,2,1,0],
        '7':      [-1,0,2,0,2,0],
        'm7':     [-1,0,2,0,1,0],
        '7M':     [-1,0,2,1,2,0],
        'maj7':   [-1,0,2,1,2,0],
        'sus4':   [-1,0,2,2,3,0],
        '4':      [-1,0,2,2,3,0],
        'sus2':   [-1,0,2,2,0,0],
        '9':      [-1,0,2,0,0,0],
        'add9':   [-1,0,2,2,0,0],
        'dim':    [-1,0,1,2,1,-1],
        '°':      [-1,0,1,2,1,-1],
        'º':      [-1,0,1,2,1,-1],
        '7(9)':   [-1,2,1,2,2,-1],
        '7(b9)':  [-1,2,1,2,1,-1],
        '7M(9)':  [-1,2,1,3,2,-1],
        'm7(9)':  [-1,2,0,2,2,-1],
        'm7(b5)': [-1,0,1,0,1,-1],
        '6':      [-1,0,2,2,2,2]
      };

      let key = s.replace(/ø/g, 'm7(b5)').replace(/maj7/i, '7M').replace(/7\+/g, '7M');
      if (!(key in eMap) && !(key in aMap)) {
        if (/m7\(?b5\)?|m7-5/.test(key)) key = 'm7(b5)';
        else if (/m7\(?11\)?/.test(key)) key = 'm7(11)';
        else if (/m7\(?9\)?/.test(key)) key = 'm7(9)';
        else if (/7\(?13\)?/.test(key)) key = '7(13)';
        else if (/7\(?b9\)?/.test(key)) key = '7(b9)';
        else if (/7\(?9\)?/.test(key)) key = '7(9)';
        else if (/7M\(?9\)?/.test(key)) key = '7M(9)';
        else if (/^m.*7/.test(key)) key = 'm7';
        else if (/^m/.test(s)) key = 'm';
        else if (/7M|maj7|7\+/.test(s)) key = '7M';
        else if (/7/.test(s)) key = '7';
        else if (/sus4|4/.test(s)) key = 'sus4';
        else if (/9/.test(s)) key = '9';
        else if (/dim|°|º/.test(s)) key = 'dim';
        else key = '';
      }

      const cFret = ((rootIdx - 0) % 12 + 12) % 12;
      const dFret = ((rootIdx - 2) % 12 + 12) % 12;

      const cMap = {
        '':       [-1,3,2,0,1,0],
        'm':      [-1,3,1,0,1,-1],
        '7':      [-1,3,2,3,1,0],
        '7M':     [-1,3,2,0,0,0],
        'add9':   [-1,3,2,0,3,0],
        '9':      [-1,3,2,3,3,0],
        '6':      [-1,3,2,2,1,0]
      };
      const dMap = {
        '':       [-1,-1,0,2,3,2],
        'm':      [-1,-1,0,2,3,1],
        '7':      [-1,-1,0,2,1,2],
        'm7':     [-1,-1,0,2,1,1],
        '7M':     [-1,-1,0,2,2,2],
        'sus4':   [-1,-1,0,2,3,3],
        'add9':   [-1,-1,0,2,3,0],
        'dim':    [-1,-1,0,1,3,1],
        'm7(b5)': [-1,-1,0,1,1,1]
      };

      const pushShifted = (base, shift) => {
        if (!base || shift <= 0) return;
        const shifted = base.map(v => v < 0 ? -1 : v + shift);
        const maxF = Math.max(...shifted.filter(v => v > 0), 0);
        if (maxF <= 14) shapes.push(shifted);
      };

      pushShifted(aMap[key], aFret);
      pushShifted(eMap[key], eFret);
      pushShifted(cMap[key], cFret);
      pushShifted(dMap[key], dFret);
      return shapes;
    }

    function lookupChordVoicings(chordStr) {
      const { core } = stripChordWrap(chordStr || '');
      if (!core) return [];
      const results = [];
      const seen = new Set();
      const add = (arr) => {
        const k = arr.join(',');
        if (!seen.has(k)) { seen.add(k); results.push(arr); }
      };

      // Exact match in OPEN_CHORDS
      if (OPEN_CHORDS[core]) OPEN_CHORDS[core].forEach(add);

      // Enharmonic / alias normalization
      const m = core.match(/^([A-G][#b]?)(.*?)(?:\/([A-G][#b]?))?$/);
      if (m) {
        const root = m[1];
        const suffix = (m[2] || '').replace(/maj7/i, '7M').replace(/7\+/g, '7M');
        const bass = m[3] || '';
        const rootIdx = noteToIndex(root);
        if (rootIdx !== -1) {
          const sharpRoot = NOTES_SHARP[rootIdx];
          const flatRoot = NOTES_FLAT[rootIdx];
          const candidates = [
            sharpRoot + suffix + (bass ? '/' + bass : ''),
            flatRoot + suffix + (bass ? '/' + bass : ''),
            sharpRoot + suffix,
            flatRoot + suffix
          ];
          for (const c of candidates) {
            if (OPEN_CHORDS[c]) OPEN_CHORDS[c].forEach(add);
          }
          getMovableShapes(rootIdx, suffix).forEach(add);
        }
      }
      return results;
    }

    // ESTIMADOR DE DEDILHADO (DEDOS 1–4) + SINTETIZADOR DE ACORDE (WEB AUDIO)
    let _chordAudioCtx = null;
    function playChordStrum(frets, capo) {
      if (!Array.isArray(frets) || frets.length !== 6) return;
      try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return;
        if (!_chordAudioCtx || _chordAudioCtx.state === 'closed') {
          _chordAudioCtx = new Ctx();
        }
        const ctx = _chordAudioCtx;
        if (ctx.state === 'suspended') ctx.resume().catch(() => {});
        const baseFreqs = [82.41, 110.00, 146.83, 196.00, 246.94, 329.63]; // E2 A2 D3 G3 B3 E4
        const capoSemi = Math.max(0, Number(capo) || 0);
        const now = ctx.currentTime + 0.015;
        let strumIdx = 0;

        for (let s = 0; s < 6; s++) {
          const f = frets[s];
          if (typeof f !== 'number' || f < 0) continue;
          const freq = baseFreqs[s] * Math.pow(2, (f + capoSemi) / 12);
          const t0 = now + strumIdx * 0.032;
          strumIdx++;

          const osc1 = ctx.createOscillator();
          const osc2 = ctx.createOscillator();
          const filter = ctx.createBiquadFilter();
          const gain = ctx.createGain();
          const g2 = ctx.createGain();

          osc1.type = 'triangle';
          osc1.frequency.setValueAtTime(freq, t0);
          osc2.type = 'sawtooth';
          osc2.frequency.setValueAtTime(freq * 2, t0);
          g2.gain.setValueAtTime(0.11, t0);

          filter.type = 'lowpass';
          filter.frequency.setValueAtTime(Math.min(3400, freq * 7.5), t0);
          filter.frequency.exponentialRampToValueAtTime(Math.max(280, freq * 1.9), t0 + 1.35);

          gain.gain.setValueAtTime(0.0001, t0);
          gain.gain.linearRampToValueAtTime(0.16, t0 + 0.012);
          gain.gain.exponentialRampToValueAtTime(0.0006, t0 + 1.55);

          osc1.connect(filter);
          osc2.connect(g2);
          g2.connect(filter);
          filter.connect(gain);
          gain.connect(ctx.destination);

          osc1.start(t0);
          osc2.start(t0);
          osc1.stop(t0 + 1.6);
          osc2.stop(t0 + 1.6);
        }
        if (typeof cmHaptic === 'function') cmHaptic(8);
      } catch (e) {}
    }

    const KNOWN_CHORD_FINGERINGS = {
      '-1,3,2,0,1,0':   { fingers: [0, 3, 2, 0, 1, 0], barre: null }, // C
      '-1,3,2,3,1,0':   { fingers: [0, 3, 2, 4, 1, 0], barre: null }, // C7
      '-1,3,2,0,0,0':   { fingers: [0, 3, 2, 0, 0, 0], barre: null }, // C7M
      '-1,3,2,0,3,3':   { fingers: [0, 2, 1, 0, 3, 4], barre: null }, // C9
      '-1,3,2,0,3,0':   { fingers: [0, 2, 1, 0, 3, 0], barre: null }, // Cadd9
      '-1,-1,0,2,3,2':  { fingers: [0, 0, 0, 1, 3, 2], barre: null }, // D
      '-1,-1,0,2,3,1':  { fingers: [0, 0, 0, 2, 3, 1], barre: null }, // Dm
      '-1,-1,0,2,1,2':  { fingers: [0, 0, 0, 2, 1, 3], barre: null }, // D7
      '-1,-1,0,2,1,1':  { fingers: [0, 0, 0, 2, 1, 1], barre: { fret: 1, fromS: 4, toS: 5 } }, // Dm7
      '-1,-1,0,2,2,2':  { fingers: [0, 0, 0, 1, 2, 3], barre: null }, // D7M
      '-1,-1,0,2,3,0':  { fingers: [0, 0, 0, 1, 3, 0], barre: null }, // D9 / Dsus2
      '-1,-1,0,2,3,3':  { fingers: [0, 0, 0, 1, 3, 4], barre: null }, // D4 / Dsus4
      '2,0,0,2,3,2':    { fingers: [1, 0, 0, 2, 4, 3], barre: null }, // D/F#
      '0,2,2,1,0,0':    { fingers: [0, 2, 3, 1, 0, 0], barre: null }, // E
      '0,2,2,0,0,0':    { fingers: [0, 2, 3, 0, 0, 0], barre: null }, // Em
      '0,2,0,1,0,0':    { fingers: [0, 2, 0, 1, 0, 0], barre: null }, // E7
      '0,2,2,1,3,0':    { fingers: [0, 2, 3, 1, 4, 0], barre: null }, // E7 full
      '0,2,0,0,0,0':    { fingers: [0, 2, 0, 0, 0, 0], barre: null }, // Em7
      '0,2,2,0,3,0':    { fingers: [0, 2, 3, 0, 4, 0], barre: null }, // Em7 alt
      '0,2,2,0,3,3':    { fingers: [0, 1, 2, 0, 3, 4], barre: null }, // Em7 pop
      '3,2,0,0,0,3':    { fingers: [2, 1, 0, 0, 0, 3], barre: null }, // G
      '3,2,0,0,3,3':    { fingers: [2, 1, 0, 0, 3, 4], barre: null }, // G full
      '3,2,0,0,0,1':    { fingers: [3, 2, 0, 0, 0, 1], barre: null }, // G7
      '3,2,0,0,0,2':    { fingers: [3, 1, 0, 0, 0, 2], barre: null }, // G7M
      '-1,2,0,0,3,3':   { fingers: [0, 1, 0, 0, 3, 4], barre: null }, // G/B
      '-1,0,2,2,2,0':   { fingers: [0, 0, 1, 2, 3, 0], barre: null }, // A
      '-1,0,2,2,1,0':   { fingers: [0, 0, 2, 3, 1, 0], barre: null }, // Am
      '-1,0,2,0,2,0':   { fingers: [0, 0, 2, 0, 3, 0], barre: null }, // A7
      '-1,0,2,0,1,0':   { fingers: [0, 0, 2, 0, 1, 0], barre: null }, // Am7
      '-1,0,2,1,2,0':   { fingers: [0, 0, 2, 1, 3, 0], barre: null }, // A7M
      '-1,0,2,2,0,0':   { fingers: [0, 0, 2, 3, 0, 0], barre: null }, // A9 / Asus2
      '-1,0,2,2,3,0':   { fingers: [0, 0, 1, 2, 3, 0], barre: null }, // A4 / Asus4
      '-1,2,1,2,0,2':   { fingers: [0, 2, 1, 3, 0, 4], barre: null }, // B7
      '-1,-1,3,2,1,1':  { fingers: [0, 0, 3, 2, 1, 1], barre: { fret: 1, fromS: 4, toS: 5 } }, // F easy
      '-1,3,3,2,1,0':   { fingers: [0, 3, 4, 2, 1, 0], barre: null }  // F7M
    };

    function estimateChordFingers(frets) {
      const fingers = [0, 0, 0, 0, 0, 0];
      if (!Array.isArray(frets) || frets.length !== 6) return { fingers, barre: null };

      const key = frets.join(',');
      if (KNOWN_CHORD_FINGERINGS[key]) {
        const k = KNOWN_CHORD_FINGERINGS[key];
        return { fingers: [...k.fingers], barre: k.barre ? { ...k.barre } : null };
      }

      const pressed = [];
      for (let s = 0; s < 6; s++) {
        if (frets[s] > 0) pressed.push({ s, f: frets[s] });
      }
      if (!pressed.length) return { fingers, barre: null };
      const minFret = Math.min(...pressed.map(p => p.f));

      // Detect authentic barre (pestana) on minFret without false positives on open chords like D/A/Em
      const minIdx = pressed.filter(p => p.f === minFret).map(p => p.s);
      let barre = null;
      if (minIdx.length >= 2) {
        const firstS = minIdx[0];
        const lastS = minIdx[minIdx.length - 1];
        const span = lastS - firstS;
        const hasOpenString = frets.some(f => f === 0);
        let valid = true;
        for (let s = firstS; s <= lastS; s++) {
          if (frets[s] < minFret) { valid = false; break; }
        }
        const isLikelyBarre = valid && (
          span >= 3 ||
          (!hasOpenString && pressed.length >= 4 && span >= 2) ||
          (minFret === 1 && firstS >= 4 && lastS === 5 && pressed.length >= 4)
        );
        if (isLikelyBarre) {
          barre = { fret: minFret, fromS: firstS, toS: lastS };
          for (const s of minIdx) fingers[s] = 1;
        }
      }

      const remaining = pressed
        .filter(p => fingers[p.s] === 0)
        .sort((a, b) => (a.f - b.f) || (a.s - b.s));

      let nextFinger = barre ? 2 : 1;
      for (const p of remaining) {
        fingers[p.s] = Math.min(4, nextFinger);
        nextFinger++;
      }
      return { fingers, barre };
    }

    function renderChordSvg(frets) {
      if (!frets || frets.length !== 6) {
        return `<div style="padding:24px;color:var(--text-muted);font-size:0.86rem;">Diagrama não disponível para este acorde.</div>`;
      }
      const leftHanded = !!(typeof state !== 'undefined' && state.leftHandedChords);
      const dispFrets = leftHanded ? [...frets].reverse() : frets;
      const { fingers: origFingers, barre: origBarre } = estimateChordFingers(frets);
      const dispFingers = leftHanded ? [...origFingers].reverse() : origFingers;

      const pressed = dispFrets.filter(f => f > 0);
      const minFret = pressed.length ? Math.min(...pressed) : 1;
      const maxFret = pressed.length ? Math.max(...pressed) : 1;
      const baseFret = maxFret <= 5 ? 1 : minFret;

      const diagInk = 'var(--text)';
      const diagNumFg = 'var(--bg)';

      const W = 190, H = 205;
      const x0 = 36, y0 = 36, sGap = 24, fGap = 30;
      const numFrets = 5;
      let svg = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" style="display:block;">`;

      // Nut or fret indicator (estilo clássico de diagrama, cores neutras originais)
      if (baseFret === 1) {
        svg += `<rect x="${x0 - 1}" y="${y0 - 4}" width="${sGap * 5 + 2}" height="5" rx="2" fill="${diagInk}"/>`;
      } else if (leftHanded) {
        svg += `<text x="${x0 + sGap * 5 + 10}" y="${y0 + fGap * 0.65}" text-anchor="start" font-size="13" font-weight="800" fill="${diagInk}" font-family="var(--mono)">${baseFret}ª</text>`;
      } else {
        svg += `<text x="${x0 - 10}" y="${y0 + fGap * 0.65}" text-anchor="end" font-size="13" font-weight="800" fill="${diagInk}" font-family="var(--mono)">${baseFret}ª</text>`;
      }

      // Fret lines
      for (let f = 0; f <= numFrets; f++) {
        const y = y0 + f * fGap;
        svg += `<line x1="${x0}" y1="${y}" x2="${x0 + sGap * 5}" y2="${y}" stroke="var(--border)" stroke-width="1.5"/>`;
      }
      // String lines (thicker for bass strings, mirrored when left-handed)
      for (let s = 0; s < 6; s++) {
        const x = x0 + s * sGap;
        const origS = leftHanded ? (5 - s) : s;
        svg += `<line x1="${x}" y1="${y0}" x2="${x}" y2="${y0 + fGap * numFrets}" stroke="var(--text-muted)" stroke-width="${(1.8 - origS * 0.14).toFixed(2)}"/>`;
      }

      // Barre indicator (pestana com número 1 centralizado)
      let barreDispRange = null;
      if (origBarre && (origBarre.fret - baseFret + 1) >= 1 && (origBarre.fret - baseFret + 1) <= numFrets) {
        const by = y0 + (origBarre.fret - baseFret + 0.5) * fGap;
        const sA = leftHanded ? (5 - origBarre.toS) : origBarre.fromS;
        const sB = leftHanded ? (5 - origBarre.fromS) : origBarre.toS;
        barreDispRange = { fret: origBarre.fret, sA, sB };
        const bx1 = x0 + sA * sGap;
        const bx2 = x0 + sB * sGap;
        svg += `<line x1="${bx1}" y1="${by}" x2="${bx2}" y2="${by}" stroke="${diagInk}" stroke-width="18" stroke-linecap="round"/>`;
        svg += `<text x="${((bx1 + bx2) / 2).toFixed(1)}" y="${(by + 3.8).toFixed(1)}" text-anchor="middle" font-size="11" font-weight="800" fill="${diagNumFg}" font-family="var(--sans)">1</text>`;
      }

      // Dots with finger numbers (1–4), X, O
      const stringNames = leftHanded ? ['e','B','G','D','A','E'] : ['E','A','D','G','B','e'];
      for (let s = 0; s < 6; s++) {
        const x = x0 + s * sGap;
        const f = dispFrets[s];
        const finger = dispFingers[s];
        if (f < 0) {
          svg += `<text x="${x}" y="${y0 - 12}" text-anchor="middle" font-size="13" font-weight="700" fill="var(--text-muted)" font-family="var(--mono)">×</text>`;
        } else if (f === 0) {
          svg += `<circle cx="${x}" cy="${y0 - 16}" r="5" fill="none" stroke="var(--text-muted)" stroke-width="1.8"/>`;
        } else {
          const onBarre = !!(barreDispRange && f === barreDispRange.fret && s >= barreDispRange.sA && s <= barreDispRange.sB);
          const rel = f - baseFret + 1;
          if (!onBarre && rel >= 1 && rel <= numFrets) {
            const cy = y0 + (rel - 0.5) * fGap;
            svg += `<circle cx="${x}" cy="${cy}" r="9.5" fill="${diagInk}"/>`;
            if (finger >= 1 && finger <= 4) {
              svg += `<text x="${x}" y="${(cy + 3.8).toFixed(1)}" text-anchor="middle" font-size="11" font-weight="800" fill="${diagNumFg}" font-family="var(--sans)">${finger}</text>`;
            }
          }
        }
        svg += `<text x="${x}" y="${y0 + fGap * numFrets + 16}" text-anchor="middle" font-size="11" fill="var(--text-muted)" font-family="var(--mono)">${stringNames[s]}</text>`;
      }
      svg += `</svg>`;
      return svg;
    }

    function extractUniqueChordsFromContent(content) {
      const rawLines = String(content || '').replace(/\r\n/g, '\n').split('\n');
      const seen = new Set();
      const list = [];
      for (let li = 0; li < rawLines.length; li++) {
        const cleanLine = normalizeLineChars(rawLines[li]);
        if (!isChordLine(cleanLine)) continue;
        const mTag = cleanLine.match(/^(\s*\[[^\]]+\])(.*)$/);
        const seg = mTag ? mTag[2] : cleanLine;
        const regex = /\S+/g;
        let m, occ = 0;
        while ((m = regex.exec(seg)) !== null) {
          const tok = m[0];
          if (isChordToken(tok)) {
            const { core } = stripChordWrap(tok);
            if (core && !seen.has(core)) {
              seen.add(core);
              list.push({ chord: core, lineIdx: li, occ });
            }
            occ++;
          }
        }
      }
      return list;
    }

    function renderMiniChordSvg(frets) {
      if (!frets || frets.length !== 6) {
        return '<span class="chord-mini-empty">—</span>';
      }
      const leftHanded = !!(typeof state !== 'undefined' && state.leftHandedChords);
      const dispFrets = leftHanded ? [...frets].reverse() : frets;
      const { fingers: origFingers, barre: origBarre } = estimateChordFingers(frets);
      const dispFingers = leftHanded ? [...origFingers].reverse() : origFingers;

      const pressed = dispFrets.filter(f => f > 0);
      const minFret = pressed.length ? Math.min(...pressed) : 1;
      const maxFret = pressed.length ? Math.max(...pressed) : 1;
      const baseFret = maxFret <= 5 ? 1 : minFret;

      // Cores neutras originais (sem laranja do tema) + numeração de dedos (1-4)
      const diagInk = 'var(--text)';
      const diagNumFg = 'var(--bg)';

      const W = 70, H = 74;
      const x0 = leftHanded ? 9 : 16, y0 = 15, sGap = 9.0, fGap = 11.0;
      const numFrets = 5;
      let svg = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">`;

      if (baseFret === 1) {
        svg += `<rect x="${x0 - 0.6}" y="${y0 - 2.4}" width="${(sGap * 5 + 1.2).toFixed(1)}" height="2.8" rx="1.1" fill="${diagInk}"/>`;
      } else if (leftHanded) {
        svg += `<text x="${(x0 + sGap * 5 + 3.2).toFixed(1)}" y="${(y0 + fGap * 0.74).toFixed(1)}" text-anchor="start" font-size="7.6" font-weight="800" fill="${diagInk}" font-family="var(--mono)">${baseFret}ª</text>`;
      } else {
        svg += `<text x="${(x0 - 3.4).toFixed(1)}" y="${(y0 + fGap * 0.74).toFixed(1)}" text-anchor="end" font-size="7.6" font-weight="800" fill="${diagInk}" font-family="var(--mono)">${baseFret}ª</text>`;
      }

      for (let f = 0; f <= numFrets; f++) {
        const y = (y0 + f * fGap).toFixed(1);
        svg += `<line x1="${x0}" y1="${y}" x2="${(x0 + sGap * 5).toFixed(1)}" y2="${y}" stroke="var(--border)" stroke-width="1"/>`;
      }
      for (let s = 0; s < 6; s++) {
        const x = (x0 + s * sGap).toFixed(1);
        const origS = leftHanded ? (5 - s) : s;
        svg += `<line x1="${x}" y1="${y0}" x2="${x}" y2="${(y0 + fGap * numFrets).toFixed(1)}" stroke="var(--text-muted)" stroke-width="${(1.15 - origS * 0.08).toFixed(2)}"/>`;
      }

      // Pestana com dedo 1 centralizado
      let barreDispRange = null;
      if (origBarre && (origBarre.fret - baseFret + 1) >= 1 && (origBarre.fret - baseFret + 1) <= numFrets) {
        const by = y0 + (origBarre.fret - baseFret + 0.5) * fGap;
        const sA = leftHanded ? (5 - origBarre.toS) : origBarre.fromS;
        const sB = leftHanded ? (5 - origBarre.fromS) : origBarre.toS;
        barreDispRange = { fret: origBarre.fret, sA, sB };
        const bx1 = x0 + sA * sGap;
        const bx2 = x0 + sB * sGap;
        svg += `<line x1="${bx1.toFixed(1)}" y1="${by.toFixed(1)}" x2="${bx2.toFixed(1)}" y2="${by.toFixed(1)}" stroke="${diagInk}" stroke-width="8.4" stroke-linecap="round"/>`;
        svg += `<text x="${((bx1 + bx2) / 2).toFixed(1)}" y="${(by + 2.3).toFixed(1)}" text-anchor="middle" font-size="6.4" font-weight="800" fill="${diagNumFg}" font-family="var(--sans)">1</text>`;
      }

      for (let s = 0; s < 6; s++) {
        const x = x0 + s * sGap;
        const f = dispFrets[s];
        const finger = dispFingers[s];
        if (f < 0) {
          svg += `<text x="${x.toFixed(1)}" y="${y0 - 4.6}" text-anchor="middle" font-size="7.8" font-weight="700" fill="var(--text-muted)" font-family="var(--mono)">×</text>`;
        } else if (f === 0) {
          svg += `<circle cx="${x.toFixed(1)}" cy="${y0 - 7.2}" r="2.4" fill="none" stroke="var(--text-muted)" stroke-width="1.15"/>`;
        } else {
          const onBarre = !!(barreDispRange && f === barreDispRange.fret && s >= barreDispRange.sA && s <= barreDispRange.sB);
          const rel = f - baseFret + 1;
          if (!onBarre && rel >= 1 && rel <= numFrets) {
            const cy = y0 + (rel - 0.5) * fGap;
            svg += `<circle cx="${x.toFixed(1)}" cy="${cy.toFixed(1)}" r="4.3" fill="${diagInk}"/>`;
            if (finger >= 1 && finger <= 4) {
              svg += `<text x="${x.toFixed(1)}" y="${(cy + 2.3).toFixed(1)}" text-anchor="middle" font-size="6.4" font-weight="800" fill="${diagNumFg}" font-family="var(--sans)">${finger}</text>`;
            }
          }
        }
      }
      svg += '</svg>';
      return svg;
    }

    function renderChordDiagramsStripHtml(content) {
      const chords = extractUniqueChordsFromContent(content);
      if (!chords.length) return '';
      return chords.map(c => {
        const voicings = lookupChordVoicings(c.chord);
        const svg = voicings.length > 0 ? renderMiniChordSvg(voicings[0]) : renderMiniChordSvg(null);
        return `
          <button type="button" class="chord-mini-card" data-mini-chord="${escapeHtml(c.chord)}" data-line="${c.lineIdx}" data-occ="${c.occ}" title="Ver forma ou trocar ${escapeHtml(c.chord)}" aria-label="Acorde ${escapeHtml(c.chord)}">
            <span class="chord-mini-name">${escapeHtml(c.chord)}</span>
            <span class="chord-mini-svg">${svg}</span>
          </button>
        `;
      }).join('');
    }

    let activeChordModalCtx = null;

    function updateChordModalDiagram(chordName) {
      const voicings = lookupChordVoicings(chordName);
      if (!activeChordModalCtx) return;
      activeChordModalCtx.voicings = voicings;
      if (activeChordModalCtx.varIdx >= voicings.length) activeChordModalCtx.varIdx = 0;

      const activeCapo = activeChordModalCtx.isOnline
        ? Number((state.selectedOnlineSong && state.selectedOnlineSong.capo) || 0)
        : Number(state.liveCapo || 0);

      $('chord-modal-title').textContent = `Acorde: ${chordName}`;
      const nav = $('chord-var-nav');
      const playBtn = $('btn-chord-play-sound');
      const leftTxt = state.leftHandedChords ? ' · Modo canhoto' : '';
      if (voicings.length > 0) {
        $('chord-svg-container').innerHTML = renderChordSvg(voicings[activeChordModalCtx.varIdx]);
        if (playBtn) playBtn.classList.remove('view-hidden');
        if (voicings.length > 1) {
          nav.classList.remove('view-hidden');
          $('chord-var-label').textContent = `Forma ${activeChordModalCtx.varIdx + 1}/${voicings.length}`;
        } else {
          nav.classList.add('view-hidden');
        }
        $('chord-diagram-note').textContent = (activeCapo > 0
          ? `Forma tocada com Capo na ${activeCapo}ª casa`
          : 'Afinação padrão (E A D G B e)') + leftTxt;
      } else {
        $('chord-svg-container').innerHTML = renderChordSvg(null);
        if (playBtn) playBtn.classList.add('view-hidden');
        nav.classList.add('view-hidden');
        $('chord-diagram-note').textContent = 'Você ainda pode trocar e salvar este acorde abaixo.';
      }
    }

    function renderChordModalReplacePills(currentChord) {
      const box = $('chord-replace-pills');
      if (!box) return;
      const isOnline = !!(activeChordModalCtx && activeChordModalCtx.isOnline);
      const activeKey = isOnline
        ? ((state.selectedOnlineSong && state.selectedOnlineSong.key) || 'C')
        : (state.liveKey || 'C');
      const activeCapo = isOnline
        ? Number((state.selectedOnlineSong && state.selectedOnlineSong.capo) || 0)
        : Number(state.liveCapo || 0);

      const candidates = [];
      const seen = new Set();
      const pushChord = (c) => {
        const clean = String(c || '').trim();
        if (!clean || seen.has(clean)) return;
        seen.add(clean);
        candidates.push(clean);
      };

      // 1) Acordes já usados na música atual (já transpostos para o tom/capo atual)
      if (!isOnline) {
        const song = state.songs.find(s => s.id === state.currentSongId);
        if (song) {
          const baseKey = song.key || detectKeyFromContent(song.content);
          const shift = ((parseKeyRoot(activeKey).idx - parseKeyRoot(baseKey).idx) % 12 + 12) % 12 - activeCapo;
          const shapeKey = transposeKeyName(activeKey, -activeCapo);
          const transposed = transposeContent(song.content || '', shift, shapeKey);
          extractUniqueChordsFromContent(transposed).forEach(x => pushChord(x.chord));
        }
      } else if (state.selectedOnlineSong) {
        const shapeKey = transposeKeyName(activeKey, -activeCapo);
        const transposed = activeCapo > 0
          ? transposeContent(String(state.selectedOnlineSong.content || ''), -activeCapo, shapeKey)
          : String(state.selectedOnlineSong.content || '');
        extractUniqueChordsFromContent(transposed).forEach(x => pushChord(x.chord));
      }

      // 2) Campo harmônico do tom atual (para facilitar trocas musicais)
      if (typeof getKeyChordSuggestions === 'function') {
        const shapeKey = transposeKeyName(activeKey, -activeCapo);
        getKeyChordSuggestions(shapeKey).forEach(pushChord);
      }

      const curClean = String(currentChord || '').trim();
      box.innerHTML = candidates.slice(0, 16).map(ch => (
        `<button type="button" class="chord-replace-pill${ch === curClean ? ' is-selected' : ''}" data-chord-pick="${escapeHtml(ch)}">${escapeHtml(ch)}</button>`
      )).join('') + `<button type="button" class="chord-replace-pill is-manual" id="btn-chord-replace-manual">+ Manual</button>`;

      box.querySelectorAll('[data-chord-pick]').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const ch = btn.dataset.chordPick || '';
          if (!ch) return;
          $('chord-replace-input').value = ch;
          if (activeChordModalCtx) activeChordModalCtx.varIdx = 0;
          updateChordModalDiagram(ch);
          box.querySelectorAll('[data-chord-pick]').forEach(b => b.classList.toggle('is-selected', b === btn));
        });
      });

      const manualBtn = $('btn-chord-replace-manual');
      if (manualBtn) {
        manualBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          const wrap = $('chord-replace-manual-wrap');
          if (!wrap) return;
          const willShow = wrap.classList.contains('view-hidden');
          wrap.classList.toggle('view-hidden', !willShow);
          if (willShow && $('chord-replace-input')) {
            $('chord-replace-input').focus();
            $('chord-replace-input').select();
          }
        });
      }
    }

    function openChordModal(lineIdx, occIdx, displayChord, opts) {
      const isOnline = !!(opts && opts.isOnline);
      const fromDiagramBar = !!(opts && opts.fromDiagramBar);
      if (!isOnline) {
        stopAutoScroll();
        if (document.fullscreenElement) {
          document.exitFullscreen().catch(() => {});
        }
      }
      activeChordModalCtx = {
        lineIdx,
        occIdx,
        originalDisplayChord: displayChord,
        isOnline,
        fromDiagramBar,
        voicings: [],
        varIdx: 0
      };
      const btnOne = $('btn-chord-replace-one');
      if (btnOne) btnOne.classList.toggle('view-hidden', fromDiagramBar);
      const repPanel = $('chord-replace-panel');
      if (repPanel) repPanel.classList.add('view-hidden');
      const manWrap = $('chord-replace-manual-wrap');
      if (manWrap) manWrap.classList.add('view-hidden');
      const togBtn = $('btn-chord-toggle-replace');
      if (togBtn) togBtn.classList.remove('is-active');
      $('chord-replace-input').value = displayChord;
      renderChordModalReplacePills(displayChord);
      updateChordModalDiagram(displayChord);
      const modal = $('chord-modal');
      if (typeof cancelHideAnim === 'function') cancelHideAnim(modal);
      const wasOpen = !!(modal && !modal.classList.contains('view-hidden'));
      if (modal) modal.classList.remove('view-hidden');
      if (!wasOpen) pushNav('chord-modal');
    }

    function closeChordModal(skipHistory) {
      const modal = $('chord-modal');
      const wasOpen = !!(modal && !modal.classList.contains('view-hidden'));
      if (!wasOpen) return;
      if (typeof hideWithAnim === 'function') hideWithAnim(modal, 170);
      else modal.classList.add('view-hidden');
      if (skipHistory !== true) popNav('chord-modal');
    }

    function replaceChordTokenInLine(line, targetOcc, newTok, matchOldCore) {
      const cleanLine = normalizeLineChars(line);
      if (!isChordLine(cleanLine)) return { line: cleanLine, count: 0 };
      const mTag = cleanLine.match(/^(\s*\[[^\]]+\])(.*)$/);
      const prefix = mTag ? mTag[1] : '';
      const seg = mTag ? mTag[2] : cleanLine;

      const regex = /\S+/g;
      let m, occ = 0, count = 0;
      const items = [];
      while ((m = regex.exec(seg)) !== null) {
        const tok = m[0];
        let replaced = tok;
        if (isChordToken(tok)) {
          if (targetOcc !== null && occ === targetOcc) {
            const { pre, post } = stripChordWrap(tok);
            replaced = pre + newTok + post;
            count++;
          } else if (targetOcc === null && stripChordWrap(tok).core === matchOldCore) {
            const { pre, post } = stripChordWrap(tok);
            replaced = pre + newTok + post;
            count++;
          }
          occ++;
        }
        items.push({ text: replaced, pos: m.index });
      }
      if (count === 0) return { line: cleanLine, count: 0 };

      let out = '';
      for (const it of items) {
        let pad = it.pos - out.length;
        if (pad < 1 && out.length > 0) pad = 1;
        if (pad > 0) out += ' '.repeat(pad);
        out += it.text;
      }
      return { line: prefix + out, count };
    }

    function applyChordReplacement(replaceAll) {
      if (!activeChordModalCtx) return;
      const rawInput = ($('chord-replace-input').value || '').trim();
      if (!rawInput) {
        showToast('Digite o novo acorde.');
        return;
      }

      const isOnline = !!activeChordModalCtx.isOnline;
      const song = isOnline ? state.selectedOnlineSong : state.songs.find(s => s.id === state.currentSongId);
      if (!song) return;

      let totalShift = 0;
      let useFlatsBase = false;
      if (isOnline) {
        const capo = Number(song.capo || 0);
        totalShift = -capo;
        useFlatsBase = FLAT_KEYS.has(song.key || 'C');
      } else {
        const baseKey = song.key || detectKeyFromContent(song.content);
        const baseIdx = parseKeyRoot(baseKey).idx;
        const targetIdx = parseKeyRoot(state.liveKey).idx;
        const keyShift = ((targetIdx - baseIdx) % 12 + 12) % 12;
        const capoShift = -state.liveCapo;
        totalShift = keyShift + capoShift;
        useFlatsBase = FLAT_KEYS.has(baseKey);
      }

      const newStoredCore = stripChordWrap(
        transposeChordToken(rawInput, -totalShift, useFlatsBase)
      ).core;
      const oldStoredCore = stripChordWrap(
        transposeChordToken(activeChordModalCtx.originalDisplayChord, -totalShift, useFlatsBase)
      ).core;

      const lines = String(song.content || '').replace(/\r\n/g, '\n').split('\n');
      let totalReplaced = 0;

      if (replaceAll) {
        for (let i = 0; i < lines.length; i++) {
          const res = replaceChordTokenInLine(lines[i], null, newStoredCore, oldStoredCore);
          lines[i] = res.line;
          totalReplaced += res.count;
        }
      } else {
        const li = activeChordModalCtx.lineIdx;
        if (lines[li] !== undefined) {
          const res = replaceChordTokenInLine(lines[li], activeChordModalCtx.occIdx, newStoredCore, null);
          lines[li] = res.line;
          totalReplaced += res.count;
        }
      }

      if (totalReplaced === 0) {
        showToast('Não foi possível localizar o acorde para substituir.');
        return;
      }

      song.content = lines.join('\n');
      if (isOnline) {
        if (typeof renderOnlinePreviewContent === 'function') renderOnlinePreviewContent();
        closeChordModal();
        showToast(replaceAll
          ? `${totalReplaced} ocorrência(s) trocada(s) para ${rawInput}!`
          : `Acorde trocado para ${rawInput}!`);
      } else {
        if (typeof touchSong === 'function') touchSong(song);
        saveData();
        renderReader();
        closeChordModal();
        showToast(replaceAll
          ? `${totalReplaced} ocorrência(s) trocada(s) para ${rawInput}!`
          : `Acorde trocado para ${rawInput} e salvo!`);
      }
    }


    function hideInlineChordPicker() {
      const picker = $('inline-chord-picker');
      const manualRow = $('inline-chord-manual-row');
      if (picker) picker.classList.add('view-hidden');
      if (manualRow) manualRow.classList.add('view-hidden');
    }

    function hideInlineTapUI() {
      const pills = $('inline-tap-pills');
      const marker = $('inline-tap-marker');
      if (pills) pills.classList.add('view-hidden');
      if (marker) marker.classList.add('view-hidden');
      hideInlineChordPicker();
    }

    const POP_KEY_ROOTS = ['A', 'Bb', 'B', 'C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#'];

    function syncCtrlPops(song, baseKey) {
      const live = parseKeyRoot(state.liveKey);
      const orig = parseKeyRoot(baseKey);
      // grade de tons (maiores ou menores, conforme a cifra)
      const kg = $('key-pop-grid');
      if (kg) {
        const mode = live.minor ? 'm' : 'M';
        if (kg.dataset.mode !== mode) {
          kg.dataset.mode = mode;
          kg.innerHTML = '';
          POP_KEY_ROOTS.forEach(r => {
            const name = r + (live.minor ? 'm' : '');
            const c = document.createElement('button');
            c.type = 'button';
            c.className = 'ctrl-pop-chip';
            c.dataset.key = name;
            c.textContent = name;
            c.addEventListener('click', () => {
              state.liveKey = name;
              state.liveModified = true;
              renderReader();
            });
            kg.appendChild(c);
          });
        }
        kg.querySelectorAll('.ctrl-pop-chip').forEach(c => {
          c.classList.toggle('active', parseKeyRoot(c.dataset.key).idx === live.idx);
        });
      }
      // grade de casas do capo (0 a 12)
      const cg = $('capo-pop-grid');
      if (cg) {
        if (!cg.children.length) {
          for (let n = 0; n <= 12; n++) {
            const c = document.createElement('button');
            c.type = 'button';
            c.className = 'ctrl-pop-chip';
            c.dataset.capo = String(n);
            c.textContent = String(n);
            c.addEventListener('click', () => {
              state.liveCapo = n;
              state.liveModified = true;
              renderReader();
            });
            cg.appendChild(c);
          }
        }
        cg.querySelectorAll('.ctrl-pop-chip').forEach(c => {
          c.classList.toggle('active', Number(c.dataset.capo) === state.liveCapo);
        });
      }
      // botões de salvar (só aparecem quando alterar algo) e ícone de restaurar (volta ao tom/capo original de quando baixou)
      ensureSongOriginals(song);
      const downloadedKey = song.originalKey || baseKey;
      const downloadedCapo = Number(song.originalCapo || 0);
      const dlKeyParsed = parseKeyRoot(downloadedKey);

      const keyChangedFromSaved = live.idx !== orig.idx || live.minor !== orig.minor || (state.liveKey !== baseKey);
      const capoChangedFromSaved = Number(state.liveCapo || 0) !== Number(song.capo || 0);
      const anyPendingChange = keyChangedFromSaved || capoChangedFromSaved || !!state.liveModified;

      const canRestoreOrigKey = live.idx !== dlKeyParsed.idx || live.minor !== dlKeyParsed.minor || (state.liveKey !== downloadedKey);
      const canRestoreOrigCapo = Number(state.liveCapo || 0) !== downloadedCapo;

      const keySaveBtn = $('btn-key-save');
      if (keySaveBtn) {
        keySaveBtn.classList.toggle('view-hidden', !anyPendingChange);
        keySaveBtn.disabled = !anyPendingChange;
      }
      const capoSaveBtn = $('btn-capo-save');
      if (capoSaveBtn) {
        capoSaveBtn.classList.toggle('view-hidden', !anyPendingChange);
        capoSaveBtn.disabled = !anyPendingChange;
      }

      const keyResetIcon = $('btn-key-reset-icon');
      if (keyResetIcon) {
        keyResetIcon.disabled = !canRestoreOrigKey;
        keyResetIcon.title = `Restaurar tom original (${downloadedKey})`;
      }
      const capoResetIcon = $('btn-capo-reset-icon');
      if (capoResetIcon) {
        capoResetIcon.disabled = !canRestoreOrigCapo;
        capoResetIcon.title = downloadedCapo > 0 ? `Restaurar capo original (${downloadedCapo}ª)` : 'Restaurar capo original (sem capo)';
      }

      const bBotSave = $('btn-save-live-key');
      const bBotRest = $('btn-bottom-restore-live');
      if (bBotSave) bBotSave.disabled = !anyPendingChange && !state.directDirty;
      if (bBotRest) bBotRest.disabled = !canRestoreOrigKey && !canRestoreOrigCapo && !anyPendingChange && !state.directDirty;
    }

    function restoreLiveKey() {
      const song = state.songs.find(s => s.id === state.currentSongId);
      if (!song) return;
      ensureSongOriginals(song);
      const downloadedKey = song.originalKey || song.key || detectKeyFromContent(song.content);
      const savedKey = song.key || detectKeyFromContent(song.content);
      state.liveKey = downloadedKey;
      const savedParsed = parseKeyRoot(savedKey);
      const dlParsed = parseKeyRoot(downloadedKey);
      const keyDiffersFromSaved = dlParsed.idx !== savedParsed.idx || dlParsed.minor !== savedParsed.minor || downloadedKey !== savedKey;
      const capoDiffersFromSaved = Number(state.liveCapo || 0) !== Number(song.capo || 0);
      state.liveModified = keyDiffersFromSaved || capoDiffersFromSaved;
      renderReader();
    }

    function restoreLiveCapo() {
      const song = state.songs.find(s => s.id === state.currentSongId);
      if (!song) return;
      ensureSongOriginals(song);
      const downloadedCapo = Number(song.originalCapo || 0);
      state.liveCapo = downloadedCapo;
      const savedKey = song.key || detectKeyFromContent(song.content);
      const savedParsed = parseKeyRoot(savedKey);
      const liveParsed = parseKeyRoot(state.liveKey);
      const keyDiffersFromSaved = liveParsed.idx !== savedParsed.idx || liveParsed.minor !== savedParsed.minor || state.liveKey !== savedKey;
      const capoDiffersFromSaved = Number(state.liveCapo || 0) !== Number(song.capo || 0);
      state.liveModified = keyDiffersFromSaved || capoDiffersFromSaved;
      renderReader();
    }

    function cancelCtrlPopChanges(e) {
      if (e) { e.preventDefault(); e.stopPropagation(); }
      const song = state.songs.find(s => s.id === state.currentSongId);
      if (song) {
        state.liveKey = song.key || detectKeyFromContent(song.content);
        state.liveCapo = Number(song.capo || 0);
        state.liveModified = false;
      }
      closeCtrlPops();
      renderReader();
    }

    const CTRL_POPS = { capo: 'capo-pop', key: 'key-pop', scroll: 'scroll-pop', adjust: 'adjust-pop', adjustScope: 'adjust-scope-pop', font: 'font-pop', restoreConfirm: 'restore-confirm-pop' };
    const CTRL_POP_BTNS = { capo: 'btn-open-capo-pop', key: 'btn-open-key-pop', scroll: 'btn-open-scroll-pop', adjust: 'btn-open-adjust-pop', adjustScope: 'btn-open-adjust-pop', font: 'btn-open-adjust-pop' };

    function updateFloatingActionRowVisibility() {
      const saveRow = $('save-live-key-row');
      if (!saveRow) return;
      const song = state.songs.find(s => s.id === state.currentSongId);
      const isBlockingPopOpen = ($('key-pop') && !$('key-pop').classList.contains('view-hidden')) ||
                                ($('capo-pop') && !$('capo-pop').classList.contains('view-hidden')) ||
                                ($('scroll-pop') && !$('scroll-pop').classList.contains('view-hidden')) ||
                                ($('adjust-pop') && !$('adjust-pop').classList.contains('view-hidden')) ||
                                ($('adjust-scope-pop') && !$('adjust-scope-pop').classList.contains('view-hidden')) ||
                                ($('font-pop') && !$('font-pop').classList.contains('view-hidden')) ||
                                ($('restore-confirm-pop') && !$('restore-confirm-pop').classList.contains('view-hidden'));
      const inDirectEdit = !!state.directEditMode;
      const hasOrigDiff = hasSavedOriginalDiff(song);
      const hasPending = !!(state.liveModified || state.directDirty);
      const showActionRow = !isBlockingPopOpen && (inDirectEdit || hasPending);
      saveRow.classList.toggle('view-hidden', !showActionRow);
      const metroOpenRow = $('reader-metro-open-row');
      if (metroOpenRow) {
        const metroShowPill = (typeof isMetronomePillActive === 'function')
          ? isMetronomePillActive()
          : (typeof metronomeState !== 'undefined' && !!metronomeState.running);
        const scrollPopOpen = !!($('scroll-pop') && !$('scroll-pop').classList.contains('view-hidden'));
        metroOpenRow.classList.toggle('view-hidden', !metroShowPill || isBlockingPopOpen || scrollPopOpen || inDirectEdit);
      }

      const saveBtn = $('btn-save-live-key');
      const restoreBtn = $('btn-bottom-restore-live');
      const cancelBtn = $('btn-cancel-direct-edit');
      if (saveBtn) {
        saveBtn.classList.toggle('view-hidden', !hasPending);
        saveBtn.disabled = !hasPending;
      }
      if (restoreBtn) {
        const showRestore = inDirectEdit ? hasPending : hasPending;
        restoreBtn.classList.toggle('view-hidden', !showRestore);
        restoreBtn.disabled = !showRestore;
      }
      if (cancelBtn) {
        cancelBtn.classList.toggle('view-hidden', !(inDirectEdit || state.directDirty));
      }

      const undoRow = $('direct-undo-row');
      const undoBtn = $('btn-direct-undo');
      const redoBtn = $('btn-direct-redo');
      if (undoRow) {
        const hasUndo = state.directUndoStack.length > 0 || (inDirectEdit && !!activeInlineCommit && state.directDirty);
        const hasRedo = state.directRedoStack.length > 0;
        const showUndoRow = !isBlockingPopOpen && inDirectEdit && (hasPending || hasUndo || hasRedo);
        undoRow.classList.toggle('view-hidden', !showUndoRow);
        if (undoBtn) undoBtn.disabled = !hasUndo;
        if (redoBtn) redoBtn.disabled = !hasRedo;
      }
    }

    let _adjustFontFocusTimer = null;
    function clearAdjustFontFocus() {
      if (_adjustFontFocusTimer) {
        clearTimeout(_adjustFontFocusTimer);
        _adjustFontFocusTimer = null;
      }
      const pop = $('adjust-pop');
      if (pop) {
        pop.classList.remove('is-font-focus', 'is-diagrams-focus');
        pop.style.removeProperty('--font-focus-top');
      }
      const bd = $('ctrl-pop-backdrop');
      if (bd) bd.classList.remove('is-font-focus-backdrop');
    }

    function triggerAdjustRowFocus(mode) {
      const pop = $('adjust-pop');
      const isDiag = mode === 'diagrams';
      const row = $(isDiag ? 'adjust-diagrams-size-row' : 'adjust-cifra-font-row');
      const cls = isDiag ? 'is-diagrams-focus' : 'is-font-focus';
      const otherCls = isDiag ? 'is-font-focus' : 'is-diagrams-focus';
      if (!pop || !row || pop.classList.contains('view-hidden')) return;

      if (isDiag) {
        const fixedDiag = $('reader-chord-diagrams-fixed');
        const inlineDiag = $('reader-chord-diagrams-inline');
        const hasFixed = !!(fixedDiag && !fixedDiag.classList.contains('view-hidden'));
        const hasInline = !!(inlineDiag && !inlineDiag.classList.contains('view-hidden'));
        const area = $('reader-scroll-area');
        if (!hasFixed && hasInline && area && area.scrollTop > 10) {
          area.scrollTo({ top: 0, behavior: 'smooth' });
        }
      }

      if (pop.classList.contains(otherCls)) {
        pop.classList.remove(otherCls);
      }
      if (!pop.classList.contains(cls)) {
        const rect = row.getBoundingClientRect();
        if (rect && rect.height > 0) {
          pop.style.setProperty('--font-focus-top', Math.max(12, Math.round(rect.top - 8)) + 'px');
        }
        pop.classList.add(cls);
        const bd = $('ctrl-pop-backdrop');
        if (bd) bd.classList.add('is-font-focus-backdrop');
      }
      if (_adjustFontFocusTimer) clearTimeout(_adjustFontFocusTimer);
      _adjustFontFocusTimer = setTimeout(() => {
        clearAdjustFontFocus();
      }, 1500);
    }

    function triggerAdjustFontFocus() {
      triggerAdjustRowFocus('font');
    }

    function enterAdjustFontFocusHold() {
      const pop = $('adjust-pop');
      const row = $('adjust-group-reading') || $('adjust-cifra-font-row');
      if (!pop || !row || pop.classList.contains('view-hidden')) return;
      if (_adjustFontFocusTimer) {
        clearTimeout(_adjustFontFocusTimer);
        _adjustFontFocusTimer = null;
      }
      if (pop.classList.contains('is-diagrams-focus')) {
        pop.classList.remove('is-diagrams-focus');
      }
      // Se a cifra ainda está no topo inicial, desloca suavemente para uma área com acordes visíveis
      const area = $('reader-scroll-area');
      const cifraEl = $('cifra-content');
      if (area && cifraEl && area.scrollTop < 110 && area.scrollHeight > area.clientHeight + 80) {
        const chordLines = cifraEl.querySelectorAll('.chord-line, .cifra-chord-line, .chord');
        let targetEl = null;
        for (let i = 0; i < chordLines.length; i++) {
          const el = chordLines[i];
          if (el.offsetParent === null) continue;
          const prevSec = el.previousElementSibling;
          const isIntroOnly = prevSec && /intro|solo|tab/i.test((prevSec.textContent || ''));
          if (!isIntroOnly) {
            targetEl = el;
            break;
          }
          if (!targetEl) targetEl = el;
        }
        let targetTop = 140;
        if (targetEl) {
          const areaRect = area.getBoundingClientRect();
          const elRect = targetEl.getBoundingClientRect();
          const headerEl = $('reader-header');
          const headerH = headerEl ? headerEl.getBoundingClientRect().height : 56;
          targetTop = Math.max(90, Math.round(area.scrollTop + (elRect.top - areaRect.top) - headerH - 28));
        }
        const maxTop = Math.max(0, area.scrollHeight - area.clientHeight);
        targetTop = Math.min(targetTop, maxTop);
        if (targetTop > area.scrollTop + 20) {
          try { area.scrollTo({ top: targetTop, behavior: 'smooth' }); } catch (e) { area.scrollTop = targetTop; }
        }
      }
      if (!pop.classList.contains('is-font-focus')) {
        const rect = row.getBoundingClientRect();
        if (rect && rect.height > 0) {
          pop.style.setProperty('--font-focus-top', Math.max(12, Math.round(rect.top)) + 'px');
        }
        pop.classList.add('is-font-focus');
        const bd = $('ctrl-pop-backdrop');
        if (bd) bd.classList.add('is-font-focus-backdrop');
      }
    }

    function triggerAdjustDiagramFocus() {
      triggerAdjustRowFocus('diagrams');
    }

    function enterAdjustDiagramFocusHold() {
      const pop = $('adjust-pop');
      const row = $('adjust-group-diagrams') || $('adjust-diagrams-size-row');
      if (!pop || !row || pop.classList.contains('view-hidden')) return;
      if (_adjustFontFocusTimer) {
        clearTimeout(_adjustFontFocusTimer);
        _adjustFontFocusTimer = null;
      }
      if (pop.classList.contains('is-font-focus')) {
        pop.classList.remove('is-font-focus');
      }
      const fixedDiag = $('reader-chord-diagrams-fixed');
      const inlineDiag = $('reader-chord-diagrams-inline');
      const hasFixed = !!(fixedDiag && !fixedDiag.classList.contains('view-hidden'));
      const hasInline = !!(inlineDiag && !inlineDiag.classList.contains('view-hidden'));
      const area = $('reader-scroll-area');
      if (!hasFixed && hasInline && area && area.scrollTop > 10) {
        area.scrollTo({ top: 0, behavior: 'smooth' });
      }
      if (!pop.classList.contains('is-diagrams-focus')) {
        const rect = row.getBoundingClientRect();
        if (rect && rect.height > 0) {
          pop.style.setProperty('--font-focus-top', Math.max(12, Math.round(rect.top)) + 'px');
        }
        pop.classList.add('is-diagrams-focus');
        const bd = $('ctrl-pop-backdrop');
        if (bd) bd.classList.add('is-font-focus-backdrop');
      }
    }

    function setAdjustSimplifyExpanded() {
      // Simplificar agora exibe as 2 pílulas clicáveis diretamente, sem gaveta expansível
    }

    function syncAdjustPopWidth() {
      const pop = $('adjust-pop');
      if (!pop) return;
      const stageHud = (state.stageMode && $('stage-hud-bar') && $('stage-hud-bar').offsetParent !== null) ? $('stage-hud-bar') : null;
      const dockEl = document.querySelector('.reader-dock');
      if (!stageHud && dockEl && dockEl.offsetParent !== null) {
        const dockW = Math.round(dockEl.getBoundingClientRect().width);
        if (dockW > 120) {
          pop.style.width = dockW + 'px';
          pop.style.maxWidth = dockW + 'px';
          return;
        }
      }
      pop.style.width = '';
      pop.style.maxWidth = '';
    }

    function closeInlineAdjustScope() {
      const pop = $('adjust-pop');
      const hidePane = $('adjust-view-hide');
      const park = $('adjust-inline-scope-park');
      const panel = $('adjust-inline-scope-panel');
      if (pop) {
        pop.classList.remove('is-scope-focus');
        pop.style.top = '';
        if (pop.dataset.restoredBottom) {
          pop.style.bottom = pop.dataset.restoredBottom;
          delete pop.dataset.restoredBottom;
        }
      }
      if (hidePane) hidePane.classList.remove('has-scope-open');
      ['diagrams', 'intro', 'tabs', 'chords', 'sections', 'header', 'headerScroll'].forEach(k => {
        const row = $('adjust-vis-row-' + k);
        const btn = $('btn-adjust-vis-' + k);
        const dr = $('adjust-vis-drawer-' + k);
        if (row) row.classList.remove('is-open', 'is-expanded-down', 'is-expanded-up');
        if (btn) btn.setAttribute('aria-expanded', 'false');
        if (dr) dr.setAttribute('aria-hidden', 'true');
      });
      if (park && panel && panel.parentElement !== park) {
        park.appendChild(panel);
      }
      state.pendingAdjustHideKind = null;
      state.pendingAdjustHideAction = 'hide';
    }

    function closeCtrlPops(skipHistory, instant, fromBackdrop, fromSwitch) {
      if (document.activeElement && document.activeElement.closest && document.activeElement.closest('.ctrl-pop, .reader-dock')) {
        try { document.activeElement.blur(); } catch (_) {}
      }
      clearAdjustFontFocus();
      setAdjustSimplifyExpanded(false);
      closeInlineAdjustScope();
      const anyPopOpen = Object.values(CTRL_POPS).some(id => {
        const el = $(id);
        return !!(el && !el.classList.contains('view-hidden') && !el.classList.contains('is-closing'));
      }) || !!($('ctrl-pop-backdrop') && !$('ctrl-pop-backdrop').classList.contains('view-hidden') && !$('ctrl-pop-backdrop').classList.contains('is-closing'));
      const openCardKey = ['scroll', 'key', 'capo', 'adjust'].find(k => {
        const el = $(CTRL_POPS[k]);
        return !!(el && !el.classList.contains('view-hidden') && !el.classList.contains('is-closing'));
      }) || null;
      const isPlayingNow = !!(state.isScrolling || state.micScrollEnabled);
      const hideAllFromOutsidePlay = !!(!fromSwitch && fromBackdrop === true && openCardKey && !state.stageMode && (isPlayingNow || state.compactControlsActive));
      if (hideAllFromOutsidePlay) {
        if (openCardKey === 'scroll') {
          state.restoreCardOnWake = 'scroll';
          state.restoreExpandedScrollOnWake = true;
          state.restoreCompactOnWake = false;
        } else {
          state.restoreCardOnWake = null;
          state.restoreExpandedScrollOnWake = false;
          state.restoreCompactOnWake = true;
        }
      }
      const bdEl = $('ctrl-pop-backdrop');
      if (bdEl) bdEl.classList.remove('is-scroll-playing');
      const idsToClose = ['ctrl-pop-backdrop'].concat(Object.values(CTRL_POPS));
      idsToClose.forEach(id => {
        const el = $(id);
        if (!el) return;
        if (instant || typeof hideWithAnim !== 'function') {
          if (typeof cancelHideAnim === 'function') cancelHideAnim(el);
          el.classList.add('view-hidden');
        } else if (!el.classList.contains('view-hidden')) {
          hideWithAnim(el, 160, () => {
            syncCountdownBadgePosition();
            updateFloatingActionRowVisibility();
            if (typeof syncReaderScrollTopButton === 'function') syncReaderScrollTopButton();
            if (typeof syncMetronomeReaderBars === 'function') syncMetronomeReaderBars();
          });
        }
      });
      Object.values(CTRL_POP_BTNS).forEach(id => {
        const el = $(id);
        if (el) el.classList.remove('active');
      });
      if (hideAllFromOutsidePlay && typeof setReaderZenMode === 'function') {
        setReaderZenMode(true);
      } else if (!fromSwitch) {
        const readerOpen = !!($('reader-view') && !$('reader-view').classList.contains('view-hidden'));
        const controlsCollapsed = !!($('reader-controls') && $('reader-controls').classList.contains('collapsed'));
        if (readerOpen && !state.stageMode && (state.compactControlsActive || (openCardKey === 'scroll' && controlsCollapsed))) {
          if (typeof showCompactControlsBar === 'function') showCompactControlsBar();
        }
      }
      syncCountdownBadgePosition();
      updateFloatingActionRowVisibility();
      if (typeof syncReaderScrollTopButton === 'function') syncReaderScrollTopButton();
      if (typeof syncMetronomeReaderBars === 'function') syncMetronomeReaderBars();
      if (anyPopOpen && skipHistory !== true && typeof popNav === 'function') {
        popNav('ctrl-pop');
      }
    }

    function openCtrlPop(which) {
      if (typeof setReaderZenMode === 'function' && state.zenMode) setReaderZenMode(false);
      closeCtrlPops(true, true, false, true);
      state.restoreExpandedScrollOnWake = false;
      state.restoreCardOnWake = null;
      state.restoreCompactOnWake = false;
      const bd = $('ctrl-pop-backdrop');
      if (typeof cancelHideAnim === 'function') cancelHideAnim(bd);
      if (bd) {
        bd.classList.remove('view-hidden');
        bd.classList.toggle('is-scroll-playing', !!(state.isScrolling || state.micScrollEnabled));
      }
      const pop = $(CTRL_POPS[which]);
      if (!pop) return;
      if (typeof cancelHideAnim === 'function') cancelHideAnim(pop);
      if (which === 'font') syncFontPop();
      if (which === 'adjust') { pop.style.top = ''; delete pop.dataset.restoredBottom; syncAdjustPopWidth(); if (typeof setAdjustSubView === 'function') setAdjustSubView(state._adjustReturnSubView || 'main'); state._adjustReturnSubView = null; syncAdjustPop(); }
      if (which === 'scroll') {
        $('reader-controls').classList.remove('collapsed');
        $('floating-controls-dock').classList.remove('visible');
        syncScrollPopPlaylistNav();
        syncStageModeUI();
        if (typeof syncScrollSpeedSuggestionUI === 'function') {
          syncScrollSpeedSuggestionUI();
          requestAnimationFrame(() => syncScrollSpeedSuggestionUI());
        }
      }
      pop.classList.remove('view-hidden');
      const btn = $(CTRL_POP_BTNS[which]);
      if (btn) btn.classList.add('active');
      // ancora o pop-up logo acima da barra de controles (perto do polegar)
      const stageHud = (state.stageMode && $('stage-hud-bar') && $('stage-hud-bar').offsetParent !== null) ? $('stage-hud-bar') : null;
      const dockEl = document.querySelector('.reader-dock');
      const anchorEl = stageHud || ((dockEl && dockEl.offsetParent !== null) ? dockEl : ($('save-live-key-row') || $('reader-controls')));
      if (anchorEl) {
        const top = anchorEl.getBoundingClientRect().top;
        const bottomPx = top > 40 ? Math.max(12, Math.round(window.innerHeight - top + 10)) : (typeof getDockAnchorBottomPx === 'function' ? getDockAnchorBottomPx() : 78);
        pop.style.bottom = bottomPx + 'px';
      } else {
        pop.style.bottom = (typeof getDockAnchorBottomPx === 'function' ? getDockAnchorBottomPx() : 78) + 'px';
      }
      updateFloatingActionRowVisibility();
      if (which === 'scroll') {
        syncCountdownBadgePosition();
        requestAnimationFrame(() => syncCountdownBadgePosition());
      }
      if (typeof syncReaderScrollTopButton === 'function') syncReaderScrollTopButton();
      if (typeof syncMetronomeReaderBars === 'function') syncMetronomeReaderBars();
      if (typeof pushNav === 'function') pushNav('ctrl-pop');
    }

    function toggleCtrlPop(which) {
      const pop = $(CTRL_POPS[which]);
      if (pop && !pop.classList.contains('view-hidden')) closeCtrlPops();
      else openCtrlPop(which);
    }

    function hidePencilPopups(skipHistory) {
      closeCtrlPops(skipHistory === true);
      const menu = $('pencil-menu-popover');
      const mover = $('direct-chord-mover');
      if (menu) menu.classList.add('view-hidden');
      if (mover) mover.classList.add('view-hidden');
      hideInlineTapUI();
    }


    function setAdjustSubView(view) {
      const isHide = view === 'hide';
      const mainEl = $('adjust-view-main');
      const hideEl = $('adjust-view-hide');
      const backBtn = $('btn-adjust-back');
      const icoEl = $('adjust-head-ico');
      const lblEl = $('adjust-head-label');
      if (mainEl) mainEl.classList.toggle('view-hidden', isHide);
      if (hideEl) hideEl.classList.toggle('view-hidden', !isHide);
      if (backBtn) backBtn.classList.toggle('view-hidden', !isHide);
      if (icoEl) icoEl.classList.toggle('view-hidden', isHide);
      if (lblEl) lblEl.textContent = isHide ? 'Ocultar/mostrar na cifra' : 'Ajustes';
      if (!isHide) closeInlineAdjustScope();
      if (isHide && typeof setAdjustSimplifyExpanded === 'function') setAdjustSimplifyExpanded(false);
    }

    function duplicateSongById(songId, openAfter) {
      const orig = state.songs.find(s => s.id === songId);
      if (!orig) return null;
      const baseTitle = (orig.title || 'Sem título').trim();
      const copyTitle = baseTitle.endsWith('(Cópia)') ? baseTitle + ' 2' : `${baseTitle} (Cópia)`;
      const clone = {
        ...orig,
        id: uid('song'),
        title: copyTitle,
        updatedAt: Date.now()
      };
      state.songs.push(clone);
      saveData();
      renderHome();
      showToast(`Cifra duplicada: "${clone.title}"`, 'success');
      if (openAfter && typeof openSongAsPlayer === 'function') {
        openSongAsPlayer(clone.id, null, 0);
      }
      return clone;
    }

    function buildPrintSongHtml(entry, twoColumns) {
      const lines = String(entry.content || '').replace(/\r\n?/g, '\n').split('\n');
      const bodyLines = lines.map(raw => {
        const clean = normalizeLineChars(raw);
        if (/^\s*\[[^\]]+\]\s*$/.test(clean)) {
          return `<div class="cm-print-section">${escapeHtml(clean.trim())}</div>`;
        }
        if (isChordLine(clean)) {
          return `<div class="cm-print-chord-line">${escapeHtml(clean)}</div>`;
        }
        return `<div class="cm-print-lyric-line">${clean.trim() === '' ? '&nbsp;' : escapeHtml(clean)}</div>`;
      }).join('');

      const metaParts = [
        entry.artist || '',
        `Tom: ${entry.key || 'C'}`,
        Number(entry.capo || 0) > 0 ? `Capo ${entry.capo}ª` : '',
        entry.tuningLabel ? `Afinação: ${entry.tuningLabel}` : '',
        Number(entry.bpm || 0) >= 30 ? `${entry.bpm} BPM` : ''
      ].filter(Boolean);

      return `
        <article class="cm-print-song">
          <header class="cm-print-head">
            <h1 class="cm-print-title">${escapeHtml(entry.title || 'Sem título')}</h1>
            <div class="cm-print-meta">${escapeHtml(metaParts.join(' · '))}</div>
          </header>
          ${entry.notes ? `<div class="cm-print-note">${escapeHtml(entry.notes)}</div>` : ''}
          <div class="cm-print-body ${twoColumns ? 'is-two-col' : ''}">${bodyLines}</div>
        </article>
      `;
    }

    function printCifraSheet(entries, opts) {
      const sheet = $('cm-print-sheet');
      if (!sheet || !Array.isArray(entries) || !entries.length) return;
      const twoCols = !!(opts && opts.twoColumns);
      sheet.innerHTML = entries.map(e => buildPrintSongHtml(e, twoCols)).join('');
      const prevTitle = document.title;
      if (opts && opts.docTitle) document.title = opts.docTitle;
      const cleanup = () => {
        document.title = prevTitle;
        sheet.innerHTML = '';
        window.removeEventListener('afterprint', cleanup);
      };
      window.addEventListener('afterprint', cleanup);
      setTimeout(() => {
        try { window.print(); } catch (err) { cleanup(); showToast('Impressão indisponível neste navegador.', 'error'); }
      }, 60);
    }

    async function exportOrShareSongById(songId, useLiveState) {
      const song = state.songs.find(s => s.id === songId);
      if (!song) return;
      const baseKey = song.key || detectKeyFromContent(song.content);
      const keyOut = (useLiveState && state.currentSongId === song.id && state.liveKey) ? state.liveKey : baseKey;
      const capoOut = (useLiveState && state.currentSongId === song.id) ? (Number(state.liveCapo) || 0) : (Number(song.capo) || 0);
      const baseIdx = parseKeyRoot(baseKey).idx;
      const targetIdx = parseKeyRoot(keyOut).idx;
      const keyShift = ((targetIdx - baseIdx) % 12 + 12) % 12;
      const totalShift = keyShift - capoOut;
      const shapeKey = transposeKeyName(keyOut, -capoOut);
      const contentOut = transposeContent(String(song.content || ''), totalShift, shapeKey);
      const tuningMeta = song.tuning && typeof getSongTuningMeta === 'function' ? getSongTuningMeta(song.tuning) : null;

      const cleanPart = (v) => String(v || '').replace(/[\\/:*?"<>|]+/g, '').replace(/\s+/g, ' ').trim();
      const artistClean = cleanPart(song.artist && song.artist !== 'Artista não informado' ? song.artist : '');
      const titleClean = cleanPart(song.title || 'Sem título');
      const exportBaseName = [artistClean, titleClean].filter(Boolean).join(' - ') || 'Cifra';

      const choice = (typeof cmChoice === 'function')
        ? await cmChoice(
            'Exportar cifra',
            `${exportBaseName} (${keyOut}${capoOut > 0 ? ' · Capo ' + capoOut + 'ª' : ''})`,
            [
              { label: 'Salvar TXT no aparelho', value: 'save_txt', primary: true },
              { label: 'Compartilhar TXT', value: 'share_txt' },
              { label: 'Baixar PDF (1 coluna)', value: 'pdf1' },
              { label: 'Baixar PDF (2 colunas)', value: 'pdf2' }
            ]
          )
        : 'save_txt';
      if (!choice) return;

      if (choice === 'pdf1' || choice === 'pdf2') {
        const plugin = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.NativeGoogleAuth;
        if (plugin && plugin.savePdf) {
          const sub = [
            artistClean || '',
            `Tom: ${keyOut}`,
            capoOut > 0 ? `Capo: ${capoOut}ª casa` : '',
            (tuningMeta && song.tuning) ? `Afinação: ${tuningMeta.shortLabel}` : ''
          ].filter(Boolean).join('  ·  ');
          try {
            await plugin.savePdf({
              filename: `${exportBaseName}.pdf`,
              title: titleClean,
              subtitle: sub,
              content: contentOut,
              twoColumns: choice === 'pdf2'
            });
            showToast(`PDF salvo: ${exportBaseName}.pdf`, 'success');
          } catch (e) {
            showToast('Erro ao salvar PDF.');
          }
          return;
        }
        printCifraSheet([{
          title: song.title,
          artist: song.artist,
          key: keyOut,
          capo: capoOut,
          bpm: song.bpm,
          tuningLabel: (tuningMeta && song.tuning) ? tuningMeta.shortLabel : '',
          notes: song.notes || '',
          content: contentOut
        }], {
          twoColumns: choice === 'pdf2',
          docTitle: exportBaseName
        });
        return;
      }

      const header = [
        `${song.title || 'Sem título'} — ${song.artist || 'Artista'}`,
        `Tom: ${keyOut}${capoOut > 0 ? ` | Capo: ${capoOut}ª casa` : ''}${tuningMeta && song.tuning ? ` | Afinação: ${tuningMeta.shortLabel}` : ''}`,
        song.notes ? `Nota: ${song.notes}` : '',
        '='.repeat(42),
        ''
      ].filter(Boolean).join('\n');
      const fullText = header + '\n' + contentOut.trim() + '\n';
      const txtFilename = `${exportBaseName}.txt`;

      if (choice === 'share_txt' && navigator.share) {
        try {
          const txtFile = new File([fullText], txtFilename, { type: 'text/plain;charset=utf-8' });
          await navigator.share({
            title: exportBaseName,
            text: fullText,
            files: [txtFile]
          });
          showToast('Cifra compartilhada!', 'success');
          return;
        } catch (err) {
          if (err && err.name === 'AbortError') return;
        }
      }

      const blob = new Blob([fullText], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = txtFilename;
      a.click();
      URL.revokeObjectURL(url);
      showToast(`Cifra salva como "${txtFilename}"!`, 'success');
    }

    function getEffectiveDiagramsEnabledForSong(song) {
      if (!song) return false;
      if (state.sessionHideDiagrams === true) return false;
      if (state.sessionHideDiagrams === false) return true;
      if (song.showChordDiagrams === false) return false;
      if (song.diagramsForceShow === true) return true;
      return state.stageMode
        ? (state.stageShowChordDiagrams !== false)
        : (state.showChordDiagrams !== false);
    }

    function songHasSavedMainVersion(song) {
      if (!song || !song.altVersions || !song.altVersions.main || !song.altVersions.main.content) return false;
      return song.altVersions.main.content.trim() !== String(song.content || '').trim();
    }

    function getEffectiveSimplifyForSong(song) {
      if (!song) return false;
      if (song.activeVersionType === 'simplified') {
        if (!songHasSavedMainVersion(song)) return true;
        if (song.useSimplified === false) return false;
        return true;
      }
      if (song.useSimplified === true) return true;
      if (song.useSimplified === false) return false;
      return !!state.simplifyAll;
    }

    function getEffectiveHideIntroForSong(song) {
      if (!song) return false;
      if (state.sessionHideIntro === true) return true;
      if (state.sessionHideIntro === false) return false;
      if (song.hideIntro === true) return true;
      if (song.hideIntro === false) return false;
      return !!state.hideIntroAll;
    }

    function getEffectiveHideTabsForSong(song) {
      if (!song) return false;
      if (state.sessionHideTabs === true) return true;
      if (state.sessionHideTabs === false) return false;
      if (song.hideTabs === true) return true;
      if (song.hideTabs === false) return false;
      return !!state.hideTabsAll;
    }

    function getEffectiveHideChordsForSong(song) {
      if (!song) return false;
      if (state.sessionHideChords === true) return true;
      if (state.sessionHideChords === false) return false;
      if (song.hideChords === true) return true;
      if (song.hideChords === false) return false;
      return !!state.hideChordsAll;
    }

    function getEffectiveHideSectionsForSong(song) {
      if (!song) return false;
      if (state.sessionHideSections === true) return true;
      if (state.sessionHideSections === false) return false;
      if (song.hideSections === true) return true;
      if (song.hideSections === false) return false;
      return !!state.hideSectionsAll;
    }

    function getEffectiveHideHeaderForSong(song) {
      if (!song) return false;
      if (state.sessionHideHeader === true) return true;
      if (state.sessionHideHeader === false) return false;
      if (song.hideHeader === true) return true;
      if (song.hideHeader === false) return false;
      return !!state.hideHeaderAll;
    }

    function getEffectiveHideHeaderOnScrollForSong(song) {
      if (!song) return false;
      if (state.sessionHideHeaderOnScroll === true) return true;
      if (state.sessionHideHeaderOnScroll === false) return false;
      if (song.hideHeaderOnScroll === true) return true;
      if (song.hideHeaderOnScroll === false) return false;
      return !!state.hideHeaderOnScrollAll;
    }

    function syncAdjustPop() {
      const song = state.songs.find(s => s.id === state.currentSongId);
      if (typeof syncReaderZoomButtonsUI === 'function') syncReaderZoomButtonsUI();
      if (!song) return;

      const sourceContent = (state.directDraftContent !== null && (state.directEditMode || state.directDirty))
        ? state.directDraftContent
        : (song.content || '');

      const hasIntro = (typeof getIntroSoloLineIndices === 'function') ? getIntroSoloLineIndices(sourceContent).size > 0 : false;
      const hasTabs = (typeof getTabLineIndices === 'function') ? getTabLineIndices(sourceContent).size > 0 : false;
      const hasChords = (typeof extractUniqueChordsFromContent === 'function') ? extractUniqueChordsFromContent(sourceContent).length > 0 : true;
      const hasSections = /^\s*\[[^\]]+\]\s*$/m.test(sourceContent);

      const diagVisible = getEffectiveDiagramsEnabledForSong(song);
      const introHidden = getEffectiveHideIntroForSong(song);
      const tabsHidden = getEffectiveHideTabsForSong(song);
      const chordsHidden = getEffectiveHideChordsForSong(song);
      const sectionsHidden = getEffectiveHideSectionsForSong(song);
      const headerHidden = getEffectiveHideHeaderForSong(song);
      const headerScrollHidden = getEffectiveHideHeaderOnScrollForSong(song);
      const globalDiagHidden = state.stageMode ? (state.stageShowChordDiagrams === false) : (state.showChordDiagrams === false);

      const syncVisRow = (kind, isHidden, isUnavailable, sessionFlag, songHidden, songForcedVisible, globalHidden) => {
        const row = $('adjust-vis-row-' + kind);
        const btn = $('btn-adjust-vis-' + kind);
        const st = $('adjust-status-' + kind);
        if (row) {
          row.classList.toggle('is-disabled', isUnavailable);
          row.classList.toggle('is-hidden-item', !isUnavailable && isHidden);
        }
        if (btn) {
          btn.disabled = isUnavailable;
          const actLabel = isHidden ? 'Exibir na cifra' : 'Ocultar da cifra';
          btn.setAttribute('aria-label', actLabel);
          btn.title = actLabel;
        }
        if (st) {
          if (isUnavailable) {
            st.textContent = 'Não disponível nesta cifra';
          } else if (isHidden) {
            if (sessionFlag === true) st.textContent = 'Oculto somente desta vez';
            else if (songHidden) st.textContent = 'Oculto apenas nesta música';
            else if (globalHidden) st.textContent = 'Oculto em todas as músicas';
            else st.textContent = 'Oculto';
          } else {
            if (sessionFlag === false) st.textContent = 'Visível somente desta vez';
            else if (songForcedVisible) st.textContent = 'Visível apenas nesta música';
            else st.textContent = 'Visível em todas as músicas';
          }
        }
      };

      syncVisRow('diagrams', !diagVisible, !hasChords, state.sessionHideDiagrams, song.showChordDiagrams === false, song.diagramsForceShow === true, globalDiagHidden);
      syncVisRow('intro', introHidden, !hasIntro, state.sessionHideIntro, song.hideIntro === true, song.hideIntro === false, !!state.hideIntroAll);
      syncVisRow('tabs', tabsHidden, !hasTabs, state.sessionHideTabs, song.hideTabs === true, song.hideTabs === false, !!state.hideTabsAll);
      syncVisRow('chords', chordsHidden, !hasChords, state.sessionHideChords, song.hideChords === true, song.hideChords === false, !!state.hideChordsAll);
      syncVisRow('sections', sectionsHidden, !hasSections, state.sessionHideSections, song.hideSections === true, song.hideSections === false, !!state.hideSectionsAll);
      syncVisRow('header', headerHidden, false, state.sessionHideHeader, song.hideHeader === true, song.hideHeader === false, !!state.hideHeaderAll);
      syncVisRow('headerScroll', headerScrollHidden, headerHidden, state.sessionHideHeaderOnScroll, song.hideHeaderOnScroll === true, song.hideHeaderOnScroll === false, !!state.hideHeaderOnScrollAll);

      // Resumo compacto na linha "Ocultar/mostrar na cifra" do menu principal
      const sumEl = $('adjust-hide-summary');
      if (sumEl) {
        const hiddenNames = [];
        if (hasChords && !diagVisible) hiddenNames.push('Formas');
        if (hasIntro && introHidden) hiddenNames.push('Intro');
        if (hasTabs && tabsHidden) hiddenNames.push('Tabs');
        if (hasChords && chordsHidden) hiddenNames.push('Acordes');
        if (hasSections && sectionsHidden) hiddenNames.push('Indicativos');
        if (headerHidden) hiddenNames.push('Cabeçalho');
        else if (headerScrollHidden) hiddenNames.push('Cab. rolar');
        sumEl.classList.toggle('has-hidden', hiddenNames.length > 0);
        if (hiddenNames.length === 0) sumEl.textContent = 'Nenhum';
        else if (hiddenNames.length === 1) sumEl.textContent = hiddenNames[0];
        else sumEl.textContent = `${hiddenNames.length} ocultos`;
      }

      // Simplificar cifra (2 pílulas clicáveis diretas: Esta música / Todas)
      const simpSongOpt = $('adjust-simplify-song-opt');
      const simpSongChk = $('adjust-simplify-song-toggle');
      const simpAllOpt = $('adjust-simplify-all-opt');
      const simpAllChk = $('adjust-simplify-all-toggle');
      const simpSum = $('adjust-simplify-summary');
      const isDownloadedSimp = song.activeVersionType === 'simplified';
      const hasMainAlt = songHasSavedMainVersion(song);
      const lockedSimpOnly = isDownloadedSimp && !hasMainAlt;
      const effectiveSimp = getEffectiveSimplifyForSong(song);
      const songPillOn = lockedSimpOnly ? true : effectiveSimp;
      const allSimp = !!state.simplifyAll;
      if (simpSongChk) {
        simpSongChk.disabled = lockedSimpOnly;
        simpSongChk.checked = songPillOn;
      }
      if (simpSongOpt) {
        simpSongOpt.classList.toggle('is-disabled', lockedSimpOnly);
        simpSongOpt.classList.toggle('is-active', songPillOn);
        simpSongOpt.title = lockedSimpOnly
          ? 'Baixada na versão simplificada'
          : (isDownloadedSimp && hasMainAlt ? 'Alterna entre Simplificada e Principal' : 'Simplifica somente a cifra atual');
      }
      if (simpAllChk) {
        simpAllChk.checked = allSimp;
      }
      if (simpAllOpt) {
        simpAllOpt.classList.toggle('is-active', allSimp);
      }
      if (simpSum) {
        let badgeTxt = 'Desativado';
        let badgeActive = false;
        if (allSimp) {
          badgeActive = true;
          badgeTxt = (song.useSimplified === false) ? 'Todas (exc. esta)' : 'Todas';
        } else if (effectiveSimp) {
          badgeActive = true;
          badgeTxt = lockedSimpOnly ? 'Simplificada' : 'Esta música';
        }
        simpSum.textContent = badgeTxt;
        simpSum.classList.toggle('has-hidden', badgeActive);
      }

      // Formas em 2 linhas
      const twoRowsRow = $('adjust-diagrams-tworows-row');
      const twoRowsChk = $('adjust-diagrams-tworows-toggle');
      if (twoRowsChk) twoRowsChk.checked = !!state.chordDiagramsTwoRows;
      if (twoRowsRow) {
        twoRowsRow.classList.toggle('is-disabled', !hasChords || !diagVisible);
        twoRowsRow.classList.toggle('is-active', !!state.chordDiagramsTwoRows);
      }

      // Formas fixas no topo ao rolar
      const stickyRow = $('adjust-diagrams-sticky-row');
      const stickyChk = $('adjust-diagrams-sticky-toggle');
      const isSticky = (state.chordDiagramsPosition === 'fixed');
      if (stickyChk) stickyChk.checked = isSticky;
      if (stickyRow) {
        stickyRow.classList.toggle('is-disabled', !hasChords || !diagVisible);
        stickyRow.classList.toggle('is-active', isSticky);
      }

      // Metrônomo (mostrar / ocultar na tela do leitor)
      const metroRow = $('adjust-metronome-row');
      const metroChk = $('adjust-metronome-toggle');
      const metroOn = (typeof metronomeState !== 'undefined') ? !!metronomeState.showInReader : false;
      if (metroChk) metroChk.checked = metroOn;
      if (metroRow) metroRow.classList.toggle('is-active', metroOn);

      // Modo 2 colunas (visível no dock quando em paisagem / tela larga)
      const twoColRow = $('adjust-twocol-row');
      const twoColChk = $('adjust-twocol-toggle');
      const wideEnough = (window.innerWidth || 0) >= 680;
      if (twoColRow) twoColRow.classList.toggle('view-hidden', !wideEnough);
      if (twoColChk) twoColChk.checked = !!(state.playerPrefs && state.playerPrefs.twoColumns);
      syncAdjustPopWidth();
    }

    function openAdjustScopePop(kind, action) {
      const act = action === 'show' ? 'show' : 'hide';
      const pop = $('adjust-pop');
      const hidePane = $('adjust-view-hide');
      const row = $('adjust-vis-row-' + kind);
      const btn = $('btn-adjust-vis-' + kind);
      const drawer = $('adjust-vis-drawer-' + kind);
      const panel = $('adjust-inline-scope-panel');
      const slot = row ? row.querySelector('.adjust-vis-scope-slot') : null;
      if (row && row.classList.contains('is-open')) {
        closeInlineAdjustScope();
        return;
      }
      closeInlineAdjustScope();

      // Mede posição do card e espaço disponível abaixo antes de ocultar o restante do menu
      const rowRect = row ? row.getBoundingClientRect() : null;
      const stageHud = (state.stageMode && $('stage-hud-bar') && $('stage-hud-bar').offsetParent !== null) ? $('stage-hud-bar') : null;
      const dockEl = stageHud || document.querySelector('.reader-dock');
      const dockVisible = !!(dockEl && dockEl.offsetParent !== null);
      const maxBottomY = dockVisible ? (dockEl.getBoundingClientRect().top - 10) : (window.innerHeight - 20);
      const spaceBelow = rowRect ? (maxBottomY - rowRect.bottom) : 0;
      const expandUp = !rowRect || spaceBelow < 175;

      state.pendingAdjustHideKind = kind;
      state.pendingAdjustHideAction = act;
      const labels = {
        diagrams: 'Formas',
        intro: 'Intro/Solo',
        tabs: 'Tabs',
        chords: 'Acordes',
        sections: 'Indicativos',
        header: 'Cabeçalho completo',
        headerScroll: 'Cabeçalho ao rolar'
      };
      const verb = act === 'show' ? 'Exibir' : 'Ocultar';
      const titleEl = $('adjust-inline-scope-title');
      if (titleEl) titleEl.textContent = `${verb} ${labels[kind] || 'da cifra'}`;
      const onceSub = $('adjust-inline-once-sub');
      const songSub = $('adjust-inline-song-sub');
      const allSub = $('adjust-inline-all-sub');
      if (onceSub) onceSub.textContent = act === 'show' ? 'Exibe somente desta vez' : 'Oculta somente desta vez';
      if (songSub) songSub.textContent = act === 'show' ? 'Exibe apenas nesta música' : 'Oculta apenas nesta música';
      if (allSub) allSub.textContent = act === 'show' ? 'Exibe em todas as músicas' : 'Oculta em todas as músicas';

      if (pop && rowRect) {
        pop.dataset.restoredBottom = pop.style.bottom || '';
        pop.classList.add('is-scope-focus');
        if (expandUp) {
          const minBottom = Math.max(12, Math.round(window.innerHeight - maxBottomY));
          const cardBottom = Math.round(window.innerHeight - rowRect.bottom);
          pop.style.top = 'auto';
          pop.style.bottom = Math.max(minBottom, cardBottom) + 'px';
        } else {
          pop.style.top = Math.max(12, Math.round(rowRect.top)) + 'px';
          pop.style.bottom = 'auto';
        }
      }
      if (slot && panel) {
        slot.appendChild(panel);
      }
      if (hidePane) hidePane.classList.add('has-scope-open');
      if (row) row.classList.add('is-open', expandUp ? 'is-expanded-up' : 'is-expanded-down');
      if (btn) btn.setAttribute('aria-expanded', 'true');
      if (drawer) drawer.setAttribute('aria-hidden', 'false');
    }

    const ADJUST_VIS_SCOPE_MAP = {
      intro:        { songProp: 'hideIntro',          allProp: 'hideIntroAll',          sessionProp: 'sessionHideIntro',          getter: 'getEffectiveHideIntroForSong' },
      tabs:         { songProp: 'hideTabs',           allProp: 'hideTabsAll',           sessionProp: 'sessionHideTabs',           getter: 'getEffectiveHideTabsForSong' },
      chords:       { songProp: 'hideChords',         allProp: 'hideChordsAll',         sessionProp: 'sessionHideChords',         getter: 'getEffectiveHideChordsForSong' },
      sections:     { songProp: 'hideSections',       allProp: 'hideSectionsAll',       sessionProp: 'sessionHideSections',       getter: 'getEffectiveHideSectionsForSong' },
      header:       { songProp: 'hideHeader',         allProp: 'hideHeaderAll',         sessionProp: 'sessionHideHeader',         getter: 'getEffectiveHideHeaderForSong' },
      headerScroll: { songProp: 'hideHeaderOnScroll', allProp: 'hideHeaderOnScrollAll', sessionProp: 'sessionHideHeaderOnScroll', getter: 'getEffectiveHideHeaderOnScrollForSong' }
    };

    function setAdjustHideScope(scope) {
      const next = (scope === 'once' || scope === 'all') ? scope : 'always';
      state.adjustHideScope = next;
      document.querySelectorAll('#adjust-hide-scope-bar [data-hide-scope]').forEach(btn => {
        const isAct = btn.dataset.hideScope === next;
        btn.classList.toggle('active', isAct);
        btn.setAttribute('aria-pressed', isAct ? 'true' : 'false');
      });
      const hintEl = $('adjust-hide-scope-hint');
      if (hintEl) {
        if (next === 'once') hintEl.textContent = 'Somente agora (temporário)';
        else if (next === 'all') hintEl.textContent = 'Aplica em todo o repertório';
        else hintEl.textContent = 'Salva apenas nesta cifra';
      }
    }

    function toggleAdjustVisibilityItem(kind) {
      const openRow = $('adjust-vis-row-' + kind);
      if (openRow && openRow.classList.contains('is-disabled')) return;
      const song = state.songs.find(s => s.id === state.currentSongId);
      if (!song) return;

      const scope = state.adjustHideScope || 'always';
      if (kind === 'diagrams') {
        const visible = getEffectiveDiagramsEnabledForSong(song);
        state.pendingAdjustHideKind = 'diagrams';
        state.pendingAdjustHideAction = visible ? 'hide' : 'show';
        applyAdjustHideScope(scope);
        return;
      }
      const cfg = ADJUST_VIS_SCOPE_MAP[kind];
      if (!cfg) return;
      const fn = (typeof window[cfg.getter] === 'function')
        ? window[cfg.getter]
        : (kind === 'intro' ? getEffectiveHideIntroForSong
          : kind === 'tabs' ? getEffectiveHideTabsForSong
          : kind === 'chords' ? getEffectiveHideChordsForSong
          : kind === 'sections' ? getEffectiveHideSectionsForSong
          : kind === 'header' ? getEffectiveHideHeaderForSong
          : getEffectiveHideHeaderOnScrollForSong);
      const hidden = fn(song);
      state.pendingAdjustHideKind = kind;
      state.pendingAdjustHideAction = hidden ? 'show' : 'hide';
      applyAdjustHideScope(scope);
    }

    function applyAdjustHideScope(scope) {
      const song = state.songs.find(s => s.id === state.currentSongId);
      const kind = state.pendingAdjustHideKind;
      const isShow = state.pendingAdjustHideAction === 'show';
      state.pendingAdjustHideKind = null;
      state.pendingAdjustHideAction = 'hide';
      if (!song || !kind) {
        closeInlineAdjustScope();
        state._adjustReturnSubView = 'hide';
        openCtrlPop('adjust');
        return;
      }

      if (kind === 'diagrams') {
        if (scope === 'once') {
          state.sessionHideDiagrams = !isShow;
        } else if (scope === 'always') {
          state.sessionHideDiagrams = null;
          const globalHidden = state.stageMode ? (state.stageShowChordDiagrams === false) : (state.showChordDiagrams === false);
          if (isShow) {
            song.showChordDiagrams = true;
            if (globalHidden) song.diagramsForceShow = true;
            else delete song.diagramsForceShow;
          } else {
            song.showChordDiagrams = false;
            delete song.diagramsForceShow;
          }
          saveData();
        } else if (scope === 'all') {
          state.sessionHideDiagrams = null;
          state.showChordDiagrams = isShow;
          if (state.stageMode) {
            state.stageShowChordDiagrams = isShow;
            try { localStorage.setItem('ciframaster_stage_show_diagrams', isShow ? '1' : '0'); } catch (e) {}
          }
          state.songs.forEach(s => {
            delete s.diagramsForceShow;
            if (isShow) s.showChordDiagrams = true;
            else if (s.showChordDiagrams === false) delete s.showChordDiagrams;
          });
          saveFontPrefs();
          saveData();
          if (typeof syncStageModeUI === 'function') syncStageModeUI();
          if (typeof syncSettingsModalUI === 'function') syncSettingsModalUI();
        }
      } else if (ADJUST_VIS_SCOPE_MAP[kind]) {
        const { songProp, allProp, sessionProp } = ADJUST_VIS_SCOPE_MAP[kind];
        if (scope === 'once') {
          state[sessionProp] = !isShow;
        } else if (scope === 'always') {
          state[sessionProp] = null;
          if (isShow) {
            if (state[allProp]) song[songProp] = false;
            else delete song[songProp];
          } else {
            song[songProp] = true;
          }
          saveData();
        } else if (scope === 'all') {
          state[sessionProp] = null;
          state[allProp] = !isShow;
          state.songs.forEach(s => { delete s[songProp]; });
          saveFontPrefs();
          saveData();
        }
      }

      renderReader();
      closeInlineAdjustScope();
      const adjPop = $('adjust-pop');
      if (adjPop && !adjPop.classList.contains('view-hidden')) {
        if (typeof setAdjustSubView === 'function') setAdjustSubView('hide');
        syncAdjustPop();
      } else {
        state._adjustReturnSubView = 'hide';
        openCtrlPop('adjust');
      }
    }

    function syncEditButtonAppearance() {
      const btn = $('btn-edit-current');
      if (!btn) return;
      btn.title = 'Editar Cifra';
      btn.setAttribute('aria-label', 'Editar Cifra');
      btn.classList.remove('cancel-direct-pill');
    }

    function pushDirectUndoSnapshot(prevContent) {
      if (typeof prevContent !== 'string') return;
      const last = state.directUndoStack[state.directUndoStack.length - 1];
      if (last === prevContent) return;
      state.directUndoStack.push(prevContent);
      if (state.directUndoStack.length > 50) state.directUndoStack.shift();
      state.directRedoStack = [];
    }

    function performDirectUndo() {
      const song = state.songs.find(s => s.id === state.currentSongId);
      if (!song) return;
      if (activeInlineCommit) {
        activeInlineCommit(true);
        suppressBlurUntil = 0;
      }
      if (!state.directUndoStack.length) return;
      const current = state.directDraftContent !== null ? state.directDraftContent : (song.content || '');
      const prev = state.directUndoStack.pop();
      state.directRedoStack.push(current);
      state.directDraftContent = prev;
      state.directDirty = (state.directDraftContent !== (song.content || ''));
      state.activeDirectChord = null;
      hideInlineTapUI();
      renderReader();
    }

    function performDirectRedo() {
      const song = state.songs.find(s => s.id === state.currentSongId);
      if (!song) return;
      if (activeInlineCommit) {
        activeInlineCommit(true);
        suppressBlurUntil = 0;
      }
      if (!state.directRedoStack.length) return;
      const current = state.directDraftContent !== null ? state.directDraftContent : (song.content || '');
      const next = state.directRedoStack.pop();
      state.directUndoStack.push(current);
      state.directDraftContent = next;
      state.directDirty = (state.directDraftContent !== (song.content || ''));
      state.activeDirectChord = null;
      hideInlineTapUI();
      renderReader();
    }

    function setDirectEditMode(mode, cancelChanges, skipHistory) {
      const song = state.songs.find(s => s.id === state.currentSongId);
      if (!song) return;
      const wasEditing = !!state.directEditMode;
      state.directEditMode = mode || null;
      if (state.directEditMode) {
        const metaRow = $('direct-meta-row');
        const titleInp = $('direct-edit-title-inp');
        const artistInp = $('direct-edit-artist-inp');
        const keyInp = $('direct-edit-key-inp');
        const capoInp = $('direct-edit-capo-inp');
        if (metaRow) metaRow.classList.remove('view-hidden');
        if (titleInp) titleInp.value = song.title || '';
        if (artistInp) artistInp.value = song.artist || '';
        if (keyInp) keyInp.value = song.key || '';
        if (capoInp) capoInp.value = song.capo ? String(song.capo) : '';
        const freeWrap = $('direct-free-editor-wrap');
        const freeTa = $('direct-free-editor-textarea');
        const isFreeNew = !!song._isNewDraft;
        if ($('reader-view')) $('reader-view').classList.toggle('is-new-cifra-editor', isFreeNew);
        if (freeWrap) freeWrap.classList.toggle('view-hidden', !isFreeNew);
        if (freeTa && isFreeNew) {
          freeTa.value = state.directDraftContent !== null ? state.directDraftContent : (song.content || '');
        }
        if (typeof setReaderZenMode === 'function' && state.zenMode) setReaderZenMode(false);
        if (state.directDraftContent === null) {
          state.directDraftContent = song.content || '';
        }
        state.directUndoStack = [];
        state.directRedoStack = [];
        state.inlineEditingLineIdx = null;
        state.activeDirectChord = null;
        hidePencilPopups(true);
        if (!wasEditing && typeof pushNav === 'function') pushNav('direct-edit');
        showToast('Modo de edição ativado', 'info');
      } else {
        const metaRow = $('direct-meta-row');
        if (metaRow) metaRow.classList.add('view-hidden');
        const freeWrap = $('direct-free-editor-wrap');
        if (freeWrap) freeWrap.classList.add('view-hidden');
        if ($('reader-view')) $('reader-view').classList.remove('is-new-cifra-editor');
        state.inlineEditingLineIdx = null;
        state.activeDirectChord = null;
        if (cancelChanges) {
          state.directDraftContent = null;
          state.directDirty = false;
          state.directUndoStack = [];
          state.directRedoStack = [];
          if (song._isNewDraft) {
            state.songs = (state.songs || []).filter(s => s && s.id !== song.id);
            state.currentSongId = null;
            state.directEditReturnToHome = true;
          }
        }
        hidePencilPopups(true);
        if (wasEditing && skipHistory !== true && typeof popNav === 'function') popNav('direct-edit');
        if (state.directEditReturnToHome) {
          state.directEditReturnToHome = false;
          if ($('reader-view')) $('reader-view').classList.remove('is-direct-editing', 'is-kbd-open');
          syncEditButtonAppearance();
          if (typeof closeReader === 'function') closeReader(skipHistory === true);
          return;
        }
      }
      const readerViewEl = $('reader-view');
      if (readerViewEl) {
        readerViewEl.classList.toggle('is-direct-editing', !!state.directEditMode);
        if (!state.directEditMode) readerViewEl.classList.remove('is-kbd-open');
        if (!readerViewEl.dataset.cmDirectKbdBound) {
          readerViewEl.dataset.cmDirectKbdBound = '1';
          let maxKnownH = window.innerHeight || (window.visualViewport ? window.visualViewport.height : 0) || 640;
          const syncKbdState = () => {
            if (!state.directEditMode) {
              readerViewEl.classList.remove('is-kbd-open');
              return;
            }
            const curH = window.visualViewport ? window.visualViewport.height : window.innerHeight;
            if (curH > maxKnownH) maxKnownH = curH;
            if (window.visualViewport) {
              const kbdOpen = curH < maxKnownH - 110;
              readerViewEl.classList.toggle('is-kbd-open', kbdOpen);
            } else {
              const ae = document.activeElement;
              const isEditingField = !!(ae && readerViewEl.contains(ae) && (ae.isContentEditable || ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA'));
              readerViewEl.classList.toggle('is-kbd-open', isEditingField);
            }
          };
          readerViewEl.addEventListener('focusin', () => setTimeout(syncKbdState, 120));
          readerViewEl.addEventListener('focusout', () => setTimeout(syncKbdState, 100));
          if (window.visualViewport) {
            window.visualViewport.addEventListener('resize', syncKbdState);
          }
          window.addEventListener('resize', syncKbdState);
          const onMetaInput = () => {
            if (!state.directEditMode) return;
            state.directDirty = true;
            updateFloatingActionRowVisibility();
          };
          if ($('direct-edit-title-inp')) $('direct-edit-title-inp').addEventListener('input', onMetaInput);
          if ($('direct-edit-artist-inp')) $('direct-edit-artist-inp').addEventListener('input', onMetaInput);
          if ($('direct-edit-key-inp')) $('direct-edit-key-inp').addEventListener('input', onMetaInput);
          if ($('direct-edit-capo-inp')) $('direct-edit-capo-inp').addEventListener('input', onMetaInput);
        }
      }
      syncEditButtonAppearance();
      renderReader();
    }

    function getTargetChordLineIndex(rawLines, clickedLineIdx) {
      const cur = rawLines[clickedLineIdx] || '';
      if (isChordLine(cur) || cur.trim() === '') {
        return clickedLineIdx;
      }
      if (clickedLineIdx > 0 && isChordLine(rawLines[clickedLineIdx - 1])) {
        return clickedLineIdx - 1;
      }
      if (clickedLineIdx > 0 && rawLines[clickedLineIdx - 1].trim() === '') {
        rawLines[clickedLineIdx - 1] = '';
        return clickedLineIdx - 1;
      }
      rawLines.splice(clickedLineIdx, 0, '');
      return clickedLineIdx;
    }

    function findChordTokensInLine(line) {
      const cleanLine = normalizeLineChars(line || '');
      const mTag = cleanLine.match(/^(\s*\[[^\]]+\])(.*)$/);
      const prefixLen = mTag ? mTag[1].length : 0;
      const seg = mTag ? mTag[2] : cleanLine;
      const regex = /\S+/g;
      let m, occ = 0;
      const tokens = [];
      while ((m = regex.exec(seg)) !== null) {
        if (isChordToken(m[0])) {
          tokens.push({ occ, start: prefixLen + m.index, len: m[0].length, text: m[0] });
          occ++;
        }
      }
      return tokens;
    }

    function getHarmonicFieldChords(keyStr) {
      const { root, minor, idx } = parseKeyRoot(keyStr || 'C');
      const useFlats = FLAT_KEYS.has(keyStr) || root.includes('b');
      const n = (semi) => indexToNote(idx + semi, useFlats);
      if (minor) {
        return [
          n(0) + 'm',
          n(2) + '°',
          n(3),
          n(5) + 'm',
          n(7) + 'm',
          n(7) + '7',
          n(8),
          n(10)
        ];
      }
      return [
        n(0),
        n(2) + 'm',
        n(4) + 'm',
        n(5),
        n(7),
        n(7) + '7',
        n(9) + 'm',
        n(11) + '°'
      ];
    }

    let activeChordPickerTap = null;

    function openInlineChordPicker(tap) {
      const isOnline = !!(tap && tap.isOnline);
      const song = isOnline ? state.selectedOnlineSong : state.songs.find(s => s.id === state.currentSongId);
      const picker = $('inline-chord-picker');
      const pillsWrap = $('inline-chord-picker-pills');
      const manualRow = $('inline-chord-manual-row');
      const manualInp = $('inline-chord-manual-input');
      if (!song || !picker || !pillsWrap) return;

      activeChordPickerTap = tap;
      const liveKey = isOnline ? (song.key || detectKeyFromContent(song.content)) : (state.liveKey || song.key || detectKeyFromContent(song.content));
      const activeCapo = isOnline ? Number(song.capo || 0) : (state.liveCapo || 0);
      const shapeKey = transposeKeyName(liveKey, -activeCapo);
      const chords = getHarmonicFieldChords(shapeKey);

      pillsWrap.innerHTML =
        chords.map(c => `<button type="button" class="chord-picker-btn" data-pick-chord="${escapeHtml(c)}">${escapeHtml(c)}</button>`).join('') +
        `<button type="button" class="chord-picker-manual-btn" id="btn-chord-picker-manual" title="Digitar acorde manualmente">Manual</button>` +
        `<button type="button" class="chord-picker-close-btn" id="btn-chord-picker-close" aria-label="Fechar"><svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg></button>`;

      if (manualRow) manualRow.classList.add('view-hidden');
      if (manualInp) manualInp.value = '';

      pillsWrap.querySelectorAll('[data-pick-chord]').forEach(btn => {
        btn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          const chosen = btn.dataset.pickChord;
          const t = activeChordPickerTap;
          activeChordPickerTap = null;
          hideInlineChordPicker();
          if (t && chosen) {
            if (t.mode === 'replace') {
              if (t.isOnline) replaceOnlineDirectChord(chosen);
              else replaceActiveDirectChord(chosen);
            } else if (t.isOnline) {
              addOnlineInlineChordAtClick(t.rawLineIdx, t.clientX, t.sliceOffset, chosen);
            } else {
              addInlineChordAtClick(t.rawLineIdx, t.clientX, t.sliceOffset, chosen);
            }
          }
        });
      });

      const positionPicker = () => {
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        // Reset left/top before measuring so previous placement near edge never squeezes width
        picker.style.visibility = 'hidden';
        picker.style.left = '12px';
        picker.style.top = '0px';
        picker.classList.remove('view-hidden');

        const pw = picker.offsetWidth || 280;
        const ph = picker.offsetHeight || 80;
        let anchorX = typeof tap.clientX === 'number' ? tap.clientX : vw / 2;
        let avoidTop = typeof tap.clientY === 'number' ? tap.clientY : vh / 2;
        let avoidBottom = avoidTop + 26;
        let safeTop = 54;

        if (isOnline) {
          const tb = document.querySelector('#online-preview-modal .online-preview-toolbar');
          if (tb) {
            const tbr = tb.getBoundingClientRect();
            if (tbr.bottom > 0) safeTop = Math.max(safeTop, Math.ceil(tbr.bottom) + 6);
          }
        }

        if (tap.mode === 'replace') {
          const selEl = isOnline
            ? ($('online-prev-content') && $('online-prev-content').querySelector('.chord-clickable.direct-chord-selected'))
            : ($('cifra-content') && $('cifra-content').querySelector('.chord-clickable.direct-chord-selected'));
          const mover = $('direct-chord-mover');
          const moverVisible = !!(mover && !mover.classList.contains('view-hidden'));
          const selRect = selEl ? selEl.getBoundingClientRect() : null;
          const moverRect = moverVisible ? mover.getBoundingClientRect() : null;
          if (selRect) {
            anchorX = selRect.left + selRect.width / 2;
            avoidTop = selRect.top;
            avoidBottom = selRect.bottom;
          }
          if (moverRect && moverRect.height > 0) {
            avoidTop = Math.min(avoidTop, moverRect.top);
            avoidBottom = Math.max(avoidBottom, moverRect.bottom);
          }
        }

        const gap = 10;
        const left = Math.max(12, Math.min(vw - pw - 12, anchorX - pw / 2));
        let top = avoidTop - ph - gap;
        if (top < safeTop) {
          top = avoidBottom + gap;
        }
        top = Math.max(12, Math.min(vh - ph - 12, top));

        picker.style.left = Math.round(left) + 'px';
        picker.style.top = Math.round(top) + 'px';
        picker.style.visibility = '';
      };

      const manualBtn = $('btn-chord-picker-manual');
      if (manualBtn) {
        manualBtn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          if (!manualRow || !manualInp) return;
          const willShow = manualRow.classList.contains('view-hidden');
          manualRow.classList.toggle('view-hidden', !willShow);
          manualBtn.classList.toggle('active', willShow);
          positionPicker();
          if (willShow) {
            manualInp.value = '';
            manualInp.focus();
          }
        });
      }

      const closeBtn = $('btn-chord-picker-close');
      if (closeBtn) {
        closeBtn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          activeChordPickerTap = null;
          hideInlineChordPicker();
        });
      }

      positionPicker();
    }

    function addInlineChordAtClick(rawLineIdx, clientX, sliceOffset, chosenChord) {
      const song = state.songs.find(s => s.id === state.currentSongId);
      if (!song) return;
      const rawChord = (typeof chosenChord === 'string' ? chosenChord : '').trim();
      if (!rawChord) return;

      const baseKey = song.key || detectKeyFromContent(song.content);
      const baseIdx = parseKeyRoot(baseKey).idx;
      const targetIdx = parseKeyRoot(state.liveKey).idx;
      const keyShift = ((targetIdx - baseIdx) % 12 + 12) % 12;
      const totalShift = keyShift - (state.liveCapo || 0);
      const cleanChord = totalShift !== 0
        ? transposeChordToken(rawChord, -totalShift, FLAT_KEYS.has(baseKey))
        : rawChord;

      const baseLines = (state.directDraftContent !== null ? state.directDraftContent : song.content || '')
        .replace(/\r\n/g, '\n').split('\n');
      while (baseLines.length <= rawLineIdx) baseLines.push('');

      const targetLineIdx = getTargetChordLineIndex(baseLines, rawLineIdx);
      const cifraEl = $('cifra-content');
      const rect = cifraEl ? cifraEl.getBoundingClientRect() : { left: 18 };
      const charW = Math.max(6.5, getActiveReaderFontSize() * 0.6);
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
        const padLeft = (before.length > 0 && !before.endsWith(' ')) ? ' ' : '';
        col = before.length + padLeft.length;
        const leadingSpaces = (after.match(/^ +/) || [''])[0].length;
        let consume = 0;
        if (leadingSpaces >= cleanChord.length + 1) consume = cleanChord.length;
        else if (leadingSpaces > 0) consume = Math.max(0, leadingSpaces - 1);
        const rest = after.slice(consume);
        const padRight = (rest.length > 0 && !rest.startsWith(' ')) ? ' ' : '';
        line = before + padLeft + cleanChord + padRight + rest;
      }

      pushDirectUndoSnapshot(state.directDraftContent !== null ? state.directDraftContent : (song.content || ''));
      baseLines[targetLineIdx] = line;
      state.directDraftContent = baseLines.join('\n');
      state.directDirty = true;

      const tokens = findChordTokensInLine(line);
      const addedTok = tokens.find(t => t.start === col) || tokens[tokens.length - 1];
      state.activeDirectChord = addedTok ? { lineIdx: targetLineIdx, occ: addedTok.occ } : null;

      const saveRow = $('save-live-key-row');
      if (saveRow) saveRow.classList.remove('view-hidden');
      renderReader();
    }

    function shiftActiveDirectChord(delta) {
      if (!state.activeDirectChord) return;
      const song = state.songs.find(s => s.id === state.currentSongId);
      if (!song) return;
      if (state.directDraftContent === null) state.directDraftContent = song.content || '';

      const lines = state.directDraftContent.replace(/\r\n/g, '\n').split('\n');
      const { lineIdx, occ } = state.activeDirectChord;
      if (lineIdx < 0 || lineIdx >= lines.length) return;

      let line = normalizeLineChars(lines[lineIdx] || '');
      const tokens = findChordTokensInLine(line);
      const target = tokens.find(t => t.occ === occ);
      if (!target) return;

      const { start, len, text: tok } = target;
      if (delta < 0) {
        if (start <= 0) return;
        // Never merge into a previous chord; require at least 1 space gap if another non-space precedes
        if (line[start - 1] !== ' ') return;
        if (start >= 2 && line[start - 2] !== ' ') return;
        line = line.slice(0, start - 1) + tok + ' ' + line.slice(start + len);
      } else {
        const after = line.slice(start + len);
        if (after.startsWith('  ')) {
          line = line.slice(0, start) + ' ' + tok + after.slice(1);
        } else if (after === '' || after === ' ') {
          line = line.slice(0, start) + ' ' + tok;
        } else if (after.startsWith(' ')) {
          // Keep at least 1 space before next chord by inserting a space
          line = line.slice(0, start) + ' ' + tok + after;
        } else {
          line = line.slice(0, start) + ' ' + tok + ' ' + after;
        }
      }

      pushDirectUndoSnapshot(state.directDraftContent);
      lines[lineIdx] = line;
      state.directDraftContent = lines.join('\n');
      state.directDirty = true;
      const saveRow = $('save-live-key-row');
      if (saveRow) saveRow.classList.remove('view-hidden');
      renderReader();
    }

    function deleteActiveDirectChord() {
      if (!state.activeDirectChord) return;
      const song = state.songs.find(s => s.id === state.currentSongId);
      if (!song) return;
      if (state.directDraftContent === null) state.directDraftContent = song.content || '';

      const lines = state.directDraftContent.replace(/\r\n/g, '\n').split('\n');
      const { lineIdx, occ } = state.activeDirectChord;
      if (lineIdx < 0 || lineIdx >= lines.length) return;

      let line = normalizeLineChars(lines[lineIdx] || '');
      const tokens = findChordTokensInLine(line);
      const target = tokens.find(t => t.occ === occ);
      if (!target) return;

      const { start, len } = target;
      pushDirectUndoSnapshot(state.directDraftContent);
      const updated = (line.slice(0, start) + ' '.repeat(len) + line.slice(start + len)).replace(/\s+$/, '');
      lines[lineIdx] = updated;

      state.directDraftContent = lines.join('\n');
      state.directDirty = true;
      state.activeDirectChord = null;
      const mover = $('direct-chord-mover');
      if (mover) mover.classList.add('view-hidden');
      const saveRow = $('save-live-key-row');
      if (saveRow) saveRow.classList.remove('view-hidden');
      renderReader();
    }

    function replaceLineChordToken(line, target, newChord) {
      const before = line.slice(0, target.start);
      const after = line.slice(target.start + target.len);
      const diff = newChord.length - target.len;
      if (diff < 0) {
        return (before + newChord + (after.trim() ? ' '.repeat(-diff) : '') + after).replace(/\s+$/, '');
      }
      if (diff > 0 && after.startsWith(' ')) {
        const leadingSpaces = (after.match(/^ +/) || [''])[0].length;
        const consume = Math.min(diff, Math.max(0, leadingSpaces - 1));
        return before + newChord + after.slice(consume);
      }
      return before + newChord + after;
    }

    function replaceActiveDirectChord(newChord) {
      const cleanChord = String(newChord || '').trim();
      if (!cleanChord || !state.activeDirectChord) return;
      const song = state.songs.find(s => s.id === state.currentSongId);
      if (!song) return;
      if (state.directDraftContent === null) state.directDraftContent = song.content || '';

      const lines = state.directDraftContent.replace(/\r\n/g, '\n').split('\n');
      const { lineIdx, occ } = state.activeDirectChord;
      if (lineIdx < 0 || lineIdx >= lines.length) return;

      const line = normalizeLineChars(lines[lineIdx] || '');
      const tokens = findChordTokensInLine(line);
      const target = tokens.find(t => t.occ === occ);
      if (!target) return;

      pushDirectUndoSnapshot(state.directDraftContent);
      lines[lineIdx] = replaceLineChordToken(line, target, cleanChord);
      state.directDraftContent = lines.join('\n');
      state.directDirty = true;
      const saveRow = $('save-live-key-row');
      if (saveRow) saveRow.classList.remove('view-hidden');
      renderReader();
    }

    function renderPlacedChordsOnReader() {
      const mover = $('direct-chord-mover');
      if (!mover) return;
      if (!state.directEditMode || !state.activeDirectChord) {
        mover.classList.add('view-hidden');
        return;
      }
      const selEl = $('cifra-content') && $('cifra-content').querySelector('.chord-clickable.direct-chord-selected');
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

    let activeInlineCommit = null;
    let suppressBlurUntil = 0;

    function positionAddChordPillAtCaret(editableEl, rawLineIdx, fallbackX) {
      if (!editableEl) return;
      const isOnline = !!onlineDirectEditing;
      const fontSizeActive = isOnline ? (typeof getOnlineDirectFontSize === 'function' ? getOnlineDirectFontSize() : getActiveReaderFontSize()) : getActiveReaderFontSize();
      const charW = Math.max(6.5, fontSizeActive * 0.6);
      let caretX = typeof fallbackX === 'number' ? fallbackX : null;
      let caretTop = null;
      try {
        const sel = window.getSelection();
        if (sel && sel.rangeCount > 0 && editableEl.contains(sel.anchorNode)) {
          const r = sel.getRangeAt(0).cloneRange();
          r.collapse(true);
          const rects = r.getClientRects();
          if (rects && rects.length > 0 && rects[0].height > 0) {
            caretX = rects[0].left;
            caretTop = rects[0].top;
          } else {
            const rect = editableEl.getBoundingClientRect();
            caretX = rect.left + (sel.anchorOffset || 0) * charW;
            caretTop = rect.top;
          }
        }
      } catch (e) {}

      const fallbackRect = editableEl.getBoundingClientRect();
      if (caretX === null || Number.isNaN(caretX)) caretX = fallbackRect.left + 20;
      if (caretTop === null || Number.isNaN(caretTop)) caretTop = fallbackRect.top;

      const clampedX = Math.max(36, Math.min(window.innerWidth - 36, caretX));
      const pills = $('inline-tap-pills');
      const addBtn = $('btn-inline-add-chord');
      const editBtn = $('btn-inline-edit-line');
      const marker = $('inline-tap-marker');
      if (marker) marker.classList.add('view-hidden');
      if (addBtn) addBtn.classList.remove('view-hidden');
      if (editBtn) editBtn.classList.add('view-hidden');
      if (pills) {
        pills.style.left = clampedX + 'px';
        pills.style.top = Math.max(52, caretTop - 6) + 'px';
        pills.classList.remove('view-hidden');
      }
      return caretX;
    }

    function openInlineLineEditor(rawLineIdx, blockEl, clientX, isChordArea, onCaretMove) {
      const song = state.songs.find(s => s.id === state.currentSongId);
      if (!song || !blockEl) return;
      state.activeDirectChord = null;
      const mover = $('direct-chord-mover');
      if (mover) mover.classList.add('view-hidden');

      const initialDraftSnapshot = (state.directDraftContent !== null ? state.directDraftContent : song.content || '').replace(/\r\n/g, '\n');
      const lines = initialDraftSnapshot.split('\n');
      const idx = Math.max(0, Math.min(lines.length - 1, rawLineIdx));
      state.inlineEditingLineIdx = idx;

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
      const charW = Math.max(6.5, getActiveReaderFontSize() * 0.6);
      const tappedCol = (typeof clientX === 'number')
        ? Math.max(0, Math.round((clientX - rect.left) / charW))
        : initialSegment.length;

      const fullWidthCols = Math.max(tappedCol, Math.ceil((Math.max(rect.width, window.innerWidth - 36)) / charW));
      let displaySegment = initialSegment;
      if (isChordArea && fullWidthCols > displaySegment.length) {
        displaySegment = displaySegment.padEnd(Math.min(fullWidthCols, 180), ' ');
      }
      editable.textContent = displaySegment;
      editable.focus({ preventScroll: true });

      const scrollEditableIntoSafeView = (smooth) => {
        if (!editable.isConnected) return;
        const scrollArea = $('reader-scroll-area');
        if (!scrollArea) return;
        const vvH = (window.visualViewport && window.visualViewport.height) || window.innerHeight || 640;
        const headerEl = document.querySelector('#reader-view .reader-header, #reader-floating-top');
        const topSafe = headerEl ? Math.max(56, Math.round(headerEl.getBoundingClientRect().bottom) + 12) : 64;
        const controlsReserve = 104;
        const usableH = Math.max(120, vvH - topSafe - controlsReserve);
        const targetScreenY = topSafe + Math.round(usableH * 0.42);
        const elRect = editable.getBoundingClientRect();
        const delta = elRect.top - targetScreenY;
        if (Math.abs(delta) < 10) return;
        const nextTop = Math.max(0, Math.round(scrollArea.scrollTop + delta));
        try {
          scrollArea.scrollTo({ top: nextTop, behavior: smooth ? 'smooth' : 'auto' });
        } catch (_) {
          scrollArea.scrollTop = nextTop;
        }
      };
      requestAnimationFrame(() => scrollEditableIntoSafeView(true));
      setTimeout(() => scrollEditableIntoSafeView(true), 240);

      // Position cursor directly at the tapped spot (even in the right corner)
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
        if (typeof onCaretMove === 'function' && typeof cx === 'number') {
          onCaretMove(cx);
        }
      };

      if (isChordArea) {
        requestAnimationFrame(() => syncCaretPill(clientX));
      }

      let committed = false;
      const commitLine = (skipRender) => {
        if (committed) return;
        committed = true;
        activeInlineCommit = null;
        let newSeg = (editable.textContent || '').replace(/\u00a0/g, ' ');
        if (isChordArea) newSeg = newSeg.replace(/\s+$/, '');
        const updatedLine = buildUpdatedLine(newSeg);
        lines[idx] = updatedLine;
        const finalDraft = lines.join('\n');
        if (finalDraft !== initialDraftSnapshot) {
          pushDirectUndoSnapshot(initialDraftSnapshot);
          state.directDraftContent = finalDraft;
          state.directDirty = (finalDraft !== (song.content || ''));
          updateFloatingActionRowVisibility();
        }
        state.inlineEditingLineIdx = null;
        if (!skipRender) {
          renderReader();
        }
      };
      activeInlineCommit = commitLine;

      editable.addEventListener('input', () => {
        const newSeg = (editable.textContent || '').replace(/\u00a0/g, ' ');
        lines[idx] = buildUpdatedLine(newSeg);
        state.directDraftContent = lines.join('\n');
        state.directDirty = true;
        updateFloatingActionRowVisibility();
        syncCaretPill();
      });

      // Follow cursor when user taps/clicks elsewhere on the same line (including far right corner)
      const placeCaretAtClientX = (cx) => {
        if (!isChordArea || typeof cx !== 'number') return;
        const r = editable.getBoundingClientRect();
        const col = Math.max(0, Math.round((cx - r.left) / charW));
        let txt = (editable.textContent || '').replace(/ /g, ' ');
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
        state.activeDirectChord = { lineIdx: idx, occ: hit.occ };
        renderReader();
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
      editable.addEventListener('keyup', () => {
        syncCaretPill();
      });
      editable.addEventListener('touchend', (ev) => {
        const touchX = ev.changedTouches && ev.changedTouches[0] ? ev.changedTouches[0].clientX : undefined;
        setTimeout(() => {
          if (!editable.isConnected) return;
          placeCaretAtClientX(touchX);
          syncCaretPill(touchX);
        }, 15);
      }, { passive: true });

      editable.addEventListener('blur', () => {
        if (!editable.isConnected) {
          activeInlineCommit = null;
          return;
        }
        if (performance.now() < suppressBlurUntil) {
          return;
        }
        commitLine(false);
      });

      editable.addEventListener('keydown', (ev) => {
        if (ev.key === 'Backspace' && idx > 0) {
          const sel = window.getSelection();
          let atStart = false;
          if (sel && sel.isCollapsed && sel.rangeCount > 0) {
            try {
              const r = sel.getRangeAt(0);
              const pre = document.createRange();
              pre.selectNodeContents(editable);
              pre.setEnd(r.startContainer, r.startOffset);
              atStart = pre.toString().length === 0;
            } catch (_) {}
          }
          if (atStart) {
            ev.preventDefault();
            let curSeg = (editable.textContent || '').replace(/\u00a0/g, ' ');
            if (isChordArea) curSeg = curSeg.replace(/\s+$/, '');
            const curFull = buildUpdatedLine(curSeg);
            const prevIdx = idx - 1;
            const prevLine = normalizeLineChars(lines[prevIdx] || '').replace(/\s+$/, '');
            lines[prevIdx] = prevLine + (curFull.trim() ? curFull : '');
            lines.splice(idx, 1);
            const nextDraft = lines.join('\n');
            pushDirectUndoSnapshot(initialDraftSnapshot);
            state.directDraftContent = nextDraft;
            state.directDirty = (nextDraft !== (song.content || ''));
            updateFloatingActionRowVisibility();
            committed = true;
            activeInlineCommit = null;
            state.inlineEditingLineIdx = null;
            renderReader();
            const cifraEl = $('cifra-content');
            const prevBlock = cifraEl && cifraEl.querySelector(`.cifra-row-block[data-raw-line="${prevIdx}"]:not([data-line-kind="chord-slot"])`);
            if (prevBlock) {
              const prevKind = prevBlock.dataset.lineKind || 'lyric';
              const prevIsChord = (prevKind === 'chord' || prevKind === 'empty');
              openInlineLineEditor(prevIdx, prevBlock, undefined, prevIsChord, onCaretMove);
            }
            return;
          }
        }
        if (ev.key === 'Enter') {
          ev.preventDefault();
          editable.blur();
        } else if (ev.key === 'Escape') {
          ev.preventDefault();
          committed = true;
          activeInlineCommit = null;
          state.inlineEditingLineIdx = null;
          renderReader();
        }
      });
    }

