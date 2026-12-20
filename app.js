// HotIron – Krafttraining-Tracker, läuft komplett auf dem Gerät (offline).
{
const {useState, useEffect, useLayoutEffect, useRef} = React;
const html = htm.bind(React.createElement);

const REST = 120;      // Pause in Sekunden
const STEP = 2.5;      // kg-Schritt für −/+ und den Balken
const KEY = 'hotiron-data-v1';
const KEY_BEFORE_IMPORT = 'hotiron-before-import';
const DATA_VERSION = 1;

// ---------- Hilfsfunktionen ----------
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const toNum = v => parseFloat(String(v ?? '').replace(',', '.')) || 0;
const disp = v => String(v ?? '').replace('.', ',');
const fmt = k => (Math.round(k * 10) / 10).toString().replace('.', ',');
const dDate = iso => new Date(iso).toLocaleDateString('de-DE', {weekday: 'short', day: '2-digit', month: '2-digit', year: '2-digit'});
const monKey = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
const mmss = s => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');

const EMPTY = {version: DATA_VERSION, exercises: [], workouts: [], current: null};

function load() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY));
    if (d && Array.isArray(d.exercises) && Array.isArray(d.workouts)) return {...EMPTY, ...d};
  } catch (e) {}
  return {...EMPTY};
}
function save(d) {
  try { localStorage.setItem(KEY, JSON.stringify(d)); return true; } catch (e) { return false; }
}

// Bisherige Trainings für eine Übung: je Training die Gewichte der Sätze (älteste zuerst)
function pastSets(data, exId) {
  return data.workouts
    .slice().sort((a, b) => a.date.localeCompare(b.date))
    .map(w => w.items.find(it => it.exId === exId))
    .filter(Boolean)
    .map(it => it.sets.map(s => toNum(s.kg)));
}
const lastItem = (data, exId) => {
  const ws = data.workouts.slice().sort((a, b) => b.date.localeCompare(a.date));
  for (const w of ws) { const it = w.items.find(i => i.exId === exId); if (it) return it; }
  return null;
};
const exName = (data, id) => (data.exercises.find(e => e.id === id) || {}).name || 'Übung';

// ---------- Symbole ----------
const Check = () => html`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>`;
const Chev = () => html`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>`;
const IcoTrain = () => html`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 7v10M18 7v10M3 9.5v5M21 9.5v5M6 12h12"/></svg>`;
const IcoHist = () => html`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 19h18M5 15l4-5 4 3 6-7"/></svg>`;
const IcoData = () => html`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M7 10l5 5 5-5M4 19h16"/></svg>`;

// ---------- Gewichtsbalken ----------
// Spanne und Rekord gelten für die ganze Übung (alle bisherigen + heutigen Sätze).
// Striche = frühere Trainings in diesem Satz, weißer Strich = letztes Mal, Punkt = heute.
function WeightBar({hist, all, today, kg, onSet, onInfo}) {
  const ref = useRef(null), drag = useRef(false), lastTap = useRef(0);
  const td = today.filter(v => v > 0);
  if (!all.length && !td.length) return html`<div class="wb none"><span class="lb">noch kein Verlauf</span></div>`;
  const pool = all.length ? all : td;
  const hMin = Math.min(...pool), hMax = Math.max(...pool), last = hist.length ? hist[hist.length - 1] : null;
  const c = Number(kg) || 0, tMax = Math.max(0, ...td), tMin = td.length ? Math.min(...td) : hMin;
  const best = Math.max(hMax, tMax), low = Math.min(hMin, tMin);
  const newPR = all.length > 0 && tMax > hMax, newLow = all.length > 0 && tMin < hMin;
  let lo = low, hi = best;
  const pad = Math.max((hi - lo) * 0.12, STEP); lo = Math.max(0, lo - pad); hi = hi + pad;
  const pos = v => ((v - lo) / (hi - lo) * 100) + '%';
  const isPR = newPR && c === tMax;
  const setFrom = e => {
    const r = ref.current.getBoundingClientRect();
    const f = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    onSet(Math.round((lo + f * (hi - lo)) / STEP) * STEP);
  };
  return html`<div ref=${ref} class=${'wb' + (isPR ? ' pr' : '')} role="slider" tabindex="0"
      aria-label="Gewichtsverlauf" aria-valuemin=${lo} aria-valuemax=${hi} aria-valuenow=${c}
      onPointerDown=${e => {
        const t = Date.now(); if (t - lastTap.current < 300) { onInfo(); lastTap.current = 0; return; } lastTap.current = t;
        drag.current = true; e.currentTarget.setPointerCapture(e.pointerId); setFrom(e);
      }}
      onPointerMove=${e => drag.current && setFrom(e)}
      onPointerUp=${() => drag.current = false}
      onPointerCancel=${() => drag.current = false}>
    <div class="tr"></div>
    ${all.length > 0 && html`<div class="rg" style=${{left: pos(hMin), width: `calc(${pos(hMax)} - ${pos(hMin)})`}}></div>`}
    ${newLow && html`<div class="rg lw" style=${{left: pos(tMin), width: `calc(${pos(hMin)} - ${pos(tMin)})`}}></div>`}
    ${newPR && html`<div class="rg nw" style=${{left: pos(hMax), width: `calc(${pos(tMax)} - ${pos(hMax)})`}}></div><div class="pk" style=${{left: pos(tMax)}}></div>`}
    ${hist.slice(-8).map((v, i, a) => html`<div key=${i} class="tk" style=${{left: pos(v), opacity: .3 + .7 * (i + 1) / a.length}}></div>`)}
    ${last != null && html`<div class="ls" style=${{left: pos(last)}}></div>`}
    ${c > 0 && html`<div class="cu" style=${{left: pos(c)}}></div>`}
    <span class=${'lb l' + (newLow ? ' w' : '')}>${fmt(low)}</span>
    <span class=${'lb r' + (newPR ? ' g' : '')}>${fmt(best)} kg</span>
    ${newPR && html`<span class="prb">${isPR ? 'PR' : 'neuer PR'}</span>`}
  </div>`;
}

// ---------- Zahlentastatur ----------
function Keypad({f, onKey}) {
  const k = (l, v, c = '') => html`<button class=${c} onPointerDown=${e => e.preventDefault()} onClick=${() => onKey(v)} aria-label=${typeof l === 'string' ? l : v}>${l}</button>`;
  return html`<div class="kp" role="group" aria-label="Zahlentastatur"><div>
    ${k('1', '1')}${k('2', '2')}${k('3', '3')}${k(html`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="5" width="18" height="11" rx="2"/><path d="M7 9h.01M11 9h.01M15 9h.01M8 12.5h8M10 19.5l2 1.5 2-1.5"/></svg>`, 'hide', 's')}
    ${k('4', '4')}${k('5', '5')}${k('6', '6')}${k('letztes Mal', 'last', 's')}
    ${k('7', '7')}${k('8', '8')}${k('9', '9')}<div class="pm">${k('−', '-')}${k('+', '+')}</div>
    ${f === 'kg' ? k(',', ',') : html`<span></span>`}${k('0', '0')}${k(html`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="M9 5h11v14H9l-6-7z"/><path d="M12 9l5 6M17 9l-5 6"/></svg>`, 'back')}${k(f === 'kg' ? 'Next' : '✓ Next', 'next', 'nx')}
  </div></div>`;
}

function Sheet({title, onClose, children}) {
  return html`<div class="sheet" onClick=${onClose}><div onClick=${e => e.stopPropagation()} role="dialog" aria-label=${title}>
    <h3>${title}</h3>${children}</div></div>`;
}

// ---------- Übung hinzufügen ----------
function ExercisePicker({data, exclude, onPick, onClose}) {
  const [q, setQ] = useState('');
  const list = data.exercises.filter(e => !exclude.includes(e.id) && e.name.toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => a.name.localeCompare(b.name, 'de'));
  const exact = data.exercises.some(e => e.name.toLowerCase() === q.trim().toLowerCase());
  return html`<${Sheet} title="Übung hinzufügen" onClose=${onClose}>
    <input type="text" placeholder="Suchen oder neue Übung" value=${q} onInput=${e => setQ(e.target.value)} autocomplete="off"/>
    <div class="plist">
      ${q.trim() && !exact && html`<button class="new" onClick=${() => onPick(null, q.trim())}>+ Neue Übung „${q.trim()}“</button>`}
      ${list.map(e => html`<button key=${e.id} onClick=${() => onPick(e.id)}>${e.name}</button>`)}
      ${!list.length && !q.trim() && html`<p>Noch keine Übungen. Tippe oben einen Namen ein.</p>`}
    </div>
  <//>`;
}

// ---------- Training ----------
function Workout({data, setData}) {
  const cur = data.current;
  const [now, setNow] = useState(Date.now());
  const [fo, setFo] = useState(null);       // fokussiertes Feld {ii,si,f,sel}
  const [sheet, setSheet] = useState(null); // {t:'add'|'ex'|'set'|'finish'|'info', ...}
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  useEffect(() => {
    document.body.classList.toggle('kpo', !!fo);
    if (fo) { const el = document.getElementById(`${fo.f}-${fo.ii}-${fo.si}`); el && el.scrollIntoView({block: 'center', behavior: 'smooth'}); }
    return () => document.body.classList.remove('kpo');
  }, [fo && fo.ii, fo && fo.si, fo && fo.f, !!fo]);

  const setCur = fn => setData(d => ({...d, current: fn(d.current)}));
  const upd = (ii, si, patch) => setCur(c => ({...c, items: c.items.map((it, i) => i !== ii ? it : {...it, sets: it.sets.map((x, j) => j !== si ? x : {...x, ...patch})})}));
  const setRest = r => setCur(c => ({...c, rest: r}));
  const rest = cur.rest && cur.rest.until > now ? cur.rest : null;
  const closed = cur.closed || [];
  const el = Math.floor((now - cur.start) / 1000);

  const toggle = id => { setFo(null); setCur(c => ({...c, closed: (c.closed || []).includes(id) ? c.closed.filter(x => x !== id) : [...(c.closed || []), id]})); };
  const allClosed = cur.items.length > 0 && closed.length >= cur.items.length;

  const tick = (ii, si, done) => {
    upd(ii, si, {done});
    if (done) setRest({ii, si, until: Date.now() + REST * 1000});
    else if (rest && rest.ii === ii && rest.si === si) setRest(null);
  };

  const key = v => {
    if (!fo) return;
    const {ii, si, f, sel} = fo, it = cur.items[ii], s = it.sets[si], val = String(s[f] ?? '');
    const set = x => upd(ii, si, {[f]: x});
    if (v === 'hide') return setFo(null);
    if (v === 'next') {
      if (f === 'kg') return setFo({ii, si, f: 'reps', sel: true});
      if (!s.done) tick(ii, si, true);
      if (si + 1 < it.sets.length) return setFo({ii, si: si + 1, f: 'kg', sel: true});
      return setFo(null);
    }
    if (/^\d$/.test(v)) { set(sel ? v : (val === '0' ? v : (val + v).slice(0, 6))); return setFo({...fo, sel: false}); }
    if (v === ',') { if (sel) set('0,'); else if (!val.includes(',')) set((val || '0') + ','); return setFo({...fo, sel: false}); }
    if (v === 'back') { set(sel ? '' : val.slice(0, -1)); return setFo({...fo, sel: false}); }
    if (v === '+' || v === '-') { const st = f === 'kg' ? STEP : 1; set(disp(Math.max(0, toNum(val) + (v === '+' ? st : -st)))); return; }
    if (v === 'last') {
      const li = lastItem(data, it.exId), ls = li && (li.sets[si] || li.sets[li.sets.length - 1]);
      if (ls) set(disp(f === 'kg' ? ls.kg : ls.reps));
      return setFo({...fo, sel: true});
    }
  };

  const Field = ({ii, si, f, val, label}) => {
    const on = fo && fo.ii === ii && fo.si === si && fo.f === f;
    return html`<button id=${`${f}-${ii}-${si}`} class=${'fld' + (on ? ' on' : '') + (on && fo.sel ? ' sel' : '')} aria-label=${label}
      onClick=${() => setFo({ii, si, f, sel: true})}><span>${val === '' ? '\u00a0' : disp(val)}</span></button>`;
  };

  const addExercise = (id, newName) => {
    setData(d => {
      let exId = id, exercises = d.exercises;
      if (!exId) { exId = uid(); exercises = [...exercises, {id: exId, name: newName}]; }
      const li = lastItem(d, exId);
      const sets = li ? li.sets.map(s => ({kg: disp(s.kg), reps: String(s.reps), done: false})) : [{kg: '', reps: '', done: false}];
      return {...d, exercises, current: {...d.current, items: [...d.current.items, {exId, sets}]}};
    });
    setSheet(null);
  };
  const addSet = ii => setCur(c => ({...c, items: c.items.map((it, i) => i !== ii ? it : {...it, sets: [...it.sets, {...(it.sets[it.sets.length - 1] || {kg: '', reps: ''}), done: false}]})}));
  const delSet = (ii, si) => { setFo(null); setRest(null); setCur(c => ({...c, items: c.items.map((it, i) => i !== ii ? it : {...it, sets: it.sets.filter((_, j) => j !== si)})})); setSheet(null); };
  const delEx = ii => { setFo(null); setRest(null); setCur(c => ({...c, items: c.items.filter((_, i) => i !== ii)})); setSheet(null); };
  const moveEx = (ii, dir) => { setFo(null); setRest(null); setCur(c => { const a = c.items.slice(), j = ii + dir; if (j < 0 || j >= a.length) return c; [a[ii], a[j]] = [a[j], a[ii]]; return {...c, items: a}; }); setSheet(null); };

  const finish = keep => {
    setFo(null);
    setData(d => {
      if (!keep) return {...d, current: null};
      const items = d.current.items.map(it => ({exId: it.exId, sets: it.sets.filter(s => s.done).map(s => ({kg: toNum(s.kg), reps: parseInt(s.reps) || 0}))})).filter(it => it.sets.length);
      const w = {id: uid(), date: new Date(d.current.start).toISOString(), duration: Math.round((Date.now() - d.current.start) / 1000), items};
      return {...d, current: null, workouts: [...d.workouts, w]};
    });
  };
  const doneCount = cur.items.reduce((n, it) => n + it.sets.filter(s => s.done).length, 0);

  return html`<${React.Fragment}>
  <header class="top">
    <button class="btn" onClick=${() => setSheet({t: 'cancel'})} aria-label="Training abbrechen">✕</button>
    <span class="t">${mmss(el).padStart(5, '0')}</span>
    <button class="btn go" onClick=${() => setSheet({t: 'finish'})}>Beenden</button>
  </header>
  <h1>Training</h1>
  <p class="sub">${dDate(new Date(cur.start).toISOString())} · Balken ziehen setzt das Gewicht, Doppeltipp zeigt den Verlauf.</p>
  ${cur.items.length > 1 && html`<div class="tools"><button onClick=${() => { setFo(null); setCur(c => ({...c, closed: allClosed ? [] : c.items.map(i => i.exId)})); }}>${allClosed ? 'Alle ausklappen' : 'Alle einklappen'}</button></div>`}
  ${cur.items.map((it, ii) => {
    const isC = closed.includes(it.exId), nd = it.sets.filter(s => s.done).length;
    const past = pastSets(data, it.exId), all = past.flat(), today = it.sets.map(x => toNum(x.kg));
    const best = all.length ? Math.max(...all) : 0, tMax = Math.max(0, ...today);
    return html`
    <section class=${'ex' + (isC ? ' closed' : '')} key=${it.exId}>
      <div class="exh" role="button" tabindex="0" aria-expanded=${!isC} onClick=${() => toggle(it.exId)}>
        <h2><${Chev}/>${exName(data, it.exId)}</h2>
        <span class="r"><span class="best">${isC ? `${nd}/${it.sets.length} Sätze` : (all.length ? (tMax > best ? `Neuer Rekord ${fmt(tMax)} kg` : `Bestwert ${fmt(best)} kg`) : 'neu')}</span>
        ${!isC && html`<button class="more" aria-label="Übung bearbeiten" onClick=${e => { e.stopPropagation(); setSheet({t: 'ex', ii}); }}>•••</button>`}</span>
      </div>
      ${isC ? html`<div class="mini">${it.sets.map((s, si) => html`<i key=${si} class=${s.done ? 'd' : ''}></i>`)}</div>` : html`
      <div class="grid hd"><span>Set</span><span>Verlauf</span><span>kg</span><span>Wdh.</span><span style=${{display: 'grid', placeItems: 'center'}}><${Check}/></span></div>
      ${it.sets.map((s, si) => html`<${React.Fragment} key=${si}>
        <div class=${'grid row' + (s.done ? ' done' : '')}>
          <button class="num" aria-label=${'Satz ' + (si + 1) + ' bearbeiten'} onClick=${() => setSheet({t: 'set', ii, si})}>${si + 1}</button>
          <${WeightBar} hist=${past.map(p => p[si]).filter(v => v != null)} all=${all} today=${today} kg=${toNum(s.kg)}
            onSet=${v => upd(ii, si, {kg: disp(v)})} onInfo=${() => setSheet({t: 'info', ii, si})}/>
          ${Field({ii, si, f: 'kg', val: s.kg, label: 'kg'})}
          ${Field({ii, si, f: 'reps', val: s.reps, label: 'Wiederholungen'})}
          <button class="chk" aria-label="Satz abhaken" aria-pressed=${s.done} onClick=${() => { tick(ii, si, !s.done); if (!s.done) setFo(null); }}><${Check}/></button>
        </div>
        ${rest && rest.ii === ii && rest.si === si && (() => { const left = Math.max(0, Math.ceil((rest.until - now) / 1000)); return html`
          <button class="rest" style=${{width: 'calc(100% - 8px)'}} onClick=${() => setRest(null)} aria-label="Pause überspringen">
            <b style=${{width: (left / REST * 100) + '%'}}></b><span>${mmss(left)}</span></button>`; })()}
      <//>`)}
      <button class="add" onClick=${() => addSet(ii)}>+ Set (2:00)</button>`}
    </section>`;
  })}
  <button class="big" onClick=${() => { setFo(null); setSheet({t: 'add'}); }}>+ Übung hinzufügen</button>
  ${fo && html`<${Keypad} f=${fo.f} onKey=${key}/>`}

  ${sheet && sheet.t === 'add' && html`<${ExercisePicker} data=${data} exclude=${cur.items.map(i => i.exId)} onPick=${addExercise} onClose=${() => setSheet(null)}/>`}
  ${sheet && sheet.t === 'ex' && html`<${Sheet} title=${exName(data, cur.items[sheet.ii].exId)} onClose=${() => setSheet(null)}><div class="acts">
      ${sheet.ii > 0 && html`<button onClick=${() => moveEx(sheet.ii, -1)}>Nach oben</button>`}
      ${sheet.ii < cur.items.length - 1 && html`<button onClick=${() => moveEx(sheet.ii, 1)}>Nach unten</button>`}
      <button class="del" onClick=${() => delEx(sheet.ii)}>Übung aus diesem Training entfernen</button>
      <button onClick=${() => setSheet(null)}>Abbrechen</button></div><//>`}
  ${sheet && sheet.t === 'set' && html`<${Sheet} title=${'Satz ' + (sheet.si + 1)} onClose=${() => setSheet(null)}><div class="acts">
      <button class="del" onClick=${() => delSet(sheet.ii, sheet.si)}>Satz löschen</button>
      <button onClick=${() => setSheet(null)}>Abbrechen</button></div><//>`}
  ${sheet && sheet.t === 'finish' && html`<${Sheet} title="Training beenden?" onClose=${() => setSheet(null)}>
      <p>${doneCount ? `${doneCount} abgehakte ${doneCount === 1 ? 'Satz wird' : 'Sätze werden'} gespeichert. Nicht abgehakte Sätze werden nicht gespeichert.` : 'Du hast noch keinen Satz abgehakt. Gespeichert werden nur abgehakte Sätze.'}</p>
      <div class="acts">
        ${doneCount > 0 && html`<button class="pri" onClick=${() => finish(true)}>Speichern</button>`}
        <button onClick=${() => setSheet(null)}>Weiter trainieren</button>
        <button class="del" onClick=${() => setSheet({t: 'cancel'})}>Verwerfen</button></div><//>`}
  ${sheet && sheet.t === 'cancel' && html`<${Sheet} title="Training verwerfen?" onClose=${() => setSheet(null)}>
      <p>Alle Einträge dieses Trainings gehen verloren.</p>
      <div class="acts"><button class="del" onClick=${() => finish(false)}>Verwerfen</button>
        <button onClick=${() => setSheet(null)}>Zurück</button></div><//>`}
  ${sheet && sheet.t === 'info' && (() => {
    const it = cur.items[sheet.ii], ws = data.workouts.slice().sort((a, b) => a.date.localeCompare(b.date)).filter(w => w.items.some(i => i.exId === it.exId)).slice(-10);
    const rows = ws.map(w => { const s = w.items.find(i => i.exId === it.exId).sets; const x = s[sheet.si] || s[s.length - 1]; return {d: w.date, kg: x.kg, reps: x.reps}; });
    const curKg = toNum(it.sets[sheet.si].kg), mx = Math.max(curKg, ...rows.map(r => r.kg), 1);
    return html`<${Sheet} title=${exName(data, it.exId) + ' · Satz ' + (sheet.si + 1)} onClose=${() => setSheet(null)}>
      <div class="hist">
        ${!rows.length && html`<p>Noch keine früheren Trainings mit dieser Übung.</p>`}
        ${rows.map((r, i) => html`<div key=${i}><span>${new Date(r.d).toLocaleDateString('de-DE', {day: '2-digit', month: '2-digit', year: '2-digit'})}</span><i style=${{width: (r.kg / mx * 100) + '%'}}></i><span>${fmt(r.kg)} × ${r.reps}</span></div>`)}
        <div class="me"><span>Heute</span><i style=${{width: (curKg / mx * 100) + '%'}}></i><span>${fmt(curKg)} kg</span></div>
      </div>
      <button class="add" style=${{marginTop: '16px'}} onClick=${() => setSheet(null)}>Schließen</button><//>`;
  })()}
  <//>`;
}

// ---------- Startseite ----------
function Start({data, setData}) {
  const ws = data.workouts.slice().sort((a, b) => b.date.localeCompare(a.date));
  const [del, setDel] = useState(null);
  const begin = from => setData(d => ({...d, current: {
    start: Date.now(), closed: [], rest: null,
    items: from ? from.items.map(it => ({exId: it.exId, sets: it.sets.map(s => ({kg: disp(s.kg), reps: String(s.reps), done: false}))})) : []
  }}));
  return html`<${React.Fragment}>
    <header class="top"><span class="t" style=${{color: 'var(--ink)', fontWeight: 800}}>HotIron</span></header>
    <h1>Training starten</h1>
    ${ws[0] && html`<button class="big" onClick=${() => begin(ws[0])}>Wie letztes Mal</button>`}
    <button class=${'big' + (ws[0] ? ' sec' : '')} onClick=${() => begin(null)}>Leeres Training</button>
    <h2 class="h2">Letzte Trainings</h2>
    ${!ws.length && html`<p class="empty">Noch keine gespeicherten Trainings. Starte ein leeres Training und füge Übungen hinzu. Hast du ein Backup? Unter „Daten“ kannst du es importieren.</p>`}
    ${ws.slice(0, 20).map(w => html`<div class="card" key=${w.id}>
      <div class="row2"><h3>${dDate(w.date)}</h3><p>${w.duration ? Math.round(w.duration / 60) + ' min' : ''}</p></div>
      <p>${w.items.map(it => `${exName(data, it.exId)} (${it.sets.length})`).join(' · ')}</p>
      <div class="acts"><button onClick=${() => begin(w)}>Wiederholen</button><button class="del" onClick=${() => setDel(w)}>Löschen</button></div>
    </div>`)}
    ${del && html`<${Sheet} title="Training löschen?" onClose=${() => setDel(null)}>
      <p>${dDate(del.date)} wird endgültig gelöscht, auch aus der Historie.</p>
      <div class="acts"><button class="del" onClick=${() => { setData(d => ({...d, workouts: d.workouts.filter(x => x.id !== del.id)})); setDel(null); }}>Löschen</button>
      <button onClick=${() => setDel(null)}>Abbrechen</button></div><//>`}
  <//>`;
}

// ---------- Historie ----------
function useWidth() {
  const r = useRef(null); const [w, setW] = useState(320);
  useLayoutEffect(() => { if (!r.current) return; setW(r.current.clientWidth); const ro = new ResizeObserver(([en]) => setW(en.contentRect.width)); ro.observe(r.current); return () => ro.disconnect(); }, []);
  return [r, w];
}

function monthly(data, exId) {
  const m = new Map();
  for (const w of data.workouts) {
    const it = w.items.find(i => i.exId === exId); if (!it || !it.sets.length) continue;
    const d = new Date(w.date), k = monKey(d), mx = Math.max(...it.sets.map(s => toNum(s.kg)));
    if (!m.has(k) || m.get(k).kg < mx) m.set(k, {k, d: new Date(d.getFullYear(), d.getMonth(), 1), kg: mx});
  }
  return [...m.values()].sort((a, b) => a.k.localeCompare(b.k))
    .map(x => ({...x, label: x.d.toLocaleDateString('de-DE', {month: 'short'}).replace('.', '') + ' ' + String(x.d.getFullYear()).slice(2)}));
}

function LineChart({data}) {
  const [ref, w] = useWidth(); const [hi, setHi] = useState(data.length - 1);
  useEffect(() => setHi(data.length - 1), [data.length, data[0] && data[0].k]);
  const h = 220, L = 36, R = 16, T = 28, B = 28, n = data.length;
  const vals = data.map(d => d.kg), mn = Math.min(...vals), mx = Math.max(...vals);
  const span = Math.max(mx - mn, 5), step = [2.5, 5, 10, 20, 25, 50].find(s => s * 3 >= span * 1.2) || 100;
  const lo = Math.max(0, Math.floor((mn - STEP) / step) * step), top = lo + step * Math.max(3, Math.ceil((mx + STEP - lo) / step));
  const x = i => n === 1 ? (L + w - R) / 2 : L + i * (w - L - R) / (n - 1), y = v => T + (1 - (v - lo) / (top - lo)) * (h - T - B);
  const ticks = []; for (let t = lo; t <= top + 0.01; t += step) ticks.push(t);
  const path = data.map((d, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(d.kg).toFixed(1)).join(' ');
  const area = n > 1 ? path + ` L${x(n - 1)} ${h - B} L${x(0)} ${h - B} Z` : '';
  const pick = ev => { if (n < 2) return; const r = ev.currentTarget.getBoundingClientRect(); const i = Math.round((ev.clientX - r.left - L) / ((w - L - R) / (n - 1))); setHi(Math.max(0, Math.min(n - 1, i))); };
  const sel = data[Math.min(hi, n - 1)], tx = Math.min(Math.max(x(Math.min(hi, n - 1)), 80), w - 80);
  const every = Math.ceil(n / Math.max(2, Math.floor((w - L - R) / 64)));
  return html`<div ref=${ref} class="chart"><svg width=${w} height=${h} onPointerMove=${pick} onPointerDown=${pick} style=${{touchAction: 'pan-y'}} role="img" aria-label="Höchstgewicht pro Monat">
    <defs><linearGradient id="ar" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#3aa6ff" stop-opacity=".35"/><stop offset="1" stop-color="#3aa6ff" stop-opacity="0"/></linearGradient></defs>
    ${ticks.map((t, i) => html`<g key=${i}><line x1=${L} x2=${w - R} y1=${y(t)} y2=${y(t)} stroke="#3a414b" stroke-width="1"/><text x=${L - 8} y=${y(t) + 4} text-anchor="end" class="ax">${fmt(t)}</text></g>`)}
    ${data.map((p, i) => ((n - 1 - i) % every === 0) && html`<text key=${'m' + i} x=${x(i)} y=${h - 8} text-anchor=${i === n - 1 && n > 1 ? 'end' : (i === 0 && n > 1 ? 'start' : 'middle')} class="ax">${p.label}</text>`)}
    ${area && html`<path d=${area} fill="url(#ar)"/>`}
    <path d=${path} fill="none" stroke="#3aa6ff" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>
    <line x1=${x(hi)} x2=${x(hi)} y1=${T - 6} y2=${h - B} stroke="#8a929e" stroke-dasharray="3 3"/>
    ${data.map((p, i) => html`<circle key=${'c' + i} cx=${x(i)} cy=${y(p.kg)} r=${i === hi ? 6 : 4} fill=${p.kg === mx ? '#ffd23f' : (i === hi ? '#ff8a1f' : '#3aa6ff')} stroke="#262b32" stroke-width="2"/>`)}
    <text x=${tx} y=${14} text-anchor="middle" class="tt">${sel.d.toLocaleDateString('de-DE', {month: 'long', year: 'numeric'})}: ${fmt(sel.kg)} kg</text>
  </svg></div>`;
}

function History({data}) {
  const used = data.exercises.filter(e => data.workouts.some(w => w.items.some(i => i.exId === e.id)));
  const [sel, setSel] = useState(used[0] && used[0].id);
  const e = used.find(x => x.id === sel) || used[0];
  return html`<${React.Fragment}>
    <header class="top"><span class="t" style=${{color: 'var(--ink)', fontWeight: 800}}>HotIron</span></header>
    <h1>Historie</h1>
    <p class="sub">Dein Höchstgewicht pro Monat, über alle Sätze einer Übung.</p>
    ${!e ? html`<p class="empty">Noch keine Daten. Nach dem ersten gespeicherten Training siehst du hier deinen Verlauf.</p>` : (() => {
      const m = monthly(data, e.id), cur = m[m.length - 1].kg, first = m[0].kg, best = Math.max(...m.map(d => d.kg)), diff = cur - first;
      return html`
      <div class="chips">${used.map(x => html`<button key=${x.id} class=${'chip' + (x.id === e.id ? ' on' : '')} aria-pressed=${x.id === e.id} onClick=${() => setSel(x.id)}>${x.name}</button>`)}</div>
      <div class="hero"><div><b>${fmt(best)} kg</b><span>Rekord</span></div>
        <div><b class=${diff >= 0 ? 'up' : 'dn'}>${diff >= 0 ? '+' : '−'}${fmt(Math.abs(diff))} kg</b><span>seit ${m[0].label}</span></div></div>
      <${LineChart} data=${m}/>
      <h2 class="h2">Monat für Monat</h2>
      <div class="mlist">${m.slice().reverse().map((d, i) => html`<div key=${i} class=${d.kg === best ? 'pb' : ''}><span>${d.label}</span><i><em style=${{width: (d.kg / best * 100) + '%'}}></em></i><span>${fmt(d.kg)} kg${d.kg === best ? ' ★' : ''}</span></div>`)}</div>`;
    })()}
  <//>`;
}

// ---------- Daten: Export / Import ----------
function DataView({data, setData}) {
  const [msg, setMsg] = useState(null);
  const [pending, setPending] = useState(null);
  const [persist, setPersist] = useState(null);
  const fileRef = useRef(null);
  useEffect(() => { navigator.storage && navigator.storage.persisted && navigator.storage.persisted().then(setPersist).catch(() => {}); }, []);

  const doExport = async () => {
    const out = {app: 'HotIron', version: DATA_VERSION, exportedAt: new Date().toISOString(), exercises: data.exercises, workouts: data.workouts};
    const d = new Date(), name = `hotiron-backup-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.json`;
    const blob = new Blob([JSON.stringify(out, null, 1)], {type: 'application/json'});
    const file = new File([blob], name, {type: 'application/json'});
    try {
      if (navigator.canShare && navigator.canShare({files: [file]})) {
        await navigator.share({files: [file], title: 'HotIron Backup'});
        setMsg({ok: true, t: 'Backup erstellt. Speichere es am besten in „Dateien“ oder iCloud Drive.'});
        return;
      }
    } catch (e) { if (e && e.name === 'AbortError') return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    setMsg({ok: true, t: `Backup „${name}“ wurde heruntergeladen.`});
  };

  const onFile = async ev => {
    const f = ev.target.files && ev.target.files[0]; ev.target.value = '';
    if (!f) return;
    try {
      const j = JSON.parse(await f.text());
      if (!j || !Array.isArray(j.exercises) || !Array.isArray(j.workouts)) throw new Error('kein HotIron-Backup');
      const ok = j.exercises.every(e => e && typeof e.id === 'string' && typeof e.name === 'string')
        && j.workouts.every(w => w && typeof w.id === 'string' && typeof w.date === 'string' && Array.isArray(w.items));
      if (!ok) throw new Error('Datei ist beschädigt');
      setPending(j); setMsg(null);
    } catch (e) { setMsg({ok: false, t: 'Import nicht möglich: ' + (e.message || 'Datei unlesbar') + '.'}); }
  };

  const applyImport = mode => {
    const j = pending; setPending(null);
    try { localStorage.setItem(KEY_BEFORE_IMPORT, JSON.stringify(data)); } catch (e) {}
    setData(d => {
      if (mode === 'replace') return {...d, exercises: j.exercises, workouts: j.workouts};
      const ex = [...d.exercises]; const idMap = {};
      for (const e of j.exercises) {
        const same = ex.find(x => x.id === e.id) || ex.find(x => x.name.toLowerCase() === e.name.toLowerCase());
        if (same) idMap[e.id] = same.id; else { ex.push(e); idMap[e.id] = e.id; }
      }
      const have = new Set(d.workouts.map(w => w.id));
      const add = j.workouts.filter(w => !have.has(w.id)).map(w => ({...w, items: w.items.map(it => ({...it, exId: idMap[it.exId] || it.exId}))}));
      return {...d, exercises: ex, workouts: [...d.workouts, ...add]};
    });
    setMsg({ok: true, t: mode === 'replace' ? `Import fertig: ${j.workouts.length} Trainings übernommen.` : 'Import fertig: Daten wurden zusammengeführt.'});
  };

  const sets = data.workouts.reduce((n, w) => n + w.items.reduce((m, i) => m + i.sets.length, 0), 0);
  return html`<${React.Fragment}>
    <header class="top"><span class="t" style=${{color: 'var(--ink)', fontWeight: 800}}>HotIron</span></header>
    <h1>Daten</h1>
    <p class="sub">Alles wird nur auf diesem iPhone gespeichert. Mach regelmäßig ein Backup, besonders bevor du die App neu installierst.</p>
    <div class="stat"><div><b>${data.workouts.length}</b><span>Trainings</span></div><div><b>${data.exercises.length}</b><span>Übungen</span></div><div><b>${sets}</b><span>Sätze</span></div></div>
    <button class="big" onClick=${doExport}>Backup exportieren</button>
    <button class="big sec" onClick=${() => fileRef.current.click()}>Backup importieren</button>
    <input ref=${fileRef} class="hidden" type="file" accept="application/json,.json" onChange=${onFile}/>
    ${msg && html`<div class=${'msg' + (msg.ok ? '' : ' err')} role="status">${msg.t}</div>`}
    ${persist === false && html`<p class="note">Tipp: Füge HotIron über „Teilen → Zum Home-Bildschirm“ hinzu und öffne es von dort. Dann bleiben die Daten dauerhaft erhalten und die App startet auch ohne Empfang.</p>`}
    ${pending && html`<${Sheet} title="Backup importieren" onClose=${() => setPending(null)}>
      <p>Das Backup enthält ${pending.workouts.length} Trainings und ${pending.exercises.length} Übungen${pending.exportedAt ? ` (vom ${new Date(pending.exportedAt).toLocaleDateString('de-DE')})` : ''}.</p>
      <div class="acts">
        <button class="pri" onClick=${() => applyImport('merge')}>Zusammenführen</button>
        <button class="del" onClick=${() => applyImport('replace')}>Alles ersetzen</button>
        <button onClick=${() => setPending(null)}>Abbrechen</button></div><//>`}
  <//>`;
}

// ---------- App ----------
function App() {
  const [data, setData] = useState(load);
  const [tab, setTab] = useState('train');
  const [saveErr, setSaveErr] = useState(false);
  useEffect(() => { setSaveErr(!save(data)); }, [data]);
  useEffect(() => { navigator.storage && navigator.storage.persist && navigator.storage.persist().catch(() => {}); }, []);
  const go = t => { setTab(t); window.scrollTo(0, 0); };
  return html`<${React.Fragment}>
    ${saveErr && html`<div class="msg err" style=${{marginTop: 'calc(10px + env(safe-area-inset-top))'}}>Speichern fehlgeschlagen. Bitte exportiere ein Backup.</div>`}
    ${tab === 'train' && (data.current ? html`<${Workout} data=${data} setData=${setData}/>` : html`<${Start} data=${data} setData=${setData}/>`)}
    ${tab === 'hist' && html`<${History} data=${data}/>`}
    ${tab === 'data' && html`<${DataView} data=${data} setData=${setData}/>`}
    <nav class="tabbar" aria-label="Bereiche">
      <button class=${tab === 'train' ? 'on' : ''} aria-current=${tab === 'train' ? 'page' : null} onClick=${() => go('train')}><${IcoTrain}/>Training</button>
      <button class=${tab === 'hist' ? 'on' : ''} aria-current=${tab === 'hist' ? 'page' : null} onClick=${() => go('hist')}><${IcoHist}/>Historie</button>
      <button class=${tab === 'data' ? 'on' : ''} aria-current=${tab === 'data' ? 'page' : null} onClick=${() => go('data')}><${IcoData}/>Daten</button>
    </nav>
  <//>`;
}

ReactDOM.createRoot(document.getElementById('app')).render(html`<${App}/>`);
}
