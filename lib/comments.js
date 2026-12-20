/* dochub comment layer: select text in a served page, attach a comment to it.
 *
 * Loaded by a <script> tag that bin/dochub appends to served HTML and Markdown pages.
 * The anchor logic at the top is pure, so tests/comments-anchor.test.js can run it in node.
 */
(function () {
  'use strict';

  var CONTEXT = 32; // characters of context saved on each side of a quote
  // Quote length plus matching context needed to trust a match. Stops the quote "Redis" from
  // jumping to some other "Redis" after its own sentence was rewritten.
  var MIN_EVIDENCE = 32;

  // Whitespace is ignored when matching, so reflowing a paragraph does not lose the anchor.
  function squash(s) { return String(s || '').replace(/\s+/g, ''); }

  function sharedSuffix(a, b) {
    var n = 0;
    while (n < a.length && n < b.length && a[a.length - 1 - n] === b[b.length - 1 - n]) n++;
    return n;
  }
  function sharedPrefix(a, b) {
    var n = 0;
    while (n < a.length && n < b.length && a[n] === b[n]) n++;
    return n;
  }

  /** Offset of the comment's quote in squashed page text, or -1 when the text changed. */
  function findQuote(text, c) {
    var quote = squash(c.quote), prefix = squash(c.prefix), suffix = squash(c.suffix);
    if (!quote) return -1;
    var best = -1, bestScore = -1;
    for (var at = text.indexOf(quote); at >= 0; at = text.indexOf(quote, at + 1)) {
      var end = at + quote.length;
      var score = sharedSuffix(text.slice(Math.max(0, at - prefix.length), at), prefix) +
        sharedPrefix(text.slice(end, end + suffix.length), suffix);
      if (score > bestScore) { best = at; bestScore = score; }
    }
    // ponytail: a long quote that also exists elsewhere can still attach to the copy.
    // Compare headings too if that ever happens in practice.
    var needed = Math.min(prefix.length + suffix.length, MIN_EVIDENCE - quote.length);
    return bestScore >= needed ? best : -1;
  }

  /**
   * Index of the nearest saved heading that still exists, or -1.
   * trail: headings before the quote, nearest first. heads: the page's headings, in page order.
   * Repeated headings ("Fix", "Fix") are told apart by the headings before them.
   */
  function findHeading(trail, heads) {
    for (var t = 0; t < trail.length; t++) {
      var best = -1, bestRun = 0;
      for (var i = 0; i < heads.length; i++) {
        var run = 0;
        while (t + run < trail.length && i - run >= 0 &&
               squash(heads[i - run]) === squash(trail[t + run])) run++;
        if (run > bestRun) { best = i; bestRun = run; }
      }
      if (best >= 0) return best;
    }
    return -1;
  }

  /** Where a comment belongs now: {type:'quote',at} | {type:'heading',index} | {type:'lost'}. */
  function resolveAnchor(text, heads, c) {
    var at = findQuote(text, c);
    if (at >= 0) return { type: 'quote', at: at };
    var index = findHeading(c.headings || [], heads);
    return index >= 0 ? { type: 'heading', index: index } : { type: 'lost' };
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { squash: squash, resolveAnchor: resolveAnchor };
    return;
  }

  // ------------------------------------------------------------------ page side

  var me = document.currentScript;
  // ?bare=1 asks for the page without dochub chrome.
  if (!me || /[?&]bare=(1|true|yes)\b/.test(location.search)) return;
  var DOC = { org: me.dataset.org, workspace: me.dataset.workspace, slug: me.dataset.slug };
  var PAGE = me.dataset.page;
  var CHROME = '[data-dochub-chrome]';
  var SKIP = 'script,style,noscript,template,textarea,' + CHROME;
  var BLOCK = 'p,li,h1,h2,h3,h4,h5,h6,td,th,dt,dd,pre,blockquote,figcaption,summary,div,section,article,main,body';
  var canHighlight = typeof Highlight !== 'undefined' && CSS.highlights;

  var comments = [];
  var draft = null; // {range, anchor} while the comment form is open

  // The squashed page text, plus the text node and offset behind every character.
  function buildIndex() {
    var walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    var text = '', nodes = [];
    for (var n = walker.nextNode(); n; n = walker.nextNode()) {
      if (n.parentElement.closest(SKIP)) continue;
      var offsets = [], chars = '';
      for (var i = 0; i < n.data.length; i++) {
        if (!/\s/.test(n.data[i])) { offsets.push(i); chars += n.data[i]; }
      }
      if (!chars) continue;
      nodes.push({ node: n, start: text.length, offsets: offsets });
      text += chars;
    }
    return { text: text, nodes: nodes };
  }

  function rangeAt(index, at, length) {
    function locate(pos) {
      var lo = 0, hi = index.nodes.length - 1;
      while (lo < hi) {
        var mid = (lo + hi + 1) >> 1;
        if (index.nodes[mid].start <= pos) lo = mid; else hi = mid - 1;
      }
      var entry = index.nodes[lo];
      return { node: entry.node, offset: entry.offsets[pos - entry.start] };
    }
    var a = locate(at), b = locate(at + length - 1), range = document.createRange();
    range.setStart(a.node, a.offset);
    range.setEnd(b.node, b.offset + 1);
    return range;
  }

  function headingElements() {
    return Array.prototype.filter.call(
      document.querySelectorAll('h1,h2,h3,h4,h5,h6'),
      function (h) { return !h.closest(CHROME) && h.textContent.trim(); });
  }
  function tidy(s) { return s.replace(/\s+/g, ' ').trim(); }

  function anchorFrom(range) {
    var index = buildIndex(), from = -1, to = -1, quote = '', lastBlock = null;
    index.nodes.forEach(function (entry) {
      var n = entry.node;
      if (!range.intersectsNode(n)) return;
      var lo = n === range.startContainer ? range.startOffset : 0;
      var hi = n === range.endContainer ? range.endOffset : n.data.length;
      entry.offsets.forEach(function (offset, i) {
        if (offset < lo || offset >= hi) return;
        if (from < 0) from = entry.start + i;
        to = entry.start + i + 1;
      });
      var block = n.parentElement.closest(BLOCK);
      quote += (lastBlock && block !== lastBlock ? ' ' : '') + n.data.slice(lo, hi);
      lastBlock = block;
    });
    if (from < 0) return null;
    var trail = headingElements().filter(function (h) {
      return h.contains(range.startContainer) || range.comparePoint(h, 0) < 0;
    }).map(function (h) { return tidy(h.textContent).slice(0, 300); }).reverse().slice(0, 8);
    return {
      quote: tidy(quote),
      prefix: index.text.slice(Math.max(0, from - CONTEXT), from),
      suffix: index.text.slice(to, to + CONTEXT),
      headings: trail
    };
  }

  // ------------------------------------------------------------------ UI

  var CARD = 240, GAP = 20; // margin card width, and the space around it, in px

  var STYLE =
    ':host{all:initial;color-scheme:dark;font:13px/1.45 system-ui,sans-serif;color:#e8eef6}' +
    '*{box-sizing:border-box}' +
    'button,.link{font:inherit;color:#7eb6ff;background:#1a2230;border:1px solid #2a3548;border-radius:6px;' +
    'padding:.2rem .55rem;cursor:pointer;text-decoration:none}button:hover,.link:hover{border-color:#7eb6ff}' +
    'button:focus-visible,summary:focus-visible,input:focus-visible,.link:focus-visible,textarea:focus-visible{outline:2px solid #7eb6ff;outline-offset:1px}' +
    'h2{font-size:15px;margin:0 2.2rem 0 0;overflow-wrap:anywhere}h3{font-size:13px;margin:0}' +
    '.sheet{position:fixed;top:0;right:0;bottom:0;width:min(24rem,100vw);z-index:2147483646;overflow:auto;' +
    'display:flex;flex-direction:column;gap:1rem;padding:1.1rem;background:#10141c;border-left:1px solid #2a3548;' +
    'box-shadow:-8px 0 28px rgba(0,0,0,.28)}' +
    '.sheet.animate{transition:transform .2s ease,visibility .2s}' +
    '.sheet.closed{transform:translateX(100%);visibility:hidden;box-shadow:none}' +
    '.close{position:absolute;top:.9rem;right:.9rem}' +
    'dl{display:grid;grid-template-columns:auto 1fr;gap:.2rem .7rem;margin:0;font:11px/1.45 ui-monospace,monospace}' +
    'dt{color:#8b97a8}dd{margin:0;overflow-wrap:anywhere}.actions{display:flex;gap:.4rem;flex-wrap:wrap}' +
    '.chip{position:fixed;left:.75rem;bottom:.75rem;z-index:2147483645;border-radius:999px;padding:.35rem .7rem;' +
    'color:#e8eef6;background:rgba(16,20,28,.94)}' +
    'summary{cursor:pointer;font-weight:600}details dl{margin:.6rem 0}label{cursor:pointer}' +
    'ol{list-style:none;margin:.5rem 0 0;padding:0}' +
    'li{display:flex;gap:.6rem;align-items:flex-start;padding:.55rem .4rem;border-top:1px solid #2a3548}' +
    'li>div{flex:1;min-width:0;overflow-wrap:anywhere}li.active{background:#1a2230}' +
    '.quote{display:block;width:100%;text-align:left;background:none;border:0;border-left:3px solid #f2c14e;' +
    'border-radius:0;padding:0 0 0 .5rem;color:#b9c4d2}' +
    '.body{white-space:pre-wrap;overflow-wrap:anywhere;margin:.2rem 0 0}.hint{color:#f2c14e;font-size:12px}' +
    '.muted{color:#8b97a8}.err{color:#ff8a92}' +
    '.card{position:absolute;width:' + CARD + 'px;padding:.55rem .7rem;background:#1a2230;border:1px solid #2a3548;' +
    'border-left:3px solid #f2c14e;border-radius:6px}' +
    '.card .body{max-height:12rem;overflow:auto;margin:0 0 .4rem}' +
    '.card.active{border-color:#f2c14e;box-shadow:0 6px 20px rgba(0,0,0,.4);z-index:1}' +
    '.pin{position:absolute;min-width:1.35rem;height:1.35rem;padding:0 .3rem;border-radius:999px;border:0;' +
    'background:#f2c14e;color:#10141c;font-weight:700;font-size:11px;line-height:1.35rem;text-align:center}' +
    '.pop{position:fixed;z-index:2147483647;background:#10141c;border:1px solid #2a3548;border-radius:8px;' +
    'padding:.4rem;box-shadow:0 8px 24px rgba(0,0,0,.4)}' +
    'textarea{display:block;width:18rem;max-width:80vw;height:5rem;margin-bottom:.4rem;font:inherit;' +
    'color:#e8eef6;background:#161c27;border:1px solid #2a3548;border-radius:6px;padding:.4rem}' +
    '.note{margin:.4rem 0 1rem;padding:.5rem .7rem;background:#1a2230;border-left:3px solid #f2c14e;border-radius:4px}' +
    '@media (prefers-reduced-motion:reduce){.sheet.animate{transition:none}}' +
    '@media print{:host{display:none}}';

  function el(tag, props, children) {
    var node = Object.assign(document.createElement(tag), props || {});
    (children || []).forEach(function (c) { if (c) node.append(c); });
    return node;
  }
  // Shadow DOM: page CSS cannot restyle the chrome, and chrome CSS cannot leak into the page.
  // Without a place, the host goes at the top left of the body and takes no space.
  function mount(place) {
    var host = document.createElement('div');
    host.dataset.dochubChrome = 'comments';
    if (place) place(host);
    else {
      host.style.cssText = 'position:absolute;top:0;left:0;width:0;height:0;z-index:2147483640';
      document.body.append(host);
    }
    var root = host.attachShadow({ mode: 'open' });
    root.append(el('style', { textContent: STYLE }));
    var box = el('div');
    root.append(box);
    return { host: host, box: box };
  }

  // On wide screens an open sheet moves the page aside, so it never covers the text.
  document.head.append(el('style', {
    textContent: '::highlight(dochub-comment){background-color:rgba(242,193,78,.38)}' +
      '::highlight(dochub-comment-active){background-color:#f2c14e;color:#10141c}' +
      '@media (min-width:1100px){html.dochub-sheet-open{margin-right:24rem!important}}'
  }));

  // ------------------------------------------------------------------ side sheet

  var sheetMount = mount(), summary = el('h3'), list = el('ol');
  var sheet = el('aside', { className: 'sheet' });
  sheet.setAttribute('aria-label', 'dochub');
  var chip = el('button', { type: 'button', className: 'chip', title: 'Show details and comments' });
  sheetMount.box.append(sheet, chip);

  (function fillSheet() {
    // A bar rendered by bin/dochub holds the title and paths. Take its data; the sheet replaces it.
    var old = document.getElementById('dochub-meta'), info = {}, path = '';
    if (old) {
      old.querySelectorAll('.dh-grid .k').forEach(function (k) {
        info[k.textContent] = k.nextElementSibling ? k.nextElementSibling.textContent : '';
      });
      var copyFrom = old.querySelector('[data-dh-copy]');
      path = copyFrom ? copyFrom.getAttribute('data-dh-copy') : '';
      old.remove();
    }
    var title = info.dochub || DOC.slug;
    delete info.dochub;
    if (!info.id) info.id = [DOC.org, DOC.workspace, DOC.slug].join('/');
    var details = el('dl');
    Object.keys(info).forEach(function (k) {
      details.append(el('dt', { textContent: k }), el('dd', { textContent: info[k] }));
    });
    var close = el('button', { type: 'button', className: 'close', textContent: '✕', title: 'Close' });
    close.setAttribute('aria-label', 'Close');
    close.onclick = function () { setSheet(false); chip.focus(); };
    chip.onclick = function () { setSheet(true); close.focus(); };
    var copy = path && el('button', { type: 'button', textContent: 'Copy path' });
    if (copy) copy.onclick = function () {
      navigator.clipboard.writeText(path).then(function () { copy.textContent = 'Copied'; },
        function () { copy.textContent = 'Copy failed'; })
        .then(function () { setTimeout(function () { copy.textContent = 'Copy path'; }, 1200); });
    };
    sheet.append(el('h2', { textContent: title }), close, details,
      el('div', { className: 'actions' }, [
        el('a', { className: 'link', href: '/', textContent: 'Hub' }), copy,
        el('a', { className: 'link', href: '?bare=1', textContent: 'Bare', title: 'Reload without dochub chrome' })
      ]),
      el('section', {}, [summary, list]));
  })();

  function showSheet(open) {
    sheet.classList.toggle('closed', !open);
    chip.hidden = open;
    document.documentElement.classList.toggle('dochub-sheet-open', open);
    schedule();
  }
  function setSheet(open) {
    sheet.classList.add('animate'); // only for clicks, not on page load
    showSheet(open);
    try { localStorage.setItem('dochub-meta-collapsed', open ? '0' : '1'); } catch (e) { /* storage off */ }
  }

  // ------------------------------------------------------------------ comments on the page

  var pop = mount();
  pop.box.className = 'pop';
  pop.box.hidden = true;
  var layer = mount(); // cards and pins, in page coordinates, so they scroll with the text
  var notes = [];
  var rows = [];   // one per comment, in page order: {c, target, range, card, pin, item}
  var active = null; // id of the comment the reader picked

  function jumpTo(target) {
    var node = target.startContainer ? target.startContainer.parentElement : target;
    for (var d = node.closest('details'); d; d = d.parentElement.closest('details')) d.open = true;
    node.scrollIntoView({ block: 'center' });
  }

  function api(path, payload) {
    var opts = payload && {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(Object.assign({}, DOC, payload))
    };
    var url = path + (payload ? '' : '?' + new URLSearchParams(DOC));
    return fetch(url, opts || {}).then(function (r) {
      return r.json().then(function (data) {
        if (!r.ok || !data.ok) throw new Error(data.error || 'HTTP ' + r.status);
        return data;
      });
    });
  }

  function errorLine() {
    var error = el('div', { className: 'err' });
    error.setAttribute('role', 'alert');
    return error;
  }

  function resolveButton(c, error) {
    var button = el('button', { type: 'button', textContent: 'Resolve' });
    button.onclick = function () {
      api('/api/comments/resolve', { id: c.id }).then(function () {
        comments = comments.filter(function (o) { return o !== c; });
        render();
      }, function (e) { error.textContent = 'Not resolved: ' + e.message; });
    };
    return button;
  }

  function setActive(id) {
    active = id;
    paint();
    layout();
  }

  // Highlights, and the marked card and list entry.
  function paint() {
    var ranges = draft ? [draft.range] : [], picked = [];
    rows.forEach(function (row) {
      var on = row.c.id === active;
      row.item.classList.toggle('active', on);
      if (row.card) row.card.classList.toggle('active', on);
      if (row.range) (on ? picked : ranges).push(row.range);
    });
    if (!canHighlight) return;
    CSS.highlights.set('dochub-comment', new Highlight(...ranges));
    CSS.highlights.set('dochub-comment-active', new Highlight(...picked));
  }

  // Boxes of everything a card must not cover: text, pictures, tables and controls.
  function contentBoxes() {
    var clips = new Map();
    function clip(node) { // right edge of the nearest scrolling box, so hidden overflow does not count
      if (!node || node === document.body) return Infinity;
      if (!clips.has(node)) {
        var own = getComputedStyle(node).overflowX === 'visible' ? Infinity : node.getBoundingClientRect().right;
        clips.set(node, Math.min(own, clip(node.parentElement)));
      }
      return clips.get(node);
    }
    var boxes = [], range = document.createRange();
    function add(rect, parent) {
      if (rect.width && rect.height) {
        boxes.push({ left: rect.left, top: rect.top, bottom: rect.bottom, right: Math.min(rect.right, clip(parent)) });
      }
    }
    buildIndex().nodes.forEach(function (entry) {
      range.selectNodeContents(entry.node);
      add(range.getBoundingClientRect(), entry.node.parentElement);
    });
    document.querySelectorAll('img,svg,canvas,video,iframe,table,pre,button,input,select,textarea').forEach(function (n) {
      if (!n.closest(CHROME)) add(n.getBoundingClientRect(), n.parentElement);
    });
    return boxes;
  }

  // Cards sit beside their text when the page has an empty margin there. Otherwise a numbered pin
  // marks the text, and its card opens under the text on click.
  // ponytail: reads every text box on each layout. Cache the boxes if a huge page gets slow.
  function layout() {
    if (!rows.some(function (row) { return row.range; })) return;
    var origin = layer.host.getBoundingClientRect();
    var edge = document.documentElement.getBoundingClientRect().right;
    var boxes = contentBoxes(), column = 0, floor = -Infinity;
    boxes.forEach(function (b) {
      if (b.right + GAP + CARD + GAP <= edge) column = Math.max(column, b.right + GAP);
    });
    function put(node, left, top) {
      node.style.left = left - origin.left + 'px';
      node.style.top = top - origin.top + 'px';
    }
    rows.forEach(function (row) {
      if (!row.range) return;
      var rects = row.range.getClientRects(), first = rects[0], last = rects[rects.length - 1];
      row.card.hidden = row.pin.hidden = !first; // text inside a closed section or tab
      if (!first) return;
      var top = Math.max(first.top, floor), bottom = top + row.card.offsetHeight;
      var fits = column && !boxes.some(function (b) {
        return b.right > column && b.left < column + CARD && b.bottom > top && b.top < bottom;
      });
      row.pin.hidden = !!fits;
      if (fits) {
        put(row.card, column, top);
        floor = bottom + 8;
      } else {
        put(row.pin, Math.min(last.right, edge - 24), last.top - 12);
        row.card.hidden = row.c.id !== active;
        put(row.card, Math.max(8, Math.min(first.left, edge - CARD - 8)), last.bottom + 6);
      }
    });
  }

  var frame = 0;
  function schedule() {
    if (!frame) frame = requestAnimationFrame(function () { frame = 0; layout(); });
  }

  function render() {
    observer.disconnect(); // our own notes must not trigger another render
    notes.forEach(function (n) { n.host.remove(); });
    notes = [];
    list.replaceChildren();
    layer.box.replaceChildren();
    var index = buildIndex(), heads = headingElements();
    var headTexts = heads.map(function (h) { return h.textContent; });
    var lastNote = new Map(); // heading -> last note, so several notes keep their order

    rows = comments.map(function (c) {
      var hit = resolveAnchor(index.text, headTexts, c);
      var row = { c: c, target: null, range: null, hint: '', order: Infinity };
      if (hit.type === 'quote') {
        row.target = row.range = rangeAt(index, hit.at, squash(c.quote).length);
        row.order = hit.at;
      } else if (hit.type === 'heading') {
        var target = row.target = heads[hit.index];
        row.hint = 'Text changed. Shown under “' + tidy(headTexts[hit.index]) + '”.';
        var first = index.nodes.find(function (e) { return target.contains(e.node); });
        row.order = first ? first.start : Infinity;
        var note = mount(function (host) {
          (lastNote.get(target) || target).after(host);
          lastNote.set(target, host);
        });
        note.box.className = 'note';
        note.box.append(
          el('div', { className: 'hint', textContent: 'Comment on text that changed: “' + c.quote + '”' }),
          el('div', { className: 'body', textContent: c.body }));
        notes.push(note);
      } else {
        row.hint = 'Text and heading are gone from this page.';
      }
      return row;
    }).sort(function (a, b) { return a.order === b.order ? 0 : a.order - b.order; });

    rows.forEach(function (row, i) {
      var c = row.c, error = errorLine();
      var quote = el('button', {
        type: 'button', className: 'quote', textContent: c.quote, title: 'Go to this text',
        disabled: !row.target, onclick: function () { jumpTo(row.target); setActive(c.id); }
      });
      row.item = el('li', {}, [
        el('div', {}, [quote, el('div', { className: 'body', textContent: c.body }),
          row.hint && el('div', { className: 'hint', textContent: row.hint }), error]),
        row.resolve = resolveButton(c, error)
      ]);
      list.append(row.item);
      if (!row.range) return;
      var cardError = errorLine();
      row.resolve = resolveButton(c, cardError); // the card's button, so an error shows on the card
      row.card = el('div', { className: 'card' }, [
        el('div', { className: 'body', textContent: c.body }), row.resolve, cardError]);
      row.card.onclick = function () { if (active !== c.id) setActive(c.id); };
      row.pin = el('button', { type: 'button', className: 'pin', textContent: i + 1 });
      row.pin.setAttribute('aria-label', 'Show comment ' + (i + 1));
      row.pin.onclick = function () { setActive(active === c.id ? null : c.id); };
      layer.box.append(row.pin, row.card);
    });

    paint();
    layout();
    summary.textContent = 'Comments (' + comments.length + ')';
    if (!comments.length) list.append(el('li', { className: 'muted', textContent: 'Select text to add one.' }));
    chip.textContent = 'dochub' + (comments.length ? ' · ' + comments.length : '');
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  }

  // Pages that draw content with their own scripts: anchor again after they change.
  var timer = null;
  var observer = new MutationObserver(function () {
    if (timer || !comments.length) return;
    timer = setTimeout(function () { timer = null; render(); }, 500);
  });

  // Late fonts and pictures, window resizes and the sheet all change the body box.
  new ResizeObserver(schedule).observe(document.body);
  addEventListener('resize', schedule);
  document.addEventListener('scroll', function (ev) { // a scrolling box inside the page
    if (ev.target !== document) schedule();
  }, true);

  // Highlights are not elements, so find the comment under the pointer by its text boxes.
  function commentAt(ev) {
    if (ev.target.closest && ev.target.closest(CHROME)) return null;
    var hits = rows.filter(function (row) {
      return row.range && Array.prototype.some.call(row.range.getClientRects(), function (r) {
        return ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom;
      });
    });
    hits.sort(function (a, b) { return a.c.quote.length - b.c.quote.length; }); // innermost first
    return hits[0] || null;
  }
  document.addEventListener('click', function (ev) {
    schedule(); // the click may have switched a tab or opened a section
    if (ev.target.closest && ev.target.closest(CHROME)) return;
    if (!getSelection().isCollapsed) return; // the end of a text selection, not a click
    var row = commentAt(ev);
    if (!row && active === null) return;
    setActive(row ? row.c.id : null);
    if (row) row.card.scrollIntoView({ block: 'nearest' });
  }, true);
  var pointing = false;
  document.addEventListener('mousemove', function (ev) {
    var on = !!rows.length && !!commentAt(ev);
    if (on !== pointing) document.documentElement.style.cursor = on ? 'pointer' : '';
    pointing = on;
  }, { passive: true });

  // ------------------------------------------------------------------ adding a comment

  function selectedRange() {
    var sel = getSelection();
    if (!sel.rangeCount || sel.isCollapsed || !sel.toString().trim()) return null;
    var range = sel.getRangeAt(0), common = range.commonAncestorContainer;
    var parent = common.nodeType === 1 ? common : common.parentElement;
    return parent && !parent.closest(CHROME) ? range.cloneRange() : null;
  }

  function placePop(range) {
    pop.box.hidden = false;
    var rect = range.getBoundingClientRect(), size = pop.box.getBoundingClientRect();
    var top = rect.bottom + 8 + size.height < innerHeight ? rect.bottom + 8 : rect.top - size.height - 8;
    pop.box.style.top = Math.max(8, Math.min(top, innerHeight - size.height - 8)) + 'px';
    pop.box.style.left = Math.max(8, Math.min(rect.left, innerWidth - size.width - 8)) + 'px';
  }

  function closeForm() {
    draft = null;
    pop.box.hidden = true;
    render();
  }

  function openForm() {
    var range = selectedRange(), anchor = range && anchorFrom(range);
    if (!anchor) return false;
    draft = { range: range, anchor: anchor };
    var text = el('textarea', { placeholder: 'Comment on the selected text', maxLength: 10000 });
    text.setAttribute('aria-label', 'Comment');
    var error = errorLine();
    var save = el('button', { type: 'button', textContent: 'Save' });
    save.onclick = function () {
      if (!text.value.trim()) { text.focus(); return; }
      save.disabled = true;
      api('/api/comments', Object.assign({ page: PAGE, body: text.value }, anchor)).then(function (data) {
        comments.push(data.comment);
        active = data.comment.id;
        closeForm();
      }, function (e) { // keep the form open, so the typed text is not lost
        save.disabled = false;
        error.textContent = 'Not saved: ' + e.message;
      });
    };
    text.onkeydown = function (ev) {
      ev.stopPropagation(); // page shortcuts must not fire while typing
      if (ev.key === 'Escape') closeForm();
      if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) save.click();
    };
    pop.box.replaceChildren(text, save, ' ',
      el('button', { type: 'button', textContent: 'Cancel', onclick: closeForm }), error);
    placePop(range);
    render();
    text.focus();
  }

  var addButton = el('button', {
    type: 'button', textContent: 'Comment', title: 'Shortcut: c or Ctrl+Alt+C', onclick: openForm
  });
  addButton.onmousedown = function (ev) { ev.preventDefault(); }; // keep the selection

  var selecting = null;
  document.addEventListener('selectionchange', function () {
    clearTimeout(selecting);
    selecting = setTimeout(function () {
      if (draft) return;
      var range = selectedRange();
      if (!range) { pop.box.hidden = true; return; }
      pop.box.replaceChildren(addButton);
      placePop(range);
    }, 200);
  });
  // ------------------------------------------------------------------ shortcuts

  function step(by) {
    var stops = rows.filter(function (row) { return row.target; });
    if (!stops.length) return false;
    var at = stops.findIndex(function (row) { return row.c.id === active; });
    var next = at < 0 ? (by > 0 ? 0 : stops.length - 1) : (at + by + stops.length) % stops.length;
    jumpTo(stops[next].target);
    setActive(stops[next].c.id);
    return true;
  }
  function resolvePicked() {
    var row = rows.find(function (r) { return r.c.id === active; });
    if (!row) return false;
    row.resolve.click();
    return true;
  }
  function toggleHelp() {
    var open = !(help.open && !sheet.classList.contains('closed'));
    help.open = open;
    if (open) { setSheet(true); help.scrollIntoView({ block: 'nearest' }); }
    return true;
  }

  // Each action returns false when it has nothing to do, so the key goes to the page instead.
  // code: physical key, for Ctrl+Alt, where some layouts change the character.
  var KEYS = [
    { key: 'c', code: 'KeyC', label: 'Comment on the selected text', run: openForm },
    { key: ']', code: 'BracketRight', label: 'Next comment', run: function () { return step(1); } },
    { key: '[', code: 'BracketLeft', label: 'Previous comment', run: function () { return step(-1); } },
    { key: 'r', code: 'KeyR', label: 'Resolve the picked comment', run: resolvePicked },
    { key: '\\', code: 'Backslash', label: 'Open or close this sheet', run: function () {
      setSheet(sheet.classList.contains('closed'));
      return true;
    } },
    { key: '?', code: 'Slash', label: 'Show or hide this list', run: toggleHelp }
  ];

  // Single keys start off on a page whose own scripts listen for keys, such as a simulator.
  // ponytail: sees inline scripts only. A page with key code in a .js file needs the switch below.
  var KEYS_SETTING = 'dochub-single-keys:' + [DOC.org, DOC.workspace, DOC.slug].join('/');
  var singleKeys = !Array.prototype.some.call(document.scripts, function (s) {
    return (!s.type || /javascript|module/.test(s.type)) && /\bkey(down|up|press)\b/.test(s.textContent);
  });
  try {
    var savedKeys = localStorage.getItem(KEYS_SETTING);
    if (savedKeys) singleKeys = savedKeys === 'on';
  } catch (e) { /* storage off */ }

  var keySwitch = el('input', { type: 'checkbox', checked: singleKeys });
  keySwitch.onchange = function () {
    singleKeys = keySwitch.checked;
    try { localStorage.setItem(KEYS_SETTING, singleKeys ? 'on' : 'off'); } catch (e) { /* storage off */ }
  };
  var keyList = el('dl');
  KEYS.concat([{ key: 'Ctrl+Enter', label: 'Save the comment' }, { key: 'Esc', label: 'Close' }])
    .forEach(function (k) { keyList.append(el('dt', { textContent: k.key }), el('dd', { textContent: k.label })); });
  var help = el('details', {}, [
    el('summary', { textContent: 'Shortcuts' }), keyList,
    el('label', {}, [keySwitch, ' Single keys on this doc']),
    el('div', { className: 'muted', textContent: 'Ctrl+Alt with the same key always works.' })
  ]);
  sheet.append(help);

  function isTyping(ev) {
    var node = ev.composedPath()[0];
    return node.isContentEditable || (node.matches && node.matches('input,textarea,select'));
  }

  // Ctrl+Alt: first in line, and the page never sees a key that dochub used.
  addEventListener('keydown', function (ev) {
    if (draft || ev.repeat || !ev.ctrlKey || !ev.altKey || ev.metaKey) return;
    var action = KEYS.find(function (k) { return k.code === (ev.code === 'KeyM' ? 'KeyC' : ev.code); });
    if (action && action.run() !== false) { ev.preventDefault(); ev.stopImmediatePropagation(); }
  }, true);

  // Single keys: last in line, so a key that the page handled stays with the page.
  addEventListener('keydown', function (ev) {
    if (draft || ev.defaultPrevented || ev.isComposing || ev.ctrlKey || ev.altKey || ev.metaKey) return;
    if (ev.key === 'Escape' && active !== null) { setActive(null); return; }
    if (!singleKeys || ev.repeat || isTyping(ev)) return;
    var action = KEYS.find(function (k) { return k.key === ev.key; });
    if (action && action.run() !== false) ev.preventDefault();
  });

  var wasOpen = false;
  try { wasOpen = localStorage.getItem('dochub-meta-collapsed') === '0'; } catch (e) { /* storage off */ }
  showSheet(wasOpen);
  render();
  api('/api/comments').then(function (data) {
    comments = data.comments.filter(function (c) { return c.page === PAGE && !c.resolved_at; });
    render();
  }, function (e) { summary.textContent = 'Comments could not load: ' + e.message; });
})();
