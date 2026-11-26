# Вдоль берега

Бесконечная 3D-поездка на чоппере вдоль моря на закате. Дорога проходит
через городские пляжи, пальмовые аллеи и дюны. Музыка воспроизводится
из выбранных локальных файлов.

![Байкер на прибрежной дороге на закате](docs/preview.jpg)

## Как играть

Скачай `Along-the-Coast.html` со [страницы релиза](https://github.com/RomoBomba/along-the-coast/releases) и открой его в браузере
с поддержкой WebGL 2. После скачивания достаточно самого HTML-файла.

| Клавиши | Действие |
| --- | --- |
| W, S или ↑, ↓ | Газ и тормоз |
| A, D или ←, → | Руль |
| C | Круиз-контроль |
| Esc | Пауза |
| R | Вернуться на дорогу |
| M | Локальный плейлист |

Удерживай S после остановки, чтобы сдать назад. При столкновении круиз-контроль
отключается. Если байк зажат, R возвращает его на дорогу в том же районе.

## Сборка из исходников

```sh
npm ci
npm run build
```

Результат сборки — `dist/Along-the-Coast.html`. Игра использует Three.js,
объекты окружения генерируются в коде. Лицензия Three.js включена в сборку.

Текстуры песка — Роб Тёйтел, [Aerial Beach 01](https://polyhaven.com/a/aerial_beach_01),
[CC0](https://polyhaven.com/license).

Рельеф одежды — [Rough Linen](https://polyhaven.com/a/rough_linen) и
[Denim Fabric 06](https://polyhaven.com/a/denim_fabric_06) из Poly Haven (CC0).
Голова и волосы адаптированы из Male_Adult_01,
[Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox) ([MIT](src/assets/rocketbox-LICENSE.txt)).
