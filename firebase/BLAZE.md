# Firebase Hosting review for I Love You Tattoo

**Prepared December 14, 2026.** The target is `ilytattoo-staging`. The deployment scripts do not enable or modify billing. The staging setup uses standard Firebase Hosting, Cloud Functions, Authentication, Firestore and a new Cloud Storage bucket. No change to the existing site, DNS, Porygon or payment accounts is included.

## Expected monthly spend

For a small staff trial, start with **$0–$2 USD as a planning estimate** and a **$5 monthly alert budget**. This assumes a few hundred visits, light photo uploads, no unusual traffic, short build history and available free allowances. A bill can exceed the estimate. No traffic history or billing account was used.

The staging build contains about 217 MB of static files. A local cold load requested about 2.79 MB on the home page, 4.56 MB on Artists, 0.66 MB on Store and 0.63 MB on Booking. These measurements count uncompressed first-party responses before browser caching, excluding third-party assets and staff uploads. A visit covering those four pages totals about 8.64 MB. The estimate rounds up to **10 MB per visit** for planning. Opening original photos can use much more.

| Monthly visits | Example transfer | Hosting transfer only |
| ---: | ---: | ---: |
| 250 | 2.5 GB | $0 |
| 1,000 | 10 GB | $0 |
| 5,000 | 50 GB | $6.00 |
| 10,000 | 100 GB | $13.50 |
| 10,000 at 25 MB each | 250 GB | $36.00 |

The [Hosting usage guide](https://firebase.google.com/docs/hosting/usage-quotas-pricing) estimates 10 GB per month included and $0.15 per additional GB. The [pricing table](https://firebase.google.com/pricing) also displays 360 MB per day. The examples use the monthly guide and evenly distributed traffic. Check actual usage during bursty trials. Hosting storage includes 10 GB, then $0.026 per GB. Retained releases count.

## Other costs to watch

| Service | Trial assumption and exposure |
| --- | --- |
| [Authentication and Firestore](https://firebase.google.com/pricing) | About a dozen email accounts, no SMS. Standard Firestore includes 1 GiB stored, 50,000 reads, 20,000 writes and 20,000 deletes per day for the default database. At 30 data requests per visit and 1,000 visits spread over 30 days, that is about 1,000 content reads per day before staff activity. History and retained media grow over time. |
| [Cloud Storage](https://cloud.google.com/storage/pricing) | Use Standard regional storage in us-east1. Eligible shared allowances include 5 GB-months, 5,000 Class A and 50,000 Class B operations monthly. For scale, 500 new 1 MB files add about 0.5 GB before thumbnails and retained versions. Removing a gallery item does not delete its stored image. |
| [Functions and builds](https://firebase.google.com/pricing) | About 30,000 content calls for 1,000 example visits, plus staff actions and uploads. Watch compute time, outbound bytes, deployment builds and container storage separately. A newly uploaded image may incur both backend and Hosting transfer. The HTTPS function scales to zero with a configured maximum of two instances and four concurrent requests per instance. These settings do not cap total requests or charges. |
| [Cloud Scheduler](https://cloud.google.com/scheduler/pricing) | One daily cleanup job. The first three jobs per billing account are included. An additional job costs about $0.10 per 31 days, plus the work it performs. |

Other projects on the same billing account can use shared allowances. Provider transaction fees, taxes, billing currency changes and unusual traffic are outside the estimate.

## First release checklist

Skip steps that are already complete. Never recreate an existing bucket, budget or billing account.

1. Review the estimate with the account holder. Wait for explicit approval to link billing to **ilytattoo-staging**. Confirm who receives alerts. No billing identifiers or credentials belong in Git.
2. After approval, select Blaze for this project only. Set [alerts](https://firebase.google.com/docs/projects/billing/avoid-surprise-bills) at 50%, 80% and 100% of $5. Alerts alone do not stop spending. Review a separate Functions spend cap if offered and acceptable. A service pause will interrupt the editor. There is no whole-project stop in this plan.
3. Create the default Standard Storage bucket in us-east1 with locked rules. Confirm the existing Standard Firestore database in us-east1, the registered staging web app, email/password provider and hosted auth domain. Check the function runtime identity can manage Firebase Auth users, read and write Firestore and access the staging bucket. Keep deploy credentials outside the checkout.
4. Confirm the public staging URL is acceptable. The public pages and published photos will be readable by anyone with the URL. Search indexing is discouraged. Use only approved content. The admin API requires staff credentials. Customer checkout and booking are previews, and visitor requests and activity posts are blocked. Staff invitation emails, uploads and saved edits are real.
5. From the Firebase directory, run the tests in the [setup guide](README.md) and `npm run hosting:check`. Sign in to the Firebase CLI from a trusted workstation and confirm access to staging. After release approval, follow the [Windows launcher instructions](README.md#deploy-from-windows) or deploy rules, functions and Hosting in order with the commands below. The existing Auth provider and two owner reservations do not need to be recreated.

```sh
npx -y firebase-tools@latest deploy --project ilytattoo-staging --only firestore:rules,storage
npx -y firebase-tools@latest deploy --project ilytattoo-staging --only functions:studio:studio,functions:studio:cleanStudio
npx -y firebase-tools@latest deploy --project ilytattoo-staging --only hosting
```

6. Verify the [artifact cleanup policy](https://firebase.google.com/docs/functions/manage-functions#clean-up-deployment-artifacts) and keep only needed Hosting releases. Confirm the daily job and first billing notifications. Review usage after the first day and after a week.
7. Open the staging address printed by the CLI with `/admin/` appended. Activate the developer account first for the smoke test. Verify the initial import, then sign in with the shop account and confirm that the first edits remain. Test an approved artist invitation, removal, a small upload, a separate browser refresh and a checkout preview. Verify the correct project on **Connections**. Do not run a manual seed or change the live domain.

If the test fails, stop new invites and revert the Hosting release in the staging console where a previous version exists. Hosting rollback does not undo Firestore writes, functions, media or access changes. Use Update history for content, Staff access for artist logins and the last reviewed backend version for function rollback. Review storage and other ongoing expenses even after stopping a trial.
