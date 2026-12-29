# Espaço Lanbaia dashboard

The GitHub Pages dashboard reads `dados.json` from this public repository.
Anyone on the internet can view the file and the customer/session information
inside it. Do not upload real customer data unless you have permission to make
all included names, logins, balances, and active sessions public.

## Publish an update

1. Run the local VSCyber sync program to create
   `C:\CLIENTES\lanbaia_payload.json`.
2. In Command Prompt, make a copy named `dados.json`:
   `copy /Y C:\CLIENTES\lanbaia_payload.json C:\CLIENTES\dados.json`
3. Open this repository on GitHub and choose **Add file → Upload files**.
   Upload `C:\CLIENTES\dados.json` to the repository root, replacing the
   previous `dados.json`, then commit the change to `main`.
4. GitHub Pages deploys the update. Refresh the dashboard after deployment.

This public static mode does not use the Cloudflare Worker, KV, `PANEL_PASSWORD`,
or `INGEST_TOKEN`. Never upload database credentials, passwords, or API tokens.
The dashboard displays each balance and time prediction from `dados.json` as
provided by the local sync program; it does not estimate time using one
universal hourly rate.
