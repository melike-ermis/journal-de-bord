/* Journal de bord MKG3311 · v3 · comportements de la page
   Sans ce fichier, tout le contenu reste lisible : chaque scène s'affiche dans son état final.
   1 Outils · 2 Préparation du DOM · 3 Apparitions · 4 Thème de page · 5 Moteur de défilement
   6 Scènes · 7 Aiguille et progression · 8 Chargement et couverture · 9 Curseur, vitesse, inclinaison
   10 Avant / après · 11 Filtres · 12 Compteurs · 13 Menu actif */

/* 1. Outils ------------------------------------------------------------------------------------ */
const root = document.documentElement;
const fx = root.classList.contains('fx');
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp01 = v => Math.min(1, Math.max(0, v));
const fmt = new Intl.NumberFormat('fr-CA');
const isWide = () => innerWidth >= 768;
const absTop = el => el.getBoundingClientRect().top + scrollY;

/* 2. Préparation du DOM ---------------------------------------------------------------------- */
// 2a. Index d'ordre (--k) pour les cascades
$$('.chain, .funnel, .bars, .postits').forEach(list => [...list.children].forEach((el, k) => el.style.setProperty('--k', k)));
$$('.chain').forEach(list => list.style.setProperty('--n', list.children.length));

// 2b. Graphiques en unités : <div class="dots" data-n="12" data-of="15">
$$('.units .dots').forEach(box => {
  const n = +box.dataset.n, of = +box.dataset.of;
  box.setAttribute('role', 'img');
  box.setAttribute('aria-label', `${n} sur ${of}`);
  for (let k = 0; k < of; k++) {
    const dot = document.createElement('i');
    if (k < n) dot.className = 'on';
    dot.style.setProperty('--k', k);
    box.append(dot);
  }
});

// 2c. Découpage en mots. Seules les espaces ordinaires coupent : les espaces insécables gardent « ? » collé au mot.
function splitWords(el, cls) {
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  let i = 0;
  nodes.forEach(node => {
    const parts = node.textContent.split(/([ \t\n\r]+)/);
    const frag = document.createDocumentFragment();
    parts.forEach(part => {
      if (!part) return;
      if (/^[ \t\n\r]+$/.test(part)) { frag.append(part); return; }
      const w = document.createElement('span');
      w.className = cls;
      w.style.setProperty('--i', i++);
      if (cls === 'sw') { const inner = document.createElement('span'); inner.textContent = part; w.append(inner); }
      else w.textContent = part;
      frag.append(w);
    });
    node.replaceWith(frag);
  });
  return i;
}
if (fx) {
  $$('[data-split]').forEach(el => splitWords(el, 'sw'));
  $$('[data-scrub]').forEach(el => { el._words = (splitWords(el, 'sc'), $$('.sc', el)); el._lit = 0; });
}

// 2d. Phrases-clés surlignées : le surlignage suit les retours à la ligne
$$('.takeaway').forEach(p => { const s = document.createElement('span'); s.append(...p.childNodes); p.append(s); });

// 2e. Entrées : grand numéro qui se remplit, sommaire des 4 mouvements, thème clair
const entries = $$('article.entry[id]');
const MOVE_LABELS = ['Décrire', 'Relier', 'Recul', 'Retenir'];
entries.forEach(entry => {
  entry.dataset.theme = 'paper';
  const head = $('.entry-head', entry);
  if (!head) return;
  const n = String(entry.dataset.n).padStart(2, '0');
  const plate = document.createElement('div');
  plate.className = 'plate';
  plate.setAttribute('aria-hidden', 'true');
  plate.innerHTML = `<span class="o">${n}</span><span class="f">${n}</span>`;
  head.prepend(plate);
  const moves = $$('.move', entry);
  if (moves.length > 2) {
    const mini = document.createElement('ol');
    mini.className = 'mini';
    mini.setAttribute('aria-hidden', 'true');
    moves.forEach((m, k) => {
      const li = document.createElement('li');
      li.textContent = $('h4', m)?.firstChild?.textContent.trim() || MOVE_LABELS[k];
      mini.append(li);
    });
    head.append(mini);
  }
});

// 2f. Bande des 15 séances, construite à partir des entrées
const stripTrack = $('.strip-track');
if (stripTrack) {
  entries.forEach(entry => {
    const li = document.createElement('li');
    const date = $('time', entry)?.textContent.replace(/^\w+\s/, '') || '';
    li.innerHTML = `<a href="#${entry.id}" data-bloc="${entry.dataset.bloc}">
      <span class="sd"><span>${entry.dataset.bloc === '0' ? 'Lecture' : 'Bloc ' + entry.dataset.bloc}</span><span>${date}</span></span>
      <span class="sn">${String(entry.dataset.n).padStart(2, '0')}</span>
      <span class="st">${entry.dataset.short}</span></a>`;
    stripTrack.append(li);
  });
  const end = document.createElement('li');
  end.className = 'end';
  end.innerHTML = '<a href="#positif"><span class="st">Et donc,<br><em>impact positif&nbsp;?</em></span></a>';
  stripTrack.append(end);
}

/* 3. Apparitions (ajoute .is-in une fois) ---------------------------------------------------- */
const ANIMATED = '.reveal, [data-split], .move, .note, .voice, .takeaway, .stance, .units, .bars, .chain, .funnel, .loop, .duel, .rl-big, .blocs-map, .method, .habits, .index-list, .figure-big, .ref-count';
const seen = new IntersectionObserver(list => list.forEach(e => {
  if (!e.isIntersecting) return;
  e.target.classList.add('is-in');
  $$('[data-count]', e.target).forEach(countUp);
  seen.unobserve(e.target);
}), { rootMargin: '0px 0px -12% 0px' });
$$(ANIMATED).forEach(el => seen.observe(el));

/* 4. Thème de page : la couleur de fond suit la section au centre de l'écran ------------------ */
const themed = $$('[data-theme]');
const inCenter = new Set();
const themeSpy = new IntersectionObserver(list => {
  list.forEach(e => e.isIntersecting ? inCenter.add(e.target) : inCenter.delete(e.target));
  // la section la plus petite gagne : une scène sombre à l'intérieur d'une séance l'emporte sur la séance
  let best = null;
  inCenter.forEach(el => { if (!best || el.offsetHeight < best.offsetHeight) best = el; });
  if (best) root.dataset.theme = best.dataset.theme;
}, { rootMargin: '-50% 0px -50% 0px' });
themed.forEach(el => themeSpy.observe(el));

/* 5. Moteur de défilement : chaque élément suivi reçoit --p entre 0 et 1 ------------------------
   pin     : progression pendant qu'une scène haute reste épinglée (0 = début, 1 = fin)
   through : progression pendant que l'élément traverse le milieu de l'écran
   scrub   : progression de lecture (texte qui s'allume)
   view    : de l'entrée par le bas à la sortie par le haut */
const tracks = [];
const track = (el, mode, on) => el && tracks.push({ el, mode, on, p: -1 });
let vh = innerHeight;

function progress(t) {
  const r = t.el.getBoundingClientRect();
  switch (t.mode) {
    case 'pin': return -r.top / Math.max(1, r.height - vh);
    case 'through': return (vh * .55 - r.top) / Math.max(1, r.height);
    case 'scrub': return (vh * .88 - r.top) / Math.max(1, r.height + vh * .38);
    case 'draw': return (vh * .9 - r.top) / Math.max(1, r.height * .6 + vh * .25);
    default: return (vh - r.top) / (vh + r.height);
  }
}
function runTracks() {
  for (const t of tracks) {
    const p = clamp01(progress(t));
    if (Math.abs(p - t.p) < .0005) continue;
    t.p = p;
    t.el.style.setProperty('--p', p.toFixed(4));
    t.on?.(p, t.el);
  }
}

/* 6. Scènes ------------------------------------------------------------------------------------ */
if (fx) {
  track($('.cover'), 'pin');
  $$('.mega, .opener-num').forEach(el => track(el, 'view'));

  // Texte qui s'allume mot à mot
  $$('[data-scrub]').forEach(el => track(el, 'scrub', p => {
    const lit = Math.round(p * el._words.length * 1.15);
    if (lit === el._lit) return;
    el._words.forEach((w, k) => w.classList.toggle('on', k < lit));
    el._lit = lit;
  }));

  // Séances : numéro qui se remplit, ligne des mouvements, mouvement actif
  entries.forEach(entry => {
    const main = $('.entry-main', entry), moves = $$('.move', entry), mini = $$('.mini li', entry);
    track($('.moves', entry), 'through');
    track(main, 'through', () => {
      let on = -1;
      moves.forEach((m, k) => { if (m.getBoundingClientRect().top < vh * .55) on = k; });
      moves.forEach((m, k) => m.classList.toggle('on', k === on));
      mini.forEach((li, k) => li.classList.toggle('on', k === on));
    });
  });

  // Mur du Nudge Challenge : intentions → tampon → inscriptions
  track($('.wall-demo'), 'pin', (p, el) => { el.dataset.stage = p < .34 ? 1 : p < .62 ? 2 : 3; });

  // Compteur #TeamSeas piloté par le défilement
  const seasNum = $('.seas-num');
  track($('.seas'), 'pin', (p, el) => {
    const q = 1 - (1 - clamp01(p / .8)) ** 3;
    seasNum.textContent = fmt.format(Math.round(34e6 * q));
    el.style.setProperty('--q', q.toFixed(4));
  });

  // « Oui, mais à six conditions, et pas toutes seules. »
  track($('.oui'), 'pin', (p, el) => { el.dataset.stage = p < .06 ? 0 : p < .34 ? 1 : p < .6 ? 2 : 3; });

  // Courbe de ma position : le tracé se dessine, les points apparaissent dans l'ordre
  const path = $('.trajectory .path');
  if (path) path.style.strokeDasharray = '1 1';
  track($('.trajectory'), 'draw', p => { if (path) path.style.strokeDashoffset = (1 - p).toFixed(4); });
}

// Défilement horizontal (bande des séances, six conditions) : la hauteur de la section = la longueur de la piste
const hz = $$('.strip, .hscroll').map(section => ({ section, stage: section.firstElementChild, track: $('.strip-track, .hs-track', section), dist: 0 }));
function layoutHorizontal() {
  hz.forEach(h => {
    const on = fx && isWide();
    h.section.classList.toggle('hz-on', on);
    if (!on) { h.section.style.height = ''; h.track.style.transform = ''; return; }
    h.stage.scrollLeft = 0;
    h.dist = Math.max(0, h.track.scrollWidth - innerWidth);
    h.section.style.height = `${h.dist + vh}px`;
  });
}
hz.forEach(h => track(h.section, 'pin', p => {
  if (!h.section.classList.contains('hz-on')) return;
  h.track.style.transform = `translate3d(${(-p * h.dist).toFixed(1)}px, 0, 0)`;
}));

/* 7. Aiguille (ma position) et progression ---------------------------------------------------- */
const hud = $('.hud'), hudVal = $('.hud-val'), hudLabel = $('.hud-label');
const bar = $('.progress span'), pct = $('.pct');
// Positions notées à la fin de chaque bloc (les curseurs .stance) : l'aiguille ne montre que ces valeurs,
// jamais de chiffre intermédiaire, et n'apparaît que quelques secondes quand la séance ou la position change
const lastOf = sel => $$(sel).pop();
const CHECKPOINTS = [[() => $('#s1'), 15], [() => $('#s2 .stance'), 35], [() => $('#s7 .stance'), 62], [() => lastOf('#s12 .stance'), 48], [() => $('#reponse'), 60]];
let anchors = [], entryTops = [], hudStart = 0, hudEnd = 0;

function measure() {
  vh = innerHeight;
  layoutHorizontal();
  anchors = CHECKPOINTS.map(([get, v]) => { const el = get(); return el ? [absTop(el), v] : null; }).filter(Boolean);
  entryTops = entries.map(e => [absTop(e), e]);
  hudStart = absTop($('#s1') || document.body) - vh * .3;
  hudEnd = absTop($('#references') || document.body);
}
let hudKey = '', hudTimer = 0;
function updateHud() {
  const y = scrollY + vh * .5;
  const max = document.documentElement.scrollHeight - vh;
  bar?.style.setProperty('--p', max > 0 ? scrollY / max : 0);
  if (pct) pct.textContent = String(Math.round(max > 0 ? scrollY / max * 100 : 0)).padStart(3, '0');
  if (!hud || !anchors.length) return;
  const inRange = y > hudStart && y < hudEnd;
  let v = anchors[0][1];
  anchors.forEach(([y0, v0]) => { if (y >= y0) v = v0; });
  hud.style.setProperty('--v', v);
  hudVal.textContent = v;
  let label = 'Septembre';
  entryTops.forEach(([top, e]) => { if (top <= y) label = `Séance ${String(e.dataset.n).padStart(2, '0')} · ${e.dataset.short}`; });
  if (anchors.length && y > anchors[anchors.length - 1][0]) label = 'Décembre · ma réponse';
  const key = inRange ? label + v : '';
  if (key !== hudKey) {
    hudKey = key;
    hudLabel.textContent = label;
    clearTimeout(hudTimer);
    hud.classList.toggle('is-on', inRange);
    if (inRange) hudTimer = setTimeout(() => hud.classList.remove('is-on'), 2600);
  }
}

let dirty = true;
addEventListener('scroll', () => { dirty = true; }, { passive: true });
addEventListener('resize', () => { measure(); dirty = true; });
addEventListener('load', () => { measure(); dirty = true; });
document.fonts?.ready.then(() => { measure(); dirty = true; });

/* 8. Chargement et couverture ------------------------------------------------------------------ */
const cover = $('.cover');
function openCover() { requestAnimationFrame(() => cover?.classList.add('is-in')); }
if (fx && !sessionStorage.getItem('mkg3311-vu')) {
  sessionStorage.setItem('mkg3311-vu', '1');
  const loader = document.createElement('div');
  loader.className = 'loader';
  loader.setAttribute('aria-hidden', 'true');
  loader.innerHTML = '<span class="eyebrow">Journal de bord · Melike Ermis · MKG3311</span><b class="ld-n">00</b><div class="ld-bars"><i></i><i></i><i></i><i></i></div>';
  document.body.append(loader);
  const n = $('.ld-n', loader), t0 = performance.now(), dur = 1300;
  const count = t => {
    const q = Math.min(1, (t - t0) / dur);
    n.textContent = String(Math.round(100 * (1 - (1 - q) ** 2))).padStart(2, '0');
    if (q < 1) return requestAnimationFrame(count);
    loader.classList.add('is-done');
    setTimeout(openCover, 250);
    setTimeout(() => loader.remove(), 1300);
  };
  requestAnimationFrame(count);
} else openCover();

/* 9. Curseur, vitesse de défilement, inclinaison ----------------------------------------------- */
const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
let cursor = null, cx = -100, cy = -100, tx = -100, ty = -100;
if (fx && fine) {
  cursor = document.createElement('div');
  cursor.className = 'cursor is-off';
  cursor.setAttribute('aria-hidden', 'true');
  document.body.append(cursor);
  addEventListener('pointermove', e => { tx = e.clientX; ty = e.clientY; cursor.classList.remove('is-off'); }, { passive: true });
  document.addEventListener('pointerleave', () => cursor.classList.add('is-off'));
  document.addEventListener('pointerover', e => {
    const hit = e.target.closest('a, button, input, [data-cursor]');
    cursor.classList.toggle('is-link', !!hit);
    cursor.textContent = hit?.dataset.cursor || (hit?.matches('.ba-range') ? 'Glisser' : '');
  });
}
// Images qui s'inclinent sous la souris
if (fx && fine) $$('.media img').forEach(img => {
  img.addEventListener('pointermove', e => {
    const r = img.getBoundingClientRect();
    img.style.setProperty('--rx', `${((e.clientX - r.left) / r.width - .5) * 10}deg`);
    img.style.setProperty('--ry', `${((e.clientY - r.top) / r.height - .5) * -10}deg`);
  });
  img.addEventListener('pointerleave', () => { img.style.removeProperty('--rx'); img.style.removeProperty('--ry'); });
});

// Boucle unique : curseur, inclinaison des bandeaux selon la vitesse, mise à jour au défilement
let lastY = scrollY, skew = 0, barY = scrollY;
const topbar = $('.topbar');
topbar?.addEventListener('focusin', () => topbar.classList.remove('is-hidden'));
function tick() {
  if (cursor) {
    cx += (tx - cx) * .2; cy += (ty - cy) * .2;
    cursor.style.transform = `translate3d(${cx.toFixed(1)}px, ${cy.toFixed(1)}px, 0)`;
  }
  if (fx) {
    const v = scrollY - lastY; lastY = scrollY;
    skew += (Math.max(-12, Math.min(12, v * .35)) - skew) * .12;
    if (Math.abs(skew) > .01) root.style.setProperty('--skew', `${skew.toFixed(2)}deg`);
  }
  if (dirty) {
    dirty = false; runTracks(); updateHud();
    if (topbar) { const dy = scrollY - barY; if (Math.abs(dy) > 8) { topbar.classList.toggle('is-hidden', dy > 0 && scrollY > vh * .6); barY = scrollY; } }
  }
  requestAnimationFrame(tick);
}

/* 10. Avant / après : on glisse pour passer de septembre à décembre ----------------------------- */
$$('.ba-box').forEach(box => {
  const range = $('.ba-range', box);
  const set = v => { box.style.setProperty('--x', v); range.value = v; };
  range.addEventListener('input', () => set(range.value));
  if (!fx) return;
  set(100);
  new IntersectionObserver(([e], obs) => {
    if (!e.isIntersecting) return;
    obs.disconnect();
    const t0 = performance.now() + 250, dur = 1100;
    const anim = t => {
      const q = clamp01((t - t0) / dur);
      set((100 - 50 * (q < .5 ? 4 * q ** 3 : 1 - (-2 * q + 2) ** 3 / 2)).toFixed(1));
      if (q < 1) requestAnimationFrame(anim);
    };
    requestAnimationFrame(anim);
  }, { threshold: .35 }).observe(box);
});

/* 11. Filtres du tableau des notions ----------------------------------------------------------- */
$$('.filters').forEach(group => {
  const table = $(group.dataset.for);
  group.addEventListener('click', e => {
    const btn = e.target.closest('button');
    if (!btn) return;
    $$('button', group).forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
    const want = btn.dataset.filter;
    let k = 0;
    $$('tbody tr', table).forEach(tr => {
      const show = want === 'all' || tr.dataset.verdict === want;
      tr.classList.toggle('is-hidden', !show);
      if (show && fx) tr.animate([{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], { duration: 500, delay: 40 * k++, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'backwards' });
    });
    measure(); dirty = true;
  });
});

/* 12. Compteurs : <dd data-count="15"> --------------------------------------------------------- */
function countUp(el) {
  const end = +el.dataset.count;
  if (!fx) { el.textContent = fmt.format(end); return; }
  const t0 = performance.now(), dur = 1400;
  const step = t => {
    const q = Math.min(1, (t - t0) / dur);
    el.textContent = fmt.format(Math.round(end * (1 - (1 - q) ** 3)));
    if (q < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/* 13. Lien actif du menu ------------------------------------------------------------------------ */
const navLinks = $$('.topbar nav a');
const chapterSpy = new IntersectionObserver(list => list.forEach(e => {
  if (e.isIntersecting) navLinks.forEach(a => a.classList.toggle('is-current', a.hash === '#' + e.target.id));
}), { rootMargin: '-45% 0px -50% 0px' });
navLinks.map(a => $(a.hash)).filter(Boolean).forEach(c => chapterSpy.observe(c));

measure();
requestAnimationFrame(tick);
