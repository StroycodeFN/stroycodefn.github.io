// Stroy official site, by SAMZULKIN. One script for every page (CSP: no inline script). The page says which part it
// needs with <body data-page="...">. Accounts = Supabase Auth (same accounts as the desktop app); data access is
// enforced by the database rules (web/supabase/schema.sql), never by this file. User data is always written with
// textContent (no HTML from data), so nothing typed by a user can run as code here.
'use strict'
;(function () {
  const C = window.STROY_CONFIG || {}
  const page = document.body.dataset.page
  const base = new URL('.', location.href).href // works at the domain root and under /repo/ on GitHub Pages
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
  const say = (el, text, kind) => { if (!el) return; el.textContent = text || ''; el.className = 'msg' + (kind ? ' ' + kind : '') }
  const fmtDate = (d) => (d ? new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }) : '—')
  const fmtDateTime = (d) => (d ? new Date(d).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : '—')

  // ───── layout (static markup only) ─────
  const NAV = [['index.html', 'Accueil'], ['tarifs.html', 'Tarifs'], ['telecharger.html', 'Télécharger'], ['support.html', 'Support']]
  function layout() {
    document.body.prepend(h('div', { class: 'space', 'aria-hidden': 'true' }))
    const here = location.pathname.split('/').pop() || 'index.html'
    const links = h('nav', { class: 'nav-links', id: 'nav-links', 'aria-label': 'Navigation principale' },
      NAV.map(([href, t]) => h('a', { href, 'aria-current': here === href ? 'page' : false }, t)),
      h('a', { href: 'admin.html', id: 'nav-admin', class: 'hidden' }, 'Administration'),
      h('a', { href: 'compte.html', id: 'nav-account', class: 'btn btn-sm' }, 'Se connecter'))
    const btn = h('button', { class: 'menu-btn', 'aria-label': 'Menu', 'aria-expanded': 'false', 'aria-controls': 'nav-links',
      onclick: () => { const o = links.classList.toggle('open'); btn.setAttribute('aria-expanded', String(o)) } }, '☰')
    document.body.prepend(h('header', { class: 'nav' }, h('div', { class: 'nav-in' },
      h('a', { class: 'brand', href: 'index.html' }, h('img', { src: 'assets/logo-128.png', alt: '' }), 'Stroy'), btn, links)))
    document.body.append(h('footer', {}, h('div', { class: 'foot' },
      h('span', {}, '© ' + new Date().getFullYear() + ' Stroy'),
      h('a', { href: 'confidentialite.html' }, 'Confidentialité'), h('a', { href: 'conditions.html' }, 'Conditions d\'utilisation'),
      h('a', { href: 'support.html' }, 'Support'),
      h('span', {}, 'Stroy fonctionne avec Claude Code d\'Anthropic ; ce n\'est pas un produit Anthropic.'),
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
    if (box) box.prepend(h('div', { class: 'notice', role: 'status' }, 'Le service des comptes Stroy n\'est pas encore en ligne. Réessayez bientôt.'))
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
    if (s) { a.textContent = 'Mon compte'; a.href = 'compte.html' } else { a.textContent = 'Se connecter'; a.href = 'connexion.html' }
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
    let host = ''
    try { host = document.referrer ? new URL(document.referrer).hostname.toLowerCase() : '' } catch {}
    const is = (re) => re.test(host)
    const from = !host ? 'direct' : host === location.hostname ? 'internal'
      : is(/(^|\.)google\.[a-z.]+$/) ? 'google' : is(/(^|\.)(bing|duckduckgo|qwant|ecosia|yahoo|yandex)\.[a-z.]+$|^search\./) ? 'search'
      : is(/(^|\.)(youtube|tiktok|instagram|facebook|twitter|x|discord|reddit|twitch)\.(com|tv|gg)$|^t\.co$|^youtu\.be$/) ? 'social' : 'other'
    const name = (location.pathname.split('/').pop() || 'index').replace(/\.html$/, '')
    sb.rpc('record_visit', { p_page: name, p_from: from }).then(() => {}, () => {})
  }
  countVisit()

  // ───── pages ─────
  const pages = {}

  pages.home = () => {}

  pages.download = async () => {
    const btn = $('#dl-btn'), info = $('#dl-info')
    // a plan is required: signed-out -> sign in, no plan -> pricing
    const need = (why, href, label) => { $('#dl-need').classList.remove('hidden'); say($('#dl-why'), why); const a = $('#dl-go'); a.href = href; a.textContent = label; info.textContent = '' }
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
      info.textContent = `Plan ${PLAN_NAME[plan]} · version ${String(rel.tag_name || '').replace(/^v/, '')} · ${(asset.size / 1e6).toFixed(0)} Mo · publiée le ${fmtDate(rel.published_at)}`
    } catch { info.textContent = 'Dernière version disponible sur la page des versions.' }
  }

  // where to go after sign-in (?suite=admin|tarifs|telecharger, &plan=lite|standard|annual)
  const next = () => {
    const q = new URLSearchParams(location.search), s = q.get('suite'), pl = q.get('plan')
    if (s === 'admin') return 'admin.html'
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
    if (s) { try { current = (await myPlan()).plan } catch {} }
    $$('[data-buy]').forEach((b) => {
      const k = b.dataset.buy
      if (k === 'lite') { // free: an account is enough
        if (current) { b.textContent = current === 'lite' ? 'Votre plan actuel' : 'Inclus dans votre plan'; b.disabled = true; b.closest('.plan').classList.toggle('current', current === 'lite'); return }
        b.addEventListener('click', () => location.assign(s ? 'telecharger.html' : 'connexion.html?suite=telecharger#inscription'))
        return
      }
      // monthly and annual are the same Standard plan: already subscribed -> nothing more to buy here
      if (current === 'standard' || current === 'lifetime') { b.textContent = current === 'lifetime' ? 'Inclus dans votre plan' : 'Déjà abonné'; b.disabled = true; return }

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
    const show = (which) => { tabs.forEach((t) => t.setAttribute('aria-selected', String(t.dataset.tab === which))); fIn.classList.toggle('hidden', which !== 'in'); fUp.classList.toggle('hidden', which !== 'up') }
    tabs.forEach((t) => t.addEventListener('click', () => show(t.dataset.tab)))
    if (location.hash === '#inscription') show('up')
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
        options: { emailRedirectTo: base + 'verifier.html', data: { display_name: $('#up-name').value.trim().slice(0, 60) } } })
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
      const { error } = await sb.auth.resetPasswordForEmail($('#ask-email').value.trim(), { redirectTo: base + 'reinitialiser.html' })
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
      $('#a-since').textContent = 'Membre depuis le ' + fmtDate(prof.created_at) + (prof.last_version ? ' · Stroy ' + prof.last_version + ' sur votre PC' : '')
    }
    // plan
    ;(async () => {
      const pm = $('#pl-msg')
      if (new URLSearchParams(location.search).get('paiement') === 'ok') say(pm, 'Paiement reçu, merci ! Votre plan s\'active en quelques secondes.', 'ok')
      let p = {}
      for (let i = 0; i < (new URLSearchParams(location.search).get('paiement') === 'ok' ? 10 : 1); i++) { // the Stripe webhook can take a few seconds
        try { p = await myPlan() } catch { p = {} }
        if (p.plan && p.plan !== 'lite') break // after a payment, wait until the paid plan shows up
        await new Promise((r) => setTimeout(r, 2000))
      }
      if (!p.plan) {
        $('#pl-name').textContent = p.status === 'past_due' ? 'Paiement en échec : mettez à jour votre carte.' : 'Aucun plan actif.'
        $('#pl-choose').classList.remove('hidden')
        if (p.stored_plan && p.stored_plan !== 'lifetime') $('#pl-portal').classList.remove('hidden')
      } else {
        $('#pl-name').textContent = 'Plan ' + PLAN_NAME[p.plan]
        $('#pl-dl').classList.remove('hidden')
        if (p.plan === 'standard') {
          $('#pl-portal').classList.remove('hidden')
          if (p.plan === 'standard') $('#pl-detail').textContent = (p.cancel_at_period_end ? 'Résilié : accès jusqu\'au ' : 'Renouvellement le ') + fmtDate(p.period_end) + (p.status === 'past_due' ? ' · paiement en échec, mettez à jour votre carte' : '')
        } else if (p.plan === 'lifetime') $('#pl-detail').textContent = 'Offert : toutes les fonctions, sans limite de durée.'
        if (p.plan === 'lite') {
          const used = Math.min(p.used_today || 0, 7200)
          $('#pl-detail').textContent = `Aujourd'hui : ${Math.floor(used / 60)} min utilisées sur 120`
          $('#pl-meter').classList.remove('hidden'); $('#pl-bar').style.width = Math.round((used / 7200) * 100) + '%'
          $('#pl-choose').textContent = 'Passer à Standard'; $('#pl-choose').classList.remove('hidden')
          if (p.stored_plan === 'standard') $('#pl-portal').classList.remove('hidden') // past invoices
        }
      }
      $('#pl-portal').addEventListener('click', (e) => busy(e.target, async () => { say(pm, 'Ouverture du portail sécurisé…'); try { await billing({ action: 'portal' }) } catch (er) { say(pm, er.message, 'err') } }))
    })()

    // re-check the current password before sensitive changes
    const recheck = async (pass) => !(await sb.auth.signInWithPassword({ email: user.email, password: pass })).error

    $('#f-profile').addEventListener('submit', (e) => { e.preventDefault(); const m = $('#p-msg'); busy($('button', e.target), async () => {
      const { error } = await sb.from('profiles').update({ display_name: $('#p-name').value.trim().slice(0, 60), bio: $('#p-bio').value.trim().slice(0, 500) }).eq('id', user.id)
      say(m, error ? fr(error) : 'Profil enregistré.', error ? 'err' : 'ok')
    }) })
    $('#f-email').addEventListener('submit', (e) => { e.preventDefault(); const m = $('#e-msg'); busy($('button', e.target), async () => {
      if (!(await recheck($('#e-pass').value))) return say(m, 'Mot de passe actuel incorrect.', 'err')
      const { error } = await sb.auth.updateUser({ email: $('#e-new').value.trim() }, { emailRedirectTo: base + 'compte.html' })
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
      if ($('#d-confirm').value.trim() !== 'SUPPRIMER') return say(m, 'Tapez SUPPRIMER pour confirmer.', 'err')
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
      const P = { index: 'Accueil', tarifs: 'Tarifs', telecharger: 'Télécharger', support: 'Support', connexion: 'Connexion', compte: 'Mon compte', conditions: 'Conditions', confidentialite: 'Confidentialité', reinitialiser: 'Mot de passe oublié', verifier: 'Vérification e-mail' }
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
    const audit = async () => {
      const { data } = await sb.rpc('admin_audit_log', { p_limit: 50 })
      const T = { gift_plan: 'plan offert ou retiré', plans: 'plans consultés', overview: 'statistiques consultées', list_users: 'comptes consultés', suspend: 'compte suspendu', reactivate: 'compte réactivé', list_reports: 'rapports consultés', report_status: 'rapport modifié', setting: 'réglage modifié' }
      $('#au-body').replaceChildren(...(data || []).map((a) => h('tr', {}, h('td', {}, fmtDateTime(a.at)), h('td', {}, a.admin_email || '—'), h('td', {}, T[a.action] || a.action), h('td', { class: 'wrap' }, a.target || ''))))
    }
    const settings = async () => {
      const { data } = await sb.rpc('public_settings')
      $('#st-signups').checked = data?.signups_open !== false
      $('#st-maint').value = data?.maintenance_message || ''
      $('#st-support').value = data?.support_email || ''
      $('#st-latest').value = data?.latest_version || ''
    }
    $('#f-settings').addEventListener('submit', (e) => { e.preventDefault(); const m = $('#st-msg'); busy($('button', e.target), async () => {
      const mail = $('#st-support').value.trim()
      if (mail && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail)) return say(m, 'Adresse de support invalide.', 'err')
      for (const [k, v] of [['signups_open', $('#st-signups').checked], ['maintenance_message', $('#st-maint').value.trim().slice(0, 300)], ['support_email', mail], ['latest_version', $('#st-latest').value.trim().slice(0, 20)]]) {
        const { error } = await sb.rpc('admin_set_setting', { p_key: k, p_value: v })
        if (error) return say(m, fr(error), 'err')
      }
      say(m, 'Réglages enregistrés.', 'ok'); audit()
    }) })
    $('#u-search').addEventListener('input', () => { offset = 0; clearTimeout(users.t); users.t = setTimeout(users, 300) })
    $('#u-next').addEventListener('click', () => { offset += 50; users() })
    $('#u-prev').addEventListener('click', () => { offset = Math.max(0, offset - 50); users() })
    $('#r-status').addEventListener('change', reports)
    await ov(); await visits(); await users(); await reports(); await settings(); await audit()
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
