import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {deliver,familyNotice,pushEndpoint,subscriptionKeys} from '../supabase/functions/web-push/delivery.mjs';

const endpoint='https://web.push.apple.com/push-identifier';
const keys={p256dh:'B'+'x'.repeat(86),auth:'y'.repeat(22)};
const device={endpoint,p256dh:keys.p256dh,auth_secret:keys.auth};

test('Push akzeptiert HTTPS-Endpunkte der Anbieter und vollständige Browser-Schlüssel',()=>{
  assert.equal(pushEndpoint(endpoint),endpoint);
  assert.equal(pushEndpoint('https://fcm.googleapis.com/fcm/send/browser'), 'https://fcm.googleapis.com/fcm/send/browser');
  for(const invalid of ['http://web.push.apple.com/key','https://web.push.apple.com.example.org/key',
    'https://user@web.push.apple.com/key','https://fcm.googleapis.com:444/key','https://127.0.0.1/push','https://web.push.apple.com/']){
    assert.equal(pushEndpoint(invalid),'');
  }
  assert.deepEqual(subscriptionKeys(keys),keys);
  assert.equal(subscriptionKeys({...keys,auth:'unsicher'}),null);
});

test('Push nutzt denselben Titel für neue Artikel, folgt keinen Weiterleitungen und unterscheidet Zustellfehler',async()=>{
  const webpush={generateRequestDetails(subscription,message,options){
    assert.equal(subscription.endpoint,endpoint);
    assert.deepEqual(JSON.parse(message),familyNotice);
    assert.equal(options.topic,'wochenkorb-list');
    return {endpoint,headers:{},body:new Uint8Array([0])};
  }};
  for(const [status,result] of [[201,'sent'],[410,'expired'],[429,'retry'],[503,'retry']]){
    assert.equal(await deliver(webpush,device,familyNotice,{},'https://example.test/',async(url,request)=>{
      assert.equal(url,endpoint);
      assert.equal(request.redirect,'error');
      return new Response(null,{status});
    }),result);
  }
});

test('Der Service Worker zeigt einen allgemeinen Hinweis und öffnet die Familienliste',async()=>{
  const listeners={};
  const calls=[];
  const scope='https://example.test/wochenkorb/';
  const client={
    url:scope+'#plan',
    async navigate(url){calls.push(url);return this;},
    async focus(){calls.push('focused');}
  };
  runInNewContext(readFileSync(new URL('../app/sw.js',import.meta.url),'utf8'),{
    URL,self:{
      addEventListener(name,handler){listeners[name]=handler;},
      registration:{
        scope,
        async showNotification(title,details){calls.push(title,details.body,details.tag);}
      },
      clients:{async matchAll(){return [client];}}
    }
  });
  let pending;
  const waitUntil=value=>{pending=value;};
  listeners.push({waitUntil,data:{json:()=>({body:'Private Detailangabe'})}});
  await pending;
  assert.deepEqual(calls,['Wochenkorb',familyNotice.body,'wochenkorb-family']);
  listeners.notificationclick({waitUntil,notification:{close:()=>calls.push('closed')}});
  await pending;
  assert.deepEqual(calls.slice(3),['closed',scope+'#einkauf?familie=1','focused']);
});
