# Espaço Lanbaia dashboard

The GitHub Pages site is a public static shell. Customer and session data must
only be stored in Cloudflare KV and served through the authenticated Worker.
Never commit a populated `dados.json`, database credentials, or API tokens.

## Cloudflare Worker setup

1. In the `lanbaia-api` Worker editor, replace the Hello World source with
   [`worker.js`](worker.js), then save and deploy.
2. In Worker settings, bind the `Lanbaia-Dados` KV namespace as `DADOS` in
   Production.
3. Add these as **secrets**, not plain-text variables:
   - `PANEL_PASSWORD`: a unique password with at least 24 characters.
   - `INGEST_TOKEN`: a separate, randomly generated secret token.
4. The dashboard authenticates with `POST /api/login`, reads protected data
   from `GET /api/data`, and the local VSCyber sync client will send updates to
   `POST /api/sync` with `Authorization: Bearer <INGEST_TOKEN>`.

The browser keeps its short-lived session token in memory only. Users must log
in again after refreshing the page. The API accepts browser requests only from
the GitHub Pages origin configured in `worker.js`.

## Data sync

The Worker and KV namespace do not read the VSCyber database by themselves.
A separate local sync program still needs to read the Firebird database in
read-only mode and send the dashboard JSON to the Worker. Do not send customer
records until the sync program has been reviewed and the panel password is
configured. Do not put Firebird credentials in this public repository.
