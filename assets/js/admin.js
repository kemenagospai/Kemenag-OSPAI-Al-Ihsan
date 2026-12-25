(() => {
  'use strict'; const backend=window.KOSPAIBackend; const $=id=>document.getElementById(id);
  async function init(){
    const {session,profile}=await backend.getSessionProfile(); if(!session||!profile){location.replace('index.html');return;}
    if(!['admin','editor','treasurer'].includes(profile.role)){location.replace('index.html');return;}
    const events=await backend.loadEvents(); $('admin-event-count').textContent=events.length;
    const schedules=await backend.loadTarawihSchedules(); $('admin-imam-count').textContent=`${Object.values(schedules).filter(Boolean).length} / 22`;
    $('admin-db-status').textContent='Terhubung';
    const list=$('admin-event-list');list.replaceChildren();
    events.forEach(ev=>{const row=document.createElement('div');row.className='admin-event-row';const info=document.createElement('div');const title=document.createElement('strong');title.textContent=ev.title;const date=document.createElement('small');date.textContent=ev.startDate;info.append(title,date);const a=document.createElement('a');a.href=ev.id==='berlian'?'berlian.html':`agenda-detail.html?id=${encodeURIComponent(ev.id)}`;a.textContent='Lihat →';row.append(info,a);list.appendChild(row);});
  }
  init().catch(err=>{console.error(err);$('admin-db-status').textContent='Gagal';$('admin-event-list').textContent=err.message;});
})();
