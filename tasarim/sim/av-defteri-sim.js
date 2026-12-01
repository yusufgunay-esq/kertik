/* AV DEFTERİ TEMPO SİMÜLASYONU
   400 oyuncu x 120 gün, gerçek seansBaliklari ve avDefteriDerle ile.
   Çalıştır: node tasarim/sim/av-defteri-sim.js
   Eşikler (ROTA_KATMAN_ESIK, EGE_ROTA) yalnız bu çıktıya bakılarak ayarlanır. */
const fs = require("fs"), path = require("path");
const { JSDOM, VirtualConsole } = require("../../kertik-android/test/node_modules/jsdom");

const HTML = path.join(__dirname, "../../kertik-android/app/src/main/assets/index.html");
const OYUNCU = 400, GUN = 120, HEDEFLER = [13, 20, 26];
/* pomo: Pomodoro oranı (hedef 25/50, %85 tutulur). uzun: 130-170 dk seans oranı (Sabır Orfozu, Fener Kâtibi
   yolu; bu oran masal simülasyonuyla birlikte eklendi, aksi halde 110 dk tavanlı profiller Fener'e hiç varamaz). */
const PROFILLER = [
  { ad: "Hafif", seans: [1, 1], dk: [25, 45], gunOrani: 0.70, pomo: 0, uzun: 0 },
  { ad: "Orta",  seans: [2, 2], dk: [30, 70], gunOrani: 0.85, pomo: 0.30, uzun: 0.10 },
  { ad: "Yoğun", seans: [3, 3], dk: [45, 110], gunOrani: 0.95, pomo: 0.30, uzun: 0.10 }
];
const MASAL_HEDEF_GUN = [30, 60, 120];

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
    "window.kertikKova = { balikBoyCm, avDefteriDerle, kovaIcerigi, seansBaliklari, nadirlikHavuzundanSec, BALIK_TURLERI, BALIK_BOY_ARALIK, ROTA_KATMAN_ESIK, EGE_ROTA, MASAL_TURLERI, MASAL_P };");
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
const DK = 60000;
/* Başlangıç saati: %10 05-08, %10 22-04, kalan %80 08-22 (akşam 18-22 dahil). */
function basSaat(r) {
  const x = r();
  if (x < 0.10) return 5 + r() * 3;
  if (x < 0.20) return 22 + r() * 6;
  return 8 + r() * 14;
}

function oyuncuSeanslari(p, i) {
  const r = rng(1000 + i * 7919 + p.ad.length * 31);
  const liste = [];
  const temel = new Date(2026, 0, 5, 0, 0, 0).getTime();
  for (let g = 0; g < GUN; g++) {
    if (r() >= p.gunOrani) continue;
    const n = p.seans[0] + Math.floor(r() * (p.seans[1] - p.seans[0] + 1));
    const bas = [];
    for (let k = 0; k < n; k++) bas.push(basSaat(r) * 60);
    bas.sort((a, b) => a - b);
    let onceki = -1e9;
    for (let k = 0; k < n; k++) {
      let dk = p.dk[0] + Math.round(r() * (p.dk[1] - p.dk[0]));
      let pomo = 0, hedef = 0, tutuldu = false;
      if (r() < p.pomo) {
        pomo = 1; hedef = r() < 0.5 ? 25 : 50; tutuldu = r() < 0.85;
        dk = tutuldu ? hedef + Math.round(r() * 20) : 8 + Math.round(r() * (hedef - 9));
      } else if (r() < p.uzun) dk = 130 + Math.round(r() * 40);
      const gorevli = r() < 0.5;
      /* Mola: seansların %60'ında en az bir; %70'i zamanında (hak + 2 dk içinde). Hak = hedef/5 (en az 3) ya da net/5. */
      let molalar = [];
      if (r() < 0.60) {
        const adet = dk >= 100 && r() < 0.4 ? 2 : 1;
        const hak = Math.max(3, Math.round(Math.max(5, pomo ? hedef : dk) / 5));
        for (let m = 0; m < adet; m++) {
          const zaman = r() < 0.70;
          molalar.push(zaman ? Math.max(2, hak - 1 + Math.round(r() * 3)) : hak + 3 + Math.round(r() * 12));
        }
      }
      if (tutuldu) dk += molalar.reduce((a, c) => a + c, 0);   // tutulan pomodoroda net odak hedefe ulaşır
      const b = Math.max(bas[k], onceki + 15);
      onceki = b + dk;
      liste.push({ gun: g + 1, id: "p" + i + "-g" + g + "-" + k, bas: temel + g * 86400000 + b * DK, dk, pomo, hedef, gorevli, molalar, bolme: molalar.map(() => 0.15 + r() * 0.7) });
    }
  }
  return liste;
}

(async () => {
  const w = await kur();
  /* Deneme için: SIM_ESIK="nadir,destansi,efsanevi" eşikleri yalnız bu koşuda değiştirir (dosyaya yazmaz). */
  if (process.env.SIM_ESIK) { const [n, d, e] = process.env.SIM_ESIK.split(",").map(Number); Object.assign(w.kertikKova.ROTA_KATMAN_ESIK, { nadir: n, destansi: d, efsanevi: e }); }
  /* Deneme için: SIM_P="yeni,tekrar,fenerTekrar" masal olasılıklarını yalnız bu koşuda değiştirir. */
  if (process.env.SIM_P) { const [y, t, f] = process.env.SIM_P.split(",").map(Number); Object.assign(w.kertikKova.MASAL_P, { yeni: y, tekrar: t, fenerTekrar: f }); }
  const kos = w.eval(`(function (liste, hedefler, masalGunleri) {
    const K = window.kertikKova;
    /* Tüm seanslar baştan listede durur: rota sayacı yalnız kendinden ÖNCEKİ seansları sayar,
       böylece önbellek bir kez kurulur ve sonuç artımlı eklemeyle birebir aynıdır. */
    const tum = liste.map(x => {
      const ev = [{ type: "start", at: x.bas }];
      const topMola = x.molalar.reduce((a, c) => a + c, 0);
      let onceki = 0;
      x.molalar.forEach((d, m) => {
        const bs = x.bas + (x.bolme[m] * (x.dk - topMola) + onceki) * 60000;
        ev.push({ type: "break_start", at: bs }, { type: "break_end", at: bs + d * 60000 });
        onceki += d;
      });
      ev.push({ type: "end", at: x.bas + x.dk * 60000 });
      return { id: x.id, startedAt: x.bas, endedAt: x.bas + x.dk * 60000, dayKey: "", note: "", mode: x.pomo ? "pomodoro" : "stopwatch", target: x.pomo ? x.hedef : 0,
        taskId: x.gorevli ? "g1" : null, isler: [{ taskId: x.gorevli ? "g1" : null, at: x.bas }],
        events: ev, awayMs: 0, unconfirmedOk: false, edited: false, editedAt: x.bas };
    });
    const gor = new Set(), masal = new Set(), gun = {}, sayi = {};
    let ilkMasal, fener, ozKod = {};
    S.sessions = tum;
    liste.forEach((x, i) => {
      for (const b of K.seansBaliklari(tum[i])) {
        if (b.nadirlik === "masal") { masal.add(b.kod); ozKod[b.kod] = 1; if (ilkMasal === undefined) ilkMasal = x.gun; if (b.kod === "fener_katibi" && fener === undefined) fener = x.gun; }
        else gor.add(b.kod);
      }
      for (const h of hedefler) if (gor.size >= h && gun[h] === undefined) gun[h] = x.gun;
      for (const g of masalGunleri) if (x.gun <= g) sayi[g] = masal.size;
    });
    for (const g of masalGunleri) if (sayi[g] === undefined) sayi[g] = 0;
    const d = K.avDefteriDerle(tum);
    return { gun, tur: d.acilanTur, toplamTur: d.toplamTur, tutarli: d.acilanTur === gor.size && d.acilanMasal === masal.size, ilkMasal, fener, sayi, ozKod };
  })`);
  /* Medyan ve p90 TÜM oyuncular üzerinden: hedefe 120 günde varamayan oyuncu sonsuz sayılır. */
  const med = (a, q) => { const hepsi = a.slice().sort((x, y) => x - y); while (hepsi.length < OYUNCU) hepsi.push(Infinity); const v = hepsi[Math.min(OYUNCU - 1, Math.floor(q * OYUNCU))]; return v === Infinity ? ">120" : v; };
  const sonuc = {};
  let tutarsiz = 0;
  const t0 = Date.now();
  for (const p of PROFILLER) {
    const gunler = { 13: [], 20: [], 26: [] }; let yok = 0;
    const ilk = [], f120 = [], sayilar = { 30: [], 60: [], 120: [] }, ozet = {};
    for (let i = 0; i < OYUNCU; i++) {
      const r = kos(oyuncuSeanslari(p, i), HEDEFLER, MASAL_HEDEF_GUN);
      if (r.ilkMasal !== undefined) ilk.push(r.ilkMasal);
      if (r.fener !== undefined) f120.push(r.fener);
      for (const g of MASAL_HEDEF_GUN) sayilar[g].push(r.sayi[g]);
      for (const k of Object.keys(r.ozKod)) ozet[k] = (ozet[k] || 0) + 1;
      if (!r.tutarli) tutarsiz++;
      for (const h of HEDEFLER) if (r.gun[h] !== undefined) gunler[h].push(r.gun[h]);
      if (r.gun[26] === undefined) yok++;
    }
    sonuc[p.ad] = { gunler, yokPct: 100 * yok / OYUNCU, ilk, f120, sayilar, ozet };
  }
  console.log("Av defteri tempo simülasyonu: " + OYUNCU + " oyuncu x " + GUN + " gün, " + w.kertikKova.BALIK_TURLERI.length + " tür (" + Math.round((Date.now() - t0) / 1000) + " sn)");
  console.log("Eşikler: " + JSON.stringify(w.kertikKova.ROTA_KATMAN_ESIK) + "  rota: " + w.kertikKova.EGE_ROTA.map(x => x.esik).join(","));
  console.log("profil  | 13/26 med  p90 | 20/26 med  p90 | 26/26 med  p90 | 120 günde 26/26 yapamayan");
  for (const p of PROFILLER) {
    const s = sonuc[p.ad], g = s.gunler;
    const f = v => String(v).padStart(4);
    console.log(p.ad.padEnd(7) + " |     " + f(med(g[13], 0.5)) + " " + f(med(g[13], 0.9)) + " |     " + f(med(g[20], 0.5)) + " " + f(med(g[20], 0.9)) + " |     " + f(med(g[26], 0.5)) + " " + f(med(g[26], 0.9)) + " | %" + s.yokPct.toFixed(1));
  }
  const mdn = a => { const h = a.slice().sort((x, y) => x - y); return h.length ? h[Math.floor(h.length / 2)] : 0; };
  { const P = w.kertikKova.MASAL_P; console.log("\nMasal suları (8 masal; p yeni=" + P.yeni + " tekrar=" + P.tekrar + ", Fener " + P.fenerYeni + " / " + P.fenerTekrar + ")"); }
  console.log("profil  | ilk masal medyan (tüm oyuncular) | masal medyanı g30 / g60 / g120 | >=5/8 g60 % | Fener g120 % | masal görmeyen %");
  for (const p of PROFILLER) {
    const s = sonuc[p.ad];
    const ilkTum = s.ilk.slice().sort((a, b) => a - b); while (ilkTum.length < OYUNCU) ilkTum.push(Infinity);
    const ilkMed = ilkTum[Math.floor(OYUNCU / 2)];
    const bes = 100 * s.sayilar[60].filter(v => v >= 5).length / OYUNCU;
    console.log(p.ad.padEnd(7) + " | " + String(ilkMed === Infinity ? ">120" : ilkMed).padStart(8) + "                         | " +
      [30, 60, 120].map(g => mdn(s.sayilar[g])).join(" / ").padStart(18) + "             | " + bes.toFixed(0).padStart(5) + "      | " +
      (100 * s.f120.length / OYUNCU).toFixed(1).padStart(5) + "       | " + (100 * (OYUNCU - s.ilk.length) / OYUNCU).toFixed(1));
  }
  console.log("masal başına oyuncu % (120 gün): " + PROFILLER.map(p => p.ad + " " + Object.keys(sonuc[p.ad].ozet).sort().map(k => k + "=" + Math.round(100 * sonuc[p.ad].ozet[k] / OYUNCU)).join(" ")).join(" | "));
  console.log("defter tutarlılığı (avDefteriDerle == seans toplamı): " + (tutarsiz === 0 ? "TAMAM" : tutarsiz + " oyuncuda fark"));
  process.exit(0);
})();
