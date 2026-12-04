// أَعُوذُ بِاللَّهِ مِنَ الشَّيْطَانِ الرَّجِيمِ
// بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ
// رَبِّ يَسِّرْ وَلَا تُعَسِّرْ رَبِّ تَمِّمْ بِالْخَيْرِ

package com.yusufgunay.kertik

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import org.json.JSONArray
import org.json.JSONObject

/**
 * Widget'ın gördüğü durum.
 *
 * WebView'deki verinin tek yönlü hafif bir JSON aynasıdır.
 */
data class WidgetDurum(
    val durum: String = BOS,            // "bos" | "calisiyor" | "molada"
    val temelMs: Long = 0L,             // kronometrenin dayandığı an (duvar saati)
    val geriSayim: Boolean = false,     // pomodoro hedefi dolmadıysa geri sayar
    val netMs: Long = 0L,               // seansın o anki net çalışması
    val not: String = "",
    val bugunNetMs: Long = 0L,
    val baslangic: String = "",         // "19:37"
    val mod: String = "stopwatch",      // "stopwatch" | "pomodoro"
    val hedefDk: Int = 0,
    val cubuk: Cubuk? = null,
    val duvar: List<Gun> = emptyList(),
    val gun: String = "",               // "YYYY-MM-DD": bu aynanın ait olduğu gün
    val deniz: List<Int> = List(DENIZ_GUN) { 0 }, // ay denizi: [0] bugün ... [29] 29 gün önce, dakika
    val guncellendi: Long = 0L
) {
    /** Bir seansın çubuğu veya taş verisi. */
    data class Cubuk(
        val id: String,
        val dk: Int,
        val molalar: List<IntArray>,
        val sayilmayan: Int
    )

    /** Duvardaki bir gün. [oncekiGun] 0 = bugün.
     *
     * Duvar tek moda aittir (web tarafı yürürlükteki modun günlerini yollar).
     * Kronometre gününün ölçüsü [dk], pomodoro gününün ölçüsü [tas] sayısıdır;
     * ikisi aynı günde dolu olmaz. */
    data class Gun(
        val oncekiGun: Int,
        val dk: Int,
        val tas: Int,
        val molalar: List<IntArray>
    )

    val seansVar: Boolean get() = durum != BOS

    /**
     * Bayat gün koruması. Widget uygulama açılmadan çizilebilir; dün çalışılan
     * süre bugünün toplamı gibi görünmesin. Seans yokken ve aynanın günü bugünden
     * eskiyse bugünün toplamı sıfırlanır, deniz ve duvar gün farkı kadar kayar.
     * Etkin seansa dokunulmaz (sayaç Android'de akıyor). [bugunGun] "YYYY-MM-DD".
     */
    fun tazeleTarih(bugunGun: String): WidgetDurum {
        if (seansVar) return this
        val kaynak = if (gun.isNotEmpty()) gun
            else if (guncellendi > 0L) gunAnahtariOf(guncellendi) else return this
        val fark = gunFarki(kaynak, bugunGun)
        if (fark <= 0) return this
        val yeniDeniz = List(DENIZ_GUN) { i -> if (i - fark >= 0) deniz.getOrElse(i - fark) { 0 } else 0 }
        val yeniDuvar = duvar.mapNotNull { g ->
            val k = g.oncekiGun + fark
            if (k >= DENIZ_GUN) null else g.copy(oncekiGun = k)
        }
        return copy(bugunNetMs = 0L, deniz = yeniDeniz, duvar = yeniDuvar, gun = bugunGun)
    }

    companion object {
        const val BOS = "bos"
        const val CALISIYOR = "calisiyor"
        const val MOLADA = "molada"
        const val DENIZ_GUN = 30

        private const val DOSYA = "kertik_widget"
        private const val ANAHTAR = "durum"

        fun oku(ctx: Context): WidgetDurum {
            val ham = ctx.getSharedPreferences(DOSYA, Context.MODE_PRIVATE)
                .getString(ANAHTAR, null) ?: return WidgetDurum()
            return try {
                coz(ham).tazeleTarih(WidgetCizer.gunAnahtari(0))
            } catch (e: Exception) {
                WidgetDurum()
            }
        }

        /** Epoch milisaniyesinden yerel takvim günü, "YYYY-MM-DD". */
        fun gunAnahtariOf(ms: Long): String {
            val t = java.util.Calendar.getInstance().apply { timeInMillis = ms }
            return "%04d-%02d-%02d".format(
                t.get(java.util.Calendar.YEAR),
                t.get(java.util.Calendar.MONTH) + 1,
                t.get(java.util.Calendar.DAY_OF_MONTH)
            )
        }

        /**
         * [bugun] ile [kaynak] arasındaki takvim günü farkı (bugün - kaynak).
         * java.time yok (minSdk 24); UTC gece yarısına çevrilip bölünür, yaz saati
         * kaymasından etkilenmez. Ayrıştırılamazsa 0.
         */
        fun gunFarki(kaynak: String, bugun: String): Int {
            fun gunSayisi(s: String): Long? {
                val p = s.split("-")
                if (p.size != 3) return null
                val y = p[0].toIntOrNull() ?: return null
                val m = p[1].toIntOrNull() ?: return null
                val d = p[2].toIntOrNull() ?: return null
                val c = java.util.Calendar.getInstance(java.util.TimeZone.getTimeZone("UTC"))
                c.clear()
                c.set(y, m - 1, d)
                return Math.floorDiv(c.timeInMillis, 86400000L)
            }
            val a = gunSayisi(kaynak) ?: return 0
            val b = gunSayisi(bugun) ?: return 0
            return (b - a).toInt()
        }

        /** Web tarafından gelen JSON'u sakla. Bozuksa eskisi olduğu gibi kalır. */
        fun yaz(ctx: Context, ham: String): Boolean {
            return try {
                coz(ham)                       // önce ayrıştırılabildiğini doğrula
                ctx.getSharedPreferences(DOSYA, Context.MODE_PRIVATE)
                    .edit().putString(ANAHTAR, ham).apply()
                true
            } catch (e: Exception) {
                false
            }
        }

        private fun coz(ham: String): WidgetDurum {
            val o = JSONObject(ham)
            val duvarListe = o.optJSONArray("duvar")?.let { d ->
                (0 until d.length()).mapNotNull { i ->
                    val g = d.optJSONObject(i) ?: return@mapNotNull null
                    Gun(
                        oncekiGun = g.optInt("g", i),
                        dk = g.optInt("dk", 0),
                        tas = g.optInt("n", 0),
                        molalar = araliklar(g.optJSONArray("m"))
                    )
                }
            } ?: emptyList()
            // "deniz" yoksa (eski kayıt) duvarın dakikalarından kur; çökme yok.
            val denizListe = o.optJSONArray("deniz")?.let { a ->
                List(DENIZ_GUN) { i -> a.optInt(i, 0).coerceAtLeast(0) }
            } ?: List(DENIZ_GUN) { i ->
                duvarListe.firstOrNull { it.oncekiGun == i }?.dk ?: 0
            }
            return WidgetDurum(
                durum = o.optString("durum", BOS),
                temelMs = o.optLong("temel", 0L),
                geriSayim = o.optBoolean("geri", false),
                netMs = o.optLong("net", 0L),
                not = o.optString("not", ""),
                bugunNetMs = o.optLong("bugunNet", 0L),
                baslangic = o.optString("bas", ""),
                mod = o.optString("mod", "stopwatch"),
                hedefDk = o.optInt("hedef", 0),
                cubuk = o.optJSONObject("cubuk")?.let { c ->
                    Cubuk(
                        id = c.optString("id", "x"),
                        dk = c.optInt("dk", 0),
                        molalar = araliklar(c.optJSONArray("m")),
                        sayilmayan = c.optInt("s", 0)
                    )
                },
                duvar = duvarListe,
                gun = o.optString("gun", ""),
                deniz = denizListe,
                guncellendi = o.optLong("t", 0L)
            )
        }

        private fun araliklar(a: JSONArray?): List<IntArray> {
            if (a == null) return emptyList()
            val out = ArrayList<IntArray>(a.length())
            for (i in 0 until a.length()) {
                val p = a.optJSONArray(i) ?: continue
                if (p.length() < 2) continue
                out.add(intArrayOf(p.optInt(0), p.optInt(1)))
            }
            return out
        }

        /**
         * Hem KontrolWidget hem DuvarWidget için güncelleme yayını gönderir.
         */
        fun yenile(ctx: Context) {
            val yon = AppWidgetManager.getInstance(ctx) ?: return
            for (sinif in listOf(KontrolWidget::class.java, DuvarWidget::class.java)) {
                val idler = try {
                    yon.getAppWidgetIds(ComponentName(ctx, sinif))
                } catch (e: Exception) {
                    continue
                }
                if (idler == null || idler.isEmpty()) continue
                val niyet = Intent(ctx, sinif).apply {
                    action = AppWidgetManager.ACTION_APPWIDGET_UPDATE
                    putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, idler)
                }
                ctx.sendBroadcast(niyet)
            }
        }
    }
}
