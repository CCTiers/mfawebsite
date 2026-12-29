# CCTiers – Allowed Mods

Public Allowed/Banned mod list with an admin dashboard. Static site (GitHub Pages),
Firebase Authentication + Cloud Firestore for data, Modrinth API for mod details.
No build step and no `npm install`.

## Project structure

    site/                  everything that gets published
      index.html
      css/styles.css
      assets/logo.svg
      js/config.js         <- YOUR FIREBASE CONFIG GOES HERE
      js/main.js           hash router
      js/public.js         public list, search, filters
      js/admin.js          sign-in and dashboard
      js/store.js          Firestore and Auth
      js/modrinth.js       Modrinth API
      js/ui.js             DOM helpers
    firestore.rules        security rules (paste into Firebase)
    firebase.json          only needed if you deploy rules with the Firebase CLI
    .github/workflows/     automatic deployment

## How it works

- Visitors read one document, `catalog/mods`, and get live updates.
- Admins are users whose UID exists as a document ID in the `admins` collection.
- The security rules enforce this. Hiding the dashboard is not the protection.
- Capacity is roughly 900 mods (Firestore's 1 MiB document limit).
- Each visit costs about 1 read, within the free plan's 50,000 reads per day.
  Each admin permission check also reads the `admins` document.

## 1. Set up Firebase (free Spark plan)

Console menu names change from time to time; look for the closest match.

1. Go to https://console.firebase.google.com and create a project.
2. **Authentication** → Get started → Sign-in method → enable **Email/Password**.
3. **Authentication** → Users → **Add user**. Use a strong, unique password.
   Copy the **User UID**.
4. **Firestore Database** → Create database → **Production mode**. Keep the
   default database ID. Pick a region near your players (it cannot be changed).
5. **Firestore** → Rules → replace everything with `firestore.rules` → **Publish**.
6. **Firestore** → Data → Start collection `admins` → Document ID = the UID from
   step 3 → add any field, for example `role` = `owner` → Save.
7. **Project settings** → General → Your apps → **Web** (`</>`) → register the app.
   Copy `apiKey`, `authDomain`, `projectId` and `appId` into `site/js/config.js`.
8. **Authentication** → Settings → Authorized domains → add `YOURNAME.github.io`.

To add another admin, repeat steps 3 and 6. To remove one, delete their
`admins` document.

## 2. Run it on your computer (optional)

Opening `index.html` directly does not work (browsers block modules on `file://`).

    cd site
    python3 -m http.server 8080

Then open http://localhost:8080 (`localhost` is authorized in Firebase by default).

## 3. Deploy to GitHub Pages

1. Create a repository on GitHub, for example `cctiers-mods`. On the free GitHub
   plan it must be public for Pages.
2. From this folder:

        git init
        git add .
        git commit -m "CCTiers allowed mods site"
        git branch -M main
        git remote add origin https://github.com/YOURNAME/cctiers-mods.git
        git push -u origin main

   Use git (or GitHub Desktop). Drag-and-drop upload in the browser can skip the
   hidden `.github` folder, and then nothing deploys.
3. Repository → **Settings → Pages → Source: GitHub Actions**.
4. **Actions** tab → "Deploy to GitHub Pages" → **Run workflow** (or push again).
5. Your site is at `https://YOURNAME.github.io/cctiers-mods/`.
   The dashboard is at `.../cctiers-mods/#/admin`.

All paths are relative and routing uses `#/`, so the repository name and custom
domains need no configuration.

## 4. Check it works

- Open `#/admin`, sign in, search "sodium", click **Add as allowed**.
- Open the public page in another tab. The mod appears without reloading.
- Switch it to Banned in the dashboard. The public tab updates.
- Test the rules: Firestore → Rules → **Rules Playground**. An unauthenticated
  write to `/catalog/mods` must be denied.

## Troubleshooting

| Problem | Fix |
|---|---|
| "Connect Firebase to finish setup" | `config.js` still contains `YOUR_` placeholders. |
| "The mod list could not be loaded" | Rules not published, database not created, or a blocker. |
| "This account is not an admin" | `admins` document ID must equal the UID exactly. |
| Workflow fails at configure-pages | Set Pages source to GitHub Actions (step 3.3). |

## Security notes

- The web config is public by design. Never add a service account key.
- Optional hardening: restrict the API key to your domains in Google Cloud Console,
  and consider Firebase App Check.

## Customising

- Notice about unlisted mods: `siteConfig` in `js/config.js`.
- Colours and fonts: the variables at the top of `css/styles.css`.
- Logo: replace `assets/logo.svg`.
