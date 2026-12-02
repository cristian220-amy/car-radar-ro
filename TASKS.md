# Împărțire Taskuri — CarRadar RO (Echipă de 2)

> **Cum lucrăm:** Fiecare preia un task de mai jos, își deschide Issue (sau îl preia pe cel existent din tab-ul **Issues**), lucrează pe branch propriu (`feat/...`) și deschide PR spre `main`.

---

## Faza 0 — Setup Echipă & Arhitectură (Ziua 1)
- [x] **#0** Creare repo privat GitHub, reguli `commit/tag/push`, CI/Release workflows și template-uri
- [ ] **Persoana 1 & 2:** Confirmare arhitectură MVP (\$0):
  - **Hibrid:** Web App (Next.js + Tailwind + Supabase Free) + Worker local (Node.js) + Telegram Bot + Mini-Extensie Chrome opțională (pentru Facebook Marketplace)
  - sau **Extensie Chrome-first**
- [ ] **Persoana 1 & 2:** Activare hook-uri locale (`git config core.hooksPath .githooks`) și configurare `.env.local`

---

## Faza 1 — Motorul de Căutare & Alerte (\$0 MVP)

### Rol A — Motor Căutare, Scrapers & Alerte (`area:engine`)
- [ ] **#1 [Motor]** Schema de date unificată pentru anunțuri (`CarListing`: sursă, titlu, preț, monedă, an, km, combustibil, cutie, oraș, URL, poze, telefon/vânzător, timestamp)
- [ ] **#2 [OLX / Autovit]** Worker local cu intervale sigure (`POLL_INTERVAL_SECONDS`) pentru preluare anunțuri noi din căutările salvate
- [ ] **#3 [Deduplicare & Price Drop]** Hash unic pe anunț + urmărire scădere de preț (`price_history`)
- [ ] **#4 [Alerte Telegram]** Bot Telegram gratuit care trimite alertă instant cu poză, preț, diferență față de piață și link direct

### Rol B — Buy Box Filters, Comps & Interfață (`area:ui` / `area:ext`)
- [ ] **#5 [Buy Box & Anti-Zgomot]** Motor de filtrare: marcă, model, an, km max, buget, județ + filtre anti-samsar, anti-avariat/fără acte și *Placeholder Price Filter* (`1 €`, `9999 €`, `12345 €`)
- [ ] **#6 [Comps România]** Comparator automat cu anunțuri similare (calcul `Preț estimat piață`, `% sub piață` și marjă potențială)
- [ ] **#7 [Interfață / Dashboard sau Extensie]** Feed live cu carduri curate (design propriu, complet diferit de Swoopa), filtre rapide și salvare anunțuri
- [ ] **#8 [Mini-CRM & RAR Auto-Pass]** Status lead (*Nou / De sunat / Vizionat / Cumpărat*), notițe, șabloane mesaj ofertă și buton rapid verificare VIN / RAR Auto-Pass

---

## Faza 2 — Facebook Marketplace & Optimizare
- [ ] **Mini-extensie Chrome** pentru captare anunțuri noi din sesiunea browserului (Facebook Marketplace RO) -> trimite în dashboard/alerte
- [ ] **Scoring „Priority Leads”** (notificări prioritare doar când scorul de oportunitate depășește pragul setat)

---

## Faza 3 — Pregătire Abonament (SaaS)
- [ ] Migrare worker pe VPS + cozi de execuție multi-utilizator
- [ ] Planuri & plăți **Stripe** (abonament lunar/anual adaptat pieței din România)
- [ ] Landing page & onboarding clienți (`v1.0.0`)
