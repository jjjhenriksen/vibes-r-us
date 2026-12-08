import { isCalendarDate } from './schedule.js';
import { formatRemaining } from './reminders.js';
import { BRAND } from './branding.js';

export const LAB_TIME_ZONE = BRAND.schedule?.timeZone ?? new Intl.DateTimeFormat().resolvedOptions().timeZone;
export const LAB_HOURS = BRAND.schedule?.hours;
const HOUR = 3600000;
const partsFormatter = new Intl.DateTimeFormat('en-US', { timeZone: LAB_TIME_ZONE, year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23' });
function parts(timestamp) { return Object.fromEntries(partsFormatter.formatToParts(timestamp).filter(part=>part.type!=='literal').map(part=>[part.type,Number(part.value)])); }
function same(a,b) { return ['year','month','day','hour','minute','second'].every(key=>a[key]===b[key]); }
function fromLocal(value) {
  const target=Date.UTC(value.year,value.month-1,value.day,value.hour,value.minute,value.second||0);
  const calendar=new Date(target);
  if(calendar.getUTCFullYear()!==value.year||calendar.getUTCMonth()+1!==value.month||calendar.getUTCDate()!==value.day||value.hour>23||value.minute>59||value.second>59) return null;
  let guess=target;
  for(let i=0;i<4;i++) { const local=parts(guess);const adjustment=target-Date.UTC(local.year,local.month-1,local.day,local.hour,local.minute,local.second);guess+=adjustment;if(!adjustment)break; }
  return same(parts(guess),{...value,second:value.second||0}) ? guess : null;
}

export function parsePrintStart(value) {
  const text=String(value??'').trim();
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/i.test(text)) { const timestamp=Date.parse(text);return isCalendarDate(text.slice(0,10))&&Number.isFinite(timestamp)?timestamp:null; }
  const iso=/^(\d{4})-(\d{1,2})-(\d{1,2})[ T](\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?$/i.exec(text);
  const us=/^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?$/i.exec(text);
  if(!iso&&!us)return null;
  const match=iso||us, period=match[7]?.toUpperCase();
  let hour=Number(match[4]);if(period){if(hour<1||hour>12)return null;hour=hour%12+(period==='PM'?12:0);}
  return fromLocal({year:Number(match[iso?1:3]),month:Number(match[iso?2:1]),day:Number(match[iso?3:2]),hour,minute:Number(match[5]),second:Number(match[6]||0)});
}

export function printDurationHours(value) {
  const text=String(value??'').trim().toLowerCase();
  const hours=/^(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hour|hours)?$/.exec(text);
  const minutes=/^(\d+(?:\.\d+)?)\s*(?:m|min|mins|minute|minutes)$/.exec(text);
  const mixed=/^(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hour|hours)\s*(\d+(?:\.\d+)?)\s*(?:m|min|mins|minute|minutes)$/.exec(text);
  const result=hours?Number(hours[1]):minutes?Number(minutes[1])/60:mixed?Number(mixed[1])+Number(mixed[2])/60:NaN;
  return Number.isFinite(result)&&result>0&&result<=8760?result:null;
}

export function labIsOpen(timestamp) {
  if (!LAB_HOURS) return true;
  const local=parts(timestamp),day=new Date(Date.UTC(local.year,local.month-1,local.day)).getUTCDay(),minute=local.hour*60+local.minute;
  return LAB_HOURS.weekdays.includes(day)&&minute>=LAB_HOURS.opens&&minute<LAB_HOURS.closes;
}

export function nextLabOpening(timestamp) {
  if(labIsOpen(timestamp))return timestamp;
  const local=parts(timestamp);
  for(let offset=0;offset<8;offset++) {
    const day=new Date(Date.UTC(local.year,local.month-1,local.day+offset));
    if(!LAB_HOURS.weekdays.includes(day.getUTCDay()))continue;
    const opening=fromLocal({year:day.getUTCFullYear(),month:day.getUTCMonth()+1,day:day.getUTCDate(),hour:Math.floor(LAB_HOURS.opens/60),minute:LAB_HOURS.opens%60,second:0});
    if(opening>=timestamp)return opening;
  }
  throw new Error('The next opening could not be calculated.');
}

export function estimatedBambuWait(jobs, now=Date.now()) {
  const current=jobs.filter(job=>job.serving);
  if(current.length>1)return {text:'Check current prints',reason:'multiple-serving'};
  let cursor=now;
  if(current.length) {
    const start=parsePrintStart(current[0].startedAt),duration=printDurationHours(current[0].printHours);
    if(start===null||duration===null)return {text:'Add start time and slicer estimate',reason:'missing-current-time'};
    if(start>now)return {text:'Check print start time',reason:'future-start'};
    const finish=start+duration*HOUR;
    if(finish<now)return {text:'Update current print time',reason:'overdue'};
    cursor=finish;
  }
  const waiting=jobs.filter(job=>job.waiting&&!job.serving&&!job.ready&&!job.pickup).sort((a,b)=>Number(!!b.isClass)-Number(!!a.isClass));
  for(const job of waiting) {
    const duration=printDurationHours(job.printHours);
    if(duration===null)return {text:'Add slicer estimate',reason:'missing-duration'};
    cursor=nextLabOpening(cursor)+duration*HOUR;
  }
  const availableAt=nextLabOpening(cursor),remaining=Math.max(0,availableAt-now);
  return {text:remaining?formatRemaining(remaining):'No wait',reason:'calculated',availableAt,closed:!labIsOpen(now),minutes:Math.ceil(remaining/60000)};
}

export function formatLabTime(timestamp) { return new Intl.DateTimeFormat(undefined,{timeZone:LAB_TIME_ZONE,weekday:'short',hour:'numeric',minute:'2-digit',timeZoneName:'short'}).format(timestamp); }
