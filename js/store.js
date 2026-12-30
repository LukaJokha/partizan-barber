// The only file that knows where bookings live. It keeps them in this browser's
// localStorage. To go live, reimplement these five functions against a server
// that checks the slot itself and requires sign-in for everything but create().

import { barberById } from "./data.js";
import { isBookableDay, slotsFor } from "./slots.js";

const KEY = "partizan.bookings.v1";
const listeners = new Set();

export class SlotUnavailableError extends Error {}
export class StorageError extends Error {}

function read() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(saved) ? saved : [];
  } catch (cause) {
    throw new StorageError("Saved bookings could not be read from this browser.", { cause });
  }
}

function write(bookings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(bookings));
  } catch (cause) {
    throw new StorageError("This browser would not save the booking.", { cause });
  }
  for (const listener of listeners) listener();
}

// Two tabs saving at once take turns, so the slot check and the write stay together.
const exclusively = (task) => (navigator.locks ? navigator.locks.request(KEY, task) : Promise.resolve().then(task));

export async function list() {
  return read();
}

export function create({ barberId, serviceId, day, time, name, phone, notes = "", source }) {
  return exclusively(() => {
    const bookings = read();
    const slot = slotsFor({ barberId, day, bookings }).find((entry) => entry.time === time);
    if (!barberById(barberId)?.services.includes(serviceId)) throw new TypeError("That barber does not offer that service.");
    if (!isBookableDay(day) || slot?.state !== "free") throw new SlotUnavailableError(`${time} is no longer free.`);
    const booking = {
      id: crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`,
      barberId, serviceId, day, time,
      name: name.trim(), phone: phone.trim(), notes: notes.trim(),
      source, status: "booked", createdAt: new Date().toISOString(),
    };
    write([...bookings, booking]);
    return booking;
  });
}

export function setStatus(id, status) {
  return exclusively(() => write(read().map((booking) => (booking.id === id ? { ...booking, status } : booking))));
}

export function remove(id) {
  return exclusively(() => write(read().filter((booking) => booking.id !== id)));
}

/** Calls back after any change, including changes made in another tab. */
export function subscribe(listener) {
  listeners.add(listener);
  const onStorage = (event) => (event.key === KEY || event.key === null) && listener();
  addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    removeEventListener("storage", onStorage);
  };
}
