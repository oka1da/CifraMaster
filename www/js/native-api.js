/*
 * CifraMaster Native API Shim (100% independente do Render)
 * Intercepta chamadas relativas /api/* no APK Capacitor e consulta a API pública
 * do Deezer diretamente via CapacitorHttp (window.fetch patcheado pelo Capacitor).
 */
(function () {
  'use strict';

  const origFetch = window.fetch.bind(window);
  const memCache = new Map();

  const ALL_STYLES = [
    { name: 'Sertanejo', slug: 'sertanejo' },
    { name: 'Gospel / Religioso', slug: 'gospelreligioso' },
    { name: 'MPB', slug: 'mpb' },
    { name: 'Pop Rock', slug: 'pop-rock' },
    { name: 'Rock', slug: 'rock' },
    { name: 'Pagode', slug: 'pagode' },
    { name: 'Samba', slug: 'samba' },
    { name: 'Forró', slug: 'forro' },
    { name: 'Pop', slug: 'pop' },
    { name: 'Reggae', slug: 'reggae' },
    { name: 'Bossa Nova', slug: 'bossa-nova' },
    { name: 'Axé', slug: 'axe' },
    { name: 'Arrocha', slug: 'arrocha' },
    { name: 'Piseiro', slug: 'piseiro' },
    { name: 'Blues', slug: 'blues' },
    { name: 'Jazz', slug: 'jazz' },
    { name: 'Country', slug: 'country' },
    { name: 'Folk', slug: 'folk' },
    { name: 'Alternativo / Indie', slug: 'alternativo' },
    { name: 'Hard Rock', slug: 'hard-rock' },
    { name: 'Heavy Metal', slug: 'heavy-metal' },
    { name: 'Punk Rock', slug: 'punk-rock' },
    { name: 'Funk', slug: 'funk' },
    { name: 'Hip Hop / Rap', slug: 'hip-hop' },
    { name: 'R&B / Soul', slug: 'soul' },
    { name: 'Eletrônica', slug: 'eletronica' },
    { name: 'Brega', slug: 'brega' },
    { name: 'Jovem Guarda', slug: 'jovem-guarda' },
    { name: 'Romântico', slug: 'romantico' },
    { name: 'Infantil', slug: 'infantil' }
  ];

  function slugify(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
  }

  function jsonResponse(obj, status) {
    return new Response(JSON.stringify(obj), {
      status: status || 200,
      headers: { 'Content-Type': 'application/json; charset=utf-8' }
    });
  }

  async function dzJson(url) {
    try {
      const resp = await origFetch(url, { headers: { Accept: 'application/json' } });
      if (!resp.ok) return null;
      return await resp.json();
    } catch (e) {
      return null;
    }
  }

  function mapTrack(tr, defaultStyle) {
    const title = String((tr && (tr.title_short || tr.title)) || '').trim();
    const artist = String((tr && tr.artist && tr.artist.name) || '').trim();
    if (!title) return null;
    const album = (tr && tr.album) || {};
    const cover = album.cover_medium || album.cover_big || album.cover || (tr && tr.artist && tr.artist.picture_medium) || '';
    const dur = Number(tr && tr.duration) || 0;
    const googleUrl = 'https://www.google.com/search?q=' + encodeURIComponent((title + ' ' + artist + ' cifra').trim());
    return {
      title: title,
      artist: artist || 'Artista não informado',
      url: googleUrl,
      cover: cover,
      duration: dur,
      style: defaultStyle || '',
      source: 'Deezer'
    };
  }

  function dedupeTracks(items, limit) {
    const seen = new Set();
    const out = [];
    for (const it of items) {
      if (!it || !it.title) continue;
      const key = slugify(it.title) + '|' + slugify(it.artist);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(it);
      if (limit && out.length >= limit) break;
    }
    return out;
  }

  async function handleSearch(params) {
    const q = (params.get('q') || '').trim();
    if (!q) return jsonResponse({ results: [], diag: ['empty'] });
    const cacheKey = 'search:' + slugify(q);
    if (memCache.has(cacheKey)) return jsonResponse({ results: memCache.get(cacheKey), diag: ['cached'] });

    const [catData, artData] = await Promise.all([
      dzJson('https://api.deezer.com/search?q=' + encodeURIComponent(q) + '&limit=45&order=RANKING'),
      dzJson('https://api.deezer.com/search/artist?q=' + encodeURIComponent(q) + '&limit=3')
    ]);

    let topTracks = [];
    const firstArtist = artData && Array.isArray(artData.data) && artData.data[0];
    if (firstArtist && firstArtist.id) {
      const topData = await dzJson('https://api.deezer.com/artist/' + firstArtist.id + '/top?limit=25');
      if (topData && Array.isArray(topData.data)) {
        topTracks = topData.data.map(t => mapTrack(t, '')).filter(Boolean);
      }
    }

    const catTracks = (catData && Array.isArray(catData.data) ? catData.data : [])
      .map(t => mapTrack(t, ''))
      .filter(Boolean);

    const results = dedupeTracks([...catTracks.slice(0, 15), ...topTracks, ...catTracks], 50);
    if (results.length) memCache.set(cacheKey, results);
    return jsonResponse({ results: results, diag: ['native-deezer'] });
  }

  async function handleSuggest(params) {
    const q = (params.get('q') || '').trim();
    if (q.length < 2 || q.toLowerCase().startsWith('http')) {
      return jsonResponse({ suggestions: [] });
    }
    const [artData, trkData] = await Promise.all([
      dzJson('https://api.deezer.com/search/artist?q=' + encodeURIComponent(q) + '&limit=5'),
      dzJson('https://api.deezer.com/search/track?q=' + encodeURIComponent(q) + '&limit=6')
    ]);
    const suggestions = [];
    if (artData && Array.isArray(artData.data)) {
      for (const a of artData.data) {
        const name = (a.name || '').trim();
        if (name) suggestions.push({ type: 'artist', label: name, sub: 'Cantor / Banda', query: name });
      }
    }
    if (trkData && Array.isArray(trkData.data)) {
      for (const tr of trkData.data) {
        const title = (tr.title_short || tr.title || '').trim();
        const artist = (tr.artist && tr.artist.name || '').trim();
        if (title && artist) {
          suggestions.push({ type: 'song', label: title, sub: artist, query: title + ' ' + artist });
        }
      }
    }
    return jsonResponse({ suggestions: suggestions.slice(0, 10) });
  }

  async function handleTop() {
    if (memCache.has('top')) return jsonResponse({ results: memCache.get('top'), cached: true });
    const data = await dzJson('https://api.deezer.com/chart/0/tracks?limit=50');
    const results = dedupeTracks(
      (data && Array.isArray(data.data) ? data.data : []).map(t => mapTrack(t, '')).filter(Boolean),
      50
    );
    if (results.length) memCache.set('top', results);
    return jsonResponse({ results: results, cached: false });
  }

  const NATIONAL_PLAYLIST_QUERIES = {
    'rock': ['Rock Nacional', 'Clássicos do Rock Nacional', 'Rock Brasileiro'],
    'pop-rock': ['Pop Rock Nacional', 'Rock Nacional Anos 90 2000'],
    'alternativo': ['Indie Brasil', 'Rock Alternativo Nacional'],
    'hard-rock': ['Rock Nacional Pesado', 'Rock Brasileiro'],
    'heavy-metal': ['Metal Nacional Brasil', 'Heavy Metal Brasil'],
    'punk-rock': ['Punk Rock Nacional', 'Hardcore Nacional Brasil'],
    'pop': ['Pop Brasil', 'Pop Nacional', 'Top Brasil Pop'],
    'gospelreligioso': ['Gospel Brasil', 'Louvor e Adoração Brasil'],
    'gospel-religioso': ['Gospel Brasil', 'Louvor e Adoração Brasil'],
    'reggae': ['Reggae Nacional', 'Reggae Brasil'],
    'blues': ['Blues Brasil', 'Blues Nacional'],
    'jazz': ['Jazz Brasileiro', 'Instrumental Brasil'],
    'folk': ['Folk Brasil', 'MPB Folk'],
    'hip-hop': ['Rap Nacional', 'Hip Hop Brasil'],
    'soul': ['Soul Brasil', 'R&B Brasil'],
    'eletronica': ['Eletrônica Brasil', 'Alok Vintage Culture Brasil'],
    'country': ['Sertanejo Raiz', 'Country Brasil']
  };

  function getRegionMode(params) {
    const raw = String(params.get('region') || 'nacional').trim().toLowerCase();
    if (raw === 'internacional' || raw === 'international' || raw === 'intl' || raw === 'global') {
      return 'internacional';
    }
    return 'nacional';
  }

  async function fetchPlaylistTracksByQueries(queries, styleName, limit) {
    const collected = [];
    const seenPl = new Set();
    const plIds = [];
    for (const q of queries) {
      const data = await dzJson('https://api.deezer.com/search/playlist?q=' + encodeURIComponent(q) + '&limit=4');
      const list = data && Array.isArray(data.data) ? data.data : [];
      for (const pl of list) {
        if (pl && pl.id && !seenPl.has(pl.id)) {
          seenPl.add(pl.id);
          plIds.push(pl.id);
          if (plIds.length >= 3) break;
        }
      }
      if (plIds.length >= 3) break;
    }
    const pages = await Promise.all(
      plIds.map(pid => dzJson('https://api.deezer.com/playlist/' + pid + '/tracks?limit=40'))
    );
    for (const p of pages) {
      const tracks = p && Array.isArray(p.data) ? p.data : [];
      for (const tr of tracks) {
        const mapped = mapTrack(tr, styleName);
        if (mapped) collected.push(mapped);
      }
    }
    return dedupeTracks(collected, limit || 50);
  }

  async function handleStyle(params) {
    const name = (params.get('name') || params.get('slug') || 'Brasil').trim();
    const region = getRegionMode(params);
    const sSlug = slugify(name);
    const cacheKey = 'style:' + sSlug + ':' + region;
    if (memCache.has(cacheKey)) return jsonResponse({ results: memCache.get(cacheKey), region: region });

    const queries = region === 'nacional'
      ? (NATIONAL_PLAYLIST_QUERIES[sSlug] || [name + ' Nacional', name + ' Brasil'])
      : [name + ' Internacional', 'Best ' + name + ' Hits', 'Classic ' + name];

    let results = await fetchPlaylistTracksByQueries(queries, name, 50);
    if (results.length < 10) {
      const fallbackQ = region === 'nacional' ? (name + ' Brasil') : (name + ' International');
      const data = await dzJson('https://api.deezer.com/search/track?q=' + encodeURIComponent(fallbackQ) + '&limit=50&order=RANKING');
      const extra = (data && Array.isArray(data.data) ? data.data : []).map(t => mapTrack(t, name)).filter(Boolean);
      results = dedupeTracks([...results, ...extra], 50);
    }
    if (results.length) memCache.set(cacheKey, results);
    return jsonResponse({ results: results, region: region });
  }

  async function handleStyleArtists(params) {
    const name = (params.get('name') || params.get('slug') || 'Brasil').trim();
    const region = getRegionMode(params);
    const sSlug = slugify(name);
    const cacheKey = 'style-artists:' + sSlug + ':' + region;
    if (memCache.has(cacheKey)) return jsonResponse({ results: memCache.get(cacheKey), artists: memCache.get(cacheKey), region: region });

    const queries = region === 'nacional'
      ? (NATIONAL_PLAYLIST_QUERIES[sSlug] || [name + ' Nacional', name + ' Brasil'])
      : [name + ' Internacional', 'Best ' + name + ' Hits', 'Classic ' + name];

    const tracks = await fetchPlaylistTracksByQueries(queries, name, 80);
    const artistMap = new Map();
    for (const tr of tracks) {
      const aName = (tr.artist || '').trim();
      const aKey = slugify(aName);
      if (!aKey || aName === 'Artista não informado') continue;
      if (!artistMap.has(aKey)) {
        artistMap.set(aKey, { name: aName, slug: aKey, cover: tr.cover || '', picture: tr.cover || '', count: 1 });
      } else {
        artistMap.get(aKey).count++;
      }
    }

    let results = Array.from(artistMap.values()).sort((a, b) => b.count - a.count).slice(0, 40);
    if (results.length < 6) {
      const q = region === 'nacional' ? (name + ' Brasil') : name;
      const data = await dzJson('https://api.deezer.com/search/artist?q=' + encodeURIComponent(q) + '&limit=30');
      const extra = (data && Array.isArray(data.data) ? data.data : []).map(a => ({
        name: a.name || '',
        slug: slugify(a.name || ''),
        cover: a.picture_medium || a.picture || '',
        picture: a.picture_medium || a.picture || '',
        fans: Number(a.nb_fan) || 0
      })).filter(a => a.name);
      const seen = new Set(results.map(r => r.slug));
      for (const a of extra) {
        if (!seen.has(a.slug)) { seen.add(a.slug); results.push(a); }
      }
    }
    if (results.length) memCache.set(cacheKey, results);
    return jsonResponse({ results: results, artists: results, region: region });
  }

  async function handleArtistSongs(params) {
    const artist = (params.get('name') || params.get('artist') || params.get('q') || params.get('slug') || '').trim();
    if (!artist) return jsonResponse({ results: [] });
    const cacheKey = 'artist-songs:' + slugify(artist);
    if (memCache.has(cacheKey)) return jsonResponse({ results: memCache.get(cacheKey) });

    const artData = await dzJson('https://api.deezer.com/search/artist?q=' + encodeURIComponent(artist) + '&limit=5');
    const normTarget = slugify(artist);
    const list = artData && Array.isArray(artData.data) ? artData.data : [];
    const matched = list.find(a => slugify(a.name) === normTarget) || list[0];
    let items = [];
    if (matched && matched.id) {
      const top = await dzJson('https://api.deezer.com/artist/' + matched.id + '/top?limit=50');
      if (top && Array.isArray(top.data)) {
        items = top.data.map(t => mapTrack(t, '')).filter(Boolean);
      }
    }
    if (items.length < 10) {
      const fallback = await dzJson('https://api.deezer.com/search/track?q=' + encodeURIComponent(artist) + '&limit=40&order=RANKING');
      if (fallback && Array.isArray(fallback.data)) {
        items = [...items, ...fallback.data.map(t => mapTrack(t, '')).filter(Boolean)];
      }
    }
    const results = dedupeTracks(items, 50);
    if (results.length) memCache.set(cacheKey, results);
    return jsonResponse({ results: results });
  }

  async function handlePreview(params) {
    const title = (params.get('title') || '').trim();
    const artist = (params.get('artist') || '').trim();
    const q = (title + ' ' + (artist && artist !== 'Artista não informado' ? artist : '')).trim();
    if (!q) return jsonResponse({ preview: '' });
    const cacheKey = 'preview:' + slugify(q);
    if (memCache.has(cacheKey)) return jsonResponse(memCache.get(cacheKey));
    const data = await dzJson('https://api.deezer.com/search?q=' + encodeURIComponent(q) + '&limit=5');
    const list = data && Array.isArray(data.data) ? data.data : [];
    const hit = list.find(t => t && t.preview && String(t.preview).startsWith('http')) || null;
    const out = hit
      ? { preview: hit.preview, title: hit.title_short || hit.title || title, artist: (hit.artist && hit.artist.name) || artist }
      : { preview: '' };
    memCache.set(cacheKey, out);
    return jsonResponse(out);
  }

  async function handleBpm(params) {
    const title = (params.get('title') || '').trim();
    const artist = (params.get('artist') || '').trim();
    const q = (title + ' ' + artist).trim();
    if (!q) return jsonResponse({ bpm: 0, duration_sec: 0, duration_source: 'none', source: 'none' });

    const data = await dzJson('https://api.deezer.com/search?q=' + encodeURIComponent(q) + '&limit=3');
    const first = data && Array.isArray(data.data) && data.data[0];
    if (!first || !first.id) {
      return jsonResponse({ bpm: 0, duration_sec: 0, duration_source: 'none', source: 'none' });
    }
    const detail = await dzJson('https://api.deezer.com/track/' + first.id);
    const bpm = Math.round(Number(detail && detail.bpm) || 0);
    const dur = Math.round(Number((detail && detail.duration) || first.duration) || 0);
    return jsonResponse({
      bpm: bpm >= 40 && bpm <= 240 ? bpm : 0,
      duration_sec: dur,
      duration_source: dur > 0 ? 'deezer' : 'none',
      source: bpm >= 40 && bpm <= 240 ? 'deezer' : 'none'
    });
  }

  function isValidArtUrl(u) {
    const s = String(u || '').trim();
    if (!s || !/^https?:\/\//i.test(s)) return false;
    if (s.includes('d41d8cd98f00b204e9800998ecf8427e')) return false;
    if (/\/images\/(?:artist|cover)\/\//.test(s)) return false;
    return true;
  }

  function getArtistCandidates(artist) {
    const generic = new Set(['', 'artista', 'importado', 'online', 'desconhecido', 'sem artista', 'outros', 'dominio-publico']);
    const base = String(artist || '').replace(/\s*[\(\[][^)\]]*[\)\]]\s*/g, ' ').replace(/\s+/g, ' ').trim();
    if (!base || generic.has(slugify(base))) return [];
    const list = [];
    const add = (v) => {
      const clean = String(v || '').trim();
      const sl = slugify(clean);
      if (clean.length >= 2 && sl && !generic.has(sl) && !list.some(x => slugify(x) === sl)) list.push(clean);
    };
    add(base);
    const noFeat = base.split(/\s+(?:part\.?|feat\.?|ft\.?|participa[cç][aã]o|com)/i)[0];
    add(noFeat);
    add(noFeat.split(/\s*(?:,|\/|;|\sx\s)\s*/i)[0]);
    return list;
  }

  async function findOfficialArtistCover(artist) {
    const cands = getArtistCandidates(artist);
    for (const cand of cands) {
      const ck = 'art-cov:' + slugify(cand);
      if (memCache.has(ck)) {
        const cached = memCache.get(ck);
        if (isValidArtUrl(cached)) return cached;
        continue;
      }
      let url = '';
      const aData = await dzJson('https://api.deezer.com/search/artist?q=' + encodeURIComponent(cand) + '&limit=5');
      const aList = aData && Array.isArray(aData.data) ? aData.data : [];
      const targetSlug = slugify(cand);
      const exact = aList.find(a => a && slugify(a.name) === targetSlug);
      const ordered = exact ? [exact, ...aList.filter(a => a !== exact)] : aList;
      for (const a of ordered) {
        const pic = a && (a.picture_medium || a.picture_big || a.picture_xl || a.picture);
        if (isValidArtUrl(pic)) { url = pic; break; }
      }
      if (!url) {
        const tData = await dzJson('https://api.deezer.com/search/track?q=' + encodeURIComponent('artist:"' + cand + '"') + '&limit=3');
        const tList = tData && Array.isArray(tData.data) ? tData.data : [];
        for (const tr of tList) {
          const pic = tr && tr.artist && (tr.artist.picture_medium || tr.artist.picture_big || tr.artist.picture);
          if (isValidArtUrl(pic)) { url = pic; break; }
        }
        if (!url) {
          for (const tr of tList) {
            const cov = tr && tr.album && (tr.album.cover_medium || tr.album.cover_big || tr.album.cover);
            if (isValidArtUrl(cov)) { url = cov; break; }
          }
        }
      }
      memCache.set(ck, url);
      if (isValidArtUrl(url)) return url;
    }
    return '';
  }

  async function handleCoverLookup(title, artist) {
    const cleanTitle = String(title || '').replace(/\s*[\(\[][^)\]]*[\)\]]\s*/g, ' ').replace(/\s+/g, ' ').trim();
    const cleanArtist = String(artist || '').trim();
    const q = (cleanArtist + ' ' + cleanTitle).trim();
    if (q) {
      const data = await dzJson('https://api.deezer.com/search/track?q=' + encodeURIComponent(q) + '&limit=3');
      const list = data && Array.isArray(data.data) ? data.data : [];
      for (const tr of list) {
        const cov = tr && tr.album && (tr.album.cover_medium || tr.album.cover_big || tr.album.cover);
        if (isValidArtUrl(cov)) return cov;
      }
      for (const tr of list) {
        const pic = tr && tr.artist && (tr.artist.picture_medium || tr.artist.picture_big || tr.artist.picture);
        if (isValidArtUrl(pic)) return pic;
      }
    }
    if (cleanArtist) {
      return await findOfficialArtistCover(cleanArtist);
    }
    return '';
  }

  async function handleSetlistArt(params) {
    const rawSongs = (params.get('songs') || '').trim();
    const rawArtists = (params.get('artists') || '').trim();
    const songs = rawSongs
      ? rawSongs.split('||').map(pair => {
          const parts = pair.split('::');
          return { title: (parts[0] || '').trim(), artist: (parts[1] || '').trim() };
        }).filter(x => x.title || x.artist)
      : [];
    const artists = rawArtists ? rawArtists.split(',').map(a => a.trim()).filter(Boolean) : [];
    const images = [];
    const seen = new Set();

    await Promise.all(songs.slice(0, 8).map(async (sg) => {
      const url = await handleCoverLookup(sg.title, sg.artist);
      if (isValidArtUrl(url) && !seen.has(url)) {
        seen.add(url);
        images.push({ name: sg.title || sg.artist, artist: sg.artist, url });
      }
    }));

    if (images.length < 3 && artists.length) {
      await Promise.all(artists.slice(0, 4).map(async (artName) => {
        const url = await findOfficialArtistCover(artName);
        if (isValidArtUrl(url) && !seen.has(url)) {
          seen.add(url);
          images.push({ name: artName, artist: artName, url });
        }
      }));
    }
    return jsonResponse({ images: images.slice(0, 8) });
  }

  async function handleSearchCovers(init) {
    let items = [];
    try {
      const body = init && init.body ? JSON.parse(init.body) : {};
      items = Array.isArray(body.items) ? body.items : [];
    } catch (e) {}
    const covers = {};
    await Promise.all(items.slice(0, 12).map(async (it) => {
      const key = it.key || (slugify(it.title) + '|' + slugify(it.artist));
      const url = await handleCoverLookup(it.title, it.artist);
      if (url) covers[key] = url;
    }));
    return jsonResponse({ covers: covers });
  }

  async function handleArtistCovers(init) {
    let artists = [];
    try {
      const body = init && init.body ? JSON.parse(init.body) : {};
      artists = Array.isArray(body.artists) ? body.artists : [];
    } catch (e) {}
    const covers = {};
    await Promise.all(artists.slice(0, 12).map(async (name) => {
      const data = await dzJson('https://api.deezer.com/search/artist?q=' + encodeURIComponent(name) + '&limit=1');
      const a = data && Array.isArray(data.data) && data.data[0];
      if (a && (a.picture_medium || a.picture)) {
        covers[name] = a.picture_medium || a.picture;
      }
    }));
    return jsonResponse({ covers: covers });
  }

  async function handleStyleCovers(params) {
    const raw = (params.get('styles') || '').trim();
    const list = raw ? raw.split('||').map(s => s.trim()).filter(Boolean) : [];
    const covers = {};
    await Promise.all(list.slice(0, 16).map(async (stName) => {
      const ck = 'style-cov:' + slugify(stName);
      if (memCache.has(ck)) {
        covers[stName] = memCache.get(ck);
        return;
      }
      const q = (stName.split('/')[0] || stName).trim();
      const data = await dzJson('https://api.deezer.com/search/playlist?q=' + encodeURIComponent(q + ' brasil') + '&limit=3');
      let url = '';
      if (data && Array.isArray(data.data)) {
        for (const pl of data.data) {
          const pic = pl && (pl.picture_medium || pl.picture_big || pl.picture);
          if (pic && /^https?:\/\//i.test(pic)) {
            url = pic;
            break;
          }
        }
      }
      if (!url) {
        const tData = await dzJson('https://api.deezer.com/search?q=' + encodeURIComponent(q) + '&limit=3&order=RANKING');
        const tr = tData && Array.isArray(tData.data) && tData.data[0];
        url = (tr && tr.album && (tr.album.cover_medium || tr.album.cover)) || (tr && tr.artist && tr.artist.picture_medium) || '';
      }
      if (url) {
        memCache.set(ck, url);
        covers[stName] = url;
      }
    }));
    return jsonResponse({ covers: covers });
  }

  window.fetch = async function (input, init) {
    const rawUrl = typeof input === 'string' ? input : (input && input.url ? input.url : '');
    let parsed;
    try {
      parsed = new URL(rawUrl, location.origin);
    } catch (e) {
      return origFetch(input, init);
    }

    if (parsed.origin === location.origin && parsed.pathname.startsWith('/api/')) {
      const p = parsed.pathname;
      const qs = parsed.searchParams;
      if (p === '/api/health') return jsonResponse({ status: 'ok', native: true });
      if (p === '/api/version') return jsonResponse({ version: 'native-1.0', build: 'native' });
      if (p === '/api/google/config') {
        return jsonResponse({ configured: true, client_id: '', offline_refresh: false, native_google: true });
      }
      if (p === '/api/search') return handleSearch(qs);
      if (p === '/api/suggest') return handleSuggest(qs);
      if (p === '/api/top') return handleTop();
      if (p === '/api/styles') return jsonResponse({ styles: ALL_STYLES });
      if (p === '/api/style') return handleStyle(qs);
      if (p === '/api/style-artists') return handleStyleArtists(qs);
      if (p === '/api/artist-songs') return handleArtistSongs(qs);
      if (p === '/api/bpm') return handleBpm(qs);
      if (p === '/api/preview') return handlePreview(qs);
      if (p === '/api/search-covers') return handleSearchCovers(init);
      if (p === '/api/artist-covers') return handleArtistCovers(init);
      if (p === '/api/style-covers') return handleStyleCovers(qs);
      if (p === '/api/setlist-art') {
        return handleSetlistArt(qs);
      }
    }

    return origFetch(input, init);
  };
})();

/* Suporte nativo para exportar/baixar arquivos (blob:/data:) e compartilhar (navigator.share) no Android */
(function () {
  'use strict';

  function blobToBase64(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const res = String(reader.result || '');
        const idx = res.indexOf(',');
        resolve(idx >= 0 ? res.slice(idx + 1) : res);
      };
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  }

  // Intercepta <a download="..."> com blob: ou data: para salvar direto em Downloads/CifraMaster
  const origAnchorClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    const href = this.getAttribute('href') || '';
    const dl = this.getAttribute('download');
    const plugin = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.NativeGoogleAuth;
    if (plugin && plugin.saveFile && dl !== null && (href.startsWith('blob:') || href.startsWith('data:'))) {
      const filename = dl || 'ciframaster-backup.json';
      window.fetch(href)
        .then(r => r.blob())
        .then(async (blob) => {
          const b64 = await blobToBase64(blob);
          await plugin.saveFile({
            filename: filename,
            mimeType: blob.type || 'application/octet-stream',
            base64: b64
          });
        })
        .catch(() => {});
      return;
    }
    return origAnchorClick.apply(this, arguments);
  };

  // Polyfill navigator.share para abrir o menu nativo de compartilhamento do Android
  navigator.share = async function (data) {
    const plugin = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.NativeGoogleAuth;
    if (!plugin || !plugin.shareContent) {
      throw new Error('Share indisponível');
    }
    const payload = {
      title: (data && data.title) || 'CifraMaster',
      text: (data && data.text) || '',
      url: (data && data.url) || ''
    };
    if (data && Array.isArray(data.files) && data.files.length > 0) {
      const f = data.files[0];
      payload.filename = f.name || 'cifra.txt';
      payload.mimeType = f.type || 'text/plain';
      payload.base64 = await blobToBase64(f);
    }
    return plugin.shareContent(payload);
  };
  navigator.canShare = function () { return true; };
})();

/* Suporte nativo para window.print() -> Imprimir / Salvar PDF (1 e 2 colunas) no Android */
(function () {
  'use strict';
  const origPrint = window.print ? window.print.bind(window) : null;
  window.print = function () {
    const plugin = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.NativeGoogleAuth;
    if (plugin && plugin.printWebView) {
      plugin.printWebView({ title: document.title || 'CifraMaster' }).catch(() => {});
      return;
    }
    if (origPrint) origPrint();
  };
})();
