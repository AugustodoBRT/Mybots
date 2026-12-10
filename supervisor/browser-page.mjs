// These functions also run in Android's WebView; keep them self-contained.
export function readPage({ query = '', limit = 5, main = false, maxChars = 6000 } = {}) {
  const elements = [], texts = [];
  const clean = value => String(value || '').replace(/\s+/g, ' ').trim().slice(0, 200);
  const normalize = value => clean(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const words = normalize(query).split(/\s+/).filter(word => !['botao','campo','link','de','o','a'].includes(word));
  window.__mybotsNext ||= 1;
  let frame = 0;
  const visit = (doc, ox = 0, oy = 0, parentFrame = '') => {
    const win = doc.defaultView;
    for (const el of doc.querySelectorAll('a[href],button,input:not([type=hidden]),textarea,select,[role=button],[role=link],[role=tab],[onclick],[contenteditable=true],summary')) {
      if (elements.length >= 300) break;
      if (main && el.closest('nav,header,footer,aside,[role=navigation],[role=banner],[role=contentinfo]')) continue;
      const r = el.getBoundingClientRect(), style = win.getComputedStyle(el);
      const visible = r.width > 0 && r.height > 0 && style.visibility !== 'hidden' && style.display !== 'none';
      if (!visible && el.type !== 'file') continue;
      if (!el.dataset.mybotsId) el.dataset.mybotsId = String(window.__mybotsNext++);
      const kind = el.type === 'password' ? 'password' : el.type === 'file' ? 'file' : el.type === 'submit' || el.type === 'image' || el.tagName === 'BUTTON' && el.type !== 'button' && el.form ? 'submit' : el.tagName.toLowerCase();
      const label = clean(el.getAttribute('aria-label') || (el.labels?.[0]?.innerText) || el.getAttribute('placeholder') || el.textContent || el.title || el.name || el.getAttribute('href'));
      const item = { id: Number(el.dataset.mybotsId), kind, label };
      if (visible && r.bottom > 0 && r.right > 0 && r.top < win.innerHeight && r.left < win.innerWidth) item.box = { x: Math.round(r.x + ox), y: Math.round(r.y + oy), w: Math.round(r.width), h: Math.round(r.height) };
      if (parentFrame) item.frame = parentFrame;
      if (el.tagName === 'SELECT') item.options = [...el.options].map(o => clean(o.text)).slice(0, 50);
      if (query) {
        const haystack = normalize([label, el.textContent, el.placeholder, el.getAttribute('aria-label'), el.title, el.name].join(' '));
        item.score = words.reduce((score, word) => score + (haystack.includes(word) ? 1 : 0), 0);
      }
      elements.push(item);
    }
    const copy = (main && doc.querySelector('main,[role=main],article') || doc.body)?.cloneNode(true);
    copy?.querySelectorAll('input,textarea,script,style,noscript,[data-mybots-marks]' + (main ? ',nav,header,footer,aside,[role=navigation],[role=banner],[role=contentinfo]' : '')).forEach(el => el.remove());
    // Separate block text before concatenating it, including consecutive card numbers.
    copy?.querySelectorAll('p,div,li,section,article,header,footer,main,aside,nav,table,tr,td,th,ul,ol,h1,h2,h3,h4,h5,h6,br').forEach(el => { el.prepend('\n'); el.append('\n'); });
    texts.push((copy?.textContent || '').replace(/[^\S\n]+/g, ' ').replace(/\n+/g, '\n'));
    for (const el of doc.querySelectorAll('iframe')) {
      try {
        if (!el.contentDocument?.body || el.contentWindow.location.origin !== location.origin) continue;
        const r = el.getBoundingClientRect(); visit(el.contentDocument, ox + r.x, oy + r.y, `frame:${++frame}`);
      } catch {}
    }
  };
  visit(document);
  return { text: texts.join('\n').slice(0, Math.max(500, Math.min(20000, maxChars))), elements: query ? elements.filter(el => el.score > 0).sort((a, b) => b.score - a.score).slice(0, limit) : elements, scroll: { y: scrollY, height: document.documentElement.scrollHeight } };
}

// Preview visible message fields only. Passwords, verification codes and payment fields stay in the browser.
export function submissionFields(el) {
  const container = el?.form || el?.closest('[role="dialog"]');
  if (!container) return [];
  const fields = [];
  for (const field of container.querySelectorAll('input, textarea, [contenteditable="true"][role="textbox"], [email]')) {
    if (!field.getClientRects().length) continue;
    const label = String(field.getAttribute('aria-label') || field.labels?.[0]?.textContent || field.getAttribute('placeholder') || field.name || '').trim();
    if (/pass|senha|code|código|otp|cartão|card|cc-|cvv|cvc/i.test(label + ' ' + field.name + ' ' + field.autocomplete) ||
        ['password', 'hidden'].includes(field.type)) continue;
    const email = field.getAttribute('email');
    if (email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fields.push({ label: 'Destinatário', value: email });
    else if (/^(cc|bcc|cco)$/i.test(label) && field.value) fields.push({ label, value: field.value });
    else if ((field.type === 'email' || /^(to|para|recipient.*|destinat[aá]rio.*)$/i.test(label)) && field.value) fields.push({ label: 'Destinatário', value: field.value });
    else if (/^(subject|assunto)$/i.test(label) && field.value) fields.push({ label: 'Assunto', value: field.value });
    else if (field.tagName === 'TEXTAREA' || /message|mensagem|corpo do e-mail|body/i.test(label)) {
      const value = field.value ?? field.innerText;
      if (value) fields.push({ label: 'Mensagem', value });
    }
  }
  return fields;
}

export function isSubmission(el, action, label) {
  if (!el) return false;
  if (action === 'key' || action === 'type') return Boolean(el.form || el.closest('[role="dialog"]'));
  return el.type === 'submit' || el.type === 'image' ||
    el.matches('button, a, [role="button"]') && /^(enviar|send|publicar|postar|post|apagar|excluir|delete|remover|pagar|comprar|pay|buy|place order)(?=$|[\s!(])/i.test(label.trim());
}

export function inspectPoint(args, fieldsFor, submits) {
  let doc = document, el = args.action === 'key' ? doc.activeElement : doc.elementFromPoint(args.x, args.y), dx = 0, dy = 0;
  while (el?.tagName === 'IFRAME') {
    try { const r = el.getBoundingClientRect(); doc = el.contentDocument; if (!doc) break; dx += r.x; dy += r.y; el = args.action === 'key' ? doc.activeElement : doc.elementFromPoint(args.x - dx, args.y - dy); } catch { break; }
  }
  el = el?.closest('button,a,input,textarea,select,[role=button],[contenteditable=true]') || el;
  const box = el?.getBoundingClientRect?.(), rect = box && box.width > 0 ? { x: box.x + dx, y: box.y + dy, width: box.width, height: box.height } : null;
  const label = String(el?.getAttribute('aria-label') || el?.textContent || el?.name || '').replace(/\s+/g, ' ').slice(0, 200);
  const write = submits(el, args.action, label);
  return { kind: el?.type === 'password' ? 'password' : write ? 'submit' : 'field', label, url: location.href, rect, ...(write ? { fields: fieldsFor(el) } : {}) };
}

export function markPage(elements) {
  document.querySelector('[data-mybots-marks]')?.remove();
  if (!elements) return;
  const layer = document.createElement('div'); layer.setAttribute('data-mybots-marks', '');
  layer.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483647';
  for (const { id, box } of elements) {
    if (!box) continue;
    const node = document.createElement('div'); node.textContent = String(id);
    node.style.cssText = `position:absolute;left:${box.x}px;top:${box.y}px;width:${box.w}px;height:${box.h}px;border:2px solid #e22;color:#fff;background:#a0000022;font:bold 14px sans-serif;box-sizing:border-box`;
    layer.append(node);
  }
  document.documentElement.append(layer);
}

// Only challenge geometry and a boolean leave the page. Response tokens never leave the browser.
export function captchaState({ reveal = false } = {}) {
  // Hidden widgets (reCAPTCHA keeps its image challenge laid out but invisible) do not count; a visible one below the fold does.
  const challenges = [...document.querySelectorAll('iframe')].filter(el => {
    try { const u = new URL(el.src, location.href), h = u.hostname; return h === 'challenges.cloudflare.com' || (h === 'google.com' || h.endsWith('.google.com')) && u.pathname.includes('/recaptcha/') || h === 'hcaptcha.com' || h.endsWith('.hcaptcha.com'); } catch { return false; }
  }).filter(el => (el.checkVisibility?.({ checkOpacity: true, checkVisibilityCSS: true }) ?? true) && el.getBoundingClientRect().width > 0 && el.getBoundingClientRect().height > 0)
    .sort((a, b) => { const x = a.getBoundingClientRect(), y = b.getBoundingClientRect(); return y.width * y.height - x.width * x.height; });
  // Once per page, while the person drives, the challenge is brought to the middle of the screen.
  if (reveal && challenges[0] && !window.__mybotsChallengeShown) { window.__mybotsChallengeShown = true; challenges[0].scrollIntoView({ block: 'center', inline: 'center' }); }
  const r = challenges[0]?.getBoundingClientRect();
  const solved = [...document.querySelectorAll('[name="g-recaptcha-response"],[name="h-captcha-response"],[name="cf-turnstile-response"],#g-recaptcha-response,#h-captcha-response')].some(el => !!el.value?.trim());
  return { present: !!r, solved, rect: r ? { x:r.x,y:r.y,width:r.width,height:r.height } : null };
}
