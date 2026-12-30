// Language of the site, chosen on arrival (first script of every page), by SAMZULKIN. The French pages are at the root,
// the others in /en/, /es/, /pt/ and /de/ (made by web/tools/i18n.cjs). On a root page only: the language the visitor
// chose in the menu, else the first language of their browser that exists here, else English. A page opened in a given
// language (a Google result, a shared link) is never changed. Search engines read every version as it is (hreflang).
'use strict'
;(function () {
  const LANGS = ['fr', 'en', 'es', 'pt', 'de']
  /** Where a visit comes from: a word for the daily totals, never an address. */
  function from(ref) {
    let host = ''
    try { host = ref ? new URL(ref).hostname.toLowerCase() : '' } catch {}
    const is = (re) => re.test(host)
    return !host ? 'direct' : host === location.hostname ? 'internal'
      : is(/(^|\.)google\.[a-z.]+$/) ? 'google' : is(/(^|\.)(bing|duckduckgo|qwant|ecosia|yahoo|yandex)\.[a-z.]+$|^search\./) ? 'search'
      : is(/(^|\.)(youtube|tiktok|instagram|facebook|twitter|x|discord|reddit|twitch)\.(com|tv|gg)$|^t\.co$|^youtu\.be$/) ? 'social' : 'other'
  }
  const here = document.documentElement.lang, q = new URLSearchParams(location.search)
  const S = (window.STROY_LANG = { list: LANGS, here, from: q.get('venant') || from(document.referrer), moved: false })
  if (q.has('venant')) { q.delete('venant'); history.replaceState(null, '', location.pathname + (q.size ? '?' + q : '') + location.hash) }
  const page = location.pathname.split('/').pop() || 'index.html'
  if (here !== 'fr' || page === 'admin.html' || /bot|crawl|spider|slurp|google|bingpreview|lighthouse/i.test(navigator.userAgent)) return
  let want = null
  try { want = localStorage.getItem('stroy-lang') } catch {}
  if (!LANGS.includes(want)) want = (navigator.languages || [navigator.language || '']).map((l) => String(l).slice(0, 2).toLowerCase()).find((l) => LANGS.includes(l)) || 'en'
  if (want === 'fr') return
  S.moved = true // app.js does nothing: a one-time link (e-mail, sign-in) must only be used by the final page
  if (S.from !== 'internal') q.set('venant', S.from)
  const root = page === '404.html' || !document.querySelector('script[src="assets/lang.js"]') ? '/' : ''
  location.replace(root + want + '/' + (root ? '404.html' : page === 'index.html' ? '' : page) + (q.size ? '?' + q : '') + location.hash)
})()
