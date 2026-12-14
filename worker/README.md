# Admin sign-in service

The site is a static site on GitHub Pages. This Worker is the only
moving part: it checks who someone is, decides what they may change,
and commits the change to this repo. Pages rebuilds, and the site is
updated a minute or two later.

```
browser (/admin/)  ->  this Worker  ->  GitHub commit  ->  Pages rebuild
```

Nothing here is a framework and there are no dependencies.

| file            | what it does                                        |
|-----------------|-----------------------------------------------------|
| `src/index.js`  | the routes                                          |
| `src/auth.js`   | password hashing, session tokens                    |
| `src/scope.js`  | who may write what — **the security boundary**      |
| `src/history.js` | recent content updates and their previous values |
| `src/publish.js` | validation and conflict checks for owner edits |
| `src/github.js` | committing, via the Git Data API so a save is one commit |

Run the tests with `npm test` from this directory. They use local fixtures and simulated GitHub responses.

## Owner updates

The owner editor sends a single authenticated `POST /publish` with serialized content files, expected previous JSON and any new image data. The Worker checks the expected data at a single Git revision, writes images as blobs and creates a tree with the new content. The final non-forced reference update publishes the batch together. The public site still refreshes through GitHub Pages. When the server responds with a conflict, keep the editor open and compare the latest content before reapplying.

The existing `/save` and `/upload` routes remain for older clients and artists. Deploy the updated Worker before the static admin. Preserve the existing user namespace, secrets, origin and publishing branch. Before using a test deployment, give it an isolated repository target and staff namespace.

## Connections

The owner editor and both Worker write routes use the same `js/connections.js` checks for `data/site.json`. Keep that file and `js/catalog.js` available when building the Worker. Older snapshots without booking settings use the previous tattoo and piercing form URLs. Analytics stays off when its settings are absent. No provider API credentials are required for these public links.

## Store listings

Keep the repository's `js/catalog.js` file available when building the Worker from `worker/`. Both the site and Worker use it for stock, gift amounts and hosted link validation. The owner routes validate `data/store.json` before writing. No payment keys are used. Store images and listing changes publish in the same update as other owner changes.

Each product and variant can store a public `url` for Other plus a `paymentLinks` map keyed by provider. The product-level `pausedPayments` list suppresses providers for all its options. The `emailOnly` flag suppresses all checkout buttons for a product. Shared validation checks HTTPS destinations, recognized hosts for the named providers and duplicate URLs. No Worker request to a checkout destination is required. These settings are included in normal store history and restore.

## Reviewing and undoing a publish

Owners can use `GET /history` to list studio edits from the 30 most recent commits touching `data` on the configured branch. The service filters by the existing studio, site edit and photo upload messages. `GET /history/:sha` verifies the selection against that list and reads the allowed JSON files at the commit and its parent. Both routes are read-only. Existing repository access and account settings are sufficient.

Merges, mixed code changes, deleted files, updates with 100 or more paths, or more than 20 JSON files require manual review. The editor checks that the affected documents still match the chosen version. It stages the previous contents of modified files, preserves newly created albums and image files, and uses the same `POST /publish` checks for the files it writes. No branch reset is involved.

Test on an isolated target by changing an artist’s hours and moving a shop photo to first position in the same update. Check the history details, restore it as a draft, discard it and verify both changes remain. Then repeat and publish the restore. Check the public site after the build and confirm an artist login has no history access.

## Deploying it

You need a Cloudflare account and a GitHub token. Roughly 10 minutes.

### 1. Sign in to Cloudflare

```sh
wrangler login
```

### 2. Make the KV namespace that holds the logins

```sh
cd worker
wrangler kv namespace create USERS
```

It prints an id. Put it in `wrangler.toml`, replacing
`PASTE_KV_NAMESPACE_ID_HERE`.

### 3. Make a GitHub token

github.com → Settings → Developer settings → Personal access tokens →
**Fine-grained tokens** → Generate new token.

- Repository access: **Only select repositories** → `arronsnow/iloveyoutattoo`
- Permissions → Repository permissions → **Contents: Read and write**
- Nothing else. No account permissions, no other repos.

Set an expiry you will actually notice — a year is reasonable, and the
admin will start reporting save failures when it lapses.

### 4. Give the Worker its secrets

```sh
wrangler secret put GITHUB_TOKEN        # paste the token
wrangler secret put SESSION_SECRET      # any long random string
```

For the session secret, anything long and random will do:

```sh
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

These are secrets, not vars — they are never in the repo and cannot be
read back out of the dashboard.

### 5. Deploy

```sh
wrangler deploy
```

It prints a URL like `https://iloveyou-tattoo-admin.<something>.workers.dev`.

### 6. Point the site at it

Put that URL in `js/admin-config.js`:

```js
window.ILY_ADMIN_API = 'https://iloveyou-tattoo-admin.<something>.workers.dev';
```

Commit and push. Until this is set, `/admin/` on the live site shows
"The admin service is not configured for this site yet" and lets nobody
in — which is the right way round to fail.

### 7. Make the first login

There is no sign-up, by design. The first owner account is created by
hand, once:

```sh
cd worker
node scripts/make-owner.mjs jenni@example.com "Jenni"
```

It asks for the password twice and hides what you type, so it never
reaches your shell history. What goes to Cloudflare is a PBKDF2 hash and
its salt, never the password.

Run it again with a second email to create another owner — two owners
means neither can be locked out, and nobody is allowed to delete their
own login.

Then sign in at `https://iloveyou.tattoo/admin/`. Everyone else —
artists, and any second owner — Jenni creates from **Logins** inside the
admin. She should change the password you set her on first sign-in.

## What an artist can and cannot do

Enforced in `scope.js`, on the server. The admin also hides what a login
cannot reach, but that is presentation only — anyone can craft their own
request, so every write is checked again here.

An artist **can**:

- edit their own entry in `data/artists.json` — and only their own
- edit the galleries assigned to their login
- upload photos into the folders those galleries live in

An artist **cannot**:

- touch another artist's entry, or add, remove or reorder the team
- rename their own slug to claim someone else's
- change the shop details, opening hours, reviews, colours, fonts or
  home page layout
- change any HTML, CSS, JavaScript, `CNAME` or anything under `.github/`
- upload anywhere except their own photo folders

Uploaded filenames are generated by the server, never taken from the
browser, so nothing user-supplied reaches a path.

## Handing the account over to the client

The Worker is stateless code — only the logins in KV are real state.
Three options, cleanest first:

1. **Add her to this Cloudflare account** as a Super Administrator
   (Manage Account → Members), then remove yourself. No downtime.
2. **Change the account email**, which moves the whole account to her.
   Only sensible if nothing else lives in it.
3. **Redeploy into a fresh account of hers**: `wrangler deploy`, make
   the KV namespace again, re-add the logins, update
   `js/admin-config.js`. About 20 minutes.

The logins do not move by themselves in option 3 — everyone would set a
new password. Worth deciding before creating nine of them.

## If something breaks

- **"Could not reach the admin service"** — the Worker is down, or
  `ILY_ADMIN_API` is wrong. `wrangler tail` shows live logs.
- **Saves fail but sign-in works** — usually the GitHub token expired,
  or its Contents permission was dropped. `wrangler secret put
  GITHUB_TOKEN` again.
- **"Something went wrong"** — deliberately vague to the browser, so
  repo paths and GitHub responses never leak. The real error is in
  `wrangler tail`.
- **Locked out entirely** — write a fresh owner record into KV as in
  step 7. That path never depends on being able to sign in.
