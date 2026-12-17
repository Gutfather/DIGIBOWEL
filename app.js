/* KSK Bowel Health Diary: user interface.
   Views: setup, home (calendar), day entry, week table, summary, KSK survey, data. */
(function () {
  'use strict';
  const K = window.KSK, C = K.config, D = K.date;
  let state = K.store.load();
  let view = { name: 'home', arg: null };

  const app = document.getElementById('app');
  const titleEl = document.getElementById('title');
  const backBtn = document.getElementById('back');
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (v, p = 1) => (v === null || v === undefined ? '–' : Number.isInteger(v) ? String(v) : v.toFixed(p));
  const isKSK = () => state.profile.arm === 'KSK';

  function toast(msg) {
    const t = document.getElementById('toast');
    t.textContent = msg; t.classList.add('show');
    clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), 2200);
  }
  function persist(msg) { if (K.store.save(state)) { if (msg) toast(msg); } else toast('Could not save: phone storage is full or blocked'); }

  /* ---------- navigation ---------- */
  function go(name, arg = null, push = true) {
    view = { name, arg };
    if (push) history.pushState(view, '');
    render();
    window.scrollTo(0, 0);
  }
  window.addEventListener('popstate', e => { view = e.state || { name: 'home' }; render(); });
  backBtn.addEventListener('click', () => history.back());

  document.querySelectorAll('.tabbar button').forEach(b => b.addEventListener('click', () => go(b.dataset.view)));

  function render() {
    const ready = state.profile.studyId && state.profile.startDate && state.profile.arm;
    if (!ready && view.name !== 'data') view = { name: 'setup' };
    document.querySelector('.tabbar').hidden = !ready;
    const fn = { setup: vSetup, home: vHome, day: vDay, week: vWeek, summary: vSummary, survey: vSurvey, data: vData }[view.name] || vHome;
    fn(view.arg);
    backBtn.hidden = !['day', 'week'].includes(view.name);
    document.querySelectorAll('.tabbar button').forEach(b => b.classList.toggle('on', b.dataset.view === view.name ||
      (view.name === 'day' && b.dataset.view === 'home') || (view.name === 'week' && b.dataset.view === 'summary')));
  }

  /* ---------- setup ---------- */
  function vSetup() {
    titleEl.textContent = 'Set up diary';
    const p = state.profile;
    app.innerHTML = `
      <section class="card">
        <p class="lead">This diary is filled once a day for 10 weeks: 2 run-in weeks, then 8 weeks of treatment.
        It replaces the paper Bowel Diary pages of the study CRF. Entries stay on this phone until you export them.</p>
        <p class="muted small">To be completed by the study team at enrolment.</p>
        <label class="field">Study ID
          <input id="sid" value="${esc(p.studyId)}" autocomplete="off" placeholder="e.g. KSK-014" required></label>
        <label class="field">Study arm
          <select id="arm">${['', ...C.arms.map(a => a.id)].map(id => `<option value="${id}" ${p.arm === id ? 'selected' : ''}>${id ? esc(C.arms.find(a => a.id === id).label) : 'Choose…'}</option>`).join('')}</select></label>
        <label class="field">Run-in start date (Week −2, Day 1)
          <input id="start" type="date" value="${esc(p.startDate || D.today())}"></label>
        <p class="muted small">Treatment starts 14 days after this date. Use the study ID only. Do not enter the patient's name.</p>
        <button class="btn primary" id="go">Start diary</button>
      </section>`;
    document.getElementById('go').onclick = () => {
      const sid = document.getElementById('sid').value.trim();
      const arm = document.getElementById('arm').value;
      const start = document.getElementById('start').value;
      if (!sid || !arm || !start) return toast('Please fill all three fields');
      state.profile = { studyId: sid, arm, startDate: start };
      persist('Diary ready');
      go('home', null, false);
    };
  }

  /* ---------- home: today + 10-week calendar ---------- */
  function vHome() {
    titleEl.textContent = 'Bowel Diary';
    const p = state.profile, t = D.today(), pos = K.position(p.startDate, t);
    const last = D.addDays(p.startDate, K.TOTAL_DAYS - 1);
    let banner;
    if (pos) {
      const done = !!state.entries[t];
      banner = `<section class="card today">
        <div class="eyebrow">${esc(K.weekLabel(pos.week))} · Day ${pos.day}</div>
        <h2>${esc(D.fmtDate(t))}</h2>
        <p>${done ? 'Today is filled in. You can still change it.' : 'Today is not filled in yet.'}</p>
        <button class="btn primary" data-day="${t}">${done ? 'Edit today' : 'Fill today’s diary'}</button>
        ${pos.week === 1 && pos.day === 1 ? '<p class="note">Treatment starts today.</p>' : ''}
      </section>`;
    } else if (t < p.startDate) {
      banner = `<section class="card today"><h2>Diary starts ${esc(D.fmtDate(p.startDate))}</h2><p class="muted">Come back on that day to make the first entry.</p></section>`;
    } else {
      banner = `<section class="card today"><h2>Diary complete</h2><p class="muted">The 10-week diary ended on ${esc(D.fmtDate(last))}.${isKSK() ? ' Please fill the KSK questionnaire if not done.' : ''} Then hand this phone to the study team or export your data.</p></section>`;
    }

    const filled = Object.keys(state.entries).filter(k => K.position(p.startDate, k)).length;
    const elapsed = Math.max(0, Math.min(K.TOTAL_DAYS, D.diffDays(p.startDate, t) + 1));
    const missed = [];
    for (let i = 0; i < elapsed; i++) { const iso = D.addDays(p.startDate, i); if (iso < t && !state.entries[iso]) missed.push(iso); }

    const rows = C.weeks.map(w => {
      const cells = [1, 2, 3, 4, 5, 6, 7].map(d => {
        const iso = K.dateFor(p.startDate, w, d);
        const cls = state.entries[iso] ? 'done' : iso > t ? 'future' : iso === t ? 'now' : 'miss';
        return `<button class="cell ${cls}" data-day="${iso}" ${iso > t ? 'disabled' : ''} title="${esc(D.fmtDate(iso))}">${D.parseISO(iso).getDate()}</button>`;
      }).join('');
      return `<div class="cal-row"><button class="wk" data-week="${w}">${w < 0 ? 'Run-in ' + w : 'Wk ' + w}</button>${cells}</div>`;
    }).join('');

    app.innerHTML = `${banner}
      <section class="card">
        <div class="row between"><h3>10-week calendar</h3><span class="muted small">${filled}/${K.TOTAL_DAYS} days</span></div>
        <div class="progress"><span style="width:${(filled / K.TOTAL_DAYS) * 100}%"></span></div>
        ${missed.length ? `<p class="warn small">${missed.length} past day${missed.length > 1 ? 's' : ''} not filled. Tap a red day to fill it in.</p>` : ''}
        <div class="cal">${rows}</div>
        <div class="legend small"><span class="cell done"></span>Filled <span class="cell miss"></span>Missed <span class="cell now"></span>Today</div>
        <p class="muted small">Tap a week label to see that week as a table.</p>
      </section>
      <p class="muted small center">ID ${esc(p.studyId)} · ${esc(C.arms.find(a => a.id === p.arm)?.label || '')}</p>`;

    app.querySelectorAll('[data-day]').forEach(b => b.onclick = () => go('day', b.dataset.day));
    app.querySelectorAll('[data-week]').forEach(b => b.onclick = () => go('week', Number(b.dataset.week)));
  }

  /* ---------- day entry ---------- */
  function scale(name, val, labels, min = 1) {
    return `<div class="scale${labels.length === 2 ? ' two' : ''}" role="radiogroup">${labels.map((l, i) => {
      const v = i + min;
      return `<label class="opt"><input type="radio" name="${name}" value="${v}" ${Number(val) === v ? 'checked' : ''}><span>${labels.length === 2 ? '' : `<b>${v}</b>`}${esc(l)}</span></label>`;
    }).join('')}</div>`;
  }
  function stepper(id, val, max = 20) {
    return `<div class="stepper" data-id="${id}"><button type="button" data-d="-1" aria-label="less">−</button>
      <input id="${id}" type="number" inputmode="numeric" min="0" max="${max}" value="${esc(val ?? 0)}"><button type="button" data-d="1" aria-label="more">+</button></div>`;
  }

  function vDay(iso) {
    const p = state.profile, pos = K.position(p.startDate, iso);
    if (!pos) return go('home', null, false);
    titleEl.textContent = `${K.weekLabel(pos.week)} · Day ${pos.day}`;
    const e = state.entries[iso] || {};
    const showKSK = isKSK() && K.isTreatment(pos.week);
    const showRescue = K.isTreatment(pos.week);
    const it = id => C.items.find(i => i.id === id);
    const sev = id => `<fieldset class="q bm-only-${!!it(id).bm}"><legend>${it(id).no}. ${esc(it(id).label)}</legend>${scale(id, e[id], C.severity)}</fieldset>`;

    app.innerHTML = `
      <form id="f" class="card" novalidate>
        <div class="row between"><h2>${esc(D.fmtDate(iso))}</h2>${state.entries[iso] ? '<span class="pill">Saved</span>' : ''}</div>
        <p class="muted small">Answer for the whole day (24 hours).</p>

        <fieldset class="q"><legend>1. How many times did you pass stool today?</legend>${stepper('totalBM', e.totalBM)}</fieldset>

        ${showRescue ? `<fieldset class="q"><legend>Did you take rescue medicine (bisacodyl) today?</legend>
          ${scale('rescueTaken', e.rescueTaken ? 1 : e.rescueTaken === false ? 0 : '', ['No', 'Yes'], 0)}</fieldset>` : ''}

        <div class="bmblock">
          <fieldset class="q"><legend>Of these, how many came within 24 hours after taking bisacodyl?</legend>
            <p class="hint">Write 0 if you took no bisacodyl in the last 24 hours.</p>${stepper('rescueBM', e.rescueBM)}</fieldset>
          <fieldset class="q"><legend>How many of the others left you feeling completely empty?</legend>
            <p class="hint">These are complete spontaneous bowel movements (CSBM).</p>${stepper('completeBM', e.completeBM)}</fieldset>
          <div class="derived" id="derived"></div>

          <fieldset class="q"><legend>2. Stool consistency: pick the type closest to most of today’s stools</legend>
            <div class="bristol">${C.bristol.map(b => `<label class="opt"><input type="radio" name="bristol" value="${b.v}" ${Number(e.bristol) === b.v ? 'checked' : ''}>
              <span><i class="bs bs${b.v}" aria-hidden="true"></i><b>Type ${b.v}</b>${esc(b.text)}</span></label>`).join('')}</div></fieldset>
          ${sev('straining')}${sev('incomplete')}${sev('manual')}${sev('blockage')}
          <fieldset class="q"><legend>10. Time spent in toilet (minutes, average per visit)</legend>
            <input class="num" id="toiletMin" type="number" inputmode="numeric" min="0" max="240" value="${esc(e.toiletMin ?? '')}"></fieldset>
        </div>
        <p class="note nobm">No stool today, so the stool questions are skipped.</p>

        ${sev('pain')}${sev('bloating')}${sev('discomfort')}

        ${showKSK ? `<fieldset class="q"><legend>11. Did you do the KSK cycle today?</legend>
          ${scale('kskDone', e.kskDone ? 1 : e.kskDone === false ? 0 : '', ['No', 'Yes'], 0)}
          <label class="field ksk-gap">Minutes between finishing KSK and passing stool
            <input class="num" id="kskGapMin" type="number" inputmode="numeric" min="0" max="1440" value="${esc(e.kskGapMin ?? '')}"></label></fieldset>` : ''}

        <label class="field">Anything else today? (optional)<textarea id="notes" rows="2" maxlength="500">${esc(e.notes || '')}</textarea></label>

        <div class="actions">
          <button class="btn primary" type="submit">Save</button>
          ${state.entries[iso] ? '<button class="btn ghost danger" type="button" id="del">Delete this day</button>' : ''}
        </div>
      </form>
      <div class="row between daynav">
        <button class="btn ghost" id="prev" ${pos.index === 0 ? 'disabled' : ''}>‹ Previous day</button>
        <button class="btn ghost" id="next" ${pos.index === K.TOTAL_DAYS - 1 || D.addDays(iso, 1) > D.today() ? 'disabled' : ''}>Next day ›</button>
      </div>`;

    const f = document.getElementById('f');
    const getNum = id => { const el = document.getElementById(id); return el && el.value !== '' ? Number(el.value) : null; };
    const getRadio = n => { const el = f.querySelector(`input[name="${n}"]:checked`); return el ? Number(el.value) : null; };

    f.querySelectorAll('.stepper').forEach(s => s.querySelectorAll('button').forEach(b => b.onclick = () => {
      const inp = s.querySelector('input');
      inp.value = Math.max(0, Math.min(Number(inp.max), (Number(inp.value) || 0) + Number(b.dataset.d)));
      sync();
    }));
    f.addEventListener('input', sync);
    f.addEventListener('change', sync);

    function sync() {
      const total = getNum('totalBM') || 0;
      const resc = Math.min(getNum('rescueBM') || 0, total);
      const sbm = total - resc;
      const comp = Math.min(getNum('completeBM') || 0, sbm);
      f.classList.toggle('has-bm', total > 0);
      // Rescue-linked stools only matter in treatment weeks, when bisacodyl is allowed.
      f.querySelector('.bmblock').querySelector('.q').hidden = !showRescue;
      document.getElementById('derived').innerHTML = total
        ? `Spontaneous: <b>${sbm}</b> · Complete (CSBM): <b>${comp}</b>${(getNum('completeBM') || 0) > sbm ? ' <span class="warn">(cannot be more than spontaneous)</span>' : ''}`
        : '';
      const gap = f.querySelector('.ksk-gap');
      if (gap) gap.hidden = getRadio('kskDone') !== 1;
    }
    sync();

    f.onsubmit = ev => {
      ev.preventDefault();
      const total = getNum('totalBM') || 0;
      const entry = { totalBM: total, savedAt: new Date().toISOString() };
      const missing = [];
      if (showRescue) { const r = getRadio('rescueTaken'); if (r === null) missing.push('rescue medicine'); entry.rescueTaken = r === 1; }
      if (total > 0) {
        entry.rescueBM = showRescue ? Math.min(getNum('rescueBM') || 0, total) : 0;
        entry.completeBM = Math.min(getNum('completeBM') || 0, total - entry.rescueBM);
        entry.bristol = getRadio('bristol');
        ['straining', 'incomplete', 'manual', 'blockage'].forEach(k => { entry[k] = getRadio(k); });
        entry.toiletMin = getNum('toiletMin');
        if (entry.bristol === null) missing.push('stool type');
        ['straining', 'incomplete', 'manual', 'blockage'].forEach(k => entry[k] === null && missing.push(it(k).short.toLowerCase()));
        if (entry.toiletMin === null) missing.push('time in toilet');
      } else { entry.rescueBM = 0; entry.completeBM = 0; }
      ['pain', 'bloating', 'discomfort'].forEach(k => { entry[k] = getRadio(k); if (entry[k] === null) missing.push(it(k).short.toLowerCase()); });
      if (showKSK) {
        const k = getRadio('kskDone');
        if (k === null) missing.push('KSK done');
        entry.kskDone = k === 1;
        entry.kskGapMin = k === 1 ? getNum('kskGapMin') : null;
      }
      entry.notes = document.getElementById('notes').value.trim();
      if (missing.length) return toast('Please answer: ' + missing.join(', '));
      state.entries[iso] = entry;
      persist('Saved');
      history.back();
    };
    const del = document.getElementById('del');
    if (del) del.onclick = () => { if (confirm('Delete the entry for ' + D.fmtDate(iso) + '?')) { delete state.entries[iso]; persist('Deleted'); history.back(); } };
    document.getElementById('prev').onclick = () => go('day', D.addDays(iso, -1));
    document.getElementById('next').onclick = () => go('day', D.addDays(iso, 1));
  }

  /* ---------- week table (mirrors the CRF page) ---------- */
  function vWeek(w) {
    titleEl.textContent = 'Bowel Diary · ' + K.weekLabel(w);
    const p = state.profile, s = K.weekSummary(state, w), treat = K.isTreatment(w);
    const items = C.items.filter(i => !i.kskOnly || (treat && isKSK()));
    const dates = [1, 2, 3, 4, 5, 6, 7].map(d => K.dateFor(p.startDate, w, d));
    const head = dates.map((iso, i) => `<th><button class="link" data-day="${iso}" ${iso > D.today() ? 'disabled' : ''}>Day ${i + 1}<small>${D.parseISO(iso).getDate()}/${D.parseISO(iso).getMonth() + 1}</small></button></th>`).join('');
    const body = items.map(it => {
      const cells = s.items[it.id].days.map((v, i) => `<td class="${state.entries[dates[i]] ? '' : 'empty'}">${fmt(v)}</td>`).join('');
      const avg = it.id === 'sbm' ? `${fmt(s.sbmWeek)} /wk` : fmt(s.items[it.id].mean, 1);
      return `<tr><th scope="row">${it.no}. ${esc(it.short)}</th>${cells}<td class="avg">${avg}</td></tr>`;
    }).join('');
    const i = C.weeks.indexOf(w);
    app.innerHTML = `
      <section class="card">
        <p class="muted small">Scores 1 = not at all … 5 = an extreme amount. Tap a day to open it.</p>
        <div class="tablewrap"><table class="grid">
          <thead><tr><th>Bowel habit</th>${head}<th>Weekly avg</th></tr></thead>
          <tbody>${body}</tbody></table></div>
        <div class="kpis">
          <div><b>${fmt(s.csbmWeek)}</b><span>CSBM this week</span></div>
          ${treat ? `<div><b>${fmt(s.rescueDays)}</b><span>Rescue bisacodyl days</span></div>` : ''}
          <div><b>${s.daysLogged}/7</b><span>Days filled</span></div>
        </div>
      </section>
      <div class="row between daynav">
        <button class="btn ghost" id="pw" ${i === 0 ? 'disabled' : ''}>‹ ${i > 0 ? esc(K.weekLabel(C.weeks[i - 1])) : ''}</button>
        <button class="btn ghost" id="nw" ${i === C.weeks.length - 1 ? 'disabled' : ''}>${i < C.weeks.length - 1 ? esc(K.weekLabel(C.weeks[i + 1])) : ''} ›</button>
      </div>`;
    app.querySelectorAll('[data-day]').forEach(b => b.onclick = () => go('day', b.dataset.day));
    document.getElementById('pw').onclick = () => go('week', C.weeks[i - 1]);
    document.getElementById('nw').onclick = () => go('week', C.weeks[i + 1]);
  }

  /* ---------- summary (CRF "Bowel Diary – Average" page) ---------- */
  function vSummary() {
    titleEl.textContent = 'Summary';
    const s = K.studySummary(state), tw = C.treatmentWeeks;
    const items = C.items.filter(i => !i.kskOnly || isKSK());
    const rows = items.map(it => {
      const cell = w => it.id === 'sbm' ? fmt(s.weeks[w].sbmWeek) : fmt(s.weeks[w].items[it.id].mean, 1);
      const base = it.id === 'sbm' ? fmt(s.baseline.sbmWeek, 1) : it.kskOnly ? '' : fmt(s.baseline.items[it.id], 1);
      const tr = it.id === 'sbm' ? fmt(s.treatment.sbmWeek, 1) : fmt(s.treatment.items[it.id], 1);
      return `<tr><th scope="row">${it.no}. ${esc(it.short)}${it.id === 'sbm' ? ' /wk' : ''}</th><td class="base">${base}</td>${tw.map(w => `<td>${cell(w)}</td>`).join('')}<td class="avg">${tr}</td></tr>`;
    }).join('');
    const extra = `
      <tr class="sep"><th scope="row">CSBM /wk</th><td class="base">${fmt(s.baseline.csbmWeek, 1)}</td>${tw.map(w => `<td>${fmt(s.weeks[w].csbmWeek)}</td>`).join('')}<td class="avg">${fmt(s.treatment.csbmWeek, 1)}</td></tr>
      <tr><th scope="row">Rescue bisacodyl days</th><td class="base"></td>${tw.map(w => `<td>${fmt(s.weeks[w].rescueDays)}</td>`).join('')}<td class="avg">${fmt(s.treatment.rescueDays)} total</td></tr>
      <tr><th scope="row">Days filled</th><td class="base">${C.runInWeeks.reduce((a, w) => a + s.weeks[w].daysLogged, 0)}/14</td>${tw.map(w => `<td>${s.weeks[w].daysLogged}/7</td>`).join('')}<td></td></tr>`;
    const r = C.responder, R = s.responder;
    app.innerHTML = `
      <section class="card">
        <p class="muted small">Baseline is the mean of the two run-in weeks. Weekly values are means of daily scores; stool frequency and CSBM are weekly totals. Tap a week to see its days.</p>
        <div class="tablewrap"><table class="grid">
          <thead><tr><th>Bowel habit</th><th class="base">Baseline</th>${tw.map(w => `<th><button class="link" data-week="${w}">Wk ${w}</button></th>`).join('')}<th>Wk 1–8 avg</th></tr></thead>
          <tbody>${rows}${extra}</tbody></table></div>
      </section>
      <section class="card">
        <h3>CSBM responder</h3>
        <p class="small muted">Weeks with ≥${r.minCSBM} CSBM and at least ${r.minRise} more than baseline; responder if ≥${r.minWeeks} of ${tw.length} weeks.</p>
        <p><b>${R.weeks}</b> of ${R.assessable} complete weeks met the target ·
          ${R.responder === null ? '<span class="muted">needs all 8 treatment weeks</span>' : R.responder ? '<span class="pill ok">Responder</span>' : '<span class="pill">Non-responder</span>'}</p>
      </section>
      <section class="card"><h3>Run-in weeks</h3><div class="row gap">${C.runInWeeks.map(w => `<button class="btn ghost" data-week="${w}">${esc(K.weekLabel(w))}</button>`).join('')}</div></section>`;
    app.querySelectorAll('[data-week]').forEach(b => b.onclick = () => go('week', Number(b.dataset.week)));
  }

  /* ---------- KSK acceptability questionnaire ---------- */
  function vSurvey() {
    titleEl.textContent = 'KSK questionnaire';
    if (!isKSK()) {
      app.innerHTML = `<section class="card"><p>The KSK acceptability questionnaire is only for the KSK arm.</p></section>`;
      return;
    }
    const a = state.acceptability || {};
    const yn = (name, val) => `<div class="scale two">${['yes', 'no'].map(v => `<label class="opt"><input type="radio" name="${name}" value="${v}" ${val === v ? 'checked' : ''}><span>${v === 'yes' ? 'Yes' : 'No'}</span></label>`).join('')}</div>`;
    app.innerHTML = `
      <form id="sf" class="card" novalidate>
        <p class="muted small">Filled at the end of treatment (Week 8).${a.savedAt ? ' Last saved ' + esc(new Date(a.savedAt).toLocaleString('en-IN')) + '.' : ''}</p>
        <label class="field">Average total time taken to perform KSK (minutes)<input class="num" id="totalMin" type="number" inputmode="numeric" min="0" value="${esc(a.totalMin ?? '')}"></label>
        <fieldset class="q"><legend>Did a bowel movement start after KSK?</legend>${yn('onset', a.onset)}
          <label class="field onset-min">After how many minutes did you go to the toilet?<input class="num" id="onsetMin" type="number" inputmode="numeric" min="0" value="${esc(a.onsetMin ?? '')}"></label></fieldset>
        <fieldset class="q"><legend>Was a complete spontaneous bowel movement achieved?</legend>${yn('csbm', a.csbm)}</fieldset>
        ${C.acceptability.map(q => `<fieldset class="q"><legend>${esc(q.q)}</legend>${scale(q.id, a[q.id], q.opts)}</fieldset>`).join('')}
        <fieldset class="q"><legend>Will you recommend this method to your relatives or friends?</legend>${yn('recommend', a.recommend)}</fieldset>
        <fieldset class="q"><legend>Did you feel any discomfort or difficulty while performing KSK?</legend>${yn('difficulty', a.difficulty)}
          <label class="field diff-detail">Please describe<textarea id="difficultyDetail" rows="3">${esc(a.difficultyDetail || '')}</textarea></label></fieldset>
        <fieldset class="q"><legend>Any adverse event during or after KSK? (tick all that apply)</legend>
          <div class="checks">${C.adverseEvents.map(ae => `<label class="opt"><input type="checkbox" name="ae" value="${esc(ae)}" ${(a.ae || []).includes(ae) ? 'checked' : ''}><span>${esc(ae)}</span></label>`).join('')}</div>
          <label class="field">Other (specify)<input id="aeOther" value="${esc(a.aeOther || '')}"></label></fieldset>
        <div class="actions"><button class="btn primary" type="submit">Save questionnaire</button></div>
      </form>`;
    const f = document.getElementById('sf');
    const radio = n => f.querySelector(`input[name="${n}"]:checked`)?.value ?? null;
    const val = id => { const v = document.getElementById(id).value; return v === '' ? null : Number(v); };
    const sync = () => {
      f.querySelector('.onset-min').hidden = radio('onset') !== 'yes';
      f.querySelector('.diff-detail').hidden = radio('difficulty') !== 'yes';
    };
    f.addEventListener('change', sync); sync();
    f.onsubmit = ev => {
      ev.preventDefault();
      const out = { totalMin: val('totalMin'), onset: radio('onset'), onsetMin: radio('onset') === 'yes' ? val('onsetMin') : null, csbm: radio('csbm'),
        recommend: radio('recommend'), difficulty: radio('difficulty'),
        difficultyDetail: radio('difficulty') === 'yes' ? document.getElementById('difficultyDetail').value.trim() : '',
        ae: [...f.querySelectorAll('input[name="ae"]:checked')].map(x => x.value), aeOther: document.getElementById('aeOther').value.trim(),
        savedAt: new Date().toISOString() };
      C.acceptability.forEach(q => { const r = radio(q.id); out[q.id] = r === null ? null : Number(r); });
      const missing = C.acceptability.filter(q => out[q.id] === null).length;
      state.acceptability = out;
      persist(missing ? `Saved (${missing} rating question${missing > 1 ? 's' : ''} left blank)` : 'Questionnaire saved');
    };
  }

  /* ---------- data: export, import, investigator merge ---------- */
  function download(name, text, type) {
    const blob = new Blob([text], { type });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  const stamp = () => D.today().replace(/-/g, '');
  const safeId = () => (state.profile.studyId || 'diary').replace(/[^A-Za-z0-9_-]+/g, '_');
  const BOM = '\ufeff'; // lets Excel open UTF-8 CSV correctly

  function vData() {
    titleEl.textContent = 'Data';
    const p = state.profile, n = Object.keys(state.entries).length;
    app.innerHTML = `
      <section class="card">
        <h3>Back up / hand over</h3>
        <p class="small muted">${n} day${n === 1 ? '' : 's'} recorded for ${esc(p.studyId || 'no study ID')}. Data lives only on this device: export a backup regularly.</p>
        <div class="stack">
          <button class="btn primary" id="xjson">Export backup (.json)</button>
          <button class="btn" id="xdaily">Daily data (.csv)</button>
          <button class="btn" id="xweekly">Weekly averages (.csv)</button>
          ${isKSK() ? '<button class="btn" id="xacc">KSK questionnaire (.csv)</button>' : ''}
          <button class="btn ghost" id="print">Print / save as PDF</button>
        </div>
      </section>
      <section class="card">
        <h3>Restore</h3>
        <p class="small muted">Load a backup file. This replaces what is on this device.</p>
        <input type="file" id="imp" accept=".json,application/json">
      </section>
      <section class="card">
        <h3>Study team: combine patients</h3>
        <p class="small muted">Select several patients’ backup files to get one CSV for analysis. Nothing is uploaded; it all runs on this device.</p>
        <input type="file" id="merge" accept=".json,application/json" multiple>
        <div id="mergeOut"></div>
      </section>
      <section class="card">
        <h3>Diary settings</h3>
        <button class="btn ghost" id="edit">Change study ID, arm or start date</button>
        <button class="btn ghost danger" id="wipe">Erase all data on this device</button>
      </section>
      <p class="muted small center">CRF version ${esc(C.version)} · app data format 1</p>`;

    const $ = id => document.getElementById(id);
    $('xjson').onclick = () => download(`KSK_diary_${safeId()}_${stamp()}.json`, JSON.stringify(state, null, 2), 'application/json');
    $('xdaily').onclick = () => download(`KSK_daily_${safeId()}_${stamp()}.csv`, BOM + K.csv.toCSV([K.csv.DAILY_HEADER, ...K.csv.dailyRows(state)]), 'text/csv');
    $('xweekly').onclick = () => download(`KSK_weekly_${safeId()}_${stamp()}.csv`, BOM + K.csv.toCSV([K.csv.WEEKLY_HEADER, ...K.csv.weeklyRows(state)]), 'text/csv');
    if ($('xacc')) $('xacc').onclick = () => download(`KSK_acceptability_${safeId()}_${stamp()}.csv`, BOM + K.csv.toCSV([K.csv.ACCEPT_HEADER, K.csv.acceptRow(state)]), 'text/csv');
    $('print').onclick = printReport;
    $('imp').onchange = async ev => {
      const file = ev.target.files[0]; if (!file) return;
      try {
        const obj = K.store.normalise(JSON.parse(await file.text()));
        if (!confirm(`Replace this device's diary with ${obj.profile.studyId || 'the file'} (${Object.keys(obj.entries).length} days)?`)) return;
        state = obj; persist('Backup restored'); go('home');
      } catch (e) { toast('That file is not a KSK diary backup'); }
    };
    $('merge').onchange = async ev => {
      const files = [...ev.target.files]; if (!files.length) return;
      const daily = [K.csv.DAILY_HEADER], weekly = [K.csv.WEEKLY_HEADER], acc = [K.csv.ACCEPT_HEADER], bad = [];
      for (const fl of files) {
        try {
          const st = K.store.normalise(JSON.parse(await fl.text()));
          daily.push(...K.csv.dailyRows(st)); weekly.push(...K.csv.weeklyRows(st));
          if (st.profile.arm === 'KSK' && st.acceptability?.savedAt) acc.push(K.csv.acceptRow(st));
        } catch (e) { bad.push(fl.name); }
      }
      const ok = files.length - bad.length;
      $('mergeOut').innerHTML = `<p class="small">${ok} file${ok === 1 ? '' : 's'} combined${bad.length ? `; skipped: ${esc(bad.join(', '))}` : ''}.</p>
        <div class="stack"><button class="btn" id="mD">All daily data (.csv)</button><button class="btn" id="mW">All weekly averages (.csv)</button>
        <button class="btn" id="mA">All KSK questionnaires (.csv)</button></div>`;
      $('mD').onclick = () => download(`KSK_ALL_daily_${stamp()}.csv`, BOM + K.csv.toCSV(daily), 'text/csv');
      $('mW').onclick = () => download(`KSK_ALL_weekly_${stamp()}.csv`, BOM + K.csv.toCSV(weekly), 'text/csv');
      $('mA').onclick = () => download(`KSK_ALL_acceptability_${stamp()}.csv`, BOM + K.csv.toCSV(acc), 'text/csv');
    };
    $('edit').onclick = () => go('setup');
    $('wipe').onclick = () => {
      if (!confirm('Erase every entry on this device? Export a backup first if you need it.')) return;
      if (!confirm('Are you sure? This cannot be undone.')) return;
      state = K.store.blank(); persist('All data erased'); go('setup');
    };
  }

  /* Printable copy laid out like the paper CRF pages. */
  function printReport() {
    const p = state.profile, s = K.studySummary(state);
    const weekTable = w => {
      const x = s.weeks[w], treat = K.isTreatment(w);
      const items = C.items.filter(i => !i.kskOnly || (treat && isKSK()));
      return `<h2>BOWEL DIARY (${w < 0 ? 'week ' + w : 'week ' + w})</h2><table><thead><tr><th>Bowel habit details</th>${[1, 2, 3, 4, 5, 6, 7].map(d => `<th>Day ${d}<br><small>${K.dateFor(p.startDate, w, d)}</small></th>`).join('')}
        ${treat ? '<th>Rescue bisacodyl /wk</th><th>CSBM /wk</th>' : ''}<th>Weekly average</th></tr></thead><tbody>
        ${items.map((it, k) => `<tr><td>${it.no}. ${esc(it.label)}</td>${x.items[it.id].days.map(v => `<td>${fmt(v)}</td>`).join('')}
          ${treat ? (k === 0 ? `<td rowspan="${items.length}">${fmt(x.rescueDays)}</td><td rowspan="${items.length}">${fmt(x.csbmWeek)}</td>` : '') : ''}
          <td>${it.id === 'sbm' ? fmt(x.sbmWeek) + ' /wk' : fmt(x.items[it.id].mean, 1)}</td></tr>`).join('')}</tbody></table>`;
    };
    const avg = `<h2>BOWEL DIARY (AVERAGE)</h2><table><thead><tr><th>Bowel habit details</th><th>Baseline</th>${C.treatmentWeeks.map(w => `<th>Week ${w}</th>`).join('')}<th>Average</th></tr></thead><tbody>
      ${C.items.filter(i => !i.kskOnly).map(it => `<tr><td>${it.no}. ${esc(it.label)}</td><td>${fmt(it.id === 'sbm' ? s.baseline.sbmWeek : s.baseline.items[it.id], 1)}</td>
      ${C.treatmentWeeks.map(w => `<td>${it.id === 'sbm' ? fmt(s.weeks[w].sbmWeek) : fmt(s.weeks[w].items[it.id].mean, 1)}</td>`).join('')}
      <td>${fmt(it.id === 'sbm' ? s.treatment.sbmWeek : s.treatment.items[it.id], 1)}</td></tr>`).join('')}
      <tr><td>CSBM per week</td><td>${fmt(s.baseline.csbmWeek, 1)}</td>${C.treatmentWeeks.map(w => `<td>${fmt(s.weeks[w].csbmWeek)}</td>`).join('')}<td>${fmt(s.treatment.csbmWeek, 1)}</td></tr></tbody></table>`;
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>KSK Bowel Diary ${esc(p.studyId)}</title><style>
      body{font:11px/1.35 system-ui,sans-serif;margin:16px;color:#111}h1{font-size:16px;margin:0 0 4px}h2{font-size:13px;margin:18px 0 6px;page-break-before:auto}
      table{border-collapse:collapse;width:100%;page-break-inside:avoid}th,td{border:1px solid #888;padding:3px 4px;text-align:center}td:first-child{text-align:left}
      th{background:#eef2f1}small{color:#555}.meta{color:#333;margin-bottom:8px}@page{size:A4 landscape;margin:10mm}</style></head><body>
      <h1>KSK Bowel Health Diary (CRF v${esc(C.version)})</h1>
      <div class="meta">Study ID: <b>${esc(p.studyId)}</b> · Arm: <b>${esc(p.arm)}</b> · Run-in start: <b>${esc(p.startDate)}</b> · Printed ${esc(new Date().toLocaleString('en-IN'))}</div>
      <div>Score: 1 = Not at all, 2 = A little bit, 3 = A moderate amount, 4 = A great deal, 5 = An extreme amount</div>
      ${C.weeks.map(weekTable).join('')}${avg}<script>onload=()=>print()<\/script></body></html>`;
    const w = window.open('', '_blank');
    if (!w) return toast('Allow pop-ups to print');
    w.document.write(html); w.document.close();
  }

  history.replaceState(view, '');
  render();
})();
