'use strict';

      // Busca unificada da home (tela cheia, sem contornos).
      // Estados: 'top' = campo vazio (mais acessadas do dia) · 'typing' = autopreenchimento · 'results' = resultados.
      let homeSearchOnlineItems = [];
      let homeSearchOnlineMessage = '';
      let homeTopExpanded = false;
      let homeStylesExpanded = false;
      let homeAllStylesCache = null;
      let homeAllStylesLoading = false;
      let homeSelectedStyle = '';
      let homeStyleMode = 'top'; // 'top' | 'artists' | 'all'
      let homeStyleRegion = 'br'; // 'br' (Nacional) | 'intl' (Internacional)
      let homeSelectedArtist = null; // { name, slug, cover, style }
      let homeStyleArtistsItems = [];
      let homeStyleArtistsMessage = '';
      let homeStyleArtistsAllExpanded = false;
      let homeStyleArtistsAllLoaded = false;
      let homeStyleArtistsLoadingAll = false;
      let homeArtistSongsItems = [];
      let homeArtistSongsMessage = '';
      let homeArtistAllExpanded = false;
      let homeArtistAllLoaded = false;
      let homeArtistLoadingAll = false;
      let homePopupAnimDir = '';
      let homeSearchHistory = [];
      let _homeSearchCardObserver = null;
      let _homeSearchLazyQueue = [];
      let _homeSearchLazyTimer = null;
      let homeScopedSongsItems = [];
      let homeScopedArtistsItems = [];
      let homeScopedRemoteItems = [];
      let homeScopedRemoteQuery = '';
      let homeScopedRemoteLoading = false;
      let homeScopedRemoteTimer = null;
      let homeScopedRemoteAbort = null;
      let homeScopedRemoteReqId = 0;
      const _homeScopedBgLoaded = new Set();
      const homeStyleCache = {};
      const homeStyleArtistsCache = {};
      const homeArtistSongsCache = {};
      const HOME_STYLE_COVERS_KEY = 'ciframaster_style_covers_v1';
      const HOME_ARTIST_COVERS_KEY = 'ciframaster_artist_covers_v1';
      const HOME_SEARCH_COVERS_KEY = 'ciframaster_search_song_covers_v1';
      const HOME_RECENT_SEARCHES_KEY = 'ciframaster_home_recent_searches_v1';
      const HOME_RECENT_SEARCHES_MAX = 8;
      let homeRecentSearchActive = false;

      function loadHomeRecentSearches() {
        try {
          const raw = localStorage.getItem(HOME_RECENT_SEARCHES_KEY);
          const parsed = raw ? JSON.parse(raw) : [];
          if (!Array.isArray(parsed)) return [];
          const out = [];
          const seen = new Set();
          for (const item of parsed) {
            const term = String(item || '').trim();
            const norm = homeNorm(term);
            if (!term || !norm || seen.has(norm)) continue;
            seen.add(norm);
            out.push(term);
            if (out.length >= HOME_RECENT_SEARCHES_MAX) break;
          }
          return out;
        } catch (e) {
          return [];
        }
      }

      function persistHomeRecentSearches(list) {
        try {
          if (!Array.isArray(list) || !list.length) {
            localStorage.removeItem(HOME_RECENT_SEARCHES_KEY);
          } else {
            localStorage.setItem(HOME_RECENT_SEARCHES_KEY, JSON.stringify(list.slice(0, HOME_RECENT_SEARCHES_MAX)));
          }
        } catch (e) {}
      }

      function saveHomeRecentSearchTerm(rawTerm) {
        if (!homeRecentSearchActive || homeSearchTarget !== 'repertoire') return;
        const term = String(rawTerm || '').trim();
        const norm = homeNorm(term);
        if (!term || !norm) return;
        const current = loadHomeRecentSearches().filter(item => homeNorm(item) !== norm);
        current.unshift(term);
        persistHomeRecentSearches(current.slice(0, HOME_RECENT_SEARCHES_MAX));
      }

      function removeHomeRecentSearchTerm(rawTerm) {
        const norm = homeNorm(rawTerm);
        if (!norm) return;
        const next = loadHomeRecentSearches().filter(item => homeNorm(item) !== norm);
        persistHomeRecentSearches(next);
      }

      function clearHomeRecentSearches() {
        persistHomeRecentSearches([]);
      }
      let homeStyleCoverMap = (() => { try { return JSON.parse(localStorage.getItem(HOME_STYLE_COVERS_KEY) || '{}') || {}; } catch (e) { return {}; } })();
      let homeArtistCoverMap = (() => { try { return JSON.parse(localStorage.getItem(HOME_ARTIST_COVERS_KEY) || '{}') || {}; } catch (e) { return {}; } })();
      let homeSearchSongCoverMap = (() => { try { return JSON.parse(localStorage.getItem(HOME_SEARCH_COVERS_KEY) || '{}') || {}; } catch (e) { return {}; } })();
      const _homeCoverInFlight = new Set();
      const _homeStyleCoverInFlight = new Set();
      const _homeArtistCoverInFlight = new Set();
      let homeSearchTimer = null;
      let homeSearchAbort = null;
      let homeSearchRequestId = 0;
      let homeSearchMode = 'top';
      let homeSearchTarget = 'repertoire'; // 'repertoire' | 'online'
      let homeSuggestApiItems = [];
      let homeSuggestApiQuery = '';
      let homeSuggestTimer = null;
      let homeSuggestAbort = null;
      let homeCurrentSuggestions = [];
      let homeNavIdx = -1;

      const HOME_TOP_FALLBACK = [
        { title: 'Evidências', artist: 'Chitãozinho & Xororó', style: 'Sertanejo', source: 'Deezer' },
        { title: 'Tempo Perdido', artist: 'Legião Urbana', style: 'Rock', source: 'Deezer' },
        { title: 'Anunciação', artist: 'Alceu Valença', style: 'MPB', source: 'Deezer' },
        { title: 'Porque Ele Vive', artist: 'Harpa Cristã', style: 'Gospel', source: 'Deezer' },
        { title: 'Deixa Acontecer', artist: 'Grupo Revelação', style: 'Pagode', source: 'Deezer' },
        { title: 'Trevo (Tu)', artist: 'ANAVITÓRIA', style: 'Pop', source: 'Deezer' },
        { title: 'Xote dos Milagres', artist: 'Falamansa', style: 'Forró', source: 'Deezer' },
        { title: 'Vamos Fugir', artist: 'Skank', style: 'Reggae', source: 'Deezer' },
        { title: 'Boate Azul', artist: 'Bruno & Marrone', style: 'Sertanejo', source: 'Deezer' },
        { title: 'Anna Júlia', artist: 'Los Hermanos', style: 'Rock', source: 'Deezer' },
        { title: 'Garota de Ipanema', artist: 'Tom Jobim & Vinícius', style: 'MPB', source: 'Deezer' },
        { title: 'A Casa É Sua', artist: 'Casa Worship', style: 'Gospel', source: 'Deezer' },
        { title: 'Cheia de Manias', artist: 'Raça Negra', style: 'Pagode', source: 'Deezer' },
        { title: 'Ai, Amor', artist: 'ANAVITÓRIA', style: 'Pop', source: 'Deezer' },
        { title: 'Rindo à Toa', artist: 'Falamansa', style: 'Forró', source: 'Deezer' },
        { title: 'A Sombra da Maldade', artist: 'Cidade Negra', style: 'Reggae', source: 'Deezer' }
      ];

      const HOME_STYLE_CARDS = [
        { name: 'Sertanejo', sub: 'Modão e hits' },
        { name: 'Rock', sub: 'Nacional e clássico' },
        { name: 'MPB', sub: 'Clássicos brasileiros' },
        { name: 'Gospel', sub: 'Louvor e adoração' },
        { name: 'Pagode', sub: 'Samba e pagode' },
        { name: 'Pop', sub: 'Hits e pop nacional' },
        { name: 'Forró', sub: 'Xote e pé de serra' },
        { name: 'Reggae', sub: 'Roots e nacional' }
      ];

      const HOME_ALL_STYLES_FALLBACK = [
        'Afrobeats', 'Alternativo / Indie', 'Arrocha', 'Axé', 'Bachata', 'Blues',
        'Bolero', 'Bossa Nova', 'Brega', 'Brega-funk', 'Cha-Cha', 'Clássico',
        'Corridos', 'Country', 'Cuarteto', 'Cumbia', 'Dance', 'Dancehall',
        'Dembow', 'Disco', 'Eletrônica', 'Emocore', 'Experimental', 'Fado',
        'Flamenco', 'Folk', 'Forró', 'Funk', 'Funk Internacional', 'Gospel/Religioso',
        'Grunge', 'Guarânia', 'Gótico', 'Hard Rock', 'Hardcore', 'Heavy Metal',
        'Hip Hop/Rap', 'House', 'Hyperpop', 'Industrial', 'Infantil', 'Instrumental',
        'J-Pop/J-Rock', 'Jazz', 'Jovem Guarda', 'K-Pop', 'MPB', 'Mambo',
        'Marchas/Hinos', 'Mariachi', 'Merengue', 'Metal', 'Música andina',
        'Música de Banda', 'Nativista', 'New Age', 'New Wave', 'Pagode', 'Piseiro',
        'Pop', 'Pop Rock', 'Post-Rock', 'Power-Pop', 'Psicodelia', 'Punk Rock',
        'R&B', 'Ranchera', 'Reggae', 'Reggaeton', 'Regional', 'Rock',
        'Rock Alternativo', 'Rock Progressivo', 'Rock and Roll', 'Rockabilly',
        'Romântico', 'Salsa', 'Samba', 'Samba Enredo', 'Sertanejo', 'Ska',
        'Soft Rock', 'Soul', 'Surf Music', 'Tango', 'Tecnopop', 'Trap', 'Trova',
        'Vallenato', 'Velha Guarda', 'World Music', 'Xote', 'Zamba', 'Zouk'
      ].map(name => ({ name }));

      const HOME_INVALID_SONG_TITLES = new Set([
        'ver mais', 'ver todas', 'ver todos', 'ver tudo', 'saiba mais', 'leia mais',
        'mais acessadas', 'mais tocadas', 'mais musicas', 'mais cifras', 'mais artistas',
        'carregar mais', 'mostrar mais', 'opcoes', 'todas', 'todos', 'artistas populares',
        'novas aulas', 'assine', 'assinar', 'entrar', 'criar conta'
      ]);

      function filterValidOnlineSongs(items) {
        if (!Array.isArray(items)) return [];
        return items.filter(it => {
          if (!it || !it.title) return false;
          const tn = homeNorm(it.title);
          if (!tn || tn.length < 2 || HOME_INVALID_SONG_TITLES.has(tn)) return false;
          if (/^(ver mais|ver tod|saiba mais|como tocar |ensinando |aula de |curso de )/.test(tn)) return false;
          const u = String(it.url || '').toLowerCase();
          if (u && /\/(mais-acessadas|artistas|aulas|cursos|ver-mais|estilos)\/?$/.test(u)) return false;
          return true;
        });
      }

      function getExtraHomeStylesList() {
        const primarySet = new Set(HOME_STYLE_CARDS.map(s => homeNorm(s.name)));
        primarySet.add('gospel/religioso');
        const source = Array.isArray(homeAllStylesCache) && homeAllStylesCache.length
          ? homeAllStylesCache
          : HOME_ALL_STYLES_FALLBACK;
        const out = [];
        const seen = new Set();
        for (const item of source) {
          const name = typeof item === 'string' ? item : (item && item.name ? String(item.name).trim() : '');
          const norm = homeNorm(name);
          if (!name || !norm || primarySet.has(norm) || seen.has(norm)) continue;
          seen.add(norm);
          out.push({ name, slug: (item && item.slug) || '' });
        }
        return out;
      }

      async function ensureAllHomeStylesLoaded() {
        if (Array.isArray(homeAllStylesCache) && homeAllStylesCache.length) return;
        if (homeAllStylesLoading) return;
        homeAllStylesLoading = true;
        try {
          const resp = await fetch('/api/styles');
          if (resp.ok) {
            const data = await resp.json();
            if (Array.isArray(data.styles) && data.styles.length >= 10) {
              homeAllStylesCache = data.styles;
              if (homeStylesExpanded && homeSearchMode === 'top') {
                renderRepertoireSearchPopup();
              }
            }
          }
        } catch (err) {
          // fallback embutido já está disponível
        } finally {
          homeAllStylesLoading = false;
        }
      }

      const HOME_STYLE_TOP_FALLBACK = {
        Sertanejo: [
          { title: 'Evidências', artist: 'Chitãozinho & Xororó' },
          { title: 'Boate Azul', artist: 'Bruno & Marrone' },
          { title: 'Dormi na Praça', artist: 'Bruno & Marrone' },
          { title: 'Fio de Cabelo', artist: 'Chitãozinho & Xororó' },
          { title: 'Sinônimos', artist: 'Chitãozinho & Xororó' },
          { title: 'Choram as Rosas', artist: 'Bruno & Marrone' },
          { title: 'Telefone Mudo', artist: 'Trio Parada Dura' },
          { title: 'Ainda Ontem Chorei de Saudade', artist: 'João Mineiro & Marciano' },
          { title: 'É o Amor', artist: 'Zezé Di Camargo & Luciano' },
          { title: 'Borbulhas de Amor', artist: 'Fagner' }
        ],
        Rock: [
          { title: 'Tempo Perdido', artist: 'Legião Urbana' },
          { title: 'Pais e Filhos', artist: 'Legião Urbana' },
          { title: 'Anna Júlia', artist: 'Los Hermanos' },
          { title: 'A Sua Maneira', artist: 'Capital Inicial' },
          { title: 'Mulher de Fases', artist: 'Raimundos' },
          { title: 'Primeiros Erros', artist: 'Capital Inicial' },
          { title: 'O Segundo Sol', artist: 'Cássia Eller' },
          { title: 'Céu Azul', artist: 'Charlie Brown Jr.' },
          { title: 'Só Os Loucos Sabem', artist: 'Charlie Brown Jr.' },
          { title: 'Eduardo e Mônica', artist: 'Legião Urbana' }
        ],
        MPB: [
          { title: 'Anunciação', artist: 'Alceu Valença' },
          { title: 'Garota de Ipanema', artist: 'Tom Jobim & Vinícius' },
          { title: 'Ainda Bem', artist: 'Marisa Monte' },
          { title: 'Sozinho', artist: 'Caetano Veloso' },
          { title: 'Oceano', artist: 'Djavan' },
          { title: 'Chão de Giz', artist: 'Zé Ramalho' },
          { title: 'Velha Infância', artist: 'Tribalistas' },
          { title: 'Flor de Lis', artist: 'Djavan' },
          { title: 'Asa Branca', artist: 'Luiz Gonzaga' },
          { title: 'Você É Linda', artist: 'Caetano Veloso' }
        ],
        Gospel: [
          { title: 'Porque Ele Vive', artist: 'Harpa Cristã' },
          { title: 'A Casa É Sua', artist: 'Casa Worship' },
          { title: 'Lugar Secreto', artist: 'Gabriela Rocha' },
          { title: 'Ousado Amor', artist: 'Isaías Saad' },
          { title: 'Ninguém Explica Deus', artist: 'Preto no Branco' },
          { title: 'Me Atraiu', artist: 'Gabriela Rocha' },
          { title: 'Bondade de Deus', artist: 'Isaías Saad' },
          { title: 'Raridade', artist: 'Anderson Freire' },
          { title: 'A Ele a Glória', artist: 'Diante do Trono' },
          { title: 'Acalma o Meu Coração', artist: 'Anderson Freire' }
        ],
        Pagode: [
          { title: 'Deixa Acontecer', artist: 'Grupo Revelação' },
          { title: 'Cheia de Manias', artist: 'Raça Negra' },
          { title: 'Tá Escrito', artist: 'Grupo Revelação' },
          { title: 'Péssimo Negócio', artist: 'Dilsinho' },
          { title: 'A Amizade', artist: 'Fundo de Quintal' },
          { title: 'Fulminante', artist: 'Mumuzinho' },
          { title: 'Coração Radiante', artist: 'Grupo Revelação' },
          { title: 'Sinais', artist: 'Sorriso Maroto' },
          { title: 'Marrom Bombom', artist: 'Os Morenos' },
          { title: 'Lancinho', artist: 'Turma do Pagode' }
        ],
        Pop: [
          { title: 'Trevo (Tu)', artist: 'ANAVITÓRIA' },
          { title: 'Pupila', artist: 'ANAVITÓRIA & Vitor Kley' },
          { title: 'O Sol', artist: 'Vitor Kley' },
          { title: 'Meu Abrigo', artist: 'Melim' },
          { title: 'Ouvi Dizer', artist: 'Melim' },
          { title: 'Trem-Bala', artist: 'Ana Vilela' },
          { title: 'A Lenda', artist: 'Sandy & Junior' },
          { title: 'Era Uma Vez', artist: 'Kell Smith' },
          { title: 'Pra Você Guardei o Amor', artist: 'Nando Reis' },
          { title: 'Amei Te Ver', artist: 'Tiago Iorc' }
        ],
        'Forró': [
          { title: 'Xote dos Milagres', artist: 'Falamansa' },
          { title: 'Rindo à Toa', artist: 'Falamansa' },
          { title: 'Xote da Alegria', artist: 'Falamansa' },
          { title: 'Esperando na Janela', artist: 'Gilberto Gil' },
          { title: 'Asa Branca', artist: 'Luiz Gonzaga' },
          { title: 'Numa Sala de Reboco', artist: 'Luiz Gonzaga' },
          { title: 'Espumas ao Vento', artist: 'Fagner' },
          { title: 'Morena Tropicana', artist: 'Alceu Valença' }
        ],
        Reggae: [
          { title: 'Vamos Fugir', artist: 'Skank' },
          { title: 'Presente de Um Beija-Flor', artist: 'Natiruts' },
          { title: 'Liberdade Pra Dentro da Cabeça', artist: 'Natiruts' },
          { title: 'Quero Ser Feliz Também', artist: 'Natiruts' },
          { title: 'Me Namora', artist: 'Natiruts' },
          { title: 'Desenho de Deus', artist: 'Armandinho' },
          { title: 'Outra Vida', artist: 'Armandinho' },
          { title: 'A Sombra da Maldade', artist: 'Cidade Negra' }
        ]
      };

      const HOME_STYLE_LIST = [
        'Sertanejo', 'Sertanejo Universitário', 'MPB', 'Rock Nacional', 'Rock', 'Pop', 'Pop Rock',
        'Gospel', 'Louvor', 'Worship', 'Pagode', 'Samba', 'Forró', 'Piseiro', 'Bossa Nova', 'Axé',
        'Funk', 'Reggae', 'Blues', 'Jazz', 'Country', 'Folk', 'Indie', 'Heavy Metal', 'Punk',
        'Rap', 'Hip Hop', 'Infantil', 'Brega', 'Romântica'
      ];
      const homeNorm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
      const HOME_ICONS = {
        song: '<svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>',
        artist: '<svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="22"/></svg>',
        style: '<svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8Z"/><circle cx="7.5" cy="7.5" r="1.2"/></svg>',
        search: '<svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.8-3.8"/></svg>'
      };
      const HOME_TAGS = { song: 'Música', artist: 'Artista', style: 'Estilo' };

      function beginHomeSearchRequest() {
        clearTimeout(homeSearchTimer);
        homeSearchRequestId++;
        if (homeSearchAbort) {
          try { homeSearchAbort.abort(); } catch (e) {}
          homeSearchAbort = null;
        }
        return homeSearchRequestId;
      }

      function cancelHomeSuggest() {
        clearTimeout(homeSuggestTimer);
        if (homeSuggestAbort) {
          try { homeSuggestAbort.abort(); } catch (e) {}
          homeSuggestAbort = null;
        }
      }

      function syncHomeSearchViewport() {
        const popup = $('home-search-popup');
        const scopedEl = $('home-scoped-search-overlay');
        const localEl = $('home-local-search-results');
        if (!popup && !scopedEl && !localEl) return;
        const header = document.querySelector('#home-view .home-header');
        const topVal = header ? (Math.round(header.getBoundingClientRect().bottom) + 'px') : null;
        const vv = window.visualViewport;
        const kbVal = vv
          ? (Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)) + 'px')
          : '0px';
        [popup, scopedEl, localEl].forEach(el => {
          if (!el) return;
          if (topVal) el.style.setProperty('--search-top', topVal);
          el.style.setProperty('--kb-inset', kbVal);
        });
      }

      function getActiveSearchScope() {
        const homeView = $('home-view');
        if (!homeView || !homeView.classList.contains('is-repertoire-searching')) return null;
        const activeTabEl = document.querySelector('#home-tabs-primary-row .tab-pill.active');
        const activeTab = activeTabEl ? activeTabEl.dataset.tab : (state.activeTab || '');
        if (activeTab === 'Favoritas') {
          return {
            type: 'favorites',
            label: 'Favoritas',
            placeholder: 'Buscar nas favoritas...'
          };
        }
        if (homeSearchMode === 'artist' && homeSelectedArtist) {
          const cleanName = cleanArtistDisplayName(homeSelectedArtist.name) || homeSelectedArtist.name;
          return {
            type: 'artist-songs',
            artist: { ...homeSelectedArtist, name: cleanName },
            style: homeSelectedStyle || '',
            label: `Músicas de ${cleanName}`,
            placeholder: 'Filtrar músicas'
          };
        }
        if (homeSearchMode === 'style' && homeSelectedStyle) {
          if (homeStyleMode === 'artists') {
            return {
              type: 'style-artists',
              style: homeSelectedStyle,
              label: `Cantores em ${homeSelectedStyle}`,
              placeholder: 'Filtrar cantor'
            };
          }
          return {
            type: 'style-songs',
            style: homeSelectedStyle,
            styleMode: homeStyleMode || 'top',
            label: `Músicas de ${homeSelectedStyle}`,
            placeholder: 'Filtrar músicas'
          };
        }
        return null;
      }

      function syncHomeSearchPlaceholder() {
        const inp = $('home-search');
        const switchBtn = $('btn-home-search-switch');
        const switchLbl = $('home-search-switch-lbl');
        if (homeSearchTarget === 'repertoire') {
          if (inp) inp.placeholder = 'Buscar no repertório';
          if (switchLbl) switchLbl.textContent = 'Online';
          if (switchBtn) {
            switchBtn.classList.remove('is-online-active');
            switchBtn.setAttribute('aria-label', 'Alternar para busca online');
          }
          return;
        }
        const scope = getActiveSearchScope();
        if (inp) inp.placeholder = scope ? scope.placeholder : 'Buscar cifras online...';
        if (switchLbl) switchLbl.textContent = 'Repertório';
        if (switchBtn) {
          switchBtn.classList.add('is-online-active');
          switchBtn.setAttribute('aria-label', 'Alternar para busca no repertório');
        }
      }

      function isHomeScopedOverlayOpen() {
        const el = $('home-scoped-search-overlay');
        return !!(el && !el.classList.contains('view-hidden'));
      }

      function cancelHomeScopedRemote() {
        clearTimeout(homeScopedRemoteTimer);
        homeScopedRemoteTimer = null;
        homeScopedRemoteReqId++;
        homeScopedRemoteLoading = false;
        if (homeScopedRemoteAbort) {
          try { homeScopedRemoteAbort.abort(); } catch (e) {}
          homeScopedRemoteAbort = null;
        }
      }

      function closeHomeScopedSearchOverlay(clearInput, skipHistory) {
        cancelHomeScopedRemote();
        const el = $('home-scoped-search-overlay');
        const wasOpen = !!(el && !el.classList.contains('view-hidden'));
        if (el) {
          el.classList.add('view-hidden');
          el.innerHTML = '';
        }
        homeScopedSongsItems = [];
        homeScopedArtistsItems = [];
        homeScopedRemoteItems = [];
        homeScopedRemoteQuery = '';
        if (clearInput) {
          const inp = $('home-search');
          if (inp) inp.value = '';
          state.searchQuery = '';
        }
        if (wasOpen) {
          if (skipHistory === 'replace') {
            if (typeof markNavReplace === 'function') markNavReplace('home-search-scoped');
          } else if (skipHistory !== true && typeof popNav === 'function') {
            popNav('home-search-scoped');
          }
        }
      }

      function enterRepertoireSearchMode() {
        const homeView = $('home-view');
        const wasSearching = homeView.classList.contains('is-repertoire-searching');
        const triggerEl = $('btn-home-search');
        const fromRect = (!wasSearching && triggerEl) ? triggerEl.getBoundingClientRect() : null;

        if (!wasSearching) {
          homeSearchTarget = 'repertoire';
          if (window.cmSearchCollapse) window.cmSearchCollapse.resetAll(true);
        }
        const isLocal = homeSearchTarget === 'repertoire';
        homeView.classList.add('is-repertoire-searching');
        homeView.classList.toggle('is-local-repertoire-search', isLocal);

        const btnOnline = $('btn-search-mode-online');
        const btnRep = $('btn-search-mode-repertoire');
        if (btnRep) {
          btnRep.classList.toggle('active', isLocal);
          btnRep.setAttribute('aria-selected', isLocal ? 'true' : 'false');
        }
        if (btnOnline) {
          btnOnline.classList.toggle('active', !isLocal);
          btnOnline.setAttribute('aria-selected', !isLocal ? 'true' : 'false');
        }

        if (isLocal) {
          $('home-search-backdrop').classList.add('view-hidden');
          if ($('home-search-popup')) $('home-search-popup').classList.add('view-hidden');
          renderLocalRepertoireSearchResults($('home-search') ? $('home-search').value : '');
        } else {
          homeView.classList.remove('has-local-search-query');
          $('home-search-backdrop').classList.remove('view-hidden');
          if ($('home-local-search-results')) $('home-local-search-results').classList.add('view-hidden');
        }

        $('home-cancel-search').classList.remove('view-hidden');
        $('home-search').setAttribute('aria-expanded', isLocal ? 'false' : 'true');
        syncHomeSearchPlaceholder();
        if ($('btn-home-search')) $('btn-home-search').classList.add('active');
        if ($('btn-home-dock-home')) $('btn-home-dock-home').classList.remove('active');

        if (!wasSearching) {
          const dualWrap = homeView.querySelector('.search-dual-wrap');
          const modeBar = $('home-search-mode-bar');
          if (dualWrap && fromRect && fromRect.height > 0) {
            const toRect = dualWrap.getBoundingClientRect();
            const dy = Math.round(fromRect.top - toRect.top);
            if (Math.abs(dy) > 2) {
              dualWrap.style.transition = 'none';
              dualWrap.style.transform = `translateY(${dy}px)`;
              if (modeBar) {
                modeBar.style.transition = 'none';
                modeBar.style.opacity = '0';
                modeBar.style.transform = `translateY(${Math.min(dy, 48)}px)`;
              }
              dualWrap.getBoundingClientRect();
              requestAnimationFrame(() => {
                dualWrap.style.transition = 'transform 0.32s cubic-bezier(0.22, 1, 0.36, 1)';
                dualWrap.style.transform = 'translateY(0)';
                if (modeBar) {
                  modeBar.style.transition = 'transform 0.32s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.26s ease';
                  modeBar.style.opacity = '1';
                  modeBar.style.transform = 'translateY(0)';
                }
              });
              setTimeout(() => {
                dualWrap.style.transition = '';
                dualWrap.style.transform = '';
                if (modeBar) {
                  modeBar.style.transition = '';
                  modeBar.style.opacity = '';
                  modeBar.style.transform = '';
                }
              }, 350);
            }
          }
          if (typeof pushNav === 'function') {
            pushNav('home-search');
          }
        }
        syncHomeSearchViewport();
        requestAnimationFrame(() => {
          syncHomeSearchViewport();
          syncSearchModeIndicator(false);
        });
        setTimeout(() => {
          syncHomeSearchViewport();
          syncSearchModeIndicator(false);
        }, 150);
        setTimeout(syncHomeSearchViewport, 340);
      }

      function renderLocalRepertoireSearchResults(query) {
        const container = $('home-local-search-results');
        const homeView = $('home-view');
        if (!container) return;
        const normQ = homeNorm(query);
        container.classList.remove('view-hidden');
        if (!normQ) {
          if (homeView) homeView.classList.remove('has-local-search-query');
          if (homeRecentSearchActive && homeSearchTarget === 'repertoire') {
            const recents = loadHomeRecentSearches();
            if (recents.length) {
              const clockSvg = `<svg class="home-recent-ico" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 14"/></svg>`;
              const removeSvg = `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>`;
              container.innerHTML = `
                <div class="home-recent-searches" aria-label="Buscas recentes">
                  <div class="home-recent-head">
                    <span class="home-recent-title">Recentes</span>
                    <button type="button" class="home-recent-clear-btn" data-home-recent-clear="1">Limpar</button>
                  </div>
                  <div class="home-recent-list">
                    ${recents.map(term => `
                      <div class="home-recent-row">
                        <button type="button" class="home-recent-pick-btn" data-home-recent-pick="${escapeHtml(term)}">
                          ${clockSvg}
                          <span class="home-recent-term">${escapeHtml(term)}</span>
                        </button>
                        <button type="button" class="home-recent-remove-btn" data-home-recent-remove="${escapeHtml(term)}" title="Remover dos recentes" aria-label="Remover ${escapeHtml(term)}">
                          ${removeSvg}
                        </button>
                      </div>`).join('')}
                  </div>
                </div>`;
              return;
            }
          }
          container.innerHTML = '';
          return;
        }
        if (homeView) homeView.classList.add('has-local-search-query');
        const isSingleChar = normQ.length === 1;
        const allPlaylists = Array.isArray(state.playlists) ? state.playlists : [];
        const filteredPlaylists = allPlaylists
          .filter(pl => {
            if (!pl) return false;
            const plName = homeNorm(pl.name || '');
            return isSingleChar ? plName.startsWith(normQ) : plName.includes(normQ);
          })
          .sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'pt-BR', { sensitivity: 'base' }));

        const allSongs = Array.isArray(state.songs) ? state.songs : [];
        const filtered = allSongs
          .filter(s => {
            if (!s) return false;
            if (isSingleChar) {
              return homeNorm(s.title || '').startsWith(normQ) || homeNorm(s.artist || '').startsWith(normQ);
            }
            const hay = homeNorm(`${s.title || ''} ${s.artist || ''}`);
            return hay.includes(normQ);
          })
          .sort((a, b) => String(a.title || '').localeCompare(String(b.title || ''), 'pt-BR', { sensitivity: 'base' }));

        if (!filteredPlaylists.length && !filtered.length) {
          container.innerHTML = `<div class="home-local-search-empty">Nenhum resultado encontrado no repertório.</div>`;
          return;
        }

        const playlistIconSvg = `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15V6"/><path d="M18.5 18a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z"/><path d="M12 12H3"/><path d="M16 6H3"/><path d="M12 18H3"/></svg>`;
        const renderLocalPlaylistRow = (pl) => {
          const songIds = Array.isArray(pl.songIds) ? pl.songIds : [];
          const validSongs = songIds.map(id => allSongs.find(s => s && s.id === id)).filter(Boolean);
          const cnt = validSongs.length;
          const durTxt = (cnt > 0 && typeof formatPlaylistTotalDuration === 'function') ? formatPlaylistTotalDuration(validSongs) : '';
          const durClean = durTxt ? durTxt.replace(/^~\s*/, '') : '';
          const songsWord = cnt === 1 ? 'música' : 'músicas';
          const countLabel = `${cnt} ${songsWord}`;
          const summaryTxt = cnt > 0
            ? (durClean ? `${countLabel} • ${durClean}` : countLabel)
            : '0 músicas';
          const firstCover = (pl.cover || '').trim() || (validSongs.length && typeof _lookupCachedSongCoverUrl === 'function' ? _lookupCachedSongCoverUrl(validSongs[0]) : '');
          const thumbHtml = firstCover
            ? `<div class="cm-song-thumb" aria-hidden="true"><img src="${escapeHtml(firstCover)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.parentNode.classList.add('is-fallback');this.remove()" /><span class="cm-song-thumb-fallback">${playlistIconSvg}</span></div>`
            : `<div class="cm-song-thumb is-fallback" aria-hidden="true"><span class="cm-song-thumb-fallback">${playlistIconSvg}</span></div>`;
          return `
            <article class="song-card cm-song-row home-local-pl-row" data-open-local-playlist="${escapeHtml(String(pl.id))}">
              ${thumbHtml}
              <div class="cm-song-body">
                <div class="cm-song-title song-title">${escapeHtml(pl.name || 'Setlist')}</div>
                <div class="cm-song-sub">
                  <span class="cm-song-artist song-artist">${escapeHtml(summaryTxt)}</span>
                </div>
              </div>
              <button type="button" class="home-local-pl-play-btn" data-local-play-playlist="${escapeHtml(String(pl.id))}" title="Tocar setlist" aria-label="Tocar ${escapeHtml(pl.name || 'Setlist')}">
                <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" stroke="none" aria-hidden="true"><path d="M7 5.5c0-1.05 1.15-1.7 2.05-1.15l10 6.15c.88.54.88 1.82 0 2.36l-10 6.15C8.15 19.56 7 18.91 7 17.86V5.5z"/></svg>
              </button>
            </article>`;
        };

        let html = '';
        if (filteredPlaylists.length) {
          const plLabel = filteredPlaylists.length === 1 ? '1 setlist' : `${filteredPlaylists.length} setlists`;
          const plCardsHtml = (typeof window._renderHomePlaylistCardItem === 'function')
            ? `<div class="playlists-hub-card can-cols-2 pl-layout-list home-local-pl-hub"><div class="hub-pl-cards">${filteredPlaylists.map(pl => window._renderHomePlaylistCardItem(pl)).join('')}</div></div>`
            : `<div class="songs-grid">${filteredPlaylists.map(renderLocalPlaylistRow).join('')}</div>`;
          html += `<div class="home-local-search-meta">${plLabel}</div>${plCardsHtml}`;
        }
        if (filtered.length) {
          const countLabel = filtered.length === 1 ? '1 música' : `${filtered.length} músicas`;
          const rowsHtml = (typeof window._renderHomeSongCardItem === 'function')
            ? `<div class="songs-grid can-cols-2 home-custom-tab-songs">${filtered.map(s => window._renderHomeSongCardItem(s)).join('')}</div>`
            : `<div class="home-local-search-list">${filtered.map(s => `
                <article class="song-card cm-song-row" data-open-song="${escapeHtml(String(s.id))}">
                  <div class="cm-song-thumb is-fallback" aria-hidden="true"><span class="cm-song-thumb-fallback">${HOME_ICONS.song}</span></div>
                  <div class="cm-song-body">
                    <div class="cm-song-title song-title">${escapeHtml(s.title || 'Sem título')}</div>
                    <div class="cm-song-sub"><span class="cm-song-artist song-artist">${escapeHtml(s.artist || '')}</span></div>
                  </div>
                </article>`).join('')}</div>`;
          html += `<div class="home-local-search-meta" style="${filteredPlaylists.length ? 'margin-top:14px;' : ''}">${countLabel}</div>${rowsHtml}`;
        }

        container.innerHTML = html;
        highlightLocalSearchMatches(container, query);
      }

      function highlightLocalSearchMatches(rootEl, rawQuery) {
        const needle = homeNorm(rawQuery);
        if (!rootEl || !needle) return;
        const targets = rootEl.querySelectorAll('.cm-song-title, .song-title, .cm-song-artist, .song-artist, .hub-pl-mini-name');
        targets.forEach(el => {
          const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null);
          const textNodes = [];
          let n;
          while ((n = walker.nextNode())) {
            if (n.nodeValue && n.nodeValue.trim()) textNodes.push(n);
          }
          textNodes.forEach(node => {
            const orig = node.nodeValue || '';
            // Mapeia cada caractere normalizado (sem acento, minúsculo) de volta ao índice original
            const mapOrigIdx = [];
            let normStr = '';
            for (let i = 0; i < orig.length; i++) {
              const chNorm = orig[i].normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
              for (let k = 0; k < chNorm.length; k++) {
                normStr += chNorm[k];
                mapOrigIdx.push(i);
              }
            }
            const ranges = [];
            if (needle.length === 1) {
              if (normStr.startsWith(needle)) {
                ranges.push([mapOrigIdx[0], mapOrigIdx[0] + 1]);
              }
            } else {
              let pos = 0;
              while (pos < normStr.length) {
                const found = normStr.indexOf(needle, pos);
                if (found === -1) break;
                const origStart = mapOrigIdx[found];
                const origEnd = mapOrigIdx[found + needle.length - 1] + 1;
                ranges.push([origStart, origEnd]);
                pos = found + needle.length;
              }
            }
            if (!ranges.length) return;
            const frag = document.createDocumentFragment();
            let cursor = 0;
            ranges.forEach(([s, e]) => {
              if (s > cursor) frag.appendChild(document.createTextNode(orig.slice(cursor, s)));
              const mark = document.createElement('mark');
              mark.className = 'home-local-match-hl';
              mark.textContent = orig.slice(s, e);
              frag.appendChild(mark);
              cursor = e;
            });
            if (cursor < orig.length) frag.appendChild(document.createTextNode(orig.slice(cursor)));
            if (node.parentNode) node.parentNode.replaceChild(frag, node);
          });
        });
      }

      function syncSearchModeIndicator(animate) {
        const bar = $('home-search-mode-bar');
        const ind = $('home-search-mode-indicator');
        const activeBtn = bar ? bar.querySelector('.home-search-mode-btn.active') : null;
        if (!bar || !ind || !activeBtn) return;
        const left = activeBtn.offsetLeft;
        const width = activeBtn.offsetWidth;
        if (width <= 0) return;
        if (!animate) {
          ind.style.transition = 'none';
          ind.style.transform = `translate3d(${left}px, 0, 0)`;
          ind.style.width = `${width}px`;
          void ind.offsetWidth;
          ind.style.transition = '';
        } else {
          ind.style.transform = `translate3d(${left}px, 0, 0)`;
          ind.style.width = `${width}px`;
        }
      }

      function setHomeSearchTarget(target) {
        const nextTarget = target === 'repertoire' ? 'repertoire' : 'online';
        homeSearchTarget = nextTarget;
        if (window.cmSearchCollapse) window.cmSearchCollapse.resetSearch(true);
        const homeView = $('home-view');
        const btnOnline = $('btn-search-mode-online');
        const btnRep = $('btn-search-mode-repertoire');
        const localEl = $('home-local-search-results');
        const popupEl = $('home-search-popup');
        const backdropEl = $('home-search-backdrop');
        const inp = $('home-search');

        if (btnOnline) {
          btnOnline.classList.toggle('active', nextTarget === 'online');
          btnOnline.setAttribute('aria-selected', nextTarget === 'online' ? 'true' : 'false');
        }
        if (btnRep) {
          btnRep.classList.toggle('active', nextTarget === 'repertoire');
          btnRep.setAttribute('aria-selected', nextTarget === 'repertoire' ? 'true' : 'false');
        }
        if (homeView) {
          homeView.classList.toggle('is-local-repertoire-search', nextTarget === 'repertoire');
        }
        syncSearchModeIndicator(true);
        syncHomeSearchPlaceholder();

        if (nextTarget === 'repertoire') {
          beginHomeSearchRequest();
          cancelHomeSuggest();
          closeHomeScopedSearchOverlay(false, true);
          if (popupEl) popupEl.classList.add('view-hidden');
          if (backdropEl) backdropEl.classList.add('view-hidden');
          if (inp) inp.setAttribute('aria-expanded', 'false');
          renderLocalRepertoireSearchResults(inp ? inp.value : '');
          syncHomeSearchViewport();
        } else {
          if (homeView) homeView.classList.remove('has-local-search-query');
          if (localEl) localEl.classList.add('view-hidden');
          const dualWrapNow = homeView && homeView.querySelector('.search-dual-wrap');
          if (dualWrapNow) {
            dualWrapNow.style.transition = '';
            dualWrapNow.style.transform = '';
          }
          if (homeView && homeView.classList.contains('is-repertoire-searching')) {
            if (backdropEl) backdropEl.classList.remove('view-hidden');
            if (inp) inp.setAttribute('aria-expanded', 'true');
            onHomeSearchTyped(true);
            syncHomeSearchViewport();
            requestAnimationFrame(syncHomeSearchViewport);
            setTimeout(syncHomeSearchViewport, 220);
          }
        }
      }

      function exitRepertoireSearchMode(clearInput, skipHistory) {
        const homeView = $('home-view');
        const wasSearching = homeView.classList.contains('is-repertoire-searching');
        beginHomeSearchRequest();
        cancelHomeSuggest();
        homeView.classList.remove('is-repertoire-searching');
        homeView.classList.remove('is-local-repertoire-search');
        homeView.classList.remove('has-local-search-query');
        if (window.cmSearchCollapse) window.cmSearchCollapse.resetAll(true);
        const dualWrap = homeView.querySelector('.search-dual-wrap');
        if (dualWrap) {
          dualWrap.style.transition = '';
          dualWrap.style.transform = '';
          dualWrap.style.opacity = '';
        }
        const modeBar = $('home-search-mode-bar');
        if (modeBar) {
          modeBar.style.transition = '';
          modeBar.style.transform = '';
          modeBar.style.opacity = '';
        }
        if (wasSearching && typeof syncSlidingTabIndicator === 'function') {
          requestAnimationFrame(() => syncSlidingTabIndicator(false));
        }
        homeSearchTarget = 'repertoire';
        homeRecentSearchActive = false;
        if ($('btn-search-mode-repertoire')) {
          $('btn-search-mode-repertoire').classList.add('active');
          $('btn-search-mode-repertoire').setAttribute('aria-selected', 'true');
        }
        if ($('btn-search-mode-online')) {
          $('btn-search-mode-online').classList.remove('active');
          $('btn-search-mode-online').setAttribute('aria-selected', 'false');
        }
        if ($('home-local-search-results')) {
          $('home-local-search-results').classList.add('view-hidden');
          $('home-local-search-results').innerHTML = '';
        }
        $('home-search-backdrop').classList.add('view-hidden');
        if ($('btn-home-search')) $('btn-home-search').classList.remove('active');
        if ($('btn-home-dock-home')) $('btn-home-dock-home').classList.toggle('active', state.activeTab === 'Todas');
        $('home-cancel-search').classList.add('view-hidden');
        const searchEl = $('home-search');
        searchEl.setAttribute('aria-expanded', 'false');
        if (wasSearching) {
          homeView.classList.add('is-search-kb-closing');
          clearTimeout(homeView._kbCloseTimer);
          homeView._kbCloseTimer = setTimeout(() => {
            homeView.classList.remove('is-search-kb-closing');
          }, 280);
        }
        if (document.activeElement === searchEl) {
          searchEl.blur();
        }
        closeHomeScopedSearchOverlay(false, true);
        const popup = $('home-search-popup');
        popup.classList.add('view-hidden');
        popup.innerHTML = '';
        popup.style.setProperty('--kb-inset', '0px');
        homeSearchOnlineItems = [];
        homeSearchOnlineMessage = '';
        homeTopExpanded = false;
        homeStylesExpanded = false;
        homeSelectedStyle = '';
        homeStyleMode = 'top';
        homeStyleRegion = 'br';
        homeSelectedArtist = null;
        homeArtistAllExpanded = false;
        homeArtistAllLoaded = false;
        homeArtistLoadingAll = false;
        homeStyleArtistsAllExpanded = false;
        homeStyleArtistsAllLoaded = false;
        homeStyleArtistsLoadingAll = false;
        homeSearchMode = 'top';
        homeSearchHistory = [];
        if (_homeSearchCardObserver) {
          try { _homeSearchCardObserver.disconnect(); } catch (e) {}
          _homeSearchCardObserver = null;
        }
        clearTimeout(_homeSearchLazyTimer);
        _homeSearchLazyQueue = [];
        homeSuggestApiItems = [];
        homeSuggestApiQuery = '';
        homeCurrentSuggestions = [];
        homeNavIdx = -1;
        if (clearInput) {
          state.searchQuery = '';
          $('home-search').value = '';
        }
        syncHomeSearchPlaceholder();
        if (wasSearching) {
          if (skipHistory === 'replace') {
            if (typeof popNavTo === 'function' && typeof navStack !== 'undefined') {
              const nestedTags = ['home-search-results', 'home-search-style', 'home-search-artist', 'home-search-scoped'];
              const firstNested = navStack.find(t => nestedTags.includes(t));
              if (firstNested) popNavTo(firstNested);
            }
            if (typeof markNavReplace === 'function') markNavReplace('home-search');
          } else if (skipHistory !== true) {
            if (typeof popNavTo === 'function') popNavTo('home-search');
            else if (typeof popNav === 'function') popNav('home-search');
          }
        }
      }

      function pushHomeSearchHistory(entry) {
        if (!entry || !entry.mode) return;
        const prev = homeSearchHistory[homeSearchHistory.length - 1];
        if (
          prev &&
          prev.mode === entry.mode &&
          (prev.style || '') === (entry.style || '') &&
          (prev.styleMode || '') === (entry.styleMode || '') &&
          (prev.styleRegion || '') === (entry.styleRegion || '') &&
          (prev.query || '') === (entry.query || '')
        ) {
          return;
        }
        homeSearchHistory.push(entry);
        if (homeSearchHistory.length > 20) homeSearchHistory.shift();
      }

      function handleHomeSearchPopTag(poppedTag) {
        const homeView = $('home-view');
        if (!homeView || !homeView.classList.contains('is-repertoire-searching')) return;
        closeHomeScopedSearchOverlay(true, true);

        if (poppedTag === 'artist') {
          const prev = homeSearchHistory.pop();
          homeSelectedArtist = null;
          homeArtistAllExpanded = false;
          homeArtistAllLoaded = false;
          homeArtistLoadingAll = false;
          homePopupAnimDir = 'from-left';
          if (prev && prev.mode === 'style' && prev.style) {
            loadHomeStyleSongs(prev.style, prev.styleMode || 'artists', { skipHistoryPush: true, region: prev.styleRegion || homeStyleRegion });
          } else if (prev && prev.mode === 'results' && prev.query) {
            runHomeSearch(prev.query, { skipHistoryPush: true });
          } else if (homeSelectedStyle) {
            loadHomeStyleArtists(homeSelectedStyle, { skipHistoryPush: true });
          } else {
            loadHomeTopSongs();
          }
          return;
        }

        if (poppedTag === 'style') {
          const prev = homeSearchHistory.pop();
          homeSelectedStyle = '';
          homeSelectedArtist = null;
          homeStyleMode = 'top';
          homeStyleRegion = 'br';
          homePopupAnimDir = 'from-left';
          if (prev && prev.mode === 'results' && prev.query) {
            runHomeSearch(prev.query, { skipHistoryPush: true });
          } else {
            loadHomeTopSongs();
          }
          return;
        }

        if (poppedTag === 'results') {
          homeSearchHistory = [];
          $('home-search').value = '';
          state.searchQuery = '';
          homeSuggestApiItems = [];
          homeSuggestApiQuery = '';
          homePopupAnimDir = 'from-left';
          loadHomeTopSongs();
        }
      }

      function handleHomeSearchBack() {
        const homeView = $('home-view');
        if (!homeView || !homeView.classList.contains('is-repertoire-searching')) return false;

        if (isHomeScopedOverlayOpen()) {
          closeHomeScopedSearchOverlay(true, false);
          return true;
        }

        if (homeSearchMode === 'artist') {
          if (typeof popNav === 'function') popNav('home-search-artist');
          handleHomeSearchPopTag('artist');
          return true;
        }

        if (homeSearchMode === 'style') {
          if (typeof popNav === 'function') popNav('home-search-style');
          handleHomeSearchPopTag('style');
          return true;
        }

        if (homeSearchMode === 'results' || homeSearchMode === 'typing') {
          if (typeof popNav === 'function') popNav('home-search-results');
          handleHomeSearchPopTag('results');
          return true;
        }

        if (homeSearchMode === 'top' && homeTopExpanded) {
          homeTopExpanded = false;
          renderRepertoireSearchPopup();
          return true;
        }

        return false;
      }

      // ---------- Autopreenchimento: músicas, artistas e estilos ----------
      function buildHomeSuggestions(rawQuery) {
        const qn = homeNorm(rawQuery);
        if (!qn) return [];
        const seen = new Set();
        const artists = [], songs = [], styles = [];
        const push = (arr, it, cap) => {
          const key = it.type + '|' + homeNorm(it.label) + '|' + homeNorm(it.sub || '');
          if (seen.has(key) || arr.length >= cap) return;
          seen.add(key);
          arr.push(it);
        };

        // No modo Online, não mistura músicas do repertório local nas sugestões
        const localPool = homeSearchTarget === 'online' ? [...HOME_TOP_FALLBACK] : [...state.songs, ...HOME_TOP_FALLBACK];
        const repoArtists = [...new Set(localPool.map(s => (s.artist || '').trim()).filter(Boolean))];
        repoArtists
          .filter(a => homeNorm(a).includes(qn))
          .sort((a, b) => (homeNorm(b).startsWith(qn) ? 1 : 0) - (homeNorm(a).startsWith(qn) ? 1 : 0))
          .forEach(a => push(artists, { type: 'artist', label: a, query: a }, 4));

        localPool
          .filter(s => homeNorm(s.title).includes(qn) || homeNorm(s.artist).includes(qn))
          .sort((a, b) => (homeNorm(b.title).startsWith(qn) ? 1 : 0) - (homeNorm(a.title).startsWith(qn) ? 1 : 0))
          .forEach(s => push(songs, { type: 'song', label: s.title, sub: s.artist || '', query: `${s.title} ${s.artist || ''}`.trim() }, 5));

        // Da busca online (chega alguns instantes depois)
        const tokens = qn.split(/\s+/).filter(Boolean);
        const apiFresh = homeSuggestApiQuery === rawQuery.trim();
        homeSuggestApiItems.forEach(it => {
          if (!it || !it.label) return;
          if (!apiFresh) {
            const hay = homeNorm(`${it.label} ${it.sub || ''} ${it.query || ''}`);
            if (!tokens.every(t => hay.includes(t))) return;
          }
          if (it.type === 'artist') push(artists, { type: 'artist', label: it.label, query: it.query || it.label }, 4);
          else push(songs, { type: 'song', label: it.label, sub: it.sub || '', query: it.query || it.label }, 5);
        });

        // Estilos musicais
        const allStyles = homeSearchTarget === 'online'
          ? [...HOME_STYLE_LIST]
          : [...new Set([...HOME_STYLE_LIST, ...state.songs.map(s => (s.style || '').trim()).filter(Boolean)])];
        allStyles
          .filter(st => homeNorm(st).includes(qn))
          .sort((a, b) => (homeNorm(b).startsWith(qn) ? 1 : 0) - (homeNorm(a).startsWith(qn) ? 1 : 0))
          .forEach(st => push(styles, { type: 'style', label: st, query: st }, 3));

        const stylePrefix = styles.some(st => homeNorm(st.label).startsWith(qn));
        return stylePrefix ? [...styles, ...artists, ...songs] : [...artists, ...songs, ...styles];
      }

      function queueHomeSuggest(query) {
        cancelHomeSuggest();
        if (query.length < 3 || /^https?:\/\//i.test(query)) return;
        homeSuggestTimer = setTimeout(async () => {
          homeSuggestAbort = new AbortController();
          try {
            const resp = await fetch(`/api/suggest?q=${encodeURIComponent(query)}`, { signal: homeSuggestAbort.signal });
            if (!resp.ok) return;
            const data = await resp.json();
            if (homeSearchMode !== 'typing' || ($('home-search').value || '').trim() !== query) return;
            homeSuggestApiItems = Array.isArray(data.suggestions) ? data.suggestions : [];
            homeSuggestApiQuery = query;
            renderRepertoireSearchPopup();
          } catch (err) { /* sem sugestões online: segue só com as locais */ }
        }, 380);
      }

      // ---------- Renderização ----------
      function getHomeSourceLabel(item) {
        if (!item) return '';
        if (item.source) return String(item.source).trim();
        const u = String(item.url || '').toLowerCase();
        if (u.includes('deezer')) return 'Deezer';
        return '';
      }

      function normalizeOnlineSearchResults(items) {
        if (!Array.isArray(items)) return [];
        return items.filter(it => it && it.title);
      }

      const REP_NOTE_FALLBACK_SVG = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/></svg>`;
      const REP_ARTIST_FALLBACK_SVG = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M5 20a7 7 0 0 1 14 0"/></svg>`;

      function _persistHomeSearchMap(storageKey, mapObj, maxEntries) {
        try {
          const entries = Object.entries(mapObj || {});
          if (entries.length > maxEntries) {
            const trimmed = Object.fromEntries(entries.slice(entries.length - maxEntries));
            localStorage.setItem(storageKey, JSON.stringify(trimmed));
          } else {
            localStorage.setItem(storageKey, JSON.stringify(mapObj));
          }
        } catch (e) {}
      }

      function cleanSearchTitleArtist(rawTitle, rawArtist) {
        let t = String(rawTitle || '').replace(/^\d+[\.\)\s-]+/, '').replace(/\s+/g, ' ').trim();
        let a = String(rawArtist || '').replace(/^\d+[\.\)\s-]+/, '').replace(/\s+/g, ' ').trim();
        t = t.replace(/\s*[\(\[]\s*cifra\s+verificada\s*[\)\]]/gi, '').replace(/\bcifra\s+verificada\b/gi, '').trim();
        a = a.replace(/\s*[\(\[]\s*cifra\s+verificada\s*[\)\]]/gi, '').replace(/\bcifra\s+verificada\b/gi, '').trim();

        if (t && a) {
          const tn = homeNorm(t);
          const an = homeNorm(a);
          if (an === tn) {
            a = '';
          } else if (an.startsWith(tn) && a.length > t.length) {
            const rem = a.slice(t.length).replace(/^[\s\-–—•·|:/]+/, '').trim();
            if (rem) a = rem;
          } else if (an.endsWith(tn) && a.length > t.length) {
            const rem = a.slice(0, a.length - t.length).replace(/[\s\-–—•·|:/]+$/, '').trim();
            if (rem) a = rem;
          }
        }
        if (t && a) {
          const tn = homeNorm(t);
          const an = homeNorm(a);
          if (tn.endsWith(an) && t.length > a.length + 1) {
            const rem = t.slice(0, t.length - a.length).replace(/[\s\-–—•·|:/]+$/, '').trim();
            if (rem) t = rem;
          } else if (tn.startsWith(an) && t.length > a.length + 1) {
            const rem = t.slice(a.length).replace(/^[\s\-–—•·|:/]+/, '').trim();
            if (rem) t = rem;
          }
        }
        return { title: t, artist: a };
      }

      function getSearchSongCacheKey(title, artist) {
        const clean = cleanSearchTitleArtist(title, artist);
        return `${homeNorm(clean.title)}::${homeNorm(clean.artist)}`;
      }

      function lookupSearchSongCover(item) {
        if (!item) return '';
        if (item.cover && /^https?:\/\//i.test(item.cover)) return item.cover;
        if (typeof _lookupCachedSongCoverUrl === 'function') {
          const fromHome = _lookupCachedSongCoverUrl(item);
          if (fromHome) return fromHome;
        }
        const k = getSearchSongCacheKey(item.title, item.artist);
        return homeSearchSongCoverMap[k] || '';
      }

      function lookupStyleCover(styleName) {
        const k = homeNorm(styleName);
        if (!k) return '';
        if (homeStyleCoverMap[k]) return homeStyleCoverMap[k];
        if (Array.isArray(homeAllStylesCache)) {
          const found = homeAllStylesCache.find(s => homeNorm(s && s.name) === k);
          if (found && found.cover) return found.cover;
        }
        return '';
      }

      function lookupArtistCover(artistObj) {
        if (!artistObj) return '';
        if (artistObj.cover && /^https?:\/\//i.test(artistObj.cover)) return artistObj.cover;
        const k = homeNorm(artistObj.name || '');
        return (k && homeArtistCoverMap[k]) || '';
      }

      function applyCoverImgToEl(boxEl, url) {
        if (!boxEl || !url) return;
        const existingImg = boxEl.querySelector('img');
        if (existingImg && existingImg.getAttribute('src') === url) return;
        const img = document.createElement('img');
        img.src = url;
        img.alt = '';
        img.loading = 'lazy';
        img.decoding = 'async';
        img.referrerPolicy = 'no-referrer';
        img.onerror = () => {
          boxEl.classList.add('is-fallback');
          img.remove();
        };
        if (existingImg) existingImg.remove();
        boxEl.insertBefore(img, boxEl.firstChild);
        boxEl.classList.remove('is-fallback');
      }

      function getCanonicalSearchSong(item) {
        const clean = cleanSearchTitleArtist(item && item.title, item && item.artist);
        const title = clean.title || (item && item.title) || '';
        const artist = clean.artist || (item && item.artist) || '';
        const ck = `${homeNorm(title)}::${homeNorm(artist)}`;
        return { title, artist, ck };
      }

      function hydrateVisibleSearchSongCards(items) {
        if (!Array.isArray(items) || !items.length) return;
        const popup = $('home-search-popup');
        if (!popup || popup.classList.contains('view-hidden')) return;

        const missingCovers = [];
        const seenCover = new Set();

        items.forEach(it => {
          if (!it || !it.title) return;
          const can = getCanonicalSearchSong(it);
          const ck = can.ck;
          if (!lookupSearchSongCover(it) && !_homeCoverInFlight.has(ck) && !seenCover.has(ck) && missingCovers.length < 20) {
            seenCover.add(ck);
            _homeCoverInFlight.add(ck);
            missingCovers.push({ id: ck, title: can.title, artist: can.artist, url: it.url || '' });
          }
        });

        if (missingCovers.length) {
          fetch('/api/search-covers', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ items: missingCovers })
          })
            .then(r => (r.ok ? r.json() : null))
            .then(data => {
              if (!data) return;
              const covs = data.covers || {};
              let covChanged = false;
              Object.entries(covs).forEach(([ck, url]) => {
                if (url && /^https?:\/\//i.test(url)) {
                  homeSearchSongCoverMap[ck] = url;
                  covChanged = true;
                  document.querySelectorAll(`[data-rep-cover-key="${CSS.escape(ck)}"]`).forEach(el => applyCoverImgToEl(el, url));
                }
              });
              if (covChanged) _persistHomeSearchMap(HOME_SEARCH_COVERS_KEY, homeSearchSongCoverMap, 220);
            })
            .catch(() => {})
            .finally(() => {
              missingCovers.forEach(m => _homeCoverInFlight.delete(m.id));
            });
        }
      }

      function hydrateHomeStyleCovers(styleNames) {
        const list = (Array.isArray(styleNames) ? styleNames : HOME_STYLE_CARDS.map(s => s.name))
          .filter(Boolean)
          .filter(st => !lookupStyleCover(st) && !_homeStyleCoverInFlight.has(homeNorm(st)))
          .slice(0, 16);
        if (!list.length) return;
        list.forEach(st => _homeStyleCoverInFlight.add(homeNorm(st)));
        fetch(`/api/style-covers?styles=${encodeURIComponent(list.join('||'))}`)
          .then(r => (r.ok ? r.json() : null))
          .then(data => {
            if (!data || !data.covers) return;
            let changed = false;
            Object.entries(data.covers).forEach(([stName, url]) => {
              if (!url || !/^https?:\/\//i.test(url)) return;
              const k = homeNorm(stName);
              homeStyleCoverMap[k] = url;
              changed = true;
              document.querySelectorAll(`[data-rep-style-cover="${CSS.escape(k)}"]`).forEach(el => applyCoverImgToEl(el, url));
            });
            if (changed) _persistHomeSearchMap(HOME_STYLE_COVERS_KEY, homeStyleCoverMap, 120);
          })
          .catch(() => {})
          .finally(() => {
            list.forEach(st => _homeStyleCoverInFlight.delete(homeNorm(st)));
          });
      }

      function hydrateHomeArtistCovers(artists) {
        if (!Array.isArray(artists) || !artists.length) return;
        const missing = artists
          .filter(a => a && a.name && !lookupArtistCover(a) && !_homeArtistCoverInFlight.has(homeNorm(a.name)))
          .slice(0, 20);
        if (!missing.length) return;
        missing.forEach(a => _homeArtistCoverInFlight.add(homeNorm(a.name)));
        fetch('/api/artist-covers', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ artists: missing.map(a => a.name) })
        })
          .then(r => (r.ok ? r.json() : null))
          .then(data => {
            if (!data || !data.covers) return;
            let changed = false;
            Object.entries(data.covers).forEach(([name, url]) => {
              if (!url || !/^https?:\/\//i.test(url)) return;
              const k = homeNorm(name);
              homeArtistCoverMap[k] = url;
              changed = true;
              document.querySelectorAll(`[data-rep-artist-cover="${CSS.escape(k)}"]`).forEach(el => applyCoverImgToEl(el, url));
            });
            if (changed) _persistHomeSearchMap(HOME_ARTIST_COVERS_KEY, homeArtistCoverMap, 200);
          })
          .catch(() => {})
          .finally(() => {
            missing.forEach(a => _homeArtistCoverInFlight.delete(homeNorm(a.name)));
          });
      }

      function homeOnlineRowsHtml(items, withRank, showSource, maxItems, startOffset, listKind) {
        const offset = Number.isFinite(startOffset) ? startOffset : 0;
        const limit = Number.isFinite(maxItems) ? maxItems : 25;
        const actPrefix = listKind === 'scoped-song' ? 'scoped-song' : (listKind === 'artist' ? 'artist-song' : 'online');
        const saveAct = listKind === 'scoped-song' ? 'scoped-song-save' : (listKind === 'artist' ? 'artist-song-save' : 'online-save');
        const cards = items.slice(offset, offset + limit).map((item, relIdx) => {
          const idx = offset + relIdx;
          const can = getCanonicalSearchSong(item);
          const cleanTitle = can.title;
          const cleanArtist = can.artist || 'Artista não informado';
          const stagger = Math.min(relIdx, 12);
          const ck = can.ck;
          const coverUrl = lookupSearchSongCover({ ...item, title: can.title, artist: can.artist });
          const coverHtml = coverUrl
            ? `<div class="rep-song-cover" data-rep-cover-key="${escapeHtml(ck)}" aria-hidden="true"><img src="${escapeHtml(coverUrl)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.parentNode.classList.add('is-fallback');this.remove()" /><span class="rep-song-cover-fallback">${REP_NOTE_FALLBACK_SVG}</span></div>`
            : `<div class="rep-song-cover is-fallback" data-rep-cover-key="${escapeHtml(ck)}" aria-hidden="true"><span class="rep-song-cover-fallback">${REP_NOTE_FALLBACK_SVG}</span></div>`;
          return `
            <div class="rep-popup-item is-song-card" style="--stagger-i:${stagger}" role="option" tabindex="0" data-nav data-act="${actPrefix}" data-idx="${idx}" data-rep-song-key="${escapeHtml(ck)}">
              ${coverHtml}
              <div class="rep-popup-text">
                <div class="rep-popup-main" data-pl-name-marquee="${escapeHtml(cleanTitle)}">${escapeHtml(cleanTitle)}</div>
                <div class="rep-popup-sub">
                  <span class="rep-popup-artist-name">${escapeHtml(cleanArtist)}</span>
                </div>
              </div>
            </div>
          `;
        }).join('');
        return `<div class="rep-song-cards-list">${cards}</div>`;
      }

      function homeRepoRowsHtml(list, showSource) {
        const cards = list.map(s => {
          const pl = state.playlists.find(p => (p.songIds || []).includes(s.id));
          const extra = pl ? pl.name : (showSource ? 'Repertório' : (s.style || ''));
          const coverUrl = lookupSearchSongCover(s);
          const ck = getSearchSongCacheKey(s.title, s.artist);
          const coverHtml = coverUrl
            ? `<div class="rep-song-cover" data-rep-cover-key="${escapeHtml(ck)}" aria-hidden="true"><img src="${escapeHtml(coverUrl)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.parentNode.classList.add('is-fallback');this.remove()" /><span class="rep-song-cover-fallback">${REP_NOTE_FALLBACK_SVG}</span></div>`
            : `<div class="rep-song-cover is-fallback" data-rep-cover-key="${escapeHtml(ck)}" aria-hidden="true"><span class="rep-song-cover-fallback">${REP_NOTE_FALLBACK_SVG}</span></div>`;
          return `
            <button type="button" class="rep-popup-item is-song-card" role="option" data-nav data-act="rep" data-id="${escapeHtml(s.id)}">
              ${coverHtml}
              <div class="rep-popup-text">
                <div class="rep-popup-main">${escapeHtml(s.title)}</div>
                <div class="rep-popup-sub">
                  <span class="rep-popup-artist-name">${escapeHtml(s.artist || 'Artista')}</span>
                  <span class="rep-inline-key-sep" aria-hidden="true">·</span>
                  <span class="rep-inline-key">${escapeHtml(s.key || 'C')}</span>
                  ${extra ? `<span class="rep-inline-key-sep" aria-hidden="true">·</span><span class="rep-inline-source">${escapeHtml(extra)}</span>` : ''}
                </div>
              </div>
              <div class="rep-popup-meta">
                <span class="rep-popup-saved-badge" title="Salva no repertório" aria-label="Salva no repertório">
                  <svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>
                </span>
              </div>
            </button>
          `;
        }).join('');
        return `<div class="rep-song-cards-list">${cards}</div>`;
      }

      function renderHomeStyleCardsHtml(cardsList) {
        return cardsList.map((st, idx) => {
          const stKey = homeNorm(st.name);
          const covUrl = lookupStyleCover(st.name);
          const covHtml = covUrl
            ? `<div class="rep-style-card-cover" data-rep-style-cover="${escapeHtml(stKey)}" aria-hidden="true"><img src="${escapeHtml(covUrl)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.parentNode.classList.add('is-fallback');this.remove()" /><span class="rep-style-card-cover-fallback">${REP_NOTE_FALLBACK_SVG}</span></div>`
            : `<div class="rep-style-card-cover is-fallback" data-rep-style-cover="${escapeHtml(stKey)}" aria-hidden="true"><span class="rep-style-card-cover-fallback">${REP_NOTE_FALLBACK_SVG}</span></div>`;
          return `
            <button type="button" class="rep-style-card" style="--stagger-i:${Math.min(idx, 10)}" data-act="style-card" data-style="${escapeHtml(st.name)}">
              <div class="rep-style-card-left">
                ${covHtml}
                <div class="rep-style-card-info">
                  <div class="rep-style-card-name" data-pl-name-marquee="${escapeHtml(st.name)}">${escapeHtml(st.name)}</div>
                  ${st.sub ? `<div class="rep-style-card-sub">${escapeHtml(st.sub)}</div>` : ''}
                </div>
              </div>
              <svg class="ico-svg ico-svg-sm rep-style-card-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>
            </button>
          `;
        }).join('');
      }

      function cleanArtistDisplayName(rawName) {
        let s = String(rawName || '').replace(/\s+/g, ' ').trim();
        s = s.replace(/^\d+[\.\)\s-]+/, '').trim();
        s = s.replace(/(?:\s*[\-–—•·|:]?\s*[\d.,]+\s*(?:k|m|b|mil|milh(?:ão|ões)|bilh(?:ão|ões))?\s*(?:exibiç(?:ão|ões)|exibic(?:ao|oes)|acessos?|visualizaç(?:ão|ões)|visualizac(?:ao|oes)|views?|cifras?|músicas?|musicas?|fãs?|fas?|seguidores?)\b.*)$/i, '').trim();
        s = s.replace(/\s*[\(\[]?\s*(?:exibiç(?:ão|ões)|exibic(?:ao|oes)|acessos?|views?)\b.*$/i, '').trim();
        return s.replace(/^[\s\-–—•·|:]+|[\s\-–—•·|:]+$/g, '').trim();
      }

      function renderHomeArtistCardsHtml(artistsList, actName) {
        const cardAct = actName || 'artist-card';
        return `
          <div class="rep-style-grid rep-artist-grid">
            ${artistsList.map((art, idx) => {
              const cleanName = cleanArtistDisplayName(art.name) || art.name || '';
              const aKey = homeNorm(cleanName);
              const covUrl = lookupArtistCover({ ...art, name: cleanName });
              const covHtml = covUrl
                ? `<div class="rep-style-card-cover is-artist" data-rep-artist-cover="${escapeHtml(aKey)}" aria-hidden="true"><img src="${escapeHtml(covUrl)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.parentNode.classList.add('is-fallback');this.remove()" /><span class="rep-style-card-cover-fallback">${REP_ARTIST_FALLBACK_SVG}</span></div>`
                : `<div class="rep-style-card-cover is-artist is-fallback" data-rep-artist-cover="${escapeHtml(aKey)}" aria-hidden="true"><span class="rep-style-card-cover-fallback">${REP_ARTIST_FALLBACK_SVG}</span></div>`;
              return `
                <button type="button" class="rep-style-card rep-artist-card" style="--stagger-i:${Math.min(idx, 12)}" data-act="${cardAct}" data-idx="${idx}">
                  <div class="rep-style-card-left">
                    ${covHtml}
                    <div class="rep-style-card-info">
                      <div class="rep-style-card-name" data-pl-name-marquee="${escapeHtml(cleanName)}">${escapeHtml(cleanName)}</div>
                    </div>
                  </div>
                  <svg class="ico-svg ico-svg-sm rep-style-card-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>
                </button>
              `;
            }).join('')}
          </div>
        `;
      }

      function renderRepertoireSearchPopup() {
        const popup = $('home-search-popup');
        const rawQuery = ($('home-search').value || '').trim();
        const q = homeNorm(rawQuery);
        syncHomeSearchViewport();
        const prevScroll = popup.scrollTop;
        let html = '';

        const dirAnimCls = homePopupAnimDir === 'from-right'
          ? 'rep-anim-from-right'
          : (homePopupAnimDir === 'from-left' ? 'rep-anim-from-left' : '');
        homePopupAnimDir = '';

        let songsToHydrate = [];
        let stylesToHydrate = [];
        let artistsToHydrate = [];

        if (homeSearchMode === 'artist' && homeSelectedArtist) {
          const cleanArtTitle = cleanArtistDisplayName(homeSelectedArtist.name) || homeSelectedArtist.name;
          const artCov = lookupArtistCover({ ...homeSelectedArtist, name: cleanArtTitle });
          const artThumbHtml = artCov
            ? `<span class="rep-artist-head-thumb"><img src="${escapeHtml(artCov)}" alt="" decoding="async" referrerpolicy="no-referrer" onerror="this.remove()" /></span>`
            : '';
          const ARTIST_FAMOUS_COUNT = 15;
          const totalArtistSongs = homeArtistSongsItems.length;
          const showAllArtist = !!homeArtistAllExpanded;
          const visibleLimit = showAllArtist ? totalArtistSongs : Math.min(totalArtistSongs, ARTIST_FAMOUS_COUNT);
          const hasMoreInCache = totalArtistSongs > ARTIST_FAMOUS_COUNT;
          const canShowMoreBtn = totalArtistSongs > 0 && (!showAllArtist || hasMoreInCache);
          let moreBtnLabel = 'Ver mais cifras';
          if (homeArtistLoadingAll) moreBtnLabel = 'Carregando todas as cifras...';
          else if (showAllArtist) moreBtnLabel = 'Ver menos';
          else if (homeArtistAllLoaded && totalArtistSongs > ARTIST_FAMOUS_COUNT) moreBtnLabel = `Ver todas (${totalArtistSongs})`;

          const body = totalArtistSongs
            ? `
              <div class="rep-popup-section-head rep-artist-sub-head">
                <div class="rep-popup-section-title">${showAllArtist ? 'Todas as cifras' : 'Mais famosas'}</div>
              </div>
              ${homeOnlineRowsHtml(homeArtistSongsItems, false, false, visibleLimit, 0, 'artist')}
              ${canShowMoreBtn ? `
                <div class="rep-popup-more-wrap rep-artist-more-wrap">
                  <button type="button" class="rep-popup-toggle-btn ${showAllArtist ? 'is-expanded' : ''}" data-act="toggle-artist-more" ${homeArtistLoadingAll ? 'disabled' : ''}>
                    <span>${escapeHtml(moreBtnLabel)}</span>
                    <svg class="ico-svg ico-svg-sm rep-toggle-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
                  </button>
                </div>
              ` : ''}
            `
            : `<div class="rep-popup-empty">${escapeHtml(homeArtistSongsMessage || 'Nenhuma cifra encontrada para este cantor.')}</div>`;
          songsToHydrate = homeArtistSongsItems.slice(0, Math.min(visibleLimit, 24));
          html = `
            <section class="rep-style-view-wrap" aria-label="${escapeHtml(cleanArtTitle)}">
              <div class="rep-style-view-head">
                <div class="rep-style-view-left">
                  <button type="button" class="rep-style-back-btn" data-act="artist-back" aria-label="Voltar">
                    <svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>
                    Voltar
                  </button>
                  ${artThumbHtml}
                  <span class="rep-style-view-title">${escapeHtml(cleanArtTitle)}</span>
                </div>
                ${totalArtistSongs ? `<span class="rep-style-view-count">${totalArtistSongs}${!homeArtistAllLoaded ? '+' : ''} cifras</span>` : ''}
              </div>
              <div class="rep-style-list-stage ${dirAnimCls}">${body}</div>
            </section>
          `;
        } else if (homeSearchMode === 'style' && homeSelectedStyle) {
          const isArtistsMode = homeStyleMode === 'artists';
          const isAllMode = homeStyleMode === 'all';
          const isIntlRegion = homeStyleRegion === 'intl';
          const modeBarCls = isArtistsMode ? 'is-artists' : (isAllMode ? 'is-all' : '');
          let body = '';
          let countLabel = '';
          if (isArtistsMode) {
            const ARTISTS_INITIAL_COUNT = 40;
            const totalArt = homeStyleArtistsItems.length;
            const showAllArt = !!homeStyleArtistsAllExpanded;
            const visibleArtLimit = showAllArt ? totalArt : Math.min(totalArt, ARTISTS_INITIAL_COUNT);
            const hasMoreArt = totalArt > ARTISTS_INITIAL_COUNT;
            const canShowMoreArtBtn = totalArt > 0 && (!showAllArt || hasMoreArt);
            let moreArtLabel = 'Ver mais cantores';
            if (homeStyleArtistsLoadingAll) moreArtLabel = 'Carregando todos os cantores...';
            else if (showAllArt) moreArtLabel = 'Ver menos';
            else if (homeStyleArtistsAllLoaded && totalArt > ARTISTS_INITIAL_COUNT) moreArtLabel = `Ver todos (${totalArt})`;

            body = totalArt
              ? `
                ${renderHomeArtistCardsHtml(homeStyleArtistsItems.slice(0, visibleArtLimit))}
                ${canShowMoreArtBtn ? `
                  <div class="rep-popup-more-wrap rep-artist-more-wrap">
                    <button type="button" class="rep-popup-toggle-btn ${showAllArt ? 'is-expanded' : ''}" data-act="toggle-style-artists-more" ${homeStyleArtistsLoadingAll ? 'disabled' : ''}>
                      <span>${escapeHtml(moreArtLabel)}</span>
                      <svg class="ico-svg ico-svg-sm rep-toggle-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
                    </button>
                  </div>
                ` : ''}
              `
              : `<div class="rep-popup-empty">${escapeHtml(homeStyleArtistsMessage || 'Nenhum cantor encontrado neste estilo.')}</div>`;
            if (totalArt) countLabel = `${totalArt}${!homeStyleArtistsAllLoaded ? '+' : ''} cantores`;
            artistsToHydrate = homeStyleArtistsItems.slice(0, Math.min(visibleArtLimit, 24));
          } else {
            body = homeSearchOnlineItems.length
              ? homeOnlineRowsHtml(homeSearchOnlineItems, true, false, isAllMode ? 120 : 50, 0, 'online')
              : `<div class="rep-popup-empty">${escapeHtml(homeSearchOnlineMessage || 'Nenhuma cifra encontrada neste estilo.')}</div>`;
            if (homeSearchOnlineItems.length) countLabel = `${homeSearchOnlineItems.length} cifras`;
            songsToHydrate = homeSearchOnlineItems.slice(0, 24);
          }
          html = `
            <section class="rep-style-view-wrap" aria-label="${escapeHtml(homeSelectedStyle)}">
              <div class="rep-style-view-head">
                <div class="rep-style-view-left">
                  <button type="button" class="rep-style-back-btn" data-act="style-back" aria-label="Voltar">
                    <svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>
                    Voltar
                  </button>
                  <span class="rep-style-view-title">${escapeHtml(homeSelectedStyle)}</span>
                </div>
                ${countLabel ? `<span class="rep-style-view-count">${countLabel}</span>` : ''}
              </div>
              <div class="rep-style-mode-bar is-three-tabs ${modeBarCls}" id="rep-style-mode-bar" role="tablist" aria-label="Filtro do estilo">
                <span class="rep-style-mode-pill" aria-hidden="true"></span>
                <button type="button" class="rep-style-mode-btn ${!isArtistsMode && !isAllMode ? 'active' : ''}" data-act="style-mode" data-mode="top" role="tab" aria-selected="${!isArtistsMode && !isAllMode ? 'true' : 'false'}">Mais acessadas</button>
                <button type="button" class="rep-style-mode-btn ${isArtistsMode ? 'active' : ''}" data-act="style-mode" data-mode="artists" role="tab" aria-selected="${isArtistsMode ? 'true' : 'false'}">Por cantor</button>
                <button type="button" class="rep-style-mode-btn ${isAllMode ? 'active' : ''}" data-act="style-mode" data-mode="all" role="tab" aria-selected="${isAllMode ? 'true' : 'false'}">Todas</button>
              </div>
              <div class="rep-style-list-stage ${dirAnimCls}">${body}</div>
            </section>
          `;
        } else if (!q || homeSearchMode === 'top') {
          const totalTop = homeSearchOnlineItems.length;
          const TOP_INITIAL_COUNT = 3;
          const canToggleTop = totalTop > TOP_INITIAL_COUNT;
          const isExpandedTop = canToggleTop && homeTopExpanded;
          const primaryTopHtml = totalTop
            ? homeOnlineRowsHtml(homeSearchOnlineItems, true, false, TOP_INITIAL_COUNT, 0, 'online')
            : `<div class="rep-popup-empty">${escapeHtml(homeSearchOnlineMessage || 'Nenhuma música encontrada.')}</div>`;
          const extraTopHtml = canToggleTop
            ? homeOnlineRowsHtml(homeSearchOnlineItems, true, false, 47, TOP_INITIAL_COUNT, 'online')
            : '';
          songsToHydrate = homeSearchOnlineItems.slice(0, isExpandedTop ? 16 : 3);
          stylesToHydrate = HOME_STYLE_CARDS.map(s => s.name);
          if (homeStylesExpanded) {
            stylesToHydrate = [...stylesToHydrate, ...getExtraHomeStylesList().slice(0, 12).map(s => s.name)];
          }

          html = `
            <div class="rep-top-view-stage ${dirAnimCls}">
              <section aria-label="Mais acessadas hoje">
                <div class="rep-popup-section-head">
                  <div class="rep-popup-section-title">Mais acessadas hoje</div>
                  ${canToggleTop ? `
                    <button type="button" class="rep-popup-toggle-btn rep-popup-toggle-btn-top is-expanded ${isExpandedTop ? 'is-visible' : ''}" id="rep-top-toggle-top" data-act="toggle-top-more" aria-expanded="${isExpandedTop ? 'true' : 'false'}">
                      <span>Ver menos</span>
                      <svg class="ico-svg ico-svg-sm rep-toggle-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
                    </button>
                  ` : ''}
                </div>
                ${primaryTopHtml}
                ${canToggleTop ? `
                  <div class="rep-top-extra-collapse ${isExpandedTop ? 'is-open' : ''}" id="rep-top-extra-collapse" aria-hidden="${isExpandedTop ? 'false' : 'true'}">
                    <div class="rep-top-extra-inner">${extraTopHtml}</div>
                  </div>
                  <div class="rep-popup-more-wrap">
                    <button type="button" class="rep-popup-toggle-btn ${isExpandedTop ? 'is-expanded' : ''}" id="rep-top-toggle-bottom" data-act="toggle-top-more" aria-expanded="${isExpandedTop ? 'true' : 'false'}">
                      <span>${isExpandedTop ? 'Ver menos' : 'Ver mais'}</span>
                      <svg class="ico-svg ico-svg-sm rep-toggle-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
                    </button>
                  </div>
                ` : ''}
              </section>
              <div class="rep-styles-collapse" id="rep-styles-collapse" aria-hidden="false">
                <div class="rep-styles-inner">
                  <section class="rep-popup-styles-section" aria-label="Estilos musicais">
                    <div class="rep-popup-section-head">
                      <div class="rep-popup-section-title">Estilos musicais</div>
                      <button type="button" class="rep-popup-toggle-btn rep-popup-toggle-btn-top is-expanded ${homeStylesExpanded ? 'is-visible' : ''}" id="rep-styles-toggle-top" data-act="toggle-styles-more" aria-expanded="${homeStylesExpanded ? 'true' : 'false'}">
                        <span>Ver menos</span>
                        <svg class="ico-svg ico-svg-sm rep-toggle-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
                      </button>
                    </div>
                    <div class="rep-style-grid">
                      ${renderHomeStyleCardsHtml(HOME_STYLE_CARDS)}
                    </div>
                    <div class="rep-styles-extra-collapse ${homeStylesExpanded ? 'is-open' : ''}" id="rep-styles-extra-collapse" aria-hidden="${homeStylesExpanded ? 'false' : 'true'}">
                      <div class="rep-styles-extra-inner">
                        <div class="rep-style-all-grid">
                          ${getExtraHomeStylesList().map(st => `
                            <button type="button" class="rep-style-chip-card" data-act="style-card" data-style="${escapeHtml(st.name)}">
                              <span class="rep-style-chip-name" data-pl-name-marquee="${escapeHtml(st.name)}">${escapeHtml(st.name)}</span>
                              <svg class="ico-svg ico-svg-sm rep-style-card-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>
                            </button>
                          `).join('')}
                        </div>
                      </div>
                    </div>
                    <div class="rep-popup-more-wrap">
                      <button type="button" class="rep-popup-toggle-btn ${homeStylesExpanded ? 'is-expanded' : ''}" id="rep-styles-toggle-bottom" data-act="toggle-styles-more" aria-expanded="${homeStylesExpanded ? 'true' : 'false'}">
                        <span>${homeStylesExpanded ? 'Ver menos' : 'Ver mais estilos'}</span>
                        <svg class="ico-svg ico-svg-sm rep-toggle-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
                      </button>
                    </div>
                  </section>
                </div>
              </div>
            </div>`;
        } else {
          const matches = homeSearchTarget === 'online'
            ? []
            : state.songs.filter(s =>
                homeNorm(s.title).includes(q) || homeNorm(s.artist).includes(q) || homeNorm(s.style).includes(q)
              );

          if (homeSearchMode === 'typing') {
            homeCurrentSuggestions = buildHomeSuggestions(rawQuery);
            const sugRows = homeCurrentSuggestions.map((it, idx) => `
              <button type="button" class="rep-popup-item" role="option" data-nav data-act="sug" data-idx="${idx}">
                <span class="rep-popup-ico">${HOME_ICONS[it.type] || HOME_ICONS.song}</span>
                <div class="rep-popup-text">
                  <div class="rep-popup-main">${highlightMatchHtml(it.label, rawQuery)}</div>
                  ${it.sub ? `<div class="rep-popup-sub">${escapeHtml(it.sub)}</div>` : ''}
                </div>
                <span class="rep-popup-tag">${HOME_TAGS[it.type] || ''}</span>
              </button>
            `).join('');
            html = `
              <button type="button" class="rep-popup-item" role="option" data-nav data-act="search">
                <span class="rep-popup-ico">${HOME_ICONS.search}</span>
                <div class="rep-popup-text"><div class="rep-popup-main">Buscar “${escapeHtml(rawQuery)}”</div></div>
              </button>
              ${sugRows}
              ${matches.length ? `<section aria-label="No repertório"><div class="rep-popup-section-title">No repertório</div>${homeRepoRowsHtml(matches.slice(0, 5))}</section>` : ''}
            `;
          } else {
            const online = homeSearchOnlineItems.length
              ? homeOnlineRowsHtml(homeSearchOnlineItems, false, true, 50, 0, 'online')
              : `<div class="rep-popup-empty">${escapeHtml(homeSearchOnlineMessage || 'Nenhum resultado encontrado.')}</div>`;
            songsToHydrate = homeSearchOnlineItems.slice(0, 24);
            html = `
              ${matches.length ? `<section aria-label="No repertório"><div class="rep-popup-section-title">No repertório</div>${homeRepoRowsHtml(matches.slice(0, 20), true)}</section>` : ''}
              <section aria-label="Resultados"><div class="rep-popup-section-title">Resultados</div>${online}</section>
            `;
          }
        }

        homeNavIdx = -1;
        popup.innerHTML = html;
        popup.classList.remove('view-hidden');
        popup.scrollTop = prevScroll;
        syncHomeSearchPlaceholder();

        if (typeof syncPlaylistNameMarquees === 'function') {
          requestAnimationFrame(() => {
            const styleGrid = popup.querySelector('.rep-style-grid');
            if (styleGrid && styleGrid.children.length <= 45) {
              syncPlaylistNameMarquees(styleGrid);
            }
            const firstSongs = popup.querySelectorAll('.rep-popup-item.is-song-card [data-pl-name-marquee]');
            if (firstSongs.length && firstSongs.length <= 25) {
              const songsList = popup.querySelector('.rep-song-cards-list');
              if (songsList) syncPlaylistNameMarquees(songsList);
            }
          });
        }
        if (songsToHydrate.length) hydrateVisibleSearchSongCards(songsToHydrate);
        if (stylesToHydrate.length) hydrateHomeStyleCovers(stylesToHydrate);
        if (artistsToHydrate.length) hydrateHomeArtistCovers(artistsToHydrate);
        observeSearchCardsForHydration(popup);
      }

      function observeSearchCardsForHydration(popup) {
        if (_homeSearchCardObserver) {
          try { _homeSearchCardObserver.disconnect(); } catch (e) {}
          _homeSearchCardObserver = null;
        }
        clearTimeout(_homeSearchLazyTimer);
        _homeSearchLazyQueue = [];
        if (!popup || typeof IntersectionObserver === 'undefined') return;
        const songCards = popup.querySelectorAll('.rep-popup-item.is-song-card[data-idx]');
        const artistCards = popup.querySelectorAll('.rep-artist-card[data-idx]');
        if (!songCards.length && !artistCards.length) return;
        let lazyArtistQueue = [];

        const flushLazyQueue = () => {
          if (_homeSearchLazyQueue.length) {
            const batch = _homeSearchLazyQueue.splice(0, 16);
            hydrateVisibleSearchSongCards(batch);
          }
          if (lazyArtistQueue.length) {
            const artBatch = lazyArtistQueue.splice(0, 16);
            hydrateHomeArtistCovers(artBatch);
          }
          if (_homeSearchLazyQueue.length || lazyArtistQueue.length) {
            _homeSearchLazyTimer = setTimeout(flushLazyQueue, 220);
          }
        };

        _homeSearchCardObserver = new IntersectionObserver((entries) => {
          let added = false;
          entries.forEach(entry => {
            if (!entry.isIntersecting) return;
            const el = entry.target;
            if (_homeSearchCardObserver) _homeSearchCardObserver.unobserve(el);
            const act = el.dataset.act || '';
            const idx = parseInt(el.dataset.idx || '-1', 10);
            if (idx < 0) return;
            if (act === 'artist-card' || act === 'scoped-artist-card') {
              const artSrc = act === 'scoped-artist-card' ? homeScopedArtistsItems : homeStyleArtistsItems;
              const art = artSrc && artSrc[idx];
              if (art && art.name && !lookupArtistCover(art)) {
                lazyArtistQueue.push(art);
                added = true;
              }
              return;
            }
            const srcList = act === 'scoped-song'
              ? homeScopedSongsItems
              : (act === 'artist-song' ? homeArtistSongsItems : homeSearchOnlineItems);
            const item = srcList && srcList[idx];
            if (!item) return;
            if (!lookupSearchSongCover(item)) {
              _homeSearchLazyQueue.push(item);
              added = true;
            }
          });
          if (added) {
            clearTimeout(_homeSearchLazyTimer);
            _homeSearchLazyTimer = setTimeout(flushLazyQueue, 90);
          }
        }, { root: popup, rootMargin: '240px 0px' });

        songCards.forEach(card => _homeSearchCardObserver.observe(card));
        artistCards.forEach(card => _homeSearchCardObserver.observe(card));
      }

      // ---------- Dados ----------
      async function performHomeOnlineSearch(query, requestId) {
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
          const qn = homeNorm(query);
          const fallbackMatches = HOME_TOP_FALLBACK.filter(item =>
            homeNorm(item.title).includes(qn) ||
            homeNorm(item.artist).includes(qn) ||
            homeNorm(item.style).includes(qn)
          );
          homeSearchOnlineItems = normalizeOnlineSearchResults(fallbackMatches);
          homeSearchOnlineMessage = homeSearchOnlineItems.length ? '' : 'Sem conexão com a internet. Exibindo apenas cifras do seu repertório.';
          renderRepertoireSearchPopup();
          return;
        }
        const ctrl = new AbortController();
        homeSearchAbort = ctrl;
        let timedOut = false;
        const timeoutId = setTimeout(() => {
          timedOut = true;
          try { ctrl.abort(); } catch (e) {}
        }, 15000);
        try {
          const resp = await fetch(`/api/search?q=${encodeURIComponent(query)}&source=Todos`, {
            signal: ctrl.signal
          });
          if (!resp.ok) throw new Error('Servidor de busca indisponível');
          const data = await resp.json();
          if (requestId !== homeSearchRequestId) return;
          homeSearchOnlineItems = normalizeOnlineSearchResults(Array.isArray(data.results) ? data.results : []);
          homeSearchOnlineMessage = homeSearchOnlineItems.length ? '' : 'Nenhum resultado encontrado.';
        } catch (err) {
          if (err && err.name === 'AbortError' && !timedOut) return;
          if (requestId !== homeSearchRequestId) return;
          const qn = homeNorm(query);
          const fallbackMatches = HOME_TOP_FALLBACK.filter(item =>
            homeNorm(item.title).includes(qn) ||
            homeNorm(item.artist).includes(qn) ||
            homeNorm(item.style).includes(qn)
          );
          homeSearchOnlineItems = normalizeOnlineSearchResults(fallbackMatches);
          homeSearchOnlineMessage = homeSearchOnlineItems.length
            ? ''
            : (timedOut ? 'A busca demorou demais. Tente novamente.' : 'Nenhum resultado encontrado.');
        } finally {
          clearTimeout(timeoutId);
          if (requestId === homeSearchRequestId) {
            if (homeSearchAbort === ctrl) homeSearchAbort = null;
            renderRepertoireSearchPopup();
          }
        }
      }

      function runHomeSearch(query, opts) {
        const q = (query || '').trim();
        if (!q) return;
        cancelHomeSuggest();
        if (/^https?:\/\//i.test(q)) {
          showToast('Copie a cifra completa e tente de novo', 'error');
          return;
        }
        enterRepertoireSearchMode();
        if (!(opts && opts.skipHistoryPush) && homeSearchMode !== 'results') {
          pushHomeSearchHistory({ mode: 'top' });
          if (typeof pushNav === 'function') pushNav('home-search-results');
        }
        $('home-search').value = q;
        state.searchQuery = q;
        homeSearchMode = 'results';
        const requestId = beginHomeSearchRequest();
        homeSearchOnlineItems = [];
        homeSearchOnlineMessage = 'Buscando...';
        renderRepertoireSearchPopup();
        $('home-search-popup').scrollTop = 0;
        performHomeOnlineSearch(q, requestId);
      }

      async function loadHomeStyleArtists(styleName, opts) {
        const st = (styleName || '').trim();
        if (!st) return;
        const wasStyle = homeSearchMode === 'style';
        const prevModeForStyle = homeSearchMode;
        cancelHomeSuggest();
        enterRepertoireSearchMode();
        if (!(opts && opts.skipHistoryPush) && !wasStyle) {
          if (prevModeForStyle === 'results') {
            pushHomeSearchHistory({ mode: 'results', query: ($('home-search').value || '').trim() });
          } else {
            pushHomeSearchHistory({ mode: 'top' });
          }
          if (typeof pushNav === 'function') pushNav('home-search-style');
        }
        closeHomeScopedSearchOverlay(true, true);
        $('home-search').value = '';
        state.searchQuery = '';
        const cleanRegion = 'br';
        homeSelectedStyle = st;
        homeSelectedArtist = null;
        homeStyleMode = 'artists';
        homeStyleRegion = cleanRegion;
        homeSearchMode = 'style';
        homeStyleArtistsAllExpanded = false;
        homeStyleArtistsLoadingAll = false;
        const baseKey = homeNorm(st);
        const allKey = `${baseKey}::${cleanRegion}::all`;
        const topKey = `${baseKey}::${cleanRegion}::top`;
        const requestId = beginHomeSearchRequest();

        if (Array.isArray(homeStyleArtistsCache[allKey]) && homeStyleArtistsCache[allKey].length > 0) {
          homeStyleArtistsAllLoaded = true;
          homeStyleArtistsItems = homeStyleArtistsCache[allKey];
          homeStyleArtistsMessage = '';
          renderRepertoireSearchPopup();
          $('home-search-popup').scrollTop = 0;
          return;
        }
        homeStyleArtistsAllLoaded = false;
        if (Array.isArray(homeStyleArtistsCache[topKey]) && homeStyleArtistsCache[topKey].length > 0) {
          homeStyleArtistsItems = homeStyleArtistsCache[topKey];
          homeStyleArtistsMessage = '';
          renderRepertoireSearchPopup();
          $('home-search-popup').scrollTop = 0;
          return;
        }

        homeStyleArtistsItems = [];
        homeStyleArtistsMessage = `Carregando cantores ${cleanRegion === 'intl' ? 'internacionais' : 'nacionais'} de ${st}...`;
        renderRepertoireSearchPopup();
        $('home-search-popup').scrollTop = 0;
        const ctrl = new AbortController();
        homeSearchAbort = ctrl;
        let timedOut = false;
        const timeoutId = setTimeout(() => { timedOut = true; try { ctrl.abort(); } catch (e) {} }, 15000);
        try {
          const resp = await fetch(`/api/style-artists?name=${encodeURIComponent(st)}&mode=top&region=${encodeURIComponent(cleanRegion)}`, { signal: ctrl.signal });
          if (!resp.ok) throw new Error('Falha ao carregar cantores');
          const data = await resp.json();
          if (requestId !== homeSearchRequestId) return;
          const results = Array.isArray(data.results) ? data.results.filter(a => a && a.name) : [];
          if (results.length) {
            results.forEach(a => {
              const cn = cleanArtistDisplayName(a.name) || a.name;
              if (a.cover && /^https?:\/\//i.test(a.cover)) homeArtistCoverMap[homeNorm(cn)] = a.cover;
            });
            _persistHomeSearchMap(HOME_ARTIST_COVERS_KEY, homeArtistCoverMap, 220);
            homeStyleArtistsCache[topKey] = results;
            homeStyleArtistsItems = results;
            homeStyleArtistsMessage = '';
          } else {
            const fbSongs = cleanRegion === 'br' ? (HOME_STYLE_TOP_FALLBACK[st] || []) : [];
            const seenA = new Set();
            const fbArtists = [];
            fbSongs.forEach(s => {
              const an = (s.artist || '').trim();
              const ak = homeNorm(an);
              if (an && ak && !seenA.has(ak)) {
                seenA.add(ak);
                fbArtists.push({ name: an, slug: ak.replace(/[^a-z0-9]+/g, '-'), cover: '' });
              }
            });
            homeStyleArtistsItems = fbArtists;
            homeStyleArtistsMessage = fbArtists.length ? '' : 'Nenhum cantor encontrado neste estilo.';
          }
        } catch (err) {
          if (err && err.name === 'AbortError' && !timedOut) return;
          if (requestId !== homeSearchRequestId) return;
          const fbSongs = cleanRegion === 'br' ? (HOME_STYLE_TOP_FALLBACK[st] || []) : [];
          const seenA = new Set();
          const fbArtists = [];
          fbSongs.forEach(s => {
            const an = (s.artist || '').trim();
            const ak = homeNorm(an);
            if (an && ak && !seenA.has(ak)) {
              seenA.add(ak);
              fbArtists.push({ name: an, slug: ak.replace(/[^a-z0-9]+/g, '-'), cover: '' });
            }
          });
          homeStyleArtistsItems = fbArtists;
          homeStyleArtistsMessage = fbArtists.length ? '' : 'Nenhum cantor encontrado neste estilo.';
        } finally {
          clearTimeout(timeoutId);
          if (requestId === homeSearchRequestId) {
            if (homeSearchAbort === ctrl) homeSearchAbort = null;
            renderRepertoireSearchPopup();
          }
        }
      }

      async function loadAllHomeStyleArtists() {
        if (!homeSelectedStyle || homeStyleArtistsLoadingAll) return;
        const st = homeSelectedStyle;
        const cleanRegion = homeStyleRegion === 'intl' ? 'intl' : 'br';
        const baseKey = homeNorm(st);
        const allKey = `${baseKey}::${cleanRegion}::all`;

        if (homeStyleArtistsAllLoaded || (Array.isArray(homeStyleArtistsCache[allKey]) && homeStyleArtistsCache[allKey].length > 0)) {
          if (Array.isArray(homeStyleArtistsCache[allKey]) && homeStyleArtistsCache[allKey].length > 0) {
            homeStyleArtistsItems = homeStyleArtistsCache[allKey];
          }
          homeStyleArtistsAllLoaded = true;
          homeStyleArtistsAllExpanded = !homeStyleArtistsAllExpanded;
          renderRepertoireSearchPopup();
          if (!homeStyleArtistsAllExpanded) {
            const pop = $('home-search-popup');
            if (pop && pop.scrollTop > 40) pop.scrollTo({ top: 0, behavior: 'smooth' });
          }
          return;
        }

        homeStyleArtistsLoadingAll = true;
        renderRepertoireSearchPopup();
        const requestId = beginHomeSearchRequest();
        const ctrl = new AbortController();
        homeSearchAbort = ctrl;
        let timedOut = false;
        const timeoutId = setTimeout(() => { timedOut = true; try { ctrl.abort(); } catch (e) {} }, 26000);
        try {
          const resp = await fetch(`/api/style-artists?name=${encodeURIComponent(st)}&mode=all&region=${encodeURIComponent(cleanRegion)}`, { signal: ctrl.signal });
          if (!resp.ok) throw new Error('Falha ao carregar todos os cantores');
          const data = await resp.json();
          if (requestId !== homeSearchRequestId) return;
          const allResults = Array.isArray(data.results) ? data.results.filter(a => a && a.name) : [];
          if (allResults.length) {
            const merged = [];
            const seenSlug = new Set();
            const addUniqueArt = (a) => {
              const cn = cleanArtistDisplayName(a.name) || a.name;
              const k = (a.slug || homeNorm(cn)).toLowerCase();
              if (!k || seenSlug.has(k)) return;
              seenSlug.add(k);
              if (a.cover && /^https?:\/\//i.test(a.cover)) homeArtistCoverMap[homeNorm(cn)] = a.cover;
              merged.push({ ...a, name: cn });
            };
            homeStyleArtistsItems.forEach(addUniqueArt);
            allResults.forEach(addUniqueArt);
            _persistHomeSearchMap(HOME_ARTIST_COVERS_KEY, homeArtistCoverMap, 260);
            homeStyleArtistsCache[allKey] = merged;
            homeStyleArtistsItems = merged;
          }
          homeStyleArtistsAllLoaded = true;
          homeStyleArtistsAllExpanded = true;
        } catch (err) {
          if (err && err.name === 'AbortError' && !timedOut) return;
          if (requestId !== homeSearchRequestId) return;
          homeStyleArtistsAllExpanded = true;
        } finally {
          clearTimeout(timeoutId);
          homeStyleArtistsLoadingAll = false;
          if (requestId === homeSearchRequestId) {
            if (homeSearchAbort === ctrl) homeSearchAbort = null;
            renderRepertoireSearchPopup();
          }
        }
      }

      async function loadHomeArtistSongs(artistObj, opts) {
        if (!artistObj || !artistObj.name) return;
        const cleanName = cleanArtistDisplayName(artistObj.name) || artistObj.name;
        const prevModeForArtist = homeSearchMode;
        const prevStyleForArtist = homeSelectedStyle;
        const prevStyleModeForArtist = homeStyleMode;
        cancelHomeSuggest();
        enterRepertoireSearchMode();
        if (!(opts && opts.skipHistoryPush)) {
          if (prevModeForArtist === 'style' && prevStyleForArtist) {
            pushHomeSearchHistory({ mode: 'style', style: prevStyleForArtist, styleMode: prevStyleModeForArtist || 'artists', styleRegion: homeStyleRegion || 'br' });
          } else if (prevModeForArtist === 'results') {
            pushHomeSearchHistory({ mode: 'results', query: ($('home-search').value || '').trim() });
          } else {
            pushHomeSearchHistory({ mode: 'top' });
          }
          if (typeof pushNav === 'function') pushNav('home-search-artist');
        }
        closeHomeScopedSearchOverlay(true, true);
        $('home-search').value = '';
        state.searchQuery = '';
        homeSelectedArtist = {
          name: cleanName,
          slug: artistObj.slug || '',
          deezer_id: artistObj.deezer_id || 0,
          cover: lookupArtistCover({ ...artistObj, name: cleanName }) || artistObj.cover || '',
          style: homeSelectedStyle || ''
        };
        homeSearchMode = 'artist';
        homeArtistAllExpanded = false;
        homeArtistLoadingAll = false;
        const baseKey = homeNorm(artistObj.slug || cleanName);
        const allKey = `${baseKey}::all`;
        const topKey = `${baseKey}::top`;
        const requestId = beginHomeSearchRequest();

        if (Array.isArray(homeArtistSongsCache[allKey]) && homeArtistSongsCache[allKey].length > 0) {
          homeArtistAllLoaded = true;
          homeArtistSongsItems = homeArtistSongsCache[allKey];
          homeArtistSongsMessage = '';
          renderRepertoireSearchPopup();
          $('home-search-popup').scrollTop = 0;
          return;
        }
        homeArtistAllLoaded = false;
        if (Array.isArray(homeArtistSongsCache[topKey]) && homeArtistSongsCache[topKey].length > 0) {
          homeArtistSongsItems = homeArtistSongsCache[topKey];
          homeArtistSongsMessage = '';
          renderRepertoireSearchPopup();
          $('home-search-popup').scrollTop = 0;
          return;
        }

        homeArtistSongsItems = [];
        homeArtistSongsMessage = `Carregando mais famosas de ${cleanName}...`;
        renderRepertoireSearchPopup();
        $('home-search-popup').scrollTop = 0;
        const ctrl = new AbortController();
        homeSearchAbort = ctrl;
        let timedOut = false;
        const timeoutId = setTimeout(() => { timedOut = true; try { ctrl.abort(); } catch (e) {} }, 18000);
        try {
          const params = new URLSearchParams({ name: cleanName, mode: 'top' });
          if (artistObj.slug) params.set('slug', artistObj.slug);
          if (artistObj.deezer_id) params.set('deezer_id', String(artistObj.deezer_id));
          const fetchOnce = async () => {
            const resp = await fetch(`/api/artist-songs?${params.toString()}`, { signal: ctrl.signal });
            if (!resp.ok) throw new Error('Falha ao carregar músicas do cantor');
            const data = await resp.json();
            return filterValidOnlineSongs(Array.isArray(data.results) ? data.results : []);
          };

          let results = [];
          let lastErr = null;
          for (let attempt = 0; attempt < 2; attempt++) {
            try {
              results = await fetchOnce();
              lastErr = null;
            } catch (e) {
              if (e && e.name === 'AbortError') throw e;
              lastErr = e;
              results = [];
            }
            if (requestId !== homeSearchRequestId) return;
            if (results.length > 0) break;
            if (attempt === 0) {
              await new Promise((resolve) => setTimeout(resolve, 900));
              if (requestId !== homeSearchRequestId || ctrl.signal.aborted) return;
            }
          }

          if (requestId !== homeSearchRequestId) return;
          if (results.length) {
            homeArtistSongsCache[topKey] = results;
            homeArtistSongsItems = results;
            homeArtistSongsMessage = '';
          } else if (lastErr) {
            throw lastErr;
          } else {
            homeArtistSongsItems = [];
            homeArtistSongsMessage = `Nenhuma cifra encontrada para ${cleanName}.`;
          }
        } catch (err) {
          if (err && err.name === 'AbortError' && !timedOut) return;
          if (requestId !== homeSearchRequestId) return;
          homeArtistSongsItems = [];
          homeArtistSongsMessage = 'Não foi possível carregar as cifras deste cantor.';
        } finally {
          clearTimeout(timeoutId);
          if (requestId === homeSearchRequestId) {
            if (homeSearchAbort === ctrl) homeSearchAbort = null;
            renderRepertoireSearchPopup();
          }
        }
      }

      async function loadAllHomeArtistSongs() {
        if (!homeSelectedArtist || homeArtistLoadingAll) return;
        const art = homeSelectedArtist;
        const baseKey = homeNorm(art.slug || art.name);
        const allKey = `${baseKey}::all`;

        if (homeArtistAllLoaded || (Array.isArray(homeArtistSongsCache[allKey]) && homeArtistSongsCache[allKey].length > 0)) {
          if (Array.isArray(homeArtistSongsCache[allKey]) && homeArtistSongsCache[allKey].length > 0) {
            homeArtistSongsItems = homeArtistSongsCache[allKey];
          }
          homeArtistAllLoaded = true;
          homeArtistAllExpanded = !homeArtistAllExpanded;
          renderRepertoireSearchPopup();
          if (!homeArtistAllExpanded) {
            const pop = $('home-search-popup');
            if (pop && pop.scrollTop > 40) pop.scrollTo({ top: 0, behavior: 'smooth' });
          }
          return;
        }

        homeArtistLoadingAll = true;
        renderRepertoireSearchPopup();
        const requestId = beginHomeSearchRequest();
        const ctrl = new AbortController();
        homeSearchAbort = ctrl;
        let timedOut = false;
        const timeoutId = setTimeout(() => { timedOut = true; try { ctrl.abort(); } catch (e) {} }, 20000);
        try {
          const params = new URLSearchParams({ name: art.name, mode: 'all' });
          if (art.slug) params.set('slug', art.slug);
          if (art.deezer_id) params.set('deezer_id', String(art.deezer_id));
          const resp = await fetch(`/api/artist-songs?${params.toString()}`, { signal: ctrl.signal });
          if (!resp.ok) throw new Error('Falha ao carregar todas as cifras');
          const data = await resp.json();
          if (requestId !== homeSearchRequestId) return;
          const allResults = filterValidOnlineSongs(Array.isArray(data.results) ? data.results : []);
          if (allResults.length) {
            const merged = [];
            const seenU = new Set();
            const addUniqueSong = (item) => {
              const u = String(item.url || '').replace(/\/+$/, '').toLowerCase();
              const k = u || getCanonicalSearchSong(item).ck;
              if (!k || seenU.has(k)) return;
              seenU.add(k);
              merged.push(item);
            };
            homeArtistSongsItems.forEach(addUniqueSong);
            allResults.forEach(addUniqueSong);
            homeArtistSongsCache[allKey] = merged;
            homeArtistSongsItems = merged;
          }
          homeArtistAllLoaded = true;
          homeArtistAllExpanded = true;
        } catch (err) {
          if (err && err.name === 'AbortError' && !timedOut) return;
          if (requestId !== homeSearchRequestId) return;
          homeArtistAllExpanded = true;
        } finally {
          clearTimeout(timeoutId);
          homeArtistLoadingAll = false;
          if (requestId === homeSearchRequestId) {
            if (homeSearchAbort === ctrl) homeSearchAbort = null;
            renderRepertoireSearchPopup();
          }
        }
      }

      async function loadHomeStyleSongs(styleName, mode, opts) {
        const st = (styleName || '').trim();
        if (!st) return;
        if (mode === 'artists') {
          return loadHomeStyleArtists(st, opts);
        }
        const wasStyle = homeSearchMode === 'style';
        const prevModeForStyle = homeSearchMode;
        const cleanMode = mode === 'all' ? 'all' : 'top';
        cancelHomeSuggest();
        enterRepertoireSearchMode();
        if (!(opts && opts.skipHistoryPush) && !wasStyle) {
          if (prevModeForStyle === 'results') {
            pushHomeSearchHistory({ mode: 'results', query: ($('home-search').value || '').trim() });
          } else {
            pushHomeSearchHistory({ mode: 'top' });
          }
          if (typeof pushNav === 'function') pushNav('home-search-style');
        }
        closeHomeScopedSearchOverlay(true, true);
        $('home-search').value = '';
        state.searchQuery = '';
        const cleanRegion = 'br';
        homeSelectedStyle = st;
        homeSelectedArtist = null;
        homeStyleMode = cleanMode;
        homeStyleRegion = cleanRegion;
        homeSearchMode = 'style';
        const cacheKey = `${st}::${cleanRegion}::${cleanMode}`;
        const requestId = beginHomeSearchRequest();

        if (Array.isArray(homeStyleCache[cacheKey]) && homeStyleCache[cacheKey].length > 0) {
          homeSearchOnlineItems = homeStyleCache[cacheKey];
          homeSearchOnlineMessage = '';
          renderRepertoireSearchPopup();
          $('home-search-popup').scrollTop = 0;
          return;
        }

        homeSearchOnlineItems = [];
        const regionLbl = cleanRegion === 'intl' ? 'internacionais' : 'nacionais';
        homeSearchOnlineMessage = cleanMode === 'all'
          ? `Carregando lista completa (${regionLbl}) de ${st}...`
          : `Carregando mais acessadas (${regionLbl}) de ${st}...`;
        renderRepertoireSearchPopup();
        $('home-search-popup').scrollTop = 0;
        const ctrl = new AbortController();
        homeSearchAbort = ctrl;
        let timedOut = false;
        const timeoutId = setTimeout(() => { timedOut = true; try { ctrl.abort(); } catch (e) {} }, 15000);
        try {
          const resp = await fetch(`/api/style?name=${encodeURIComponent(st)}&mode=${encodeURIComponent(cleanMode)}&region=${encodeURIComponent(cleanRegion)}`, { signal: ctrl.signal });
          if (!resp.ok) throw new Error('Falha ao carregar estilo');
          const data = await resp.json();
          if (requestId !== homeSearchRequestId) return;
          const results = filterValidOnlineSongs(Array.isArray(data.results) ? data.results : []);
          if (results.length) {
            homeStyleCache[cacheKey] = results;
            homeSearchOnlineItems = results;
            homeSearchOnlineMessage = '';
          } else {
            const fb = cleanRegion === 'br' ? (HOME_STYLE_TOP_FALLBACK[st] || []) : [];
            homeSearchOnlineItems = fb;
            homeSearchOnlineMessage = fb.length ? '' : 'Nenhuma cifra encontrada neste estilo.';
          }
        } catch (err) {
          if (err && err.name === 'AbortError' && !timedOut) return;
          if (requestId !== homeSearchRequestId) return;
          const fb = cleanRegion === 'br' ? (HOME_STYLE_TOP_FALLBACK[st] || []) : [];
          homeSearchOnlineItems = fb;
          homeSearchOnlineMessage = fb.length ? '' : 'Nenhuma cifra encontrada neste estilo.';
        } finally {
          clearTimeout(timeoutId);
          if (requestId === homeSearchRequestId) {
            if (homeSearchAbort === ctrl) homeSearchAbort = null;
            renderRepertoireSearchPopup();
          }
        }
      }

      const HOME_TOP_LS_KEY = 'ciframaster_top_cache_v2';
      function _loadCachedHomeTopFromStorage() {
        try {
          const raw = localStorage.getItem(HOME_TOP_LS_KEY);
          if (!raw) return null;
          const parsed = JSON.parse(raw);
          if (parsed && Array.isArray(parsed.items) && parsed.items.length >= 3 && (Date.now() - (parsed.ts || 0)) < 21600000) {
            return parsed.items;
          }
        } catch (e) {}
        return null;
      }
      function _saveCachedHomeTopToStorage(items) {
        try {
          if (Array.isArray(items) && items.length >= 3) {
            localStorage.setItem(HOME_TOP_LS_KEY, JSON.stringify({ ts: Date.now(), items: items.slice(0, 50) }));
          }
        } catch (e) {}
      }

      function prewarmHomeSearchTop() {
        if (Array.isArray(onlineTopCache) && onlineTopCache.length > 0) return;
        const lsItems = _loadCachedHomeTopFromStorage();
        if (lsItems) {
          onlineTopCache = lsItems;
          return;
        }
        fetch('/api/top')
          .then(r => (r.ok ? r.json() : null))
          .then(data => {
            const res = filterValidOnlineSongs(Array.isArray(data && data.results) ? data.results : []);
            if (res.length) {
              onlineTopCache = res;
              _saveCachedHomeTopToStorage(res);
            }
          })
          .catch(() => {});
      }

      async function loadHomeTopSongs() {
        homeSearchMode = 'top';
        const requestId = beginHomeSearchRequest();
        if (!Array.isArray(onlineTopCache) || !onlineTopCache.length) {
          const lsItems = _loadCachedHomeTopFromStorage();
          if (lsItems) onlineTopCache = lsItems;
        }
        if (Array.isArray(onlineTopCache) && onlineTopCache.length > 0) {
          homeSearchOnlineItems = onlineTopCache;
          homeSearchOnlineMessage = '';
          renderRepertoireSearchPopup();
          return;
        }

        homeSearchOnlineItems = HOME_TOP_FALLBACK.slice();
        homeSearchOnlineMessage = '';
        renderRepertoireSearchPopup();
        homeSearchAbort = new AbortController();
        try {
          const resp = await fetch('/api/top', { signal: homeSearchAbort.signal });
          if (!resp.ok) throw new Error('Falha ao carregar');
          const data = await resp.json();
          if (requestId !== homeSearchRequestId) return;
          const results = filterValidOnlineSongs(Array.isArray(data.results) ? data.results : []);
          if (results.length) {
            onlineTopCache = results;
            _saveCachedHomeTopToStorage(results);
            homeSearchOnlineItems = results;
            homeSearchOnlineMessage = '';
            renderRepertoireSearchPopup();
          }
        } catch (err) {
          if (err && err.name === 'AbortError') return;
        } finally {
          if (requestId === homeSearchRequestId) {
            homeSearchAbort = null;
          }
        }
      }

      function matchesScopedTokens(haystackRaw, queryNorm) {
        if (!queryNorm) return true;
        const hay = homeNorm(haystackRaw);
        if (!hay) return false;
        if (hay.includes(queryNorm)) return true;
        const tokens = queryNorm.split(/\s+/).filter(Boolean);
        return tokens.length > 0 && tokens.every(tok => hay.includes(tok));
      }

      function ensureScopedFullCatalogPreloaded(scope) {
        // Desativado para evitar carregamentos automáticos em segundo plano sem o usuário clicar em "Ver mais".
        return;
        if (!scope) return;
        if (scope.type === 'style-songs' && scope.style) {
          const allKey = `${scope.style}::all`;
          const bgKey = `style-songs::${homeNorm(scope.style)}`;
          if ((!Array.isArray(homeStyleCache[allKey]) || !homeStyleCache[allKey].length) && !_homeScopedBgLoaded.has(bgKey)) {
            _homeScopedBgLoaded.add(bgKey);
            fetch(`/api/style?name=${encodeURIComponent(scope.style)}&mode=all`)
              .then(r => (r.ok ? r.json() : null))
              .then(data => {
                const res = filterValidOnlineSongs(Array.isArray(data && data.results) ? data.results : []);
                if (res.length) {
                  homeStyleCache[allKey] = res;
                  if (isHomeScopedOverlayOpen()) renderHomeScopedSearchOverlay();
                }
              })
              .catch(() => {});
          }
          const artTopKey = `${homeNorm(scope.style)}::top`;
          const bgArtKey = `style-art-ref::${homeNorm(scope.style)}`;
          if ((!Array.isArray(homeStyleArtistsCache[artTopKey]) || !homeStyleArtistsCache[artTopKey].length) && !_homeScopedBgLoaded.has(bgArtKey)) {
            _homeScopedBgLoaded.add(bgArtKey);
            fetch(`/api/style-artists?name=${encodeURIComponent(scope.style)}&mode=top`)
              .then(r => (r.ok ? r.json() : null))
              .then(data => {
                const res = Array.isArray(data && data.results) ? data.results.filter(a => a && a.name) : [];
                if (res.length) homeStyleArtistsCache[artTopKey] = res;
              })
              .catch(() => {});
          }
        } else if (scope.type === 'style-artists' && scope.style) {
          const baseKey = homeNorm(scope.style);
          const allKey = `${baseKey}::all`;
          const bgKey = `style-artists::${baseKey}`;
          if (!homeStyleArtistsAllLoaded && (!Array.isArray(homeStyleArtistsCache[allKey]) || !homeStyleArtistsCache[allKey].length) && !_homeScopedBgLoaded.has(bgKey)) {
            _homeScopedBgLoaded.add(bgKey);
            fetch(`/api/style-artists?name=${encodeURIComponent(scope.style)}&mode=all`)
              .then(r => (r.ok ? r.json() : null))
              .then(data => {
                const allRes = Array.isArray(data && data.results) ? data.results.filter(a => a && a.name) : [];
                if (allRes.length) {
                  const merged = [];
                  const seenS = new Set();
                  const addA = (a) => {
                    const cn = cleanArtistDisplayName(a.name) || a.name;
                    const k = (a.slug || homeNorm(cn)).toLowerCase();
                    if (!k || seenS.has(k)) return;
                    seenS.add(k);
                    merged.push({ ...a, name: cn });
                  };
                  homeStyleArtistsItems.forEach(addA);
                  allRes.forEach(addA);
                  homeStyleArtistsCache[allKey] = merged;
                  if (homeSearchMode === 'style' && homeStyleMode === 'artists' && homeNorm(homeSelectedStyle) === baseKey) {
                    homeStyleArtistsItems = merged;
                    homeStyleArtistsAllLoaded = true;
                  }
                  if (isHomeScopedOverlayOpen()) renderHomeScopedSearchOverlay();
                }
              })
              .catch(() => {});
          }
        } else if (scope.type === 'artist-songs' && scope.artist) {
          const baseKey = homeNorm(scope.artist.slug || scope.artist.name);
          const allKey = `${baseKey}::all`;
          const bgKey = `artist-songs::${baseKey}`;
          if (!homeArtistAllLoaded && (!Array.isArray(homeArtistSongsCache[allKey]) || !homeArtistSongsCache[allKey].length) && !_homeScopedBgLoaded.has(bgKey)) {
            _homeScopedBgLoaded.add(bgKey);
            const params = new URLSearchParams({ name: scope.artist.name, mode: 'all' });
            if (scope.artist.slug) params.set('slug', scope.artist.slug);
            fetch(`/api/artist-songs?${params.toString()}`)
              .then(r => (r.ok ? r.json() : null))
              .then(data => {
                const allRes = filterValidOnlineSongs(Array.isArray(data && data.results) ? data.results : []);
                if (allRes.length) {
                  const merged = [];
                  const seenU = new Set();
                  const addS = (it) => {
                    const u = String(it.url || '').replace(/\/+$/, '').toLowerCase();
                    const k = u || getCanonicalSearchSong(it).ck;
                    if (!k || seenU.has(k)) return;
                    seenU.add(k);
                    merged.push(it);
                  };
                  homeArtistSongsItems.forEach(addS);
                  allRes.forEach(addS);
                  homeArtistSongsCache[allKey] = merged;
                  if (homeSearchMode === 'artist' && homeSelectedArtist && homeNorm(homeSelectedArtist.slug || homeSelectedArtist.name) === baseKey) {
                    homeArtistSongsItems = merged;
                    homeArtistAllLoaded = true;
                  }
                  if (isHomeScopedOverlayOpen()) renderHomeScopedSearchOverlay();
                }
              })
              .catch(() => {});
          }
        }
      }

      function buildScopedSongPool(scope) {
        const pool = [];
        const seen = new Set();
        const pushSong = (it) => {
          if (!it || !it.title) return;
          const u = String(it.url || '').replace(/\/+$/, '').toLowerCase();
          const k = u || getCanonicalSearchSong(it).ck;
          if (!k || seen.has(k)) return;
          seen.add(k);
          pool.push(it);
        };

        if (scope.type === 'artist-songs') {
          const baseKey = homeNorm(scope.artist.slug || scope.artist.name);
          (homeArtistSongsItems || []).forEach(pushSong);
          (homeArtistSongsCache[`${baseKey}::top`] || []).forEach(pushSong);
          (homeArtistSongsCache[`${baseKey}::all`] || []).forEach(pushSong);
          (homeScopedRemoteItems || []).forEach(pushSong);
        } else if (scope.type === 'style-songs') {
          const curReg = homeStyleRegion === 'intl' ? 'intl' : 'br';
          (homeSearchOnlineItems || []).forEach(pushSong);
          (homeStyleCache[`${scope.style}::${curReg}::top`] || []).forEach(pushSong);
          (homeStyleCache[`${scope.style}::${curReg}::all`] || []).forEach(pushSong);
          if (curReg === 'br') (HOME_STYLE_TOP_FALLBACK[scope.style] || []).forEach(pushSong);
          (homeScopedRemoteItems || []).forEach(pushSong);
        }
        return pool;
      }

      function buildScopedArtistPool(scope) {
        const pool = [];
        const seen = new Set();
        const curReg = homeStyleRegion === 'intl' ? 'intl' : 'br';
        const baseKey = homeNorm(scope.style || '');
        const pushArt = (a) => {
          if (!a || !a.name) return;
          const cn = cleanArtistDisplayName(a.name) || a.name;
          const k = (a.slug || homeNorm(cn)).toLowerCase();
          if (!k || seen.has(k)) return;
          seen.add(k);
          pool.push({ ...a, name: cn });
        };
        (homeStyleArtistsItems || []).forEach(pushArt);
        (homeStyleArtistsCache[`${baseKey}::${curReg}::top`] || []).forEach(pushArt);
        (homeStyleArtistsCache[`${baseKey}::${curReg}::all`] || []).forEach(pushArt);
        (homeScopedRemoteItems || []).forEach(pushArt);
        return pool;
      }

      function queueHomeScopedRemoteLookup(scope, rawQuery, immediate) {
        cancelHomeScopedRemote();
        const q = (rawQuery || '').trim();
        if (!scope || q.length < 3) return;
        const reqId = ++homeScopedRemoteReqId;
        const delayMs = immediate ? 0 : 420;

        homeScopedRemoteTimer = setTimeout(async () => {
          const curScope = getActiveSearchScope();
          const curQ = ($('home-search').value || '').trim();
          if (!curScope || curScope.type !== scope.type || curQ !== q) return;

          homeScopedRemoteLoading = true;
          homeScopedRemoteQuery = q;
          const ctrl = new AbortController();
          homeScopedRemoteAbort = ctrl;
          try {
            if (scope.type === 'artist-songs') {
              const artName = scope.artist.name || '';
              const artSlug = (scope.artist.slug || homeNorm(artName).replace(/[^a-z0-9]+/g, '-')).toLowerCase();
              const artNorm = homeNorm(artName);
              const resp = await fetch(`/api/search?q=${encodeURIComponent(`${artName} ${q}`.trim())}&source=Deezer`, { signal: ctrl.signal });
              if (!resp.ok || reqId !== homeScopedRemoteReqId) return;
              const data = await resp.json();
              const rawList = filterValidOnlineSongs(Array.isArray(data && data.results) ? data.results : []);
              const strictMatches = rawList.filter(it => {
                const u = String(it.url || '').toLowerCase();
                const aNorm = homeNorm(it.artist || '');
                const urlMatches = artSlug && u.includes(`/${artSlug}/`);
                const nameMatches = artNorm && (aNorm === artNorm || aNorm.includes(artNorm) || artNorm.includes(aNorm));
                return urlMatches || nameMatches;
              });
              homeScopedRemoteItems = strictMatches;
            } else if (scope.type === 'style-artists') {
              const resp = await fetch(`/api/suggest?q=${encodeURIComponent(q)}`, { signal: ctrl.signal });
              if (!resp.ok || reqId !== homeScopedRemoteReqId) return;
              const data = await resp.json();
              const sugs = Array.isArray(data && data.suggestions) ? data.suggestions : [];
              const artOnly = sugs
                .filter(s => s && s.type === 'artist' && s.label)
                .map(s => {
                  const cn = cleanArtistDisplayName(s.label) || s.label;
                  return {
                    name: cn,
                    slug: homeNorm(cn).replace(/[^a-z0-9]+/g, '-'),
                    cover: ''
                  };
                });
              homeScopedRemoteItems = artOnly;
            } else if (scope.type === 'style-songs') {
              // Filtra resultados online SOMENTE se o artista pertencer aos artistas conhecidos deste estilo
              const baseKey = homeNorm(scope.style || '');
              const knownStyleArtists = new Set();
              const addArtSet = (arr) => {
                (arr || []).forEach(x => {
                  const an = homeNorm(typeof x === 'string' ? x : (x && (x.name || x.artist)));
                  if (an) knownStyleArtists.add(an);
                });
              };
              const curReg = homeStyleRegion === 'intl' ? 'intl' : 'br';
              addArtSet(homeStyleArtistsCache[`${baseKey}::${curReg}::top`]);
              addArtSet(homeStyleArtistsCache[`${baseKey}::${curReg}::all`]);
              addArtSet(homeStyleCache[`${scope.style}::${curReg}::top`]);
              addArtSet(homeStyleCache[`${scope.style}::${curReg}::all`]);
              if (curReg === 'br') addArtSet(HOME_STYLE_TOP_FALLBACK[scope.style]);
              if (knownStyleArtists.size > 0) {
                const resp = await fetch(`/api/search?q=${encodeURIComponent(q)}&source=Deezer`, { signal: ctrl.signal });
                if (!resp.ok || reqId !== homeScopedRemoteReqId) return;
                const data = await resp.json();
                const rawList = filterValidOnlineSongs(Array.isArray(data && data.results) ? data.results : []);
                homeScopedRemoteItems = rawList.filter(it => {
                  const an = homeNorm(it.artist || '');
                  return an && knownStyleArtists.has(an);
                });
              }
            }
          } catch (e) {
            if (e && e.name === 'AbortError') return;
          } finally {
            if (reqId === homeScopedRemoteReqId) {
              homeScopedRemoteLoading = false;
              if (homeScopedRemoteAbort === ctrl) homeScopedRemoteAbort = null;
              if (isHomeScopedOverlayOpen()) renderHomeScopedSearchOverlay();
            }
          }
        }, delayMs);
      }

      function renderHomeScopedSearchOverlay() {
        const el = $('home-scoped-search-overlay');
        if (!el) return;
        const scope = getActiveSearchScope();
        const rawQuery = ($('home-search').value || '').trim();
        const qNorm = homeNorm(rawQuery);
        if (!scope || !qNorm) {
          closeHomeScopedSearchOverlay(false, false);
          return;
        }

        syncHomeSearchViewport();
        const wasHidden = el.classList.contains('view-hidden');
        let bodyHtml = '';
        let countText = '';

        if (scope.type === 'favorites') {
          const favObj = state.favorites || (typeof loadFavorites === 'function'
            ? loadFavorites()
            : { songIds: [], playlistIds: [], queues: [] });
          const filteredPlaylists = (favObj.playlistIds || [])
            .map(id => state.playlists.find(pl => pl && pl.id === id))
            .filter(pl => pl && matchesScopedTokens(pl.name || '', qNorm));
          const filteredQueues = (favObj.queues || [])
            .filter(qItem => qItem && matchesScopedTokens(qItem.name || 'Fila de reprodução', qNorm));
          const filteredSongs = (favObj.songIds || [])
            .map(id => state.songs.find(s => s && s.id === id))
            .filter(s => s && matchesScopedTokens(`${s.title || ''} ${s.artist || ''}`, qNorm));

          homeScopedSongsItems = filteredSongs;
          homeScopedArtistsItems = [];
          const total = filteredPlaylists.length + filteredQueues.length + filteredSongs.length;
          countText = total ? `${total} ${total === 1 ? 'favorita' : 'favoritas'}` : '';

          const sections = [];
          if (filteredPlaylists.length) {
            sections.push(`
              <div class="rep-scoped-section">
                <div class="rep-scoped-section-title">Setlists</div>
                ${filteredPlaylists.map(pl => `
                  <button type="button" class="rep-favorite-row" data-act="scoped-favorite-playlist" data-id="${escapeHtml(pl.id)}">
                    <span class="rep-favorite-row-name">${escapeHtml(pl.name)}</span>
                    <span class="rep-favorite-row-meta">${(pl.songIds || []).length} ${(pl.songIds || []).length === 1 ? 'música' : 'músicas'}</span>
                  </button>
                `).join('')}
              </div>
            `);
          }
          if (filteredQueues.length) {
            sections.push(`
              <div class="rep-scoped-section">
                <div class="rep-scoped-section-title">Filas</div>
                ${filteredQueues.map(qItem => `
                  <button type="button" class="rep-favorite-row" data-act="scoped-favorite-queue" data-id="${escapeHtml(qItem.id)}">
                    <span class="rep-favorite-row-name">${escapeHtml(qItem.name || 'Fila de reprodução')}</span>
                    <span class="rep-favorite-row-meta">${(qItem.songIds || []).length} ${(qItem.songIds || []).length === 1 ? 'música' : 'músicas'}</span>
                  </button>
                `).join('')}
              </div>
            `);
          }
          if (filteredSongs.length) {
            sections.push(`
              <div class="rep-scoped-section">
                <div class="rep-scoped-section-title">Músicas</div>
                ${homeOnlineRowsHtml(filteredSongs, false, false, 80, 0, 'scoped-song')}
              </div>
            `);
          }
          bodyHtml = total
            ? sections.join('')
            : `<div class="rep-popup-empty">Nenhuma favorita encontrada para “${escapeHtml(rawQuery)}”.</div>`;
        } else if (scope.type === 'style-artists') {
          const allArt = buildScopedArtistPool(scope);
          const filtered = allArt.filter(a => matchesScopedTokens(a.name, qNorm));
          homeScopedArtistsItems = filtered;
          homeScopedSongsItems = [];
          countText = filtered.length ? `${filtered.length} ${filtered.length === 1 ? 'cantor' : 'cantores'}` : '';
          bodyHtml = filtered.length
            ? renderHomeArtistCardsHtml(filtered.slice(0, 80), 'scoped-artist-card')
            : `<div class="rep-popup-empty">${homeScopedRemoteLoading ? 'Buscando cantores...' : `Nenhum cantor encontrado para “${escapeHtml(rawQuery)}” em ${escapeHtml(scope.style)}.`}</div>`;
        } else {
          const allSongs = buildScopedSongPool(scope);
          const filtered = allSongs.filter(s => {
            const can = getCanonicalSearchSong(s);
            const hay = scope.type === 'artist-songs' ? can.title : `${can.title} ${can.artist}`;
            return matchesScopedTokens(hay, qNorm);
          });
          homeScopedSongsItems = filtered;
          homeScopedArtistsItems = [];
          countText = filtered.length ? `${filtered.length} ${filtered.length === 1 ? 'cifra' : 'cifras'}` : '';
          bodyHtml = filtered.length
            ? homeOnlineRowsHtml(filtered, false, false, 80, 0, 'scoped-song')
            : `<div class="rep-popup-empty">${homeScopedRemoteLoading ? 'Buscando cifras...' : `Nenhuma cifra encontrada para “${escapeHtml(rawQuery)}” em ${escapeHtml(scope.type === 'artist-songs' ? scope.artist.name : scope.style)}.`}</div>`;
        }

        el.innerHTML = `
          <div class="rep-scoped-bar">
            <div class="rep-scoped-bar-left">
              <span class="rep-scoped-pill">${escapeHtml(scope.label)}</span>
              ${countText ? `<span class="rep-scoped-count">${escapeHtml(countText)}</span>` : ''}
            </div>
            <button type="button" class="rep-scoped-close-btn" data-act="scoped-close" aria-label="Fechar filtro">
              <span>Limpar</span>
              <svg class="ico-svg ico-svg-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
            </button>
          </div>
          <div class="rep-scoped-body">${bodyHtml}</div>
        `;
        el.classList.remove('view-hidden');
        el.scrollTop = 0;

        if (wasHidden && typeof pushNav === 'function') {
          pushNav('home-search-scoped');
        }

        if (scope.type === 'style-artists') {
          if (homeScopedArtistsItems.length) hydrateHomeArtistCovers(homeScopedArtistsItems.slice(0, 20));
        } else if (homeScopedSongsItems.length) {
          hydrateVisibleSearchSongCards(homeScopedSongsItems.slice(0, 16));
        }
        observeSearchCardsForHydration(el);
      }

      function onHomeSearchTyped(isFromFocus) {
        enterRepertoireSearchMode();
        const query = ($('home-search').value || '').trim();
        if (homeSearchTarget === 'repertoire') {
          renderLocalRepertoireSearchResults(query);
          return;
        }
        const scope = getActiveSearchScope();

        // Nos 3 contextos (Estilo músicas, Estilo por cantor, Cantor),
        // tocar/digitar na busca NUNCA fecha a tela atual nem reseta o estado: apenas abre o filtro por cima!
        if (scope) {
          syncHomeSearchPlaceholder();
          ensureScopedFullCatalogPreloaded(scope);
          if (!query) {
            if (isHomeScopedOverlayOpen()) {
              closeHomeScopedSearchOverlay(false, false);
            }
            return;
          }
          if (homeScopedRemoteQuery !== query) {
            homeScopedRemoteItems = [];
          }
          renderHomeScopedSearchOverlay();
          const currentMatches = scope.type === 'style-artists'
            ? homeScopedArtistsItems.length
            : homeScopedSongsItems.length;
          if (!isFromFocus && scope.type !== 'favorites' && query.length >= 2 && (scope.type === 'artist-songs' || currentMatches < 6)) {
            queueHomeScopedRemoteLookup(scope, query, false);
          }
          return;
        }

        closeHomeScopedSearchOverlay(false, true);
        if (query) {
          homeSearchMode = 'typing';
          beginHomeSearchRequest();
          renderRepertoireSearchPopup();
          queueHomeSuggest(query);
        } else {
          cancelHomeSuggest();
          homeSuggestApiItems = [];
          homeSuggestApiQuery = '';
          loadHomeTopSongs();
        }
      }

      // ---------- Eventos ----------

function initHomeSearchListeners() {
      $('home-search-popup').addEventListener('click', (e) => {
        const el = e.target.closest('[data-act]');
        if (!el) return;
        e.stopPropagation();
        const act = el.dataset.act;
        if (act === 'search') {
          $('home-search').blur();
          runHomeSearch($('home-search').value);
        } else if (act === 'sug') {
          const it = homeCurrentSuggestions[parseInt(el.dataset.idx, 10)];
          if (!it) return;
          $('home-search').blur();
          runHomeSearch(it.query || it.label);
        } else if (act === 'rep') {
          const sid = el.dataset.id;
          exitRepertoireSearchMode(true, 'replace');
          const pl = state.playlists.find(p => (p.songIds || []).includes(sid));
          if (pl) {
            const validIds = pl.songIds.filter(id => state.songs.some(x => x.id === id));
            const idx = Math.max(0, validIds.indexOf(sid));
            openSongAsPlayer(sid, pl.id, idx);
          } else {
            openSongAsPlayer(sid, null, 0);
          }
        } else if (act === 'toggle-top-more') {
          homeTopExpanded = !homeTopExpanded;
          const extraWrap = $('rep-top-extra-collapse');
          const stylesWrap = $('rep-styles-collapse');
          const topBtn = $('rep-top-toggle-top');
          const botBtn = $('rep-top-toggle-bottom');
          if (extraWrap && stylesWrap) {
            extraWrap.classList.toggle('is-open', homeTopExpanded);
            extraWrap.setAttribute('aria-hidden', homeTopExpanded ? 'false' : 'true');
            stylesWrap.classList.remove('is-collapsed');
            stylesWrap.setAttribute('aria-hidden', 'false');
            if (topBtn) {
              topBtn.classList.toggle('is-visible', homeTopExpanded);
              topBtn.setAttribute('aria-expanded', homeTopExpanded ? 'true' : 'false');
            }
            if (botBtn) {
              botBtn.classList.toggle('is-expanded', homeTopExpanded);
              botBtn.setAttribute('aria-expanded', homeTopExpanded ? 'true' : 'false');
              const sp = botBtn.querySelector('span');
              if (sp) sp.textContent = homeTopExpanded ? 'Ver menos' : 'Ver mais';
            }
            if (homeTopExpanded) {
              hydrateVisibleSearchSongCards(homeSearchOnlineItems.slice(0, 25));
              if (typeof pushNav === 'function') {
                pushNav('search-expand-top', () => {
                  homeTopExpanded = false;
                  renderRepertoireSearchPopup();
                });
              }
            } else {
              const pop = $('home-search-popup');
              if (pop && pop.scrollTop > 40) {
                pop.scrollTo({ top: 0, behavior: 'smooth' });
              }
            }
          } else {
            renderRepertoireSearchPopup();
          }
        } else if (act === 'toggle-styles-more') {
          homeStylesExpanded = !homeStylesExpanded;
          if (homeStylesExpanded) ensureAllHomeStylesLoaded();
          const extraWrap = $('rep-styles-extra-collapse');
          const topBtn = $('rep-styles-toggle-top');
          const botBtn = $('rep-styles-toggle-bottom');
          if (extraWrap) {
            extraWrap.classList.toggle('is-open', homeStylesExpanded);
            extraWrap.setAttribute('aria-hidden', homeStylesExpanded ? 'false' : 'true');
            if (topBtn) {
              topBtn.classList.toggle('is-visible', homeStylesExpanded);
              topBtn.setAttribute('aria-expanded', homeStylesExpanded ? 'true' : 'false');
            }
            if (botBtn) {
              botBtn.classList.toggle('is-expanded', homeStylesExpanded);
              botBtn.setAttribute('aria-expanded', homeStylesExpanded ? 'true' : 'false');
              const sp = botBtn.querySelector('span');
              if (sp) sp.textContent = homeStylesExpanded ? 'Ver menos' : 'Ver mais estilos';
            }
            if (homeStylesExpanded && typeof syncPlaylistNameMarquees === 'function') {
              setTimeout(() => syncPlaylistNameMarquees(extraWrap), 60);
            }
            if (homeStylesExpanded && typeof pushNav === 'function') {
              pushNav('search-expand-styles', () => {
                homeStylesExpanded = false;
                renderRepertoireSearchPopup();
              });
            }
          } else {
            renderRepertoireSearchPopup();
          }
        } else if (act === 'style-card') {
          const styleName = el.dataset.style || '';
          if (!styleName) return;
          $('home-search').blur();
          homePopupAnimDir = 'from-right';
          homeStyleRegion = 'br';
          loadHomeStyleSongs(styleName, 'top', { region: 'br' });
        } else if (act === 'style-region') {
          const nextRegion = el.dataset.region === 'intl' ? 'intl' : 'br';
          if (homeSelectedStyle && nextRegion !== homeStyleRegion) {
            homeStyleRegion = nextRegion;
            homePopupAnimDir = nextRegion === 'intl' ? 'from-right' : 'from-left';
            const regSwitch = $('rep-style-region-switch');
            if (regSwitch) {
              regSwitch.classList.toggle('is-intl', nextRegion === 'intl');
              regSwitch.querySelectorAll('.rep-style-region-btn').forEach(b => {
                const isAct = b.dataset.region === nextRegion;
                b.classList.toggle('active', isAct);
                b.setAttribute('aria-pressed', isAct ? 'true' : 'false');
              });
            }
            loadHomeStyleSongs(homeSelectedStyle, homeStyleMode || 'top', { region: nextRegion, skipHistoryPush: true });
          }
        } else if (act === 'style-mode') {
          const rawMode = el.dataset.mode;
          const nextMode = rawMode === 'all' ? 'all' : (rawMode === 'artists' ? 'artists' : 'top');
          const modeOrder = { top: 0, artists: 1, all: 2 };
          if (homeSelectedStyle && nextMode !== homeStyleMode) {
            homePopupAnimDir = (modeOrder[nextMode] >= modeOrder[homeStyleMode]) ? 'from-right' : 'from-left';
            const modeBar = $('rep-style-mode-bar');
            if (modeBar) {
              modeBar.classList.toggle('is-artists', nextMode === 'artists');
              modeBar.classList.toggle('is-all', nextMode === 'all');
              modeBar.querySelectorAll('.rep-style-mode-btn').forEach(b => {
                const isAct = b.dataset.mode === nextMode;
                b.classList.toggle('active', isAct);
                b.setAttribute('aria-selected', isAct ? 'true' : 'false');
              });
            }
            loadHomeStyleSongs(homeSelectedStyle, nextMode);
          }
        } else if (act === 'artist-card') {
          const artIdx = parseInt(el.dataset.idx, 10);
          let art = homeStyleArtistsItems[artIdx];
          if (!art) {
            const nameEl = el.querySelector('.rep-style-card-name');
            const fallbackName = (nameEl && (nameEl.dataset.plNameMarquee || nameEl.textContent || '')).trim();
            if (fallbackName) art = { name: fallbackName, slug: homeNorm(fallbackName).replace(/[^a-z0-9]+/g, '-') };
          }
          if (!art || !art.name) return;
          $('home-search').blur();
          homePopupAnimDir = 'from-right';
          loadHomeArtistSongs(art);
        } else if (act === 'toggle-style-artists-more') {
          loadAllHomeStyleArtists();
        } else if (act === 'toggle-artist-more') {
          loadAllHomeArtistSongs();
        } else if (act === 'artist-back' || act === 'style-back') {
          if (!handleHomeSearchBack()) {
            loadHomeTopSongs();
          }
        } else if (act === 'online' || act === 'online-save' || act === 'artist-song' || act === 'artist-song-save') {
          const isArtistList = act === 'artist-song' || act === 'artist-song-save';
          const listSrc = isArtistList ? homeArtistSongsItems : homeSearchOnlineItems;
          const item = listSrc[parseInt(el.dataset.idx, 10)];
          const isDirectSave = act === 'online-save' || act === 'artist-song-save';
          if (item && item.url) {
            const can = getCanonicalSearchSong(item);
            const resolvedCover = lookupSearchSongCover({ ...item, title: can.title, artist: can.artist });
            const resolvedStyle = item.style || homeSelectedStyle || (homeSelectedArtist && homeSelectedArtist.style) || '';
            const metaWithStyle = {
              ...item,
              title: can.title || item.title,
              artist: can.artist || item.artist,
              style: resolvedStyle,
              cover: resolvedCover || item.cover || ''
            };
            loadOnlineCifraByUrl(item.url, metaWithStyle);
          } else if (item) {
            const localSong = state.songs.find(s => homeNorm(s.title) === homeNorm(item.title));
            if (localSong && !isDirectSave) {
              exitRepertoireSearchMode(true, 'replace');
              openSongAsPlayer(localSong.id, null, 0);
            } else {
              runHomeSearch(`${item.title} ${item.artist || ''}`.trim());
            }
          }
        }
      });

      window.addEventListener('ciframaster:open-style', (e) => {
        const st = e && e.detail && e.detail.style;
        if (st) loadHomeStyleSongs(st);
      });

      const scopedOverlayEl = $('home-scoped-search-overlay');
      if (scopedOverlayEl) {
        scopedOverlayEl.addEventListener('click', (e) => {
          const el = e.target.closest('[data-act]');
          if (!el) return;
          e.stopPropagation();
          const act = el.dataset.act;
          if (act === 'scoped-close') {
            $('home-search').blur();
            closeHomeScopedSearchOverlay(true, false);
          } else if (act === 'scoped-favorite-playlist') {
            const pl = state.playlists.find(p => p && p.id === el.dataset.id);
            if (!pl) return;
            $('home-search').blur();
            closeHomeScopedSearchOverlay(true, 'replace');
            if (typeof openPlaylistViewModal === 'function') openPlaylistViewModal(pl.id);
          } else if (act === 'scoped-favorite-queue') {
            const qItem = state.favorites && Array.isArray(state.favorites.queues)
              ? state.favorites.queues.find(q => q && q.id === el.dataset.id)
              : null;
            if (!qItem) return;
            $('home-search').blur();
            closeHomeScopedSearchOverlay(true, 'replace');
            if (typeof openPlaylistViewModal === 'function') {
              openPlaylistViewModal(typeof QUEUE_PLAYLIST_ID !== 'undefined' ? QUEUE_PLAYLIST_ID : '__queue__', {
                queueItem: qItem,
                fromRecent: false
              });
            }
          } else if (act === 'scoped-artist-card') {
            const art = homeScopedArtistsItems[parseInt(el.dataset.idx, 10)];
            if (!art) return;
            $('home-search').blur();
            closeHomeScopedSearchOverlay(true, 'replace');
            homePopupAnimDir = 'from-right';
            loadHomeArtistSongs(art);
          } else if (act === 'scoped-song' || act === 'scoped-song-save') {
            const item = homeScopedSongsItems[parseInt(el.dataset.idx, 10)];
            const isDirectSave = act === 'scoped-song-save';
            if (item && item.url) {
              const can = getCanonicalSearchSong(item);
              const resolvedCover = lookupSearchSongCover({ ...item, title: can.title, artist: can.artist });
              const resolvedStyle = item.style || homeSelectedStyle || (homeSelectedArtist && homeSelectedArtist.style) || '';
              const metaWithStyle = {
                ...item,
                title: can.title || item.title,
                artist: can.artist || item.artist,
                style: resolvedStyle,
                cover: resolvedCover || item.cover || ''
              };
              loadOnlineCifraByUrl(item.url, metaWithStyle);
            } else if (item) {
              const localSong = state.songs.find(s => homeNorm(s.title) === homeNorm(item.title));
              if (localSong && !isDirectSave) {
                exitRepertoireSearchMode(true, 'replace');
                openSongAsPlayer(localSong.id, null, 0);
              }
            }
          }
        });
      }

      $('home-search').addEventListener('input', () => {
        state.searchQuery = $('home-search').value;
        onHomeSearchTyped(false);
      });
      $('home-search').addEventListener('focus', () => {
        onHomeSearchTyped(true);
      });
      $('home-search').addEventListener('click', () => {
        if (!$('home-view').classList.contains('is-repertoire-searching') || $('home-search-popup').classList.contains('view-hidden')) {
          onHomeSearchTyped(true);
        }
      });
      $('home-search').addEventListener('keydown', (e) => {
        const activeContainer = isHomeScopedOverlayOpen() ? $('home-scoped-search-overlay') : $('home-search-popup');
        const rows = activeContainer ? Array.from(activeContainer.querySelectorAll('[data-nav]')) : [];
        if (e.key === 'Escape') {
          e.preventDefault();
          $('home-search').blur();
          if (isHomeScopedOverlayOpen()) {
            closeHomeScopedSearchOverlay(true, false);
          } else {
            exitRepertoireSearchMode(true);
          }
        } else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && rows.length) {
          e.preventDefault();
          homeNavIdx = e.key === 'ArrowDown'
            ? (homeNavIdx + 1) % rows.length
            : (homeNavIdx - 1 + rows.length) % rows.length;
          rows.forEach((r, i) => r.classList.toggle('is-active', i === homeNavIdx));
          rows[homeNavIdx].scrollIntoView({ block: 'nearest' });
        } else if (e.key === 'Enter') {
          e.preventDefault();
          if (homeSearchTarget === 'repertoire') {
            const qConfirm = ($('home-search').value || '').trim();
            if (qConfirm) {
              saveHomeRecentSearchTerm(qConfirm);
            }
            $('home-search').blur();
            return;
          }
          const scope = getActiveSearchScope();
          if (scope) {
            $('home-search').blur();
            const qNow = ($('home-search').value || '').trim();
            if (qNow) {
              renderHomeScopedSearchOverlay();
              if (scope.type !== 'favorites') {
                queueHomeScopedRemoteLookup(scope, qNow, true);
              }
            }
            return;
          }
          if (homeNavIdx >= 0 && rows[homeNavIdx]) rows[homeNavIdx].click();
          else {
            $('home-search').blur();
            runHomeSearch($('home-search').value);
          }
        }
      });

      const btnHomeSearch = $('btn-home-search');
      if (btnHomeSearch) {
        btnHomeSearch.addEventListener('click', (e) => {
          e.stopPropagation();
          if (typeof metronomeState !== 'undefined' && metronomeState.open && typeof closeMetronomeView === 'function') {
            closeMetronomeView(true);
          }
          if (typeof tunerState !== 'undefined' && tunerState.open && typeof closeTunerView === 'function') {
            closeTunerView(true);
          }
          homeRecentSearchActive = true;
          enterRepertoireSearchMode();
          const inp = $('home-search');
          if (inp) inp.focus();
          if ($('home-search-popup').classList.contains('view-hidden')) {
            onHomeSearchTyped(true);
          }
        });
      }

      $('home-cancel-search').addEventListener('click', () => {
        $('home-search').blur();
        if (isHomeScopedOverlayOpen()) {
          closeHomeScopedSearchOverlay(true, false);
          return;
        }
        exitRepertoireSearchMode(true);
      });
      $('home-search-backdrop').addEventListener('click', () => {
        $('home-search').blur();
        if (isHomeScopedOverlayOpen()) {
          closeHomeScopedSearchOverlay(true, false);
          return;
        }
        exitRepertoireSearchMode(true);
      });
      const btnHomeSearchSwitch = $('btn-home-search-switch');
      if (btnHomeSearchSwitch) {
        btnHomeSearchSwitch.addEventListener('click', (e) => {
          e.stopPropagation();
          const next = homeSearchTarget === 'repertoire' ? 'online' : 'repertoire';
          const inp = $('home-search');
          if (next === 'online' && inp && !inp.value.trim() && document.activeElement === inp) {
            inp.blur();
          }
          setHomeSearchTarget(next);
          if (next === 'repertoire' && inp) {
            inp.focus();
          }
        });
      }
      const localSearchResultsEl = $('home-local-search-results');
      if (localSearchResultsEl) {
        let localLpTimer = null;
        let localLpFired = false;
        let localLpStartX = 0;
        let localLpStartY = 0;

        const clearLocalLp = () => {
          if (localLpTimer) {
            clearTimeout(localLpTimer);
            localLpTimer = null;
          }
        };

        localSearchResultsEl.addEventListener('pointerdown', (e) => {
          if (e.button && e.button !== 0) return;
          if (e.target.closest('button:not(.hub-pl-mini-open)')) return;
          const row = e.target.closest('[data-open-song], [data-open-local-playlist], [data-mini-pl-card]');
          if (!row) return;
          localLpFired = false;
          localLpStartX = e.clientX || 0;
          localLpStartY = e.clientY || 0;
          clearLocalLp();
          localLpTimer = setTimeout(() => {
            localLpTimer = null;
            localLpFired = true;
            if (typeof openContextSheet !== 'function') return;
            const songId = row.getAttribute('data-open-song');
            const plId = row.getAttribute('data-open-local-playlist') || row.getAttribute('data-mini-pl-card');
            if (songId) {
              const song = (state.songs || []).find(s => s && String(s.id) === String(songId));
              if (!song) return;
              const isFav = typeof isFavoriteSong === 'function' ? isFavoriteSong(song.id) : false;
              const inQueue = typeof isSongInFloatingQuickQueue === 'function' ? isSongInFloatingQuickQueue(song.id) : false;
              openContextSheet({
                title: song.title || 'Música',
                subtitle: song.artist || '',
                items: [
                  {
                    label: inQueue ? 'Remover da fila rápida' : 'Adicionar à fila rápida',
                    onClick: () => {
                      if (typeof toggleFloatingQuickQueueSong === 'function') toggleFloatingQuickQueueSong(song.id);
                    }
                  },
                  {
                    label: isFav ? 'Remover das favoritas' : 'Adicionar às favoritas',
                    onClick: () => {
                      if (typeof toggleFavoriteSong === 'function') toggleFavoriteSong(song.id);
                    }
                  },
                  {
                    label: 'Editar cifra',
                    onClick: () => {
                      exitRepertoireSearchMode(true, 'replace');
                      if (typeof openEditor === 'function') openEditor(song.id);
                    }
                  },
                  {
                    label: 'Mover para setlist',
                    onClick: () => {
                      if (typeof openMoveSongToPlaylistModal === 'function') openMoveSongToPlaylistModal(song.id);
                    }
                  },
                  {
                    label: 'Excluir cifra',
                    danger: true,
                    onClick: () => {
                      if (typeof deleteSongById === 'function') {
                        deleteSongById(song.id);
                        renderLocalRepertoireSearchResults($('home-search') ? $('home-search').value : '');
                      }
                    }
                  }
                ]
              });
            } else if (plId) {
              const pl = (state.playlists || []).find(p => p && String(p.id) === String(plId));
              if (!pl) return;
              openContextSheet({
                title: pl.name || 'Setlist',
                subtitle: 'Setlist',
                items: [
                  {
                    label: 'Tocar setlist',
                    onClick: () => {
                      exitRepertoireSearchMode(true, 'replace');
                      if (typeof openPlaylistPlayModePopup === 'function') openPlaylistPlayModePopup(pl.id);
                      else if (typeof openPlaylistViewModal === 'function') openPlaylistViewModal(pl.id);
                    }
                  },
                  {
                    label: 'Abrir / editar setlist',
                    onClick: () => {
                      exitRepertoireSearchMode(true, 'replace');
                      if (typeof openPlaylistViewModal === 'function') openPlaylistViewModal(pl.id);
                      else if (typeof openPlaylistModal === 'function') openPlaylistModal(pl.id);
                    }
                  },
                  {
                    label: 'Renomear setlist',
                    onClick: () => {
                      if (typeof openPlaylistRenamePopup === 'function') {
                        openPlaylistRenamePopup(pl.name, 'Nome do setlist...', (clean) => {
                          pl.name = clean;
                          if (typeof saveState === 'function') saveState();
                          renderLocalRepertoireSearchResults($('home-search') ? $('home-search').value : '');
                        });
                      }
                    }
                  }
                ]
              });
            }
          }, 420);
        }, { passive: true });

        localSearchResultsEl.addEventListener('pointermove', (e) => {
          if (!localLpTimer) return;
          const dx = Math.abs((e.clientX || 0) - localLpStartX);
          const dy = Math.abs((e.clientY || 0) - localLpStartY);
          if (dx > 10 || dy > 10) clearLocalLp();
        }, { passive: true });
        localSearchResultsEl.addEventListener('pointerup', clearLocalLp, { passive: true });
        localSearchResultsEl.addEventListener('pointercancel', clearLocalLp, { passive: true });
        localSearchResultsEl.addEventListener('contextmenu', (e) => {
          if (e.target.closest('[data-open-song], [data-open-local-playlist]')) e.preventDefault();
        });

        localSearchResultsEl.addEventListener('click', (e) => {
          if (localLpFired) {
            localLpFired = false;
            e.preventDefault();
            e.stopPropagation();
            return;
          }
          const clearRecentsBtn = e.target.closest('[data-home-recent-clear]');
          if (clearRecentsBtn) {
            e.preventDefault();
            e.stopPropagation();
            clearHomeRecentSearches();
            renderLocalRepertoireSearchResults('');
            return;
          }
          const removeRecentBtn = e.target.closest('[data-home-recent-remove]');
          if (removeRecentBtn) {
            e.preventDefault();
            e.stopPropagation();
            const term = removeRecentBtn.getAttribute('data-home-recent-remove') || '';
            removeHomeRecentSearchTerm(term);
            renderLocalRepertoireSearchResults('');
            return;
          }
          const pickRecentBtn = e.target.closest('[data-home-recent-pick]');
          if (pickRecentBtn) {
            e.preventDefault();
            e.stopPropagation();
            const term = pickRecentBtn.getAttribute('data-home-recent-pick') || '';
            const inp = $('home-search');
            if (inp) {
              inp.value = term;
            }
            state.searchQuery = term;
            renderLocalRepertoireSearchResults(term);
            return;
          }
          const playPlBtn = e.target.closest('[data-local-play-playlist], [data-mini-play-toggle]');
          if (playPlBtn) {
            e.stopPropagation();
            const curQuery = ($('home-search') ? $('home-search').value : '').trim();
            if (curQuery) saveHomeRecentSearchTerm(curQuery);
            const plId = playPlBtn.getAttribute('data-local-play-playlist') || playPlBtn.getAttribute('data-mini-play-toggle');
            const pl = (state.playlists || []).find(p => p && String(p.id) === String(plId));
            if (pl) {
              if (typeof openPlaylistPlayModePopup === 'function') {
                openPlaylistPlayModePopup(pl.id);
              } else {
                exitRepertoireSearchMode(true, 'replace');
                const validIds = (pl.songIds || []).filter(id => (state.songs || []).some(s => s && s.id === id));
                if (validIds.length && typeof openSongAsPlayer === 'function') {
                  openSongAsPlayer(validIds[0], pl.id, 0);
                } else if (typeof openPlaylistViewModal === 'function') {
                  openPlaylistViewModal(pl.id);
                }
              }
            }
            return;
          }
          const queueBtn = e.target.closest('[data-loose-add-queue]');
          if (queueBtn && typeof toggleFloatingQuickQueueSong === 'function') {
            e.stopPropagation();
            const qId = queueBtn.getAttribute('data-loose-add-queue');
            if (qId) {
              toggleFloatingQuickQueueSong(qId);
              renderLocalRepertoireSearchResults($('home-search') ? $('home-search').value : '');
            }
            return;
          }
          const plCard = e.target.closest('[data-open-local-playlist], [data-open-hub-pl], [data-mini-pl-card]');
          if (plCard) {
            const plId = plCard.getAttribute('data-open-local-playlist') || plCard.getAttribute('data-open-hub-pl') || plCard.getAttribute('data-mini-pl-card');
            if (plId) {
              const curQuery = ($('home-search') ? $('home-search').value : '').trim();
              if (curQuery) saveHomeRecentSearchTerm(curQuery);
              exitRepertoireSearchMode(true, 'replace');
              if (typeof openPlaylistViewModal === 'function') openPlaylistViewModal(plId);
              else if (typeof openPlaylistModal === 'function') openPlaylistModal(plId);
            }
            return;
          }
          const card = e.target.closest('[data-open-song], [data-local-song-id]');
          if (!card) return;
          const songId = card.getAttribute('data-open-song') || card.getAttribute('data-local-song-id');
          if (!songId) return;
          const curQuery = ($('home-search') ? $('home-search').value : '').trim();
          if (curQuery) saveHomeRecentSearchTerm(curQuery);
          exitRepertoireSearchMode(true, 'replace');
          openSongAsPlayer(songId, null, 0);
        });
      }

      document.addEventListener('click', (e) => {
        if (!e.target || !e.target.isConnected) return;
        const previewModal = $('online-preview-modal');
        if (previewModal && !previewModal.classList.contains('view-hidden')) return;
        const updateModal = $('app-update-modal');
        if (updateModal && !updateModal.classList.contains('view-hidden')) return;
        if (e.target.closest('#floating-queue-fab, #floating-queue-trash, #setlist-quick-queue-modal, #queue-builder-modal, #home-search-popup, #home-scoped-search-overlay, #home-search-mode-bar, #home-local-search-results, #cm-context-sheet, .cm-context-sheet-overlay, #online-preview-modal, #chord-modal, #app-update-modal, #home-dock-wrap, #btn-home-search, #inline-tap-pills, #inline-chord-picker, #direct-chord-mover, #online-playlist-popover, #online-pl-backdrop, #online-direct-bottom-bar')) return;
        if (!e.target.closest('#home-search-wrap') && $('home-view').classList.contains('is-repertoire-searching')) {
          exitRepertoireSearchMode(true);
        }
      });

      if (window.visualViewport) {
        const onViewportChange = () => {
          if ($('home-view').classList.contains('is-repertoire-searching')) {
            syncHomeSearchViewport();
          }
        };
        window.visualViewport.addEventListener('resize', onViewportChange);
        window.visualViewport.addEventListener('scroll', onViewportChange);
      }

}
