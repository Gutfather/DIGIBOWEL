/* KSK Bowel Health Diary: study definitions, storage and calculations.
   Everything study-specific lives in KSK.config, so wording or schedule changes
   need no edits to app.js. */
(function () {
  'use strict';

  const SEVERITY = ['Not at all', 'A little bit', 'A moderate amount', 'A great deal', 'An extreme amount'];

  const config = {
    version: '2.0',
    storageKey: 'ksk-bowel-diary-v2',

    // Week -2 and -1 are the run-in (baseline); weeks 1–8 are treatment.
    weeks: [-2, -1, 1, 2, 3, 4, 5, 6, 7, 8],
    runInWeeks: [-2, -1],
    treatmentWeeks: [1, 2, 3, 4, 5, 6, 7, 8],

    arms: [
      { id: 'KSK', label: 'Kosthasuddhikriya (KSK)' },
      { id: 'PRU', label: 'Prucalopride' }
    ],

    // Overall responder: ≥ minCSBM CSBM/week AND ≥ minRise above baseline,
    // in at least minWeeks of the 8 treatment weeks. Change to suit the protocol.
    responder: { minCSBM: 3, minRise: 1, minWeeks: 6 },

    severity: SEVERITY,

    bristol: [
      { v: 1, text: 'Separate hard lumps, like nuts (hard to pass)' },
      { v: 2, text: 'Sausage-shaped but lumpy' },
      { v: 3, text: 'Like a sausage with cracks on the surface' },
      { v: 4, text: 'Like a sausage or snake, smooth and soft' },
      { v: 5, text: 'Soft blobs with clear-cut edges' },
      { v: 6, text: 'Fluffy, mushy pieces with ragged edges' },
      { v: 7, text: 'Watery, no solid pieces' }
    ],

    /* Diary rows, in CRF order. `bm: true` means the item only applies on a
       day with at least one bowel movement. `kskOnly` rows show for the KSK arm
       in treatment weeks. */
    items: [
      { id: 'sbm', no: 1, label: 'Stool frequency (spontaneous bowel movements)', short: 'Stool frequency (SBM)', type: 'derived' },
      { id: 'bristol', no: 2, label: 'Consistency (Bristol stool chart score)', short: 'Consistency (Bristol)', type: 'bristol', bm: true },
      { id: 'straining', no: 3, label: 'Degree of straining', short: 'Straining', type: 'severity', bm: true },
      { id: 'incomplete', no: 4, label: 'Sense of incomplete evacuation of bowel', short: 'Incomplete evacuation', type: 'severity', bm: true },
      { id: 'manual', no: 5, label: 'Manual manoeuvres (help with finger or buttock support)', short: 'Manual manoeuvres', type: 'severity', bm: true },
      { id: 'blockage', no: 6, label: 'Sense of anal blockage', short: 'Anal blockage', type: 'severity', bm: true },
      { id: 'pain', no: 7, label: 'Pain abdomen', short: 'Pain abdomen', type: 'severity' },
      { id: 'bloating', no: 8, label: 'Bloating', short: 'Bloating', type: 'severity' },
      { id: 'discomfort', no: 9, label: 'Abdominal discomfort', short: 'Abdominal discomfort', type: 'severity' },
      { id: 'toiletMin', no: 10, label: 'Time spent in toilet (minutes)', short: 'Time in toilet (min)', type: 'minutes', bm: true },
      { id: 'kskGapMin', no: 11, label: 'KSK cycle done before bowel movement (gap between KSK and SBM, minutes)', short: 'KSK → SBM gap (min)', type: 'minutes', kskOnly: true }
    ],

    acceptability: [
      { id: 'comfort', q: 'How comfortable did you feel while doing KSK?', opts: ['Very uncomfortable', 'Uncomfortable', 'No opinion', 'Comfortable', 'Very comfortable'] },
      { id: 'effort', q: 'How much effort did it take while performing KSK?', opts: ['No effort at all', 'A little effort', 'No opinion', 'A lot of effort', 'Huge effort'] },
      { id: 'fair', q: 'How fair do you feel KSK is as a treatment option for constipation?', opts: ['Very unfair', 'Unfair', 'No opinion', 'Fair', 'Very fair'] },
      { id: 'improves', q: 'Do you feel performing KSK improves constipation symptoms?', opts: ['Strongly disagree', 'Disagree', 'No opinion', 'Agree', 'Strongly agree'] },
      { id: 'confident', q: 'How confident did you feel while performing KSK at home?', opts: ['Very unconfident', 'Unconfident', 'No opinion', 'Confident', 'Very confident'] },
      { id: 'costEffective', q: 'Do you feel KSK is a cost-effective treatment option for constipation?', opts: ['Strongly disagree', 'Disagree', 'No opinion', 'Agree', 'Strongly agree'] },
      { id: 'satisfied', q: 'How satisfied are you with the treatment?', opts: SEVERITY },
      { id: 'acceptable', q: 'How acceptable was KSK to you?', opts: ['Completely unacceptable', 'Unacceptable', 'No opinion', 'Acceptable', 'Completely acceptable'] }
    ],

    adverseEvents: ['Nausea', 'Vomiting', 'Headache', 'Giddiness', 'Diarrhoea', 'Muscle spasm', 'Fall', 'Injury']
  };

  /* ---------- dates (local calendar days, no time zones involved) ---------- */
  const pad = n => String(n).padStart(2, '0');
  const toISO = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parseISO = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const addDays = (iso, n) => { const d = parseISO(iso); d.setDate(d.getDate() + n); return toISO(d); };
  const diffDays = (a, b) => Math.round((Date.UTC(...ymd(b)) - Date.UTC(...ymd(a))) / 86400000);
  function ymd(iso) { const [y, m, d] = iso.split('-').map(Number); return [y, m - 1, d]; }
  const today = () => toISO(new Date());
  const fmtDate = iso => parseISO(iso).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });

  const TOTAL_DAYS = config.weeks.length * 7; // 70

  /* Where a date falls in the study: week label (-2…8) and day 1…7. */
  function position(startDate, iso) {
    if (!startDate) return null;
    const idx = diffDays(startDate, iso);
    if (idx < 0 || idx >= TOTAL_DAYS) return null;
    return { index: idx, week: config.weeks[Math.floor(idx / 7)], day: (idx % 7) + 1 };
  }
  function dateFor(startDate, week, day) {
    const w = config.weeks.indexOf(week);
    return addDays(startDate, w * 7 + (day - 1));
  }
  const weekLabel = w => (w < 0 ? `Week ${w} (run-in)` : `Week ${w}`);
  const isTreatment = w => w > 0;

  /* ---------- storage ---------- */
  function blank() {
    return {
      meta: { app: 'ksk-bowel-diary', crfVersion: config.version, created: new Date().toISOString(), updated: null },
      profile: { studyId: '', arm: '', startDate: '' },
      entries: {},          // keyed by YYYY-MM-DD
      acceptability: {}
    };
  }
  function load() {
    try {
      const raw = localStorage.getItem(config.storageKey);
      if (!raw) return blank();
      return normalise(JSON.parse(raw));
    } catch (e) { return blank(); }
  }
  function save(state) {
    state.meta.updated = new Date().toISOString();
    try { localStorage.setItem(config.storageKey, JSON.stringify(state)); return true; }
    catch (e) { return false; }
  }
  function normalise(obj) {
    const b = blank();
    if (!obj || typeof obj !== 'object' || obj.meta?.app !== 'ksk-bowel-diary') throw new Error('Not a KSK diary file');
    return {
      meta: { ...b.meta, ...obj.meta },
      profile: { ...b.profile, ...obj.profile },
      entries: obj.entries && typeof obj.entries === 'object' ? obj.entries : {},
      acceptability: obj.acceptability && typeof obj.acceptability === 'object' ? obj.acceptability : {}
    };
  }

  /* ---------- per-day derived values ---------- */
  const num = v => (v === '' || v === null || v === undefined || isNaN(Number(v)) ? null : Number(v));

  /* SBM = bowel movements not preceded by rescue bisacodyl within 24 h.
     CSBM = SBMs with a feeling of complete emptying. */
  function derive(e) {
    if (!e) return null;
    const total = num(e.totalBM) ?? 0;
    const rescueBM = Math.min(num(e.rescueBM) ?? 0, total);
    const sbm = total - rescueBM;
    const csbm = Math.min(num(e.completeBM) ?? 0, sbm);
    return { total, sbm, csbm, rescue: !!e.rescueTaken };
  }

  function value(e, item) {
    if (!e) return null;
    if (item.id === 'sbm') return derive(e).sbm;
    if (item.bm && (num(e.totalBM) ?? 0) === 0) return null; // not applicable without a BM
    if (item.id === 'kskGapMin' && !e.kskDone) return null;
    return num(e[item.id]);
  }

  const mean = arr => { const xs = arr.filter(x => x !== null); return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null; };
  const sum = arr => { const xs = arr.filter(x => x !== null); return xs.length ? xs.reduce((a, b) => a + b, 0) : null; };

  /* Weekly summary, matching the "Weekly average score" column of the CRF.
     Stool frequency is reported as the weekly total (SBM/week) and per-day mean. */
  function weekSummary(state, week) {
    const { startDate } = state.profile;
    const days = [];
    for (let d = 1; d <= 7; d++) {
      const iso = dateFor(startDate, week, d);
      days.push({ iso, day: d, entry: state.entries[iso] || null });
    }
    const logged = days.filter(x => x.entry);
    const out = { week, daysLogged: logged.length, items: {} };
    config.items.forEach(item => {
      const vals = days.map(x => value(x.entry, item));
      out.items[item.id] = { days: vals, mean: mean(vals), total: sum(vals) };
    });
    const der = logged.map(x => derive(x.entry));
    out.sbmWeek = logged.length ? der.reduce((a, b) => a + b.sbm, 0) : null;
    out.csbmWeek = logged.length ? der.reduce((a, b) => a + b.csbm, 0) : null;
    out.rescueDays = logged.length ? der.filter(x => x.rescue).length : null;
    out.kskDays = logged.filter(x => x.entry.kskDone).length;
    return out;
  }

  function studySummary(state) {
    const weeks = {};
    config.weeks.forEach(w => { weeks[w] = weekSummary(state, w); });
    const base = config.runInWeeks.map(w => weeks[w]);
    const baseline = {
      sbmWeek: mean(base.map(w => w.sbmWeek)),
      csbmWeek: mean(base.map(w => w.csbmWeek)),
      items: {}
    };
    const treat = config.treatmentWeeks.map(w => weeks[w]);
    const treatment = { sbmWeek: mean(treat.map(w => w.sbmWeek)), csbmWeek: mean(treat.map(w => w.csbmWeek)), rescueDays: sum(treat.map(w => w.rescueDays)), items: {} };
    config.items.forEach(it => {
      baseline.items[it.id] = mean(base.map(w => w.items[it.id].mean));
      treatment.items[it.id] = mean(treat.map(w => w.items[it.id].mean));
    });

    // Responder analysis on CSBM.
    const r = config.responder;
    let respWeeks = 0, assessable = 0;
    treat.forEach(w => {
      if (w.csbmWeek === null || baseline.csbmWeek === null) return;
      assessable++;
      if (w.csbmWeek >= r.minCSBM && w.csbmWeek >= baseline.csbmWeek + r.minRise) respWeeks++;
    });
    const responder = assessable === config.treatmentWeeks.length ? respWeeks >= r.minWeeks : null;
    return { weeks, baseline, treatment, responder: { weeks: respWeeks, assessable, responder } };
  }

  /* ---------- CSV ---------- */
  const csvCell = v => {
    if (v === null || v === undefined) return '';
    const s = String(v);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const toCSV = rows => rows.map(r => r.map(csvCell).join(',')).join('\r\n');
  const round = (v, p = 2) => (v === null || v === undefined ? null : Math.round(v * 10 ** p) / 10 ** p);

  const DAILY_HEADER = ['study_id', 'arm', 'date', 'week', 'day', 'total_bm', 'rescue_bm', 'sbm', 'csbm', 'rescue_bisacodyl',
    'bristol', 'straining', 'incomplete_evacuation', 'manual_manoeuvres', 'anal_blockage', 'pain_abdomen', 'bloating',
    'abdominal_discomfort', 'toilet_min', 'ksk_done', 'ksk_gap_min', 'notes'];

  function dailyRows(state) {
    const p = state.profile, rows = [];
    Object.keys(state.entries).sort().forEach(iso => {
      const e = state.entries[iso], pos = position(p.startDate, iso), d = derive(e);
      const v = id => value(e, config.items.find(i => i.id === id));
      rows.push([p.studyId, p.arm, iso, pos?.week ?? '', pos?.day ?? '', d.total, d.total - d.sbm, d.sbm, d.csbm, e.rescueTaken ? 1 : 0,
        v('bristol'), v('straining'), v('incomplete'), v('manual'), v('blockage'), v('pain'), v('bloating'),
        v('discomfort'), v('toiletMin'), e.kskDone ? 1 : 0, v('kskGapMin'), e.notes || '']);
    });
    return rows;
  }

  const WEEKLY_HEADER = ['study_id', 'arm', 'week', 'days_logged', 'sbm_per_week', 'csbm_per_week', 'rescue_days',
    ...config.items.filter(i => i.id !== 'sbm').map(i => `mean_${i.id}`), 'mean_sbm_per_day'];

  function weeklyRows(state) {
    const p = state.profile, s = studySummary(state);
    return config.weeks.map(w => {
      const x = s.weeks[w];
      return [p.studyId, p.arm, w, x.daysLogged, x.sbmWeek, x.csbmWeek, x.rescueDays,
        ...config.items.filter(i => i.id !== 'sbm').map(i => round(x.items[i.id].mean)), round(x.items.sbm.mean)];
    });
  }

  const ACCEPT_HEADER = ['study_id', 'arm', 'total_ksk_min', 'bm_onset_after_ksk', 'onset_min', 'csbm_achieved',
    ...config.acceptability.map(q => q.id), 'recommend', 'difficulty', 'difficulty_detail',
    ...config.adverseEvents.map(a => 'ae_' + a.toLowerCase().replace(/\s+/g, '_')), 'ae_other'];

  function acceptRow(state) {
    const p = state.profile, a = state.acceptability || {};
    const yn = v => (v === 'yes' ? 1 : v === 'no' ? 0 : '');
    return [p.studyId, p.arm, a.totalMin ?? '', yn(a.onset), a.onsetMin ?? '', yn(a.csbm),
      ...config.acceptability.map(q => a[q.id] ?? ''), yn(a.recommend), yn(a.difficulty), a.difficultyDetail || '',
      ...config.adverseEvents.map(ae => ((a.ae || []).includes(ae) ? 1 : 0)), a.aeOther || ''];
  }

  window.KSK = {
    config, TOTAL_DAYS,
    date: { toISO, parseISO, addDays, diffDays, today, fmtDate },
    position, dateFor, weekLabel, isTreatment,
    store: { blank, load, save, normalise },
    derive, value, weekSummary, studySummary, round,
    csv: { toCSV, DAILY_HEADER, dailyRows, WEEKLY_HEADER, weeklyRows, ACCEPT_HEADER, acceptRow }
  };
})();
