---
name: ship-it
description: Довести issue до PR силами DevCrew
argument-hint: <issue-number | шлях/до/issue.md>
---

## Режим

- Число — GitHub-режим, N = це число.
- Шлях до .md — локальний режим, N = ім'я теки з файлом
  (evals/cases/<N>/issue.md).
  У локальному режимі не викликай gh, не пуш і не створюй PR.

## Правила

- Ти не пишеш код і тести. Ти викликаєш агентів planner, developer, tester,
  reviewer
  і передаєш кожному: N, джерело issue, номер ітерації.
- Після кожного агента запускай `npx tsx scripts/validate-run.ts <N>` і
  довіряй
  лише його виводу. Якщо артефакт агента невалідний — виклич агента ще раз
  із текстом помилки. Друга невдача — зупинка із failedStep.
- Не читай артефакти повністю, якщо вистачає виводу validate-run.
- Ніколи не зливай PR і не пуш у main.

## Кроки

0. Стан. `npx tsx scripts/validate-run.ts <N>`. Якщо існує гілка devcrew/<N>-

- —
  `git switch` на неї, інакше `git switch -c devcrew/<N>-<короткий-slug>
main`.

1. GitHub-режим: `gh issue edit <N> --add-label devcrew:running --remove-
label devcrew:failed`.

2. План. Якщо lastValidStep = null — виклич planner.
   Якщо planStatus = "blocked": у GitHub-режимі опублікуй questions через
   `gh issue comment`, додай devcrew:failed, зніми devcrew:running і переходь
   до кроку 6.
3. Цикл. Починай з ітерації max(iteration, 1), максимум ітерація 2.
   Пропускай агента, чий крок уже є в lastValidStep для поточної ітерації.
   a. developer.
   b. tester. Якщо testsPassed = false і ітерація < 2 — наступна ітерація.
   c. reviewer. Якщо verdict = approve — вихід із циклу, інакше наступна
   ітерація.
4. Опис PR. Запиши .devcrew/runs/<N>/pr.md: summary з plan.md, рядок про
   тести
   (X/Y, coverage), verdict і список findings з review.json, в кінці "Closes
   #N".
5. GitHub-режим: `git push -u origin <гілка>`. Потім `gh pr view <гілка> --
json url`:

- PR уже є — `gh pr edit <гілка> --body-file .devcrew/runs/<N>/pr.md`;
- PR немає — `gh pr create --base main --head <гілка> --title "<назва
issue> (#N)"
--body-file .devcrew/runs/<N>/pr.md`, із `--draft`, якщо verdict ≠
  approve або тести червоні.
  Коментар в issue з посиланням на PR, зніми devcrew:running.

6. Журнал. Виклич MCP-інструмент record_run (issue, branch, pr, verdict,
   iterations,
   failedStep, reason). Для blocked-плану verdict = "blocked", для зупинки —
   "failed".
7. Виведи один рядок: "<N>: <verdict>, ітерацій K, PR <url або немає>".
