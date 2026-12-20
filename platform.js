// Weeknight phone app: stands in for what claude.ai provides to the artifact version.
// Plans are kept on this device (app.js falls back to localStorage), Claude is reached
// with the household's own Anthropic API key, and files are saved with a normal download.
(() => {
  const KEY = 'weeknight.apikey';
  const getKey = () => { try { return localStorage.getItem(KEY) || ''; } catch (e) { return ''; } };
  const setKey = k => { try { k ? localStorage.setItem(KEY, k) : localStorage.removeItem(KEY); } catch (e) { } };

  let clientP = null, clientKey = '';
  function client() {
    const k = getKey();
    if (!clientP || clientKey !== k) {
      clientKey = k;
      clientP = import('./vendor/anthropic-sdk.mjs').then(m => new m.default({ apiKey: k, dangerouslyAllowBrowser: true }));
    }
    return clientP;
  }

  function parseJSON(t) {
    try { return JSON.parse(t); } catch (e) { }
    const a = t.indexOf('{'), b = t.lastIndexOf('}');
    if (a >= 0 && b > a) { try { return JSON.parse(t.slice(a, b + 1)); } catch (e) { } }
    throw { code: 'parse' };
  }

  const b64 = blob => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = rej; r.readAsDataURL(blob); });

  async function ask(input, opts = {}) {
    if (!navigator.onLine) throw { code: 'offline' };
    const prompt = typeof input === 'string' ? input : input.at(-1).content;
    const content = [];
    for (const img of (opts.images || []).slice(0, 4)) {
      const type = /^image\/(jpeg|png|gif|webp)$/.test(img.type) ? img.type : 'image/jpeg';
      content.push({ type: 'image', source: { type: 'base64', media_type: type, data: await b64(img) } });
    }
    content.push({ type: 'text', text: prompt });
    const messages = [{ role: 'user', content }];
    const c = await client();
    let msg;
    try {
      // A recipe link is read with Claude's web fetch tool, which runs on Anthropic's side.
      // A long server-tool turn can pause; send it back to let Claude carry on.
      for (let turn = 0; turn < 4; turn++) {
        msg = await c.beta.messages.create({
          model: 'claude-opus-5-5',
          max_tokens: 16000,
          output_config: { effort: 'medium' },
          betas: ['server-side-fallback-2026-07-01'],
          fallbacks: 'default',
          ...(opts.url ? { tools: [{ type: 'web_fetch_20260318', name: 'web_fetch', max_uses: 3 }] } : {}),
          messages
        });
        if (msg.stop_reason !== 'pause_turn') break;
        messages.push({ role: 'assistant', content: msg.content });
      }
    } catch (e) {
      const s = e?.status, m = String(e?.message || '');
      throw { code: s === 401 || s === 403 ? 'bad_key' : s === 429 || s === 529 ? 'rate_limited' : /credit balance/i.test(m) ? 'no_credit' : navigator.onLine ? 'unavailable' : 'offline', message: m };
    }
    if (msg.stop_reason === 'refusal') throw { code: 'refused' };
    return msg.content.filter(b => b.type === 'text').map(b => b.text).join('');
  }

  const sample = async (input, opts) => ({ text: await ask(input, opts), truncated: false });
  sample.json = async (input, opts) => parseJSON(await ask(input, opts));
  sample.limits = async () => ({ images: true, webSearch: false });
  sample.links = true;

  const downloads = {
    async save({ filename, data }) {
      const type = /\.json$/.test(filename) ? 'application/json' : /\.html$/.test(filename) ? 'text/html' : 'text/plain';
      const blob = data instanceof Blob ? data : new Blob([data], { type });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = filename;
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 10000);
      return { status: 'saved' };
    }
  };

  window.WNP = { getKey, setKey };
  window.claude = { use: async name => name === 'sample' ? (getKey() ? sample : null) : name === 'downloads' ? downloads : null };

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => { }));
  }
})();
