# Payment Center

## Who sees revenue

The verified shop owner has full ticket and refund controls. The verified developer reservation gets read-only totals. No other owner or artist receives revenue rights through their role alone. The private setup records bind both the user ID and email. Never put addresses for privileged access in public code.

In **Staff access**, the shop owner can select **Share revenue** or **Revoke revenue** on an active artist. Use **Invite revenue viewer** for someone without an artist profile. A viewer gets date and method totals only. The summary omits ticket descriptions, customer details, receipt IDs, staff names and exports. Revocation blocks subsequent server reads. A visible summary rechecks permission every 30 seconds and clears if the check fails. Hiding the tab clears the summary. Returning to it requires a fresh check. Revocation cannot recall information already seen.

## A ticket from deposit to final payment

**Checkout options** controls the public links available for each product or service. **Payment Center** keeps the private owner records. Opening a link never counts as a payment. Enter each receipt once. There is no automatic matching, background import or booking confirmation.

1. In **Payment Center**, choose **New ticket**. Use a short description and the generated ticket code, or supply a unique code. Enter the agreed USD total and the deposit target. Leave the deposit blank for an ordinary sale. Do not enter card numbers, credentials, client contact details or health information.
2. After receiving money, select the ticket and **Record payment**. Choose the method, amount and unique transaction ID. If the matching API is configured, select provider verification. For a manual entry, check the original account or cash receipt first. Save the record. This takes effect immediately for owners.
3. Reopen the ticket for subsequent payments. A $100 Venmo deposit on a $525 ticket leaves $425. That balance can be paid through Square, cash or any other listed method. The deposit counts toward the ticket total once.
4. Use **Tickets** for open balances and refund status. **Transactions** lists the individual entries. **By method** summarizes the selected period by provider. Select **Export CSV** for all entries in the period, including entries hidden by text search. Treat the download as a private business record.
5. If a customer will no longer owe the remaining amount, use **Close balance**. This is irreversible. It closes the outstanding amount without recording another payment or issuing a refund.

The screen uses the studio's Eastern recording date. A payment entered today for an earlier visit appears in today's figures. Net collected is gross payments less confirmed refunds, before provider fees. Deposits received shows the portion of gross payments allocated to the original deposit target. Open balances include all dates. These are receipt reports. They do not reconcile merchant payouts, inventory, tax or gift card liabilities.

## Refunds

Open the original ticket and select the payment that was refunded. The refund amount cannot exceed that payment less its prior confirmed refunds. Refunds reduce net collected and never reopen a balance. To close any remaining unpaid amount after a cancellation, use **Close balance** separately.

- **Manual** — return the money through the original method first. After checking that it completed, use **Record refund** and enter the refund receipt ID.
- **Provider verified** — complete the refund at the merchant, then select **Verify refund**. The provider must confirm the amount and the original payment. The production connector cannot send money.
- **Sandbox only** — on a test API payment, enter an existing test refund ID or, for supported providers, choose **Submit a sandbox refund**. Pending requests stay out of totals. Use **Check refund status** for an existing ID. If the response was lost, look up the refund at the provider and use **Reconcile refund** with that ID. Never issue another refund to resolve a timeout. If the provider has no record, leave the ticket pending for administrator review. The app makes no automatic second attempt.

Keep the original ticket code and receipt IDs when investigating discrepancies. Refresh after a conflict or interrupted save and check the ticket before retrying. There is no destructive edit or delete command for receipts.

## Supported connections

| Method | Receipt to verify | Refund to verify | Submit from test mode |
| --- | --- | --- | --- |
| Stripe | Captured charge ID beginning with `ch_` | Refund ID beginning with `re_` | Yes |
| Square | Completed payment ID, including any tip in the total | Payment refund ID | Yes |
| PayPal | Completed capture ID | Refund ID linked to that capture | Yes |
| Shopify | Numeric paid order ID | Numeric successful refund transaction ID on that order | No |
| Venmo business link, cash, bank transfer, Other and named custom providers | Check the original receipt manually | Check the original refund manually | No |

Verification runs when the owner requests it. Match one complete USD receipt to one entry. Shopify checks the first 100 transactions of the selected order. A payment that was refunded before its first import may require manual reconciliation. The checkout provider's public links and the server's private credentials have separate purposes. Anyone can see public checkout URLs. Never paste keys into a link field.

## Optional provider setup for a project administrator

The default release runs without payment credentials. The offline demo runs entirely in a tab. The Firebase emulator and `ilytattoo-staging` use test collections only. Use sample data and merchant test accounts there. The hosting preview prevents customer checkout and form submissions.

1. Create a restricted test credential for each merchant the shop wants to try. Use a separate Shopify development store with test orders. Choose only the necessary read permissions. Grant sandbox refund permissions only when testing submission.
2. Store a single JSON object in [Firebase Secret Manager](https://firebase.google.com/docs/functions/config-env#secret_parameters) as `ILY_TEST_PAYMENTS` on the staging project. Use the secure secret entry UI or the interactive Firebase CLI prompt. Omit unused properties. The shape below is illustrative. Keep actual credentials out of this file, chat, source control, the browser, and command arguments.

```json
{
  "project": "ilytattoo-staging",
  "stripe": "<test key>",
  "square": "<sandbox access token>",
  "paypal": { "client": "<sandbox client ID>", "secret": "<sandbox client secret>" },
  "shopify": { "shop": "<development store>.myshopify.com", "token": "<test store admin access token>" }
}
```

3. Set only the nonsecret switch `ILY_PAYMENT_MODE=sandbox` for staging during function discovery and runtime. The project-specific Firebase configuration file is `functions/.env.ilytattoo-staging`. For local rehearsals use emulator-only test secrets and `project` set to `demo-ily-studio`. Keep secrets out of dotenv files. Build and test before an approved redeployment of the studio function.
4. In **Payment Center → Confirmation methods**, confirm the expected provider names. This indicates configuration only. Verify a known completed test receipt and check a partial refund before relying on the connection. Check provider permissions and expiry if a lookup fails.
5. A future dedicated production project can use `ILY_PAYMENT_MODE=verify` and a separate `ILY_RECEIPT_LOOKUP` secret. Specify the exact production project ID in the JSON and use read-only merchant credentials, including a restricted Stripe key. This enables on-demand receipt checks only. The staging project does not use production credentials. Remove the mode setting and redeploy to disable API access. Rotate or revoke credentials at the provider if exposed.

A verified owner session is required for every financial operation. Tickets and receipt deduplication records remain in private Firestore collections. Firestore rules deny browser access, and the server rechecks the owner when saving. Staging uses `testStudioTickets` and `testStudioReceipts`. Production uses `studioTickets` and `studioReceipts`. These collections are separate from website content, public previews and the client inbox cleanup job. Plan retention and backups before entering real records. The dashboard reads all tickets in 100-record pages when opened or refreshed, so Firestore reads grow with ticket count.

### Provider references

- [Stripe charges](https://docs.stripe.com/api/charges/retrieve) and [refunds](https://docs.stripe.com/api/refunds/retrieve)
- [Square payments](https://developer.squareup.com/reference/square/payments-api/get-payment) and [refunds](https://developer.squareup.com/reference/square/refunds-api/get-payment-refund)
- [PayPal captures](https://developer.paypal.com/api/payments/v2/captures-get) and [refunds](https://developer.paypal.com/api/payments/v2/refunds-get)
- [Shopify orders](https://shopify.dev/docs/api/admin-graphql/2026-10/queries/order) and [order transactions](https://shopify.dev/docs/api/admin-graphql/2026-10/objects/OrderTransaction)
