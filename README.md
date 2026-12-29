# Espaço Lanbaia dashboard

The public GitHub Pages site contains only the dashboard interface. Customer
records are sent from the local VSCyber PC to the authenticated Cloudflare
Worker and stored in Cloudflare KV; do not commit customer JSON or database
credentials to this repository.

## Cloudflare

The `lanbaia-api` Worker must have the `DADOS` KV binding and these Production
secrets:

- `PANEL_PASSWORD`: a unique password with at least 24 characters.
- `INGEST_TOKEN`: a separate random secret.

The dashboard uses `/api/login` and `/api/data`. The local sync script uses
`/api/sync`. Never put either secret in this repository.

## Set up automatic sync on the VSCyber PC

The existing local generator must be at
`C:\CLIENTES\vscyber_sync2.py` and write
`C:\CLIENTES\lanbaia_payload.json`. Keep its Firebird credentials local and
use a read-only database account where possible.

1. Download `sync_upload.py` from this repository into `C:\CLIENTES`.
2. In Windows, open **Edit environment variables for your account**. Under
   **User variables**, add `LANBAIA_INGEST_TOKEN` and enter the current
   Cloudflare `INGEST_TOKEN` as its value. Do not put the token in a command,
   script, screenshot, or repository. Sign out and back in so scheduled tasks
   receive the new variable.
3. Open Command Prompt as the same Windows account that runs VSCyber and run:
   `py C:\CLIENTES\sync_upload.py`
   A successful run prints `{"ok":true,...}`. If it fails, do not paste
   credentials or client JSON into a support request.
4. Open **Task Scheduler** → **Create Task**. Name it `Lanbaia VSCyber sync`.
   On **General**, choose the same Windows account and **Run only when user is
   logged on**. On **Triggers**, add **At log on**, then enable **Repeat task
   every 5 minutes** and set **for a duration of Indefinitely**. On **Actions**,
   start program `py` with arguments `C:\CLIENTES\sync_upload.py` and start-in
   folder `C:\CLIENTES`. Save the task.
5. In Task Scheduler, right-click the task and choose **Run** once to test.
   The PC must be on, signed in, and connected to the internet for updates.

The dashboard polls the Worker once per minute. Its login session lasts 30
minutes, after which the viewer must log in again.
