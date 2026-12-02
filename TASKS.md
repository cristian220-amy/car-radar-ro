# Împărțire Taskuri — CarRadar RO (Echipă de 2)

> **Cum lucrăm:** Fiecare preia un task de mai jos, își deschide Issue (sau îl preia pe cel existent din tab-ul **Issues**), lucrează pe branch propriu (`feat/...`) și deschide PR spre `main`.

---

## Faza 0 — Setup Echipă & Arhitectură (Ziua 1)
- [x] **#0** Creare repo privat GitHub, reguli `commit/tag/push`, CI/Release workflows și template-uri
- [x] **Decizie MVP (\$0):** Începem cu **Extensie Chrome (Manifest V3)** exclusiv pe **OLX.ro** (`feat/olx-extension-mvp`)
- [ ] **Persoana 1 & 2:** Activare hook-uri locale (`git config core.hooksPath .githooks`) și configurare `.env.local` (opțional pentru Telegram)

---

## Faza 1 — Motorul de Căutare & Alerte OLX (\$0 MVP)

### Rol A — `@cristian220-amy` · Motor Căutare, Parser OLX & Alerte (`area:engine`)
- [x] **#1 [Motor]** Schema `CarListing` + deduplicare + tracker `price_history` (`src/shared/schema.js`, `src/shared/dedup.js`)
- [x] **#2 [OLX & Alerte]** Parser DOM + `__PRERENDERED_STATE__`, Service Worker + alerte gratuite Telegram (`src/shared/olx-parser.js`, `src/shared/telegram.js`)
- [ ] **#2b [Calibrare OLX Live]** Testare pe 10+ căutări reale OLX.ro și rafinare parsare parametri (combustibil, cutie, VIN) — branch sugerat: `feat/cristian-olx-tuning`

### Rol B — `@mr-no0b0dy` · Buy Box Filters, Comps & Interfață (`area:ui` / `area:ext`)
- [x] **#3 [Buy Box & Anti-Zgomot]** Motor filtre Buy Box + Placeholder Price + Anti-Samsar/Avariat (`src/shared/filters.js`)
- [x] **#4 [Comps & UI]** Evaluator Comps România, Popup, Dashboard & Mini-CRM (`src/shared/comps.js`, `src/dashboard/`, `src/popup/`)
- [ ] **#4b [UI & Testare Live]** Îmbunătățire design propriu, export CSV din CRM și calibrare costuri RAR/pregătire — branch sugerat: `feat/no0b0dy-ui-polish`

---

## Faza 2 — Facebook Marketplace & Optimizare
- [ ] **Mini-extensie Chrome** pentru captare anunțuri noi din sesiunea browserului (Facebook Marketplace RO) -> trimite în dashboard/alerte
- [ ] **Scoring „Priority Leads”** (notificări prioritare doar când scorul de oportunitate depășește pragul setat)

---

## Faza 3 — Pregătire Abonament (SaaS)
- [ ] Migrare worker pe VPS + cozi de execuție multi-utilizator
- [ ] Planuri & plăți **Stripe** (abonament lunar/anual adaptat pieței din România)
- [ ] Landing page & onboarding clienți (`v1.0.0`)
