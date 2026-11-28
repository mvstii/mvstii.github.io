/* Hasbihal anketi: sohbet akışı.
 * config.js'den sonra yüklenir; soruları ANKET nesnesinden çizer.
 */
(function () {
  'use strict';

  var form = document.getElementById('anket');
  var progressEl = document.getElementById('progress');
  var hpInput = document.getElementById('hp');
  if (!form) return;

  if (typeof ANKET === 'undefined') {
    form.appendChild(hostBubble('Anket yüklenemedi: config.js bulunamadı.'));
    return;
  }

  var cfg = ANKET;
  var steps = [];
  var sendArea = null; // son soru yazılı değilse ayrı bir "Gönder" alanı
  var typingEl = null;
  var reached = -1; // açılmış en ileri adımın sırası
  var lastPointerAt = 0;
  var sending = false;
  var sent = false;
  var submissionId = newId();
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var demo = !cfg.apiUrl;
  var sentKey = 'hasbihal:gonderildi:' + cfg.round;
  var choiceCount = cfg.questions.filter(isChoice).length;

  setTitle();
  document.getElementById('demo-notice').hidden = !demo;
  render();

  form.addEventListener('pointerdown', function (e) {
    if (e.target.closest('.chip')) lastPointerAt = Date.now();
  }, true);
  form.addEventListener('click', onClick);
  form.addEventListener('change', onChange);
  form.addEventListener('keydown', onKeydown);
  form.addEventListener('input', onInput);
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    send();
  });

  /* ───────────── Çizim ───────────── */

  function setTitle() {
    var t = cfg.title || 'hasbihal';
    document.getElementById('baslik').textContent = t;
    document.title = t.charAt(0).toLocaleUpperCase('tr') + t.slice(1) + ' anketi';
  }

  function render() {
    // Bal küpü alanı dışındaki her şeyi temizle
    Array.prototype.slice.call(form.children).forEach(function (child) {
      if (!child.contains(hpInput)) form.removeChild(child);
    });
    form.classList.remove('is-busy', 'is-sent');
    steps = [];
    sendArea = null;
    reached = -1;
    sending = false;
    sent = false;
    submissionId = newId();

    var greeting = cfg.greeting || [];
    if (alreadySent()) {
      // Tekrar gelene yalnızca selam ve bilgi: soruların tanıtımı burada gereksiz.
      if (greeting[0]) form.appendChild(hostBubble(greeting[0]));
      renderReturning();
      return;
    }
    greeting.forEach(function (line) {
      form.appendChild(hostBubble(line));
    });

    progressEl.hidden = false;
    cfg.questions.forEach(function (q, i) {
      var step = isChoice(q) ? buildChoiceStep(q, i) : buildTextStep(q, i);
      steps.push(step);
      form.appendChild(step.root);
    });

    var last = cfg.questions[cfg.questions.length - 1];
    if (!last || isChoice(last)) {
      sendArea = buildSendArea();
      form.appendChild(sendArea.root);
    }

    typingEl = el('div', { class: 'typing', hidden: '', 'aria-hidden': 'true' }, [el('span'), el('span'), el('span')]);
    form.appendChild(typingEl);

    buildProgress();
    reveal(0, true);
  }

  function renderReturning() {
    progressEl.hidden = true;
    var box = el('div', { class: 'closing' });
    box.appendChild(hostBubble('Bu cihazdan yanıtın zaten bize ulaşmış, teşekkürler!'));
    var again = el('button', { type: 'button', class: 'text-btn' }, 'Yeni bir yanıt gönder');
    again.addEventListener('click', function () {
      forgetSent();
      render();
      focusStep(steps[0]);
    });
    box.appendChild(again);
    form.appendChild(box);
  }

  function buildChoiceStep(q, index) {
    var qid = 'soru-' + q.id;
    var root = el('div', { class: 'step', 'data-state': 'pending', hidden: '' });
    var bubble = el('p', { class: 'bubble from-host', id: qid, tabindex: '-1' }, [
      el('span', { class: 'vh' }, 'Soru ' + (index + 1) + ' / ' + choiceCount + ': '),
      q.text,
    ]);
    var replies = el('div', { class: 'replies', role: 'radiogroup', 'aria-labelledby': qid, 'aria-required': 'true' });
    q.options.forEach(function (option, i) {
      var input = el('input', { type: 'radio', name: q.id, value: option, id: qid + '-' + i });
      replies.appendChild(el('label', { class: 'chip' }, [input, el('span', { class: 'chip-face' }, option)]));
    });
    var cont = el('button', { type: 'button', class: 'btn btn-quiet continue', 'data-action': 'continue', hidden: '' }, 'Devam');
    var answerBubble = el('p', { class: 'bubble from-me', tabindex: '-1' });
    var edit = el('button', { type: 'button', class: 'text-btn edit', 'data-action': 'edit', 'aria-label': 'Yanıtını değiştir: ' + q.text }, 'Değiştir');
    var answered = el('div', { class: 'answered' }, [answerBubble, edit]);

    root.appendChild(bubble);
    root.appendChild(replies);
    root.appendChild(cont);
    root.appendChild(answered);
    return { q: q, root: root, bubble: bubble, replies: replies, cont: cont, answerBubble: answerBubble, timer: 0 };
  }

  function buildTextStep(q, index) {
    var qid = 'soru-' + q.id;
    var isLast = index === cfg.questions.length - 1;
    var root = el('div', { class: 'step', 'data-state': 'pending', hidden: '' });
    var bubble = el('p', { class: 'bubble from-host', id: qid, tabindex: '-1' }, q.text);
    root.appendChild(bubble);
    if (q.hint) root.appendChild(el('p', { class: 'step-hint' }, q.hint));

    var max = q.maxLength || 1000;
    var textarea = el('textarea', {
      id: qid + '-metin',
      name: q.id,
      rows: '3',
      maxlength: String(max),
      placeholder: q.placeholder || '',
      'aria-labelledby': qid,
    });
    var counter = el('span', { class: 'counter', 'aria-hidden': 'true' }, '');
    var action = isLast
      ? el('button', { type: 'submit', class: 'btn send' }, 'Gönder')
      : el('button', { type: 'button', class: 'btn', 'data-action': 'continue' }, 'Devam');
    var composer = el('div', { class: 'composer' }, [textarea, el('div', { class: 'composer-row' }, [counter, action])]);
    root.appendChild(composer);

    var answerBubble = el('p', { class: 'bubble from-me', tabindex: '-1' });
    var edit = el('button', { type: 'button', class: 'text-btn edit', 'data-action': 'edit', 'aria-label': 'Yanıtını değiştir: ' + q.text }, 'Değiştir');
    var answered = el('div', { class: 'answered' }, [answerBubble, edit]);
    root.appendChild(answered);

    var error = el('p', { class: 'bubble from-host is-error', role: 'alert', hidden: '' });
    root.appendChild(error);

    return {
      q: q, root: root, bubble: bubble, textarea: textarea, counter: counter, max: max,
      action: action, answered: answered, answerBubble: answerBubble, error: error, isLast: isLast,
    };
  }

  function buildSendArea() {
    var root = el('div', { class: 'send-area', hidden: '' });
    var bubble = el('p', { class: 'bubble from-host', tabindex: '-1' }, 'Hazırsan gönderelim.');
    var button = el('button', { type: 'submit', class: 'btn send' }, 'Gönder');
    var error = el('p', { class: 'bubble from-host is-error', role: 'alert', hidden: '' });
    root.appendChild(bubble);
    root.appendChild(button);
    root.appendChild(error);
    return { root: root, bubble: bubble, action: button, error: error };
  }

  function buildProgress() {
    progressEl.textContent = '';
    progressEl.setAttribute('aria-valuemax', String(choiceCount));
    for (var i = 0; i < choiceCount; i++) progressEl.appendChild(el('span'));
    updateProgress();
  }

  function updateProgress() {
    var done = steps.filter(function (s) { return isChoice(s.q) && s.root.dataset.state === 'answered'; }).length;
    var bars = progressEl.children;
    for (var i = 0; i < bars.length; i++) bars[i].classList.toggle('is-done', i < done);
    progressEl.setAttribute('aria-valuenow', String(done));
    progressEl.setAttribute('aria-valuetext', choiceCount + ' sorudan ' + done + ' tanesi yanıtlandı');
  }

  /* ───────────── Akış ───────────── */

  // i. adımı aç. instant: sayfa ilk açılırken bekleme ve odak kaydırma yok.
  function reveal(i, instant) {
    if (i <= reached) return;
    reached = i;
    var step = steps[i];
    var target = step ? step.root : sendArea && sendArea.root;
    if (!target) return;

    var show = function () {
      target.hidden = false;
      if (step) step.root.dataset.state = 'asking';
      if (!instant) {
        if (!reduceMotion) {
          target.classList.add('enter');
          target.addEventListener('animationend', function () { target.classList.remove('enter'); }, { once: true });
        }
        bringIntoView(target);
        focusStep(step || sendArea);
      }
    };
    if (instant || reduceMotion) show();
    else typing(target, show);
  }

  function typing(before, then) {
    form.insertBefore(typingEl, before);
    typingEl.hidden = false;
    bringIntoView(typingEl);
    setTimeout(function () {
      typingEl.hidden = true;
      then();
    }, 520);
  }

  function confirmStep(step) {
    if (sending || sent) return;
    var value = valueOf(step);
    if (isChoice(step.q) && !value) return;

    if (isChoice(step.q)) {
      step.answerBubble.textContent = value;
      step.cont.hidden = true;
    } else {
      step.answerBubble.textContent = value || '(boş bıraktın)';
    }
    step.root.dataset.state = 'answered';
    updateProgress();
    step.answerBubble.focus({ preventScroll: true });

    var index = steps.indexOf(step);
    if (index === reached) {
      reveal(index + 1, false);
    } else {
      // Önceki bir yanıt değişti: sırada bekleyen yere dön.
      var next = firstOpen();
      if (next) {
        bringIntoView(next.root);
        focusStep(next);
      }
    }
  }

  function editStep(step) {
    if (sending || sent) return;
    step.root.dataset.state = 'asking';
    if (isChoice(step.q)) {
      step.cont.hidden = !valueOf(step);
      updateProgress();
      var checked = step.replies.querySelector('input:checked') || step.replies.querySelector('input');
      checked.focus({ preventScroll: true });
    } else {
      step.textarea.focus({ preventScroll: true });
    }
    bringIntoView(step.root);
  }

  function firstOpen() {
    for (var i = 0; i <= reached && i < steps.length; i++) {
      if (steps[i].root.dataset.state === 'asking') return steps[i];
    }
    if (sendArea && !sendArea.root.hidden) return sendArea;
    return null;
  }

  function focusStep(step) {
    if (!step) return;
    if (step.replies) {
      var input = step.replies.querySelector('input:checked') || step.replies.querySelector('input');
      input.focus({ preventScroll: true });
    } else {
      // Yazı kutusunda klavyeyi kendiliğinden açmamak için soruya odaklan.
      step.bubble.focus({ preventScroll: true });
    }
  }

  /* ───────────── Olaylar ───────────── */

  function onClick(e) {
    var radio = e.target.closest('input[type="radio"]');
    if (radio) {
      var step = stepOf(radio);
      // Parmakla/fareyle seçince kendiliğinden ilerle; klavyede Enter ya da Devam beklenir.
      if (step && step.root.dataset.state === 'asking' && Date.now() - lastPointerAt < 1500) {
        clearTimeout(step.timer);
        step.timer = setTimeout(function () { confirmStep(step); }, reduceMotion ? 0 : 200);
      }
      return;
    }
    var actionEl = e.target.closest('[data-action]');
    if (!actionEl) return;
    var target = stepOf(actionEl);
    if (!target) return;
    if (actionEl.dataset.action === 'continue') confirmStep(target);
    if (actionEl.dataset.action === 'edit') editStep(target);
  }

  function onChange(e) {
    if (e.target.type !== 'radio') return;
    var step = stepOf(e.target);
    if (!step) return;
    // Parmakla seçimde adım kendiliğinden ilerler; klavyede "Devam" düğmesi görünür.
    step.cont.hidden = Date.now() - lastPointerAt < 1500;
  }

  function onKeydown(e) {
    if (e.key !== 'Enter') return;
    if (e.target.type === 'radio') {
      e.preventDefault();
      var step = stepOf(e.target);
      if (!step) return;
      if (!valueOf(step)) e.target.checked = true; // hiçbiri seçili değilse odaktakini seç
      confirmStep(step);
      return;
    }
    // Ctrl/Cmd + Enter yazı kutusundan gönderir
    if (e.target.tagName === 'TEXTAREA' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      var textStep = stepOf(e.target);
      if (textStep && textStep.isLast) send();
      else if (textStep) confirmStep(textStep);
    }
  }

  function onInput(e) {
    if (e.target.tagName !== 'TEXTAREA') return;
    var step = stepOf(e.target);
    if (!step) return;
    autoGrow(step.textarea);
    var len = step.textarea.value.length;
    step.counter.textContent = len > step.max * 0.8 ? len + ' / ' + step.max : '';
  }

  /* ───────────── Gönderim ───────────── */

  async function send() {
    if (sending || sent) return;
    var area = sendArea || steps[steps.length - 1];

    var open = steps.filter(function (s) { return isChoice(s.q) && s.root.dataset.state !== 'answered'; })[0];
    if (open) {
      showError(area, 'Önce şu soruyu yanıtla: ' + open.q.text);
      if (!open.root.hidden) {
        bringIntoView(open.root);
        focusStep(open);
      }
      return;
    }

    var answers = {};
    steps.forEach(function (s) { answers[s.q.id] = valueOf(s); });
    var payload = {
      action: 'submit',
      id: submissionId,
      round: cfg.round,
      answers: answers,
      hp: hpInput ? hpInput.value : '',
    };

    setBusy(area, true);
    try {
      var result = demo ? await fakeSend() : await post(payload);
      sent = true;
      rememberSent();
      finish(result);
    } catch (err) {
      console.warn('[anket] gönderilemedi:', err.code, err.message, err.detail || '');
      showError(area, messageFor(err));
    } finally {
      if (!sent) setBusy(area, false);
    }
  }

  function setBusy(area, busy) {
    sending = busy;
    form.classList.toggle('is-busy', busy);
    area.action.disabled = busy;
    area.action.textContent = busy ? 'Gönderiliyor…' : 'Gönder';
    steps.forEach(function (s) { if (s.textarea) s.textarea.readOnly = busy; });
    if (busy) area.error.hidden = true;
  }

  function showError(area, message) {
    area.error.textContent = message;
    area.error.hidden = false;
    bringIntoView(area.error);
  }

  function finish(result) {
    form.classList.remove('is-busy');
    form.classList.add('is-sent');
    steps.forEach(function (s) {
      if (s.textarea) {
        var v = s.textarea.value.trim();
        s.root.dataset.state = 'answered';
        s.answerBubble.textContent = v;
        s.answered.hidden = !v;
        s.error.hidden = true;
      }
    });
    if (sendArea) sendArea.root.hidden = true;
    var bars = progressEl.children;
    for (var i = 0; i < bars.length; i++) bars[i].classList.add('is-done');

    var closing = el('div', { class: 'closing', hidden: '' });
    var thanks = hostBubble(cfg.thanks || 'Teşekkürler!');
    thanks.setAttribute('tabindex', '-1');
    closing.appendChild(thanks);
    if (result && result.demo) closing.appendChild(hostBubble('(Demo modu: bu yanıt kaydedilmedi.)'));
    form.appendChild(closing);

    var show = function () {
      closing.hidden = false;
      if (!reduceMotion) closing.classList.add('enter');
      bringIntoView(closing);
      thanks.focus({ preventScroll: true });
    };
    if (reduceMotion) show();
    else typing(closing, show);
  }

  function post(payload) {
    // Ağ hatası ya da yoğunlukta bir kez daha dener; aynı kayıt numarası çift satırı önler.
    return window.HasbihalApi.post(cfg.apiUrl, payload, { retries: 1 });
  }

  function fakeSend() {
    return wait(700).then(function () { return { ok: true, demo: true }; });
  }

  function messageFor(err) {
    switch (err.code) {
      case 'network':
      case 'timeout':
        return 'Gönderilemedi: bağlantı kurulamadı. İnternetini kontrol edip yeniden dene.';
      case 'busy':
        return 'Şu an çok yoğun. Birkaç saniye sonra yeniden dene.';
      case 'invalid':
        return 'Yanıtlardan biri kabul edilmedi. Sayfayı yenileyip yeniden dene.';
      default:
        return 'Gönderilemedi: anket şu an yanıt alamıyor. Biraz sonra yeniden dene.';
    }
  }

  /* ───────────── Yardımcılar ───────────── */

  function isChoice(q) {
    return q.type === 'choice';
  }

  function valueOf(step) {
    if (step.replies) {
      var checked = step.replies.querySelector('input:checked');
      return checked ? checked.value : '';
    }
    return step.textarea ? step.textarea.value : '';
  }

  function stepOf(node) {
    for (var i = 0; i < steps.length; i++) {
      if (steps[i].root.contains(node)) return steps[i];
    }
    return null;
  }

  function bringIntoView(node) {
    var rect = node.getBoundingClientRect();
    var topGap = 56; // ilerleme çubuğunun altı
    var bottomGap = 24;
    var overflow = rect.bottom - (window.innerHeight - bottomGap);
    if (overflow > 0) {
      var room = rect.top - topGap;
      var by = Math.min(overflow, Math.max(room, 0));
      if (by > 0) window.scrollBy({ top: by, behavior: reduceMotion ? 'auto' : 'smooth' });
    } else if (rect.top < topGap) {
      window.scrollBy({ top: rect.top - topGap, behavior: reduceMotion ? 'auto' : 'smooth' });
    }
  }

  function autoGrow(textarea) {
    textarea.style.height = 'auto';
    textarea.style.height = textarea.scrollHeight + 'px';
  }

  function alreadySent() {
    try {
      return Boolean(window.localStorage.getItem(sentKey));
    } catch (e) {
      return false;
    }
  }

  function rememberSent() {
    try {
      window.localStorage.setItem(sentKey, new Date().toISOString());
    } catch (e) { /* gizli sekme vb. */ }
  }

  function forgetSent() {
    try {
      window.localStorage.removeItem(sentKey);
    } catch (e) { /* yok say */ }
  }

  function newId() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') return window.crypto.randomUUID();
    var bytes = new Uint8Array(16);
    window.crypto.getRandomValues(bytes);
    return Array.prototype.map.call(bytes, function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
  }

  function wait(ms) {
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
  }

  function hostBubble(text) {
    return el('p', { class: 'bubble from-host' }, text);
  }

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (name) { node.setAttribute(name, attrs[name]); });
    }
    if (children !== undefined) {
      (Array.isArray(children) ? children : [children]).forEach(function (child) {
        node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
      });
    }
    return node;
  }
})();
