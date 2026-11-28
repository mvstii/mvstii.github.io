# Hasbihal anketi

Hasbihal buluşması sonrası için 4 soruluk, sohbet akışı şeklinde bir anket.

- **Anket:** Linki olan herkes açabilir, hesap gerekmez. Her soruda tek seçim yapılır, sonda isteğe bağlı bir öneri kutusu vardır.
- **Yanıtlar:** Senin Google hesabındaki bir Google E-Tablosuna yazılır. Bu tabloyu yalnızca sen görürsün. Sitede yanıtları okuyan bir yer yok.

```
Tarayıcı ──POST (text/plain)──▶ Apps Script web uygulaması ──▶ Google E-Tablo
(GitHub Pages: index.html,       (Code.gs + config.gs:            ("Yanıtlar" sayfası,
 config.js)                       doğrulama, kilit, tekilleştirme)  yalnızca sana açık)
```

Sunucu kiralamana ya da bir şey kurmana gerek yok. Kurulum iki parçadan oluşur: Google tarafı ve site.

---

## 1. Google tarafı: yanıtların yazılacağı tablo

1. [sheets.new](https://sheets.new) adresinden boş bir E-Tablo aç ve adını değiştir (ör. *Hasbihal yanıtları*).
2. Menüden **Uzantılar → Apps Script**'i aç. Türkçe arayüzde adı *Apps Komut Dosyası* olabilir.
3. Açılan `Kod.gs` (ya da `Code.gs`) dosyasının içini tamamen sil ve bu klasördeki `apps-script/Code.gs` içeriğini yapıştır.
4. Soldaki **Dosyalar** yanındaki **+** → **Komut dosyası** ile yeni bir dosya ekle, adını `config` koy. İçine bu klasördeki `config.js` dosyasının **tamamını** yapıştır.
5. Kaydet (Ctrl+S). Üstteki fonksiyon listesinden **kurulum**'u seç ve **Çalıştır**'a bas.
   - Google izin isteyecek: **İzinleri incele** → hesabını seç.
   - *"Google bu uygulamayı doğrulamadı"* uyarısı çıkarsa **Gelişmiş** → **… projesine git (güvenli değil)** → **İzin ver**. Bu uyarı, kendi yazdığın betikler için normaldir. Betik yalnızca senin E-Tablona yazma izni ister.
   - Alttaki **Yürütme günlüğü**'nde `Kurulum tamam.` satırını görmelisin. E-Tabloda başlıkları hazır bir **Yanıtlar** sayfası oluşur.
6. Sağ üstten **Dağıt → Yeni dağıtım**'a gir:
   - **Tür seçin** → ⚙️ → **Web uygulaması**
   - **Yürütme kimliği (Execute as):** *Ben*
   - **Erişimi olanlar (Who has access):** *Herkes*. Bu seçenek, ankete yalnızca **yanıt yazabilmeyi** açar; tablon yine sadece sende kalır. Aksi halde kimse yanıt gönderemez.
   - **Dağıt**'a bas, çıkan **Web uygulaması URL'sini** (…`/exec` ile biter) kopyala.
7. Kontrol etmek için bu URL'yi tarayıcıda aç. `{"ok":true, … "message":"Çalışıyor."}` görmelisin.

## 2. Site: GitHub Pages

Site, `mvstii.github.io` reposunun `hasbihal/` klasöründe duruyor ve **https://mvstii.github.io/hasbihal/** adresinde yayında. `main` dalına gönderilen her değişiklik 1-2 dakika içinde yayına girer.

`config.js` içindeki `apiUrl` satırında Apps Script web uygulamasının `/exec` adresi yazılı olmalı:

```js
apiUrl: "https://script.google.com/macros/s/AKfy…/exec",
```

## 3. Deneme

Anket linkini aç ve bir kez doldur. Gönderdikten sonra E-Tablonun **Yanıtlar** sayfasında yeni bir satır görmelisin. Deneme satırını sonra silebilirsin.

> `apiUrl` boşken site **demo modunda** çalışır. Bu modda anket uçtan uca denenebilir ama hiçbir şey kaydedilmez.

---

## Günlük kullanım

- **Paylaşmak:** Anket linkini WhatsApp, Instagram ya da istediğin yerden paylaş.
- **Yanıtları görmek:** E-Tablonun **Yanıtlar** sayfasında her yanıt bir satır olarak durur: zaman, buluşma turu, dört cevap ve öneri. Telefonda Google E-Tablolar uygulamasından da bakabilirsin. Bir sorunun dağılımını görmek için o sütunu seç ve **Veri → Sütun istatistikleri** (Data → Column stats) menüsünü aç; her seçeneğin kaç kez işaretlendiği orada görünür.
- **Gizlilik:** Tabloyu kimseyle paylaşmadığın sürece yanıtları sadece sen görürsün. Anketi dolduranlar yalnızca kendi cevaplarını görür.
- **Yeni bir buluşma:** `config.js` içinde `round: "hasbihal-1"` değerini değiştir (ör. `"hasbihal-2"`) ve push'la. Apps Script'e dokunmana gerek yok. Tablodaki **Tur** sütunu buluşmaları birbirinden ayırır, aynı cihazdan yeniden yanıt da verilebilir.

## Soruları ya da seçenekleri değiştirmek

Sorular tek bir dosyada durur: `config.js`. Sunucu, gelen yanıtı bu listeye göre doğrular. Bu yüzden **iki kopyanın aynı kalması** gerekir:

1. `config.js`'i düzenle ve push'la.
2. Aynı içeriği Apps Script'teki `config.gs` dosyasına yapıştır ve kaydet.
3. **Dağıt → Dağıtımları yönet** → kalem simgesi → **Sürüm: Yeni sürüm** → **Dağıt**. URL değişmez. Bu adım atlanırsa Apps Script eski kodla çalışmaya devam eder.
4. Başlık satırının güncellenmesi için **kurulum**'u bir kez daha çalıştır. Var olan yanıtlar silinmez.
5. Anketi bir kez doldurarak dene. İki kopya farklı kalırsa yanıt kaydedilmez ve ankette "Yanıtlardan biri kabul edilmedi" uyarısı çıkar.

Yanıt toplanmaya başladıktan sonra soruların `id` değerlerini değiştirme. Soruları tamamen değiştireceksen önce E-Tablodaki **Yanıtlar** sayfasının adını değiştir (ör. *Yanıtlar (eski)*), sonra **kurulum**'u çalıştır. Böylece yeni sorular için temiz bir sayfa açılır.

## Sorun giderme

| Belirti | Neden / çözüm |
|---|---|
| Ankette "anket şu an yanıt alamıyor" | `/exec` URL'sini tarayıcıda aç. Google giriş sayfası çıkıyorsa dağıtımdaki erişim *Herkes* değildir. "Kurulum yapılmamış" yazıyorsa **kurulum**'u çalıştır. Kodu yeni değiştirdiysen yeni sürüm dağıtmayı unutmuş olabilirsin. Ayrıntı tarayıcı konsolunda `[anket]` satırında görünür. |
| Ankette "Yanıtlardan biri kabul edilmedi" | `config.js` ile `config.gs` farklı. Yukarıdaki adımları uygula. |
| Sayfanın üstünde demo uyarısı | `config.js` içindeki `apiUrl` boş ya da push'lanmamış. |
| Değişiklik sitede görünmüyor | GitHub Pages 1-2 dakikada güncellenir. Sayfayı sert yenilemeyi dene (Ctrl+Shift+R). |

---

## Nasıl çalışıyor (teknik notlar)

- **Derleme adımı yok.** Düz HTML, CSS ve JS kullanılıyor, dış bağımlılık yok. Yazı tipleri (Bitter, Fira Sans) Türkçe karakterlere göre küçültülüp repoya konuldu, Google Fonts'a istek gitmez.
- **Yalnızca yazma ucu var.** Web uygulaması yanıt kabul eder ama hiçbir yanıtı geri döndürmez. Okuma yalnızca E-Tablo üzerinden ve yalnızca sahibine açık.
- **CORS:** İstekler `text/plain` gövdeyle gider. Böylece tarayıcı ön istek (OPTIONS) yapmaz; Apps Script OPTIONS'a yanıt veremez. Apps Script yanıtı 302 ile `script.googleusercontent.com`'a yönlendirir, fetch bunu izler. Çerez gönderilmez (`credentials: 'omit'`).
- **Doğrulama sunucuda:** Bilinmeyen soru, listede olmayan seçenek, boş zorunlu soru, 1000 karakterden uzun metin ve bozuk istek reddedilir. Türkçe karakterler Unicode NFC'ye göre karşılaştırılır.
- **Eşzamanlılık ve tekrar:** Yazma işlemi `LockService` ile sıraya girer. Her gönderimin tarayıcıda üretilen bir kayıt numarası (UUID) vardır. Ağ hatasında site bir kez kendiliğinden yeniden dener ve aynı numara 6 saat boyunca ikinci satır oluşturmaz (`CacheService`).
- **Tablo güvenliği:** Tüm metinler başına `'` eklenerek yazılır. Böylece `=…` formül olarak çalışmaz, `10/10` tarihe ya da `007` sayıya dönüşmez. Kontrol karakterleri ve metnin yönünü değiştiren görünmez karakterler temizlenir.
- **Spam:** Gizli bir "bal küpü" alanı var. Botlar bu alanı doldurursa yanıt kabul edilmiş gibi görünür ama kaydedilmez.
- **Gizlilik:** İsim, e-posta ya da IP saklanmaz. Tabloya yalnızca zaman, buluşma turu, yanıtlar ve rastgele kayıt numarası yazılır. Tarayıcıda yalnızca "bu turda gönderildi" bilgisi tutulur.
- **Web uygulamasında tabloya erişim:** Google'ın belgelerine göre `getActiveSpreadsheet()` web uygulaması bağlamında çalışmaz. Bu yüzden **kurulum** tablonun kimliğini kaydeder, web uygulaması tabloyu `openById` ile açar.
- **Erişilebilirlik:** Anket yalnızca klavyeyle doldurulabilir: Tab ile seçeneklere gel, oklarla seç, Enter ile ilerle, Ctrl+Enter ile gönder. Seçenekler `radiogroup` olarak işaretli. "Hareketi azalt" ayarı açıksa animasyon ve "yazıyor…" beklemesi kapanır.
- **Sınırlar:** Ücretsiz Google hesabında Apps Script aynı anda en fazla 30 isteği karşılayabilir. Bir buluşmanın anketi için bu fazlasıyla yeterli.

## Testler

Testler (arka uç için 23, tarayıcıda uçtan uca 14 test) bu klasörde değil, projenin zip halindeki `test/` klasöründe duruyor.

## Dosyalar

```
index.html            anket
config.js             sorular ve ayarlar (Apps Script'te config.gs olarak da durur)
apps-script/Code.gs   Apps Script arka ucu
assets/               stil, betikler, çay bardağı simgesi, yazı tipleri (OFL lisanslı)
```
