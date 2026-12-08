import { ChristmasDecorations, HalloweenDecorations, DisplayThemeSettings, useDisplayTheme } from './display-theme';
import { QueueSheet } from './queue-sheet';
import { MonthlyThemeScene, MonthlyThemeTrim, MonthlyThemeFlourishes, monthlySceneProps } from './monthly-theme';
import { QueueSettings,QueueSelector } from './queue-settings';
import { NextReminder } from './next-reminder';
import { IdleMessageSettings,useIdleMessage } from './idle-message';
import { PrinterDisplays,PrinterStatusEditor,usePrinterQueue } from './printer-queue';
import { scheduleLabel } from '../shared/schedule.js';
import { useEffect,useRef,useState,useCallback } from 'react';
import { Maximize2,Plus,RotateCcw,X,CheckCircle2,Monitor,Clock3,CirclePause,CirclePlay } from 'lucide-react';
import { Editor,ScheduleList } from './editor';
import { Notification } from './notification';
import { DEFAULTS,loadNotifications,saveNotifications,validateDraft,formatTime } from './state';
import { useNotifications,unlockSound } from './use-notifications';
import { BRAND } from '../shared/branding.js';
const DeploymentLogo=({className})=>BRAND.logo ? <img className={className} src={BRAND.logo.src} alt={BRAND.logo.alt}/> : null;
const freshDraft=()=>({...DEFAULTS[0],id:crypto.randomUUID(),title:'',message:'',enabled:false});
export function App(){
 const [items,setItems]=useState([]),[draft,setDraft]=useState(freshDraft),[editingId,setEditingId]=useState(null),[busy,setBusy]=useState(true),[error,setError]=useState(''),[status,setStatus]=useState(''),[previewVisible,setPreviewVisible]=useState(true),[mode,setMode]=useState(true),[fullScreen,setFullScreen]=useState(false);
 const [displayQueueId,setDisplayQueueId]=useState('both');
 const [queueId,setQueueId]=useState('rolando'),[staffTab,setStaffTab]=useState('notifications');
 const idleMessage=useIdleMessage();
 const displayTheme=useDisplayTheme();
 const [bubblesPaused,setBubblesPaused]=useState(false);
 const statusTimer=useRef(null),storage=useRef([]),loadFailed=useRef(false),overlayDialog=useRef(null);
 const runner=useNotifications(items,setError);
 const rolandoQueue=usePrinterQueue(true,runner.enqueue,'rolando');
 const bambuQueue=usePrinterQueue(true,runner.enqueue,'bambu');
 const printerQueue=queueId==='rolando'?rolandoQueue:bambuQueue;
 const reload=useCallback(async()=>{setBusy(true);try{const result=await loadNotifications();setItems(result.notifications);storage.current=result.notifications;loadFailed.current=false;setError('');return result.notifications;}catch(err){loadFailed.current=true;setError(err.message);return [];}finally{setBusy(false);}},[]);
 useEffect(()=>{let alive=true;loadNotifications().then(result=>{if(!alive)return;setItems(result.notifications);storage.current=result.notifications;loadFailed.current=false;}).catch(err=>{if(alive){loadFailed.current=true;setError(err.message);}}).finally(()=>{if(alive)setBusy(false);});return()=>{alive=false;clearTimeout(statusTimer.current);};},[]);
 useEffect(()=>{const changed=()=>{setFullScreen(!!document.fullscreenElement);if(!document.fullscreenElement){runner.clear();}};document.addEventListener('fullscreenchange',changed);return()=>document.removeEventListener('fullscreenchange',changed);},[runner.clear]);
 useEffect(()=>{const dialog=overlayDialog.current;if(runner.active){if(!dialog.open)dialog.showModal();}else if(dialog.open)dialog.close();if(!runner.active&&!mode&&document.fullscreenElement)document.exitFullscreen().catch(()=>{});},[runner.active,mode]);
 function announce(text){setStatus(text);clearTimeout(statusTimer.current);statusTimer.current=setTimeout(()=>setStatus(''),6500);}
 function change(next){setDraft(previous=>typeof next==='function'?next(previous):next);setPreviewVisible(true);setError('');}
 const saved=editingId ? items.find(item=>item.id===editingId) : null,dirty=!saved||['title','message','time','kind','countdownMinutes','style','color','duration','sound','imageData','imageFit','scheduleType','weekdays','dates'].some(key=>JSON.stringify(draft[key])!==JSON.stringify(saved[key]));
 async function commit(next,message){if(loadFailed.current){setError('Reload your saved notifications before saving changes.');return false;}setBusy(true);setError('');try{const result=await saveNotifications(next);storage.current=result;setItems(result);announce(message);return true;}catch(err){setError(err.message);return false;}finally{setBusy(false);}}
 async function save(){
  if(busy)return;
  const validation=validateDraft(draft);if(validation){setError(validation);return;}
  unlockSound();
  const nextDraft={...draft,id:editingId||crypto.randomUUID(),title:draft.title.trim(),message:draft.message.trim(),enabled:saved ? saved.enabled : true};
  const next=editingId ? storage.current.map(item=>item.id===editingId?nextDraft:item) : [...storage.current,nextDraft];
  const message=nextDraft.enabled ? `${editingId?'Changes saved':'Notification added'}. Scheduled for ${formatTime(draft.time)} · ${scheduleLabel(draft)}.` : 'Changes saved. This schedule is paused.';
  if(await commit(next,message)){if(editingId)setDraft(nextDraft);else newNotification();}
 }
 async function show(){const validation=validateDraft(draft);if(validation){setError(validation);return;}unlockSound();setError('');runner.show(draft);if(!document.fullscreenElement&&document.documentElement.requestFullscreen){try{await document.documentElement.requestFullscreen();}catch{announce('The alert fills this browser window. Open the website in a separate tab to allow full-screen viewing.');}}}
 async function enterMode(){unlockSound();setMode(true);if(document.documentElement.requestFullscreen){try{await document.documentElement.requestFullscreen();}catch{announce('Notification mode is ready in this browser window.');}}}
 async function exitMode(){runner.clear();setStaffTab('notifications');setMode(false);if(document.fullscreenElement)await document.exitFullscreen().catch(()=>{});}
 async function toggle(id,enabled){if(busy)return;await commit(storage.current.map(item=>item.id===id?{...item,enabled}:item),enabled?'Schedule enabled. Keep this website open.':'Schedule paused.');}
 async function remove(id){if(await commit(storage.current.filter(item=>item.id!==id),'Notification removed.'))if(editingId===id)newNotification();}
 function newNotification(){setStaffTab('notifications');setEditingId(null);setDraft(freshDraft());setPreviewVisible(true);setError('');requestAnimationFrame(()=>document.getElementById('title')?.focus());}
 function duplicate(item){setEditingId(null);setDraft({...item,id:crypto.randomUUID(),enabled:false,lastFired:undefined,weekdays:[...(item.weekdays||[])],dates:[...(item.dates||[])]});setPreviewVisible(true);setError('');announce('Copied to a new draft. Choose Save & schedule to add it.');requestAnimationFrame(()=>document.getElementById('title')?.focus());}
 function edit(item){setEditingId(item.id);setDraft({...item});setPreviewVisible(true);setError('');requestAnimationFrame(()=>document.getElementById('title')?.focus());}
 const theme = displayTheme.appearance.theme;
 const motionPaused = bubblesPaused || !!runner.active;
 const scene = monthlySceneProps(theme, motionPaused);
 return <>
  <header className="app-header" inert={mode} hidden={mode}><div className="brand"><DeploymentLogo className="deployment-logo"/><span className="brand-name">Vibes-R-Us</span><span className="brand-description">Full-screen notifications</span></div><div className="header-actions"><button className="mode-button" onClick={enterMode}><Maximize2 size={17}/>Notification mode</button><button className="outline-button new-button" onClick={newNotification} disabled={busy}><Plus size={17}/>New notification</button></div></header>
  <nav className="staff-tabs" aria-label="Manage sections" hidden={mode}><button aria-pressed={staffTab==='notifications'} onClick={()=>setStaffTab('notifications')}>Notifications</button><button aria-pressed={staffTab==='sheet'} onClick={()=>setStaffTab('sheet')}>Queue Sheet</button></nav>
  {!mode&&staffTab==='sheet'&&<main className="staff-sheet-workspace"><QueueSelector value={queueId} onChange={setQueueId}/><QueueSheet key={queueId} queueId={queueId} queue={printerQueue}/><PrinterStatusEditor queue={printerQueue}/></main>}
  <main className="workspace" inert={mode||staffTab!=='notifications'} hidden={mode||staffTab!=='notifications'}><Editor draft={draft} onChange={change} onSave={save} onShow={show} onError={setError} error={error} busy={busy} dirty={dirty} editing={!!editingId}/><div className="preview-column">
   <DisplayThemeSettings settings={displayTheme}/>
   <IdleMessageSettings settings={idleMessage}/>
   <QueueSelector value={queueId} onChange={setQueueId}/><QueueSettings key={queueId} queueId={queueId} onSaved={printerQueue.refresh}/>
   <section className="preview-panel panel" aria-labelledby="preview-title"><div className="preview-heading"><h2 id="preview-title">Live preview</h2><span><Maximize2 size={16}/>Full screen</span></div><div className="screen-preview">{previewVisible?<Notification notification={draft} preview onDismiss={()=>setPreviewVisible(false)}/>:<div className="preview-paused"><Monitor size={36}/><p>Notification dismissed.</p><button className="outline-button" onClick={()=>setPreviewVisible(true)}><RotateCcw size={16}/>Replay preview</button></div>}</div><div className="preview-caption"><h3>A full-screen moment, just for you.</h3><p>Your message or image, filling the screen.</p></div></section>
   <ScheduleList items={items} selectedId={editingId} onEdit={edit} onDuplicate={duplicate} onToggle={toggle} onDelete={remove} busy={busy}/>
   <PrinterStatusEditor queue={printerQueue}/>
   <div className="website-guidance"><Clock3 size={20}/><div><p>Keep this website open for scheduled alerts.</p><span>Notification mode fills your display. Alerts cannot appear over other apps or while this page is closed.</span></div>{loadFailed.current&&<button className="outline-button" onClick={reload}>Retry loading</button>}</div>
  </div></main>
  <div className={`status-message ${status?'visible':''}`} role="status" aria-live="polite">{status&&<><CheckCircle2 size={19}/><span>{status}</span><button aria-label="Dismiss status" onClick={()=>setStatus('')}><X size={17}/></button></>}</div>
  {mode&&<section className={`notification-mode theme-${theme}${scene.className}`} style={scene.style} role="dialog" aria-modal="true" aria-label="Notification mode"><div className="queue-app-header"><div className="queue-brand"><DeploymentLogo className="mode-logo"/><span className="queue-app-name">Vibes-R-Us</span></div><div className="queue-header-actions"><QueueSelector value={displayQueueId} onChange={setDisplayQueueId} allowBoth/><button className="bubble-motion-button" aria-label={bubblesPaused?'Resume background motion':'Pause background motion'} title={bubblesPaused?'Resume background motion':'Pause background motion'} onClick={()=>setBubblesPaused(value=>!value)}>{bubblesPaused?<CirclePlay size={20}/>:<CirclePause size={20}/>}</button><button className="queue-manage-button outline-button" onClick={exitMode}>Manage</button><button className="primary-button" onClick={enterMode}><Maximize2 size={17}/>{fullScreen?'Full screen on':'Full screen'}</button></div></div><MonthlyThemeScene theme={theme}/><PrinterDisplays queues={{rolando:rolandoQueue,bambu:bambuQueue}} queueId={displayQueueId} idleMessage={idleMessage.message} bubblesPaused={motionPaused}><MonthlyThemeFlourishes theme={theme}/>{displayTheme.appearance.theme==='christmas'&&<ChristmasDecorations snow={displayTheme.appearance.snow} paused={bubblesPaused||!!runner.active}/>}{displayTheme.appearance.theme==='halloween'&&<HalloweenDecorations/>}</PrinterDisplays><MonthlyThemeTrim theme={theme}/><NextReminder items={items} fired={runner.fired} loading={busy} failed={loadFailed.current}/></section>}
  <dialog ref={overlayDialog} className="browser-overlay" aria-label="Full-screen notification" onCancel={event=>{event.preventDefault();runner.dismiss();}}>{runner.active&&<Notification key={runner.active.popupKey} notification={runner.active} onDismiss={runner.dismiss}/>}</dialog>
 </>;
}
