// This small public runtime applies published content. Editing controls activate only
// inside an iframe after a message from the dashboard's exact trusted origin.
export const EDITOR_BRIDGE_VERSION = 2;
export const EDITOR_BRIDGE = String.raw`(() => {
  if (window.__mgcoBridge) return;
  window.__mgcoBridge = 2;
  const allowed = ['https://www.mgcodashboard.com', 'https://mgcodashboard.com'];
  let origin = '', session = '', editing = false, selected = null, overlay = null;
  let documentState = {version:1, patches:[]}, timer, applying = false;
  const originals = new Map(), inserted = new Map();
  const attributes = ['style','src','srcset','sizes','href','alt','loading','data-src','data-srcset'];
  let pagesKey = '';
  function reportPages() {
    if (!editing) return;
    const pages = new Map([[location.pathname, document.title || location.pathname]]);
    for (const a of document.querySelectorAll('a[href]')) {
      try {
        const u = new URL(a.getAttribute('href'), location.href);
        if (u.origin !== location.origin || /\.(?:pdf|png|jpe?g|webp|gif|svg|mp4|zip)$/i.test(u.pathname)) continue;
        pages.set(u.pathname, (a.textContent || '').trim().replace(/\s+/g,' ').slice(0,80) || u.pathname);
      } catch {}
    }
    const rows = Array.from(pages, ([path,label]) => ({path,label}));
    const key = JSON.stringify(rows);
    if (key !== pagesKey) { pagesKey = key; send('pages',{pages:rows}); }
  }
  const ownText = el => Array.from(el.childNodes).filter(n => n.nodeType === 3).map(n => n.textContent).join('').trim();
  const selector = el => {
    const parts = [];
    while (el && el !== document.body) {
      const name = el.tagName.toLowerCase();
      const siblings = Array.from(el.parentElement?.children || []).filter(n => n.tagName === el.tagName && !n.hasAttribute('data-mgco-overlay') && !n.hasAttribute('data-mgco-block'));
      parts.unshift(name + ':nth-of-type(' + (siblings.indexOf(el) + 1) + ')'); el = el.parentElement;
    }
    return 'body > ' + parts.join(' > ');
  };
  const send = (type, data = {}) => { if (origin) parent.postMessage({channel:'mgco-editor', session, type, ...data}, origin); };
  const safeUrl = value => typeof value === 'string' && !/[\u0000-\u0020\\]/.test(value) && (/^\/(?!\/)/.test(value) || /^#[\w-]*$/.test(value) || /^https:\/\//i.test(value));
  function remember(el) {
    if (!originals.has(el)) originals.set(el, {text:ownText(el), nodes:Array.from(el.childNodes).filter(n => n.nodeType === 3).map(n => [n,n.textContent]), ...Object.fromEntries(attributes.map(key => [key,el.getAttribute(key)]))});
    return originals.get(el);
  }
  function restore() {
    for (const [el, before] of originals) {
      before.nodes.forEach(([n,text]) => { if (n.parentNode === el && n.textContent !== text) n.textContent = text; });
      for (const key of attributes) {
        if (before[key] === null) { if (el.hasAttribute(key)) el.removeAttribute(key); }
        else if (el.getAttribute(key) !== before[key]) el.setAttribute(key,before[key]);
      }
    }
    for (const el of inserted.values()) el.remove(); inserted.clear();
  }
  function block(b) {
    const el = document.createElement(({section:'section',text:'p',button:'a',image:'img',video:'video'})[b.kind] || 'p');
    el.dataset.mgcoBlock = b.id;
    if (b.kind === 'image' || b.kind === 'video') {
      if (safeUrl(b.url)) el.src = b.url;
      if (b.kind === 'image') el.alt = b.text; else el.controls = true;
      el.style.cssText = 'display:block;max-width:100%;width:100%;border-radius:16px;margin:24px 0;';
    } else {
      el.textContent = b.text;
      el.style.cssText = b.kind === 'section' ? 'padding:64px 32px;border-radius:24px;background:#f4f4f5;color:#18181b;margin:24px 0;font-size:24px;text-align:center;' : b.kind === 'button' ? 'display:inline-block;padding:14px 24px;background:#18181b;color:white;border-radius:12px;text-decoration:none;margin:16px 8px;' : 'padding:12px 0;font-size:18px;line-height:1.7;';
      if (b.kind === 'button' && safeUrl(b.url)) el.href = b.url;
    }
    return el;
  }
  function apply(reset) {
    applying = true; observer.disconnect();
    if (reset) restore();
    let skipped = 0;
    for (const p of documentState.patches || []) {
      if (p.page !== location.pathname || !/^body(?: > [a-z][a-z0-9-]*(?::nth-of-type\([1-9]\d*\))?)*$/.test(p.selector)) continue;
      let el = document.body;
      for (const part of p.selector.split(' > ').slice(1)) {
        const match = part.match(/^([a-z][a-z0-9-]*)(?::nth-of-type\((\d+)\))?$/);
        if (!match || !el) { el = null; break; }
        el = Array.from(el.children).filter(n => n.tagName.toLowerCase() === match[1] && !n.hasAttribute('data-mgco-block') && !n.hasAttribute('data-mgco-overlay'))[Number(match[2] || 1)-1];
      }
      if (!el || el.tagName.toLowerCase() !== p.tag || ['SCRIPT','STYLE','IFRAME','INPUT','TEXTAREA'].includes(el.tagName)) { skipped++; continue; }
      const before = remember(el);
      if (before.text.slice(0,2000) !== p.originalText) { skipped++; continue; }
      if (typeof p.text === 'string' && before.nodes.length) before.nodes.forEach(([n], i) => { const value = i === 0 ? p.text : ''; if (n.parentNode === el && n.textContent !== value) n.textContent = value; });
      if (p.src && ['IMG','VIDEO'].includes(el.tagName) && safeUrl(p.src)) {
        if (el.tagName === 'IMG') {
          for (const key of ['srcset','sizes','data-src','data-srcset']) el.removeAttribute(key);
          if (el.parentElement?.tagName === 'PICTURE') for (const source of el.parentElement.querySelectorAll('source')) {
            remember(source); source.removeAttribute('srcset'); source.removeAttribute('sizes');
          }
          el.setAttribute('loading','eager');
        }
        if (el.getAttribute('src') !== p.src) {
          if (editing) el.addEventListener('error', () => { if (el.getAttribute('src') === p.src) send('media-error',{message:'This image or video could not load. Check the URL or upload another file.'}); }, {once:true});
          el.setAttribute('src',p.src);
          if (el.tagName === 'VIDEO') el.load();
        }
      }
      if (p.backgroundSrc && safeUrl(p.backgroundSrc)) {
        const value = 'url(' + JSON.stringify(p.backgroundSrc) + ')';
        if (el.style.backgroundImage !== value) el.style.backgroundImage = value;
      }
      if (p.href && el.tagName === 'A' && safeUrl(p.href) && el.getAttribute('href') !== p.href) el.setAttribute('href',p.href);
      if (typeof p.alt === 'string' && el.tagName === 'IMG' && el.getAttribute('alt') !== p.alt) el.alt = p.alt;
      for (const [key,value] of Object.entries(p.style || {})) if (['color','backgroundColor','fontSize','borderRadius','padding','textAlign'].includes(key) && el.style[key] !== value) el.style[key] = value;
      if (p.hidden && el.style.display !== 'none') el.style.display = 'none';
      let after = el;
      for (const b of p.blocks || []) {
        const key = p.page + p.selector + b.id;
        let added = inserted.get(key);
        if (!added?.isConnected) { added = block(b); after.after(added); inserted.set(key,added); }
        after = added;
      }
    }
    observe(); applying = false;
    if (editing) { position(); reportPages(); send('applied',{skipped}); }
  }
  function position() {
    if (!overlay || !selected?.isConnected) return;
    const r = selected.getBoundingClientRect();
    overlay.style.cssText = 'position:fixed;pointer-events:none;z-index:2147483647;border:2px solid #818cf8;border-radius:4px;box-shadow:0 0 0 1px white;left:'+r.left+'px;top:'+r.top+'px;width:'+r.width+'px;height:'+r.height+'px;';
  }
  function select(el) {
    selected = el; const before = remember(el); const style = getComputedStyle(el);
    send('selected',{element:{selector:selector(el),tag:el.tagName.toLowerCase(),originalText:before.text.slice(0,2000),page:location.pathname,text:ownText(el),canEditText:before.nodes.length > 0,backgroundSrc:style.backgroundImage.match(/url\(["']?(.*?)["']?\)/)?.[1] || '',src:el.getAttribute('src') || '',href:el.getAttribute('href') || '',alt:el.getAttribute('alt') || '',style:{color:style.color,backgroundColor:style.backgroundColor,fontSize:style.fontSize,borderRadius:style.borderRadius,padding:style.padding,textAlign:style.textAlign}}});
    position();
  }
  const observer = new MutationObserver(records => {
    if (!applying && records.some(r => !r.target.closest?.('[data-mgco-overlay]'))) { clearTimeout(timer); timer = setTimeout(() => apply(false),120); }
  });
  function observe() { observer.observe(document.body,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['src','srcset','sizes','style','data-src','data-srcset','href']}); }
  window.addEventListener('message', event => {
    const d = event.data;
    if (event.source !== parent || parent === window || !allowed.includes(event.origin) || d?.channel !== 'mgco-editor') return;
    if (d.type === 'connect' && typeof d.session === 'string' && /^[a-zA-Z0-9-]{16,80}$/.test(d.session)) {
      origin = event.origin; session = d.session; editing = true;
      if (!overlay) { overlay = document.createElement('div'); overlay.dataset.mgcoOverlay = 'true'; document.body.append(overlay); }
      send('ready',{page:location.pathname,title:document.title,version:2}); pagesKey = ''; reportPages();
    } else if (origin === event.origin && d.session === session) {
      if (d.type === 'document' && d.document?.version === 1 && Array.isArray(d.document.patches)) { documentState = d.document; apply(true); }
      if (d.type === 'parent' && selected?.parentElement && selected.parentElement !== document.body) select(selected.parentElement);
    }
  });
  document.addEventListener('click', event => {
    if (!editing) return;
    event.preventDefault(); event.stopImmediatePropagation();
    let el = event.target instanceof Element ? event.target : null;
    if (el?.closest('[data-mgco-block]')) { send('notice',{message:'Edit inserted blocks in the Insert panel.'}); return; }
    while (el && !/^(DIV|SPAN|P|H[1-6]|A|BUTTON|IMG|VIDEO|SECTION|ARTICLE|MAIN|HEADER|FOOTER|NAV|UL|OL|LI|STRONG|EM|SMALL|LABEL|FIGURE|FIGCAPTION|BLOCKQUOTE)$/.test(el.tagName)) el = el.parentElement;
    if (el && el !== document.body) select(el);
  },true);
  document.addEventListener('submit', e => { if (editing) { e.preventDefault(); e.stopImmediatePropagation(); } },true);
  document.addEventListener('dblclick', e => { if (editing) { e.preventDefault(); e.stopImmediatePropagation(); } },true);
  addEventListener('scroll',position,true); addEventListener('resize',position);
  function start() {
    fetch('/mgco-content.json',{cache:'no-store'}).then(r => r.ok ? r.json() : null).then(data => { if (data?.version === 1 && !editing) { documentState = data; apply(false); } }).catch(() => {});
    observe();
  }
  // Next can hydrate after window load. Editing the server HTML earlier makes
  // React discard the customized nodes and can trigger a hydration error.
  if (document.readyState === 'complete') setTimeout(start,1500);
  else addEventListener('load',()=>setTimeout(start,1500),{once:true});
})();`;
