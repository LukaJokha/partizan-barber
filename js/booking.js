import { barberById, barbers, serviceById, servicesFor } from "./data.js";
import { el, setFieldError } from "./dom.js";
import {
  addDays, BOOKING_WINDOW_DAYS, firstDayWithSpace, formatDay, isBookableDay, monthWeeks, shopNow, slotsFor, validateContact,
} from "./slots.js";
import * as store from "./store.js";

const $ = (id) => document.getElementById(id);
const panels = { 1: $("step-1"), 2: $("step-2"), 3: $("step-3"), done: $("done") };
const emptyDraft = () => ({ barberId: null, serviceId: null, day: null, time: null });

let draft = emptyDraft();
let step = 1;
let bookings = [];
let shownMonth = shopNow().day;

const showAlert = (message = "") => { $("alert").textContent = message; };

async function refreshBookings() {
  try {
    bookings = await store.list();
  } catch (error) {
    bookings = [];
    showAlert(error.message);
  }
}

function canOpen(target) {
  if (target === 1) return true;
  if (target === 2) return Boolean(draft.serviceId);
  return Boolean(draft.serviceId && draft.time);
}

async function goTo(target, { focus = true, message = "" } = {}) {
  step = target;
  showAlert(message);
  if (target === 2) {
    await refreshBookings();
    const stillGood = draft.day && isBookableDay(draft.day);
    if (!stillGood) draft.day = firstDayWithSpace({ barberId: draft.barberId, bookings });
    shownMonth = draft.day ?? shopNow().day;
  }
  render();
  for (const [name, panel] of Object.entries(panels)) panel.hidden = name !== String(target);
  if (focus) {
    panels[target].querySelector("h3").focus({ preventScroll: true });
    $("panel").scrollIntoView({ block: "start" });
  }
}

function render() {
  $("steps").hidden = step === "done";
  for (const button of $("steps").querySelectorAll("button")) {
    const target = Number(button.dataset.step);
    button.disabled = target !== step && !canOpen(target);
    if (target === step) button.setAttribute("aria-current", "step");
    else button.removeAttribute("aria-current");
  }
  renderTicket();
  if (step === 1) renderChoices();
  if (step === 2) renderWhen();
  if (step === 3) {
    $("review").textContent = `${serviceById(draft.serviceId).name} with ${barberById(draft.barberId).name}, ${formatDay(draft.day)} at ${draft.time}. ${serviceById(draft.serviceId).price} GEL.`;
  }
}

function renderTicket() {
  const service = serviceById(draft.serviceId);
  const rows = [
    ["Barber", barberById(draft.barberId)?.name],
    ["Service", service?.name],
    ["Price", service && `${service.price} GEL`],
    ["Day", draft.day && formatDay(draft.day)],
    ["Time", draft.time],
  ];
  $("ticket").replaceChildren(
    ...rows.map(([label, value]) =>
      el("div", {}, el("dt", {}, label), el("dd", { className: value ? "" : "empty" }, value || "Not chosen yet")),
    ),
  );
}

function choice({ name, value, title, aside, detail, checked, onchange }) {
  return el("label", { className: "choice" },
    el("input", { type: "radio", name, value, checked, required: true, onchange }),
    el("span", {}, el("strong", {}, title), aside && el("strong", {}, aside), el("small", {}, detail)),
  );
}

function renderChoices() {
  $("barbers").replaceChildren(
    ...barbers.map((barber) =>
      choice({
        name: "barber", value: barber.id, title: barber.name, detail: barber.focus, checked: barber.id === draft.barberId,
        onchange: () => {
          const keepsService = barber.services.includes(draft.serviceId);
          draft = { ...draft, barberId: barber.id, serviceId: keepsService ? draft.serviceId : null, time: null };
          renderServices();
          renderTicket();
        },
      }),
    ),
  );
  renderServices();
}

function renderServices() {
  $("services-field").hidden = !draft.barberId;
  $("services").replaceChildren(
    ...servicesFor(draft.barberId).map((service) =>
      choice({
        name: "service", value: service.id, title: service.name, aside: `${service.price} GEL`, detail: service.detail,
        checked: service.id === draft.serviceId,
        onchange: () => { draft.serviceId = service.id; renderTicket(); },
      }),
    ),
  );
}

function renderWhen() {
  const now = shopNow();
  const lastDay = addDays(now.day, BOOKING_WINDOW_DAYS);
  $("month-name").textContent = formatDay(shownMonth, { month: "long", year: "numeric" });
  $("month-prev").disabled = shownMonth.slice(0, 7) <= now.day.slice(0, 7);
  $("month-next").disabled = shownMonth.slice(0, 7) >= lastDay.slice(0, 7);

  const weeks = monthWeeks(shownMonth);
  const open = weeks.flat().filter((day) => day && isBookableDay(day, now));
  const tabStop = open.includes(draft.day) ? draft.day : open[0];
  $("days").replaceChildren(
    ...weeks.map((week) =>
      el("tr", {}, week.map((day) =>
        el("td", {}, day && el("button", {
          type: "button",
          "data-day": day,
          disabled: !open.includes(day),
          tabIndex: day === tabStop ? 0 : -1,
          "aria-pressed": String(day === draft.day),
          "aria-label": formatDay(day),
          onclick: () => chooseDay(day),
        }, String(Number(day.slice(8))))),
      )),
    ),
  );
  renderSlots(now);
}

function renderSlots(now = shopNow()) {
  if (!draft.day) {
    $("slots-legend").textContent = "Time";
    $("slots").replaceChildren(el("p", {}, "No free times in the next 60 days."));
    return;
  }
  const slots = slotsFor({ barberId: draft.barberId, day: draft.day, bookings, now });
  if (slots.find((slot) => slot.time === draft.time)?.state !== "free") draft.time = null;
  $("slots-legend").textContent = formatDay(draft.day, { weekday: "short", day: "numeric", month: "short" });
  $("slots").replaceChildren(
    ...slots.map(({ time, state }) =>
      el("label", { className: "slot" },
        el("input", {
          type: "radio", name: "time", value: time, required: true, disabled: state !== "free", checked: time === draft.time,
          onchange: () => { draft.time = time; render(); $("slots").querySelector(`[value="${time}"]`).focus(); },
        }),
        el("span", {}, el("b", {}, time), state !== "free" && el("small", {}, state === "taken" ? "Taken" : "Past")),
      ),
    ),
  );
}

function chooseDay(day) {
  draft.day = day;
  shownMonth = day;
  showAlert();
  render();
  $("days").querySelector(`[data-day="${day}"]`)?.focus();
}

$("days").addEventListener("keydown", (event) => {
  const from = event.target.dataset?.day;
  const move = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[event.key];
  if (!from || !move) return;
  event.preventDefault();
  const to = addDays(from, move);
  if (!isBookableDay(to)) return;
  if (to.slice(0, 7) !== shownMonth.slice(0, 7)) {
    shownMonth = to;
    renderWhen();
  }
  for (const button of $("days").querySelectorAll("button")) button.tabIndex = button.dataset.day === to ? 0 : -1;
  $("days").querySelector(`[data-day="${to}"]`).focus();
});

function changeMonth(direction, button) {
  const weeks = monthWeeks(shownMonth).flat().filter(Boolean);
  shownMonth = direction > 0 ? addDays(weeks.at(-1), 1) : addDays(weeks[0], -1);
  renderWhen();
  if (button.disabled) $("days").querySelector('[tabindex="0"]')?.focus();
}
$("month-prev").addEventListener("click", (event) => changeMonth(-1, event.currentTarget));
$("month-next").addEventListener("click", (event) => changeMonth(1, event.currentTarget));

$("step-1").addEventListener("submit", (event) => { event.preventDefault(); goTo(2); });
$("step-2").addEventListener("submit", (event) => { event.preventDefault(); goTo(3); });
$("step-3").addEventListener("submit", async (event) => {
  event.preventDefault();
  const contact = { name: $("name").value, phone: $("phone").value, notes: $("notes").value };
  const errors = validateContact(contact);
  const invalid = ["name", "phone"].filter((field) => setFieldError($(field), errors[field]));
  if (invalid.length) return $(invalid[0]).focus();

  $("save").disabled = true;
  try {
    const saved = await store.create({ ...draft, ...contact, source: "website" });
    $("done-text").textContent = `${serviceById(saved.serviceId).name} with ${barberById(saved.barberId).name}, ${formatDay(saved.day)} at ${saved.time}, for ${saved.name}.`;
    $("done-link").href = `schedule.html?day=${saved.day}`;
    event.target.reset();
    await goTo("done");
  } catch (error) {
    if (error instanceof store.SlotUnavailableError) {
      const lost = draft.time;
      draft.time = null;
      await goTo(2, { message: `${lost} was taken while you were booking. Pick another time.` });
    } else {
      showAlert(`Not saved. ${error.message}`);
    }
  } finally {
    $("save").disabled = false;
  }
});

for (const id of ["name", "phone"]) {
  $(id).addEventListener("input", () => $(id).hasAttribute("aria-invalid") && setFieldError($(id), validateContact({ name: $("name").value, phone: $("phone").value })[id]));
}

document.addEventListener("click", (event) => {
  const back = event.target.closest("#panel [data-step]");
  if (back) goTo(Number(back.dataset.step));

  const link = event.target.closest("[data-book]");
  if (link) {
    event.preventDefault();
    const [barberId, serviceId] = link.dataset.book.split(":");
    draft = { ...emptyDraft(), barberId, serviceId };
    goTo(2);
  }
});
$("again").addEventListener("click", () => { draft = emptyDraft(); goTo(1); });

// A change in another tab redraws the open slots.
store.subscribe(async () => {
  if (step !== 2) return;
  const before = draft.time;
  await refreshBookings();
  render();
  if (before && !draft.time) showAlert(`${before} was just taken. Pick another time.`);
});

goTo(1, { focus: false });
