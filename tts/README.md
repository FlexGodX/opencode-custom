# local-supertonic-tts

Автономный локальный TTS-сервис на **Supertonic 3** (Supertone, ~99M параметров, ONNX Runtime на CPU, 31 язык включая русский и английский). Папка самодостаточна: её можно скопировать в другой проект, запустить как CLI или как локальный HTTP-сервис на `127.0.0.1:47831`.

Модель не держится в памяти постоянно: каждый запрос запускает `speak.mjs` (загрузка ~0.4 с, синтез, проигрывание через macOS `afplay`), поэтому в простое процесс сервиса занимает ~50 МБ RSS, а во время синтеза — ~0.6 ГБ и ~4–5× реального времени на Apple M5.

## Быстрый старт

```sh
cd tts
npm install
node download.mjs                    # скачает модель (~400 МБ) в ./assets
node speak.mjs --play "Привет, это локальный TTS"
node server.mjs                      # HTTP API на http://127.0.0.1:47831
```

Требуется Node.js 18+ и macOS (`afplay`) для воспроизведения; для генерации WAV (`--out`) macOS не нужен.

## CLI

```sh
node speak.mjs [--play] [--voice M1] [--lang auto|ru|en|...] [--speed 1.05]
               [--steps 8] [--out file.wav] [--assets dir] [--no-download]
               [--text "текст" | "текст" | stdin]
node speak.mjs --voices              # список доступных голосов (F1–F5, M1–M5)
```

- `--play` — проиграть через `afplay` (SIGTERM/SIGINT останавливают плеер).
- `--lang auto` (по умолчанию) — кириллица → `ru`, иначе `en`; можно задать любой код Supertonic 3 (`de`, `fr`, `uk`, `na` и т.д.).
- `--voice` — `F1`–`F5` (женские), `M1`–`M5` (мужские); по умолчанию `M1`.
- `--speed` — темп (0.5–2), `--steps` — число шагов синтеза (4–16, качество/скорость).
- При отсутствии модели в `assets` она автоматически скачивается с закреплённого коммита Hugging Face (`supertone-oss-archive/supertonic-3`, ревизия `aafc6e3`); `--no-download` отключает это.
- `speak.mjs` печатает в stdout JSON-строки состояний: `loading`, `synthesizing`, `ready` (с `out`, `synthMs`, `duration`, `lang`, `voice`), `playing`.

Переменные окружения: `NERV_TTS_VOICE`, `NERV_TTS_LANG`, `NERV_TTS_SPEED`, `NERV_TTS_STEPS`, `NERV_TTS_ASSETS`.

## HTTP API

Сервер слушает `127.0.0.1:47831` (меняется `NERV_TTS_PORT`, хост — `NERV_TTS_HOST`; наружу лучше не открывать). Все ответы JSON с CORS `*`.

| метод и путь | тело / ответ |
|---|---|
| `POST /speak` | `{ "text": "...", "voice?": "F1", "lang?": "auto", "speed?": 1.05, "steps?": 8, "wait?": true }` → ждёт окончания проигрывания и возвращает `{ "ok": true }`; при `"wait": false` сразу `202 { "ok": true, "started": true }`; при остановке `{ "ok": false, "stopped": true }` |
| `POST /stop` | останавливает текущий синтез/проигрывание → `{ "ok": true }` |
| `GET /status` (или `/health`) | `{ "ok": true, "playing": false, "voice": "M1", "host": "127.0.0.1", "port": 47831 }` |
| `GET /voices` | `{ "voices": ["F1", ..., "M5"], "default": "M1" }` |

Одновременно звучит только один запрос: новый `/speak` останавливает предыдущий. Пустой текст → `400`, тело больше 2 МБ → `400`.

Пример из любого проекта:

```js
await fetch("http://127.0.0.1:47831/speak", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ text: "Готово", voice: "F1", wait: false }),
});
```

```sh
curl -X POST http://127.0.0.1:47831/speak -H 'Content-Type: application/json' -d '{"text":"Привет"}'
```

Стандартный голос сервера задаётся `NERV_TTS_VOICE` (по умолчанию `M1`); OpenCode-плагин не навязывает голос, если не передан, так что достаточно поменять окружение сервиса.

## Как расширять и кастомизировать

- **Голоса и стиль** — JSON-стили в `assets/voice_styles/<голос>.json`; `--voices` и `/voices` читают файлы из папки, новые голоса подхватываются без правки кода (формат имени `[FM][1-5].json`).
- **Модель/языки** — `helper.js` (MIT, из `supertone-oss-archive/supertonic`) отвечает за препроцессинг, чанкование и инференс; язык передаётся в `speak.mjs --lang`.
- **Новый движок** — замените `speak.mjs` (или добавьте ветку по env `TTS_ENGINE`); HTTP-контракт `server.mjs` (`/speak`, `/stop`, `/status`, `/voices`) остаётся тем же, клиенты менять не нужно.
- **Другие платформы** — в `speak.mjs` плеер вынесен в `playFile()` (`/usr/bin/afplay`); замените на `ffplay`/`aplay`/`play` для Linux/Windows.
- **Встраивание** — либо импортируйте `speak.mjs`/`helper.js` как модули, либо поднимите `server.mjs` один раз (как это делает OpenCode-плагин через LaunchAgent) и обращайтесь по HTTP из любого приложения.

## Модель и лицензии

- Веса: [supertone-oss-archive/supertonic-3](https://huggingface.co/supertone-oss-archive/supertonic-3), лицензия OpenRAIL-M; репозиторий архивирован в сентябре 2026, веса доступны.
- `helper.js` — MIT из `supertone-oss-archive/supertonic` (`nodejs/helper.js`).
- Остальной код сервиса — часть opencode-custom, можно свободно переиспользовать и менять.

## Интеграция с OpenCode

`python3 desktop/install.py` в корне opencode-custom копирует эту папку в `~/.config/opencode/plugins/nerv-theme/tts/`, ставит npm-зависимости, докачивает модель (`download.mjs`) и поднимает `server.mjs` через LaunchAgent `ai.opencode.nerv-tts`. Кнопка с динамиком рядом с «Копировать ответ» в OpenCode Desktop общается с сервисом только по HTTP.
