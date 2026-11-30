/**
 * Stripe checkout test against a local stand-in for the Stripe API:
 * server-side prices and tax rate, refusing preview items and over-limit
 * quantities, the hosted-payment redirect, the confirmation page and the
 * signed webhook that notifies the store.
 *
 *   npm run test:stripe        (builds into .next-stripe/)
 */
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { createHmac } from "node:crypto";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const MOCK_PORT = 4020, APP_PORT = 3300;
const MOCK = `http://127.0.0.1:${MOCK_PORT}`, APP = `http://127.0.0.1:${APP_PORT}`;
const SECRET = "whsec_test_secret";

const ENV = {
  ...process.env,
  STRIPE_SECRET_KEY: "sk_test_mock",
  STRIPE_API_BASE: MOCK,
  STRIPE_TAX_RATE_ID: "txr_test_stockton",
  STRIPE_WEBHOOK_SECRET: SECRET,
  ORDERS_WEBHOOK_URL: `${MOCK}/hook`,
  NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: "pk_test_mock",
  NEXT_PUBLIC_SITE_URL: APP,
  NEXT_PUBLIC_SHIPPING_FLAT_RATE: "8.99",
  NEXT_DIST_DIR: ".next-stripe",
  NO_PROXY: "127.0.0.1,localhost",
  no_proxy: "127.0.0.1,localhost",
};

// ---- mock Stripe -----------------------------------------------------------
const state = { sessions: new Map(), created: [], hooks: [], keys: new Map() };
const mock = http.createServer(async (req, res) => {
  let body = "";
  for await (const c of req) body += c;
  const send = (code, obj, headers = {}) => {
    res.writeHead(code, { "content-type": "application/json", ...headers });
    res.end(JSON.stringify(obj));
  };
  const url = new URL(req.url, MOCK);
  if (req.method === "POST" && url.pathname === "/v1/checkout/sessions") {
    if (req.headers.authorization !== "Bearer sk_test_mock") return send(401, { error: { message: "bad key" } });
    const key = req.headers["idempotency-key"];
    if (key && state.keys.has(key)) return send(200, state.sessions.get(state.keys.get(key)));
    const p = new URLSearchParams(body);
    const id = `cs_test_${Math.random().toString(36).slice(2, 12)}`;
    const items = [];
    for (let i = 0; p.has(`line_items[${i}][quantity]`); i++) {
      items.push({ name: p.get(`line_items[${i}][price_data][product_data][name]`), unit: Number(p.get(`line_items[${i}][price_data][unit_amount]`)), qty: Number(p.get(`line_items[${i}][quantity]`)), tax: p.get(`line_items[${i}][tax_rates][0]`), dynTax: p.get(`line_items[${i}][dynamic_tax_rates][0]`) });
    }
    const subtotal = items.reduce((n, i) => n + i.unit * i.qty, 0);
    const shipAmt = Number(p.get("shipping_options[0][shipping_rate_data][fixed_amount][amount]") || 0);
    const ships = p.has("shipping_address_collection[allowed_countries][0]");
    const tax = Math.round(subtotal * 0.09); // mock ships to a CA address
    const shipFields = ships ? { shipping_cost: { amount_total: shipAmt }, shipping_details: { name: "Test Customer", address: { line1: "1 Main St", city: "Stockton", state: "CA", postal_code: "95207" } } } : {};
    const s = {
      ...shipFields, id, url: `${MOCK}/pay/${id}`, status: "open", payment_status: "unpaid", amount_subtotal: subtotal, amount_total: subtotal + tax + shipAmt, total_details: { amount_tax: tax },
      success_url: p.get("success_url"), cancel_url: p.get("cancel_url"), metadata: { summary: p.get("metadata[summary]"), fulfillment: p.get("metadata[fulfillment]") },
      customer_details: { name: "Test Customer", email: "test@example.com", phone: "+12095550147" },
      line_items: { data: items.map((i) => ({ description: i.name, quantity: i.qty, amount_total: i.unit * i.qty })) },
      _params: Object.fromEntries(p), _items: items,
    };
    state.sessions.set(id, s);
    if (key) state.keys.set(key, id);
    state.created.push(s);
    return send(200, s);
  }
  const get = url.pathname.match(/^\/v1\/checkout\/sessions\/(cs_test_\w+)$/);
  if (req.method === "GET" && get) {
    const s = state.sessions.get(get[1]);
    return s ? send(200, s) : send(404, { error: { message: "No such session" } });
  }
  const pay = url.pathname.match(/^\/pay\/(cs_test_\w+)$/);
  if (pay) {
    const s = state.sessions.get(pay[1]);
    s.status = "complete";
    s.payment_status = "paid";
    res.writeHead(302, { location: s.success_url.replace("{CHECKOUT_SESSION_ID}", s.id) });
    return res.end();
  }
  if (url.pathname === "/hook") {
    state.hooks.push(JSON.parse(body));
    return send(200, { ok: true });
  }
  send(404, { error: { message: "not found" } });
});
await new Promise((r) => mock.listen(MOCK_PORT, "127.0.0.1", r));

// ---- harness ---------------------------------------------------------------
let passed = 0;
const failures = [];
async function check(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`  ✓ ${name}`);
  } catch (e) {
    failures.push(name);
    console.log(`  ✗ ${name}\n      ${String(e.message ?? e).split("\n")[0]}`);
  }
}
const expect = (c, m) => {
  if (!c) throw new Error(m);
};
const run = (cmd, args) =>
  new Promise((resolve) => {
    const child = spawn(cmd, args, { cwd: ROOT, env: ENV });
    let out = "";
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (out += d));
    child.on("close", (status) => resolve({ status, out }));
  });
const post = (p, body, headers = {}) => fetch(APP + p, { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": `203.0.113.${Math.floor(Math.random() * 250) + 1}`, ...headers }, body: typeof body === "string" ? body : JSON.stringify(body) });
const ROYALS = { productId: "snap-mlb-kansas-city-royals", colorId: "team", size: "One size", qty: 2 };
const sign = (payload, t = Math.floor(Date.now() / 1000)) => `t=${t},v1=${createHmac("sha256", SECRET).update(`${t}.${payload}`).digest("hex")}`;

let app;
try {
  console.log("Build with Stripe enabled");
  const build = await run("npx", ["next", "build"]);
  if (build.status !== 0) throw new Error(`build failed:\n${build.out.slice(-3000)}`);
  app = spawn("npx", ["next", "start", "-p", String(APP_PORT)], { cwd: ROOT, env: ENV, stdio: "ignore" });
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(APP)).ok) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }

  console.log("Checkout API");
  await check("creates a Stripe Checkout with server prices, quantity and the tax rate", async () => {
    const r = await post("/api/checkout/stripe", { lines: [ROYALS], idempotencyKey: crypto.randomUUID() });
    const d = await r.json();
    expect(r.ok && d.url?.startsWith(`${MOCK}/pay/cs_test_`), `${r.status} ${JSON.stringify(d)}`);
    const s = state.created.at(-1);
    const it = s._items[0];
    expect(it.unit === 3999 && it.qty === 2 && it.tax === "txr_test_stockton" && /Kansas City Royals Classic Snapback/.test(it.name), JSON.stringify(it));
    expect(s.success_url === `${APP}/checkout/success?session_id={CHECKOUT_SESSION_ID}` && s.cancel_url === `${APP}/checkout?canceled=1`, s.success_url);
    expect(s._params["phone_number_collection[enabled]"] === "true" && s._params.mode === "payment", "missing params");
  });
  await check("shipping: US address, flat rate, tax only for California addresses", async () => {
    const out = await post("/api/checkout/stripe", { lines: [ROYALS], fulfillment: "ship", shipState: "NV", idempotencyKey: crypto.randomUUID() });
    expect(out.ok && !state.created.at(-1)._items[0].tax, "out-of-state shipment was taxed");
    expect((await post("/api/checkout/stripe", { lines: [ROYALS], fulfillment: "ship", idempotencyKey: crypto.randomUUID() })).status === 400, "ship without state accepted");
    const r = await post("/api/checkout/stripe", { lines: [ROYALS], fulfillment: "ship", shipState: "CA", idempotencyKey: crypto.randomUUID() });
    expect(r.ok, `status ${r.status}`);
    const s = state.created.at(-1)._params;
    expect(s["shipping_address_collection[allowed_countries][0]"] === "US" && s["shipping_options[0][shipping_rate_data][fixed_amount][amount]"] === "899", JSON.stringify(s));
    const it = state.created.at(-1)._items[0];
    expect(it.tax === "txr_test_stockton", `CA shipment not taxed: ${JSON.stringify(it)}`);
    expect(s["metadata[fulfillment]"] === "ship", "fulfillment missing");
  });
  await check("pickup orders always get the fixed 9% rate and no address form", async () => {
    await post("/api/checkout/stripe", { lines: [ROYALS], fulfillment: "pickup", idempotencyKey: crypto.randomUUID() });
    const s = state.created.at(-1);
    expect(s._items[0].tax === "txr_test_stockton" && !s._params["shipping_address_collection[allowed_countries][0]"], JSON.stringify(s._params));
  });
  await check("a client-sent price is ignored", async () => {
    await post("/api/checkout/stripe", { lines: [{ ...ROYALS, qty: 1, price: 1 }], idempotencyKey: crypto.randomUUID() });
    expect(state.created.at(-1)._items[0].unit === 3999, "price was overridden");
  });
  await check("a retry with the same key doesn't create a second checkout", async () => {
    const key = crypto.randomUUID();
    const n = state.created.length;
    const a = await (await post("/api/checkout/stripe", { lines: [ROYALS], idempotencyKey: key })).json();
    const b = await (await post("/api/checkout/stripe", { lines: [ROYALS], idempotencyKey: key })).json();
    expect(a.id === b.id && state.created.length === n + 1, `${a.id} ${b.id}`);
  });
  await check("preview (sample) products can't be bought", async () => {
    const r = await post("/api/checkout/stripe", { lines: [{ productId: "hw-001", colorId: "x", size: "7", qty: 1 }], idempotencyKey: crypto.randomUUID() });
    expect(r.status === 409, `status ${r.status}`);
  });
  await check("more than the per-order limit is refused", async () => {
    const r = await post("/api/checkout/stripe", { lines: [{ ...ROYALS, qty: 7 }], idempotencyKey: crypto.randomUUID() });
    const d = await r.json();
    expect(r.status === 409 && /Only 6/.test(d.message), `${r.status} ${d.message}`);
  });
  await check("beanies can't be bought until they have a price", async () => {
    const r = await post("/api/checkout/stripe", { lines: [{ productId: "beanie-49ers-striped-pom-knit", colorId: "team", size: "One size", qty: 1 }], idempotencyKey: crypto.randomUUID() });
    expect(r.status === 409, `status ${r.status}`);
  });

  console.log("Webhook");
  await check("an unsigned or wrongly signed webhook is rejected", async () => {
    const payload = JSON.stringify({ type: "checkout.session.completed", data: { object: { payment_status: "paid" } } });
    expect((await post("/api/stripe/webhook", payload)).status === 400, "unsigned accepted");
    expect((await post("/api/stripe/webhook", payload, { "stripe-signature": "t=1,v1=deadbeef" })).status === 400, "bad signature accepted");
  });
  await check("a signed paid-checkout webhook notifies the store with the order", async () => {
    const payload = JSON.stringify({ type: "checkout.session.completed", data: { object: { id: "cs_test_hook", payment_status: "paid", amount_total: 8718, metadata: { summary: "2x Kansas City Royals Classic Snapback (One size)" }, customer_details: { name: "Test Customer", phone: "+12095550147", email: "test@example.com" } } } });
    const r = await post("/api/stripe/webhook", payload, { "stripe-signature": sign(payload) });
    expect(r.ok, `status ${r.status}`);
    const h = state.hooks.at(-1);
    expect(h && /\$87\.18/.test(h.text) && /Royals/.test(h.text) && /Test Customer/.test(h.text), JSON.stringify(h));
  });

  console.log("Browser");
  await check("bag → checkout → Stripe → confirmation page, and the bag is emptied", async () => {
    const b = await chromium.launch();
    const p = await b.newPage();
    await p.goto(`${APP}/snapbacks/kansas-city-royals`, { waitUntil: "networkidle" });
    await p.click('[data-testid="add-to-bag"] button:has-text("Add to bag")');
    await p.goto(`${APP}/checkout`, { waitUntil: "networkidle" });
    expect((await p.textContent('[data-testid="subtotal"]')).includes("39.99"), "subtotal");
    expect((await p.textContent("main")).includes("Test mode"), "test mode note missing");
    await Promise.all([p.waitForURL(/\/checkout\/success\?session_id=cs_test_/), p.click('[data-testid="pay"]')]);
    await p.waitForSelector('[data-testid="success-title"]');
    const t = await p.textContent("main");
    expect(/You're all set, Test/.test(t) && /Kansas City Royals Classic Snapback/.test(t) && /\$43\.59/.test(t), t.slice(0, 300));
    await p.waitForFunction(() => !document.querySelector('header button[aria-label^="Cart"] span'));
    await b.close();
  });
  await check("browser: choosing shipping shows the address and shipping cost on the confirmation", async () => {
    const b = await chromium.launch();
    const p = await b.newPage();
    await p.goto(`${APP}/snapbacks/new-york-yankees`, { waitUntil: "networkidle" });
    await p.click('[data-testid="add-to-bag"] button:has-text("Add to bag")');
    await p.goto(`${APP}/checkout`, { waitUntil: "networkidle" });
    await p.locator('[data-testid="fulfillment"] input[value="ship"]').check();
    await p.selectOption('[data-testid="ship-state"]', "CA");
    expect((await p.textContent("aside")).includes("$48.98"), "before-tax total with shipping");
    await Promise.all([p.waitForURL(/\/checkout\/success/), p.click('[data-testid="pay"]')]);
    const t = await p.textContent('[data-testid="ship-to"]');
    expect(/1 Main St/.test(t) && /Stockton CA 95207/.test(t), t);
    expect((await p.textContent("main")).includes("$8.99"), "shipping line missing");
    await b.close();
  });
  await check("the shop lists the store's real hats, not samples", async () => {
    const b = await chromium.launch();
    const p = await b.newPage();
    await p.goto(`${APP}/shop`, { waitUntil: "networkidle" });
    await p.waitForSelector("#results article h3");
    const total = parseInt(await p.locator("#results p[aria-live]").textContent());
    const names = await p.locator("#results article h3").allTextContents();
    const html = await p.content();
    expect(total === 59 + 48, `expected 107 products, got ${total}`);
    expect(names.every((n) => /Classic Snapback|Knit|Beanie/.test(n)), `unexpected: ${names.slice(0, 5)}`);
    expect(!html.includes("Preview catalog") && !html.includes(">Illustration<"), "sample/preview text shown");
    await p.goto(`${APP}/product/kansas-city-royals`, { waitUntil: "networkidle" });
    expect(p.url().endsWith("/snapbacks/kansas-city-royals"), `no redirect: ${p.url()}`);
    await b.close();
  });
  await check("a fake session id doesn't show a confirmation", async () => {
    const html = await (await fetch(`${APP}/checkout/success?session_id=cs_test_nope`)).text();
    expect(html.includes("couldn&#x27;t confirm") || html.includes("couldn't confirm"), "fake session confirmed");
  });
} finally {
  app?.kill();
  mock.close();
}
console.log(`\n${passed} passed, ${failures.length} failed`);
process.exit(failures.length ? 1 : 0);
