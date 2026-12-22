# Daybook (the-everything-site)

A personal dashboard that runs entirely in the browser: no server, no build
step, plain HTML/CSS/JS. Everything you enter is saved as JSON files in a
private GitHub repo, so the same data is on every device.

| Section   | What it does                                                                                                                                                     |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Today     | One-screen overview: hydration glass, Discord donut, job-clock status, upcoming staff milestones                                                                 |
| Hydration | Log drinks, charts per day / week / month / year / all time, history                                                                                             |
| Discord   | Two pages behind one tab, switched with **Time \| Staff** at the top: Time (timer, manual entries, charts, history) and Staff (list, milestones, calendar image) |
| Job clock | Sensor-style Start / Lunch / Leave and away options, day and week timeline, charts, editable event list                                                          |
| Settings  | GitHub connection, theme, hydration goal and drinks, Discord categories, clock numbers                                                                           |

## Navigation

- The bottom bar (top bar on desktop) has three sections: **Hydration**,
  **Discord** and **Job clock**. Discord stays highlighted on both its Time and
  Staff pages. Settings is the sliders icon in the header.
- **Today** is the Daybook logo in the header (with a small dashboard icon).
  On phones there is also a round **Today button** floating above the bar at
  the right. It hides while you scroll down and comes back when you scroll up,
  and it is not shown on Today itself.

## Sections

### Today

- **Hydration**: the same glass as the Hydration tab, filled with today's
  drinks (stacked by drink colour) against the daily goal.
- **Discord**: donut of this month's time per category, with the month total.
- **Job clock**: an icon and label for the current status (working, lunch,
  not working, done, or any kind of time off), each with its own colour.
- **Upcoming milestones**: a timeline of the next 5 dates that have a
  staff milestone (today included). Dates today, in 2 days and in 7 days are
  highlighted as the reminder days. On wide screens the milestones card sits
  beside the other cards and both sides are the same height; on phones it sits
  underneath.
- The three cards are display only. Adding things is done on their own tabs.

### Hydration

- **Log a drink**: choose drink, amount (ml), date and time, or tap one of the
  quick-amount buttons (the amounts are set per drink in Settings).
- **Charts**: stacked bars per drink for Day, Week, Month, Year and All time,
  with previous/next navigation. In Day, Week and Month a bar shows the drinks
  in the order they were logged (water, tea, water is three pieces, not two);
  Year and All time group by drink, plus the glass view and a donut with the total litres in the middle.
- **Glass**: layers follow the order drinks were logged today (on the Hydration
  tab and on Today).
- **History**: every entry, newest first, with edit and delete.
- Daily goal and drinks (colour, name, one-tap amount) are in Settings.

### Discord time

- **Timer**: pick a category (and optionally a note), Start, Pause/Resume,
  Stop & save, or Discard. The running timer is kept in this browser's local
  storage, so closing the tab does not lose it; it is device-local until you
  stop it, then the finished session is saved to GitHub.
- **Add a session you forgot**: category, date, start, end (tick "next day"
  if it passes midnight) and a note.
- **Timeline**: Day and Week views show when each session happened, one row
  per day on a 24-hour bar coloured by category, with previous/next
  navigation. Sessions that cross midnight are split between the days and the
  running timer is drawn live.
- **Charts**: donut per category plus stacked bars for Day, Week, Month,
  Year and All time. Donuts are drawn without lines between slices
  and do not depend on the background colour.
- **History**: all sessions with edit and delete.

### Job clock

The clock works like the card sensor at work. A day is a **list of events**
(Start, Lunch, Leave and the time-off kinds) and every event is the state you
are in from that moment until the next event.

- **Buttons follow your state.** Start (shown as "Back to work" later in the
  day), Lunch and Leave are enabled only when they make sense: Start when you
  are not working, on lunch or away; Lunch and Leave while working. There is no
  "lunch end" button: pressing Start on lunch ends it.
- **Start +5 / Leave −5.** The first Start of the day records now **+5 min**
  and Leave records now **−5 min** (both configurable in Settings). A Start
  after lunch or after time off is exact, so it never gets the +5.
- **Lunch is at least 30 minutes**: pressing Start earlier than that records
  lunch start + 30 min.
- **Away options**: the same six as the terminal at work, in the same order
  (keys 4-9): Business trip (Služební cesta), Private (Soukromě), Training
  (Školení), Doctor (K lékaři), Vacation (Dovolená) and Sick day (Nemoc), each
  with its own Font Awesome icon and colour. Tapping one sets that state
  straight away, from any state. **Time off keeps going** over midnight and
  weekends until you press Start (back to work) or Leave. Work and lunch do
  not carry into the next day. Older entries are converted on load: Driving
  became Business trip; Family care, Parental leave and Bereavement became
  Private.
- **How days are counted.** Worked time is Start to Lunch/Leave/away, added up.
  Everything except Work and Lunch is **capped at the daily target (8 h) per
  day**, like the sensor. A trip pressed at 10:00 after working since 08:05
  counts until the day reaches 8 hours (16:05), stops there, and starts again
  the next weekday at the "Time off starts at" time (Settings, default 08:00)
  for another full day, over and over until you press Start or Leave. Part-day
  time off, such as a doctor visit between two Starts, counts the time you were
  away, up to what is left of the target, and lowers that day's target. Today
  it only counts up to the current time. Saturdays and Sundays count like any other day, so a
  trip that is still running shows 8 hours on each. Time off carried in from the day before is not counted on a day
  you work, because pressing Start means you were back. Days with no events and
  no running time off are ignored. A past day where work was started but never
  ended counts nothing until you add the Leave (marked "no Leave recorded").
- **Live total**: worked time is calculated with the end shift applied, and the
  line under the buttons and the charts update while you are working.
- **Timeline (Day / Week)**: each day is a 24-hour bar coloured by what you
  were doing (work, lunch, each kind of time off), with the week or day total.
- **Charts (Month / Year / All time)**: the sums. Month colours hours grey, the
  shortfall to the daily target red and the overtime green; Year and All time
  show the grey hours plus each kind of time off in its own colour (the legend
  lists only the kinds that appear).
- **Add time off by hand**: for days you were not at the sensor. Whole days are
  stored as a time-off event at 00:00 of the first day and a Leave at 23:59 of
  the last day. With "hours off" the target of each weekday is lowered by that
  many hours instead (shown as "hours only" in the list).
- **Events list (bottom of the page)**: every event of the shown day or week
  (use ‹ › in its header, or in the timeline card, to go back to earlier weeks) in
  time order, with the time and kind editable, **×** to delete (tap twice) and an
  **Add event** form for forgotten taps. "Undo last" removes today's latest
  event.

### Staff (the second page of the Discord tab)

- **List** with Current / Former / All filters, search, edit and delete. A
  person has a name, a join date, an optional leave date and optional Discord
  username, Reddit username and Discord user ID (search matches all of them;
  the ID is 15-22 digits and is not shown in the list).
- **Import**: one person per line as
  `name, joined, left, discord, reddit, discord id`. Everything after the join
  date is optional (leave a column empty to skip it). Dates can be
  `2025-03-14` or `14.03.2025`.
- **Milestones**: at 6 months, then every year on the join date (a date that
  does not exist that month is moved to the month end). They stop after the
  leave date. They are labelled "6 Month milestone" and "Annual milestone".
- **Upcoming milestones image**: shows a calendar of upcoming milestones for
  a chosen period and can be downloaded as a PNG to send to team leads.

### Settings

- **GitHub sync**: personal access token, "Save & connect", "Reload from
  GitHub", "Disconnect", and a button to copy data saved on this device into the
  repo. The token is stored only in this browser.
- **Appearance**: Dark, Light or Match device.
- **Hydration**: daily goal and drinks (colour, name, one-tap amount; drag to
  reorder). A drink that already has entries cannot be deleted, only renamed
  or recoloured.
- **Discord categories**: add, rename, recolour, reorder. A category with logged
  time cannot be deleted; use **Merge A into B** under the list, which moves all
  its sessions to B and removes A. (The built-in set for a brand new site is
  Applications, Activity and LOA, Reports, Staff support, Miscellaneous.)
- **Job clock**: start shift (minutes), end shift (minutes, negative goes back
  in time) and the daily target in hours.

## Downloads

Chart and calendar images use the share sheet on touch devices (phones and
tablets), where you can save to Photos or send straight to an app, and are
downloaded as a normal file on desktop.

## Data files

All data lives in the private data repo (`the-everything-site_data`), one file
per section. The file names and repo are set in `REPO_CONFIG` at the top of
`js/github.js`.

| File                  | Contents                                                                                                                                                                                                                                                                                                                                                       |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `data.json`           | Discord time: `{ categories: [{key, label, color}], sessions: [{id, category, startDate, endDate, minutes, note?}] }`                                                                                                                                                                                                                                          |
| `hydration-data.json` | `{ categories, entries: [{id, category, date, amount}], settings: { goal, amounts } }`                                                                                                                                                                                                                                                                         |
| `clock-data.json`     | `{ settings: { startShift, endShift, dayTarget, awayStart }, days: { "YYYY-MM-DD": { ev: [{ t: "HH:MM", k }], off?: { type, min } } } }`. `k` is `w` (start / back to work), `l` (lunch), `e` (leave) or a time-off type (`trip`, `private`, `training`, `doctor`, `vacation`, `sick`). Older files with `s`/`ls`/`le`/`e` stamps are converted automatically. |
| `staff-data.json`     | `{ staff: [{ id, name, joined, left?, discord?, reddit?, discordId? }] }` with ISO dates                                                                                                                                                                                                                                                                       |

The files are created automatically the first time something is saved.
`staff-data.json` can be read by other tools (for example a report
generator) for names and join/leave dates.

## How saving works

- Changes are queued per file and written as commits through the GitHub
  Contents API, batched so quick edits become one commit.
- If two devices save at nearly the same time, the app re-fetches the latest
  file, re-applies your change and retries. The one edge case: deleting an
  entry on one device at the very moment another device saves can bring the
  deleted entry back; delete it again.
- With no token connected, the same files are kept in this browser's local
  storage, and can be copied into the repo from Settings once connected.
- The header shows the sync status, with a Retry button if a save failed.

## Setup

### 1. Private data repo

Create a **private** repo, e.g. `the-everything-site_data`. It can be empty.

### 2. Access token

GitHub → Settings → Developer settings → Personal access tokens →
Fine-grained tokens → Generate new token.

- Repository access: **Only select repositories** → the private data repo
  (not the app repo).
- Permissions → Repository permissions → **Contents: Read and write**.

The token is kept in your browser's local storage. Anyone with access to your
browser could use it on that one repo, so keep the data repo private and
scope the token to it only.

### 3. Public app repo and Pages

Create a **public** repo, e.g. `the-everything-site`, and push this folder to
it. The code contains nothing personal. Then Settings → Pages, source
`main`. The included workflow (`.github/workflows/pages.yml`) publishes `main`
at the site root and, if it exists, the `dev` branch at `/dev/`.

### 4. Connect

Open the site, go to Settings, paste the token and press **Save & connect**.
If your repo, branch or file names differ, edit `REPO_CONFIG` in
`js/github.js` first. On each new device, enter the token once.

### 5. iPhone

Open the Pages URL in Safari, Share → **Add to Home Screen**. `manifest.json`
sets the name, icon and start URL (change `/the-everything-site/` in it if
your repo is named differently).

## Project layout

- `index.html`: all views (Today, Hydration, Discord, Job clock, Staff, Settings)
- `style.css`: the whole design
- `js/github.js`: GitHub store, queue and local fallback, `REPO_CONFIG`
- `js/data.js`: defaults and data helpers
- `js/app.js`: navigation, Today view, status icons, live refresh
- `js/chart.js`: stacked-bar and donut charts and PNG export
- `js/hydration.js`, `js/work.js`, `js/clock.js`, `js/staff.js`: the sections
- `js/timer.js`: the running Discord timer
- `js/settings.js`: settings page
- `js/util.js`: small helpers
- `hydration-tracker.html`, `time-tracker.html`: old links that redirect into the app

## Notes

- **Cache busting**: scripts and the stylesheet are loaded with `?v=N`
  (currently `v=55`). After changing a file, raise the number in
  `index.html` so phones do not use an old copy.
- **Fonts**: Outfit (headings, logo, big numbers), Inter (body text) and
  Roboto Mono (labels and numbers), loaded from Google Fonts in `index.html`.
- **Nav icons**: the Hydration (droplet), Discord (logo) and Job clock (suitcase) tabs use Font Awesome Free icons
  (inline in `index.html`, licence comment kept). The three nav icons use the
  Discord brand colours: blurple `#5865F2` (Discord), green `#57F287`
  (Hydration), red `#ED4245` (Job clock); see `#nav` rules in `style.css`.
- **Icons**: the Today and Job clock status icons are Font Awesome Free
  (CC BY 4.0 for icons); keep the licence comment above `HUB_ICONS` in
  `js/app.js`.

## Timeline bars

Each day is drawn as one bar: the coloured pieces are hard-edged gradient
layers on a single element (`tlBar()` in `js/util.js`), so neighbouring pieces
meet exactly with no hairline gaps and the bar scales with its container at any
zoom. The 6/12/18 h marks are small notches on top, not lines through the
colour. A piece nobody has ended yet (work, or a lunch you have not ended)
stops at the current time, grows every minute and has a pulsing marker at its
end. Used by both the Job clock and the Discord timeline.

## Colours and bar labels (Job clock)

- **Work is grey** everywhere (timeline, charts), matching the month graph.
  Red and green are reserved: in the timeline, work beyond what the day needs
  (target less time off) turns **green**, and a finished day that fell short
  gets the missing time added after its last piece in **red**; the month graph
  uses exactly the same two colours (`--pos` / `--neg`). The chart has no
  "Target" line any more, so it cannot collide with the totals above the bars. No other category is red or green (Lunch orange,
  Sick yellow, Business trip cyan, Doctor light blue, Training dark blue,
  Vacation purple, Private pink). Palette checked with CIEDE2000 for both
  themes.
- **Totals above the bars**: every bar of the Job clock chart (month, year, all
  time) has the day's whole total (time worked plus time off, e.g. 2 h of work then a business trip = 8:00; a vacation day = 8:00) printed above it, turned upright when the
  bars are narrow. Any chart can do this by giving its config a
  `barLabel(d, shown)` function (see `clockChartCfg`).

## Charts (all three sections)

- The three pages work the same way: a **Day | Week timeline** card on top
  (24 hour bars, one row per day) and a **Month | Year | All time** chart below
  it. The chart no longer has Day and Week.
- **Hydration timeline**: one thin block per drink at the time it was logged,
  coloured by drink; hover or tap a block for the drink and amount.
- **Every bar has its own label** on the x axis (all days in Month, all months
  in Year and All time, month names only). The text shrinks to fit and turns
  upright if there are very many bars.
- **Totals above every bar**: Job clock = hours:minutes (worked plus time off),
  Discord = hours:minutes, Hydration = litres (e.g. `1.55L`). Set with
  `barLabel` in each chart config.
- There are no goal / target lines on the charts any more (they collided with
  the totals). "Goal reached" is still shown in the Hydration stats.
- **All time** is always Jan to Dec, like the Year view: every entry is added up
  by calendar month and the year is ignored (so July holds every July). The
  stats above it still cover all your data. Done in `chartDraw()` in
  `js/chart.js`, so it applies to all three pages.
