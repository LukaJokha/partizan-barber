# Partizan

An independent website concept for a Tbilisi barbershop, with a working booking demo and a day schedule. It is not the shop's official website and the shop does not use it.

**This is a demo.** Bookings are saved in the visitor's own browser. No shop receives them. Barbers, services and prices are sample content.

## Run it

There is no build step and no dependency to install. The pages use JavaScript modules, so serve the folder instead of opening the file:

```sh
python -m http.server 8000
```

Then open <http://localhost:8000>. GitHub Pages can serve the repository root as it is.

Run the tests with `npm test` (Node 20 or newer).

## What is where

| File | Purpose |
| :--- | :--- |
| `index.html` | Price list, booking, about |
| `schedule.html` | One day across all barbers, plus phone bookings |
| `js/slots.js` | Date, slot and contact rules, with no DOM or storage |
| `js/store.js` | The only code that reads or writes bookings |
| `js/data.js` | Barbers, services and prices |
| `js/booking.js`, `js/schedule.js` | The two interfaces |
| `test/slots.test.js` | Tests for the rules, and a check that the printed prices match the data |

## How booking works

1. Pick a barber and one of the services that barber offers. A name in the price list skips this step.
2. Pick a day in the next 60 days and a free hour between 10:00 and 22:00.
3. Leave a name and phone number, then save.

Days are plain `YYYY-MM-DD` strings in Tbilisi time, so a visitor's time zone cannot move a booking. The slot is checked again at the moment of saving. The page reports success only after the save has worked.

## Before real use

- Replace the functions in `js/store.js` with calls to a server. The server must check slots itself.
- Put `schedule.html` behind sign-in, and do not expose customer details to the public booking page.
- Every service takes one hour. Longer treatments would need durations.

## Credits

Photos: Unsplash, recoloured. Type: League Gothic and Instrument Sans, both under the SIL Open Font License (see `fonts/`).
