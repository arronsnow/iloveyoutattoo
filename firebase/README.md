# Studio Manager on Firebase

This is a separate deployment of the public site and Studio Manager. Publishing here updates Firestore and Storage. A visitor sees the change on the next page load. The existing Worker and GitHub workflow remain available for the current site. The live gallery editor uses its existing staff accounts. Live uploads copy to Firebase daily. Editing the staging site never changes live website content.

## Live website photos

Use **Photo galleries** in the live editor at [iloveyou.tattoo/admin](https://iloveyou.tattoo/admin/) to add, reuse or reorder photos. An owner can search for original photos by folder or filename. The live gallery lists still determine what visitors see. Keep all staff credentials and customer records out of the public files.

The public site requests gallery pictures and thumbnail packs from Firebase Hosting with a same-path GitHub Pages fallback. The signed-in editor still publishes new files to the shop's existing repository. The scheduled job in us-east1 copies up to 96 newly published images per day into a separate Storage folder named `pages-published-v1/`. It reads only files referenced in public galleries on the shop domain. It verifies image formats and checksums, skips existing paths and carries remaining files to subsequent runs. A visitor request can never initiate a copy. The current site can display a new file from Pages as soon as the site rebuilds.

The private Storage bucket has no direct client access. Only approved original paths and published uploads are served through the photo routes. The verification record and staff APIs require authorization. Removing a listing does not erase historical files. Review the public repository, hosting caches and Storage when an image must be withdrawn permanently. Keep the fallback copies while the live website uses this project. The staging editor and its test uploads stay separate.

## Original photos and new uploads

On the hosted Firebase site or the private storage preview, sign in as an owner and open **Photo galleries → Original photo library → Import missing originals**. Keep the tab open. Pause between batches or reopen the panel after an interruption. The progress meter must show all 400 objects verified. Select **Verify all files** to re-read every object. A replacement loses verification even when the file size stays the same. If a file differs, stop and review it. The importer never replaces an existing object.

The initial collection covers 362 source images, 37 packs containing 218 thumbnail previews and one shop video. The release keeps the original paths in order in `originals.json`. Firebase Hosting provides a recovery copy under `/initial-media/`. The server reads verified copies from the private Storage bucket at `studio-originals-v1/` for the existing image and preview URLs. A missing or invalid original temporarily falls back to the initial release file. The private storage preview uses the local release as its recovery copy. Only the Spark rehearsal serves local photos exclusively.

Use **Reuse an original photo** to add an existing picture to the current gallery, then review and publish. Upload new work, set positions, edit captions, choose covers and reorder items in Studio Manager. Published changes use Firestore and Storage. Removing a photo from a gallery changes its listing and leaves the file available for restoration. Permanent erasure of a public image requires review of the bucket, release backups, caches and original repository.

### One-time transfer from Windows

If the website is still private, the project administrator can preload the original collection without deploying. Extract the full repository ZIP on a trusted computer with Node.js 24.12 or newer in the 24.x series and the [Google Cloud CLI](https://cloud.google.com/sdk/docs/install). Open **Import-Photos.cmd** in this folder. Confirm the staging destination. The launcher checks the local files first. It reuses existing Application Default Credentials or offers Google sign-in when a standard configuration is missing. Use a staging administrator who can read bucket metadata, list, create and read objects, and read and update the media verification document. Keep credentials outside the repository.

Wait for **Verified 400 of 400 in Firebase Storage**. Run the same launcher again after an interruption. It checks the original release, copies only missing files, reads them back and records their checksums and object versions in the same document as Studio Manager. If a file differs, review it before continuing. Storage and data transfer charges may apply. This step does not publish the website, change permissions, import a second copy of the site content or activate payments.

For other platforms with staging credentials and the dependencies installed, run `node prepare.mjs --hosted-staging`, then `node transfer.mjs --check` and `node transfer.mjs --import` in this folder. The check runs offline. Keep using Studio Manager for all later work.

## Payment Center

The [Payment Center guide](PAYMENTS.md) covers private tickets, deposits, refunds, revenue reporting and optional merchant verification. Use **Checkout options** for links shown to customers. Opening a ticket, recording a receipt or exporting a report never updates the website.

## Deploy from Windows

With the full review branch extracted and Node.js 24.12 or newer in the 24.x series installed, open **Deploy-Staging.cmd** in this folder. Run it only on a trusted computer when staging publication is approved. Read the target on screen and press **Y** to start. Allow the Firebase CLI to open the browser, then sign in as a project administrator. Keep passwords and authorization codes on your computer. No service account file is needed.

The launcher installs the locked dependencies and checks the Firebase app, Firestore location and Hosting site. It deploys the locked rules and both functions before publishing the staging pages. It checks the hosted sign-in page, app configuration and unauthorized API response. It makes no changes to DNS, the live site, billing or staff accounts. If deployment stops, read the last step in the window. Earlier steps may already have succeeded.

From this directory on other platforms, install dependencies with the two npm commands under Developer rehearsal and run `node release.mjs --publish`. Use `node release.mjs --check` to build locally, or `node release.mjs --verify` to check a published staging site without signing in or changing it. After the first release, a verified owner must sign in once to initialize the website content.

## Sign in and invite staff

The staging build is ready for review. Its server must be running before anyone can sign in. The public shop website still uses its existing service. Read [Hosting and cost review](BLAZE.md) before enabling billing.

**Jenni's first sign-in**

1. Open the staging editor at `/admin/` and sign in with the shop email and temporary password. The first attempt retires the temporary password before granting access.
2. Choose **Send setup email**. Open the Firebase link from the shop inbox and choose a unique private password. If the browser closes, use **Reset password** with the same email. Avoid reusing the original temporary password.
3. Sign in again with the new password. If asked, choose **Send verification email**, open the link, then sign in again. Check **Connections** for the correct project. Anyone with access to the shop inbox can reset this password. Keep the inbox private to the owner.

**Staff access**

1. Publish the artist's profile first. Open **Staff access**, select **Invite** beside the artist, and enter the artist's private email address. Confirm the person and address. Staff changes take effect immediately.
2. Firebase sends the artist a password setup link. Send the editor address separately once a hosted editor is available. The artist sets a password, verifies the address if prompted, and signs in. Until their first successful sign-in, the row shows **Pending**. Use **Resend setup email** if necessary.
3. Each artist sees their profile, schedule, work and flash. They can position their portrait, choose an existing portfolio image, edit captions and update daily availability. Zoie also manages her piercing introduction and photos. She remains on the tattoo roster. Artist accounts cannot change checkout, client requests, booking destinations, the roster or other artists' work.
4. Use **Remove** to revoke an artist's access before changing their address, replacing a person or removing their profile. Their public work stays in place. Remove the old login and invite the new address to transfer access. A duplicate, unassigned or disabled Firebase identity may need review by the project administrator.
5. Only a project administrator can reserve owners. Keep those roles separate from artist invitations. Site owners can manage staff, booking destinations, checkout links, history and the private inbox. Revenue permissions are separate. Only the shop manager can grant financial visibility.

## For the owner

1. Sign in at `/admin/`. Open **Connections** and check sign-in, Firestore and Storage. A preview label means the screen uses sample data.
2. Use **Change destinations** to choose how tattoo, piercing and guest requests arrive. The existing tattoo Jotform also covers guest requests until you change it. The separate piercing form stays in place. A direct tattoo booking link for an artist takes priority on that artist’s button.
3. To receive inquiries on the site, choose **Studio inbox**, then **Add to draft**. Review the changes and publish. Open **Requests** regularly to see new messages. Select the client's email to reply from your mail app. Change the status or delete the request when finished. This screen shows up to the 200 newest requests. It does not send automated messages or reserve appointments.
4. Under **Connections**, edit public social, directions, shop and newsletter links. Under **Checkout options**, choose **Manage** for a listing, **New payment** for deposits or balances, and **Add provider** for another checkout domain. The [owner guide](../README.md#choosing-how-customers-pay) covers setup. Firestore stores public links and preferences. Only owners can publish them. The server checks each custom destination against its registered hostname within the same transaction. **Staff & checkout settings** lets you pause all online payments without deleting any links. Confirm every payment in the merchant account. A click does not establish payment or reduce stock.
5. Preview drafts before publishing. Review an earlier version in **Update history** to restore it as a draft. Publish after checking it. Drafts stay on the device. Requests and staff permissions are separate from public drafts and change immediately.

Booking providers use public customer URLs. These include Jotform, Calendly, Acuity, Square Appointments, Booksy, Fresha, Vagaro, Google Calendar and other HTTPS destinations. They do not import appointments, merchant records, Instagram feeds or Jotform responses. Never paste a password, private dashboard link or API key into website fields. Use sample details during testing.

## Developer rehearsal

Use a full checkout with the original photos, Node.js 24.12 or newer in the 24 series, npm and Java 21 or newer for the emulators. The commands below start in this directory. Run the automated tests before starting the interactive emulators because they use the same ports.

```sh
npm ci
npm ci --prefix functions
npm test
npm run test:emulators
npm run test:owner
npm run test:hosting
```

The Hosting emulator checks the editor, scripts, public preview flags, images, caching and framing headers. The owner test uses only emulator identities. It covers password retirement, reset through the Auth emulator and the second owner's activation without a second import. It checks a wrong ID, a wrong email, an unverified account, a stale token, the first sign-in, subsequent edits and removal of the original owner.

The automated integration suite runs the exported HTTPS function on a local Express server with the official Authentication, Firestore and Storage emulators. It tests the security rules, roles, uploads, publication, stale edits, restore, request lifecycle, activity and scheduled deletion. It does not exercise the hosted rewrite or real Google login. The existing Worker tests can be run separately from the repository root with `npm --prefix worker test`.

For an interactive run, use `npm run emulators`. In another terminal in this directory run `npm run seed:demo` once. Use the temporary login printed in that terminal at [local Studio Manager](http://127.0.0.1:5000/admin/). The demo project ID is `demo-ily-studio`. Restarting without an import clears this data. Demo pages keep external customer services inactive.

## Private storage preview before publication

Follow steps 1–3 in [One-time setup and checks](#one-time-setup-and-checks) on a trusted workstation with the full checkout. Use a staging administrator identity that can also read the bucket metadata and read and create objects. From the Firebase folder, run `npm run staging:private`. The preview checks the app, database and bucket before listening on loopback. It does not deploy a site or change rules or billing.

Open [Studio Manager](http://127.0.0.1:5080/admin/) on that computer. Sign in and finish account setup if needed. Use the original photo library above. The preview and hosted editor share the same Firebase data. Saved edits, invitations and uploads are real and may incur usage charges. Visitor submissions, bookings and checkout stay off. Stop the preview with Ctrl+C when finished.

## Working with the staging project

The [Firebase project](https://console.firebase.google.com/project/ilytattoo-staging/overview) has the CLI alias `staging`. There is no production alias. The registered web app is **I Love You Tattoo – Studio Manager (Staging)**. The project uses email and password authentication and the default Standard Firestore database in `us-east1`. Keep the client rules locked. The local Node server reads and writes Firestore using the Admin SDK. The browser only receives the public app configuration and the signed-in user's session.

**Choose the right rehearsal.** Use the emulator instructions above to try uploads, customer inquiries and account management with temporary data. Use the Spark workflow below to persist staff-managed content in the dedicated Firebase project. Only run it on a trusted developer computer. It listens on `127.0.0.1:5080`. No public Hosting release, Cloud Functions, scheduled cleanup or Storage bucket is needed for it. Existing photos work. This mode disables new image uploads, activity submissions, external booking links, checkout and public inquiry submissions. Changes to staff accounts and password reset emails in this mode are real. Use designated test accounts.

### One-time setup and checks

1. Install dependencies using the two `npm ci` commands above. From this directory, sign into the Firebase CLI with `npx -y firebase-tools@latest login`. Use an account that has access to this staging project.
2. Configure [Application Default Credentials for local Firebase Auth](https://firebase.google.com/docs/admin/setup#test_with_gcloud_end_user_credentials). The default gcloud OAuth client does not support Firebase Auth user management. For end-user credentials use an authorized Desktop OAuth client with `gcloud auth application-default login --client-id-file=PATH_TO_DESKTOP_OAUTH_CLIENT_JSON`, or use an approved identity restricted to staging. Never put credentials in the checkout, a chat, or the web application.
3. Run `npm run staging:check`. It checks the registered app ID, project, database, location, Auth access, content and owner status. It does not import data, add users or deploy infrastructure.
4. Both owners have separate reservations. When the check reports a pending owner, run `npm run staging` and open [Studio Manager](http://127.0.0.1:5080/admin/). For the shop owner, follow the first sign-in steps above. For the developer owner, use the Firebase email and password. **Reset password** sends an account setup link. If prompted, choose **Send verification email**, follow that email's link, and sign in again. Do not share passwords or links.
5. The first successful verified sign-in imports the website content and creates the owner record together. Confirm **Connections** shows the staging project. Save a small change and check it in [the local visitor view](http://127.0.0.1:5080/). Use **Update history** to undo it. Stop the server with Ctrl+C. Saved records stay in staging.

### Owner assignments

Firebase Console access and Studio Manager access are separate. The administrator creates the intended identities in Authentication and reserves them in private documents. Each has two string fields, `uid` and `email`, matching its Firebase user exactly. The developer uses `studioSetup/firstOwner` and the shop owner uses `studioSetup/shopOwner`. Neither the website nor the Staff access page can write these assignments.

The first verified owner to finish setup imports the validated site content in one transaction. The other owner can activate independently without reimporting anything. The shop account must complete a fresh password sign-in after the temporary password has been invalidated. The server verifies the current Auth identity, token and reservation. Each consumed reservation is marked with `activatedAt` and cannot restore a removed account. Keep credentials and setup records out of public files, Git and browser-accessible database rules.

For an unrelated empty installation, manual initialization can use a verified Firebase UID. Do not run a manual seed on this project. It already has its two reservations.

## Preparing a hosted rehearsal

Run `npm run hosting:check` from this directory after installing dependencies. It builds the staging preview, checks the project alias, public files, rewrites and locked rules, and reports the static file size. It never deploys or changes billing. See [the cost review and release plan](BLAZE.md) for the separate steps after approval.

## What the backend stores

- Hosting serves the allowlisted pages and existing images. The `studio` function handles `/api/**`, the public content at `/data/**`, and newly uploaded images. The generated `site/` and server copies in `functions/shared/` are build outputs.
- The API checks Firebase ID tokens and current UID-based roles in `studioStaff`. Owners manage staff, settings, inbox and publication history. Artists edit permitted profile fields and assigned galleries. Removing an account revokes access and retains a disabled identity marker. Every staff member must have a verified email.
- `studioContent` holds public documents. Each publication compares the base version and writes changed documents, media references and history in one transaction. Storage objects are staged before the transaction. Uploading a photo does not by itself expose the file. A failed publication may leave unreferenced objects. Review those and retained versions when managing storage costs.
- `studioMedia` tracks published uploads. A published image can remain available by its URL after removal from a gallery. `studioHistory` retains change snapshots. Studio Manager displays the most recent 30 publications. Removing sensitive material permanently requires reviewing snapshots, original files, the bucket and cached copies.
- `studioRequests` holds name, email, description, request type, time and status. Requests expire from the inbox after 90 days. The scheduled job deletes expired records daily. Earlier deletion is available to owners. The public form asks for consent and discourages sensitive details.
- Optional activity reports use daily counters in `studioActivity` with a 31-day expiry. The analytics script is restricted to the approved production host and visitor opt-in. `studioLimits` stores short-lived hashed rate-limit keys. Monitor public endpoint traffic and verify proxy rate limiting in the hosted environment before accepting real inquiries.
