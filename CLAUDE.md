# devcrew

## Проєкт

- Навчальний застосунок у app/: бібліотека скорочення посилань.
- Стек: TypeScript strict, ESM (NodeNext), vitest, zod. Node 22, npm.
- Перевірка всього: `npm run check`. Лише типи: `npm run typecheck`.

## Код

- Помилки — власні класи в app/errors.ts, ніколи не `throw new Error("...")`.
- Валідація вхідних даних лише через zod на межі публічних функцій.
- Тести: app/tests/<модуль>.test.ts, один файл на модуль.

## Межі

##- Ніколи не пуш у main і не зливай PR.

- Не змінюй .github/workflows/, .claude/, .env*.
- Артефакти агентів пиши лише в .devcrew/runs/<N>/ у форматі зі schemas/.

## Git

- Гілки: devcrew/<N>-<slug>. Коміти: Conventional Commits англійською з (#N).
