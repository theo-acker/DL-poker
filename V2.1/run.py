"""Point d'entrée : `python run.py` puis ouvrir http://127.0.0.1:8000"""
import argparse
import webbrowser

import uvicorn

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Lance la table de poker DL-poker")
    parser.add_argument("--port", type=int, default=8000)
    parser.add_argument("--no-browser", action="store_true", help="ne pas ouvrir le navigateur")
    args = parser.parse_args()
    url = f"http://127.0.0.1:{args.port}"
    print(f"\n  DL-poker -> {url}\n")
    if not args.no_browser:
        webbrowser.open(url)
    uvicorn.run("APP.server:app", host="127.0.0.1", port=args.port, reload=False)
