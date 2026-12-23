{
const $ = (id) => document.getElementById(id);
const eur = (n) => "€" + n.toLocaleString("en-GB");

/* Hero: a uniform-price auction. Orders are [price, quantity]. */
const BUYS = [[88, 60], [76, 50], [64, 70], [52, 60], [38, 70], [24, 80]];
const SELLS = [[14, 70], [26, 60], [40, 60], [55, 70], [71, 60], [86, 70]];
const MY_QTY = 50;

// Turn sorted orders into steps: {price, from, to}
function steps(orders) {
  let at = 0;
  return orders.map(([price, qty, mine]) => ({ price, mine, from: at, to: (at += qty) }));
}
const priceAt = (curve, q) => curve.find((s) => q > s.from && q <= s.to)?.price;

function clear(buys, sells) {
  // Volume trades for as long as the next buyer pays at least what the next seller asks.
  const edges = [...new Set([...buys, ...sells].map((s) => s.to))].sort((a, b) => a - b);
  let volume = 0;
  for (const q of edges) {
    const b = priceAt(buys, q), s = priceAt(sells, q);
    if (b === undefined || s === undefined || b < s) break;
    volume = q;
  }
  // Any price in this range supports that volume; take the middle.
  const next = volume + 0.001;
  const high = Math.min(priceAt(buys, volume) ?? 100, priceAt(sells, next) ?? 100);
  const low = Math.max(priceAt(sells, volume) ?? 0, priceAt(buys, next) ?? 0);
  return { volume, price: Math.round((high + low) / 2) };
}

const svg = $("book"), slider = $("bid");
function drawAuction() {
  const bid = +slider.value;
  const buys = steps([...BUYS, [bid, MY_QTY, true]].sort((a, b) => b[0] - a[0]));
  const sells = steps([...SELLS].sort((a, b) => a[0] - b[0]));
  const { volume, price } = clear(buys, sells);
  const mine = buys.find((s) => s.mine);
  const filled = Math.max(0, Math.min(mine.to, volume) - mine.from);

  const w = svg.clientWidth, h = svg.clientHeight, pad = { t: 8, b: 26 };
  const maxQ = Math.max(buys.at(-1).to, sells.at(-1).to);
  const x = (q) => (q / maxQ) * w, y = (p) => h - pad.b - (p / 100) * (h - pad.t - pad.b);
  const path = (c) => c.map((s, i) => `${i ? "V" : "M0 "}${y(s.price)}H${x(s.to)}`).join("");
  const traded = (c) => c.filter((s) => s.from < volume);
  // White area: the value the auction creates, between what buyers offered and sellers asked.
  const upper = traded(buys).map((s) => `${x(s.from)},${y(s.price)} ${x(Math.min(s.to, volume))},${y(s.price)}`).join(" ");
  const lower = traded(sells).reverse().map((s) => `${x(Math.min(s.to, volume))},${y(s.price)} ${x(s.from)},${y(s.price)}`).join(" ");
  svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
  svg.innerHTML = `
    <polygon points="${upper} ${lower}" fill="#fff"/>
    <path d="M0 ${y(price)}H${w}" stroke="#12294d" stroke-width="1.5" stroke-dasharray="3 5"/>
    <path d="${path(sells)}" fill="none" stroke="#12294d" stroke-width="4"/>
    <path d="${path(buys)}" fill="none" stroke="#12294d" stroke-width="4" opacity=".45"/>
    <path d="M${x(mine.from)} ${y(bid)}H${x(mine.to)}" stroke="#c8321f" stroke-width="10"/>
    <circle cx="${x(volume)}" cy="${y(price)}" r="7" fill="#12294d"/>
    <text x="${w}" y="${y(sells.at(-1).price) - 12}" text-anchor="end">Sellers ask</text>
    <text x="${w}" y="${y(buys.at(-1).price) + 24}" text-anchor="end">Buyers offer</text>
    <text x="${w}" y="${y(price) - 10}" text-anchor="end">Clears at €${price}</text>
    <path d="M0 ${h - pad.b}H${w}" stroke="#12294d" stroke-width="1.5"/>
    <text x="0" y="${h - 6}">Quantity</text>`;
  $("bidOut").textContent = "€" + bid;
  $("outcome").textContent = filled === 0
    ? `You offered €${bid} and the price is €${price}. You get nothing.`
    : `You offered €${bid} but pay €${price}, like everyone else.` + (filled < MY_QTY ? " Only part of your order fills." : "");
}
slider.addEventListener("input", drawAuction);
new ResizeObserver(drawAuction).observe(svg);

/* Wallet hold: 500 units at a limit of €80, clearing at €62. */
const WALLET = 100000;
const STATES = [
  { paid: 0, held: 0, msg: "You want 500 units and will pay up to €80 each.", next: "Place the order" },
  { paid: 0, held: 40000, msg: "500 × €80 = €40,000 is reserved, the most this order can cost. The other €60,000 can back more orders.", next: "Run the auction" },
  { paid: 31000, held: 0, msg: "The auction clears at €62, so you pay €31,000. The €9,000 you didn't need is free again straight away.", next: "Start again" },
];
let state = 0;
function drawWallet() {
  const s = STATES[state], parts = { paid: s.paid, held: s.held, free: WALLET - s.paid - s.held };
  for (const [k, v] of Object.entries(parts)) {
    document.querySelector(`#bar .${k}`).style.width = (v / WALLET) * 100 + "%";
    document.querySelector(`#legend .${k} b`).textContent = eur(v);
  }
  $("walletMsg").textContent = s.msg;
  $("walletBtn").textContent = s.next;
}
$("walletBtn").addEventListener("click", () => { state = (state + 1) % STATES.length; drawWallet(); });
drawWallet();

/* Onboarding: 42 days, 9 of them filled. */
$("days").innerHTML = Array.from({ length: 42 }, (_, i) => `<i${i < 9 ? ' class="on"' : ""}></i>`).join("");

/* Clips play once when they come into view, unless the visitor prefers less motion. */
if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
  const seen = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (e.isIntersecting && !e.target.dataset.played) { e.target.dataset.played = "1"; e.target.play().catch(() => {}); }
      else if (!e.isIntersecting) e.target.pause();
    }
  }, { threshold: 0.6 });
  document.querySelectorAll("video").forEach((v) => seen.observe(v));
}
}
