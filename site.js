// La bande de photos, centrée : une seule est grande, les autres restent petites.
// Rien ne bouge au passage de la souris : la bande change seulement au clic, au clavier, à la molette ou au doigt.
(() => {
  const racine = document.documentElement;
  racine.classList.add('js');
  const calme = matchMedia('(prefers-reduced-motion: reduce)');
  const memoire = { lire() { try { const m = JSON.parse(sessionStorage.photo || 'null'); sessionStorage.removeItem('photo'); return m; } catch { return null; } }, ecrire(m) { try { sessionStorage.photo = JSON.stringify(m); } catch {} } };
  const borner = (v, a, b) => Math.max(a, Math.min(b, v));
  let bande = null;

  // Change la page avec une transition nommée ; sans prise en charge, le changement est immédiat.
  function transition(classe, changer) {
    if (!document.startViewTransition || calme.matches) { changer(); return Promise.resolve(); }
    racine.classList.add(classe);
    const t = document.startViewTransition(changer);
    t.ready.catch(() => {}); t.updateCallbackDone.catch(() => {});
    return t.finished.catch(() => {}).finally(() => racine.classList.remove(classe));
  }

  // Jour et nuit : l'appareil décide, puis le choix du visiteur est retenu.
  const sombre = matchMedia('(prefers-color-scheme: dark)');
  const choix = () => { try { return localStorage.theme; } catch { return null; } };
  function theme(t) {
    racine.dataset.theme = t;
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', t === 'nuit' ? '#000000' : '#ffffff');
  }
  const accorder = () => theme(choix() || (sombre.matches ? 'nuit' : 'jour'));
  accorder();
  sombre.addEventListener('change', accorder);
  addEventListener('pageshow', e => { if (e.persisted) accorder(); });
  document.addEventListener('click', e => {
    if (!e.target.closest('.theme')) return;
    const t = racine.dataset.theme === 'nuit' ? 'jour' : 'nuit';
    try { localStorage.theme = t; } catch {}
    transition('bascule', () => theme(t));
  });

  // Ouverture de l'accueil, « le plan » : les axes et les cadres se tracent, puis les photos remplissent le dessin.
  // Elle joue à l'arrivée sur le site ou si la page est rechargée, jamais au retour d'une visite. Un geste la coupe.
  const arrivee = (() => {
    try {
      const deja = sessionStorage.vu; sessionStorage.vu = 1;
      return !calme.matches && (!deja || performance.getEntriesByType('navigation')[0]?.type === 'reload');
    } catch { return false; }
  })();
  if (arrivee) racine.classList.add('ouverture', 'attente');
  async function plan() {
    const LENT = 'cubic-bezier(.7,0,.15,1)', DOUX = 'cubic-bezier(.4,0,.2,1)', PAS = 70;
    const attendre = ms => new Promise(f => setTimeout(f, ms)), jeu = [], larg = innerWidth, haut = innerHeight;
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    let fini = false;
    const finir = () => { if (fini) return; fini = true; jeu.forEach(a => a.cancel()); svg.remove(); racine.classList.remove('ouverture', 'attente'); };
    const jouer = (el, images, duration, delay, easing = LENT) => { const a = el.animate(images, { duration, delay, easing, fill: 'both' }); a.finished.catch(() => {}); jeu.push(a); return a.finished; };
    try {
      await Promise.race([Promise.all(['300 20px Copper', '400 14px Copper'].map(f => document.fonts.load(f))), attendre(800)]);
      await new Promise(f => requestAnimationFrame(() => requestAnimationFrame(f))); // onglet ouvert en arrière-plan : on attend d'être regardé
      const liste = [...document.querySelectorAll('.photo')], actif = liste.findIndex(p => p.classList.contains('active'));
      const vus = liste.map((p, i) => ({ im: p.querySelector('img'), q: p.getBoundingClientRect(), loin: Math.min(8, Math.abs(i - actif)) })).filter(v => v.q.right > 0 && v.q.left < larg);
      const a = vus.find(v => !v.loin), cartel = document.querySelector('.cartel');
      if (!a) return finir();
      ['wheel', 'keydown'].forEach(t => addEventListener(t, finir, { once: true, passive: true }));
      addEventListener('resize', () => { if (innerWidth !== larg || innerHeight !== haut) finir(); });
      addEventListener('pointerdown', () => { // ce premier clic coupe l'ouverture, il n'ouvre pas une photo encore cachée
        if (fini) return; finir();
        const taire = e => { if (e.target.closest('.bande, .cartel')) { e.preventDefault(); e.stopPropagation(); } };
        addEventListener('click', taire, { capture: true, once: true }); setTimeout(() => removeEventListener('click', taire, true), 500);
      }, { once: true });

      svg.setAttribute('class', 'plan'); svg.setAttribute('aria-hidden', 'true'); document.body.append(svg);
      const d = x => Math.round(x) + .5, traits = [], tete = Math.round(document.querySelector('.tete').getBoundingClientRect().bottom); // les axes s'arrêtent sous l'en-tête
      const trait = (trace, retard, duree, sortie) => {
        const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        p.setAttribute('d', trace); p.setAttribute('pathLength', 1); svg.append(p); traits.push([p, sortie]);
        jouer(p, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], duree, retard);
      };
      trait(`M0 ${d(a.q.top)}H${larg}`, 0, 900, 300); trait(`M${larg} ${d(a.q.bottom)}H0`, 120, 900, 300);
      trait(`M${d(a.q.left)} ${haut}V${tete}`, 240, 900, 300); trait(`M${d(a.q.right)} ${tete}V${haut}`, 360, 900, 300);
      for (const { q, loin } of vus) {
        const t = 600 + loin * PAS, g = d(q.left), dr = d(q.right), h = d(q.top), b = d(q.bottom);
        if (loin) trait(`M${g} ${b}V${h}H${dr}V${b}Z`, t, 600, 450);
        trait(`M${g} ${b}L${dr} ${h}`, t + 100, 600, 50 + loin * PAS); trait(`M${g} ${h}L${dr} ${b}`, t + 100, 600, 50 + loin * PAS);
      }
      // le dessin tient lieu d'attente : il reste tant que la photo n'est pas chargée, trois secondes au plus
      await Promise.all([attendre(1250), Promise.race([a.im.decode().catch(() => {}), attendre(3000)])]);
      if (fini) return;
      const suite = vus.map(v => jouer(v.im, [{ clipPath: 'inset(100% 0 0 0)' }, { clipPath: 'inset(0% 0 0 0)' }], 950, v.loin * PAS));
      traits.forEach(([p, sortie]) => suite.push(jouer(p, [{ opacity: 1 }, { opacity: 0 }], 600, sortie, DOUX)));
      suite.push(jouer(cartel, [{ opacity: 0 }, { opacity: 1 }], 700, 750, DOUX));
      racine.classList.remove('attente');
      await Promise.all(suite); finir();
    } catch { finir(); }
  }

  function creer(el) {
    const visite = document.body.classList.contains('visite');
    const noms = [...document.querySelectorAll('.nom[data-carnet]')];
    const photos = [...el.querySelectorAll('.photo')].map(a => {
      const im = a.querySelector('img');
      return { a, id: a.dataset.id, slug: a.closest('.groupe').dataset.carnet, credit: a.dataset.credit || '', ratio: im.getAttribute('width') / im.getAttribute('height'), H: 0, h: 0, de: 0, l: 0, x: 0, r: 0, w: 0 };
    });
    const credit = document.querySelector('.credit'), n = photos.length;
    let L = 0, marge = 0, axe = 0, petit = 0, ecart = 8, total = 0, repos = 0;
    let actif = 0, o = 0, dec = 0, decDe = 0, debut = 0, image = 0, avant = 0;
    let tenu = false, u = 0; // « tenu » : un doigt fait glisser la bande

    // Deux mesures de la même bande. « Repos » : toutes les photos petites (r, w). « Écran » : la photo active agrandie (x, l).
    // Un point garde la même place relative dans les deux : le doigt passe donc par chaque photo, dans l'ordre.
    const vide = i => i && photos[i].slug !== photos[i - 1].slug ? ecart * 5 : i ? ecart : 0;
    function ranger() {
      let x = 0;
      photos.forEach((p, i) => { p.l = p.h * p.ratio; x += vide(i); p.x = x; x += p.l; });
      total = x;
    }
    function versEcran(v) {
      for (let i = 0; i < n; i++) {
        const p = photos[i];
        if (v < p.r) return p.x - (p.r - v);
        if (v <= p.r + p.w || i === n - 1) return p.x + borner((v - p.r) / p.w, 0, 1) * p.l;
      }
      return 0;
    }
    function versRepos(x) {
      for (let i = 0; i < n; i++) {
        const p = photos[i];
        if (x < p.x) return Math.max(0, p.r - (p.x - x));
        if (x <= p.x + p.l || i === n - 1) return p.r + borner((x - p.x) / (p.l || 1), 0, 1) * p.w;
      }
      return 0;
    }
    const proche = v => {
      let mieux = 0, d = Infinity;
      photos.forEach((p, i) => { const e = v < p.r ? p.r - v : v > p.r + p.w ? v - p.r - p.w : 0; if (e < d) { d = e; mieux = i; } });
      return mieux;
    };
    // Place de la bande quand personne ne la tient : centrée, ou calée aux marges si elle déborde.
    function place() {
      const p = photos[actif], centre = L / 2 - p.x - p.l / 2;
      if (L < 700) return centre;
      return total <= L - 2 * marge ? (L - total) / 2 : borner(centre, L - marge - total, marge);
    }

    function mesurer() {
      const H = innerHeight;
      L = racine.clientWidth;
      marge = parseFloat(getComputedStyle(document.querySelector('.tete')).paddingLeft);
      ecart = L < 700 ? 6 : 8;
      const grand = H * (visite ? (L < 700 ? .46 : .5) : (L < 700 ? .46 : .44));
      petit = borner(H * (visite ? .13 : .15), 64, 170);
      let r = 0, haut = 0;
      photos.forEach((p, i) => {
        p.H = Math.min(grand, (L - 2 * marge) * (L < 700 ? .86 : .7) / p.ratio);
        p.w = petit * p.ratio; r += vide(i); p.r = r; r += p.w;
        p.a.style.width = `${p.H * p.ratio}px`; p.a.style.height = `${p.H}px`;
        haut = Math.max(haut, p.H);
      });
      repos = r;
      el.style.minHeight = `${haut + 24}px`;
      // l'accueil se cale sur le milieu de l'écran, la visite sur le milieu de la place libre
      const h = el.clientHeight, milieu = visite ? h / 2 : H / 2 - el.getBoundingClientRect().top - scrollY;
      axe = borner(milieu, haut / 2 + 4, Math.max(haut / 2 + 4, h - haut / 2 - 16));
    }

    function dessiner() {
      photos.forEach(p => { p.a.style.transform = `translate3d(${p.x + o}px, ${axe - p.h / 2}px, 0) scale(${Math.max(.001, p.h / p.H)})`; });
    }

    // Un seul mouvement, lent au départ et à l'arrivée.
    const DUREE = 850, allure = x => x < .5 ? 8 * x ** 4 : 1 - (2 - 2 * x) ** 4 / 2;
    function pas(t) {
      const dt = Math.min(50, t - (avant || t - 16)); avant = t;
      const cible = i => i === actif ? photos[i].H : petit;
      let bouge = 0;
      if (tenu) {
        const k = 1 - Math.exp(-dt / 130);
        photos.forEach((p, i) => { const d = cible(i) - p.h; if (Math.abs(d) > .1) { p.h += d * k; bouge = 1; } else p.h = cible(i); });
        ranger(); o = L / 2 - versEcran(u);
      } else {
        const x = calme.matches ? 1 : borner((t - debut) / DUREE, 0, 1), k = allure(x);
        photos.forEach((p, i) => { p.h = p.de + (cible(i) - p.de) * k; });
        dec = decDe * (1 - k); ranger(); o = place() + dec;
        if (x < 1) bouge = 1;
      }
      dessiner();
      if (bouge) image = requestAnimationFrame(pas); else { image = 0; avant = 0; }
    }
    const animer = () => { if (!image) image = requestAnimationFrame(pas); };

    function annoncer() {
      const p = photos[actif];
      noms.forEach(e => e.classList.toggle('actif', e.dataset.carnet === p.slug));
      photos.forEach((q, i) => q.a.classList.toggle('active', i === actif));
      if (credit) credit.textContent = p.credit;
    }
    function activer(i) { if (i === actif) return; actif = i; annoncer(); }

    function aller(i) {
      i = borner(i, 0, n - 1);
      if (i === actif && !tenu && !image) return;
      tenu = false; activer(i);
      photos.forEach(p => { p.de = p.h; });
      decDe = o - place(); debut = performance.now();
      animer();
    }

    // Molette : un geste, une photo.
    let roue = 0, quand = 0, dernier = 0;
    addEventListener('wheel', e => {
      if (plein?.open || e.ctrlKey) return;
      const defile = racine.scrollHeight > innerHeight + 1;
      const d = (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : defile ? 0 : e.deltaY) * (e.deltaMode ? 30 : 1);
      if (!d) return;
      e.preventDefault();
      if (e.timeStamp - dernier > 200 || Math.sign(d) !== Math.sign(roue)) roue = 0;
      dernier = e.timeStamp; roue += d;
      if (Math.abs(roue) >= 40 && e.timeStamp - quand > 700) { quand = e.timeStamp; aller(actif + Math.sign(roue)); roue = 0; }
    }, { passive: false });

    // doigt : la bande glisse sous le milieu de l'écran, puis se cale sur une photo
    let doigt = null, tire = false, clic = null;
    el.addEventListener('pointerdown', e => { tire = false; if (e.pointerType !== 'touch') return; doigt = { x: e.clientX, dx: e.clientX, t: e.timeStamp, v: 0, id: e.pointerId, i: actif }; });
    addEventListener('pointermove', e => {
      if (!doigt || e.pointerId !== doigt.id) return;
      if (!tire) { if (Math.abs(e.clientX - doigt.x) < 7) return; tire = true; tenu = true; u = versRepos(L / 2 - o); doigt.dx = e.clientX; }
      const d = doigt.dx - e.clientX, p = photos[actif];
      const du = d * p.w / (p.H * p.ratio);
      u = borner(u + du, 0, repos);
      doigt.v = .6 * doigt.v + .4 * d / Math.max(1, e.timeStamp - doigt.t); doigt.dx = e.clientX; doigt.t = e.timeStamp;
      activer(proche(u)); animer();
    });
    const lacher = e => {
      if (!doigt || e.pointerId !== doigt.id) return;
      const { v, i } = doigt; doigt = null;
      setTimeout(() => { tire = false; }, 60);
      if (tire) aller(actif === i && Math.abs(v) > .25 ? i + Math.sign(v) : actif);
    };
    addEventListener('pointerup', lacher); addEventListener('pointercancel', lacher);
    el.addEventListener('dragstart', e => e.preventDefault());
    el.addEventListener('click', e => {
      if (tire) { e.preventDefault(); e.stopPropagation(); tire = false; return; }
      const i = photos.findIndex(p => p.a === e.target.closest('.photo'));
      if (i < 0) return;
      if (e.ctrlKey || e.metaKey || e.shiftKey) return;
      // Second clic sans avoir bougé la souris : il vise la photo qui vient de s'agrandir, même si une voisine est passée dessous.
      const memePlace = e.detail && clic && Math.hypot(e.clientX - clic.x, e.clientY - clic.y) < 6;
      clic = null;
      if (i !== actif && memePlace) { e.preventDefault(); e.stopPropagation(); if (visite) ouvrir(); else { garder(); location.href = photos[actif].a.href; } }
      else if (i !== actif) { e.preventDefault(); e.stopPropagation(); if (e.detail) clic = { x: e.clientX, y: e.clientY }; aller(i); }
      else if (visite) { e.preventDefault(); ouvrir(); }
    }, true);
    el.addEventListener('focusin', e => {
      if (!e.target.matches(':focus-visible')) return;
      const i = photos.findIndex(p => p.a === e.target);
      el.scrollLeft = 0; if (i >= 0) aller(i);
    });
    noms.forEach(e => e.addEventListener('focus', () => { if (e.matches(':focus-visible') && photos[actif].slug !== e.dataset.carnet) aller(photos.findIndex(p => p.slug === e.dataset.carnet)); }));

    // photo en grand : la photo quitte la bande et prend l'écran
    const plein = document.querySelector('.plein'), grande = plein?.querySelector(':scope > img');
    const montrer = () => {
      const p = photos[actif];
      grande.src = p.a.href; grande.alt = p.a.querySelector('img').alt;
      plein.querySelector('.rang').textContent = `${actif + 1} / ${n}`;
      plein.querySelector('.auteur').textContent = p.credit;
    };
    async function ouvrir() {
      montrer(); await grande.decode().catch(() => {});
      if (plein.open) return;
      const p = photos[actif].a; p.style.viewTransitionName = 'photo';
      transition('zoom', () => { p.style.viewTransitionName = ''; grande.style.viewTransitionName = 'photo'; plein.showModal(); }).then(() => { grande.style.viewTransitionName = ''; });
    }
    function fermer() {
      if (!plein.open) return;
      const p = photos[actif].a; grande.style.viewTransitionName = 'photo';
      transition('zoom', () => { grande.style.viewTransitionName = ''; p.style.viewTransitionName = 'photo'; plein.close(); }).then(() => { p.style.viewTransitionName = ''; });
    }
    plein?.addEventListener('click', e => { if (e.target.closest('.fermer') || e.target === plein || e.target === grande) fermer(); });
    plein?.addEventListener('cancel', e => { e.preventDefault(); fermer(); });

    const avancer = d => {
      const i = borner(actif + d, 0, n - 1); if (i === actif) return;
      aller(i);
      if (plein?.open) { debut = -1e6; montrer(); }
    };
    document.addEventListener('click', e => { const b = e.target.closest('[data-pas]'); if (b) avancer(+b.dataset.pas); });
    addEventListener('keydown', e => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); avancer(e.key === 'ArrowRight' ? 1 : -1); }
      if (e.key === 'Enter' && e.target === document.body && !plein?.open) photos[actif].a.click();
    });

    const garder = () => memoire.ecrire({ id: photos[actif].id, slug: photos[actif].slug });

    // départ
    const m = memoire.lire();
    actif = m ? photos.findIndex(p => p.id === m.id) : 0;
    if (actif < 0) actif = Math.max(0, photos.findIndex(p => p.slug === m.slug));
    annoncer();
    if (!m && !(arrivee && !visite)) document.body.classList.add('entree');
    const revoir = () => { mesurer(); tenu = false; photos.forEach((p, i) => { p.h = p.de = i === actif ? p.H : petit; }); dec = decDe = 0; debut = -1e6; ranger(); o = place(); dessiner(); };
    revoir();
    addEventListener('resize', revoir);
    document.fonts?.ready.then(revoir);
    return { photo: () => photos[actif], garder };
  }

  const demarrer = () => { if (!bande) { const el = document.querySelector('.bande'); if (el) bande = creer(el); } };
  const nommer = t => {
    t.ready.catch(() => {}); t.updateCallbackDone.catch(() => {}); t.finished.catch(() => {});
    const a = bande?.photo().a; if (!a) return;
    a.style.viewTransitionName = 'photo';
    t.finished.catch(() => {}).finally(() => { a.style.viewTransitionName = ''; });
  };
  document.addEventListener('DOMContentLoaded', () => {
    demarrer();
    if (!arrivee) return;
    if (bande && document.body.classList.contains('accueil')) plan(); else racine.classList.remove('ouverture', 'attente');
  });
  document.addEventListener('click', e => { const a = e.target.closest('a[href]'); if (a && !e.defaultPrevented && a.origin === location.origin && !a.hash) bande?.garder(); });
  addEventListener('pageswap', e => { if (e.viewTransition) { bande?.garder(); nommer(e.viewTransition); } });
  addEventListener('pagereveal', e => { demarrer(); if (e.viewTransition) nommer(e.viewTransition); });
})();
