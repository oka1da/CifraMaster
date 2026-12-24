'use strict';

      // ---------- AFINADOR PROFISSIONAL (FFT-NSDF McLEOD + GOERTZEL SUB-CENT) ----------
      const TUNER_MIDI_HZ = (midi) => 440 * Math.pow(2, (midi - 69) / 12);

      const TUNER_PRESETS = [
        {
          id: 'guitar_std',
          instrument: 'Violão / Guitarra',
          name: 'Padrão',
          minHz: 65,
          strings: [
            { label: 'E', note: 'E2', freq: TUNER_MIDI_HZ(40), side: 'left', order: 2, svgIdx: 0 },
            { label: 'A', note: 'A2', freq: TUNER_MIDI_HZ(45), side: 'left', order: 1, svgIdx: 1 },
            { label: 'D', note: 'D3', freq: TUNER_MIDI_HZ(50), side: 'left', order: 0, svgIdx: 2 },
            { label: 'G', note: 'G3', freq: TUNER_MIDI_HZ(55), side: 'right', order: 0, svgIdx: 3 },
            { label: 'B', note: 'B3', freq: TUNER_MIDI_HZ(59), side: 'right', order: 1, svgIdx: 4 },
            { label: 'E', note: 'E4', freq: TUNER_MIDI_HZ(64), side: 'right', order: 2, svgIdx: 5 }
          ]
        },
        {
          id: 'guitar_eb',
          instrument: 'Violão / Guitarra',
          name: 'Meio tom abaixo',
          minHz: 62,
          strings: [
            { label: 'Eb', note: 'Eb2', freq: TUNER_MIDI_HZ(39), side: 'left', order: 2, svgIdx: 0 },
            { label: 'Ab', note: 'Ab2', freq: TUNER_MIDI_HZ(44), side: 'left', order: 1, svgIdx: 1 },
            { label: 'Db', note: 'Db3', freq: TUNER_MIDI_HZ(49), side: 'left', order: 0, svgIdx: 2 },
            { label: 'Gb', note: 'Gb3', freq: TUNER_MIDI_HZ(54), side: 'right', order: 0, svgIdx: 3 },
            { label: 'Bb', note: 'Bb3', freq: TUNER_MIDI_HZ(58), side: 'right', order: 1, svgIdx: 4 },
            { label: 'Eb', note: 'Eb4', freq: TUNER_MIDI_HZ(63), side: 'right', order: 2, svgIdx: 5 }
          ]
        },
        {
          id: 'guitar_drop_d',
          instrument: 'Violão / Guitarra',
          name: 'Drop D',
          minHz: 58,
          strings: [
            { label: 'D', note: 'D2', freq: TUNER_MIDI_HZ(38), side: 'left', order: 2, svgIdx: 0 },
            { label: 'A', note: 'A2', freq: TUNER_MIDI_HZ(45), side: 'left', order: 1, svgIdx: 1 },
            { label: 'D', note: 'D3', freq: TUNER_MIDI_HZ(50), side: 'left', order: 0, svgIdx: 2 },
            { label: 'G', note: 'G3', freq: TUNER_MIDI_HZ(55), side: 'right', order: 0, svgIdx: 3 },
            { label: 'B', note: 'B3', freq: TUNER_MIDI_HZ(59), side: 'right', order: 1, svgIdx: 4 },
            { label: 'E', note: 'E4', freq: TUNER_MIDI_HZ(64), side: 'right', order: 2, svgIdx: 5 }
          ]
        },
        {
          id: 'guitar_d',
          instrument: 'Violão / Guitarra',
          name: '1 tom abaixo',
          minHz: 58,
          strings: [
            { label: 'D', note: 'D2', freq: TUNER_MIDI_HZ(38), side: 'left', order: 2, svgIdx: 0 },
            { label: 'G', note: 'G2', freq: TUNER_MIDI_HZ(43), side: 'left', order: 1, svgIdx: 1 },
            { label: 'C', note: 'C3', freq: TUNER_MIDI_HZ(48), side: 'left', order: 0, svgIdx: 2 },
            { label: 'F', note: 'F3', freq: TUNER_MIDI_HZ(53), side: 'right', order: 0, svgIdx: 3 },
            { label: 'A', note: 'A3', freq: TUNER_MIDI_HZ(57), side: 'right', order: 1, svgIdx: 4 },
            { label: 'D', note: 'D4', freq: TUNER_MIDI_HZ(62), side: 'right', order: 2, svgIdx: 5 }
          ]
        },
        {
          id: 'guitar_dadgad',
          instrument: 'Violão / Guitarra',
          name: 'DADGAD',
          minHz: 58,
          strings: [
            { label: 'D', note: 'D2', freq: TUNER_MIDI_HZ(38), side: 'left', order: 2, svgIdx: 0 },
            { label: 'A', note: 'A2', freq: TUNER_MIDI_HZ(45), side: 'left', order: 1, svgIdx: 1 },
            { label: 'D', note: 'D3', freq: TUNER_MIDI_HZ(50), side: 'left', order: 0, svgIdx: 2 },
            { label: 'G', note: 'G3', freq: TUNER_MIDI_HZ(55), side: 'right', order: 0, svgIdx: 3 },
            { label: 'A', note: 'A3', freq: TUNER_MIDI_HZ(57), side: 'right', order: 1, svgIdx: 4 },
            { label: 'D', note: 'D4', freq: TUNER_MIDI_HZ(62), side: 'right', order: 2, svgIdx: 5 }
          ]
        },
        {
          id: 'ukulele_std',
          instrument: 'Ukulele 4 cordas',
          name: 'Padrão',
          minHz: 205,
          strings: [
            { label: 'G', note: 'G4', freq: TUNER_MIDI_HZ(67), side: 'left', order: 1, svgIdx: 1 },
            { label: 'C', note: 'C4', freq: TUNER_MIDI_HZ(60), side: 'left', order: 0, svgIdx: 2 },
            { label: 'E', note: 'E4', freq: TUNER_MIDI_HZ(64), side: 'right', order: 0, svgIdx: 3 },
            { label: 'A', note: 'A4', freq: TUNER_MIDI_HZ(69), side: 'right', order: 1, svgIdx: 4 }
          ]
        },
        {
          id: 'bass_std',
          instrument: 'Baixo 4 cordas',
          name: 'Padrão',
          minHz: 34,
          strings: [
            { label: 'E', note: 'E1', freq: TUNER_MIDI_HZ(28), side: 'left', order: 1, svgIdx: 1 },
            { label: 'A', note: 'A1', freq: TUNER_MIDI_HZ(33), side: 'left', order: 0, svgIdx: 2 },
            { label: 'D', note: 'D2', freq: TUNER_MIDI_HZ(38), side: 'right', order: 0, svgIdx: 3 },
            { label: 'G', note: 'G2', freq: TUNER_MIDI_HZ(43), side: 'right', order: 1, svgIdx: 4 }
          ]
        }
      ];

      const TUNER_GRID_CELL = 22;
      const TUNER_SCROLL_SPEED = 20; // px/seg — rolagem suave e lenta estilo GuitarTuna
      const TUNER_IN_TUNE_ENTER = 2.5; // Precisão real: entra no verde em ±2.5 cents
      const TUNER_IN_TUNE_EXIT = 3.8;  // Histerese de saída do verde em ±3.8 cents
      const TUNER_SNAP_CENTS = 2.2;    // Trava magnética restrita a ±2.2 cents
      const TUNER_CONFIRM_MS = 450;    // Permanência no verde para confirmar corda (450ms)
      const TUNER_ATTACK_GUARD_MS = 140; // Ignora pico inicial da palhetada (140ms)
      const TUNER_TREBLE_ATTACK_MS = 70;  // Cordas finas: sustain curto
      const TUNER_TREBLE_CONFIRM_MS = 110; // Confirmação somente com sinal real estável
      const TUNER_TREBLE_MIN_RMS = 0.0012;
      const TUNER_MAX_CENTS_PER_SEC = 260; // Slew rate limiter físico do ponteiro

      const tunerState = {
        open: false,
        openedAt: 0,
        micSessionId: 0,
        presetId: 'guitar_std',
        autoMode: true,
        selectedIdx: -1,
        tunedSet: new Set(),
        audioCtx: null,
        toneCtx: null,
        analyser: null,
        stream: null,
        buf: null,
        yinDiff: null,
        yinCmnd: null,
        rafId: null,
        lastTickTs: 0,
        lastTrailSampleTs: 0,
        lastReadoutTs: 0,
        gridOffsetY: 0,
        smoothCents: 0,
        displayCents: 0,
        pinVelocity: 0,
        displayFreq: 0,
        outlierFreq: 0,
        outlierCount: 0,
        isLockedTuned: false,
        lockedTuned: false,
        lastRms: 0,
        pluckPeakRms: 0,
        pluckAttackUntil: 0,
        refToneMuteUntil: 0,
        refToneNoConfirmUntil: 0,
        hasSignal: false,
        lastSignalTs: 0,
        inTuneSince: 0,
        chimePlayedForIdx: -1,
        candStrIdx: -1,
        candStrSince: 0,
        freqWindow: [],
        trail: []
      };

      function getTunerPreset() {
        return TUNER_PRESETS.find(p => p.id === tunerState.presetId) || TUNER_PRESETS[0];
      }

      function playTunerReferenceTone(freq) {
        try {
          const Ctx = window.AudioContext || window.webkitAudioContext;
          if (!Ctx) return;
          if (!tunerState.toneCtx || tunerState.toneCtx.state === 'closed') {
            tunerState.toneCtx = new Ctx();
          }
          const ctx = tunerState.toneCtx;
          if (ctx.state === 'suspended') ctx.resume().catch(() => {});
          const nowPerf = performance.now();
          tunerState.refToneMuteUntil = nowPerf + 380;
          tunerState.refToneNoConfirmUntil = nowPerf + 1450;

          const now = ctx.currentTime;
          const osc1 = ctx.createOscillator();
          const osc2 = ctx.createOscillator();
          const filter = ctx.createBiquadFilter();
          const gain = ctx.createGain();

          osc1.type = 'triangle';
          osc1.frequency.setValueAtTime(freq, now);
          osc2.type = 'sine';
          osc2.frequency.setValueAtTime(freq * 2, now);

          filter.type = 'lowpass';
          filter.frequency.setValueAtTime(Math.min(2800, freq * 6), now);
          filter.frequency.exponentialRampToValueAtTime(Math.max(320, freq * 2), now + 1.1);

          gain.gain.setValueAtTime(0.0001, now);
          gain.gain.linearRampToValueAtTime(0.24, now + 0.015);
          gain.gain.exponentialRampToValueAtTime(0.0008, now + 1.45);

          const gain2 = ctx.createGain();
          gain2.gain.setValueAtTime(0.08, now);

          osc1.connect(filter);
          osc2.connect(gain2);
          gain2.connect(filter);
          filter.connect(gain);
          gain.connect(ctx.destination);

          osc1.start(now);
          osc2.start(now);
          osc1.stop(now + 1.5);
          osc2.stop(now + 1.5);
        } catch (e) {}
      }

      function playTunerConfirmChime() {
        try {
          const Ctx = window.AudioContext || window.webkitAudioContext;
          if (!Ctx) return;
          if (!tunerState.toneCtx || tunerState.toneCtx.state === 'closed') {
            tunerState.toneCtx = new Ctx();
          }
          const ctx = tunerState.toneCtx;
          if (ctx.state === 'suspended') ctx.resume().catch(() => {});
          const now = ctx.currentTime;
          [880, 1318.5].forEach((f, i) => {
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(f, now + i * 0.07);
            g.gain.setValueAtTime(0.0001, now + i * 0.07);
            g.gain.linearRampToValueAtTime(0.12, now + i * 0.07 + 0.01);
            g.gain.exponentialRampToValueAtTime(0.0005, now + i * 0.07 + 0.28);
            osc.connect(g);
            g.connect(ctx.destination);
            osc.start(now + i * 0.07);
            osc.stop(now + i * 0.07 + 0.3);
          });
        } catch (e) {}
      }

      function centsToTunerPct(cents) {
        // Escala não-linear precisa: centralizada dentro da trava magnética (±2.2c) e desvio real visível fora dela
        const c = Number(cents) || 0;
        const absC = Math.abs(c);
        if (absC <= TUNER_SNAP_CENTS) return 50;
        const eff = (c > 0 ? 1 : -1) * (absC - TUNER_SNAP_CENTS);
        const norm = Math.tanh(eff / 38);
        return Math.max(5, Math.min(95, 50 + norm * 44));
      }

      function detectPitchYIN(buf, sampleRate, hintFreq, a4Ratio = 1) {
        const len = buf.length;
        // Remove DC offset para RMS e diferença limpos
        let mean = 0;
        for (let i = 0; i < len; i++) mean += buf[i];
        mean /= len;

        let rmsSum = 0;
        for (let i = 0; i < len; i++) {
          const v = buf[i] - mean;
          rmsSum += v * v;
        }
        const rms = Math.sqrt(rmsSum / len);
        // Permite avaliar a cauda das agudas; o filtro final exige periodicidade maior em sinais fracos.
        const minEntryRms = Math.min(TUNER_TREBLE_MIN_RMS, getTunerRmsThreshold() * 0.25);
        if (rms < minEntryRms) return null;

        const half = len >> 1;
        const isBass = tunerState.presetId === 'bass_std';
        const minFreqHz = isBass ? 35 : 60;
        const minLag = Math.max(16, Math.floor(sampleRate / 1150));
        const maxLag = Math.min(half - 2, Math.floor(sampleRate / minFreqHz));
        if (maxLag <= minLag) return null;

        if (!tunerState.yinDiff || tunerState.yinDiff.length < maxLag + 1) {
          tunerState.yinDiff = new Float32Array(maxLag + 1);
          tunerState.yinCmnd = new Float32Array(maxLag + 1);
        }
        const diff = tunerState.yinDiff;
        const cmnd = tunerState.yinCmnd;

        let runningSum = 0;
        cmnd[0] = 1;
        for (let tau = 1; tau <= maxLag; tau++) {
          let sum = 0;
          for (let i = 0; i < half; i++) {
            const d = (buf[i] - mean) - (buf[i + tau] - mean);
            sum += d * d;
          }
          diff[tau] = sum;
          runningSum += sum;
          cmnd[tau] = runningSum > 0 ? (sum * tau) / runningSum : 1;
        }

        const refineTau = (t) => {
          const x0 = t > 1 ? cmnd[t - 1] : cmnd[t];
          const x1 = cmnd[t];
          const x2 = t + 1 < maxLag ? cmnd[t + 1] : cmnd[t];
          const denom = 2 * (2 * x1 - x2 - x0);
          const shift = denom !== 0 ? (x2 - x0) / denom : 0;
          return t + (Math.abs(shift) < 1 ? shift : 0);
        };

        let bestTau = -1;
        // Limiar seletivo (0.10): rejeita ataque percussivo da palheta e lê a nota limpa
        const strictThresh = 0.10;
        for (let tau = minLag; tau < maxLag; tau++) {
          if (cmnd[tau] < strictThresh) {
            while (tau + 1 < maxLag && cmnd[tau + 1] < cmnd[tau]) tau++;
            bestTau = tau;
            break;
          }
        }
        if (bestTau === -1) {
          let minVal = 0.17;
          for (let tau = minLag; tau < maxLag; tau++) {
            if (cmnd[tau] < minVal) {
              minVal = cmnd[tau];
              bestTau = tau;
            }
          }
        }
        if (bestTau === -1) return null;

        // O mínimo interpolado evita que o arredondamento de tau simule uma fundamental.
        const refinedScore = (t) => {
          const shift = refineTau(t) - t;
          const left = cmnd[t - 1];
          const right = cmnd[t + 1];
          return cmnd[t] + 0.5 * (right - left) * shift
            + 0.5 * (left - 2 * cmnd[t] + right) * shift * shift;
        };

        // Protege contra detecção da 2ª harmônica sem forçar tons puros uma oitava abaixo.
        const doubleTau = bestTau * 2;
        if (doubleTau > minLag && doubleTau < maxLag - 2) {
          let subBest = doubleTau;
          const searchR = Math.max(2, Math.round(doubleTau * 0.03));
          for (let t = Math.max(minLag, doubleTau - searchR); t <= Math.min(maxLag - 1, doubleTau + searchR); t++) {
            if (cmnd[t] < cmnd[subBest]) subBest = t;
          }
          const subFreq = sampleRate / refineTau(subBest);
          const curFreq = sampleRate / refineTau(bestTau);
          const subTol = subFreq < 165 ? 0.24 : 0.21;
          if (cmnd[subBest] < subTol) {
            if (hintFreq > 0) {
              const curDist = Math.abs(Math.log2(curFreq / hintFreq));
              const subDist = Math.abs(Math.log2(subFreq / hintFreq));
              if (subDist < curDist * 0.65) bestTau = subBest;
            } else {
              // Em notas agudas, a segunda harmônica pode estar muito acima de todas
              // as cordas do preset e esconder a fundamental (especialmente B3/E4).
              const strings = getTunerPreset().strings;
              const nearestCents = freq => Math.min(...strings.map(s =>
                Math.abs(1200 * Math.log2(freq / (s.freq * a4Ratio)))));
              const isTrebleHarmonic = subFreq > 200
                && nearestCents(subFreq) <= 170
                && nearestCents(curFreq) >= 250
                && refinedScore(bestTau) - refinedScore(subBest) > 0.0004;
              if (isTrebleHarmonic || cmnd[subBest] < cmnd[bestTau] - 0.008) {
                bestTau = subBest;
              }
            }
          }
        }

        const refined = refineTau(bestTau);
        if (refined <= 0) return null;
        const freq = sampleRate / refined;
        if (freq < minFreqHz || freq > 1150) return null;

        const clarity = Math.max(0, 1 - cmnd[bestTau]);
        // Agudas fracas precisam de mais clareza para não interpretar ruído como nota.
        // Mantém os limiares das graves e das agudas com sinal normal.
        const isTreble = freq > 200 || hintFreq > 200;
        const reqRms = isTreble ? TUNER_TREBLE_MIN_RMS : 0.0045;
        const reqClarity = isTreble ? (rms < 0.0018 ? 0.92 : 0.83) : 0.89;
        if (rms < reqRms || clarity < reqClarity) return null;

        return { freq, clarity, rms };
      }

      function renderTunerControls() {
        const preset = getTunerPreset();
        const instEl = $('tuner-instrument-label');
        const subEl = $('tuner-tuning-sub');
        const leftCol = $('tuner-pegs-left');
        const rightCol = $('tuner-pegs-right');
        const menuEl = $('tuner-tuning-menu');

        if (instEl) instEl.textContent = preset.instrument;
        if (subEl) subEl.textContent = `${preset.name} · ${preset.strings.map(s => s.label).join(' ')}`;

        const leftStrings = preset.strings
          .map((s, idx) => ({ ...s, idx }))
          .filter(s => s.side === 'left')
          .sort((a, b) => a.order - b.order);
        const rightStrings = preset.strings
          .map((s, idx) => ({ ...s, idx }))
          .filter(s => s.side === 'right')
          .sort((a, b) => a.order - b.order);

        const mkBtn = (s) => {
          const isActive = tunerState.selectedIdx === s.idx;
          const isTuned = tunerState.tunedSet.has(s.idx);
          return `<button type="button" class="tuner-string-btn ${isActive ? 'active' : ''} ${isTuned ? 'is-tuned' : ''}" data-tuner-str="${s.idx}" aria-label="Corda ${escapeHtml(s.note)}">${escapeHtml(s.label)}</button>`;
        };
        if (leftCol) leftCol.innerHTML = leftStrings.map(mkBtn).join('');
        if (rightCol) rightCol.innerHTML = rightStrings.map(mkBtn).join('');

        // Update SVG string highlights
        for (let i = 0; i < 6; i++) {
          const line = $(`tuner-svg-str-${i}`);
          if (!line) continue;
          const matchIdx = preset.strings.findIndex(s => s.svgIdx === i);
          line.style.opacity = matchIdx >= 0 ? '1' : '0.18';
          line.classList.toggle('active', matchIdx >= 0 && tunerState.selectedIdx === matchIdx);
          line.classList.toggle('is-tuned', matchIdx >= 0 && tunerState.tunedSet.has(matchIdx));
        }

        if (menuEl) {
          menuEl.innerHTML = TUNER_PRESETS.map(p => `
            <button type="button" class="tuner-tuning-opt ${p.id === preset.id ? 'active' : ''}" data-tuner-preset="${escapeHtml(p.id)}" role="option" aria-selected="${p.id === preset.id ? 'true' : 'false'}">
              <span>${escapeHtml(p.instrument)} — ${escapeHtml(p.name)}</span>
              <span class="tuner-tuning-opt-sub">${escapeHtml(p.strings.map(s => s.label).join(' '))}</span>
            </button>
          `).join('');
        }
      }

      function updateTunerPinUI(cents, targetStr, detectedFreq, activeSignal, forceText) {
        const anchor = $('tuner-pin-anchor');
        const pin = $('tuner-pin');
        const pinVal = $('tuner-pin-val');
        const hint = $('tuner-hint-pill');
        const noteCircle = $('tuner-note-circle');
        const freqLabel = $('tuner-freq-label');
        const centerLine = $('tuner-center-line');
        if (!anchor || !pin) return;

        const pct = centsToTunerPct(cents);
        anchor.style.left = pct.toFixed(3) + '%';

        if (!activeSignal || !targetStr) {
          tunerState.isLockedTuned = false;
          pin.classList.remove('state-tuned', 'state-close', 'state-far');
          if (pinVal) pinVal.textContent = '';
          if (hint) hint.classList.remove('visible', 'is-tuned');
          if (centerLine) centerLine.classList.remove('is-tuned');
          if (noteCircle) {
            noteCircle.textContent = targetStr ? targetStr.label : '—';
            noteCircle.classList.remove('is-tuned');
          }
          if (freqLabel) {
            const targetHz = targetStr ? targetStr.freq * getTunerA4Ratio() : 0;
            freqLabel.textContent = targetStr ? `${targetStr.note} · ${targetHz.toFixed(1)} Hz` : 'Toque uma corda';
          }
          return;
        }

        const now = performance.now();
        const absC = Math.abs(cents);
        const attackReady = now >= (tunerState.pluckAttackUntil || 0);
        const isTuned = tunerState.lockedTuned || (
          attackReady && (
            tunerState.isLockedTuned
              ? absC <= TUNER_IN_TUNE_EXIT
              : absC <= TUNER_IN_TUNE_ENTER
          )
        );
        const rounded = isTuned
          ? 0
          : (cents >= 0 ? Math.max(1, Math.round(cents)) : Math.min(-1, Math.round(cents)));
        const isClose = !isTuned && absC <= 22;

        pin.classList.toggle('state-tuned', isTuned);
        pin.classList.toggle('state-close', isClose);
        pin.classList.toggle('state-far', !isTuned && !isClose);
        if (centerLine) centerLine.classList.toggle('is-tuned', isTuned);

        const shouldRefreshText = forceText || (now - tunerState.lastReadoutTs >= 70);
        if (shouldRefreshText) {
          tunerState.lastReadoutTs = now;
          if (pinVal) {
            pinVal.textContent = isTuned ? '✓' : (rounded > 0 ? `+${rounded}` : `${rounded}`);
          }
          if (freqLabel) {
            const targetHz = targetStr.freq * getTunerA4Ratio();
            const showHz = detectedFreq > 0 ? detectedFreq : targetHz;
            freqLabel.textContent = `${showHz.toFixed(1)} Hz · alvo ${targetHz.toFixed(1)} Hz`;
          }
        }
        if (hint) {
          hint.classList.add('visible');
          hint.classList.toggle('is-tuned', isTuned);
          if (isTuned) {
            hint.textContent = 'Afinado!';
            hint.classList.remove('side-left');
            hint.classList.add('side-right');
          } else if (cents < 0) {
            hint.textContent = 'Subir afinação';
            hint.classList.remove('side-left');
            hint.classList.add('side-right');
          } else {
            hint.textContent = 'Descer afinação';
            hint.classList.remove('side-right');
            hint.classList.add('side-left');
          }
        }
        if (noteCircle) {
          noteCircle.textContent = targetStr.label;
          noteCircle.classList.toggle('is-tuned', isTuned);
        }
      }

      function getTunerTrailRgb(absC) {
        if (absC <= TUNER_IN_TUNE_EXIT) return [34, 197, 94];
        if (absC <= 22) return [245, 158, 11];
        return [239, 68, 68];
      }

      function drawTunerCanvas(isTunedNow, activeSignal) {
        const canvas = $('tuner-graph-canvas');
        if (!canvas) return;
        const rect = canvas.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const w = Math.round(rect.width * dpr);
        const h = Math.round(rect.height * dpr);
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, w, h);

        const isLight = (document.documentElement.getAttribute('data-theme') || 'dark') === 'light';
        const cell = TUNER_GRID_CELL * dpr;
        const cx = w * 0.5;

        // 1. Fundo quadriculado com rolagem contínua para baixo (estilo GuitarTuna)
        ctx.save();
        ctx.strokeStyle = isLight ? 'rgba(9, 9, 11, 0.068)' : 'rgba(34, 197, 94, 0.055)';
        ctx.lineWidth = Math.max(1, Math.round(dpr * 0.85));

        ctx.beginPath();
        // Linhas verticais simétricas a partir do centro
        for (let x = cx; x <= w + 1; x += cell) {
          const px = Math.round(x) + 0.5;
          ctx.moveTo(px, 0);
          ctx.lineTo(px, h);
        }
        for (let x = cx - cell; x >= -1; x -= cell) {
          const px = Math.round(x) + 0.5;
          ctx.moveTo(px, 0);
          ctx.lineTo(px, h);
        }
        // Linhas horizontais rolando suavemente para baixo (sub-pixel)
        const offsetPx = (tunerState.gridOffsetY % TUNER_GRID_CELL) * dpr;
        for (let y = offsetPx; y <= h + cell; y += cell) {
          ctx.moveTo(0, y);
          ctx.lineTo(w, y);
        }
        ctx.stroke();

        // Faixa central sutil de alvo (acende em verde suave quando afinado)
        const bandHalf = 10 * dpr;
        const bandGrad = ctx.createLinearGradient(cx - bandHalf, 0, cx + bandHalf, 0);
        if (isTunedNow && activeSignal) {
          bandGrad.addColorStop(0, 'rgba(34, 197, 94, 0)');
          bandGrad.addColorStop(0.5, 'rgba(34, 197, 94, 0.16)');
          bandGrad.addColorStop(1, 'rgba(34, 197, 94, 0)');
        } else {
          const neutralA = isLight ? 0.045 : 0.035;
          bandGrad.addColorStop(0, 'rgba(148, 163, 184, 0)');
          bandGrad.addColorStop(0.5, `rgba(148, 163, 184, ${neutralA})`);
          bandGrad.addColorStop(1, 'rgba(148, 163, 184, 0)');
        }
        ctx.fillStyle = bandGrad;
        ctx.fillRect(cx - bandHalf, 0, bandHalf * 2, h);
        ctx.restore();

        // 2. Desenho suave e lento da linha de afinação (curvas Bézier em sincronia com o grid)
        const startY = 56 * dpr;
        const trackPad = 24 * dpr;
        const trackW = w - trackPad * 2;
        const trail = tunerState.trail;
        if (!trail.length) return;

        // Monta lista de segmentos contínuos ativos (conectando à ponta atual do pino)
        const segments = [];
        let curSeg = [];
        if (activeSignal) {
          const livePct = centsToTunerPct(tunerState.displayCents);
          curSeg.push({
            x: trackPad + (livePct / 100) * trackW,
            y: startY,
            cents: tunerState.displayCents
          });
        }
        for (let i = 0; i < trail.length; i++) {
          const pt = trail[i];
          const py = pt.y * dpr;
          if (py > h + 10 * dpr) break;
          if (!pt.active) {
            if (curSeg.length >= 2) segments.push(curSeg);
            curSeg = [];
            continue;
          }
          const px = trackPad + (pt.pct / 100) * trackW;
          if (!curSeg.length || py > curSeg[curSeg.length - 1].y + 0.4 * dpr) {
            curSeg.push({ x: px, y: py, cents: pt.cents });
          }
        }
        if (curSeg.length >= 2) segments.push(curSeg);

        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        const drawBezierSeg = (pts, widthPx, alphaScale) => {
          for (let i = 0; i < pts.length - 1; i++) {
            const p0 = pts[Math.max(0, i - 1)];
            const p1 = pts[i];
            const p2 = pts[i + 1];
            const p3 = pts[Math.min(pts.length - 1, i + 2)];

            const m1x = i === 0 ? p1.x : (p0.x + p1.x) * 0.5;
            const m1y = i === 0 ? p1.y : (p0.y + p1.y) * 0.5;
            const m2x = i === pts.length - 2 ? p2.x : (p1.x + p2.x) * 0.5;
            const m2y = i === pts.length - 2 ? p2.y : (p1.y + p2.y) * 0.5;

            const span = Math.max(1, h - startY);
            const progress = Math.max(0, Math.min(1, (p1.y - startY) / span));
            const alpha = Math.pow(1 - progress, 1.35) * alphaScale;
            if (alpha <= 0.01) continue;

            const [r, g, b] = getTunerTrailRgb(Math.abs(p1.cents));
            ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
            ctx.lineWidth = widthPx;
            ctx.beginPath();
            ctx.moveTo(m1x, m1y);
            ctx.quadraticCurveTo(p1.x, p1.y, m2x, m2y);
            ctx.stroke();
          }
        };

        for (const seg of segments) {
          drawBezierSeg(seg, 1.5 * dpr, 0.94);
        }
        ctx.restore();
      }

      // Física de mola criticamente amortecida (sem overshoot) + Slew Rate Limiter (260 cents/s)
      function stepTunerPinSpring(targetCents, dt, omega) {
        const prev = tunerState.displayCents;
        const x = prev - targetCents;
        const v = tunerState.pinVelocity || 0;
        const exp = Math.exp(-omega * dt);
        const nextX = (x + (v + omega * x) * dt) * exp;
        const nextV = (v - (v + omega * x) * omega * dt) * exp;

        let next = targetCents + nextX;
        const maxStep = TUNER_MAX_CENTS_PER_SEC * dt;
        const delta = next - prev;
        if (Math.abs(delta) > maxStep) {
          const dir = delta > 0 ? 1 : -1;
          next = prev + dir * maxStep;
          tunerState.pinVelocity = dir * TUNER_MAX_CENTS_PER_SEC;
        } else {
          tunerState.pinVelocity = Math.max(-TUNER_MAX_CENTS_PER_SEC, Math.min(TUNER_MAX_CENTS_PER_SEC, nextV));
        }
        if (Math.abs(next - targetCents) < 0.03 && Math.abs(tunerState.pinVelocity) < 0.15) {
          next = targetCents;
          tunerState.pinVelocity = 0;
        }
        tunerState.displayCents = next;
      }

      // Mediana ponderada pela clareza (res.clarity) sobre a janela curta de 5 leituras válidas
      function computeWeightedMedianFreq(win) {
        if (!win.length) return 0;
        if (win.length === 1) return win[0].freq;
        const sorted = win.slice().sort((a, b) => a.freq - b.freq);
        let totalW = 0;
        for (let i = 0; i < sorted.length; i++) {
          const c = Math.max(0.1, sorted[i].clarity || 0.9);
          totalW += c * c;
        }
        let acc = 0;
        const halfW = totalW * 0.5;
        for (let i = 0; i < sorted.length; i++) {
          const c = Math.max(0.1, sorted[i].clarity || 0.9);
          acc += c * c;
          if (acc >= halfW) return sorted[i].freq;
        }
        return sorted[sorted.length >> 1].freq;
      }

      function tunerTick(ts) {
        if (!tunerState.open) return;
        const preset = getTunerPreset();
        const now = typeof ts === 'number' ? ts : performance.now();
        const dt = tunerState.lastTickTs
          ? Math.min(0.05, Math.max(0.001, (now - tunerState.lastTickTs) / 1000))
          : 0.016;
        tunerState.lastTickTs = now;

        // Avança o quadriculado e os pontos do traço na mesma velocidade suave para baixo
        const dy = TUNER_SCROLL_SPEED * dt;
        tunerState.gridOffsetY = (tunerState.gridOffsetY + dy) % TUNER_GRID_CELL;
        const trail = tunerState.trail;
        for (let i = 0; i < trail.length; i++) {
          trail[i].y += dy;
        }
        while (trail.length && trail[trail.length - 1].y > 190) {
          trail.pop();
        }

        const smoothOn = !state.micPrefs || state.micPrefs.smoothTuner !== false;
        let detectedThisFrame = false;
        let holdCurrentOnTransient = false;

        if (tunerState.analyser && tunerState.buf && tunerState.audioCtx && now >= tunerState.refToneMuteUntil) {
          tunerState.analyser.getFloatTimeDomainData(tunerState.buf);
          const a4Ratio = getTunerA4Ratio();
          const manualHint = (!tunerState.autoMode && tunerState.selectedIdx >= 0 && preset.strings[tunerState.selectedIdx])
            ? preset.strings[tunerState.selectedIdx].freq * a4Ratio
            : 0;
          const res = detectPitchYIN(tunerState.buf, tunerState.audioCtx.sampleRate, manualHint, a4Ratio);
          const minValidHz = tunerState.presetId === 'bass_std' ? 35 : 60;

          if (res && res.freq >= minValidHz && res.freq <= 1150) {
            const isTrebleNote = res.freq > 200 || manualHint > 200;
            const minSteadyClarity = isTrebleNote ? 0.83 : 0.89;
            const reqOutlierFrames = isTrebleNote ? 2 : 3;

            // Descarta amostras fracas quando o sinal já está estabilizado (0.85 p/ agudas >210Hz, 0.90 p/ graves)
            if (tunerState.hasSignal && res.clarity < minSteadyClarity) {
              holdCurrentOnTransient = true;
            } else {
              // 1. Bloqueio de Outliers: exige 2 frames consecutivos para cordas finas (>210Hz) e 3 frames para graves
              let blockedAsOutlier = false;
              let confirmedOutlierSwitch = false;
              if (tunerState.hasSignal && tunerState.displayFreq > 0) {
                const jumpCents = Math.abs(1200 * Math.log2(res.freq / tunerState.displayFreq));
                if (jumpCents > 35) {
                  if (tunerState.outlierCount > 0 && Math.abs(1200 * Math.log2(res.freq / tunerState.outlierFreq)) <= 35) {
                    tunerState.outlierCount += 1;
                    tunerState.outlierFreq = res.freq;
                  } else {
                    tunerState.outlierFreq = res.freq;
                    tunerState.outlierCount = 1;
                  }
                  if (tunerState.outlierCount < reqOutlierFrames) {
                    blockedAsOutlier = true;
                    holdCurrentOnTransient = true;
                  } else {
                    tunerState.outlierCount = 0;
                    tunerState.outlierFreq = 0;
                    tunerState.freqWindow = [];
                    confirmedOutlierSwitch = true;
                  }
                } else {
                  tunerState.outlierCount = 0;
                  tunerState.outlierFreq = 0;
                }
              }

              if (!blockedAsOutlier) {
                detectedThisFrame = true;

                // 3. Histórico curto de 5 leituras válidas ponderadas pela clareza
                tunerState.freqWindow.push({ freq: res.freq, clarity: res.clarity, ts: now });
                while (tunerState.freqWindow.length > 5 || (tunerState.freqWindow.length > 1 && now - tunerState.freqWindow[0].ts > 140)) {
                  tunerState.freqWindow.shift();
                }
                const medianFreq = computeWeightedMedianFreq(tunerState.freqWindow);

                let targetIdx = tunerState.selectedIdx;
                let waitingStringSwitch = false;
                let switchedString = false;

                if (tunerState.autoMode || targetIdx < 0 || targetIdx >= preset.strings.length) {
                  let bestIdx = 0;
                  let bestDist = Infinity;
                  preset.strings.forEach((s, idx) => {
                    const dist = Math.abs(1200 * Math.log2(medianFreq / (s.freq * a4Ratio)));
                    if (dist < bestDist) {
                      bestDist = dist;
                      bestIdx = idx;
                    }
                  });

                  if (bestIdx !== tunerState.selectedIdx) {
                    const hadActive = tunerState.hasSignal && tunerState.selectedIdx >= 0 && preset.strings[tunerState.selectedIdx];
                    if (!hadActive) {
                      tunerState.selectedIdx = bestIdx;
                      tunerState.candStrIdx = bestIdx;
                      tunerState.candStrSince = now;
                      tunerState.inTuneSince = 0;
                      tunerState.chimePlayedForIdx = -1;
                      renderTunerControls();
                    } else if (res.clarity >= (isTrebleNote ? 0.83 : 0.89)) {
                      if (tunerState.candStrIdx !== bestIdx) {
                        tunerState.candStrIdx = bestIdx;
                        tunerState.candStrSince = now;
                      }
                      const curDist = Math.abs(1200 * Math.log2(medianFreq / (preset.strings[tunerState.selectedIdx].freq * a4Ratio)));
                      const switchWait = confirmedOutlierSwitch ? 0 : (curDist > 160 ? 55 : 100);
                      if (now - tunerState.candStrSince >= switchWait) {
                        switchedString = true;
                        tunerState.selectedIdx = bestIdx;
                        tunerState.inTuneSince = 0;
                        tunerState.isLockedTuned = false;
                        tunerState.lockedTuned = false;
                        tunerState.pluckPeakRms = res.rms;
                        tunerState.chimePlayedForIdx = -1;
                        tunerState.freqWindow = [{ freq: res.freq, clarity: res.clarity, ts: now }];
                        const newTargetFreq = preset.strings[bestIdx].freq * a4Ratio;
                        const initC = Math.max(-220, Math.min(220, 1200 * Math.log2(res.freq / newTargetFreq)));
                        tunerState.smoothCents = initC;
                        tunerState.displayFreq = res.freq;
                        tunerState.pinVelocity = 0;
                        if (trail.length && trail[0].active) {
                          trail.unshift({ active: false, y: 56, pct: 50, cents: 0 });
                        }
                        renderTunerControls();
                      } else {
                        waitingStringSwitch = true;
                      }
                    } else {
                      waitingStringSwitch = true;
                    }
                  } else {
                    tunerState.candStrIdx = bestIdx;
                    tunerState.candStrSince = now;
                  }
                  targetIdx = tunerState.selectedIdx >= 0 ? tunerState.selectedIdx : bestIdx;
                }

                const targetStr = preset.strings[targetIdx];
                const targetFreq = targetStr.freq * a4Ratio;
                const isTrebleTarget = targetFreq > 200;
                const rawCents = 1200 * Math.log2(medianFreq / targetFreq);
                const instantCents = 1200 * Math.log2(res.freq / targetFreq);
                const isNewStrongPluck = !tunerState.hasSignal || (isTrebleTarget && switchedString)
                  || (tunerState.lastRms > 0 && res.rms > tunerState.lastRms * 1.8);
                if (isNewStrongPluck) {
                  tunerState.pluckPeakRms = res.rms;
                  // Ataque mais curto nas agudas sem alterar as cordas graves.
                  tunerState.pluckAttackUntil = now + (isTrebleTarget ? TUNER_TREBLE_ATTACK_MS : TUNER_ATTACK_GUARD_MS);
                } else {
                  tunerState.pluckPeakRms = Math.max(tunerState.pluckPeakRms || 0, res.rms);
                }
                const inAttackGuard = now < tunerState.pluckAttackUntil;

                if (!waitingStringSwitch) {
                  const clampedCents = Math.max(-220, Math.min(220, rawCents));

                  // 1. Trava de Estado Afinado (Post-Tune Lock):
                  // Enquanto lockedTuned === true, ignora quedas naturais do sustain;
                  // só destrava com nova palhetada forte (rms > lastRms * 1.8) claramente fora do verde (|rawCents| > 12)
                  if (tunerState.lockedTuned) {
                    if ((isNewStrongPluck && Math.abs(rawCents) > 12)
                      || (isTrebleTarget && Math.abs(rawCents) > TUNER_IN_TUNE_EXIT
                        && Math.abs(instantCents) > TUNER_IN_TUNE_EXIT)) {
                      tunerState.lockedTuned = false;
                      tunerState.isLockedTuned = false;
                      tunerState.inTuneSince = 0;
                    } else {
                      tunerState.smoothCents = 0;
                      tunerState.displayCents = 0;
                      tunerState.pinVelocity = 0;
                      tunerState.isLockedTuned = true;
                      tunerState.displayFreq += (targetFreq - tunerState.displayFreq) * Math.min(1, dt * 8);
                    }
                  }

                  if (!tunerState.lockedTuned) {
                    const isLargeErr = Math.abs(clampedCents - tunerState.smoothCents) > 15 || Math.abs(clampedCents) > 15;
                    const tau = isLargeErr
                      ? (smoothOn ? 0.065 : 0.038)
                      : (smoothOn ? 0.11 : 0.055);
                    const alpha = 1 - Math.exp(-dt / tau);

                    if (!tunerState.hasSignal) {
                      tunerState.smoothCents = clampedCents;
                      tunerState.displayFreq = medianFreq;
                    } else {
                      tunerState.smoothCents += (clampedCents - tunerState.smoothCents) * alpha;
                      tunerState.displayFreq += (medianFreq - tunerState.displayFreq) * alpha;
                    }

                    // Proteção contra ruído residual no final da nota (< 45% do pico e já dentro da zona verde <= 3.8c)
                    const isWeakTail = !inAttackGuard && tunerState.hasSignal && tunerState.pluckPeakRms > 0 && res.rms < tunerState.pluckPeakRms * 0.45;
                    if (isWeakTail && (!isTrebleTarget || Math.abs(rawCents) <= TUNER_IN_TUNE_ENTER)
                      && (tunerState.isLockedTuned || Math.abs(tunerState.smoothCents) <= TUNER_IN_TUNE_EXIT)) {
                      tunerState.smoothCents *= Math.exp(-dt / 0.09);
                    }

                    // Zona verde com a mesma precisão e histerese para todas as cordas.
                    const absSmooth = Math.abs(tunerState.smoothCents);
                    const greenLimit = tunerState.isLockedTuned ? TUNER_IN_TUNE_EXIT : TUNER_IN_TUNE_ENTER;
                    const inGreenZone = !inAttackGuard && absSmooth <= greenLimit
                      && (!isTrebleTarget || Math.abs(rawCents) <= greenLimit);
                    tunerState.isLockedTuned = inGreenZone;

                    // 3. Trava Magnética restrita a ±2.2 cents; fora disso mostra o desvio real para guiar a tarraxa
                    const inMagneticSnap = !inAttackGuard && absSmooth <= TUNER_SNAP_CENTS;
                    const springTarget = inMagneticSnap ? 0 : tunerState.smoothCents;
                    const springOmega = inMagneticSnap
                      ? (smoothOn ? 18 : 24)
                      : (smoothOn ? 14 : 21);
                    stepTunerPinSpring(springTarget, dt, springOmega);
                  }
                }
                tunerState.lastRms = res.rms;

                const wasSilent = !tunerState.hasSignal;
                tunerState.hasSignal = true;
                tunerState.lastSignalTs = now;

                // Rastro no canvas usa exclusivamente o displayCents filtrado pela mola
                if (now - tunerState.lastTrailSampleTs >= 26 || wasSilent) {
                  tunerState.lastTrailSampleTs = now;
                  trail.unshift({
                    active: true,
                    y: 56,
                    pct: centsToTunerPct(tunerState.displayCents),
                    cents: tunerState.displayCents
                  });
                }

                // Confirma as agudas mais cedo, mas só com frequência real dentro da precisão.
                const confirmMs = isTrebleTarget ? TUNER_TREBLE_CONFIRM_MS : TUNER_CONFIRM_MS;
                const trebleAccurate = !isTrebleTarget || (Math.abs(rawCents) <= TUNER_IN_TUNE_ENTER
                  && Math.abs(instantCents) <= TUNER_IN_TUNE_EXIT);
                if (now >= tunerState.refToneNoConfirmUntil && !waitingStringSwitch && !inAttackGuard
                  && trebleAccurate && (tunerState.isLockedTuned || tunerState.lockedTuned)) {
                  if (!tunerState.inTuneSince) tunerState.inTuneSince = now;
                  if (now - tunerState.inTuneSince >= confirmMs) {
                    tunerState.lockedTuned = true;
                    tunerState.isLockedTuned = true;
                    tunerState.smoothCents = 0;
                    tunerState.displayCents = 0;
                    tunerState.pinVelocity = 0;
                    if (!tunerState.tunedSet.has(targetIdx)) {
                      tunerState.tunedSet.add(targetIdx);
                      if (tunerState.chimePlayedForIdx !== targetIdx) {
                        tunerState.chimePlayedForIdx = targetIdx;
                        playTunerConfirmChime();
                        if (typeof cmHaptic === 'function') cmHaptic(12);
                      }
                      renderTunerControls();
                      if (!tunerState.donePopupShown && tunerState.tunedSet.size >= preset.strings.length) {
                        tunerState.donePopupShown = true;
                        showTunerDonePopup();
                      }
                    }
                  }
                } else {
                  tunerState.inTuneSince = 0;
                }

                updateTunerPinUI(tunerState.displayCents, targetStr, tunerState.displayFreq, true, wasSilent);
              }
            }
          }
        }

        if (!detectedThisFrame) {
          const sinceLast = now - tunerState.lastSignalTs;
          const targetIdx = tunerState.selectedIdx;
          const targetStr = targetIdx >= 0 ? preset.strings[targetIdx] : null;
          const isTrebleActive = (targetStr && targetStr.freq * getTunerA4Ratio() > 200) || tunerState.displayFreq > 200;
          // Não confirma uma aguda utilizando apenas o rastro visual após perder o sinal.
          if (isTrebleActive && sinceLast > 65) tunerState.inTuneSince = 0;
          const sustainHoldMs = (tunerState.lockedTuned || isTrebleActive) ? 1400 : 1050;
          if (tunerState.hasSignal && (holdCurrentOnTransient || sinceLast <= sustainHoldMs) && targetStr) {
            // 2. Decaimento silencioso mantendo o verde (sem cair para amarelo/vermelho)
            const keepGreenLocked = tunerState.lockedTuned || (!isTrebleActive && targetIdx >= 0 && tunerState.tunedSet.has(targetIdx));
            if (keepGreenLocked) {
              tunerState.lockedTuned = true;
              tunerState.isLockedTuned = true;
              tunerState.smoothCents = 0;
              tunerState.displayCents = 0;
              tunerState.pinVelocity = 0;
            } else {
              const targetDisplay = tunerState.isLockedTuned ? 0 : tunerState.smoothCents;
              stepTunerPinSpring(targetDisplay, dt, smoothOn ? 11 : 16);
              if (
                !isTrebleActive &&
                now >= tunerState.refToneNoConfirmUntil &&
                tunerState.isLockedTuned &&
                sinceLast <= 420 &&
                tunerState.inTuneSince &&
                now - tunerState.inTuneSince >= TUNER_CONFIRM_MS
              ) {
                tunerState.lockedTuned = true;
                tunerState.smoothCents = 0;
                tunerState.displayCents = 0;
                tunerState.pinVelocity = 0;
                if (!tunerState.tunedSet.has(targetIdx)) {
                  tunerState.tunedSet.add(targetIdx);
                  if (tunerState.chimePlayedForIdx !== targetIdx) {
                    tunerState.chimePlayedForIdx = targetIdx;
                    playTunerConfirmChime();
                    if (typeof cmHaptic === 'function') cmHaptic(12);
                  }
                  renderTunerControls();
                  if (!tunerState.donePopupShown && tunerState.tunedSet.size >= preset.strings.length) {
                    tunerState.donePopupShown = true;
                    showTunerDonePopup();
                  }
                }
              }
            }
            if (now - tunerState.lastTrailSampleTs >= 28) {
              tunerState.lastTrailSampleTs = now;
              trail.unshift({
                active: true,
                y: 56,
                pct: centsToTunerPct(tunerState.displayCents),
                cents: tunerState.displayCents
              });
            }
            updateTunerPinUI(tunerState.displayCents, targetStr, tunerState.displayFreq, true, false);
          } else {
            if (tunerState.hasSignal) {
              tunerState.hasSignal = false;
              tunerState.isLockedTuned = false;
              tunerState.lockedTuned = false;
              tunerState.lastRms = 0;
              tunerState.pluckPeakRms = 0;
              tunerState.inTuneSince = 0;
              tunerState.outlierCount = 0;
              tunerState.outlierFreq = 0;
              tunerState.freqWindow = [];
              if (trail.length && trail[0].active) {
                trail.unshift({ active: false, y: 56, pct: 50, cents: 0 });
              }
            }
            // Retorno orgânico do pino para o centro em repouso sem nunca passar pelo vermelho
            stepTunerPinSpring(0, dt, 7.5);
            updateTunerPinUI(tunerState.displayCents, targetStr, 0, false, false);
          }
        }

        const isTunedNow = tunerState.hasSignal && (tunerState.isLockedTuned || tunerState.lockedTuned);
        drawTunerCanvas(isTunedNow, tunerState.hasSignal);
        tunerState.rafId = requestAnimationFrame(tunerTick);
      }

      async function startTunerMic() {
        const sessionId = ++tunerState.micSessionId;
        const retryBtn = $('btn-tuner-mic-retry');
        if (retryBtn) retryBtn.classList.add('view-hidden');
        try {
          if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
            throw new Error('Microfone indisponível');
          }
          // Força áudio puro sem filtros de voz enquanto o afinador está ativo
          const baseConstraints = (typeof getMicAudioConstraints === 'function') ? getMicAudioConstraints() : {};
          const tunerAudioConstraints = Object.assign({}, baseConstraints, {
            echoCancellation: false,
            noiseSuppression: false,
            autoGainControl: false,
            googEchoCancellation: false,
            googNoiseSuppression: false,
            googAutoGainControl: false,
            googHighpassFilter: false,
            channelCount: 1
          });
          const stream = await navigator.mediaDevices.getUserMedia({
            audio: tunerAudioConstraints
          });
          if (!tunerState.open || sessionId !== tunerState.micSessionId) {
            stream.getTracks().forEach(t => { try { t.stop(); } catch (e) {} });
            return;
          }
          if (tunerState.stream) {
            tunerState.stream.getTracks().forEach(t => { try { t.stop(); } catch (e) {} });
            tunerState.stream = null;
          }
          if (tunerState.audioCtx) {
            try { tunerState.audioCtx.close(); } catch (e) {}
            tunerState.audioCtx = null;
          }
          const Ctx = window.AudioContext || window.webkitAudioContext;
          const ctx = new Ctx({ latencyHint: 'interactive' });
          if (ctx.state === 'suspended') {
            ctx.resume().catch(() => {});
          }
          const source = ctx.createMediaStreamSource(stream);
          // Filtragem acústica + pré-amplificação digital (2.4x) para cordas finas Si/Mizinha:
          // source -> highpass 34 Hz -> lowpass 1050 Hz -> GainNode (2.4) -> compressor suave -> analyser (4096)
          const hp = ctx.createBiquadFilter();
          hp.type = 'highpass';
          hp.frequency.value = 34;
          hp.Q.value = 0.707;

          const lp = ctx.createBiquadFilter();
          lp.type = 'lowpass';
          lp.frequency.value = 1050;
          lp.Q.value = 0.707;

          const gainNode = ctx.createGain();
          gainNode.gain.value = 2.4;

          const comp = ctx.createDynamicsCompressor();
          comp.threshold.value = -24;
          comp.knee.value = 18;
          comp.ratio.value = 3;
          comp.attack.value = 0.005;
          comp.release.value = 0.12;

          const analyser = ctx.createAnalyser();
          analyser.fftSize = 4096;
          analyser.smoothingTimeConstant = 0;

          source.connect(hp);
          hp.connect(lp);
          lp.connect(gainNode);
          gainNode.connect(comp);
          comp.connect(analyser);

          tunerState.stream = stream;
          tunerState.audioCtx = ctx;
          tunerState.analyser = analyser;
          tunerState.buf = new Float32Array(analyser.fftSize);
        } catch (err) {
          if (retryBtn) retryBtn.classList.remove('view-hidden');
          const freqLabel = $('tuner-freq-label');
          if (freqLabel) freqLabel.textContent = 'Permita o microfone ou toque nas cordas';
        }
      }

      function stopTunerMic() {
        tunerState.micSessionId++;
        if (tunerState.rafId) {
          cancelAnimationFrame(tunerState.rafId);
          tunerState.rafId = null;
        }
        if (tunerState.stream) {
          tunerState.stream.getTracks().forEach(t => { try { t.stop(); } catch (e) {} });
          tunerState.stream = null;
        }
        if (tunerState.audioCtx) {
          try { tunerState.audioCtx.close(); } catch (e) {}
          tunerState.audioCtx = null;
        }
        tunerState.analyser = null;
        tunerState.buf = null;
      }

      function showTunerDonePopup() {
        const ov = $('tuner-done-overlay');
        if (ov) ov.classList.remove('view-hidden');
      }

      function hideTunerDonePopup() {
        const ov = $('tuner-done-overlay');
        if (ov) ov.classList.add('view-hidden');
      }

      function openTunerView(presetIdOrEvent) {
        const requestedPreset = (typeof presetIdOrEvent === 'string' && TUNER_PRESETS.some(p => p.id === presetIdOrEvent))
          ? presetIdOrEvent
          : null;
        if (tunerState.open && !requestedPreset) {
          if (performance.now() - (tunerState.openedAt || 0) < 350) return;
          closeTunerView();
          return;
        }
        if (typeof metronomeState !== 'undefined' && metronomeState.open) {
          if (typeof markNavReplace === 'function') markNavReplace('metronome');
          closeMetronomeView(true);
        }
        const tv = $('tuner-view');
        if (typeof cancelHideAnim === 'function') cancelHideAnim(tv);
        if (requestedPreset) {
          tunerState.presetId = requestedPreset;
          tunerState.tunedSet = new Set();
          tunerState.selectedIdx = -1;
          tunerState.autoMode = true;
        }
        const readerOpen = !!($('reader-view') && !$('reader-view').classList.contains('view-hidden'));
        if (tv) tv.classList.toggle('is-above-reader', readerOpen);
        const alreadyOpen = !!tunerState.open;
        tunerState.open = true;
        tunerState.openedAt = performance.now();
        tunerState.hasSignal = false;
        tunerState.isLockedTuned = false;
        tunerState.lockedTuned = false;
        tunerState.lastRms = 0;
        tunerState.pluckPeakRms = 0;
        tunerState.donePopupShown = false;
        hideTunerDonePopup();
        tunerState.trail = [];
        tunerState.freqWindow = [];
        tunerState.smoothCents = 0;
        tunerState.displayCents = 0;
        tunerState.pinVelocity = 0;
        tunerState.displayFreq = 0;
        tunerState.outlierFreq = 0;
        tunerState.outlierCount = 0;
        tunerState.lastTickTs = 0;
        tunerState.lastTrailSampleTs = 0;
        tunerState.lastReadoutTs = 0;
        tunerState.candStrIdx = -1;
        tunerState.candStrSince = 0;
        tunerState.inTuneSince = 0;
        if ($('tuner-auto-toggle')) $('tuner-auto-toggle').checked = !!tunerState.autoMode;
        if ($('btn-home-tuner')) $('btn-home-tuner').classList.add('active');
        if (tv) tv.classList.remove('view-hidden');
        renderTunerControls();
        const preset = getTunerPreset();
        const curStr = tunerState.selectedIdx >= 0 ? preset.strings[tunerState.selectedIdx] : null;
        updateTunerPinUI(0, curStr, 0, false);
        if (!alreadyOpen) {
          if (typeof pushNav === 'function') pushNav('tuner');
          startTunerMic();
          tunerState.rafId = requestAnimationFrame(tunerTick);
        }
      }

      function closeTunerView(skipHistory) {
        if (!tunerState.open) return;
        tunerState.open = false;
        stopTunerMic();
        if ($('btn-home-tuner')) $('btn-home-tuner').classList.remove('active');
        if ($('tuner-tuning-menu')) $('tuner-tuning-menu').classList.add('view-hidden');
        const tv = $('tuner-view');
        if (typeof hideWithAnim === 'function') {
          hideWithAnim(tv, 170, () => {
            if (tv) tv.classList.remove('is-above-reader');
          });
        } else if (tv) {
          tv.classList.add('view-hidden');
          tv.classList.remove('is-above-reader');
        }
        if (skipHistory !== true && typeof popNav === 'function') popNav('tuner');
      }


      function resetTunerProgress() {
        tunerState.tunedSet.clear();
        tunerState.donePopupShown = false;
        hideTunerDonePopup();
        tunerState.selectedIdx = -1;
        tunerState.autoMode = true;
        if ($('tuner-auto-toggle')) $('tuner-auto-toggle').checked = true;
        tunerState.hasSignal = false;
        tunerState.isLockedTuned = false;
        tunerState.lockedTuned = false;
        tunerState.lastRms = 0;
        tunerState.pluckPeakRms = 0;
        tunerState.inTuneSince = 0;
        tunerState.chimePlayedForIdx = -1;
        tunerState.candStrIdx = -1;
        tunerState.candStrSince = 0;
        tunerState.outlierFreq = 0;
        tunerState.outlierCount = 0;
        tunerState.freqWindow = [];
        tunerState.trail = [];
        tunerState.smoothCents = 0;
        tunerState.displayCents = 0;
        tunerState.pinVelocity = 0;
        tunerState.displayFreq = 0;
        renderTunerControls();
        updateTunerPinUI(0, null, 0, false, true);
        if (typeof cmHaptic === 'function') cmHaptic(8);
        if (typeof showToast === 'function') showToast('Afinação reiniciada.');
      }


function initTunerListeners() {
      if ($('btn-home-tuner')) {
        $('btn-home-tuner').addEventListener('click', (e) => {
          e.stopPropagation();
          openTunerView();
        });
      }
      if ($('btn-tuner-back')) {
        $('btn-tuner-back').addEventListener('click', (e) => {
          e.stopPropagation();
          closeTunerView();
        });
      }
      if ($('btn-tuner-reset')) {
        $('btn-tuner-reset').addEventListener('click', (e) => {
          e.stopPropagation();
          resetTunerProgress();
        });
      }
      if ($('btn-tuner-mic-settings')) {
        $('btn-tuner-mic-settings').addEventListener('click', (e) => {
          e.stopPropagation();
          if (typeof openSettingsModal === 'function') openSettingsModal('mic');
        });
      }
      if ($('btn-tuner-done-play')) {
        $('btn-tuner-done-play').addEventListener('click', (e) => {
          e.stopPropagation();
          hideTunerDonePopup();
          closeTunerView();
        });
      }
      if ($('btn-tuner-done-stay')) {
        $('btn-tuner-done-stay').addEventListener('click', (e) => {
          e.stopPropagation();
          hideTunerDonePopup();
        });
      }
      if ($('btn-tuner-mic-retry')) {
        $('btn-tuner-mic-retry').addEventListener('click', startTunerMic);
      }
      if ($('tuner-auto-toggle')) {
        $('tuner-auto-toggle').addEventListener('change', (e) => {
          tunerState.autoMode = !!e.target.checked;
          tunerState.candStrIdx = -1;
          tunerState.candStrSince = 0;
          tunerState.inTuneSince = 0;
          tunerState.freqWindow = [];
          if (!tunerState.autoMode && tunerState.selectedIdx < 0) {
            tunerState.selectedIdx = 0;
          }
          renderTunerControls();
        });
      }
      if ($('btn-tuner-tuning-select')) {
        $('btn-tuner-tuning-select').addEventListener('click', (e) => {
          e.stopPropagation();
          const menu = $('tuner-tuning-menu');
          if (!menu) return;
          const willOpen = menu.classList.contains('view-hidden');
          menu.classList.toggle('view-hidden', !willOpen);
          $('btn-tuner-tuning-select').setAttribute('aria-expanded', willOpen ? 'true' : 'false');
        });
      }
      if ($('tuner-tuning-menu')) {
        $('tuner-tuning-menu').addEventListener('click', (e) => {
          const btn = e.target.closest('[data-tuner-preset]');
          if (!btn) return;
          tunerState.presetId = btn.dataset.tunerPreset;
          tunerState.selectedIdx = -1;
          tunerState.autoMode = true;
          if ($('tuner-auto-toggle')) $('tuner-auto-toggle').checked = true;
          tunerState.tunedSet.clear();
          tunerState.trail = [];
          tunerState.freqWindow = [];
          tunerState.smoothCents = 0;
          tunerState.displayCents = 0;
          tunerState.hasSignal = false;
          tunerState.isLockedTuned = false;
          tunerState.lockedTuned = false;
          tunerState.inTuneSince = 0;
          tunerState.lastRms = 0;
          tunerState.pluckPeakRms = 0;
          tunerState.outlierCount = 0;
          tunerState.outlierFreq = 0;
          tunerState.displayFreq = 0;
          tunerState.pinVelocity = 0;
          $('tuner-tuning-menu').classList.add('view-hidden');
          if ($('btn-tuner-tuning-select')) $('btn-tuner-tuning-select').setAttribute('aria-expanded', 'false');
          renderTunerControls();
          updateTunerPinUI(0, null, 0, false);
        });
      }
      if ($('tuner-view')) {
        let tunerBackdropDown = false;
        $('tuner-view').addEventListener('pointerdown', (e) => {
          tunerBackdropDown = (e.target === $('tuner-view'));
        }, { passive: true });
        $('tuner-view').addEventListener('click', (e) => {
          if (e.target === $('tuner-view')) {
            if (!tunerBackdropDown || (performance.now() - (tunerState.openedAt || 0)) < 380) {
              tunerBackdropDown = false;
              return;
            }
            tunerBackdropDown = false;
            closeTunerView();
            return;
          }
          tunerBackdropDown = false;
          const strBtn = e.target.closest('[data-tuner-str]');
          if (strBtn) {
            const idx = parseInt(strBtn.dataset.tunerStr, 10);
            const preset = getTunerPreset();
            if (!Number.isFinite(idx) || !preset.strings[idx]) return;
            tunerState.selectedIdx = idx;
            tunerState.autoMode = false;
            if ($('tuner-auto-toggle')) $('tuner-auto-toggle').checked = false;
            tunerState.freqWindow = [];
            tunerState.inTuneSince = 0;
            tunerState.hasSignal = false;
            tunerState.isLockedTuned = false;
            tunerState.lockedTuned = false;
            tunerState.lastRms = 0;
            tunerState.pluckPeakRms = 0;
            tunerState.outlierCount = 0;
            tunerState.outlierFreq = 0;
            tunerState.displayFreq = 0;
            tunerState.smoothCents = 0;
            tunerState.displayCents = 0;
            tunerState.pinVelocity = 0;
            const s = preset.strings[idx];
            playTunerReferenceTone(s.freq * getTunerA4Ratio());
            renderTunerControls();
            updateTunerPinUI(0, s, s.freq * getTunerA4Ratio(), false, true);
            return;
          }
          if (!e.target.closest('#tuner-tuning-menu') && !e.target.closest('#btn-tuner-tuning-select')) {
            if ($('tuner-tuning-menu')) $('tuner-tuning-menu').classList.add('view-hidden');
          }
        });
      }
}


      // ---------- METRÔNOMO PROFISSIONAL (WEB AUDIO LOOKAHEAD + TAP TEMPO + VISUAL) ----------
      const METRO_PREFS_KEY = 'ciframaster_metronome_prefs';
      const metronomeState = {
        open: false,
        running: false,
        showInReader: false,
        bpm: 100,
        beatsPerBar: 4,
        subdiv: 1,
        accentFirst: true,
        silentVisual: false,
        visualFlash: true,
        autoSyncSongBpm: true,
        vibrateFirst: false,
        audioCtx: null,
        timerId: null,
        nextNoteTime: 0,
        currentStep: 0,
        tapTimes: [],
        pulseTimers: []
      };

      function extractBpmFromText(text) {
        const s = String(text || '');
        if (!s) return 0;
        const patterns = [
          /\bBPM\s*[:=\-–]?\s*(\d{2,3})\b/i,
          /\b(\d{2,3})\s*BPM\b/i,
          /♩\s*=\s*(\d{2,3})\b/
        ];
        for (const pat of patterns) {
          const m = s.match(pat);
          if (m && m[1]) {
            const v = parseInt(m[1], 10);
            if (v >= 30 && v <= 240) return v;
          }
        }
        return 0;
      }

      function getSongBpm(song) {
        if (!song) return 0;
        const direct = Number(song.bpm || 0);
        if (Number.isFinite(direct) && direct >= 30 && direct <= 240) return Math.round(direct);
        const fromNotes = extractBpmFromText(song.notes);
        if (fromNotes) return fromNotes;
        return extractBpmFromText(song.content);
      }

      function loadMetronomePrefs() {
        try {
          const raw = localStorage.getItem(METRO_PREFS_KEY);
          if (!raw) return;
          const p = JSON.parse(raw);
          if (!p || typeof p !== 'object') return;
          if (Number.isFinite(Number(p.bpm))) metronomeState.bpm = Math.max(30, Math.min(240, Math.round(Number(p.bpm))));
          if ([2, 3, 4, 6].includes(Number(p.beatsPerBar))) metronomeState.beatsPerBar = Number(p.beatsPerBar);
          if ([1, 2].includes(Number(p.subdiv))) metronomeState.subdiv = Number(p.subdiv);
          if (typeof p.accentFirst === 'boolean') metronomeState.accentFirst = p.accentFirst;
          if (typeof p.silentVisual === 'boolean') metronomeState.silentVisual = p.silentVisual;
          if (typeof p.visualFlash === 'boolean') metronomeState.visualFlash = p.visualFlash;
          if (typeof p.autoSyncSongBpm === 'boolean') metronomeState.autoSyncSongBpm = p.autoSyncSongBpm;
          if (typeof p.vibrateFirst === 'boolean') metronomeState.vibrateFirst = p.vibrateFirst;
          if (typeof p.showInReader === 'boolean') metronomeState.showInReader = p.showInReader;
        } catch (e) {}
      }

      let _metroSongSaveTimer = null;
      function saveMetronomeConfigToCurrentSong() {
        const readerView = $('reader-view');
        const readerOpen = !!(readerView && !readerView.classList.contains('view-hidden'));
        if (!readerOpen || typeof state === 'undefined' || !state.currentSongId) return;
        const song = state.songs.find(s => s.id === state.currentSongId);
        if (!song) return;
        song.bpm = metronomeState.bpm;
        song.metroCfg = {
          beatsPerBar: metronomeState.beatsPerBar,
          subdiv: metronomeState.subdiv,
          accentFirst: !!metronomeState.accentFirst,
          silentVisual: !!metronomeState.silentVisual,
          visualFlash: metronomeState.visualFlash !== false,
          vibrateFirst: !!metronomeState.vibrateFirst
        };
        if (typeof touchSong === 'function') touchSong(song);
        if (_metroSongSaveTimer) clearTimeout(_metroSongSaveTimer);
        _metroSongSaveTimer = setTimeout(() => {
          _metroSongSaveTimer = null;
          if (typeof saveData === 'function') saveData();
          if (typeof renderReaderSongMetaBar === 'function') renderReaderSongMetaBar(song);
        }, 350);
      }

      function saveMetronomePrefs(skipSongSave) {
        try {
          localStorage.setItem(METRO_PREFS_KEY, JSON.stringify({
            bpm: metronomeState.bpm,
            beatsPerBar: metronomeState.beatsPerBar,
            subdiv: metronomeState.subdiv,
            accentFirst: metronomeState.accentFirst,
            silentVisual: metronomeState.silentVisual,
            visualFlash: metronomeState.visualFlash !== false,
            autoSyncSongBpm: metronomeState.autoSyncSongBpm !== false,
            vibrateFirst: metronomeState.vibrateFirst,
            showInReader: !!metronomeState.showInReader
          }));
        } catch (e) {}
        if (skipSongSave !== true) saveMetronomeConfigToCurrentSong();
      }

      function getMetronomeTempoLabel(bpm) {
        if (bpm < 56) return 'Largo';
        if (bpm < 72) return 'Adagio';
        if (bpm < 96) return 'Andante';
        if (bpm < 116) return 'Moderato';
        if (bpm < 144) return 'Allegro';
        if (bpm < 176) return 'Vivace';
        return 'Presto';
      }

      function bpmToSuggestedScrollSpeed(bpm) {
        if (typeof isScrollSuggestionEnabled === 'function' && isScrollSuggestionEnabled() && typeof computeSuggestedScrollSpeed === 'function') {
          const res = computeSuggestedScrollSpeed();
          if (res && Number.isFinite(res.pct)) return res.pct;
        }
        const b = Math.max(30, Math.min(240, Number(bpm) || 100));
        return Math.max(12, Math.min(80, Math.round(14 + ((b - 50) / 150) * 52)));
      }

      function renderMetronomeBeatsDots() {
        const row = $('metro-beats-row');
        if (!row) return;
        const n = metronomeState.beatsPerBar;
        let html = '';
        for (let i = 0; i < n; i++) {
          html += `<span class="metro-beat-dot ${i === 0 ? 'is-first' : ''}" data-metro-dot="${i}"></span>`;
        }
        row.innerHTML = html;
      }

      function isMetronomePillActive() {
        return !!metronomeState.running;
      }

      function setMetronomeShowInReader(enabled) {
        const on = !!enabled;
        metronomeState.showInReader = on;
        if (!on && metronomeState.running) {
          stopMetronome();
        }
        saveMetronomePrefs();
        syncMetronomeReaderBars();
        if (typeof syncAdjustPop === 'function') syncAdjustPop();
      }

      function foldMetronomePillToIcon() {
        if (metronomeState.running) stopMetronome();
        syncMetronomeReaderBars();
      }

      function syncMetronomeReaderBars() {
        const running = !!metronomeState.running;
        const showPill = isMetronomePillActive();
        const readerView = $('reader-view');
        const readerOpen = !!(readerView && !readerView.classList.contains('view-hidden'));
        const inDirectEdit = !!(typeof state !== 'undefined' && state.directEditMode);
        const menuPopIds = ['adjust-pop', 'adjust-scope-pop', 'font-pop', 'restore-confirm-pop'];
        const menuPopOpen = menuPopIds.some(pid => {
          const pEl = $(pid);
          return !!(pEl && !pEl.classList.contains('view-hidden') && !pEl.classList.contains('is-closing'));
        });
        const drawerEl = $('side-drawer');
        const drawerOpen = !!(drawerEl && drawerEl.classList.contains('open'));
        const hideForMenu = menuPopOpen || drawerOpen;
        const floatingDock = $('floating-controls-dock');
        const floatingDockVisible = !!(floatingDock && floatingDock.classList.contains('visible'));
        const inStageReader = !!(typeof state !== 'undefined' && state.stageMode);
        const inlineMiniMetroActive = readerOpen && !inDirectEdit && !inStageReader && floatingDockVisible && !hideForMenu && !!metronomeState.showInReader;
        const showFab = readerOpen && !inDirectEdit && !!metronomeState.showInReader && !showPill && !metronomeState.open && !hideForMenu && !inlineMiniMetroActive;

        const fab = $('btn-reader-metro-fab');
        if (fab) {
          fab.classList.toggle('view-hidden', !showFab);
          const dockCollapsed = !!($('reader-controls') && $('reader-controls').classList.contains('collapsed'));
          const activePopIds = ['scroll-pop', 'key-pop', 'capo-pop', 'adjust-pop', 'adjust-scope-pop', 'font-pop', 'restore-confirm-pop'];
          let activePop = null;
          for (const pid of activePopIds) {
            const pEl = $(pid);
            if (pEl && !pEl.classList.contains('view-hidden') && !pEl.classList.contains('is-closing')) {
              activePop = pEl;
              break;
            }
          }
          const anyPopOpen = !!activePop;

          fab.classList.toggle('is-above-scroll', anyPopOpen);
          fab.classList.toggle('is-above-compact', !anyPopOpen && floatingDockVisible);
          fab.classList.toggle('is-low', dockCollapsed && !anyPopOpen && !floatingDockVisible);

          if (showFab && anyPopOpen && activePop) {
            const activePopId = activePop.id;
            const updateAbovePopPos = () => {
              const ap = $(activePopId);
              const f = $('btn-reader-metro-fab');
              if (!ap || !f || ap.classList.contains('view-hidden') || ap.classList.contains('is-closing')) return;
              const rect = ap.getBoundingClientRect();
              const hasTopAnchor = !!ap.style.top;
              let desiredBottom;
              if (hasTopAnchor && rect.height > 0) {
                desiredBottom = Math.round(window.innerHeight - rect.top + 10);
              } else {
                const popBottom = parseFloat(ap.style.bottom) || parseFloat(window.getComputedStyle(ap).bottom) || 18;
                const popH = ap.offsetHeight || Math.round(rect.height) || 110;
                desiredBottom = Math.round(popBottom + popH + 10);
              }
              const maxBottom = Math.max(96, window.innerHeight - 90);
              f.style.bottom = Math.min(maxBottom, Math.max(96, desiredBottom)) + 'px';
            };
            updateAbovePopPos();
            requestAnimationFrame(updateAbovePopPos);
          } else if (showFab && !anyPopOpen && floatingDockVisible && floatingDock) {
            const updateAboveCompactPos = () => {
              const fd = $('floating-controls-dock');
              const f = $('btn-reader-metro-fab');
              if (!fd || !f || !fd.classList.contains('visible')) return;
              const hasOpenPop = activePopIds.some(pid => {
                const pEl = $(pid);
                return !!(pEl && !pEl.classList.contains('view-hidden') && !pEl.classList.contains('is-closing'));
              });
              if (hasOpenPop) return;
              const mainRow = fd.querySelector('.floating-dock-main-row') || fd;
              const items = Array.from(mainRow.children).filter(el => el.offsetParent !== null && !el.classList.contains('view-hidden'));
              let overlapTop = Infinity;
              const fabRightEdge = 68;
              items.forEach(el => {
                const r = el.getBoundingClientRect();
                if (r.width <= 0 || r.height <= 0) return;
                if (r.left < fabRightEdge && r.top < overlapTop) {
                  overlapTop = r.top;
                }
              });
              if (overlapTop < Infinity) {
                f.classList.add('is-above-compact');
                f.classList.remove('is-low');
                f.style.bottom = Math.max(62, Math.round(window.innerHeight - overlapTop + 10)) + 'px';
              } else {
                f.classList.remove('is-above-compact');
                f.classList.add('is-low');
                f.style.bottom = '';
              }
            };
            updateAboveCompactPos();
            requestAnimationFrame(updateAboveCompactPos);
          } else {
            fab.style.bottom = '';
          }
        }
        if (readerView) {
          readerView.classList.toggle('has-metro-fab', showFab);
        }

        const bpm = metronomeState.bpm || 100;
        const sigLabel = metronomeState.beatsPerBar === 6 ? '6/8' : `${metronomeState.beatsPerBar}/4`;
        const playSvg = running
          ? '<svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>'
          : '<svg viewBox="0 0 24 24" width="13" height="13" fill="currentColor" aria-hidden="true"><polygon points="7 5 19 12 7 19 7 5"/></svg>';
        const modeIco = metronomeState.silentVisual
          ? (metronomeState.vibrateFirst
              ? '<svg class="ico-svg ico-svg-sm" style="width:12px;height:12px;" viewBox="0 0 24 24"><rect x="6" y="3" width="12" height="18" rx="2"/><path d="M2 8v8"/><path d="M22 8v8"/></svg>'
              : '<svg class="ico-svg ico-svg-sm" style="width:12px;height:12px;" viewBox="0 0 24 24"><path d="M11 5 6 9H2v6h4l5 4V5Z"/><line x1="22" y1="9" x2="16" y2="15"/><line x1="16" y1="9" x2="22" y2="15"/></svg>')
          : '<svg class="ico-svg ico-svg-sm" style="width:12px;height:12px;" viewBox="0 0 24 24"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>';

        const miniPill = $('reader-metro-mini-pill');
        if (miniPill) {
          const showMiniPill = inlineMiniMetroActive || (inStageReader && showPill && !hideForMenu);
          miniPill.classList.toggle('view-hidden', !showMiniPill);
        }
        const scrollMetroRow = $('scroll-pop-metro-row');
        if (scrollMetroRow) scrollMetroRow.classList.toggle('view-hidden', !showPill);
        ['reader-metro-open-pill', 'reader-metro-mini-pill', 'scroll-pop-metro-row'].forEach(id => {
          const el = $(id);
          if (!el) return;
          el.classList.toggle('is-running', running);
          if (!running) el.classList.remove('is-beat-accent', 'is-beat-pulse');
        });
        if (typeof updateFloatingActionRowVisibility === 'function') {
          updateFloatingActionRowVisibility();
        } else {
          const openRow = $('reader-metro-open-row');
          if (openRow) openRow.classList.toggle('view-hidden', !showPill || hideForMenu);
        }
        if (hideForMenu) {
          const openRow = $('reader-metro-open-row');
          if (openRow) openRow.classList.add('view-hidden');
          if (miniPill) miniPill.classList.add('view-hidden');
        }
        document.querySelectorAll('[data-metro-bpm-text]').forEach(el => {
          const compact = !!el.closest('.is-compact, .stage-side-metro-vertical');
          el.textContent = compact ? `${bpm}` : `${bpm} BPM`;
        });
        document.querySelectorAll('[data-metro-sig-text]').forEach(el => {
          el.textContent = sigLabel;
        });
        document.querySelectorAll('[data-metro-mode-ico]').forEach(el => {
          el.innerHTML = running ? modeIco : '';
        });
        ['btn-reader-metro-open-toggle', 'btn-reader-metro-mini-toggle', 'btn-scroll-metro-toggle', 'btn-stage-side-metro-toggle'].forEach(id => {
          const b = $(id);
          if (!b) return;
          b.innerHTML = playSvg;
          b.classList.toggle('is-running', running);
          b.setAttribute('aria-label', running ? 'Parar metrônomo' : 'Iniciar metrônomo');
          b.title = running ? 'Parar metrônomo' : 'Iniciar metrônomo';
        });
        const stageCoreBtn = $('btn-stage-side-metro');
        if (stageCoreBtn) {
          stageCoreBtn.classList.toggle('is-running', running);
          if (!running) stageCoreBtn.classList.remove('is-beat-flash', 'is-beat-accent');
        }
        const stageSoundBtn = $('btn-stage-side-metro-sound');
        if (stageSoundBtn) {
          const soundOn = !metronomeState.silentVisual;
          stageSoundBtn.classList.toggle('is-on', soundOn);
          stageSoundBtn.setAttribute('aria-pressed', soundOn ? 'true' : 'false');
          stageSoundBtn.title = soundOn ? 'Som ligado (clique para silenciar)' : 'Som desligado (clique para ativar)';
          stageSoundBtn.innerHTML = soundOn
            ? '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>'
            : '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>';
        }
        const stageAutoBpmBtn = $('btn-stage-side-metro-autobpm');
        if (stageAutoBpmBtn) {
          const autoOn = metronomeState.autoSyncSongBpm !== false;
          stageAutoBpmBtn.classList.toggle('is-on', autoOn);
          stageAutoBpmBtn.setAttribute('aria-pressed', autoOn ? 'true' : 'false');
          stageAutoBpmBtn.title = autoOn ? 'Ajuste automático para o BPM da música ligado' : 'Ajuste automático para o BPM da música desligado';
        }
        const stageVisualBtn = $('btn-stage-side-metro-visual');
        if (stageVisualBtn) {
          const visOn = metronomeState.visualFlash !== false;
          stageVisualBtn.classList.toggle('is-on', visOn);
          stageVisualBtn.setAttribute('aria-pressed', visOn ? 'true' : 'false');
          stageVisualBtn.title = visOn ? 'Pulso visual ligado (clique para desligar)' : 'Pulso visual desligado (clique para ativar)';
          stageVisualBtn.innerHTML = visOn
            ? '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>'
            : '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c6.5 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3.5 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><line x1="2" y1="2" x2="22" y2="22"/></svg>';
        }
        const homeDot = $('home-metro-live-dot');
        if (homeDot) homeDot.classList.toggle('view-hidden', !running);
        if (typeof syncHomeQuickToolsUI === 'function') syncHomeQuickToolsUI();
        if (!running) {
          document.querySelectorAll('[data-metro-led]').forEach(led => {
            led.classList.remove('is-accent', 'is-tick');
          });
        }
      }

      function syncMetronomeWithCurrentSong(song) {
        if (!song) {
          syncMetronomeReaderBars();
          return;
        }
        const prevBpm = metronomeState.bpm;
        loadMetronomePrefs();
        if (song.metroCfg && typeof song.metroCfg === 'object') {
          const mc = song.metroCfg;
          if ([2, 3, 4, 6].includes(Number(mc.beatsPerBar))) metronomeState.beatsPerBar = Number(mc.beatsPerBar);
          if ([1, 2].includes(Number(mc.subdiv))) metronomeState.subdiv = Number(mc.subdiv);
          if (typeof mc.accentFirst === 'boolean') metronomeState.accentFirst = mc.accentFirst;
          if (typeof mc.silentVisual === 'boolean') metronomeState.silentVisual = mc.silentVisual;
          if (typeof mc.visualFlash === 'boolean') metronomeState.visualFlash = mc.visualFlash;
          if (typeof mc.vibrateFirst === 'boolean') metronomeState.vibrateFirst = mc.vibrateFirst;
        }
        if (metronomeState.autoSyncSongBpm !== false) {
          const sb = getSongBpm(song);
          if (sb >= 30 && sb <= 240) {
            metronomeState.bpm = sb;
          }
        } else {
          metronomeState.bpm = prevBpm;
        }
        renderMetronomeBeatsDots();
        syncMetronomeUI();
      }

      function syncMetronomeUI() {
        const bpmEl = $('metro-bpm-val');
        const nameEl = $('metro-tempo-name');
        const sliderEl = $('metro-bpm-slider');
        const cardEl = $('metro-card');
        const playLbl = $('metro-play-label');
        const playIco = $('metro-play-ico');
        const silentBtn = $('btn-metro-silent');
        const accChk = $('metro-accent-toggle');
        const vibChk = $('metro-vibrate-toggle');
        const songBar = $('metro-song-bar');
        const subEl = $('metro-song-subtitle');

        if (bpmEl) bpmEl.textContent = String(metronomeState.bpm);
        if (nameEl) nameEl.textContent = getMetronomeTempoLabel(metronomeState.bpm);
        if (sliderEl) sliderEl.value = String(metronomeState.bpm);
        if (cardEl) cardEl.classList.toggle('is-silent', !!metronomeState.silentVisual);

        if (playLbl) playLbl.textContent = metronomeState.running ? 'Parar' : 'Iniciar';
        if (playIco) {
          playIco.innerHTML = metronomeState.running
            ? '<rect x="6" y="6" width="12" height="12" rx="2"/>'
            : '<polygon points="6 4 20 12 6 20 6 4"/>';
        }
        if (silentBtn) {
          silentBtn.classList.toggle('is-active', !!metronomeState.silentVisual);
          silentBtn.setAttribute('aria-pressed', metronomeState.silentVisual ? 'true' : 'false');
        }
        if (accChk) accChk.checked = !!metronomeState.accentFirst;
        if (vibChk) vibChk.checked = !!metronomeState.vibrateFirst;

        document.querySelectorAll('[data-metro-sig]').forEach(btn => {
          btn.classList.toggle('active', Number(btn.dataset.metroSig) === metronomeState.beatsPerBar);
        });
        document.querySelectorAll('[data-metro-subdiv]').forEach(btn => {
          btn.classList.toggle('active', Number(btn.dataset.metroSubdiv) === metronomeState.subdiv);
        });

        const readerOpen = !!($('reader-view') && !$('reader-view').classList.contains('view-hidden'));
        const curSong = readerOpen && state.currentSongId ? state.songs.find(s => s.id === state.currentSongId) : null;
        if (songBar) songBar.classList.toggle('view-hidden', !curSong);
        if (subEl) {
          subEl.textContent = curSong
            ? `${curSong.title}${curSong.bpm ? ` · salvo ${curSong.bpm} BPM` : ''} · continua tocando ao fechar`
            : 'Pulso preciso com Tap Tempo';
        }
        syncMetronomeReaderBars();
      }

      function setMetronomeBpm(nextBpm) {
        const clamped = Math.max(30, Math.min(240, Math.round(Number(nextBpm) || 100)));
        metronomeState.bpm = clamped;
        saveMetronomePrefs();
        syncMetronomeUI();
      }

      function scheduleMetronomeSound(time, isFirstBeat, isSubdiv) {
        if (metronomeState.silentVisual || !metronomeState.audioCtx) return;
        const ctx = metronomeState.audioCtx;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const freq = isSubdiv ? 660 : (isFirstBeat && metronomeState.accentFirst ? 1280 : 880);
        const vol = isSubdiv ? 0.12 : (isFirstBeat && metronomeState.accentFirst ? 0.36 : 0.24);
        osc.type = isSubdiv ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(freq, time);
        gain.gain.setValueAtTime(0.0001, time);
        gain.gain.linearRampToValueAtTime(vol, time + 0.004);
        gain.gain.exponentialRampToValueAtTime(0.0005, time + 0.045);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(time);
        osc.stop(time + 0.05);
      }

      function triggerMetronomeVisualBeat(beatIdx, isFirstBeat, isSubdiv) {
        if (!metronomeState.running) return;
        if (!isSubdiv) {
          // 1. Modal do metrônomo (se estiver aberto)
          const card = $('metro-card');
          if (metronomeState.open) {
            document.querySelectorAll('#metro-beats-row [data-metro-dot]').forEach(dot => {
              dot.classList.toggle('is-active', Number(dot.dataset.metroDot) === beatIdx);
            });
            if (card) {
              card.classList.remove('is-pulse-accent', 'is-pulse-beat');
              void card.offsetWidth;
              card.classList.add(isFirstBeat ? 'is-pulse-accent' : 'is-pulse-beat');
              const tid = setTimeout(() => {
                if (card) card.classList.remove('is-pulse-accent', 'is-pulse-beat');
              }, 105);
              metronomeState.pulseTimers.push(tid);
            }
          }

          // 2. Pílulas vivas nos controles abertos, card de rolagem e controles compactos
          const leds = document.querySelectorAll('[data-metro-led]');
          const pills = ['reader-metro-open-pill', 'reader-metro-mini-pill', 'scroll-pop-metro-row']
            .map(id => $(id))
            .filter(Boolean);
          leds.forEach(led => {
            led.classList.remove('is-accent', 'is-tick');
            void led.offsetWidth;
            led.classList.add(isFirstBeat ? 'is-accent' : 'is-tick');
          });
          pills.forEach(p => {
            p.classList.remove('is-beat-accent', 'is-beat-pulse');
            void p.offsetWidth;
            p.classList.add(isFirstBeat ? 'is-beat-accent' : 'is-beat-pulse');
          });
          const stageCoreBtn = $('btn-stage-side-metro');
          const stageFlashOn = metronomeState.visualFlash !== false;
          if (stageCoreBtn && stageFlashOn) {
            stageCoreBtn.classList.remove('is-beat-flash', 'is-beat-accent');
            void stageCoreBtn.offsetWidth;
            stageCoreBtn.classList.add(isFirstBeat ? 'is-beat-accent' : 'is-beat-flash');
          }
          const ledTid = setTimeout(() => {
            leds.forEach(led => led.classList.remove('is-accent', 'is-tick'));
            pills.forEach(p => p.classList.remove('is-beat-accent', 'is-beat-pulse'));
            if (stageCoreBtn) stageCoreBtn.classList.remove('is-beat-flash', 'is-beat-accent');
          }, 120);
          metronomeState.pulseTimers.push(ledTid);

          // 3. Vibração no pulso (forte no tempo 1, suave nos demais tempos)
          if (metronomeState.vibrateFirst && typeof cmHaptic === 'function') {
            cmHaptic(isFirstBeat ? 28 : 11);
          }
        }
      }

      function metronomeScheduler() {
        if (!metronomeState.running || !metronomeState.audioCtx) return;
        const ctx = metronomeState.audioCtx;
        if (ctx.state === 'suspended') {
          ctx.resume().catch(() => {});
        }
        // Proteção contra rajada de cliques se a aba ficou em segundo plano
        if (metronomeState.nextNoteTime < ctx.currentTime - 0.15) {
          metronomeState.nextNoteTime = ctx.currentTime + 0.03;
        }
        const lookahead = 0.12;
        while (metronomeState.nextNoteTime < ctx.currentTime + lookahead) {
          const step = metronomeState.currentStep;
          const subdiv = metronomeState.subdiv;
          const totalSteps = metronomeState.beatsPerBar * subdiv;
          const isSubdiv = (step % subdiv) !== 0;
          const beatIdx = Math.floor(step / subdiv);
          const isFirst = !isSubdiv && beatIdx === 0;
          const noteTime = metronomeState.nextNoteTime;

          scheduleMetronomeSound(noteTime, isFirst, isSubdiv);
          const delayMs = Math.max(0, Math.round((noteTime - ctx.currentTime) * 1000));
          const tid = setTimeout(() => triggerMetronomeVisualBeat(beatIdx, isFirst, isSubdiv), delayMs);
          metronomeState.pulseTimers.push(tid);

          const secPerBeat = 60.0 / metronomeState.bpm;
          metronomeState.nextNoteTime += secPerBeat / subdiv;
          metronomeState.currentStep = (step + 1) % totalSteps;
        }
      }

      function startMetronome() {
        try {
          const Ctx = window.AudioContext || window.webkitAudioContext;
          if (!Ctx) return;
          if (!metronomeState.audioCtx || metronomeState.audioCtx.state === 'closed') {
            metronomeState.audioCtx = new Ctx();
          }
          if (metronomeState.audioCtx.state === 'suspended') {
            metronomeState.audioCtx.resume().catch(() => {});
          }
        } catch (e) {
          return;
        }
        metronomeState.running = true;
        metronomeState.currentStep = 0;
        metronomeState.nextNoteTime = metronomeState.audioCtx.currentTime + 0.035;
        if (metronomeState.timerId) clearInterval(metronomeState.timerId);
        metronomeState.timerId = setInterval(metronomeScheduler, 25);
        metronomeScheduler();
        if (typeof syncStageWakeLock === 'function') syncStageWakeLock();
        syncMetronomeUI();
      }

      function stopMetronome() {
        metronomeState.running = false;
        if (metronomeState.timerId) {
          clearInterval(metronomeState.timerId);
          metronomeState.timerId = null;
        }
        while (metronomeState.pulseTimers.length) {
          clearTimeout(metronomeState.pulseTimers.pop());
        }
        document.querySelectorAll('#metro-beats-row [data-metro-dot]').forEach(d => d.classList.remove('is-active'));
        if ($('metro-card')) $('metro-card').classList.remove('is-pulse-accent', 'is-pulse-beat');
        if (typeof syncStageWakeLock === 'function') syncStageWakeLock();
        syncMetronomeUI();
      }

      function toggleMetronomeRunning() {
        if (metronomeState.running) stopMetronome();
        else startMetronome();
      }

      function handleMetronomeTap() {
        const now = performance.now();
        if (typeof cmHaptic === 'function') cmHaptic(6);
        if (metronomeState.tapTimes.length && now - metronomeState.tapTimes[metronomeState.tapTimes.length - 1] > 2200) {
          metronomeState.tapTimes = [];
        }
        metronomeState.tapTimes.push(now);
        if (metronomeState.tapTimes.length > 6) metronomeState.tapTimes.shift();
        if (metronomeState.tapTimes.length >= 2) {
          let sum = 0;
          for (let i = 1; i < metronomeState.tapTimes.length; i++) {
            sum += metronomeState.tapTimes[i] - metronomeState.tapTimes[i - 1];
          }
          const avgMs = sum / (metronomeState.tapTimes.length - 1);
          if (avgMs > 180) {
            setMetronomeBpm(Math.round(60000 / avgMs));
          }
        }
      }

      function openMetronomeView(initialBpm) {
        if (metronomeState.open && !Number.isFinite(Number(initialBpm))) {
          closeMetronomeView();
          return;
        }
        if (tunerState.open) {
          if (typeof markNavReplace === 'function') markNavReplace('tuner');
          closeTunerView(true);
        }
        if (!metronomeState.running) loadMetronomePrefs();
        const readerOpen = !!($('reader-view') && !$('reader-view').classList.contains('view-hidden'));
        const curSong = readerOpen && state.currentSongId ? state.songs.find(s => s.id === state.currentSongId) : null;
        if (Number.isFinite(Number(initialBpm)) && Number(initialBpm) >= 30) {
          metronomeState.bpm = Math.max(30, Math.min(240, Math.round(Number(initialBpm))));
        } else if (!metronomeState.running && curSong && Number.isFinite(Number(curSong.bpm)) && Number(curSong.bpm) >= 30) {
          metronomeState.bpm = Math.max(30, Math.min(240, Math.round(Number(curSong.bpm))));
        }
        const mv = $('metronome-view');
        if (typeof cancelHideAnim === 'function') cancelHideAnim(mv);
        if (mv) {
          mv.classList.toggle('is-above-reader', readerOpen);
          mv.classList.remove('view-hidden');
        }
        const wasOpen = !!metronomeState.open;
        metronomeState.open = true;
        metronomeState.tapTimes = [];
        if ($('btn-home-metronome')) $('btn-home-metronome').classList.add('active');
        renderMetronomeBeatsDots();
        syncMetronomeUI();
        if (!wasOpen && typeof pushNav === 'function') pushNav('metronome');
      }

      function closeMetronomeView(skipHistory, shouldStop) {
        if (shouldStop === true && metronomeState.running) {
          stopMetronome();
        }
        if (!metronomeState.open) {
          syncMetronomeReaderBars();
          return;
        }
        metronomeState.open = false;
        if ($('btn-home-metronome')) $('btn-home-metronome').classList.remove('active');
        const mv = $('metronome-view');
        if (typeof hideWithAnim === 'function') {
          hideWithAnim(mv, 170, () => {
            if (mv) mv.classList.remove('is-above-reader');
          });
        } else if (mv) {
          mv.classList.add('view-hidden');
          mv.classList.remove('is-above-reader');
        }
        syncMetronomeReaderBars();
        if (skipHistory !== true && typeof popNav === 'function') popNav('metronome');
      }

      function initMetronomeListeners() {
        loadMetronomePrefs();
        syncMetronomeReaderBars();
        if ($('btn-metro-minimize')) $('btn-metro-minimize').addEventListener('click', () => closeMetronomeView());
        if ($('btn-metro-close')) $('btn-metro-close').addEventListener('click', () => closeMetronomeView());
        if ($('btn-reader-metro-fab')) {
          $('btn-reader-metro-fab').addEventListener('click', (e) => {
            e.stopPropagation();
            openMetronomeView();
          });
        }
        ['btn-reader-metro-open-fold', 'btn-reader-metro-mini-fold', 'btn-scroll-metro-fold'].forEach(id => {
          const btn = $(id);
          if (!btn) return;
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            foldMetronomePillToIcon();
          });
        });
        if ($('metronome-view')) {
          $('metronome-view').addEventListener('click', (e) => {
            if (e.target === $('metronome-view')) closeMetronomeView();
          });
        }
        // Controles vivos do metrônomo no leitor (controles abertos, card de rolagem e controles compactos)
        ['btn-reader-metro-open-cfg', 'btn-reader-metro-mini-cfg', 'btn-scroll-metro-cfg'].forEach(id => {
          const el = $(id);
          if (!el) return;
          el.addEventListener('click', (e) => {
            e.stopPropagation();
            openMetronomeView();
          });
        });
        ['btn-reader-metro-open-toggle', 'btn-reader-metro-mini-toggle', 'btn-scroll-metro-toggle'].forEach(id => {
          const el = $(id);
          if (!el) return;
          el.addEventListener('click', (e) => {
            e.stopPropagation();
            toggleMetronomeRunning();
          });
        });
        if ($('metro-bpm-slider')) {
          $('metro-bpm-slider').addEventListener('input', (e) => setMetronomeBpm(e.target.value));
        }
        if ($('btn-metro-dec5')) $('btn-metro-dec5').addEventListener('click', () => setMetronomeBpm(metronomeState.bpm - 5));
        if ($('btn-metro-dec1')) $('btn-metro-dec1').addEventListener('click', () => setMetronomeBpm(metronomeState.bpm - 1));
        if ($('btn-metro-inc1')) $('btn-metro-inc1').addEventListener('click', () => setMetronomeBpm(metronomeState.bpm + 1));
        if ($('btn-metro-inc5')) $('btn-metro-inc5').addEventListener('click', () => setMetronomeBpm(metronomeState.bpm + 5));
        if ($('btn-metro-tap')) $('btn-metro-tap').addEventListener('click', handleMetronomeTap);
        if ($('btn-metro-toggle')) {
          $('btn-metro-toggle').addEventListener('click', () => toggleMetronomeRunning());
        }
        if ($('btn-metro-silent')) {
          $('btn-metro-silent').addEventListener('click', () => {
            metronomeState.silentVisual = !metronomeState.silentVisual;
            saveMetronomePrefs();
            syncMetronomeUI();
          });
        }
        if ($('metro-accent-toggle')) {
          $('metro-accent-toggle').addEventListener('change', (e) => {
            metronomeState.accentFirst = !!e.target.checked;
            saveMetronomePrefs();
          });
        }
        if ($('metro-vibrate-toggle')) {
          $('metro-vibrate-toggle').addEventListener('change', (e) => {
            metronomeState.vibrateFirst = !!e.target.checked;
            saveMetronomePrefs();
            syncMetronomeUI();
          });
        }
        document.querySelectorAll('[data-metro-sig]').forEach(btn => {
          btn.addEventListener('click', () => {
            const nextSig = Number(btn.dataset.metroSig) || 4;
            metronomeState.beatsPerBar = nextSig;
            metronomeState.currentStep = 0;
            saveMetronomePrefs();
            renderMetronomeBeatsDots();
            syncMetronomeUI();
          });
        });
        document.querySelectorAll('[data-metro-subdiv]').forEach(btn => {
          btn.addEventListener('click', () => {
            metronomeState.subdiv = Number(btn.dataset.metroSubdiv) === 2 ? 2 : 1;
            metronomeState.currentStep = 0;
            saveMetronomePrefs();
            syncMetronomeUI();
          });
        });
        if ($('btn-metro-save-bpm')) {
          $('btn-metro-save-bpm').addEventListener('click', () => {
            const song = state.currentSongId ? state.songs.find(s => s.id === state.currentSongId) : null;
            if (!song) return;
            song.bpm = metronomeState.bpm;
            if (typeof touchSong === 'function') touchSong(song);
            saveData();
            if (typeof renderReaderSongMetaBar === 'function') renderReaderSongMetaBar(song);
            syncMetronomeUI();
            showToast(`${song.bpm} BPM salvo na cifra`, 'success');
          });
        }
        if ($('btn-metro-sync-scroll')) {
          $('btn-metro-sync-scroll').addEventListener('click', () => {
            const suggested = bpmToSuggestedScrollSpeed(metronomeState.bpm);
            if (typeof setScrollSpeed === 'function') setScrollSpeed(suggested);
            showToast(`Velocidade da rolagem ajustada para ${suggested}%`, 'success');
          });
        }
      }
