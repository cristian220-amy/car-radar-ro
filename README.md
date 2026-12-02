# CarRadar RO

Platformă și motor de monitorizare a anunțurilor auto din România (concept tip *Buy Box*, *Comps* piață locală, filtre *Anti-Samsari / Placeholder Price*, alerte rapide și *Mini-CRM*) — construită de o echipă de 2 dezvoltatori la cost **$0** pentru MVP, cu scop de lansare ulterioară ca SaaS pe abonament.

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
