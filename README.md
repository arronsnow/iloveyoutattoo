# I Love You Tattoo - Local Development

## Firebase backend

Read the [Blaze cost review and staging release plan](firebase/BLAZE.md) before changing billing. The Firebase editor uses separate verified owner accounts and email invitations for individual artists.

See [Studio Manager on Firebase](firebase/README.md) for the owner guide, local emulator tests and staging instructions. The [free staging workflow](firebase/README.md#working-with-the-free-staging-project) uses the registered staging app with a local server and locked Firestore. This is a separate publishing target. The current site continues to use its existing backend until a deliberate cutover. The static preview and Worker instructions below apply to the original deployment.

## Studio review

See the [owner's checklist](STUDIO-REVIEW.md), [release guidelines](CONTRIBUTING.md) and [photo import instructions](firebase/README.md#original-photos-and-new-uploads). The front end remains the place to manage content. Changes on the Firebase editor are separate from the current public deployment.

## Private Payment Center

In Firebase Studio Manager, the shop owner uses **Payment Center** to open a ticket, collect a deposit and track the balance across multiple payment methods. The ticket history, refunds and CSV reports are separate from public **Checkout options**. Use the [owner guide and provider setup](firebase/PAYMENTS.md) for the distinction between manually recorded payments and provider checks. Merchant connections are off by default.

## Running Locally

### Option 1: Python (easiest)
```bash
cd iloveyou-tattoo
python3 -m http.server 8080
```
Then open: **http://localhost:8080**

### Option 2: VS Code Live Server
Right-click `index.html` → "Open with Live Server"

### Option 3: Node.js
```bash
npx serve .
```

---

## V11 review and setup

The artist directory still lists people only. The separate Body piercing page keeps its own artwork, consultation and aftercare routes. The portfolio and flash pages use the same gallery manifests as the artist profiles.

### A private rehearsal

Use a current Node.js version. From the repository root run `node worker/scripts/stage.mjs`, then open the local URL printed in the terminal. Use the temporary credentials shown there. Each run starts with a clean copy of the checked-out content. The server binds only to this computer and routes the actual Worker through in-memory substitutes for GitHub and staff storage. Leaving it running keeps changes available in a second browser tab. Stopping the process drops the edits. External forms, analytics and payments stay off. The script cannot publish to the repository.

1. Open **Photo galleries**, choose an artist and add a sample image to **Available flash & art**. Expand the photo’s details. Set the title, size, price and status. Review the flash page with **Preview site**.
2. In **Artist schedules**, set a notice for today or a future opening. Review and publish. Check the homepage, the artist page and the flash list in another tab. Select an available design and prepare a note.
3. In **Update history**, restore the edit as a draft, review it and publish it locally. Reload the second tab and confirm the previous state.

### Owner workflow

| Goal | Where to make the change |
| --- | --- |
| Help people find the right piece | Open **Photo galleries**, choose the person and expand **Title & filters**. Select visible attributes and supply a short descriptive title. A lower position puts that piece earlier in the portfolio. The initial tags and titles are editorial suggestions for the shop to check. |
| Pair a healed result | Add the second image as **Healed comparison**. Select the corresponding current work in **Pair with fresh work**. Use matching angles and approved client photos. The slider appears only after the pair exists. To remove a source photo, unpair the result first. |
| Offer a flash design | Use **Available flash & art**. For price enter a number in dollars or leave it blank. Use consistent size labels. Set the status to **Reserved** or **Claimed** when appropriate. Neither status accepts new picks. A request does not place a hold. |
| Fill a cancellation | Under **Artist schedules**, set an opening using Maryville time. It disappears at the listed time. Walk-in notices expire at local midnight. Regular hours remain in place. |
| Announce a guest | In **Guest artists**, set the visit date, Instagram handle and details. The owner overview lists dated visits and upcoming events. |
| Review older portfolios | The dashboard flags missing dates separately from dated work over 90 days old. Check legacy galleries manually. |
| Share a profile | Open **Artists → Artist page → Copy profile link**. New artists get a URL automatically. Update `sitemap.xml` after roster changes for search discovery. |
| Print care codes | In **Aftercare**, edit a guide and expand **Aftercare QR code**. Get the studio’s approval of each guide first. Scan the printed sample on the deployed site before handing it out. Each code uses a fixed guide slot. |
| Check interest | Enable analytics in **Connections** and add the optional activity database below to use aggregate reports. The standalone demo only counts interactions in its own tab. |

Visitors can save three pieces across the portfolio and flash pages. Their picks and note stay in their tab. A consultation note must be copied and pasted into the existing Jotform before submission. This preserves the existing form without guessing field IDs. The preview blocks submissions. Gift amounts and hosted checkout links come from **Store** and **Checkout options**. A gift message can be copied or included in an inquiry. The merchant still handles payment confirmation, issuing and delivery. Venmo remains a manual handoff.

### Release checklist

- Keep this version on the review branch until the shop approves the portfolio associations, roster, dates, care instructions, links, prices, flash rights and availability. Supply actual guest handles and the guest request form when ready. The shared studio form stays in place in the meantime.
- For a shared rehearsal use a separate access-controlled host, Worker, staff storage, secret, repository copy or isolated branch and origin. Check the API URL in `js/admin-config.js`. The production Worker config currently selects `main`. Never point a staging editor at that Worker.
- Run the Worker tests, then rehearse a sign-in, upload, preview, publish and restore. Test the real form and checkout destinations with the owner before accepting customer requests. No paid provider is connected by the demo.
- `thumbs/` contains WebP previews for 183 original shop and 35 guest images grouped in small immutable batches. Keep the original file names stable. New owner uploads automatically get a smaller preview when it saves space. The full image opens in the photo viewer.
- Optional activity reports require a separate D1 database bound as `ACTIVITY` with the schema in `worker/activity.sql`. No database is provisioned here. Enable the counter in the overview only after setup. The production client sends aggregate event types and short artwork or artist references after consent. The report covers 30 days and old rows are removed on the next write. These public counters are directional, can include repeat interactions, and cannot verify sales or form submissions. Use the provider dashboards for those outcomes.

## Studio manager

Open **/admin/** from the gear at the foot of the site. Owners can edit the public website without changing code. The overview links to missing information and common tasks.

1. Edit any combination of sections. Owner changes and selected images stay in a draft on this device. On supported browsers the editor offers to restore unfinished work when you sign in again with the same account. The device should be trusted. A shared computer can retain draft content. Clearing site data removes it.
2. Choose **Preview site**. Switch pages or use **Phone view** to check the draft. Close the preview to keep editing.
3. Choose **Review changes** and check the list. **Publish changes** sends the selected photos and content as one website update. Closing the dialog keeps the draft. **Discard** removes unpublished edits.
4. Wait for GitHub Pages to rebuild. If another editor updated the same records first, the editor reports a conflict and keeps your work open. Compare against a fresh copy before reapplying any overlapping edits.

The local developer preview downloads JSON. The separate offline demo applies changes only in the demo tab. Staff access changes and password updates take effect through the existing service separately. Artist logins retain immediate uploads to their assigned galleries. Only publish approved images. Removing a gallery entry leaves the original file in Git history.

| Task | Where to go |
| --- | --- |
| Undo an update | Open **Update history → View changes → Restore as draft**. Preview the earlier content and review it before publishing. You can discard the draft at any point. |
| Update the roster | In **The team**, add or edit the name, bio, style, role and Instagram username. Use **Change portrait** to upload directly. New page addresses and gallery IDs are generated automatically. Reordering changes the menu and team page. |
| Position an artist portrait | Choose **The team → Edit → Position photo**. Click or drag the marker to the face, then check the tile, profile and phone previews. **Center** places it in the middle. Choose **Use position** to save it in the draft and review before publishing. A new photo resets the old position. |
| Body piercing | Under **The team → Zoie**, edit the piercing introduction or select **Manage piercing photos**. Her portrait, framing, hours and walk-in policy apply to both profiles. Assign a group at upload or on each photo. All photos stay in **All work**. The first photo in each group becomes its cover. Empty groups disappear automatically. |
| Set hours | Use **Artist schedules** for the entire roster. Use **Shop hours** for each day’s walk-in times. Change the general appointment note in **Studio details**. |
| Edit the homepage | In **Homepage**, choose a shop photo, edit both headline lines, the tagline or the shop story, and reorder or hide sections. **Use team photo** restores the original cover. |
| Show a review | In **Reviews**, enter the name and quote. Only enter a star rating if the client gave one. Without testimonials the page shows the review invitation when its link is enabled. |
| Feature work | In **Fresh Ink**, pick an image or leave the first current work photo selected. Use the arrows for a custom homepage order. Add an optional Instagram post URL. The default opens the piece on the studio website. An explicit Instagram post overrides that destination. |
| Connections | **Connections** brings booking forms, studio social links, Google reviews, payments and analytics together. It is available to owners. |
| Guest spots | **Guest artists** lets you replace the temporary studio Jotform, add guest photos, search by name, and edit names, handles and visit details. Blank handles keep the photo unlinked. Select **Skip link** to clear the reminder. |
| Shop and artist photos | In **Photo galleries**, tap **First** to bring a photo to the front or use the arrows to move it one place. Assign work to Current work or Available flash & art. The shop wall shows the latest uploads first in groups of 30. Off portfolio hides a file from the grid only. |
| Events | Enter dates, location, links and attending artists in **Events**. Enter the same date twice for a one-day event. Add photos directly to the event and choose the cover. Visitors can open the whole album. Dates move to the archive on Maryville time. |
| Products | Use **Store** to edit product details, photos, visibility, sizes, gift amounts and stock. |
| Checkout | In **Checkout options**, add hosted links for one or more providers. Choose **Email** for inquiries without checkout. |
| Care guides | Review each draft with the studio, edit one step per line and choose whether it appears. The fourth guide is on **Piercing**. |
| Reminders | Import the calendar file from **Overview** once. The review repeats on the first of each month. |

### Connections guide for owners

Choose **Connections** in the sidebar. The cards describe your current settings, including draft edits. An address can have the right format even if the provider has deactivated it. Check that each link belongs to the studio and opens the right page. Never paste passwords, API keys, private dashboard URLs or customer data into the public site.

1. **Jotform** controls tattoo and piercing consults, including their open-in-new-tab links. For guest artists, use the tattoo form until a dedicated request form is ready. In shared mode the guest link follows edits to the tattoo link. You can switch to a separate public Jotform or email only. The **Guest artists** panel edits the same guest link.
2. **Instagram** accepts a studio profile link or handle. **Guest links** filters the guest list to profiles that need attention. Artist handles and Fresh Ink post links stay under their own editors. There is no automatic Instagram import.
3. **Checkout options** counts in-stock choices that have at least one active checkout destination. Use **Manage payments** to edit links and **Preview store** to try a selection.
4. **Facebook** and **Google reviews** set the studio page and review invitation. Clear a social link to hide it. Manage displayed testimonials in **Reviews**.
5. **Google Analytics** starts off. Enter the public GA4 [measurement ID](https://support.google.com/analytics/answer/9539598) and enable the visitor prompt only if the shop chooses to use Analytics. Check the studio's privacy disclosures and analytics settings first. Reports are viewed in the studio's Google account. You can turn analytics off without removing the ID.

**Add to draft** stages an edit. **Preview site** includes tattoo and piercing consults, with inert panels that show the destination instead of loading a form. **Review changes** shows the before and after values. Use **Update history** to undo a published edit. The offline demo uses simulated services and resets on reload.

### Store guide for owners

1. In **Store**, choose **Edit** or **Add item**. Choose a product type, enter a description and add pickup, delivery or redemption details. Use **Add photos** to replace the category illustration. The first photo is the cover. Visitors can open the cover to see the rest.
2. For an individual item, enter a quantity or leave it blank. For apparel, **Add S through 2XL** creates five editable sizes. For gift cards, enter each dollar amount without the dollar sign. Set the quantities for each option separately. Zero marks an option sold out, 1 to 3 appears under **Low stock**, and blank means untracked.
3. Open **Checkout options**, select a provider, choose **Add link** next to an item and paste a public HTTPS checkout page. Use a separate link for a specific size or amount. A shared product link must allow buyers to choose the option again. Select **Add to draft**.
4. Check that every amount, item, price and size agrees with the payment page. A display price is text for the website. Changing it does not change the payment page. Gift card amounts use USD.
5. Use **Preview site** and try the choices. Checkout and inquiry buttons in this preview show a simulation. After review and publishing, test the public destinations before advertising the store.

#### Choosing how customers pay

Open **Checkout options → All methods** and select **Manage** beside a listing to edit all its checkout links together. For a shirt size or gift amount, use **Edit links for** to override individual methods. Customers can see how many methods you offer and pick one from a menu when several are available.

- **New payment** creates a public listing for a tattoo deposit, piercing deposit, remaining balance or custom purpose. Enter the name, optional display amount and instructions, and paste one or more public customer checkout links. The provider controls the amount due. A payment does not book an appointment. Keep personal information and private invoices out of public listings.
- **Add provider** saves a reusable name and exact checkout domain. Give each new provider a distinct name. Add individual links for the relevant products and services. A provider with a different checkout hostname needs its own entry. Select its tile to edit, pause or remove it. Removing a provider also removes its links from the draft.
- **Pause checkout** switches available listings to email inquiries. Pausing one provider affects current and future listings until resumed. Individual listing preferences survive both kinds of pause.
- Choose **Add to draft**, preview the store, then review and publish. On a live deployment, **Copy page link** shares a public studio payment page. Staging and offline previews keep checkout simulated.

| Option | Setup |
| --- | --- |
| [Square](https://squareup.com/help/us/en/article/6692-get-started-with-square-checkout-links) | Copy the public Square link for the item. |
| [Stripe](https://docs.stripe.com/payment-links/create) | Use a reusable Payment Link for the matching product and price. |
| [PayPal](https://www.paypal.com/us/cshelp/article/how-do-i-create-a-pay-link-and-button-help262) | Copy the public pay link. Leave the embed code in PayPal. |
| [Venmo](https://help.venmo.com/cs/articles/business-profiles-faq-vhel143) | Share the studio’s Venmo business profile. Paste its public HTTPS profile or [QR link](https://help.venmo.com/cs/articles/qr-codes-for-business-profiles-vhel305) and verify the recipient. Customers review their selection before opening Venmo. Confirm payment manually before fulfillment. |
| [Shopify](https://help.shopify.com/en/manual/checkout-settings/cart-permalink) | Use a product page, paste a cart permalink or enter the myshopify.com store domain and variant ID in the builder. It creates a link for one unit of that variant. |
| Other | Paste a public HTTPS link from a different provider or a branded checkout domain. Existing links from **Store** appear here. |
| Email | Shoppers can contact the shop when no checkout is available. **Email only** keeps an item’s links saved while hiding them from the storefront. **Use links** re-enables its unpaused choices. |

Venmo opens a separate payment screen. A profile link does not submit an order, guarantee the amount, issue gift cards or report payment status to the site. The shop should confirm the final price, delivery and availability with the customer. The editor checks the link format and host. It cannot verify the merchant’s identity or account type.

A buyer can choose among all active providers for an available item. A size-specific link overrides only its own provider’s shared link. Pause a provider for the whole catalog or uncheck **Offer this provider for this item** for one listing. Clear links to remove them from the current draft. These changes require review and publication. Pausing or removing a link here leaves the original checkout page at the provider intact.

The coverage count includes available choices on visible items. A linked status means that a URL was configured. Check the payee, product and price on the provider page yourself. The editor does not sign in to the merchant account, check balances or verify who owns a link. Use only reusable public URLs. Paused links are still part of the public JSON.

**After a sale or restock**, update counts in the editor and publish. There is no automatic inventory sync, reservation, shared cart, payment processing or gift card issuance in this site. Use the payment provider to enforce availability and handle fulfillment and gift card balances. Keep private keys, customer details and redeemable codes out of this public repository. Exact stock and hidden listings can be read from the underlying JSON. Hiding an item removes it from the storefront.

The initial catalog includes shop shirts, flash and art, Hustle Butter and gift cards. The demo uses its own sample prices, stock and checkout links. Production requires the studio’s approved details.

### Recovery for owners

History shows eligible studio edits among the last 30 updates to the content folder. Finish or discard your current draft before restoring. The editor checks each affected file. If any file differs, reload after the latest publish finishes and check newer updates first. For example, another artist’s schedule change also affects the roster, so restoring an older roster could erase that change. Edits to unrelated files stay in place.

Publishing a restore creates a new update. Uploaded photos and newly created portfolios stay on file even when removed from view. History excludes passwords, staff access and code changes. It relies on the site repository, so keep separate backups for disaster recovery.

## Release and testing

- Use a current Node.js release. From `worker/`, run `npm test`. Automated coverage includes owner-only publishing, stale edits, draft recovery and photo metadata. The suite uses mocked GitHub calls.
- For local development serve the root directory over localhost and open `/admin/`. Use `/admin/?as=gia` to check an artist view. Live accounts require the configured Worker.
- Before rollout, confirm the care guides, walk-in hours and starter merchandise. Compare newer staff edits to the content files before merging.
- Deploy the [updated admin Worker](worker/README.md) to the existing installation first. It must accept owner-only `POST /publish`, `GET /history` and `GET /history/:sha` requests and preserve existing sign-ins and artist routes. Publishing the static site alone cannot upgrade the Worker.
- Release the reviewed static pages and verify a real owner login, a small approved update, the resulting public pages and Jotform links.

### Analytics checks

The analytics loader runs only on the HTTPS production domains `iloveyou.tattoo` and `www.iloveyou.tattoo` after visitor opt-in. The editor, previews and local servers send no tag requests. The visitor can change their choice from the footer. Changing the measurement ID prompts again. If browser storage is unavailable the choice lasts for the current page. The analytics prompt only controls the site's Google tag. Booking embeds and external provider pages are separate.

If enabled, use a fresh browser profile and check refusal, acceptance, and withdrawal before relying on reports. Check requests and the intended Google property after opt-in. Tests simulate the tag and cannot confirm the shop's account setup.

### Visitor checks

- In **Homepage**, choose a landscape image from the shop, preview the draft at desktop and phone widths, then restore the team photo. A removed gallery photo falls back to the original cover. The shop story uses the first available gallery photo different from the cover.
- Search the team by name or style. Visit `/team/#zoie` and check her tattoo work and flash. Confirm Zoie appears once in Artists and that the Body piercing page has its own gallery. Older links to `/team/#body-piercing` and `/team/#zoie/piercing` open `/piercing/`. Open a photo and close it with Escape. At widths of 1,000 pixels and above, select a vertical tile by click or arrow key. Check the portrait chooser on a phone. Missing portraits show the shop logo in the tiles and an initial in the phone chooser. The original photos stay intact when repositioned.
- Choose a tattoo consult from an artist profile. The request page reminds the visitor which name to include. The form receives no automatic artist selection. Confirm that the piercing link opens the separate piercing form.
- Confirm that the walk-in hours, phone number and map destination match **Studio details** and **Shop hours**. Analytics and checkout behavior follow **Connections** and **Checkout options**.

## Content files

The site uses directory URLs such as `/team/` and `/about/`. Shared page code is in `js/`, with the editor in `admin/` and its sign-in service in `worker/`. The older files under `pages/` are legacy pages.

The roster is in `data/artists.json`. Shop details, hours, Jotform URLs, public social links and analytics settings are in `data/site.json`. Events, products and guides live in `data/events.json`, `data/store.json` and `data/aftercare.json`. A gallery in `data/galleries/` can contain path strings or objects with a `src` and metadata. The Worker appends uploads. The editor and site display these lists in reverse order, except the existing curated guest list. No filename counts need updating.

## Google reviews

The homepage slider reads **`data/reviews.json`**. Add approved quotes in **Reviews**. Past eight reviews the dots become a counter. The site hides the slider if the file contains no quotes.

```json
{
  "author": "Sarah M.",
  "rating": 5,
  "text": "Incredible experience…",
  "date": "2025-03-14",
  "avatar": "images/reviews/sarah.jpg",
  "photos": ["images/reviews/sarah-1.jpg"],
  "url": "https://…"
}
```

Only `author`, `rating` and `text` are required. If the file fails to load,
the cards hardcoded in `index.html` are used instead, so the section never
renders empty.

### Why it isn't wired straight to Google

Two hard limits, not implementation shortcuts:

1. **Google's Places API returns a maximum of 5 reviews.** There is no
   pagination - it has been an open feature request since 2015. There is no
   way to reach 68 through it.
2. **Reviewer-uploaded photos are not attached to reviews** in any Google API.
   Place photos come back as a separate, unattributed list; nothing links a
   photo to the review it was posted with.

Scraping the Maps page would get both, and is against Google's Terms of
Service - it would also break without warning whenever they change their
markup. Not worth building on.

### Getting the real 68 in

| Route | Reviews | Reviewer photos | Effort |
|---|---|---|---|
| **Business Profile API → export to JSON** | all 68 | no | approval takes 2-4 weeks; then a script |
| **Review widget** (Featurable, Trustindex, Elfsight…) | all | usually yes | ~an hour; third-party script + their branding on free tiers |
| **Paste them in by hand** | all 68 | yes, if you save the images | a couple of hours, once |
| **Places API** | 5 only | no | small, but doesn't meet the brief |

The Business Profile API route is the clean one: a script fetches your reviews
(50 per page, paginated), writes `data/reviews.json`, and you re-run it
occasionally. It needs Google's approval - a written and video application.

Whichever you pick, keep the "N reviews · Read them all on Google" link in the
footer of the slider: Google requires attribution when displaying their review
content.

## Staff access

The [Worker](worker/README.md) stores staff logins. Owners can manage accounts and site content. Artists can edit their profile and assigned galleries. After saving a new artist, use **Staff access** to assign the matching profile and galleries. The profile and gallery IDs may differ.

## Customizing Colors & Fonts

### The theme editor (easiest)

Open **http://localhost:8080/admin/theme.html** with the site running.

- Pick colors with a color wheel and fonts from a dropdown; the preview
  on the right updates live. Switch which page you're previewing, and
  toggle desktop/mobile width.
- **Load a preset** - Brown & Gold (current), Brown · Gold · Green,
  Forest Green, or Navy & Gold.
- **Save to this browser** stores your theme in `localStorage` so you can
  browse the real site and live with the change for a while.
  ⚠️ This only affects *your* browser - visitors still see the shipped colors.
- **Export CSS →** gives you the finished `:root { … }` block. Paste it over
  the existing one in `css/main.css` to make it live for everyone.
- **Revert changes** clears your local theme and returns to the stylesheet.

Use **Admin → Colours & fonts** to publish the theme settings for all visitors.

### Editing the CSS by hand

Every colour and font on the site resolves from the `:root` block at the top
of `css/main.css`. Nothing is hardcoded elsewhere, so changing a token here
updates the whole site.

```css
--font-display: 'Playfair Display', serif;  /* headings */
--font-body:    'DM Sans', sans-serif;      /* nav, buttons, body */
--font-accent:  'Crimson Text', serif;      /* artist bios, quotes */

--bg:       #1a1208   /* page background */
--bg3:      #2c1f0a   /* panels, gallery cells */
--accent:   #b8892a   /* primary (gold) */
--accent2:  #62b87a   /* secondary (green) */
--cream:    #f2e8d0   /* heading text */
```

Borders, hover washes and hero scrims are **derived** with `color-mix()`:

```css
--border: color-mix(in srgb, var(--accent) 20%, transparent);
```

So they follow `--accent` automatically - change the accent and the whole
site's rules and outlines move with it. Don't replace these with fixed
values or that link is lost.

`--gold`, `--gold-lt` and `--gold-dim` are kept as aliases of the `--accent*`
tokens so older pages keep working.
