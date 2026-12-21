# devcrew

Навчальний TypeScript-проєкт: бібліотека скорочення посилань зі сховищем у пам'яті.

## Вимоги

- Node.js 22+
- npm

## Початок роботи

```sh
npm ci
npm run check
```

## Команди

| Команда                 | Що робить                                          |
| ----------------------- | -------------------------------------------------- |
| `npm run build`         | Компілює `app/` у `dist/`                          |
| `npm run typecheck`     | Перевіряє типи (`tsc --noEmit`)                    |
| `npm run lint`          | ESLint                                             |
| `npm run format`        | Форматує код через Prettier                        |
| `npm test`              | Запускає тести (`vitest run`)                      |
| `npm run test:coverage` | Тести з покриттям `app/`, поріг 80%                |
| `npm run check`         | `typecheck` + `lint` + `test`; те саме запускає CI |

## Структура

```
app/          бібліотека скорочення посилань
  links.ts    createLink, resolveLink, listLinks, deleteLink, LinkStore
  errors.ts   DevcrewError і типізовані помилки
  index.ts    публічний API
  tests/      юніт-тести для app/
tests/        тести службового коду
scripts/      службові скрипти
schemas/      схеми
evals/        оцінювання
```

## Використання

```ts
import { createLink, resolveLink, listLinks, deleteLink, LinkNotFoundError } from "./app/index.js";

const link = createLink("https://example.com/docs"); // { code: "aZ3kP9q", url, createdAt }
createLink("https://example.com", { code: "Custom1" }); // власний код: 7 символів [a-zA-Z0-9]
createLink("https://example.com", { expiresAt: new Date(Date.now() + 3_600_000) }); // діє годину

resolveLink(link.code).url; // "https://example.com/docs"
listLinks(); // усі посилання в порядку створення
deleteLink(link.code);

try {
  resolveLink(link.code);
} catch (err) {
  if (err instanceof LinkNotFoundError) console.log(err.code); // "LINK_NOT_FOUND"
}
```

Функції працюють зі спільним сховищем за замовчуванням. Для окремого сховища (наприклад, у тестах) створіть `new LinkStore()`: у нього ті самі методи `create`, `resolve`, `list`, `delete` і ще `clear`.

### Помилки

Усі помилки наслідують `DevcrewError` і мають стабільне поле `code`:

| Клас                | `code`             | Коли                                                                                       |
| ------------------- | ------------------ | ------------------------------------------------------------------------------------------ |
| `InvalidUrlError`   | `INVALID_URL`      | URL не абсолютний або не http(s)                                                           |
| `ValidationError`   | `VALIDATION_ERROR` | Некоректний код чи опції, `expiresAt` у минулому, код уже зайнятий; деталі в полі `issues` |
| `LinkNotFoundError` | `LINK_NOT_FOUND`   | Посилання з таким кодом немає                                                              |
| `LinkExpiredError`  | `LINK_EXPIRED`     | Термін дії посилання минув (`now >= expiresAt`)                                            |

Прострочені посилання не видаляються автоматично: вони лишаються в `listLinks()`, а їхній код залишається зайнятим.
