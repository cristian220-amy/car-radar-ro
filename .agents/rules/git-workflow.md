# Regula Git Workflow (Commit, Tag, Push, Anti-Overwrite & Taskuri)

- **Branch propriu per coleg:** Lucrează pe branch separat (`feat/cristian-...` sau `feat/no0b0dy-...`). Nu lucra pe `main` și nu da push pe branch-ul activ al celuilalt coleg.
- **Anti-Overwrite:**
  - Înainte să începi un task nou sau înainte de push, rulează `git fetch origin` și `git rebase origin/main` (sau `git pull --rebase`).
  - **Interzis `git push --force`** și **interzis `git reset --hard`** pe branch-uri împinse pe GitHub.
  - Verifică `.github/CODEOWNERS` ca să nu editați aceleași fișiere simultan; la conflicte, păstrează codul ambilor colegi.
- **Commits:** Mesajul trebuie să respecte `<tip>(<zona>): <descriere>` (ex. `feat(olx): ...`, `fix(ui): ...`).
- **Push:**
  1. Verifică `git status` și `git diff` să nu includă `.env`, `.env.local`, chei API sau date de sesiune.
  2. Rulează `npm run lint` și `npm test` înainte de push.
- **Tag-uri:** Exclusiv semantic `vMAJOR.MINOR.PATCH` pe branch-ul `main` actualizat.
- **Taskuri:** Ține `TASKS.md` sincronizat cu GitHub Issues când preiei sau finalizezi un task.
