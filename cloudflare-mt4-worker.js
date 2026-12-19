// Deploy as a Worker on mt4.prasanti.com. Validates aegis session cookie against Aegis, then proxies to KasmVNC.
export default {
  async fetch(request, env) {
    const cookie = request.headers.get('Cookie') || '';
    const sess = (cookie.match(/aegis_session=([^;]+)/) || [])[1];
    if (!sess) return Response.redirect('https://aegis-mt4.prasanti.com/', 302);
    const v = await fetch(env.AEGIS_ORIGIN + '/api/auth/verify-session', { headers: { Cookie: 'aegis_session=' + sess } }).then(r => r.json()).catch(() => ({valid:false}));
    if (!v.valid) return Response.redirect('https://aegis-mt4.prasanti.com/', 302);
    const url = new URL(request.url);
    const upstream = new URL(url.pathname + url.search, env.KASMVNC_ORIGIN);
    const req = new Request(upstream, { method: request.method, headers: request.headers, body: request.body, duplex: 'half' });
    return fetch(req);
  }
};
// env vars: AEGIS_ORIGIN=https://aegis-mt4.prasanti.com  KASMVNC_ORIGIN=http://localhost:9090 (or tunnel service)
