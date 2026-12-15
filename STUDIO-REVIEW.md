# I Love You Tattoo · Studio review

This review covers both pages of the shop notes. The counts describe the release files. Existing edits in Firebase take priority after setup. The public site stays on its current release until a separate launch.

| Owner request | Where to manage it | Current result and remaining work |
| --- | --- | --- |
| Review the website monthly | Overview → Monthly review | Import the recurring calendar reminder once. It runs on the first of the month. No automatic email was scheduled. |
| Guest photos open Instagram in a new tab | Guest artists | Linked photos open the artist profile. The 35 existing entries have no handles. Unlinked photos stay still. Supply the handles before launch. |
| Put the guest application above the photos | Connections → Forms | The current tattoo Jotform is in use as requested. Replace it when the dedicated guest form is available. |
| Add guest photos and information | Guest artists | Upload a photo and edit caption, profile link, visit dates and details. |
| Replace the old motto | Studio details | The home page reads “CRAFT + CARE” and “made for forever”. The crossed-out year is omitted from the motto. |
| Reorder Fresh Ink and link posts | Fresh Ink | Select each artist’s image and post URL and move them into the desired order. Defaults use team order and recent work. The final order and post URLs are still needed. There is no automatic feed. |
| Put tattoo consultation first | Home page and booking menu | Tattoo consultation precedes piercing. The wide cover and heart are present. |
| Keep new artists in the menu | The team | The directory and dropdown share all 10 profiles. Savannah and Ve still need portraits, bios, styles and work. |
| Fit Gia and Eathan’s long bios | Artists | Both have expandable bios. The first two paragraphs are visible before Full bio. |
| Show schedules and walk-in policy below style | Artist schedules | Editable for each artist. All 10 need their regular hours and walk-in policies confirmed. |
| Separate flash and current work | Photo galleries → artist | Both views exist. Mark available designs as flash before launch. No original pieces were labeled available without approval. |
| Give Zoie a separate piercing page | Body piercing | Zoie remains a tattoo artist. Her separate piercing page has 18 images. No extra Body Piercing tile is on Artists. |
| Restore shop photos, newest first | Photo galleries → The shop | 183 shop entries load in reverse upload order. Upload new work through Studio Manager. Compare the recovered collection with the owner’s originals for anything never committed. |
| Edit events and click covers to open albums | Events | Six older event records, no attached album photos. Add current dates and associate photos with each event. |
| Recommend and sell Hustle Butter | Aftercare and Store | Both appearances are present. Confirm the product price and checkout destination. |
| Three tattoo care guides and a separate piercing guide | Aftercare | Hustle Butter, Recovery Derm Shield, Tattoo Armour and Body piercing have editable guides. Have the studio approve each guide before release. |
| Sell shirts, flash, aftercare and gift cards | Store and Checkout options | Four starter listings. Supply prices, photos, variants, fulfillment details and approved payment links. Checkout stays simulated in staging. |
| Appointments and walk-in hours | Shop hours | The draft allows appointments outside posted hours. Confirm Tuesday–Saturday noon to 7 pm and appointment-only Sunday and Monday. |

## Before release

1. Use the [private storage preview](firebase/README.md#private-storage-preview-before-publication) or the hosted owner login to verify all 400 original files. Check a guest, a tattoo, a piercing, the cover and the last shop image. Keep unpublished client images private.
2. Publish a small approved edit through Studio Manager and verify the visitor page. Do not reseed an existing Firestore database.
3. Confirm that the shop owner can manage revenue and the designated developer sees totals only. Use a separate artist login to test grant and revoke. Check that a viewer sees no receipts or ticket controls.
4. Get approval for the remaining shop details, aftercare copy, payment destinations and event photos. Test customer forms and checkout before switching the public domain.
