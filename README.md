# Subnet &amp; VLSM Calculator

An IPv4 subnet calculator, VLSM planner and equal-split tool that runs entirely in the
browser. No backend, no build step, no dependencies — and nothing you type leaves your
machine.

**[Live tool](https://shinso56.github.io/subnet-calc/)** · by [Khan Kassim Iddy](https://shinso56.github.io)

---

## Why

Most subnet calculators online give you a network address and stop. The part that
actually takes time on a job is **VLSM planning** — carving one block into subnets of
different sizes without overlapping, without stranding address space, and without
hand-checking every boundary.

This does that, shows the leftover space, and tells you which addresses were wasted.

---

## What it does

**Subnet** — enter an address with a prefix or a dotted mask and get the network and
broadcast addresses, usable host range, wildcard mask, class, scope, and the address
in binary split at the prefix boundary so the network and host bits are visible.

It also warns you about the cases people trip on: that the address you entered *is* the
network or broadcast address, that a `/31` has no broadcast under RFC 3021, and that a
`/32` is a host route rather than a subnet.

**VLSM planner** — give it a base block and a list of subnets with host counts. It
allocates largest first, which is what keeps every block aligned to its own natural
boundary, and reports utilisation, the next free address, and spare capacity per subnet.

**Equal split** — divide a block into equal subnets at any longer prefix.

**Reference** — every prefix from `/0` to `/32` with mask, wildcard, address count and
usable hosts, plus the reserved ranges and their RFCs.

---

## Running it

```bash
git clone https://github.com/Shinso56/subnet-calc.git
```

Open `index.html`. That is the whole setup — plain `<script>` tags, so opening it
straight from disk works as well as serving it.

---

## Tests

The address maths lives in `js/ip.js` as pure functions with no DOM access, so it can be
checked directly:

```bash
node test/ip.test.js
```

96 assertions, no framework. They cover the cases that are easy to get wrong:

- `/0`, where shifting a 32-bit mask by 32 is taken modulo 32 in JavaScript and silently
  returns the wrong answer unless it is special-cased
- `/31` under RFC 3021 (two usable addresses, no network or broadcast) and `/32`
- Addresses above `128.0.0.0`, where JavaScript's signed 32-bit bitwise operators turn
  results negative without an unsigned coercion
- Non-contiguous masks like `255.0.255.0`, which are rejected rather than accepted
- Zero-padded octets like `010`, which some parsers read as octal
- VLSM allocations: that every block is aligned to its own size, that none overlap, and
  that running out of space is reported rather than silently wrapping

---

## How it is built

```
index.html          markup and the four tabs
css/style.css       design tokens and components
js/ip.js            IPv4 maths — pure, no DOM, testable under Node
js/app.js           reads inputs, draws results
test/ip.test.js     96 assertions
```

Vanilla JavaScript and hand-written CSS. `ip.js` is wrapped so it works both as a browser
global and as a Node module, which is what lets the same file serve the page and the tests.

Every value that reaches the DOM is set with `textContent` rather than `innerHTML`, so
input can never be interpreted as markup.

---

## Licence

MIT.
