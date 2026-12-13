/* רן פיננסים — מודולים: מעקב ניודים + דוחות וחיתוכים (v22) */
(function () {
  if (window.__rmMods) return; window.__rmMods = 1;

  /* ---------- כלים ---------- */
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function iso(d) { d = d || new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); }
  function heDate(s) { if (!s) return ''; var d = new Date(s); return isNaN(d) ? s : d.toLocaleDateString('he-IL'); }
  function daysSince(s) { if (!s) return 0; var d = new Date(s); if (isNaN(d)) return 0; return Math.floor((new Date(iso()) - new Date(iso(d))) / 86400000); }
  function cl() { try { return clients; } catch (e) { return []; } }
  function byId(id) { return cl().find(function (c) { return c.id == id; }); }
  function persist() { try { save(); } catch (e) {} try { if (typeof cloudPush === 'function') cloudPush(); } catch (e) {} try { updateCounts(); } catch (e) {} }
  function companies(c) { try { return _v20companies(c); } catch (e) { return c.pension ? [c.pension] : []; } }
  function waLink(phone) { var p = String(phone || '').replace(/\D/g, ''); if (!p) return ''; if (p[0] === '0') p = '972' + p.slice(1); else if (p.length === 9) p = '972' + p; return 'https://wa.me/' + p; }
  var nid = 0; function newId() { return Date.now() * 1000 + (nid++); }

  /* ---------- מעקב ניודים ---------- */
  // שלבים: כל שלב נסגר כשנרשם לו תאריך. "ממתין ל..." = השלב הבא שאין לו תאריך.
  var STAGES = [
    { k: 'appendix', l: 'נספח ו׳ התקבל', wait: 'ממתין לנספח ו׳', sla: 14 },
    { k: 'payroll', l: 'נשלח לשכר', wait: 'לשלוח לשכר', sla: 3 },
    { k: 'deposit', l: 'הפקדה ראשונה', wait: 'ממתין להפקדה ראשונה', sla: 45 },
    { k: 'moved', l: 'הכספים הועברו', wait: 'ממתין להעברת כספים', sla: 21 }
  ];
  var PRODUCTS = ['פנסיה', 'השתלמות', 'גמל', 'ביטוח מנהלים', 'גמל להשקעה', 'אחר'];

  function stageIdx(t) { for (var i = 0; i < STAGES.length; i++) if (!t.dates || !t.dates[STAGES[i].k]) return i; return STAGES.length; }
  function prevDate(t, i) { return i === 0 ? t.createdAt : (t.dates || {})[STAGES[i - 1].k]; }
  function info(t) {
    var i = stageIdx(t);
    if (i >= STAGES.length) return { i: i, done: true, days: 0, late: false };
    var days = daysSince(prevDate(t, i));
    return { i: i, done: false, days: days, late: days > STAGES[i].sla, sla: STAGES[i].sla };
  }
  function allTransfers() {
    var out = [];
    cl().forEach(function (c) { (c.transfers || []).forEach(function (t) { out.push({ c: c, t: t, s: info(t) }); }); });
    return out;
  }
  window.rmAllTransfers = allTransfers;

  var trFilter = { q: '', showDone: false };

  function card(o) {
    var c = o.c, t = o.t, s = o.s;
    var line = [t.product, (t.from || '?') + ' ← ' + (t.to || '?')].filter(Boolean).join(' · ');
    var badge = s.done ? '<span class="pill pg">הושלם ' + esc(heDate(t.dates.moved)) + '</span>'
      : '<span class="pill ' + (s.late ? 'pr' : 'py') + '">' + s.days + ' ימים' + (s.late ? ' · באיחור' : '') + '</span>';
    var wa = waLink(c.phone);
    return '<div class="rmt-card' + (s.late ? ' late' : '') + '">' +
      '<div class="rmt-top"><a href="#" onclick="showProfile(' + JSON.stringify(c.id) + ');return false" class="rmt-name">' + esc(c.name) + '</a>' + badge + '</div>' +
      '<div class="rmt-sub">' + esc(line) + (t.employer ? ' · ' + esc(t.employer) : '') + '</div>' +
      (t.amount ? '<div class="rmt-sub">סכום: ₪' + Number(t.amount).toLocaleString('he-IL') + '</div>' : '') +
      (t.notes ? '<div class="rmt-note">' + esc(t.notes) + '</div>' : '') +
      '<div class="rmt-bt">' +
      (s.done ? '' : '<button class="btn btn-p" onclick="rmTrAdvance(' + JSON.stringify(c.id) + ',' + t.id + ')">✓ ' + esc(STAGES[s.i].l) + '</button>') +
      '<button class="btn" onclick="rmTrEdit(' + JSON.stringify(c.id) + ',' + t.id + ')">✎</button>' +
      (wa ? '<a class="btn" href="' + wa + '" target="_blank" rel="noopener">💬</a>' : '') +
      '</div></div>';
  }

  function renderTransfers() {
    var host = document.getElementById('p-transfers'); if (!host) return;
    var q = trFilter.q.trim();
    var list = allTransfers().filter(function (o) {
      if (!q) return true;
      return [o.c.name, o.t.from, o.t.to, o.t.product, o.t.employer, o.c.idNum].join(' ').indexOf(q) >= 0;
    });
    var active = list.filter(function (o) { return !o.s.done; });
    var late = active.filter(function (o) { return o.s.late; }).length;
    var done = list.filter(function (o) { return o.s.done; });
    var cols = STAGES.map(function (st, i) {
      var items = active.filter(function (o) { return o.s.i === i; }).sort(function (a, b) { return b.s.days - a.s.days; });
      return '<div class="rmt-col"><div class="rmt-colh">' + esc(st.wait) + ' <b>' + items.length + '</b><small>יעד: עד ' + st.sla + ' ימים</small></div>' +
        (items.length ? items.map(card).join('') : '<div class="rmt-empty">—</div>') + '</div>';
    }).join('');
    host.innerHTML =
      '<div class="rmt-bar">' +
      '<input class="form-input" id="rmt-q" placeholder="חיפוש לקוח / חברה / מעסיק..." value="' + esc(trFilter.q) + '">' +
      '<button class="btn btn-p" onclick="rmTrNew()">+ ניוד חדש</button>' +
      '</div>' +
      '<div class="rmt-kpis"><div><b>' + active.length + '</b>ניודים פתוחים</div><div class="' + (late ? 'bad' : '') + '"><b>' + late + '</b>באיחור</div><div><b>' + done.length + '</b>הושלמו</div></div>' +
      (allTransfers().length ? '' : '<div class="rmt-empty" style="padding:24px">עוד אין ניודים במעקב. לחץ "+ ניוד חדש", או מתוך כרטיס לקוח.</div>') +
      '<div class="rmt-board">' + cols + '</div>' +
      (done.length ? '<div class="card" style="margin-top:14px"><div class="ch" style="cursor:pointer" onclick="rmTrToggleDone()"><span class="ct">✅ הושלמו (' + done.length + ')</span><span style="margin-right:auto;color:var(--txt3);font-size:12px">' + (trFilter.showDone ? 'הסתר' : 'הצג') + '</span></div>' +
        (trFilter.showDone ? '<div class="rmt-done">' + done.map(card).join('') + '</div>' : '') + '</div>' : '');
    var inp = document.getElementById('rmt-q');
    if (inp) inp.oninput = function () { trFilter.q = inp.value; var pos = inp.selectionStart; renderTransfers(); var n = document.getElementById('rmt-q'); n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) {} };
  }
  window.rmTrToggleDone = function () { trFilter.showDone = !trFilter.showDone; renderTransfers(); };

  function refreshAll(cid) {
    renderTransfers();
    try { if (currentView === 'profile' && cid != null) renderProfileTransfers(cid); } catch (e) {}
    try { if (currentView === 'reports') renderReports(); } catch (e) {}
  }

  /* ---------- חלון עריכה ---------- */
  function closeDlg() { var o = document.getElementById('rmt-dlg'); if (o) o.remove(); }
  function dlg(html) {
    closeDlg();
    var o = document.createElement('div'); o.id = 'rmt-dlg';
    o.innerHTML = '<div class="box">' + html + '</div>';
    o.addEventListener('click', function (e) { if (e.target === o) closeDlg(); });
    document.body.appendChild(o);
    return o;
  }
  function field(label, inner) { return '<label class="rmt-f"><span>' + label + '</span>' + inner + '</label>'; }
  function opts(list, cur) { return list.map(function (v) { return '<option' + (v === cur ? ' selected' : '') + '>' + esc(v) + '</option>'; }).join(''); }

  function form(cid, t) {
    var isNew = !t;
    t = t || { product: 'פנסיה', dates: {}, createdAt: iso() };
    var c = cid != null ? byId(cid) : null;
    var clientSel = c ? '<div class="rmt-sub" style="font-size:14px;color:var(--txt)">' + esc(c.name) + '</div>'
      : '<input class="form-input" id="rmt-client" list="rmt-clients" placeholder="הקלד שם לקוח...">' +
        '<datalist id="rmt-clients">' + cl().slice().sort(function (a, b) { return String(a.name).localeCompare(String(b.name), 'he'); }).map(function (x) { return '<option value="' + esc(x.name) + (x.idNum ? ' | ' + esc(x.idNum) : '') + '">'; }).join('') + '</datalist>';
    var html = '<div class="hd"><span>' + (isNew ? '🔁 ניוד חדש' : '🔁 עריכת ניוד') + '</span><button onclick="document.getElementById(\'rmt-dlg\').remove()">✕</button></div>' +
      '<div class="bd">' +
      field('לקוח', clientSel) +
      '<div class="rmt-row">' + field('מוצר', '<select class="form-input" id="rmt-product">' + opts(PRODUCTS, t.product) + '</select>') +
      field('סכום משוער (₪)', '<input class="form-input" id="rmt-amount" type="number" inputmode="numeric" value="' + esc(t.amount || '') + '">') + '</div>' +
      '<div class="rmt-row">' + field('מחברה', '<input class="form-input" id="rmt-from" value="' + esc(t.from || '') + '" placeholder="למשל: מנורה">') +
      field('לחברה', '<input class="form-input" id="rmt-to" value="' + esc(t.to || '') + '" placeholder="למשל: מגדל">') + '</div>' +
      field('מעסיק / מחלקת שכר', '<input class="form-input" id="rmt-employer" value="' + esc(t.employer || (c && c.employer) || '') + '">') +
      field('נפתח בתאריך', '<input class="form-input" id="rmt-created" type="date" value="' + esc(t.createdAt || iso()) + '">') +
      '<div class="rmt-stages">' + STAGES.map(function (st) {
        return field(st.l, '<input class="form-input" type="date" id="rmt-d-' + st.k + '" value="' + esc((t.dates || {})[st.k] || '') + '">');
      }).join('') + '</div>' +
      field('הערות', '<textarea class="form-input" id="rmt-notes" rows="2">' + esc(t.notes || '') + '</textarea>') +
      '</div><div class="ft">' +
      (isNew ? '' : '<button class="btn btn-r" id="rmt-del">מחק</button>') +
      '<button class="btn" onclick="document.getElementById(\'rmt-dlg\').remove()">ביטול</button>' +
      '<button class="btn btn-p" id="rmt-save">שמור</button></div>';
    var o = dlg(html);
    o.querySelector('#rmt-save').onclick = function () {
      var target = c;
      if (!target) {
        var v = (document.getElementById('rmt-client').value || '').trim();
        var name = v.split(' | ')[0].trim(), idn = (v.split(' | ')[1] || '').trim();
        target = cl().find(function (x) { return idn ? x.idNum == idn : x.name === name; });
        if (!target) { alert('לא נמצא לקוח בשם הזה. בחר מהרשימה.'); return; }
      }
      var val = function (id) { return (document.getElementById(id).value || '').trim(); };
      var rec = isNew ? { id: newId() } : t;
      rec.product = val('rmt-product'); rec.amount = val('rmt-amount');
      rec.from = val('rmt-from'); rec.to = val('rmt-to'); rec.employer = val('rmt-employer');
      rec.createdAt = val('rmt-created') || iso(); rec.notes = val('rmt-notes');
      rec.dates = {}; STAGES.forEach(function (st) { var d = val('rmt-d-' + st.k); if (d) rec.dates[st.k] = d; });
      if (isNew) { target.transfers = target.transfers || []; target.transfers.push(rec); }
      persist(); closeDlg(); refreshAll(target.id);
    };
    var del = o.querySelector('#rmt-del');
    if (del) del.onclick = function () {
      if (!confirm('למחוק את הניוד הזה מהמעקב?')) return;
      c.transfers = (c.transfers || []).filter(function (x) { return x.id !== t.id; });
      persist(); closeDlg(); refreshAll(c.id);
    };
  }
  window.rmTrNew = function (cid) { form(cid == null ? null : cid, null); };
  window.rmTrEdit = function (cid, tid) { var c = byId(cid); if (!c) return; var t = (c.transfers || []).find(function (x) { return x.id === tid; }); if (t) form(cid, t); };
  window.rmTrAdvance = function (cid, tid) {
    var c = byId(cid); if (!c) return; var t = (c.transfers || []).find(function (x) { return x.id === tid; }); if (!t) return;
    var i = stageIdx(t); if (i >= STAGES.length) return;
    var o = dlg('<div class="hd"><span>✓ ' + esc(STAGES[i].l) + '</span><button onclick="document.getElementById(\'rmt-dlg\').remove()">✕</button></div>' +
      '<div class="bd"><div class="rmt-sub" style="margin-bottom:10px">' + esc(c.name) + ' · ' + esc(t.product || '') + '</div>' +
      field('תאריך', '<input class="form-input" type="date" id="rmt-adv" value="' + iso() + '">') + '</div>' +
      '<div class="ft"><button class="btn" onclick="document.getElementById(\'rmt-dlg\').remove()">ביטול</button><button class="btn btn-p" id="rmt-adv-ok">אישור</button></div>');
    o.querySelector('#rmt-adv-ok').onclick = function () {
      t.dates = t.dates || {}; t.dates[STAGES[i].k] = document.getElementById('rmt-adv').value || iso();
      persist(); closeDlg(); refreshAll(c.id);
    };
  };

  /* ---------- כרטיס ניודים בפרופיל לקוח ---------- */
  function renderProfileTransfers(cid) {
    var anchor = document.getElementById('profile-treatments'); if (!anchor) return;
    var tcard = anchor.closest('.card'); if (!tcard) return;
    var box = document.getElementById('profile-transfers');
    if (!box) {
      box = document.createElement('div'); box.className = 'card'; box.id = 'profile-transfers'; box.style.marginTop = '12px';
      tcard.parentNode.insertBefore(box, tcard.nextSibling);
    }
    var c = byId(cid); if (!c) return;
    var ts = (c.transfers || []).map(function (t) { return { c: c, t: t, s: info(t) }; });
    box.innerHTML = '<div class="ch"><span class="ct">🔁 ניודים</span><button class="btn btn-p" style="margin-right:auto;padding:4px 10px;font-size:12px" onclick="rmTrNew(' + JSON.stringify(c.id) + ')">+ ניוד</button></div>' +
      '<div style="padding:12px 18px">' + (ts.length ? ts.map(function (o) {
        var st = STAGES.map(function (S, i) {
          var d = (o.t.dates || {})[S.k];
          var cls = d ? 'ok' : (i === o.s.i ? (o.s.late ? 'late' : 'now') : '');
          return '<div class="rmt-step ' + cls + '"><i></i><span>' + esc(S.l) + '</span><small>' + (d ? esc(heDate(d)) : (i === o.s.i ? o.s.days + ' ימים' : '')) + '</small></div>';
        }).join('');
        return '<div class="rmt-pcard"><div class="rmt-top"><b>' + esc(o.t.product || '') + ' · ' + esc((o.t.from || '?') + ' ← ' + (o.t.to || '?')) + '</b>' +
          '<span style="display:flex;gap:6px">' + (o.s.done ? '' : '<button class="btn btn-p" style="padding:3px 9px;font-size:11px" onclick="rmTrAdvance(' + JSON.stringify(c.id) + ',' + o.t.id + ')">✓ ' + esc(STAGES[o.s.i].l) + '</button>') +
          '<button class="btn" style="padding:3px 9px;font-size:11px" onclick="rmTrEdit(' + JSON.stringify(c.id) + ',' + o.t.id + ')">✎</button></span></div>' +
          '<div class="rmt-steps">' + st + '</div>' + (o.t.notes ? '<div class="rmt-note">' + esc(o.t.notes) + '</div>' : '') + '</div>';
      }).join('') : '<div style="color:var(--txt3);font-size:12px;text-align:center;padding:8px 0">אין ניודים במעקב ללקוח הזה.</div>') + '</div>';
  }
  window.renderProfileTransfers = renderProfileTransfers;

  /* ---------- דוחות וחיתוכים ---------- */
  var REPORTS = {
    clients: { l: '👥 לקוחות', cols: [['name', 'שם'], ['phone', 'טלפון'], ['idNum', 'ת.ז'], ['type', 'סוג'], ['status', 'סטטוס'], ['co', 'חברות'], ['premium', 'פרמיה'], ['salary', 'שכר'], ['source', 'מקור']] },
    treatments: { l: '🗂️ טיפולים פתוחים', cols: [['name', 'לקוח'], ['phone', 'טלפון'], ['ttype', 'סוג'], ['detail', 'פירוט'], ['stage', 'שלב'], ['age', 'ימים']] },
    transfers: { l: '🔁 ניודים', cols: [['name', 'לקוח'], ['phone', 'טלפון'], ['product', 'מוצר'], ['from', 'מחברה'], ['to', 'לחברה'], ['employer', 'מעסיק'], ['wait', 'שלב'], ['days', 'ימים בשלב'], ['late', 'באיחור']] },
    missing: { l: '⚠️ חסרים פרטים', cols: [['name', 'שם'], ['phone', 'טלפון'], ['missing', 'חסר']] },
    birthdays: { l: '🎂 ימי הולדת החודש', cols: [['name', 'שם'], ['phone', 'טלפון'], ['birth', 'תאריך לידה'], ['age', 'גיל']] },
    nocontact: { l: '📵 בלי קשר 6+ חודשים', cols: [['name', 'שם'], ['phone', 'טלפון'], ['last', 'קשר אחרון'], ['months', 'חודשים'], ['co', 'חברות']] }
  };
  var rf = { r: 'clients', co: '', type: '', status: '', q: '' };

  function baseFilter(c) {
    if (rf.co && companies(c).indexOf(rf.co) < 0) return false;
    if (rf.type && (c.type || '') !== rf.type) return false;
    if (rf.status && (c.status || 'פעיל') !== rf.status) return false;
    if (rf.q && [c.name, c.phone, c.idNum, c.email, c.employer].join(' ').indexOf(rf.q) < 0) return false;
    return true;
  }
  function lastContact(c) {
    var mt = []; try { mt = meetings.filter(function (m) { return m.clientId == c.id && m.date; }).map(function (m) { return m.date; }); } catch (e) {}
    return [c.lastContact].concat(mt).filter(Boolean).sort().pop() || '';
  }
  function rows() {
    var list = cl().filter(baseFilter), out = [];
    var now = new Date();
    if (rf.r === 'clients') list.forEach(function (c) { out.push({ id: c.id, name: c.name, phone: c.phone, idNum: c.idNum, type: c.type, status: c.status || 'פעיל', co: companies(c).join(', '), premium: c.premium, salary: c.salary, source: c.source }); });
    if (rf.r === 'treatments') list.forEach(function (c) { (c.treatments || []).filter(function (t) { return t.stage !== 'הושלם'; }).forEach(function (t) { out.push({ id: c.id, name: c.name, phone: c.phone, ttype: t.type, detail: t.detail, stage: t.stage, age: daysSince(t.createdAt) }); }); });
    if (rf.r === 'transfers') list.forEach(function (c) { (c.transfers || []).forEach(function (t) { var s = info(t); if (s.done) return; out.push({ id: c.id, name: c.name, phone: c.phone, product: t.product, from: t.from, to: t.to, employer: t.employer, wait: STAGES[s.i].wait, days: s.days, late: s.late ? 'כן' : '' }); }); });
    if (rf.r === 'missing') list.forEach(function (c) { var m = []; if (!String(c.phone || '').trim()) m.push('טלפון'); if (!String(c.idNum || '').trim()) m.push('ת.ז'); if (!c.birth) m.push('תאריך לידה'); if (!String(c.email || '').trim()) m.push('מייל'); if (!companies(c).length) m.push('חברה'); if (m.length) out.push({ id: c.id, name: c.name, phone: c.phone, missing: m.join(', ') }); });
    if (rf.r === 'birthdays') list.forEach(function (c) { var b = new Date(c.birth); if (!c.birth || isNaN(b) || b.getMonth() !== now.getMonth()) return; out.push({ id: c.id, name: c.name, phone: c.phone, birth: heDate(c.birth), age: now.getFullYear() - b.getFullYear(), _d: b.getDate() }); });
    if (rf.r === 'nocontact') list.forEach(function (c) { if (c.status === 'לא פעיל') return; var l = lastContact(c); var m = l ? Math.floor(daysSince(l) / 30.4) : null; if (l && m < 6) return; out.push({ id: c.id, name: c.name, phone: c.phone, last: l ? heDate(l) : 'לא נרשם', months: m == null ? '' : m, co: companies(c).join(', ') }); });
    if (rf.r === 'birthdays') out.sort(function (a, b) { return a._d - b._d; });
    else if (rf.r === 'transfers') out.sort(function (a, b) { return b.days - a.days; });
    else if (rf.r === 'treatments') out.sort(function (a, b) { return b.age - a.age; });
    else out.sort(function (a, b) { return String(a.name).localeCompare(String(b.name), 'he'); });
    return out;
  }
  var lastRows = [];
  function renderReports() {
    var host = document.getElementById('p-reports'); if (!host) return;
    var uniq = function (a) { return a.filter(Boolean).filter(function (v, i, s) { return s.indexOf(v) === i; }).sort(function (a, b) { return String(a).localeCompare(String(b), 'he'); }); };
    var allCo = uniq([].concat.apply([], cl().map(companies)));
    var allType = uniq(cl().map(function (c) { return c.type; }));
    var allSt = uniq(cl().map(function (c) { return c.status || 'פעיל'; }));
    var sel = function (id, list, cur) { return '<select class="form-input" id="' + id + '"><option value="">הכל</option>' + list.map(function (v) { return '<option' + (v === cur ? ' selected' : '') + '>' + esc(v) + '</option>'; }).join('') + '</select>'; };
    lastRows = rows();
    var R = REPORTS[rf.r];
    host.innerHTML =
      '<div class="rmr-tabs">' + Object.keys(REPORTS).map(function (k) { return '<button class="btn' + (k === rf.r ? ' btn-p' : '') + '" data-r="' + k + '">' + REPORTS[k].l + '</button>'; }).join('') + '</div>' +
      '<div class="rmr-filters">' +
      field('חברה', sel('rmr-co', allCo, rf.co)) + field('סוג', sel('rmr-type', allType, rf.type)) + field('סטטוס', sel('rmr-st', allSt, rf.status)) +
      field('חיפוש', '<input class="form-input" id="rmr-q" value="' + esc(rf.q) + '" placeholder="שם / טלפון / ת.ז">') +
      '</div>' +
      '<div class="rmr-actions"><b>' + lastRows.length + '</b> שורות' +
      '<span style="margin-right:auto;display:flex;gap:6px"><button class="btn" id="rmr-csv">⬇️ Excel</button><button class="btn" id="rmr-copy">📋 העתק</button><button class="btn" id="rmr-print">🖨️ הדפס</button></span></div>' +
      '<div class="card rmr-tablewrap"><table class="rmr-t"><thead><tr>' + R.cols.map(function (c) { return '<th>' + c[1] + '</th>'; }).join('') + '</tr></thead><tbody>' +
      (lastRows.length ? lastRows.map(function (r) {
        return '<tr onclick="showProfile(' + JSON.stringify(r.id) + ')">' + R.cols.map(function (c) {
          var v = r[c[0]]; if (c[0] === 'premium' || c[0] === 'salary') v = v ? '₪' + Number(v).toLocaleString('he-IL') : '';
          return '<td' + (c[0] === 'late' && v ? ' style="color:var(--red);font-weight:700"' : '') + '>' + esc(v == null ? '' : v) + '</td>';
        }).join('') + '</tr>';
      }).join('') : '<tr><td colspan="' + R.cols.length + '" style="text-align:center;color:var(--txt3);padding:20px">אין תוצאות</td></tr>') +
      '</tbody></table></div>';
    host.querySelectorAll('.rmr-tabs button').forEach(function (b) { b.onclick = function () { rf.r = b.getAttribute('data-r'); renderReports(); }; });
    [['rmr-co', 'co'], ['rmr-type', 'type'], ['rmr-st', 'status']].forEach(function (p) { var e = document.getElementById(p[0]); e.onchange = function () { rf[p[1]] = e.value; renderReports(); }; });
    var q = document.getElementById('rmr-q');
    q.oninput = function () { rf.q = q.value; var pos = q.selectionStart; renderReports(); var n = document.getElementById('rmr-q'); n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) {} };
    document.getElementById('rmr-csv').onclick = exportCsv;
    document.getElementById('rmr-copy').onclick = copyText;
    document.getElementById('rmr-print').onclick = printReport;
  }
  window.renderReports = renderReports;

  function table() { var R = REPORTS[rf.r]; return [R.cols.map(function (c) { return c[1]; })].concat(lastRows.map(function (r) { return R.cols.map(function (c) { var v = r[c[0]]; return v == null ? '' : String(v); }); })); }
  function exportCsv() {
    var csv = table().map(function (row) { return row.map(function (v) { v = String(v); if (/^[=+\-@]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; }).join(','); }).join('\r\n');
    var blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob);
    a.download = 'דוח-' + REPORTS[rf.r].l.replace(/[^֐-׿a-zA-Z0-9 ]/g, '').trim().replace(/ +/g, '-') + '-' + iso() + '.csv';
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function copyText() {
    var t = REPORTS[rf.r].l + ' (' + lastRows.length + ')\n' + table().slice(1).map(function (r) { return '• ' + r.filter(Boolean).join(' | '); }).join('\n');
    var done = function () { var b = document.getElementById('rmr-copy'); if (b) { b.textContent = '✓ הועתק'; setTimeout(function () { b.textContent = '📋 העתק'; }, 1500); } };
    if (navigator.clipboard) navigator.clipboard.writeText(t).then(done, function () { prompt('העתק:', t); }); else prompt('העתק:', t);
  }
  function printReport() {
    var t = table(), w = window.open('', '_blank'); if (!w) return;
    w.document.write('<html dir="rtl"><head><meta charset="utf-8"><title>' + esc(REPORTS[rf.r].l) + '</title><style>body{font-family:Arial;padding:20px}table{border-collapse:collapse;width:100%;font-size:12px}th,td{border:1px solid #ccc;padding:5px 7px;text-align:right}th{background:#eee}</style></head><body>' +
      '<h2>רן פיננסים — ' + esc(REPORTS[rf.r].l) + '</h2><p>' + heDate(iso()) + ' · ' + lastRows.length + ' שורות</p><table><tr>' + t[0].map(function (h) { return '<th>' + esc(h) + '</th>'; }).join('') + '</tr>' +
      t.slice(1).map(function (r) { return '<tr>' + r.map(function (v) { return '<td>' + esc(v) + '</td>'; }).join('') + '</tr>'; }).join('') + '</table></body></html>');
    w.document.close(); setTimeout(function () { w.print(); }, 300);
  }

  /* ---------- חיבור לאפליקציה ---------- */
  var css = '' +
    '.rmt-bar{display:flex;gap:8px;margin-bottom:12px}.rmt-bar .form-input{flex:1}' +
    '.rmt-kpis{display:flex;gap:10px;margin-bottom:14px}.rmt-kpis>div{flex:1;background:var(--dark2);border:0.5px solid var(--brd);border-radius:12px;padding:10px 12px;font-size:12px;color:var(--txt2)}' +
    '.rmt-kpis b{display:block;font-size:22px;color:var(--txt)}.rmt-kpis .bad b{color:var(--red)}' +
    '.rmt-board{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;align-items:start}' +
    '.rmt-col{background:rgba(255,255,255,0.02);border:0.5px solid var(--brd);border-radius:12px;padding:8px;min-height:80px}' +
    '.rmt-colh{font-size:13px;font-weight:600;padding:4px 4px 8px;display:flex;flex-wrap:wrap;gap:4px;align-items:baseline}.rmt-colh b{color:var(--acc)}.rmt-colh small{width:100%;font-weight:400;color:var(--txt3);font-size:11px}' +
    '.rmt-card{background:var(--dark2);border:0.5px solid var(--brd2);border-radius:10px;padding:9px 10px;margin-bottom:8px}.rmt-card.late{border-color:rgba(239,68,68,0.55)}' +
    '.rmt-top{display:flex;align-items:center;justify-content:space-between;gap:6px}.rmt-name{color:var(--txt);font-weight:600;font-size:13px;text-decoration:none}' +
    '.rmt-sub{font-size:11px;color:var(--txt2);margin-top:3px}.rmt-note{font-size:11px;color:var(--txt3);margin-top:4px;white-space:pre-wrap}' +
    '.rmt-bt{display:flex;gap:6px;margin-top:8px;flex-wrap:wrap}.rmt-bt .btn{padding:4px 9px;font-size:11px;text-decoration:none}.rmt-bt .btn-p{flex:1}' +
    '.rmt-empty{color:var(--txt3);font-size:12px;text-align:center;padding:10px 0}.rmt-done{padding:10px;display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:8px}' +
    '.rmt-pcard{border:0.5px solid var(--brd);border-radius:10px;padding:10px;margin-bottom:8px}.rmt-pcard b{font-size:12px}' +
    '.rmt-steps{display:grid;grid-template-columns:repeat(4,1fr);gap:4px;margin-top:10px}' +
    '.rmt-step{text-align:center;font-size:10px;color:var(--txt3)}.rmt-step i{display:block;height:5px;border-radius:3px;background:var(--dark3);margin-bottom:5px}' +
    '.rmt-step span{display:block}.rmt-step small{display:block;color:var(--txt2);min-height:13px}' +
    '.rmt-step.ok i{background:var(--grn)}.rmt-step.ok{color:var(--txt2)}.rmt-step.now i{background:var(--yel)}.rmt-step.now{color:var(--txt)}.rmt-step.late i{background:var(--red)}.rmt-step.late{color:var(--red)}' +
    '#rmt-dlg{position:fixed;inset:0;z-index:10050;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center}' +
    '#rmt-dlg .box{background:var(--dark2);border:0.5px solid var(--brd2);border-radius:14px;width:460px;max-width:96vw;max-height:92vh;display:flex;flex-direction:column}' +
    '#rmt-dlg .hd{display:flex;justify-content:space-between;align-items:center;padding:13px 16px;border-bottom:0.5px solid var(--brd);font-weight:700}' +
    '#rmt-dlg .hd button{background:none;border:0;color:var(--txt2);font-size:18px;cursor:pointer}' +
    '#rmt-dlg .bd{padding:14px 16px;overflow:auto}#rmt-dlg .ft{display:flex;gap:8px;justify-content:flex-end;padding:12px 16px;border-top:0.5px solid var(--brd)}' +
    '#rmt-dlg #rmt-del{margin-left:auto}' +
    '.rmt-f{display:block;margin-bottom:10px}.rmt-f>span{display:block;font-size:11px;color:var(--txt3);margin-bottom:4px}' +
    '.rmt-row{display:flex;gap:8px}.rmt-row>.rmt-f{flex:1}.rmt-stages{display:grid;grid-template-columns:1fr 1fr;gap:0 8px;background:rgba(255,255,255,0.02);border-radius:10px;padding:8px 8px 0;margin-bottom:10px}' +
    '.rmr-tabs{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px}.rmr-filters{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}' +
    '.rmr-actions{display:flex;align-items:center;gap:6px;margin:4px 0 10px;font-size:13px;color:var(--txt2)}.rmr-actions b{color:var(--txt)}' +
    '.rmr-tablewrap{overflow:auto}.rmr-t{width:100%;border-collapse:collapse;font-size:12px}.rmr-t th{position:sticky;top:0;background:var(--dark3);color:var(--txt2);font-weight:600;text-align:right;padding:8px 10px;white-space:nowrap}' +
    '.rmr-t td{padding:7px 10px;border-top:0.5px solid var(--brd);color:var(--txt)}.rmr-t tbody tr{cursor:pointer}.rmr-t tbody tr:hover{background:rgba(255,255,255,0.03)}' +
    '@media (max-width:900px){.rmt-board{grid-template-columns:1fr 1fr}.rmr-filters{grid-template-columns:1fr 1fr}}' +
    '@media (max-width:560px){.rmt-board{grid-template-columns:1fr}.rmt-stages{grid-template-columns:1fr}#rmt-dlg{align-items:flex-end}#rmt-dlg .box{max-width:100vw;width:100%;border-radius:16px 16px 0 0}}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  function ensurePanels() {
    var content = document.querySelector('.content'); if (!content) return;
    ['transfers', 'reports'].forEach(function (id) {
      if (!document.getElementById('p-' + id)) { var p = document.createElement('div'); p.className = 'panel'; p.id = 'p-' + id; content.appendChild(p); }
    });
  }
  ensurePanels();
  try { titles.transfers = ['ניודים', 'מעקב שלבי ניוד']; titles.reports = ['דוחות', 'חיתוכים וייצוא']; } catch (e) {}

  function wrap(name, after) {
    var o = window[name]; if (typeof o !== 'function' || o.__rmMods) return;
    var w = function () { var r = o.apply(this, arguments); try { after.apply(this, arguments); } catch (e) { console.warn(e); } return r; };
    w.__rmMods = 1; window[name] = w;
  }
  wrap('nav', function (id) {
    if (id === 'transfers') renderTransfers();
    if (id === 'reports') renderReports();
    if (id === 'transfers' || id === 'reports') {
      document.querySelectorAll('.sidebar .ni').forEach(function (b) { b.classList.toggle('active', (b.getAttribute('onclick') || '').indexOf("'" + id + "'") >= 0); });
    }
  });
  wrap('showProfile', function (id) { renderProfileTransfers(id); });

  // התראות: ניודים באיחור
  var origAlerts = window.getAlerts;
  if (typeof origAlerts === 'function' && !origAlerts.__rmMods) {
    var ga = function () {
      var a = origAlerts.apply(this, arguments);
      try {
        allTransfers().forEach(function (o) {
          if (o.s.done || !o.s.late) return;
          a.push({ type: 'transfer', text: 'ניוד תקוע — ' + o.c.name, desc: STAGES[o.s.i].wait + ' · ' + o.s.days + ' ימים (יעד ' + o.s.sla + ')', icon: '🔁', urgent: o.s.days > o.s.sla * 2, clientId: o.c.id });
        });
      } catch (e) {}
      return a;
    };
    ga.__rmMods = 1; window.getAlerts = ga;
    try { updateCounts(); } catch (e) {}
  }
})();
