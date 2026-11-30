/* Yerel önizleme sunucusu: Range destekli (video akışı için), çok bağlantılı.
   node simulasyon/sunucu.js <kök> <port>   örn. node simulasyon/sunucu.js . 8733 */
const http = require("http"), fs = require("fs"), path = require("path");
const kok = path.resolve(process.argv[2] || "."), port = Number(process.argv[3] || 8733);
const TUR = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json",
  ".mp4": "video/mp4", ".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".css": "text/css",
  ".svg": "image/svg+xml", ".woff2": "font/woff2", ".ttf": "font/ttf" };
http.createServer((iq, ic) => {
  let yol = decodeURIComponent(iq.url.split("?")[0]);
  if (yol.endsWith("/")) yol += "index.html";
  const dosya = path.join(kok, yol);
  if (!dosya.startsWith(kok)) { ic.writeHead(403); return ic.end(); }
  fs.stat(dosya, (h, st) => {
    if (h || !st.isFile()) { ic.writeHead(404); return ic.end(); }
    const tur = TUR[path.extname(dosya).toLowerCase()] || "application/octet-stream";
    const r = /bytes=(\d*)-(\d*)/.exec(iq.headers.range || "");
    if (r) {
      const bas = r[1] ? Number(r[1]) : 0, son = r[2] ? Number(r[2]) : st.size - 1;
      ic.writeHead(206, { "Content-Type": tur, "Accept-Ranges": "bytes", "Content-Length": son - bas + 1,
        "Content-Range": `bytes ${bas}-${son}/${st.size}`, "Cache-Control": "no-store" });
      return fs.createReadStream(dosya, { start: bas, end: son }).pipe(ic);
    }
    ic.writeHead(200, { "Content-Type": tur, "Accept-Ranges": "bytes", "Content-Length": st.size, "Cache-Control": "no-store" });
    fs.createReadStream(dosya).pipe(ic);
  });
}).listen(port, "127.0.0.1", () => console.log(`hazir http://127.0.0.1:${port}/ (${kok})`));
