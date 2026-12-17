#!/usr/bin/env python3
"""Install the NERV theme for OpenCode (TUI + Desktop).

  python3 desktop/install.py [nerv|nerv-mono]

Writes:
  ~/.config/opencode/themes/*.json                     TUI themes (nerv, nerv-mono)
  ~/.config/opencode/plugins/nerv-theme/gui-experimental.cjs
                                                          Desktop themes (NERV, NERV — Красный, NERV — Mono),
                                                          CRT effects, component skin, NERV monitor
  ~/.config/opencode/cli.json                             theme.name = chosen TUI theme (default nerv)

Desktop plugins sources live in desktop/gui/ (plugin.cjs, monitor.js, monitor.css);
themes in desktop/nerv*.theme.json; styles in desktop/nerv-*.css. Re-run this
script after editing any of them instead of editing the installed .cjs.
"""
import json
import os
import shutil
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CONFIG = os.path.expanduser("~/.config/opencode")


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
    monitor = open(f"{ROOT}/desktop/gui/monitor.js").read()
    template = open(f"{ROOT}/desktop/gui/plugin.cjs").read()
    body = (
        template.replace("__THEMES__", json.dumps(themes, indent=2, ensure_ascii=False))
        .replace("__CSS__", json.dumps(css, ensure_ascii=False))
        .replace("__MONITOR__", monitor)
    )
    plugin_dir = f"{CONFIG}/plugins/nerv-theme"
    os.makedirs(plugin_dir, exist_ok=True)
    open(f"{plugin_dir}/gui-experimental.cjs", "w").write(body)

    print(f"tui    {CONFIG}/themes/{tui_theme}.json")
    print(f"cli    {cli_path}: theme={tui_theme}, animations, block cursor")
    print(f"gui    {plugin_dir}/gui-experimental.cjs")
    print("restart OpenCode Desktop to pick up the plugin")


if __name__ == "__main__":
    main()
