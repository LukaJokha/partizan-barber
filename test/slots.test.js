import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { barbers, serviceById, services } from "../js/data.js";
import * as slots from "../js/slots.js";

const now = { day: "2027-01-14", minutes: 13 * 60 + 20 };
const stateOf = (list, time) => list.find((slot) => slot.time === time).state;

test("shop time is Tbilisi time, whatever the visitor's zone", () => {
  assert.deepEqual(slots.shopNow(new Date("2027-01-14T21:30:00Z")), { day: "2027-01-15", minutes: 90 });
  assert.deepEqual(slots.shopNow(new Date("2027-01-14T19:59:00Z")), { day: "2027-01-14", minutes: 23 * 60 + 59 });
});

test("the day picked is the day shown", () => {
  assert.equal(slots.formatDay("2027-01-14"), "Thursday 14 January");
  assert.equal(slots.addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(slots.addDays("2028-02-28", 1), "2028-02-29");
});

test("months start on Monday and hold every day once", () => {
  const weeks = slots.monthWeeks("2027-01-14");
  assert.deepEqual(weeks[0], [null, null, null, null, "2027-01-01", "2027-01-02", "2027-01-03"]);
  assert.equal(weeks.flat().filter(Boolean).length, 31);
  assert.ok(weeks.every((week) => week.length === 7));
});

test("slots run hourly from 10:00 with the last start at 21:00", () => {
  const list = slots.slotsFor({ barberId: "marco", day: "2027-01-15", bookings: [], now });
  assert.equal(list.length, 12);
  assert.equal(list[0].time, "10:00");
  assert.equal(list.at(-1).time, "21:00");
  assert.ok(list.every((slot) => slot.state === "free"));
});

test("a booking blocks its own barber only", () => {
  const bookings = [{ barberId: "marco", day: "2027-01-15", time: "14:00" }];
  assert.equal(stateOf(slots.slotsFor({ barberId: "marco", day: "2027-01-15", bookings, now }), "14:00"), "taken");
  assert.equal(stateOf(slots.slotsFor({ barberId: "alex", day: "2027-01-15", bookings, now }), "14:00"), "free");
  assert.equal(stateOf(slots.slotsFor({ barberId: "marco", day: "2027-01-16", bookings, now }), "14:00"), "free");
});

test("today's past hours are closed, including the hour in progress", () => {
  const list = slots.slotsFor({ barberId: "marco", day: now.day, bookings: [], now });
  assert.equal(stateOf(list, "13:00"), "past");
  assert.equal(stateOf(list, "14:00"), "free");
});

test("days outside the booking window are refused", () => {
  assert.equal(slots.isBookableDay("2027-01-13", now), false);
  assert.equal(slots.isBookableDay("2027-01-14", now), true);
  assert.equal(slots.isBookableDay(slots.addDays(now.day, slots.BOOKING_WINDOW_DAYS + 1), now), false);
});

test("after closing, the first day with space is tomorrow", () => {
  assert.equal(slots.firstDayWithSpace({ barberId: "marco", bookings: [], now: { day: now.day, minutes: 21 * 60 } }), "2027-01-15");
});

test("contact details need a name and a plausible phone number", () => {
  assert.deepEqual(Object.keys(slots.validateContact({ name: " ", phone: "12" })), ["name", "phone"]);
  assert.deepEqual(slots.validateContact({ name: "Test Guest", phone: "+995 555 000 000" }), {});
});

test("the printed price list matches the booking data", async () => {
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  for (const service of services) {
    assert.ok(html.includes(service.name), service.name);
    assert.ok(html.includes(`>${service.price} <`), `${service.name} price`);
  }
  const links = [...html.matchAll(/data-book="([^":]+):([^"]+)"/g)];
  assert.equal(links.length, barbers.flatMap((barber) => barber.services).length);
  for (const [, barberId, serviceId] of links) {
    assert.ok(serviceById(serviceId) && barbers.find((b) => b.id === barberId)?.services.includes(serviceId));
  }
});
