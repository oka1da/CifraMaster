/*
 * Busca por voz: injeta um botão de microfone em todas as barras de pesquisa.
 * - APK (Capacitor): plugin nativo NativeSpeech (online com internet, offline sem internet).
 * - Navegador/PWA: Web Speech API quando disponível.
 */
(function () {
  'use strict';

  const MIC_SVG =
    '<svg class="ico-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<rect x="9" y="2.5" width="6" height="11" rx="3"/>' +
    '<path d="M5 10.5a7 7 0 0 0 14 0"/>' +
    '<path d="M12 17.5V21"/>' +
    '</svg>';

  const SELECTOR = 'input[type="search"]';
  const LANG = 'pt-BR';

  function getNativePlugin() {
    const cap = window.Capacitor;
    return cap && cap.Plugins && cap.Plugins.NativeSpeech ? cap.Plugins.NativeSpeech : null;
  }

  function getWebRecognitionCtor() {
    return window.SpeechRecognition || window.webkitSpeechRecognition || null;
  }

  function isSupported() {
    return !!(getNativePlugin() || getWebRecognitionCtor());
  }

  function toast(msg) {
    if (typeof showToast === 'function') showToast(msg);
  }

  function setInputValue(input, value, fire) {
    if (input.value !== value) input.value = value;
    if (fire) input.dispatchEvent(new Event('input', { bubbles: true }));
  }

  // Sessão de voz única: só um microfone ouve por vez.
  let session = null;

  function endSession(btn) {
    if (!session || (btn && session.btn !== btn)) return;
    const { btn: b, input, placeholder } = session;
    b.classList.remove('is-listening');
    b.setAttribute('aria-pressed', 'false');
    b.setAttribute('aria-label', 'Pesquisar por voz');
    b.title = 'Pesquisar por voz';
    input.placeholder = placeholder;
    session.cleanup();
    session = null;
  }

  function finish(btn, input, text) {
    const clean = String(text || '').trim();
    endSession(btn);
    if (!clean) return;
    setInputValue(input, clean, true);
    try { input.focus({ preventScroll: true }); } catch (_) { input.focus(); }
  }

  function describeError(code, offline) {
    switch (code) {
      case 'permission-denied':
      case 'not-allowed':
        return 'Permita o acesso ao microfone para pesquisar por voz.';
      case 'language-unavailable':
        return offline
          ? 'Baixe o idioma Português nas configurações de voz do Android para usar offline.'
          : 'Idioma de voz indisponível neste aparelho.';
      case 'network':
        return 'Sem conexão para reconhecer a voz.';
      case 'no-speech':
        return 'Não entendi. Tente falar novamente.';
      case 'unavailable':
        return 'Reconhecimento de voz indisponível neste aparelho.';
      default:
        return 'Não foi possível reconhecer a voz.';
    }
  }

  async function startNative(plugin, btn, input) {
    const listeners = [];
    const cleanup = () => listeners.forEach(h => { try { h.remove(); } catch (_) {} });
    session.cleanup = cleanup;
    listeners.push(await plugin.addListener('partial', (e) => {
      if (session && session.btn === btn && e && e.text) setInputValue(input, e.text, false);
    }));
    let offline = navigator.onLine === false;
    const run = () => plugin.start({ language: LANG, preferOffline: offline });
    try {
      let res;
      try {
        res = await run();
      } catch (err) {
        // Sem rede de fato (ex.: Wi-Fi sem internet): tenta o reconhecimento no aparelho.
        if (err && err.code === 'network' && !offline) {
          offline = true;
          res = await run();
        } else {
          throw err;
        }
      }
      if (session && session.btn === btn) finish(btn, input, res && res.text);
    } catch (err) {
      if (!(session && session.btn === btn)) return;
      const code = err && err.code;
      endSession(btn);
      if (code !== 'cancelled') toast(describeError(code, offline));
    }
  }

  function startWeb(Ctor, btn, input) {
    const rec = new Ctor();
    rec.lang = LANG;
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = 1;
    if (navigator.onLine === false && 'processLocally' in rec) rec.processLocally = true;
    let finalText = '';
    let failed = false;
    session.cleanup = () => { try { rec.abort(); } catch (_) {} };
    session.stop = () => { try { rec.stop(); } catch (_) {} };
    rec.onresult = (e) => {
      let text = '';
      for (let i = 0; i < e.results.length; i++) text += e.results[i][0].transcript;
      finalText = text;
      if (session && session.btn === btn) setInputValue(input, text, false);
    };
    rec.onerror = (e) => {
      failed = true;
      if (!(session && session.btn === btn)) return;
      endSession(btn);
      if (e.error !== 'aborted') toast(describeError(e.error, navigator.onLine === false));
    };
    rec.onend = () => {
      if (failed || !(session && session.btn === btn)) return;
      finish(btn, input, finalText);
    };
    try {
      rec.start();
    } catch (_) {
      endSession(btn);
      toast(describeError('error'));
    }
  }

  async function toggle(btn, input) {
    if (session && session.btn === btn) {
      const plugin = getNativePlugin();
      if (plugin) { try { plugin.stop(); } catch (_) {} }
      else if (session.stop) session.stop();
      return;
    }
    if (session) {
      const plugin = getNativePlugin();
      if (plugin) { try { plugin.cancel(); } catch (_) {} }
      endSession();
    }
    if (typeof cmHaptic === 'function') cmHaptic(8);
    session = { btn, input, placeholder: input.placeholder, cleanup() {}, stop: null };
    btn.classList.add('is-listening');
    btn.setAttribute('aria-pressed', 'true');
    btn.setAttribute('aria-label', 'Parar de ouvir');
    btn.title = 'Parar de ouvir';
    input.placeholder = 'Ouvindo…';
    const plugin = getNativePlugin();
    if (plugin) {
      await startNative(plugin, btn, input);
    } else {
      startWeb(getWebRecognitionCtor(), btn, input);
    }
  }

  function buildButton(input) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'cm-voice-btn';
    btn.title = 'Pesquisar por voz';
    btn.setAttribute('aria-label', 'Pesquisar por voz');
    btn.setAttribute('aria-pressed', 'false');
    btn.innerHTML = MIC_SVG;
    // Evita abrir/fechar a busca ou tirar o foco do campo ao tocar no microfone.
    btn.addEventListener('pointerdown', (e) => e.stopPropagation());
    btn.addEventListener('mousedown', (e) => e.preventDefault());
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      toggle(btn, input);
    });
    return btn;
  }

  function enhance(input) {
    if (input.dataset.voiceBound || input.closest('.cm-voice-wrap')) return;
    input.dataset.voiceBound = '1';
    const parent = input.parentElement;
    if (!parent) return;
    const btn = buildButton(input);
    const cs = getComputedStyle(parent);
    const isRowFlex = cs.display.includes('flex') && !cs.flexDirection.startsWith('column');
    if (isRowFlex) {
      btn.classList.add('is-inline');
      input.insertAdjacentElement('afterend', btn);
    } else {
      const wrap = document.createElement('span');
      wrap.className = 'cm-voice-wrap';
      parent.insertBefore(wrap, input);
      wrap.appendChild(input);
      wrap.appendChild(btn);
      input.classList.add('has-voice-btn');
    }
  }

  function scan(root) {
    if (!isSupported()) return;
    if (root.matches && root.matches(SELECTOR)) enhance(root);
    if (root.querySelectorAll) root.querySelectorAll(SELECTOR).forEach(enhance);
  }

  function init() {
    if (!isSupported()) return;
    scan(document);
    new MutationObserver((mutations) => {
      for (const m of mutations) {
        m.addedNodes.forEach(node => { if (node.nodeType === 1) scan(node); });
      }
    }).observe(document.body, { childList: true, subtree: true });
    window.addEventListener('pagehide', () => {
      const plugin = getNativePlugin();
      if (session && plugin) { try { plugin.cancel(); } catch (_) {} }
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
