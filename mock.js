/* PREVIEW ONLY: pretends to be the database inside your browser. Nothing is sent anywhere. */
(function () {
  const DAYS = { before: '2026-12-20T15:00:00+05:30', during: '2026-12-24T19:30:00+05:30', after: '2027-01-01T11:00:00+05:30' };
  let day = 'during'; try { const sp = window.parent !== window ? window.parent : null; day = (sp && sp.__kcday) || localStorage.getItem('kc_demo_day') || 'during'; } catch (e) {}
  window.KC_SHIFT = new Date(DAYS[day]) - Date.now();
  const nowD = () => new Date(Date.now() + window.KC_SHIFT);
  const todayIST = () => nowD().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const shared = () => { try { return window.parent !== window ? window.parent : null; } catch (e) { return null; } };
  const load = () => { try { const sp = shared(); if (sp && sp.__kcdb) return sp.__kcdb; } catch (e) {} try { return JSON.parse(localStorage.getItem('kc_demo_db')) || null; } catch (e) { return null; } };
  let db = load() || { players: [], subs: [], clips: [], tokens: {}, files: {},
    camps: [{ slug: 'dec-2026', title: 'Kill Challenge: December 2026', start_date: '2026-12-21', end_date: '2026-12-31', prize: 'Spinbot GS-2P mobile gaming sleeves', max_matches_per_day: 3, max_kills: 99, winner_name: null, winner_note: null }] };
  const save = () => { try { const sp = shared(); if (sp) sp.__kcdb = db; } catch (e) {} try { localStorage.setItem('kc_demo_db', JSON.stringify(db)); } catch (e) {} };
  save();
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2));
  const ok = (o) => new Response(JSON.stringify(o), { status: 200, headers: { 'Content-Type': 'application/json' } });
  const camp = s => db.camps.find(c => c.slug === s);
  const player = (id, l4) => db.players.find(p => p.bgmi_id === String(id || '').replace(/\D/g, '') && p.whatsapp.slice(-4) === l4);
  const join = s => { const p = db.players.find(x => x.id === s.player_id) || {}; return Object.assign({}, s, { full_name: p.full_name, bgmi_name: p.bgmi_name, bgmi_id: p.bgmi_id, instagram: p.instagram, whatsapp: p.whatsapp, city: p.city }); };
  const fns = {
    kc_info: a => { const c = camp(a.p_slug), t = todayIST(); const ap = db.subs.filter(s => s.slug === c.slug && s.status === 'approved');
      return Object.assign({}, c, { today_ist: t, open: t >= c.start_date && t <= c.end_date, closed: t > c.end_date, players: db.players.length, last_updated: ap.length ? ap.map(s => s.reviewed_at).sort().pop() : null }); },
    kc_leaderboard: a => { const m = {}; db.subs.filter(s => s.slug === a.p_slug && s.status === 'approved').forEach(s => { const p = db.players.find(x => x.id === s.player_id); if (!p) return; m[p.id] = m[p.id] || { bgmi_name: p.bgmi_name, matches: 0, total_kills: 0 }; m[p.id].matches++; m[p.id].total_kills += s.kills; });
      const rows = Object.values(m).sort((x, y) => y.total_kills - x.total_kills || x.bgmi_name.localeCompare(y.bgmi_name)); let r = 0, last = null;
      rows.forEach(x => { if (x.total_kills !== last) { r++; last = x.total_kills; } x.rank = r; }); return rows; },
    kc_register: a => { const id = String(a.p_bgmi_id).replace(/\D/g, ''), wa = String(a.p_whatsapp).replace(/\D/g, '').slice(-10);
      if (db.players.some(p => p.bgmi_id === id)) return { ok: false, error: 'already_registered' };
      if (!/^\d{5,15}$/.test(id) || !/^[6-9]\d{9}$/.test(wa)) return { ok: false, error: 'invalid' };
      db.players.push({ id: uid(), created_at: nowD().toISOString(), full_name: a.p_full_name, bgmi_name: a.p_bgmi_name, bgmi_id: id, instagram: String(a.p_instagram || '').replace(/^@/, ''), whatsapp: wa, city: a.p_city || '' }); save(); return { ok: true }; },
    kc_start_submit: a => { const c = camp(a.p_slug), t = todayIST(); if (t < c.start_date) return { ok: false, error: 'not_started' }; if (t > c.end_date) return { ok: false, error: 'closed' };
      const p = player(a.p_bgmi_id, a.p_wa_last4); if (!p) return { ok: false, error: 'not_found' };
      const used = db.subs.filter(s => s.player_id === p.id && s.slug === c.slug && s.match_date === t).length; if (used >= c.max_matches_per_day) return { ok: false, error: 'day_full' };
      const tok = uid(); db.tokens[tok] = { player_id: p.id, slug: c.slug }; save(); return { ok: true, token: tok, bgmi_name: p.bgmi_name, slots_left: c.max_matches_per_day - used, used, match_date: t }; },
    kc_submit: a => { const t = db.tokens[a.p_token]; if (!t) return { ok: false, error: 'expired' }; const c = camp(t.slug), d = todayIST();
      if (!db.files[a.p_path]) return { ok: false, error: 'no_screenshot' };
      const used = db.subs.filter(s => s.player_id === t.player_id && s.slug === c.slug && s.match_date === d).length; if (used >= c.max_matches_per_day) return { ok: false, error: 'day_full' };
      db.subs.push({ id: uid(), slug: c.slug, player_id: t.player_id, created_at: nowD().toISOString(), match_date: d, match_no: used + 1, kills: a.p_kills, claimed_kills: a.p_kills, screenshot_path: a.p_path, status: 'pending', reviewed_at: null, reject_reason: null }); save();
      return { ok: true, match_no: used + 1, slots_left: c.max_matches_per_day - used - 1 }; },
    kc_send_clip: a => { const p = player(a.p_bgmi_id, a.p_wa_last4); if (!p) return { ok: false, error: 'not_found' }; if (!/^https:\/\/\S+$/.test(a.p_url)) return { ok: false, error: 'invalid' };
      db.clips.push({ id: uid(), created_at: nowD().toISOString(), player_id: p.id, url: a.p_url, note: a.p_note || '', status: 'new' }); save(); return { ok: true }; },
    kc_is_admin: () => true,
    kc_admin_campaigns: () => db.camps,
    kc_admin_list: a => db.subs.filter(s => s.slug === a.p_slug && (!a.p_status || s.status === a.p_status)).map(join).sort((x, y) => a.p_status === 'pending' ? x.created_at.localeCompare(y.created_at) : y.created_at.localeCompare(x.created_at)),
    kc_admin_review: a => { const s = db.subs.find(x => x.id === a.p_id); if (!s) return { ok: false }; s.status = a.p_status; if (a.p_kills != null) s.kills = a.p_kills; s.reject_reason = a.p_status === 'rejected' ? a.p_reason : null; s.reviewed_at = a.p_status === 'pending' ? null : nowD().toISOString(); save(); return { ok: true }; },
    kc_admin_clips: a => db.clips.filter(c => !a.p_status || c.status === a.p_status).map(c => { const p = db.players.find(x => x.id === c.player_id) || {}; return Object.assign({}, c, { bgmi_name: p.bgmi_name, bgmi_id: p.bgmi_id, instagram: p.instagram, whatsapp: p.whatsapp }); }),
    kc_admin_clip_status: a => { const c = db.clips.find(x => x.id === a.p_id); if (c) c.status = a.p_status; save(); return { ok: !!c }; },
    kc_admin_players: () => db.players,
    kc_admin_set_winner: a => { const c = camp(a.p_slug); c.winner_name = (a.p_name || '').trim() || null; c.winner_note = (a.p_note || '').trim() || null; save(); return { ok: true }; },
    kc_admin_save_campaign: a => { let c = camp(a.p_slug); if (!c) { c = { slug: a.p_slug }; db.camps.push(c); } Object.assign(c, { title: a.p_title, start_date: a.p_start, end_date: a.p_end, prize: a.p_prize, max_matches_per_day: a.p_max_matches, max_kills: a.p_max_kills }); save(); return { ok: true }; }
  };
  const blobToData = b => new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b); });
  window.fetch = async (url, opt = {}) => {
    url = String(url); await new Promise(r => setTimeout(r, 250)); db = load() || db;
    let m;
    if ((m = url.match(/\/rest\/v1\/rpc\/(\w+)/))) { const f = fns[m[1]]; return f ? ok(f(JSON.parse(opt.body || '{}'))) : new Response('{}', { status: 404 }); }
    if (url.includes('/auth/v1/token')) { const b = JSON.parse(opt.body || '{}'); if (b.email && b.email !== 'esportsyatharthayaenterprise@gmail.com') return new Response(JSON.stringify({ error_description: 'Invalid login credentials' }), { status: 400 }); return ok({ access_token: 'demo', refresh_token: 'demo', expires_in: 3600 }); }
    if (url.includes('/auth/v1/logout')) return ok({});
    if (url.includes('/storage/v1/object/sign/')) { const b = JSON.parse(opt.body); return ok(b.paths.map(p => ({ path: p, signedURL: '#demo:' + p }))); }
    if ((m = url.match(/\/storage\/v1\/object\/kc-screenshots\/(.+)$/))) { const path = m[1], tok = path.split('/')[0]; if (!db.tokens[tok]) return new Response('{}', { status: 403 });
      db.files[path] = await blobToData(await (async () => { const im = await createImageBitmap(opt.body); const s = Math.min(1, 900 / Math.max(im.width, im.height)); const c = document.createElement('canvas'); c.width = im.width * s; c.height = im.height * s; c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); return new Promise(r => c.toBlob(r, 'image/jpeg', 0.6)); })()); save(); return ok({ Key: path }); }
    return new Response('{}', { status: 404 });
  };
  /* show demo screenshot images: signed URLs look like "#demo:<path>" */
  const fix = () => document.querySelectorAll('img[src*="#demo:"],[data-z*="#demo:"]').forEach(el => {
    const key = (el.getAttribute('src') || el.dataset.z).split('#demo:')[1]; const d = db.files[decodeURIComponent(key)] || db.files[key];
    if (!d) return; if (el.tagName === 'IMG') el.src = d; else el.dataset.z = d; });
  new MutationObserver(fix).observe(document.documentElement, { childList: true, subtree: true });
  addEventListener('storage', e => { if (e.key === 'kc_demo_db') db = load() || db; });
  window.KC_DEMO_DB = () => db;
})();
