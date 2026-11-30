import * as db from './data.js';

const ownerKey='wk:push-owner';
const owner=()=>localStorage.getItem(ownerKey);
const isIos=()=>/iPhone|iPad|iPod/.test(navigator.userAgent)||
  (navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);

export function pushAvailability(){
  if(isIos()&&!navigator.standalone&&!matchMedia('(display-mode: standalone)').matches){
    return 'Füge Wochenkorb in Safari über „Teilen“ zum Home-Bildschirm hinzu und öffne die App dort. Push ist ab iOS 16.4 verfügbar.';
  }
  if(!('serviceWorker' in navigator)||!('PushManager' in window)||!('Notification' in window)){
    return 'Dieser Browser unterstützt keine Push-Mitteilungen für Wochenkorb.';
  }
  if(!db.familyId()) return 'Tritt zuerst einer Familie bei, um Mitteilungen zur gemeinsamen Einkaufsliste zu erhalten.';
  return '';
}

function applicationKey(value){
  if(!/^[A-Za-z0-9_-]{87}$/.test(value)) throw Error('Der Schlüssel für Push konnte nicht geladen werden.');
  const padded=value+'=';
  return Uint8Array.from(atob(padded.replace(/-/g,'+').replace(/_/g,'/')),character=>character.charCodeAt(0));
}

export async function readPushSettings(){
  const unavailable=pushAvailability();
  if(unavailable) return {unavailable};
  const registration=await navigator.serviceWorker.getRegistration();
  if(!registration?.active) throw Error('Die App wird noch vorbereitet. Öffne die Mitteilungen gleich noch einmal.');
  const subscription=await registration.pushManager.getSubscription();
  const user=db.me()?.id;
  const enabled=Boolean(subscription&&owner()===user);
  const otherAccount=Boolean(subscription&&owner()!==user);
  const blocked=Notification.permission==='denied';
  const key=enabled||blocked||otherAccount?null:applicationKey((await db.pushRequest('config')).publicKey);
  return {registration,subscription,user,enabled,otherAccount,blocked,key};
}

export async function enablePush(view){
  if(!view?.key||db.me()?.id!==view.user) throw Error('Öffne die Mitteilungen für dein aktuelles Konto erneut.');
  // subscribe runs directly in the click handler, before any network request.
  const subscription=await view.registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:view.key});
  try {
    if(db.me()?.id!==view.user) throw Error('Das Konto wurde gewechselt.');
    await db.pushRequest('enable',subscription.toJSON());
    if(db.me()?.id!==view.user) throw Error('Das Konto wurde gewechselt.');
    localStorage.setItem(ownerKey,view.user);
  }catch(error){
    await subscription.unsubscribe().catch(()=>{});
    throw error;
  }
}

export async function disablePush(subscription,registered=true){
  if(!subscription){localStorage.removeItem(ownerKey);return;}
  const disableServer=registered
    ?db.pushRequest('disable',{endpoint:subscription.endpoint}).then(()=>true).catch(()=>false)
    :Promise.resolve(false);
  const disableBrowser=subscription.unsubscribe().then(removed=>removed||
    navigator.serviceWorker.getRegistration().then(registration=>registration?.pushManager.getSubscription()).then(current=>!current)
  ).catch(()=>false);
  const [unlinked,unsubscribed]=await Promise.all([disableServer,disableBrowser]);
  if(!unlinked&&!unsubscribed) throw Error('Push konnte gerade nicht ausgeschaltet werden. Prüfe deine Verbindung oder die Mitteilungen in den Systemeinstellungen.');
  localStorage.removeItem(ownerKey);
}

export async function disablePushOnLogout(){
  if(owner()!==db.me()?.id||!('serviceWorker' in navigator)) return;
  const registration=await navigator.serviceWorker.getRegistration();
  if(registration?.pushManager) await disablePush(await registration.pushManager.getSubscription());
}

export async function sendPushTest(view){
  if(!view?.enabled||db.me()?.id!==view.user) throw Error('Öffne die Mitteilungen für dein aktuelles Konto erneut.');
  await db.pushRequest('test',{endpoint:view.subscription.endpoint});
}
