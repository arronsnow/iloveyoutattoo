# Studio Manager V12

This is a separate deployment of the public site and Studio Manager. Publishing here updates Firestore and Storage. A visitor sees the change on the next page load. The existing Worker and GitHub workflow remain available for the current site. Changes do not sync between the two.

## For the owner

1. Sign in at `/admin/`. Open **Connections** and check sign-in, Firestore and Storage. A preview label means the screen uses sample data.
2. Use **Change destinations** to choose how tattoo, piercing and guest requests arrive. The existing tattoo Jotform also covers guest requests until you change it. The separate piercing form stays in place. A direct tattoo booking link for an artist takes priority on that artist’s button.
3. To receive inquiries on the site, choose **Studio inbox**, then **Add to draft**. Review the changes and publish. Open **Requests** regularly to see new messages. Select the client's email to reply from your mail app. Change the status or delete the request when finished. This screen shows up to the 200 newest requests. It does not send automated messages or reserve appointments.
4. Under **Connections**, edit public social, directions, shop and newsletter links. Under **Payments**, set up customer checkout links, including Venmo. **Staff & checkout settings** lets you pause all online payments without deleting any links. Confirm every payment in the merchant account. A click does not establish payment or reduce stock.
5. Preview drafts before publishing. Review an earlier version in **Update history** to restore it as a draft. Publish after checking it. Drafts stay on the device. Requests and staff permissions are separate from public drafts and change immediately.

Booking providers use public customer URLs. These include Jotform, Calendly, Acuity, Square Appointments, Booksy, Fresha, Vagaro, Google Calendar and other HTTPS destinations. They do not import appointments, merchant records, Instagram feeds or Jotform responses. Never paste a password, private dashboard link or API key into website fields. Use sample details during testing.

## Developer rehearsal

Use a full checkout with the original photos, Node.js 24.12 or newer in the 24 series, npm and Java 21 or newer for the emulators. The commands below start in this directory. Run the automated tests before starting the interactive emulators because they use the same ports.

```sh
npm ci
npm ci --prefix functions
npm test
npm run test:emulators
```

The automated integration suite runs the exported HTTPS function on a local Express server with the official Authentication, Firestore and Storage emulators. It tests the security rules, roles, uploads, publication, stale edits, restore, request lifecycle, activity and scheduled deletion. It does not exercise the hosted rewrite or real Google login. The existing Worker tests can be run separately from the repository root with `npm --prefix worker test`.

For an interactive run, use `npm run emulators`. In another terminal in this directory run `npm run seed:demo` once. Use the temporary login printed in that terminal at [local Studio Manager](http://127.0.0.1:5000/admin/). The demo project ID is `demo-ily-studio`. Restarting without an import clears this data. Demo pages keep external customer services inactive.

## Preparing a hosted rehearsal

Use a dedicated staging project with its own default web app, Firestore database and Storage bucket. **These rules deny direct client access across the selected database and bucket.** Deploying them over another app’s rules could interrupt its service. Do not point this at an unrelated project or the live shop. The staging site at its default Hosting URL is public. Use only approved photos and public content.

1. Confirm the project ID, region, account ownership and spending approval first. Functions use `us-east1`. The local suite exercises Firestore Standard edition. Check the edition of the target database before provisioning. Hosting with deployed [Cloud Functions](https://firebase.google.com/docs/functions/get-started) and [Cloud Storage](https://firebase.google.com/docs/storage/faqs-storage-changes-announced-sept-2024) requires Blaze. Set budget alerts and review quotas, logging and abuse controls. Alerts do not cap spending.
2. Sign in with `npx -y firebase-tools@latest login` from a trusted local terminal. Use `npx -y firebase-tools@latest projects:list` to verify the target. The seed script uses the Admin SDK with [Application Default Credentials](https://cloud.google.com/docs/authentication/provide-credentials-adc). Configure those separately for the intended project. Prefer short-lived credentials. Keep secrets out of this checkout and chat.
3. Register the Firebase web app and confirm the default database and bucket are ready. The browser loads its public configuration from [Hosting’s reserved URL](https://firebase.google.com/docs/hosting/reserved-urls) at `/__/firebase/init.json`. The backend uses the default bucket unless `STUDIO_BUCKET` is set in the function environment. Confirm its runtime identity has only the permissions needed for Auth user management, Firestore and bucket operations.
4. After approval, replace PROJECT_ID with that dedicated project ID in each command. Deploy the email/password provider and the direct-access rules. Create the intended owner in Firebase Authentication, complete email verification, and check their exact UID and email in the console. Seed with that verified UID. The script validates the public content and refuses to overwrite an initialized studio. It does not import passwords or staff records.

```sh
npm run build
npx -y firebase-tools@latest deploy --only auth,firestore:rules,storage --project PROJECT_ID
node functions/seed.mjs --project=PROJECT_ID --owner=VERIFIED_OWNER_UID
npx -y firebase-tools@latest deploy --only functions:studio,hosting --project PROJECT_ID
```

5. Confirm both the HTTPS function `studio` and scheduled function `cleanStudio` are deployed under the `studio` codebase. Confirm the daily cleanup job runs. Test the Hosting URL, admin sign-in, role boundaries, password reset, a photo upload, a second browser reading the update, private request deletion and a rollback. Verify the selected project shown in **Connections**. Keep sample inquiries free of personal information. External forms and checkout links on a hosted build can reach real providers.
6. To offer Google sign-in, enable Google in Firebase Authentication, authorize the actual Hosting domain and link or verify the corresponding staff identity before showing the Google button. The owner switch changes the button only. A Firebase account by itself grants no studio access. Recreate artist logins and assign galleries. Verify the tattoo and piercing galleries separately for Zoie.
7. Before any future cutover, back up the current site, reconcile edits made since the seed, verify provider destinations and choose a single place for staff to publish. Keep the current hosting endpoint available for rollback. Switching hosting back does not transfer changes made in Firebase.

## What the backend stores

- Hosting serves the allowlisted pages and existing images. The `studio` function handles `/api/**`, the public content at `/data/**`, and newly uploaded images. The generated `site/` and server copies in `functions/shared/` are build outputs.
- The API checks Firebase ID tokens and current UID-based roles in `studioStaff`. Owners manage staff, settings, inbox and publication history. Artists edit permitted profile fields and assigned galleries. Removing an account revokes access and retains a disabled identity marker. The initial owner must be verified.
- `studioContent` holds public documents. Each publication compares the base version and writes changed documents, media references and history in one transaction. Storage objects are staged before the transaction. Uploading a photo does not by itself expose the file. A failed publication may leave unreferenced objects. Review those and retained versions when managing storage costs.
- `studioMedia` tracks published uploads. A published image can remain available by its URL after removal from a gallery. `studioHistory` retains change snapshots. Studio Manager displays the most recent 30 publications. Removing sensitive material permanently requires reviewing snapshots, original files, the bucket and cached copies.
- `studioRequests` holds name, email, description, request type, time and status. Requests expire from the inbox after 90 days. The scheduled job deletes expired records daily. Earlier deletion is available to owners. The public form asks for consent and discourages sensitive details.
- Optional activity reports use daily counters in `studioActivity` with a 31-day expiry. The analytics script is restricted to the approved production host and visitor opt-in. `studioLimits` stores short-lived hashed rate-limit keys. Monitor public endpoint traffic and verify proxy rate limiting in the hosted environment before accepting real inquiries.
