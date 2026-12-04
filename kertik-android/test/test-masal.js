/* MASAL SULARI TESTİ: 8 masal balık, koşullar, ana tür şartı, determinizm, sayı/zamanlama değişmezliği,
   26 tür sayısının korunması, Av defteri bölümü, süzgeçsiz çizim.
   Uygulama koduna dokunmadan: yalnız bellekte kovanın dış kapısına sabitler eklenir.
   Koşturmak için:  node test-masal.js */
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
  const kaynak = fs.readFileSync(HTML, "utf8").replace("window.kertikKova = { balikBoyCm, avDefteriDerle, kovaIcerigi };",
    "window.kertikKova = { balikBoyCm, avDefteriDerle, kovaIcerigi, kovayaBakHtml, seansBaliklari, masalOlcu, masalKosulu, balikSvg, BALIK_TURLERI, BALIK_BOY_ARALIK, MASAL_TURLERI, MASAL_BOY_ARALIK, MASAL_P };");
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

const DK = 60000;
/* molalar: [[başlangıç dk, bitiş dk], ...] seans başından göre */
function seans(id, bas, dakika, o) {
  o = o || {};
  const ev = [{ type: "start", at: bas }];
  for (const m of o.molalar || []) ev.push({ type: "break_start", at: bas + m[0] * DK }, { type: "break_end", at: bas + m[1] * DK });
  ev.push({ type: "end", at: bas + dakika * DK });
  return { id, startedAt: bas, endedAt: bas + dakika * DK, dayKey: "", note: "", mode: o.pomo ? "pomodoro" : "stopwatch", target: o.pomo || 0,
    taskId: o.gorev || null, isler: [{ taskId: o.gorev || null, at: bas }],
    events: ev, awayMs: (o.away || 0) * DK, unconfirmedOk: false, edited: false, editedAt: bas + dakika * DK };
}
const at = (saat, dk, gun) => new Date(2026, 2, gun || 10, saat, dk || 0).getTime();

(async () => {
  const w = await kur();
  const K = w.kertikKova;
  ok("sayfa hatasız açıldı", w._hatalar.length === 0, w._hatalar.slice(0, 2));
  if (!K || !K.MASAL_TURLERI) { console.log("  ✗ kertikKova masal kapısı yok"); process.exit(1); }
  const M = K.MASAL_TURLERI, T = K.BALIK_TURLERI;
  const kos = (kod, se) => K.masalKosulu(kod, se, K.masalOlcu(se));
  const oturum = list => w.eval("S.sessions = " + JSON.stringify(list));

  console.log("\n1) Masal listesi");
  const AD = ["Kâğıt Kefal", "Kalem Zargana", "Mürekkep Lüferi", "Yakamoz İstavriti", "Kertik Levreği", "Saat Pullu Çipura", "Sabır Orfozu", "Fener Kâtibi"];
  ok("8 masal, adlar Türkçe yazımla tam", M.length === 8 && M.every((m, i) => m.ad === AD[i]), M.map(m => m.ad).join("|"));
  ok("kodlar tekil, hepsi 'masal' katmanında, ana tür gerçek (Fener hariç)", new Set(M.map(m => m.kod)).size === 8 && M.every(m => m.nadirlik === "masal" && (m.ana === null || T.some(b => b.kod === m.ana))));
  ok("her masalın ipucu ve özelliği var; 26 tür olduğu gibi", M.every(m => m.ipucu && m.ozellik) && T.length === 26);
  ok("boy: ana aralık x 1,15 yuvarlanmış, Fener 60-110", M.every(m => {
    const a = K.MASAL_BOY_ARALIK[m.kod]; if (!m.ana) return a[0] === 60 && a[1] === 110;
    const b = K.BALIK_BOY_ARALIK[m.ana]; return a[0] === Math.round(b[0] * 1.15) && a[1] === Math.round(b[1] * 1.15);
  }));
  {
    let hepsi = true;
    for (const m of M) for (let i = 0; i < 40; i++) { const cm = K.balikBoyCm("x" + i, i % 4, m.kod, i % 2 === 0), a = K.MASAL_BOY_ARALIK[m.kod]; if (cm < a[0] || cm > a[1]) hepsi = false; }
    ok("masal boyları kendi aralığında kalır", hepsi);
  }

  console.log("\n2) Koşullar (elle kurulmuş seanslar)");
  ok("Kâğıt Kefal: adı konmuş iş var", kos("kagit_kefal", seans("a", at(13), 40, { gorev: "g1" })) === true);
  ok("Kâğıt Kefal: iş adı yok", kos("kagit_kefal", seans("a", at(13), 40)) === false);
  ok("Kâğıt Kefal: yalnız sonraki dilimde görev", (() => { const s = seans("a", at(13), 40); s.isler.push({ taskId: "g2", at: at(13, 20) }); return kos("kagit_kefal", s) === true; })());
  ok("Kalem Zargana: 06:00 evet, 07:59 evet, 08:00 hayır, 04:59 hayır",
    kos("kalem_zargana", seans("a", at(6), 40)) && kos("kalem_zargana", seans("a", at(7, 59), 40)) && !kos("kalem_zargana", seans("a", at(8), 40)) && !kos("kalem_zargana", seans("a", at(4, 59), 40)));
  ok("Mürekkep Lüferi: 23:00 ve 03:30 evet, 04:00 ve 21:59 hayır",
    kos("murekkep_lufer", seans("a", at(23), 40)) && kos("murekkep_lufer", seans("a", at(3, 30), 40)) && !kos("murekkep_lufer", seans("a", at(4), 40)) && !kos("murekkep_lufer", seans("a", at(21, 59), 40)));
  ok("Yakamoz İstavriti: 19:00 + 60 dk evet; 40 dk hayır; öğleden sonra 14:00 hayır; 45 dk sınırı evet",
    kos("yakamoz_istavrit", seans("a", at(19), 60)) && !kos("yakamoz_istavrit", seans("a", at(19), 40)) && !kos("yakamoz_istavrit", seans("a", at(14), 60)) && kos("yakamoz_istavrit", seans("a", at(18), 45)));
  ok("Kertik Levreği: zamanında tek mola evet, 20 dk mola hayır, mola yok hayır, biri geç ikisi hayır",
    kos("kertik_levrek", seans("a", at(13), 60, { molalar: [[20, 30]] })) &&
    !kos("kertik_levrek", seans("a", at(13), 60, { molalar: [[20, 40]] })) &&
    !kos("kertik_levrek", seans("a", at(13), 60)) &&
    !kos("kertik_levrek", seans("a", at(13), 90, { molalar: [[10, 15], [40, 60]] })));
  ok("Saat Pullu Çipura: pomodoro 25, odak 30, onaysız yok evet",
    kos("saat_cipura", seans("a", at(13), 30, { pomo: 25 })) === true);
  ok("Saat Pullu Çipura: onaysız süre varsa hayır; hedefin altı hayır; kronometre hayır",
    !kos("saat_cipura", seans("a", at(13), 30, { pomo: 25, away: 5 })) && !kos("saat_cipura", seans("a", at(13), 20, { pomo: 25 })) && !kos("saat_cipura", seans("a", at(13), 60)));
  ok("Sabır Orfozu: 100 dk kesintisiz evet", kos("sabir_orfoz", seans("a", at(13), 100)) === true);
  ok("Sabır Orfozu: 89. dakikada kırılan 95 dk hayır (89 dk + 4 dk)", kos("sabir_orfoz", seans("a", at(13), 95, { molalar: [[89, 91]] })) === false);
  ok("Sabır Orfozu: moladan sonraki 90 dk da sayılır", kos("sabir_orfoz", seans("a", at(13), 130, { molalar: [[20, 25]] })) === true);
  ok("Fener Kâtibi koşulu: 130 dk odak evet, 100 dk hayır", kos("fener_katibi", seans("a", at(13), 130)) && !kos("fener_katibi", seans("a", at(13), 100)));

  console.log("\n3) Atış: ana tür, determinizm, sayı ve zamanlama");
  /* Geçmiş: 60 sade seans (kefal dahil çoğu tür yakalanır). Aday: 13:00'te 70 dk, yalnız Kâğıt Kefal koşulu geçerli olabilir. */
  const gecmis = [];
  for (let i = 0; i < 60; i++) gecmis.push(seans("g-" + i, at(8 + (i % 3) * 4, 0, 1 + Math.floor(i / 3)), 60 + (i * 13) % 50));
  oturum(gecmis);
  const aday = (id, gorev) => seans(id, at(13, 0, 25), 70, { gorev });
  let bulunan = null, sayiAyni = true, zamanAyni = true, tekrar = true, masalli = 0;
  for (let i = 0; i < 300; i++) {
    const a = K.seansBaliklari(aday("c-" + i, "g1")), b = K.seansBaliklari(aday("c-" + i, null));
    if (a.length !== b.length) sayiAyni = false;
    if (!a.every((x, j) => x.yakalanmaDk === b[j].yakalanmaDk && x.akisAv === b[j].akisAv)) zamanAyni = false;
    if (JSON.stringify(a) !== JSON.stringify(K.seansBaliklari(aday("c-" + i, "g1")))) tekrar = false;
    const m = a.filter(x => x.nadirlik === "masal");
    if (m.length) { masalli++; if (!bulunan) bulunan = { id: "c-" + i, m }; }
  }
  ok("görevli seanslarda masal çıkar (300 denemede en az bir)", masalli > 0, masalli);
  ok("masal yalnız Kâğıt Kefal olabilir (diğer koşullar kapalı)", bulunan && bulunan.m.every(x => x.kod === "kagit_kefal"));
  ok("balık sayısı masalsız koşuyla aynı (300 seans)", sayiAyni);
  ok("yakalanma dakikası ve akış işareti masalsız koşuyla aynı", zamanAyni);
  ok("aynı seans iki kez aynı sonucu verir", tekrar);
  ok("görevsiz seansta masal hiç çıkmaz", (() => { for (let i = 0; i < 300; i++) if (K.seansBaliklari(aday("c-" + i, null)).some(x => x.nadirlik === "masal")) return false; return true; })());

  oturum([]);
  {
    let masalVar = false;
    for (let i = 0; i < 300; i++) {
      /* boş defter, tek balık (pomodoro 25 dk hedefte tam): ana tür daha önce yakalanmamış olduğundan masal olamaz */
      const s = seans("e-" + i, at(6, 0, 3), 26, { pomo: 25, gorev: "g1" });
      const l = K.seansBaliklari(s);
      if (l.length !== 1 || l.some(x => x.nadirlik === "masal")) masalVar = true;
    }
    ok("ana tür defterde yokken masal hiç çıkmaz (300 seans, boş defter)", !masalVar);
  }

  console.log("\n4) Fener Kâtibi: 26/26 şartı");
  {
    const dolu = [];
    for (let i = 0; i < 120; i++) dolu.push(seans("d-" + i, at(8 + (i % 4) * 3, 0, 1 + Math.floor(i / 4)), 100));
    const yarim = dolu.slice(0, 6);
    oturum(dolu);
    const dd = K.avDefteriDerle(dolu);
    ok("hazırlık: 120 uzun seansla defter 26/26 doldu", dd.acilanTur === 26, dd.acilanTur);
    let hepsi = true, n = 0;
    for (let i = 0; i < 12; i++) {
      const l = K.seansBaliklari(seans("f-" + i, at(13, 0, 28), 150));
      n++; if (!l.length || l[l.length - 1].kod !== "fener_katibi") hepsi = false;
    }
    ok("26/26 defter + 150 dk: son balık Fener Kâtibi (ilk kez p=1, " + n + " seans)", hepsi);
    ok("Fener Kâtibi yalnız son balığın yerini alır (başka balık değişmez)", (() => {
      const l = K.seansBaliklari(seans("f-0", at(13, 0, 28), 150));
      return l.filter(x => x.kod === "fener_katibi").length === 1;
    })());
    ok("26/26 defter ama 100 dk odak: Fener Kâtibi yok", !K.seansBaliklari(seans("f-x", at(13, 0, 28), 100)).some(x => x.kod === "fener_katibi"));
    oturum(yarim);
    ok("defter 26/26 değilken uzun seansta bile Fener Kâtibi yok", (() => { for (let i = 0; i < 40; i++) if (K.seansBaliklari(seans("h-" + i, at(13, 0, 28), 150)).some(x => x.kod === "fener_katibi")) return false; return true; })());
  }

  console.log("\n5) Defter sayımı, Av defteri sayfası, Kovaya bak damgası");
  {
    const l2 = gecmis.slice();
    const hepsi = l2.concat([aday(bulunan.id, "g1")]);
    oturum(hepsi);
    const d = K.avDefteriDerle(hepsi);
    ok("toplamTur 26 kalır, masal defterde ayrı tutulur", d.toplamTur === 26 && d.toplamMasal === 8 && d.masal.kagit_kefal && !d.defter.kagit_kefal && d.acilanMasal >= 1);
    ok("acilanTur yalnız 26 türü sayar", Object.keys(d.defter).every(k => T.some(x => x.kod === k)) && d.acilanTur === Object.keys(d.defter).length);
    const topla = hepsi.reduce((a, s) => a + K.seansBaliklari(s).length, 0);
    ok("rota toplamı masalı da sayar", d.toplamAv === topla, d.toplamAv + " vs " + topla);
    w.kertikAvDefteri();
    const doc = w.document;
    const bas = Array.from(doc.querySelectorAll(".defter-baslik2")).map(e => e.textContent);
    ok("Av defterinde 'Masal suları' başlığı", bas.includes("Masal suları"), bas);
    ok("26 tür kartı + 8 masal kartı", doc.querySelectorAll(".defter-izgara:not(.defter-masal) .defter-kart").length === 26 && doc.querySelectorAll(".defter-masal .defter-kart").length === 8);
    ok("kilitli masal kartında silüet ve ipucu", doc.querySelectorAll(".defter-masal .defter-kart.gizli .defter-kart-ipucu").length === 8 - d.acilanMasal && doc.querySelectorAll(".defter-masal .defter-kart.gizli svg, .defter-masal .defter-kart.gizli img.balik-plaka.gizli").length === 8 - d.acilanMasal);
    const oz = doc.querySelector(".defter-ozet").textContent;
    ok("özet 'X / 26 tür · Y / 8 masal · N balık'", /^\d+ \/ 26 tür · \d+ \/ 8 masal · \d+ balık$/.test(oz), oz);
    /* Kovaya bak: aday seans masalı ilk kez yakaladığı için hem Masal hem Yeni tür damgası */
    oturum(l2);
    const kova = K.kovaIcerigi(aday(bulunan.id, "g1")).filter(b => b.nadirlik === "masal");
    ok("Kovaya bak: masal balığı yeni tür sayılır", kova.length > 0 && kova[0].yeniTur === true);
    const h = K.kovayaBakHtml(aday(bulunan.id, "g1"));
    ok("Kovaya bak: 'Masal' ve 'Yeni tür' damgası", h.includes('kova-damga masal">Masal<') && h.includes("Yeni tür"));
  }

  console.log("\n6) Çizim");
  {
    const svgler = [];
    for (const m of M) { svgler.push(K.balikSvg(m, 54, 33)); svgler.push(K.balikSvg(m, 54, 33, true)); }
    ok("masal çizimlerinde filter, blur, gradient, emoji yok", svgler.every(s => !/filter|blur|[Gg]radient|[\u{1F300}-\u{1FAFF}]/u.test(s)));
    ok("her masal çizimi svg ve birbirinden farklı", new Set(M.map(m => K.balikSvg(m, 54, 33))).size === 8);
    const sil = Object.fromEntries(M.map(m => [m.kod, K.balikSvg(m, 54, 33, true)]));
    ok("silüet modunda şekil özelliği korunur (uzun gaga, oyuk, fener bulbu, halka)",
      sil.kalem_zargana.includes("M 13,0") && (sil.kertik_levrek.match(/-3\.4/g) || []).length >= 5 && sil.fener_katibi.includes("<circle") && (sil.saat_cipura.match(/<circle/g) || []).length === 3);
    ok("silüet rengi masal renginden bağımsız", M.every(m => !sil[m.kod].includes(m.renk)));
  }
  ok("test boyunca sayfa hatası yok", w._hatalar.length === 0, w._hatalar.slice(0, 2));

  console.log("\n" + pass + " geçti, " + fail + " kaldı");
  process.exit(fail ? 1 : 0);
})();
