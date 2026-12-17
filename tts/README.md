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
               [--steps 8] [--rate 1.0] [--control-file file] [--out file.wav]
               [--assets dir] [--no-download] [--text "текст" | "текст" | stdin]
node speak.mjs --voices              # список доступных голосов (F1–F5, M1–M5)
```

- `--play` — проиграть (SIGTERM/SIGINT останавливают плеер). Для длинного текста синтез идёт по частям: первая часть синтезируется и сразу играет, следующая готовится во время звучания.
- `--rate` — скорость воспроизведения 0.5–2.0 (не влияет на синтез); `--control-file` — файл команд (`pause`, `resume`, `rate 1.5`, `stop`), который опрашивает `speak.mjs` (использует HTTP-сервис). На macOS с `swiftc` собирается `nerv-player` (AVAudioPlayer: пауза/продолжение и смена скорости на лету); без него — fallback на `afplay`.
- `--lang auto` (по умолчанию) — кириллица → `ru`, иначе `en`; можно задать любой код Supertonic 3 (`de`, `fr`, `uk`, `na` и т.д.).
- `--voice` — имя голоса из `assets/voice_styles/<имя>.json`: пресеты `F1`–`F5` (женские), `M1`–`M5` (мужские) или свой кастомный голос; по умолчанию `M1`.
- `--speed` — темп (0.5–2), `--steps` — число шагов синтеза (4–16, качество/скорость).
- При отсутствии модели в `assets` она автоматически скачивается с закреплённого коммита Hugging Face (`supertone-oss-archive/supertonic-3`, ревизия `aafc6e3`); `--no-download` отключает это.
- `speak.mjs` печатает в stdout JSON-строки состояний: `loading`, `synthesizing`, `ready` (с `out`, `synthMs`, `duration`, `lang`, `voice`), `playing`.

Переменные окружения: `NERV_TTS_VOICE`, `NERV_TTS_LANG`, `NERV_TTS_SPEED`, `NERV_TTS_STEPS`, `NERV_TTS_ASSETS`.

## HTTP API

Сервер слушает `127.0.0.1:47831` (меняется `NERV_TTS_PORT`, хост — `NERV_TTS_HOST`; наружу лучше не открывать). Все ответы JSON с CORS `*`.

| метод и путь | тело / ответ |
|---|---|
| `POST /speak` | `{ "text": "...", "voice?": "F1", "lang?": "auto", "speed?": 1.05, "steps?": 8, "rate?": 1.0, "wait?": true }` → ждёт окончания проигрывания и возвращает `{ "ok": true }`; при `"wait": false` сразу `202 { "ok": true, "started": true }`; при остановке `{ "ok": false, "stopped": true }` |
| `POST /pause` / `POST /resume` | пауза и продолжение текущего воспроизведения → `{ "ok": true, "paused": true/false }` |
| `POST /rate` | `{ "rate": 1.5 }` (0.5–2.0) — скорость воспроизведения на лету → `{ "ok": true, "rate": 1.5 }` |
| `POST /stop` | останавливает текущий синтез/проигрывание → `{ "ok": true }` |
| `GET /status` (или `/health`) | `{ "ok": true, "playing": false, "paused": false, "state": "idle", "rate": 1, "voice": "M1", "host": "127.0.0.1", "port": 47831 }` |
| `GET /voices` | `{ "voices": ["F1", ..., "M5", "<кастомный>"], "default": "M1" }` — все `.json` из `assets/voice_styles/` |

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

## Кастомные голоса

Supertonic 3 не клонирует голос «на лету»: голос в нём — это файл `assets/voice_styles/<имя>.json` (~0.3 МБ с тензорами `style_ttl` и `style_dp`). Пресеты `F1`–`F5`/`M1`–`M5` — такие же файлы. Сервис принимает любой голос из этой папки (имя `[A-Za-z0-9][A-Za-z0-9._-]{0,63}`, файл `.json`), перезапуск сервера не нужен: `/voices` и `/speak` читают папку при запросе.

Как сделать свой голос:

1. **Запись.** 10–30 секунд чистой речи одного человека: без музыки, эха и шума, WAV 16–24 кГц mono; лучше 3–5 разных фраз и сохранить их точный текст. Обязательно явное согласие человека на клонирование/использование голоса.
2. **Style JSON.** Обучение стиля под Supertonic 3: сообществом-скрипт [`saurabhv749/supertonic3-voice-clone`](https://github.com/saurabhv749/supertonic3-voice-clone) (MIT; ~2.6 ГБ GPU, 6–30 минут, есть HF Space `sam749/supertonic3-custom-styles`) или [`Mimocro/supertonic-voice-cloning`](https://github.com/Mimocro/supertonic-voice-cloning); нужен NVIDIA GPU/Colab. Также готовые/заказные стили есть у SuperClonica, а ранее купленный Voice Builder JSON можно использовать напрямую (сам Voice Builder закрыт 31.08.2026). Свойство: стиль переносит тембр и манеру, но не идеальную эмоциональность.
3. **Установка.** В репозитории положить файл в `tts/voices/<имя>.json` (его подхватывают `desktop/install.py` и `node download.mjs`) либо сразу в `assets/voice_styles/<имя>.json` (для OpenCode — `~/.config/opencode/plugins/nerv-theme/tts/assets/voice_styles/<имя>.json`). Проверить: `node speak.mjs --voices`.
4. **Использование.** CLI: `node speak.mjs --play --voice <имя> "Привет"`; HTTP: `POST /speak {"text":"Привет","voice":"<имя>"}`; OpenCode: `NERV_TTS_VOICE=<имя> python3 desktop/install.py` или `NERV_TTS_VOICE` в `desktop/gui/speak.js`.

Нужен zero-shot клон по 5–15-секундному референсу без обучения — это уже другой, более тяжёлый движок с поддержкой референс-аудио (Qwen3-TTS 0.6B Base MLX ~1.8 ГБ, Chatterbox Multilingual MLX ~3.7 ГБ, XTTS-v2 ~2 ГБ); его подключают отдельным адаптером в `speak.mjs` с тем же HTTP-контрактом.

**Встроенный голос `vedmak`.** В `tts/voices/vedmak.json` лежит фанатский голос «в стиле Ведьмака» (низкий мужской тембр по русской озвучке Геральта из «Ведьмака 3», голос Всеволода Кузнецова), обученный локально по репликам из игры; это не официальный голос актёра и не одобрен CD PROJEKT RED. Для OpenCode он становится голосом по умолчанию, если файл есть (переопределяется `NERV_TTS_VOICE`).

**Права.** Лицензия OpenRAIL-M требует согласия владельца голоса и запрещает выдавать озвучку за реальные слова актёра; используйте голос `vedmak` как фанатский стиль и не распространяйте его как официальную озвучку.

## Как расширять и кастомизировать

- **Голоса и стиль** — JSON-стили в `assets/voice_styles/<голос>.json`; `--voices` и `/voices` читают все файлы из папки, новые голоса (включая кастомные) подхватываются без правки кода.
- **Модель/языки** — `helper.js` (MIT, из `supertone-oss-archive/supertonic`) отвечает за препроцессинг, чанкование и инференс; язык передаётся в `speak.mjs --lang`.
- **Новый движок** — замените `speak.mjs` (или добавьте ветку по env `TTS_ENGINE`); HTTP-контракт `server.mjs` (`/speak`, `/stop`, `/status`, `/voices`) остаётся тем же, клиенты менять не нужно.
- **Другие платформы** — в `speak.mjs` плеер вынесен в `playFile()` (`nerv-player` из `player.swift` на macOS, иначе `/usr/bin/afplay`); замените на `ffplay`/`aplay`/`play` для Linux/Windows. Сборка плеера: `swiftc -O -swift-version 5 player.swift -o nerv-player`.
- **Встраивание** — либо импортируйте `speak.mjs`/`helper.js` как модули, либо поднимите `server.mjs` один раз (как это делает OpenCode-плагин через LaunchAgent) и обращайтесь по HTTP из любого приложения.

## Модель и лицензии

- Веса: [supertone-oss-archive/supertonic-3](https://huggingface.co/supertone-oss-archive/supertonic-3), лицензия OpenRAIL-M; репозиторий архивирован в сентябре 2026, веса доступны.
- `helper.js` — MIT из `supertone-oss-archive/supertonic` (`nodejs/helper.js`).
- Остальной код сервиса — часть opencode-custom, можно свободно переиспользовать и менять.

## Интеграция с OpenCode

`python3 desktop/install.py` в корне opencode-custom копирует эту папку в `~/.config/opencode/plugins/nerv-theme/tts/`, ставит npm-зависимости, докачивает модель (`download.mjs`) и поднимает `server.mjs` через LaunchAgent `ai.opencode.nerv-tts`. Кнопка с динамиком рядом с «Копировать ответ» в OpenCode Desktop общается с сервисом только по HTTP.
