const base64url=/^[A-Za-z0-9_-]+$/;

export function pushEndpoint(value){
  if(typeof value!=='string'||value.length>2048) return '';
  try {
    const url=new URL(value);
    const host=url.hostname;
    const provider=host==='fcm.googleapis.com'||host==='updates.push.services.mozilla.com'
      ||host.endsWith('.push.apple.com')||host.endsWith('.notify.windows.com');
    if(!provider||url.protocol!=='https:'||url.port||url.username||url.password||url.hash||url.pathname==='/') return '';
    return url.href;
  } catch { return ''; }
}

export function subscriptionKeys(keys){
  const pair=typeof keys?.p256dh==='string'&&keys.p256dh.length===87&&base64url.test(keys.p256dh);
  const auth=typeof keys?.auth==='string'&&keys.auth.length===22&&base64url.test(keys.auth);
  return pair&&auth?{p256dh:keys.p256dh,auth:keys.auth}:null;
}

export const familyNotice={body:'Auf eurer Familienliste gibt es neue Artikel.'};
export const testNotice={body:'Push-Mitteilungen funktionieren auf diesem Gerät.',test:true};

export async function deliver(webpush,device,notice,vapid,subject,send=fetch){
  const endpoint=pushEndpoint(device.endpoint);
  const keys=subscriptionKeys({p256dh:device.p256dh,auth:device.auth_secret});
  if(!endpoint||!keys) return 'expired';
  try {
    const request=webpush.generateRequestDetails({endpoint,keys},JSON.stringify(notice),{
      vapidDetails:{subject,publicKey:vapid.publicKey,privateKey:vapid.privateKey},
      TTL:600,urgency:'normal',topic:notice.test?'wochenkorb-test':'wochenkorb-list'
    });
    const response=await send(request.endpoint,{
      method:'POST',headers:request.headers,body:request.body,redirect:'error',signal:AbortSignal.timeout(8000)
    });
    await response.body?.cancel().catch(()=>{});
    if(response.ok) return 'sent';
    if(response.status===404||response.status===410) return 'expired';
  }catch { /* The lease makes transient failures eligible for a retry. */ }
  return 'retry';
}
