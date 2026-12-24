'use strict';

    const STORAGE_KEY = 'ciframaster_v15_pwa_data';
    const THEME_KEY = 'ciframaster_theme';
    const FONT_PREFS_KEY = 'ciframaster_font_prefs';
    const LAST_ONLINE_PLAYLIST_KEY = 'ciframaster_last_online_playlist';
    const RECENT_SONGS_KEY = 'ciframaster_recent_songs';
    const FAVORITES_KEY = 'ciframaster_favorites_v1';
    const CUSTOM_TABS_KEY = 'ciframaster_custom_tabs_v1';
    const DEFAULT_HOME_TABS_ORDER = ['Todas', 'Setlists', 'TodasMusicas', 'Favoritas', 'Estilo', 'Afinação', 'Tom', 'Artista'];
    const STAGE_RECENT_SONGS_KEY = 'ciframaster_stage_recent_songs';
    const RECENT_PLAYLISTS_KEY = 'ciframaster_recent_playlists';
    const STYLE_USAGE_KEY = 'ciframaster_style_usage';
    const PLAYLIST_USAGE_KEY = 'ciframaster_playlist_usage';
    const DELETED_LOG_KEY = 'ciframaster_deleted_log';

    const SONG_TUNINGS = [
      { id: '', label: 'Padrão (E A D G B E)', shortLabel: 'Padrão', presetId: 'guitar_std' },
      { id: 'guitar_eb', label: '½ tom abaixo (Eb Ab Db Gb Bb Eb)', shortLabel: '½ tom abaixo (Eb)', presetId: 'guitar_eb' },
      { id: 'guitar_d', label: '1 tom abaixo (D G C F A D)', shortLabel: '1 tom abaixo (D)', presetId: 'guitar_d' },
      { id: 'guitar_drop_d', label: 'Drop D (D A D G B E)', shortLabel: 'Drop D', presetId: 'guitar_drop_d' },
      { id: 'guitar_dadgad', label: 'DADGAD (D A D G A D)', shortLabel: 'DADGAD', presetId: 'guitar_dadgad' },
      { id: 'ukulele_std', label: 'Ukulele (G C E A)', shortLabel: 'Ukulele', presetId: 'ukulele_std' },
      { id: 'bass_std', label: 'Baixo 4 cordas (E A D G)', shortLabel: 'Baixo', presetId: 'bass_std' }
    ];

    function getSongTuningMeta(tuningId) {
      if (!tuningId) return SONG_TUNINGS[0];
      return SONG_TUNINGS.find(t => t.id === tuningId) || SONG_TUNINGS[0];
    }

    function loadDeletedLog() {
      try {
        const raw = localStorage.getItem(DELETED_LOG_KEY);
        if (raw) {
          const p = JSON.parse(raw);
          if (p && typeof p === 'object') {
            return {
              songs: (p.songs && typeof p.songs === 'object') ? p.songs : {},
              playlists: (p.playlists && typeof p.playlists === 'object') ? p.playlists : {}
            };
          }
        }
      } catch (e) {}
      return { songs: {}, playlists: {} };
    }
    function saveDeletedLog(log) {
      try {
        const now = Date.now();
        const maxAge = 90 * 24 * 60 * 60 * 1000;
        const clean = { songs: {}, playlists: {} };
        Object.entries((log && log.songs) || {}).forEach(([id, ts]) => {
          if (Number.isFinite(Number(ts)) && now - Number(ts) < maxAge) clean.songs[id] = Number(ts);
        });
        Object.entries((log && log.playlists) || {}).forEach(([id, ts]) => {
          if (Number.isFinite(Number(ts)) && now - Number(ts) < maxAge) clean.playlists[id] = Number(ts);
        });
        localStorage.setItem(DELETED_LOG_KEY, JSON.stringify(clean));
      } catch (e) {}
    }
    function markSongDeleted(id) {
      if (!id) return;
      const log = loadDeletedLog();
      log.songs[id] = Date.now();
      saveDeletedLog(log);
    }
    function markPlaylistDeleted(id) {
      if (!id) return;
      const log = loadDeletedLog();
      log.playlists[id] = Date.now();
      saveDeletedLog(log);
    }
    function touchSong(song) {
      if (song && typeof song === 'object') song.updatedAt = Date.now();
      return song;
    }
    function touchPlaylist(pl) {
      if (pl && typeof pl === 'object') pl.updatedAt = Date.now();
      return pl;
    }

    const NOTES_SHARP = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
    const NOTES_FLAT  = ['C','Db','D','Eb','E','F','Gb','G','Ab','A','Bb','B'];
    const ALL_KEYS = [
      'C','C#','Db','D','D#','Eb','E','F','F#','Gb','G','G#','Ab','A','A#','Bb','B',
      'Cm','C#m','Dm','D#m','Ebm','Em','Fm','F#m','Gm','G#m','Am','A#m','Bbm','Bm'
    ];
    const FLAT_KEYS = new Set(['F','Bb','Eb','Ab','Db','Gb','Dm','Gm','Cm','Fm','Bbm','Ebm']);

    // Regex rigorosa para identificar tokens de acordes
    const CHORD_TOKEN_RE = /^[A-G](?:#|b)?(?:(?:maj|min|dim|aug|sus|add|m|M|°|º|ø|Δ|∆|\+|-)?(?:[0-9]{1,2}[+\-M°º]?|M|°|º|ø|Δ|∆|\+)?)*(?:\/(?:[#b+\-]?[0-9]{1,2}[+\-M]?))*(?:\([a-zA-Z0-9#b,+\-\/°ºøΔ∆\s]+\))*(?:\/(?:[#b+\-]?[0-9]{1,2}[+\-M]?))*(?:\/[A-G](?:#|b)?)?$/;

    const SCROLL_SPEEDS = [0, 0.12, 0.20, 0.30, 0.42, 0.56, 0.72, 0.90, 1.12, 1.38, 1.68];

    const LEGACY_COPYRIGHTED_EXAMPLE_IDS = [
      'ex-tempo-perdido',
      'ex-evidencias',
      'ex-anna-julia',
      'ex-garota-ipanema',
      'ex-anunciacao'
    ];

    const EXAMPLE_SONGS = [
      {
        id: 'ex-cai-cai-balao',
        title: 'Cai, Cai, Balão',
        artist: 'Domínio público',
        style: 'Cantiga Popular',
        key: 'C',
        capo: 0,
        content:
`[Primeira Parte]
C              G7
Cai, cai, balão, cai, cai, balão
               C
Aqui na minha mão
C              G7
Não cai não, não cai não, não cai não
               C
Cai na rua do Sabão

[Refrão]
C              F
Cai, cai, balão, cai, cai, balão
G7             C
Aqui na minha mão
C              F
Não cai não, não cai não, não cai não
G7             C
Cai na rua do Sabão`
      },
      {
        id: 'ex-ciranda-cirandinha',
        title: 'Ciranda, Cirandinha',
        artist: 'Domínio público',
        style: 'Cantiga Popular',
        key: 'G',
        capo: 0,
        content:
`[Primeira Parte]
G                  D7
Ciranda, cirandinha, vamos todos cirandar
                  G
Vamos dar a meia volta, volta e meia vamos dar
G                  D7
O anel que tu me deste era vidro e se quebrou
                  G
O amor que tu me tinhas era pouco e se acabou

[Refrão]
G              C
Por isso, dona Rosa, entre dentro desta roda
D7             G
Diga um verso bem bonito, diga adeus e vá-se embora`
      },
      {
        id: 'ex-atirei-o-pau-no-gato',
        title: 'Atirei o Pau no Gato',
        artist: 'Domínio público',
        style: 'Cantiga Popular',
        key: 'C',
        capo: 0,
        content:
`[Primeira Parte]
C                      G7
Atirei o pau no gato-to-to
                       C
Mas o gato-to-to não morreu-reu-reu
C7          F
Dona Chica-ca-ca admirou-se-se
       G7                C
Do berro, do berro que o gato deu: Miau!`
      },
      {
        id: 'ex-alecrim-dourado',
        title: 'Alecrim Dourado',
        artist: 'Domínio público',
        style: 'Cantiga Popular',
        key: 'D',
        capo: 0,
        content:
`[Primeira Parte]
D                A7
Alecrim, alecrim dourado
                 D
Que nasceu no campo sem ser semeado
D                A7
Alecrim, alecrim dourado
                 D
Que nasceu no campo sem ser semeado

[Refrão]
G                D
Foi meu amor que me disse assim
A7               D
Que a flor do campo é o alecrim
G                D
Foi meu amor que me disse assim
A7               D
Que a flor do campo é o alecrim`
      }
    ];

    const HOME_PREFS_KEY = 'ciframaster_home_prefs';
    const HOME_SECTION_KEYS = ['playlists', 'recent', 'styles'];
    const HOME_SECTION_LABELS = {
      recent: 'Últimas tocadas',
      playlists: 'Setlists',
      styles: 'No repertório sem setlist'
    };
    function sanitizeHomeSectionOrder(order) {
      const out = [];
      if (Array.isArray(order)) {
        order.forEach(k => { if (HOME_SECTION_KEYS.includes(k) && !out.includes(k)) out.push(k); });
      }
      HOME_SECTION_KEYS.forEach(k => { if (!out.includes(k)) out.push(k); });
      return out;
    }
    function normalizeCustomTabsList(raw) {
      if (!Array.isArray(raw)) return [];
      const seen = new Set();
      return raw
        .map(item => {
          if (!item || typeof item !== 'object') return null;
          const id = String(item.id || '').trim();
          const name = String(item.name || '').trim().slice(0, 32);
          if (!id || !name || seen.has(id)) return null;
          seen.add(id);
          return {
            id,
            name,
            songIds: Array.isArray(item.songIds) ? Array.from(new Set(item.songIds.filter(Boolean).map(String))) : [],
            playlistIds: Array.isArray(item.playlistIds) ? Array.from(new Set(item.playlistIds.filter(Boolean).map(String))) : [],
            createdAt: Number(item.createdAt) || Date.now()
          };
        })
        .filter(Boolean)
        .slice(0, 20);
    }

    function loadCustomTabs() {
      try {
        const raw = localStorage.getItem(CUSTOM_TABS_KEY);
        if (!raw) return [];
        return normalizeCustomTabsList(JSON.parse(raw));
      } catch (e) {
        return [];
      }
    }

    function sanitizeHomeTabsOrder(order, customTabsList) {
      const cTabs = Array.isArray(customTabsList)
        ? customTabsList
        : ((typeof state !== 'undefined' && Array.isArray(state.customTabs)) ? state.customTabs : loadCustomTabs());
      const customKeys = cTabs.map(t => 'custom:' + t.id);
      const validAll = [...DEFAULT_HOME_TABS_ORDER, ...customKeys];
      const validSet = new Set(validAll);
      // Limite fixo: "Todas" sempre permanece na primeira posição (índice 0)
      const out = ['Todas'];
      if (Array.isArray(order)) {
        order.forEach(k => {
          const s = String(k || '');
          if (s !== 'Todas' && validSet.has(s) && !out.includes(s)) out.push(s);
        });
      }
      validAll.forEach(k => {
        if (!out.includes(k)) {
          if (k === 'TodasMusicas') {
            const setlistsIdx = out.indexOf('Setlists');
            if (setlistsIdx >= 0) {
              out.splice(setlistsIdx + 1, 0, k);
              return;
            }
          }
          out.push(k);
        }
      });
      return out;
    }
    function loadHomePrefs() {
      const defaults = {
        showRecent: true,
        recentLayout: 'list',
        recentDefaultCount: 4,
        recentExpandedLimit: 10,
        recentFilter: 'all',
        recentShowCollections: true,
        recentShowMeta: true,
        showStyleTabs: true,
        showStageBtn: true,
        playlistsLimit: 4,
        looseSongsLimit: 3,
        sortMode: 'freq',
        sectionOrder: HOME_SECTION_KEYS.slice(),
        tabsOrder: DEFAULT_HOME_TABS_ORDER.slice(),
        updatedAt: 0
      };
      try {
        const raw = localStorage.getItem(HOME_PREFS_KEY);
        if (!raw) return defaults;
        const p = JSON.parse(raw);
        if (!p || typeof p !== 'object') return defaults;
        const rawDefCnt = Number(p.recentDefaultCount);
        const recentDefaultCount = rawDefCnt === 2 ? 2 : (rawDefCnt === 6 ? 6 : 4);
        const recentLayout = (p.recentLayout === 'grid' || p.recentLayout === 'compact') ? p.recentLayout : 'list';
        const validFilters = ['all', 'songs', 'playlists', 'queues'];
        const recentFilter = validFilters.includes(p.recentFilter)
          ? p.recentFilter
          : (p.recentShowCollections === false ? 'songs' : 'all');
        return {
          showRecent: p.showRecent !== false,
          recentLayout,
          recentDefaultCount,
          recentExpandedLimit: Number.isFinite(Number(p.recentExpandedLimit)) ? Math.max(recentDefaultCount, Math.min(20, Math.round(Number(p.recentExpandedLimit)))) : 10,
          recentFilter,
          recentShowCollections: recentFilter !== 'songs',
          recentShowMeta: p.recentShowMeta !== false,
          showStyleTabs: p.showStyleTabs !== false,
          showStageBtn: p.showStageBtn !== false,
          playlistsLimit: Number.isFinite(Number(p.playlistsLimit)) ? Math.max(1, Math.min(10, Math.round(Number(p.playlistsLimit)))) : 4,
          looseSongsLimit: Number.isFinite(Number(p.looseSongsLimit)) ? Math.max(1, Math.min(20, Math.round(Number(p.looseSongsLimit)))) : 3,
          sortMode: p.sortMode === 'alpha' ? 'alpha' : 'freq',
          sectionOrder: sanitizeHomeSectionOrder(p.sectionOrder),
          tabsOrder: Array.isArray(p.tabsOrder) ? p.tabsOrder.filter(Boolean).map(String) : DEFAULT_HOME_TABS_ORDER.slice(),
          updatedAt: Number.isFinite(Number(p.updatedAt)) ? Number(p.updatedAt) : 0
        };
      } catch (e) {
        return defaults;
      }
    }
    function saveHomePrefs(skipDrivePush) {
      if (!state.homePrefs || typeof state.homePrefs !== 'object') {
        state.homePrefs = loadHomePrefs();
      }
      state.homePrefs.sectionOrder = sanitizeHomeSectionOrder(state.homePrefs.sectionOrder);
      state.homePrefs.tabsOrder = sanitizeHomeTabsOrder(state.homePrefs.tabsOrder);
      if (!skipDrivePush) {
        state.homePrefs.updatedAt = Date.now();
      } else if (!Number.isFinite(Number(state.homePrefs.updatedAt))) {
        state.homePrefs.updatedAt = 0;
      }
      try {
        localStorage.setItem(HOME_PREFS_KEY, JSON.stringify(state.homePrefs));
      } catch (e) {}
      if (typeof CifraMasterIDB !== 'undefined' && typeof CifraMasterIDB.set === 'function') {
        CifraMasterIDB.set(HOME_PREFS_KEY, state.homePrefs).catch(() => {});
      }
      if (!skipDrivePush && typeof scheduleGoogleDriveSave === 'function') {
        scheduleGoogleDriveSave();
      }
    }

    const SYNC_PREFS_KEY = 'ciframaster_sync_prefs';
    function loadSyncPrefs() {
      const defaults = {
        autoSyncOnEdit: true,
        syncOnOpen: true,
        syncOnResume: true,
        includePrefsInBackup: true,
        showSyncToast: true
      };
      try {
        const raw = localStorage.getItem(SYNC_PREFS_KEY);
        if (!raw) return defaults;
        const p = JSON.parse(raw);
        if (!p || typeof p !== 'object') return defaults;
        return {
          autoSyncOnEdit: p.autoSyncOnEdit !== false,
          syncOnOpen: p.syncOnOpen !== false,
          syncOnResume: p.syncOnResume !== false,
          includePrefsInBackup: p.includePrefsInBackup !== false,
          showSyncToast: p.showSyncToast !== false
        };
      } catch (e) {
        return defaults;
      }
    }
    function saveSyncPrefs() {
      try {
        localStorage.setItem(SYNC_PREFS_KEY, JSON.stringify(state.syncPrefs));
      } catch (e) {}
    }

    const MIC_PREFS_KEY = 'ciframaster_mic_prefs';
    function loadMicPrefs() {
      const defaults = {
        sensitivity: 6,
        disableNoiseSuppression: true,
        ambientGate: true,
        smoothTuner: true,
        a4Freq: 440
      };
      try {
        const raw = localStorage.getItem(MIC_PREFS_KEY);
        if (!raw) return defaults;
        const p = JSON.parse(raw);
        if (!p || typeof p !== 'object') return defaults;
        return {
          sensitivity: Number.isFinite(Number(p.sensitivity)) ? Math.max(1, Math.min(10, Math.round(Number(p.sensitivity)))) : 6,
          disableNoiseSuppression: p.disableNoiseSuppression !== false,
          ambientGate: p.ambientGate !== false,
          smoothTuner: p.smoothTuner !== false,
          a4Freq: Number.isFinite(Number(p.a4Freq)) ? Math.max(430, Math.min(450, Math.round(Number(p.a4Freq)))) : 440
        };
      } catch (e) {
        return defaults;
      }
    }
    function saveMicPrefs() {
      try {
        localStorage.setItem(MIC_PREFS_KEY, JSON.stringify(state.micPrefs));
      } catch (e) {}
    }
    function getMicAudioConstraints() {
      const raw = !state.micPrefs || state.micPrefs.disableNoiseSuppression !== false;
      if (raw) {
        return {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
          googEchoCancellation: false,
          googNoiseSuppression: false,
          googAutoGainControl: false,
          googHighpassFilter: false,
          channelCount: 1
        };
      }
      return {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true
      };
    }
    function getTunerRmsThreshold() {
      const mp = state.micPrefs || loadMicPrefs();
      const sens = Math.max(1, Math.min(10, Number(mp.sensitivity) || 6));
      // sens=1 -> ~0.022 (palco), sens=6 -> ~0.0095 (padrão ideal p/ Mi aguda no celular), sens=10 -> ~0.003
      let base = 0.019 - (sens - 1) * (0.016 / 9);
      if (mp.ambientGate !== false) base *= 1.12;
      return Math.max(0.0025, base);
    }
    function getTunerA4Ratio() {
      const a4 = (state.micPrefs && Number(state.micPrefs.a4Freq)) || 440;
      return Math.max(430, Math.min(450, a4)) / 440;
    }

    const PLAYER_PREFS_KEY = 'ciframaster_player_prefs';
    const RESUME_SESSION_KEY = 'ciframaster_resume_session';
    const ACTIVE_PLAYLIST_SESSION_KEY = 'ciframaster_active_pl_session';
    const STAGE_ACTIVE_PLAYLIST_SESSION_KEY = 'ciframaster_stage_active_pl_session';
    const STAGE_HIDDEN_PLAYLISTS_KEY = 'ciframaster_stage_hidden_pls';
    const PINNED_PLAYLISTS_KEY = 'ciframaster_pinned_pls';
    let _resumeExpiryTimer = null;

    function loadStageHiddenPlaylistIds() {
      try {
        const raw = localStorage.getItem(STAGE_HIDDEN_PLAYLISTS_KEY);
        if (!raw) return [];
        const arr = JSON.parse(raw);
        return Array.isArray(arr) ? arr.filter(id => typeof id === 'string' && id) : [];
      } catch (e) {
        return [];
      }
    }
    function saveStageHiddenPlaylistIds() {
      try {
        localStorage.setItem(STAGE_HIDDEN_PLAYLISTS_KEY, JSON.stringify(state.stageHiddenPlaylistIds || []));
      } catch (e) {}
    }

    function loadPinnedPlaylistIds() {
      try {
        const raw = localStorage.getItem(PINNED_PLAYLISTS_KEY);
        if (!raw) return [];
        const arr = JSON.parse(raw);
        return Array.isArray(arr) ? arr.filter(id => typeof id === 'string' && id) : [];
      } catch (e) {
        return [];
      }
    }
    function savePinnedPlaylistIds() {
      try {
        localStorage.setItem(PINNED_PLAYLISTS_KEY, JSON.stringify(state.pinnedPlaylistIds || []));
      } catch (e) {}
    }

    function getPlayablePlaylistSongIds(pl) {
      if (!pl || !Array.isArray(pl.songIds)) return [];
      const skipSet = new Set(Array.isArray(pl.skippedSongIds) ? pl.skippedSongIds : []);
      return pl.songIds.filter(id => state.songs.some(s => s.id === id) && !skipSet.has(id));
    }
    function getPlayablePlaylistSongs(pl) {
      return getPlayablePlaylistSongIds(pl).map(id => state.songs.find(s => s.id === id)).filter(Boolean);
    }

    function loadPlayerPrefs() {
      const defaults = {
        bgColor: '',
        btnSize: 'normal',
        showZoomBtns: true,
        showTopBar: true,
        showFocusBand: true,
        showProgressBar: true,
        keepAwakeAlways: true,
        twoColumns: false
      };
      try {
        const raw = localStorage.getItem(PLAYER_PREFS_KEY);
        if (!raw) return defaults;
        const p = JSON.parse(raw);
        if (!p || typeof p !== 'object') return defaults;
        const bg = typeof p.bgColor === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(p.bgColor.trim()) ? p.bgColor.trim() : '';
        const btnSize = ['compact', 'normal', 'large'].includes(p.btnSize) ? p.btnSize : 'normal';
        return {
          bgColor: bg,
          btnSize,
          showZoomBtns: p.showZoomBtns !== false,
          showTopBar: p.showTopBar !== false,
          showFocusBand: p.showFocusBand !== false,
          showProgressBar: p.showProgressBar !== false,
          keepAwakeAlways: p.keepAwakeAlways !== false,
          twoColumns: !!p.twoColumns
        };
      } catch (e) {
        return defaults;
      }
    }
    function savePlayerPrefs() {
      try {
        localStorage.setItem(PLAYER_PREFS_KEY, JSON.stringify(state.playerPrefs));
      } catch (e) {}
    }
    function saveResumeSession(session) {
      if (!session || !session.songId) return;
      try {
        localStorage.setItem(RESUME_SESSION_KEY, JSON.stringify(session));
      } catch (e) {}
      scheduleResumeExpiryTimer();
    }
    function clearResumeSession() {
      if (_resumeExpiryTimer) {
        clearTimeout(_resumeExpiryTimer);
        _resumeExpiryTimer = null;
      }
      try { localStorage.removeItem(RESUME_SESSION_KEY); } catch (e) {}
    }
    function getActiveResumeSession() {
      try {
        const raw = localStorage.getItem(RESUME_SESSION_KEY);
        if (!raw) return null;
        const s = JSON.parse(raw);
        if (!s || !s.songId || !s.savedAt) return null;
        const pp = (typeof state !== 'undefined' && state.playerPrefs) ? state.playerPrefs : loadPlayerPrefs();
        const maxMs = Math.max(5, Math.min(120, Number(pp.resumeDurationMin) || 30)) * 60 * 1000;
        if (Date.now() - Number(s.savedAt) > maxMs) {
          clearResumeSession();
          return null;
        }
        if (typeof state !== 'undefined' && Array.isArray(state.songs) && !state.songs.some(x => x.id === s.songId)) {
          clearResumeSession();
          return null;
        }
        return s;
      } catch (e) {
        return null;
      }
    }
    function saveActivePlaylistSession(session, forStage) {
      if (!session || !session.playlistId || !session.songId) return;
      const isStage = typeof forStage === 'boolean' ? forStage : !!(typeof state !== 'undefined' && state.stageMode);
      const copy = { ...session, stageMode: isStage };
      if (isStage) {
        state.stageActivePlaylistSession = copy;
        try { localStorage.setItem(STAGE_ACTIVE_PLAYLIST_SESSION_KEY, JSON.stringify(copy)); } catch (e) {}
      } else {
        state.activePlaylistSession = copy;
        try { localStorage.setItem(ACTIVE_PLAYLIST_SESSION_KEY, JSON.stringify(copy)); } catch (e) {}
      }
    }
    function clearActivePlaylistSession(forStage) {
      const isStage = typeof forStage === 'boolean' ? forStage : !!(typeof state !== 'undefined' && state.stageMode);
      if (isStage) {
        state.stageActivePlaylistSession = null;
        try { localStorage.removeItem(STAGE_ACTIVE_PLAYLIST_SESSION_KEY); } catch (e) {}
      } else {
        state.activePlaylistSession = null;
        try { localStorage.removeItem(ACTIVE_PLAYLIST_SESSION_KEY); } catch (e) {}
      }
    }
    function normalizeFavoritesObj(raw) {
      const base = { songIds: [], playlistIds: [], queues: [] };
      if (!raw || typeof raw !== 'object') return base;
      if (Array.isArray(raw.songIds)) {
        base.songIds = Array.from(new Set(raw.songIds.filter(Boolean).map(String)));
      }
      if (Array.isArray(raw.playlistIds)) {
        base.playlistIds = Array.from(new Set(raw.playlistIds.filter(Boolean).map(String)));
      }
      if (Array.isArray(raw.queues)) {
        const seenQ = new Set();
        base.queues = raw.queues
          .map(q => {
            if (!q || typeof q !== 'object' || !Array.isArray(q.songIds)) return null;
            const cleanIds = q.songIds.filter(Boolean).map(String);
            if (!cleanIds.length) return null;
            const id = String(q.id || q.queueId || ('q-' + Date.now().toString(36)));
            if (seenQ.has(id)) return null;
            seenQ.add(id);
            return {
              id,
              name: String(q.name || 'Fila de reprodução').trim() || 'Fila de reprodução',
              nameEdited: !!q.nameEdited,
              sourcePlaylistId: q.sourcePlaylistId ? String(q.sourcePlaylistId) : null,
              sourcePlaylistName: q.sourcePlaylistName ? String(q.sourcePlaylistName) : '',
              songIds: cleanIds,
              createdAt: Number(q.createdAt) || Date.now()
            };
          })
          .filter(Boolean);
      }
      return base;
    }

    function loadFavorites() {
      try {
        const raw = localStorage.getItem(FAVORITES_KEY);
        if (!raw) return { songIds: [], playlistIds: [], queues: [] };
        return normalizeFavoritesObj(JSON.parse(raw));
      } catch (e) {
        return { songIds: [], playlistIds: [], queues: [] };
      }
    }

    const QUEUE_PLAYLIST_ID = '__custom_queue__';
    const ACTIVE_PLAYLIST_QUEUE_KEY = 'ciframaster_active_queue';
    function loadActiveQueue() {
      try {
        const raw = localStorage.getItem(ACTIVE_PLAYLIST_QUEUE_KEY);
        if (!raw) return null;
        const q = JSON.parse(raw);
        if (!q || !Array.isArray(q.songIds) || !q.songIds.length) return null;
        return {
          id: QUEUE_PLAYLIST_ID,
          queueId: q.queueId ? String(q.queueId) : ('q-' + (Number(q.createdAt) || Date.now()).toString(36)),
          name: String(q.name || 'Fila de reprodução').trim() || 'Fila de reprodução',
          nameEdited: !!q.nameEdited,
          sourcePlaylistId: q.sourcePlaylistId ? String(q.sourcePlaylistId) : null,
          sourcePlaylistName: q.sourcePlaylistName ? String(q.sourcePlaylistName) : '',
          songIds: q.songIds.filter(Boolean),
          createdAt: Number(q.createdAt) || Date.now()
        };
      } catch (e) {
        return null;
      }
    }
    function saveActiveQueue(queueObj) {
      if (!queueObj || !Array.isArray(queueObj.songIds) || !queueObj.songIds.length) {
        clearActiveQueue();
        return null;
      }
      const normalized = {
        id: QUEUE_PLAYLIST_ID,
        queueId: queueObj.queueId ? String(queueObj.queueId) : ('q-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 5)),
        name: String(queueObj.name || 'Fila de reprodução').trim() || 'Fila de reprodução',
        nameEdited: !!queueObj.nameEdited,
        sourcePlaylistId: queueObj.sourcePlaylistId ? String(queueObj.sourcePlaylistId) : null,
        sourcePlaylistName: queueObj.sourcePlaylistName ? String(queueObj.sourcePlaylistName) : '',
        songIds: queueObj.songIds.filter(id => Array.isArray(state.songs) && state.songs.some(s => s.id === id)),
        createdAt: Number(queueObj.createdAt) || Date.now()
      };
      if (!normalized.songIds.length) {
        clearActiveQueue();
        return null;
      }
      state.activeQueue = normalized;
      try { localStorage.setItem(ACTIVE_PLAYLIST_QUEUE_KEY, JSON.stringify(normalized)); } catch (e) {}
      if (typeof updateRecentQueueEntry === 'function') updateRecentQueueEntry(normalized);
      if (typeof updateFavoriteQueueEntry === 'function') updateFavoriteQueueEntry(normalized);
      return normalized;
    }
    function clearActiveQueue() {
      state.activeQueue = null;
      try { localStorage.removeItem(ACTIVE_PLAYLIST_QUEUE_KEY); } catch (e) {}
      if (state.activePlaylistSession && state.activePlaylistSession.playlistId === QUEUE_PLAYLIST_ID) {
        clearActivePlaylistSession(false);
      }
      if (state.stageActivePlaylistSession && state.stageActivePlaylistSession.playlistId === QUEUE_PLAYLIST_ID) {
        clearActivePlaylistSession(true);
      }
    }
    function getPlaylistById(playlistId) {
      if (!playlistId) return null;
      if (playlistId === QUEUE_PLAYLIST_ID) {
        const q = (typeof state !== 'undefined' && state.activeQueue) ? state.activeQueue : loadActiveQueue();
        if (!q || !Array.isArray(q.songIds)) return null;
        const validIds = (typeof state !== 'undefined' && Array.isArray(state.songs))
          ? q.songIds.filter(id => state.songs.some(s => s.id === id))
          : q.songIds;
        if (!validIds.length) return null;
        return {
          id: QUEUE_PLAYLIST_ID,
          name: q.name || 'Fila de reprodução',
          sourcePlaylistId: q.sourcePlaylistId || null,
          sourcePlaylistName: q.sourcePlaylistName || '',
          songIds: validIds,
          isQueue: true
        };
      }
      return (typeof state !== 'undefined' && Array.isArray(state.playlists))
        ? (state.playlists.find(p => p.id === playlistId) || null)
        : null;
    }

    function getActivePlaylistSession(forStage) {
      const isStage = typeof forStage === 'boolean' ? forStage : !!(typeof state !== 'undefined' && state.stageMode);
      const storageKey = isStage ? STAGE_ACTIVE_PLAYLIST_SESSION_KEY : ACTIVE_PLAYLIST_SESSION_KEY;
      let s = (typeof state !== 'undefined')
        ? (isStage ? state.stageActivePlaylistSession : state.activePlaylistSession)
        : null;
      if (!s) {
        try {
          const raw = localStorage.getItem(storageKey);
          if (raw) s = JSON.parse(raw);
        } catch (e) { s = null; }
      }
      if (!s || !s.playlistId || !s.songId) return null;
      if (!s.sequenceEnabled && !s.shuffleEnabled) {
        clearActivePlaylistSession(isStage);
        return null;
      }
      if (typeof state !== 'undefined') {
        const pl = getPlaylistById(s.playlistId);
        const songOk = Array.isArray(state.songs) && state.songs.some(x => x.id === s.songId);
        if (!pl || !songOk) {
          clearActivePlaylistSession(isStage);
          return null;
        }
        if (isStage) state.stageActivePlaylistSession = s;
        else state.activePlaylistSession = s;
      }
      return s;
    }
    function scheduleResumeExpiryTimer() {
      if (_resumeExpiryTimer) {
        clearTimeout(_resumeExpiryTimer);
        _resumeExpiryTimer = null;
      }
      const s = getActiveResumeSession();
      if (!s) return;
      const pp = (typeof state !== 'undefined' && state.playerPrefs) ? state.playerPrefs : loadPlayerPrefs();
      const maxMs = Math.max(5, Math.min(120, Number(pp.resumeDurationMin) || 30)) * 60 * 1000;
      const remaining = Math.max(500, maxMs - (Date.now() - Number(s.savedAt)) + 250);
      _resumeExpiryTimer = setTimeout(() => {
        clearResumeSession();
        if (typeof renderHome === 'function' && $('home-view') && !$('home-view').classList.contains('view-hidden')) {
          renderHome();
        }
      }, remaining);
    }
    function applyPlayerPrefs() {
      const pp = (typeof state !== 'undefined' && state.playerPrefs) ? state.playerPrefs : loadPlayerPrefs();
      const rv = $('reader-view');
      const rootStyle = document.documentElement.style;
      if (pp.bgColor) rootStyle.setProperty('--player-bg', pp.bgColor);
      else rootStyle.removeProperty('--player-bg');
      if (rv) {
        rv.setAttribute('data-player-btn-size', pp.btnSize || 'normal');
        rv.classList.toggle('player-hide-topbar', pp.showTopBar === false);
        rv.classList.toggle('player-hide-focus', pp.showFocusBand === false);
        rv.classList.toggle('player-hide-progress', pp.showProgressBar === false);
        const wideEnough = (window.innerWidth || 0) >= 680;
        const twoColActive = !!pp.twoColumns && wideEnough && !(typeof state !== 'undefined' && state.directEditMode);
        rv.classList.toggle('is-two-columns', twoColActive);
      }
      if (typeof syncReaderZoomButtonsUI === 'function') syncReaderZoomButtonsUI();
    }


    const PLAYLIST_PREFS_KEY = 'ciframaster_playlist_prefs';
    function loadPlaylistPrefs() {
      const defaults = {
        cardLayout: 'list',
        showCover: true,
        rotateCover: true,
        showDuration: true,
        showQueueBtn: true,
        autoScroll: true,
        startDelayEnabled: true,
        startDelaySec: 5,
        autoNext: true,
        autoNextDelaySec: 5,
        autoNextScrollDelay: true
      };
      try {
        const raw = localStorage.getItem(PLAYLIST_PREFS_KEY);
        if (!raw) return defaults;
        const p = JSON.parse(raw);
        if (!p || typeof p !== 'object') return defaults;
        const cardLayout = 'list';
        return {
          cardLayout,
          showCover: p.showCover !== false,
          rotateCover: p.rotateCover !== false,
          showDuration: p.showDuration !== false,
          showQueueBtn: p.showQueueBtn !== false,
          autoScroll: p.autoScroll !== false,
          startDelayEnabled: p.startDelayEnabled !== false,
          startDelaySec: Number.isFinite(Number(p.startDelaySec)) ? Math.max(1, Math.min(30, Math.round(Number(p.startDelaySec)))) : 5,
          autoNext: p.autoNext !== false,
          autoNextDelaySec: Number.isFinite(Number(p.autoNextDelaySec)) ? Math.max(0, Math.min(60, Math.round(Number(p.autoNextDelaySec)))) : 5,
          autoNextScrollDelay: p.autoNextScrollDelay !== false
        };
      } catch (e) {
        return defaults;
      }
    }
    function savePlaylistPrefs() {
      try {
        localStorage.setItem(PLAYLIST_PREFS_KEY, JSON.stringify(state.playlistPrefs));
      } catch (e) {}
      if (typeof scheduleGoogleDriveSave === 'function') scheduleGoogleDriveSave();
    }

    const STAGE_PREFS_KEY = 'ciframaster_stage_prefs';
    function loadStagePrefs() {
      const legacyMode = localStorage.getItem('ciframaster_stage_scroll_mode');
      const defaults = {
        scrollMode: (legacyMode === 'inteligente' || legacyMode === 'pedal') ? legacyMode : 'padrao',
        keepAwake: localStorage.getItem('ciframaster_stage_keep_awake') !== '0',
        hideRecent: localStorage.getItem('ciframaster_stage_hide_recent') === '1',
        autoStartScroll: true,
        startDelaySec: 3,
        startDelayAllTracks: true,
        nextSongDelaySec: Math.max(0, Math.min(30, parseInt(localStorage.getItem('ciframaster_stage_delay'), 10) || 5)),
        showNextPrepAlert: true
      };
      try {
        const raw = localStorage.getItem(STAGE_PREFS_KEY);
        if (!raw) return defaults;
        const p = JSON.parse(raw);
        if (!p || typeof p !== 'object') return defaults;
        return {
          scrollMode: (p.scrollMode === 'inteligente' || p.scrollMode === 'pedal') ? p.scrollMode : 'padrao',
          keepAwake: p.keepAwake !== false,
          hideRecent: !!p.hideRecent,
          autoStartScroll: p.autoStartScroll !== false,
          startDelaySec: Number.isFinite(Number(p.startDelaySec)) ? Math.max(0, Math.min(30, Math.round(Number(p.startDelaySec)))) : 3,
          startDelayAllTracks: p.startDelayAllTracks !== false,
          nextSongDelaySec: Number.isFinite(Number(p.nextSongDelaySec)) ? Math.max(0, Math.min(30, Math.round(Number(p.nextSongDelaySec)))) : 5,
          showNextPrepAlert: p.showNextPrepAlert !== false
        };
      } catch (e) {
        return defaults;
      }
    }
    function saveStagePrefs(skipDrive) {
      const sp = state.stagePrefs || loadStagePrefs();
      state.stagePrefs = sp;
      state.stageScrollMode = sp.scrollMode;
      state.stageKeepAwake = sp.keepAwake;
      state.stageHideRecent = sp.hideRecent;
      state.stageDelaySec = sp.nextSongDelaySec;
      try {
        localStorage.setItem(STAGE_PREFS_KEY, JSON.stringify(sp));
        localStorage.setItem('ciframaster_stage_scroll_mode', sp.scrollMode);
        localStorage.setItem('ciframaster_stage_keep_awake', sp.keepAwake ? '1' : '0');
        localStorage.setItem('ciframaster_stage_hide_recent', sp.hideRecent ? '1' : '0');
        localStorage.setItem('ciframaster_stage_delay', String(sp.nextSongDelaySec));
      } catch (e) {}
      if (!skipDrive && typeof scheduleGoogleDriveSave === 'function') scheduleGoogleDriveSave();
    }

    // STATE
    const initialHomePrefs = loadHomePrefs();
    const initialPlaylistPrefs = loadPlaylistPrefs();
    const initialStagePrefs = loadStagePrefs();
    const initialSyncPrefs = loadSyncPrefs();
    const initialMicPrefs = loadMicPrefs();
    const initialPlayerPrefs = loadPlayerPrefs();
    let state = {
      songs: [],
      playlists: [],
      activeTab: 'Todas',
      tabsExpanded: false,
      tabsReorderMode: false,
      homeGroupBy: 'style',
      homeGroupFilter: null,
      homeGroupSearchQuery: '',
      homeGroupExpanded: false,
      selectedHomeStyle: null,
      playlistsPanelOpen: false,
      homePrefs: initialHomePrefs,
      syncPrefs: initialSyncPrefs,
      micPrefs: initialMicPrefs,
      playerPrefs: initialPlayerPrefs,
      playlistPrefs: initialPlaylistPrefs,
      stagePrefs: initialStagePrefs,
      recentSongsExpanded: false,
      looseSongsExpanded: false,
      recentSongIds: [],
      favorites: loadFavorites(),
      customTabs: loadCustomTabs(),
      stageRecentSongIds: [],
      activePlaylistSession: null,
      stageActivePlaylistSession: null,
      activeQueue: loadActiveQueue(),
      stageHiddenPlaylistIds: loadStageHiddenPlaylistIds(),
      stageHideEditMode: false,
      stageHiddenPopupOpen: false,
      pinnedPlaylistIds: loadPinnedPlaylistIds(),
      stagePinEditMode: false,
      stageEditLocked: true,
      stageHideRecent: localStorage.getItem('ciframaster_stage_hide_recent') === '1',
      recentPlaylistIds: [],
      styleUsage: {},
      playlistUsage: {},
      searchQuery: '',
      expandedPlaylists: {},
      currentSongId: null,
      currentPlaylistId: null,
      currentPlaylistIndex: 0,
      sequenceEnabled: false,
      shuffleEnabled: false,
      shuffleOrder: [],
      shufflePos: 0,
      liveKey: 'C',
      liveCapo: 0,
      liveModified: false,
      fontSize: 17,
      fontWeight: 500,
      fontColors: { lyrics: '', chords: '', sections: '' },
      showChordDiagrams: true,
      chordDiagramsPosition: 'scroll',
      chordDiagramsLayout: 'strip',
      chordDiagramsScale: 1,
      chordDiagramsTwoRows: false,
      leftHandedChords: false,
      simplifyAll: false,
      hideIntroAll: false,
      hideTabsAll: false,
      hideChordsAll: false,
      hideSectionsAll: false,
      hideHeaderAll: false,
      hideHeaderOnScrollAll: false,
      activeColorTarget: 'lyrics',
      maxAllowedFontSize: 17,
      isScrolling: false,
      readerDidScroll: false,
      useScrollSuggestion: localStorage.getItem('ciframaster_use_scroll_suggest') === '1',
      autoScrollOnOpen: localStorage.getItem('ciframaster_auto_scroll_on_open') === '1',
      autoScrollDelaySec: (() => {
        const raw = localStorage.getItem('ciframaster_auto_scroll_delay');
        const n = raw === null ? 5 : parseInt(raw, 10);
        return Number.isFinite(n) ? Math.max(0, Math.min(30, n)) : 5;
      })(),
      scrollPausedInDock: false,
      restoreExpandedScrollOnWake: false,
      restoreCardOnWake: null,
      restoreCompactOnWake: false,
      compactControlsActive: false,
      micScrollEnabled: false,
      micSkipIntroSolos: localStorage.getItem('ciframaster_mic_skip_intro') === '1',
      micSkipTabs: localStorage.getItem('ciframaster_mic_skip_tabs') === '1',
      stageMode: localStorage.getItem('ciframaster_stage_mode') === '1',
      stageScrollMode: initialStagePrefs.scrollMode,
      stageKeepAwake: initialStagePrefs.keepAwake,
      stageHideRecent: initialStagePrefs.hideRecent,
      stageDelaySec: initialStagePrefs.nextSongDelaySec,
      stageVisibleControls: (() => {
        const defs = {
          key: false,
          zoom: false,
          capo: false,
          playPause: true,
          playlistNav: true,
          speed: true,
          metronome: true
        };
        try {
          const raw = localStorage.getItem('ciframaster_stage_visible_controls');
          if (!raw) return defs;
          const p = JSON.parse(raw);
          if (!p || typeof p !== 'object') return defs;
          const out = { ...defs };
          Object.keys(defs).forEach(k => {
            if (typeof p[k] === 'boolean') out[k] = p[k];
          });
          return out;
        } catch (e) {
          return defs;
        }
      })(),
      stageDelaySec: Math.max(3, Math.min(60, parseInt(localStorage.getItem('ciframaster_stage_delay'), 10) || 10)),
      stageWaitBeforeScroll: localStorage.getItem('ciframaster_stage_wait_scroll') !== '0',
      stageStartMinimized: localStorage.getItem('ciframaster_stage_start_min') === '1',
      stageCleanScreen: localStorage.getItem('ciframaster_stage_clean_screen') === '1',
      stageAutoHideControls: localStorage.getItem('ciframaster_stage_auto_hide') !== '0',
      stageAutoHideSec: Math.max(3, Math.min(30, parseInt(localStorage.getItem('ciframaster_stage_auto_hide_sec'), 10) || 5)),
      stageAutoFullscreen: localStorage.getItem('ciframaster_stage_fullscreen') === '1',
      stageFontBoost: (() => {
        const v = parseInt(localStorage.getItem('ciframaster_stage_font_boost'), 10);
        return (v === 2 || v === 4) ? v : 0;
      })(),
      stageSilentToasts: localStorage.getItem('ciframaster_stage_silent_toasts') === '1',
      stageVibratePrep: localStorage.getItem('ciframaster_stage_vibrate_prep') !== '0',
      stageKeepAwake: localStorage.getItem('ciframaster_stage_keep_awake') !== '0',
      stageLoopPlaylist: localStorage.getItem('ciframaster_stage_loop') === '1',
      stageLockChords: localStorage.getItem('ciframaster_stage_lock_chords') !== '0',
      stageShowChordDiagrams: localStorage.getItem('ciframaster_stage_show_diagrams') !== '0',
      zenMode: false,
      stageChordDiagramsPosition: localStorage.getItem('ciframaster_stage_diagrams_pos') === 'fixed' ? 'fixed' : 'scroll',
      stageChordDiagramsLayout: localStorage.getItem('ciframaster_stage_diagrams_layout') === 'grid' ? 'grid' : 'strip',
      sessionHideDiagrams: null,
      sessionHideIntro: null,
      sessionHideTabs: null,
      sessionHideChords: null,
      sessionHideSections: null,
      sessionHideHeader: null,
      sessionHideHeaderOnScroll: null,
      pendingAdjustHideKind: null,
      pendingAdjustHideAction: 'hide',
      fontFamily: 'roboto',
      detectedBpm: 0,
      scrollSpeed: 30,
      scrollAccumulator: 0,
      lastFrameTime: 0,
      rafId: null,
      editingSongId: null,
      editingPlaylistId: null,
      plDraftSongIds: [],
      plDraftSkippedIds: [],
      selectedChordRef: null,
      selectedCursor: null,
      directEditMode: null,
      directDraftContent: null,
      directDirty: false,
      directUndoStack: [],
      directRedoStack: [],
      activeDirectChord: null,
      inlineEditingLineIdx: null,
      selectedOnlineSong: null,
      deferredInstallPrompt: null
    };

    // HELPERS
    const $ = (id) => document.getElementById(id);

    function escapeHtml(str) {
      return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    }

    function showToast(msg, type) {
      const container = $('toast-container');
      if (!container) return;
      const text = String(msg || '').trim();
      if (!text) return;

      let kind = type || '';
      if (!kind) {
        const low = text.toLowerCase();
        if (/(erro|falha|não foi possível|nao foi possivel|inválid|invalid|negad|indispon|cancelad|sem permissão|sem permissao)/.test(low)) {
          kind = 'error';
        } else if (/(salv|sucesso|conectad|sincronizad|ativad|restaurad|exportad|importad|afinado|excluíd)/.test(low)) {
          kind = 'success';
        } else {
          kind = 'info';
        }
      }
      if (kind !== 'error' && state.stageMode && state.stageSilentToasts) {
        const rv = $('reader-view');
        if (rv && !rv.classList.contains('view-hidden')) return;
      }

      const icons = {
        success: '<svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>',
        error: '<svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 8v4"/><path d="M12 16h.01"/></svg>',
        info: '<svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>'
      };

      while (container.children.length >= 1) {
        container.firstElementChild.remove();
      }

      const el = document.createElement('div');
      el.className = `toast toast-${kind}`;
      el.setAttribute('role', kind === 'error' ? 'alert' : 'status');
      el.innerHTML = `<span class="toast-ico">${icons[kind] || icons.info}</span><span class="toast-msg">${escapeHtml(text)}</span>`;
      container.appendChild(el);
      setTimeout(() => {
        el.classList.add('is-leaving');
        setTimeout(() => { el.remove(); }, 180);
      }, kind === 'error' ? 3000 : 1800);
    }

    function uid(prefix) {
      return prefix + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6);
    }

    const _cmHideAnimTimers = new WeakMap();
    function cancelHideAnim(el) {
      if (!el) return;
      const tid = _cmHideAnimTimers.get(el);
      if (tid) {
        clearTimeout(tid);
        _cmHideAnimTimers.delete(el);
      }
      el.classList.remove('is-closing');
    }
    function hideWithAnim(el, ms, onDone) {
      if (!el || el.classList.contains('view-hidden')) {
        if (typeof onDone === 'function') onDone();
        return;
      }
      cancelHideAnim(el);
      const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const dur = reduced ? 0 : (Number.isFinite(Number(ms)) ? Number(ms) : 170);
      if (dur <= 0) {
        el.classList.add('view-hidden');
        if (typeof onDone === 'function') onDone();
        return;
      }
      el.style.setProperty('--nav-close-time', dur + 'ms');
      el.classList.add('is-closing');
      const tid = setTimeout(() => {
        _cmHideAnimTimers.delete(el);
        el.classList.remove('is-closing');
        el.classList.add('view-hidden');
        if (typeof onDone === 'function') onDone();
      }, dur);
      _cmHideAnimTimers.set(el, tid);
    }

    function closeHomeInfoModal(id, fromHistory = false) {
      hideWithAnim($(id), 170);
      if (!fromHistory) popNav(id);
    }

    // NATIVE BACK GESTURE / HISTORY API MANAGER
    const navStack = [];
    let isHandlingPopState = false;
    let ignoreNextPop = 0;
    let pendingHomePillHistorySync = false;
    let navPendingReplaceTag = null;

    function hasAnyHomeExpanded() {
      return !!(state.playlistsPanelOpen || state.recentSongsExpanded || state.looseSongsExpanded);
    }

    function collapseAllHomeExpanded(skipHistory) {
      const hadAny = hasAnyHomeExpanded();
      state.playlistsPanelOpen = false;
      state.recentSongsExpanded = false;
      state.looseSongsExpanded = false;

      const hubCard = $('playlists-hub-card');
      const plCollapse = $('hub-pl-extra-collapse');
      const plBtn = $('btn-toggle-playlists-pill');
      if (hubCard) hubCard.classList.remove('open');
      if (plCollapse) {
        plCollapse.classList.remove('is-open');
        plCollapse.setAttribute('aria-hidden', 'true');
      }
      if (plBtn) {
        plBtn.setAttribute('aria-expanded', 'false');
        if (typeof plBtn.blur === 'function') plBtn.blur();
        const rem = plBtn.dataset.remainingCount || '';
        const lbl = plBtn.querySelector('span');
        if (lbl) lbl.textContent = rem ? `Ver mais (${rem})` : 'Ver mais';
      }

      const recCollapse = $('recent-extra-collapse');
      const recBtn = $('btn-toggle-recent-all');
      if (recCollapse) {
        recCollapse.classList.remove('is-open');
        recCollapse.setAttribute('aria-hidden', 'true');
      }
      if (recBtn) {
        recBtn.classList.remove('is-expanded');
        recBtn.setAttribute('aria-expanded', 'false');
        if (typeof recBtn.blur === 'function') recBtn.blur();
        const rem = Number(recBtn.dataset.remainingCount) || 0;
        const lbl = recBtn.querySelector('span');
        if (lbl) lbl.textContent = rem > 0 ? `Ver mais (${rem})` : 'Ver mais';
      }

      const looseCard = $('loose-hub-card');
      const looseCollapse = $('loose-extra-collapse');
      const looseBtn = $('btn-toggle-loose-songs');
      if (looseCard) looseCard.classList.remove('open');
      if (looseCollapse) {
        looseCollapse.classList.remove('is-open');
        looseCollapse.setAttribute('aria-hidden', 'true');
      }
      if (looseBtn) {
        looseBtn.classList.remove('is-expanded');
        looseBtn.setAttribute('aria-expanded', 'false');
        if (typeof looseBtn.blur === 'function') looseBtn.blur();
        const rem = looseBtn.dataset.remainingCount || '';
        const lbl = looseBtn.querySelector('span');
        if (lbl) lbl.textContent = rem ? `Ver mais (${rem})` : 'Ver mais';
      }

      if (!skipHistory && navStack[navStack.length - 1] === 'home-expand') {
        popNav('home-expand');
      }
      return hadAny;
    }

    function pushNav(tag) {
      if (navStack[navStack.length - 1] === tag) {
        navPendingReplaceTag = null;
        return;
      }
      if (navPendingReplaceTag && navStack[navStack.length - 1] === navPendingReplaceTag) {
        navStack[navStack.length - 1] = tag;
        navPendingReplaceTag = null;
        try { history.replaceState({ cmNav: tag }, ''); } catch (e) {}
        return;
      }
      navPendingReplaceTag = null;
      if (navStack[navStack.length - 1] === 'drawer' && tag !== 'drawer') {
        navStack[navStack.length - 1] = tag;
        try { history.replaceState({ cmNav: tag }, ''); } catch (e) {}
        return;
      }
      navStack.push(tag);
      try { history.pushState({ cmNav: tag }, ''); } catch (e) {}
    }

    function syncHomePillNavigation() {
      if (isHandlingPopState) return;
      if (ignoreNextPop > 0) {
        pendingHomePillHistorySync = true;
        return;
      }
      pendingHomePillHistorySync = false;
      const homeTags = ['home-tab', 'home-group', 'home-pill-search'];
      let start = navStack.length;
      while (start > 0 && homeTags.includes(navStack[start - 1])) start--;
      const currentCount = navStack.length - start;
      const desired = [];
      if (state.activeTab !== 'Todas') {
        desired.push('home-tab');
        if (state.homeGroupFilter) desired.push('home-group');
        const hv = $('home-view');
        if (hv && hv.classList.contains('is-pill-searching')) desired.push('home-pill-search');
      }
      for (let i = 0; i < Math.min(currentCount, desired.length); i++) {
        navStack[start + i] = desired[i];
      }
      navPendingReplaceTag = null;
      if (currentCount > desired.length) {
        navStack.splice(start + desired.length);
        ignoreNextPop++;
        try { history.go(desired.length - currentCount); } catch (_) { ignoreNextPop--; }
      } else {
        if (currentCount && desired.length) {
          try { history.replaceState({ cmNav: desired[currentCount - 1] }, ''); } catch (_) {}
        }
        for (let i = currentCount; i < desired.length; i++) pushNav(desired[i]);
      }
    }

    function markNavReplace(tag) {
      if (navStack[navStack.length - 1] === tag) {
        navPendingReplaceTag = tag;
      }
    }

    function popNav(tag) {
      if (isHandlingPopState) return;
      const idx = navStack.lastIndexOf(tag);
      if (idx !== -1) {
        navStack.splice(idx, 1);
        if (navPendingReplaceTag === tag) navPendingReplaceTag = null;
        ignoreNextPop++;
        try { history.back(); } catch (e) { ignoreNextPop = Math.max(0, ignoreNextPop - 1); }
      }
    }

    function popNavTo(tag) {
      if (isHandlingPopState) return;
      const idx = navStack.lastIndexOf(tag);
      if (idx === -1) return;
      const count = navStack.length - idx;
      navStack.splice(idx);
      navPendingReplaceTag = null;
      if (count > 0) {
        ignoreNextPop++;
        try { history.go(-count); } catch (e) { ignoreNextPop = Math.max(0, ignoreNextPop - 1); }
      }
    }

    let stageHomeNavArmed = false;
    function armStageHomeNav() {
      if (!state.stageMode) return;
      if (!navStack.includes('stage-home')) {
        pushNav('stage-home');
      }
      stageHomeNavArmed = true;
    }

    window.addEventListener('popstate', () => {
      if (ignoreNextPop > 0) {
        ignoreNextPop--;
        if (ignoreNextPop === 0 && pendingHomePillHistorySync) syncHomePillNavigation();
        return;
      }
      if (navStack.length === 0) {
        const homeVisPop = $('home-view') && !$('home-view').classList.contains('view-hidden');
        if (state.stageMode && homeVisPop) {
          stageHomeNavArmed = false;
          confirmExitStageMode(true);
        }
        return;
      }
      if (
        navStack[navStack.length - 1] === 'tuner' &&
        typeof tunerState !== 'undefined' &&
        tunerState.open &&
        (performance.now() - (tunerState.openedAt || 0)) < 380
      ) {
        try { history.pushState({ cmNav: 'tuner' }, ''); } catch (e) {}
        return;
      }
      const top = navStack.pop();
      if (navPendingReplaceTag === top) navPendingReplaceTag = null;
      isHandlingPopState = true;
      try {
        if (top === 'ctrl-pop') closeCtrlPops(true);
        else if (top === 'direct-edit') setDirectEditMode(null, true, true);
        else if (top === 'chord-modal') closeChordModal(true);
        else if (top === 'cm-dialog') closeCmDialog(true);
        else if (top === 'scroll-suggest-info' && typeof closeScrollSuggestInfoModal === 'function') closeScrollSuggestInfoModal(true);
        else if (top === 'scroll-auto-info' && typeof closeScrollAutoInfoModal === 'function') closeScrollAutoInfoModal(true);
        else if (top === 'metronome') closeMetronomeView(true);
        else if (top === 'tuner') closeTunerView(true);
        else if (top === 'account-modal') closeAccountModal(true);
        else if (top === 'settings-section') {
          if (typeof setSettingsSection === 'function') setSettingsSection('main', 'back', true);
          if (typeof syncSettingsModalUI === 'function') syncSettingsModalUI();
        }
        else if (top === 'settings') closeSettingsModal(true);
        else if (top === 'legal-doc-modal' || top === 'home-help-modal') closeHomeInfoModal(top, true);
        else if (top === 'drawer-subview') {
          if (typeof window.showDrawerSubview === 'function') window.showDrawerSubview('drawer-view-main', { skipHistory: true });
        }
        else if (top === 'drawer') closeSideDrawer(true);
        else if (top === 'home-search-scoped') {
          if (typeof closeHomeScopedSearchOverlay === 'function') closeHomeScopedSearchOverlay(true, true);
        }
        else if (top === 'home-search-artist') {
          if (typeof handleHomeSearchPopTag === 'function') handleHomeSearchPopTag('artist');
        }
        else if (top === 'home-search-style') {
          if (typeof handleHomeSearchPopTag === 'function') handleHomeSearchPopTag('style');
        }
        else if (top === 'home-search-results') {
          if (typeof handleHomeSearchPopTag === 'function') handleHomeSearchPopTag('results');
        }
        else if (top === 'home-pill-search') {
          if (typeof window.closeHeaderPillSearch === 'function') window.closeHeaderPillSearch(true);
        }
        else if (top === 'home-search-online') returnToLocalSearch();
        else if (top === 'home-search') exitRepertoireSearchMode(true, true);
        else if (top === 'song-modal') closeSongModal(true);
        else if (top === 'playlist-modal') closePlaylistModal(true);
        else if (top === 'setlist-quick-queue' && typeof closeSetlistQuickQueueModal === 'function') closeSetlistQuickQueueModal(true);
        else if (top === 'queue-help-modal' && typeof closeQueueHelpModal === 'function') closeQueueHelpModal(true);
        else if (top === 'queue-subview') {
          if (typeof queueDraftState !== 'undefined' && queueDraftState) {
            queueDraftState.otherPlaylistId = '';
            queueDraftState.otherCategoryVal = '';
            if (typeof renderQueueBuilderLists === 'function') renderQueueBuilderLists();
          }
        }
        else if (top === 'queue-modal') closeQueueBuilderModal(true);
        else if (top === 'queue-mode-modal') closeQueuePlayModeModal(true);
        else if (top === 'pl-play-mode-modal') closePlaylistPlayModePopup(true);
        else if (top === 'pl-rename-modal') closePlaylistRenamePopup(true);
        else if (top === 'playlist-view-modal') closePlaylistViewModal(true);
        else if (top === 'move-pl-modal') closeMoveToPlaylistModal(true);
        else if (top === 'online-pl-pop') closeOnlinePlaylistPopover(true);
        else if (top === 'online-direct-edit') exitOnlineDirectEdit(true, true);
        else if (top === 'online-preview-modal') closeOnlinePreviewModal(true);
        else if (top === 'online-modal') closeOnlineModal(true);
        else if (top === 'playlist-settings-modal') closePlaylistSettingsModal(true);
        else if (top === 'pl-playback-settings-modal' && typeof closePlaylistPlaybackSettingsModal === 'function') closePlaylistPlaybackSettingsModal(true);
        else if (top === 'recent-settings-modal') closeRecentSettingsModal(true);
        else if (top === 'custom-tab-modal') closeCustomTabModal(true);
        else if (top === 'stage-mode-modal') closeStageModeModal(true);
        else if (top === 'home-group') {
          state.homeGroupFilter = null;
          state.homeGroupSearchQuery = '';
          if (typeof renderHome === 'function') renderHome({ skipEntryAnim: true });
        }
        else if (top === 'home-expand') {
          collapseAllHomeExpanded(true);
        }
        else if (top === 'home-tab') {
          activateHomeTab('Todas', true);
          if (typeof renderHome === 'function') renderHome({ skipEntryAnim: true });
        }
        else if (top === 'reader') closeReader(true);
        else if (top === 'stage-home') confirmExitStageMode(true);
      } finally {
        isHandlingPopState = false;
      }
    });

    let _stageExitConfirmOpen = false;
    async function confirmExitStageMode(fromPopState) {
      if (!state.stageMode || _stageExitConfirmOpen) return;
      _stageExitConfirmOpen = true;
      try {
        const ok = await cmConfirm('Deseja realmente sair do Modo Palco?', {
          title: 'Sair do Modo Palco',
          confirmLabel: 'Sair',
          cancelLabel: 'Continuar',
          replaceNavOnCancel: 'stage-home'
        });
        if (ok) {
          state.stageMode = false;
          stageHomeNavArmed = false;
          try { localStorage.setItem('ciframaster_stage_mode', '0'); } catch (err) {}
          if (typeof resetStageRecentSongs === 'function') resetStageRecentSongs();
          if (typeof clearActivePlaylistSession === 'function') clearActivePlaylistSession(true);
          if (typeof stopStageNextCountdown === 'function') stopStageNextCountdown();
          if (typeof syncStageWakeLock === 'function') syncStageWakeLock();
          if (typeof syncStageModeUI === 'function') syncStageModeUI();
          if (typeof renderHome === 'function') renderHome({ skipEntryAnim: true });
          if (typeof cmHaptic === 'function') cmHaptic(10);
          showToast('Modo Palco desativado.', 'info');
          if (!fromPopState && navStack.includes('stage-home')) {
            popNav('stage-home');
          }
        } else if (state.stageMode) {
          if (!navStack.includes('stage-home')) {
            stageHomeNavArmed = false;
          } else {
            stageHomeNavArmed = true;
          }
        }
      } finally {
        _stageExitConfirmOpen = false;
      }
    }

    // MICRO-VIBRAÇÃO TÁTIL OPCIONAL (ANDROID)
    function cmHaptic(pattern) {
      try {
        if (navigator && typeof navigator.vibrate === 'function') {
          navigator.vibrate(pattern || 8);
        }
      } catch (e) {}
    }

    // INDICADOR DISCRETO DE STATUS OFFLINE
    function syncOfflineStatusUI() {
      const badge = $('home-offline-badge');
      if (!badge) return;
      const isOff = typeof navigator !== 'undefined' && navigator.onLine === false;
      badge.classList.toggle('view-hidden', !isOff);
    }

    // DIÁLOGOS PRÓPRIOS (SUBSTITUEM CONFIRM / PROMPT NATIVOS DO NAVEGADOR)
    let _cmDialogResolver = null;
    let _cmDialogDefaultVal = null;
    let _cmDialogReplaceOnCancel = null;

    function closeCmDialog(skipHistory, resultVal) {
      const modal = $('cm-dialog-modal');
      const resolve = _cmDialogResolver;
      const fallback = _cmDialogDefaultVal;
      const replaceTag = _cmDialogReplaceOnCancel;
      _cmDialogResolver = null;
      _cmDialogDefaultVal = null;
      _cmDialogReplaceOnCancel = null;
      const finalVal = arguments.length >= 2 ? resultVal : fallback;
      const wasOpen = !!(modal && !modal.classList.contains('view-hidden'));
      if (wasOpen) {
        if (typeof hideWithAnim === 'function') hideWithAnim(modal, 150);
        else modal.classList.add('view-hidden');
        if (skipHistory !== true) {
          if (replaceTag && finalVal === fallback && navStack[navStack.length - 1] === 'cm-dialog') {
            navStack[navStack.length - 1] = replaceTag;
            try { history.replaceState({ cmNav: replaceTag }, ''); } catch (e) {}
            if (replaceTag === 'stage-home') stageHomeNavArmed = true;
          } else if (typeof popNav === 'function') {
            popNav('cm-dialog');
          }
        }
      }
      if (typeof resolve === 'function') {
        resolve(finalVal);
      }
    }

    function openCmDialog(cfg) {
      return new Promise((resolve) => {
        const modal = $('cm-dialog-modal');
        const titleEl = $('cm-dialog-title');
        const msgEl = $('cm-dialog-msg');
        const inpEl = $('cm-dialog-input');
        const actsEl = $('cm-dialog-actions');
        if (!modal || !titleEl || !msgEl || !inpEl || !actsEl) {
          resolve(cfg && 'cancelValue' in cfg ? cfg.cancelValue : false);
          return;
        }
        if (_cmDialogResolver) {
          const prev = _cmDialogResolver;
          const prevDef = _cmDialogDefaultVal;
          _cmDialogResolver = null;
          prev(prevDef);
        }
        _cmDialogResolver = resolve;
        _cmDialogDefaultVal = cfg && 'cancelValue' in cfg ? cfg.cancelValue : false;
        _cmDialogReplaceOnCancel = (cfg && cfg.replaceNavOnCancel) || null;

        titleEl.textContent = (cfg && cfg.title) || 'Confirmar';
        const msg = (cfg && cfg.message) || '';
        msgEl.textContent = msg;
        msgEl.classList.toggle('view-hidden', !msg);

        const isPrompt = !!(cfg && cfg.input);
        inpEl.classList.toggle('view-hidden', !isPrompt);
        if (isPrompt) {
          inpEl.value = cfg.defaultValue !== undefined ? String(cfg.defaultValue) : '';
          inpEl.placeholder = cfg.placeholder || '';
        }

        const buttons = (cfg && Array.isArray(cfg.buttons) && cfg.buttons.length)
          ? cfg.buttons
          : [
              { label: 'Cancelar', value: false, cls: '' },
              { label: 'Confirmar', value: true, cls: 'btn-primary' }
            ];
        actsEl.classList.toggle('is-stacked', !!(cfg && cfg.stacked) || buttons.length >= 3);
        actsEl.innerHTML = '';
        buttons.forEach((b) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          if (b.cls) btn.className = b.cls;
          btn.textContent = b.label;
          btn.addEventListener('click', () => {
            if (isPrompt && b.submitInput) {
              closeCmDialog(false, inpEl.value);
            } else {
              closeCmDialog(false, b.value);
            }
          });
          actsEl.appendChild(btn);
        });

        inpEl.onkeydown = (ev) => {
          if (ev.key === 'Enter') {
            ev.preventDefault();
            closeCmDialog(false, inpEl.value);
          } else if (ev.key === 'Escape') {
            ev.preventDefault();
            closeCmDialog(false, null);
          }
        };
        modal.onclick = (ev) => {
          if (ev.target === modal) closeCmDialog(false, _cmDialogDefaultVal);
        };

        cancelHideAnim(modal);
        const wasOpen = !modal.classList.contains('view-hidden');
        modal.classList.remove('view-hidden');
        if (!wasOpen && typeof pushNav === 'function') pushNav('cm-dialog');
        if (isPrompt) {
          setTimeout(() => { inpEl.focus(); inpEl.select(); }, 40);
        }
      });
    }

    function cmConfirm(message, opts) {
      const o = opts || {};
      return openCmDialog({
        title: o.title || 'Confirmar',
        message: message || '',
        cancelValue: false,
        replaceNavOnCancel: o.replaceNavOnCancel || null,
        buttons: [
          { label: o.cancelLabel || 'Cancelar', value: false, cls: '' },
          { label: o.confirmLabel || 'Confirmar', value: true, cls: o.danger ? 'cm-dialog-btn-danger' : 'btn-primary' }
        ]
      });
    }

    function cmPrompt(message, defaultVal, opts) {
      const o = opts || {};
      return openCmDialog({
        title: o.title || 'Digite',
        message: message || '',
        input: true,
        defaultValue: defaultVal !== undefined ? defaultVal : '',
        placeholder: o.placeholder || '',
        cancelValue: null,
        buttons: [
          { label: o.cancelLabel || 'Cancelar', value: null, cls: '' },
          { label: o.confirmLabel || 'Aplicar', submitInput: true, cls: 'btn-primary' }
        ]
      });
    }

    function cmChoice(title, message, options) {
      const buttons = (options || []).map(opt => ({
        label: opt.label,
        value: opt.value,
        cls: opt.danger ? 'cm-dialog-btn-danger' : (opt.primary ? 'btn-primary' : '')
      }));
      buttons.push({ label: 'Cancelar', value: null, cls: 'btn-ghost' });
      return openCmDialog({
        title: title || 'Escolher opção',
        message: message || '',
        stacked: true,
        cancelValue: null,
        buttons
      });
    }

    // DURAÇÃO ESTIMADA DE CIFRA E PLAYLIST
    function parseDurationToSec(raw) {
      if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) return Math.round(raw);
      const s = String(raw || '').trim();
      if (!s) return 0;
      const m = s.match(/^(\d{1,2}):(\d{2})$/);
      if (m) return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
      const mins = parseFloat(s.replace(',', '.'));
      if (Number.isFinite(mins) && mins > 0 && mins < 40) return Math.round(mins * 60);
      return 0;
    }

    function estimateSongDurationSec(song) {
      if (!song) return 210;
      const explicit = parseDurationToSec(song.duration);
      if (explicit >= 30 && explicit <= 1800) return explicit;
      const lines = String(song.content || '').split('\n').filter(l => l.trim().length > 0);
      if (!lines.length) return 195;
      // ~3.5s por linha útil (acorde+letra), calibrado entre 2m15s e 6m30s
      return Math.max(135, Math.min(390, Math.round(lines.length * 3.4)));
    }

    function formatDurationShort(totalSec) {
      const sec = Math.max(0, Math.round(Number(totalSec) || 0));
      if (!sec) return '';
      const mins = Math.max(1, Math.round(sec / 60));
      if (mins < 60) return `${mins} min`;
      const h = Math.floor(mins / 60);
      const rem = mins % 60;
      return rem > 0 ? `${h}h ${rem}min` : `${h}h`;
    }

    function formatPlaylistTotalDuration(songsList) {
      if (!Array.isArray(songsList) || !songsList.length) return '';
      let total = 0;
      for (const s of songsList) total += estimateSongDurationSec(s);
      return formatDurationShort(total);
    }

    function getRefUrlLabel(url) {
      const u = String(url || '').toLowerCase();
      if (u.includes('youtube.com') || u.includes('youtu.be')) return 'YouTube';
      if (u.includes('spotify.com')) return 'Spotify';
      if (u.includes('deezer.com')) return 'Deezer';
      if (u.includes('soundcloud.com')) return 'SoundCloud';
      return 'Referência';
    }

    // GERADOR ZIP PURO (ZERO DEPENDÊNCIAS, 100% OFFLINE — FORMATO PKZIP STORE + CRC32)
    function buildZipBlob(entries) {
      const enc = new TextEncoder();
      const crcTable = new Uint32Array(256);
      for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) {
          c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
        }
        crcTable[n] = c >>> 0;
      }
      const crc32 = (bytes) => {
        let c = 0xffffffff;
        for (let i = 0; i < bytes.length; i++) {
          c = crcTable[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
        }
        return (c ^ 0xffffffff) >>> 0;
      };

      const now = new Date();
      const dosTime = ((now.getHours() & 0x1f) << 11) | ((now.getMinutes() & 0x3f) << 5) | ((now.getSeconds() >> 1) & 0x1f);
      const dosDate = (((Math.max(1980, now.getFullYear()) - 1980) & 0x7f) << 9) | (((now.getMonth() + 1) & 0x0f) << 5) | (now.getDate() & 0x1f);

      const localParts = [];
      const centralParts = [];
      let offset = 0;

      for (const entry of entries) {
        const nameBytes = enc.encode(String(entry.name || 'cifra.txt'));
        const dataBytes = entry.data instanceof Uint8Array ? entry.data : enc.encode(String(entry.content || ''));
        const crc = crc32(dataBytes);

        const lh = new ArrayBuffer(30 + nameBytes.length);
        const lv = new DataView(lh);
        lv.setUint32(0, 0x04034b50, true);
        lv.setUint16(4, 20, true);
        lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
        lv.setUint16(8, 0, true);      // STORE
        lv.setUint16(10, dosTime, true);
        lv.setUint16(12, dosDate, true);
        lv.setUint32(14, crc, true);
        lv.setUint32(18, dataBytes.length, true);
        lv.setUint32(22, dataBytes.length, true);
        lv.setUint16(26, nameBytes.length, true);
        lv.setUint16(28, 0, true);
        new Uint8Array(lh, 30).set(nameBytes);

        const ch = new ArrayBuffer(46 + nameBytes.length);
        const cv = new DataView(ch);
        cv.setUint32(0, 0x02014b50, true);
        cv.setUint16(4, 20, true);
        cv.setUint16(6, 20, true);
        cv.setUint16(8, 0x0800, true);
        cv.setUint16(10, 0, true);
        cv.setUint16(12, dosTime, true);
        cv.setUint16(14, dosDate, true);
        cv.setUint32(16, crc, true);
        cv.setUint32(20, dataBytes.length, true);
        cv.setUint32(24, dataBytes.length, true);
        cv.setUint16(28, nameBytes.length, true);
        cv.setUint16(30, 0, true);
        cv.setUint16(32, 0, true);
        cv.setUint16(34, 0, true);
        cv.setUint16(36, 0, true);
        cv.setUint32(38, 0, true);
        cv.setUint32(42, offset, true);
        new Uint8Array(ch, 46).set(nameBytes);

        localParts.push(new Uint8Array(lh), dataBytes);
        centralParts.push(new Uint8Array(ch));
        offset += 30 + nameBytes.length + dataBytes.length;
      }

      let centralSize = 0;
      for (const p of centralParts) centralSize += p.length;

      const eocd = new ArrayBuffer(22);
      const ev = new DataView(eocd);
      ev.setUint32(0, 0x06054b50, true);
      ev.setUint16(4, 0, true);
      ev.setUint16(6, 0, true);
      ev.setUint16(8, entries.length, true);
      ev.setUint16(10, entries.length, true);
      ev.setUint32(12, centralSize, true);
      ev.setUint32(16, offset, true);
      ev.setUint16(20, 0, true);

      return new Blob([...localParts, ...centralParts, new Uint8Array(eocd)], { type: 'application/zip' });
    }


const NEW_ITEMS_KEY = 'ciframaster_new_items';
function _loadNewItems() {
  try {
    const raw = localStorage.getItem(NEW_ITEMS_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    if (parsed && typeof parsed === 'object') {
      return {
        songs: Array.isArray(parsed.songs) ? parsed.songs : [],
        playlists: Array.isArray(parsed.playlists) ? parsed.playlists : []
      };
    }
  } catch (e) {}
  return { songs: [], playlists: [] };
}
function markItemAsNew(type, id) {
  if (!id) return;
  const data = _loadNewItems();
  const key = type === 'playlist' ? 'playlists' : 'songs';
  if (!data[key].includes(id)) {
    data[key].push(id);
    try { localStorage.setItem(NEW_ITEMS_KEY, JSON.stringify(data)); } catch (e) {}
  }
}
function isNewItem(type, id) {
  if (!id) return false;
  const data = _loadNewItems();
  const key = type === 'playlist' ? 'playlists' : 'songs';
  return data[key].includes(id);
}
function clearNewItem(type, id) {
  if (!id) return;
  const data = _loadNewItems();
  const key = type === 'playlist' ? 'playlists' : 'songs';
  if (data[key].includes(id)) {
    data[key] = data[key].filter(x => x !== id);
    try { localStorage.setItem(NEW_ITEMS_KEY, JSON.stringify(data)); } catch (e) {}
  }
}
