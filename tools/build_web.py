"""Construit une version 100 % statique d'une version du jeu (V1, V2, V2.1...).

Le moteur Python tourne DANS le navigateur grâce à Pyodide (WebAssembly) : aucun serveur
n'est nécessaire, le résultat se publie tel quel sur GitHub Pages.

    python tools/build_web.py V2.1 site/V2.1

Rien n'est modifié dans le dossier de la version : on copie l'interface, on remplace
`js/api.js` (appels HTTP -> appels Python locaux) et on emballe engine/, Bot/ et
APP/session.py dans `py_bundle.json`.
"""
from __future__ import annotations

import json
import shutil
import sys
from pathlib import Path

PYODIDE_URL = "https://cdn.jsdelivr.net/pyodide/v0.26.4/full/pyodide.mjs"

GLUE = '''
import json
from APP.session import GameSession
from engine import IllegalActionError

_session = None


def _get():
    global _session
    if _session is None:
        _session = GameSession(["random", "random", "random"], log_hands=False)
        _session.next_hand()
    return _session


def handle(op, payload):
    """Équivalent des routes de server.py. Renvoie toujours une chaîne JSON."""
    global _session
    p = json.loads(payload) if payload else {}
    try:
        if op == "new-game":
            if p.get("bb", 20) <= p.get("sb", 10):
                raise ValueError("La grosse blinde doit être supérieure à la petite")
            _session = GameSession(p.get("bots", ["random"] * 3), p.get("stack", 2000),
                                   p.get("sb", 10), p.get("bb", 20), seed=p.get("seed"),
                                   log_hands=False)
            _session.next_hand()
        else:
            s = _get()
            if op == "next-hand":
                s.next_hand()
            elif op == "action":
                s.human_action(p)
            elif op == "bot-step":
                s.bot_step()
        return json.dumps({"ok": _get().view()})
    except (IllegalActionError, ValueError, RuntimeError) as exc:
        return json.dumps({"error": str(exc)})
'''

API_JS = '''// Version « navigateur seul » : mêmes fonctions que api.js, mais le moteur Python
// (engine/, Bot/, APP/session.py) tourne dans le navigateur via Pyodide.
const PYODIDE_URL = %(url)r;

let ready = null;
function boot() {
  if (!ready) {
    ready = (async () => {
      const { loadPyodide } = await import(PYODIDE_URL);
      const py = await loadPyodide();
      const files = await (await fetch('./py_bundle.json')).json();
      py.FS.mkdirTree('/app');
      for (const [path, text] of Object.entries(files)) {
        const dir = path.split('/').slice(0, -1).join('/');
        if (dir) py.FS.mkdirTree('/app/' + dir);
        py.FS.writeFile('/app/' + path, text);
      }
      py.runPython("import sys; sys.path.insert(0, '/app')");
      const handle = py.pyimport('web_glue').handle;
      const el = document.getElementById('boot');
      if (el) el.remove();
      return handle;
    })();
  }
  return ready;
}

async function call(op, body) {
  const handle = await boot();
  const out = JSON.parse(handle(op, body ? JSON.stringify(body) : ''));
  if (out.error) throw new Error(out.error);
  return out.ok;
}

export const api = {
  state: () => call('state'),
  newGame: (cfg) => call('new-game', cfg),
  nextHand: () => call('next-hand'),
  action: (type, amount = 0) => call('action', { type, amount }),
  botStep: () => call('bot-step'),
};
''' % {"url": PYODIDE_URL}

BOOT = ('<div id="boot" style="position:fixed;inset:0;display:grid;place-items:center;'
        'background:#0e1014;color:#d9b46c;font:15px system-ui;z-index:99">'
        'Chargement du moteur Python…</div>')


def build(version: Path, out: Path) -> None:
    static = version / "APP" / "static"
    if not static.is_dir():
        raise SystemExit(f"{version} : pas de APP/static")
    if out.exists():
        shutil.rmtree(out)
    shutil.copytree(static, out)
    (out / "js" / "api.js").write_text(API_JS, encoding="utf-8")
    html = (out / "index.html").read_text(encoding="utf-8").replace("/static/", "./")
    html = html.replace("<body>", "<body>\n  " + BOOT, 1)
    (out / "index.html").write_text(html, encoding="utf-8")

    bundle = {"web_glue.py": GLUE}
    for pkg in ("engine", "Bot"):
        for f in (version / pkg).rglob("*.py"):
            bundle[f.relative_to(version).as_posix()] = f.read_text(encoding="utf-8")
    for name in ("__init__.py", "session.py"):
        bundle[f"APP/{name}"] = (version / "APP" / name).read_text(encoding="utf-8")
    (out / "py_bundle.json").write_text(json.dumps(bundle), encoding="utf-8")
    print(f"{version} -> {out} ({len(bundle)} fichiers Python)")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        raise SystemExit(__doc__)
    build(Path(sys.argv[1]), Path(sys.argv[2]))
