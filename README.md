# I Love You Tattoo - Local Development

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

## Studio editing

Use the gear at the foot of the site to open **Admin**. In the local preview, saves download JSON and uploads are disabled. With the live service, **Save changes** commits edited data to the configured publishing branch. Photo uploads commit as soon as they finish. Use only photos and text approved for public display. Removing a photo from the page leaves the underlying file in Git.

| Task | Where to go |
| --- | --- |
| Add an artist | In **Artists**, enter the name and a unique lowercase slug like `alex-smith`. Save to create an empty gallery. The menu, team and booking page share this list. Keep slugs stable for links and staff accounts. |
| Set Fresh Ink order | Reorder **Artists**. Each artist with current work gets one tile showing the first current photo. Upload the latest piece or move it to the front. An optional Instagram post URL overrides the artist profile link. There is no automatic Instagram import. |
| Set hours | In **Opening hours**, choose walk-in hours, by appointment or closed for each day. In **Artists**, fill in individual schedules and walk-in policies. Blank profile fields are hidden. |
| Add flash and portraits | In **Photos**, select an artist and choose the upload destination. Use **Hold for portrait selection** for a headshot, then choose **Profile portrait** on the image and save. **Off portfolio** only affects display. The file remains public. |
| Update the shop wall | In **Photos**, select **The shop**. New uploads lead the grid. Reorder with the arrows or by dragging. All entries are accessible in batches of 30. |
| Add guests | In **Photos**, choose **Guest artists**. Add the photo, name, Instagram handle and visit details. Pictures without a handle have no link. **Details** holds the Jotform URL. The current studio appointment form is temporary. The email link accepts guest inquiries. |
| Manage events | In **Events**, add the name, dates, location and participating artists. Repeat the date for a one-day event. Save, then use **Photos → Events** and choose the event before uploading. The first assigned photo opens the album. Past dates move to the archive using Maryville time. |
| Manage the store | Add the item, price and hosted checkout URL in **Store**. A blank URL gives visitors an email inquiry link. Save, then assign images in **Photos → Store**. The first assigned photo appears. The checkout provider handles payments, fulfillment settings and gift card issuance. |
| Review aftercare | Use **Aftercare** to review the three tattoo guides and the piercing guide with the team. The fourth guide is on **Piercing**. Keep each step on a separate line. |
| Schedule a review | In **Details**, download the monthly calendar file and import it once. It repeats on the first of each month starting next month. |

## Release and testing

- Run `cd worker` and `npm test` with a current Node.js release. The suite includes a simulated GitHub upload, roster checks and gallery order tests.
- Use the local preview above and open `/admin/` for the owner view or `/admin/?as=gia` for an artist preview. Visit `/team/#zoie/piercing` and `/piercing/#aftercare` to check the two piercing entry points.
- Before rollout, confirm the aftercare text and walk-in hours, review the example shop listings and check for newer staff edits to the JSON files.
- Deploy the updated [admin Worker](worker/README.md) against the existing configuration before releasing the static pages. The Worker handles UTF-8 correctly and saves upload destinations with the image. Existing clients may omit the destination. Merging the static files alone does not deploy the Worker.
- After release, check a staff sign-in, an approved upload, the public gallery and the Jotform embeds. The guest form and product URLs can be updated later from Admin.

## Content files

The site uses directory URLs such as `/team/` and `/about/`. Shared page code is in `js/`, with the editor in `admin/` and its sign-in service in `worker/`. The older files under `pages/` are legacy pages.

The roster is in `data/artists.json`. Shop details, hours and the guest form are in `data/site.json`. Events, products and guides live in `data/events.json`, `data/store.json` and `data/aftercare.json`. A gallery in `data/galleries/` can contain path strings or objects with a `src` and metadata. The Worker appends uploads. The editor and site display these lists in reverse order, except the existing curated guest list. No filename counts need updating.

## Google reviews

The homepage slider reads **`data/reviews.json`**. Add entries there and they
cycle automatically - no markup to touch. Past 8 reviews the dots are replaced
by an `n / 68` counter.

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

The [Worker](worker/README.md) stores staff logins. Owners can manage accounts and site content. Artists can edit their profile and assigned galleries. After saving a new artist, use **Logins** to assign the matching profile and galleries. The profile and gallery IDs may differ.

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
