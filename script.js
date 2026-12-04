const $ = id => document.getElementById(id);
let t = 8 * 60;
/* ---------- Céu: hora do dia, clima, sol, lua e raios de luz ---------- */
const NS = 'http://www.w3.org/2000/svg';
const GL = {x: 287, y: 32, w: 106, h: 86};   // vidraça da janela (coordenadas do SVG)
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;
const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
const mixc = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
const rgb = c => `rgb(${c.map(v => Math.round(clamp(v, 0, 255))).join(',')})`;
const rng = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// interpola uma tabela [[hora, valor], ...] (valor numérico ou lista de cores)
function curva(T, h) {
  for (let i = 1; i < T.length; i++) if (h <= T[i][0]) {
    const [h0, a] = T[i - 1], [h1, b] = T[i], k = (h - h0) / (h1 - h0);
    return typeof a === 'number' ? lerp(a, b, k) : a.map((c, j) => mixc(c, b[j], k));
  }
  return T[T.length - 1][1];
}

// 4 cores por horário: topo, alto, meio, horizonte
const PAL = {
  noite: ['#04071c', '#080e2e', '#101845', '#1a2352'],
  alvor: ['#0f0b34', '#241a58', '#4a2c78', '#74408a'],   // 5:00 roxo escuro
  nasce: ['#2a2872', '#6b4592', '#d8687c', '#ff9f58'],   // 5:30 laranja chegando
  manha: ['#4767b8', '#8a8ec6', '#f2b184', '#ffcf8c'],   // 6:00 laranja → azul
  azul1: ['#4a8ad6', '#7fb2e4', '#c3d4e6', '#ffe3b0'],   // 6:30
  dia:   ['#3d84d6', '#68acea', '#9bd0f3', '#cfeaf8'],   // 7:00 – 17:00
  tarde: ['#3d82d2', '#67a8e4', '#a4d0ee', '#dbe9ea'],
  dour:  ['#4a7ccb', '#86a8d8', '#eab793', '#ffd699'],   // 17:30
  laran: ['#4659ae', '#a07ba9', '#ff9a62', '#ffc878'],   // 18:00 azul → laranja
  rosa:  ['#383a88', '#8a4a98', '#e8607c', '#ff8a5a'],   // 18:30 rosado
  roxo:  ['#1e1d58', '#4a2a7a', '#a8447e', '#e0607a'],   // 19:00
  anoit: ['#0f1240', '#241a5a', '#4a2a6e', '#7a3a7e']    // 19:30
};
const SKY = [[0, 'noite'], [4, 'noite'], [5, 'alvor'], [5.5, 'nasce'], [6, 'manha'], [6.5, 'azul1'], [7, 'dia'],
  [17, 'tarde'], [17.5, 'dour'], [18, 'laran'], [18.5, 'rosa'], [19, 'roxo'], [19.5, 'anoit'], [20, 'noite'], [24, 'noite']]
  .map(([h, k]) => [h, PAL[k].map(hex)]);
// quanta luz natural existe em cada hora (0 = noite, 1 = dia pleno)
const LUZ = [[0, 0], [4, 0], [5, .12], [5.5, .3], [6, .55], [6.5, .8], [7, 1], [17, 1], [17.5, .85], [18, .6],
  [18.5, .38], [19, .18], [19.5, .07], [20, 0], [24, 0]];

/* clima */
const CLIMAS = {
  limpo:      {nome: 'Céu limpo',            icone: '☀️', nuvens: .04, chuva: 0},
  parcial:    {nome: 'Parcialmente nublado', icone: '🌤️', nuvens: .45, chuva: 0},
  nublado:    {nome: 'Nublado',              icone: '☁️', nuvens: .92, chuva: 0},
  chuva:      {nome: 'Chuva',                icone: '🌧️', nuvens: 1,   chuva: .7},
  tempestade: {nome: 'Tempestade',           icone: '⛈️', nuvens: 1,   chuva: 1}
};
const PROX = { // chance relativa do próximo clima
  limpo:      {parcial: 6, nublado: 2, chuva: 1},
  parcial:    {limpo: 4, nublado: 4, chuva: 2},
  nublado:    {parcial: 3.5, limpo: 1.5, chuva: 4, tempestade: 1},
  chuva:      {nublado: 5, parcial: 3, tempestade: 2},
  tempestade: {chuva: 6, nublado: 4}
};
const clima = {estado: 'limpo', n: .04, r: 0, fim: t + 240 + Math.random() * 300, manual: false};

function sorteioClima() {
  const o = PROX[clima.estado];
  let s = Math.random() * Object.values(o).reduce((a, b) => a + b, 0);
  for (const k in o) if ((s -= o[k]) < 0) return k;
  return 'limpo';
}
function climaTick(dt) {
  if (!clima.manual && t >= clima.fim) { clima.estado = sorteioClima(); clima.fim = t + 180 + Math.random() * 420; }
  const c = CLIMAS[clima.estado], k = 1 - Math.exp(-dt / 45);
  clima.n += (c.nuvens - clima.n) * k;
  clima.r += (c.chuva - clima.r) * k;
  if (clima.estado === 'tempestade' && clima.r > .6 && Math.random() < .03) raio();
}


/* nuvens: y, escala, velocidade relativa, cobertura mínima para aparecer, posição inicial */
const NUV = [
  {y: 44, s: 1.0, v: 1.0,  th: 0,   x: 20},  {y: 62, s: 1.3, v: .7,  th: .12, x: 110},
  {y: 38, s: .8,  v: 1.3,  th: .25, x: 170}, {y: 78, s: 1.5, v: .55, th: .35, x: 60},
  {y: 52, s: 1.7, v: .85,  th: .5,  x: 200}, {y: 70, s: 1.9, v: .6,  th: .62, x: 130},
  {y: 40, s: 2.1, v: .9,   th: .74, x: 0},   {y: 86, s: 2.4, v: .5,  th: .82, x: 90},
  {y: 56, s: 2.6, v: .75,  th: .9,  x: 150}
].map(c => ({...c, pos: 0}));
const NUV_P = GL.w + 140;   // largura do ciclo de uma nuvem
const BEAMS = 9;

const S = {};   // referências dos elementos do céu
let skyT = t;

function skyline(seed, minW, maxW, minH, maxH, wins) {
  const r = rng(seed);
  let x = GL.x - 4, d = '', w = '';
  while (x < GL.x + GL.w + 4) {
    const bw = minW + r() * (maxW - minW), bh = minH + r() * (maxH - minH), y = GL.y + GL.h - bh;
    d += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${(bw + .4).toFixed(1)}" height="${bh.toFixed(1)}"/>`;
    if (wins) for (let wy = y + 3; wy < GL.y + GL.h - 2; wy += 3.2)
      for (let wx = x + 1.2; wx < x + bw - 1.4; wx += 2.4)
        if (r() < .32) w += `<rect x="${wx.toFixed(1)}" y="${wy.toFixed(1)}" width="1.1" height="1.5"/>`;
    x += bw;
  }
  return {d, w};
}

// camada de chuva que se repete a cada "period" px na vertical (loop sem emenda)
function camadaChuva(period, seed, per) {
  const r = rng(seed), dx = 4 / 22 * period, rows = Math.ceil((GL.h + 2 * period) / period) + 1;
  const xs = Array.from({length: per}, () => GL.x + r() * (GL.w + dx * rows));
  let d = '';
  for (let k = 0; k < rows; k++) xs.forEach(x => {
    d += `M${(x - dx * k).toFixed(1)} ${(GL.y - period + period * k).toFixed(1)}l-1.6 9`;
  });
  return d;
}

function skyInit() {
  const svg = $('scene');
  svg.querySelector('polygon[fill="url(#gShaft)"]').remove();   // feixe antigo, que ficava embaixo da janela
  const vidro = svg.querySelector('rect[fill="url(#gSky)"]');
  const mk = (tag, html, attrs = {}) => {
    const e = document.createElementNS(NS, tag);
    Object.entries(attrs).forEach(([k, v]) => e.setAttribute(k, v));
    e.innerHTML = html; return e;
  };

  const defs = mk('defs', `
    <linearGradient id="skyG" gradientUnits="userSpaceOnUse" x1="0" y1="${GL.y}" x2="0" y2="${GL.y + GL.h}">
      <stop offset="0"/><stop offset=".4"/><stop offset=".72"/><stop offset="1"/></linearGradient>
    <radialGradient id="sunGl"><stop offset="0" stop-opacity=".95"/><stop offset=".3" stop-opacity=".45"/><stop offset="1" stop-opacity="0"/></radialGradient>
    <radialGradient id="moonGl"><stop offset="0" stop-color="#cfe0ff" stop-opacity=".5"/><stop offset=".35" stop-color="#9fb8ff" stop-opacity=".22"/><stop offset="1" stop-color="#9fb8ff" stop-opacity="0"/></radialGradient>
    <linearGradient id="hazeG" x2="0" y2="1"><stop offset="0" stop-opacity="0"/><stop offset="1" stop-opacity=".55"/></linearGradient>
    <linearGradient id="rayG" gradientUnits="userSpaceOnUse" x1="0" y1="${GL.y}" x2="0" y2="324">
      <stop offset="0" stop-opacity=".55"/><stop offset=".3" stop-opacity=".4"/><stop offset=".7" stop-opacity=".14"/><stop offset="1" stop-opacity="0"/></linearGradient>
    <clipPath id="skyClip"><rect x="${GL.x}" y="${GL.y}" width="${GL.w}" height="${GL.h}"/></clipPath>
    <clipPath id="rayClip"><path d="M${GL.x} ${GL.y}H${GL.x + GL.w}V${GL.y + GL.h}H${GL.x}Z M0 130H640V324H0Z"/></clipPath>
    <filter id="rayBlur" x="-20%" y="-5%" width="140%" height="110%"><feGaussianBlur stdDeviation="2"/></filter>
    <filter id="cloudBlur" x="-10%" y="-30%" width="120%" height="160%"><feGaussianBlur stdDeviation=".5"/></filter>
    <mask id="moonM" maskUnits="userSpaceOnUse" x="-12" y="-12" width="24" height="24">
      <rect x="-12" y="-12" width="24" height="24" fill="#fff"/><circle id="moonSh" r="6.4" fill="#000"/></mask>`);
  svg.prepend(defs);

  const re = rng(7);
  let estrelas = '';
  for (let i = 0; i < 34; i++)
    estrelas += `<circle class="star" cx="${(GL.x + 3 + re() * (GL.w - 6)).toFixed(1)}" cy="${(GL.y + 3 + re() * 46).toFixed(1)}" r="${(.35 + re() * .45).toFixed(2)}" fill="#fff" style="animation-delay:-${(re() * 4).toFixed(1)}s"/>`;

  const nuvens = NUV.map(() => `<g opacity="0" style="display:none"><ellipse class="cd" cx="0" cy="2.2" rx="17" ry="2.6"/><ellipse class="cu" cx="0" cy="0" rx="16" ry="4.2"/><ellipse class="cu" cx="-9" cy="-2.4" rx="9" ry="4.6"/><ellipse class="cu" cx="4" cy="-4" rx="11" ry="5.6"/><ellipse class="cu" cx="13" cy="-1.4" rx="8" ry="3.8"/></g>`).join('');
  const longe = skyline(21, 7, 13, 10, 30, false), perto = skyline(5, 9, 16, 6, 20, true);

  const ceu = mk('g', `
    <rect x="${GL.x}" y="${GL.y}" width="${GL.w}" height="${GL.h}" fill="url(#skyG)"/>
    <g id="skyStars">${estrelas}</g>
    <g id="skySun"><circle id="skySunGl" r="26" fill="url(#sunGl)"/><circle id="skySunD" r="7.5"/></g>
    <g id="skyMoon"><circle r="22" fill="url(#moonGl)"/><g mask="url(#moonM)"><circle r="6.2" fill="#f3f0dc"/>
      <circle cx="-2.2" cy="-1.4" r="1.4" fill="#d3d0b8" opacity=".7"/><circle cx="2" cy="2.2" r="1.8" fill="#d3d0b8" opacity=".6"/><circle cx="1.6" cy="-3" r=".9" fill="#d3d0b8" opacity=".6"/></g></g>
    <g id="skyClouds" filter="url(#cloudBlur)">${nuvens}</g>
    <g id="skyFar">${longe.d}</g>
    <rect x="${GL.x}" y="${GL.y + GL.h - 34}" width="${GL.w}" height="34" fill="url(#hazeG)"/>
    <g id="skyNear">${perto.d}</g>
    <g id="skyWins" fill="#ffd98a">${perto.w}</g>
    <g id="skyRain" style="display:none">
      <g class="rain-a"><path d="${camadaChuva(22, 3, 9)}" stroke="#d5e5ff" stroke-width=".7" stroke-linecap="round" fill="none" opacity=".6"/></g>
      <g class="rain-b" id="skyRainB"><path d="${camadaChuva(31, 9, 7)}" stroke="#d5e5ff" stroke-width=".5" stroke-linecap="round" fill="none" opacity=".4"/></g>
    </g>
    <rect id="skyFlash" x="${GL.x}" y="${GL.y}" width="${GL.w}" height="${GL.h}" fill="#e3ecff" opacity="0"/>
    <path id="skyBolt" d="M0 0" stroke="#f6f9ff" stroke-width="1.2" stroke-linejoin="round" fill="none" opacity="0"/>`,
    {'clip-path': 'url(#skyClip)'});
  vidro.after(ceu);

  // god rays e clarão do relâmpago ficam por cima de tudo (iluminam cama e móveis)
  const rr = rng(31);
  let feixes = '';
  for (let i = 0; i < BEAMS; i++)
    feixes += `<polygon class="rb" fill="url(#rayG)" data-w="${(.7 + rr() * .6).toFixed(2)}" style="animation-duration:${(5 + rr() * 4).toFixed(1)}s;animation-delay:-${(rr() * 6).toFixed(1)}s"/>`;
  const rays = mk('g', feixes, {'clip-path': 'url(#rayClip)', filter: 'url(#rayBlur)', 'pointer-events': 'none'});
  rays.style.mixBlendMode = 'screen';
  rays.setAttribute('class', 'rays');
  rays.style.display = 'none';
  const clarao = mk('rect', '', {id: 'roomFlash', width: 640, height: 380, fill: '#bcd0ff', opacity: 0, 'pointer-events': 'none'});
  clarao.style.mixBlendMode = 'screen';
  svg.append(rays, clarao);

  const q = (s, r = svg) => r.querySelector(s), qa = (s, r = svg) => [...r.querySelectorAll(s)];
  Object.assign(S, {
    sky: qa('#skyG stop'), sunStops: qa('#sunGl stop'), hazeStops: qa('#hazeG stop'), rayStops: qa('#rayG stop'),
    stars: q('#skyStars'), sun: q('#skySun'), sunD: q('#skySunD'), sunGl: q('#skySunGl'),
    moon: q('#skyMoon'), moonSh: q('#moonSh'), clouds: q('#skyClouds'), nuv: qa('#skyClouds > g'),
    far: q('#skyFar'), near: q('#skyNear'), wins: q('#skyWins'), rain: q('#skyRain'), rainB: q('#skyRainB'),
    rays, beams: qa('polygon', rays), lastTxt: ''
  });
}

// relâmpago: clarão na janela, no quarto e um raio desenhado no céu
function raio() {
  const x = GL.x + 15 + Math.random() * (GL.w - 30);
  let d = `M${x.toFixed(1)} ${GL.y}`, px = x, py = GL.y;
  while (py < 92) { px += (Math.random() - .5) * 14; py += 8 + Math.random() * 8; d += ` L${px.toFixed(1)} ${py.toFixed(1)}`; }
  $('skyBolt').setAttribute('d', d);
  const seq = (pico, dur) => [{opacity: pico}, {opacity: pico * .12, offset: .12}, {opacity: pico * .8, offset: .22}, {opacity: 0}];
  $('skyBolt').animate(seq(1), {duration: 520});
  $('skyFlash').animate(seq(.85), {duration: 700});
  $('roomFlash').animate(seq(.22), {duration: 700});
}

function sky() {
  const h = (t % 1440) / 60, dtm = Math.max(0, t - skyT);
  skyT = t;
  const cl = clima.n, rn = clima.r;
  const luz = curva(LUZ, h);

  // cores do céu: paleta da hora, acinzentada e escurecida pelo clima
  const cores = curva(SKY, h).map(c => {
    const l = .3 * c[0] + .59 * c[1] + .11 * c[2];
    return mixc(c, [l * .9 + 14, l * .93 + 17, l + 22], clamp(cl * .75 + rn * .1)).map(v => v * (1 - .2 * cl - .22 * rn));
  });
  S.sky.forEach((s, i) => s.setAttribute('stop-color', rgb(cores[i])));

  // sol: nasce à esquerda às 5:30, passa pelo topo ao meio-dia e se põe à direita às 18:30
  const ts = (h - 5.5) / 13, es = clamp(Math.sin(Math.PI * clamp(ts)));
  const sx = 296 + ts * 88, sy = 110 - Math.sin(Math.PI * ts) * 66;
  const sunOn = ts > -.12 && ts < 1.12;
  S.sun.style.display = sunOn ? '' : 'none';
  if (sunOn) {
    const cor = mixc([255, 140, 70], [255, 246, 214], clamp(es * 2.2));
    S.sun.setAttribute('transform', `translate(${sx.toFixed(1)} ${sy.toFixed(1)})`);
    S.sunD.setAttribute('fill', rgb(cor));
    S.sunD.setAttribute('r', (7 + (1 - clamp(es * 2)) * 2.5).toFixed(1));
    S.sunGl.setAttribute('r', (20 + (1 - es) * 12).toFixed(1));
    S.sunStops.forEach(s => s.setAttribute('stop-color', rgb(cor)));
    S.sunD.style.opacity = 1 - clamp((cl - .25) * 1.6);
    S.sunGl.style.opacity = (1 - cl * .5) * (1 - rn * .6);
  }

  // lua: nasce 18:30, se põe 5:30; fase muda a cada dia simulado (ciclo de 8 dias)
  const hm = (h - 18.5 + 24) % 24, tm = hm / 11, moonOn = tm <= 1.12;
  const em = clamp(Math.sin(Math.PI * clamp(tm)));
  S.moon.style.display = moonOn ? '' : 'none';
  if (moonOn) {
    const mx = 296 + tm * 88, my = 110 - Math.sin(Math.PI * tm) * 58;
    S.moon.setAttribute('transform', `translate(${mx.toFixed(1)} ${my.toFixed(1)}) rotate(${((tm - .5) * 50).toFixed(1)})`);
    const p = (.3 + t / 1440 / 8) % 1, k = (1 - Math.cos(2 * Math.PI * p)) / 2;
    S.moonSh.setAttribute('cx', ((p < .5 ? -1 : 1) * 12.8 * k).toFixed(2));
    S.moon.style.opacity = (1 - clamp(luz * 1.3, 0, .85)) * (1 - clamp((cl - .2) * 1.4));
  }

  // estrelas
  S.stars.setAttribute('opacity', (clamp((.5 - luz) / .45) * (1 - clamp(cl * 1.1)) * (1 - rn)).toFixed(2));

  // nuvens: cor segue a luz do horizonte; aparecem conforme a cobertura
  const claras = mixc(cores[3], [255, 255, 255], .12 + .5 * luz);
  const c1 = mixc(claras, [105, 113, 132], clamp(cl * .5)).map(v => v * (1 - .22 * rn));
  S.clouds.style.setProperty('--c1', rgb(c1));
  S.clouds.style.setProperty('--c2', rgb(c1.map(v => v * (.8 - .12 * cl))));
  const vento = 1.2 * (.9 + cl * .6 + rn * .8);
  NUV.forEach((c, i) => {
    c.pos += dtm * vento * c.v * .1;
    const o = clamp((cl - c.th) * 4) * .96, el = S.nuv[i];
    el.style.display = o < .01 ? 'none' : '';
    if (o >= .01) {
      const x = GL.x - 70 + (((c.x + c.pos) % NUV_P) + NUV_P) % NUV_P;
      el.setAttribute('transform', `translate(${x.toFixed(1)} ${c.y}) scale(${c.s})`);
      el.setAttribute('opacity', o.toFixed(2));
    }
  });

  // cidade
  S.far.setAttribute('fill', rgb(mixc(cores[2], [18, 16, 44], .35 + .45 * (1 - luz))));
  S.near.setAttribute('fill', rgb(mixc(cores[1], [8, 8, 22], .72 + .2 * (1 - luz))));
  S.hazeStops.forEach(s => s.setAttribute('stop-color', rgb(cores[3])));
  S.wins.setAttribute('opacity', (clamp((.55 - luz) / .45) * .95).toFixed(2));

  // chuva
  const ro = clamp(rn * 1.4);
  S.rain.style.display = ro < .02 ? 'none' : '';
  S.rain.setAttribute('opacity', (ro * .75).toFixed(2));
  S.rainB.style.display = rn < .45 ? 'none' : '';

  // god rays: saem da janela na direção oposta à do sol (ou da lua, bem fraquinhos)
  const cobertura = 1 - clamp((cl - .3) / .55);
  const solI = clamp(es * 3.2) * cobertura * (1 - rn);
  const luaI = .3 * clamp(em * 3) * cobertura * (1 - rn) * (1 - clamp(luz * 1.5));
  const useSol = solI > .005, I = useSol ? solI : luaI;
  if (I < .01) S.rays.style.display = 'none';
  else {
    S.rays.style.display = '';
    S.rays.style.opacity = I.toFixed(3);
    const fx = useSol ? sx : 296 + tm * 88, ee = useSol ? es : .55;
    const cor = useSol ? mixc([255, 150, 80], [255, 244, 205], clamp(es * 2)) : [175, 200, 255];
    S.rayStops.forEach(s => s.setAttribute('stop-color', rgb(cor)));
    const s0 = clamp((340 - fx) / 53, -1.4, 1.4) * (1.2 - .5 * ee);   // quanto o feixe anda de lado a cada px que desce
    S.beams.forEach((b, i) => {
      const xi = GL.x + 8 + i * (GL.w - 16) / (BEAMS - 1), si = s0 + (xi - 340) * .0032, f = +b.dataset.w;
      const xs = xi + si * (GL.y - 120), xe = xi + si * 204, w0 = .9 * f, w1 = 5.5 * f;
      b.setAttribute('points', `${(xs - w0).toFixed(1)},${GL.y} ${(xs + w0).toFixed(1)},${GL.y} ${(xe + w1).toFixed(1)},324 ${(xe - w1).toFixed(1)},324`);
    });
  }

  // luz do quarto acompanha o céu (e fica mais sombria com nuvens e chuva)
  const dk = clamp(1 - luz * (1 - .35 * cl - .2 * rn)).toFixed(3);
  $('scene').style.setProperty('--dk', dk);
  $('scene').parentElement.style.setProperty('--dk', dk); // camada de luz sobre a cena

  const icone = clima.estado === 'limpo' && luz < .1 ? '🌙' : CLIMAS[clima.estado].icone;
  const txt = `${icone} ${CLIMAS[clima.estado].nome}`;
  if (txt !== S.lastTxt) { $('climaTxt').textContent = txt; S.lastTxt = txt; }
}

skyInit();

const dia=m=>Math.floor(m/1440)+1;
const hh=m=>String(Math.floor(m/60)%24).padStart(2,'0')+':'+String(Math.floor(m%60)).padStart(2,'0');
const TOTAL=6, DUR=60;
const AP=[
 {id:'ac',nome:'Ar-condicionado',w:850,tp:16,um:45},
 {id:'fridge',nome:'Frigobar',w:80,tp:4,um:40},
 {id:'coffee',nome:'Cafeteira',w:12,tp:28,um:50},
 {id:'tv',nome:'Televisão',w:90,tp:36,um:35},
 {id:'dryer',nome:'Secador de cabelo',w:6,tp:30,um:35}];
const DG={
 furto:['Furto','Sensor <b>sem sinal</b>, mas a tomada continua com 127 V.'],
 anomalia:['Anomalia','Consumo e temperatura <b>um pouco acima</b> do normal, oscilando.'],
 energia:['Falta de energia','Tomada de <b>todos</b> os aparelhos em 0 V e o quarto às escuras.'],
 quebrado:['Quebrado','Consumo caiu a <b>0 W</b> com a tomada ainda em 127 V. Rachaduras e faíscas.'],
 desconectado:['Desconectado','Consumo 0 W e tomada 0 V <b>só nele</b>. Aparelho apagado.'],
 vazamento:['Vazamento','<b>Umidade altíssima</b> e poça d’água.'],
 superaquecimento:['Superaquecimento','Temperatura e consumo <b>disparados</b>, com fumaça e brilho vermelho.']};
const CLS={furto:'stolen',anomalia:'warn',quebrado:'broken',desconectado:'off',vazamento:'leak',superaquecimento:'hot',energia:'off'};
const VAZA=['ac','fridge','coffee'];
const K=[['s','Sinal'],['w','Consumo'],['tp','Temp.'],['um','Umid.'],['v','Tomada']];
const F={s:v=>v,w:v=>v==null?'—':Math.round(v)+' W',tp:v=>v==null?'—':Math.round(v)+'°C',um:v=>v==null?'—':Math.round(v)+'%',v:v=>Math.round(v)+' V'};
const pick=a=>a[Math.floor(Math.random()*a.length)];
let G={run:false,el:0,pen:0,done:0,fault:{},bo:false,times:[],q:[],n:0,sel:null};

function lei(a){
 const j=(x,p=.06)=>x*(1+(Math.random()-.5)*p), f=G.fault[a.id];
 if(G.bo)return{s:'Presente',w:0,tp:a.tp,um:a.um,v:0};
 const r={s:'Presente',w:j(a.w),tp:j(a.tp),um:j(a.um),v:j(127,.02)};
 if(f==='furto')Object.assign(r,{s:'AUSENTE',w:null,tp:null,um:null});
 if(f==='anomalia'){r.w=j(a.w*1.5,.5);r.tp=j(a.tp+10,.5)}
 if(f==='quebrado'){r.w=0}
 if(f==='desconectado'){r.w=0;r.v=0}
 if(f==='vazamento'){r.um=j(96,.04);r.tp=a.tp-1}
 if(f==='superaquecimento'){r.w=j(a.w*2.2,.1);r.tp=j(a.tp+55,.08);r.um=12}
 return r;
}
const fill=(root,r)=>root.querySelectorAll('[data-k]').forEach(e=>e.textContent=F[e.dataset.k](r[e.dataset.k]));
function leituras(){
 AP.forEach(a=>fill(document.querySelector(`[data-ap="${a.id}"]`),lei(a)));
 if(G.sel&&!$('sheet').hidden)fill($('dTab'),lei(AP.find(x=>x.id===G.sel)));
}
function paint(){
 AP.forEach(a=>{
  const f=G.bo?'energia':G.fault[a.id];
  document.querySelector(`#scene .app[data-id="${a.id}"]`).setAttribute('class','app s-'+(f?CLS[f]:'ok'));
 });
 $('room').classList.toggle('blackout',G.bo);
}
let tt;function toast(m){const e=$('toast');e.textContent=m;e.classList.add('on');clearTimeout(tt);tt=setTimeout(()=>e.classList.remove('on'),1800)}
let au;function beep(f=440,d=.15){try{au=au||new AudioContext();const o=au.createOscillator(),g=au.createGain();o.frequency.value=f;g.gain.value=.05;o.connect(g);g.connect(au.destination);o.start();o.stop(au.currentTime+d)}catch(e){}}
function ov(h){$('ov').innerHTML=h;$('ov').hidden=false}

function iniciar(){
 const q=Object.keys(DG).sort(()=>Math.random()-.5).slice(0,TOTAL), i=q.indexOf('energia');
 if(i>3){const k=Math.floor(Math.random()*4);[q[i],q[k]]=[q[k],q[i]]}
 G={run:true,el:0,pen:0,done:0,fault:{},bo:false,q,n:0,sel:null,
  times:Array.from({length:TOTAL},(_,i)=>3+i*7.4+Math.random()*5)};
 $('ov').hidden=true;$('sheet').hidden=true;paint();
 $('log').innerHTML='<li class="mut">Nenhuma ainda.</li>';$('cnt').textContent='0/'+TOTAL;
}
function tentar(){
 if(G.bo)return;
 for(let i=0;i<G.q.length;i++){
  const tp=G.q[i],livres=AP.filter(a=>!G.fault[a.id]&&(tp!=='vazamento'||VAZA.includes(a.id)));
  if(tp==='energia'){if(Object.keys(G.fault).length)continue;G.bo=true}
  else{if(!livres.length)continue;G.fault[pick(livres).id]=tp}
  G.q.splice(i,1);G.n++;paint();beep(300,.25);toast('⚠ Algo aconteceu no quarto!');return;
 }
}
function abrir(id){
 if(!G.run)return;
 const a=AP.find(x=>x.id===id),N={s:'Presente',w:a.w,tp:a.tp,um:a.um,v:127};G.sel=id;
 $('dT').textContent='Diagnóstico: '+a.nome;
 $('dTab').innerHTML='<tr><th></th><th>Agora</th><th>Normal</th></tr>'+K.map(([k,n])=>`<tr><th>${n}</th><td data-k="${k}"></td><td>${F[k](N[k])}</td></tr>`).join('');
 $('opts').innerHTML=Object.entries(DG).map(([k,v])=>`<button data-d="${k}">${v[0]}</button>`).join('');
 fill($('dTab'),lei(a));$('sheet').hidden=false;
}
function responder(tp){
 const id=G.sel,a=AP.find(x=>x.id===id),f=G.bo?'energia':G.fault[id];
 $('sheet').hidden=true;
 if(f===tp){
  if(tp==='energia')G.bo=false;else delete G.fault[id];
  G.done++;paint();beep(660);toast('✔ Correto: '+DG[tp][0]);
  if(G.done===1)$('log').innerHTML='';
  $('log').insertAdjacentHTML('beforeend',`<li>✔ ${a.nome}: ${DG[tp][0]}</li>`);
  $('cnt').textContent=G.done+'/'+TOTAL;
  if(G.done>=TOTAL)fim(true);
 }else{G.pen+=5;beep(180,.3);toast(f?'✖ Diagnóstico errado (−5 s)':'✖ Esse aparelho está normal (−5 s)')}
}
function fim(win){
 const sobra=Math.max(0,DUR-G.el-G.pen);G.run=false;$('sheet').hidden=true;
 if(win)ov(`<div><h2 class="win">Plantão cumprido!</h2><p>Você identificou os <b>${TOTAL} erros</b> com <b>${sobra.toFixed(1)} s</b> de sobra. O hotel está salvo e você continua empregado.</p><button class="main" id="go">Jogar de novo</button></div>`);
 else{
  const pend=G.bo?['Falta de energia (quarto inteiro)']:Object.entries(G.fault).map(([id,tp])=>AP.find(x=>x.id===id).nome+' ('+DG[tp][0]+')');
  ov(`<div><h2 class="fired">VOCÊ FOI DEMITIDO</h2><p>O tempo acabou. Você identificou <b>${G.done} de ${TOTAL}</b> erros.${pend.length?'<br>Sem diagnóstico: '+pend.join(', ')+'.':''}<br>O gerente quer seu crachá na mesa.</p><button class="main" id="go">Pedir outra chance</button></div>`);
  beep(120,.6);
 }
}

$('cards').innerHTML=AP.map(a=>`<button class="ap" data-ap="${a.id}"><b>${a.nome}</b><dl>${K.map(([k,n])=>`<div><dt>${n}</dt><dd data-k="${k}"></dd></div>`).join('')}</dl></button>`).join('');
$('man').innerHTML=Object.values(DG).map(v=>`<li><b>${v[0]}:</b> ${v[1]}</li>`).join('');
$('scene').addEventListener('click',e=>{const g=e.target.closest('.app');if(g)abrir(g.dataset.id)});
$('cards').addEventListener('click',e=>{const c=e.target.closest('.ap');if(c)abrir(c.dataset.ap)});
$('opts').addEventListener('click',e=>{const b=e.target.closest('[data-d]');if(b)responder(b.dataset.d)});
$('dX').onclick=()=>$('sheet').hidden=true;
$('ov').addEventListener('click',e=>{if(e.target.id==='go')iniciar()});
paint();leituras();
ov('<div><h2>Plantão no Quarto 204</h2><p>Você tem <b>60 segundos</b>. Coisas vão dar errado no quarto do nada. Clique no aparelho, leia os sensores e diga <b>o que aconteceu</b>. Chute errado custa <b>5 s</b>. Se algum dos <b>6 erros</b> ficar sem diagnóstico, você é demitido.</p><button class="main" id="go">Começar plantão</button></div>');

let last=performance.now(),acc=0;
setInterval(()=>{
 const now=performance.now(),dt=Math.min(.5,(now-last)/1000);last=now;
 const dm=dt*24;t+=dm;climaTick(dm);sky();
 $('day').textContent='Dia '+dia(t);$('time').textContent=hh(t);
 if(G.run){
  G.el+=dt;const left=Math.max(0,DUR-G.el-G.pen);
  $('left').textContent=Math.ceil(left);$('tm').classList.toggle('low',left<10);
  $('tbar').style.width=left/DUR*100+'%';$('tbar').style.background=left<10?'var(--bad)':left<25?'var(--warn)':'var(--ok)';
  if(G.n<TOTAL&&G.el>=G.times[G.n])tentar();
  if(left<=0)fim(false);
 }
 acc+=dt;if(acc>.3){acc=0;leituras()}
},100);