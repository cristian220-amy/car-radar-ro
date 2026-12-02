# Reguli proiect CarRadar RO

Acest fișier definește convențiile obligatorii pentru toți agenții AI și dezvoltatorii care lucrează în acest repository.

## Workflow Git obligatoriu
1. **Branching:** Nu lucra feature-uri sau modificări mari direct pe `main`. Creează sau folosește un branch dedicat (`feat/<zona>-<nume>`, `fix/<zona>-<nume>`, `chore/<nume>`).
2. **Commits:** Respectă strict **Conventional Commits**: `<tip>(<zona>): <descriere>` (`feat`, `fix`, `docs`, `refactor`, `test`, `chore`, `ci`).
3. **Push:** Înainte de `git push`, verifică `git status`, asigură-te că nu există secrete/chei/`.env*` tracked și rulează testele/type-check-ul.
4. **Tags:** Tag-urile se creează doar pe `main` curat în format `vMAJOR.MINOR.PATCH` (ex: `v0.1.0`) ca tag-uri adnotate (`git tag -a ...`).
5. **Tasks:** La finalizarea unui task, actualizează statusul în `TASKS.md` și referențiază numărul issue-ului în commit/PR (ex: `Closes #1`).

## Principii de dezvoltare ($0 MVP -> SaaS)
- Zero costuri de infrastructură în faza de MVP (worker local / Supabase Free / Telegram Bot gratuit).
- Nu stoca chei, token-uri sau cookie-uri reale în cod. Folosește `.env.local` și actualizează `.env.example` când adaugi o variabilă nouă.
- Respectă limitele de rată (rate limiting / intervale rezonabile) ale site-urilor publice și nu implementa mecanisme de ocolire a CAPTCHA-urilor sau a controalelor de acces.
