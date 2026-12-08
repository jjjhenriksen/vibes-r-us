import { queueRoute } from './queue-settings.js';
import { validateReminder } from '../shared/reminders.js';
import { idleMessageRoute } from './idle-message.js';
import { printerQueueRoute } from './printer-queue.js';
import { printerSheetRoute, printerQueueEnvironment } from './printer-sheet.js';
import { normalizeSchedule, validateSchedule, isScheduledOccurrence, isCalendarDate } from '../shared/schedule.js';
import { PAGE } from './page.generated.js';
const HEX_COLOR=/^#[0-9a-f]{6}$/i;
const ID=/^[a-zA-Z0-9-]{1,80}$/;
const json=(value,status=200)=>Response.json(value,{status,headers:{'cache-control':'no-store'}});
const fail=(message,status=400)=>{const error=new Error(message);error.status=status;throw error;};
function validate(value){
 if(!value||typeof value.id!=='string'||!ID.test(value.id)||typeof value.title!=='string'||!value.title.trim()||value.title.length>80)fail('Add a title of up to 80 characters.');
 if(typeof value.message!=='string'||value.message.length>400)fail('Messages can have up to 400 characters.');
 if((typeof value.color!=='string'||!HEX_COLOR.test(value.color))||!['soft','bold','minimal'].includes(value.style)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(value.time)||![0,15,30,60,120].includes(value.duration))fail('Choose a valid appearance, time, and duration.');
 const scheduleError=validateSchedule(value)||validateReminder(value);if(scheduleError)fail(scheduleError);
 const schedule=normalizeSchedule(value);
 const imageData=value.imageData||'';
 if(typeof imageData!=='string'||(imageData&&!/^\/api\/images\/[a-f0-9-]{36}$/.test(imageData)))fail('Upload an image before saving it.');
 if(!['contain','cover'].includes(value.imageFit||'contain'))fail('Choose a valid image fit.');
 return {id:value.id,title:value.title.trim(),message:value.message.trim(),style:'bold',kind:value.kind??'reminder',countdownMinutes:value.countdownMinutes??15,...schedule,color:value.color,time:value.time,duration:value.kind==='countdown'?0:value.duration,enabled:value.enabled===true,sound:value.sound===true,imageData,imageFit:value.imageFit||'contain',imageOnly:!!imageData};
}
async function list(env,user){const {results}=await env.DB.prepare('SELECT payload,last_fired FROM notifications WHERE user_id = ? ORDER BY rowid').bind(user).all();return results.map(row=>{const item=JSON.parse(row.payload);return {...item,...normalizeSchedule(item),style:'bold',lastFired:row.last_fired};});}
async function api(request,env,user,url){
 if(!env.DB||!env.IMAGES)fail('Saved notifications are temporarily unavailable. Please try again.',503);
 if(url.pathname.startsWith('/api/queues/'))return queueRoute(request,env,user);
 if(url.pathname==='/api/display-settings')return idleMessageRoute(request,env,user);
 if(url.pathname==='/api/printer-queue/sheet'){try{return await printerSheetRoute(request,env,user);}catch(error){if(!error.status){error.status=503;error.message='Could not load or save the Sheet link. Please try again.';}throw error;}}
 if(['/api/printer-queue','/api/printer-queue/status'].includes(url.pathname)){try{return await printerQueueRoute(request,await printerQueueEnvironment(env,user),user);}catch(error){if(!error.status){error.status=503;error.message='The printer queue could not be refreshed. Please try again shortly.';}throw error;}}
 if(url.pathname==='/api/notifications'&&request.method==='GET')return json({notifications:await list(env,user)});
 if(url.pathname==='/api/notifications'&&request.method==='PUT'){
   if(Number(request.headers.get('content-length')||0)>250000)fail('Too many notification changes.',413);
   const raw=await request.text();if(raw.length>250000)fail('Too many notification changes.',413);
   const {changes,removed}=JSON.parse(raw);
   if(!Array.isArray(changes)||!Array.isArray(removed)||changes.length>100||removed.length>100||removed.some(id=>typeof id!=='string'||!ID.test(id)))fail('Invalid changes.');
   const validated=changes.map(validate),previous=await list(env,user);
   if(new Set([...previous.filter(item=>!removed.includes(item.id)).map(item=>item.id),...validated.map(item=>item.id)]).size>100)fail('You can save up to 100 notifications.');
   for(const item of validated)if(item.imageData){const owned=await env.DB.prepare('SELECT id FROM images WHERE user_id = ? AND id = ?').bind(user,item.imageData.split('/').pop()).first();if(!owned)fail('This image is no longer available. Upload it again.');}
   const statements=[...removed.map(id=>env.DB.prepare('DELETE FROM notifications WHERE user_id = ? AND id = ?').bind(user,id)),...validated.map(item=>env.DB.prepare("INSERT INTO notifications(user_id,id,payload,last_fired) VALUES(?,?,?,NULL) ON CONFLICT(user_id,id) DO UPDATE SET last_fired = CASE WHEN json_extract(notifications.payload,'$.time') = json_extract(excluded.payload,'$.time') THEN notifications.last_fired ELSE NULL END, payload = excluded.payload").bind(user,item.id,JSON.stringify(item)))];
   if(statements.length)await env.DB.batch(statements);
   return json({notifications:await list(env,user)});
 }
 if(url.pathname==='/api/images'&&request.method==='POST'){
   const type=request.headers.get('content-type');if(!['image/png','image/jpeg','image/webp','image/gif'].includes(type))fail('Choose a PNG, JPG, WebP, or GIF image.');
   if(Number(request.headers.get('content-length')||0)>10*1024*1024)fail('Images can be up to 10 MB.',413);
   const bytes=await request.arrayBuffer();if(!bytes.byteLength||bytes.byteLength>10*1024*1024)fail('Images can be up to 10 MB.',413);
   const id=crypto.randomUUID(),key=`${encodeURIComponent(user)}/${id}`;
   await env.IMAGES.put(key,bytes,{httpMetadata:{contentType:type}});
   try{await env.DB.prepare('INSERT INTO images(user_id,id,content_type,size,created_at) VALUES(?,?,?,?,?)').bind(user,id,type,bytes.byteLength,new Date().toISOString()).run();}catch(error){await env.IMAGES.delete(key);throw error;}
   return json({url:`/api/images/${id}`},201);
 }
 if(url.pathname.startsWith('/api/images/')&&request.method==='GET'){
   const id=url.pathname.split('/').pop();if(!/^[a-f0-9-]{36}$/.test(id))fail('Image not found.',404);
   const metadata=await env.DB.prepare('SELECT content_type FROM images WHERE user_id = ? AND id = ?').bind(user,id).first();if(!metadata)fail('Image not found.',404);
   const image=await env.IMAGES.get(`${encodeURIComponent(user)}/${id}`);if(!image)fail('Image not found.',404);
   return new Response(image.body,{headers:{'content-type':metadata.content_type,'cache-control':'private, max-age=300','x-content-type-options':'nosniff'}});
 }
 if(url.pathname==='/api/claim'&&request.method==='POST'){
   const {id,occurrence}=await request.json();if(typeof id!=='string'||!ID.test(id)||typeof occurrence!=='string'||!/^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/.test(occurrence))fail('Invalid notification occurrence.');
   if(!isCalendarDate(occurrence.slice(0,10)))fail('Invalid notification date.');
   const row=await env.DB.prepare('SELECT payload FROM notifications WHERE user_id = ? AND id = ?').bind(user,id).first();
   if(!row||!isScheduledOccurrence(JSON.parse(row.payload),occurrence))return json({claimed:false});
   // Match the exact saved payload so a concurrent schedule edit cannot claim stale settings.
   const result=await env.DB.prepare("UPDATE notifications SET last_fired = ? WHERE user_id = ? AND id = ? AND payload = ? AND (last_fired IS NULL OR last_fired != ?)").bind(occurrence,user,id,row.payload,occurrence).run();
   return json({claimed:result.meta.changes===1});
 }
 return json({error:'Not found.'},404);
}
export default {async fetch(request,env){
 const url=new URL(request.url);
 if(url.pathname.startsWith('/api/')){
  const user=request.headers.get('oai-authenticated-user-id');if(!user)return json({error:'Sign in to save your notifications.'},401);
  if(!['GET','HEAD'].includes(request.method)){const origin=request.headers.get('origin');if(origin&&origin!==url.origin)return json({error:'Please use the notification editor to make changes.'},403);}
  try{return await api(request,env,user,url);}catch(error){if(!error.status)console.error('Vibes-R-Us storage error:',error.message);return json({error:error.status?error.message:'Could not access your saved notifications. Please try again.'},error.status||503);}
 }
 if(url.pathname!=='/')return new Response('Not found',{status:404});
 const nonce=crypto.randomUUID();
 return new Response(PAGE.replaceAll('__CSP_NONCE__',nonce),{headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-store','content-security-policy':`default-src 'self'; script-src 'nonce-${nonce}'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; frame-src https://docs.google.com; object-src 'none'; base-uri 'none'`,'x-content-type-options':'nosniff','referrer-policy':'same-origin'}});
}};
