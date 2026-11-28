# GOAT SURFERS

A fast, chaotic 3D endless-runner game built with React, Vite, Tailwind CSS, and Three.js.

## Features

- **3-Lane Endless Runner**: Swipe left/right to dodge, swipe up to jump, swipe down to slide, and double-tap to trigger your hover surfboard.
- **Original Cartoon Runners**: Play as **Bakra Bhai** (chaotic sandwich-stealing goat) and unlock original meme-inspired runners including **Leo "El Cabra"**, **Cris "SIUUU-perstar"** (shouts `"SUIII!"` on jumps), and **iShowZoom** (energetic barking reactions).
- **Power-Ups & Progression**: Collect coins & cash stacks, activate **Magnet**, **Shield**, **Turbo Boost**, and upgrade **Score Multiplier** in the Shop, plus Daily Rewards and Missions.
- **Built-in Web Audio + Voice**: Works 100% in the browser with synthesized SFX, music, and character voices—even as a static website with zero backend server required.

---

## How to Deploy on Render as a Static Site (Using Your Android Phone)

You do **not** need a computer or terminal commands. Follow these exact steps on your Android phone:

### Step 1: Extract the ZIP on Android
1. Download `goat-surfers.zip` to your Android phone.
2. Open your **Files** app (or ZArchiver), tap `goat-surfers.zip`, and choose **Extract**.
3. Open the extracted folder and confirm you see `package.json`, `vite.config.js`, `index.html`, `render.yaml`, and the `src` folder directly inside it.

### Step 2: Upload to GitHub from Your Phone
1. Open [github.com](https://github.com) in Chrome on your phone and sign in.
2. Tap **+** (top-right) -> **New repository**.
3. Name it `goat-surfers` (Public or Private) and tap **Create repository**.
4. On the new repository page, tap **uploading an existing file**.
5. Select **all files and folders inside the extracted `goat-surfers` folder** (make sure `package.json`, `package-lock.json`, `vite.config.js`, `index.html`, `render.yaml`, and `src/` are uploaded directly at the root of the repo, not nested inside another folder).
   > **Tip:** If your mobile browser won't let you select the `src` folder at once, install the free **GitHub** Android app or use Chrome's **"Desktop site"** toggle when uploading, or commit `package.json`, `package-lock.json`, `vite.config.js`, `index.html`, `render.yaml`, `README.md` first and then upload `src` files cleanly.
6. Tap **Commit changes**.

### Step 3: Deploy on Render as a Static Site
1. Open [dashboard.render.com](https://dashboard.render.com) in your phone browser and sign in with GitHub.
2. Tap **New +** -> **Static Site** (important: choose **Static Site**, NOT Web Service).
3. Connect your `goat-surfers` GitHub repository.
4. Confirm these exact settings (auto-detected if using `render.yaml`):
   - **Build Command**: `npm install && npm run build`
   - **Publish Directory**: `dist`
5. Under **Redirects/Rewrites** (optional if not using Blueprint):
   - Source: `/*`
   - Destination: `/index.html`
   - Action: **Rewrite**
6. Tap **Create Static Site**.

Render will run `npm install && npm run build`, generate the production `dist/` folder, and give you a live `https://....onrender.com` URL that works immediately on Android and desktop browsers with no Vite dev-server or host errors.

---

## Local Scripts (Optional)

```bash
npm install
npm run build     # Outputs static production bundle to ./dist
npm run preview   # Previews the built ./dist bundle locally
npm run dev       # Starts local dev server
```
