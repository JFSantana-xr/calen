import http from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createFeed, parseICS } from './calendar.js';

const root = path.dirname(fileURLToPath(import.meta.url));
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml' };
const files = new Set(['index.html', 'styles.css', 'app.js', 'calendar.js']);
const publicOrigin = (process.env.PUBLIC_ORIGIN || 'https://calen.xrepot.com').replace(/\/$/,'');
const feedDir = path.join(root,'.tempo-data');
const feedIdPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
async function calendarContent(input) {
  const target = new URL(input.replace(/^webcal:/i, 'https:'));
  if (!['http:', 'https:'].includes(target.protocol)) throw new Error('Usa una URL HTTP o HTTPS');
  const response = await fetch(target, { signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error('El calendario respondió con un error');
  const content = await response.text();
  if (content.length > 10000000 || !content.includes('BEGIN:VCALENDAR')) throw new Error('El enlace no contiene un calendario ICS válido');
  return content;
}
async function storeFeed(id, snapshot) {
  await mkdir(feedDir,{recursive:true});
  await writeFile(path.join(feedDir,id+'.json'),JSON.stringify(snapshot));
}
http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/api/site' && req.method === 'GET') {
    res.writeHead(200,{'Content-Type':'application/json'});
    res.end(JSON.stringify({publicOrigin}));return;
  }
  const feedRoute = /^\/(?:api\/feed|feed)\/([^/]+?)(?:\.ics)?$/.exec(url.pathname);
  if (feedRoute && feedIdPattern.test(feedRoute[1])) {
    const id=feedRoute[1];
    try {
      if (url.pathname.startsWith('/api/feed/') && req.method==='POST') {
        let body='';
        for await (const chunk of req) {body+=chunk;if(body.length>12000000) throw new Error('Agenda demasiado grande');}
        const snapshot=JSON.parse(body);
        if(!Array.isArray(snapshot.events)||!Array.isArray(snapshot.calendars)) throw new Error('Agenda inválida');
        await storeFeed(id,snapshot);
        res.writeHead(200,{'Content-Type':'application/json'});res.end('{"ok":true}');return;
      }
      if (url.pathname.startsWith('/feed/') && req.method==='GET') {
        const snapshot=JSON.parse(await readFile(path.join(feedDir,id+'.json'),'utf8'));
        let changed=false;
        for(const c of snapshot.calendars.filter(c=>c.url && c.enabled!==false)) {
          if(Date.now()-new Date(c.updated||0).getTime()>15*60*1000) {
            try {c.events=parseICS(await calendarContent(c.url),c.id,c.priority);c.updated=new Date().toISOString();changed=true;} catch {}
          }
        }
        if(changed) await storeFeed(id,snapshot);
        res.writeHead(200,{'Content-Type':'text/calendar; charset=utf-8','Cache-Control':'no-cache','Content-Disposition':'inline; filename="tempo.ics"'});
        res.end(createFeed(snapshot));return;
      }
    } catch {res.writeHead(404,{'Content-Type':'application/json'});res.end('{"error":"No se pudo cargar la agenda"}');return;}
  }
  if (url.pathname === '/api/calendar' && req.method === 'POST') {
    try {
      let body = '';
      for await (const chunk of req) { body += chunk; if (body.length > 8192) throw new Error('Solicitud demasiado grande'); }
      const content = await calendarContent(JSON.parse(body).url);
      res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ content }));
    } catch (error) {
      res.writeHead(400, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: error.message || 'No se pudo actualizar' }));
    }
    return;
  }
  const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
  if (!files.has(file)) { res.writeHead(404); res.end('No encontrado'); return; }
  try { const content = await readFile(path.join(root, file)); res.writeHead(200, { 'Content-Type': types[path.extname(file)] }); res.end(content); }
  catch { res.writeHead(500); res.end('Error al cargar'); }
}).listen(Number(process.env.PORT || 3000), '0.0.0.0', () => console.log('Agenda disponible en http://localhost:' + (process.env.PORT || 3000)));
