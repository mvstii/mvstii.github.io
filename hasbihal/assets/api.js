/* Hasbihal anketi: Apps Script web uygulamasıyla konuşan küçük istemci.
 * Anket ve sonuçlar sayfası ikisi de bunu kullanır.
 */
(function (global) {
  'use strict';

  // Gövde text/plain gider (fetch, string gövdede bunu kendisi seçer).
  // Böylece tarayıcı CORS ön isteği yapmaz; Apps Script OPTIONS'a yanıt veremez.
  // Apps Script yanıtı 302 ile script.googleusercontent.com'a yönlendirir; fetch bunu izler.
  function post(url, payload, options) {
    var retries = options && typeof options.retries === 'number' ? options.retries : 0;
    var timeoutMs = (options && options.timeoutMs) || 20000;

    function attempt(n) {
      return request(url, payload, timeoutMs).catch(function (err) {
        if (n < retries && err.retryable) {
          return wait(1200 * (n + 1)).then(function () { return attempt(n + 1); });
        }
        throw err;
      });
    }
    return attempt(0);
  }

  async function request(url, payload, timeoutMs) {
    var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, timeoutMs);
    try {
      var res;
      try {
        res = await fetch(url, {
          method: 'POST',
          body: JSON.stringify(payload),
          credentials: 'omit',
          redirect: 'follow',
          signal: ctrl ? ctrl.signal : undefined,
        });
      } catch (e) {
        throw problem(e && e.name === 'AbortError' ? 'timeout' : 'network', e && e.message, true);
      }
      if (!res.ok) throw problem('http', 'HTTP ' + res.status, res.status >= 500);

      var data;
      try {
        data = await res.json();
      } catch (e) {
        throw problem('bad_response', 'Sunucu JSON döndürmedi', false);
      }
      if (!data || data.ok !== true) {
        var code = (data && data.error) || 'server_error';
        throw problem(code, (data && data.message) || 'Bilinmeyen hata', code === 'busy', data);
      }
      return data;
    } finally {
      clearTimeout(timer);
    }
  }

  function problem(code, message, retryable, detail) {
    var err = new Error(message || code);
    err.code = code;
    err.retryable = Boolean(retryable);
    err.detail = detail;
    return err;
  }

  function wait(ms) {
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
  }

  global.HasbihalApi = { post: post, wait: wait };
})(window);
