import { dateKey, fromKey, addDays, monday, minutes, timeText, priorities, categories, seedEvents, occurrences, parseICS, resolveConflicts, freeIntervals } from './calendar.js';

const icons = {
  calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18"/>',
  layers:'<path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5"/>',
  repeat:'<path d="M17 2l4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4m14-1v2a3 3 0 0 1-3 3H3"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  left:'<path d="m15 18-6-6 6-6"/>', right:'<path d="m9 18 6-6-6-6"/>',
  down:'<path d="m6 9 6 6 6-6"/>',
  link:'<path d="M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2m3 6a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  sliders:'<path d="M4 7h9m4 0h3M4 17h3m4 0h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  spark:'<path d="m12 2 2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4L12 2Z"/>',
  close:'<path d="m6 6 12 12M18 6 6 18"/>', trash:'<path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 3v7m4-7v7"/>',
  refresh:'<path d="M20 7v5h-5M4 17v-5h5"/><path d="M5 9a8 8 0 0 1 14-3l1 6M4 12l1 6a8 8 0 0 0 14-3"/>',
  upload:'<path d="M12 16V3m-5 5 5-5 5 5M4 16v5h16v-5"/>',
  check:'<path d="m5 12 4 4L19 6"/>', menu:'<path d="M3 6h18M3 12h18M3 18h18"/>'
};
const icon = (name,size=20) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name] || ''}</svg>`;
const esc = s => String(s ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid = () => {
  if (crypto.randomUUID) return crypto.randomUUID();
  const bytes=crypto.getRandomValues(new Uint8Array(16));
  bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128;
  const h=[...bytes].map(x=>x.toString(16).padStart(2,'0')).join('');
  return h.slice(0,8)+'-'+h.slice(8,12)+'-'+h.slice(12,16)+'-'+h.slice(16,20)+'-'+h.slice(20);
};
const storageKey = 'tempo-agenda-v1';
let data;
try { data = JSON.parse(localStorage.getItem(storageKey)); } catch {}
if (!data || !Array.isArray(data.events) || !Array.isArray(data.calendars)) data = {events:seedEvents(),calendars:[],showFree:true};
let syncQueue=Promise.resolve();
function syncFeed() {
  if(!data.feedId) return Promise.resolve();
  const id=data.feedId, snapshot=JSON.stringify({events:data.events,calendars:data.calendars,
    timeZone:Intl.DateTimeFormat().resolvedOptions().timeZone});
  const task=syncQueue.catch(()=>{}).then(async()=>{
    const res=await fetch('/api/feed/'+id,{method:'POST',headers:{'Content-Type':'application/json'},body:snapshot});
    if(!res.ok) throw new Error('No se pudo actualizar el enlace de suscripción.');
  });
  syncQueue=task;return task;
}
const save = () => {
  localStorage.setItem(storageKey,JSON.stringify(data));
  if(data.feedId) syncFeed().catch(()=>toast('No se pudo actualizar el enlace de suscripción.'));
};
let focus = new Date(), mini = new Date(), view = 'week', filter = null, modalKind = '', toastTimer;
const app = document.querySelector('#app'), modal = document.querySelector('#modal');
const fmt = (d,opts) => new Intl.DateTimeFormat('es-ES',opts).format(d);
const cap = s => s.charAt(0).toUpperCase()+s.slice(1);
const todayKey = () => dateKey(new Date());
function toast(message) {
  const el = document.querySelector('#toast'); el.textContent = message; el.classList.add('visible');
  clearTimeout(toastTimer); toastTimer = setTimeout(()=>el.classList.remove('visible'),3200);
}
function weekRange(d) {
  const a=monday(d), b=addDays(a,6);
  if (a.getFullYear() !== b.getFullYear()) return `${fmt(a,{day:'numeric',month:'short',year:'numeric'})} – ${fmt(b,{day:'numeric',month:'short',year:'numeric'})}`;
  if (a.getMonth() !== b.getMonth()) return `${fmt(a,{day:'numeric',month:'short'})} – ${fmt(b,{day:'numeric',month:'long',year:'numeric'})}`;
  return `${a.getDate()} – ${b.getDate()} de ${fmt(a,{month:'long',year:'numeric'})}`;
}
function miniCalendar() {
  const first = new Date(mini.getFullYear(),mini.getMonth(),1);
  const start = monday(first);
  const selected = dateKey(focus);
  let cells = '';
  for(let i=0;i<42;i++) {
    const d=addDays(start,i), k=dateKey(d);
    cells += `<button class="mini-day ${d.getMonth()!==mini.getMonth()?'muted':''} ${k===todayKey()?'is-today':''} ${k===selected?'selected':''}" data-date="${k}" aria-label="${esc(fmt(d,{dateStyle:'full'}))}">${d.getDate()}</button>`;
  }
  return `<div class="mini-head"><strong>${cap(fmt(first,{month:'long',year:'numeric'}))}</strong><div class="mini-arrows"><button data-action="mini-prev" aria-label="Mes anterior">${icon('left',15)}</button><button data-action="mini-next" aria-label="Mes siguiente">${icon('right',15)}</button></div></div>
  <div class="mini-grid">${['L','M','X','J','V','S','D'].map(x=>`<span class="mini-label">${x}</span>`).join('')}${cells}</div>`;
}
function rawEvents(start,end) {
  const external = data.calendars.filter(c=>c.enabled !== false).flatMap(c=>(c.events||[]).map(e=>({...e,priority:c.priority,calendarName:c.name})));
  return [...data.events,...external].flatMap(e=>occurrences(e,start,end));
}
function allEvents(start,end) { return resolveConflicts(rawEvents(start,end)); }
function render() {
  const oldScroll = document.querySelector('.grid-scroll')?.scrollTop || 0;
  const start=view==='week'?monday(focus):fromKey(dateKey(focus));
  const days=Array.from({length:view==='week'?7:1},(_,i)=>addDays(start,i));
  const end=addDays(days.at(-1),1);
  const events=allEvents(start,end);
  const visible=events.filter(e=>!filter || e.priority===filter);
  const timed=visible.filter(e=>!e.allDay);
  const minHour=Math.min(7,...timed.map(e=>Math.floor(minutes(e.start)/60)));
  const maxHour=Math.max(21,...timed.map(e=>Math.ceil(minutes(e.end)/60)));
  const hourHeight=48, height=(maxHour-minHour)*hourHeight;
  const hours=Array.from({length:maxHour-minHour+1},(_,i)=>minHour+i);
  const head=days.map(d=>`<div class="day-head ${dateKey(d)===todayKey()?'current':''}"><span>${cap(fmt(d,{weekday:'short'}).replace('.',''))}</span><b>${d.getDate()}</b></div>`).join('');
  const columns=days.map(d=>{
    const key=dateKey(d);
    const rank={high:0,medium:1,low:2};
    const items=timed.filter(e=>e.occurrenceDate===key).sort((a,b)=>minutes(a.start)-minutes(b.start)||rank[a.priority]-rank[b.priority]||minutes(b.end)-minutes(a.end));
    // Divide simultaneous events into lanes within each overlapping group.
    let groups=[], group=[], until=-1;
    for(const e of items) {
      if(group.length && minutes(e.start)>=until) {groups.push(group);group=[];until=-1;}
      group.push(e); until=Math.max(until,minutes(e.end));
    }
    if(group.length) groups.push(group);
    let cards='';
    if(data.showAvailable) {
      for(const [a,b] of freeIntervals(events,key,minHour*60,maxHour*60)) {
        const top=(a-minHour*60)/60*hourHeight, h=(b-a)/60*hourHeight-3;
        cards+=`<button class="available-slot" data-free-date="${key}" data-free-start="${timeText(a)}" data-free-end="${timeText(b)}" style="top:${top+2}px;height:${Math.max(21,h)}px" title="Reservar ${timeText(a)}–${timeText(b)}"><strong>Libre</strong>${h>=43?`<span>${timeText(a)} – ${timeText(b)}</span>`:''}</button>`;
      }
    }
    for(const g of groups) {
      const laneEnds=[], lanes=[];
      for(const e of g) {
        let lane=laneEnds.findIndex(t=>t<=minutes(e.start)); if(lane<0) lane=laneEnds.length;
        laneEnds[lane]=minutes(e.end); lanes.push(lane);
      }
      g.forEach((e,i)=>{
        const top=(minutes(e.start)-minHour*60)/60*hourHeight;
        const h=Math.max(23,(minutes(e.end)-minutes(e.start))/60*hourHeight-3);
        const lane=lanes[i], n=laneEnds.length;
        cards+=`<button class="event ${e.priority} ${h<46?'compact':''}" data-event="${esc(e.id)}" data-calendar="${esc(e.calendarId||'')}" style="top:${top+2}px;height:${h}px;left:calc(${lane*100/n}% + 4px);width:calc(${100/n}% - 8px)" title="${esc(e.title)} · ${e.start}–${e.end} · Prioridad ${priorities[e.priority]}"><strong>${esc(e.title)}</strong><span>${e.start} – ${e.end}</span>${h>=77?`<small>${esc(e.calendarName||categories[e.category]||'Otro')}</small>`:''}</button>`;
      });
    }
    return `<div class="day-column ${key===todayKey()?'today-column':''}" data-grid-date="${key}" style="height:${height}px;--hour:${hourHeight}px">${cards}</div>`;
  }).join('');
  const allDay=days.map(d=>visible.filter(e=>e.allDay&&e.occurrenceDate===dateKey(d)).map(e=>`<button class="all-day ${e.priority}" data-event="${esc(e.id)}" data-calendar="${esc(e.calendarId||'')}">${esc(e.title)}</button>`).join(''));
  app.innerHTML=`
  <aside class="sidebar">
    <div class="brand"><div class="brand-mark">${icon('calendar',25)}</div><div><strong>Tempo</strong><span>Agenda personal</span></div></div>
    <div class="side-section nav-section"><div class="eyebrow">ESPACIO DE TRABAJO</div>
      <button class="nav-item active" data-action="calendar" aria-label="Calendario" title="Calendario">${icon('calendar')}<span>Calendario</span><i></i></button>
      <button class="nav-item" data-action="templates" aria-label="Rutinas semanales" title="Rutinas semanales">${icon('repeat')}<span>Rutinas semanales</span></button>
      <button class="nav-item" data-action="subscriptions" aria-label="Suscripciones" title="Suscripciones">${icon('layers')}<span>Suscripciones</span></button>
      <button class="nav-item" data-action="share" aria-label="Mi enlace de agenda" title="Mi enlace de agenda">${icon('link')}<span>Mi enlace de agenda</span></button>
    </div>
    <div class="side-section mini-section">${miniCalendar()}</div>
    <div class="side-section priority-section"><div class="section-title">Prioridades <span>${icon('sliders',16)}</span></div>
      <p>Filtra tus actividades</p>
      ${Object.entries(priorities).map(([k,v])=>`<button class="priority-row ${filter===k?'chosen':''}" data-filter="${k}"><span class="dot ${k}"></span>${v}<span class="filter-check">${filter===k?icon('check',14):''}</span></button>`).join('')}
      ${filter?'<button class="text-button" data-action="clear-filter">Mostrar todas</button>':''}
    </div>
    <div class="side-bottom"><div class="auto-icon">${icon('repeat',19)}</div><div><strong>Agenda automática</strong><span>Rutinas que se repiten</span></div></div>
  </aside>
  <main class="main">
    <div class="topbar"><div class="crumb">${icon('calendar',16)} <span>Mi espacio</span> ${icon('right',14)} <strong>Calendario</strong></div><div class="local-tag"><span></span> Espacio personal</div></div>
    <div class="content">
      <div class="hero"><div><div class="overline">AGENDA PERSONAL</div><h1>Calendario semanal</h1><p>Organiza tus actividades y reserva tiempo para ti.</p></div>
      <button class="primary" data-action="new">${icon('plus',19)} Nueva actividad</button></div>
      <section class="calendar-panel">
        <div class="toolbar"><div class="range-group"><div class="arrow-group"><button data-action="prev" aria-label="Periodo anterior">${icon('left',18)}</button><button data-action="next" aria-label="Periodo siguiente">${icon('right',18)}</button></div>
        <h2>${view==='week'?weekRange(focus):cap(fmt(focus,{day:'numeric',month:'long',year:'numeric'}))}</h2></div>
        <div class="toolbar-actions"><button class="secondary availability-toggle ${data.showAvailable?'enabled':''}" data-action="toggle-available" aria-pressed="${!!data.showAvailable}">${icon('clock',15)} Horas libres</button><button class="secondary" data-action="today">Hoy</button><label class="view-select">${icon('calendar',16)}<select id="view-select" aria-label="Vista del calendario"><option value="week" ${view==='week'?'selected':''}>Semana</option><option value="day" ${view==='day'?'selected':''}>Día</option></select>${icon('down',14)}</label></div></div>
        <div class="calendar-inner" style="--days:${days.length}">
          <div class="day-heads"><div class="zone-label">HORA</div>${head}</div>
          ${allDay.some(x=>x.length)?`<div class="all-day-row"><span>Todo el día</span>${allDay.map(x=>`<div>${x}</div>`).join('')}</div>`:''}
          <div class="grid-scroll"><div class="time-grid"><div class="times" style="height:${height}px;--hour:${hourHeight}px">${hours.map((h,i)=>i===hours.length-1?'':`<span style="top:${i*hourHeight}px">${String(h).padStart(2,'0')}:00</span>`).join('')}</div>${columns}</div></div>
        </div>
        <div class="panel-footer"><div class="legend">${Object.entries(priorities).map(([k,v])=>`<span><i class="dot ${k}"></i>${v}</span>`).join('')}</div><span class="footer-hint">${icon('clock',15)} Hora local</span></div>
      </section>
      <div class="below"><span>${icon('spark',16)} Los cruces se resuelven por prioridad. ${data.events.some(e=>e.example)?'Incluye rutinas de ejemplo.':''}</span><div class="below-actions"><button class="text-button" data-action="conflicts">Revisar cruces</button><button class="text-button" data-action="templates">Gestionar rutinas ${icon('right',14)}</button></div></div>
    </div>
  </main>`;
  document.querySelector('.grid-scroll').scrollTop=oldScroll;
}
function openModal(kind, title, subtitle, body) {
  modalKind=kind;
  modal.innerHTML=`<div class="modal-head"><div><div class="overline">TEMPO</div><h2>${title}</h2><p>${subtitle}</p></div><button class="icon-button" data-action="close" aria-label="Cerrar">${icon('close')}</button></div>${body}`;
  if(!modal.open) modal.showModal();
}
function closeModal() { modal.close(); modalKind=''; }
function options(values, selected) {
  return Object.entries(values).map(([k,v])=>`<option value="${esc(k)}" ${k===selected?'selected':''}>${esc(v)}</option>`).join('');
}
function eventForm(event, date, start='09:00', suggestedEnd) {
  const e=event || {title:'',date:date||dateKey(focus),start,end:suggestedEnd||timeText(Math.min(1439,minutes(start)+60)),category:'personal',priority:'medium',repeat:'none'};
  openModal('event',event?.id?'Editar actividad':'Nueva actividad',event?.id && event.repeat && event.repeat!=='none'?'Los cambios se aplican a toda la rutina.':'Define el horario y la prioridad de tu actividad.',
    `<form id="event-form" data-id="${esc(e.id||'')}">
      <label>Nombre de la actividad<input name="title" required maxlength="90" placeholder="Ej. Estudiar inglés" value="${esc(e.title)}" autofocus></label>
      <label>Fecha de inicio<input type="date" name="date" required value="${e.date}"></label>
      <div class="form-row"><label>Desde<input type="time" name="start" required value="${e.start}"></label><label>Hasta<input type="time" name="end" required value="${e.end}"></label></div>
      <div class="form-row"><label>Tipo<select name="category">${options(categories,e.category)}</select></label><label>Prioridad<select name="priority">${options(priorities,e.priority)}</select></label></div>
      <label>Repetición<select name="repeat">${options({none:'Sin repetición',daily:'Cada día',weekly:'Cada semana'},e.repeat||'none')}</select></label>
      <div class="form-error" role="alert"></div>
      <div class="modal-actions">${event?.id?`<button type="button" class="danger" data-action="delete-event" data-id="${esc(e.id)}">${icon('trash',16)} Eliminar</button>`:''}<button class="primary" type="submit">${icon('check',17)} Guardar actividad</button></div>
    </form>`);
}
function templates() {
  const recurring=data.events.filter(e=>e.repeat && e.repeat!=='none');
  openModal('templates','Rutinas semanales','Se generan automáticamente a partir de su fecha de inicio.',
    `<div class="modal-list">${recurring.length?recurring.map(e=>`<div class="list-row"><span class="dot ${e.priority}"></span><div><strong>${esc(e.title)}</strong><small>${cap(fmt(fromKey(e.date),{weekday:'long'}))} · ${e.start}–${e.end} · ${e.repeat==='daily'?'Diaria':'Semanal'}</small></div><button class="secondary" data-edit="${esc(e.id)}">Editar</button></div>`).join(''):'<p class="empty">Aún no tienes rutinas.</p>'}</div>
    <div class="modal-actions">${data.events.some(e=>e.example)?'<button class="danger" data-action="clear-examples">Quitar ejemplos</button>':''}<button class="primary" data-action="new-routine">${icon('plus',17)} Nueva rutina</button></div>`);
}
function conflictsModal() {
  const start=monday(focus), end=addDays(start,7);
  const raw=rawEvents(start,end), resolved=resolveConflicts(raw);
  const key=e=>[e.calendarId||'',e.id,e.occurrenceDate].join('|');
  const durations=new Map();
  for(const e of resolved) durations.set(key(e),(durations.get(key(e))||0)+minutes(e.end)-minutes(e.start));
  const affected=raw.filter(e=>!e.allDay && (durations.get(key(e))||0)<minutes(e.end)-minutes(e.start));
  openModal('conflicts','Cruces de horario','Estas actividades cedieron tiempo a otras de mayor prioridad.',
    `<div class="modal-list">${affected.length?affected.map(e=>`<div class="list-row"><span class="dot ${e.priority}"></span><div><strong>${esc(e.title)}</strong><small>${cap(fmt(fromKey(e.occurrenceDate),{weekday:'short',day:'numeric',month:'short'}))} · ${e.start}–${e.end} · ${priorities[e.priority]}</small></div>${e.calendarId?`<button class="secondary" data-action="subscriptions">Calendario</button>`:`<button class="secondary" data-edit="${esc(e.id)}">Editar</button>`}</div>`).join(''):'<p class="empty">No hay cruces en esta semana.</p>'}</div>`);
}
function subscriptions() {
  openModal('subscriptions','Suscripciones','Añade calendarios ICS y asigna su nivel de importancia.',
    `<div class="modal-list">${data.calendars.length?[...data.calendars].sort((a,b)=>['high','medium','low'].indexOf(a.priority)-['high','medium','low'].indexOf(b.priority)).map(c=>`<div class="subscription-row">
      <div class="list-row"><span class="dot ${c.priority}"></span><div><strong>${esc(c.name)}</strong><small>${c.url?'Enlace · '+(c.updated?'Actualizado '+esc(new Date(c.updated).toLocaleDateString('es-ES')):'Sin actualizar'):'Archivo ICS'}</small></div><button class="icon-button" data-remove-calendar="${esc(c.id)}" aria-label="Eliminar calendario">${icon('trash',16)}</button></div>
      <div class="subscription-controls"><label><input type="checkbox" data-toggle-calendar="${esc(c.id)}" ${c.enabled!==false?'checked':''}> Visible</label><select data-priority-calendar="${esc(c.id)}" aria-label="Prioridad de ${esc(c.name)}">${options(priorities,c.priority)}</select>${c.url?`<button class="secondary" data-refresh="${esc(c.id)}">${icon('refresh',15)} Actualizar</button>`:''}</div>
    </div>`).join(''):'<p class="empty">Todavía no hay calendarios suscritos.</p>'}</div>
    <form id="subscription-form"><h3>Añadir calendario</h3>
    <label>Nombre<input name="name" required maxlength="70" placeholder="Ej. Universidad"></label>
    <label>Enlace ICS<input name="url" type="text" placeholder="https://… o webcal://…"></label>
    <div class="or-divider">o importar un archivo</div>
    <label class="file-label">${icon('upload',17)} Seleccionar archivo .ics<input name="file" type="file" accept=".ics,text/calendar"></label>
    <label>Importancia del calendario<select name="priority">${options(priorities,'medium')}</select></label>
    <div class="form-error" role="alert"></div><div class="modal-actions"><button class="primary" type="submit">${icon('plus',17)} Añadir calendario</button></div></form>`);
}
let publicOrigin='https://calen.xrepot.com';
function feedUrl() {
  return publicOrigin+'/feed/'+data.feedId+'.ics';
}
function shareModal() {
  openModal('share','Mi enlace de agenda','Suscribe tu calendario del teléfono a esta dirección.',
    `<div class="share-content">
      <div class="share-note">${icon('repeat',19)} <span>El enlace incluye las actividades visibles, con los cruces resueltos por prioridad.</span></div>
      <label>Dominio público<input readonly value="${esc(publicOrigin)}"></label>
      <label>Enlace de suscripción<input id="feed-url" readonly value="${esc(feedUrl())}"></label>
      <p>El enlace estará disponible cuando la aplicación esté publicada en el dominio configurado.</p>
      <p>En el calendario del teléfono, añade una suscripción por URL y pega el enlace. Las actualizaciones dependen de la frecuencia de consulta de esa aplicación.</p>
      <div class="modal-actions"><button class="primary" data-action="copy-feed">${icon('link',17)} Copiar enlace</button></div>
    </div>`);
}
async function openShare() {
  if(!data.feedId) {data.feedId=uid();localStorage.setItem(storageKey,JSON.stringify(data));}
  try {
    await syncFeed();
    try {const s=await fetch('/api/site');publicOrigin=(await s.json()).publicOrigin||publicOrigin;} catch {}
    shareModal();
  } catch(err) {toast(err.message);}
}
async function fetchCalendar(url) {
  const response=await fetch('/api/calendar',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url})});
  const result=await response.json();
  if(!response.ok) throw new Error(result.error||'No se pudo actualizar el calendario.');
  return result.content;
}
async function refreshCalendar(c) {
  const content=await fetchCalendar(c.url);
  c.events=parseICS(content,c.id,c.priority); c.updated=new Date().toISOString(); save();
}
function getEvent(id,calendarId) {
  if(calendarId) return data.calendars.find(c=>c.id===calendarId)?.events.find(e=>e.id===id);
  return data.events.find(e=>e.id===id);
}
document.addEventListener('click',async ev=>{
  const el=ev.target.closest('button, [data-grid-date]'); if(!el) return;
  if(el.dataset.freeDate) {eventForm(null,el.dataset.freeDate,el.dataset.freeStart,el.dataset.freeEnd==='24:00'?'23:59':el.dataset.freeEnd);return;}
  if(el.dataset.date) {focus=fromKey(el.dataset.date); mini=new Date(focus); render(); return;}
  if(el.dataset.filter) {filter=filter===el.dataset.filter?null:el.dataset.filter;render();return;}
  if(el.dataset.event) {
    const e=getEvent(el.dataset.event,el.dataset.calendar); if(!e) return;
    if(el.dataset.calendar) openModal('external',esc(e.title),'Actividad de un calendario suscrito.',
      `<div class="external-detail"><p>${icon('clock',18)} ${e.allDay?'Todo el día':e.start+' – '+e.end}</p><p>${icon('calendar',18)} ${esc(e.calendarName||data.calendars.find(c=>c.id===el.dataset.calendar)?.name)}</p><p><i class="dot ${data.calendars.find(c=>c.id===el.dataset.calendar)?.priority}"></i> Prioridad ${priorities[data.calendars.find(c=>c.id===el.dataset.calendar)?.priority]}</p></div><div class="modal-actions"><button class="secondary" data-action="subscriptions">Gestionar calendario</button></div>`);
    else eventForm(e);
    return;
  }
  if(el.dataset.edit) {eventForm(getEvent(el.dataset.edit));return;}
  if(el.dataset.removeCalendar) {
    if(confirm('¿Eliminar esta suscripción y sus actividades importadas?')) {data.calendars=data.calendars.filter(c=>c.id!==el.dataset.removeCalendar);save();render();subscriptions();toast('Calendario eliminado');} return;
  }
  if(el.dataset.refresh) {
    const c=data.calendars.find(c=>c.id===el.dataset.refresh); if(!c) return;
    el.disabled=true;
    try {await refreshCalendar(c);render();subscriptions();toast('Calendario actualizado');}
    catch(err) {toast(err.message);el.disabled=false;} return;
  }
  const action=el.dataset.action;
  if(action==='close') closeModal();
  else if(action==='calendar') {if(modal.open) closeModal(); render();}
  else if(action==='prev'||action==='next') {focus=addDays(focus,(action==='prev'?-1:1)*(view==='week'?7:1));mini=new Date(focus);render();}
  else if(action==='today') {focus=new Date();mini=new Date();render();}
  else if(action==='toggle-available') {data.showAvailable=!data.showAvailable;localStorage.setItem(storageKey,JSON.stringify(data));render();}
  else if(action==='mini-prev'||action==='mini-next') {mini=new Date(mini.getFullYear(),mini.getMonth()+(action==='mini-prev'?-1:1),1);render();}
  else if(action==='clear-filter') {filter=null;render();}
  else if(action==='new') eventForm();
  else if(action==='new-routine') eventForm({title:'',date:dateKey(focus),start:'09:00',end:'10:00',category:'personal',priority:'medium',repeat:'weekly'});
  else if(action==='templates') templates();
  else if(action==='conflicts') conflictsModal();
  else if(action==='subscriptions') subscriptions();
  else if(action==='share') await openShare();
  else if(action==='copy-feed') {
    const input=document.querySelector('#feed-url');
    try {await navigator.clipboard.writeText(input.value);toast('Enlace copiado');}
    catch {input.focus();input.select();if(document.execCommand('copy')) toast('Enlace copiado');else toast('Selecciona y copia el enlace.');}
  }
  else if(action==='delete-event') {
    if(confirm('¿Eliminar esta actividad y todas sus repeticiones?')) {data.events=data.events.filter(e=>e.id!==el.dataset.id);save();closeModal();render();toast('Actividad eliminada');}
  } else if(action==='clear-examples') {
    if(confirm('¿Quitar todas las rutinas de ejemplo?')) {data.events=data.events.filter(e=>!e.example);save();render();templates();toast('Ejemplos eliminados');}
  } else if(el.dataset.gridDate && ev.target===el) {
    const rect=el.getBoundingClientRect();
    const firstHour=Number(el.parentElement.querySelector('.times span')?.textContent.split(':')[0]||7);
    const mins=Math.min(1380,Math.max(0,firstHour*60+Math.floor((ev.clientY-rect.top)/48*2)*30));
    eventForm(null,el.dataset.gridDate,timeText(mins));
  }
});
document.addEventListener('change',ev=>{
  const el=ev.target;
  if(el.id==='view-select') {view=el.value;render();}
  if(el.dataset.toggleCalendar) {const c=data.calendars.find(x=>x.id===el.dataset.toggleCalendar);if(c){c.enabled=el.checked;save();render();}}
  if(el.dataset.priorityCalendar) {const c=data.calendars.find(x=>x.id===el.dataset.priorityCalendar);if(c){c.priority=el.value;save();render();}}
});
document.addEventListener('submit',async ev=>{
  const form=ev.target;
  if(form.id==='event-form') {
    ev.preventDefault();
    const f=new FormData(form), start=f.get('start'), end=f.get('end');
    if(minutes(end)<=minutes(start)) {form.querySelector('.form-error').textContent='La hora final debe ser posterior a la inicial.';return;}
    const existing=data.events.find(e=>e.id===form.dataset.id);
    const e={id:existing?.id||uid(),title:String(f.get('title')).trim(),date:f.get('date'),start,end,category:f.get('category'),priority:f.get('priority'),repeat:f.get('repeat')};
    if(!e.title) {form.querySelector('.form-error').textContent='Escribe un nombre para la actividad.';return;}
    if(existing) data.events=data.events.map(x=>x.id===existing.id?e:x); else data.events.push(e);
    focus=fromKey(e.date);mini=new Date(focus);save();closeModal();render();toast('Actividad guardada');
  }
  if(form.id==='subscription-form') {
    ev.preventDefault();
    const f=new FormData(form), url=String(f.get('url')||'').trim(), file=f.get('file'), name=String(f.get('name')).trim();
    const error=form.querySelector('.form-error'), submit=form.querySelector('[type=submit]');
    if(!name || (!url && !file?.size)) {error.textContent='Escribe un nombre y añade un enlace o archivo ICS.';return;}
    submit.disabled=true; error.textContent='';
    try {
      const content=url?await fetchCalendar(url):await file.text();
      if(!content.includes('BEGIN:VCALENDAR')) throw new Error('El archivo no contiene un calendario ICS válido.');
      const id=uid(), priority=f.get('priority');
      data.calendars.push({id,name,url,priority,enabled:true,updated:new Date().toISOString(),events:parseICS(content,id,priority)});
      save();render();subscriptions();toast('Calendario añadido');
    } catch(err) {error.textContent=err.message;submit.disabled=false;}
  }
});
modal.addEventListener('close',()=>{modalKind='';});
async function refreshDue() {
  for(const c of data.calendars.filter(c=>c.url && c.enabled!==false)) {
    if(Date.now()-new Date(c.updated||0).getTime()>15*60*1000) {
      try {await refreshCalendar(c);render();} catch { /* Keep the last imported calendar if a refresh fails. */ }
    }
  }
}
render(); refreshDue(); if(data.feedId) syncFeed().catch(()=>toast('No se pudo actualizar el enlace de suscripción.'));
setInterval(refreshDue,60000);
