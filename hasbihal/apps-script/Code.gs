/**
 * Hasbihal anketi: Google Apps Script arka ucu
 * ============================================
 * Bu proje, yanıtların yazılacağı Google E-Tablosuna bağlıdır
 * (E-Tablo → Uzantılar → Apps Script). Aynı projede "config.gs" adlı bir
 * dosya da olmalı: içeriği sitedeki config.js ile birebir aynı.
 *
 * Web uygulaması adresi (…/exec) tek uç noktadır:
 *   GET                       → sağlık kontrolü (tarayıcıda açıp bakabilirsin)
 *   POST {action: "submit"}   → yanıtı kaydeder
 * Okuma ucu yoktur: yanıtları yalnızca E-Tablonun sahibi görür.
 *
 * Site istekleri "text/plain" gövdeyle gönderir. Böylece tarayıcı CORS ön
 * isteği (OPTIONS) yapmaz; Apps Script OPTIONS isteklerine yanıt veremez.
 *
 * İlk kurulum: düzenleyicide üstteki listeden kurulum'u seçip Çalıştır'a bas.
 */

const SHEET_NAME = 'Yanıtlar';
const MAX_BODY_CHARS = 20000;
const DEDUP_TTL_SECONDS = 6 * 60 * 60; // CacheService en fazla 6 saat tutar
const LOCK_WAIT_MS = 10000;
const PROP_SPREADSHEET_ID = 'SPREADSHEET_ID';

// Tablo düzeni: Zaman | Tur | <sorular, config sırasıyla> | Kayıt No
const COLS_BEFORE = ['Zaman', 'Tur'];
const COLS_AFTER = ['Kayıt No'];

/* ───────────────────────── Uç noktalar ───────────────────────── */

function doGet() {
  const props = PropertiesService.getScriptProperties();
  let problem = '';
  try {
    checkConfig_();
  } catch (err) {
    problem = err.message;
  }
  if (!problem && !props.getProperty(PROP_SPREADSHEET_ID)) {
    problem = 'Kurulum yapılmamış: düzenleyicide kurulum fonksiyonunu bir kez çalıştır.';
  }
  return json_({
    ok: !problem,
    service: 'hasbihal-anket',
    questions: typeof ANKET === 'undefined' ? 0 : ANKET.questions.length,
    message: problem || 'Çalışıyor.',
  });
}

function doPost(e) {
  try {
    checkConfig_();
    const raw = e && e.postData ? e.postData.contents : '';
    if (!raw) return json_(fail_('bad_request', 'İstek boş geldi.'));
    if (raw.length > MAX_BODY_CHARS) return json_(fail_('too_large', 'İstek çok büyük.'));

    let body;
    try {
      body = JSON.parse(raw);
    } catch (err) {
      return json_(fail_('bad_request', 'İstek okunamadı.'));
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return json_(fail_('bad_request', 'İstek okunamadı.'));
    }

    if (body.action === 'submit') return json_(submit_(body));
    return json_(fail_('bad_request', 'Bilinmeyen işlem.'));
  } catch (err) {
    if (err && err.code === 'not_configured') return json_(fail_('not_configured', err.message));
    console.error(err && err.stack ? err.stack : err);
    return json_(fail_('server_error', 'Sunucuda beklenmedik bir hata oluştu.'));
  }
}

/* ───────────────────────── Yanıt kaydetme ───────────────────────── */

function submit_(body) {
  // Bal küpü: insanlar görmez, botlar doldurur. Sessizce kabul et, kaydetme.
  if (typeof body.hp === 'string' && body.hp.trim() !== '') return { ok: true };

  const id = typeof body.id === 'string' ? body.id : '';
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(id)) return fail_('bad_request', 'Kayıt numarası geçersiz.');

  const round = typeof body.round === 'string' ? body.round.trim() : '';
  if (!/^[A-Za-z0-9._-]{1,40}$/.test(round)) return fail_('bad_request', 'Anket turu geçersiz.');

  const checked = validateAnswers_(body.answers);
  if (!checked.ok) return fail_('invalid', checked.message, { field: checked.field });

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(LOCK_WAIT_MS)) {
    return fail_('busy', 'Şu an çok yoğun, birkaç saniye sonra tekrar dene.');
  }
  try {
    // Aynı gönderim iki kez gelirse (çift dokunma, ağ tekrarı) tek satır yaz.
    const cache = CacheService.getScriptCache();
    const seenKey = 'seen:' + id;
    if (cache.get(seenKey)) return { ok: true, duplicate: true };

    const sheet = sheet_();
    sheet.appendRow(rowFor_(new Date(), round, checked.values, id));
    SpreadsheetApp.flush();
    cache.put(seenKey, '1', DEDUP_TTL_SECONDS);
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

function validateAnswers_(answers) {
  if (!answers || typeof answers !== 'object' || Array.isArray(answers)) {
    return invalid_('', 'Yanıtlar eksik.');
  }
  const byId = {};
  ANKET.questions.forEach(function (q) { byId[q.id] = q; });

  const keys = Object.keys(answers);
  for (let i = 0; i < keys.length; i++) {
    if (!Object.prototype.hasOwnProperty.call(byId, keys[i])) {
      return invalid_(keys[i], 'Bilinmeyen soru.');
    }
  }

  const values = {};
  for (let i = 0; i < ANKET.questions.length; i++) {
    const q = ANKET.questions[i];
    let v = answers[q.id];
    if (v === undefined || v === null) v = '';
    if (typeof v !== 'string') return invalid_(q.id, 'Yanıt biçimi hatalı: ' + q.text);

    if (q.type === 'choice') {
      v = v.normalize('NFC');
      if (v === '') {
        if (q.optional) { values[q.id] = ''; continue; }
        return invalid_(q.id, 'Bu soru boş kalamaz: ' + q.text);
      }
      const match = q.options.find(function (o) { return o.normalize('NFC') === v; });
      if (!match) return invalid_(q.id, 'Seçenek tanınmadı: ' + q.text);
      values[q.id] = match;
    } else {
      const clean = cleanText_(v);
      const max = q.maxLength || 1000;
      if (clean.length > max) return invalid_(q.id, 'Metin en fazla ' + max + ' karakter olabilir.');
      if (clean === '' && !q.optional) return invalid_(q.id, 'Bu alan boş kalamaz: ' + q.text);
      values[q.id] = clean;
    }
  }
  return { ok: true, values: values };
}

function cleanText_(s) {
  return s
    .normalize('NFC')
    .replace(/\r\n?/g, '\n')
    // Kontrol karakterleri (sekme ve satır sonu hariç) ve yön değiştiren görünmez karakterler
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F‪-‮⁦-⁩]/g, '')
    .replace(/\n{4,}/g, '\n\n\n')
    .trim();
}

function rowFor_(when, round, values, id) {
  const cells = [when, asText_(round)];
  ANKET.questions.forEach(function (q) { cells.push(asText_(values[q.id] || '')); });
  cells.push(asText_(id));
  return cells;
}

// Baştaki kesme işareti hücreyi düz metin yapar: "=..." formül olarak çalışmaz,
// "10/10" tarihe, "007" sayıya dönüşmez. Tabloda kesme işareti görünmez.
function asText_(s) {
  return s === '' ? '' : "'" + s;
}

/* ───────────────────────── Kurulum ve yardımcılar ───────────────────────── */

/**
 * Bir kez çalıştır: tablonun kimliğini kaydeder ve "Yanıtlar" sayfasını hazırlar.
 * Soruları değiştirdikten sonra tekrar çalıştırırsan başlık satırı güncellenir.
 */
function kurulum() {
  checkConfig_();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) {
    throw new Error('Bu proje bir E-Tabloya bağlı değil. Apps Script\'i E-Tablonun içinden (Uzantılar → Apps Script) aç.');
  }
  const props = PropertiesService.getScriptProperties();
  props.setProperty(PROP_SPREADSHEET_ID, ss.getId());

  let sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    const sheets = ss.getSheets();
    if (sheets.length === 1 && sheets[0].getLastRow() === 0) {
      sheet = sheets[0].setName(SHEET_NAME); // yeni tablodaki boş sayfayı kullan
    } else {
      sheet = ss.insertSheet(SHEET_NAME, 0);
    }
  }
  prepareSheet_(sheet);
  console.log('Kurulum tamam. Yanıtlar "' + SHEET_NAME + '" sayfasına yazılacak.');
}

function sheet_() {
  const id = PropertiesService.getScriptProperties().getProperty(PROP_SPREADSHEET_ID);
  if (!id) throw setupError_();
  const ss = SpreadsheetApp.openById(id);
  let sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME, 0);
    prepareSheet_(sheet);
  }
  return sheet;
}

function prepareSheet_(sheet) {
  const header = COLS_BEFORE.concat(ANKET.questions.map(function (q) { return q.text; }), COLS_AFTER);
  sheet.getRange(1, 1, 1, header.length)
    .setValues([header.map(asText_)])
    .setFontWeight('bold')
    .setWrap(true)
    .setVerticalAlignment('top');
  sheet.setFrozenRows(1);
  if (sheet.getMaxRows() > 1) sheet.getRange(2, 1, sheet.getMaxRows() - 1, 1).setNumberFormat('dd.mm.yyyy hh:mm');
  sheet.setColumnWidth(1, 130);
  sheet.setColumnWidth(2, 100);
  ANKET.questions.forEach(function (q, qi) {
    const col = COLS_BEFORE.length + qi + 1;
    sheet.setColumnWidth(col, q.type === 'text' ? 360 : 220);
    if (q.type === 'text') sheet.getRange(1, col, sheet.getMaxRows(), 1).setWrap(true);
  });
}

function checkConfig_() {
  if (typeof ANKET === 'undefined') {
    throw configError_('config.gs bulunamadı: sitedeki config.js içeriğini "config.gs" adlı bir dosyaya yapıştır.');
  }
  const seen = {};
  ANKET.questions.forEach(function (q) {
    if (!q || typeof q.id !== 'string' || !/^[A-Za-z0-9_-]{1,40}$/.test(q.id)) {
      throw configError_('Geçersiz soru kimliği: ' + (q && q.id));
    }
    if (seen[q.id]) throw configError_('Aynı soru kimliği iki kez kullanılmış: ' + q.id);
    seen[q.id] = true;
    if (q.type === 'choice') {
      if (!Array.isArray(q.options) || q.options.length < 2) {
        throw configError_(q.id + ' sorusunda en az iki seçenek olmalı.');
      }
      const uniq = {};
      q.options.forEach(function (o) {
        if (typeof o !== 'string' || !o) throw configError_(q.id + ' sorusunda boş seçenek var.');
        if (uniq[o]) throw configError_(q.id + ' sorusunda aynı seçenek iki kez var: ' + o);
        uniq[o] = true;
      });
    } else if (q.type !== 'text') {
      throw configError_(q.id + ' sorusunun türü tanınmadı: ' + q.type);
    }
  });
}

// Kurulum/yapılandırma hataları: mesaj sitedeki konsola ve doGet'e olduğu gibi iletilir.
function configError_(message) {
  const err = new Error(message);
  err.code = 'not_configured';
  return err;
}

function setupError_() {
  const err = new Error('Kurulum yapılmamış: Apps Script düzenleyicisinde kurulum fonksiyonunu bir kez çalıştır.');
  err.code = 'not_configured';
  return err;
}

function invalid_(field, message) {
  return { ok: false, field: field, message: message };
}

function fail_(code, message, extra) {
  const out = { ok: false, error: code, message: message };
  if (extra) Object.keys(extra).forEach(function (k) { out[k] = extra[k]; });
  return out;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
