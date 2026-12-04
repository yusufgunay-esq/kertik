/* AV DEFTERİ SAYFASI VE AY DENİZİ GEZİNME TESTİ: 34 saha notu, defter sayfası, masal perdesi, parmakla gezinme.
   Uygulama koduna dokunmadan: yalnız bellekte iki sabitin dış kapısı açılır.
   Koşturmak için:  node test-av-ve-ay-denizi-ux.js */
const fs = require("fs"), path = require("path");
const { JSDOM, VirtualConsole } = require("jsdom");

const HTML = path.join(__dirname, "../app/src/main/assets/index.html");
let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; console.log("  ✓ " + name); }
  else { fail++; console.log("  ✗ " + name, extra === undefined ? "" : extra); }
}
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
  const hatalar = [];
  const vc = new VirtualConsole();
  vc.on("jsdomError", e => { const m = String((e && e.message) || e); if (!/^Not implemented/.test(m)) hatalar.push(m); });
  const kaynak = fs.readFileSync(HTML, "utf8").replace("window.kertikAvDefteriBagla = avDefteriBagla;",
    "window.kertikAvDefteriBagla = avDefteriBagla; window._ux = { BALIK_NOTLARI, BALIK_TURLERI, MASAL_TURLERI, avDefteriDerle };");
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

const DK = 60000, GUN = 864e5;
const bekle = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const w = await kur();
  const U = w._ux, doc = w.document;
  ok("sayfa hatasız açıldı", w._hatalar.length === 0, w._hatalar.slice(0, 2));
  if (!U || !U.BALIK_NOTLARI) { console.log("  ✗ saha notları kapısı yok"); process.exit(1); }
  const T = U.BALIK_TURLERI, M = U.MASAL_TURLERI, N = U.BALIK_NOTLARI;
  const oturum = list => w.eval("S.sessions = " + JSON.stringify(list));
  const bugun12 = new Date(); bugun12.setHours(12, 0, 0, 0);
  /* her gün 95 dk: her seans birkaç balık getirir */
  const seansListesi = (gunSayisi, dk) => {
    const l = [];
    for (let i = 0; i < gunSayisi; i++) {
      const bas = bugun12.getTime() - (gunSayisi - 1 - i) * GUN - 60 * DK;
      l.push({ id: "ux-" + i, startedAt: bas, endedAt: bas + dk * DK, dayKey: w.dayKey(bas), note: "", mode: "stopwatch", target: 0,
        events: [{ type: "start", at: bas }, { type: "end", at: bas + dk * DK }],
        awayMs: 0, unconfirmedOk: false, edited: false, editedAt: bas + dk * DK });
    }
    return l;
  };

  console.log("\n1) Saha notları");
  const tumKod = T.concat(M).map(t => t.kod);
  ok("34 tür için 34 not, fazlası yok", tumKod.length === 34 && Object.keys(N).length === 34 && tumKod.every(k => typeof N[k] === "string" && N[k].length > 10), Object.keys(N).length);
  ok("notlar küçük harfle başlar ve noktayla biter, uzun çizgi ve emoji yok",
    Object.values(N).every(n => n === n.toLocaleLowerCase("tr").charAt(0) + n.slice(1) && /\.$/.test(n) && !/—|–/.test(n) && !/[\u{1F300}-\u{1FAFF}☀-➿]/u.test(n)));
  ok("hiçbir not tekrar etmez", new Set(Object.values(N)).size === 34);

  console.log("\n2) Av sekmesi: defter sayfası");
  oturum(seansListesi(14, 95));
  w.renderAv();
  const d = U.avDefteriDerle(w.eval("S.sessions"));
  const govde = doc.getElementById("avBody");
  const yakalanan = govde.querySelectorAll(".defter-kart[data-tur]");
  ok("yakalanmış her kartta data-tur, role=button, tabindex=0",
    yakalanan.length === d.acilanTur + d.acilanMasal && yakalanan.length > 0 && Array.from(yakalanan).every(k => k.getAttribute("role") === "button" && k.getAttribute("tabindex") === "0"), yakalanan.length);
  ok("kilitli kartlarda data-tur yok", govde.querySelectorAll(".defter-kart.gizli[data-tur]").length === 0);
  const kod = yakalanan[0].getAttribute("data-tur");
  const kayit = d.defter[kod] || d.masal[kod];
  yakalanan[0].click();
  const sayfa = doc.querySelector("#sheetBox .tur-sayfa");
  ok("yakalanmış karta tıklayınca defter sayfası açılır", !!sayfa && doc.getElementById("sheet").classList.contains("on") && sayfa.getAttribute("data-tur") === kod);
  ok("sayfada not, balık çizimi, vakit simgesi ve boy cetveli var",
    sayfa && sayfa.querySelector(".tur-not").textContent === N[kod] && !!sayfa.querySelector(".tur-resim svg, .tur-resim img.balik-plaka") && !!sayfa.querySelector(".tur-vakit svg") && !!sayfa.querySelector(".tur-cetvel svg"));
  const alt = sayfa.querySelector(".tur-alt").textContent;
  ok("alt satır '<adet> av · ilk <tarih>'", alt.indexOf(kayit.adet + " av · ilk ") === 0 && alt.length > (kayit.adet + " av · ilk ").length, alt);
  ok("cetvelde en iri boy yazılı, sayfada puan ve taç yok", sayfa.querySelector(".tur-cetvel").textContent.includes(kayit.rekorCm + " cm") && !/taç|kupa|puan|XP/i.test(sayfa.textContent));
  const svgler = sayfa.innerHTML;
  ok("yeni çizimlerde filter, blur, gradient, emoji yok", !/filter|blur|[Gg]radient|[\u{1F300}-\u{1FAFF}]/u.test(Array.from(sayfa.querySelectorAll("svg")).map(s => s.outerHTML).join("")), svgler.length);
  doc.getElementById("turSayfaKapat").click();
  ok("kapat düğmesi sayfayı kapatır", !doc.getElementById("sheet").classList.contains("on"));
  govde.querySelectorAll(".defter-kart[data-tur]")[1].dispatchEvent(new w.KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  ok("Enter ile de açılır", !!doc.querySelector("#sheetBox .tur-sayfa"));
  w.eval("closeSheet()");
  govde.querySelectorAll(".defter-kart[data-tur]")[0].dispatchEvent(new w.KeyboardEvent("keydown", { key: " ", bubbles: true }));
  ok("Boşluk ile de açılır", !!doc.querySelector("#sheetBox .tur-sayfa"));
  w.eval("closeSheet()");
  doc.getElementById("sheetBox").innerHTML = "";
  const kilitli = govde.querySelector(".defter-kart.gizli");
  kilitli.click();
  kilitli.dispatchEvent(new w.KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  ok("kilitli karta tıklamak hiçbir şey açmaz", !doc.getElementById("sheet").classList.contains("on") && !doc.querySelector("#sheetBox .tur-sayfa"));

  console.log("\n3) Sheet içindeki Av defteri ve ilk tarih yokluğu");
  w.kertikAvDefteri();
  doc.querySelector("#sheetBox .defter-kart[data-tur]").click();
  ok("sheet defterinden de defter sayfası açılır", !!doc.querySelector("#sheetBox .tur-sayfa"));
  doc.getElementById("turSayfaKapat").click();
  ok("sheet defterinden açılan sayfa kapanınca deftere döner", !!doc.querySelector("#sheetBox .defter-izgara") && !doc.querySelector("#sheetBox .tur-sayfa"));
  w.eval("closeSheet()");
  const sifirli = seansListesi(3, 95); sifirli[0].startedAt = 0; sifirli[0].endedAt = 95 * DK; sifirli[0].events = [{ type: "start", at: 0 }, { type: "end", at: 95 * DK }];
  oturum(sifirli); w.renderAv();
  const dS = U.avDefteriDerle(w.eval("S.sessions"));
  const sifirKod = Object.keys(dS.defter).concat(Object.keys(dS.masal)).find(k => (dS.defter[k] || dS.masal[k]).ilkTs === 0);
  if (sifirKod) {
    doc.querySelector('#avBody .defter-kart[data-tur="' + sifirKod + '"]').click();
    const a2 = doc.querySelector(".tur-alt").textContent;
    ok("ilkTs 0 ise tarih yazılmaz (1970 görünmez)", !/ilk|1970/.test(a2) && /^\d+ av$/.test(a2), a2);
    w.eval("closeSheet()");
  } else ok("ilkTs 0 durumu kurulamadı", false);

  console.log("\n4) Masal suları perdesi");
  oturum([]); w.renderAv();
  const masalBlok = () => Array.from(doc.querySelectorAll("#avBody .defter-masal .defter-kart"));
  ok("boş defterde 8 masal kartı da kilitli, kuralı açıkta değil", masalBlok().length === 8 && masalBlok().every(k => k.classList.contains("gizli")) && !/Adı konmuş|Gün doğmadan|Gece çalışanlara|Akşam suyunda|Molasından|Sözünü tutan|Doksan dakika/.test(masalBlok().map(k => k.textContent).join("|")));
  const ipucu = m => masalBlok()[M.indexOf(m)].querySelector(".defter-kart-ipucu").textContent;
  const kagit = M.find(m => m.kod === "kagit_kefal"), fener = M.find(m => m.kod === "fener_katibi");
  ok("ana türü görülmemiş masal: 'Önce <ana tür> görülmeli.'", ipucu(kagit) === "Önce Kıyı Kefali görülmeli.", ipucu(kagit));
  ok("Fener Kâtibi: defter dolmadan 'Defter dolunca izi çıkar.'", ipucu(fener) === "Defter dolunca izi çıkar.", ipucu(fener));
  /* ana tür yakalandıkça kural görünür olur: beklenen metin her kart için kuraldan hesaplanır */
  let acilan = null;
  for (const n of [4, 8, 12, 18, 26, 40]) {
    oturum(seansListesi(n, 95)); w.renderAv();
    const dd = U.avDefteriDerle(w.eval("S.sessions"));
    const kartlar = masalBlok();
    const uygun = kartlar.every((k, i) => {
      const m = M[i];
      if (!k.classList.contains("gizli")) return true;
      const beklenen = m.ana && !dd.defter[m.ana] ? "Önce " + T.find(t => t.kod === m.ana).ad + " görülmeli."
        : (!m.ana && dd.acilanTur < dd.toplamTur ? "Defter dolunca izi çıkar." : m.ipucu);
      return k.querySelector(".defter-kart-ipucu").textContent === beklenen;
    });
    if (!uygun) { acilan = false; break; }
    const ac = M.findIndex((m, i) => m.ana && dd.defter[m.ana] && kartlar[i].classList.contains("gizli"));
    if (ac >= 0) { acilan = M[ac]; ok("ana tür yakalanınca masalın kendi ipucu görünür: " + M[ac].ad, ipucu(M[ac]) === M[ac].ipucu); break; }
  }
  ok("her aşamada perde kuralla birebir uyuşur ve açılan örnek bulundu", !!acilan, acilan);

  console.log("\n5) Ay Denizi: parmakla gezinme");
  const sayaç = { n: 0 };
  oturum(seansListesi(30, 80));
  w.buzz = () => { sayaç.n++; };
  w.duvarCiz();
  const svg = doc.querySelector("#wallBox .gelgit svg"), not = doc.querySelector("#wallBox .gelgit-not");
  const ozet = not.textContent;
  svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 340, height: 128, right: 340, bottom: 128 });
  const cizgi = svg.querySelector(".gg-cizgi"), nokta = svg.querySelector(".gg-nokta");
  const gx = i => 8 + i * (340 - 8 - 22) / 29;
  const olay = (tip, x, y) => svg.dispatchEvent(new w.MouseEvent(tip, { clientX: x, clientY: y == null ? 60 : y, bubbles: true }));
  ok("svg'de ince dikey çizgi ve pan-y var", !!cizgi && /touch-action:\s*pan-y/.test(svg.getAttribute("style") || ""));
  olay("pointerdown", gx(10));
  ok("dokununca o gün hemen işaretlenir (çizgi, nokta, not)", Math.abs(parseFloat(cizgi.getAttribute("x1")) - gx(10)) < 0.2 && nokta.style.opacity === "1" && cizgi.style.opacity === "0.35" && not.textContent !== ozet && /·/.test(not.textContent), not.textContent);
  const ilkBuzz = sayaç.n;
  ok("dokunuşta tek titreşim", ilkBuzz === 1, ilkBuzz);
  olay("pointermove", gx(10) + 2); olay("pointermove", gx(10) - 1);
  ok("aynı gün içinde kıpırdarsa ek titreşim yok", sayaç.n === ilkBuzz, sayaç.n);
  olay("pointermove", gx(14));
  ok("sürükleyince çizgi parmağı izler ve not değişir", Math.abs(parseFloat(cizgi.getAttribute("x1")) - gx(14)) < 0.2 && Math.abs(parseFloat(cizgi.getAttribute("x2")) - gx(14)) < 0.2);
  ok("gün değişince tam bir titreşim", sayaç.n === ilkBuzz + 1, sayaç.n);
  olay("pointermove", gx(14.2));
  ok("aynı güne dönüş titreşim vermez", sayaç.n === ilkBuzz + 1);
  olay("pointerup", gx(14));
  ok("bırakınca not hemen silinmez", cizgi.style.opacity === "0.35" && not.textContent !== ozet);
  const oncekiSayi = sayaç.n;
  svg.dispatchEvent(new w.MouseEvent("click", { clientX: gx(20), clientY: 60, bubbles: true }));
  ok("bıraktıktan hemen sonraki yapay tık yok sayılır (çift işlem yok)", sayaç.n === oncekiSayi);
  await bekle(2750);
  ok("2,6 sn sonra özet, çizgi ve nokta geri çekilir", not.textContent === ozet && cizgi.style.opacity === "0" && nokta.style.opacity === "0", not.textContent);
  /* pointer olmadan gelen tık (eski yol) hâlâ çalışır */
  svg.dispatchEvent(new w.MouseEvent("click", { clientX: gx(3), clientY: 60, bubbles: true }));
  ok("pointer olmadan gelen tık (svg.click yedeği) günü gösterir", Math.abs(parseFloat(cizgi.getAttribute("x1")) - gx(3)) < 0.2 && not.textContent !== ozet);
  /* sağdan sola: aynı parmak konumu aynalı günü verir */
  await bekle(2750);
  doc.documentElement.dir = "rtl";
  olay("pointerdown", gx(2));
  ok("sağdan sola düzende gün aynalanır", Math.abs(parseFloat(cizgi.getAttribute("x1")) - gx(28)) < 0.4, cizgi.getAttribute("x1"));
  olay("pointerup", gx(2));
  doc.documentElement.dir = "ltr";
  /* genişliği sıfır svg (sekme gizliyken) çökmez */
  svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0 });
  let cokme = null;
  try { olay("pointerdown", 100); olay("pointerup", 100); } catch (e) { cokme = e; }
  ok("genişlik sıfırken gezinme çökmez, bugünü gösterir", !cokme && Math.abs(parseFloat(cizgi.getAttribute("x1")) - gx(29)) < 0.2, cokme && cokme.message);

  ok("test boyunca sayfa hatası yok", w._hatalar.length === 0, w._hatalar.slice(0, 2));
  console.log("\n" + pass + " geçti, " + fail + " kaldı");
  process.exit(fail ? 1 : 0);
})();
