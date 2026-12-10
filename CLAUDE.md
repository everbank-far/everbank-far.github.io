# EverBank FAR · People Ops — web app

The tracker is being rebuilt as a hosted web app. Its earlier history and all business rules live in the Claude Design project ("People Ops Tracker Design", artifact 179fcf66-bebb-4013-9819-ca46324c7a5a, `project/CLAUDE.md`). Read that file before changing behaviour.

## Where things are
- **Site:** https://shift-checkin.github.io/ (GitHub Pages from `main`, root folder). Renamed from everbank-far on 10 Dec so the link and the GitHub pages carry no client name; GitHub does not redirect the old Pages link.
- **Repo:** shift-checkin/shift-checkin.github.io (GitHub organization `shift-checkin`, formerly `everbank-far`, owned by the smartworkdesk account; moved 8 Dec so the team's link carries no personal brand). It is public, so never commit people data, keys other than the publishable key, or snapshots.
- **Backend:** Supabase project `everbank-people-ops`, org "EverBank FAR" (free plan), region ap-south-1 (Mumbai).
  - URL: https://qsawzayfrbimcdmxfqnh.supabase.co
  - Publishable key: `sb_publishable_CCygZAVGepB4G0BFVP9sbg_d2AcfaDv`. This key is meant to be public.
  - RLS is on by default for new tables.
  - Never ask for, store or use the secret key or the DB password. Admin SQL is run in the Supabase SQL editor.
- **Sign-in (stage 2):** employee ID + code for everyone. The browser holds an anonymous Supabase session; `code_sign_in` binds it to the employee (`code_sessions`). Team codes are 4 digits, set on first sign-in; tracker users use their tracker PIN, which arrives only through the tracker's `sync_access` (otherwise `no_pin`). Tracker users without a synced PIN can sign in by e-mail (members table) as a fallback. The shared Submissions folder is the `drop_files` table (sql/002). The sign-in screen takes ID and code together; a first-time team member types the new code twice.
- **Mail (stage 3):** no laptop needed. `.github/workflows/mail-robot.yml` runs every 15 min: `robot/run.mjs` opens the site headless, signs in as the mail robot (emp 000000, role Robot, `robot_sign_in` with the `ROBOT_KEY` Actions secret) and the tracker's own `autoMailTick` queues mails in `drop_files` under `Outbox/Ready` and `Outbox/Remind`. In test mode the robot does nothing. The edge function `mail-feed` (edge/mail-feed.ts, Verify JWT off) serves them as RSS to a standard Power Automate flow, which sends from the People Ops mailboxes and opens each item's link to move it to `Outbox/Sent`; anything failing the safety check goes to `Outbox/Held`. Keys come from `admin_new_mail_keys()` (sql/003), shown once; the feed key lives only in the flow's URL, the robot key only in the Actions secret.

- **Look (8 Dec):** team check-in look B+ (navy sidebar, teal accent, charts on Today), built by `look_b.py` beside the build script into `Team Check-in Preview.dc.html`; the wrapper shows it when `window.__poLookB` (default on; `?look=a` on a device brings back the previous screen, stored in localStorage `swd-look`). Design canvas: Claude artifact "People Ops — enterprise look". The tracker still has the old look.

- **Door (10 Dec):** before sign-in a stranger sees only a plain "Access code" box: no client or firm name, tab title "Sign in", `noindex` meta and `robots.txt` (Disallow all). The code is never in the repo (only its SHA-256 with the prefix `everbank-door:` in web-boot.js as `DOOR`); a device that passes is remembered (localStorage `swd-door`). It hides the site from casual visitors; the real protection is still the employee sign-in. The robot skips it (robotSignIn).

## Plan (agreed 8 Dec 2026)
1. **Foundation.** Schema + RLS, sign-in, migrate the current EverBank-People-Ops-data.json. The tracker reads and writes Supabase. Run it side by side with the file version for a few days.
2. **Check-ins.** Analysts use the site; the OneDrive Submissions file route is retired.
3. **Mails.** Reports, reminders and the mail log on the new setup. The Power Automate flows (Outbox/Ready and Outbox/Remind) stay. The installed web app writes mail JSON to the OneDrive Outbox folder through the File System Access API; the permission persists for an installed https app. Then the file version is retired.

## Keep the owner's name off it
- The GitHub account was renamed from the owner's personal handle on 8 Dec, finally to **smartworkdesk** (his general brand for all sites he publishes: client tools, project portals, personal business). The owner does not want their name on the tool.
- Commit only as `Smart Work Desk <smartworkdesk@users.noreply.github.com>`.
- Never put the owner's name or email in code, commits or pages.
- The repo history was squashed on 8 Dec to remove the old author details.

## How the web version is built (stage 1, 8 Dec)
- The site is the Claude Design project served as-is:
  - `index.html` is the app wrapper.
  - `People Ops Tracker.dc.html` and `Team Check-in.dc.html` are the components.
  - `support.js` is the DC runtime; it loads React from unpkg.
- **`web-boot.js`** (hand-written, runs first):
  - Sign-in by e-mail link or code.
  - Checks the `members` table.
  - Loads people-data scripts from the `assets` table (`email-seed.js`, `tracker-data.js`, `production-data.js`; never in this repo).
  - Gives the tracker a fake "file handle" (`window.__poSupa.dataHandle`) whose `getFile`/`createWritable` read and save the gzip document in `app_state`, through the `save_state` RPC with a version check.
- **Tracker patches** are applied by a build script kept outside the repo, because it contains the strings it removes:
  - EMAIL_SEED becomes `emailSeed()`, which reads `window.__EMAIL_SEED`.
  - `bootAll` uses the database handle.
  - Auto sign-in by `members.emp_id`.
  - `checkBuild` is off.
  - A save conflict retries.
  - Sign-out also signs out of Supabase.
  - No personal names.
- **Test mode** (`assets` row `mode` ≠ `live`): directory pickers are disabled, so the web copy never touches the team's OneDrive folders while the file version is still the real one. A "test copy" badge shows.
- **Re-import:** the Director opens `#setup` to bring the latest file data in again. That screen takes the data `.json` plus the tracker `.html` bundle, and the people-data scripts are pulled from the bundle's manifest.
- **E-mail templates** can't be edited on the free plan without custom SMTP. The default sign-in mail is a link, and a code works too when the template carries one.
- **SQL** is in `sql/` (schema only, no people data). Members are inserted by hand in the SQL editor.
