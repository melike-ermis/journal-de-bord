/* 1. Outils ------------------------------------------------------------------------------------ */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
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
const entries = $$('article.entry[id]');
const MOVE_LABELS = ['Décrire', 'Relier', 'Recul', 'Retenir'];
entries.forEach(entry => {
  const head = $('.entry-head', entry);
  if (!head) return;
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
// 2f. Liste des 15 séances, construite à partir des entrées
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
}
// Comparaison du prototype avant et après la rétroaction.
const wall = $('.wall-demo');
const choices = $$('.wall-choice button', wall);
choices.forEach(button => button.addEventListener('click', () => {
  wall.dataset.version = button.dataset.version;
  choices.forEach(item => item.setAttribute('aria-pressed', String(item === button)));
}));

let vh = innerHeight;
const navLinks = $$('.topbar nav a');
const chapters = navLinks.map(link => $(link.hash));
const steps = entries.map(entry => ({
  moves: $$('.move', entry),
  labels: $$('.mini li', entry)
}));
function updateNavigation() {
  const y = vh * .45;
  const current = chapters.findLastIndex(section => section.getBoundingClientRect().top <= y);
  navLinks.forEach((link, i) => {
    link.classList.toggle('is-current', i === current);
    if (i === current) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  });
  const index = entryTops.findLastIndex(([top]) => top <= scrollY + y);
  const step = steps[index];
  if (!step?.labels.length) return;
  const active = step.moves.findLastIndex(el => el.getBoundingClientRect().top <= y);
  step.labels.forEach((li, k) => li.classList.toggle('on', k === active));
}

/* 7. Aiguille (ma position) et progression ---------------------------------------------------- */
const hud = $('.hud'), hudVal = $('.hud-val');
const bar = $('.progress span');
// Positions choisies pour chaque bloc (les curseurs .stance) : l'aiguille ne montre que ces valeurs,
// jamais de chiffre intermédiaire.
const lastOf = sel => $$(sel).pop();
const CHECKPOINTS = [[() => $('#s1'), 15], [() => $('#s2 .stance'), 20], [() => $('#s7 .stance'), 45], [() => lastOf('#s12 .stance'), 48], [() => $('#reponse'), 80]];
let anchors = [], entryTops = [], hudStart = 0, hudEnd = 0;
function measure() {
  vh = innerHeight;
  anchors = CHECKPOINTS.map(([get, v]) => { const el = get(); return el ? [absTop(el), v] : null; }).filter(Boolean);
  entryTops = entries.map(e => [absTop(e), e]);
  hudStart = absTop($('#s1') || document.body) - vh * .3;
  hudEnd = absTop($('#references') || document.body);
}
// Le curseur parcourt les cinq positions choisies par Melike.
const position = $('#position');
const labels = ['Septembre', 'Bloc 1', 'Bloc 2', 'Bloc 3', 'Décembre'];
function showPosition() {
  const i = Number(position.value);
  const score = CHECKPOINTS[i][1];
  const label = labels[i] + ', ' + score + ' sur 100';
  $('.needle').style.transform = 'rotate(' + ((score - 50) * 1.8) + 'deg)';
  $$('.months span').forEach((el,k) => el.classList.toggle('current', k === i));
  $('#reading').textContent = label;
  position.setAttribute('aria-valuetext', label);
}
position.addEventListener('input', showPosition);
showPosition();
function updateHud() {
  const y = scrollY + vh * .5;
  const max = document.documentElement.scrollHeight - vh;
  bar?.style.setProperty('--p', max > 0 ? scrollY / max : 0);
  if (!hud || !anchors.length) return;
  const inRange = y > hudStart && y < hudEnd;
  let v = anchors[0][1];
  anchors.forEach(([y0, v0]) => { if (y >= y0) v = v0; });
  hud.style.setProperty('--v', v);
  hudVal.textContent = v;
  hud.classList.toggle('is-on', inRange);
  hud.setAttribute('aria-label', 'Ma position, ' + v + ' sur 100. Voir ma réponse.');
  $('.topbar').classList.toggle('on-cover', scrollY < $('.cover').offsetHeight - 60);
}
let scheduled = false;
function tick() {
  scheduled = false;
  updateNavigation();
  updateHud();
}
function schedule() {
  if (!scheduled) requestAnimationFrame(tick);
  scheduled = true;
}
function refresh() { measure(); schedule(); }
addEventListener('scroll', schedule, { passive: true });
addEventListener('resize', refresh);
addEventListener('load', refresh);
document.fonts?.ready.then(refresh);
/* 10. Avant / après : on glisse pour passer de septembre à décembre ----------------------------- */
$$('.ba-box').forEach(box => {
  const range = $('.ba-range', box);
  const set = v => { box.style.setProperty('--x', v); range.value = v; };
  range.addEventListener('input', () => set(range.value));
});
/* 11. Filtres du tableau des notions ----------------------------------------------------------- */
$$('.filters').forEach(group => {
  const table = $(group.dataset.for);
  group.addEventListener('click', e => {
    const btn = e.target.closest('button');
    if (!btn) return;
    $$('button', group).forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
    const want = btn.dataset.filter;
    $$('tbody tr', table).forEach(tr => {
      const show = want === 'all' || tr.dataset.verdict === want;
      tr.classList.toggle('is-hidden', !show);
    });
    refresh();
  });
});
refresh();
