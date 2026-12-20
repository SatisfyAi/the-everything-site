// ===================== Data shapes and defaults =====================
//
// Three JSON files live in the private data repo (names set in js/github.js):
//
//   data.json            Discord time (unchanged format)
//     { categories: [{ key, label, color }],
//       sessions:   [{ id, category, startDate, endDate, minutes, note? }] }
//
//   hydration-data.json  Hydration (unchanged, plus a "settings" block)
//     { categories: [{ key, label, color }],
//       entries:    [{ id, category, date, amount }],
//       settings:   { goal, amounts: { <categoryKey>: ml } } }
//
//   clock-data.json      Job clock
//     { settings: { startShift, endShift, dayTarget, awayStart },
//       days:     { "YYYY-MM-DD": { ev: [{ t: "HH:MM", k }], off?: { type, min } } } }
//     k is the kind of event: w = start / back to work, l = lunch, e = leave,
//     or a time-off type (trip, private, training, doctor, vacation,
//     sick). The state set by an event lasts until
//     the next event (time off carries over midnight and weekends; work and
//     lunch do not). `off` (hours only) is a partial-day adjustment.
//     Older files with s / ls / le / e stamps are converted on load.

const DEFAULT_WORK_CATEGORIES = [
	{ key: 'Applications', label: 'Applications', color: '#ff5e8a' },
	{ key: 'Activity', label: 'Activity and LOA', color: '#f0c808' },
	{ key: 'Reporting', label: 'Reports', color: '#3b82f6' },
	{ key: 'Staff', label: 'Staff support', color: '#ff9f1c' },
	{ key: 'Misc', label: 'Miscellaneous', color: '#9aa0a6' },
];

const DEFAULT_DRINKS = [
	{ key: 'Water', label: 'Water', color: '#4fc3f7' },
	{ key: 'Milk', label: 'Milk', color: '#e0e0e0' },
	{ key: 'Tea', label: 'Tea', color: '#81c784' },
	{ key: 'Juice', label: 'Juice', color: '#ffb74d' },
	{ key: 'Soda', label: 'Soda', color: '#ba68c8' },
	{ key: 'Coffee', label: 'Coffee', color: '#6f4e37' },
];

// Amount logged by one tap on a drink (editable in Settings).
const DEFAULT_TAP = {
	Water: 250,
	Tea: 200,
	Juice: 200,
	Milk: 200,
	Coffee: 150,
	Soda: 330,
};
const DEFAULT_TAP_FALLBACK = 250;
const HYDRATION_PRESETS = [200, 400, 500, 1000, 1500, 2000];

const DEFAULT_CLOCK_SETTINGS = {
	startShift: 5,
	endShift: -5,
	dayTarget: 480,
	awayStart: '08:00',
};

const EMPTY_FILE = {
	work: () => ({ categories: clone(DEFAULT_WORK_CATEGORIES), sessions: [] }),
	hydration: () => ({
		categories: clone(DEFAULT_DRINKS),
		entries: [],
		settings: { goal: 2000, amounts: clone(DEFAULT_TAP) },
	}),
	clock: () => ({ settings: clone(DEFAULT_CLOCK_SETTINGS), days: {} }),
	staff: () => ({ staff: [] }),
};

// Which list inside each file holds the records.
const ITEMS_KEY = { work: 'sessions', hydration: 'entries', staff: 'staff' };

// Fills in anything missing (new file, older file format) without touching
// what is there. Mutates and returns `data`.
function normalizeFile(name, data) {
	const d = data && typeof data === 'object' ? data : {};
	if (name === 'work') {
		if (!Array.isArray(d.categories) || !d.categories.length)
			d.categories = clone(DEFAULT_WORK_CATEGORIES);
		if (!Array.isArray(d.sessions)) d.sessions = [];
	} else if (name === 'hydration') {
		if (!Array.isArray(d.categories) || !d.categories.length)
			d.categories = clone(DEFAULT_DRINKS);
		if (!Array.isArray(d.entries)) d.entries = [];
		if (!d.settings || typeof d.settings !== 'object') d.settings = {};
		if (!(Number(d.settings.goal) > 0)) d.settings.goal = 2000;
		if (!d.settings.amounts || typeof d.settings.amounts !== 'object')
			d.settings.amounts = clone(DEFAULT_TAP);
	} else if (name === 'staff') {
		if (!Array.isArray(d.staff)) d.staff = [];
	} else if (name === 'clock') {
		if (!d.settings || typeof d.settings !== 'object') d.settings = {};
		['startShift', 'endShift', 'dayTarget'].forEach((k) => {
			if (typeof d.settings[k] !== 'number' || isNaN(d.settings[k]))
				d.settings[k] = DEFAULT_CLOCK_SETTINGS[k];
		});
		if (!/^\d{1,2}:\d{2}$/.test(String(d.settings.awayStart)))
			d.settings.awayStart = DEFAULT_CLOCK_SETTINGS.awayStart;
		if (!d.days || typeof d.days !== 'object' || Array.isArray(d.days))
			d.days = {};
		migrateClock(d);
	}
	return d;
}

// Short, stable-ish unique key for a new category, derived from its label.
function categoryKeyFromLabel(label, existingKeys) {
	const base =
		label
			.trim()
			.replace(/[^a-zA-Z0-9]+/g, '')
			.slice(0, 16) || 'Category';
	let key = base;
	let i = 2;
	while (existingKeys.includes(key)) {
		key = base + i;
		i++;
	}
	return key;
}

// Older job-clock files stored four stamps per day (s, ls, le, e) and whole-day
// time off as days[date].off = { type }. Both become events. Runs on every load
// and does nothing once a file is converted.
// Time-off types that no longer exist, and what they became (the terminal at work
// has Business trip, Private, Training, Doctor, Vacation and Sick only).
const CLK_RENAMED = {
	holiday: 'vacation',
	driving: 'trip',
	care: 'private',
	parental: 'private',
	bereavement: 'private',
};

function migrateClock(d) {
	const LEGACY = ['s', 'ls', 'le', 'e'];
	const keys = Object.keys(d.days).sort();
	const fullOff = []; // [date, type]
	keys.forEach((k) => {
		const day = d.days[k];
		if (!day || typeof day !== 'object') {
			delete d.days[k];
			return;
		}
		if (day.off) {
			if (day.off.type === 'holiday') day.off.type = 'vacation';
			if (CLK_RENAMED[day.off.type]) day.off.type = CLK_RENAMED[day.off.type];
			if (!(Number(day.off.min) > 0)) {
				fullOff.push([k, day.off.type]);
				delete day.off;
			}
		}
		if (Array.isArray(day.ev))
			day.ev.forEach((e) => {
				if (e && CLK_RENAMED[e.k]) e.k = CLK_RENAMED[e.k];
			});
		if (LEGACY.some((f) => day[f])) {
			const ev = Array.isArray(day.ev) ? day.ev : [];
			if (day.s) ev.push({ t: day.s, k: 'w' });
			if (day.ls) ev.push({ t: day.ls, k: 'l' });
			if (day.le) ev.push({ t: day.le, k: 'w' });
			if (day.e) ev.push({ t: day.e, k: 'e' });
			day.ev = ev;
			LEGACY.forEach((f) => delete day[f]);
		}
	});
	// consecutive whole days (weekends in between allowed) become one span
	let g = null;
	const flush = () => {
		if (!g) return;
		const a = d.days[g.from];
		const b = d.days[g.to];
		(a.ev || (a.ev = [])).unshift({ t: '00:00', k: g.type });
		(b.ev || (b.ev = [])).push({ t: '23:59', k: 'e' });
		g = null;
	};
	fullOff.forEach(([k, type]) => {
		if (g && g.type === type) {
			let x = addD(new Date(g.to + 'T00:00'), 1);
			const kd = new Date(k + 'T00:00');
			while (x < kd && (x.getDay() === 0 || x.getDay() === 6)) x = addD(x, 1);
			if (ymd(x) === k) {
				g.to = k;
				return;
			}
		}
		flush();
		g = { from: k, to: k, type };
	});
	flush();
	Object.keys(d.days).forEach((k) => {
		const day = d.days[k];
		if (Array.isArray(day.ev)) {
			day.ev = day.ev.filter((e) => e && typeof e.t === 'string');
			day.ev.forEach((e) => {
				const p = e.t.split(':');
				if (p.length === 2) e.t = pad(Number(p[0])) + ':' + pad(Number(p[1]));
			});
			day.ev.sort((a, b) => toMin(a.t) - toMin(b.t));
			if (!day.ev.length) delete day.ev;
		}
		if (!Object.keys(day).length) delete d.days[k];
	});
}
