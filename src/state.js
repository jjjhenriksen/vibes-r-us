import { validateReminder } from '../shared/reminders.js';
import { validateSchedule } from '../shared/schedule.js';
export const COLORS=[{value:'#a50034',name:'Chapman Red'},{value:'#00966c',name:'Grove'},{value:'#009ca6',name:'Pacific'},{value:'#231f20',name:'Panther Black'}];
export const DEFAULTS=[{id:'break',title:'Time for a little break',message:'Step away, stretch out, and come back fresh.',style:'bold',kind:'reminder',countdownMinutes:15,scheduleType:'daily',weekdays:[1,2,3,4,5],dates:[],color:COLORS[0].value,time:'14:30',duration:30,sound:false,enabled:false,imageData:'',imageFit:'contain',imageOnly:false}];
let baseline=[];
async function request(path,options){const response=await fetch(path,{...options,credentials:'same-origin'});let value;try{value=await response.json();}catch{throw new Error('The site could not load your saved notifications. Please try again.');}if(!response.ok)throw new Error(value.error||'Please try again.');return value;}
export async function loadNotifications(){const value=await request('/api/notifications');baseline=value.notifications;return value;}
export async function saveNotifications(items){
 const changes=items.filter(item=>{const old=baseline.find(previous=>previous.id===item.id);return !old||JSON.stringify({...old,lastFired:undefined})!==JSON.stringify({...item,lastFired:undefined});});
 const removed=baseline.filter(item=>!items.some(next=>next.id===item.id)).map(item=>item.id);
 const value=await request('/api/notifications',{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({changes,removed})});baseline=value.notifications;return value.notifications;
}
export async function uploadImage(file){return (await request('/api/images',{method:'POST',headers:{'content-type':file.type},body:file})).url;}
export async function claimNotification(id,occurrence){return (await request('/api/claim',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({id,occurrence})})).claimed;}
export function formatTime(time){const [hours,minutes]=time.split(':').map(Number);return new Intl.DateTimeFormat(undefined,{hour:'numeric',minute:'2-digit'}).format(new Date(2026,0,1,hours,minutes));}
export function validateDraft(draft){if(!draft.title.trim())return 'Add a title before saving or showing your notification.';if(draft.title.length>80||draft.message.length>400)return 'Keep the title under 80 characters and the message under 400.';if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(draft.time))return 'Choose the time you want this notification to appear.';return validateSchedule(draft)||validateReminder(draft);}
export function occurrenceAt(date){return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}T${String(date.getHours()).padStart(2,'0')}:${String(date.getMinutes()).padStart(2,'0')}`;}

export async function loadPrinterQueue(signal,queueId='rolando'){return request(`/api/queues/${queueId}`,{signal});}
export async function loadPrinterSheet(signal){return request('/api/printer-queue/sheet',{signal});}
export async function savePrinterSheet(url){return request('/api/printer-queue/sheet',{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({url})});}
export async function claimReadyPrint(id,source,signal,queueId='rolando',phase){return (await request(`/api/queues/${queueId}`,{method:'POST',signal,headers:{'content-type':'application/json'},body:JSON.stringify({id,source,phase})})).claimed;}

export async function updatePrintStatus(id,source,status,expectedStatus,queueId='rolando'){return request(`/api/queues/${queueId}/status`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({id,source,status,expectedStatus})});}

export async function loadIdleMessage(signal){return request('/api/display-settings',{signal});}
export async function saveIdleMessage(message){return request('/api/display-settings',{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({message})});}

export async function loadQueueSettings(queueId,signal){return request(`/api/queues/${queueId}/settings`,{signal});}
export async function saveQueueSettings(queueId,settings){return request(`/api/queues/${queueId}/settings`,{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify(settings)});}
