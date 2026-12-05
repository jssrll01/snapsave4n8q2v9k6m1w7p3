SnapCloud - camera that saves straight to your own Google Drive
================================================================
RUN LOCALLY
  cd snapcloud
  python3 -m http.server 8080
  Open http://localhost:8080 (camera and Google sign-in need HTTPS or localhost).

GOOGLE SETUP (one time, the in-app wizard walks you through it)
  1. Create a Google Cloud project and enable the Google Drive API.
  2. OAuth consent screen: External, add your own email under Test users.
  3. Create an OAuth Client ID (Web application) and paste it into SnapCloud.
  4. Add your site origin under Authorized JavaScript origins,
     e.g. http://localhost:8080 for testing.

FREE HOSTING (HTTPS)
  GitHub Pages: push this folder to a repo, Settings > Pages > deploy from main.
    Origin to authorize: https://YOURNAME.github.io (no path, no trailing slash).
  Netlify Drop: drag the snapcloud folder onto app.netlify.com/drop.
    Origin to authorize: the https://....netlify.app address it gives you.
  Then add that origin to the OAuth Client's Authorized JavaScript origins.

PRIVACY
  Photos never touch localStorage, sessionStorage, IndexedDB or the Cache API.
  They live in memory only until uploaded to YOUR Drive folder, then are released.
  Only settings (Client ID, folder ID, UI preferences) are stored on the device.
  Scope used: drive.file (SnapCloud can only see files and folders it created).
