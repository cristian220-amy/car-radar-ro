# Reguli de colaborare, Commit, Tag și Push (`car-radar-ro`)

Acest ghid definește regulile obligatorii pentru ambii dezvoltatori din proiect, astfel încât să lucrăm fără conflicte pe același repository și să păstrăm un istoric curat până la lansarea pe abonament.

---

## 0. Setup inițial (pentru fiecare coleg)

După ce ai acceptat invitația de **Collaborator** pe GitHub:

```bash
git clone https://github.com/cristian220-amy/car-radar-ro.git
cd car-radar-ro
git config core.hooksPath .githooks
```

Copiază `.env.example` în `.env.local` și completează cheile tale locale. **Nu urca niciodată `.env` sau `.env.local` pe GitHub!**

---

## 1. Reguli de Branch-uri

* **`main`** este branch-ul principal și trebuie să rămână **mereu funcțional**.
* Nu lucrăm feature-uri noi direct pe `main`.
* Pentru fiecare task din `TASKS.md` sau **GitHub Issues**, creează un branch separat:

| Tip | Format branch | Exemplu |
| --- | --- | --- |
| Funcționalitate nouă | `feat/<zona>-<descriere>` | `feat/olx-parser` |
| Reparație bug | `fix/<zona>-<descriere>` | `fix/comps-outliers` |
| Refactorizare | `refactor/<zona>-<descriere>` | `refactor/buybox-filter` |
| Documentație / setup | `chore/<descriere>` | `chore/ci-lint` |

```bash
git checkout main
git pull origin main
git checkout -b feat/olx-parser
```

---

## 2. Reguli de Commit (Conventional Commits)

Fiecare mesaj de commit **trebuie** să respecte formatul:

```text
<tip>(<zona>): <descriere scurtă la prezent>
```

* **Tipuri permise:** `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `revert`
* **Zone recomandate:** `olx`, `autovit`, `fb`, `publi24`, `engine`, `comps`, `alerts`, `ui`, `ext`, `crm`, `db`, `repo`

**Exemple corecte:**
* `feat(olx): adauga extractor anunturi noi cu filtrare km`
* `fix(alerts): previne trimiterea duplicata pe telegram`
* `feat(ui): adauga ecran buy box si excludere cuvinte cheie`
* `docs(repo): actualizeaza impartirea taskurilor`

> Hook-ul local `.githooks/commit-msg` și verificarea CI din GitHub Actions blochează automat mesajele care nu respectă acest format.

---

## 3. Reguli de Push & Pull Request

Înainte de orice `git push`:
1. Sincronizează cu `main` ca să eviți conflictele:
   ```bash
   git fetch origin
   git rebase origin/main
   ```
2. Verifică `git status` — asigură-te că nu ai fișiere `.env`, token-uri sau date personale incluse.
3. Rulează testele/build-ul local (nu urca cod care nu compilează).
4. Împinge branch-ul tău și deschide **Pull Request** spre `main`:
   ```bash
   git push -u origin feat/olx-parser
   ```
5. Celălalt coleg verifică modificările din PR, apoi face **Squash and merge** (sau **Merge**) în `main` și șterge branch-ul vechi.

*(Notă: hook-ul `.githooks/pre-push` blochează push-urile accidentale direct pe `main` și blochează orice fișier `.env` urmărit de Git.)*

### 3.1. Reguli Anti-Overwrite (cum evităm să ne suprascriem munca)
Deoarece repository-ul este privat pe GitHub Free (fără blocare automată pe server), aplicăm strict următoarele reguli:
1. **Branch separat per coleg:**
   - `@cristian220-amy`: `feat/cristian-<task>` sau `fix/cristian-<task>`
   - `@mr-no0b0dy`: `feat/no0b0dy-<task>` sau `fix/no0b0dy-<task>`
   - Nu da push pe branch-ul deschis de celălalt coleg.
2. **Împărțire pe fișiere (`.github/CODEOWNERS`):**
   - Evitați să editați același fișier în același timp. Pentru fișiere comune (`manifest.json`, `src/shared/schema.js`, `TASKS.md`), anunțați înainte și dați merge rapid.
3. **Sync obligatoriu (`git pull --rebase origin main`):**
   - Înainte de orice branch nou și imediat după ce un coleg face Merge la un PR în `main`, actualizează-ți codul cu `git fetch origin && git rebase origin/main`.
4. **Fără `git push --force`:**
   - Hook-ul `.githooks/pre-push` blochează automat orice push care ar suprascrie commit-uri noi de pe GitHub.
5. **Rezolvarea conflictelor cu grijă:**
   - Dacă apare un conflict la merge/rebase, **citește ambele blocuri (`<<<<` / `>>>>`)** și păstrează atât codul tău, cât și codul colegului.

---

## 4. Reguli de Tag & Release (Semantic Versioning)

Folosim **Semantic Versioning**: `vMAJOR.MINOR.PATCH`

* `v0.1.0` — primii pași / MVP funcțional (ex: alerte OLX + Telegram)
* `v0.1.1` — bug fix mic fără schimbări majore
* `v0.2.0` — modul nou major (ex: Comps + calculator marjă sau extensie FB Marketplace)
* `v1.0.0` — versiunea de lansare comercială pe abonament

**Cum se pune un tag (doar de pe `main`, după ce totul e testat și închis):**
```bash
git checkout main
git pull origin main
git tag -a v0.1.0 -m "release: MVP cautare OLX si alerte Telegram"
git push origin v0.1.0
```
GitHub Actions (`.github/workflows/release.yml`) validează automat formatul tag-ului și creează un **GitHub Release** cu notele de lansare.

---

## 5. Cum invit colegul în repository
Proprietarul repository-ului (`cristian220-amy`) intră pe GitHub în:
**Settings → Collaborators → Add people** → introduce username-ul de GitHub al colegului (sau trimite invitația direct din terminal prin `gh api`).
