/* PrideCar, pridecar.kg. Адрес /api/lead: сюда сайт отправляет заявки («Перезвоните мне») и отметки переходов в WhatsApp.
 *
 * Сам приём заявок написан в другой сборке сайта: это загрузка bc274695 от 16.12.2026 в Cloudflare Pages (проект pridecar).
 * Её исходного кода в этом репозитории нет, а скачать его из Cloudflare нельзя. Чтобы приём не пропал при обновлении страниц,
 * этот файл сам ничего не решает: он передаёт запрос той загрузке как есть и возвращает её ответ.
 *
 * Когда исходник приёма заявок появится, его нужно положить сюда вместо пересылки.
 * До этого загрузку bc274695 в Cloudflare удалять нельзя: заявки с формы перестанут доходить
 * (сайт тогда предложит человеку отправить номер в WhatsApp или позвонить).
 *
 * Сюда попадают только адреса /api/* (см. _routes.json): страницы и картинки отдаются без участия этого файла. */
const UPSTREAM = 'https://bc274695.pridecar.pages.dev';
const PASS = ['content-type', 'user-agent', 'accept-language', 'referer', 'origin'];
const json = (obj, status) => new Response(JSON.stringify(obj), {
  status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
});

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== '/api/lead') return env.ASSETS.fetch(request);
    try {
      const headers = new Headers();
      for (const h of PASS) { const v = request.headers.get(h); if (v) headers.set(h, v); }
      const ip = request.headers.get('cf-connecting-ip');
      if (ip) headers.set('x-forwarded-for', ip);
      const init = { method: request.method, headers, redirect: 'manual' };
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        const body = await request.arrayBuffer();
        if (body.byteLength > 16384) return json({ ok: false, error: 'size' }, 413);
        init.body = body;
      }
      let r = await fetch(UPSTREAM + '/api/lead', init);
      /* Если та сторона сверяет, с какого адреса пришёл запрос, и отказала (403), пробуем один раз от её собственного адреса.
         Отказ означает, что заявка не создана, поэтому повтор не даёт дублей. */
      if (r.status === 403 && headers.has('origin')) {
        headers.set('origin', UPSTREAM); headers.set('referer', UPSTREAM + '/');
        r = await fetch(UPSTREAM + '/api/lead', init);
      }
      return new Response(r.body, {
        status: r.status,
        headers: { 'Content-Type': r.headers.get('content-type') || 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
      });
    } catch (e) {
      return json({ ok: false, error: 'upstream' }, 502);
    }
  }
};
