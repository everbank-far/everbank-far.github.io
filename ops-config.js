/* Protiviti — EverBank FAR People Ops Tracker
   Tunable operating constants. Kept out of the app file on purpose: everything in
   here is a number or a label the pod may want to change without touching logic.  */
window.__OPS_CONFIG = {

  /* The alert queues. Configuration, not figures: the live list lives in the data
     file (Setup → Alert queues) and this is only what a brand-new file starts from.
     No roster, no attendance and no production numbers are held anywhere but the
     shared data file. */
  queues: [
    { k: "zelle", label: "ZELLE", start: "2026-04-01" },
    { k: "falcon", label: "FALCON", start: "2026-04-01" },
    { k: "ddp", label: "DDP", start: "2026-04-01" },
    { k: "app", label: "App Review", start: "2026-04-01" },
    { k: "plaid", label: "Plaid", start: "2026-04-01" },
    { k: "cheque", label: "Cheque Alerts", start: "2026-04-01" }
  ],

  /* EverBank's own US holidays. Reference only — they drive nothing, they are
     shown on the Holidays screen so the weekend cover pattern makes sense. */
  usHolidays: [
    { d: "2026-01-01", n: "New Year's Day" },
    { d: "2026-01-19", n: "Martin Luther King Jr. Day" },
    { d: "2026-02-16", n: "Presidents' Day" },
    { d: "2026-05-25", n: "Memorial Day" },
    { d: "2026-06-19", n: "Juneteenth" },
    { d: "2026-07-04", n: "Independence Day" },
    { d: "2026-09-07", n: "Labor Day" },
    { d: "2026-10-12", n: "Columbus Day" },
    { d: "2026-11-11", n: "Veterans Day" },
    { d: "2026-11-26", n: "Thanksgiving Day" },
    { d: "2026-12-25", n: "Christmas Day" }
  ],

  /* Other duties — non-queue work the seniors do. Assignment review and query
     resolution are logged as minutes; interviews are logged as a count and each
     one costs this many minutes. Counted towards utilisation, never towards pay.
     Both figures are only the starting point — the live ones are in the data
     file (Setup → Other duties), which is where the pod changes them. */
  interviewMins: 30,
  queryMaxMins: 30,
  assignMaxDay: 45,

  /* India standard working hours, and how a part day is paid. S1's ₹500 is
     four hours before 9:30 at ₹50 an hour plus ₹300 once — the same arithmetic
     pays an evening half of S3 and pays nothing for hours inside 9:30–6:30. */
  standardDay: { start: "09:30", end: "18:30", hourRate: 50, oneTime: 300 },

  /* How far a stamped login may sit from the start of the shift it was sent
     against before the tracker refuses to take it as read. Varun's 9:23 PM
     login against S2 on 7 Sep 2026 is what this is for: the time was recorded,
     the Pod Lead approved it, and nothing anywhere said it was impossible.
     Anything further out than this is held for the Project Director to accept
     or clear by hand, and cannot be approved by anybody else.
     Widen it if a shift genuinely starts late; 2 hours covers ordinary traffic,
     a handover running over and an early start. */
  loginWindowHours: 2,

  /* Extra shift — a full 8-hour shift worked on a day the person was NOT rostered.
     Logged in Shift Allowance as the code below; paid flat, not per hour. */
  extraShift: { code: "ES", rate: 1600, hours: 8, label: "Extra shift" },

  /* Where a login came from ────────────────────────────────────────────────
     Login slips never used to record anything about the network, so there is
     no history to look back on. From now on each login stamps the public IP
     address the machine went out on, and the tracker LEARNS the office from
     the team's own logins: an address several different people log in from,
     on several days, is the office. Anything else is flagged as unrecognised.

     Nothing here identifies a building. A person on the Protiviti VPN from
     home leaves the same public address as a person at their desk — that is
     what a VPN does. So this answers "not on a Protiviti network at all",
     never "not in the office".

     knownNetworks: fill in only if IT ever gives you the real egress ranges.
     Anything listed here is trusted immediately, without waiting to learn. */
  network: {
    lookupUrl: "https://api.ipify.org?format=json",
    minPeople: 2,          // distinct people before an address counts as shared
    minDays: 2,            // distinct days before an address counts as shared
    knownNetworks: []      // e.g. ["49.207.", "103.21."] — prefix match
  },

  /* Leakage / overtime watch. A person crossing any of these is flagged on Cost insights. */
  thresholds: {
    otAlertsMonth: 40,      // overtime alerts in a month before it reads as a pattern
    extraShiftsMonth: 2,    // extra shifts in a month before it reads as under-staffing
    nightShiftsMonth: 10,   // S4 nights in a month before rotation looks unfair
    lowUtil: 70,            // utilisation % below which paid allowance is poor value
    driftPct: 12,           // month-on-month overhead rise that deserves a look
    forecastWeights: [0.5, 0.3, 0.2]   // most recent completed month first
  },

  /* Marked, deliberately inert integration points. Each renders as a row on
     Cost insights → "Wired for later" and carries data-hook="<key>" in the DOM,
     so a later build can find its mount without a redesign. */
  hooks: [
    { key: "pdf-export", label: "Automatic PDF pack", note: "Month close as one PDF — payout sheet, production report, audit extract.", state: "Placeholder" },
    { key: "csv-sync", label: "CSV sync to Finance", note: "Drop a Finance-shaped CSV into the shared folder on every recorded payout window.", state: "Placeholder" },
    { key: "role-switch", label: "View as another role", note: "See the tracker exactly as a Pod Lead or Project Manager sees it, without signing out.", state: "Placeholder" },
    { key: "client-feed", label: "Client-facing volume feed", note: "A read-only weekly alert-volume file EverBank can pick up directly.", state: "Not scoped" }
  ]
};
