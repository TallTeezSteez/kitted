# Kitted desktop app

A small window around the live site (kitted-xi.vercel.app). It holds no app code, so every Kitted deploy shows up by itself; only change this folder to change the window or its updates.

- Try it: `npm install`, then `npm start` (updates only work in the installed app; in `npm start` the Settings page says so).
- Build the Windows installer yourself: `npm run dist` (writes `release/Kitted-Setup-<version>.exe`).
- Release a new version: Actions > Release > Run workflow (version blank = next number). It builds on GitHub's free machine and publishes `Kitted-Setup.exe`, its `.blockmap` and `latest.yml`. Permanent download link: https://github.com/TallTeezSteez/kitted/releases/latest/download/Kitted-Setup.exe
- Updates: the installed app reads this repo's Releases. By default it checks when it opens and every 7 days, downloads in the background, and installs the next time you close it. Settings → Desktop app has "Check for updates" and the "Update automatically" switch (saved on that PC only).
- First run: the installer isn't signed, so Windows shows "Windows protected your PC." Click **More info** → **Run anyway**. This only happens once; updates install by themselves after that.
