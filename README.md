# KSK Bowel Health Diary (digital CRF v2.0)

A phone-friendly, offline web app that replaces the paper Bowel Diary pages of the KSK constipation study CRF: two run-in weeks (−2, −1), eight treatment weeks, the weekly average sheet, and the KSK acceptability questionnaire.

It is plain HTML, CSS and JavaScript. No server, no database, no build step, no internet needed once loaded.

## What's inside

```
index.html            app shell
css/styles.css        styling (large tap targets, works on small phones)
js/data.js            study definitions, calculations, CSV export  ← edit this to change wording or rules
js/app.js             screens and interaction
sw.js                 offline caching
manifest.webmanifest  lets patients "Add to Home Screen"
icons/                app icons
```

## Running it

**Quick look on a computer:** double-click `index.html`. Everything works except offline install.

**For patients (recommended):** put the folder on any static HTTPS host. GitHub Pages, Netlify Drop or the institute web server all work. Then open the link on the patient's phone and use *Add to Home Screen* (Chrome: ⋮ menu → Install app; Safari: Share → Add to Home Screen). After the first load it opens without internet.

To test locally: `python3 -m http.server 8000` in this folder, then open http://localhost:8000.

## How it maps to the CRF

| CRF page | In the app |
|---|---|
| Bowel Diary week −2, −1 | Daily entry, items 1–10 (no rescue or KSK rows, as on paper) |
| Bowel Diary weeks 1–8 | Daily entry, items 1–10 + rescue bisacodyl + item 11 (KSK→SBM gap, KSK arm only) |
| Weekly average column, Rescue/wk, CSBM/wk | Calculated automatically in the week table |
| Bowel Diary (Average) | Summary tab, with run-in baseline beside weeks 1–8 |
| KSK Acceptability Questionnaire | KSK survey tab (KSK arm only) |

**How stool counts are derived each day.** The patient enters total stools, how many came within 24 h of bisacodyl, and how many of the rest felt complete.
SBM = total − rescue-linked. CSBM = complete ones (capped at SBM). Item 1 "Stool frequency" is shown as SBM per week.

On a day with no stool, the stool-specific items (2–6, 10) are left blank and excluded from averages rather than scored as zero. Pain, bloating and discomfort are asked every day.

**Averages.** Severity items, Bristol score and minutes are the mean of the days filled. SBM and CSBM are weekly totals. Baseline is the mean of the two run-in weeks.

**Responder.** The summary flags a CSBM responder: ≥3 CSBM/week and ≥1 above baseline in ≥6 of 8 weeks. That is a placeholder, so set it to your protocol's definition in `responder` inside `js/data.js`.

## Data handling

- Entries are stored in the phone browser's local storage. Nothing leaves the device unless someone exports it.
- Only a study ID is collected, never a name.
- **Data tab:** export a JSON backup, daily CSV, weekly-averages CSV, questionnaire CSV, or a printable A4 copy laid out like the paper pages (print → Save as PDF for the file).
- **Study team merge:** at the end, collect each patient's JSON backup, then on any device open the Data tab → *Combine patients* and select all files. You get one daily, one weekly and one questionnaire CSV ready for SPSS/R/Stata.
- Clearing browser data or uninstalling the browser deletes the diary. Ask patients to bring the phone to each visit and export a backup then.

## CSV columns

Daily: `study_id, arm, date, week, day, total_bm, rescue_bm, sbm, csbm, rescue_bisacodyl, bristol, straining, incomplete_evacuation, manual_manoeuvres, anal_blockage, pain_abdomen, bloating, abdominal_discomfort, toilet_min, ksk_done, ksk_gap_min, notes`

Weekly: one row per patient per week with `sbm_per_week`, `csbm_per_week`, `rescue_days` and `mean_<item>` for each item.

Questionnaire: 1–5 codes exactly as on the CRF, yes/no as 1/0, one column per adverse event.

## Customising

- Question wording, scale labels, Bristol descriptions, adverse events: `js/data.js` → `config`.
- Diary length: `weeks`, `runInWeeks`, `treatmentWeeks` in the same place.
- After changing any file on a hosted copy, bump `CACHE` in `sw.js` (e.g. `v1.0.1`) so installed phones pick up the update.
- Hindi/Odia: the visible text is in `config` and the template strings of `js/app.js`; a translated copy can be made by editing those strings.

## Not included

The SF-12 and PAC-QOL sections of the CRF are not part of this diary. Both are licensed instruments, and their electronic versions normally need permission from the copyright holders, so keep them on paper or in the licensed eCOA format.
