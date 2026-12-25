(() => {
  'use strict';
  const toggle = document.querySelector('.nav-toggle');
  const nav = document.querySelector('.main-nav');
  const closeNav = () => {
    if (!nav || !toggle) return;
    nav.classList.remove('is-open'); toggle.setAttribute('aria-expanded','false');
    toggle.setAttribute('aria-label','Buka navigasi'); document.body.classList.remove('nav-open');
    document.querySelectorAll('.nav-group.is-open').forEach(group => {
      group.classList.remove('is-open'); group.querySelector('.nav-group-toggle')?.setAttribute('aria-expanded','false');
    });
  };
  if (nav && toggle) {
    toggle.addEventListener('click', () => {
      const open = !nav.classList.contains('is-open'); nav.classList.toggle('is-open', open);
      toggle.setAttribute('aria-expanded', String(open)); toggle.setAttribute('aria-label', open ? 'Tutup navigasi' : 'Buka navigasi');
      document.body.classList.toggle('nav-open', open);
    });
    nav.querySelectorAll('.nav-group-toggle').forEach(button => button.addEventListener('click', () => {
      const group = button.closest('.nav-group'); const open = !group.classList.contains('is-open');
      group.classList.toggle('is-open', open); button.setAttribute('aria-expanded', String(open));
    }));
    nav.querySelectorAll('a').forEach(link => link.addEventListener('click', closeNav));
    document.addEventListener('click', event => { if (!nav.contains(event.target) && !toggle.contains(event.target)) closeNav(); });
    document.addEventListener('keydown', event => { if (event.key === 'Escape') closeNav(); });
  }
  document.querySelectorAll('[data-current-year]').forEach(el => el.textContent = new Date().getFullYear());
  document.querySelectorAll('[data-logout]').forEach(button => button.addEventListener('click', async () => {
    button.disabled = true;
    try { if (window.KOSPAIBackend?.configured) await window.KOSPAIBackend.signOut(); location.replace('index.html?loggedout=1'); }
    catch (err) { console.error(err); button.disabled = false; toast(err.message || 'Gagal keluar.'); }
  }));
  const submenu = document.getElementById('agenda-nav-submenu');
  if (submenu && window.KOSPAIBackend?.configured) window.KOSPAIBackend.loadEvents().then(events => {
    const format = key => { if (!key) return 'Tanggal belum ditetapkan'; const [y,m,d]=key.split('-').map(Number); return new Intl.DateTimeFormat('id-ID',{day:'2-digit',month:'short',year:'numeric'}).format(new Date(y,m-1,d)); };
    submenu.replaceChildren();
    const all = document.createElement('a'); all.href='agenda.html'; all.textContent='Kalender dan seluruh agenda'; submenu.appendChild(all);
    [...events].sort((a,b)=>String(a.startDate).localeCompare(String(b.startDate))).forEach(ev => {
      const link=document.createElement('a'); link.href=ev.id==='berlian'?'berlian.html':`agenda-detail.html?id=${encodeURIComponent(ev.id)}`;
      const title=document.createElement('span'); title.textContent=ev.title;
      const date=document.createElement('small'); date.textContent=Array.isArray(ev.dates)&&ev.dates.length?ev.dates.map(format).join(' · '):format(ev.startDate)+(ev.endDate&&ev.endDate!==ev.startDate?' – '+format(ev.endDate):'');
      link.append(title,date); submenu.appendChild(link);
    });
  }).catch(err=>console.warn('Submenu memakai agenda bawaan:',err));
  function toast(message) { const el=document.getElementById('site-toast'); if(!el) return; el.textContent=message; el.classList.add('visible'); clearTimeout(toast.timer); toast.timer=setTimeout(()=>el.classList.remove('visible'),4000); }
  window.KOSPAIToast = toast;
})();
