// Pure date and slot rules. Days are always "YYYY-MM-DD" strings in the shop's
// own time zone, so a visitor's clock or time zone can never shift a booking.

export const SHOP_TIME_ZONE = "Asia/Tbilisi";
export const OPENING_HOUR = 10;
export const CLOSING_HOUR = 22;
export const BOOKING_WINDOW_DAYS = 60;

const pad = (number) => String(number).padStart(2, "0");
const toUTC = (day) => {
  const [year, month, date] = day.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, date));
};
const fromUTC = (date) => `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;

/** The current day and minute of the day, as the shop's wall clock shows them. */
export function shopNow(instant = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: SHOP_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(instant);
  const get = (type) => parts.find((part) => part.type === type).value;
  return { day: `${get("year")}-${get("month")}-${get("day")}`, minutes: Number(get("hour")) * 60 + Number(get("minute")) };
}

export function isDay(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value ?? "") && fromUTC(toUTC(value)) === value;
}

export function addDays(day, amount) {
  const date = toUTC(day);
  date.setUTCDate(date.getUTCDate() + amount);
  return fromUTC(date);
}

export function formatDay(day, options = { weekday: "long", day: "numeric", month: "long" }) {
  return new Intl.DateTimeFormat("en-GB", { ...options, timeZone: "UTC" }).format(toUTC(day));
}

/** Weeks (Monday first) covering the month that contains `day`. Cells outside the month are null. */
export function monthWeeks(day) {
  const [year, month] = day.split("-").map(Number);
  const first = `${year}-${pad(month)}-01`;
  const lead = (toUTC(first).getUTCDay() + 6) % 7;
  const length = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const cells = [...Array(lead).fill(null), ...Array.from({ length }, (_, i) => `${year}-${pad(month)}-${pad(i + 1)}`)];
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
}

export function isBookableDay(day, now = shopNow()) {
  return day >= now.day && day <= addDays(now.day, BOOKING_WINDOW_DAYS);
}

/** Every hourly start for one barber on one day: "free", "taken" or "past". */
export function slotsFor({ barberId, day, bookings, now = shopNow() }) {
  const taken = new Set(bookings.filter((b) => b.barberId === barberId && b.day === day).map((b) => b.time));
  return Array.from({ length: CLOSING_HOUR - OPENING_HOUR }, (_, i) => {
    const hour = OPENING_HOUR + i;
    const time = `${pad(hour)}:00`;
    const past = day < now.day || (day === now.day && hour * 60 <= now.minutes);
    return { time, state: taken.has(time) ? "taken" : past ? "past" : "free" };
  });
}

export function firstDayWithSpace({ barberId, bookings, now = shopNow() }) {
  for (let i = 0; i <= BOOKING_WINDOW_DAYS; i += 1) {
    const day = addDays(now.day, i);
    if (slotsFor({ barberId, day, bookings, now }).some((slot) => slot.state === "free")) return day;
  }
  return null;
}

/** Field errors for the contact details, keyed by field name. */
export function validateContact({ name = "", phone = "" }) {
  const errors = {};
  if (name.trim().length < 2) errors.name = "Enter a name for the booking.";
  const digits = phone.replace(/\D/g, "");
  if (!/^[+\d\s()-]+$/.test(phone.trim()) || digits.length < 9 || digits.length > 15) {
    errors.phone = "Enter a phone number with 9 to 15 digits.";
  }
  return errors;
}
