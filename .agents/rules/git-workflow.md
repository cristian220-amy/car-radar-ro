# Regula Git Workflow (Commit, Tag, Push & Taskuri)

- Înainte de orice commit: verifică mesajul să respecte `<tip>(<zona>): <descriere>` (ex. `feat(olx): ...`, `fix(ui): ...`).
- Înainte de orice push:
  1. Verifică `git status` și `git diff` să nu includă `.env`, `.env.local`, chei API sau date de sesiune.
  2. Verifică dacă proiectul trece check-urile (lint / test / build) dacă există.
  3. Nu face push direct pe `main` pentru feature-uri — folosește branch `feat/...` sau `fix/...` + Pull Request.
- Pentru tag-uri: folosește exclusiv formatul semantic `vMAJOR.MINOR.PATCH` pe branch-ul `main` actualizat.
- Ține `TASKS.md` sincronizat cu GitHub Issues când preiei sau finalizezi un task.
