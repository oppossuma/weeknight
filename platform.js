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

  async function ask(input) {
    if (!navigator.onLine) throw { code: 'offline' };
    const prompt = typeof input === 'string' ? input : input.at(-1).content;
    const c = await client();
    let msg;
    try {
      msg = await c.beta.messages.create({
        model: 'claude-opus-5-5',
        max_tokens: 16000,
        output_config: { effort: 'medium' },
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        messages: [{ role: 'user', content: prompt }]
      });
    } catch (e) {
      const s = e?.status, m = String(e?.message || '');
      throw { code: s === 401 || s === 403 ? 'bad_key' : s === 429 || s === 529 ? 'rate_limited' : /credit balance/i.test(m) ? 'no_credit' : navigator.onLine ? 'unavailable' : 'offline', message: m };
    }
    if (msg.stop_reason === 'refusal') throw { code: 'refused' };
    return msg.content.filter(b => b.type === 'text').map(b => b.text).join('');
  }

  const sample = async input => ({ text: await ask(input), truncated: false });
  sample.json = async input => parseJSON(await ask(input));
  sample.limits = async () => ({ images: false, webSearch: false });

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
