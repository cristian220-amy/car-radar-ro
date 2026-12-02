# Reguli proiect CarRadar RO

Acest fișier definește convențiile obligatorii pentru toți agenții AI și dezvoltatorii care lucrează în acest repository.

## Workflow Git obligatoriu & Anti-Overwrite (2 colegi: `@cristian220-amy` și `@mr-no0b0dy`)
1. **Branching:** Nu lucra feature-uri sau modificări mari direct pe `main`. Creează sau folosește un branch dedicat cu numele colegului/task-ului (`feat/cristian-<nume>`, `feat/no0b0dy-<nume>`, `fix/...`). Nu da push pe branch-ul activ al celuilalt coleg.
2. **Anti-Overwrite:** Înainte să începi un task și înainte de push, sincronizează cu `origin/main` (`git fetch origin && git rebase origin/main`). **NU folosi `git push --force`**. La orice conflict, păstrează modificările ambilor colegi (niciodată overwrite orb). Respectă împărțirea din `.github/CODEOWNERS`.
3. **Commits:** Respectă strict **Conventional Commits**: `<tip>(<zona>): <descriere>` (`feat`, `fix`, `docs`, `refactor`, `test`, `chore`, `ci`).
4. **Push:** Înainte de `git push`, verifică `git status`, asigură-te că nu există secrete/chei/`.env*` tracked și rulează `npm run lint` + `npm test`.
5. **Tags:** Tag-urile se creează doar pe `main` curat în format `vMAJOR.MINOR.PATCH` (ex: `v0.1.0`) ca tag-uri adnotate (`git tag -a ...`).
6. **Tasks:** La finalizarea unui task, actualizează statusul în `TASKS.md` și referențiază numărul issue-ului în commit/PR (ex: `Closes #1`).

## Principii de dezvoltare ($0 MVP -> SaaS)
- Zero costuri de infrastructură în faza de MVP (worker local / Supabase Free / Telegram Bot gratuit).
- Nu stoca chei, token-uri sau cookie-uri reale în cod. Folosește `.env.local` și actualizează `.env.example` când adaugi o variabilă nouă.
- Respectă limitele de rată (rate limiting / intervale rezonabile) ale site-urilor publice și nu implementa mecanisme de ocolire a CAPTCHA-urilor sau a controalelor de acces.
