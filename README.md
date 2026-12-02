# CarRadar RO

Extensie Chrome (Manifest V3) și motor de monitorizare a anunțurilor auto din România — începută cu **OLX.ro** la cost **$0** (fără servere, fără baze de date plătite), cu logică inspirată din fluxul de sourcing auto: *Buy Box*, filtre *Anti-Samsari / Avariate / Placeholder Price*, calculator *Comps piață RO*, urmărire *Scăderi de Preț*, *Mini-CRM* și alerte gratuite pe *Telegram*.

## Cum încarci extensia în Chrome (30 secunde)

1. Deschide `chrome://extensions` în Google Chrome.
2. Activează **Developer mode** (colțul dreapta-sus).
3. Apasă **Load unpacked** și selectează folderul `car-radar-ro`.
4. Intră pe [olx.ro Autoturisme](https://www.olx.ro/auto-masini-moto-ambarcatiuni/autoturisme/) și deschide popup-ul extensiei (**Scanează tab OLX** / **Dashboard**).

## Teste locale (fără `npm install`)
```bash
npm run lint
npm test
```

## Configurare rapidă (pentru ambii colegi)

1. Clonează repository-ul și activează hook-urile locale de Git:
```bash
git clone https://github.com/cristian220-amy/car-radar-ro.git
cd car-radar-ro
git config core.hooksPath .githooks
```
2. Copiază fișierul de variabile de mediu (nu urca niciodată `.env` pe GitHub!):
```bash
cp .env.example .env.local
```
3. Citește regulile de colaborare, branch-uri, commit, tag și push din [`CONTRIBUTING.md`](./CONTRIBUTING.md).
4. Vezi împărțirea task-urilor în [`TASKS.md`](./TASKS.md) și în tab-ul **Issues** al repository-ului.

## Structura regulilor din repo
- `CONTRIBUTING.md` — regulile oficiale pentru `branch`, `commit`, `tag`, `push` și Pull Request-uri.
- `.githooks/` — validare automată locală pentru mesaje de commit (`commit-msg`) și prevenire scurgere secrete (`.env`) la `pre-push`.
- `.github/workflows/` — CI automat la push/PR + creare automată de Release la push pe tag (`vX.Y.Z`).
- `AGENTS.md` & `.agents/rules/git-workflow.md` — reguli active pentru asistenții AI pe ambele calculatoare.
