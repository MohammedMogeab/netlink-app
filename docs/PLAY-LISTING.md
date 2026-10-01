# Google Play — every field, ready to paste

**Last updated 1 October 2026**

Keep this open next to Play Console. Each section matches a screen in the console,
in the order Play walks you through them. Where a field has a character limit, the
text here is already inside it.

Anything marked **DECIDE** needs a human answer — it is a business or legal choice,
not something that can be derived from the code.

---

## 1. Store listing → Main store listing

Play Console → Grow → Store presence → Main store listing.

Set **Arabic (ar)** as the default language and add **English (en-US)** as a
translation. Most of the audience reads Arabic first.

### App name (max 30 characters)

| Language | Text | Length |
|---|---|---|
| ar | `نت لينك — إنترنت في كل مكان` | 27 |
| en-US | `NetLink — Wi-Fi Anywhere` | 24 |

### Short description (max 80 characters)

| Language | Text | Length |
|---|---|---|
| ar | `كود واحد يشتغل في كل نقاط نت لينك. اشترِ باقتك وتصفح من أي مكان.` | 63 |
| en-US | `One code that works at every NetLink hotspot. Buy a package, connect anywhere.` | 78 |

### Full description (max 4000 characters)

**Arabic:**

```
نت لينك يربط نقاط الواي فاي المستقلة في اليمن بشبكة واحدة.

كود واحد فقط
تشتري باقتك مرة واحدة وتستخدم نفس الكود في أي نقطة مشتركة في الشبكة. لا حاجة
لكلمة مرور، ولا لكود جديد في كل محل.

الرصيد لا يضيع
صلاحية الباقة تبدأ من أول مرة تتصل فيها، وليس من لحظة الشراء. إذا اشتريت اليوم
واستخدمت بعد أسبوع، لم تخسر يوماً واحداً.

الترقية تحافظ على رصيدك
عند شراء باقة جديدة ينتقل رصيدك المتبقي إلى الكود الجديد تلقائياً.

تابع استهلاكك
اعرف كم تبقى لك من البيانات ومتى تنتهي الباقة، في أي وقت.

يعمل بالعربية
التطبيق مصمم بالعربية أولاً، بواجهة تدعم الكتابة من اليمين إلى اليسار بالكامل.

ملاحظة: نت لينك يوفر الوصول إلى الإنترنت عبر نقاط الواي فاي المشتركة في الشبكة.
يلزم وجود نقطة قريبة للاتصال.
```

**English:**

```
NetLink joins independent Wi-Fi hotspots across Yemen into a single network.

ONE CODE, EVERYWHERE
Buy a package once and use the same code at any participating hotspot. No
password to remember, and no new code at every shop.

YOUR CREDIT DOESN'T EXPIRE UNUSED
A package starts counting from the first time you connect, not from the moment
you pay. Buy today, use it next week, lose nothing.

TOPPING UP KEEPS WHAT'S LEFT
When you buy a new package, any remaining balance carries over to your new code
automatically.

TRACK WHAT YOU'VE USED
See how much data you have left and when your package ends, at any time.

BUILT IN ARABIC
Arabic first, with full right-to-left support throughout.

Note: NetLink provides internet access through participating Wi-Fi hotspots. You
need to be near a participating location to connect.
```

### Graphics — you have to supply these

I cannot generate images. Required before you can publish:

| Asset | Spec | Notes |
|---|---|---|
| App icon | 512×512 PNG, 32-bit, no transparency | `assets/icon.png` exists — check it's 512 and opaque |
| Feature graphic | 1024×500 PNG/JPG, no transparency | Required. No text near the edges — it gets cropped |
| Phone screenshots | 2–8, min 320px, max 3840px, 16:9 or 9:16 | **At least 2, or you cannot submit** |
| 7-inch tablet | optional | Skip |
| 10-inch tablet | optional | Skip |

For screenshots: run the app against the mock server, capture Home, Buy a package,
My code, and Usage. Arabic locale — that is what the audience will see.

---

## 2. Store settings

| Field | Value |
|---|---|
| App category | Tools |
| Tags | Choose up to 5. Suggested: Internet, Utilities |
| Store listing contact — email | **DECIDE** — a public address. `devops@sstd.cc` is an internal one; consider `support@netlinks.dev` |
| Store listing contact — phone | Optional, leave blank |
| Store listing contact — website | **DECIDE** — needs a real page. `https://netlinks.dev` if it serves something |
| External marketing | Leave on |

> The support email is shown publicly on your store page and will receive mail
> from strangers. Don't use a personal address.

---

## 3. App content — the declarations

Play Console → Policy → App content. Each one is a separate wizard.

### 3.1 Privacy policy

**Requires a publicly reachable URL** — not a PDF, not a Google Doc with
restricted access. Play's reviewer must be able to open it logged out.

Draft text is in [`PRIVACY-POLICY.md`](./PRIVACY-POLICY.md). Host it at
`https://netlinks.dev/privacy` and paste that URL.

> **DECIDE / legal:** I wrote the draft from what the code actually does. It is
> accurate as a description of the app, but it has not been reviewed by a lawyer
> and makes no claim to satisfy any particular jurisdiction's requirements.

### 3.2 App access

**This one will block you.** Play asks whether any part of the app is restricted
behind a login. For NetLink the answer is yes — almost everything is.

You must then give the reviewer working credentials. The app authenticates by
**phone + OTP**, and a reviewer in another country cannot receive that SMS.

You need one of these on the backend before you can answer this screen honestly:

- a demo phone number whose OTP is a fixed, known value, or
- a demo account that skips OTP entirely

Then fill in:

| Field | Value |
|---|---|
| Instructions | `Enter the phone number below, tap Continue, then enter the code below when prompted for the SMS verification code.` |
| Username | the demo phone number |
| Password | the fixed OTP |

Without this, review fails and the reason given is usually vague.

### 3.3 Ads

**Does this app contain ads?** → **No**.

Verified: no ad SDK in `package.json`, nothing in the source.

### 3.4 Content rating

Fill in the IARC questionnaire. Answers for this app:

| Question | Answer |
|---|---|
| Category | Utility, Productivity, Communication or Other |
| Violence | No |
| Sexuality | No |
| Language | No |
| Controlled substances | No |
| Gambling (simulated or real) | No |
| User-generated content / sharing | No |
| Users can interact or exchange content | No |
| Shares user location with other users | No |
| Allows purchase of digital goods | **See §3.7 — answer this consistently with the billing question** |
| Miscellaneous — does it collect personal info | Yes |

Expected result: rated for everyone (PEGI 3 / ESRB Everyone / equivalent).

### 3.5 Target audience and content

| Field | Value |
|---|---|
| Target age groups | **18 and over only** |
| Appeals to children | No |
| Store presence for families | Not applicable |

> Choose 18+ deliberately. Including any under-18 bracket pulls the app into
> Families policy — stricter data rules, a second content review, and an ads
> regime you don't need. The app takes payments; 18+ is also the honest answer.

### 3.6 News app

**Is this a news app?** → **No**.

### 3.7 Financial features

NetLink takes payments and holds a balance, so this wizard applies.

| Question | Answer |
|---|---|
| Does your app provide financial features? | **DECIDE — see below** |
| Lending | No |
| Banking | No |
| Crypto | No |
| Insurance | No |
| Investments | No |

**DECIDE:** The wallet and top-up flow may qualify as "financial features" under
Play's definition even though NetLink is not a financial institution. Check what
is actually live at launch — `GET /meta/config` currently returns `walletTopUp:
false`, so if you ship with that flag off, the answer is simpler. If the wallet is
off at launch, declare **No** and revisit when you turn it on.

**Separately, and more important — Play Billing.** Play requires its own billing
system for digital goods consumed inside the app. Internet access delivered over a
physical hotspot is a real-world service, which is the category Play exempts
(alongside things like utility bills and transport). That is the basis on which
NetLink should be able to use its own payment rails.

This is a judgement about how Google will read your product, not a settled fact. If
a reviewer disagrees the app gets rejected, and the appeal is easier if your store
listing is explicit that the purchase buys access at physical locations. The full
description above is worded with that in mind.

### 3.8 Data safety

The long one. Answers below are derived from the source, not guessed.

**Overview questions**

| Question | Answer | Why |
|---|---|---|
| Does your app collect or share any of the required user data types? | **Yes** | |
| Is all of the user data collected by your app encrypted in transit? | **Yes** | HTTPS only — `src/shared/api/config.ts` |
| Do you provide a way for users to request that their data is deleted? | **DECIDE** — see the gap note below | |

**Data types — collected**

| Type | Collected | Shared | Required? | Purpose |
|---|---|---|---|---|
| Personal info → Name | Yes | No | Required | Account management |
| Personal info → Email address | Yes | No | Optional | Account management |
| Personal info → Phone number | Yes | No | Required | Account management |
| Personal info → User IDs | Yes | No | Required | Account management |
| Financial info → Purchase history | Yes | No | Required | App functionality |
| App activity → Other actions | Yes | No | Required | App functionality — session and usage records |
| Device or other IDs → Device or other IDs | Yes | No | Required | App functionality — identifies a device in "My Devices" so a session can be signed out |

For every row above, the processing answer is **"Data is collected and sent off
the device"**, not "processed ephemerally" — it is stored on the server.

**Data types — NOT collected.** Answer No to all of these:

Location (approximate and precise) · Photos and videos · Audio files · Music ·
Voice or sound recordings · Files and documents · Calendar · **Contacts** ·
Health and fitness · Messages · Web browsing history · Search history ·
Installed apps · Crash logs · Diagnostics · Product interaction analytics ·
Advertising ID · Race and ethnicity · Political or religious beliefs ·
Sexual orientation · Payment info (card or bank numbers)

Notes on three of those that look wrong but aren't:

- **Contacts — No.** `expo-contacts` is not a dependency. The supplier contacts
  screen is a stub (`SupplierContactsScreen.tsx:49`). *If you ship the contacts
  import, this answer changes to Yes* — the contract hashes numbers
  (`phoneHashes`, `contract.ts:664`), but hashed data sent to a server is still
  collection as Play defines it.
- **Location — No.** `expo-location` is not a dependency, and the Android manifest
  requests no location permission.
- **Payment info — No.** The app records that an order was paid; it never handles
  card or bank numbers itself.

> **Gap:** Play requires an in-app or web route for users to request account and
> data deletion, and it checks. The `/me` endpoints — including account deletion —
> do not exist on the backend yet. Until one does, your honest answer to the
> deletion question is No, which is permitted but shows on your store page. Adding
> a deletion request form on the website is the cheapest way to answer Yes.

### 3.9 Government apps

**Is your app a government app?** → **No**.

### 3.10 Health apps

Not applicable — skip if offered.

---

## 4. Known blockers

In the order they will stop you:

1. **No demo login for the reviewer** (§3.2). Backend work. Blocks review.
2. **No screenshots or feature graphic** (§1). Blocks submission entirely.
3. **No hosted privacy policy URL** (§3.1). Blocks submission.
4. **No data deletion route** (§3.8). Doesn't block, but answers No publicly.
5. **12 testers for 14 continuous days** before you may apply for production —
   the calendar gate, and the longest one. Start it the day the first build is up.

Items 2 and 3 you can clear today. Item 1 needs the backend. Item 5 only starts
counting once a closed test is live, so get a build into the internal track early
even if the app isn't finished.

---

## 5. Inconsistency worth fixing

`app.json` declares `NSContactsUsageDescription` and
`NSLocationWhenInUseUsageDescription` for features that don't exist — neither
library is installed. These are iOS-only strings so they don't affect Play, but
Apple asks why a permission is declared and unused. Remove them until the features
ship.
