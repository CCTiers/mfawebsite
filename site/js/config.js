// ─────────────────────────────────────────────────────────────
// PUT YOUR FIREBASE WEB CONFIG HERE.
// Firebase console → Project settings → Your apps → Web app → Config.
// These values identify your project and are safe to publish.
// Access is protected by firestore.rules, not by hiding them.
// NEVER paste a service account key (private_key) into this project.
// ─────────────────────────────────────────────────────────────
export const firebaseConfig = {
  apiKey: 'YOUR_API_KEY',
  authDomain: 'YOUR_PROJECT_ID.firebaseapp.com',
  projectId: 'YOUR_PROJECT_ID',
  appId: 'YOUR_APP_ID',
};

export const siteConfig = {
  // Shown under the search bar. Edit to match your testing rules.
  unlistedNotice: "A mod that isn't listed here hasn't been reviewed. Ask CCTiers staff before using it in a test.",
};

export const FIREBASE_SDK = 'https://www.gstatic.com/firebasejs/13.5.1';
