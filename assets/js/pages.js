(() => {
  'use strict';
  const backend = window.KOSPAIBackend;
  const toast = window.KOSPAIToast || (m => alert(m));
  const pad = n => String(n).padStart(2,'0');
  const toKey = d => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
  const fromKey = k => { const [y,m,d]=k.split('-').map(Number); return new Date(y,m-1,d); };
  const fmt = (key, opts={day:'numeric',month:'long',year:'numeric'}) => key ? new Intl.DateTimeFormat('id-ID',opts).format(fromKey(key)) : 'Belum ditetapkan';
  const allDates = ev => {
    if (Array.isArray(ev.dates) && ev.dates.length) return ev.dates;
    if (!ev.startDate) return [];
    const out=[]; const cur=fromKey(ev.startDate); const end=fromKey(ev.endDate||ev.startDate);
    while(cur<=end && out.length<370){out.push(toKey(cur));cur.setDate(cur.getDate()+1);} return out;
  };
  const occurs = (ev,key) => allDates(ev).includes(key);
  const rangeText = ev => Array.isArray(ev.dates)&&ev.dates.length>1?ev.dates.map(d=>fmt(d)).join(' · '):ev.endDate&&ev.endDate!==ev.startDate?`${fmt(ev.startDate)} – ${fmt(ev.endDate)}`:fmt(ev.startDate);
  const uid = () => window.crypto?.randomUUID?.() || `agenda-${Date.now()}-${Math.random().toString(16).slice(2)}`;

  const calendar = document.getElementById('calendar-grid');
  if (calendar) initAgenda();
  async function initAgenda(){
    const month=document.getElementById('agenda-month'), year=document.getElementById('agenda-year'), picker=document.getElementById('agenda-date-picker');
    const label=document.getElementById('calendar-month-label'), selectedLabel=document.getElementById('selected-date-label'), selectedBox=document.getElementById('selected-date-events');
    const list=document.getElementById('agenda-list'), count=document.getElementById('agenda-count'), empty=document.getElementById('agenda-empty');
    const dialog=document.getElementById('agenda-dialog'), form=document.getElementById('agenda-form');
    const startInput=document.getElementById('event-start'), endInput=document.getElementById('event-end');
    const {profile}=await backend.getSessionProfile(); const canEdit=['admin','editor'].includes(profile?.role);
    document.querySelectorAll('[data-can-edit]').forEach(el=>el.hidden=!canEdit);
    let events=[]; try { events=await backend.loadEvents(); } catch(err){toast(`Agenda gagal dimuat: ${err.message}`);}
    const today=new Date(); let y=2027,m=0,selected='2027-01-07';
    for(let n=2026;n<=2035;n++){const o=document.createElement('option');o.value=n;o.textContent=n;if(n===2027)o.selected=true;year.appendChild(o);}
    month.value='0'; picker.value=selected;
    function setSelected(key,sync=true){selected=key;const d=fromKey(key);y=d.getFullYear();m=d.getMonth();if(sync){month.value=String(m);year.value=String(y);picker.value=key;}render();}
    function renderCalendar(){
      label.textContent=new Intl.DateTimeFormat('id-ID',{month:'long',year:'numeric'}).format(new Date(y,m,1)); calendar.replaceChildren();
      ['Min','Sen','Sel','Rab','Kam','Jum','Sab'].forEach(day=>{const el=document.createElement('div');el.className='weekday';el.textContent=day;calendar.appendChild(el);});
      const first=new Date(y,m,1).getDay(), days=new Date(y,m+1,0).getDate();
      for(let i=0;i<first;i++){const blank=document.createElement('span');blank.className='day blank';calendar.appendChild(blank);}
      for(let d=1;d<=days;d++){const key=`${y}-${pad(m+1)}-${pad(d)}`, matches=events.filter(ev=>occurs(ev,key));const b=document.createElement('button');b.type='button';b.className='day';b.textContent=d;
        if(key===selected)b.classList.add('selected');if(key===toKey(today))b.classList.add('today');if(matches.length)b.classList.add('has-event');
        b.setAttribute('aria-label',`${fmt(key,{weekday:'long',day:'numeric',month:'long',year:'numeric'})}${matches.length?', ada agenda':''}`);b.addEventListener('click',()=>setSelected(key));calendar.appendChild(b);}
    }
    function renderSelected(){
      selectedLabel.textContent=fmt(selected,{weekday:'long',day:'numeric',month:'long',year:'numeric'});selectedBox.replaceChildren();
      const matches=events.filter(ev=>occurs(ev,selected));
      if(!matches.length){const p=document.createElement('p');p.className='muted';p.textContent='Belum ada agenda pada tanggal ini.';selectedBox.appendChild(p);return;}
      matches.forEach(ev=>{const box=document.createElement('article');box.className='selected-event';const cat=document.createElement('small');cat.textContent=ev.category||'Kegiatan';const title=document.createElement('strong');title.textContent=ev.title;const a=document.createElement('a');a.href=ev.id==='berlian'?'berlian.html':`agenda-detail.html?id=${encodeURIComponent(ev.id)}`;a.textContent=ev.id==='berlian'?'Buka BERLIAN →':'Detail kegiatan →';box.append(cat,title,a);selectedBox.appendChild(box);});
    }
    function renderList(){
      const filtered=[...events].filter(ev=>allDates(ev).some(key=>{const d=fromKey(key);return d.getFullYear()===Number(year.value)&&d.getMonth()===Number(month.value);})).sort((a,b)=>String(a.startDate).localeCompare(String(b.startDate)));
      list.replaceChildren();count.textContent=`${filtered.length} kegiatan`;empty.hidden=filtered.length>0;
      filtered.forEach(ev=>{const card=document.createElement('article');card.className='event-row';const date=document.createElement('div');date.className='event-date';const d=fromKey(ev.startDate);date.innerHTML=`<strong>${pad(d.getDate())}</strong><span>${new Intl.DateTimeFormat('id-ID',{month:'short'}).format(d).replace('.','').toUpperCase()}</span><small>${d.getFullYear()}</small>`;
        const body=document.createElement('div');body.className='event-body';const cat=document.createElement('small');cat.textContent=ev.category||'Kegiatan';const h=document.createElement('h3');h.textContent=ev.title;const desc=document.createElement('p');desc.textContent=ev.description||'Deskripsi belum ditambahkan.';const when=document.createElement('p');when.className='event-when';when.textContent=rangeText(ev);body.append(cat,h,desc,when);
        const actions=document.createElement('div');actions.className='event-actions';const link=document.createElement('a');link.href=ev.id==='berlian'?'berlian.html':`agenda-detail.html?id=${encodeURIComponent(ev.id)}`;link.textContent=ev.id==='berlian'?'Kelola BERLIAN →':'Detail →';actions.appendChild(link);
        if(canEdit&&!ev.fixed){const del=document.createElement('button');del.type='button';del.className='danger-link';del.textContent='Hapus';del.addEventListener('click',async()=>{if(!confirm(`Hapus agenda ${ev.title}?`))return;try{await backend.deleteEvent(ev.id);events=await backend.loadEvents();render();toast('Agenda dihapus.');}catch(err){toast(err.message);}});actions.appendChild(del);}
        card.append(date,body,actions);list.appendChild(card);});
    }
    function render(){renderCalendar();renderSelected();renderList();}
    month.addEventListener('change',()=>{m=Number(month.value);y=Number(year.value);const day=Math.min(fromKey(selected).getDate(),new Date(y,m+1,0).getDate());setSelected(`${y}-${pad(m+1)}-${pad(day)}`);});
    year.addEventListener('change',()=>{y=Number(year.value);const day=Math.min(fromKey(selected).getDate(),new Date(y,m+1,0).getDate());setSelected(`${y}-${pad(m+1)}-${pad(day)}`);});
    picker.addEventListener('change',()=>{if(picker.value)setSelected(picker.value);});
    document.getElementById('calendar-prev').addEventListener('click',()=>{const d=new Date(y,m-1,1);setSelected(`${d.getFullYear()}-${pad(d.getMonth()+1)}-01`);});
    document.getElementById('calendar-next').addEventListener('click',()=>{const d=new Date(y,m+1,1);setSelected(`${d.getFullYear()}-${pad(d.getMonth()+1)}-01`);});
    document.getElementById('agenda-today').addEventListener('click',()=>setSelected(toKey(new Date())));
    const openDialog=()=>{if(!canEdit)return;form.reset();startInput.value=selected;endInput.value=selected;dialog.showModal();};
    document.getElementById('open-agenda-dialog').addEventListener('click',openDialog);
    document.getElementById('add-agenda-for-date').addEventListener('click',openDialog);
    document.getElementById('close-agenda-dialog').addEventListener('click',()=>dialog.close());
    document.getElementById('cancel-agenda').addEventListener('click',()=>dialog.close());
    dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close();});
    form.addEventListener('submit',async e=>{e.preventDefault();if(!canEdit){toast('Akses admin/editor diperlukan.');return;}const fd=new FormData(form), title=String(fd.get('title')||'').trim(), sd=String(fd.get('startDate')||''), ed=String(fd.get('endDate')||sd);
      if(!title||!sd||!ed||ed<sd){toast('Periksa nama dan rentang tanggal.');return;}
      const record={id:`custom-${uid()}`,title,category:String(fd.get('category')||'Kegiatan'),description:String(fd.get('description')||''),startDate:sd,endDate:ed,time:String(fd.get('time')||''),location:String(fd.get('location')||''),responsible:String(fd.get('responsible')||'')};
      try{await backend.insertEvent(record);events=await backend.loadEvents();dialog.close();setSelected(sd);toast('Agenda berhasil disimpan ke Supabase.');}catch(err){console.error(err);toast(`Gagal menyimpan agenda: ${err.message}`);}
    });
    document.getElementById('download-all-calendar').addEventListener('click',()=>downloadICS(events,'agenda-kemenag-ospai.ics'));
    render();
  }

  const detail=document.getElementById('agenda-detail-content');
  if(detail) initDetail();
  async function initDetail(){
    const id=new URLSearchParams(location.search).get('id');const title=document.getElementById('event-title-display'),desc=document.getElementById('event-description-display'),meta=document.getElementById('event-meta-display'),download=document.getElementById('event-download-calendar'),berlian=document.getElementById('open-berlian-page');
    try{const event=(await backend.loadEvents()).find(e=>e.id===id);if(!event){title.textContent='Agenda tidak ditemukan';desc.textContent='Kembali ke kalender untuk melihat agenda yang tersedia.';download.disabled=true;return;}
      document.title=`${event.title} | Kemenag OSPAI`;title.textContent=event.title;desc.textContent=event.description||'Deskripsi belum ditambahkan.';meta.replaceChildren();[['Tanggal',rangeText(event)],['Waktu',event.time||'Belum ditetapkan'],['Lokasi',event.location||'Belum ditetapkan'],['Penanggung jawab',event.responsible||'Belum ditetapkan']].forEach(([k,v])=>{const b=document.createElement('div');b.className='meta-item';const a=document.createElement('small');a.textContent=k;const s=document.createElement('strong');s.textContent=v;b.append(a,s);meta.appendChild(b);});
      if(id==='berlian')berlian.hidden=false;download.addEventListener('click',()=>downloadICS([event],`${event.id}.ics`));
    }catch(err){title.textContent='Tidak dapat memuat agenda';desc.textContent=err.message;download.disabled=true;}
  }

  const imamBody=document.getElementById('imam-schedule-body');
  if(imamBody) initImam();
  async function initImam(){
    const start=new Date(2027,1,10),end=new Date(2027,2,3),dates=[];for(let d=new Date(start);d<=end;d.setDate(d.getDate()+1))dates.push(toKey(d));
    let values={};const {profile}=await backend.getSessionProfile();const canEdit=['admin','editor'].includes(profile?.role);
    try{values=await backend.loadTarawihSchedules();}catch(err){toast(`Jadwal gagal dimuat: ${err.message}`);}
    const fill=document.getElementById('imam-filled-count'),blank=document.getElementById('imam-empty-count'),save=document.getElementById('save-imam-schedule');save.hidden=!canEdit;
    dates.forEach((date,i)=>{const tr=document.createElement('tr'),td1=document.createElement('td'),td2=document.createElement('td'),td3=document.createElement('td'),td4=document.createElement('td'),td5=document.createElement('td');td1.textContent=i+1;td2.textContent=fmt(date);td3.textContent=fmt(date,{weekday:'long'});const input=document.createElement('input');input.className='imam-input';input.type='text';input.maxLength=100;input.placeholder=canEdit?'Nama imam':'Belum ditetapkan';input.value=values[date]||'';input.readOnly=!canEdit;input.dataset.date=date;const status=document.createElement('span');status.className='status-pill';status.dataset.status=date;td4.appendChild(input);td5.appendChild(status);input.addEventListener('input',update);tr.append(td1,td2,td3,td4,td5);imamBody.appendChild(tr);});
    function update(){const inputs=[...imamBody.querySelectorAll('.imam-input')],filled=inputs.filter(x=>x.value.trim()).length;fill.textContent=filled;blank.textContent=inputs.length-filled;inputs.forEach(x=>{const st=imamBody.querySelector(`[data-status="${x.dataset.date}"]`);st.textContent=x.value.trim()?'Terisi':'Belum diisi';st.classList.toggle('filled',Boolean(x.value.trim()));});}
    update();save.addEventListener('click',async()=>{const data=Object.fromEntries([...imamBody.querySelectorAll('.imam-input')].map(x=>[x.dataset.date,x.value.trim()]));try{await backend.saveTarawihSchedules(data);values=data;toast('Jadwal imam tersimpan di Supabase.');update();}catch(err){toast(`Gagal menyimpan jadwal: ${err.message}`);}});
    document.getElementById('download-imam-csv').addEventListener('click',()=>{const rows=[['No','Tanggal','Hari','Nama Imam'],...dates.map((date,i)=>[i+1,fmt(date),fmt(date,{weekday:'long'}),values[date]||''])];const csv=rows.map(row=>row.map(v=>`"${String(v).replace(/"/g,'""')}"`).join(',')).join('\r\n');downloadBlob('\ufeff'+csv,'jadwal-imam-berlian-2027.csv','text/csv;charset=utf-8');});
    document.getElementById('print-imam-schedule').addEventListener('click',()=>window.print());
  }

  function downloadICS(events,filename){
    const parts=[];
    const plusOne=key=>{const d=fromKey(key);d.setDate(d.getDate()+1);return toKey(d);};
    events.forEach(ev=>{
      const occurrences=Array.isArray(ev.dates)&&ev.dates.length
        ? ev.dates.map(start=>({start,end:plusOne(start)}))
        : [{start:ev.startDate,end:plusOne(ev.endDate||ev.startDate)}];
      occurrences.forEach((period,i)=>{
        const esc=s=>String(s||'').replace(/\\/g,'\\\\').replace(/\n/g,'\\n').replace(/,/g,'\\,').replace(/;/g,'\\;');
        const stamp=new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z');
        parts.push(['BEGIN:VEVENT',`UID:${ev.id}-${period.start}-${i}@kemenag-ospai`,`DTSTAMP:${stamp}`,`DTSTART;VALUE=DATE:${period.start.replace(/-/g,'')}`,`DTEND;VALUE=DATE:${period.end.replace(/-/g,'')}`,`SUMMARY:${esc(ev.title)}`,`DESCRIPTION:${esc(ev.description)}`,'END:VEVENT'].join('\r\n'));
      });
    });
    downloadBlob(['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Kemenag OSPAI//Agenda//ID',...parts,'END:VCALENDAR'].join('\r\n'),filename,'text/calendar;charset=utf-8');
  }
  function downloadBlob(content,name,type){const blob=new Blob([content],{type}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
})();
