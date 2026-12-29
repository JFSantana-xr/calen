export const pad = n => String(n).padStart(2, '0');
export function dateKey(d) { return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`; }
export function fromKey(s) { const [y,m,d] = s.split('-').map(Number); return new Date(y,m-1,d); }
export function addDays(d,n) { const r = new Date(d); r.setDate(r.getDate()+n); return r; }
export function monday(d) { return addDays(new Date(d.getFullYear(),d.getMonth(),d.getDate()),-((d.getDay()+6)%7)); }
export function minutes(t) { const [h,m] = t.split(':').map(Number); return h*60+m; }
export function timeText(n) { return `${pad(Math.floor(n/60))}:${pad(n%60)}`; }
export const priorities = { high: 'Alta', medium: 'Media', low: 'Baja' };
export const categories = { work: 'Trabajo', study: 'Estudio', personal: 'Personal', free: 'Tiempo libre', other: 'Otro' };
export function seedEvents() {
  const base = dateKey(monday(new Date()));
  const rows = [
    ['Planificar semana',0,'08:00','09:00','work','high'],
    ['Trabajo profundo',0,'10:00','12:00','work','high'],
    ['Almuerzo',0,'13:00','14:00','personal','medium'],
    ['Tiempo libre',0,'17:00','18:30','free','low'],
    ['Estudiar',1,'09:00','10:30','study','medium'],
    ['Reunión de equipo',1,'11:00','12:00','work','high'],
    ['Ejercicio',1,'16:00','17:00','personal','medium'],
    ['Trabajo profundo',2,'08:30','10:30','work','high'],
    ['Estudiar',2,'11:30','12:30','study','medium'],
    ['Tiempo libre',2,'15:00','17:00','free','low'],
    ['Revisar pendientes',3,'09:00','10:00','work','high'],
    ['Estudiar',3,'11:00','12:30','study','medium'],
    ['Ejercicio',3,'16:00','17:00','personal','medium'],
    ['Cierre semanal',4,'09:00','10:30','work','high'],
    ['Trabajo profundo',4,'11:00','12:30','work','medium'],
    ['Tiempo libre',4,'15:00','17:00','free','low'],
    ['Actividades personales',5,'10:00','11:30','personal','medium'],
    ['Tiempo libre',5,'14:00','16:00','free','low'],
    ['Preparar la semana',6,'17:00','18:00','personal','medium']
  ];
  return rows.map(([title,day,start,end,category,priority],i) => ({ id: 'example-'+i,title,date:dateKey(addDays(fromKey(base),day)),start,end,category,priority,repeat:'weekly',example:true }));
}
export function occurrences(event, start, end) {
  const first = fromKey(event.date);
  const result = [];
  const rule = event.rule;
  const freq = rule?.FREQ || (event.repeat === 'weekly' ? 'WEEKLY' : event.repeat === 'daily' ? 'DAILY' : '');
  const interval = Math.max(1, Number(rule?.INTERVAL) || 1);
  const dayCodes = ['SU','MO','TU','WE','TH','FR','SA'];
  const byDays = rule?.BYDAY?.split(',').filter(x => dayCodes.includes(x)).map(x => dayCodes.indexOf(x));
  const excluded = new Set(event.exdates || []);
  const last = new Date(end); last.setHours(0,0,0,0);
  let count = 0;
  // Recurring series are evaluated by calendar day, preserving local wall-clock times.
  for (let d = first, steps = 0; d <= last && steps < 100000; d = addDays(d,1), steps++) {
    const delta = Math.round((Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())-Date.UTC(first.getFullYear(),first.getMonth(),first.getDate()))/86400000);
    const weekDelta = Math.round((Date.UTC(monday(d).getFullYear(),monday(d).getMonth(),monday(d).getDate())-Date.UTC(monday(first).getFullYear(),monday(first).getMonth(),monday(first).getDate()))/604800000);
    const monthDelta = (d.getFullYear()-first.getFullYear())*12+d.getMonth()-first.getMonth();
    let match = delta === 0;
    if (freq === 'DAILY') match = delta % interval === 0;
    if (freq === 'WEEKLY') match = weekDelta % interval === 0 && (byDays?.length ? byDays.includes(d.getDay()) : d.getDay() === first.getDay());
    if (freq === 'MONTHLY') match = monthDelta % interval === 0 && d.getDate() === first.getDate();
    if (freq === 'YEARLY') match = d.getFullYear() !== undefined && (d.getFullYear()-first.getFullYear()) % interval === 0 && d.getMonth() === first.getMonth() && d.getDate() === first.getDate();
    if (rule?.UNTIL && dateKey(d) > rule.UNTIL.slice(0,4)+'-'+rule.UNTIL.slice(4,6)+'-'+rule.UNTIL.slice(6,8)) break;
    if (match) {
      count++;
      if (rule?.COUNT && count > Number(rule.COUNT)) break;
      const key = dateKey(d);
      if (d >= start && d < end && !excluded.has(key)) result.push({...event, occurrenceDate:key});
    }
    if (!freq) break;
  }
  return result;
}
function parseStamp(value, params = '') {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?/.exec(value);
  if (!m) return null;
  const [,y,mo,day,h='00',mi='00',s='00',z] = m;
  const zone = /TZID=([^;:]+)/i.exec(params)?.[1];
  let d = new Date(+y,+mo-1,+day,+h,+mi,+s);
  if (z) d = new Date(Date.UTC(+y,+mo-1,+day,+h,+mi,+s));
  else if (zone) {
    try {
      const desired = Date.UTC(+y,+mo-1,+day,+h,+mi,+s);
      let guess = desired;
      const fmt = new Intl.DateTimeFormat('en-GB', {timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
      for (let i=0;i<3;i++) {
        const p = Object.fromEntries(fmt.formatToParts(new Date(guess)).map(x => [x.type,x.value]));
        const actual = Date.UTC(+p.year,+p.month-1,+p.day,+p.hour,+p.minute,+p.second);
        guess += desired-actual;
      }
      d = new Date(guess);
    } catch { /* Treat unrecognized zones as local time. */ }
  }
  return { date:dateKey(d), time:`${pad(d.getHours())}:${pad(d.getMinutes())}`, allDay:!m[4], stamp:d };
}
export function parseICS(content, calendarId, priority) {
  const unfolded = content.replace(/\r?\n[ \t]/g,'');
  const blocks = unfolded.split('BEGIN:VEVENT').slice(1);
  const events = [];
  const unescape = s => s.replace(/\\n/gi,' ').replace(/\\([,;\\])/g,'$1');
  for (const block of blocks) {
    const props = {};
    for (const line of block.split(/\r?\n/)) {
      if (line === 'END:VEVENT') break;
      const colon = line.indexOf(':'); if (colon < 0) continue;
      const head = line.slice(0,colon), name = head.split(';')[0].toUpperCase();
      (props[name] ||= []).push({head, value:line.slice(colon+1)});
    }
    if (props.STATUS?.[0].value === 'CANCELLED' || props['RECURRENCE-ID']) continue;
    const st = props.DTSTART?.[0]; if (!st) continue;
    const a = parseStamp(st.value,st.head); if (!a) continue;
    const en = props.DTEND?.[0]; const b = en && parseStamp(en.value,en.head);
    const rule = props.RRULE?.[0]?.value.split(';').reduce((o,p) => {const [k,v]=p.split('='); o[k]=v; return o;}, {});
    const exdates = (props.EXDATE || []).flatMap(x => x.value.split(',').map(v => parseStamp(v,x.head)?.date).filter(Boolean));
    let end = b && b.date === a.date ? b.time : timeText(Math.min(1439,minutes(a.time)+60));
    if (minutes(end) <= minutes(a.time)) end = '23:59';
    events.push({id:calendarId+'-'+events.length, title:unescape(props.SUMMARY?.[0]?.value || 'Evento'), date:a.date,start:a.time,end,allDay:a.allDay,category:'other',priority,calendarId,rule,exdates});
  }
  return events;
}

// Keep the highest-priority activity in each occupied interval.
// The original activities remain editable even when only a portion is visible.
export function resolveConflicts(events) {
  const rank = {high:0,medium:1,low:2};
  const days = new Map(), result = [];
  for (const e of events) {
    if (e.allDay) { result.push(e); continue; }
    const list = days.get(e.occurrenceDate) || [];
    list.push(e); days.set(e.occurrenceDate,list);
  }
  for (const list of days.values()) {
    list.sort((a,b)=>(rank[a.priority]??1)-(rank[b.priority]??1)
      || minutes(a.start)-minutes(b.start) || String(a.id).localeCompare(String(b.id)));
    const occupied = [];
    for (const e of list) {
      let pieces = [[minutes(e.start),minutes(e.end)]];
      for (const [a,b] of occupied) {
        pieces = pieces.flatMap(([s,t]) => t<=a || s>=b ? [[s,t]] :
          [...(s<a?[[s,a]]:[]),...(t>b?[[b,t]]:[])]);
      }
      for (const [s,t] of pieces) {
        if (t<=s) continue;
        result.push({...e,start:timeText(s),end:timeText(t)});
        occupied.push([s,t]);
      }
    }
  }
  return result;
}

export function freeIntervals(events, date, startMinute=420, endMinute=1260) {
  const busy=events.filter(e=>!e.allDay && e.occurrenceDate===date)
    .map(e=>[Math.max(startMinute,minutes(e.start)),Math.min(endMinute,minutes(e.end))])
    .filter(([a,b])=>b>a).sort((a,b)=>a[0]-b[0]);
  const free=[];
  let cursor=startMinute;
  for(const [a,b] of busy) {
    if(a-cursor>=30) free.push([cursor,a]);
    cursor=Math.max(cursor,b);
  }
  if(endMinute-cursor>=30) free.push([cursor,endMinute]);
  return free;
}

function icsEscape(s) {
  return String(s).replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/;/g,'\\;').replace(/,/g,'\\,');
}
function icsStamp(date,time) {
  const d = fromKey(date);
  const n = minutes(time);
  if (n>=1440) { d.setDate(d.getDate()+1); time='00:00'; }
  return dateKey(d).replaceAll('-','')+'T'+time.replace(':','')+'00';
}
export function createFeed(snapshot, now = new Date()) {
  const start = addDays(new Date(now.getFullYear(),now.getMonth(),now.getDate()),-30);
  const end = addDays(start,395);
  const external = (snapshot.calendars||[]).filter(c=>c.enabled!==false)
    .flatMap(c=>(c.events||[]).map(e=>({...e,priority:c.priority})));
  const items = resolveConflicts([...(snapshot.events||[]),...external]
    .flatMap(e=>occurrences(e,start,end)));
  const zone = /^[A-Za-z_]+(?:\/[A-Za-z_+\-]+)*$/.test(snapshot.timeZone||'') ? snapshot.timeZone : 'UTC';
  const lines = ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Tempo//Agenda personal//ES',
    'CALSCALE:GREGORIAN','METHOD:PUBLISH','X-WR-CALNAME:Tempo','X-WR-TIMEZONE:'+zone];
  const stamp = now.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');
  for (const e of items) {
    const key = e.occurrenceDate.replaceAll('-','');
    const suffix = e.allDay?'':e.start.replace(':','');
    lines.push('BEGIN:VEVENT','UID:'+icsEscape(e.id+'-'+key+'-'+suffix+'@tempo.local'),
      'DTSTAMP:'+stamp,'SUMMARY:'+icsEscape(e.title),
      'DESCRIPTION:'+icsEscape('Prioridad: '+(priorities[e.priority]||'Media')));
    if (e.allDay) {
      lines.push('DTSTART;VALUE=DATE:'+key,'DTEND;VALUE=DATE:'+dateKey(addDays(fromKey(e.occurrenceDate),1)).replaceAll('-',''));
    } else {
      lines.push('DTSTART;TZID='+zone+':'+icsStamp(e.occurrenceDate,e.start),
        'DTEND;TZID='+zone+':'+icsStamp(e.occurrenceDate,e.end));
    }
    lines.push('END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  // Fold long content lines according to the calendar text format.
  return lines.map(line=>{
    let out='', part='', bytes=0;
    for (const ch of line) {
      const size=new TextEncoder().encode(ch).length;
      if (bytes+size>75) {out+=part+'\r\n';part=' ';bytes=1;}
      part+=ch; bytes+=size;
    }
    return out+part;
  }).join('\r\n')+'\r\n';
}
