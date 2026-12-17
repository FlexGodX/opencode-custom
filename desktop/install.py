#!/usr/bin/env python3
"""Install the NERV theme for OpenCode (TUI + Desktop) with local TTS.

  python3 desktop/install.py [nerv|nerv-mono]

Writes:
  ~/.config/opencode/themes/*.json                     TUI themes (nerv, nerv-mono)
  ~/.config/opencode/plugins/nerv-theme/gui-experimental.cjs
                                                          Desktop themes (NERV, NERV — Красный, NERV — Mono),
                                                          CRT effects, component skin, NERV monitor,
                                                          "speak response" button
  ~/.config/opencode/plugins/nerv-theme/tts/              local Supertonic 3 TTS helper
                                                          (+ npm deps and model assets)
  ~/Library/LaunchAgents/ai.opencode.nerv-tts.plist      localhost TTS bridge (macOS)
  ~/.config/opencode/cli.json                             theme.name = chosen TUI theme (default nerv)

Desktop plugins sources live in desktop/gui/ (plugin.cjs, monitor.js, monitor.css);
themes in desktop/nerv*.theme.json; styles in desktop/nerv-*.css; TTS in desktop/tts/.
Re-run this script after editing any of them instead of editing the installed .cjs.
"""
import json
import os
import plistlib
import shutil
import subprocess
import sys
import time
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CONFIG = os.path.expanduser("~/.config/opencode")
PLUGIN_DIR = f"{CONFIG}/plugins/nerv-theme"
TTS_DIR = f"{PLUGIN_DIR}/tts"

TTS_LABEL = "ai.opencode.nerv-tts"
TTS_PORT = 47831
HF_REV = "aafc6e32416a594460b32413efc49d7fe4ce6d46"
HF_BASE = f"https://huggingface.co/supertone-oss-archive/supertonic-3/resolve/{HF_REV}/"
TTS_MODEL_FILES = [
    "onnx/duration_predictor.onnx",
    "onnx/text_encoder.onnx",
    "onnx/vector_estimator.onnx",
    "onnx/vocoder.onnx",
    "onnx/tts.json",
    "onnx/unicode_indexer.json",
] + [f"voice_styles/{v}.json" for v in ("F1", "F2", "F3", "F4", "F5", "M1", "M2", "M3", "M4", "M5")]


def ensure_model(tts_dir):
    assets = f"{tts_dir}/assets"
    missing = [f for f in TTS_MODEL_FILES if not os.path.exists(f"{assets}/{f}") or os.path.getsize(f"{assets}/{f}") == 0]
    if not missing:
        return True
    print(f"tts    downloading Supertonic 3 model ({len(missing)} files, ~400 MB)...")
    for name in missing:
        dst = f"{assets}/{name}"
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        req = urllib.request.Request(HF_BASE + name, headers={"User-Agent": "opencode-nerv-tts"})
        tmp = dst + ".part"
        with urllib.request.urlopen(req, timeout=120) as r, open(tmp, "wb") as w:
            while True:
                chunk = r.read(1024 * 1024)
                if not chunk:
                    break
                w.write(chunk)
        os.replace(tmp, dst)
        print(f"tts    {name} ({os.path.getsize(dst) // 1024} KB)")
    return True


def start_tts_service(node, tts_dir):
    server = f"{tts_dir}/server.mjs"
    if sys.platform != "darwin":
        print("tts    auto-start is macOS-only; run: node " + server)
        return
    uid = os.getuid()
    logs = os.path.expanduser("~/Library/Logs")
    os.makedirs(logs, exist_ok=True)
    log_path = f"{logs}/nerv-tts.log"
    plist_path = os.path.expanduser(f"~/Library/LaunchAgents/{TTS_LABEL}.plist")
    os.makedirs(os.path.dirname(plist_path), exist_ok=True)
    with open(plist_path, "wb") as f:
        plistlib.dump(
            {
                "Label": TTS_LABEL,
                "ProgramArguments": [node, server],
                "WorkingDirectory": tts_dir,
                "RunAtLoad": True,
                "KeepAlive": {"SuccessfulExit": False},
                "StandardOutPath": log_path,
                "StandardErrorPath": log_path,
                "EnvironmentVariables": {"NERV_TTS_PORT": str(TTS_PORT)},
            },
            f,
        )
    subprocess.run(["launchctl", "bootout", f"gui/{uid}/{TTS_LABEL}"], capture_output=True)
    time.sleep(0.3)
    r = subprocess.run(["launchctl", "bootstrap", f"gui/{uid}", plist_path], capture_output=True, text=True)
    if r.returncode != 0:
        # Already bootstrapped or launchctl unavailable: kickstart, else spawn a detached fallback.
        k = subprocess.run(["launchctl", "kickstart", "-k", f"gui/{uid}/{TTS_LABEL}"], capture_output=True, text=True)
        if k.returncode != 0:
            subprocess.Popen([node, server], cwd=tts_dir, start_new_session=True,
                             stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            print("tts    launchd unavailable, started bridge directly (not auto-restarted)")
            return
    else:
        subprocess.run(["launchctl", "kickstart", "-k", f"gui/{uid}/{TTS_LABEL}"], capture_output=True)
    print(f"tts    bridge http://127.0.0.1:{TTS_PORT} (LaunchAgent {TTS_LABEL})")


def install_tts():
    node = shutil.which("node")
    npm = shutil.which("npm")
    if not node or not npm:
        print("tts    SKIP: node/npm not found in PATH (speak button will report TTS unavailable)")
        return
    os.makedirs(TTS_DIR, exist_ok=True)
    for name in ("helper.js", "speak.mjs", "server.mjs", "package.json"):
        shutil.copy(f"{ROOT}/desktop/tts/{name}", f"{TTS_DIR}/{name}")
    if not os.path.isdir(f"{TTS_DIR}/node_modules/onnxruntime-node"):
        print("tts    installing npm dependencies...")
        r = subprocess.run([npm, "install", "--omit=dev", "--no-audit", "--no-fund"], cwd=TTS_DIR)
        if r.returncode != 0:
            print("tts    SKIP: npm install failed")
            return
    try:
        ensure_model(TTS_DIR)
    except Exception as e:
        print(f"tts    model download failed: {e}")
        return
    start_tts_service(os.path.abspath(node), TTS_DIR)


def main():
    # TUI
    os.makedirs(f"{CONFIG}/themes", exist_ok=True)
    for name in os.listdir(f"{ROOT}/themes"):
        if name.endswith(".json"):
            shutil.copy(f"{ROOT}/themes/{name}", f"{CONFIG}/themes/{name}")

    cli_path = f"{CONFIG}/cli.json"
    cli = json.load(open(cli_path))
    tui_theme = sys.argv[1] if len(sys.argv) > 1 else "nerv"
    if not os.path.exists(f"{ROOT}/themes/{tui_theme}.json"):
        raise SystemExit(f"unknown TUI theme: {tui_theme} (available: " + ", ".join(
            sorted(n[:-5] for n in os.listdir(f"{ROOT}/themes") if n.endswith(".json"))
        ) + ")")
    cli.setdefault("theme", {})
    cli["theme"]["name"] = tui_theme
    cli["theme"]["mode"] = "dark"
    cli["animations"] = True
    cli["cursor"] = {"style": "block", "blinking": True}
    json.dump(cli, open(cli_path, "w"), indent=2, ensure_ascii=False)

    # Desktop
    themes = []
    for name in ("nerv.theme.json", "nerv-red.theme.json", "nerv-mono.theme.json"):
        theme = json.load(open(f"{ROOT}/desktop/{name}"))
        theme.pop("$schema", None)
        themes.append(theme)
    css = "\n".join(
        open(f"{ROOT}/desktop/{name}").read()
        for name in ("nerv-fonts.css", "nerv-typography.css", "nerv-effects.css", "nerv-components.css", "nerv-buttons.css")
    ) + "\n" + open(f"{ROOT}/desktop/gui/monitor.css").read() + "\n" + open(f"{ROOT}/desktop/nerv-mono.css").read()
    css += "\n" + open(f"{ROOT}/desktop/gui/speak.css").read()
    monitor = open(f"{ROOT}/desktop/gui/monitor.js").read()
    speak = open(f"{ROOT}/desktop/gui/speak.js").read()
    template = open(f"{ROOT}/desktop/gui/plugin.cjs").read()
    body = (
        template.replace("__THEMES__", json.dumps(themes, indent=2, ensure_ascii=False))
        .replace("__CSS__", json.dumps(css, ensure_ascii=False))
        .replace("__MONITOR__", monitor)
        .replace("__SPEAK__", speak)
    )
    os.makedirs(PLUGIN_DIR, exist_ok=True)
    open(f"{PLUGIN_DIR}/gui-experimental.cjs", "w").write(body)

    install_tts()

    print(f"tui    {CONFIG}/themes/{tui_theme}.json")
    print(f"cli    {cli_path}: theme={tui_theme}, animations, block cursor")
    print(f"gui    {PLUGIN_DIR}/gui-experimental.cjs")
    print("restart OpenCode Desktop to pick up the plugin")


if __name__ == "__main__":
    main()
