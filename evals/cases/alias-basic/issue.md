# Власний код посилання
## Що треба
createLink приймає необов'язковий alias і використовує його як код посилання.
## Критерії приймання

- createLink(url, { alias: "my-link" }) повертає об'єкт із code === "my-
link".

- resolveLink("my-link") повертає об'єкт із url, переданим у createLink.
- Повторний createLink із тим самим alias кидає помилку, що наслідує
DevcrewError.
- alias, що не відповідає [a-z0-9-]{3,32}, кидає ValidationError.
## Поза межами
Зміна чи видалення alias після створення.
