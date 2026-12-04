/* AV DEFTERİ LEVHALARI TESTİ
   - BALIK_LEVHA'daki her tür için assets/balik/<kod>.webp var, boyu makul (2-60 KB)
   - 26 tür ve 8 masal levhalı; levhalı tür <img>, levhasız kod SVG'ye düşer
   - gizli (keşfedilmemiş) levha "gizli" sınıfı taşır, ad sızdırmaz (alt boş)
   - resim yüklenemezse aynı yere SVG çizim konur
   - 8 çağrı yeri balikResmi kullanır (eski balikSvg doğrudan çağrılmaz)
   Koşturmak için:  node test-balik-levha.js */
const fs = require("fs"), path = require("path");
const { JSDOM, VirtualConsole } = require("jsdom");

const HTML = path.join(__dirname, "../app/src/main/assets/index.html");
const KLASOR = path.join(__dirname, "../app/src/main/assets/balik");
let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; console.log("  ✓ " + name); }
  else { fail++; console.log("  ✗ " + name, extra === undefined ? "" : extra); }
}
function sahteCtx() {
  const c = { canvas: null };
  for (const k of ["beginPath", "moveTo", "lineTo", "stroke", "fill", "fillRect", "clearRect", "setTransform", "drawImage", "putImageData", "closePath", "arc", "ellipse", "save", "restore", "translate", "rotate", "scale", "setLineDash", "quadraticCurveTo", "bezierCurveTo", "arcTo", "clip", "rect", "roundRect", "fillText", "strokeText", "strokeRect", "resetTransform", "getLineDash"]) c[k] = () => {};
  c.measureText = t => ({ width: String(t).length * 6 });
  c.createImageData = (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
  const grad = { addColorStop() {} };
  c.createRadialGradient = () => grad; c.createLinearGradient = () => grad;
  return c;
}
function kur() {
  const hatalar = [];
  const vc = new VirtualConsole();
  vc.on("jsdomError", e => { const m = String((e && e.message) || e); if (!/^Not implemented/.test(m)) hatalar.push(m); });
  const kaynak = fs.readFileSync(HTML, "utf8").replace("window.kertikKova = { balikBoyCm, avDefteriDerle, kovaIcerigi };",
    "window.kertikKova = { balikBoyCm, avDefteriDerle, kovaIcerigi, balikResmi, balikSvg, levhaKodlari: () => [...BALIK_LEVHA], BALIK_TURLERI, MASAL_TURLERI };");
  const dom = new JSDOM(kaynak, {
    runScripts: "dangerously", pretendToBeVisual: true, virtualConsole: vc, url: "http://localhost/",
    beforeParse(w) {
      if (!w.structuredClone) w.structuredClone = o => JSON.parse(JSON.stringify(o));
      w.HTMLCanvasElement.prototype.getContext = function () { const c = sahteCtx(); c.canvas = this; return c; };
      w.HTMLCanvasElement.prototype.toDataURL = () => "data:image/png;base64,";
    }
  });
  return new Promise(res => setTimeout(() => { dom.window._hatalar = hatalar; res(dom.window); }, 400));
}

(async () => {
  const w = await kur();
  const K = w.kertikKova;
  const kaynak = fs.readFileSync(HTML, "utf8");

  console.log("\n1) Dosyalar");
  const kodlar = K.levhaKodlari(); const LEVHA = new Set(kodlar);
  const eksik = kodlar.filter(k => !fs.existsSync(path.join(KLASOR, k + ".webp")));
  ok("her levhanın dosyası var", eksik.length === 0, eksik);
  const boylar = kodlar.filter(k => !eksik.includes(k)).map(k => fs.statSync(path.join(KLASOR, k + ".webp")).size);
  ok("levha boyları 2-60 KB", boylar.every(b => b > 2048 && b < 61440), boylar);
  ok("26 türün hepsi levhalı", K.BALIK_TURLERI.every(t => LEVHA.has(t.kod)), K.BALIK_TURLERI.filter(t => !LEVHA.has(t.kod)).map(t => t.kod));
  ok("8 masal levhalı", K.MASAL_TURLERI.every(t => LEVHA.has(t.kod)));
  const fazla = fs.readdirSync(KLASOR).filter(f => f.endsWith(".webp") && !LEVHA.has(f.replace(".webp", "")));
  ok("klasörde sahipsiz levha yok", fazla.length === 0, fazla);

  console.log("\n2) Çizim");
  const r = K.balikResmi("cipura", 54, 33);
  ok("levhalı tür img döner", /^<img class="balik-plaka" src="balik\/cipura\.webp"/.test(r), r);
  ok("boyut öznitelikleri doğru", r.includes('width="54"') && r.includes('height="33"'));
  ok("alt metni boş (kart adı zaten yazıyor)", r.includes('alt=""'));
  const g = K.balikResmi("lahos", 54, 33, true);
  ok("gizli levha gizli sınıfı taşır", g.includes('class="balik-plaka gizli"') && g.includes('data-gizli="1"'));
  ok("nesneyle çağrı da çalışır", K.balikResmi(K.BALIK_TURLERI[0], 20, 13).includes(K.BALIK_TURLERI[0].kod + ".webp"));
  ok("bilinmeyen kod SVG'ye düşer", K.balikResmi("yok_boyle_bir_balik", 54, 33).startsWith("<svg"));

  console.log("\n3) Yüklenemeyen resim");
  const kap = w.document.createElement("div");
  kap.innerHTML = K.balikResmi("cipura", 54, 33, true);
  w.document.body.appendChild(kap);
  kap.querySelector("img").dispatchEvent(new w.Event("error"));
  ok("yerine SVG çizim konur", !!kap.querySelector("svg") && !kap.querySelector("img"));

  console.log("\n4) Çağrı yerleri ve stil");
  const govde = kaynak.slice(kaynak.indexOf("function balikSvg("));
  const dogrudan = (kaynak.match(/balikSvg\(/g) || []).length;
  ok("balikSvg yalnız geri düşüşte çağrılır (tanım + 2)", dogrudan === 3, dogrudan);
  ok("balikResmi 8 çağrı yerinde (tanım + 8)", (kaynak.match(/balikResmi\(/g) || []).length === 9);
  ok("gizli levha ışık efekti kullanmaz", /\.balik-plaka\.gizli \{[^}]*\}/.test(kaynak) && !/\.balik-plaka[^{]*\{[^}]*(drop-shadow|blur|glow)/.test(kaynak));
  ok("tür sayfasında levha büyük gösterilir", kaynak.includes("balikResmi(tur, 220, 134)"));
  ok("test boyunca sayfa hatası yok", w._hatalar.length === 0, w._hatalar.slice(0, 2));

  console.log("\n" + pass + " geçti, " + fail + " kaldı");
  process.exit(fail ? 1 : 0);
})();
