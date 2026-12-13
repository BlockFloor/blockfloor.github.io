// Live figures read straight from Solana. No backend.
(() => {
  const C = window.BFLOOR || {};
  const $ = id => document.getElementById(id);
  const V_TOKEN0 = 1073000000000000n, V_SOL0 = 30000000000n, SUPPLY0 = 1000000000000000n; // pump.fun launch curve (raw units)

  const links = [];
  if (C.MINT) links.push(["Buy on pump.fun", "https://pump.fun/coin/" + C.MINT], ["Solscan", "https://solscan.io/token/" + C.MINT]);
  if (C.X) links.push(["X", C.X]);
  $("links").innerHTML = links.map(([t, u]) => `<a href="${u}" target="_blank" rel="noopener noreferrer">${t}</a>`).join("");
  if (C.ENGINE) $("engine-addr").textContent = C.ENGINE;
  if (C.CREATOR) $("creator-addr").textContent = C.CREATOR;
  if (C.HOLDER) $("holder-addr").textContent = C.HOLDER;
  if (!C.MINT) return;

  $("ca").textContent = C.MINT;
  const copy = $("copy"); copy.hidden = false;
  copy.onclick = () => navigator.clipboard.writeText(C.MINT).then(() => { copy.textContent = "Copied"; setTimeout(() => copy.textContent = "Copy", 1500); });

  const RPCS = [C.RPC, "https://api.mainnet-beta.solana.com", "https://solana-rpc.publicnode.com"].filter((v, i, a) => v && a.indexOf(v) === i);
  const rpc = async (method, params) => {
    let last;
    for (const url of RPCS) {
      try {
        const r = await fetch(url, { method: "POST", cache: "no-store", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) });
        const j = await r.json(); if (j.error) throw new Error(j.error.message); return j.result;
      } catch (e) { last = e; }
    }
    throw last;
  };
  const u64 = (d, o) => { let v = 0n; for (let i = 7; i >= 0; i--) v = (v << 8n) | BigInt(d[o + i]); return v; };
  const fmt = (n, d = 0) => Number(n).toLocaleString("en-US", { maximumFractionDigits: d });

  // Bonding-curve PDA ["bonding-curve", mint] is computed at launch and written to config.js.
  const curvePda = async () => C.CURVE || null;

  async function figures() {
    const mi = await rpc("getAccountInfo", [C.MINT, { encoding: "base64", dataSlice: { offset: 36, length: 8 } }]);
    const sup = u64(Uint8Array.from(atob(mi.value.data[0]), ch => ch.charCodeAt(0)), 0); // SPL mint supply at byte 36
    const burned = SUPPLY0 - sup;
    $("burned").textContent = fmt(Number(burned) / 1e6);
    const curve = await curvePda();
    if (curve) {
      const acc = await rpc("getAccountInfo", [curve, { encoding: "base64" }]);
      const d = Uint8Array.from(atob(acc.value.data[0]), c => c.charCodeAt(0));
      const vT = u64(d, 8), vS = u64(d, 16), complete = d[48] === 1;
      if (!complete) {
        const k = vT * vS, vTf = V_TOKEN0 - burned, vSf = k / vTf;
        const solPerToken = Number(vSf) / Number(vTf) * 1e6 / 1e9;
        $("floor").textContent = solPerToken.toExponential(4) + " SOL";
      } else {
        $("floor").textContent = "see PumpSwap";
      }
    }
  }

  async function feed() {
    if (!C.ENGINE) return;
    const sigs = await rpc("getSignaturesForAddress", [C.ENGINE, { limit: 200 }]);
    const now = Date.now() / 1000;
    const burns = sigs.filter(s => !s.err && s.memo && s.memo.includes("Block Floor burn | Bitcoin block"));
    $("burns24").textContent = burns.filter(s => now - s.blockTime < 86400).length;
    if (burns[0]) {
      const h = burns[0].memo.match(/Bitcoin block (\d+)/)[1];
      $("lastblock").textContent = "#" + fmt(h);
      $("lastblock-src").innerHTML = `<a href="https://solscan.io/tx/${burns[0].signature}" target="_blank" rel="noopener noreferrer">view transaction</a>`;
    }
    $("feed").innerHTML = burns.slice(0, 30).map(s => {
      const h = s.memo.match(/Bitcoin block (\d+)/)[1];
      const t = new Date(s.blockTime * 1000).toISOString().slice(11, 16) + " UTC";
      return `<li><span>Bitcoin block #${fmt(h)}</span><span>${t}</span><a href="https://solscan.io/tx/${s.signature}" target="_blank" rel="noopener noreferrer">tx</a></li>`;
    }).join("");
  }

  const run = () => Promise.allSettled([figures(), feed()]).then(r => {
    const t = new Date().toLocaleTimeString();
    $("live-note").textContent = r.some(x => x.status === "rejected") ? `Some figures could not be loaded (retrying every 30 seconds). Last attempt ${t}.` : `Live from Solana · updated ${t} · refreshes every 30 seconds`;
  });
  run(); setInterval(run, 30000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) run(); });
})();
