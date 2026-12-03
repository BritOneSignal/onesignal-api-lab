# OneSignal API Lab

A page for trying every OneSignal REST API endpoint. The endpoint list, parameters
and example bodies come from `openapi.json` (copied from the OneSignal docs repo).

## Two ways to run it

- **Website (GitHub Pages):** open the Pages URL. Keys are saved in your browser only.
  Some endpoints (apps, segments, templates, journeys, audit logs) refuse calls made from a
  web page, so the site sends requests through a small Cloudflare Worker you own. See
  [Set up the proxy](#set-up-the-proxy-cloudflare-worker) below. Without it, those endpoints
  show a "blocked" note and you can still use **Copy as cURL**.
- **Locally:** run the Node server below. Every endpoint works with no proxy.

## Start it locally

```bash
cd onesignal-api-lab && npm start
```

Then open http://localhost:4321. No packages to install; it needs Node 18 or later.

## Adding apps and keys

1. In the top bar, paste an **App ID** (any app, for example a customer's), paste that app's
   **App API key**, and click **Save key** (or press Enter).
2. To switch apps, click the App ID box and pick a saved one from the list, or paste a new ID.
   Every endpoint uses whichever app is in the box.
3. For org-level endpoints (View apps, Create an app, Audit logs), add the Organization ID and
   Organization API key under **Keys & settings**. With the org key saved, **Load app names
   from org** fills the app list with every app in the org (each app still needs its own key).

Keys are saved to `config.json` in this folder (file mode 600, git-ignored). The server only
listens on 127.0.0.1 and only forwards requests to `api.onesignal.com` / `onesignal.com`.

## Using it

- Pick an endpoint on the left; filter with words like `users`, `DELETE`, `journeys`.
- `app_id` and `organization_id` fill in from the top bar and settings. The auth key (App vs
  Organization) is picked from what the spec says the endpoint needs; you can override it.
- **Required fields** / **All fields** rebuild the body from the schema.
- Sends that message real subscribers, DELETEs, and token rotation ask for confirmation.
- **Copy as cURL** copies a runnable command (it includes your key).
- **History** keeps your last 100 requests in the browser; click one to load it again.

## Keeping the endpoint list current

**Keys & settings → Sync spec from docs repo** copies the latest `openapi.json` from your
local docs checkout (pull the docs repo first). The path is editable in settings.

On the website the **Sync spec** button is hidden. To update the endpoint list there, copy
the new `openapi.json` into the repo and push.

## Set up the proxy (Cloudflare Worker)

You only do this once. Cloudflare's free plan covers it.

1. Create a free account at https://dash.cloudflare.com/sign-up.
2. From this repo's `worker` folder, deploy the Worker:

   ```bash
   cd worker && npx wrangler login
   ```

   ```bash
   npx wrangler deploy
   ```

   The deploy prints a URL like `https://onesignal-api-lab-proxy.<your-subdomain>.workers.dev`.
3. Put that URL in `DEFAULT_PROXY` near the bottom of `index.html` and push, or paste it into
   **Keys & settings → Proxy URL** on the site. The header should say "via proxy".

The live site already uses `https://onesignal-api-lab-proxy.brit-3cf.workers.dev`.

`worker/wrangler.toml` lists which sites may use the proxy (`ALLOWED_ORIGINS`). If the site's
address changes, update it there and run `npx wrangler deploy` again.

What the Worker does: it only forwards requests to `api.onesignal.com` / `onesignal.com`,
only answers requests from the sites in `ALLOWED_ORIGINS`, and doesn't store or log your keys
or requests. Your API key passes through it on the way to OneSignal.
