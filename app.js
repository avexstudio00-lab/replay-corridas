/* Replay de Corridas — protótipo
 * Mapa (MapLibre) renderizado fora da tela em 540x960 @2x = 1080x1920.
 * A cada quadro o mapa é copiado para o canvas #stage e os overlays
 * (carro, cards, faturamento) são desenhados por cima. O vídeo é gravado
 * do próprio #stage com MediaRecorder.
 */
(function () {
  'use strict';

  const W = 1080, H = 1920;
  const { CAR_TYPES, CAR_COLORS, drawCar, roundRect } = window.Cars;

  const BASES = {
    dark: 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json',
    light: 'https://basemaps.cartocdn.com/gl/positron-gl-style/style.json',
    voyager: 'https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json',
  };
  // Estilos de mapa: base CARTO + recoloração opcional
  const MAP_STYLES = {
    dark: { label: 'Escuro', base: 'dark', sw: ['#111214', '#3b3e44'] },
    light: { label: 'Claro', base: 'light', sw: ['#f3f3f1', '#c9cacc'] },
    voyager: { label: 'Colorido', base: 'voyager', sw: ['#f4f1ea', '#8fc1e3'] },
    navy: { label: 'Azul noite', base: 'dark', sw: ['#0a1628', '#2a4a75'],
      c: { bg: '#0a1628', water: '#050d1a', land: '#0d1c33', road: '#2f5384', minor: '#1b3355', building: '#13243d', label: '#8fa8c8' } },
    purple: { label: 'Roxo', base: 'dark', sw: ['#160f24', '#563a85'],
      c: { bg: '#160f24', water: '#0b0614', land: '#1c1330', road: '#563a85', minor: '#33244f', building: '#22183a', label: '#bba6de' } },
    forest: { label: 'Verde', base: 'dark', sw: ['#0d1a14', '#2d5a45'],
      c: { bg: '#0d1a14', water: '#06110c', land: '#10221a', road: '#336a51', minor: '#1d3b2e', building: '#163024', label: '#94c2ac' } },
    graphite: { label: 'Grafite', base: 'dark', sw: ['#24272c', '#555a63'],
      c: { bg: '#24272c', water: '#16181b', land: '#2a2d33', road: '#555a63', minor: '#3b3f46', building: '#30343a', label: '#a7adb7' } },
    wine: { label: 'Vinho', base: 'dark', sw: ['#1e0c12', '#6b2a3c'],
      c: { bg: '#1e0c12', water: '#120509', land: '#241017', road: '#6b2a3c', minor: '#3f1a25', building: '#2c131c', label: '#d6a3b2' } },
  };
  const ROUTE_COLORS = [
    { id: 'verde', hex: '#22e58b', label: 'Verde' },
    { id: 'amarelo', hex: '#ffd400', label: 'Amarelo' },
    { id: 'azul', hex: '#2f9bff', label: 'Azul' },
    { id: 'rosa', hex: '#ff4fa3', label: 'Rosa' },
    { id: 'laranja', hex: '#ff8a1f', label: 'Laranja' },
    { id: 'vermelho', hex: '#ff3b3b', label: 'Vermelho' },
    { id: 'roxo', hex: '#a66bff', label: 'Roxo' },
    { id: 'branco', hex: '#ffffff', label: 'Branco' },
  ];
  const GREEN = '#22e58b';
  const routeColor = () => (ROUTE_COLORS.find((c) => c.id === state.routeColor) || ROUTE_COLORS[0]).hex;
  const mapPreset = () => MAP_STYLES[state.mapStyle] || MAP_STYLES.dark;
  const isLightMap = () => mapPreset().base !== 'dark';

  const CATEGORIES = {
    uber: ['UberX', 'Comfort', 'Black', 'Flash', 'Moto'],
    '99': ['99Pop', '99 Plus', '99Comfort', '99Entrega', '99Moto'],
  };

  // ---------- Exemplo inicial ----------
  const EXAMPLE = {
    car: { type: 'sedan', color: 'prata' },
    title: '',
    mapStyle: 'dark',
    routeColor: 'verde',
    voice: 'none',
    speed: '1',
    rides: [
      {
        time: '09:12', app: 'uber', category: 'Comfort', value: '76,87',
        origin: { label: 'Alphaville, Barueri', short: 'Alphaville', lat: -23.4987, lon: -46.8487 },
        dest: { label: 'Vila Olímpia, São Paulo', short: 'Vila Olímpia', lat: -23.5955, lon: -46.6866 },
        caption: 'Acompanha. Saí de Alphaville', km: '', min: '',
      },
      {
        time: '10:39', app: '99', category: '99 Plus', value: '16,60',
        origin: { label: 'Cidade Monções, São Paulo', short: 'Cidade Monções', lat: -23.6075, lon: -46.6935 },
        dest: { label: 'Santo Amaro, São Paulo', short: 'Santo Amaro', lat: -23.6489, lon: -46.7093 },
        caption: 'Chegou a hora de abrir o caixa', km: '', min: '',
      },
      {
        time: '11:24', app: 'uber', category: 'UberX', value: '15,38',
        origin: { label: 'Santo Amaro, São Paulo', short: 'Santo Amaro', lat: -23.6489, lon: -46.7093 },
        dest: { label: 'Brooklin, São Paulo', short: 'Brooklin', lat: -23.6125, lon: -46.6890 },
        caption: 'Pro Brooklin por R$ 15,38', km: '', min: '',
      },
    ],
  };

  // ---------- Estado ----------
  const STORE_KEY = 'replay-corridas:v1';
  function loadState() {
    try {
      const s = JSON.parse(localStorage.getItem(STORE_KEY));
      if (s && Array.isArray(s.rides)) {
        if (!s.mapStyle) s.mapStyle = s.theme === 'light' ? 'light' : 'dark';
        if (!s.routeColor) s.routeColor = 'verde';
        if (!s.voice) s.voice = 'none';
        return s;
      }
    } catch (e) { /* sem storage */ }
    return JSON.parse(JSON.stringify(EXAMPLE));
  }
  function saveState() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) { /* ignora */ }
  }
  let state = loadState();

  // ---------- Utilidades ----------
  const $ = (id) => document.getElementById(id);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const easeOut = (t) => 1 - Math.pow(1 - t, 3);
  const parseMoney = (s) => {
    const n = parseFloat(String(s || '').replace(/[^\d,.-]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'));
    return isFinite(n) ? n : 0;
  };
  const brl = (n) => 'R$ ' + n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const rad = (d) => (d * Math.PI) / 180;
  const deg = (r) => (r * 180) / Math.PI;
  function angDiff(a, b) { return ((b - a + 540) % 360) - 180; }
  function lerpAng(a, b, t) { return a + angDiff(a, b) * t; }
  function hav(a, b) {
    const R = 6371000;
    const dLat = rad(b[1] - a[1]), dLon = rad(b[0] - a[0]);
    const s = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(s));
  }
  function bearing(a, b) {
    const y = Math.sin(rad(b[0] - a[0])) * Math.cos(rad(b[1]));
    const x = Math.cos(rad(a[1])) * Math.sin(rad(b[1])) - Math.sin(rad(a[1])) * Math.cos(rad(b[1])) * Math.cos(rad(b[0] - a[0]));
    return (deg(Math.atan2(y, x)) + 360) % 360;
  }
  function minutes(hhmm) {
    const m = /^(\d{1,2}):(\d{2})/.exec(hhmm || '');
    return m ? +m[1] * 60 + +m[2] : null;
  }
  function placeOk(p) { return p && isFinite(p.lat) && isFinite(p.lon); }

  // ---------- Rotas ----------
  const routeCache = {};
  function routeKey(o, d) { return [o.lon, o.lat, d.lon, d.lat].map((v) => (+v).toFixed(5)).join(','); }

  function buildPath(coords) {
    const cum = [0];
    for (let i = 1; i < coords.length; i++) cum.push(cum[i - 1] + hav(coords[i - 1], coords[i]));
    return { coords, cum, len: cum[cum.length - 1] || 1 };
  }
  function pointAt(path, d) {
    const { coords, cum } = path;
    d = clamp(d, 0, path.len);
    let lo = 0, hi = cum.length - 1;
    while (lo < hi - 1) { const m = (lo + hi) >> 1; if (cum[m] <= d) lo = m; else hi = m; }
    const seg = cum[hi] - cum[lo] || 1;
    const t = (d - cum[lo]) / seg;
    return [lerp(coords[lo][0], coords[hi][0], t), lerp(coords[lo][1], coords[hi][1], t)];
  }
  function headingAt(path, d, win) {
    const a = pointAt(path, d - win), b = pointAt(path, d + win);
    if (a[0] === b[0] && a[1] === b[1]) return null;
    return bearing(a, b);
  }

  async function fetchRoute(o, d) {
    const key = routeKey(o, d);
    if (routeCache[key]) return routeCache[key];
    try {
      const cached = JSON.parse(localStorage.getItem('rc-route2:' + key));
      if (cached) { const pth = buildPath(cached.coords); pth.duration = cached.duration; return (routeCache[key] = pth); }
    } catch (e) { /* ignora */ }
    let coords, duration = null;
    try {
      const url = `https://router.project-osrm.org/route/v1/driving/${o.lon},${o.lat};${d.lon},${d.lat}?overview=full&geometries=geojson`;
      const res = await fetch(url);
      const js = await res.json();
      coords = js.routes[0].geometry.coordinates;
      duration = js.routes[0].duration;
      try { localStorage.setItem('rc-route2:' + key, JSON.stringify({ coords, duration })); } catch (e) { /* cheio */ }
    } catch (e) {
      console.warn('Rota indisponível, usando linha reta', e);
      coords = [];
      for (let i = 0; i <= 20; i++) coords.push([lerp(o.lon, d.lon, i / 20), lerp(o.lat, d.lat, i / 20)]);
    }
    const pth = buildPath(coords);
    pth.duration = duration != null ? duration : (pth.len / 1000) * 120; // ~30 km/h se sem rota
    return (routeCache[key] = pth);
  }

  // ---------- Mapa ----------
  // O mapa fica visível dentro da prévia (por baixo do canvas de overlays).
  // Na exportação, cada quadro do mapa é copiado para o canvas e gravado.
  const PAD_BOTTOM = 230; // empurra o carro para cima, deixando espaço para os cards
  let mapError = null;
  let map;
  try {
    map = new maplibregl.Map({
      container: 'map',
      style: BASES[mapPreset().base],
      center: [-46.66, -23.58],
      zoom: 11,
      pitch: 0,
      pixelRatio: 2,
      preserveDrawingBuffer: true,
      canvasContextAttributes: { preserveDrawingBuffer: true },
      interactive: false,
      attributionControl: false,
      fadeDuration: 0,
    });
    map.setPadding({ top: 0, left: 0, right: 0, bottom: PAD_BOTTOM });
  } catch (e) {
    mapError = 'Não foi possível iniciar o mapa neste navegador (WebGL indisponível). Tente no Chrome ou Safari atualizado, fora do navegador interno do Instagram/WhatsApp.';
    console.error(e);
  }
  let styleReady = false;
  const EMPTY = { type: 'FeatureCollection', features: [] };

  function fitMapToBox() {
    const box = document.querySelector('.stage-box');
    const el = $('map');
    if (!box || !el) return;
    el.style.transform = `scale(${box.clientWidth / 540})`;
  }
  window.addEventListener('resize', fitMapToBox);
  if (window.ResizeObserver) new ResizeObserver(fitMapToBox).observe(document.querySelector('.stage-box'));
  fitMapToBox();

  function setP(id, prop, val) { try { map.setPaintProperty(id, prop, val); } catch (e) { /* camada sem a propriedade */ } }

  // Recolore o estilo base conforme a paleta escolhida
  function applyMapColors() {
    const c = mapPreset().c;
    if (!c) return;
    const layers = (map.getStyle().layers || []);
    layers.forEach((l) => {
      const id = l.id.toLowerCase();
      if (l.type === 'background') setP(l.id, 'background-color', c.bg);
      else if (l.type === 'fill') {
        if (id.includes('water')) setP(l.id, 'fill-color', c.water);
        else if (id.includes('building')) { setP(l.id, 'fill-color', c.building); setP(l.id, 'fill-outline-color', c.building); }
        else setP(l.id, 'fill-color', c.land);
      } else if (l.type === 'line') {
        if (id.includes('water') || id.includes('river')) setP(l.id, 'line-color', c.water);
        else if (id.includes('case') || id.includes('casing')) setP(l.id, 'line-color', c.bg);
        else if (/road|bridge|tunnel|highway|street/.test(id)) setP(l.id, 'line-color', /minor|service|path|track|street|sec|link|ramp/.test(id) ? c.minor : c.road);
        else if (id.includes('boundary') || id.includes('admin')) setP(l.id, 'line-color', c.minor);
      } else if (l.type === 'symbol') {
        setP(l.id, 'text-color', c.label);
        setP(l.id, 'text-halo-color', c.bg);
      }
    });
  }

  function addLayers() {
    applyMapColors();
    if (!map.getSource('routes')) map.addSource('routes', { type: 'geojson', data: EMPTY });
    if (!map.getSource('cur')) map.addSource('cur', { type: 'geojson', data: EMPTY, lineMetrics: true });
    const color = routeColor();
    map.addLayer({ id: 'routes-done', type: 'line', source: 'routes', layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': color, 'line-width': 3.5, 'line-opacity': 0.55 }, filter: ['<', ['get', 'i'], -1] });
    map.addLayer({ id: 'cur-bg', type: 'line', source: 'cur', layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': isLightMap() ? '#0b0d10' : '#ffffff', 'line-width': 5, 'line-opacity': 0.16 } });
    map.addLayer({ id: 'cur-glow', type: 'line', source: 'cur', layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-width': 16, 'line-blur': 10, 'line-opacity': 0.55, 'line-gradient': gradient(0, color) } });
    map.addLayer({ id: 'cur-line', type: 'line', source: 'cur', layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-width': 6, 'line-gradient': gradient(0, color) } });
    lastFilterN = null; lastCurIdx = null; lastProg = null;
    refreshRouteSources();
  }
  function setRouteColor() {
    if (!styleReady) return;
    setP('routes-done', 'line-color', routeColor());
    lastProg = null;
    requestFrame();
  }
  function gradient(p, color) {
    return ['step', ['line-progress'], color, Math.max(0.0001, Math.min(0.9999, p)), 'rgba(0,0,0,0)'];
  }

  if (map) {
    map.on('style.load', () => {
      styleReady = true;
      addLayers();
      requestFrame();
    });
    map.on('render', composite);
    map.on('error', (e) => console.warn('Mapa:', e && e.error ? e.error.message : e));
    map.getCanvas().addEventListener('webglcontextlost', () => { mapError = 'O mapa perdeu o contexto gráfico. Recarregue a página.'; composite(); });
    setTimeout(() => {
      if (!styleReady && !mapError) { mapError = 'O mapa não carregou. Verifique a internet e recarregue a página.'; composite(); }
    }, 20000);
  }

  // ---------- Narração (vozes Piper no navegador) ----------
  let actx = null;
  let sources = [];
  const narrCache = new Map(); // "voz|texto" -> { pcm, sampleRate }
  // iPhone: com a chave de silencioso ligada o Safari corta o Web Audio.
  // Pedir sessão de "reprodução" e tocar um <audio> mudo destrava o som.
  let unlockEl = null;
  function silentWavUrl() {
    const sr = 8000, n = sr / 2, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
    const w = (o, str) => { for (let i = 0; i < str.length; i++) v.setUint8(o + i, str.charCodeAt(i)); };
    w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
    w(36, 'data'); v.setUint32(40, n * 2, true);
    return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
  }
  function unlockAudio() {
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* sem suporte */ }
    try {
      if (!unlockEl) {
        unlockEl = document.createElement('audio');
        unlockEl.setAttribute('playsinline', '');
        unlockEl.setAttribute('webkit-playsinline', '');
        unlockEl.loop = true;
        unlockEl.src = silentWavUrl();
      }
      const pr = unlockEl.play();
      if (pr && pr.catch) pr.catch(() => {});
    } catch (e) { /* ignora */ }
  }
  function audioCtx() {
    unlockAudio();
    if (!actx) { const AC = window.AudioContext || window.webkitAudioContext; if (AC) actx = new AC(); }
    if (actx && actx.state !== 'running') { try { actx.resume(); } catch (e) { /* ignora */ } }
    return actx;
  }
  function waitVoiceLib() {
    if (window.Voice) return Promise.resolve(window.Voice);
    return new Promise((res, rej) => {
      const to = setTimeout(() => rej(new Error('motor de voz não carregou')), 20000);
      window.addEventListener('voice-ready', () => { clearTimeout(to); res(window.Voice); }, { once: true });
    });
  }
  async function synthCached(text, voice, onProgress) {
    const key = voice + '|' + text;
    if (!narrCache.has(key)) {
      const V = await waitVoiceLib();
      narrCache.set(key, await V.synth(text, voice, { onProgress }));
    }
    return narrCache.get(key);
  }
  function toBuffer(o) {
    const ctx = audioCtx();
    if (!ctx) return null;
    const buf = ctx.createBuffer(1, o.pcm.length, o.sampleRate);
    buf.copyToChannel(o.pcm, 0);
    return buf;
  }
  async function narrate(list) {
    const todo = list.filter((r) => (r.ride.caption || '').trim());
    for (let k = 0; k < todo.length; k++) {
      const r = todo[k];
      showLoading(`Gerando narração ${k + 1}/${todo.length}…`);
      const o = await synthCached(r.ride.caption.trim(), state.voice, (p) => showLoading(`Baixando a voz (só na primeira vez)… ${Math.round(p * 100)}%`));
      r.audio = toBuffer(o);
    }
    list.forEach((r) => { if (!(r.ride.caption || '').trim()) r.audio = null; });
  }
  function stopNarration() {
    sources.forEach((s) => { try { s.stop(); } catch (e) { /* já parou */ } });
    sources = [];
  }
  function startNarration(fromT, dest) {
    stopNarration();
    const ctx = audioCtx();
    if (!ctx || !prepared) return;
    const now = ctx.currentTime + 0.03;
    prepared.rides.forEach((r) => {
      if (!r.audio) return;
      const st = r.narrStart, en = st + r.audio.duration;
      if (en <= fromT) return;
      const src = ctx.createBufferSource();
      src.buffer = r.audio;
      src.connect(ctx.destination);
      if (dest) src.connect(dest);
      if (st >= fromT) src.start(now + (st - fromT)); else src.start(now, fromT - st);
      sources.push(src);
    });
  }

  // ---------- Timeline ----------
  let prepared = null; // { rides:[{ride,path,...}], segs, total, overview }
  let preparing = null;
  let dirty = true;

  const SEG = { intro: 2.6, move: 1.5, finish: 1.9, outro: 4.2 };

  async function prepare() {
    if (!dirty && prepared) return prepared;
    if (preparing) return preparing;
    preparing = (async () => {
      showLoading('Calculando rotas…');
      const list = [];
      for (const ride of state.rides) {
        if (!placeOk(ride.origin) || !placeOk(ride.dest)) continue;
        const path = await fetchRoute(ride.origin, ride.dest);
        const kmIn = parseMoney(ride.km), minIn = parseMoney(ride.min);
        list.push({
          ride, path, value: parseMoney(ride.value),
          km: kmIn > 0 ? kmIn : path.len / 1000,
          min: minIn > 0 ? minIn : Math.max(1, Math.round(path.duration / 60)),
          autoKm: path.len / 1000, autoMin: Math.max(1, Math.round(path.duration / 60)),
        });
      }
      if (state.voice && state.voice !== 'none') {
        try { await narrate(list); }
        catch (e) { console.error(e); alert('Não foi possível gerar a narração: ' + e.message + '\nO vídeo segue sem voz.'); list.forEach((r) => (r.audio = null)); }
      } else list.forEach((r) => (r.audio = null));
      const speed = parseFloat(state.speed) || 1;
      const segs = [];
      let t = 0;
      const push = (kind, dur, i) => { segs.push({ kind, t0: t, t1: t + dur, i }); t += dur; };
      push('intro', SEG.intro);
      let acc = 0, accKm = 0, accMin = 0;
      list.forEach((r, i) => {
        r.before = acc; acc += r.value; r.after = acc;
        r.kmBefore = accKm; accKm += r.km; r.kmAfter = accKm;
        r.minBefore = accMin; accMin += r.min; r.minAfter = accMin;
        const moveDur = SEG.move * (i === 0 ? 1.2 : 1);
        r.narrStart = t + moveDur * 0.6; // a legenda aparece em 60% do deslocamento
        push('move', moveDur, i);
        const km = r.path.len / 1000;
        let driveDur = clamp(3.2 + km * 0.32, 3.8, 9) * speed;
        if (r.audio) driveDur = Math.max(driveDur, r.audio.duration - moveDur * 0.4 + 0.5);
        push('drive', driveDur, i);
        push('finish', SEG.finish, i);
      });
      push('outro', SEG.outro);

      const all = list.flatMap((r) => r.path.coords);
      let overview = { center: [-46.66, -23.58], zoom: 11, bearing: 0, pitch: 0 };
      if (all.length) {
        const b = new maplibregl.LngLatBounds(all[0], all[0]);
        all.forEach((c) => b.extend(c));
        const cam = map.cameraForBounds(b, { padding: { top: 140, bottom: 120, left: 50, right: 50 } });
        if (cam) overview = { center: cam.center.toArray ? cam.center.toArray() : [cam.center.lng, cam.center.lat], zoom: Math.min(cam.zoom, 14), bearing: 0, pitch: 0 };
      }
      prepared = { rides: list, segs, total: t, overview, sum: acc, sumKm: accKm, sumMin: accMin };
      dirty = false;
      lastFilterN = null; lastCurIdx = null;
      refreshRouteSources();
      hideLoading();
      updateTotals();
      refreshAutoHints();
      return prepared;
    })();
    try { return await preparing; } finally { preparing = null; }
  }

  function refreshRouteSources() {
    if (!styleReady || !prepared) return;
    const src = map.getSource('routes');
    if (src) src.setData({ type: 'FeatureCollection', features: prepared.rides.map((r, i) => ({ type: 'Feature', properties: { i }, geometry: { type: 'LineString', coordinates: r.path.coords } })) });
  }

  const DRIVE = { zoom: 15.3, pitch: 52 };

  function driveCam(r, d) {
    const p = pointAt(r.path, d);
    const hb = headingAt(r.path, d, 350);
    return { center: p, zoom: DRIVE.zoom, pitch: DRIVE.pitch, bearing: hb == null ? 0 : hb };
  }
  function carHeading(r, d, fallback) {
    const h = headingAt(r.path, d, 22);
    return h == null ? fallback : h;
  }
  function lerpCam(a, b, t, dip) {
    const z = lerp(a.zoom, b.zoom, t) - (dip ? Math.sin(Math.PI * t) * dip : 0);
    return { center: [lerp(a.center[0], b.center[0], t), lerp(a.center[1], b.center[1], t)], zoom: z, pitch: lerp(a.pitch, b.pitch, t), bearing: lerpAng(a.bearing, b.bearing, t) };
  }

  // Calcula tudo que aparece no instante t
  function sceneAt(t) {
    const P = prepared;
    const sc = { km: 0, min: 0, t, cam: null, car: null, card: null, finish: null, intro: 0, outro: 0, caption: null, done: 0, revenue: 0, count: 0, curIdx: -1, prog: 0, showAll: false };
    if (!P) return sc;
    t = clamp(t, 0, P.total);
    const seg = P.segs.find((s) => t >= s.t0 && t < s.t1) || P.segs[P.segs.length - 1];
    const lt = clamp((t - seg.t0) / (seg.t1 - seg.t0), 0, 1);
    const n = P.rides.length;
    const R = P.rides[seg.i];

    if (seg.kind === 'intro') {
      sc.cam = { ...P.overview };
      sc.intro = Math.max(lt, 0.0001);
      sc.showAll = true;
    } else if (seg.kind === 'move') {
      const i = seg.i;
      const startCam = driveCam(R, 0);
      let fromCam, fromPt, fromH;
      if (i === 0) { fromCam = P.overview; }
      else {
        const prev = P.rides[i - 1];
        fromCam = driveCam(prev, prev.path.len);
        fromPt = pointAt(prev.path, prev.path.len);
        fromH = carHeading(prev, prev.path.len, 0);
      }
      const e = easeInOut(lt);
      const far = hav(fromCam.center, startCam.center);
      sc.cam = lerpCam(fromCam, startCam, e, i === 0 ? 0 : clamp(far / 2500, 0, 2.5));
      const toPt = pointAt(R.path, 0);
      const toH = carHeading(R, 0, 0);
      if (i === 0) {
        if (lt > 0.55) sc.car = { at: toPt, heading: toH, alpha: clamp((lt - 0.55) / 0.3, 0, 1) };
      } else {
        sc.car = { at: [lerp(fromPt[0], toPt[0], e), lerp(fromPt[1], toPt[1], e)], heading: lerpAng(fromH, toH, e), alpha: 1 };
      }
      sc.done = i; sc.count = i; sc.revenue = R.before; sc.km = R.kmBefore; sc.min = R.minBefore;
      sc.curIdx = i; sc.prog = 0;
      if (lt > 0.45) sc.card = { r: R, i, n, a: easeOut(clamp((lt - 0.45) / 0.45, 0, 1)) };
      if (lt > 0.6) sc.caption = { text: R.ride.caption, a: clamp((lt - 0.6) / 0.3, 0, 1) };
    } else if (seg.kind === 'drive') {
      const i = seg.i;
      const p = easeInOut(lt);
      const d = p * R.path.len;
      sc.cam = driveCam(R, d);
      sc.car = { at: pointAt(R.path, d), heading: carHeading(R, d, sc.cam.bearing), alpha: 1 };
      sc.card = { r: R, i, n, a: 1 };
      sc.caption = { text: R.ride.caption, a: 1 };
      sc.done = i; sc.count = i; sc.revenue = R.before; sc.km = lerp(R.kmBefore, R.kmAfter, p); sc.min = lerp(R.minBefore, R.minAfter, p);
      sc.curIdx = i; sc.prog = p;
    } else if (seg.kind === 'finish') {
      const i = seg.i;
      const end = driveCam(R, R.path.len);
      end.zoom += 0.35 * easeOut(Math.min(1, lt * 2));
      sc.cam = end;
      sc.car = { at: pointAt(R.path, R.path.len), heading: carHeading(R, R.path.len, end.bearing), alpha: 1 };
      sc.finish = { r: R, i, lt };
      const k = easeOut(clamp((lt - 0.15) / 0.55, 0, 1));
      sc.revenue = lerp(R.before, R.after, k); sc.km = R.kmAfter; sc.min = R.minAfter;
      sc.count = lt > 0.15 ? i + 1 : i;
      sc.done = i + 1; sc.curIdx = i; sc.prog = 1;
      if (lt < 0.25) sc.card = { r: R, i, n, a: 1 - lt / 0.25 };
      if (lt < 0.3) sc.caption = { text: R.ride.caption, a: 1 - lt / 0.3 };
    } else {
      // outro
      const last = P.rides[n - 1];
      const from = last ? driveCam(last, last.path.len) : P.overview;
      const e = easeInOut(clamp(lt / 0.35, 0, 1));
      sc.cam = lerpCam(from, P.overview, e, 0);
      sc.outro = Math.max(lt, 0.0001);
      sc.showAll = true; sc.done = n; sc.count = n; sc.revenue = P.sum; sc.km = P.sumKm; sc.min = P.sumMin;
      if (last && lt < 0.25) sc.car = { at: pointAt(last.path, last.path.len), heading: carHeading(last, last.path.len, 0), alpha: 1 - lt / 0.25 };
    }
    return sc;
  }

  // ---------- Aplicar cena no mapa ----------
  let scene = null;
  let lastFilterN = null, lastCurIdx = null, lastProg = null;
  function applyScene(t) {
    scene = sceneAt(t);
    if (!styleReady) { composite(); return; }
    if (scene.cam) map.jumpTo(scene.cam);
    const fN = scene.showAll ? 999 : scene.done;
    if (fN !== lastFilterN && map.getLayer('routes-done')) {
      map.setFilter('routes-done', ['<', ['get', 'i'], fN]);
      lastFilterN = fN;
    }
    const curIdx = scene.showAll ? -1 : scene.curIdx;
    if (curIdx !== lastCurIdx && map.getSource('cur')) {
      const r = prepared && prepared.rides[curIdx];
      map.getSource('cur').setData(r ? { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: r.path.coords } } : EMPTY);
      lastCurIdx = curIdx;
      lastProg = null;
    }
    const prog = Math.round(scene.prog * 2000) / 2000;
    if (prog !== lastProg && map.getLayer('cur-line')) {
      const color = routeColor();
      map.setPaintProperty('cur-line', 'line-gradient', gradient(prog, color));
      map.setPaintProperty('cur-glow', 'line-gradient', gradient(prog, color));
      lastProg = prog;
    }
    map.triggerRepaint();
  }

  // ---------- Composição do quadro ----------
  const stage = $('stage');
  const ctx = stage.getContext('2d');

  // Na prévia o canvas fica transparente sobre o mapa ao vivo;
  // na exportação o quadro do mapa é copiado para dentro do canvas.
  let fullComposite = false;
  function composite() {
    ctx.save();
    ctx.clearRect(0, 0, W, H);
    if (fullComposite || !styleReady) {
      ctx.fillStyle = isLightMap() ? '#e9ecef' : '#0b0d10';
      if (fullComposite || mapError || !styleReady) ctx.fillRect(0, 0, W, H);
      try { if (styleReady) ctx.drawImage(map.getCanvas(), 0, 0, W, H); } catch (e) { /* canvas indisponível */ }
    }
    if (mapError) drawError(mapError);
    else drawOverlays();
    ctx.restore();
  }

  function drawError(msg) {
    ctx.fillStyle = '#0b0d10';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#ffb020';
    ctx.font = font(44, 800);
    ctx.textAlign = 'center';
    ctx.fillText('Mapa indisponível', W / 2, 820);
    ctx.fillStyle = '#fff';
    ctx.font = font(34, 600);
    wrapLines(msg, 880).forEach((ln, k) => ctx.fillText(ln, W / 2, 900 + k * 48));
    ctx.textAlign = 'left';
  }

  const fmtKm = (n) => n.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' km';
  function fmtMin(m) {
    m = Math.round(m);
    if (m < 60) return `${m} min`;
    return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}min`;
  }

  function vignette() {
    let g = ctx.createLinearGradient(0, 0, 0, 380);
    g.addColorStop(0, 'rgba(0,0,0,0.55)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, 380);
    g = ctx.createLinearGradient(0, H - 900, 0, H);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(0.45, 'rgba(0,0,0,0.55)');
    g.addColorStop(1, 'rgba(0,0,0,0.85)');
    ctx.fillStyle = g; ctx.fillRect(0, H - 900, W, 900);
  }

  function font(size, weight = 800) { return `${weight} ${size}px Inter, system-ui, sans-serif`; }

  function spaced(text, x, y, spacing, align = 'left') {
    const chars = [...text];
    const widths = chars.map((c) => ctx.measureText(c).width);
    const total = widths.reduce((a, b) => a + b, 0) + spacing * (chars.length - 1);
    let cx = align === 'center' ? x - total / 2 : align === 'right' ? x - total : x;
    const prev = ctx.textAlign;
    ctx.textAlign = 'left';
    chars.forEach((c, i) => { ctx.fillText(c, cx, y); cx += widths[i] + spacing; });
    ctx.textAlign = prev;
    return total;
  }

  function fitText(text, maxW) {
    if (ctx.measureText(text).width <= maxW) return text;
    let s = text;
    while (s.length > 1 && ctx.measureText(s + '…').width > maxW) s = s.slice(0, -1);
    return s + '…';
  }

  function wrapLines(text, maxW) {
    const words = String(text).split(/\s+/);
    const lines = [];
    let line = '';
    for (const w of words) {
      const test = line ? line + ' ' + w : w;
      if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = w; } else line = test;
    }
    if (line) lines.push(line);
    return lines;
  }

  function badge(app, x, y) {
    const isUber = app === 'uber';
    const label = isUber ? 'Uber' : '99';
    ctx.font = font(26, 800);
    const w = ctx.measureText(label).width + 28;
    roundRect(ctx, x, y - 30, w, 40, 9);
    ctx.fillStyle = isUber ? '#2f5bff' : '#ffd400';
    ctx.fill();
    ctx.fillStyle = isUber ? '#ffffff' : '#111111';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(label, x + 14, y);
    return w;
  }

  function panel(x, y, w, h, r = 22, alpha = 0.84) {
    roundRect(ctx, x, y, w, h, r);
    ctx.fillStyle = `rgba(22,24,29,${alpha})`;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(255,255,255,0.07)';
    ctx.stroke();
  }

  function drawCard(c) {
    const { r, i, n, a } = c;
    const ride = r.ride;
    const y0 = 975 + (1 - a) * 60;
    ctx.save();
    ctx.globalAlpha = a;
    const x = 40, w = 1000, h = 196;
    panel(x, y0, w, h);
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.font = font(24, 800);
    const lw = spaced(`CORRIDA ${i + 1}/${n}`, x + 30, y0 + 46, 3.5);
    ctx.fillStyle = '#fff';
    ctx.font = font(27, 800);
    ctx.fillText(ride.time || '', x + 30 + lw + 18, y0 + 46);
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.font = font(26, 700);
    ctx.textAlign = 'right';
    ctx.fillText(`${fmtKm(r.km)}  ·  ${fmtMin(r.min)}`, x + w - 30, y0 + 46);
    ctx.textAlign = 'left';

    const bw = badge(ride.app, x + 30, y0 + 104);
    ctx.fillStyle = '#fff';
    ctx.font = font(32, 800);
    ctx.fillText(fitText(ride.category || '', 420), x + 30 + bw + 14, y0 + 104);

    ctx.fillStyle = GREEN;
    ctx.font = font(54, 900);
    ctx.textAlign = 'right';
    ctx.fillText(brl(r.value), x + w - 30, y0 + 110);
    ctx.textAlign = 'left';

    ctx.fillStyle = '#fff';
    ctx.font = font(33, 700);
    const o = (ride.origin && (ride.origin.short || ride.origin.label)) || '';
    const d = (ride.dest && (ride.dest.short || ride.dest.label)) || '';
    ctx.fillText(fitText(`${o}  →  ${d}`, w - 60), x + 30, y0 + 164);
    ctx.restore();
  }

  function drawHud(sc) {
    const y = 1190, h = 140;
    panel(40, y, 640, h, 20, 0.86);
    panel(700, y, 340, h, 20, 0.86);
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.font = font(23, 800);
    spaced('FATURAMENTO', 68, y + 42, 3.5);
    spaced('CORRIDAS', 728, y + 42, 3.5);
    ctx.fillStyle = GREEN;
    ctx.font = font(64, 900);
    ctx.fillText(brl(sc.revenue), 66, y + 112);
    ctx.fillStyle = '#fff';
    const n = prepared ? prepared.rides.length : 0;
    ctx.fillText(`${sc.count}/${n}`, 726, y + 112);

    const y2 = y + h + 14, h2 = 108;
    panel(40, y2, 490, h2, 20, 0.86);
    panel(550, y2, 490, h2, 20, 0.86);
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.font = font(21, 800);
    spaced('KM RODADOS', 68, y2 + 38, 3.5);
    spaced('TEMPO RODANDO', 578, y2 + 38, 3.5);
    ctx.fillStyle = '#fff';
    ctx.font = font(44, 900);
    ctx.fillText(fmtKm(sc.km), 66, y2 + 88);
    ctx.fillText(fmtMin(sc.min), 576, y2 + 88);
  }

  function drawFinish(f) {
    const { r, i, lt } = f;
    const pop = lt < 0.12 ? 0 : lt < 0.32 ? easeOut((lt - 0.12) / 0.2) * 1.08 : lt < 0.42 ? lerp(1.08, 1, (lt - 0.32) / 0.1) : 1;
    const fade = lt > 0.85 ? 1 - (lt - 0.85) / 0.15 : 1;
    if (pop <= 0) return;
    ctx.save();
    ctx.globalAlpha = clamp(fade, 0, 1);
    ctx.translate(W / 2, 1080);
    ctx.scale(pop, pop);
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.font = font(30, 800);
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 18;
    spaced(`CORRIDA ${i + 1} FINALIZADA`, 0, -92, 6, 'center');
    ctx.font = font(132, 900);
    const valueText = brl(r.value);
    const plusW = ctx.measureText('+ ').width;
    const vw = ctx.measureText(valueText).width;
    const startX = -(plusW + vw) / 2;
    ctx.textAlign = 'left';
    ctx.fillStyle = GREEN;
    ctx.fillText('+', startX, 40);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(valueText, startX + plusW, 40);
    ctx.restore();
  }

  function drawCaption(c) {
    if (!c || !c.text) return;
    ctx.save();
    ctx.globalAlpha = c.a;
    ctx.font = font(44, 700);
    ctx.textAlign = 'center';
    const lines = wrapLines(c.text, 900).slice(0, 2);
    lines.forEach((ln, k) => {
      const y = 1530 + k * 56;
      ctx.lineWidth = 8;
      ctx.strokeStyle = 'rgba(0,0,0,0.75)';
      ctx.lineJoin = 'round';
      ctx.strokeText(ln, W / 2, y);
      ctx.fillStyle = '#fff';
      ctx.fillText(ln, W / 2, y);
    });
    ctx.restore();
  }

  function autoTitle() {
    if (!prepared) return '';
    const apps = [...new Set(prepared.rides.map((r) => r.ride.app))];
    const names = apps.map((a) => (a === 'uber' ? 'Uber' : '99'));
    return `Fiz ${brl(prepared.sum)} na ${names.join(' e ')}`;
  }

  function drawIntro(lt) {
    const a = lt < 0.15 ? lt / 0.15 : lt > 0.85 ? 1 - (lt - 0.85) / 0.15 : 1;
    ctx.save();
    ctx.globalAlpha = clamp(a, 0, 1);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = GREEN;
    ctx.font = font(30, 800);
    spaced('MEU DIA NO MAPA', W / 2, 780, 8, 'center');
    ctx.fillStyle = '#fff';
    ctx.font = font(88, 900);
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 24;
    const title = (state.title || '').trim() || autoTitle();
    const lines = wrapLines(title, 940).slice(0, 3);
    lines.forEach((ln, k) => ctx.fillText(ln, W / 2, 900 + k * 100));
    ctx.shadowBlur = 0;
    ctx.font = font(36, 600);
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    const n = prepared ? prepared.rides.length : 0;
    ctx.fillText(`${n} ${n === 1 ? 'corrida' : 'corridas'} hoje`, W / 2, 900 + lines.length * 100 + 20);
    ctx.restore();
  }

  function drawOutro(lt) {
    const P = prepared;
    if (!P) return;
    const a = easeOut(clamp((lt - 0.2) / 0.2, 0, 1));
    if (a <= 0) return;
    const by = {};
    P.rides.forEach((r) => { const k = r.ride.app; by[k] = by[k] || { v: 0, n: 0 }; by[k].v += r.value; by[k].n++; });
    const times = P.rides.map((r) => minutes(r.ride.time)).filter((m) => m != null);
    let hours = null;
    if (times.length >= 2) hours = Math.max(1, Math.round((Math.max(...times) - Math.min(...times)) / 60));

    ctx.save();
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(0, 0, W, H);
    const y0 = 520 + (1 - a) * 50;
    const rows = Object.keys(by).length;
    const h = 520 + rows * 92;
    panel(70, y0, 940, h, 32, 0.9);
    ctx.textAlign = 'center';
    ctx.fillStyle = GREEN;
    ctx.font = font(30, 800);
    spaced(hours ? `COM ${hours} ${hours === 1 ? 'HORA' : 'HORAS'} DE TRABALHO` : 'RESUMO DO DIA', W / 2, y0 + 80, 6, 'center');
    ctx.fillStyle = '#fff';
    ctx.font = font(124, 900);
    ctx.fillText(brl(P.sum), W / 2, y0 + 230);
    ctx.font = font(34, 600);
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.fillText(`${P.rides.length} corridas · ${fmtKm(P.sumKm)} · ${fmtMin(P.sumMin)} rodando`, W / 2, y0 + 300);
    let y = y0 + 380;
    Object.entries(by).forEach(([app, v]) => {
      ctx.textAlign = 'left';
      const bw = badge(app, 130, y + 12);
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.font = font(32, 700);
      ctx.fillText(`${v.n} ${v.n === 1 ? 'corrida' : 'corridas'}`, 130 + bw + 18, y + 12);
      ctx.textAlign = 'right';
      ctx.fillStyle = GREEN;
      ctx.font = font(44, 900);
      ctx.fillText(brl(v.v), 950, y + 14);
      y += 92;
    });
    ctx.restore();
  }

  function drawOverlays() {
    const sc = scene;
    vignette();
    if (!sc || !prepared) {
      ctx.fillStyle = '#fff';
      ctx.font = font(40, 700);
      ctx.textAlign = 'center';
      ctx.fillText('Carregando…', W / 2, H / 2);
      ctx.textAlign = 'left';
      return;
    }
    // carro
    if (sc.car && styleReady && map) {
      const pt = map.project(sc.car.at);
      const ang = rad(sc.car.heading - map.getBearing());
      ctx.save();
      ctx.globalAlpha = sc.car.alpha;
      drawCar(ctx, state.car.type, carHex(), pt.x * 2, pt.y * 2, ang, 1.15, Math.cos(rad(map.getPitch())) * 0.35 + 0.65);
      ctx.restore();
    }
    if (sc.intro) { drawIntro(sc.intro); }
    if (sc.outro) { drawOutro(sc.outro); }
    if (!sc.intro && !sc.outro) {
      if (sc.card) drawCard(sc.card);
      if (sc.finish) drawFinish(sc.finish);
      drawHud(sc);
      drawCaption(sc.caption);
    }
    drawWatermark();
    // créditos do mapa (obrigatório)
    ctx.textAlign = 'right';
    ctx.font = font(18, 600);
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.fillText('© OpenStreetMap © CARTO', W - 24, H - 22);
    ctx.textAlign = 'left';
  }

  // Marca d'água da Avex Studio (aparece em todos os quadros do vídeo)
  function drawWatermark() {
    ctx.save();
    ctx.globalAlpha = 0.78;
    ctx.font = font(26, 900);
    const label = 'AVEX STUDIO';
    const sp = 6;
    const tw = [...label].reduce((a, c) => a + ctx.measureText(c).width, 0) + sp * (label.length - 1);
    const box = 44, gap = 14;
    const total = box + gap + tw;
    const x = (W - total) / 2, y = 196;
    ctx.shadowColor = 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = 12;
    roundRect(ctx, x, y - box / 2, box, box, 12);
    ctx.fillStyle = GREEN;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#04130b';
    ctx.beginPath();
    ctx.moveTo(x + box / 2, y - 11);
    ctx.lineTo(x + box / 2 + 12, y + 10);
    ctx.lineTo(x + box / 2 - 12, y + 10);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 12;
    ctx.fillStyle = '#ffffff';
    ctx.textBaseline = 'middle';
    spaced(label, x + box + gap, y + 1, sp);
    ctx.textBaseline = 'alphabetic';
    ctx.restore();
  }

  function carHex() {
    const c = CAR_COLORS.find((x) => x.id === state.car.color);
    return c ? c.hex : CAR_COLORS[0].hex;
  }

  // ---------- Reprodução ----------
  let playing = false, t = 0, lastNow = 0, onEnd = null, needFrame = true;
  function requestFrame() { needFrame = true; }

  function loop(now) {
    if (playing) {
      t += (now - lastNow) / 1000;
      lastNow = now;
      if (prepared && t >= prepared.total) {
        t = prepared.total;
        playing = false;
        updatePlayBtn();
        const cb = onEnd; onEnd = null;
        applyScene(t);
        if (cb) setTimeout(cb, 250);
      }
      needFrame = true;
    }
    if (needFrame && prepared) {
      needFrame = false;
      applyScene(t);
      updateScrub();
    }
    requestAnimationFrame(loop);
  }

  function updateScrub() {
    if (!prepared) return;
    if (!scrubbing) $('scrub').value = Math.round((t / prepared.total) * 1000);
    const s = Math.floor(t);
    $('timeLabel').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }
  function updatePlayBtn() { $('btnPlay').textContent = playing ? '❚❚ Pausar' : '▶ Pré-visualizar'; }

  async function togglePlay() {
    if (playing) { playing = false; stopNarration(); updatePlayBtn(); return; }
    audioCtx(); // precisa nascer no toque do usuário (iPhone)
    await prepare();
    if (!prepared.rides.length) { alert('Adicione pelo menos uma corrida com origem e destino.'); return; }
    if (t >= prepared.total - 0.05) t = 0;
    lastNow = performance.now();
    startNarration(t);
    playing = true;
    updatePlayBtn();
  }

  // ---------- Pré-carregamento de tiles ----------
  function waitIdle(ms) {
    return new Promise((res) => {
      const to = setTimeout(res, ms);
      map.once('idle', () => { clearTimeout(to); res(); });
      map.triggerRepaint();
    });
  }
  async function preloadTiles() {
    const P = prepared;
    const cams = [P.overview];
    P.rides.forEach((r) => {
      const k = clamp(Math.ceil(r.path.len / 600), 4, 30);
      for (let j = 0; j <= k; j++) cams.push(driveCam(r, (r.path.len * j) / k));
    });
    for (let j = 0; j < cams.length; j++) {
      showLoading(`Preparando o mapa… ${Math.round((j / cams.length) * 100)}%`);
      map.jumpTo(cams[j]);
      await waitIdle(3500);
    }
  }

  // ---------- Exportação ----------
  function pickMime(withAudio) {
    const opts = withAudio
      ? ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4;codecs=avc1.42E01E,opus', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
      : ['video/mp4;codecs=avc1.42E01E', 'video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
    if (!window.MediaRecorder) return null;
    return opts.find((m) => MediaRecorder.isTypeSupported(m)) || '';
  }

  let exporting = false;
  async function exportVideo() {
    if (exporting) return;
    if (!map || mapError) { alert(mapError || 'Mapa indisponível.'); return; }
    audioCtx(); // nasce no toque do usuário
    let mime = pickMime(false);
    if (mime === null || !stage.captureStream) { alert('Seu navegador não suporta gravação de vídeo. Use o Chrome ou Safari atualizado.'); return; }
    exporting = true;
    setBusy(true);
    try {
      playing = false; updatePlayBtn();
      await prepare();
      if (!prepared.rides.length) { alert('Adicione pelo menos uma corrida com origem e destino.'); return; }
      await preloadTiles();
      t = 0; applyScene(0);
      await waitIdle(4000);
      showLoading('Gravando vídeo… mantenha esta aba aberta');
      $('loading').classList.add('recording');

      const hasVoice = prepared.rides.some((r) => r.audio);
      const vstream = stage.captureStream(30);
      let stream = vstream, dest = null;
      if (hasVoice && actx && actx.createMediaStreamDestination) {
        dest = actx.createMediaStreamDestination();
        stream = new MediaStream([...vstream.getVideoTracks(), ...dest.stream.getAudioTracks()]);
        mime = pickMime(true);
      }
      const rec = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: 10_000_000 } : { videoBitsPerSecond: 10_000_000 });
      const chunks = [];
      rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
      const done = new Promise((res) => (rec.onstop = res));
      hideLoading(); // deixa a prévia visível durante a gravação
      fullComposite = true;
      rec.start(500);
      lastNow = performance.now();
      if (dest) {
        startNarration(0, dest);
        // fonte silenciosa: mantém a faixa de áudio contínua do início ao fim do vídeo
        try {
          const g = actx.createGain(); g.gain.value = 0; g.connect(dest);
          const osc = actx.createOscillator(); osc.connect(g); osc.start();
          sources.push(osc);
        } catch (e) { /* ok */ }
      }
      playing = true; updatePlayBtn();
      await new Promise((res) => (onEnd = res));
      rec.stop();
      await done;
      const type = rec.mimeType || mime || 'video/webm';
      const blob = new Blob(chunks, { type });
      const ext = type.includes('mp4') ? 'mp4' : 'webm';
      const url = URL.createObjectURL(blob);
      $('resultVideo').src = url;
      $('resultLink').href = url;
      $('resultLink').download = `replay-corridas.${ext}`;
      $('resultLink').textContent = `Baixar vídeo (.${ext})`;
      $('result').classList.remove('hidden');
      $('result').scrollIntoView({ behavior: 'smooth', block: 'center' });
    } catch (e) {
      console.error(e);
      alert('Não foi possível gerar o vídeo: ' + e.message);
    } finally {
      exporting = false;
      fullComposite = false;
      stopNarration();
      setBusy(false);
      hideLoading();
    }
  }

  function setBusy(b) {
    ['btnExport', 'btnPlay', 'scrub'].forEach((id) => ($(id).disabled = b));
    $('btnExport').textContent = b ? 'Gerando vídeo…' : '⬇ Gerar vídeo';
  }
  function showLoading(txt) { $('loadingText').textContent = txt; $('loading').classList.remove('hidden'); }
  function hideLoading() { $('loading').classList.add('hidden'); }

  // ---------- Editor ----------
  function markDirty() {
    dirty = true;
    saveState();
    clearTimeout(markDirty._t);
    markDirty._t = setTimeout(async () => {
      if (playing || exporting) return;
      await prepare();
      t = Math.min(t, prepared.total);
      requestFrame();
    }, 600);
  }

  function renderCarPicker() {
    const types = $('carTypes');
    types.innerHTML = '';
    Object.entries(CAR_TYPES).forEach(([id, ct]) => {
      const b = document.createElement('button');
      b.className = 'car-type' + (state.car.type === id ? ' active' : '');
      const cv = document.createElement('canvas');
      cv.width = 88; cv.height = 160;
      const c2 = cv.getContext('2d');
      drawCar(c2, id, carHex(), 44, 80, 0, 1, 1);
      b.appendChild(cv);
      b.appendChild(document.createTextNode(ct.label));
      b.onclick = () => { state.car.type = id; saveState(); renderCarPicker(); requestFrame(); };
      types.appendChild(b);
    });
    const sw = $('carColors');
    sw.innerHTML = '';
    CAR_COLORS.forEach((c) => {
      const b = document.createElement('button');
      b.className = 'swatch' + (state.car.color === c.id ? ' active' : '');
      b.style.background = c.hex;
      b.title = c.label;
      b.onclick = () => { state.car.color = c.id; saveState(); renderCarPicker(); requestFrame(); };
      sw.appendChild(b);
    });
  }

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

  // Corridas abertas no editor (as demais ficam recolhidas mostrando um resumo)
  const openRides = new Set();

  function rideSummary(r) {
    const o = (r.origin && (r.origin.short || r.origin.label)) || '—';
    const d = (r.dest && (r.dest.short || r.dest.label)) || '—';
    const app = r.app === 'uber' ? 'Uber' : '99';
    const v = parseMoney(r.value);
    return {
      top: `${r.time || '--:--'} · ${/^(uber|99)/i.test(r.category || '') ? r.category : `${app} ${r.category || ''}`}`.trim(),
      route: `${o} → ${d}`,
      value: v ? brl(v) : 'R$ --',
    };
  }

  function renderRides() {
    const box = $('rides');
    box.innerHTML = '';
    if (!openRides.size && state.rides[0]) openRides.add(state.rides[0]);
    state.rides.forEach((r, i) => {
      const el = document.createElement('div');
      const open = openRides.has(r);
      el.className = 'ride' + (open ? ' open' : '');
      const cats = CATEGORIES[r.app] || [];
      const catOpts = cats.map((c) => `<option ${c === r.category ? 'selected' : ''}>${esc(c)}</option>`).join('');
      const missing = !placeOk(r.origin) || !placeOk(r.dest);
      const sm = rideSummary(r);
      el.innerHTML = `
        <button type="button" class="ride-head" data-toggle>
          <span class="ride-num">${i + 1}</span>
          <span class="ride-sum">
            <span class="ride-sum-top">${esc(sm.top)}${missing ? ' <b class="dot-warn">• falta trajeto</b>' : ''}</span>
            <span class="ride-sum-route">${esc(sm.route)}</span>
          </span>
          <span class="ride-sum-value">${esc(sm.value)}</span>
          <span class="chev">${open ? '▴' : '▾'}</span>
        </button>
        <div class="ride-body">
          <div class="sec-title">Corrida</div>
          <div class="grid2">
            <label class="field"><span>Horário</span><input type="time" data-k="time" value="${esc(r.time)}"></label>
            <label class="field"><span>Valor (R$)</span><input inputmode="decimal" data-k="value" value="${esc(r.value)}" placeholder="0,00"></label>
          </div>
          <div class="field">
            <span>Aplicativo</span>
            <div class="seg">
              <button type="button" class="seg-btn uber ${r.app === 'uber' ? 'on' : ''}" data-app="uber">Uber</button>
              <button type="button" class="seg-btn n99 ${r.app === '99' ? 'on' : ''}" data-app="99">99</button>
            </div>
          </div>
          <label class="field"><span>Categoria</span><select data-k="category">${catOpts}</select></label>

          <div class="sec-title">Trajeto</div>
          ${placeFields('origin', 'Origem', r.origin, 'o')}
          ${placeFields('dest', 'Destino', r.dest, 'd')}
          ${missing ? '<div class="warn">Digite o endereço e toque numa das sugestões da lista.</div>' : ''}

          <div class="sec-title">Distância e tempo <em>(opcional)</em></div>
          <div class="grid2">
            <label class="field"><span>Km da corrida</span><input inputmode="decimal" data-k="km" data-auto="km" value="${esc(r.km)}" placeholder="Automático"></label>
            <label class="field"><span>Tempo (min)</span><input inputmode="numeric" data-k="min" data-auto="min" value="${esc(r.min)}" placeholder="Automático"></label>
          </div>
          <p class="help">Se deixar em branco, o site usa a distância e o tempo calculados pela rota.</p>

          <div class="sec-title">Legenda <em>(opcional)</em></div>
          <label class="field"><input data-k="caption" value="${esc(r.caption)}" placeholder="Ex.: Saí de Alphaville" aria-label="Legenda"></label>

          <div class="ride-actions">
            <button type="button" class="btn small" data-act="up" ${i === 0 ? 'disabled' : ''}>↑ Subir</button>
            <button type="button" class="btn small" data-act="down" ${i === state.rides.length - 1 ? 'disabled' : ''}>↓ Descer</button>
            <button type="button" class="btn small danger" data-act="del">Remover</button>
          </div>
        </div>`;
      el.addEventListener('input', (e) => { onRideInput(i, e); refreshSummary(el, r); });
      el.addEventListener('change', (e) => { onRideChange(i, e); refreshSummary(el, r); });
      el.querySelector('[data-toggle]').onclick = () => {
        if (openRides.has(r)) openRides.delete(r); else openRides.add(r);
        renderRides();
      };
      el.querySelectorAll('[data-app]').forEach((b) => (b.onclick = () => {
        if (r.app === b.dataset.app) return;
        r.app = b.dataset.app;
        r.category = CATEGORIES[r.app][0];
        saveState(); markDirty(); renderRides();
      }));
      el.querySelectorAll('[data-act]').forEach((b) => (b.onclick = () => rideAction(i, b.dataset.act)));
      box.appendChild(el);
    });
    updateTotals();
    refreshAutoHints();
  }

  function refreshSummary(el, r) {
    const sm = rideSummary(r);
    const top = el.querySelector('.ride-sum-top');
    const missing = !placeOk(r.origin) || !placeOk(r.dest);
    if (top) top.innerHTML = esc(sm.top) + (missing ? ' <b class="dot-warn">• falta trajeto</b>' : '');
    el.querySelector('.ride-sum-route').textContent = sm.route;
    el.querySelector('.ride-sum-value').textContent = sm.value;
  }

  function placeFields(key, label, p, kind) {
    p = p || {};
    return `<div class="place">
      <div class="place-marker ${kind}"></div>
      <div class="place-fields">
        <label class="field"><span>${label}</span><input data-place="${key}" value="${esc(p.label)}" placeholder="Buscar endereço ou bairro" autocomplete="off"><div class="suggest hidden" data-sug="${key}"></div></label>
        <label class="field"><span>Nome que aparece no vídeo</span><input data-short="${key}" value="${esc(p.short)}" placeholder="Ex.: Vila Olímpia"></label>
      </div>
    </div>`;
  }

  function onRideInput(i, e) {
    const r = state.rides[i];
    const el = e.target;
    if (el.dataset.k && el.tagName === 'INPUT') {
      r[el.dataset.k] = el.value;
      if (el.dataset.k === 'value') updateTotals();
      saveState();
      if (prepared && (el.dataset.k === 'caption' || el.dataset.k === 'time')) requestFrame();
      if (el.dataset.k === 'caption' && state.voice !== 'none') markDirty();
      if (el.dataset.k === 'value' || el.dataset.k === 'km' || el.dataset.k === 'min') markDirty();
    } else if (el.dataset.short) {
      r[el.dataset.short] = r[el.dataset.short] || {};
      r[el.dataset.short].short = el.value;
      saveState(); requestFrame();
    } else if (el.dataset.place) {
      searchPlace(i, el.dataset.place, el);
    }
  }

  function onRideChange(i, e) {
    const r = state.rides[i];
    const el = e.target;
    if (el.tagName !== 'SELECT') return;
    r[el.dataset.k] = el.value;
    saveState(); markDirty();
  }

  function rideAction(i, act) {
    const rs = state.rides;
    if (act === 'del') { if (!confirm('Remover esta corrida?')) return; rs.splice(i, 1); }
    if (act === 'up' && i > 0) [rs[i - 1], rs[i]] = [rs[i], rs[i - 1]];
    if (act === 'down' && i < rs.length - 1) [rs[i + 1], rs[i]] = [rs[i], rs[i + 1]];
    renderRides(); markDirty();
  }

  // Busca de endereços (Photon / OpenStreetMap)
  let searchTimer = null, searchSeq = 0;
  function searchPlace(i, key, input) {
    const sug = input.parentElement.querySelector('.suggest');
    clearTimeout(searchTimer);
    const q = input.value.trim();
    if (q.length < 3) { sug.classList.add('hidden'); return; }
    searchTimer = setTimeout(async () => {
      const seq = ++searchSeq;
      try {
        const res = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&lat=-23.55&lon=-46.63&limit=6`);
        const js = await res.json();
        if (seq !== searchSeq) return;
        const items = (js.features || []).map((f) => {
          const p = f.properties || {};
          const main = p.name || [p.street, p.housenumber].filter(Boolean).join(', ') || p.district || p.city;
          const sub = [p.street && p.name ? p.street : null, p.district, p.city, p.state].filter(Boolean).join(' · ');
          return { main, sub, short: p.district || p.name || p.city || main, lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0] };
        }).filter((x) => x.main);
        sug.innerHTML = items.length ? items.map((it, k) => `<div data-k="${k}">${esc(it.main)}<small>${esc(it.sub)}</small></div>`).join('') : '<div>Nada encontrado</div>';
        sug.classList.remove('hidden');
        sug.querySelectorAll('[data-k]').forEach((d) => {
          d.onmousedown = (ev) => {
            ev.preventDefault();
            const it = items[+d.dataset.k];
            state.rides[i][key] = { label: it.sub ? `${it.main}, ${it.sub.split(' · ').slice(-2).join(', ')}` : it.main, short: it.short, lat: it.lat, lon: it.lon };
            sug.classList.add('hidden');
            renderRides(); markDirty();
          };
        });
      } catch (err) {
        sug.innerHTML = '<div>Busca indisponível no momento</div>';
        sug.classList.remove('hidden');
      }
    }, 350);
    input.onblur = () => setTimeout(() => sug.classList.add('hidden'), 150);
  }

  // Mostra no placeholder o valor calculado pela rota (usado se o campo ficar vazio)
  function refreshAutoHints() {
    if (!prepared) return;
    const boxes = document.querySelectorAll('#rides .ride');
    state.rides.forEach((ride, i) => {
      const pr = prepared.rides.find((x) => x.ride === ride);
      const el = boxes[i];
      if (!pr || !el) return;
      const k = el.querySelector('[data-auto="km"]');
      const m = el.querySelector('[data-auto="min"]');
      if (k) k.placeholder = `Auto: ${pr.autoKm.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}`;
      if (m) m.placeholder = `Auto: ${pr.autoMin}`;
    });
  }

  function updateTotals() {
    const sum = state.rides.reduce((s, r) => s + parseMoney(r.value), 0);
    $('totalLabel').textContent = `${state.rides.length} · ${brl(sum)}`;
  }

  // ---------- Ligações da interface ----------
  let scrubbing = false;
  $('scrub').addEventListener('input', async (e) => {
    scrubbing = true;
    playing = false; stopNarration(); updatePlayBtn();
    await prepare();
    t = (e.target.value / 1000) * prepared.total;
    requestFrame();
  });
  $('scrub').addEventListener('change', () => { scrubbing = false; });
  $('btnPlay').onclick = togglePlay;
  $('btnExport').onclick = exportVideo;
  $('btnAdd').onclick = () => {
    const last = state.rides[state.rides.length - 1];
    const nr = {
      time: '', app: 'uber', category: 'UberX', value: '',
      origin: last && last.dest ? { ...last.dest } : null,
      dest: null, caption: '', km: '', min: '',
    };
    state.rides.push(nr);
    openRides.clear(); openRides.add(nr);
    renderRides();
    saveState();
    const els = document.querySelectorAll('#rides .ride');
    if (els.length) els[els.length - 1].scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  $('btnReset').onclick = () => {
    if (!confirm('Substituir suas corridas pelo exemplo?')) return;
    state = JSON.parse(JSON.stringify(EXAMPLE));
    openRides.clear();
    initForm(); markDirty();
    switchTheme();
  };
  $('title').addEventListener('input', (e) => { state.title = e.target.value; saveState(); requestFrame(); });
  $('speed').addEventListener('change', (e) => { state.speed = e.target.value; markDirty(); });

  function switchTheme() {
    if (!map) return;
    styleReady = false;
    map.setStyle(BASES[mapPreset().base], { diff: false });
  }

  const VOICE_LIST = [
    { id: 'faber', label: 'Faber', desc: 'Voz masculina' },
    { id: 'cadu', label: 'Cadu', desc: 'Voz masculina' },
    { id: 'jeff', label: 'Jeff', desc: 'Voz masculina' },
    { id: 'edresson', label: 'Edresson', desc: 'Voz masculina' },
  ];
  function renderVoicePicker() {
    const box = $('voices');
    box.innerHTML = '';
    [{ id: 'none', label: 'Sem voz', desc: 'Só legenda' }, ...VOICE_LIST].forEach((v) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'voice' + (state.voice === v.id ? ' active' : '');
      b.innerHTML = `<b>${esc(v.label)}</b><small>${esc(v.desc)}</small>`;
      b.onclick = () => {
        if (state.voice === v.id) return;
        audioCtx();
        state.voice = v.id; saveState(); renderVoicePicker(); markDirty();
      };
      box.appendChild(b);
    });
    const on = state.voice !== 'none';
    $('btnVoiceTest').classList.toggle('hidden', !on);
    const note = $('voiceNote');
    if (!on) { note.textContent = 'Escolha uma voz para narrar as legendas no vídeo.'; return; }
    note.textContent = 'Vozes masculinas em português. Na primeira vez baixa ~60 MB.';
    waitVoiceLib().then((V) => V.isDownloaded(state.voice)).then((ok) => {
      if (ok && state.voice !== 'none') note.textContent = '✓ Voz baixada neste aparelho.';
    }).catch(() => {});
  }

  let testing = null;
  $('btnVoiceTest').onclick = async () => {
    const ctx = audioCtx();
    if (testing) { try { testing.stop(); } catch (e) { /* ok */ } testing = null; }
    const v = VOICE_LIST.find((x) => x.id === state.voice);
    if (!v || !ctx) return;
    const btn = $('btnVoiceTest');
    btn.disabled = true; btn.textContent = 'Carregando…';
    try {
      const o = await synthCached(`Fala, pessoal! Aqui é o ${v.label}, narrando o seu dia de corridas.`, state.voice,
        (p) => { btn.textContent = `Baixando ${Math.round(p * 100)}%`; });
      const src = ctx.createBufferSource();
      src.buffer = toBuffer(o); src.connect(ctx.destination); src.start();
      testing = src;
      renderVoicePicker();
    } catch (e) {
      alert('Não foi possível carregar a voz: ' + e.message);
    } finally {
      btn.disabled = false; btn.textContent = '▶ Ouvir voz';
    }
  };

  function renderStylePickers() {
    const ms = $('mapStyles');
    ms.innerHTML = '';
    Object.entries(MAP_STYLES).forEach(([id, st]) => {
      const b = document.createElement('button');
      b.className = 'map-style' + (state.mapStyle === id ? ' active' : '');
      b.innerHTML = `<span class="ms-sw" style="background:linear-gradient(135deg, ${st.sw[0]} 0 55%, ${st.sw[1]} 55% 100%)"></span>${esc(st.label)}`;
      b.onclick = () => {
        if (state.mapStyle === id) return;
        state.mapStyle = id; saveState(); renderStylePickers(); switchTheme();
      };
      ms.appendChild(b);
    });
    const rc = $('routeColors');
    rc.innerHTML = '';
    ROUTE_COLORS.forEach((c) => {
      const b = document.createElement('button');
      b.className = 'swatch' + (state.routeColor === c.id ? ' active' : '');
      b.style.background = c.hex;
      b.title = c.label;
      b.onclick = () => { state.routeColor = c.id; saveState(); renderStylePickers(); setRouteColor(); };
      rc.appendChild(b);
    });
  }

  function initForm() {
    $('title').value = state.title || '';
    renderStylePickers();
    renderVoicePicker();
    $('speed').value = state.speed || '1';
    renderCarPicker();
    renderRides();
  }

  // ---------- Início ----------
  initForm();
  composite();
  const fontsReady = document.fonts && document.fonts.load ? Promise.all([document.fonts.load('900 40px Inter'), document.fonts.load('700 40px Inter')]).catch(() => {}) : Promise.resolve();
  fontsReady.then(() => {
    renderCarPicker();
    const go = () => prepare().then(() => { t = 0.9; requestFrame(); });
    if (map.loaded()) go(); else map.once('load', go);
  });
  requestAnimationFrame(loop);

  // exposto para testes
  window.__rc = { get audio() { return { state: actx && actx.state, sources: sources.length, narr: prepared ? prepared.rides.map((r) => !!r.audio) : null }; }, get state() { return state; }, prepare, sceneAt, get prepared() { return prepared; }, setT: (v) => { t = v; requestFrame(); } };
})();
