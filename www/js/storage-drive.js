    // PERSISTENCE
    function cleanSongTitleText(title) {
      return String(title || '')
        .replace(/\s*[\(\[]\s*cifra\s+verificada\s*[\)\]]/gi, '')
        .replace(/\s*[-–|]\s*cifra\s+verificada\b/gi, '')
        .replace(/\bcifra\s+verificada\b/gi, '')
        .replace(/\s+/g, ' ')
        .trim();
    }

    function normalizeScrollTiming(raw, song) {
      const base = (raw && typeof raw === 'object') ? raw : {};
      let durationSec = Number(base.durationSec);
      if (!Number.isFinite(durationSec) || durationSec < 25 || durationSec > 1800) {
        const parsedSongDur = (typeof parseDurationToSec === 'function' && song)
          ? parseDurationToSec(song.duration)
          : 0;
        durationSec = (parsedSongDur >= 25 && parsedSongDur <= 1800) ? parsedSongDur : 0;
      } else {
        durationSec = Math.round(durationSec);
      }

      const validSources = ['deezer', 'manual', 'calibrated', 'html', 'estimated'];
      const durationSource = validSources.includes(base.durationSource)
        ? base.durationSource
        : (durationSec > 0 ? 'deezer' : 'estimated');

      const rawIntro = Number(base.introDelaySec);
      const introDelaySec = Number.isFinite(rawIntro)
        ? Math.max(0, Math.min(45, Math.round(rawIntro * 10) / 10))
        : 0;

      const rawPace = Number(base.paceFactor);
      const paceFactor = Number.isFinite(rawPace)
        ? Math.max(0.55, Math.min(1.85, Math.round(rawPace * 1000) / 1000))
        : 1;

      const sectionPaces = {};
      if (base.sectionPaces && typeof base.sectionPaces === 'object' && !Array.isArray(base.sectionPaces)) {
        Object.entries(base.sectionPaces).forEach(([k, v]) => {
          const cleanKey = String(k || '').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
          const num = Number(v);
          if (cleanKey && Number.isFinite(num)) {
            const clamped = Math.max(0.55, Math.min(1.85, Math.round(num * 1000) / 1000));
            if (Math.abs(clamped - 1) >= 0.005) {
              sectionPaces[cleanKey] = clamped;
            }
          }
        });
      }

      const rawLearned = Number(base.learnedSamples);
      const learnedSamples = Number.isFinite(rawLearned) ? Math.max(0, Math.round(rawLearned)) : 0;

      const anchors = Array.isArray(base.anchors)
        ? base.anchors
            .map(a => ({
              rawLine: Number(a && a.rawLine),
              sec: Number(a && a.sec)
            }))
            .filter(a => Number.isInteger(a.rawLine) && a.rawLine >= 0 && Number.isFinite(a.sec) && a.sec >= 0)
            .sort((a, b) => a.rawLine - b.rawLine || a.sec - b.sec)
        : [];

      return { durationSec, durationSource, introDelaySec, paceFactor, sectionPaces, learnedSamples, anchors };
    }

    function ensureSongOriginals(song) {
      if (!song) return song;
      if (typeof song.title === 'string' && /cifra\s+verificada/i.test(song.title)) {
        const cleanedTitle = cleanSongTitleText(song.title);
        if (cleanedTitle) song.title = cleanedTitle;
      }
      if (!song.originalKey) {
        song.originalKey = song.key || detectKeyFromContent(song.content);
      }
      if (typeof song.originalCapo !== 'number') {
        song.originalCapo = Number(song.capo || 0);
      }
      if (typeof song.originalContent !== 'string') {
        song.originalContent = song.content || '';
      }
      if (!Number.isFinite(Number(song.updatedAt))) {
        song.updatedAt = 0;
      }
      if (song.scrollTiming && typeof song.scrollTiming === 'object') {
        song.scrollTiming = normalizeScrollTiming(song.scrollTiming, song);
      }
      return song;
    }

    function hasSavedOriginalDiff(song) {
      if (!song) return false;
      ensureSongOriginals(song);
      return (song.content || '') !== (song.originalContent || '') ||
             (song.key || '') !== (song.originalKey || '') ||
             Number(song.capo || 0) !== Number(song.originalCapo || 0);
    }

    function createDefaultData() {
      return { songs: [], playlists: [] };
    }

    // GOOGLE DRIVE SYNC ENGINE
    const GDRIVE_CLIENT_ID_KEY = 'ciframaster_gdrive_client_id';
    const GDRIVE_TOKEN_KEY = 'ciframaster_gdrive_token';
    const GDRIVE_REFRESH_KEY = 'ciframaster_gdrive_refresh_token';
    const GDRIVE_PENDING_PUSH_KEY = 'ciframaster_gdrive_pending_push';
    const GDRIVE_USER_KEY = 'ciframaster_gdrive_user';
    const GDRIVE_FILE_ID_KEY = 'ciframaster_gdrive_file_id';
    const GDRIVE_LAST_SYNC_KEY = 'ciframaster_gdrive_last_sync';
    const GDRIVE_FILENAME = 'ciframaster-repertorio.json';
    const GDRIVE_SCOPES = 'https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/userinfo.email https://www.googleapis.com/auth/userinfo.profile';

    const DEFAULT_GDRIVE_CLIENT_ID = '500095451824-536fp1g3f5f8f62og16t5lg0oom9incd.apps.googleusercontent.com';
    const LEGACY_BROKEN_CLIENT_ID = '500095451824-536fp1g3f5f8f62og16t5lg0oom9lncd.apps.googleusercontent.com';

    let gdriveState = {
      clientId: DEFAULT_GDRIVE_CLIENT_ID,
      accessToken: '',
      refreshToken: '',
      offlineRefreshSupported: false,
      pendingPush: false,
      expiresAt: 0,
      userEmail: '',
      userName: '',
      userPicture: '',
      fileId: '',
      lastSyncAt: '',
      tokenClient: null,
      codeClient: null,
      syncTimer: null,
      refreshTimer: null,
      refreshPromise: null,
      _pendingSyncAfterAuth: 'full',
      _fetchingPicture: false,
      _serverConfigLoaded: false,
      isSyncing: false,
      hasSyncError: false,
      lastErrorMsg: '',
      _lastErrorToastAt: 0
    };

    function hasNativeGoogleAuthPlugin() {
      return !!(window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.NativeGoogleAuth);
    }

    function hasPersistentGoogleSession() {
      return hasValidGoogleToken()
        || !!(gdriveState.refreshToken && gdriveState.offlineRefreshSupported)
        || !!(gdriveState.userEmail && hasNativeGoogleAuthPlugin());
    }

    function persistGoogleRefreshToken(rt) {
      const clean = String(rt || '').trim();
      gdriveState.refreshToken = clean;
      try {
        if (clean) localStorage.setItem(GDRIVE_REFRESH_KEY, clean);
        else localStorage.removeItem(GDRIVE_REFRESH_KEY);
      } catch (e) {}
      if (typeof CifraMasterIDB !== 'undefined' && typeof CifraMasterIDB.set === 'function') {
        CifraMasterIDB.set(GDRIVE_REFRESH_KEY, clean).catch(() => {});
      }
    }

    function setGooglePendingPush(pending) {
      gdriveState.pendingPush = !!pending;
      try {
        if (gdriveState.pendingPush) localStorage.setItem(GDRIVE_PENDING_PUSH_KEY, '1');
        else localStorage.removeItem(GDRIVE_PENDING_PUSH_KEY);
      } catch (e) {}
    }

    function setGoogleDriveError(hasErr, msg) {
      gdriveState.hasSyncError = !!hasErr;
      gdriveState.lastErrorMsg = hasErr ? String(msg || 'Falha na sincronização') : '';
      updateGoogleDriveUI();
    }

    function notifyDriveFailure(msg, forceToast) {
      const text = String(msg || 'Falha ao sincronizar com o Google Drive.');
      setGoogleDriveError(true, text);
      const allowBgToast = !state.syncPrefs || state.syncPrefs.showSyncToast !== false;
      const now = Date.now();
      if (forceToast || (allowBgToast && now - (gdriveState._lastErrorToastAt || 0) > 15000)) {
        gdriveState._lastErrorToastAt = now;
        showToast(text, 'error');
      }
    }

    function loadGoogleDriveSession() {
      try {
        let savedCid = (localStorage.getItem(GDRIVE_CLIENT_ID_KEY) || '').trim();
        if (savedCid === LEGACY_BROKEN_CLIENT_ID) {
          savedCid = DEFAULT_GDRIVE_CLIENT_ID;
          localStorage.setItem(GDRIVE_CLIENT_ID_KEY, savedCid);
        }
        gdriveState.clientId = savedCid || DEFAULT_GDRIVE_CLIENT_ID;
        gdriveState.fileId = (localStorage.getItem(GDRIVE_FILE_ID_KEY) || '').trim();
        gdriveState.lastSyncAt = (localStorage.getItem(GDRIVE_LAST_SYNC_KEY) || '').trim();
        gdriveState.refreshToken = (localStorage.getItem(GDRIVE_REFRESH_KEY) || '').trim();
        gdriveState.pendingPush = localStorage.getItem(GDRIVE_PENDING_PUSH_KEY) === '1';
        const uRaw = localStorage.getItem(GDRIVE_USER_KEY);
        if (uRaw) {
          const u = JSON.parse(uRaw);
          gdriveState.userEmail = u.email || '';
          gdriveState.userName = u.name || '';
          gdriveState.userPicture = u.picture || '';
        }
        const tRaw = localStorage.getItem(GDRIVE_TOKEN_KEY);
        if (tRaw) {
          const t = JSON.parse(tRaw);
          if (t && t.accessToken && t.expiresAt && Date.now() < t.expiresAt - 30000) {
            gdriveState.accessToken = t.accessToken;
            gdriveState.expiresAt = t.expiresAt;
            scheduleSilentGoogleRefresh();
          }
        }
      } catch (e) {}
    }

    async function fetchServerGoogleClientId(force) {
      if (hasNativeGoogleAuthPlugin()) {
        gdriveState._serverConfigLoaded = true;
        gdriveState.offlineRefreshSupported = false;
        return gdriveState.clientId || '';
      }
      if (gdriveState._serverConfigLoaded && !force && gdriveState.clientId) {
        return gdriveState.clientId;
      }
      try {
        const resp = await fetch('/api/google/config', { cache: 'no-store' });
        if (resp.ok) {
          const data = await resp.json();
          gdriveState._serverConfigLoaded = true;
          gdriveState.offlineRefreshSupported = !!(data && data.offline_refresh);
          const serverCid = (data && data.client_id ? String(data.client_id) : '').trim().replace(/^["']|["']$/g, '');
          if (serverCid) {
            if (gdriveState.clientId !== serverCid) {
              gdriveState.clientId = serverCid;
              gdriveState.tokenClient = null;
              gdriveState.codeClient = null;
            }
            localStorage.setItem(GDRIVE_CLIENT_ID_KEY, gdriveState.clientId);
            return gdriveState.clientId;
          }
        }
      } catch (e) {}
      return gdriveState.clientId;
    }

    function updateGoogleDriveUI() {
      const statusEl = $('drawer-google-status');
      const btnConnect = $('drawer-google-connect');
      const btnSync = $('drawer-google-sync');
      const subRow = $('drawer-google-subrow');

      const hasToken = hasPersistentGoogleSession();
      const hasAccount = !!(hasToken || gdriveState.userEmail);
      const drawerDisconnected = $('drawer-acc-disconnected');
      const drawerConnected = $('drawer-acc-connected');
      if (drawerDisconnected) drawerDisconnected.classList.toggle('view-hidden', hasAccount);
      if (drawerConnected) drawerConnected.classList.toggle('view-hidden', !hasAccount);

      if (statusEl && btnConnect) {
        if (hasToken) {
          const label = gdriveState.userEmail || gdriveState.userName || 'Conta Google conectada';
          statusEl.innerHTML = `<span style="color:var(--text);font-weight:700;">● Conectado</span><br><span style="font-size:0.78rem;word-break:break-all;">${escapeHtml(label)}</span>`;
          btnConnect.textContent = 'Conta Conectada';
          btnConnect.classList.remove('btn-primary');
          if (btnSync) btnSync.classList.remove('view-hidden');
          if (subRow) subRow.classList.remove('view-hidden');
        } else if (hasAccount) {
          statusEl.innerHTML = `<span style="color:var(--text);font-weight:700;">● Conta vinculada</span><br><span style="font-size:0.78rem;word-break:break-all;">${escapeHtml(gdriveState.userEmail)}</span>`;
          btnConnect.textContent = 'Reconectar';
          btnConnect.classList.remove('btn-primary');
          if (btnSync) btnSync.classList.remove('view-hidden');
          if (subRow) subRow.classList.remove('view-hidden');
        } else {
          statusEl.textContent = 'Conecte sua conta Google para salvar e sincronizar suas cifras no Drive.';
          btnConnect.textContent = 'Conectar Google';
          btnConnect.classList.add('btn-primary');
          if (btnSync) btnSync.classList.add('view-hidden');
          if (subRow) subRow.classList.add('view-hidden');
        }
      }

      const dockAccBtn = $('btn-home-account');
      const avatarPairs = [
        { icon: $('home-dock-account-icon'), img: $('home-dock-account-avatar') },
        { icon: $('header-account-icon'), img: $('header-account-avatar') }
      ];
      avatarPairs.forEach(({ icon, img }) => {
        if (!icon || !img) return;
        if (hasAccount && gdriveState.userPicture) {
          if (img.getAttribute('src') !== gdriveState.userPicture) {
            img.src = gdriveState.userPicture;
          }
          img.alt = gdriveState.userName ? `Foto de ${gdriveState.userName}` : 'Foto da conta Google';
          icon.classList.add('view-hidden');
          img.classList.remove('view-hidden');
        } else {
          img.classList.add('view-hidden');
          img.removeAttribute('src');
          icon.classList.remove('view-hidden');
        }
      });
      if (hasToken && !gdriveState.userPicture && !gdriveState._fetchingPicture) {
        gdriveState._fetchingPicture = true;
        fetchGoogleUserInfo().then(() => {
          gdriveState._fetchingPicture = false;
          if (gdriveState.userPicture) updateGoogleDriveUI();
        }).catch(() => {
          gdriveState._fetchingPicture = false;
        });
      }
      const hasAccountIssue = !!gdriveState.hasSyncError;
      const dockAccAlert = $('home-dock-account-alert');
      if (dockAccAlert) {
        dockAccAlert.classList.toggle('view-hidden', !hasAccountIssue);
      }
      const headerAccAlert = $('header-account-alert');
      if (headerAccAlert) {
        headerAccAlert.classList.toggle('view-hidden', !hasAccountIssue);
      }
      const menuSyncAlert = $('home-menu-sync-alert');
      if (menuSyncAlert) {
        menuSyncAlert.classList.toggle('view-hidden', !hasAccountIssue);
      }
      const drawerLastSyncEl = $('drawer-account-last-sync');
      if (drawerLastSyncEl) {
        if (hasAccountIssue) {
          drawerLastSyncEl.textContent = 'Falha na sincronização. Tente novamente.';
          drawerLastSyncEl.classList.add('is-error');
        } else {
          drawerLastSyncEl.classList.remove('is-error');
          if (gdriveState.lastSyncAt) {
            drawerLastSyncEl.textContent = `Última sincronização: ${formatLastSyncDateTime(gdriveState.lastSyncAt)}`;
          } else {
            drawerLastSyncEl.textContent = 'Ainda não sincronizado';
          }
        }
      }
      const drawerCountsEl = $('drawer-account-counts');
      if (drawerCountsEl && typeof state !== 'undefined') {
        const sCnt = Array.isArray(state.songs) ? state.songs.length : 0;
        const pCnt = Array.isArray(state.playlists) ? state.playlists.length : 0;
        drawerCountsEl.textContent = `${sCnt} ${sCnt === 1 ? 'cifra' : 'cifras'} · ${pCnt} ${pCnt === 1 ? 'setlist' : 'setlists'}`;
      }
      if (dockAccBtn) {
        if (hasAccountIssue) {
          dockAccBtn.title = gdriveState.lastErrorMsg || 'Falha na conta ou sincronização';
        } else {
          dockAccBtn.title = hasAccount
            ? (gdriveState.userName || gdriveState.userEmail || 'Conta Google conectada')
            : 'Conta Google';
        }
      }
      const drawerAccName = $('drawer-account-name');
      const drawerAccSub = $('drawer-account-sub');
      const drawerAccStatus = $('drawer-account-status');
      if (drawerAccName) {
        drawerAccName.textContent = hasAccount
          ? (gdriveState.userName || 'Conta Google')
          : 'Entrar com Google';
      }
      if (drawerAccSub) {
        if (hasAccount) {
          drawerAccSub.textContent = gdriveState.userEmail || 'Drive conectado';
        } else {
          drawerAccSub.textContent = 'Backup e sincronização na nuvem';
        }
      }
      if (drawerAccStatus) {
        drawerAccStatus.textContent = hasAccountIssue
          ? 'Sincronização precisa de atenção'
          : (hasToken ? 'Google Drive conectado' : 'Sessão pausada');
        drawerAccStatus.classList.toggle('is-error', hasAccountIssue);
        drawerAccStatus.classList.toggle('is-paused', !hasAccountIssue && !hasToken);
      }

      syncAccountModalUI();
    }

    function formatLastSyncDateTime(iso) {
      if (!iso) return 'Nunca sincronizado';
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return 'Nunca sincronizado';
      const pad = (n) => String(n).padStart(2, '0');
      return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} às ${pad(d.getHours())}:${pad(d.getMinutes())}`;
    }

    function recordGoogleDriveSync(ts) {
      const iso = ts || new Date().toISOString();
      gdriveState.lastSyncAt = iso;
      try { localStorage.setItem(GDRIVE_LAST_SYNC_KEY, iso); } catch (e) {}
      updateGoogleDriveUI();
      if (typeof syncSettingsModalUI === 'function') syncSettingsModalUI();
    }

    function syncAccountModalUI() {
      const nameEl = $('acc-modal-name');
      const emailEl = $('acc-modal-email');
      const driveBadge = $('acc-modal-drive-badge');
      const lastSyncEl = $('acc-modal-last-sync');
      const sessionEl = $('acc-modal-session');
      const alertRow = $('acc-modal-alert-row');
      const repEl = $('acc-modal-repertoire');
      const iconEl = $('acc-modal-icon');
      const avatarEl = $('acc-modal-avatar');
      const btnConnect = $('btn-acc-connect');
      const btnSync = $('btn-acc-sync');
      const btnDisconnect = $('btn-acc-disconnect');
      if (!nameEl) return;

      const hasToken = hasPersistentGoogleSession();
      const hasAccount = !!(hasToken || gdriveState.userEmail);
      const songCount = Array.isArray(state.songs) ? state.songs.length : 0;
      const plCount = Array.isArray(state.playlists) ? state.playlists.length : 0;

      if (lastSyncEl) {
        lastSyncEl.textContent = gdriveState.lastSyncAt ? formatLastSyncDateTime(gdriveState.lastSyncAt) : 'Ainda não feito';
      }

      if (repEl) {
        repEl.textContent = `${songCount} ${songCount === 1 ? 'cifra' : 'cifras'} · ${plCount} ${plCount === 1 ? 'setlist' : 'setlists'}`;
      }

      if (hasAccount && gdriveState.userPicture && avatarEl && iconEl) {
        if (avatarEl.getAttribute('src') !== gdriveState.userPicture) {
          avatarEl.src = gdriveState.userPicture;
        }
        iconEl.classList.add('view-hidden');
        avatarEl.classList.remove('view-hidden');
      } else if (avatarEl && iconEl) {
        avatarEl.classList.add('view-hidden');
        avatarEl.removeAttribute('src');
        iconEl.classList.remove('view-hidden');
      }

      if (hasToken) {
        nameEl.textContent = gdriveState.userName || 'Conta Google';
        emailEl.textContent = gdriveState.userEmail || 'Backup ativo no Google Drive';
        if (driveBadge) {
          driveBadge.textContent = gdriveState.hasSyncError ? 'Atenção' : 'Ativo';
          driveBadge.classList.toggle('is-on', !gdriveState.hasSyncError);
          driveBadge.classList.toggle('is-warn', !!gdriveState.hasSyncError);
        }
        if (alertRow) alertRow.classList.toggle('view-hidden', !gdriveState.hasSyncError);
        if (sessionEl) {
          sessionEl.textContent = gdriveState.hasSyncError
            ? (gdriveState.lastErrorMsg || 'Falha na última sincronização. Tente novamente.')
            : 'Conectado';
        }
        if (btnConnect) btnConnect.classList.add('view-hidden');
        if (btnSync) btnSync.classList.remove('view-hidden');
        if (btnDisconnect) btnDisconnect.classList.remove('view-hidden');
      } else if (hasAccount) {
        nameEl.textContent = gdriveState.userName || 'Conta Google';
        emailEl.textContent = gdriveState.userEmail || 'Backup no Google Drive';
        if (driveBadge) {
          driveBadge.textContent = 'Pausada';
          driveBadge.classList.remove('is-on', 'is-warn');
        }
        if (alertRow) alertRow.classList.toggle('view-hidden', !gdriveState.hasSyncError);
        if (sessionEl) {
          sessionEl.textContent = gdriveState.hasSyncError
            ? (gdriveState.lastErrorMsg || 'Falha na última sincronização. Toque em Sincronizar.')
            : 'Toque em Sincronizar para atualizar seu backup no Drive.';
        }
        if (btnConnect) btnConnect.classList.add('view-hidden');
        if (btnSync) btnSync.classList.remove('view-hidden');
        if (btnDisconnect) btnDisconnect.classList.remove('view-hidden');
      } else {
        nameEl.textContent = 'Modo local';
        emailEl.textContent = 'Conecte sua conta Google para salvar seu repertório na nuvem';
        if (driveBadge) {
          driveBadge.textContent = 'Offline';
          driveBadge.classList.remove('is-on', 'is-warn');
        }
        if (alertRow) alertRow.classList.add('view-hidden');
        if (sessionEl) sessionEl.textContent = 'Não conectado';
        if (btnConnect) {
          btnConnect.textContent = 'Conectar conta Google';
          btnConnect.classList.remove('view-hidden');
        }
        if (btnSync) btnSync.classList.add('view-hidden');
        if (btnDisconnect) btnDisconnect.classList.add('view-hidden');
      }
    }

    function openAccountModal() {
      if (typeof closeSideDrawer === 'function') closeSideDrawer(true);
      syncAccountModalUI();
      const modal = $('account-modal');
      if (!modal) return;
      modal.style.zIndex = '100110';
      cancelHideAnim(modal);
      const wasOpen = !modal.classList.contains('view-hidden');
      modal.classList.remove('view-hidden');
      if (!wasOpen && typeof pushNav === 'function') pushNav('account-modal');
    }

    function closeAccountModal(skipHistory) {
      const modal = $('account-modal');
      if (!modal) return;
      const wasOpen = !modal.classList.contains('view-hidden');
      if (!wasOpen) return;
      if (skipHistory === 'replace') {
        cancelHideAnim(modal);
        modal.classList.add('view-hidden');
        if (typeof markNavReplace === 'function') markNavReplace('account-modal');
        return;
      }
      hideWithAnim(modal, 170);
      if (skipHistory !== true && typeof popNav === 'function') popNav('account-modal');
    }

    function scheduleSilentGoogleRefresh() {
      if (gdriveState.refreshTimer) {
        clearTimeout(gdriveState.refreshTimer);
        gdriveState.refreshTimer = null;
      }
      if (!gdriveState.accessToken || !gdriveState.expiresAt) return;
      if (hasNativeGoogleAuthPlugin()) {
        const msUntilRefresh = Math.max(15000, (gdriveState.expiresAt - Date.now()) - 300000);
        gdriveState.refreshTimer = setTimeout(() => {
          gdriveState.refreshTimer = null;
          refreshGoogleTokenViaNative(true);
        }, msUntilRefresh);
        return;
      }
      if (gdriveState.refreshToken && gdriveState.offlineRefreshSupported) {
        const msUntilRefresh = Math.max(15000, (gdriveState.expiresAt - Date.now()) - 180000);
        gdriveState.refreshTimer = setTimeout(() => {
          gdriveState.refreshTimer = null;
          refreshGoogleTokenViaBackend();
        }, msUntilRefresh);
        return;
      }
      const msUntilExpiry = Math.max(5000, (gdriveState.expiresAt - Date.now()) - 15000);
      gdriveState.refreshTimer = setTimeout(() => {
        gdriveState.refreshTimer = null;
        if (!hasValidGoogleToken()) {
          gdriveState.accessToken = '';
          gdriveState.expiresAt = 0;
          try { localStorage.removeItem(GDRIVE_TOKEN_KEY); } catch (e) {}
          updateGoogleDriveUI();
        }
      }, msUntilExpiry);
    }

    async function refreshGoogleTokenViaNative(forceRefresh) {
      if (!forceRefresh && hasValidGoogleToken()) return true;
      if (!hasNativeGoogleAuthPlugin() || !gdriveState.userEmail) return false;
      if (gdriveState.refreshPromise) return gdriveState.refreshPromise;

      gdriveState.refreshPromise = (async () => {
        try {
          const res = await window.Capacitor.Plugins.NativeGoogleAuth.authorize({ silent: true });
          if (!res || !res.accessToken) return false;
          const expiresIn = 3300;
          gdriveState.accessToken = res.accessToken;
          gdriveState.expiresAt = Date.now() + expiresIn * 1000;
          gdriveState.hasSyncError = false;
          gdriveState.lastErrorMsg = '';
          try {
            localStorage.setItem(GDRIVE_TOKEN_KEY, JSON.stringify({
              accessToken: gdriveState.accessToken,
              expiresAt: gdriveState.expiresAt
            }));
          } catch (e) {}
          scheduleSilentGoogleRefresh();
          updateGoogleDriveUI();
          if (gdriveState.pendingPush) {
            setTimeout(() => { pushToGoogleDriveNow(false); }, 300);
          }
          return true;
        } catch (e) {
          return false;
        } finally {
          gdriveState.refreshPromise = null;
        }
      })();
      return gdriveState.refreshPromise;
    }

    if (typeof document !== 'undefined' && !window._cmNativeDriveResumeBound) {
      window._cmNativeDriveResumeBound = true;
      const tryResumeRefresh = () => {
        if (document.visibilityState === 'hidden') return;
        if (!hasNativeGoogleAuthPlugin() || !gdriveState.userEmail) return;
        const nearExpiry = !gdriveState.expiresAt || (gdriveState.expiresAt - Date.now()) < 300000;
        if (!hasValidGoogleToken() || nearExpiry) {
          refreshGoogleTokenViaNative(true);
        }
      };
      document.addEventListener('visibilitychange', tryResumeRefresh);
      window.addEventListener('online', tryResumeRefresh);
    }

    async function refreshGoogleTokenViaBackend() {
      if (hasValidGoogleToken()) return true;
      if (hasNativeGoogleAuthPlugin() && gdriveState.userEmail) {
        return refreshGoogleTokenViaNative(false);
      }
      await fetchServerGoogleClientId();
      if (!gdriveState.offlineRefreshSupported || !gdriveState.refreshToken) return false;
      if (gdriveState.refreshPromise) return gdriveState.refreshPromise;

      gdriveState.refreshPromise = (async () => {
        try {
          const resp = await fetch('/api/google/refresh', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ refresh_token: gdriveState.refreshToken })
          });
          if (resp.status === 401) {
            persistGoogleRefreshToken('');
            gdriveState.accessToken = '';
            gdriveState.expiresAt = 0;
            try { localStorage.removeItem(GDRIVE_TOKEN_KEY); } catch (e) {}
            updateGoogleDriveUI();
            return false;
          }
          if (!resp.ok) return false;
          const data = await resp.json().catch(() => null);
          if (!data || !data.access_token) return false;
          const expiresIn = parseInt(data.expires_in, 10) || 3500;
          gdriveState.accessToken = data.access_token;
          gdriveState.expiresAt = Date.now() + expiresIn * 1000;
          gdriveState.hasSyncError = false;
          gdriveState.lastErrorMsg = '';
          try {
            localStorage.setItem(GDRIVE_TOKEN_KEY, JSON.stringify({
              accessToken: gdriveState.accessToken,
              expiresAt: gdriveState.expiresAt
            }));
          } catch (e) {}
          scheduleSilentGoogleRefresh();
          updateGoogleDriveUI();
          if (gdriveState.pendingPush) {
            setTimeout(() => { pushToGoogleDriveNow(false); }, 300);
          }
          return true;
        } catch (e) {
          return false;
        } finally {
          gdriveState.refreshPromise = null;
        }
      })();
      return gdriveState.refreshPromise;
    }

    async function handleAuthCodeResponse(codeResp) {
      if (!codeResp || codeResp.error || !codeResp.code) {
        notifyDriveFailure('Não foi possível autenticar com o Google.', true);
        return;
      }
      try {
        const resp = await fetch('/api/google/exchange', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code: codeResp.code, redirect_uri: codeResp.redirect_uri || 'postmessage' })
        });
        if (!resp.ok) {
          notifyDriveFailure('Falha ao concluir login Google no servidor.', true);
          return;
        }
        const data = await resp.json();
        if (data.refresh_token) {
          persistGoogleRefreshToken(data.refresh_token);
        }
        await handleTokenResponse({
          access_token: data.access_token,
          expires_in: data.expires_in
        });
      } catch (e) {
        notifyDriveFailure('Falha de conexão ao autenticar com o Google.', true);
      }
    }

    function ensureGoogleCodeClient() {
      if (!gdriveState.clientId || !gdriveState.offlineRefreshSupported) return null;
      if (!window.google || !window.google.accounts || !window.google.accounts.oauth2 || typeof window.google.accounts.oauth2.initCodeClient !== 'function') {
        return null;
      }
      if (!gdriveState.codeClient || gdriveState._boundCodeClientId !== gdriveState.clientId) {
        gdriveState._boundCodeClientId = gdriveState.clientId;
        gdriveState.codeClient = window.google.accounts.oauth2.initCodeClient({
          client_id: gdriveState.clientId,
          scope: GDRIVE_SCOPES,
          ux_mode: 'popup',
          callback: handleAuthCodeResponse,
          error_callback: () => {
            gdriveState._pendingSyncAfterAuth = 'full';
          }
        });
      }
      return gdriveState.codeClient;
    }

    async function waitForGoogleGsi(maxMs) {
      const deadline = Date.now() + (maxMs || 2500);
      while (Date.now() < deadline) {
        if (window.google && window.google.accounts && window.google.accounts.oauth2) return true;
        await new Promise(r => setTimeout(r, 150));
      }
      return !!(window.google && window.google.accounts && window.google.accounts.oauth2);
    }

    async function handleTokenResponse(tokenResp) {
      const syncMode = gdriveState._pendingSyncAfterAuth || 'full';
      gdriveState._pendingSyncAfterAuth = 'full';
      const resolveSilent = gdriveState._silentResolve;
      gdriveState._silentResolve = null;

      if (!tokenResp || tokenResp.error || !tokenResp.access_token) {
        if (resolveSilent) resolveSilent(false);
        if (syncMode !== 'none') notifyDriveFailure('Não foi possível autenticar com o Google.', true);
        else if (gdriveState.userEmail) setGoogleDriveError(true, 'Sessão Google expirada.');
        return;
      }
      const expiresIn = parseInt(tokenResp.expires_in, 10) || 3500;
      gdriveState.accessToken = tokenResp.access_token;
      gdriveState.expiresAt = Date.now() + expiresIn * 1000;
      gdriveState.hasSyncError = false;
      gdriveState.lastErrorMsg = '';
      localStorage.setItem(GDRIVE_TOKEN_KEY, JSON.stringify({
        accessToken: gdriveState.accessToken,
        expiresAt: gdriveState.expiresAt
      }));
      scheduleSilentGoogleRefresh();
      await fetchGoogleUserInfo();
      updateGoogleDriveUI();
      if (resolveSilent) resolveSilent(true);
      if (syncMode === 'none') return;
      const pulled = await syncFromGoogleDrive(false);
      if (!pulled) {
        await pushToGoogleDriveNow(false);
      }
    }

    const GDRIVE_OAUTH_STATE_KEY = 'ciframaster_gdrive_oauth_state';
    const GDRIVE_OAUTH_REDIRECT_KEY = 'ciframaster_gdrive_oauth_redirect';
    const GDRIVE_TWA_FLAG_KEY = 'ciframaster_is_twa';

    function isStandaloneOrTwaEnvironment() {
      try {
        if (document.referrer && document.referrer.startsWith('android-app://')) {
          sessionStorage.setItem(GDRIVE_TWA_FLAG_KEY, '1');
          return true;
        }
        if (sessionStorage.getItem(GDRIVE_TWA_FLAG_KEY) === '1') return true;
      } catch (e) {}
      try {
        if (window.navigator && window.navigator.standalone === true) return true;
        if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) return true;
      } catch (e) {}
      return false;
    }

    function _generateOAuthNonce() {
      try {
        if (window.crypto && typeof window.crypto.getRandomValues === 'function') {
          const bytes = new Uint8Array(12);
          window.crypto.getRandomValues(bytes);
          return 'cm_oauth_' + Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
        }
      } catch (e) {}
      return 'cm_oauth_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2);
    }

    function startGoogleRedirectLogin() {
      const cid = gdriveState.clientId;
      if (!cid) {
        showToast('Login Google indisponível no momento.');
        return false;
      }
      const stateNonce = _generateOAuthNonce();
      const redirectUri = location.origin + '/';
      try {
        sessionStorage.setItem(GDRIVE_OAUTH_STATE_KEY, stateNonce);
        sessionStorage.setItem(GDRIVE_OAUTH_REDIRECT_KEY, redirectUri);
      } catch (e) {}

      const useCodeFlow = !!gdriveState.offlineRefreshSupported;
      const params = new URLSearchParams({
        client_id: cid,
        redirect_uri: redirectUri,
        response_type: useCodeFlow ? 'code' : 'token',
        scope: GDRIVE_SCOPES,
        state: stateNonce,
        include_granted_scopes: 'true',
        prompt: gdriveState.userEmail ? 'select_account consent' : 'consent'
      });
      if (useCodeFlow) {
        params.set('access_type', 'offline');
      }
      if (gdriveState.userEmail) {
        params.set('login_hint', gdriveState.userEmail);
      }
      window.location.assign('https://accounts.google.com/o/oauth2/v2/auth?' + params.toString());
      return true;
    }

    async function handleGoogleOAuthRedirectCallback() {
      const searchParams = new URLSearchParams(location.search || '');
      const hashParams = new URLSearchParams((location.hash || '').replace(/^#/, ''));
      const qState = searchParams.get('state') || '';
      const hState = hashParams.get('state') || '';
      const incomingState = qState || hState;

      let savedState = '';
      let savedRedirect = '';
      try {
        savedState = sessionStorage.getItem(GDRIVE_OAUTH_STATE_KEY) || '';
        savedRedirect = sessionStorage.getItem(GDRIVE_OAUTH_REDIRECT_KEY) || '';
      } catch (e) {}

      const isOAuthCallback =
        (incomingState && (incomingState === savedState || incomingState.startsWith('cm_oauth_'))) &&
        (searchParams.has('code') || searchParams.has('error') || hashParams.has('access_token') || hashParams.has('error'));

      if (!isOAuthCallback) return false;

      try {
        sessionStorage.removeItem(GDRIVE_OAUTH_STATE_KEY);
        sessionStorage.removeItem(GDRIVE_OAUTH_REDIRECT_KEY);
      } catch (e) {}

      // Limpa code/access_token da barra de endereço imediatamente
      try {
        history.replaceState(history.state, '', location.pathname || '/');
      } catch (e) {}

      if (savedState && incomingState !== savedState) {
        notifyDriveFailure('Falha de validação da autenticação Google. Tente novamente.', true);
        return true;
      }

      const err = searchParams.get('error') || hashParams.get('error');
      if (err) {
        if (err === 'access_denied') showToast('Login Google cancelado.');
        else notifyDriveFailure('Não foi possível autenticar com o Google.', true);
        return true;
      }

      const code = searchParams.get('code');
      if (code) {
        gdriveState._pendingSyncAfterAuth = 'full';
        await handleAuthCodeResponse({
          code,
          redirect_uri: savedRedirect || (location.origin + '/')
        });
        return true;
      }

      const accessToken = hashParams.get('access_token');
      const expiresIn = hashParams.get('expires_in');
      if (accessToken) {
        gdriveState._pendingSyncAfterAuth = 'full';
        await handleTokenResponse({ access_token: accessToken, expires_in: expiresIn });
        return true;
      }
      return false;
    }

    function openDirectGooglePopupLogin() {
      const cid = gdriveState.clientId;
      if (!cid) {
        showToast('Configure o Client ID OAuth no Google Cloud para login direto.');
        return;
      }
      const stateNonce = _generateOAuthNonce();
      const redirectUri = location.origin + '/';
      const authUrl =
        'https://accounts.google.com/o/oauth2/v2/auth' +
        '?client_id=' + encodeURIComponent(cid) +
        '&redirect_uri=' + encodeURIComponent(redirectUri) +
        '&response_type=token' +
        '&scope=' + encodeURIComponent(GDRIVE_SCOPES) +
        '&state=' + encodeURIComponent(stateNonce) +
        '&prompt=' + encodeURIComponent('consent');

      const w = 480, h = 620;
      const left = Math.max(0, Math.round((window.screen.width - w) / 2));
      const top = Math.max(0, Math.round((window.screen.height - h) / 2));
      const popup = window.open(authUrl, 'google_drive_login', `width=${w},height=${h},left=${left},top=${top},scrollbars=yes,resizable=yes`);
      if (!popup) {
        startGoogleRedirectLogin();
        return;
      }
      const timer = setInterval(() => {
        try {
          if (popup.closed) {
            clearInterval(timer);
            return;
          }
          if (popup.location && popup.location.origin === location.origin) {
            const hash = popup.location.hash || '';
            popup.close();
            clearInterval(timer);
            const params = new URLSearchParams(hash.replace(/^#/, ''));
            const accessToken = params.get('access_token');
            const expiresIn = params.get('expires_in');
            const error = params.get('error');
            if (error) {
              showToast('Login Google cancelado.');
              return;
            }
            if (accessToken) {
              handleTokenResponse({ access_token: accessToken, expires_in: expiresIn });
            }
          }
        } catch (e) {}
      }, 250);
    }

    function ensureGoogleTokenClient() {
      if (!gdriveState.clientId) return null;
      if (!window.google || !window.google.accounts || !window.google.accounts.oauth2) {
        return null;
      }
      if (!gdriveState.tokenClient || gdriveState._boundClientId !== gdriveState.clientId) {
        gdriveState._boundClientId = gdriveState.clientId;
        gdriveState.tokenClient = window.google.accounts.oauth2.initTokenClient({
          client_id: gdriveState.clientId,
          scope: GDRIVE_SCOPES,
          callback: handleTokenResponse,
          error_callback: () => {
            gdriveState._pendingSyncAfterAuth = 'full';
            if (gdriveState._silentResolve) {
              const fn = gdriveState._silentResolve;
              gdriveState._silentResolve = null;
              fn(false);
            }
          }
        });
      }
      return gdriveState.tokenClient;
    }

    async function trySilentGoogleRefresh(allowInteractivePopup) {
      if (hasValidGoogleToken()) return true;
      if (hasNativeGoogleAuthPlugin() && gdriveState.userEmail) {
        const nativeOk = await refreshGoogleTokenViaNative(false);
        if (nativeOk) return true;
      }
      if (gdriveState.refreshToken) {
        const bgOk = await refreshGoogleTokenViaBackend();
        if (bgOk) return true;
      }
      if (!gdriveState.userEmail) return false;
      // Nunca dispara popup/aba OAuth em segundo plano para não piscar tela de login ao abrir o app
      if (!allowInteractivePopup) return false;
      if (gdriveState.refreshPromise) return gdriveState.refreshPromise;

      gdriveState.refreshPromise = (async () => {
        try {
          await fetchServerGoogleClientId();
          const ready = await waitForGoogleGsi(2500);
          if (!ready) return false;
          const tc = ensureGoogleTokenClient();
          if (!tc) return false;
          return await new Promise((resolve) => {
            const timeoutId = setTimeout(() => {
              if (gdriveState._silentResolve) {
                gdriveState._silentResolve = null;
                gdriveState._pendingSyncAfterAuth = 'full';
                resolve(false);
              }
            }, 6000);
            gdriveState._pendingSyncAfterAuth = 'none';
            gdriveState._silentResolve = (ok) => {
              clearTimeout(timeoutId);
              resolve(!!ok);
            };
            try {
              tc.requestAccessToken({ prompt: '', login_hint: gdriveState.userEmail });
            } catch (e) {
              clearTimeout(timeoutId);
              gdriveState._silentResolve = null;
              gdriveState._pendingSyncAfterAuth = 'full';
              resolve(false);
            }
          });
        } catch (e) {
          return false;
        } finally {
          gdriveState.refreshPromise = null;
        }
      })();
      return gdriveState.refreshPromise;
    }

    async function connectGoogleDrive(silent) {
      if (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.NativeGoogleAuth) {
        try {
          gdriveState._pendingSyncAfterAuth = silent ? 'none' : 'full';
          const res = await window.Capacitor.Plugins.NativeGoogleAuth.authorize({ silent: !!silent });
          if (res && res.accessToken) {
            await handleTokenResponse({ access_token: res.accessToken, expires_in: 3500 });
            return true;
          }
        } catch (err) {
          if (!silent) {
            const msg = String((err && err.message) || err || '');
            if (!msg.includes('canceled')) {
              notifyDriveFailure('Não foi possível conectar ao Google (' + msg + ').', true);
            }
          }
        }
        return false;
      }
      await fetchServerGoogleClientId(!silent);
      if (!gdriveState.clientId) {
        if (!silent) showToast('Login Google indisponível no momento.');
        return false;
      }
      if (silent) return trySilentGoogleRefresh(false);
      if (isStandaloneOrTwaEnvironment()) {
        return startGoogleRedirectLogin();
      }
      await waitForGoogleGsi(2000);
      if (gdriveState.offlineRefreshSupported) {
        const cc = ensureGoogleCodeClient();
        if (cc) {
          try {
            gdriveState._pendingSyncAfterAuth = 'full';
            cc.requestCode();
            return true;
          } catch (e) {}
        }
      }
      const tc = ensureGoogleTokenClient();
      if (tc) {
        try {
          gdriveState._pendingSyncAfterAuth = 'full';
          const reqOpts = gdriveState.userEmail
            ? { prompt: 'select_account', login_hint: gdriveState.userEmail }
            : { prompt: 'consent' };
          tc.requestAccessToken(reqOpts);
          return true;
        } catch (e) {}
      }
      openDirectGooglePopupLogin();
      return true;
    }

    function disconnectGoogleDrive() {
      const tok = gdriveState.accessToken;
      if (tok && window.google && window.google.accounts && window.google.accounts.oauth2) {
        try { window.google.accounts.oauth2.revoke(tok, () => {}); } catch (e) {}
      }
      if (gdriveState.refreshTimer) {
        clearTimeout(gdriveState.refreshTimer);
        gdriveState.refreshTimer = null;
      }
      gdriveState.accessToken = '';
      gdriveState.expiresAt = 0;
      gdriveState.userEmail = '';
      gdriveState.userName = '';
      gdriveState.userPicture = '';
      gdriveState.fileId = '';
      gdriveState.lastSyncAt = '';
      gdriveState.hasSyncError = false;
      gdriveState.lastErrorMsg = '';
      gdriveState.codeClient = null;
      persistGoogleRefreshToken('');
      setGooglePendingPush(false);
      localStorage.removeItem(GDRIVE_TOKEN_KEY);
      localStorage.removeItem(GDRIVE_USER_KEY);
      localStorage.removeItem(GDRIVE_FILE_ID_KEY);
      localStorage.removeItem(GDRIVE_LAST_SYNC_KEY);
      updateGoogleDriveUI();
      if (typeof syncSettingsModalUI === 'function') syncSettingsModalUI();
    }

    async function fetchGoogleUserInfo() {
      if (!gdriveState.accessToken) return;
      try {
        const resp = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
          headers: { Authorization: `Bearer ${gdriveState.accessToken}` }
        });
        if (resp.ok) {
          const info = await resp.json();
          gdriveState.userEmail = info.email || '';
          gdriveState.userName = info.name || '';
          gdriveState.userPicture = info.picture || '';
          localStorage.setItem(GDRIVE_USER_KEY, JSON.stringify({
            email: gdriveState.userEmail,
            name: gdriveState.userName,
            picture: gdriveState.userPicture
          }));
        }
      } catch (e) {}
    }

    function hasValidGoogleToken() {
      return !!(gdriveState.accessToken && Date.now() < gdriveState.expiresAt - 20000);
    }

    async function findGoogleDriveRepertoireFileId() {
      if (!hasValidGoogleToken()) return null;
      const q = encodeURIComponent(`name = '${GDRIVE_FILENAME}' and trashed = false`);
      const url = `https://www.googleapis.com/drive/v3/files?q=${q}&spaces=drive&fields=files(id,name,modifiedTime)&orderBy=modifiedTime desc&pageSize=5`;
      const resp = await fetch(url, {
        headers: { Authorization: `Bearer ${gdriveState.accessToken}` }
      });
      if (resp.status === 401) {
        gdriveState.accessToken = '';
        gdriveState.expiresAt = 0;
        localStorage.removeItem(GDRIVE_TOKEN_KEY);
        updateGoogleDriveUI();
        return null;
      }
      if (!resp.ok) return null;
      const data = await resp.json();
      const files = Array.isArray(data.files) ? data.files : [];
      if (files.length > 0) {
        gdriveState.fileId = files[0].id;
        localStorage.setItem(GDRIVE_FILE_ID_KEY, gdriveState.fileId);
        return gdriveState.fileId;
      }
      return null;
    }

    async function pushToGoogleDriveNow(showFeedback, _retried) {
      if (!hasValidGoogleToken()) {
        const refreshed = await trySilentGoogleRefresh(!!showFeedback);
        if (!refreshed) {
          if (gdriveState.userEmail) setGooglePendingPush(true);
          if (showFeedback) {
            if (gdriveState.userEmail) {
              connectGoogleDrive(false);
            } else {
              showToast('Conecte sua conta Google para salvar no Drive.', 'error');
            }
          } else {
            updateGoogleDriveUI();
          }
          return false;
        }
      }
      if (gdriveState.isSyncing) return false;
      gdriveState.isSyncing = true;
      try {
        let fileId = gdriveState.fileId || await findGoogleDriveRepertoireFileId();
        const delLog = (typeof loadDeletedLog === 'function') ? loadDeletedLog() : { songs: {}, playlists: {} };
        const payloadObj = {
          songs: state.songs,
          playlists: state.playlists,
          deleted: delLog,
          updatedAt: new Date().toISOString()
        };
        if (!state.syncPrefs || state.syncPrefs.includePrefsInBackup !== false) {
          payloadObj.prefs = {
            homePrefs: Object.assign({}, state.homePrefs || loadHomePrefs(), {
              sectionOrder: sanitizeHomeSectionOrder(state.homePrefs && state.homePrefs.sectionOrder)
            }),
            playerPrefs: state.playerPrefs,
            useScrollSuggestion: !!state.useScrollSuggestion,
            autoScrollOnOpen: !!state.autoScrollOnOpen,
            autoScrollDelaySec: state.autoScrollDelaySec,
            theme: document.documentElement.getAttribute('data-theme') || 'dark',
            themeDarkVariant: getThemeVariant('dark'),
            themeLightVariant: getThemeVariant('light'),
            themeAccent: getThemeAccent(),
            themeFineTuneDark: getSavedThemeFineTune('dark'),
            themeFineTuneLight: getSavedThemeFineTune('light'),
            favorites: state.favorites || (typeof loadFavorites === 'function' ? loadFavorites() : { songIds: [], playlistIds: [], queues: [] }),
            customTabs: Array.isArray(state.customTabs) ? state.customTabs : (typeof loadCustomTabs === 'function' ? loadCustomTabs() : []),
            fontSize: state.fontSize,
            showChordDiagrams: state.showChordDiagrams !== false,
            chordDiagramsPosition: state.chordDiagramsPosition === 'fixed' ? 'fixed' : 'scroll',
            chordDiagramsLayout: state.chordDiagramsLayout === 'grid' ? 'grid' : 'strip',
            chordDiagramsScale: Number.isFinite(Number(state.chordDiagramsScale)) ? Math.max(0.6, Math.min(1, Math.round(Number(state.chordDiagramsScale) * 20) / 20)) : 1,
            chordDiagramsTwoRows: !!state.chordDiagramsTwoRows,
            leftHandedChords: !!state.leftHandedChords,
            simplifyAll: !!state.simplifyAll,
            hideIntroAll: !!state.hideIntroAll,
            hideTabsAll: !!state.hideTabsAll,
            hideChordsAll: !!state.hideChordsAll,
            hideSectionsAll: !!state.hideSectionsAll,
            hideHeaderAll: !!state.hideHeaderAll,
            hideHeaderOnScrollAll: !!state.hideHeaderOnScrollAll,
            playlistPrefs: state.playlistPrefs,
            stagePrefs: state.stagePrefs || (typeof loadStagePrefs === 'function' ? loadStagePrefs() : undefined),
            pillSorts: (state.pillSorts && typeof state.pillSorts === 'object')
              ? state.pillSorts
              : (() => { try { return JSON.parse(localStorage.getItem('ciframaster_pill_sorts_v1') || '{}') || {}; } catch (_) { return {}; } })()
          };
        }
        const payload = JSON.stringify(payloadObj, null, 2);

        const metadata = {
          name: GDRIVE_FILENAME,
          mimeType: 'application/json'
        };
        const boundary = '-------ciframaster_boundary_' + Date.now();
        const CRLF = '\r\n';
        const multipartBody =
          `--${boundary}${CRLF}` +
          `Content-Type: application/json; charset=UTF-8${CRLF}${CRLF}` +
          `${JSON.stringify(metadata)}${CRLF}` +
          `--${boundary}${CRLF}` +
          `Content-Type: application/json; charset=UTF-8${CRLF}${CRLF}` +
          `${payload}${CRLF}` +
          `--${boundary}--`;

        const uploadUrl = fileId
          ? `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(fileId)}?uploadType=multipart&fields=id`
          : `https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id`;
        const method = fileId ? 'PATCH' : 'POST';

        let resp = await fetch(uploadUrl, {
          method,
          headers: {
            Authorization: `Bearer ${gdriveState.accessToken}`,
            'Content-Type': `multipart/related; boundary=${boundary}`
          },
          body: multipartBody
        });

        // If stored fileId was deleted externally, recreate file
        if (resp.status === 404 && fileId) {
          gdriveState.fileId = '';
          localStorage.removeItem(GDRIVE_FILE_ID_KEY);
          resp = await fetch(`https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id`, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${gdriveState.accessToken}`,
              'Content-Type': `multipart/related; boundary=${boundary}`
            },
            body: multipartBody
          });
        }

        if (resp.status === 401) {
          gdriveState.accessToken = '';
          gdriveState.expiresAt = 0;
          localStorage.removeItem(GDRIVE_TOKEN_KEY);
          if (!_retried && showFeedback && gdriveState.userEmail) {
            gdriveState.isSyncing = false;
            const refreshed = await trySilentGoogleRefresh(true);
            if (refreshed) return pushToGoogleDriveNow(showFeedback, true);
          }
          notifyDriveFailure('Sessão Google expirada. Reconecte sua conta.', !!showFeedback);
          return false;
        }
        if (!resp.ok) {
          const errTxt = await resp.text().catch(() => '');
          let detailMsg = '';
          try {
            const errJson = JSON.parse(errTxt);
            detailMsg = (errJson && errJson.error && (errJson.error.message || errJson.error.status)) || '';
          } catch (e) {}
          const errMessage = detailMsg
            ? `Falha ao salvar no Drive (${resp.status}): ${detailMsg.slice(0, 80)}`
            : `Falha ao salvar no Google Drive (${resp.status}).`;
          notifyDriveFailure(errMessage, !!showFeedback);
          return false;
        }
        const resData = await resp.json().catch(() => ({}));
        if (resData && resData.id) {
          gdriveState.fileId = resData.id;
          localStorage.setItem(GDRIVE_FILE_ID_KEY, gdriveState.fileId);
        }
        setGooglePendingPush(false);
        setGoogleDriveError(false, '');
        recordGoogleDriveSync();
        return true;
      } catch (e) {
        notifyDriveFailure('Falha ao salvar no Google Drive (sem conexão).', !!showFeedback);
        return false;
      } finally {
        gdriveState.isSyncing = false;
      }
    }

    function scheduleGoogleDriveSave() {
      if (state.syncPrefs && state.syncPrefs.autoSyncOnEdit === false) return;
      if (!hasValidGoogleToken() && !gdriveState.userEmail) return;
      setGooglePendingPush(true);
      if (gdriveState.syncTimer) clearTimeout(gdriveState.syncTimer);
      gdriveState.syncTimer = setTimeout(async () => {
        await pushToGoogleDriveNow(false);
      }, 600);
    }

    function mergeRepertoireWithRemote(remoteData) {
      const localDel = (typeof loadDeletedLog === 'function') ? loadDeletedLog() : { songs: {}, playlists: {} };
      const remoteDel = (remoteData && remoteData.deleted && typeof remoteData.deleted === 'object')
        ? {
            songs: (remoteData.deleted.songs && typeof remoteData.deleted.songs === 'object') ? remoteData.deleted.songs : {},
            playlists: (remoteData.deleted.playlists && typeof remoteData.deleted.playlists === 'object') ? remoteData.deleted.playlists : {}
          }
        : { songs: {}, playlists: {} };

      const mergedDelSongs = Object.assign({}, localDel.songs);
      Object.entries(remoteDel.songs).forEach(([id, ts]) => {
        mergedDelSongs[id] = Math.max(Number(mergedDelSongs[id]) || 0, Number(ts) || 0);
      });
      const mergedDelPls = Object.assign({}, localDel.playlists);
      Object.entries(remoteDel.playlists).forEach(([id, ts]) => {
        mergedDelPls[id] = Math.max(Number(mergedDelPls[id]) || 0, Number(ts) || 0);
      });
      if (typeof saveDeletedLog === 'function') {
        saveDeletedLog({ songs: mergedDelSongs, playlists: mergedDelPls });
      }

      const remoteFallbackTs = remoteData && remoteData.updatedAt ? (Date.parse(remoteData.updatedAt) || 0) : 0;
      const isDefaultOnlyLocal = state.songs.length > 0 && state.songs.every(s => String(s.id || '').startsWith('ex-')) &&
        state.playlists.length <= 1 && (!state.playlists[0] || state.playlists[0].id === 'pl-acustico');

      const remoteSongs = Array.isArray(remoteData.songs) ? remoteData.songs : [];
      const remotePls = Array.isArray(remoteData.playlists) ? remoteData.playlists : [];

      if (isDefaultOnlyLocal && remoteSongs.length > 0) {
        return { songs: remoteSongs.map(s => ({ ...s })), playlists: remotePls.map(p => ({ ...p })), needsPushBack: false, mergedCount: 0 };
      }

      const mergeCollection = (localList, remoteList, delMap) => {
        const localMap = new Map(localList.map(item => [item.id, item]));
        const remoteMap = new Map(remoteList.map(item => [item.id, item]));
        const allIds = new Set([...remoteMap.keys(), ...localMap.keys()]);
        const out = [];
        let localWonOrExtra = 0;

        for (const id of allIds) {
          const loc = localMap.get(id);
          const rem = remoteMap.get(id);
          const delTs = Number(delMap[id]) || 0;
          const locTs = loc ? (Number(loc.updatedAt) || 0) : -1;
          const remTs = rem ? (Number(rem.updatedAt) || remoteFallbackTs || 0) : -1;

          if (delTs > 0 && delTs >= locTs && delTs >= remTs) {
            if (rem) localWonOrExtra++;
            continue;
          }
          if (loc && !rem) {
            out.push({ ...loc });
            localWonOrExtra++;
          } else if (rem && !loc) {
            out.push({ ...rem });
          } else if (loc && rem) {
            if (locTs > remTs) {
              out.push({ ...loc });
              localWonOrExtra++;
            } else {
              out.push({ ...rem });
            }
          }
        }
        return { items: out, localWonOrExtra };
      };

      const localPlMapForArt = new Map((state.playlists || []).map(pl => [pl.id, pl]));
      const songsMerged = mergeCollection(state.songs || [], remoteSongs, mergedDelSongs);
      const plsMerged = mergeCollection(state.playlists || [], remotePls, mergedDelPls);
      const validSongIds = new Set(songsMerged.items.map(s => s.id));
      const cleanPls = plsMerged.items.map(p => {
        const cleanedIds = Array.isArray(p.songIds) ? p.songIds.filter(sid => validSongIds.has(sid)) : [];
        const outPl = { ...p, songIds: cleanedIds };
        const locPl = localPlMapForArt.get(p.id);
        if (locPl && Array.isArray(locPl.coverArts) && locPl.coverArts.length > 0 && (!Array.isArray(outPl.coverArts) || outPl.coverArts.length === 0)) {
          outPl.coverArts = locPl.coverArts;
          if (locPl.coverArtsSig) outPl.coverArtsSig = locPl.coverArtsSig;
        }
        return outPl;
      });

      return {
        songs: songsMerged.items,
        playlists: cleanPls,
        needsPushBack: (songsMerged.localWonOrExtra + plsMerged.localWonOrExtra) > 0,
        mergedCount: songsMerged.localWonOrExtra + plsMerged.localWonOrExtra
      };
    }

    async function syncFromGoogleDrive(showFeedback, _retried) {
      if (!hasValidGoogleToken()) {
        const refreshed = await trySilentGoogleRefresh(!!showFeedback);
        if (!refreshed) {
          if (showFeedback) {
            if (gdriveState.userEmail) {
              notifyDriveFailure('Sessão Google expirada. Reconecte sua conta.', true);
            } else {
              showToast('Conecte sua conta Google primeiro.', 'error');
            }
          } else {
            updateGoogleDriveUI();
          }
          return false;
        }
      }
      try {
        const fileId = gdriveState.fileId || await findGoogleDriveRepertoireFileId();
        if (!fileId) {
          await pushToGoogleDriveNow(showFeedback);
          return false;
        }
        const resp = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`, {
          headers: { Authorization: `Bearer ${gdriveState.accessToken}` }
        });
        if (resp.status === 401 && !_retried && showFeedback && gdriveState.userEmail) {
          gdriveState.accessToken = '';
          gdriveState.expiresAt = 0;
          localStorage.removeItem(GDRIVE_TOKEN_KEY);
          const refreshed = await trySilentGoogleRefresh(true);
          if (refreshed) return syncFromGoogleDrive(showFeedback, true);
        }
        if (!resp.ok) {
          notifyDriveFailure('Falha ao sincronizar com o Google Drive.', !!showFeedback);
          return false;
        }
        const data = await resp.json();
        if (Array.isArray(data.songs) && data.songs.length > 0) {
          const prevSnap = JSON.stringify({
            songs: state.songs,
            playlists: state.playlists,
            homePrefs: state.homePrefs,
            playerPrefs: state.playerPrefs
          });
          const curThemeMode = document.documentElement.getAttribute('data-theme') || 'dark';
          const curThemeVar = document.documentElement.getAttribute('data-theme-variant') || getThemeVariant(curThemeMode);

          const mergeRes = mergeRepertoireWithRemote(data);
          let prefsNeedsPushBack = false;
          state.songs = mergeRes.songs.map(ensureSongOriginals);
          state.playlists = mergeRes.playlists;
          if (data.prefs && typeof data.prefs === 'object' && (!state.syncPrefs || state.syncPrefs.includePrefsInBackup !== false)) {
            if (data.prefs.playerPrefs && typeof data.prefs.playerPrefs === 'object') {
              const prevPp = JSON.stringify(state.playerPrefs || {});
              state.playerPrefs = Object.assign({}, state.playerPrefs || loadPlayerPrefs(), data.prefs.playerPrefs);
              if (JSON.stringify(state.playerPrefs) !== prevPp) {
                savePlayerPrefs();
                applyPlayerPrefs();
              }
            }
            if (data.prefs.homePrefs && typeof data.prefs.homePrefs === 'object') {
              const localHp = state.homePrefs || loadHomePrefs();
              const localHpTs = Number(localHp.updatedAt || 0);
              const remoteHpTs = Number(data.prefs.homePrefs.updatedAt || 0);
              if (localHpTs > remoteHpTs) {
                prefsNeedsPushBack = true;
              } else {
                const prevHp = JSON.stringify(localHp);
                const mergedHp = Object.assign({}, localHp, data.prefs.homePrefs);
                mergedHp.sectionOrder = sanitizeHomeSectionOrder(mergedHp.sectionOrder);
                mergedHp.updatedAt = Math.max(localHpTs, remoteHpTs);
                state.homePrefs = mergedHp;
                if (JSON.stringify(state.homePrefs) !== prevHp) {
                  saveHomePrefs(true);
                }
              }
            } else if (state.homePrefs && Number(state.homePrefs.updatedAt || 0) > 0) {
              prefsNeedsPushBack = true;
            }
            if (typeof data.prefs.useScrollSuggestion === 'boolean') {
              state.useScrollSuggestion = data.prefs.useScrollSuggestion;
              try { localStorage.setItem('ciframaster_use_scroll_suggest', state.useScrollSuggestion ? '1' : '0'); } catch (e) {}
            }
            if (typeof data.prefs.autoScrollOnOpen === 'boolean') {
              state.autoScrollOnOpen = data.prefs.autoScrollOnOpen;
              try { localStorage.setItem('ciframaster_auto_scroll_on_open', state.autoScrollOnOpen ? '1' : '0'); } catch (e) {}
            }
            if (Number.isFinite(Number(data.prefs.autoScrollDelaySec))) {
              state.autoScrollDelaySec = Math.max(0, Math.min(30, Math.round(Number(data.prefs.autoScrollDelaySec))));
              try { localStorage.setItem('ciframaster_auto_scroll_delay', String(state.autoScrollDelaySec)); } catch (e) {}
            }
            if (data.prefs.themeDarkVariant && THEME_VARIANTS.dark[data.prefs.themeDarkVariant]) {
              try { localStorage.setItem(THEME_DARK_VARIANT_KEY, data.prefs.themeDarkVariant); } catch (e) {}
            }
            if (data.prefs.themeLightVariant && THEME_VARIANTS.light[data.prefs.themeLightVariant]) {
              try { localStorage.setItem(THEME_LIGHT_VARIANT_KEY, data.prefs.themeLightVariant); } catch (e) {}
            }
            if (data.prefs.themeFineTuneDark && typeof data.prefs.themeFineTuneDark === 'object') {
              applyThemeFineTune('dark', data.prefs.themeFineTuneDark, true);
            }
            if (data.prefs.themeFineTuneLight && typeof data.prefs.themeFineTuneLight === 'object') {
              applyThemeFineTune('light', data.prefs.themeFineTuneLight, true);
            }
            if (data.prefs.theme === 'dark' || data.prefs.theme === 'light') {
              const nextThemeVar = getThemeVariant(data.prefs.theme);
              if (data.prefs.theme !== curThemeMode || nextThemeVar !== curThemeVar) {
                applyTheme(data.prefs.theme, nextThemeVar, true);
              } else {
                applyThemeFineTune(curThemeMode, getSavedThemeFineTune(curThemeMode), false);
                if (typeof window.syncThemeStudioUI === 'function') window.syncThemeStudioUI();
              }
            }
            if (data.prefs.favorites && typeof data.prefs.favorites === 'object') {
              const remFav = typeof normalizeFavoritesObj === 'function' ? normalizeFavoritesObj(data.prefs.favorites) : data.prefs.favorites;
              const locFav = state.favorites || (typeof loadFavorites === 'function' ? loadFavorites() : { songIds: [], playlistIds: [], queues: [] });
              const mergedSongs = Array.from(new Set([...(locFav.songIds || []), ...(remFav.songIds || [])]));
              const mergedPls = Array.from(new Set([...(locFav.playlistIds || []), ...(remFav.playlistIds || [])]));
              const qMap = new Map();
              [...(remFav.queues || []), ...(locFav.queues || [])].forEach(q => {
                if (q && q.id) qMap.set(q.id, q);
              });
              state.favorites = { songIds: mergedSongs, playlistIds: mergedPls, queues: Array.from(qMap.values()) };
              if (typeof saveFavorites === 'function') saveFavorites(true);
            }
            if (Array.isArray(data.prefs.customTabs)) {
              const remTabs = typeof normalizeCustomTabsList === 'function' ? normalizeCustomTabsList(data.prefs.customTabs) : [];
              const locTabs = Array.isArray(state.customTabs) ? state.customTabs : (typeof loadCustomTabs === 'function' ? loadCustomTabs() : []);
              const tMap = new Map();
              remTabs.forEach(t => tMap.set(t.id, t));
              locTabs.forEach(t => tMap.set(t.id, t));
              state.customTabs = Array.from(tMap.values()).slice(0, 20);
              if (typeof saveCustomTabs === 'function') saveCustomTabs(true);
            }
            if (data.prefs.pillSorts && typeof data.prefs.pillSorts === 'object') {
              state.pillSorts = Object.assign({}, state.pillSorts || {}, data.prefs.pillSorts);
              try { localStorage.setItem('ciframaster_pill_sorts_v1', JSON.stringify(state.pillSorts)); } catch (e) {}
            }
                        if (data.prefs.themeAccent && THEME_ACCENTS.includes(data.prefs.themeAccent) && data.prefs.themeAccent !== getThemeAccent()) {
              applyThemeAccent(data.prefs.themeAccent, false);
            }
            if (typeof data.prefs.showChordDiagrams === 'boolean') {
              state.showChordDiagrams = data.prefs.showChordDiagrams;
            }
            if (data.prefs.chordDiagramsPosition === 'scroll' || data.prefs.chordDiagramsPosition === 'fixed') {
              state.chordDiagramsPosition = data.prefs.chordDiagramsPosition;
            }
            if (typeof data.prefs.fontSize === 'number' && data.prefs.fontSize >= 10 && data.prefs.fontSize <= 28) {
              state.fontSize = Math.round(data.prefs.fontSize * 2) / 2;
              state.maxAllowedFontSize = state.fontSize;
            }
            if (data.prefs.chordDiagramsLayout === 'strip' || data.prefs.chordDiagramsLayout === 'grid') {
              state.chordDiagramsLayout = data.prefs.chordDiagramsLayout;
            }
            if (typeof data.prefs.chordDiagramsScale === 'number' && data.prefs.chordDiagramsScale >= 0.6 && data.prefs.chordDiagramsScale <= 1) {
              state.chordDiagramsScale = Math.round(data.prefs.chordDiagramsScale * 20) / 20;
              document.documentElement.style.setProperty('--chord-diag-scale', String(state.chordDiagramsScale));
            }
            if (typeof data.prefs.chordDiagramsTwoRows === 'boolean') {
              state.chordDiagramsTwoRows = data.prefs.chordDiagramsTwoRows;
            }
            if (typeof data.prefs.leftHandedChords === 'boolean') {
              state.leftHandedChords = data.prefs.leftHandedChords;
            }
            if (typeof data.prefs.simplifyAll === 'boolean') {
              state.simplifyAll = data.prefs.simplifyAll;
            }
            if (typeof data.prefs.hideIntroAll === 'boolean') {
              state.hideIntroAll = data.prefs.hideIntroAll;
            }
            if (typeof data.prefs.hideTabsAll === 'boolean') {
              state.hideTabsAll = data.prefs.hideTabsAll;
            }
            if (typeof data.prefs.hideChordsAll === 'boolean') {
              state.hideChordsAll = data.prefs.hideChordsAll;
            }
            if (typeof data.prefs.hideSectionsAll === 'boolean') {
              state.hideSectionsAll = data.prefs.hideSectionsAll;
            }
            if (typeof data.prefs.hideHeaderAll === 'boolean') {
              state.hideHeaderAll = data.prefs.hideHeaderAll;
            }
            if (typeof data.prefs.hideHeaderOnScrollAll === 'boolean') {
              state.hideHeaderOnScrollAll = data.prefs.hideHeaderOnScrollAll;
            }
            if (data.prefs.playlistPrefs && typeof data.prefs.playlistPrefs === 'object') {
              state.playlistPrefs = Object.assign({}, loadPlaylistPrefs(), data.prefs.playlistPrefs);
              try { localStorage.setItem(PLAYLIST_PREFS_KEY, JSON.stringify(state.playlistPrefs)); } catch (e) {}
            }
            if (data.prefs.stagePrefs && typeof data.prefs.stagePrefs === 'object') {
              state.stagePrefs = Object.assign({}, loadStagePrefs(), data.prefs.stagePrefs);
              if (typeof saveStagePrefs === 'function') saveStagePrefs(true);
              if (typeof syncStageModeUI === 'function') syncStageModeUI();
            }
            saveFontPrefs();
          }
          const afterSnap = JSON.stringify({
            songs: state.songs,
            playlists: state.playlists,
            homePrefs: state.homePrefs,
            playerPrefs: state.playerPrefs
          });
          if (afterSnap !== prevSnap) {
            saveData(true);
            renderHome({ skipEntryAnim: true });
          }
          if (gdriveState.hasSyncError) {
            setGoogleDriveError(false, '');
          }
          recordGoogleDriveSync();
          if (mergeRes.needsPushBack || prefsNeedsPushBack) {
            scheduleGoogleDriveSave();
          }
          return true;
        }
      } catch (e) {
        notifyDriveFailure('Falha ao sincronizar com o Google Drive.', !!showFeedback);
      }
      return false;
    }

    // ARMAZENAMENTO PRINCIPAL EM INDEXEDDB (COM MIGRAÇÃO AUTOMÁTICA DO LOCALSTORAGE)
    const CifraMasterIDB = {
      dbName: 'ciframaster_db',
      storeName: 'kv',
      _dbPromise: null,
      open() {
        if (typeof indexedDB === 'undefined') return Promise.resolve(null);
        if (this._dbPromise) return this._dbPromise;
        this._dbPromise = new Promise((resolve) => {
          try {
            const req = indexedDB.open(this.dbName, 1);
            req.onupgradeneeded = (ev) => {
              const db = ev.target.result;
              if (!db.objectStoreNames.contains(this.storeName)) {
                db.createObjectStore(this.storeName);
              }
            };
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => resolve(null);
          } catch (e) {
            resolve(null);
          }
        });
        return this._dbPromise;
      },
      async get(key) {
        const db = await this.open();
        if (!db) return null;
        return new Promise((resolve) => {
          try {
            const tx = db.transaction(this.storeName, 'readonly');
            const req = tx.objectStore(this.storeName).get(key);
            req.onsuccess = () => resolve(req.result !== undefined ? req.result : null);
            req.onerror = () => resolve(null);
          } catch (e) {
            resolve(null);
          }
        });
      },
      async set(key, value) {
        const db = await this.open();
        if (!db) return false;
        return new Promise((resolve) => {
          try {
            const tx = db.transaction(this.storeName, 'readwrite');
            tx.objectStore(this.storeName).put(value, key);
            tx.oncomplete = () => resolve(true);
            tx.onerror = () => resolve(false);
          } catch (e) {
            resolve(false);
          }
        });
      }
    };

    async function loadData() {
      loadGoogleDriveSession();
      try {
        if (!gdriveState.refreshToken) {
          const idbRt = await CifraMasterIDB.get(GDRIVE_REFRESH_KEY);
          if (typeof idbRt === 'string' && idbRt.trim()) {
            gdriveState.refreshToken = idbRt.trim();
            try { localStorage.setItem(GDRIVE_REFRESH_KEY, gdriveState.refreshToken); } catch (e) {}
          }
        }
      } catch (e) {}
      try {
        const idbHomePrefs = await CifraMasterIDB.get(HOME_PREFS_KEY);
        if (idbHomePrefs && typeof idbHomePrefs === 'object') {
          const curHp = state.homePrefs || loadHomePrefs();
          const curTs = Number(curHp.updatedAt || 0);
          const idbTs = Number(idbHomePrefs.updatedAt || 0);
          const hasLocal = !!localStorage.getItem(HOME_PREFS_KEY);
          if (!hasLocal || idbTs > curTs) {
            state.homePrefs = Object.assign({}, curHp, idbHomePrefs, {
              sectionOrder: sanitizeHomeSectionOrder(idbHomePrefs.sectionOrder),
              updatedAt: idbTs
            });
            saveHomePrefs(true);
          }
        }
      } catch (e) {}
      try {
        let parsed = null;
        const idbData = await CifraMasterIDB.get(STORAGE_KEY);
        if (idbData && typeof idbData === 'object' && Array.isArray(idbData.songs)) {
          parsed = idbData;
        } else {
          const raw = localStorage.getItem(STORAGE_KEY);
          if (raw) {
            parsed = JSON.parse(raw);
            if (parsed && Array.isArray(parsed.songs)) {
              CifraMasterIDB.set(STORAGE_KEY, {
                songs: parsed.songs,
                playlists: Array.isArray(parsed.playlists) ? parsed.playlists : []
              }).catch(() => {});
            }
          }
        }
        if (!parsed) {
          const def = createDefaultData();
          state.songs = def.songs;
          state.playlists = def.playlists;
          saveData(true);
          if (hasValidGoogleToken()) {
            await syncFromGoogleDrive(false);
          }
          return;
        }
        state.songs = (Array.isArray(parsed.songs) ? parsed.songs : []).map(ensureSongOriginals);
        state.playlists = Array.isArray(parsed.playlists) ? parsed.playlists : [];
        if (purgeLegacyCopyrightedExamples()) {
          saveData(true);
        }
        await loadOfflineSongStore();
      } catch (e) {
        const def = createDefaultData();
        state.songs = def.songs;
        state.playlists = def.playlists;
      }
    }

    const OFFLINE_SONGS_STORE_KEY = 'ciframaster_offline_songs_v1';
    let _offlineSongsMap = {};
    let _offlineStoreLoaded = false;
    const _offlineDownloadingPlMap = new Map();

    function computeSongOfflineHash(song) {
      if (!song) return '';
      const raw = `${song.title || ''}|${song.artist || ''}|${song.key || ''}|${Number(song.capo || 0)}|${song.content || ''}|${Number(song.updatedAt || 0)}`;
      let h = 2166136261;
      for (let i = 0; i < raw.length; i++) {
        h ^= raw.charCodeAt(i);
        h = Math.imul(h, 16777619);
      }
      return (h >>> 0).toString(36) + ':' + raw.length;
    }

    async function loadOfflineSongStore() {
      try {
        const idbMap = await CifraMasterIDB.get(OFFLINE_SONGS_STORE_KEY);
        if (idbMap && typeof idbMap === 'object' && !Array.isArray(idbMap)) {
          _offlineSongsMap = idbMap;
          _offlineStoreLoaded = true;
          return _offlineSongsMap;
        }
      } catch (e) {}
      try {
        const raw = localStorage.getItem(OFFLINE_SONGS_STORE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
            _offlineSongsMap = parsed;
          }
        }
      } catch (e) {}
      _offlineStoreLoaded = true;
      return _offlineSongsMap;
    }

    function isSongSavedOffline(song) {
      if (!song || !song.id || !_offlineStoreLoaded) return false;
      const rec = _offlineSongsMap[song.id];
      if (!rec || typeof rec.content !== 'string' || !rec.content.trim()) return false;
      return rec.hash === computeSongOfflineHash(song);
    }

    function getSetlistOfflineStatus(pl) {
      if (!pl || !Array.isArray(pl.songIds) || pl.songIds.length === 0) return 'empty';
      const plSongs = pl.songIds.map(id => state.songs.find(s => s && s.id === id)).filter(Boolean);
      if (plSongs.length === 0) return 'empty';
      if (_offlineDownloadingPlMap.has(pl.id)) return 'downloading';
      for (let i = 0; i < plSongs.length; i++) {
        if (!isSongSavedOffline(plSongs[i])) return 'missing';
      }
      return 'offline';
    }

    function getSetlistOfflineProgress(plId) {
      return _offlineDownloadingPlMap.has(plId) ? _offlineDownloadingPlMap.get(plId) : 0;
    }

    async function downloadSetlistOffline(plId, onProgress) {
      if (!plId || _offlineDownloadingPlMap.has(plId)) return false;
      const pl = state.playlists.find(p => p && p.id === plId);
      if (!pl || !Array.isArray(pl.songIds) || pl.songIds.length === 0) return false;
      const plSongs = pl.songIds.map(id => state.songs.find(s => s && s.id === id)).filter(Boolean);
      if (!plSongs.length) return false;

      const missingSongs = plSongs.filter(s => !isSongSavedOffline(s));
      if (!missingSongs.length) return true;

      _offlineDownloadingPlMap.set(plId, 0.06);
      if (typeof onProgress === 'function') onProgress(0.06);

      try {
        const nextMap = Object.assign({}, _offlineSongsMap);
        for (let i = 0; i < missingSongs.length; i++) {
          const s = missingSongs[i];
          if (typeof s.content !== 'string' || !s.content.trim()) {
            if (typeof navigator !== 'undefined' && navigator.onLine === false) {
              throw new Error('Sem internet para baixar cifras faltantes.');
            }
            throw new Error('Cifra sem conteúdo disponível para salvar offline.');
          }
          nextMap[s.id] = {
            id: s.id,
            hash: computeSongOfflineHash(s),
            content: s.content,
            key: s.key || '',
            capo: Number(s.capo || 0),
            updatedAt: Number(s.updatedAt || 0),
            savedAt: Date.now()
          };
          const pct = Math.min(0.92, (i + 1) / missingSongs.length * 0.9);
          _offlineDownloadingPlMap.set(plId, pct);
          if (typeof onProgress === 'function') onProgress(pct);
          await new Promise(r => setTimeout(r, 45));
        }

        const idbOk = await CifraMasterIDB.set(OFFLINE_SONGS_STORE_KEY, nextMap);
        let confirmed = false;
        if (idbOk) {
          const check = await CifraMasterIDB.get(OFFLINE_SONGS_STORE_KEY);
          confirmed = !!(check && missingSongs.every(s => check[s.id] && check[s.id].hash === computeSongOfflineHash(s)));
        }
        try {
          localStorage.setItem(OFFLINE_SONGS_STORE_KEY, JSON.stringify(nextMap));
          if (!idbOk) confirmed = true;
        } catch (e) {}

        if (!confirmed) {
          throw new Error('Não foi possível confirmar o salvamento offline.');
        }
        _offlineSongsMap = nextMap;
        _offlineDownloadingPlMap.set(plId, 1);
        if (typeof onProgress === 'function') onProgress(1);
        await new Promise(r => setTimeout(r, 90));
        _offlineDownloadingPlMap.delete(plId);
        return true;
      } catch (err) {
        _offlineDownloadingPlMap.delete(plId);
        throw err;
      }
    }

    window.getSetlistOfflineStatus = getSetlistOfflineStatus;
    window.getSetlistOfflineProgress = getSetlistOfflineProgress;
    window.downloadSetlistOffline = downloadSetlistOffline;
    window.loadOfflineSongStore = loadOfflineSongStore;

    const OFFLINE_TIP_SEEN_KEY = 'ciframaster_offline_tip_seen_v1';
    let _offlineBulkDownloading = false;
    let _offlineBulkDone = 0;
    let _offlineBulkTotal = 0;
    let _offlineBulkHadFail = false;
    let _offlineShowingDoneCheck = false;
    let _offlineTipTimer = null;

    function getMissingOfflineSongs() {
      if (!_offlineStoreLoaded || !Array.isArray(state.songs)) return [];
      return state.songs.filter(s => s && s.id && !isSongSavedOffline(s));
    }

    function syncTopOfflineIndicator() {
      const wrap = $('home-offline-pending-wrap');
      const btn = $('btn-home-offline-pending');
      const badge = $('home-offline-pending-count');
      const cloudIco = $('home-offline-cloud-ico');
      const ringSvg = $('home-offline-pending-ring');
      const ringFill = $('home-offline-pending-ring-fill');
      const doneIco = $('home-offline-pending-done');
      const tipEl = $('offline-pending-tip');
      if (!wrap || !btn) return;

      const missing = getMissingOfflineSongs();
      const count = missing.length;
      const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine !== false;
      const shouldShow = count > 0 || _offlineBulkDownloading || _offlineShowingDoneCheck;

      wrap.classList.toggle('view-hidden', !shouldShow);
      btn.classList.toggle('is-offline-net', !isOnline && !_offlineBulkDownloading && !_offlineShowingDoneCheck);
      btn.setAttribute('aria-label', `Músicas indisponíveis offline: ${count}`);

      if (cloudIco) cloudIco.classList.toggle('view-hidden', _offlineBulkDownloading || _offlineShowingDoneCheck);
      if (ringSvg) ringSvg.classList.toggle('view-hidden', !_offlineBulkDownloading);
      if (doneIco) doneIco.classList.toggle('view-hidden', !_offlineShowingDoneCheck);
      if (badge) {
        badge.textContent = count > 99 ? '99+' : String(count);
        badge.classList.toggle('view-hidden', _offlineBulkDownloading || _offlineShowingDoneCheck || count === 0);
      }
      if (ringFill && _offlineBulkDownloading) {
        const pct = _offlineBulkTotal > 0 ? Math.max(0.05, Math.min(1, _offlineBulkDone / _offlineBulkTotal)) : 0.05;
        ringFill.setAttribute('stroke-dashoffset', (62.83 * (1 - pct)).toFixed(2));
      }

      if (shouldShow && count > 0 && !_offlineBulkDownloading && !_offlineShowingDoneCheck && tipEl) {
        let seen = false;
        try { seen = localStorage.getItem(OFFLINE_TIP_SEEN_KEY) === '1'; } catch (e) {}
        if (!seen) {
          try { localStorage.setItem(OFFLINE_TIP_SEEN_KEY, '1'); } catch (e) {}
          tipEl.classList.remove('view-hidden');
          clearTimeout(_offlineTipTimer);
          _offlineTipTimer = setTimeout(() => {
            tipEl.classList.add('view-hidden');
          }, 4500);
        }
      }

      const modal = $('offline-pending-modal');
      if (modal && !modal.classList.contains('view-hidden')) {
        renderOfflinePendingSheet();
      }
    }

    function renderOfflinePendingSheet() {
      const titleEl = $('offline-pending-title');
      const progEl = $('offline-pending-progress-txt');
      const netMsg = $('offline-pending-net-msg');
      const listEl = $('offline-pending-list');
      const dlBtn = $('btn-offline-download-all');
      const missing = getMissingOfflineSongs();
      const count = missing.length;
      const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine !== false;

      if (titleEl) {
        titleEl.textContent = `${count} ${count === 1 ? 'música não disponível offline' : 'músicas não disponíveis offline'}`;
      }
      if (progEl) {
        if (_offlineBulkDownloading && _offlineBulkTotal > 0) {
          progEl.textContent = `${_offlineBulkDone} de ${_offlineBulkTotal}`;
          progEl.classList.remove('view-hidden');
        } else {
          progEl.textContent = '';
          progEl.classList.add('view-hidden');
        }
      }
      if (netMsg) {
        netMsg.classList.toggle('view-hidden', isOnline);
      }
      if (listEl) {
        listEl.innerHTML = missing.map(s => `
          <div class="offline-sheet-row">
            <span class="offline-sheet-song-title">${escapeHtml(s.title || 'Sem título')}</span>
            <span class="offline-sheet-song-artist">${escapeHtml(s.artist || 'Artista')}</span>
          </div>
        `).join('');
      }
      if (dlBtn) {
        dlBtn.disabled = _offlineBulkDownloading || !isOnline || count === 0;
        dlBtn.textContent = _offlineBulkDownloading
          ? `Baixando (${_offlineBulkDone} de ${_offlineBulkTotal})...`
          : (_offlineBulkHadFail ? 'Tentar novamente' : 'Baixar todas');
      }
    }

    function openOfflinePendingSheet() {
      const tipEl = $('offline-pending-tip');
      if (tipEl) tipEl.classList.add('view-hidden');
      const modal = $('offline-pending-modal');
      if (!modal) return;
      renderOfflinePendingSheet();
      if (typeof cancelHideAnim === 'function') cancelHideAnim(modal);
      const wasOpen = !modal.classList.contains('view-hidden');
      modal.classList.remove('view-hidden');
      if (!wasOpen && typeof pushNav === 'function') pushNav('offline-pending-modal', () => closeOfflinePendingSheet(true));
    }

    function closeOfflinePendingSheet(skipHistory) {
      const modal = $('offline-pending-modal');
      if (!modal || modal.classList.contains('view-hidden')) return;
      if (typeof hideWithAnim === 'function') hideWithAnim(modal, 150);
      else modal.classList.add('view-hidden');
      if (skipHistory !== true && typeof popNav === 'function') popNav('offline-pending-modal');
    }

    async function downloadAllMissingOfflineSongs() {
      if (_offlineBulkDownloading) return;
      const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine !== false;
      if (!isOnline) {
        renderOfflinePendingSheet();
        if (typeof showToast === 'function') showToast('Conecte-se à internet para baixar.', 'error');
        return;
      }
      const missing = getMissingOfflineSongs();
      if (!missing.length) {
        closeOfflinePendingSheet(true);
        syncTopOfflineIndicator();
        return;
      }

      _offlineBulkDownloading = true;
      _offlineBulkDone = 0;
      _offlineBulkTotal = missing.length;
      _offlineBulkHadFail = false;
      syncTopOfflineIndicator();

      const nextMap = Object.assign({}, _offlineSongsMap);
      let failedCount = 0;

      for (let i = 0; i < missing.length; i++) {
        const s = missing[i];
        try {
          if (typeof navigator !== 'undefined' && navigator.onLine === false) {
            throw new Error('Sem internet');
          }
          if (typeof s.content !== 'string' || !s.content.trim()) {
            throw new Error('Cifra vazia');
          }
          nextMap[s.id] = {
            id: s.id,
            hash: computeSongOfflineHash(s),
            content: s.content,
            key: s.key || '',
            capo: Number(s.capo || 0),
            updatedAt: Number(s.updatedAt || 0),
            savedAt: Date.now()
          };
          const ok = await CifraMasterIDB.set(OFFLINE_SONGS_STORE_KEY, nextMap);
          let confirmed = false;
          if (ok) {
            const check = await CifraMasterIDB.get(OFFLINE_SONGS_STORE_KEY);
            confirmed = !!(check && check[s.id] && check[s.id].hash === nextMap[s.id].hash);
          }
          try {
            localStorage.setItem(OFFLINE_SONGS_STORE_KEY, JSON.stringify(nextMap));
            if (!ok) confirmed = true;
          } catch (e) {}
          if (!confirmed) throw new Error('Falha ao gravar');
          _offlineSongsMap[s.id] = nextMap[s.id];
          _offlineBulkDone++;
        } catch (err) {
          failedCount++;
        }
        syncTopOfflineIndicator();
        await new Promise(r => setTimeout(r, 40));
      }

      _offlineBulkDownloading = false;
      _offlineBulkHadFail = failedCount > 0;

      if (failedCount === 0 && getMissingOfflineSongs().length === 0) {
        closeOfflinePendingSheet(true);
        _offlineShowingDoneCheck = true;
        syncTopOfflineIndicator();
        setTimeout(() => {
          _offlineShowingDoneCheck = false;
          syncTopOfflineIndicator();
        }, 1100);
      } else {
        syncTopOfflineIndicator();
        if (typeof showToast === 'function') {
          showToast('Algumas cifras não puderam ser baixadas.', 'error');
        }
      }
    }

    window.syncTopOfflineIndicator = syncTopOfflineIndicator;
    window.openOfflinePendingSheet = openOfflinePendingSheet;
    window.closeOfflinePendingSheet = closeOfflinePendingSheet;
    window.downloadAllMissingOfflineSongs = downloadAllMissingOfflineSongs;

    let _idbSaveTimer = null;
    function saveData(skipRemote) {
      const payload = {
        songs: state.songs,
        playlists: state.playlists
      };
      let lsSaved = false;
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
        lsSaved = true;
      } catch (e) {
        // Se o repertório ultrapassar a cota de ~5MB do localStorage, o IndexedDB segura com folga
      }
      clearTimeout(_idbSaveTimer);
      _idbSaveTimer = setTimeout(() => {
        CifraMasterIDB.set(STORAGE_KEY, payload).then((ok) => {
          if (!ok && !lsSaved) {
            showToast('Erro ao salvar no navegador.', 'error');
          }
        });
      }, 40);
      if (!skipRemote) {
        scheduleGoogleDriveSave();
      }
      if (typeof syncTopOfflineIndicator === 'function') syncTopOfflineIndicator();
    }

    function purgeLegacyCopyrightedExamples() {
      if (typeof LEGACY_COPYRIGHTED_EXAMPLE_IDS === 'undefined' || !Array.isArray(LEGACY_COPYRIGHTED_EXAMPLE_IDS) || !LEGACY_COPYRIGHTED_EXAMPLE_IDS.length) {
        return false;
      }
      const legacySet = new Set(LEGACY_COPYRIGHTED_EXAMPLE_IDS);
      let changed = false;
      if (Array.isArray(state.songs)) {
        const before = state.songs.length;
        state.songs = state.songs.filter(s => !s || !legacySet.has(s.id));
        if (state.songs.length !== before) changed = true;
      }
      if (Array.isArray(state.playlists)) {
        state.playlists.forEach(pl => {
          if (pl && Array.isArray(pl.songIds)) {
            const before = pl.songIds.length;
            pl.songIds = pl.songIds.filter(id => !legacySet.has(id));
            if (pl.songIds.length !== before) changed = true;
          }
        });
      }
      return changed;
    }

    function restoreExamples() {
      purgeLegacyCopyrightedExamples();
      let added = 0;
      for (const ex of EXAMPLE_SONGS) {
        if (!state.songs.some(s => s.id === ex.id)) {
          state.songs.push({ ...ex });
          added++;
        }
      }
      if (!state.playlists.some(p => p.id === 'pl-acustico')) {
        state.playlists.unshift({
          id: 'pl-acustico',
          name: 'Repertório Acústico',
          songIds: ['ex-cai-cai-balao', 'ex-ciranda-cirandinha', 'ex-alecrim-dourado']
        });
      }
      saveData();
      renderHome();
      showToast(added > 0 ? `${added} músicas de exemplo restauradas!` : 'Todas as músicas de exemplo já estão no repertório.');
    }

    // THEME
    const CIFRA_FONTS = {
      roboto: "'Roboto Mono', ui-monospace, 'Cascadia Mono', Consolas, monospace",
      jetbrains: "'JetBrains Mono', 'Roboto Mono', monospace",
      fira: "'Fira Code', 'Roboto Mono', monospace",
      courier: "'Courier Prime', 'Courier New', monospace",
      source: "'Source Code Pro', 'Roboto Mono', monospace"
    };

    function applyFontFamily(key) {
      const k = CIFRA_FONTS[key] ? key : 'roboto';
      state.fontFamily = k;
      document.documentElement.style.setProperty('--user-cifra-font', CIFRA_FONTS[k]);
    }

    function loadFontPrefs() {
      try {
        const raw = localStorage.getItem(FONT_PREFS_KEY);
        if (raw) {
          const p = JSON.parse(raw);
          if (p && typeof p.size === 'number' && p.size >= 10 && p.size <= 28) {
            state.fontSize = Math.round(p.size * 2) / 2;
          }
          if (p && typeof p.weight === 'number' && p.weight >= 100 && p.weight <= 700) {
            state.fontWeight = Math.round(p.weight / 50) * 50;
          }
          if (p && typeof p.family === 'string' && CIFRA_FONTS[p.family]) {
            state.fontFamily = p.family;
          }
          if (p && p.colors && typeof p.colors === 'object') {
            ['lyrics', 'chords', 'sections'].forEach(k => {
              const v = typeof p.colors[k] === 'string' ? p.colors[k].trim() : '';
              if (/^#[0-9a-fA-F]{3,8}$/.test(v)) state.fontColors[k] = v;
            });
          }
          if (p && typeof p.showChordDiagrams === 'boolean') {
            state.showChordDiagrams = p.showChordDiagrams;
          }
          if (p && (p.chordDiagramsPosition === 'scroll' || p.chordDiagramsPosition === 'fixed')) {
            state.chordDiagramsPosition = p.chordDiagramsPosition;
          }
          if (p && (p.chordDiagramsLayout === 'strip' || p.chordDiagramsLayout === 'grid')) {
            state.chordDiagramsLayout = p.chordDiagramsLayout;
          }
          if (p && typeof p.chordDiagramsScale === 'number' && p.chordDiagramsScale >= 0.6 && p.chordDiagramsScale <= 1) {
            state.chordDiagramsScale = Math.round(p.chordDiagramsScale * 20) / 20;
          }
          if (p && typeof p.chordDiagramsTwoRows === 'boolean') {
            state.chordDiagramsTwoRows = p.chordDiagramsTwoRows;
          }
          if (p && typeof p.leftHandedChords === 'boolean') {
            state.leftHandedChords = p.leftHandedChords;
          }
          if (p && typeof p.simplifyAll === 'boolean') {
            state.simplifyAll = p.simplifyAll;
          }
          if (p && typeof p.hideIntroAll === 'boolean') {
            state.hideIntroAll = p.hideIntroAll;
          }
          if (p && typeof p.hideTabsAll === 'boolean') {
            state.hideTabsAll = p.hideTabsAll;
          }
          if (p && typeof p.hideChordsAll === 'boolean') {
            state.hideChordsAll = p.hideChordsAll;
          }
          if (p && typeof p.hideSectionsAll === 'boolean') {
            state.hideSectionsAll = p.hideSectionsAll;
          }
          if (p && typeof p.hideHeaderAll === 'boolean') {
            state.hideHeaderAll = p.hideHeaderAll;
          }
          if (p && typeof p.hideHeaderOnScrollAll === 'boolean') {
            state.hideHeaderOnScrollAll = p.hideHeaderOnScrollAll;
          }
        }
      } catch (e) {}
      applyFontFamily(state.fontFamily);
      applyReaderColors();
      const diagSc = Number.isFinite(Number(state.chordDiagramsScale)) ? Math.max(0.6, Math.min(1, Math.round(Number(state.chordDiagramsScale) * 20) / 20)) : 1;
      state.chordDiagramsScale = diagSc;
      document.documentElement.style.setProperty('--chord-diag-scale', String(diagSc));
    }

    function saveFontPrefs() {
      try {
        localStorage.setItem(FONT_PREFS_KEY, JSON.stringify({
          size: state.fontSize,
          weight: state.fontWeight,
          family: state.fontFamily || 'roboto',
          colors: state.fontColors,
          showChordDiagrams: state.showChordDiagrams !== false,
          chordDiagramsPosition: state.chordDiagramsPosition === 'fixed' ? 'fixed' : 'scroll',
          chordDiagramsLayout: state.chordDiagramsLayout === 'grid' ? 'grid' : 'strip',
          chordDiagramsScale: Number.isFinite(Number(state.chordDiagramsScale)) ? Math.max(0.6, Math.min(1, Math.round(Number(state.chordDiagramsScale) * 20) / 20)) : 1,
          chordDiagramsTwoRows: !!state.chordDiagramsTwoRows,
            leftHandedChords: !!state.leftHandedChords,
          simplifyAll: !!state.simplifyAll,
          hideIntroAll: !!state.hideIntroAll,
          hideTabsAll: !!state.hideTabsAll,
          hideChordsAll: !!state.hideChordsAll,
          hideSectionsAll: !!state.hideSectionsAll,
          hideHeaderAll: !!state.hideHeaderAll,
          hideHeaderOnScrollAll: !!state.hideHeaderOnScrollAll
        }));
      } catch (e) {}
    }

    const MAX_RECENT_SONGS = 20;
    const QUEUE_RECENT_MIGRATED_KEY = 'ciframaster_queue_recent_migrated_v1';

    function normalizeRecentResume(rs) {
      if (!rs || typeof rs !== 'object' || !rs.songId) return null;
      return {
        songId: String(rs.songId),
        playlistIdx: Math.max(0, Number(rs.playlistIdx) || 0),
        sequenceEnabled: !!rs.sequenceEnabled,
        shuffleEnabled: !!rs.shuffleEnabled,
        shuffleOrder: Array.isArray(rs.shuffleOrder) ? rs.shuffleOrder.map(Number).filter(Number.isFinite) : [],
        shufflePos: Math.max(0, Number(rs.shufflePos) || 0),
        liveKey: rs.liveKey ? String(rs.liveKey) : '',
        liveCapo: Math.max(0, Math.min(11, Number(rs.liveCapo) || 0)),
        scrollSpeed: Number.isFinite(Number(rs.scrollSpeed)) ? Number(rs.scrollSpeed) : 3,
        scrollTop: Math.max(0, Number(rs.scrollTop) || 0),
        savedAt: Number(rs.savedAt) || Date.now()
      };
    }

    function normalizeRecentEntry(raw) {
      if (!raw) return null;
      if (typeof raw === 'string') {
        const clean = raw.trim();
        return clean ? { type: 'song', id: clean } : null;
      }
      if (typeof raw !== 'object') return null;
      if (raw.type === 'song' && raw.id) {
        return { type: 'song', id: String(raw.id) };
      }
      if (raw.type === 'playlist' && raw.id) {
        const out = {
          type: 'playlist',
          id: String(raw.id),
          mode: raw.mode === 'shuf' ? 'shuf' : (raw.mode === 'seq' ? 'seq' : '')
        };
        const rs = normalizeRecentResume(raw.resumeState);
        if (rs) out.resumeState = rs;
        return out;
      }
      if (raw.type === 'queue' && Array.isArray(raw.songIds) && raw.songIds.length) {
        const cleanIds = raw.songIds.filter(Boolean).map(String);
        if (!cleanIds.length) return null;
        const out = {
          type: 'queue',
          id: String(raw.id || raw.queueId || ('q-' + Date.now().toString(36))),
          name: String(raw.name || 'Fila de reprodução').trim() || 'Fila de reprodução',
          nameEdited: !!raw.nameEdited,
          sourcePlaylistId: raw.sourcePlaylistId ? String(raw.sourcePlaylistId) : null,
          sourcePlaylistName: raw.sourcePlaylistName ? String(raw.sourcePlaylistName) : '',
          songIds: cleanIds,
          mode: raw.mode === 'shuf' ? 'shuf' : (raw.mode === 'seq' ? 'seq' : '')
        };
        const rs = normalizeRecentResume(raw.resumeState);
        if (rs) out.resumeState = rs;
        return out;
      }
      return null;
    }

    function getRecentEntryKey(entry) {
      const n = normalizeRecentEntry(entry);
      if (!n) return '';
      return `${n.type}:${n.id}`;
    }

    function _persistRecentLists() {
      try {
        localStorage.setItem(RECENT_SONGS_KEY, JSON.stringify(state.recentSongIds || []));
      } catch (e) {}
      if (state.stageMode) {
        try {
          localStorage.setItem(STAGE_RECENT_SONGS_KEY, JSON.stringify(state.stageRecentSongIds || []));
        } catch (e) {}
      }
    }

    function _dedupeRecentInsert(list, entry) {
      const norm = normalizeRecentEntry(entry);
      if (!norm) return Array.isArray(list) ? list : [];
      const key = getRecentEntryKey(norm);
      const queueSig = norm.type === 'queue'
        ? `${norm.name.toLowerCase()}::${norm.songIds.join(',')}`
        : '';
      let prevResume = null;
      const filtered = (Array.isArray(list) ? list : [])
        .map(normalizeRecentEntry)
        .filter(item => {
          if (!item) return false;
          const sameKey = getRecentEntryKey(item) === key;
          const sameSig = !!(queueSig && item.type === 'queue' && `${item.name.toLowerCase()}::${item.songIds.join(',')}` === queueSig);
          if (sameKey || sameSig) {
            if (!prevResume && item.resumeState) prevResume = item.resumeState;
            return false;
          }
          return true;
        });
      if (!norm.resumeState && prevResume) {
        norm.resumeState = prevResume;
      }
      return [norm, ...filtered].slice(0, MAX_RECENT_SONGS);
    }

    function recordRecentEntry(entry) {
      const norm = normalizeRecentEntry(entry);
      if (!norm) return;
      state.recentSongIds = _dedupeRecentInsert(state.recentSongIds, norm);
      if (state.stageMode) {
        state.stageRecentSongIds = _dedupeRecentInsert(state.stageRecentSongIds, norm);
      }
      _persistRecentLists();
    }

    function loadRecentSongs() {
      try {
        const raw = localStorage.getItem(RECENT_SONGS_KEY);
        if (raw) {
          const arr = JSON.parse(raw);
          if (Array.isArray(arr)) {
            state.recentSongIds = arr.map(normalizeRecentEntry).filter(Boolean).slice(0, MAX_RECENT_SONGS);
          }
        }
      } catch (e) {}
      // Migração única: se já havia uma fila ativa antes da remoção do card separado, inclui em Últimas tocadas
      try {
        if (localStorage.getItem(QUEUE_RECENT_MIGRATED_KEY) !== '1') {
          const q = state.activeQueue || (typeof loadActiveQueue === 'function' ? loadActiveQueue() : null);
          if (q && Array.isArray(q.songIds) && q.songIds.length > 0) {
            const qId = q.queueId || ('q-' + (Number(q.createdAt) || Date.now()).toString(36));
            state.recentSongIds = _dedupeRecentInsert(state.recentSongIds, {
              type: 'queue',
              id: qId,
              name: q.name || 'Fila de reprodução',
              nameEdited: !!q.nameEdited,
              sourcePlaylistId: q.sourcePlaylistId || null,
              sourcePlaylistName: q.sourcePlaylistName || '',
              songIds: [...q.songIds],
              mode: ''
            });
            localStorage.setItem(RECENT_SONGS_KEY, JSON.stringify(state.recentSongIds));
          }
          localStorage.setItem(QUEUE_RECENT_MIGRATED_KEY, '1');
        }
      } catch (e) {}
      try {
        const rawStage = localStorage.getItem(STAGE_RECENT_SONGS_KEY);
        if (rawStage && state.stageMode) {
          const arrStage = JSON.parse(rawStage);
          if (Array.isArray(arrStage)) {
            state.stageRecentSongIds = arrStage.map(normalizeRecentEntry).filter(Boolean).slice(0, MAX_RECENT_SONGS);
          }
        } else {
          state.stageRecentSongIds = [];
        }
      } catch (e) { state.stageRecentSongIds = []; }
      try {
        const rawPl = localStorage.getItem(RECENT_PLAYLISTS_KEY);
        if (rawPl) {
          const arrPl = JSON.parse(rawPl);
          if (Array.isArray(arrPl)) state.recentPlaylistIds = arrPl.slice(0, 20);
        }
      } catch (e) {}
      try {
        const rawSu = localStorage.getItem(STYLE_USAGE_KEY);
        if (rawSu) {
          const obj = JSON.parse(rawSu);
          if (obj && typeof obj === 'object' && !Array.isArray(obj)) state.styleUsage = obj;
        }
      } catch (e) {}
      try {
        const rawPu = localStorage.getItem(PLAYLIST_USAGE_KEY);
        if (rawPu) {
          const obj = JSON.parse(rawPu);
          if (obj && typeof obj === 'object' && !Array.isArray(obj)) state.playlistUsage = obj;
        }
      } catch (e) {}
    }

    function recordStyleUsage(styleName) {
      const st = (styleName || '').trim();
      if (!st || st === 'Todas' || st === 'Playlists' || st === 'Setlists') return;
      const prev = state.styleUsage[st] || { count: 0, lastUsed: 0 };
      state.styleUsage[st] = { count: (prev.count || 0) + 1, lastUsed: Date.now() };
      try {
        localStorage.setItem(STYLE_USAGE_KEY, JSON.stringify(state.styleUsage));
      } catch (e) {}
    }

    function resetStageRecentSongs() {
      state.stageRecentSongIds = [];
      try {
        localStorage.removeItem(STAGE_RECENT_SONGS_KEY);
      } catch (e) {}
    }

    function recordRecentSong(songId) {
      if (!songId) return;
      recordRecentEntry({ type: 'song', id: songId });
      const song = state.songs.find(s => s.id === songId);
      if (song) recordStyleUsage(song.style || 'Outros');
    }

    function recordRecentPlaylistPlayback(plId, mode) {
      if (!plId || (typeof QUEUE_PLAYLIST_ID !== 'undefined' && plId === QUEUE_PLAYLIST_ID) || plId === '__custom_queue__') return;
      recordRecentEntry({
        type: 'playlist',
        id: plId,
        mode: mode === 'shuf' ? 'shuf' : (mode === 'seq' ? 'seq' : '')
      });
    }

    function recordRecentQueuePlayback(queueObj, mode) {
      if (!queueObj || !Array.isArray(queueObj.songIds) || !queueObj.songIds.length) return;
      const qId = queueObj.queueId || ('q-' + (Number(queueObj.createdAt) || Date.now()).toString(36));
      recordRecentEntry({
        type: 'queue',
        id: qId,
        name: queueObj.name || 'Fila de reprodução',
        nameEdited: !!queueObj.nameEdited,
        sourcePlaylistId: queueObj.sourcePlaylistId || null,
        sourcePlaylistName: queueObj.sourcePlaylistName || '',
        songIds: [...queueObj.songIds],
        mode: mode === 'shuf' ? 'shuf' : (mode === 'seq' ? 'seq' : '')
      });
    }

    function updateRecentQueueEntry(queueObj) {
      if (!queueObj || !queueObj.queueId) return;
      const patchList = (list) => (Array.isArray(list) ? list : []).map(raw => {
        const item = normalizeRecentEntry(raw);
        if (!item) return null;
        if (item.type === 'queue' && item.id === String(queueObj.queueId)) {
          return {
            ...item,
            name: String(queueObj.name || item.name || 'Fila de reprodução').trim() || 'Fila de reprodução',
            nameEdited: !!queueObj.nameEdited,
            sourcePlaylistId: queueObj.sourcePlaylistId || item.sourcePlaylistId || null,
            sourcePlaylistName: queueObj.sourcePlaylistName || item.sourcePlaylistName || '',
            songIds: Array.isArray(queueObj.songIds) ? [...queueObj.songIds] : item.songIds
          };
        }
        return item;
      }).filter(Boolean);
      state.recentSongIds = patchList(state.recentSongIds);
      if (state.stageMode) state.stageRecentSongIds = patchList(state.stageRecentSongIds);
      _persistRecentLists();
    }

    function removeRecentEntryByKey(entryKey, forStageOnly) {
      if (!entryKey) return;
      const filterOut = (list) => (Array.isArray(list) ? list : [])
        .map(normalizeRecentEntry)
        .filter(item => item && getRecentEntryKey(item) !== entryKey);
      if (forStageOnly) {
        state.stageRecentSongIds = filterOut(state.stageRecentSongIds);
        try { localStorage.setItem(STAGE_RECENT_SONGS_KEY, JSON.stringify(state.stageRecentSongIds)); } catch (e) {}
      } else {
        state.recentSongIds = filterOut(state.recentSongIds);
        try { localStorage.setItem(RECENT_SONGS_KEY, JSON.stringify(state.recentSongIds)); } catch (e) {}
      }
    }

    function pruneDeletedFromRecent(opts) {
      const delSongId = opts && opts.songId ? String(opts.songId) : '';
      const delPlId = opts && opts.playlistId ? String(opts.playlistId) : '';
      const cleanList = (list) => (Array.isArray(list) ? list : [])
        .map(normalizeRecentEntry)
        .map(item => {
          if (!item) return null;
          if (delSongId && item.type === 'song' && item.id === delSongId) return null;
          if (delPlId && item.type === 'playlist' && item.id === delPlId) return null;
          if (delSongId && item.type === 'queue') {
            const kept = item.songIds.filter(id => id !== delSongId);
            return kept.length ? { ...item, songIds: kept } : null;
          }
          return item;
        })
        .filter(Boolean);
      state.recentSongIds = cleanList(state.recentSongIds);
      state.stageRecentSongIds = cleanList(state.stageRecentSongIds);
      _persistRecentLists();
      if (typeof pruneDeletedFromFavorites === 'function') pruneDeletedFromFavorites(opts);
      if (typeof pruneDeletedFromCustomTabs === 'function') pruneDeletedFromCustomTabs(opts);
    }

    function saveRecentEntryResumeState(type, id, resumeObj) {
      if (!type || !id) return;
      const cleanResume = normalizeRecentResume(resumeObj);
      if (!cleanResume) return;
      const targetKey = `${type}:${id}`;
      const patch = (list) => (Array.isArray(list) ? list : []).map(raw => {
        const item = normalizeRecentEntry(raw);
        if (!item) return null;
        if (getRecentEntryKey(item) === targetKey) {
          return {
            ...item,
            mode: cleanResume.shuffleEnabled ? 'shuf' : (cleanResume.sequenceEnabled ? 'seq' : (item.mode || '')),
            resumeState: cleanResume
          };
        }
        return item;
      }).filter(Boolean);
      state.recentSongIds = patch(state.recentSongIds);
      if (state.stageMode) state.stageRecentSongIds = patch(state.stageRecentSongIds);
      _persistRecentLists();
    }

    // FAVORITAS (SETLISTS, FILAS E MÚSICAS)
    function saveFavorites(skipRemote) {
      state.favorites = typeof normalizeFavoritesObj === 'function'
        ? normalizeFavoritesObj(state.favorites)
        : (state.favorites || { songIds: [], playlistIds: [], queues: [] });
      try {
        localStorage.setItem(FAVORITES_KEY, JSON.stringify(state.favorites));
      } catch (e) {}
      if (!skipRemote && typeof scheduleGoogleDriveSave === 'function') {
        scheduleGoogleDriveSave();
      }
    }

    function isFavoriteSong(songId) {
      const f = state.favorites || { songIds: [] };
      return !!(songId && Array.isArray(f.songIds) && f.songIds.includes(String(songId)));
    }

    function toggleFavoriteSong(songId) {
      if (!songId) return false;
      const id = String(songId);
      const f = state.favorites || (state.favorites = loadFavorites());
      const had = f.songIds.includes(id);
      if (had) f.songIds = f.songIds.filter(x => x !== id);
      else f.songIds = [id, ...f.songIds];
      saveFavorites(false);
      return !had;
    }

    function isFavoritePlaylist(plId) {
      const f = state.favorites || { playlistIds: [] };
      return !!(plId && Array.isArray(f.playlistIds) && f.playlistIds.includes(String(plId)));
    }

    function toggleFavoritePlaylist(plId) {
      if (!plId) return false;
      const id = String(plId);
      const f = state.favorites || (state.favorites = loadFavorites());
      const had = f.playlistIds.includes(id);
      if (had) f.playlistIds = f.playlistIds.filter(x => x !== id);
      else f.playlistIds = [id, ...f.playlistIds];
      saveFavorites(false);
      return !had;
    }

    function isFavoriteQueue(queueId) {
      const f = state.favorites || { queues: [] };
      return !!(queueId && Array.isArray(f.queues) && f.queues.some(q => q && q.id === String(queueId)));
    }

    function toggleFavoriteQueue(queueObj) {
      if (!queueObj) return false;
      const qId = String(queueObj.id || queueObj.queueId || '');
      if (!qId) return false;
      const f = state.favorites || (state.favorites = loadFavorites());
      const had = f.queues.some(q => q && q.id === qId);
      if (had) {
        f.queues = f.queues.filter(q => q && q.id !== qId);
      } else {
        const cleanIds = Array.isArray(queueObj.songIds)
          ? queueObj.songIds.filter(id => state.songs.some(s => s.id === id))
          : [];
        if (!cleanIds.length) return false;
        f.queues = [{
          id: qId,
          name: String(queueObj.name || 'Fila de reprodução').trim() || 'Fila de reprodução',
          nameEdited: !!queueObj.nameEdited,
          sourcePlaylistId: queueObj.sourcePlaylistId ? String(queueObj.sourcePlaylistId) : null,
          sourcePlaylistName: queueObj.sourcePlaylistName ? String(queueObj.sourcePlaylistName) : '',
          songIds: cleanIds,
          createdAt: Number(queueObj.createdAt) || Date.now()
        }, ...f.queues];
      }
      saveFavorites(false);
      return !had;
    }

    function updateFavoriteQueueEntry(queueObj) {
      if (!queueObj || !queueObj.queueId) return;
      const qId = String(queueObj.queueId);
      const f = state.favorites;
      if (!f || !Array.isArray(f.queues) || !f.queues.some(q => q && q.id === qId)) return;
      const cleanIds = Array.isArray(queueObj.songIds) ? [...queueObj.songIds] : [];
      if (!cleanIds.length) {
        f.queues = f.queues.filter(q => q && q.id !== qId);
      } else {
        f.queues = f.queues.map(q => (q && q.id === qId) ? {
          ...q,
          name: String(queueObj.name || q.name || 'Fila de reprodução').trim() || 'Fila de reprodução',
          nameEdited: !!queueObj.nameEdited,
          sourcePlaylistId: queueObj.sourcePlaylistId || q.sourcePlaylistId || null,
          sourcePlaylistName: queueObj.sourcePlaylistName || q.sourcePlaylistName || '',
          songIds: cleanIds
        } : q);
      }
      saveFavorites(false);
    }

    function pruneDeletedFromFavorites(opts) {
      const f = state.favorites;
      if (!f) return;
      const delSongId = opts && opts.songId ? String(opts.songId) : '';
      const delPlId = opts && opts.playlistId ? String(opts.playlistId) : '';
      let changed = false;
      if (delSongId && Array.isArray(f.songIds) && f.songIds.includes(delSongId)) {
        f.songIds = f.songIds.filter(id => id !== delSongId);
        changed = true;
      }
      if (delPlId && Array.isArray(f.playlistIds) && f.playlistIds.includes(delPlId)) {
        f.playlistIds = f.playlistIds.filter(id => id !== delPlId);
        changed = true;
      }
      if (delSongId && Array.isArray(f.queues)) {
        const nextQ = f.queues.map(q => {
          if (!q || !Array.isArray(q.songIds)) return null;
          const kept = q.songIds.filter(id => id !== delSongId);
          if (kept.length !== q.songIds.length) changed = true;
          return kept.length ? { ...q, songIds: kept } : null;
        }).filter(Boolean);
        f.queues = nextQ;
      }
      if (changed) saveFavorites(true);
    }

    function saveCustomTabs(skipRemote) {
      state.customTabs = typeof normalizeCustomTabsList === 'function'
        ? normalizeCustomTabsList(state.customTabs)
        : (Array.isArray(state.customTabs) ? state.customTabs : []);
      try {
        localStorage.setItem(CUSTOM_TABS_KEY, JSON.stringify(state.customTabs));
      } catch (e) {}
      if (!skipRemote && typeof scheduleGoogleDriveSave === 'function') {
        scheduleGoogleDriveSave();
      }
    }

    function pruneDeletedFromCustomTabs(opts) {
      if (!Array.isArray(state.customTabs) || !state.customTabs.length) return;
      const delSongId = opts && opts.songId ? String(opts.songId) : '';
      const delPlId = opts && opts.playlistId ? String(opts.playlistId) : '';
      let changed = false;
      state.customTabs = state.customTabs.map(t => {
        if (!t) return t;
        let next = t;
        if (delSongId && Array.isArray(t.songIds) && t.songIds.includes(delSongId)) {
          next = { ...next, songIds: t.songIds.filter(id => id !== delSongId) };
          changed = true;
        }
        if (delPlId && Array.isArray(t.playlistIds) && t.playlistIds.includes(delPlId)) {
          next = { ...next, playlistIds: t.playlistIds.filter(id => id !== delPlId) };
          changed = true;
        }
        return next;
      });
      if (changed) saveCustomTabs(true);
    }

    function recordRecentPlaylist(plId) {
      if (!plId || (typeof QUEUE_PLAYLIST_ID !== 'undefined' && plId === QUEUE_PLAYLIST_ID) || plId === '__custom_queue__') return;
      state.recentPlaylistIds = [plId, ...state.recentPlaylistIds.filter(id => id !== plId)].slice(0, 20);
      const prev = state.playlistUsage[plId] || { count: 0, lastUsed: 0 };
      state.playlistUsage[plId] = { count: (prev.count || 0) + 1, lastUsed: Date.now() };
      try {
        localStorage.setItem(RECENT_PLAYLISTS_KEY, JSON.stringify(state.recentPlaylistIds));
        localStorage.setItem(PLAYLIST_USAGE_KEY, JSON.stringify(state.playlistUsage));
      } catch (e) {}
    }

    const THEME_DARK_VARIANT_KEY = 'ciframaster_theme_dark_variant';
    const THEME_LIGHT_VARIANT_KEY = 'ciframaster_theme_light_variant';
    const THEME_ACCENT_KEY = 'ciframaster_accent';
    const THEME_FT_DARK_KEY = 'ciframaster_theme_ft_dark';
    const THEME_FT_LIGHT_KEY = 'ciframaster_theme_ft_light';
    const THEME_ACCENTS = ['mono', 'amber', 'amber-soft', 'amber-mist', 'sky', 'teal', 'rose', 'violet', 'slate'];
    const THEME_LEGACY_ACCENTS = { cyan: 'sky', green: 'teal', coral: 'rose' };
    const THEME_VARIANTS = {
      dark: {
        tema3: { label: '3 Camadas de Cinza', bg: '#080809', card: '#1B1B1F' }
      },
      light: {
        tema4: { label: 'Claro Monocromático', bg: '#E8E8ED', card: '#FFFFFF' }
      }
    };

    const THEME_FINETUNE_DEFAULTS = {
      dark:  { bgL: 10, cardL: 17, actionL: 27, focusL: 91, dockL: 17, mutedL: 65, tint: '' },
      light: { bgL: 91, cardL: 98, actionL: 10, focusL: 10, dockL: 98, mutedL: 46, tint: '' }
    };
    const THEME_FINETUNE_PRESETS = {
      dark: [
        { id: 'padrao',  label: 'Padrão',  cfg: { bgL: 10,  cardL: 17,   actionL: 27,  focusL: 91, dockL: 17, mutedL: 65, tint: '' } },
        { id: 'amoled',  label: 'AMOLED',  cfg: { bgL: 0,   cardL: 10,   actionL: 98,  focusL: 98, dockL: 10, mutedL: 65, tint: '' } },
        { id: 'grafite', label: 'Grafite', cfg: { bgL: 10,  cardL: 20,   actionL: 46,  focusL: 84, dockL: 20, mutedL: 65, tint: '' } },
        { id: 'noite',   label: 'Noite',   cfg: { bgL: 10,  cardL: 17,   actionL: 27,  focusL: 68, dockL: 17, mutedL: 68, tint: 'navy' } },
        { id: 'safira',  label: 'Safira',  cfg: { bgL: 10,  cardL: 21,   actionL: 90,  focusL: 90, dockL: 21, mutedL: 68, tint: 'navy' } }
      ],
      light: [
        { id: 'padrao',    label: 'Padrão',    cfg: { bgL: 91, cardL: 98,  actionL: 10, focusL: 10, dockL: 98,  mutedL: 46, tint: '' } },
        { id: 'contraste', label: 'Contraste', cfg: { bgL: 84, cardL: 98,  actionL: 10, focusL: 10, dockL: 98,  mutedL: 27, tint: '' } },
        { id: 'nevoa',     label: 'Névoa',     cfg: { bgL: 95, cardL: 100, actionL: 27, focusL: 27, dockL: 100, mutedL: 46, tint: '' } },
        { id: 'editorial', label: 'Editorial', cfg: { bgL: 84, cardL: 91,  actionL: 10, focusL: 27, dockL: 91,  mutedL: 27, tint: '' } },
        { id: 'fosco',     label: 'Fosco',     cfg: { bgL: 91, cardL: 95,  actionL: 27, focusL: 10, dockL: 95,  mutedL: 46, tint: '' } }
      ]
    };
    const THEME_FINETUNE_RANGES = {
      dark: {
        bgL:     { min: 0,  max: 18,  step: 0.5 },
        cardL:   { min: 6,  max: 22,  step: 0.5 },
        actionL: { min: 14, max: 100, step: 1   },
        focusL:  { min: 40, max: 100, step: 1   },
        dockL:   { min: 0,  max: 18,  step: 0.5 },
        mutedL:  { min: 44, max: 82,  step: 1   }
      },
      light: {
        bgL:     { min: 84, max: 96,  step: 0.5 },
        cardL:   { min: 95, max: 100, step: 0.5 },
        actionL: { min: 0,  max: 36,  step: 1   },
        focusL:  { min: 0,  max: 45,  step: 1   },
        dockL:   { min: 90, max: 100, step: 0.5 },
        mutedL:  { min: 24, max: 54,  step: 1   }
      }
    };

    function _clampThemeFt(mode, cfg) {
      const m = mode === 'light' ? 'light' : 'dark';
      const def = THEME_FINETUNE_DEFAULTS[m];
      const rng = THEME_FINETUNE_RANGES[m];
      const src = (cfg && typeof cfg === 'object') ? cfg : {};
      const pick = (k) => {
        const raw = Number(src[k]);
        const v = Number.isFinite(raw) ? raw : def[k];
        return +Math.max(rng[k].min, Math.min(rng[k].max, v)).toFixed(1);
      };
      return {
        bgL: pick('bgL'),
        cardL: pick('cardL'),
        actionL: pick('actionL'),
        focusL: pick('focusL'),
        dockL: pick('dockL'),
        mutedL: pick('mutedL'),
        tint: src.tint === 'navy' ? 'navy' : ''
      };
    }

    const COOL_GRAY_EXACT_MAP = {
      10: '#111827',
      17: '#1F2937',
      20: '#27303F',
      27: '#374151',
      46: '#6B7280',
      65: '#9CA3AF',
      84: '#D1D5DB',
      91: '#E5E7EB',
      95: '#F3F4F6',
      98: '#F9FAFB'
    };

    function _monoGrayColor(lVal, exactMap, tint) {
      const l = +Math.max(0, Math.min(100, Number(lVal) || 0)).toFixed(1);
      if (exactMap && Object.prototype.hasOwnProperty.call(exactMap, l)) return exactMap[l];
      if (tint === 'navy') {
        if (l <= 0.1) return '#0A0D16';
        if (l >= 99.9) return '#EEF3FA';
        const sat = l >= 85 ? 36 : (l <= 25 ? 32 : 28);
        return `hsl(221 ${sat}% ${l}%)`;
      }
      if (Object.prototype.hasOwnProperty.call(COOL_GRAY_EXACT_MAP, l)) return COOL_GRAY_EXACT_MAP[l];
      if (l <= 0.1) return '#000000';
      if (l >= 99.9) return '#FFFFFF';
      const sat = (l <= 14 || l >= 94) ? 20 : 14;
      return `hsl(220 ${sat}% ${l}%)`;
    }

    function getSavedThemeFineTune(mode) {
      const m = mode === 'light' ? 'light' : 'dark';
      const key = m === 'light' ? THEME_FT_LIGHT_KEY : THEME_FT_DARK_KEY;
      try {
        const raw = localStorage.getItem(key);
        if (raw) return _clampThemeFt(m, JSON.parse(raw));
      } catch (e) {}
      return { ...THEME_FINETUNE_DEFAULTS[m] };
    }

    function computeThemeFineTuneTokens(mode, cfg) {
      const m = mode === 'light' ? 'light' : 'dark';
      const c = _clampThemeFt(m, cfg);
      if (m === 'light') {
        const bgCol = _monoGrayColor(c.bgL, COOL_GRAY_EXACT_MAP);
        const cardCol = _monoGrayColor(c.cardL, COOL_GRAY_EXACT_MAP);
        const pressCol = _monoGrayColor(Math.max(82, c.cardL - 6), COOL_GRAY_EXACT_MAP);
        const dockCol = cardCol;
        const actionCol = _monoGrayColor(c.actionL, COOL_GRAY_EXACT_MAP);
        const actionFg = c.actionL >= 58 ? '#111827' : '#F9FAFB';
        const focusCol = _monoGrayColor(c.focusL, COOL_GRAY_EXACT_MAP);
        const focusFg = c.focusL >= 58 ? '#111827' : '#F9FAFB';
        const mutedCol = _monoGrayColor(c.mutedL, COOL_GRAY_EXACT_MAP);
        const avgLightL = (c.bgL * 0.55) + (c.cardL * 0.45);
        const lightRatio = Math.max(0, Math.min(1, (avgLightL - 89) / 9));
        const ctxScrimAlpha = +(0.48 + lightRatio * 0.10).toFixed(3);
        const ctxScrim = `rgba(15, 23, 42, ${ctxScrimAlpha})`;
        return {
          cfg: c, bgCol, cardCol, pressCol, dockCol, actionCol, actionFg, focusCol, focusFg, mutedCol, ctxScrim,
          textCol: '#111827',
          accentCol: '#111827',
          accentHover: '#374151',
          accentFg: '#F9FAFB',
          accentSoft: 'rgba(17, 24, 39, 0.10)',
          accentBorder: 'rgba(17, 24, 39, 0.22)',
          borderCol: 'rgba(17, 24, 39, 0.10)',
          dividerCol: 'rgba(17, 24, 39, 0.08)'
        };
      }
      if (c.tint === 'navy') {
        const navyMap = { 10: '#111522', 17: '#1E263B', 21: '#26314A', 27: '#303D59', 42: '#536684', 68: '#98A9C4', 90: '#DCE3EF' };
        const bgCol = _monoGrayColor(c.bgL, navyMap, 'navy');
        const cardCol = _monoGrayColor(c.cardL, navyMap, 'navy');
        const pressCol = _monoGrayColor(Math.min(38, c.cardL + 6), navyMap, 'navy');
        const dockCol = cardCol;
        const actionCol = _monoGrayColor(c.actionL, navyMap, 'navy');
        const actionFg = c.actionL >= 58 ? '#111522' : '#DCE3EF';
        const focusCol = _monoGrayColor(c.focusL, navyMap, 'navy');
        const focusFg = c.focusL >= 58 ? '#111522' : '#FFFFFF';
        const mutedCol = _monoGrayColor(c.mutedL, navyMap, 'navy');
        const avgNavyL = (c.bgL * 0.55) + (c.cardL * 0.45);
        const navyRatio = Math.max(0, Math.min(1, (avgNavyL - 2.7) / 12.7));
        const ctxScrimAlpha = +(0.78 - navyRatio * 0.08).toFixed(3);
        const ctxScrim = `rgba(8, 12, 22, ${ctxScrimAlpha})`;
        return {
          cfg: c, bgCol, cardCol, pressCol, dockCol, actionCol, actionFg, focusCol, focusFg, mutedCol, ctxScrim,
          textCol: '#DCE3EF',
          accentCol: '#DCE3EF',
          accentHover: '#FFFFFF',
          accentFg: '#111522',
          accentSoft: 'rgba(152, 169, 196, 0.16)',
          accentBorder: 'rgba(152, 169, 196, 0.28)',
          borderCol: 'rgba(152, 169, 196, 0.16)',
          dividerCol: 'rgba(152, 169, 196, 0.12)'
        };
      }
      const bgCol = _monoGrayColor(c.bgL, COOL_GRAY_EXACT_MAP);
      const cardCol = _monoGrayColor(c.cardL, COOL_GRAY_EXACT_MAP);
      const pressCol = _monoGrayColor(Math.min(36, c.cardL + 5), COOL_GRAY_EXACT_MAP);
      const dockCol = cardCol;
      const actionCol = _monoGrayColor(c.actionL, COOL_GRAY_EXACT_MAP);
      const actionFg = c.actionL >= 58 ? '#111827' : '#F9FAFB';
      const focusCol = _monoGrayColor(c.focusL, COOL_GRAY_EXACT_MAP);
      const focusFg = c.focusL >= 58 ? '#111827' : '#F9FAFB';
      const mutedCol = _monoGrayColor(c.mutedL, COOL_GRAY_EXACT_MAP);
      const avgDarkL = (c.bgL * 0.55) + (c.cardL * 0.45);
      const darkRatio = Math.max(0, Math.min(1, (avgDarkL - 2.7) / 12.7));
      const ctxScrimAlpha = +(0.78 - darkRatio * 0.08).toFixed(3);
      const ctxScrim = `rgba(0, 0, 0, ${ctxScrimAlpha})`;
      return {
        cfg: c, bgCol, cardCol, pressCol, dockCol, actionCol, actionFg, focusCol, focusFg, mutedCol, ctxScrim,
        textCol: '#F9FAFB',
        accentCol: '#F9FAFB',
        accentHover: '#E5E7EB',
        accentFg: '#111827',
        accentSoft: 'rgba(229, 231, 235, 0.12)',
        accentBorder: 'rgba(209, 213, 219, 0.22)',
        borderCol: 'rgba(209, 213, 219, 0.10)',
        dividerCol: 'rgba(209, 213, 219, 0.08)'
      };
    }

    function applyThemeFineTune(mode, cfg, persist) {
      const m = mode === 'light' ? 'light' : 'dark';
      const t = computeThemeFineTuneTokens(m, cfg);
      const docEl = document.documentElement;
      const activeMode = docEl.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
      if (activeMode === m) {
        docEl.style.setProperty('--background-color', t.bgCol);
        docEl.style.setProperty('--surface-color', t.cardCol);
        docEl.style.setProperty('--surface-pressed', t.pressCol);
        docEl.style.setProperty('--dock-bg', t.dockCol);
        docEl.style.setProperty('--action-bg', t.actionCol);
        docEl.style.setProperty('--action-fg', t.actionFg);
        docEl.style.setProperty('--focus-bg', t.focusCol);
        docEl.style.setProperty('--focus-fg', t.focusFg);
        docEl.style.setProperty('--bg', t.bgCol);
        docEl.style.setProperty('--home-oled-bg', t.bgCol);
        docEl.style.setProperty('--bg-card', t.cardCol);
        docEl.style.setProperty('--home-oled-card', t.cardCol);
        docEl.style.setProperty('--bg-elev', t.cardCol);
        docEl.style.setProperty('--home-oled-elev', t.cardCol);
        docEl.style.setProperty('--text', t.textCol);
        docEl.style.setProperty('--text-muted', t.mutedCol);
        docEl.style.setProperty('--border', t.borderCol);
        docEl.style.setProperty('--divider', t.dividerCol);
        docEl.style.setProperty('--accent-raw', t.accentCol);
        docEl.style.setProperty('--accent', t.accentCol);
        docEl.style.setProperty('--accent-hover', t.accentHover);
        docEl.style.setProperty('--accent-fg', t.accentFg);
        docEl.style.setProperty('--accent-fill', t.actionCol);
        docEl.style.setProperty('--accent-soft', t.accentSoft);
        docEl.style.setProperty('--accent-glow', t.accentSoft);
        docEl.style.setProperty('--accent-border', t.accentBorder);
        docEl.style.setProperty('--ctx-scrim', t.ctxScrim);
        const meta = document.querySelector('meta[name="theme-color"]');
        if (meta) meta.setAttribute('content', t.bgCol);
      }
      if (persist !== false) {
        try {
          localStorage.setItem(m === 'light' ? THEME_FT_LIGHT_KEY : THEME_FT_DARK_KEY, JSON.stringify(t.cfg));
        } catch (e) {}
      }
      return t;
    }

    function getDefaultThemeVariant(mode) {
      return mode === 'light' ? 'tema4' : 'tema3';
    }

    function normalizeThemeVariant(mode, rawVariant) {
      const m = mode === 'light' ? 'light' : 'dark';
      return (THEME_VARIANTS[m] && THEME_VARIANTS[m][rawVariant]) ? rawVariant : getDefaultThemeVariant(m);
    }

    function normalizeThemeAccent(rawAccent) {
      const mapped = THEME_LEGACY_ACCENTS[rawAccent] || rawAccent;
      return THEME_ACCENTS.includes(mapped) ? mapped : 'mono';
    }

    function getThemeVariant(mode) {
      const m = mode === 'light' ? 'light' : 'dark';
      const key = m === 'light' ? THEME_LIGHT_VARIANT_KEY : THEME_DARK_VARIANT_KEY;
      let saved = '';
      try { saved = localStorage.getItem(key) || ''; } catch (e) {}
      return normalizeThemeVariant(m, saved);
    }

    function updateThemeColorMeta(theme, variant) {
      const m = theme === 'light' ? 'light' : 'dark';
      const t = computeThemeFineTuneTokens(m, getSavedThemeFineTune(m));
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', t.bgCol);
    }

    function syncThemeIcon(theme) {
      const btn = $('btn-header-toggle-theme');
      if (!btn) return;
      const isDark = (theme || document.documentElement.getAttribute('data-theme') || 'dark') === 'dark';
      if (isDark) {
        btn.innerHTML = '<svg viewBox="0 0 24 24" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>';
        btn.title = 'Mudar para modo claro';
        btn.setAttribute('aria-label', 'Mudar para modo claro');
      } else {
        btn.innerHTML = '<svg viewBox="0 0 24 24" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>';
        btn.title = 'Mudar para modo escuro';
        btn.setAttribute('aria-label', 'Mudar para modo escuro');
      }
    }

    function applyTheme(mode, variant, silent) {
      const m = mode === 'light' ? 'light' : 'dark';
      const v = variant ? normalizeThemeVariant(m, variant) : getDefaultThemeVariant(m);
      const docEl = document.documentElement;
      docEl.setAttribute('data-theme', m);
      docEl.setAttribute('data-theme-variant', v);
      applyThemeFineTune(m, getSavedThemeFineTune(m), false);
      syncThemeIcon(m);
      try {
        localStorage.setItem(THEME_KEY, m);
        localStorage.setItem(m === 'light' ? THEME_LIGHT_VARIANT_KEY : THEME_DARK_VARIANT_KEY, v);
      } catch (e) {}
      if (typeof window.syncThemeStudioUI === 'function') window.syncThemeStudioUI();
      if (typeof syncSettingsModalUI === 'function') syncSettingsModalUI();
      if (!silent && typeof scheduleGoogleDriveSave === 'function') scheduleGoogleDriveSave();
    }

    function getThemeAccent() {
      let saved = '';
      try { saved = localStorage.getItem(THEME_ACCENT_KEY) || ''; } catch (e) {}
      return normalizeThemeAccent(saved);
    }

    function applyThemeAccent(accentId, skipSave) {
      const clean = normalizeThemeAccent(accentId);
      document.documentElement.setAttribute('data-accent', clean);
      if (!skipSave) {
        try { localStorage.setItem(THEME_ACCENT_KEY, clean); } catch (e) {}
        if (typeof scheduleGoogleDriveSave === 'function') scheduleGoogleDriveSave();
      }
      if (typeof syncSettingsModalUI === 'function') syncSettingsModalUI();
    }

    function initTheme() {
      let saved = 'dark';
      try { saved = localStorage.getItem(THEME_KEY) || 'dark'; } catch (e) {}
      applyTheme(saved, getThemeVariant(saved), true);
      applyThemeAccent(getThemeAccent(), true);
      loadFontPrefs();
      loadRecentSongs();
    }

    function toggleTheme() {
      const cur = document.documentElement.getAttribute('data-theme') || 'dark';
      const next = cur === 'dark' ? 'light' : 'dark';
      applyTheme(next, getThemeVariant(next), false);
    }

