# BonLuxe (بون لوكس): online store for Morocco (bonluxe.store)

Live at **https://bonluxe.store** · admin at https://bonluxe.store/admin/

A fast, mobile-first general store (electronics, fashion, beauty, home) for Moroccan customers:

- **Arabic (right to left), French and English**, with the URLs `/ar/`, `/fr/` and `/en/`. Visitors land in their browser's language, and the store remembers the one they pick.
- **Prices in Moroccan dirhams**: "199 DH" in French, "MAD 199" in English and "199 درهم" in Arabic.
- **Prices in the visitor's currency**: visitors abroad see prices in their own currency, chosen from their country (euro across the eurozone, dollar, pound, Canadian dollar, Swiss franc, dirham of the UAE, riyals of Saudi Arabia and Qatar, Kuwaiti dinar; dollar elsewhere). They can change it from the footer. Cart and checkout show the dirham amount the courier collects, and orders, emails and the admin stay in dirhams. Rates come from open.er-api.com, refreshed every 12 hours (`src/currency.js`). Turn it off in the admin under Réglages → Devise.
- **Cash on delivery only.** Visitors order straight from the product page (full name, city, address, phone) or through the cart for several products; checkout asks for the same four fields. There's no online payment and no customer account.
- **Free delivery everywhere**: delivery is included in the product prices, so the price shown is what the customer pays the courier.
- **Search engines (SEO)**, built to keep working whatever products the admin adds or removes: keyword titles and descriptions generated for every page (home, shop, categories, products, articles), a store text with the cities served and an FAQ on the home page, structured data for Google (online store, site search box, breadcrumbs, product offers with free shipping and 7-day returns, FAQ, articles), canonical and hreflang links on `bonluxe.store`, and a sitemap at `/sitemap.xml` with every current product (with photo), category and article. A deleted product's address redirects to its category, a renamed one to its new address, and a hidden one to its category until it comes back. Paste the Google Search Console code in the admin under Réglages → Google.
- **Blog** at `/blog`, written in the admin (Blog section) with the same editor as descriptions: title, short summary used by Google, cover photo and text in each language. Five starter articles (cash on delivery, free delivery by city, gift ideas, buying tips, trends) come with migration 0007. Each article ends with the shop's current categories and newest products.
- **Domain**: `SITE_URL` in `wrangler.jsonc` is the public address; `www.bonluxe.store` and the workers.dev address redirect to it.
- **Catalogue**: categories, search, product photos (swipeable on mobile), options (colours shown as swatches, sizes or any other choice, each value can add or take off a price; the customer's choice shows in the order and emails), sale prices, stock with "only 3 left", and featured products. Product descriptions are written in a Word-like editor in the admin: headings, bold/italic/underline, colours, lists, alignment, links, and photos, animated GIFs, videos and YouTube/Vimeo links placed anywhere in the text, each resizable (25–100%) and alignable. The HTML is cleaned against an allowlist on save and on display (`src/rich.js`), so pasted content can't run scripts.
- **Quantity offers** ("2 for 340 DH, 3 for 480 DH"), set per product in the admin: the product page shows them as cards to pick from (1 piece at the normal price, then each offer with the old price struck through and a red "save 60 DH" badge, one can be marked "most popular 🔥"). The server prices the offer, colour and size price changes are added per piece, and the order, admin and emails name the offer. Stored with the options, so no migration.
- **Admin at `/admin/`** (in French): orders with status (new → confirmed → shipped → delivered / cancelled / returned), a one-tap WhatsApp confirmation message in the customer's language, call buttons, internal notes, CSV export for delivery companies, products, categories, photo upload and settings.
- **Design**: a "prestige" look built around the feather-B logo: porcelain whites, white marble surfaces (promo band, story, footer band), metallic gold accents, Cinzel capitals for headlines and Montserrat for text, a centred logo with the menu on its own line on desktop, arch-shaped category photos, white product cards with a gold hover frame and square tracked-capital buttons, a full-screen photo slideshow, category tiles, story and banner sections, product galleries with thumbnails, quick add to cart, a sticky "order now" bar and a bottom tab bar on phones, a free-delivery progress bar in the cart, and subtle scroll animations (turned off for visitors who ask their device for less motion). Typefaces: Cinzel and Montserrat for French and English, Amiri and IBM Plex Sans Arabic for Arabic. Colours are set as tokens at the top of `public/assets/style.css` and in the "BonLuxe look" and "BonLuxe Prestige look" sections at its end; the palette is listed in `brand/README.txt`.
- **Photos** from Unsplash, free for commercial use (see `CREDITS.md`, and the `/fr/credits` page).
- Built for search engines: pages are rendered on the server, with hreflang links between languages, product structured data (`Product` with the `MAD` price), a sitemap and robots.txt.

It runs on **Cloudflare Workers** with a **D1** database (orders, products) and **R2** storage (photos). The free plan is enough to start. It's plain JavaScript with no framework and no build step.

## Run it on your computer

```bash
npm install
cp .dev.vars.example .dev.vars        # sets the local admin password to "change-me"
npm run db:migrate:local              # creates the tables
npm run db:seed:local                 # optional: 11 sample products in 4 categories, with photos
npm run dev                           # http://localhost:8787
```

The admin is at http://localhost:8787/admin/.

To start over with a clean local database and the sample products, run `npm run db:reset:local`. This deletes every local order and product.

## Put it online (first time, free plan)

Everything below fits in Cloudflare's free plan: Workers (100,000 requests a day), D1 and static files. You don't need a domain to start. The store goes live at `https://bonluxe.<your-subdomain>.workers.dev`.

```bash
npx wrangler login                     # opens the browser: click Allow
npx wrangler d1 create bonluxe       # copy the database_id it prints over the zeros in wrangler.jsonc
npm run db:migrate                     # creates the tables online
npm run db:seed                        # optional: the sample products
npm run deploy                         # prints your workers.dev address
npx wrangler secret put ADMIN_PASSWORD # choose a long password for /admin/
```

In the admin, go to **Réglages** and set the store name, your WhatsApp number, the shipping prices and the announcement bar.

**Photo uploads:** in the product form, pick photos from your phone, tablet or computer, take one with the camera, or drag them in. Each photo is shrunk in the browser (longest side 1600 px) and stored in D1, so no extra service or payment card is needed; D1's free 5 GB holds thousands of photos. If you turn on R2 later (see the comment in `wrangler.jsonc`), new uploads go there instead and the old ones keep working.

**Domain:** bonluxe.store (registered at Namecheap, nameservers pointed to Cloudflare) is set in `wrangler.jsonc` (`routes` and `SITE_URL`). `www.bonluxe.store` and the workers.dev address redirect to it.

**Automatic deploys:** the Worker is connected to this GitHub repository (Cloudflare dashboard → Workers & Pages → bonluxe → Settings → Builds), so every push to `main` deploys by itself, no computer needed. The deploy command applies new database migrations first: `npx wrangler d1 migrations apply bonluxe --remote && npx wrangler deploy`. Build logs are under the Worker's Deployments tab.

When you change the database later, add a new file to `migrations/` (for example `0003_….sql`) and run `npm run db:migrate`.

### Order emails (free, optional)

The store sends emails through [Brevo](https://www.brevo.com), whose free plan allows 300 emails a day. When an order comes in, the customer gets a confirmation in their language, if they entered an email at checkout. You get a new-order alert. Customers also get an email when you mark their order confirmed, shipped, delivered or cancelled.

1. Create a free Brevo account. Under **Senders, domains & dedicated IPs**, add the address you'll send from (a Gmail address works) and click the verification link.
2. Under **SMTP & API → API keys**, create a key, then run `npx wrangler secret put BREVO_API_KEY` and paste the key when asked.
3. In the admin, go to **Réglages → E-mails automatiques**. Enter the sender address and the address that should receive the alerts, then click **Envoyer un test**.

Once bonluxe.store is bought, verify the domain in Brevo and send from an address like `commandes@bonluxe.store`. That lands in inboxes more reliably than a Gmail sender.

### AI product descriptions (optional)

In a product's form, **✨ Write the description with AI** (in the Description card) sends the first four product photos, the product name and your notes to Claude (`claude-opus-5-5`). Claude writes a selling description in Arabic (Moroccan Darija or standard Arabic), French and English, places some of the photos between the sections, and can suggest the product names. The text goes into the editors so you can check it before saving. It only uses facts from your notes and the photos, and never writes prices.

1. Create an API key at [platform.claude.com](https://platform.claude.com) (Settings → API keys). Usage is billed per request, a few cents per description.
2. In the Cloudflare dashboard, open **Workers & Pages → bonluxe → Settings → Variables and Secrets**, click **Add**, choose type **Secret**, name it `ANTHROPIC_API_KEY` and paste the key. Or run `npx wrangler secret put ANTHROPIC_API_KEY`.

### Security against bots and attacks

Built in: security headers and a strict Content-Security-Policy on every page, signed admin sessions (HttpOnly, Secure, SameSite=Strict), admin writes accepted only as same-origin JSON, a login limit (5 tries per 15 minutes, 20 a day), order limits (3 per phone and 6 per visitor an hour, 15 a day), a hidden honeypot field in order forms, uploaded files checked by their content, and description HTML cleaned against an allowlist. Scanner probes (`/wp-admin`, `/.env`, `.php`, …) get a 404 before any database work, known hacking tools (sqlmap, Nikto, Nuclei, WPScan…) a 403, and API writes without a browser user agent are refused.

**Cloudflare Turnstile (recommended, free):** an invisible check that a person, not a bot, is ordering or signing in to the admin. In the Cloudflare dashboard open **Turnstile → Add widget**, add `bonluxe.store`, keep the **Managed** mode. Paste the **Site key** in **Admin → Réglages → Bot protection**, and add the **Secret key** as a secret named `TURNSTILE_SECRET` (Workers & Pages → bonluxe → Settings → Variables and Secrets, type Secret). It switches on when both are set. Its script loads only when someone starts filling in an order form.

### Google AdSense on the blog (optional)

Paste your Publisher ID (`pub-…`) in **Réglages → Google AdSense**. Every page then carries the `google-adsense-account` tag that AdSense checks when you apply, `/ads.txt` is served automatically, and the privacy policy mentions the ads. Ads show **only on blog pages**: the AdSense script is added after the article has loaded and the reader scrolls (or after 4 seconds), so it never slows the first view, and shop, product, landing and order pages never load it. Ads are non-personalised unless the visitor accepted advertising cookies.

### Optional: get notified of each new order

Set `ORDER_WEBHOOK` (`npx wrangler secret put ORDER_WEBHOOK`) to a URL that accepts a JSON POST, such as a Make/Zapier webhook or a Slack incoming webhook. Each order sends `{ text, number, total, city }`.

## Privacy policy and terms of sale

`/privacy` and `/terms` (in AR/FR/EN) are written for a Moroccan cash-on-delivery store: law 09-08 on personal data (CNDP) and law 31-08 on consumer protection (7-day withdrawal, delivery, refused parcels). They are drafts. Fill in **Settings → Informations légales** (company name, ICE, RC, address, CNDP number), then have the texts checked by an accountant or lawyer. A "draft" notice shows on the pages until the name, ICE and address are filled in.

Instagram, Facebook and TikTok links go in **Settings → Réseaux sociaux**, as a full link or just the handle.

## Facebook and TikTok pixels

Paste the pixel IDs in **Settings → Pixels publicitaires** (just the ID, not the code). Nothing loads until an ID is set. Visitors then see a cookie banner, and the pixels load only after they accept (law 09-08); a "Cookies" link in the footer lets them change their mind. The privacy policy mentions the pixels automatically.

Events sent, with amounts in MAD: PageView, ViewContent (product page), AddToCart, InitiateCheckout (checkout page), and Purchase on Meta / PlaceAnOrder on TikTok (order confirmation, once per order, with the order number as event ID so a server-side Conversions API can be added later without double counting).

## How orders work

1. The cart lives in the visitor's browser. Prices, stock and shipping are always worked out again by the server (`/api/quote`), so a changed price in the browser has no effect.
2. Placing an order checks the stock and decrements it in one transaction. If two people buy the last item at the same moment, only one order goes through. The other customer sees their cart updated.
3. The customer gets an order number and a confirmation page. You see the order in the admin as **Nouvelle**. Tap **Confirmer sur WhatsApp** or **Appeler**, then mark it **Confirmée**, **Expédiée** and **Livrée**.
4. Marking an order **Annulée** or **Retournée** puts its items back in stock.
5. Protections: Moroccan phone numbers only (06, 07 and 05, in any common format), at most 5 orders per phone number per hour, and a hidden field that catches spam bots.

## Security

- **Two-step verification (recommended):** Réglages → *Vérification en deux étapes*. Scan the QR code with Google Authenticator, Microsoft Authenticator or Authy and confirm with a code; every sign-in then needs the password **and** the app's 6-digit code (TOTP, RFC 6238, one step of clock drift allowed, a code works only once, wrong codes count towards the lockout). Switching it on or off signs other devices out. Lost the phone? Set a new `ADMIN_PASSWORD` secret in Cloudflare: two-step verification stops and that password opens the admin. The QR code is drawn by `public/admin/qrcode.js` (qrcode-generator 1.4.4 by Kazuhiko Arase, MIT licence).
- **HTTPS only:** plain `http://` requests get a permanent redirect to `https://`, and HSTS (2 years, `includeSubDomains; preload`) tells browsers never to use HTTP for the store.
- **Admin login:** signed, HttpOnly, SameSite=Strict session cookie (7 days). After 5 wrong passwords in 15 minutes, or 20 in a day, that visitor is locked out. Changing `ADMIN_PASSWORD` logs out every device. The admin warns you if the password is shorter than 12 characters.
- **Change the admin password from the admin:** Réglages → *Mot de passe admin* (current password, then the new one twice, at least 10 characters). Only a salted PBKDF2 hash is stored (table `admin_auth`, migration 0009); wrong current passwords count towards the sign-in lockout, and every other device is signed out. **Forgot it?** Set a new `ADMIN_PASSWORD` secret in Cloudflare (Workers → bonluxe → Settings → Variables and Secrets): the password chosen in the admin then stops counting and the new secret works.
- **Fake orders:** at most 3 orders per phone number per hour, and 6 per visitor per hour (15 a day), plus a hidden field that catches bots. Visitors are counted by a salted hash of their IP, never the IP itself.
- **Cross-site requests:** every write must come from the store's own pages (Origin check), and admin writes must be JSON.
- **Uploads:** only real JPEG, PNG, WebP, GIF and AVIF files are accepted (the first bytes are checked, not just the name).
- **Headers:** a strict Content-Security-Policy (no inline scripts), HSTS, no framing, nosniff, and a locked-down Permissions-Policy.
- **Database:** every query uses bound parameters. All shop text is escaped before it reaches a page.

## Files

| Path | What it is |
| --- | --- |
| `src/worker.js` | Routing, storefront pages, order API, photos, sitemap |
| `src/render.js` | HTML of the storefront pages |
| `src/i18n.js` | All storefront text in Arabic, French and English |
| `src/admin.js` | Admin API (login, orders, products, categories, settings, uploads) |
| `src/lib.js` | Phone numbers, prices, shipping, cart pricing |
| `public/assets/` | `style.css`, `store.js` (cart and checkout), sample images |
| `public/admin/` | The admin app |
| `migrations/` | Database schema |
| `seed/sample.sql` | Sample products |
| `test/` | `npm test` |

**Logo:** the BonLuxe logo files are transparent PNGs in `brand/png/` (gold, black and white). The site uses the gold version: side by side in the header, stacked with PRESTIGE & BEAUTY in the footer (`public/assets/brand/`), with the feather B for the browser tab and phone icons. `brandLogo()` in `src/render.js` picks which file is shown.

To change the colours, edit `--ink` (black) and `--accent` (sale red) at the top of `public/assets/style.css`. To change storefront wording, edit `src/i18n.js`.
