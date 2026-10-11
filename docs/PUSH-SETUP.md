# Turning on push notifications

What you have to do, in order. Everything in the code is built — this is the
accounts and keys part, which only you can do.

Read it once before starting. Step 3 produces a file you must not commit.

---

## What you are setting up, in one picture

```
NetLink server                Expo                   Google (Firebase)        Phone
  notification.push    →   push service   →   FCM   →   Android handset
  every minute             exp.host               your project
```

Three things in that chain, and you only configure two of them:

| | Who runs it | What you do |
|---|---|---|
| The job | You, on your server | Nothing. It is built and scheduled |
| Expo push service | Expo | Nothing. No account needed to send |
| Firebase Cloud Messaging | Google | **This guide** |

Expo relays to Firebase. That is why the server never holds a Firebase key:
it would otherwise sit on the same machine as every RADIUS secret in the
country.

---

## Before you start

| | |
|---|---|
| A Google account | The one that owns the Play Console listing, ideally |
| An Expo account | Free. You already have one if you have built the app |
| `eas-cli` | `npm install -g eas-cli`, then `eas login` |
| About 30 minutes | Most of it waiting for Firebase to create the project |

---

## Step 1 — Create the Firebase project

1. Go to **https://console.firebase.google.com**
2. **Add project**
3. Name it **NetLink**. Google will suggest a project id like `netlink-4f2a1`
   — write it down, you will not need it often but you will need it.
4. **Google Analytics: turn it OFF.** You do not need it, it adds a data
   processing agreement you would have to declare in your privacy policy, and
   you can add it later if you ever want it.
5. **Create project**, and wait.

---

## Step 2 — Add the Android app to it

1. On the project overview, click the **Android** icon.
2. **Android package name** — this has to match the app EXACTLY or nothing
   will ever arrive. It is in `app.json`:

   ```
   expo.android.package
   ```

   Copy it from there. Do not type it from memory.

3. App nickname: **NetLink** (only you see this).
4. **Debug signing certificate SHA-1**: leave it empty. It is for Google
   Sign-In, which this app does not use.
5. **Register app**.

---

## Step 3 — Download `google-services.json`

Firebase offers the file on the next screen. Download it.

**Where it goes:** the root of the app repository, next to `app.json`.

**Do not commit it.** It is not a password — it identifies your project, and
Google ships it inside every Android app — but committing it makes rotating
anything harder later and puts your project id in a public repository.

Add it to `.gitignore` if it is not already there:

```
google-services.json
```

Nothing to edit in `app.json`. `app.config.js` finds it: it uses
`GOOGLE_SERVICES_JSON` if that points at a file, otherwise
`./google-services.json` if it exists, otherwise it leaves the field off and
says so. That last case is what lets CI generate the native project without
holding a Firebase key.

**Then add it as a repository secret**, or every release ships with no push
at all.

This repository does **not** build with EAS — `.github/workflows/release.yml`
runs `expo prebuild` and then Gradle, on a GitHub runner. So the file has to
reach that runner the way the keystore does:

```bash
base64 -w0 google-services.json
```

On Windows, in PowerShell:

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("google-services.json"))
```

Copy the output into **Settings → Secrets and variables → Actions → New
repository secret**, named exactly:

```
GOOGLE_SERVICES_JSON_BASE64
```

The release workflow decodes it before prebuild, and **refuses to build
without it** — beside the keystore check, before twenty minutes of Gradle. It
also checks that the package name inside the decoded file matches
`expo.android.package`, because a half-pasted secret decodes to *something*
and the next sign of trouble would be `MismatchSenderId` on a real handset.

---

## Step 4 — Give Expo permission to send through Firebase

This is the step people miss, and the symptom is that everything looks
configured and nothing ever arrives.

Expo needs a credential to talk to FCM on your behalf.

1. In the Firebase console: **gear icon → Project settings → Service accounts**
2. **Generate new private key** → **Generate key**
3. A `.json` file downloads. **This one IS a secret.** It can send
   notifications to every user of your app.
4. Upload it to Expo:

   ```bash
   cd D:\workspace\NetLink
   eas credentials
   ```

   Then choose: **Android** → **production** → **Google Service Account** →
   **Manage your Google Service Account Key for Push Notifications (FCM V1)**
   → **Set up a Google Service Account Key** → point it at the file you just
   downloaded.

5. **Delete the downloaded file from your computer afterwards.** Expo has it
   now. A service-account key in your Downloads folder is a key in your
   Downloads folder.

---

## Step 5 — Put the EAS project id in `app.json`

The app asks Expo for a push token and has to say which project it is. Without
this, push works in Expo Go and silently does nothing in a real build — which
is the worst place for a difference.

```bash
eas init
```

That writes `expo.extra.eas.projectId` into `app.json`. Check it is there:

```json
"extra": {
  "eas": { "projectId": "........-....-....-....-............" },
  "apiBaseUrl": "..."
}
```

The app reads exactly this. `src/shared/push/push.ts` logs a warning and
returns no token when it is missing, rather than crashing — so a build without
it is a build where push quietly does not exist.

---

## Step 6 — Build and install a real APK

Push does not work in Expo Go, and it does not work in a simulator. The code
checks for a simulator and returns no token, so you will not waste time
wondering.

The build is the **Release** workflow in the Actions tab — `eas build` is not
used here. Run it manually with "Upload the AAB to Google Play" **off**, and
take the APK from the run's artifacts.

Steps 3, 4 and 5 all have to be done first. The workflow will stop and tell
you if step 3 was missed; it cannot see steps 4 and 5, and those two fail
silently on the handset instead.

Install it on a real phone and sign in.

---

## Step 7 — Prove it works, end to end

**7a. Does the phone have a token?**

Sign in on the device. Then on the server:

```sql
SELECT d.name, d.platform, left(d.push_token, 30) AS token, d.last_active_at
FROM devices d
JOIN users u ON u.id = d.user_id
WHERE u.phone_e164 = '+967XXXXXXXXX';
```

You want a token starting `ExponentPushToken[`. If it is NULL:

- the customer denied the permission prompt, or
- `projectId` is missing from `app.json`, or
- it is a simulator

**7b. Send one by hand, before trusting the job.**

```bash
curl -X POST https://exp.host/--/api/v2/push/send \
  -H "Content-Type: application/json" \
  -d '{
    "to": "ExponentPushToken[PASTE_THE_REAL_ONE]",
    "title": "NetLink",
    "body": "Testing push"
  }'
```

The phone should buzz within a few seconds, with the app closed.

If it does not, the answer is in the response. The common ones:

| What it says | What it means |
|---|---|
| `DeviceNotRegistered` | The token is dead. Reinstall and sign in again |
| `MismatchSenderId` | **Step 4 was not done, or the wrong Firebase project** |
| `InvalidCredentials` | The service account key is wrong or was revoked |

`MismatchSenderId` is the one you will hit if anything went wrong above.

**7c. Now let the system do it.**

Make a card run low, or wait for one to near expiry. Within about a minute:

```sql
SELECT type, title_en, pushed_at, push_failed_reason
FROM notifications
ORDER BY created_at DESC LIMIT 5;
```

`pushed_at` filled and `push_failed_reason` empty means the service accepted
it.

---

## What "accepted" does and does not mean

A push that is accepted is **queued, not delivered** — the same caveat the SMS
gateway carries, for a similar reason. Expo queues it, Firebase queues it, and
the handset receives it when it next has a network. In this market that can be
a long time.

So push is always an addition to the bell, never a replacement. The row in
`notifications` is the record; the banner is a tap on the shoulder that may or
may not land. Nothing in the product should ever depend on a push having
arrived.

---

## Optional: lock down who can send

By default, anyone holding one of your push tokens can send to that device.
Tokens are not secret in any meaningful way — they sit in your database and on
the phone.

To require a credential on every send:

1. **https://expo.dev** → your account → **Access tokens** → create one
2. Put it in `deploy/secrets/production.yaml` as `expo_access_token`
3. Add it to the environment file in `deploy/ansible/app.yml`:

   ```
   EXPO_ACCESS_TOKEN={{ expo_access_token }}
   ```

The jobs process reads it and sends it; with it unset, sending still works.
Worth doing once you are live. Not worth blocking launch on.

---

## Costs

Nothing, at your scale.

- Firebase Cloud Messaging: free, no quota that applies here
- Expo push service: free

---

## What is NOT set up by this

**iOS.** It needs an Apple Developer account at $99/year and a different
credential (APNs). The code is platform-agnostic — Expo handles the
difference — so when you have the account it is one `eas credentials` run and
nothing in the app or server changes.

**Which language a push is written in.** The server currently sends Arabic,
because it is the default and nothing stores which language each phone is set
to. The bell shows the right language the moment the app is opened. Fixing it
properly means recording the device's language when it registers; it is noted
in `internal/jobs/checks.go` where the guess is made.

**Marketing pushes.** There is no producer for `promo` notifications at all,
and the preference for them already exists and defaults to off.
