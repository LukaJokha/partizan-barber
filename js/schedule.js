import { barberById, barbers, serviceById, servicesFor } from "./data.js";
import { el, setFieldError } from "./dom.js";
import { addDays, formatDay, isBookableDay, isDay, shopNow, slotsFor, validateContact } from "./slots.js";
import * as store from "./store.js";

const $ = (id) => document.getElementById(id);
const requested = new URLSearchParams(location.search).get("day");
let day = isDay(requested) ? requested : shopNow().day;
let bookings = [];

const showAlert = (message = "") => { $("alert").textContent = message; };
const announce = (message) => { $("status").textContent = message; };
const describe = (b) => `${b.name}, ${serviceById(b.serviceId)?.name ?? "service"} at ${b.time} with ${barberById(b.barberId)?.name ?? "barber"}`;

async function load() {
  try {
    bookings = await store.list();
  } catch (error) {
    bookings = [];
    showAlert(error.message);
  }
  render();
}

function showDay(next) {
  if (!isDay(next)) return;
  day = next;
  history.replaceState(null, "", `?day=${day}`);
  showAlert();
  render();
}

function render() {
  const today = shopNow().day;
  $("day-title").textContent = formatDay(day);
  $("day-input").value = day;
  $("day-today").disabled = day === today;

  const counts = new Map();
  for (const booking of bookings) if (booking.day >= today) counts.set(booking.day, (counts.get(booking.day) ?? 0) + 1);
  $("busy").hidden = counts.size === 0;
  $("busy").replaceChildren(
    el("span", {}, "Days with bookings:"),
    ...[...counts].sort().slice(0, 10).map(([value, count]) =>
      el("button", { type: "button", "aria-pressed": String(value === day), "data-day": value }, `${formatDay(value, { weekday: "short", day: "numeric", month: "short" })} (${count})`),
    ),
  );

  $("board").replaceChildren(...barbers.map(renderColumn));
  renderForm();
}

function renderColumn(barber) {
  const canAdd = isBookableDay(day);
  return el("section", { className: "column", "aria-labelledby": `col-${barber.id}` },
    el("h2", { id: `col-${barber.id}` }, barber.name),
    el("ol", {}, slotsFor({ barberId: barber.id, day, bookings }).map(({ time, state }) => {
      if (state === "taken") {
        const booking = bookings.find((b) => b.barberId === barber.id && b.day === day && b.time === time);
        return el("li", {}, renderBooking(booking));
      }
      if (state === "past" || !canAdd) return el("li", {}, el("p", { className: "past" }, time));
      return el("li", {}, el("button", {
        type: "button", className: "free", "aria-label": `Add a phone booking with ${barber.name} at ${time}`,
        onclick: () => {
          $("p-barber").value = barber.id;
          renderForm();
          $("p-time").value = time;
          $("p-service").focus();
        },
      }, time, el("span", {}, "Add")));
    })),
  );
}

function renderBooking(booking) {
  const done = booking.status === "completed";
  return el("article", { className: `booking ${done ? "completed" : ""}`, "data-id": booking.id },
    el("h3", {}, `${booking.time} ${booking.name}`),
    el("p", {}, serviceById(booking.serviceId)?.name ?? "Unknown service"),
    el("p", {}, `${booking.phone}${booking.source === "phone" ? ", booked by phone" : ""}`),
    booking.notes && el("p", { className: "notes" }, booking.notes),
    done && el("p", {}, el("strong", {}, "Completed")),
    el("div", { className: "tools" },
      !done && el("button", {
        type: "button", "aria-label": `Mark complete: ${describe(booking)}`,
        onclick: () => change(() => store.setStatus(booking.id, "completed"), `Completed: ${describe(booking)}`, booking.id),
      }, "Mark complete"),
      el("button", { type: "button", "aria-label": `Delete: ${describe(booking)}`, "data-delete": "", onclick: () => askToDelete(booking) }, "Delete"),
    ),
  );
}

async function change(task, message, focusId) {
  showAlert();
  try {
    await task();
    await load();
    announce(message);
    (document.querySelector(`[data-id="${focusId}"] [data-delete]`) ?? $("day-input")).focus();
  } catch (error) {
    showAlert(`Not saved. ${error.message}`);
  }
}

function askToDelete(booking) {
  const dialog = $("confirm");
  $("confirm-text").textContent = `${describe(booking)}. This cannot be undone.`;
  dialog.returnValue = "";
  dialog.onclose = () => {
    if (dialog.returnValue === "delete") change(() => store.remove(booking.id), `Deleted: ${describe(booking)}`);
  };
  dialog.showModal();
}

const option = (value, label) => el("option", { value }, label);

function renderForm() {
  const barberSelect = $("p-barber");
  if (!barberSelect.options.length) barberSelect.replaceChildren(...barbers.map((b) => option(b.id, b.name)));
  const barberId = barberSelect.value;
  const keep = { service: $("p-service").value, time: $("p-time").value };
  $("p-service").replaceChildren(...servicesFor(barberId).map((s) => option(s.id, `${s.name}, ${s.price} GEL`)));
  if (servicesFor(barberId).some((s) => s.id === keep.service)) $("p-service").value = keep.service;

  const free = isBookableDay(day) ? slotsFor({ barberId, day, bookings }).filter((slot) => slot.state === "free") : [];
  $("p-time").replaceChildren(option("", free.length ? "Choose a time" : "No free times"), ...free.map((slot) => option(slot.time, slot.time)));
  if (free.some((slot) => slot.time === keep.time)) $("p-time").value = keep.time;
  $("phone-day").textContent = isBookableDay(day) ? `For ${formatDay(day)}.` : "This day is outside the booking window.";
}

$("p-barber").addEventListener("change", renderForm);
$("phone-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const contact = { name: $("p-name").value, phone: $("p-phone").value, notes: $("p-notes").value };
  const errors = validateContact(contact);
  if (!$("p-time").value) errors.time = "Choose a free time.";
  const invalid = ["time", "name", "phone"].filter((field) => setFieldError($(`p-${field}`), errors[field]));
  if (invalid.length) return $(`p-${invalid[0]}`).focus();

  showAlert();
  try {
    const saved = await store.create({
      ...contact, day, barberId: $("p-barber").value, serviceId: $("p-service").value, time: $("p-time").value, source: "phone",
    });
    for (const id of ["p-name", "p-phone", "p-notes", "p-time"]) $(id).value = "";
    await load();
    announce(`Added: ${describe(saved)}`);
    $("p-barber").focus();
  } catch (error) {
    await load();
    showAlert(`Not saved. ${error.message}`);
  }
});

$("day-prev").addEventListener("click", () => showDay(addDays(day, -1)));
$("day-next").addEventListener("click", () => showDay(addDays(day, 1)));
$("day-today").addEventListener("click", () => { showDay(shopNow().day); $("day-input").focus(); });
$("day-input").addEventListener("change", (event) => showDay(event.target.value));
$("busy").addEventListener("click", (event) => {
  const value = event.target.closest("button")?.dataset.day;
  if (!value) return;
  showDay(value);
  $("busy").querySelector(`[data-day="${value}"]`)?.focus();
});

store.subscribe(load);
load();
