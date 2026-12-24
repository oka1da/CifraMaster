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

  const CLEAR_SVG = '<svg class="ico-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>';

  const SELECTOR = 'input[type="search"]';
  const LANG = 'pt-BR';

  // Resolvidos em init(): no APK só vale o plugin nativo (o WebView não tem Web Speech funcional).
  let nativePlugin = null;
  let webCtor = null;

  function getNativePlugin() {
    return nativePlugin;
  }

  function getWebRecognitionCtor() {
    return webCtor;
  }

  function isSupported() {
    return !!(nativePlugin || webCtor);
  }

  function isNativeApp() {
    const cap = window.Capacitor;
    return !!(cap && typeof cap.isNativePlatform === 'function' && cap.isNativePlatform());
  }

  async function detectSupport() {
    if (isNativeApp()) {
      const plugin = window.Capacitor.Plugins && window.Capacitor.Plugins.NativeSpeech;
      if (!plugin || typeof plugin.isAvailable !== 'function') return;
      try {
        const res = await Promise.race([
          plugin.isAvailable(),
          new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 3000))
        ]);
        if (res && res.available) nativePlugin = plugin;
      } catch (_) {
        // Plugin ausente no APK instalado: sem microfone até gerar um APK novo.
      }
      return;
    }
    webCtor = window.SpeechRecognition || window.webkitSpeechRecognition || null;
  }

  function toast(msg) {
    if (typeof showToast === 'function') showToast(msg);
    else console.warn('[voice-search]', msg);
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
    b.refreshSearchAction();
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
      case 'busy':
        return 'O reconhecimento de voz está ocupado. Tente novamente.';
      default:
        return 'Não foi possível reconhecer a voz.';
    }
  }

  async function startNative(plugin, btn, input) {
    const listeners = [];
    const cleanup = () => listeners.forEach(h => { try { h.remove(); } catch (_) {} });
    session.cleanup = cleanup;
    let offline = navigator.onLine === false;
    const run = () => plugin.start({ language: LANG, preferOffline: offline });
    try {
      try {
        listeners.push(await plugin.addListener('partial', (e) => {
          if (session && session.btn === btn && e && e.text) setInputValue(input, e.text, false);
        }));
      } catch (_) {
        // Sem texto parcial; o resultado final continua funcionando.
      }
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
      if (code !== 'cancelled') {
        console.warn('[voice-search] erro', code, err && err.message);
        toast(describeError(code, offline));
      }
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
      if (input.value.length && !(session && session.btn === btn)) {
        setInputValue(input, '', true);
        input.focus({ preventScroll: true });
      } else if (isSupported()) {
        toggle(btn, input);
      }

    });
    btn.refreshSearchAction = () => {
      if (session && session.btn === btn) return;
      const hasText = input.value.length > 0;
      btn.innerHTML = hasText ? CLEAR_SVG : MIC_SVG;
      btn.title = hasText ? 'Limpar pesquisa' : 'Pesquisar por voz';
      btn.setAttribute('aria-label', btn.title);
      btn.disabled = !hasText && !isSupported();
    };
    input.addEventListener('input', btn.refreshSearchAction);
    input.addEventListener('change', btn.refreshSearchAction);
    input.addEventListener('focus', btn.refreshSearchAction);
    btn.refreshSearchAction();
    return btn;
  }

  function enhance(input) {
    if (input.dataset.voiceBound || input.closest('.cm-voice-wrap')) return;
    input.dataset.voiceBound = '1';
    if (!input.hasAttribute('aria-label')) input.setAttribute('aria-label', input.placeholder || 'Pesquisar');
    input.placeholder = 'Pesquisar';
    const parent = input.parentElement;
    if (!parent) return;
    // Mantém os IDs legados para seus controladores, sem uma segunda ação visível.
    parent.querySelectorAll('#btn-home-search-clear, #btn-header-pill-search-cancel').forEach((legacy) => {
      legacy.style.setProperty('display', 'none', 'important');
      legacy.setAttribute('aria-hidden', 'true');
      legacy.tabIndex = -1;
    });
    const btn = buildButton(input);
    parent.classList.add('cm-search-host');
    const wrap = document.createElement('span');
    wrap.className = 'cm-search-control';
    parent.insertBefore(wrap, input);
    wrap.append(input, btn);
    input.classList.add('cm-search-input');
  }

  function scan(root) {
    if (root.matches && root.matches(SELECTOR)) enhance(root);
    if (root.querySelectorAll) root.querySelectorAll(SELECTOR).forEach(enhance);
  }

  async function init() {
    await detectSupport();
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
