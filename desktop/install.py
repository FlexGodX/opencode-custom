#!/usr/bin/env python3
"""Install the NERV theme for OpenCode (TUI + Desktop) with local TTS.

  python3 desktop/install.py [nerv|nerv-mono]

Writes:
  ~/.config/opencode/themes/*.json                     TUI themes (nerv, nerv-mono)
  ~/.config/opencode/plugins/nerv-theme/gui-experimental.cjs
                                                          Desktop themes (NERV, NERV — Красный, NERV — Mono),
                                                          CRT effects, component skin, NERV monitor,
                                                          "speak response" button
  ~/.config/opencode/plugins/nerv-tts/gui-experimental.cjs
                                                          standalone voice-button plugin (survives theme reinstalls)
  ~/.config/opencode/plugins/nerv-theme/tts/              standalone local TTS service from tts/
                                                          (+ npm deps and model assets)
  ~/Library/LaunchAgents/ai.opencode.nerv-tts.plist      localhost TTS bridge (macOS)
  ~/.config/opencode/cli.json                             theme.name = chosen TUI theme (default nerv)

Desktop plugins sources live in desktop/gui/ (plugin.cjs, monitor.js, monitor.css);
themes in desktop/nerv*.theme.json; styles in desktop/nerv-*.css; standalone TTS in tts/
(see tts/README.md). Re-run this script after editing any of them instead of editing the installed .cjs.
"""
import json
import os
import plistlib
import shutil
import subprocess
import sys
import time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CONFIG = os.path.expanduser("~/.config/opencode")
PLUGIN_DIR = f"{CONFIG}/plugins/nerv-theme"
TTS_SRC = f"{ROOT}/tts"
TTS_DIR = f"{PLUGIN_DIR}/tts"

TTS_LABEL = "ai.opencode.nerv-tts"
TTS_PORT = 47831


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
    env = {"NERV_TTS_PORT": str(TTS_PORT)}
    for key in ("NERV_TTS_VOICE", "NERV_TTS_LANG", "NERV_TTS_SPEED", "NERV_TTS_STEPS"):
        if os.environ.get(key):
            env[key] = os.environ[key]
    if "NERV_TTS_VOICE" not in env and os.path.exists(f"{tts_dir}/assets/voice_styles/vedmak.json"):
        env["NERV_TTS_VOICE"] = "vedmak"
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
                "EnvironmentVariables": env,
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
    for name in ("helper.js", "speak.mjs", "server.mjs", "download.mjs", "package.json", "README.md", "player.swift"):
        if os.path.exists(f"{TTS_SRC}/{name}"):
            shutil.copy(f"{TTS_SRC}/{name}", f"{TTS_DIR}/{name}")
    if sys.platform == "darwin":
        swiftc = shutil.which("swiftc")
        player_src = f"{TTS_DIR}/player.swift"
        player_bin = f"{TTS_DIR}/nerv-player"
        if swiftc and (not os.path.exists(player_bin) or os.path.getmtime(player_src) > os.path.getmtime(player_bin)):
            b = subprocess.run([swiftc, "-O", "-swift-version", "5", player_src, "-o", player_bin], capture_output=True, text=True)
            if b.returncode != 0:
                print("tts    WARN: nerv-player build failed, falling back to afplay")
    if not os.path.isdir(f"{TTS_DIR}/node_modules/onnxruntime-node"):
        print("tts    installing npm dependencies...")
        r = subprocess.run([npm, "install", "--omit=dev", "--no-audit", "--no-fund"], cwd=TTS_DIR)
        if r.returncode != 0:
            print("tts    SKIP: npm install failed")
            return
    r = subprocess.run([node, f"{TTS_DIR}/download.mjs", "--assets", f"{TTS_DIR}/assets"], cwd=TTS_DIR)
    if r.returncode != 0:
        print("tts    SKIP: model download failed")
        return
    # Custom voice styles: tracked tts/voices/ plus optional local tts/assets/voice_styles/.
    os.makedirs(f"{TTS_DIR}/assets/voice_styles", exist_ok=True)
    for src_voices in (f"{TTS_SRC}/voices", f"{TTS_SRC}/assets/voice_styles"):
        if os.path.isdir(src_voices):
            for name in os.listdir(src_voices):
                if name.endswith(".json"):
                    shutil.copy(f"{src_voices}/{name}", f"{TTS_DIR}/assets/voice_styles/{name}")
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

    # Separate plugin for voice: survives theme reinstalls from other branches/worktrees.
    tts_plugin_dir = f"{CONFIG}/plugins/nerv-tts"
    os.makedirs(tts_plugin_dir, exist_ok=True)
    tts_template = open(f"{ROOT}/desktop/gui/tts-plugin.cjs").read()
    tts_body = (
        tts_template.replace("__SPEAK_CSS__", json.dumps(open(f"{ROOT}/desktop/gui/speak.css").read(), ensure_ascii=False))
        .replace("__SPEAK__", speak)
    )
    open(f"{tts_plugin_dir}/gui-experimental.cjs", "w").write(tts_body)

    install_tts()

    print(f"tui    {CONFIG}/themes/{tui_theme}.json")
    print(f"cli    {cli_path}: theme={tui_theme}, animations, block cursor")
    print(f"gui    {PLUGIN_DIR}/gui-experimental.cjs")
    print(f"voice  {CONFIG}/plugins/nerv-tts/gui-experimental.cjs")
    print("restart OpenCode Desktop to pick up the plugins")


if __name__ == "__main__":
    main()
