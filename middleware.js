// Inlogscherm voor de hele site (Vercel Routing Middleware).
// Het wachtwoord staat alleen in de environment variable SITE_PASSWORD.
const COOKIE = 'ms_toegang';
const DAGEN_30 = 60 * 60 * 24 * 30;

async function token(wachtwoord) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(wachtwoord), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode('meikeschaapveld-toegang'));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function gelijk(a, b) {
  if (a.length !== b.length) return false;
  let verschil = 0;
  for (let i = 0; i < a.length; i++) verschil |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return verschil === 0;
}

function scherm(status, melding, metVeld, en) {
  const html = `<!doctype html>
<html lang="${en ? 'en' : 'nl'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex">
<title>Meike Schaapveld</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@400&amp;family=IBM+Plex+Mono:wght@400&amp;display=swap">
<style>
body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#111313;color:#ecece8;font-family:'IBM Plex Mono',monospace;font-size:14px}
main{width:100%;max-width:340px;padding:24px;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;gap:20px;text-align:center}
h1{margin:0;font-family:'Cormorant Garamond',serif;font-weight:400;font-size:26px;letter-spacing:.2em;line-height:1.3}
i{width:40px;height:2px;background:#8f9bff}
form{width:100%;display:flex;flex-direction:column;gap:16px;margin-top:12px;text-align:left}
label{color:#9a9e9c;font-size:12px;letter-spacing:.12em}
input{width:100%;box-sizing:border-box;padding:12px 0;background:none;border:0;border-bottom:1px solid #6f7472;border-radius:0;color:#ecece8;font:inherit;font-size:16px;outline:0}
input:focus{border-color:#8f9bff}
button{padding:14px;background:none;border:1px solid #8f9bff;color:#ecece8;font:inherit;cursor:pointer}
button:hover,button:focus-visible{background:#8f9bff;color:#111313}
p{margin:0;color:#c9ccc9;line-height:1.6}
</style></head><body><main><h1>MEIKE SCHAAPVELD</h1><i></i>
${melding ? `<p role="alert">${melding}</p>` : ''}
${metVeld ? `<form method="post"><label for="ww">${en ? 'PASSWORD' : 'WACHTWOORD'}</label><input id="ww" name="wachtwoord" type="password" autocomplete="current-password" required autofocus><button type="submit">${en ? 'View the site' : 'Bekijk de site'}</button></form>` : ''}
</main></body></html>`;
  return new Response(html, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
}

function doorsturen(url, pad, cookie) {
  return new Response(null, { status: 303, headers: { location: url.origin + pad, 'set-cookie': cookie, 'cache-control': 'no-store' } });
}

export default async function middleware(request) {
  const wachtwoord = process.env.SITE_PASSWORD;
  const url = new URL(request.url);
  const en = !(url.pathname === '/nl' || url.pathname.startsWith('/nl/'));
  if (!wachtwoord) return scherm(503, en ? 'The password has not been set yet.' : 'Het wachtwoord is nog niet ingesteld.', false, en);

  const kenmerken = 'Path=/; HttpOnly; Secure; SameSite=Lax';
  if (url.pathname === '/__logout') return doorsturen(url, '/', `${COOKIE}=; Max-Age=0; ${kenmerken}`);

  const juist = await token(wachtwoord);
  if (request.method === 'POST') {
    let invoer = '';
    try { invoer = String((await request.formData()).get('wachtwoord') || ''); } catch (e) {}
    if (invoer && gelijk(await token(invoer), juist)) return doorsturen(url, url.pathname, `${COOKIE}=${juist}; Max-Age=${DAGEN_30}; ${kenmerken}`);
    return scherm(401, en ? 'That password is not correct.' : 'Dat wachtwoord klopt niet.', true, en);
  }

  // Engels is de hoofdversie; oude /en/-links gaan naar dezelfde pagina in de hoofdmap
  if (url.pathname === '/en' || url.pathname.startsWith('/en/')) return Response.redirect(url.origin + '/' + url.pathname.slice(4).replace(/^\/+/, ''), 307);
  // /nl zonder slash zou de relatieve links breken
  if (url.pathname === '/nl') return Response.redirect(url.origin + '/nl/index.html', 307);

  const match = (request.headers.get('cookie') || '').match(new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`));
  if (match && gelijk(match[1], juist)) return new Response(null, { headers: { 'x-middleware-next': '1' } });
  return scherm(401, '', true, en);
}
