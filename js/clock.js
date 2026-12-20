// ===================== Job clock =====================
// Data: S.clk = clock-data.json
//   { settings: { startShift, endShift, dayTarget },
//     days: { "YYYY-MM-DD": { ev: [{ t: "HH:MM", k }], off?: { type, min } } } }
//
// A day is a list of events, like tapping a card on the sensor at work. The
// kind k of an event is
//   w  start / back to work       l  lunch        e  leave
//   or a time-off type (trip, private, training, doctor, vacation, sick).
// Every event sets the state you are in, and the state lasts until the next
// event. Time off therefore carries over midnight, weekends and holidays until
// you press Start (or Leave). Work and lunch never carry into the next day.
//
// What the buttons record:
//   Start  - the first one of the day is recorded as now + startShift (+5);
//            after lunch or time off it is exact. After a lunch it is at least
//            30 minutes after the lunch started.
//   Leave  - now + endShift (-5).
//   Others - exact time.
// Time off counts at most the daily target per day (like the sensor): a trip
// pressed at 10:00 after working since 8:00 stops counting once 8 hours of the
// day are used, and on days without work it is counted from `awayStart` for the
// whole target, day after day, until Start or Leave. Today it only counts up to now.
// Days without any events (and not inside a time-off span) are ignored: they
// never count as missing hours. Saturdays and Sundays inside a time-off span
// do not count as time off either.
//
// `off` on a day (hours only) is a partial-day adjustment typed into the form:
// that many minutes of the type are taken off the target.

const EV_BASE = { w: 'Work', l: 'Lunch', e: 'Leave' };

// Every kind of time off, in the order shown in the picker, legend and stats.
// k = stored kind, label = full name, short = name in the chart legend.
// Colours are the --<k> variables in style.css, icons are in HUB_ICONS (app.js).
// The same six options, in the same order, as keys 4-9 on the terminal at work
// (Czech: Služební cesta, Soukromě, Školení, K lékaři, Dovolená, Nemoc).
const OFF_DEFS = [
	{ k: 'trip', label: 'Business trip', short: 'Trip' },
	{ k: 'private', label: 'Private', short: 'Private' },
	{ k: 'training', label: 'Training', short: 'Training' },
	{ k: 'doctor', label: 'Doctor', short: 'Doctor' },
	{ k: 'vacation', label: 'Vacation', short: 'Vacation' },
	{ k: 'sick', label: 'Sick day', short: 'Sick' },
];
const OFF_TYPES = {};
OFF_DEFS.forEach((d) => (OFF_TYPES[d.k] = d.label));
const isOffKind = (k) => !!OFF_TYPES[k];
const evLabel = (k) => EV_BASE[k] || OFF_TYPES[k] || k;
const evColor = (k) =>
	k === 'w' ? '--hours' : k === 'l' ? '--lunch' : '--' + k;

// Lunch lasts at least this long: ending it earlier still records start + 30.
const LUNCH_MIN = 30;
// Events recorded by a button can be a few minutes ahead of the clock (start
// shift, minimum lunch). They already count for "what state am I in".
const CLK_AHEAD = LUNCH_MIN + 10;

let clkTlMode = 'week'; // week | day
let clkTlOff = 0; // periods back from now

const clkSettings = () => S.clk.settings;
const clkDay = (k) => S.clk.days[k] || null;
const dayNum = (date) => {
	const p = date.split('-');
	return Math.round(Date.UTC(+p[0], +p[1] - 1, +p[2]) / 86400000);
};
const fmtT = (m) => pad(Math.floor(m / 60)) + ':' + pad(m % 60);
const clkDateLabel = (k) =>
	loc(new Date(k + 'T00:00'), {
		weekday: 'short',
		day: 'numeric',
		month: 'short',
	});

// hours-only adjustment for a day ({ type, min }) or null
const dayOff = (d) =>
	d && d.off && OFF_TYPES[d.off.type] && Number(d.off.min) > 0 ? d.off : null;
const offLabel = (o) =>
	`${OFF_TYPES[o.type]} ${formatMinutesAsHM(Number(o.min))}`;

/* ---------- reading the events ---------- */
// Sorted list of every event plus the events of each day, rebuilt whenever the
// data changes (S.clk is a new object after each change).
let clkIdx = null;
function clkIndex() {
	if (clkIdx && clkIdx.src === S.clk) return clkIdx;
	const by = {};
	const list = [];
	Object.keys(S.clk.days)
		.sort()
		.forEach((date) => {
			const day = S.clk.days[date];
			const raw = day && Array.isArray(day.ev) ? day.ev : [];
			const evs = [];
			raw.forEach((e, i) => {
				if (!e || !/^\d{1,2}:\d{2}$/.test(e.t)) return;
				if (!EV_BASE[e.k] && !OFF_TYPES[e.k]) return;
				evs.push({
					date,
					t: e.t,
					m: toMin(e.t),
					k: e.k,
					i,
					abs: dayNum(date) * 1440 + toMin(e.t),
				});
			});
			evs.sort((a, b) => a.m - b.m || a.i - b.i);
			if (evs.length) {
				by[date] = evs;
				evs.forEach((e) => list.push(e));
			}
		});
	clkIdx = { src: S.clk, by, list, memo: {} };
	return clkIdx;
}

// The last event before an absolute minute (days since 1970 * 1440 + minute).
function clkLastBefore(limit) {
	const l = clkIndex().list;
	let lo = 0;
	let hi = l.length;
	while (lo < hi) {
		const mid = (lo + hi) >> 1;
		if (l[mid].abs < limit) lo = mid + 1;
		else hi = mid;
	}
	return lo ? l[lo - 1] : null;
}

// What you are doing right now: { k } with k = null (not working), 'w', 'l' or
// a time-off type. For time off, date/t say since when.
function clkState() {
	const now = new Date();
	const today = ymd(now);
	const nowAbs = dayNum(today) * 1440 + now.getHours() * 60 + now.getMinutes();
	const last = clkLastBefore(nowAbs + CLK_AHEAD + 1);
	if (!last || last.k === 'e') return { k: null };
	if (isOffKind(last.k)) return { k: last.k, date: last.date, t: last.t };
	// work and lunch do not carry over midnight
	if (last.date !== today) return { k: null, stale: true };
	return { k: last.k, date: last.date, t: last.t };
}

// The segments of one day: [{ a, b, k, open, carry }] in minutes. `open` = no
// later event closed it (work: still running today, or never ended on a past
// day); `carry` = time off that started on an earlier day.
function clkSegs(date) {
	const ix = clkIndex();
	const evs = ix.by[date] || [];
	const prev = clkLastBefore(dayNum(date) * 1440);
	const carried = prev && isOffKind(prev.k) ? prev.k : null;
	const segs = [];
	let state = carried;
	let from = 0;
	let carry = !!carried;
	evs.forEach((e) => {
		if (state && e.m > from)
			segs.push({ a: from, b: e.m, k: state, open: false, carry });
		state = e.k === 'e' ? null : e.k;
		from = e.m;
		carry = false;
	});
	if (state) segs.push({ a: from, b: 1440, k: state, open: true, carry });
	return { segs, evs, carried };
}

// Minutes "now" for the running total: as if Leave were pressed right now.
function clkNowEnd() {
	const shift = Number(clkSettings().endShift) || 0;
	const n = new Date();
	return Math.min(
		1439,
		Math.max(0, n.getHours() * 60 + n.getMinutes() + shift),
	);
}

// Everything the rest of the page needs to know about one day.
//   worked    minutes worked (finished work segments, plus the running one today)
//   off       { type: minutes } time off counted for the day
//   expected  the target for the day, less time off
//   live      today, work still running
//   incomplete  a past day where work was started but never ended
function clkCalc(date) {
	const ix = clkIndex();
	const today = ymd(new Date());
	if (date !== today && ix.memo[date]) return ix.memo[date];
	const { segs, evs, carried } = clkSegs(date);
	let worked = 0;
	let live = false;
	let incomplete = false;
	const hasWork = segs.some((s) => s.k === 'w');
	segs.forEach((s) => {
		if (s.k !== 'w') return;
		if (!s.open) worked += s.b - s.a;
		else if (date === today) {
			live = true;
			worked += Math.max(0, clkNowEnd() - s.a);
		} else incomplete = true;
	});
	// a day whose work was never ended counts nothing until the Leave is added
	if (incomplete) worked = 0;
	const target = Number(clkSettings().dayTarget) || 0;
	const off = {};
	const offSegs = []; // the part of each time-off segment that really counts
	let offTotal = 0;
	let left = Math.max(0, target - worked);
	const awayA = toMin(clkSettings().awayStart || '08:00');
	const nowM =
		date === today
			? new Date().getHours() * 60 + new Date().getMinutes()
			: 1440;
	{
		segs.forEach((s) => {
			if (!isOffKind(s.k)) return;
			// time off carried in from yesterday is not counted on a day you work:
			// pressing Start means you were back
			if (hasWork && s.carry) return;
			// away all day (carried in, or a whole-day entry from 00:00): it runs
			// from the "time off starts at" time; otherwise from when it was pressed
			let a = s.a;
			if (!hasWork && (s.carry || s.a === 0)) a = Math.min(awayA, s.b);
			// at most what is left of the daily target, and never into the future
			const take = Math.min(Math.max(0, Math.min(s.b, nowM) - a), left);
			if (take > 0) {
				off[s.k] = (off[s.k] || 0) + take;
				offTotal += take;
				left -= take;
				offSegs.push({ a, b: a + take, k: s.k });
			}
		});
	}
	const part = dayOff(clkDay(date));
	if (part) {
		off[part.type] = (off[part.type] || 0) + Number(part.min);
		offTotal += Number(part.min);
	}
	const out = {
		date,
		worked,
		off,
		offTotal,
		offSegs,
		expected: Math.max(0, target - offTotal),
		live,
		incomplete,
		hasWork,
		segs,
		evs,
		carried,
		part,
	};
	if (date !== today) ix.memo[date] = out;
	return out;
}

/* ---------- recording ---------- */
// The time a button would record right now (also the preview shown on it).
function clkPreview(k, st) {
	const now = new Date();
	const today = ymd(now);
	const evs = clkIndex().by[today] || [];
	let m = now.getHours() * 60 + now.getMinutes();
	if (k === 'w') {
		if (st.k === 'l' && st.date === today)
			m = Math.max(m, toMin(st.t) + LUNCH_MIN);
		else if (!evs.some((e) => e.k === 'w'))
			m += Number(clkSettings().startShift) || 0;
	} else if (k === 'e') m += Number(clkSettings().endShift) || 0;
	// never earlier than what is already recorded today, never past midnight
	if (evs.length) m = Math.max(m, evs[evs.length - 1].m);
	return fmtT(Math.min(1439, Math.max(0, m)));
}

function clkAvail(st) {
	return {
		w: st.k !== 'w',
		l: st.k === 'w',
		e: st.k !== null,
	};
}

// Change the events of one day and keep them in time order.
function clkCommit(date, fn, msg) {
	Store.commit(
		'clock',
		(d) => {
			const days = d.days || (d.days = {});
			const day = days[date] || (days[date] = {});
			fn(day, d);
			if (Array.isArray(day.ev)) {
				day.ev.sort((a, b) => toMin(a.t) - toMin(b.t));
				if (!day.ev.length) delete day.ev;
			}
			if (!Object.keys(day).length) delete days[date];
		},
		msg,
	);
}

function clkRecord(k) {
	const st = clkState();
	if (EV_BASE[k] ? !clkAvail(st)[k] : st.k === k) return;
	const today = ymd(new Date());
	const t = clkPreview(k, st);
	clkCommit(
		today,
		(day) => (day.ev || (day.ev = [])).push({ t, k }),
		`${evLabel(k).toLowerCase()} ${today} ${t}`,
	);
}

function clkUndo() {
	const today = ymd(new Date());
	const evs = clkIndex().by[today];
	if (!evs || !evs.length) return;
	const last = evs[evs.length - 1];
	clkCommit(
		today,
		(day) => day.ev.splice(last.i, 1),
		`undo ${evLabel(last.k).toLowerCase()} ${today}`,
	);
}

/* ---------- the top card: state, buttons ---------- */
function clkSince(st) {
	if (!st.date) return '';
	return st.date === ymd(new Date())
		? `since ${st.t}`
		: `since ${clkDateLabel(st.date)} ${st.t}`;
}

function clockLive() {
	const today = ymd(new Date());
	const st = clkState();
	const c = clkCalc(today);
	const t = c.expected;
	let txt;
	if (st.k === 'w')
		txt = `On the clock · ${formatMinutesAsHM(c.worked)} so far`;
	else if (st.k === 'l')
		txt = `On lunch · ${formatMinutesAsHM(c.worked)} so far`;
	else if (st.k) txt = `${OFF_TYPES[st.k]} · ${clkSince(st)}`;
	else if (c.worked > 0 && c.evs.some((e) => e.k === 'e'))
		txt = `Done · ${formatMinutesAsHM(c.worked)} worked (${formatSignedMinutes(c.worked - t)} vs target)`;
	else txt = 'Not started yet.';
	if (c.part) txt += ` · ${offLabel(c.part)}`;
	const el = $('#clkSum');
	if (el.textContent !== txt) el.textContent = txt;
}

function clkNowHtml(st) {
	const c = clkCalc(ymd(new Date()));
	let icon = 'idle';
	let label = 'Not working';
	let col = '--idle';
	let sub = hm(new Date());
	if (st.k === 'w')
		[icon, label, col, sub] = ['work', 'Working', '--work', clkSince(st)];
	else if (st.k === 'l')
		[icon, label, col, sub] = [
			'lunch',
			'Having lunch',
			'--lunch',
			clkSince(st),
		];
	else if (st.k)
		[icon, label, col, sub] = [
			st.k,
			OFF_TYPES[st.k],
			'--' + st.k,
			clkSince(st),
		];
	else if (c.worked > 0 && c.evs.some((e) => e.k === 'e')) {
		const e = c.evs.filter((x) => x.k === 'e').pop();
		[icon, label, col, sub] = ['done', 'Work done', '--done', `ended ${e.t}`];
	}
	return `${statusIconSvg(icon, 'nowico').replace('<svg ', `<svg style="color:var(${col})" `)}<div><div class="nowl">${esc(label)}</div><div class="muted small">${esc(sub)}</div></div>`;
}

function clkTilesHtml(st) {
	return OFF_DEFS.map((d) => {
		const cur = st.k === d.k;
		return `<button class="otile${cur ? ' cur' : ''}" type="button" data-ev="${d.k}" style="--oc: var(--${d.k})"${cur ? ' disabled' : ''}>${statusIconSvg(d.k, '')}<span>${esc(d.label)}</span></button>`;
	}).join('');
}

function renderClock(force) {
	const today = ymd(new Date());
	const st = clkState();
	const evs = clkIndex().by[today] || [];
	$('#clkDate').textContent = loc(new Date(), {
		weekday: 'long',
		day: 'numeric',
		month: 'long',
	});
	$('#clkNow').innerHTML = clkNowHtml(st);
	const av = clkAvail(st);
	const firstStart = !evs.some((e) => e.k === 'w');
	$$('#stamps .stamp').forEach((el) => {
		const k = el.dataset.stamp;
		const on = av[k];
		el.className = 'stamp' + (on ? ' next' : '');
		el.disabled = !on;
		if (k === 'w')
			el.querySelector('.sl').textContent = firstStart
				? 'Start'
				: 'Back to work';
		const sh =
			k === 'w'
				? st.k === 'l'
					? `Lunch is at least ${LUNCH_MIN} min`
					: firstStart
						? `Press to record now ${Number(clkSettings().startShift) > 0 ? '+' : '−'}${Math.abs(Number(clkSettings().startShift) || 0)} min`
						: 'Press to record now'
				: k === 'e'
					? `Press to record now ${Number(clkSettings().endShift) > 0 ? '+' : '−'}${Math.abs(Number(clkSettings().endShift) || 0)} min`
					: 'Press to record now';
		el.querySelector('.sv').textContent = on ? clkPreview(k, st) : '–:–';
		el.querySelector('.sh').textContent = on ? sh : '';
	});
	if (
		force ||
		!$('#clkTiles').dataset.k ||
		$('#clkTiles').dataset.k !== String(st.k)
	) {
		$('#clkTiles').innerHTML = clkTilesHtml(st);
		$('#clkTiles').dataset.k = String(st.k);
	}
	$('#clkUndo').disabled = !evs.length;
	clockLive();
	chartDraw('clock');
	renderTimeline();
	if (force || !$('#clkEvents').contains(document.activeElement))
		renderEvents();
}

// once a second while the page is open: running total and button previews
let clkTlMinute = '';
function clockTick() {
	clockLive();
	// the timeline grows with the clock: redraw it when the minute changes
	const mk =
		ymd(new Date()) +
		' ' +
		new Date().getHours() +
		':' +
		new Date().getMinutes();
	if (clkTlOff === 0 && mk !== clkTlMinute) {
		clkTlMinute = mk;
		renderTimeline();
	}
	const st = clkState();
	const av = clkAvail(st);
	$$('#stamps .stamp').forEach((el) => {
		const k = el.dataset.stamp;
		if (av[k]) el.querySelector('.sv').textContent = clkPreview(k, st);
	});
}

/* ---------- timeline (day / week) ---------- */
function clkPeriod() {
	const T = sod(new Date());
	if (clkTlMode === 'day') {
		const d = addD(T, clkTlOff);
		return {
			dates: [ymd(d)],
			title:
				clkTlOff === 0
					? 'Today'
					: loc(d, { weekday: 'long', day: 'numeric', month: 'long' }),
		};
	}
	const m = mondayOf(addD(T, 7 * clkTlOff));
	return {
		dates: [0, 1, 2, 3, 4, 5, 6].map((i) => ymd(addD(m, i))),
		title: (clkTlOff === 0 ? 'This week · ' : '') + weekTitle(m),
	};
}

// The coloured pieces of one day's bar. Work is grey. Time worked beyond what the
// day needs (the target less time off) turns green, and on a finished day that
// fell short the missing time is added after the last piece in red.
function clkPieces(c) {
	const today = ymd(new Date());
	const n = new Date();
	const nowM = n.getHours() * 60 + n.getMinutes();
	const pieces = [];
	const works = [];
	c.segs
		.filter((s) => !isOffKind(s.k))
		.forEach((s) => {
			let a = s.a;
			let b = Math.min(s.b, 1440);
			// A piece nobody has ended yet runs up to now and grows with the clock.
			// On a past day it was never ended, so it is only shown in the list.
			if (s.open) {
				if (c.date !== today) return;
				b = s.k === 'w' ? Math.max(a, clkNowEnd()) : Math.max(a, nowM);
			}
			if (b <= a) return;
			if (s.k === 'w') works.push({ a, b, live: !!s.open });
			else pieces.push({ a, b, k: s.k, live: !!s.open });
		});
	// work, split where the running total passes what the day needs
	let done = 0;
	works.forEach((w) => {
		const room = Math.max(0, c.expected - done);
		const len = w.b - w.a;
		if (len <= room) pieces.push({ a: w.a, b: w.b, k: 'w', live: w.live });
		else {
			const cut = w.a + room;
			if (room > 0) pieces.push({ a: w.a, b: cut, k: 'w', live: false });
			pieces.push({ a: cut, b: w.b, k: 'over', live: w.live });
		}
		done += len;
	});
	c.offSegs.forEach((s) =>
		pieces.push({ a: s.a, b: s.b, k: s.k, live: false }),
	);
	if (!c.live && !c.incomplete && c.worked > 0 && c.worked < c.expected) {
		const end = pieces.reduce((m, p) => Math.max(m, p.b), 0);
		const b = Math.min(1440, end + (c.expected - c.worked));
		if (b > end) pieces.push({ a: end, b, k: 'under', live: false });
	}
	return pieces;
}

const CLK_EXTRA = {
	over: { label: 'Over target', color: '--pos' },
	under: { label: 'Under target', color: '--neg' },
};
const clkPieceLabel = (k) => (CLK_EXTRA[k] ? CLK_EXTRA[k].label : evLabel(k));
const clkPieceColor = (k) =>
	CLK_EXTRA[k] ? `var(${CLK_EXTRA[k].color})` : `var(${evColor(k)})`;

// One bar = the pieces of a day as {a, b, color, title, live}; see tlBar().
function clkBarHtml(c) {
	return tlBar(
		clkPieces(c).map((s) => ({
			a: s.a,
			b: s.b,
			color: clkPieceColor(s.k),
			live: s.live,
			title:
				s.k === 'under'
					? `Under target by ${formatMinutesAsHM(s.b - s.a)}`
					: `${clkPieceLabel(s.k)} ${fmtT(s.a)}–${fmtT(s.b)}`,
		})),
	);
}

function renderTimeline() {
	const p = clkPeriod();
	const today = ymd(new Date());
	$$('#clkTlCard [data-tlmode]').forEach((b) =>
		b.classList.toggle('on', b.dataset.tlmode === clkTlMode),
	);
	$('#tlTitle').textContent = p.title;
	$$('#v-clock [data-tlnav="1"]').forEach((b) => (b.disabled = clkTlOff >= 0));
	const kinds = {};
	let sum = 0;
	let bal = 0;
	let counted = 0;
	const rows = p.dates
		.map((date) => {
			const c = clkCalc(date);
			clkPieces(c).forEach((s) => (kinds[s.k] = true));
			if (c.worked > 0) {
				sum += c.worked;
				if (!c.live) {
					bal += c.worked - c.expected;
					counted++;
				}
			}
			const lab = loc(new Date(date + 'T00:00'), {
				weekday: 'short',
				day: 'numeric',
			});
			return `<div class="tlrow${date === today ? ' today' : ''}${clkTlMode === 'day' ? ' big' : ''}"><span class="tllab">${lab}</span>${clkBarHtml(c)}</div>`;
		})
		.join('');
	$('#clkTl').innerHTML =
		rows +
		`<div class="tlrow tlaxis"><span class="tllab"></span><div class="tlticks"><span>0</span><span>6</span><span>12</span><span>18</span><span>24</span></div></div>`;
	const order = ['w', 'over', 'under', 'l'].concat(OFF_DEFS.map((d) => d.k));
	$('#tlLegend').innerHTML = order
		.filter((k) => kinds[k])
		.map(
			(k) =>
				`<span class="lg"><i style="background:${clkPieceColor(k)}"></i>${esc(clkPieceLabel(k))}</span>`,
		)
		.join('');
	$('#tlSum').textContent =
		`${clkTlMode === 'day' ? 'Day' : 'Week'} total ${formatMinutesAsHM(sum)}${counted ? ` · ${formatSignedMinutes(bal)} vs target` : ''}`;
}

/* ---------- the event list (editable) ---------- */
function evOptions(sel) {
	const kinds = ['w', 'l', 'e'].concat(OFF_DEFS.map((d) => d.k));
	return kinds
		.map(
			(k) =>
				`<option value="${k}"${k === sel ? ' selected' : ''}>${esc(evLabel(k))}</option>`,
		)
		.join('');
}

function evIcon(k) {
	const ik = k === 'w' ? 'work' : k === 'l' ? 'lunch' : k === 'e' ? 'done' : k;
	return statusIconSvg(ik, 'dico').replace(
		'<svg ',
		`<svg style="color:var(${evColor(k)})" `,
	);
}

function renderEvents() {
	const p = clkPeriod();
	const today = ymd(new Date());
	$('#edTitle').textContent = p.title;
	const html = p.dates
		.map((date) => {
			const c = clkCalc(date);
			const d = new Date(date + 'T00:00');
			const head = loc(d, { weekday: 'short', day: 'numeric', month: 'short' });
			const info = [];
			if (c.worked > 0)
				info.push(
					`${formatMinutesAsHM(c.worked)} worked${c.live ? '' : ` (${formatSignedMinutes(c.worked - c.expected)})`}`,
				);
			const rows = c.evs
				.map(
					(e) =>
						`<div class="evrow">${evIcon(e.k)}<input class="cell" type="time" data-ed="${date}|${e.i}" value="${e.t.length === 4 ? '0' + e.t : e.t}" aria-label="${esc(head)} time" /><select data-et="${date}|${e.i}" aria-label="${esc(head)} kind">${evOptions(e.k)}</select><button class="x del" type="button" data-evdel="${date}|${e.i}" aria-label="Delete event">×</button></div>`,
				)
				.join('');
			const carried = c.carried
				? `<div class="evrow note muted">${evIcon(c.carried)}<span>${esc(OFF_TYPES[c.carried])} continues from an earlier day</span></div>`
				: '';
			const part = c.part
				? `<div class="evrow">${evIcon(c.part.type)}<span class="grow">${esc(offLabel(c.part))} <span class="muted">(hours only)</span></span><button class="x del" type="button" data-partdel="${date}" aria-label="Remove">×</button></div>`
				: '';
			const warn = c.incomplete
				? `<span class="badge off-warn">no Leave recorded</span>`
				: '';
			const empty = !c.evs.length && !c.carried && !c.part;
			return `<div class="evday${date === today ? ' today' : ''}"><div class="evh"><b>${head}</b>${warn}<span class="muted small">${esc(info.join(' · '))}</span></div>${carried}${rows}${part}${empty ? '<div class="evrow muted small">No events</div>' : ''}</div>`;
		})
		.join('');
	$('#clkEvents').innerHTML = html;
	const sel = $('#evAddDate');
	const keep = sel.value;
	sel.innerHTML = p.dates
		.map((k) => `<option value="${k}">${esc(clkDateLabel(k))}</option>`)
		.join('');
	sel.value = p.dates.includes(keep)
		? keep
		: p.dates.includes(today)
			? today
			: p.dates[0];
}

function evMsg(text, isError) {
	const el = $('#evMsg');
	el.textContent = text || '';
	el.className = 'note' + (isError ? ' error' : '');
}

function addEvent() {
	const date = $('#evAddDate').value;
	const t = $('#evAddTime').value;
	const k = $('#evAddType').value;
	if (!date || !t) return evMsg('Pick a day and a time.', true);
	clkCommit(
		date,
		(day) => (day.ev || (day.ev = [])).push({ t, k }),
		`${evLabel(k).toLowerCase()} ${date} ${t}`,
	);
	evMsg(`${evLabel(k)} added.`);
}

function editEvent(ref, patch) {
	const [date, i] = ref.split('|');
	clkCommit(
		date,
		(day) => {
			const e = day.ev && day.ev[Number(i)];
			if (e) Object.assign(e, patch);
		},
		`edit event ${date}`,
	);
}

function deleteEvent(ref) {
	const [date, i] = ref.split('|');
	clkCommit(
		date,
		(day) => day.ev && day.ev.splice(Number(i), 1),
		`delete event ${date}`,
	);
}

/* ---------- adding time off by hand (for past or future days) ---------- */
function offDates(from, to) {
	const out = [];
	let d = new Date(from + 'T00:00');
	const end = new Date((to || from) + 'T00:00');
	for (let n = 0; d <= end && n < 400; n++, d = addD(d, 1)) out.push(ymd(d));
	return out;
}

function offMsg(text, isError) {
	const el = $('#offMsg');
	el.textContent = text || '';
	el.className = 'note' + (isError ? ' error' : '');
}

// No hours: the type starts at 00:00 of the first day and Leave closes it at
// 23:59 of the last day, so the whole span counts. With hours: that many hours
// are taken off the target of each weekday (nothing else is recorded).
function addOff() {
	const type = $('#offType').value;
	const from = $('#offFrom').value;
	const to = $('#offTo').value;
	const hours = $('#offDur').value;
	if (!from) return offMsg('Pick a date.', true);
	if (to && to < from)
		return offMsg('The end date is before the start date.', true);
	const last = to || from;
	if (hours !== '') {
		const min = Math.round(Number(hours) * 60);
		if (!(min > 0 && min <= 1440))
			return offMsg('Enter how many hours you are away, e.g. 1.5.', true);
		const dates = offDates(from, last).filter((k) => {
			const w = new Date(k + 'T00:00').getDay();
			return w !== 0 && w !== 6;
		});
		if (!dates.length) return offMsg('Those dates are all weekend days.', true);
		Store.commit(
			'clock',
			(d) => {
				const days = d.days || (d.days = {});
				dates.forEach((k) => {
					(days[k] || (days[k] = {})).off = { type, min };
				});
			},
			`${OFF_TYPES[type].toLowerCase()} ${dates[0]}`,
		);
		offMsg(
			`${OFF_TYPES[type]} (${formatMinutesAsHM(min)}) added for ${dates.length} day${dates.length === 1 ? '' : 's'}.`,
		);
	} else {
		Store.commit(
			'clock',
			(d) => {
				const days = d.days || (d.days = {});
				const a = days[from] || (days[from] = {});
				(a.ev || (a.ev = [])).push({ t: '00:00', k: type });
				a.ev.sort((x, y) => toMin(x.t) - toMin(y.t));
				const b = days[last] || (days[last] = {});
				(b.ev || (b.ev = [])).push({ t: '23:59', k: 'e' });
				b.ev.sort((x, y) => toMin(x.t) - toMin(y.t));
			},
			`${OFF_TYPES[type].toLowerCase()} ${from}${last !== from ? ' to ' + last : ''}`,
		);
		offMsg(
			`${OFF_TYPES[type]} added from ${clkDateLabel(from)}${last !== from ? ' to ' + clkDateLabel(last) : ''}.`,
		);
	}
	$('#offTo').value = '';
	$('#offDur').value = '';
}

function removePartial(date) {
	clkCommit(date, (day) => delete day.off, `remove hours off ${date}`);
}

/* ---------- chart (month / year / all time) ---------- */
const cssVar = (name) =>
	getComputedStyle(document.documentElement).getPropertyValue(name).trim();

// Totals for a list of buckets. Days with no work are ignored for the averages.
function clkAgg(list) {
	const a = { sum: 0, days: 0, bal: 0 };
	OFF_DEFS.forEach((d) => (a[d.k] = 0));
	list.forEach((b) => {
		for (let d = new Date(b.s); d.getTime() < b.e; d = addD(d, 1)) {
			const c = clkCalc(ymd(d));
			if (c.worked > 0) {
				a.sum += c.worked;
				a.days++;
				// today, not finished yet: counts as it stands, but not towards the balance
				if (!c.live) a.bal += c.worked - c.expected;
			}
			OFF_DEFS.forEach((o) => (a[o.k] += c.off[o.k] || 0));
		}
	});
	return a;
}

// Month shows one bar per day, so it can compare each day with its target.
const clkDayBars = () =>
	!!(charts.clock && charts.clock.st && charts.clock.st.range === 'month');

// Bars are time worked (grey) with the time-off hours (one colour per type)
// stacked on top. The month view compares each finished day with its target:
// the gap up to the target in red, anything above it in green. Year and all
// time just show the hours, because plus and minus days cancel out there.
const clockChartCfg = {
	range: 'month',
	ranges: ['month', 'year', 'all'],
	series: () => {
		const base = [
			{ k: 'worked', n: 'Worked', color: cssVar('--hours') || '#8b94a5' },
		].concat(
			OFF_DEFS.map((d) => ({
				k: d.k,
				n: d.short,
				color: cssVar('--' + d.k) || '#8b94a5',
			})),
		);
		return clkDayBars()
			? base.concat([
					{
						k: 'missing',
						n: 'Under target',
						color: cssVar('--neg') || '#ff7a7a',
					},
					{ k: 'extra', n: 'Over target', color: cssVar('--pos') || '#6fd08c' },
				])
			: base;
	},
	data: (bs) => {
		const bars = clkDayBars();
		return bs.map((b) => {
			const v = { worked: 0, missing: 0, extra: 0 };
			OFF_DEFS.forEach((d) => (v[d.k] = 0));
			for (let d = new Date(b.s); d.getTime() < b.e; d = addD(d, 1)) {
				const c = clkCalc(ymd(d));
				OFF_DEFS.forEach((o) => (v[o.k] += c.off[o.k] || 0));
				const w = c.worked;
				if (!(w > 0)) continue;
				if (bars) {
					const t = c.expected;
					v.worked += Math.min(w, t);
					if (!c.live) v.missing += Math.max(0, t - w);
					v.extra += Math.max(0, w - t);
				} else v.worked += w;
			}
			return { vals: v };
		});
	},
	// what the bar "is" for the readout: time actually worked
	shown: (d) => d.vals.worked + d.vals.extra,
	// hours:minutes worked, printed above every bar
	// the day's whole total: time worked plus time off (not the red "missing" part)
	barLabel: (d, v) => {
		v += OFF_DEFS.reduce((a, o) => a + (d.vals[o.k] || 0), 0);
		return v > 0 ? Math.floor(v / 60) + ':' + pad(v % 60) : '';
	},
	first: () => {
		const k = clkIndex().list;
		const keys = Object.keys(S.clk.days).sort();
		const a = k.length ? k[0].date : null;
		const b = keys.length ? keys[0] : null;
		const f = a && b ? (a < b ? a : b) : a || b;
		return f ? new Date(f + 'T00:00').getTime() : null;
	},
	steps: MIN_STEPS,
	emptyStep: 120,
	axis: (v) => formatMinutesAsHM(v),
	fmt: formatMinutesAsHM,
	// no target line: the red/green parts and the totals above the bars say it
	goal: () => 0,
	aria: 'Hours worked',
	stats: (i) => {
		const a = clkAgg(i.list);
		const o = [['Total worked', formatMinutesAsHM(a.sum)]];
		if (a.days) {
			o.push(['Per worked day', formatMinutesAsHM(a.sum / a.days)]);
			o.push(['Balance', formatSignedMinutes(a.bal)]);
		}
		OFF_DEFS.forEach((d) => {
			if (a[d.k]) o.push([d.short, formatMinutesAsHM(a[d.k])]);
		});
		return o;
	},
};

/* ---------- wiring ---------- */
function clockInit() {
	chartInit('clock', clockChartCfg);
	const tiles = OFF_DEFS.map(
		(d, i) =>
			`<button class="otile${i === 0 ? ' on' : ''}" type="button" role="radio" aria-checked="${i === 0}" data-off="${d.k}" style="--oc: var(--${d.k})">${statusIconSvg(d.k, '')}<span>${esc(d.label)}</span></button>`,
	).join('');
	$('#offTiles').innerHTML = tiles;
	$('#evAddType').innerHTML = evOptions('w');
	$('#evAddTime').value = hm(new Date());
	$('#clkUndo').addEventListener('click', clkUndo);
	$('#offFrom').value = ymd(new Date());
	$('#offAdd').addEventListener('click', addOff);
	$('#evAdd').addEventListener('click', addEvent);
	$('#v-clock').addEventListener('click', (e) => {
		const t = e.target.closest('button');
		if (!t) return;
		const d = t.dataset;
		if (d.off) {
			$('#offType').value = d.off;
			$$('#offTiles .otile').forEach((b) => {
				const on = b === t;
				b.classList.toggle('on', on);
				b.setAttribute('aria-checked', on ? 'true' : 'false');
			});
		} else if (d.stamp) clkRecord(d.stamp);
		else if (d.ev) clkRecord(d.ev);
		else if (d.tlmode) {
			clkTlMode = d.tlmode;
			clkTlOff = 0;
			renderTimeline();
			renderEvents();
		} else if (d.tlnav) {
			clkTlOff = Math.min(0, clkTlOff + Number(d.tlnav));
			renderTimeline();
			renderEvents();
		} else if (d.evdel && confirmArm(t, 'Delete?')) deleteEvent(d.evdel);
		else if (d.partdel && confirmArm(t, 'Remove?')) removePartial(d.partdel);
	});
	$('#clkEvents').addEventListener('change', (e) => {
		const i = e.target;
		if (!i.dataset) return;
		if (i.dataset.ed) {
			if (i.value) editEvent(i.dataset.ed, { t: i.value });
		} else if (i.dataset.et) editEvent(i.dataset.et, { k: i.value });
	});
}
