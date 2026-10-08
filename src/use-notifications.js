import { isScheduledOccurrence } from '../shared/schedule.js';
import { useEffect,useRef,useState,useCallback } from 'react';
import { claimNotification, occurrenceAt } from './state';
let audio;
export function unlockSound(){try{audio ||= new (window.AudioContext||window.webkitAudioContext)();audio.resume().catch(()=>{});}catch{/* Silent mode when sound is unavailable. */}}
function playSound(){if(!audio||audio.state!=='running')return;const oscillator=audio.createOscillator(),gain=audio.createGain();oscillator.type='sine';oscillator.frequency.setValueAtTime(880,audio.currentTime);gain.gain.setValueAtTime(.1,audio.currentTime);gain.gain.exponentialRampToValueAtTime(.001,audio.currentTime+.35);oscillator.connect(gain);gain.connect(audio.destination);oscillator.start();oscillator.stop(audio.currentTime+.35);}
export function useNotifications(items,onError){
 const [active,setActive]=useState(null),queue=useRef([]),activeRef=useRef(null),currentItems=useRef(items),seen=useRef(new Map()),pending=useRef(new Set()),mounted=useRef(true);
 currentItems.current=items;
 const display=useCallback(item=>{const popup=item?{...item,popupKey:crypto.randomUUID()}:null;activeRef.current=popup;setActive(popup);if(popup?.sound)playSound();},[]);
 const enqueue=useCallback(item=>{if(activeRef.current)queue.current.push({...item});else display(item);},[display]);
 const dismiss=useCallback(()=>display(queue.current.shift()||null),[display]);
 const clear=useCallback(()=>{queue.current=[];display(null);},[display]);
 const show=useCallback(item=>{queue.current=[];display({...item});},[display]);
 useEffect(()=>{mounted.current=true;async function tick(){const occurrence=occurrenceAt(new Date());
   for(const item of currentItems.current){const key=`${item.id}:${occurrence}`;if(!isScheduledOccurrence(item,occurrence)||item.lastFired===occurrence||seen.current.get(key)>Date.now()||pending.current.has(key))continue;
    pending.current.add(key);
    try{const claimed=await claimNotification(item.id,occurrence);seen.current.set(key,Date.now()+24*60*60*1000);if(claimed&&mounted.current){if(activeRef.current)queue.current.push({...item});else display({...item});}}
    catch(error){seen.current.set(key,Date.now()+10000);if(mounted.current)onError(error.message);}finally{pending.current.delete(key);}
   }
  }const interval=setInterval(tick,1000);const wake=()=>tick();document.addEventListener('visibilitychange',wake);return()=>{mounted.current=false;clearInterval(interval);document.removeEventListener('visibilitychange',wake);};},[display,onError]);
 useEffect(()=>{if(!active?.duration)return;const timeout=setTimeout(dismiss,active.duration*1000);return()=>clearTimeout(timeout);},[active,dismiss]);
 return {active,dismiss,clear,show,enqueue};
}
