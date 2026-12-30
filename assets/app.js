// Stroy official site, by SAMZULKIN. One script for every page (CSP: no inline script). The page says which part it
// needs with <body data-page="...">. Accounts = Supabase Auth (same accounts as the desktop app); data access is
// enforced by the database rules (web/supabase/schema.sql), never by this file. User data is always written with
// textContent (no HTML from data), so nothing typed by a user can run as code here.
'use strict'
;(function () {
  const L = window.STROY_LANG || { here: 'fr', list: ['fr'], from: 'direct' }
  if (L.moved) return // the visitor is being sent to the page in their language (lang.js)
  const C = window.STROY_CONFIG || {}
  // French is written here; the other languages come from assets/lang-<lang>.js (web/tools/i18n.cjs)
  const t = (s, ...v) => ((window.STROY_T || {})[s] ?? s).replace(/\{(\d)\}/g, (_, i) => String(v[i]))
  const LOCALE = { fr: 'fr-FR', en: 'en-US', es: 'es-ES', pt: 'pt-BR', de: 'de-DE' }[L.here]
  const page = document.body.dataset.page
  const base = new URL('.', document.baseURI).href // works at the domain root and under /repo/ on GitHub Pages
  const root = document.querySelector('script[src^="/assets/"]') ? location.origin + '/' : L.here === 'fr' ? base : new URL('..', base).href // French pages, assets, links sent by e-mail
  const LOGO = root + 'assets/logo-128.png'
  const $ = (s, r = document) => r.querySelector(s)
  const $$ = (s, r = document) => [...r.querySelectorAll(s)]
  const h = (tag, attrs = {}, ...kids) => {
    const e = document.createElement(tag)
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'class') e.className = v
      else if (k === 'style') e.style.cssText = v // CSSOM: allowed by the CSP (style attributes are not)
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v)
      else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : v)
    }
    for (const k of kids.flat()) if (k != null && k !== false) e.append(k instanceof Node ? k : String(k))
    return e
  }
  const say = (el, text, kind) => { if (!el) return; el.textContent = text ? t(text) : ''; el.className = 'msg' + (kind ? ' ' + kind : '') }
  const fmtDate = (d) => (d ? new Date(d).toLocaleDateString(LOCALE, { day: 'numeric', month: 'short', year: 'numeric' }) : '—')
  const fmtDateTime = (d) => (d ? new Date(d).toLocaleString(LOCALE, { dateStyle: 'short', timeStyle: 'short' }) : '—')

  // ───── layout (static markup only) ─────
  const NAV = [['index.html', 'Accueil'], ['tarifs.html', 'Tarifs'], ['telecharger.html', 'Télécharger'], ['galerie.html', 'Galerie'], ['support.html', 'Support']]
  function layout() {
    document.body.prepend(h('div', { class: 'space', 'aria-hidden': 'true' }))
    const here = location.pathname.split('/').pop() || 'index.html'
    const links = h('nav', { class: 'nav-links', id: 'nav-links', 'aria-label': t('Navigation principale') },
      NAV.map(([href, label]) => h('a', { href, 'aria-current': here === href ? 'page' : false }, t(label))),
      h('a', { href: root + 'admin.html', id: 'nav-admin', class: 'hidden' }, 'Administration'),
      h('a', { href: 'compte.html', id: 'nav-account', class: 'btn btn-sm' }, t('Se connecter')),
      page === 'admin' ? null : h('select', { class: 'nav-lang', 'aria-label': t('Langue du site'), onchange: (e) => {
        try { localStorage.setItem('stroy-lang', e.target.value) } catch {}
        const to = e.target.value === 'fr' ? '' : e.target.value + '/'
        location.assign(root + to + (here === 'index.html' ? '' : here) + location.search + location.hash)
      } }, L.list.map((l) => h('option', { value: l, selected: l === L.here }, { fr: 'Français', en: 'English', es: 'Español', pt: 'Português', de: 'Deutsch' }[l]))))
    const btn = h('button', { class: 'menu-btn', 'aria-label': 'Menu', 'aria-expanded': 'false', 'aria-controls': 'nav-links',
      onclick: () => { const o = links.classList.toggle('open'); btn.setAttribute('aria-expanded', String(o)) } }, '☰')
    document.body.prepend(h('header', { class: 'nav' }, h('div', { class: 'nav-in' },
      h('a', { class: 'brand', href: 'index.html' }, h('img', { src: LOGO, alt: '' }), 'Stroy'), btn, links)))
    document.body.append(h('footer', {}, h('div', { class: 'foot' },
      h('span', {}, '© ' + new Date().getFullYear() + ' Stroy'),
      h('a', { href: 'confidentialite.html' }, t('Confidentialité')), h('a', { href: 'conditions.html' }, t('Conditions d\'utilisation')),
      h('a', { href: 'support.html' }, t('Support')),
      h('span', {}, t('Stroy fonctionne avec Claude Code d\'Anthropic ; ce n\'est pas un produit Anthropic.')),
      h('span', { class: 'sig' }, 'by SAMZULKIN'))))
    // scroll reveal (one observer, no scroll handler)
    const io = 'IntersectionObserver' in window ? new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target) } }), { threshold: .12 }) : null
    $$('.reveal').forEach((el) => (io ? io.observe(el) : el.classList.add('in')))
  }
  layout()

  // ───── backend ─────
  const configured = !!(C.supabaseUrl && C.supabaseAnonKey && window.supabase)
  const sb = configured ? window.supabase.createClient(C.supabaseUrl, C.supabaseAnonKey, {
    auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  }) : null

  function notConfigured(where) {
    const box = $(where || 'main')
    if (box) box.prepend(h('div', { class: 'notice', role: 'status' }, t('Le service des comptes Stroy n\'est pas encore en ligne. Réessayez bientôt.')))
    $$('form button, form input').forEach((e) => (e.disabled = true))
  }

  // French messages for Supabase errors (the raw message is never shown as HTML)
  function fr(err) {
    const m = String((err && (err.message || err.error_description || err)) || '').toLowerCase()
    if (m.includes('invalid login credentials')) return 'Adresse e-mail ou mot de passe incorrect.'
    if (m.includes('email not confirmed')) return 'Confirmez d\'abord votre adresse e-mail (lien reçu par mail).'
    if (m.includes('user already registered') || m.includes('already been registered')) return 'Un compte existe déjà avec cette adresse.'
    if (m.includes('banned') || m.includes('suspend')) return 'Ce compte est suspendu. Contactez le support.'
    if (m.includes('rate limit') || m.includes('too many') || m.includes('security purposes')) return 'Trop de tentatives. Patientez quelques minutes puis réessayez.'
    if (m.includes('password') && (m.includes('weak') || m.includes('short') || m.includes('least'))) return 'Mot de passe trop faible : au moins 10 caractères, avec lettres et chiffres.'
    if (m.includes('same password') || m.includes('should be different')) return 'Choisissez un mot de passe différent de l\'actuel.'
    if (m.includes('sign-ups are closed') || m.includes('signups not allowed')) return 'Les inscriptions sont fermées pour le moment.'
    if (m.includes('expired') || m.includes('invalid') && m.includes('link')) return 'Ce lien a expiré ou a déjà été utilisé. Demandez-en un nouveau.'
    if (m.includes('referral closed')) return 'Le parrainage est fermé pour le moment.'
    if (m.includes('referral email')) return 'Vérifiez d\'abord votre adresse e-mail (lien reçu par mail).'
    if (m.includes('referral used')) return 'Vous avez déjà utilisé un code de parrainage.'
    if (m.includes('referral too late')) return 'Un code de parrainage s\'utilise dans les 14 jours après la création du compte.'
    if (m.includes('referral self') || m.includes('referral loop')) return 'Ce code ne peut pas être utilisé avec votre compte.'
    if (m.includes('referral unknown')) return 'Ce code de parrainage n\'existe pas.'
    if (m.includes('gift already')) return 'Vous avez déjà le plan Standard : votre mois offert attend la fin de votre abonnement.'
    if (m.includes('gallery closed')) return 'La galerie n\'accepte pas de création pour le moment.'
    if (m.includes('too many creations')) return 'Limite atteinte : 5 créations par jour, 30 au total.'
    if (m.includes('forbidden') || m.includes('permission')) return 'Accès refusé.'
    if (m.includes('failed to fetch') || m.includes('network')) return 'Connexion impossible. Vérifiez votre accès à Internet.'
    return 'Une erreur est survenue. Réessayez.'
  }
  const strong = (p) => p.length >= 10 && /[a-zA-Z]/.test(p) && /\d/.test(p)
  const busy = async (btn, fn) => { btn.disabled = true; try { return await fn() } finally { btn.disabled = false } }

  async function session() { if (!sb) return null; const { data } = await sb.auth.getSession(); return data.session }

  // ───── plans (paid through Stripe, in the browser only) ─────
  const PLAN_NAME = { lite: 'Gratuit', standard: 'Standard', annual: 'Annuel', lifetime: 'À vie (offert)' }
  async function myPlan() { const { data, error } = await sb.rpc('my_plan'); if (error) throw error; return data || {} }
  // Edge Function `billing`: returns the Stripe page to open (Checkout or Customer Portal)
  async function billing(body) {
    const { data, error } = await sb.functions.invoke('billing', { body })
    if (error) {
      let j = null; try { j = await error.context.json() } catch {}
      const code = j && j.error
      throw new Error(code === 'already-subscribed' ? 'Vous avez déjà un abonnement : changez de plan depuis Mon compte > Gérer mon abonnement.'
        : code === 'already-lifetime' ? 'Vous avez déjà Stroy à vie.'
        : code === 'no-customer' ? 'Aucun abonnement à gérer pour ce compte.'
        : 'Le service de paiement ne répond pas. Réessayez dans un instant.')
    }
    if (!data || !/^https:\/\/(checkout|billing)\.stripe\.com\//.test(data.url)) throw new Error('Le service de paiement ne répond pas. Réessayez dans un instant.')
    location.assign(data.url)
  }
  async function refreshNav() {
    const s = await session()
    const a = $('#nav-account')
    if (s) { a.textContent = t('Mon compte'); a.href = 'compte.html' } else { a.textContent = t('Se connecter'); a.href = 'connexion.html' }
    if (s) { const { data } = await sb.rpc('is_admin'); $('#nav-admin').classList.toggle('hidden', data !== true) }
  }
  async function banner() {
    if (!sb) return
    const { data } = await sb.rpc('public_settings')
    const msg = data && typeof data.maintenance_message === 'string' ? data.maintenance_message.trim() : ''
    if (msg) $('main').prepend(h('div', { class: 'notice', role: 'status' }, msg))
    return data || {}
  }
  const settingsP = banner().catch(() => ({}))
  if (sb) refreshNav().catch(() => {})

  // ───── visit counter: daily totals only (no cookie, no storage, no identifier). An arrival = the previous page is not ours.
  function countVisit() {
    if (!sb || page === 'admin' || location.protocol !== 'https:' || navigator.webdriver) return
    const nav = performance.getEntriesByType('navigation')[0]
    if (nav && nav.type !== 'navigate') return // reload, back and forward are not new views
    const name = (location.pathname.split('/').pop() || 'index').replace(/\.html$/, '')
    sb.rpc('record_visit', { p_page: name, p_from: L.from }).then(() => {}, () => {})
  }
  countVisit()

  // ───── pages ─────
  const pages = {}

  pages.home = () => {}

  // ───── gallery (public list, sharing when signed in, nothing visible before an admin accepts it) ─────
  const KIND = { map: 'Map', miniature: 'Miniature' }
  const okImage = (s) => (typeof s === 'string' && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(s) ? s : LOGO)
  const card = (c, ...extra) => h('article', { class: 'panel' }, h('img', { src: okImage(c.image), alt: c.title, loading: 'lazy' }),
    h('div', { class: 'g-body' }, h('h3', {}, c.title), c.description ? h('p', {}, c.description) : null,
      h('div', { class: 'g-foot' }, t('{0} · par {1}', t(KIND[c.kind] || ''), c.author || t('Anonyme')) + (c.map_code ? ' · ' + t('code {0}', c.map_code) : '')), ...extra))
  /** 16:9 JPEG small enough for the database; the original file never leaves the browser. */
  async function shrink(file) {
    const b = await createImageBitmap(file)
    const c = document.createElement('canvas'); c.width = 800; c.height = 450
    const k = Math.max(c.width / b.width, c.height / b.height), g = c.getContext('2d')
    g.fillStyle = '#0d0a18'; g.fillRect(0, 0, c.width, c.height)
    g.drawImage(b, (c.width - b.width * k) / 2, (c.height - b.height * k) / 2, b.width * k, b.height * k); b.close()
    for (const q of [0.85, 0.75, 0.65, 0.5, 0.35]) { const u = c.toDataURL('image/jpeg', q); if (u.length <= 200000) return u }
    throw new Error('image')
  }
  pages.gallery = async () => {
    const m = $('#g-msg'), list = $('#g-list'), more = $('#g-more')
    if (!sb) return say(m, 'La galerie n\'est pas encore en ligne. Réessayez bientôt.')
    let kind = null, last = null, turn = 0
    const load = async (reset) => {
      const my = ++turn
      if (reset) { last = null; list.replaceChildren(); more.classList.add('hidden'); say(m, 'Chargement…') }
      const { data, error } = await sb.rpc('gallery', { p_before: last, p_kind: kind })
      if (my !== turn) return // another filter was chosen meanwhile
      if (error) return say(m, 'La galerie n\'est pas disponible pour le moment.', 'err')
      list.append(...data.map((c) => card(c)))
      if (data.length) last = data[data.length - 1].id
      more.classList.toggle('hidden', data.length < 12)
      say(m, list.children.length ? '' : 'Aucune création pour le moment. Soyez le premier à partager la vôtre !')
    }
    $$('#g-filters button').forEach((b) => b.addEventListener('click', () => {
      kind = b.dataset.kind || null
      $$('#g-filters button').forEach((x) => { x.setAttribute('aria-pressed', String(x === b)); x.classList.toggle('btn-ghost', x !== b) })
      load(true)
    }))
    more.addEventListener('click', () => busy(more, () => load(false)))
    load(true)

    if (!(await session())) return $('#s-signin').classList.remove('hidden')
    const f = $('#f-share'), cm = $('#c-msg'); f.classList.remove('hidden')
    const mine = async () => {
      const { data } = await sb.rpc('my_creations')
      const T = { pending: ['en vérification', ''], approved: ['publiée', ' green'], rejected: ['refusée', ' red'] }
      $('#s-mine').classList.toggle('hidden', !(data && data.length))
      $('#mine-body').replaceChildren(...(data || []).map((c) => h('tr', {}, h('td', { class: 'wrap' }, c.title), h('td', {}, h('span', { class: 'pill' + T[c.status][1] }, t(T[c.status][0]))),
        h('td', {}, h('button', { class: 'btn btn-sm btn-ghost', type: 'button', onclick: async (e) => {
          if (!confirm(t('Supprimer « {0} » de la galerie ?', c.title))) return
          e.target.disabled = true
          const { error } = await sb.rpc('delete_my_creation', { p_id: c.id }); if (error) say(cm, fr(error), 'err')
          mine(); load(true)
        } }, t('Supprimer'))))))
    }
    mine()
    let image = null
    $('#c-image').addEventListener('change', async (e) => {
      const file = e.target.files[0]; image = null; $('#c-preview').classList.add('hidden')
      if (!file) return
      try { image = await shrink(file); $('#c-preview').src = image; $('#c-preview').classList.remove('hidden'); say(cm, '') } catch { say(cm, 'Cette image ne peut pas être lue. Choisissez un PNG, un JPEG ou un WebP.', 'err') }
    })
    f.addEventListener('submit', (e) => { e.preventDefault(); busy($('button', f), async () => {
      const title = $('#c-title').value.trim(), d = $('#c-code').value.replace(/\D/g, '')
      if (title.length < 3) return say(cm, 'Donnez un titre d\'au moins 3 lettres.', 'err')
      if (d && d.length !== 12) return say(cm, 'Le code d\'une map a 12 chiffres, par exemple 1234-5678-9012.', 'err')
      if (!image) return say(cm, 'Choisissez une image.', 'err')
      if (!$('#c-rights').checked) return say(cm, 'Confirmez que vous avez le droit de publier cette image.', 'err')
      say(cm, 'Envoi…')
      const { error } = await sb.rpc('share_creation', { p_kind: $('#c-kind').value, p_title: title, p_description: $('#c-text').value.trim(), p_map_code: d ? d.replace(/(\d{4})(?=\d)/g, '$1-') : null, p_image: image })
      if (error) return say(cm, fr(error), 'err')
      f.reset(); image = null; $('#c-preview').classList.add('hidden'); say(cm, 'Merci ! Votre création sera visible après vérification.', 'ok'); mine()
    }) })
  }

  pages.download = async () => {
    const btn = $('#dl-btn'), info = $('#dl-info')
    // a plan is required: signed-out -> sign in, no plan -> pricing
    const need = (why, href, label) => { $('#dl-need').classList.remove('hidden'); say($('#dl-why'), why); const a = $('#dl-go'); a.href = href; a.textContent = t(label); info.textContent = '' }
    if (!sb) { need('Le service des comptes Stroy n\'est pas encore en ligne. Réessayez bientôt.', 'index.html', 'Accueil'); return }
    if (!(await session())) return need('Connectez-vous ou créez un compte, puis choisissez un plan pour télécharger Stroy.', 'connexion.html?suite=telecharger', 'Se connecter')
    let plan = null
    try { plan = (await myPlan()).plan } catch { return need('Impossible de vérifier votre plan. Réessayez dans un instant.', 'telecharger.html', 'Réessayer') }
    if (!plan) return need('Choisissez un plan pour télécharger Stroy.', 'tarifs.html', 'Voir les plans')
    $('#dl-ok').classList.remove('hidden')
    btn.href = 'https://github.com/samydu78/stroy-releases/releases/latest'
    try {
      const r = await fetch('https://api.github.com/repos/samydu78/stroy-releases/releases/latest', { headers: { Accept: 'application/vnd.github+json' } })
      if (!r.ok) throw new Error(String(r.status))
      const rel = await r.json()
      const asset = (rel.assets || []).find((a) => /^Stroy-Setup-[\d.]+\.exe$/.test(a.name))
      if (!asset || !/^https:\/\/github\.com\//.test(asset.browser_download_url)) throw new Error('asset')
      btn.href = asset.browser_download_url
      info.textContent = t('Plan {0} · version {1} · {2} Mo · publiée le {3}', t(PLAN_NAME[plan]), String(rel.tag_name || '').replace(/^v/, ''), (asset.size / 1e6).toFixed(0), fmtDate(rel.published_at))
    } catch { info.textContent = t('Dernière version disponible sur la page des versions.') }
  }

  // where to go after sign-in (?suite=admin|tarifs|telecharger, &plan=lite|standard|annual)
  const next = () => {
    const q = new URLSearchParams(location.search), s = q.get('suite'), pl = q.get('plan')
    if (s === 'admin') return root + 'admin.html'
    if (s === 'galerie') return 'galerie.html#partager'
    if (s === 'telecharger') return 'telecharger.html'
    if (s === 'tarifs') return 'tarifs.html' + (/^(lite|standard|annual)$/.test(pl || '') ? '?plan=' + pl : '')
    return 'compte.html'
  }
  pages.pricing = async () => {
    const m = $('#pl-msg'), q = new URLSearchParams(location.search)
    if (q.get('paiement') === 'annule') say(m, 'Paiement annulé : aucun montant n\'a été prélevé.')
    if (!sb) { $$('[data-buy]').forEach((b) => (b.disabled = true)); return say(m, 'Le paiement n\'est pas encore ouvert. Réessayez bientôt.', 'err') }
    const s = await session()
    let current = null
    // during a free referral month, Standard can still be bought
    if (s) { try { const p = await myPlan(); current = p.gift_until ? 'lite' : p.plan } catch {} }
    $$('[data-buy]').forEach((b) => {
      const k = b.dataset.buy
      if (k === 'lite') { // free: an account is enough
        if (current) { b.textContent = t(current === 'lite' ? 'Votre plan actuel' : 'Inclus dans votre plan'); b.disabled = true; b.closest('.plan').classList.toggle('current', current === 'lite'); return }
        b.addEventListener('click', () => location.assign(s ? 'telecharger.html' : 'connexion.html?suite=telecharger#inscription'))
        return
      }
      // monthly and annual are the same Standard plan: already subscribed -> nothing more to buy here
      if (current === 'standard' || current === 'lifetime') { b.textContent = t(current === 'lifetime' ? 'Inclus dans votre plan' : 'Déjà abonné'); b.disabled = true; return }

      b.addEventListener('click', () => busy(b, async () => {
        if (!s) return location.assign('connexion.html?suite=tarifs&plan=' + k + '#inscription')
        say(m, 'Ouverture de la page de paiement sécurisée…')
        try { await billing({ action: 'checkout', plan: k }) } catch (e) { say(m, e.message, 'err') }
      }))
    })
    // came back from sign-in with a chosen plan: go straight to payment
    const want = q.get('plan')
    if (s && current === 'lite' && /^(standard|annual)$/.test(want || '')) { const b = $(`[data-buy="${want}"]`); if (b) b.click() }
  }

  pages.login = async () => {
    if (!sb) return notConfigured('.narrow')
    if (await session()) return location.replace(next())
    const tabs = $$('.tabs button'), fIn = $('#f-signin'), fUp = $('#f-signup')
    const show = (which) => { tabs.forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === which))); fIn.classList.toggle('hidden', which !== 'in'); fUp.classList.toggle('hidden', which !== 'up') }
    tabs.forEach((b) => b.addEventListener('click', () => show(b.dataset.tab)))
    if (location.hash === '#inscription') show('up')
    // referral link: the code follows the new account (no cookie, no storage) and is proposed in Mon compte
    const refCode = ((new URLSearchParams(location.search).get('parrain') || '').toUpperCase().match(/^[A-Z0-9]{8}$/) || [])[0]
    if (refCode) say($('#up-msg'), t('Code de parrainage {0} : après avoir vérifié votre adresse, validez-le dans Mon compte pour recevoir votre mois offert.', refCode), 'ok')
    fIn.addEventListener('submit', (e) => { e.preventDefault(); const m = $('#in-msg'); busy(e.submitter || $('button', fIn), async () => {
      say(m, 'Connexion…')
      const { error } = await sb.auth.signInWithPassword({ email: $('#in-email').value.trim(), password: $('#in-pass').value })
      if (error) return say(m, fr(error), 'err')
      location.replace(next())
    }) })
    fUp.addEventListener('submit', (e) => { e.preventDefault(); const m = $('#up-msg'); busy(e.submitter || $('button', fUp), async () => {
      const pass = $('#up-pass').value
      if (!strong(pass)) return say(m, 'Mot de passe trop faible : au moins 10 caractères, avec lettres et chiffres.', 'err')
      if (pass !== $('#up-pass2').value) return say(m, 'Les deux mots de passe sont différents.', 'err')
      if (!$('#up-terms').checked) return say(m, 'Acceptez les conditions d\'utilisation pour créer un compte.', 'err')
      const st = await settingsP
      if (st && st.signups_open === false) return say(m, 'Les inscriptions sont fermées pour le moment.', 'err')
      say(m, 'Création du compte…')
      const { error } = await sb.auth.signUp({ email: $('#up-email').value.trim(), password: pass,
        options: { emailRedirectTo: root + 'verifier.html', data: { display_name: $('#up-name').value.trim().slice(0, 60), ...(refCode ? { parrain: refCode } : {}) } } })
      if (error) return say(m, fr(error), 'err')
      fUp.reset()
      say(m, 'Compte créé. Ouvrez le lien reçu par e-mail pour vérifier votre adresse, puis connectez-vous.', 'ok')
    }) })
  }

  pages.verify = async () => {
    const m = $('#v-msg')
    if (!sb) return notConfigured('.narrow')
    const q = new URLSearchParams(location.search + '&' + location.hash.slice(1))
    if (q.get('error_description') || q.get('error')) return say(m, fr(q.get('error_description') || q.get('error')), 'err')
    for (let i = 0; i < 20; i++) { if (await session()) break; await new Promise((r) => setTimeout(r, 250)) }
    if (await session()) { say(m, 'Adresse e-mail vérifiée. Bienvenue dans Stroy !', 'ok'); $('#v-next').classList.remove('hidden') }
    else say(m, 'Lien invalide ou expiré. Connectez-vous : si l\'adresse n\'est pas vérifiée, un nouveau lien vous sera proposé.', 'err')
  }

  pages.reset = async () => {
    if (!sb) return notConfigured('.narrow')
    const fAsk = $('#f-ask'), fNew = $('#f-new')
    const recovery = () => { fAsk.classList.add('hidden'); fNew.classList.remove('hidden') }
    sb.auth.onAuthStateChange((ev) => { if (ev === 'PASSWORD_RECOVERY') recovery() })
    if (/[?&#](code|token_hash|type=recovery)/.test(location.href)) { for (let i = 0; i < 20 && !(await session()); i++) await new Promise((r) => setTimeout(r, 250)); if (await session()) recovery() }
    fAsk.addEventListener('submit', (e) => { e.preventDefault(); const m = $('#ask-msg'); busy($('button', fAsk), async () => {
      const { error } = await sb.auth.resetPasswordForEmail($('#ask-email').value.trim(), { redirectTo: root + 'reinitialiser.html' })
      // same answer whether the account exists or not (no account discovery)
      if (error && /rate|too many|security purposes/i.test(error.message)) return say(m, fr(error), 'err')
      say(m, 'Si un compte existe avec cette adresse, un e-mail de réinitialisation vient d\'être envoyé.', 'ok')
    }) })
    fNew.addEventListener('submit', (e) => { e.preventDefault(); const m = $('#new-msg'); busy($('button', fNew), async () => {
      const p = $('#new-pass').value
      if (!strong(p)) return say(m, 'Mot de passe trop faible : au moins 10 caractères, avec lettres et chiffres.', 'err')
      if (p !== $('#new-pass2').value) return say(m, 'Les deux mots de passe sont différents.', 'err')
      const { error } = await sb.auth.updateUser({ password: p })
      if (error) return say(m, fr(error), 'err')
      await sb.auth.signOut({ scope: 'others' }) // other sessions (maybe the attacker's) are closed
      say(m, 'Mot de passe modifié. Vos autres sessions ont été déconnectées.', 'ok')
      setTimeout(() => location.replace('compte.html'), 1500)
    }) })
  }

  pages.account = async () => {
    if (!sb) return notConfigured('.narrow')
    const s = await session()
    if (!s) return location.replace('connexion.html')
    const user = s.user
    $('#a-email').textContent = user.email
    const { data: prof, error } = await sb.from('profiles').select('display_name, bio, created_at, last_version').eq('id', user.id).single()
    if (!error && prof) {
      $('#p-name').value = prof.display_name || ''
      $('#p-bio').value = prof.bio || ''
      $('#a-since').textContent = t('Membre depuis le {0}', fmtDate(prof.created_at)) + (prof.last_version ? ' · ' + t('Stroy {0} sur votre PC', prof.last_version) : '')
    }
    // plan
    ;(async () => {
      const pm = $('#pl-msg')
      if (new URLSearchParams(location.search).get('paiement') === 'ok') say(pm, 'Paiement reçu, merci ! Votre plan s\'active en quelques secondes.', 'ok')
      let p = {}
      const tries = new URLSearchParams(location.search).get('paiement') === 'ok' ? 10 : 1
      for (let i = 1; i <= tries; i++) { // the Stripe webhook can take a few seconds
        try { p = await myPlan() } catch { p = {} }
        if (p.plan && p.plan !== 'lite') break // after a payment, wait until the paid plan shows up
        if (i < tries) await new Promise((r) => setTimeout(r, 2000))
      }
      if (!p.plan) {
        $('#pl-name').textContent = t(p.status === 'past_due' ? 'Paiement en échec : mettez à jour votre carte.' : 'Aucun plan actif.')
        $('#pl-choose').classList.remove('hidden')
        if (p.stored_plan && p.stored_plan !== 'lifetime') $('#pl-portal').classList.remove('hidden')
      } else {
        $('#pl-name').textContent = t('Plan {0}', t(PLAN_NAME[p.plan]))
        $('#pl-dl').classList.remove('hidden')
        if (p.gift_until) {
          $('#pl-detail').textContent = t('Mois offert par le parrainage, jusqu\'au {0}. Aucun paiement, aucun renouvellement.', fmtDate(p.gift_until))
          $('#pl-choose').textContent = t('S\'abonner'); $('#pl-choose').classList.remove('hidden')
        } else if (p.plan === 'standard') {
          $('#pl-portal').classList.remove('hidden')
          if (p.plan === 'standard') $('#pl-detail').textContent = (p.cancel_at_period_end ? t('Résilié : accès jusqu\'au {0}', fmtDate(p.period_end)) : t('Renouvellement le {0}', fmtDate(p.period_end))) + (p.status === 'past_due' ? ' · ' + t('paiement en échec, mettez à jour votre carte') : '')
        } else if (p.plan === 'lifetime') $('#pl-detail').textContent = t('Offert : toutes les fonctions, sans limite de durée.')
        if (p.plan === 'lite') {
          $('#pl-detail').textContent = t('Sans limite de temps (sauf Stroy Studio 2D, le Playtester IA et Stroy Video Replicator).')
          $('#pl-choose').textContent = t('Passer à Standard'); $('#pl-choose').classList.remove('hidden')
          if (p.stored_plan === 'standard') $('#pl-portal').classList.remove('hidden') // past invoices
        }
      }
      $('#pl-portal').addEventListener('click', (e) => busy(e.target, async () => { say(pm, 'Ouverture du portail sécurisé…'); try { await billing({ action: 'portal' }) } catch (er) { say(pm, er.message, 'err') } }))
    })()

    // referral (hidden while the service does not know it)
    const referral = async () => {
      const { data: r, error } = await sb.rpc('my_referral'), rm = $('#ref-msg')
      if (error || !r || (!r.open && !r.months && !r.active_until)) return $('#ref-box').classList.add('hidden')
      $('#ref-box').classList.remove('hidden'); $('#ref-share').classList.toggle('hidden', !r.open)
      $('#ref-link').value = root + 'connexion.html?parrain=' + r.code + '#inscription'
      $('#ref-count').textContent = t('Personnes invitées : {0} · mois gagnés grâce à elles : {1}', r.invited, r.rewarded)
      $('#ref-enter').classList.toggle('hidden', !(r.open && r.can_enter_code))
      const meant = String(user.user_metadata?.parrain || ''); if (/^[A-Z0-9]{8}$/.test(meant) && !$('#ref-code').value) $('#ref-code').value = meant
      $('#ref-months').classList.toggle('hidden', !r.months)
      $('#ref-have').textContent = r.months > 1 ? t('Vous avez {0} mois de Standard offerts.', r.months) : t('Vous avez 1 mois de Standard offert.')
      return rm
    }
    referral().catch(() => {})
    $('#ref-copy').addEventListener('click', async () => { try { await navigator.clipboard.writeText($('#ref-link').value); say($('#ref-msg'), 'Lien copié.', 'ok') } catch { $('#ref-link').select() } })
    $('#ref-use').addEventListener('click', (e) => busy(e.target, async () => {
      const { error } = await sb.rpc('use_referral', { p_code: $('#ref-code').value })
      if (error) return say($('#ref-msg'), fr(error), 'err')
      await referral(); say($('#ref-msg'), 'Code accepté : votre mois offert vous attend.', 'ok')
    }))
    $('#ref-start').addEventListener('click', (e) => busy(e.target, async () => {
      const { data, error } = await sb.rpc('start_gift_month')
      if (error) return say($('#ref-msg'), fr(error), 'err')
      await referral(); $('#pl-name').textContent = t('Plan {0}', 'Standard'); $('#pl-detail').textContent = t('Mois offert par le parrainage, jusqu\'au {0}. Aucun paiement, aucun renouvellement.', fmtDate(data))
      say($('#ref-msg'), t('C\'est parti : Standard jusqu\'au {0}. Dans Stroy, il s\'active tout seul en quelques minutes.', fmtDate(data)), 'ok')
    }))

    // re-check the current password before sensitive changes
    const recheck = async (pass) => !(await sb.auth.signInWithPassword({ email: user.email, password: pass })).error

    $('#f-profile').addEventListener('submit', (e) => { e.preventDefault(); const m = $('#p-msg'); busy($('button', e.target), async () => {
      const { error } = await sb.from('profiles').update({ display_name: $('#p-name').value.trim().slice(0, 60), bio: $('#p-bio').value.trim().slice(0, 500) }).eq('id', user.id)
      say(m, error ? fr(error) : 'Profil enregistré.', error ? 'err' : 'ok')
    }) })
    $('#f-email').addEventListener('submit', (e) => { e.preventDefault(); const m = $('#e-msg'); busy($('button', e.target), async () => {
      if (!(await recheck($('#e-pass').value))) return say(m, 'Mot de passe actuel incorrect.', 'err')
      const { error } = await sb.auth.updateUser({ email: $('#e-new').value.trim() }, { emailRedirectTo: root + 'compte.html' })
      say(m, error ? fr(error) : 'Confirmez le changement avec le lien envoyé par e-mail (à l\'ancienne et à la nouvelle adresse).', error ? 'err' : 'ok')
      if (!error) e.target.reset()
    }) })
    $('#f-pass').addEventListener('submit', (e) => { e.preventDefault(); const m = $('#w-msg'); busy($('button', e.target), async () => {
      const p = $('#w-new').value
      if (!strong(p)) return say(m, 'Mot de passe trop faible : au moins 10 caractères, avec lettres et chiffres.', 'err')
      if (p !== $('#w-new2').value) return say(m, 'Les deux mots de passe sont différents.', 'err')
      if (!(await recheck($('#w-old').value))) return say(m, 'Mot de passe actuel incorrect.', 'err')
      const { error } = await sb.auth.updateUser({ password: p })
      if (error) return say(m, fr(error), 'err')
      await sb.auth.signOut({ scope: 'others' })
      e.target.reset(); say(m, 'Mot de passe modifié. Vos autres sessions ont été déconnectées.', 'ok')
    }) })
    $('#b-logout').addEventListener('click', async () => { await sb.auth.signOut({ scope: 'local' }); location.replace('index.html') })
    $('#b-logout-all').addEventListener('click', async () => { await sb.auth.signOut({ scope: 'global' }); location.replace('index.html') })
    $('#f-delete').addEventListener('submit', (e) => { e.preventDefault(); const m = $('#d-msg'); busy($('button', e.target), async () => {
      if ($('#d-confirm').value.trim() !== t('SUPPRIMER')) return say(m, 'Tapez SUPPRIMER pour confirmer.', 'err')
      if (!(await recheck($('#d-pass').value))) return say(m, 'Mot de passe incorrect.', 'err')
      const { error } = await sb.rpc('delete_my_account')
      if (error) return say(m, fr(error), 'err')
      await sb.auth.signOut({ scope: 'local' })
      say(m, 'Compte supprimé.', 'ok'); setTimeout(() => location.replace('index.html'), 1200)
    }) })
  }

  pages.support = async () => {
    const st = await settingsP
    if (st && typeof st.support_email === 'string' && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(st.support_email)) {
      const a = $('#s-mail'); a.textContent = st.support_email; a.href = 'mailto:' + st.support_email; $('#s-contact').classList.remove('hidden')
    }
    if (!sb) return
    const s = await session()
    $('#r-signin').classList.toggle('hidden', !!s); $('#f-report').classList.toggle('hidden', !s)
    $('#f-report').addEventListener('submit', (e) => { e.preventDefault(); const m = $('#r-msg'); busy($('button', e.target), async () => {
      const version = $('#r-version').value.trim()
      if (version && !/^\d{1,3}\.\d{1,3}\.\d{1,4}$/.test(version)) return say(m, 'Version au format 0.5.1.', 'err')
      const { error } = await sb.from('reports').insert({ kind: $('#r-kind').value, version: version || null, message: $('#r-text').value.trim().slice(0, 2000) })
      if (error) return say(m, /too many/i.test(error.message) ? 'Limite de 20 rapports par jour atteinte.' : fr(error), 'err')
      e.target.reset(); say(m, 'Merci, votre rapport a été envoyé.', 'ok')
    }) })
  }

  pages.admin = async () => {
    if (!sb) return notConfigured('main')
    const s = await session()
    if (!s) return location.replace('connexion.html?suite=admin')
    const { data: isAdmin } = await sb.rpc('is_admin')
    if (isAdmin !== true) { $('#adm-denied').classList.remove('hidden'); return }
    $('#adm').classList.remove('hidden')

    const ov = async () => {
      const { data: o, error } = await sb.rpc('admin_overview')
      if (error) return say($('#ov-msg'), fr(error), 'err')
      const stats = [['Utilisateurs', o.users], ['Nouveaux (7 j)', o.new_7d], ['Nouveaux (30 j)', o.new_30d], ['Actifs (30 j)', o.active_30d], ['Suspendus', o.suspended], ['Rapports ouverts', o.open_reports]]
      $('#stats').replaceChildren(...stats.map(([t, v]) => h('div', { class: 'panel stat' }, h('b', {}, String(v ?? 0)), h('span', {}, t))))
      const { data: pl } = await sb.rpc('admin_plans')
      if (pl) $('#plan-stats').replaceChildren(...[['Gratuit', pl.lite], ['Standard', pl.standard], ['À vie', pl.lifetime], ['Offerts', pl.gifts], ['Résiliés (fin de mois)', pl.canceling], ['Paiement en échec', pl.past_due], ['Revenu mensuel estimé (au tarif mensuel)', ((pl.standard * 12.99).toFixed(2).replace('.', ',') + ' €')]].map(([t, v]) => h('div', { class: 'panel stat' }, h('b', {}, String(v ?? 0)), h('span', {}, t))))
      const vers = Object.entries(o.versions || {}).sort((a, b) => b[1] - a[1])
      $('#versions').replaceChildren(...vers.map(([v, c]) => h('span', { class: 'pill', style: 'margin:0 6px 6px 0' }, `${v === '?' ? 'jamais lancé' : 'v' + v} · ${c}`)))
      const L = o.launches_30d || [], max = Math.max(1, ...L.map((x) => x.launches))
      $('#launches').replaceChildren(...L.map((x) => h('i', { title: `${fmtDate(x.day)} : ${x.launches}`, style: `height:${Math.round((x.launches / max) * 100)}%` })))
      $('#launches-empty').classList.toggle('hidden', L.length > 0)
    }
    const visits = async () => {
      const { data: v, error } = await sb.rpc('admin_visits')
      if (error || !v) return say($('#ov-msg'), fr(error), 'err')
      $('#visit-stats').replaceChildren(...[["Aujourd'hui", v.today], ['7 jours', v.d7], ['30 jours', v.d30], ['Pages vues (30 j)', v.views_30d]].map(([t, x]) => h('div', { class: 'panel stat' }, h('b', {}, String(x ?? 0)), h('span', {}, t))))
      const L = v.days || [], max = Math.max(1, ...L.map((x) => x.visits))
      $('#visit-bars').replaceChildren(...L.map((x) => h('i', { title: `${fmtDate(x.day)} : ${x.visits}`, style: `height:${Math.round((x.visits / max) * 100)}%` })))
      const none = !v.views_30d
      $('#visit-bars').classList.toggle('hidden', none); $('#visits-empty').classList.toggle('hidden', !none)
      const F = { direct: 'Accès direct', google: 'Google', search: 'Autres moteurs', social: 'Réseaux sociaux', other: 'Autres sites' }
      const P = { index: 'Accueil', galerie: 'Galerie', tarifs: 'Tarifs', telecharger: 'Télécharger', support: 'Support', connexion: 'Connexion', compte: 'Mon compte', conditions: 'Conditions', confidentialite: 'Confidentialité', reinitialiser: 'Mot de passe oublié', verifier: 'Vérification e-mail' }
      const line = (o, names) => Object.entries(o || {}).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${names[k] || k} ${n}`).join(' · ')
      $('#visit-from').textContent = none ? '' : 'Provenance : ' + line(v.from, F)
      $('#visit-pages').textContent = none ? '' : 'Pages vues : ' + line(v.pages, P)
    }
    let offset = 0
    const users = async () => {
      const { data, error } = await sb.rpc('admin_users', { p_search: $('#u-search').value.trim(), p_limit: 50, p_offset: offset })
      if (error) return say($('#u-msg'), fr(error), 'err')
      $('#u-body').replaceChildren(...data.map((u) => h('tr', {},
        h('td', {}, u.email), h('td', {}, u.display_name || '—'), h('td', {}, fmtDate(u.created_at)),
        h('td', {}, u.email_confirmed ? h('span', { class: 'pill green' }, 'vérifiée') : h('span', { class: 'pill' }, 'en attente')),
        h('td', {}, u.last_version ? 'v' + u.last_version : '—'), h('td', {}, h('span', { class: 'pill' + (u.plan && u.plan !== 'lite' ? ' green' : '') }, (PLAN_NAME[u.plan] || '—') + (u.gift ? ' (offert)' : '')), ' ',
          // offer / remove a plan without payment (a plan paid through Stripe is managed in Stripe)
          (u.gift || u.plan === 'lite') ? h('select', { class: 'btn-sm', 'aria-label': 'Plan offert à ' + u.email, style: 'width:auto;padding:2px 6px;margin-top:4px', onchange: async (e) => {
            const v = e.target.value; if (!v) return
            const plan = v === 'none' ? null : v
            if (!confirm(plan ? `Offrir le plan ${PLAN_NAME[plan]} à ${u.email}, sans paiement ?` : `Retirer le plan offert à ${u.email} ? (retour au plan Gratuit)`)) { e.target.value = ''; return }
            e.target.disabled = true
            // Edge Function admin-plan: the database checks the admin, then the person gets an e-mail
            const { data, error } = await sb.functions.invoke('admin-plan', { body: { user: u.id, plan } })
            let code = null; if (error) { try { code = (await error.context.json()).error } catch {} }
            if (error) say($('#u-msg'), code === 'paid-plan' ? 'Ce plan est payé : il se gère dans Stripe.' : code === 'forbidden' ? 'Accès refusé.' : 'Le service ne répond pas. Réessayez.', 'err')
            else say($('#u-msg'), plan ? `Plan ${PLAN_NAME[plan]} offert à ${u.email}. ` + (data && data.mailed ? 'Un e-mail lui a été envoyé.' : 'L\'e-mail n\'a pas pu partir (réglage Gmail ?), mais le plan est bien actif.') : `Plan offert retiré à ${u.email}.`, data && plan && !data.mailed ? 'err' : 'ok')
            users(); ov(); audit()
          } }, h('option', { value: '' }, 'Offrir…'), h('option', { value: 'lifetime' }, 'À vie'), h('option', { value: 'standard' }, 'Standard'), u.gift ? h('option', { value: 'none' }, 'Retirer le cadeau') : null) : null), h('td', {}, fmtDate(u.last_seen)),
        h('td', {}, u.suspended ? h('span', { class: 'pill red' }, 'suspendu') : h('span', { class: 'pill green' }, 'actif')),
        h('td', {}, u.id === s.user.id ? '' : h('button', { class: 'btn btn-sm ' + (u.suspended ? '' : 'btn-ghost'), onclick: async (e) => {
          if (!confirm(`${u.suspended ? 'Réactiver' : 'Suspendre'} le compte ${u.email} ?`)) return
          e.target.disabled = true
          const { error } = await sb.rpc('admin_set_suspended', { p_user: u.id, p_suspended: !u.suspended })
          if (error) say($('#u-msg'), fr(error), 'err')
          users(); ov(); audit()
        } }, u.suspended ? 'Réactiver' : 'Suspendre')))))
      $('#u-page').textContent = `${offset + 1}–${offset + data.length}`
      $('#u-next').disabled = data.length < 50; $('#u-prev').disabled = offset === 0
    }
    const reports = async () => {
      const { data, error } = await sb.rpc('admin_reports', { p_status: $('#r-status').value, p_limit: 100 })
      if (error) return say($('#rep-msg'), fr(error), 'err')
      $('#rep-body').replaceChildren(...data.map((r) => h('tr', {},
        h('td', {}, fmtDateTime(r.created_at)), h('td', {}, r.email || 'compte supprimé'), h('td', {}, r.version ? 'v' + r.version : '—'),
        h('td', {}, r.kind), h('td', { class: 'wrap' }, r.message),
        h('td', {}, h('button', { class: 'btn btn-sm btn-ghost', onclick: async () => { await sb.rpc('admin_set_report_status', { p_id: r.id, p_status: r.status === 'open' ? 'closed' : 'open' }); reports(); ov(); audit() } }, r.status === 'open' ? 'Clore' : 'Rouvrir')))))
      $('#rep-empty').classList.toggle('hidden', data.length > 0)
    }
    const creations = async () => {
      const { data, error } = await sb.rpc('admin_creations', { p_status: $('#cr-status').value })
      if (error) return $('#cr-panel').classList.add('hidden') // service not updated yet
      const set = (c, p_status, label, cls) => h('button', { class: 'btn btn-sm ' + cls, type: 'button', onclick: async (e) => {
        e.target.disabled = true; const { error } = await sb.rpc('admin_set_creation', { p_id: c.id, p_status })
        if (error) say($('#cr-msg'), fr(error), 'err'); creations(); audit()
      } }, label)
      $('#cr-list').replaceChildren(...data.map((c) => card(c, h('p', {}, c.email), h('div', { class: 'row' }, c.status !== 'approved' ? set(c, 'approved', 'Publier', '') : null, c.status !== 'rejected' ? set(c, 'rejected', 'Refuser', 'btn-ghost') : null))))
      $('#cr-empty').classList.toggle('hidden', data.length > 0)
    }
    $('#cr-status').addEventListener('change', creations)
    const audit = async () => {
      const { data } = await sb.rpc('admin_audit_log', { p_limit: 50 })
      const T = { creation: 'création vérifiée', gift_plan: 'plan offert ou retiré', plans: 'plans consultés', overview: 'statistiques consultées', list_users: 'comptes consultés', suspend: 'compte suspendu', reactivate: 'compte réactivé', list_reports: 'rapports consultés', report_status: 'rapport modifié', setting: 'réglage modifié' }
      $('#au-body').replaceChildren(...(data || []).map((a) => h('tr', {}, h('td', {}, fmtDateTime(a.at)), h('td', {}, a.admin_email || '—'), h('td', {}, T[a.action] || a.action), h('td', { class: 'wrap' }, a.target || ''))))
    }
    const settings = async () => {
      const { data } = await sb.rpc('public_settings')
      $('#st-signups').checked = data?.signups_open !== false
      $('#st-gallery').checked = data?.gallery_open !== false; $('#st-referral').checked = data?.referral_open !== false
      $('#st-maint').value = data?.maintenance_message || ''
      $('#st-support').value = data?.support_email || ''
      $('#st-latest').value = data?.latest_version || ''
    }
    $('#f-settings').addEventListener('submit', (e) => { e.preventDefault(); const m = $('#st-msg'); busy($('button', e.target), async () => {
      const mail = $('#st-support').value.trim()
      if (mail && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail)) return say(m, 'Adresse de support invalide.', 'err')
      for (const [k, v] of [['signups_open', $('#st-signups').checked], ['gallery_open', $('#st-gallery').checked], ['referral_open', $('#st-referral').checked], ['maintenance_message', $('#st-maint').value.trim().slice(0, 300)], ['support_email', mail], ['latest_version', $('#st-latest').value.trim().slice(0, 20)]]) {
        const { error } = await sb.rpc('admin_set_setting', { p_key: k, p_value: v })
        if (error) return say(m, fr(error), 'err')
      }
      say(m, 'Réglages enregistrés.', 'ok'); audit()
    }) })
    $('#u-search').addEventListener('input', () => { offset = 0; clearTimeout(users.t); users.t = setTimeout(users, 300) })
    $('#u-next').addEventListener('click', () => { offset += 50; users() })
    $('#u-prev').addEventListener('click', () => { offset = Math.max(0, offset - 50); users() })
    $('#r-status').addEventListener('change', reports)
    await ov(); await visits(); await users(); await reports(); await creations(); await settings(); await audit()
    // live: accounts and plans refreshed every 15 s while this tab is shown (not while a menu is open or a search is typed)
    setInterval(() => {
      if (document.hidden || document.activeElement?.tagName === 'SELECT' || document.activeElement === $('#u-search')) return
      ov().catch(() => {}); visits().catch(() => {}); users().catch(() => {})
      $('#live').textContent = 'En direct · mis à jour à ' + new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    }, 15000)
  }

  const run = pages[page]
  if (run) Promise.resolve(run()).catch((e) => { console.error(e); const m = $('.msg'); if (m) say(m, fr(e), 'err') })
})()
