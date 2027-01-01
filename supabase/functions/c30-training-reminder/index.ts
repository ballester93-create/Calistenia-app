import webpush from 'npm:web-push@3.6.7';

type Keys = {publicKey: string; privateKey: string};

type Device = {
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth_secret: string;
  training_day: string;
};

const subject = 'https://ballester93-create.github.io/Calistenia-app/';
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
const rest = `${Deno.env.get('SUPABASE_URL')}/rest/v1/`;
let cachedKeys: Keys | null = null;

function trustedPushEndpoint(endpoint: string) {
  try {
    const url = new URL(endpoint);
    const host = url.hostname;
    return url.protocol === 'https:' && !url.port && !url.username && !url.password
      && (host === 'fcm.googleapis.com' || host.endsWith('.push.apple.com')
        || host.endsWith('.push.services.mozilla.com') || host.endsWith('.notify.windows.com'));
  } catch {
    return false;
  }
}

async function database(path: string, method: string, data?: object) {
  const response = await fetch(rest+path,{
    method, headers:{apikey:serviceKey!,Authorization:`Bearer ${serviceKey}`,'Content-Type':'application/json'},
    body:data ? JSON.stringify(data) : undefined, redirect:'error', signal:AbortSignal.timeout(6000)
  });
  if (!response.ok) throw new Response(null,{status:response.status === 401 || response.status === 403 ? 403 : 502});
  return response;
}

async function vapidKeys(): Promise<Keys> {
  if (cachedKeys) return cachedKeys;
  const path = 'rpc/c30_reminder_vapid';
  const stored = await (await database(path,'POST',{})).json();
  const keys = stored ?? await (await database(path,'POST',{p_keys:webpush.generateVAPIDKeys()})).json();
  cachedKeys = keys;
  return keys;
}

async function send(device: Device, keys: Keys) {
  const query = new URLSearchParams({user_id:`eq.${device.user_id}`,endpoint:`eq.${device.endpoint}`});
  const path = `c30_reminder_devices?${query}`;
  if (!trustedPushEndpoint(device.endpoint)) {
    await database(path,'DELETE');
    return 'removed';
  }

  const subscription = {endpoint:device.endpoint,keys:{auth:device.auth_secret,p256dh:device.p256dh}};
  const request = webpush.generateRequestDetails(subscription,null,{vapidDetails:{...keys,subject},TTL:900,topic:'c30-training'});
  const response = await fetch(request.endpoint,{
    method:request.method,headers:request.headers,redirect:'error',signal:AbortSignal.timeout(8000)
  });
  if (response.status === 404 || response.status === 410) {
    await database(path,'DELETE');
    return 'removed';
  }
  if (!response.ok) return 'failed';
  await database(path,'PATCH',{last_sent_on:device.training_day});
  return 'sent';
}

Deno.serve(async req => {
  try {
    if (!serviceKey) return new Response(null,{status:503});
    if (req.method === 'GET') {
      const {publicKey} = await vapidKeys();
      return Response.json({publicKey},{headers:{'Access-Control-Allow-Origin':'*'}});
    }
    if (req.method !== 'POST') return new Response(null,{status:405});
    const secret = req.headers.get('x-c30-reminder-secret');
    if (!secret || !/^[a-f0-9]{64}$/.test(secret)) return new Response(null,{status:401});
    const response = await database('rpc/c30_claim_training_reminders','POST',{p_secret:secret});
    const devices: Device[] = await response.json();
    if (!devices.length) return Response.json({sent:0,failed:0});
    const keys = await vapidKeys();
    const results = await Promise.allSettled(devices.map(device => send(device,keys)));
    const sent = results.filter(result=>result.status === 'fulfilled' && result.value === 'sent').length;
    const failed = results.filter(result=>result.status === 'rejected' || result.value === 'failed').length;
    return Response.json({sent,failed},{status:failed ? 502 : 200});
  } catch (error) {
    return error instanceof Response ? error : new Response(null,{status:502});
  }
});
