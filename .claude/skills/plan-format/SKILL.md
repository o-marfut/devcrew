---
name: plan-format
description: Як писати plan.json для DevCrew. Використовуй, коли складаєш план реалізації issue.
user-invocable: false
---

# Формат плану

## Кроки

- Крок = одна логічна зміна, яку можна закомітити окремо і після якої
  typecheck зелений.
- 1–3 файли на крок. Якщо файлів більше — розбий крок.
- Порядок: типи і помилки -> логіка -> публічний API -> документація.
- details пише, ЩО змінити і ЧОМУ, а не готовий код.

## Критерії приймання

- Кожен критерій перевіряється одним тестом: вхід -> очікуваний результат.
- Погано: "alias працює коректно". Добре: "createLink з зайнятим alias кидає
  AliasTakenError".

## Коли blocked

- У issue немає критеріїв приймання і їх не вивести однозначно з опису.
- Критерії суперечать один одному або наявному коду.
- Задача вимагає змін у .github/, .claude/ чи інфраструктурі.

## Приклад

{"status":"ready","issue":"3","summary":"Додати власний alias до createLink",
"acceptance":["зайнятий alias -> AliasTakenError","alias не за [a-z0-9-]
{3,32} -> ValidationError"],
"steps":[
{"id":"S1","title":"Помилка AliasTakenError","files":
["app/errors.ts"],"details":"Новий клас помилки з полем alias"},
{"id":"S2","title":"alias у createLink","files":
["app/links.ts"],"details":"zod-схема опцій, перевірка зайнятості в
LinkStore"}],
"risks":["Колізія alias зі згенерованим кодом"]}
