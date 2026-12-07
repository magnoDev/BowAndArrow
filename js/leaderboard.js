/* Ranking: Supabase (global) quando configurado, senão localStorage (local). */
(function () {
  'use strict';
  const cfg = window.GAME_CONFIG || {};
  const LOCAL_KEY = 'flechaLigeira.ranking.v1';
  const TABLE = encodeURIComponent(cfg.table || 'scores');
  // Ignora valores ainda não preenchidos pelo deploy (ex.: '__SUPABASE_URL__'),
  // para que o jogo rodando localmente use o ranking local sem erros.
  const filled = (v) => (/^__.*__$/.test(String(v || '').trim()) ? '' : v);
  cfg.supabaseUrl = filled(cfg.supabaseUrl);
  cfg.supabaseAnonKey = filled(cfg.supabaseAnonKey);
  // Aceita a URL com ou sem "/rest/v1" e barras no final.
  const BASE = String(cfg.supabaseUrl || '').trim().replace(/\/+$/, '').replace(/\/rest\/v1$/i, '').replace(/\/+$/, '');
  const KEY = String(cfg.supabaseAnonKey || '').trim();
  const remote = !!(BASE && KEY);
  // Chaves antigas (anon) são JWT e vão também no Authorization.
  // Chaves novas (sb_publishable_...) NÃO são JWT: vão só no header apikey.
  const IS_JWT = /^eyJ/.test(KEY);

  function sanitizeName(n) {
    return String(n || '')
      .replace(/[\u0000-\u001f\u007f<>"'`\\]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 16);
  }

  function loadLocal() {
    try {
      const a = JSON.parse(localStorage.getItem(LOCAL_KEY) || '[]');
      return Array.isArray(a) ? a : [];
    } catch (e) { return []; }
  }
  function addLocal(entry) {
    const list = loadLocal();
    list.push(entry);
    list.sort((a, b) => b.score - a.score || a.created_at.localeCompare(b.created_at));
    try { localStorage.setItem(LOCAL_KEY, JSON.stringify(list.slice(0, 50))); } catch (e) { /* cheio/privado */ }
  }

  async function req(path, opts) {
    opts = opts || {};
    const url = BASE + '/rest/v1/' + path;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    try {
      const res = await fetch(url, {
        method: opts.method || 'GET',
        body: opts.body,
        signal: ctrl.signal,
        headers: Object.assign(
          { apikey: KEY, 'Content-Type': 'application/json' },
          IS_JWT ? { Authorization: 'Bearer ' + KEY } : {},
          opts.headers || {}),
      });
      if (!res.ok) {
        let detail = '';
        try { const j = await res.json(); detail = j.message || j.msg || j.error || j.hint || ''; } catch (e) { /* */ }
        throw new Error('HTTP ' + res.status + (detail ? ' — ' + detail : ''));
      }
      return res;
    } finally { clearTimeout(timer); }
  }

  window.Leaderboard = {
    remote,
    sanitizeName,

    async top(limit) {
      limit = limit || cfg.rankingSize || 20;
      if (remote) {
        try {
          const r = await req(TABLE + '?select=name,score,level,created_at&order=score.desc,created_at.asc&limit=' + limit);
          return { source: 'global', entries: await r.json() };
        } catch (e) {
          console.warn('Ranking global indisponível:', e);
          return { source: 'local', error: e.message || true, entries: loadLocal().slice(0, limit) };
        }
      }
      return { source: 'local', entries: loadLocal().slice(0, limit) };
    },

    async submit(entry) {
      const e = {
        name: sanitizeName(entry.name) || 'Anônimo',
        score: Math.max(0, Math.floor(entry.score) || 0),
        level: Math.max(1, Math.floor(entry.level) || 1),
        created_at: new Date().toISOString(),
      };
      addLocal(e);
      if (remote) {
        try {
          await req(TABLE, {
            method: 'POST',
            headers: { Prefer: 'return=minimal' },
            body: JSON.stringify({ name: e.name, score: e.score, level: e.level }),
          });
          return { ok: true, source: 'global', entry: e };
        } catch (err) {
          console.warn('Falha ao enviar ao ranking global:', err);
          return { ok: false, source: 'local', entry: e, error: err.name === 'AbortError' ? 'tempo esgotado' : err.message };
        }
      }
      return { ok: true, source: 'local', entry: e };
    },
  };
})();
