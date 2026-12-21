/* LTMMC paper bank: A4 pagination, subject tabs and hash routing (vanilla JS).

   Pagination model
   - A paper is a flat list of blocks: one .pb-hd header, then .pb-sec (section titles),
     .pb-q (question lines), .pb-ln (sub-parts and paragraphs) and .pb-sp (blank gaps).
   - Every paper is laid out once in a hidden measuring column that has the same width,
     fonts and zoom:1 as a real sheet. Block positions are read from that column, so the
     result never depends on whether the live paper is visible, filtered out, zoomed,
     or being inflated by iOS text autosizing.
   - Blocks are grouped into units: a question with its sub-parts (a section title stays
     with the question that follows it, and the exam header stays with the first question).
   - A unit goes on the current page if it fits. Otherwise it is split at a sub-part
     boundary, never leaving a heading alone at the bottom of a page. A block taller than a
     page gets a page that grows to fit, so nothing is ever clipped.
   - Layout is rebuilt from the stored original blocks, so running it twice gives the same
     result. It runs again when web fonts finish loading. */
(function () {
  var root = document.getElementById('paper-bank') || document.querySelector('.pb');
  if (!root) return;

  var subs = [].map.call(root.querySelectorAll('.pb-subj'), function (s) { return s.id.replace('pb-', ''); });
  var laidOut = {};           /* subject id -> true once its papers are paginated */
  var sources = new WeakMap(); /* .pb-paper -> its original block list */
  var metrics = null;         /* page geometry read from a probe sheet */
  var host = null;            /* hidden measuring host */

  function cls(el, c) { return el.classList.contains(c); }

  /* ---------- geometry ---------- */
  function getHost() {
    if (host && host.isConnected) return host;
    host = document.createElement('div');
    host.className = 'pb-paper pb-measure';
    host.setAttribute('aria-hidden', 'true');
    host.style.cssText = 'position:absolute;left:-99999px;top:0;visibility:hidden;pointer-events:none;zoom:1;' +
      '-webkit-text-size-adjust:none;text-size-adjust:none';
    root.appendChild(host);
    return host;
  }

  function readMetrics() {
    var h = getHost();
    var page = document.createElement('div');
    page.className = 'pb-page';
    page.style.position = 'relative';
    var col = document.createElement('div');
    page.appendChild(col);
    h.appendChild(page);
    var cs = getComputedStyle(page);
    var m = {
      /* printable height: the sheet's inner height minus its top and bottom padding */
      avail: page.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom),
      width: page.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight),
      sheet: page.offsetHeight
    };
    h.removeChild(page);
    return m;
  }

  /* ---------- unit building ---------- */
  function buildUnits(blocks) {
    var units = [], prefix = [];
    blocks.forEach(function (b, i) {
      if (cls(b, 'pb-hd') || cls(b, 'pb-sec')) { prefix.push(i); return; }
      if (cls(b, 'pb-q')) {
        units.push({ s: prefix.length ? prefix[0] : i, e: i });
        prefix = [];
        return;
      }
      /* sub-part, paragraph or spacer */
      if (prefix.length) { units.push({ s: prefix[0], e: i }); prefix = []; }
      else if (units.length) units[units.length - 1].e = i;
      else units.push({ s: i, e: i });
    });
    if (prefix.length) units.push({ s: prefix[0], e: prefix[prefix.length - 1] });
    return units;
  }

  /* ---------- layout of one paper ---------- */
  function layout(paper) {
    var src = sources.get(paper);
    if (!src) {
      var kids = [].slice.call(paper.children), blocks = [];
      kids.forEach(function (k) {
        if (cls(k, 'pb-hd')) blocks.push(k);
        else if (cls(k, 'pb-bd')) [].forEach.call(k.children, function (c) { blocks.push(c); });
        else if (cls(k, 'pb-page')) [].forEach.call(k.firstElementChild ? k.firstElementChild.children : [], function (c) { blocks.push(c); });
      });
      src = { blocks: blocks };
      sources.set(paper, src);
    }
    var blocks = src.blocks;
    if (!blocks.length) return;
    if (!metrics) metrics = readMetrics();
    var AV = metrics.avail;

    /* measure every block once in the hidden column */
    var h = getHost();
    var page = document.createElement('div');
    page.className = 'pb-page';
    page.style.cssText = 'position:relative;height:auto;min-height:0;overflow:visible';
    var col = document.createElement('div');
    page.appendChild(col);
    blocks.forEach(function (b) { b.style.marginTop = ''; col.appendChild(b); });
    h.appendChild(page);
    var base = col.getBoundingClientRect().top, T = [], B = [];
    blocks.forEach(function (b) {
      var r = b.getBoundingClientRect();
      T.push(r.top - base);
      B.push(r.bottom - base);
    });

    function isSp(i) { return cls(blocks[i], 'pb-sp'); }
    function firstContent(s, e) { while (s <= e && isSp(s)) s++; return s; }
    function lastContent(e, s) { while (e >= s && isSp(e)) e--; return e; }
    function fits(s, e) {
      var a = firstContent(s, e), z = lastContent(e, a);
      if (z < a) return true;
      return B[z] - T[a] <= AV + 0.5;
    }
    function minEnd(u) {
      for (var j = u.s; j <= u.e; j++) {
        var b = blocks[j];
        if (!(cls(b, 'pb-hd') || cls(b, 'pb-sec') || cls(b, 'pb-q') || isSp(j))) return j;
      }
      return u.e;
    }

    var pages = [{ s: -1, e: -1, tall: false }];
    function cur() { return pages[pages.length - 1]; }
    function fresh() { pages.push({ s: -1, e: -1, tall: false }); }

    buildUnits(blocks).forEach(function (u) {
      var i = u.s, guard = 0;
      while (i <= u.e && guard++ < 500) {
        var pg = cur(), empty = pg.s < 0;
        var start = empty ? firstContent(i, u.e) : i;
        if (start > u.e) break;
        var pageStart = empty ? start : pg.s;
        if (fits(pageStart, u.e)) {            /* whole rest of the unit fits */
          if (empty) pg.s = start;
          pg.e = u.e; i = u.e + 1; break;
        }
        var floor = (i === u.s) ? minEnd(u) : start; /* never strand a heading alone */
        var k = -1;
        for (var j = start; j <= u.e; j++) { if (fits(pageStart, j)) k = j; else break; }
        if (k >= floor) {                       /* split at a sub-part boundary */
          if (empty) pg.s = start;
          pg.e = k; i = k + 1; fresh(); continue;
        }
        if (!empty) { fresh(); continue; }      /* retry on a fresh page */
        var f = Math.max(floor, start);         /* a single block taller than a page */
        pg.s = start; pg.e = f; pg.tall = true; i = f + 1; fresh();
      }
    });
    if (pages.length > 1 && pages[pages.length - 1].s < 0) pages.pop();

    h.removeChild(page);

    /* build the real sheets */
    paper.innerHTML = '';
    var n = pages.length, built = [];
    pages.forEach(function (pg, idx) {
      var sheet = document.createElement('div');
      sheet.className = 'pb-page';
      var c = document.createElement('div');
      sheet.appendChild(c);
      var a = firstContent(pg.s, pg.e), z = lastContent(pg.e, a);
      for (var j = a; j <= z; j++) {
        blocks[j].style.marginTop = (j === a) ? '0' : '';
        c.appendChild(blocks[j]);
      }
      if (pg.tall || (z >= a && B[z] - T[a] > AV + 0.5)) {
        sheet.style.height = 'auto';
        sheet.style.minHeight = metrics.sheet + 'px';
        sheet.style.overflow = 'visible';
      }
      var no = document.createElement('div');
      no.className = 'pb-pg-no';
      no.textContent = n > 1 ? 'Page ' + (idx + 1) + ' of ' + n : '';
      sheet.appendChild(no);

      /* Visible source attribution on the paper itself, before PDF download. */
      var credit = document.createElement('div');
      credit.className = 'pb-source-credit';
      credit.innerHTML = '<div class="pb-source-site">PYQ Atlas - <a href="https://2nd-prof-grind.vercel.app/" target="_blank" rel="noopener">2nd-prof-grind.vercel.app</a></div>' +
        '<div class="pb-source-instagram"><span>by</span><a href="https://www.instagram.com/adi.pocyte/" target="_blank" rel="noopener" aria-label="Instagram @adi.pocyte">' +
        '<svg viewBox="0 0 24 24" aria-hidden="true"><defs><linearGradient id="pb-ig-gradient" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#FFDC80"/><stop offset=".35" stop-color="#F77737"/><stop offset=".65" stop-color="#E1306C"/><stop offset="1" stop-color="#833AB4"/></linearGradient></defs><rect x="2" y="2" width="20" height="20" rx="6" fill="url(#pb-ig-gradient)"/><rect x="6.5" y="6.5" width="11" height="11" rx="3.2" fill="none" stroke="#fff" stroke-width="1.7"/><circle cx="12" cy="12" r="2.7" fill="none" stroke="#fff" stroke-width="1.7"/><circle cx="17.2" cy="6.9" r="1.05" fill="#fff"/></svg></a>' +
        '<a class="pb-source-handle" href="https://www.instagram.com/adi.pocyte/" target="_blank" rel="noopener">@adi.pocyte</a></div>';
      sheet.appendChild(credit);
      paper.appendChild(sheet);
      built.push(sheet);
    });
    paper.dataset.pages = String(n);
  }

  function paginate(sec) {
    if (laidOut[sec.id]) return;
    laidOut[sec.id] = true;
    [].forEach.call(sec.querySelectorAll('.pb-paper'), layout);
  }

  function repaginateAll() {
    metrics = null;
    Object.keys(laidOut).forEach(function (id) {
      var sec = document.getElementById(id);
      if (sec) [].forEach.call(sec.querySelectorAll('.pb-paper'), layout);
    });
    fit();
  }

  /* ---------- scale to the screen ---------- */
  function fit() {
    var m = root.querySelector('main');
    if (!m) return;
    var z = Math.min(1, m.clientWidth / 794);
    if (!z) return;
    [].forEach.call(root.querySelectorAll('.pb-paper:not(.pb-measure)'), function (p) { p.style.zoom = z; });
  }

  /* ---------- tabs and routing ---------- */
  function show() {
    var h = (location.hash || '').slice(1).replace(/^pb-/, ''), first = subs[0];
    var s = subs.indexOf(h) > -1 ? h : (h && subs.indexOf(h.split('-')[0]) > -1 ? h.split('-')[0] : first);
    subs.forEach(function (x) { root.querySelector('#pb-' + x).hidden = x !== s; });
    [].forEach.call(root.querySelectorAll('.pb-toc'), function (t) { t.hidden = t.dataset['for'] !== s; });
    [].forEach.call(root.querySelectorAll('.pb-tabbtn'), function (a) { a.setAttribute('aria-current', a.dataset.s === s ? 'true' : 'false'); });
    var sec = root.querySelector('#pb-' + s);
    paginate(sec);
    fit();
    if (h && h !== s) {
      var e = document.getElementById('pb-' + h);
      if (e && !e.hidden) e.scrollIntoView();
    }
  }

  var tb = document.getElementById('pb-tb');
  if (tb && matchMedia('(min-width:980px)').matches) tb.open = true;
  window.addEventListener('hashchange', show);
  window.addEventListener('resize', fit);
  window.pbRepaginate = repaginateAll;

  var ready = (document.fonts && document.fonts.ready) ? document.fonts.ready : Promise.resolve();
  ready.then(show, show).then(function () {
    /* fonts that arrive late change line heights, so lay out again */
    if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', repaginateAll);
  });
})();