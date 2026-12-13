// Date helpers that work on plain 'YYYY-MM-DD' strings.
// Reading dates have no time of day, so we avoid JS Date time-zone shifts by
// doing all calendar arithmetic in UTC.

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function isValidDateString(value) {
  if (typeof value !== 'string' || !ISO_DATE.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

function toDateString(date) {
  return date.toISOString().slice(0, 10);
}

/** Today's date in the given IANA time zone, e.g. '2026-10-15'. */
function todayInZone(timeZone, now = new Date()) {
  // en-CA formats dates as YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

function parts(dateString) {
  const [y, m, d] = dateString.split('-').map(Number);
  return { y, m, d };
}

function firstOfMonth(dateString) {
  return `${dateString.slice(0, 7)}-01`;
}

function lastOfMonth(dateString) {
  const { y, m } = parts(dateString);
  return toDateString(new Date(Date.UTC(y, m, 0)));
}

/** First and last day of the month before the given date. */
function previousMonthRange(dateString) {
  const { y, m } = parts(dateString);
  const start = toDateString(new Date(Date.UTC(y, m - 2, 1)));
  const end = toDateString(new Date(Date.UTC(y, m - 1, 0)));
  return { start, end };
}

function addDays(dateString, days) {
  const { y, m, d } = parts(dateString);
  return toDateString(new Date(Date.UTC(y, m - 1, d + days)));
}

/** Every date from start to end inclusive. */
function eachDay(start, end) {
  const days = [];
  for (let day = start; day <= end; day = addDays(day, 1)) days.push(day);
  return days;
}

module.exports = {
  isValidDateString,
  todayInZone,
  firstOfMonth,
  lastOfMonth,
  previousMonthRange,
  addDays,
  eachDay,
};
