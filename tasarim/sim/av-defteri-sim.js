/* AV DEFTERİ TEMPO SİMÜLASYONU
   400 oyuncu x 120 gün, gerçek seansBaliklari ve avDefteriDerle ile.
   Çalıştır: node tasarim/sim/av-defteri-sim.js
   Eşikler (ROTA_KATMAN_ESIK, EGE_ROTA) yalnız bu çıktıya bakılarak ayarlanır. */
const fs = require("fs"), path = require("path");
const { JSDOM, VirtualConsole } = require("../../kertik-android/test/node_modules/jsdom");

const HTML = path.join(__dirname, "../../kertik-android/app/src/main/assets/index.html");
const OYUNCU = 400, GUN = 120, HEDEFLER = [13, 20, 26];
const PROFILLER = [
  { ad: "Hafif", seans: [1, 1], dk: [25, 45], gunOrani: 0.70 },
  { ad: "Orta",  seans: [2, 2], dk: [30, 70], gunOrani: 0.85 },
  { ad: "Yoğun", seans: [3, 3], dk: [45, 110], gunOrani: 0.95 }
];

function sahteCtx() {
  const c = { canvas: null, globalAlpha: 1, globalCompositeOperation: "source-over", strokeStyle: "", fillStyle: "", lineWidth: 1, lineCap: "", lineJoin: "" };
  for (const k of ["beginPath", "moveTo", "lineTo", "stroke", "fill", "fillRect", "clearRect", "setTransform", "drawImage", "putImageData", "closePath", "arc", "ellipse", "save", "restore", "translate", "rotate", "scale", "setLineDash", "quadraticCurveTo", "bezierCurveTo", "arcTo", "clip", "rect", "roundRect", "fillText", "strokeText", "strokeRect", "resetTransform", "getLineDash"]) c[k] = () => {};
  c.measureText = t => ({ width: String(t).length * 6 });
  c.createImageData = (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
  const grad = { addColorStop() {} };
  c.createRadialGradient = () => grad; c.createLinearGradient = () => grad;
  return c;
}
function kur() {
  const vc = new VirtualConsole(); vc.on("jsdomError", e => { if (!/^Not implemented/.test(String(e.message))) console.error("sayfa hatası:", String(e.message).slice(0, 200)); });
  /* Uygulama koduna dokunmadan: yalnız bellekte, kovanın dış kapısına sabitler eklenir. */
  const kaynak = fs.readFileSync(HTML, "utf8").replace("window.kertikKova = { balikBoyCm, avDefteriDerle, kovaIcerigi };",
    "window.kertikKova = { balikBoyCm, avDefteriDerle, kovaIcerigi, seansBaliklari, nadirlikHavuzundanSec, BALIK_TURLERI, BALIK_BOY_ARALIK, ROTA_KATMAN_ESIK, EGE_ROTA };");
  const dom = new JSDOM(kaynak, {
    runScripts: "dangerously", pretendToBeVisual: true, virtualConsole: vc, url: "http://localhost/",
    beforeParse(w) {
      if (!w.structuredClone) w.structuredClone = o => JSON.parse(JSON.stringify(o));
      w.HTMLCanvasElement.prototype.getContext = function () { const c = sahteCtx(); c.canvas = this; return c; };
      w.HTMLCanvasElement.prototype.toDataURL = () => "data:image/png;base64,";
    }
  });
  return new Promise(res => setTimeout(() => res(dom.window), 400));
}

function rng(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const DILIM = [[5, 8.5], [8.5, 12], [12, 16.5], [16.5, 20], [20, 29]];   // gece 20:00 - 05:00
const DK = 60000;

function oyuncuSeanslari(p, i) {
  const r = rng(1000 + i * 7919 + p.ad.length * 31);
  const liste = [];
  const temel = new Date(2026, 0, 5, 0, 0, 0).getTime();
  for (let g = 0; g < GUN; g++) {
    if (r() >= p.gunOrani) continue;
    const n = p.seans[0] + Math.floor(r() * (p.seans[1] - p.seans[0] + 1));
    const bas = [];
    for (let k = 0; k < n; k++) { const d = DILIM[Math.floor(r() * 5)]; bas.push((d[0] + r() * (d[1] - d[0])) * 60); }
    bas.sort((a, b) => a - b);
    let onceki = -1e9;
    for (let k = 0; k < n; k++) {
      const dk = p.dk[0] + Math.round(r() * (p.dk[1] - p.dk[0]));
      const b = Math.max(bas[k], onceki + 15);
      onceki = b + dk;
      liste.push({ gun: g + 1, id: "p" + i + "-g" + g + "-" + k, bas: temel + g * 86400000 + b * DK, dk });
    }
  }
  return liste;
}

(async () => {
  const w = await kur();
  /* Deneme için: SIM_ESIK="nadir,destansi,efsanevi" eşikleri yalnız bu koşuda değiştirir (dosyaya yazmaz). */
  if (process.env.SIM_ESIK) { const [n, d, e] = process.env.SIM_ESIK.split(",").map(Number); Object.assign(w.kertikKova.ROTA_KATMAN_ESIK, { nadir: n, destansi: d, efsanevi: e }); }
  const kos = w.eval(`(function (liste, hedefler) {
    const K = window.kertikKova;
    /* Tüm seanslar baştan listede durur: rota sayacı yalnız kendinden ÖNCEKİ seansları sayar,
       böylece önbellek bir kez kurulur ve sonuç artımlı eklemeyle birebir aynıdır. */
    const tum = liste.map(x => ({ id: x.id, startedAt: x.bas, endedAt: x.bas + x.dk * 60000, dayKey: "", note: "", mode: "stopwatch", target: 0,
      events: [{ type: "start", at: x.bas }, { type: "end", at: x.bas + x.dk * 60000 }], awayMs: 0, unconfirmedOk: false, edited: false, editedAt: x.bas }));
    const gor = new Set(), gun = {};
    S.sessions = tum;
    liste.forEach((x, i) => {
      for (const b of K.seansBaliklari(tum[i])) gor.add(b.kod);
      for (const h of hedefler) if (gor.size >= h && gun[h] === undefined) gun[h] = x.gun;
    });
    const d = K.avDefteriDerle(tum);
    return { gun, tur: d.acilanTur, toplamTur: d.toplamTur, tutarli: d.acilanTur === gor.size };
  })`);
  /* Medyan ve p90 TÜM oyuncular üzerinden: hedefe 120 günde varamayan oyuncu sonsuz sayılır. */
  const med = (a, q) => { const hepsi = a.slice().sort((x, y) => x - y); while (hepsi.length < OYUNCU) hepsi.push(Infinity); const v = hepsi[Math.min(OYUNCU - 1, Math.floor(q * OYUNCU))]; return v === Infinity ? ">120" : v; };
  const sonuc = {};
  let tutarsiz = 0;
  const t0 = Date.now();
  for (const p of PROFILLER) {
    const gunler = { 13: [], 20: [], 26: [] }; let yok = 0;
    for (let i = 0; i < OYUNCU; i++) {
      const r = kos(oyuncuSeanslari(p, i), HEDEFLER);
      if (!r.tutarli) tutarsiz++;
      for (const h of HEDEFLER) if (r.gun[h] !== undefined) gunler[h].push(r.gun[h]);
      if (r.gun[26] === undefined) yok++;
    }
    sonuc[p.ad] = { gunler, yokPct: 100 * yok / OYUNCU };
  }
  console.log("Av defteri tempo simülasyonu: " + OYUNCU + " oyuncu x " + GUN + " gün, " + w.kertikKova.BALIK_TURLERI.length + " tür (" + Math.round((Date.now() - t0) / 1000) + " sn)");
  console.log("Eşikler: " + JSON.stringify(w.kertikKova.ROTA_KATMAN_ESIK) + "  rota: " + w.kertikKova.EGE_ROTA.map(x => x.esik).join(","));
  console.log("profil  | 13/26 med  p90 | 20/26 med  p90 | 26/26 med  p90 | 120 günde 26/26 yapamayan");
  for (const p of PROFILLER) {
    const s = sonuc[p.ad], g = s.gunler;
    const f = v => String(v).padStart(4);
    console.log(p.ad.padEnd(7) + " |     " + f(med(g[13], 0.5)) + " " + f(med(g[13], 0.9)) + " |     " + f(med(g[20], 0.5)) + " " + f(med(g[20], 0.9)) + " |     " + f(med(g[26], 0.5)) + " " + f(med(g[26], 0.9)) + " | %" + s.yokPct.toFixed(1));
  }
  console.log("defter tutarlılığı (avDefteriDerle == seans toplamı): " + (tutarsiz === 0 ? "TAMAM" : tutarsiz + " oyuncuda fark"));
  process.exit(0);
})();
