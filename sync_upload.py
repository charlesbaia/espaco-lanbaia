import json
import os
import subprocess
import sys
import urllib.error
import urllib.request
from pathlib import Path

SYNC_SCRIPT = Path(r"C:\CLIENTES\vscyber_sync2.py")
PAYLOAD_FILE = Path(r"C:\CLIENTES\lanbaia_payload.json")
SYNC_URL = "https://lanbaia-api.lanbaia2023.workers.dev/api/sync"


def main():
    token = os.environ.get("LANBAIA_INGEST_TOKEN")
    if not token:
        raise RuntimeError("A variável LANBAIA_INGEST_TOKEN não está configurada.")
    if not SYNC_SCRIPT.is_file():
        raise FileNotFoundError(f"Sincronizador local não encontrado: {SYNC_SCRIPT}")

    subprocess.run([sys.executable, str(SYNC_SCRIPT)], check=True)
    with PAYLOAD_FILE.open(encoding="utf-8-sig") as payload_file:
        payload = json.load(payload_file)
    if not isinstance(payload, dict):
        raise ValueError("O arquivo de dados precisa conter um objeto JSON.")

    body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    request = urllib.request.Request(
        SYNC_URL,
        data=body,
        headers={
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json",
            "User-Agent": "lanbaia-sync/1.0",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            print(response.read().decode("utf-8"))
    except urllib.error.HTTPError as error:
        message = error.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"Worker respondeu HTTP {error.code}: {message}") from error


if __name__ == "__main__":
    main()
