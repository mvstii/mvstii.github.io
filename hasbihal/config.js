/*
 * Hasbihal anketi: tek ayar dosyası.
 *
 * Bu dosya iki yerde kullanılır:
 *   1) Sitede: sorular ve seçenekler buradan çizilir.
 *   2) Apps Script'te: içeriği "config.gs" adlı dosyaya aynen yapıştırılır.
 *      Sunucu gelen yanıtları bu listeye göre doğrular.
 *
 * Soru ya da seçenek değiştirirsen İKİ yeri de güncelle, sonra Apps Script'te
 * yeni sürüm dağıt (README'de "Soruları değiştirmek" bölümü).
 */
const ANKET = {
  // Apps Script web uygulamasının adresi (…/exec ile biter).
  // Boş kalırsa site demo modunda çalışır: yanıtlar kaydedilmez.
  apiUrl: "https://script.google.com/macros/s/AKfycbyjQh3NQvukzvR8T1uMrQZz38oIE8aIatmWjPQm5zOsC2wYm8y5-guK1GAy-tky8cbT/exec",

  // Buluşma turu. Yeni bir hasbihal için değiştir (ör. "hasbihal-2"):
  // tablodaki "Tur" sütunu buluşmaları ayırır, aynı cihazdan yeniden yanıt verilebilir.
  round: "hasbihal-1",

  title: "hasbihal",

  // Sohbetin açılış mesajları (her satır ayrı bir balon).
  greeting: [
    "Selam! Buluşma nasıldı, merak ediyoruz.",
    "Dört kısa soru var, sonunda da önerilerini yazabilirsin. İsim sormuyoruz, yanıtlar anonim.",
  ],

  // type "choice": tek seçim. type "text": yazılı yanıt.
  // id'ler tablodaki sütunları eşleştirir; yanıt toplanmaya başladıktan sonra değiştirme.
  questions: [
    {
      id: "kalite",
      type: "choice",
      text: "Sohbetin kalitesi nasıldı?",
      options: ["Çok iyiydi", "Aşırı iyiydi", "Baya baya iyiydi", "Fazla iyiydi"],
    },
    {
      id: "konular",
      type: "choice",
      text: "Sohbet konuları ve yaklaşımlar nasıldı?",
      options: ["Fazla iyiydi", "Farklı ufuklar açtı", "İnanılmaz iyiydi", "Efsaneviydi"],
    },
    {
      id: "keyif",
      type: "choice",
      text: "Yeterince keyif aldın mı?",
      options: ["Baya keyif aldım", "Aşırı keyif aldım", "Baya çok keyif aldım", "İnanılmaz keyif aldım"],
    },
    {
      id: "tekrar",
      type: "choice",
      text: "Tekrar bir hasbihal buluşmasını ne kadar iple çekiyorsun?",
      options: [
        "Çok iple çekiyorum",
        "Aşırı çok iple çekiyorum",
        "Baya baya çok iple çekiyorum",
        "Keşke yarın tekrar hasbihal etsek aşırı sabırsızlanıyorum",
      ],
    },
    {
      id: "oneri",
      type: "text",
      text: "Son olarak, önerilerin ve isteklerin neler?",
      hint: "İstersen boş bırakabilirsin.",
      placeholder: "Önerini ya da isteğini yaz…",
      maxLength: 1000,
      optional: true,
    },
  ],

  // Gönderildikten sonra görünen mesaj.
  thanks: "Yanıtın bize ulaştı, teşekkürler! Bir sonraki hasbihalde görüşmek üzere.",
};
