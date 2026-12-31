import {createClient} from 'npm:@supabase/supabase-js@2';
const json=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
Deno.serve(async req=>{
 if(req.method!=='POST')return json({error:'POST required'},405);
 const auth=req.headers.get('Authorization')||'';
 const client=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_ANON_KEY')!,{global:{headers:{Authorization:auth}},auth:{persistSession:false}});
 const user=await client.auth.getUser();
 if(user.error||!user.data.user)return json({error:'Sign in required'},401);
 const [cap,apps]=await Promise.all([client.rpc('current_user_has_capability',{p_capability:'financial'}),client.rpc('connect_my_apps')]);
 if(cap.data!==true||!Array.isArray(apps.data)||!apps.data.some(a=>a.destination==='pos'))return json({error:'POS access required'},403);
 const key=Deno.env.get('CONNECT_TERMINAL_LIVE_KEY')||'';
 const location=Deno.env.get('CONNECT_TERMINAL_LIVE_LOCATION')||'';
 const employees=(Deno.env.get('CONNECT_TERMINAL_LIVE_OPERATORS')||'').split(',').map(s=>s.trim());
 if(!employees.includes(user.data.user.id))return json({error:'Live checkout disabled'},403);
 if(!/^(sk|rk)_live_/.test(key)||!/^tml_[A-Za-z0-9]+$/.test(location))return json({error:'Live checkout unavailable'},503);
 try{
 const body=await req.json();const fields=new URLSearchParams();let path='';let method='POST';
 const headers:Record<string,string>={Authorization:'Bearer '+key,'Content-Type':'application/x-www-form-urlencoded'};
 if(body.action==='token'){path='terminal/connection_tokens';fields.set('location',location);}
 else if(body.action==='quick-charge'){
 if(!Number.isSafeInteger(body.cents)||body.cents<50||body.cents>99999999||!(/^[0-9a-f-]{36}$/i).test(body.order||''))return json({error:'Invalid order'},400);
 if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(body.order))return json({error:'Invalid order'},400);
 fields.set('description','Black Label Connect • Tap to Pay');
 fields.set('metadata[location]',location);
 path='payment_intents';fields.set('currency','usd');fields.set('amount',String(body.cents));fields.set('payment_method_types[]','card_present');fields.set('capture_method','automatic');fields.set('metadata[employee]',user.data.user.id);fields.set('metadata[channel]','connect_terminal_live');fields.set('metadata[order]',body.order);headers['Idempotency-Key']='connect-live-'+user.data.user.id+'-'+body.order;
 }else if(body.action==='status'&&/^pi_[A-Za-z0-9]+$/.test(body.intent||'')){path='payment_intents/'+body.intent;method='GET';}
 else return json({error:'Unknown terminal operation'},400);
 const response=await fetch('https://api.stripe.com/v1/'+path,{method,headers,body:method==='POST'?fields:undefined});
 const data=await response.json();if(!response.ok)return json({error:'Stripe live request failed',code:data.error?.code},422);
 if(body.action==='token')return json({secret:data.secret,location});
 if(data.livemode!==true||data.currency!=="usd"||data.metadata?.location!==location||data.metadata?.order!==body.order||data.metadata?.employee!==user.data.user.id||data.metadata?.channel!=='connect_terminal_live')return json({error:'Unknown payment'},404);
 if(data.status==='succeeded' && data.amount_received!==data.amount)return json({error:'Verify captured total'},409);
 let receipt:string|undefined;
 if(data.status==='succeeded' && /^ch_[A-Za-z0-9]+$/.test(data.latest_charge)){
   const charge=await fetch('https://api.stripe.com/v1/charges/'+data.latest_charge,{headers}).catch(()=>null);
   if(charge?.ok){
     const c=await charge.json();
     if(c.payment_intent===data.id && c.livemode===true && c.paid && c.refunded===false && c.receipt_url?.startsWith('https://pay.stripe.com/'))receipt=c.receipt_url;
     if(c.amount_refunded>0)return json({id:data.id,status:'refunded',cents:data.amount});
   }
 }
 return json({receipt,id:data.id,status:data.status,cents:data.amount,clientSecret:body.action==='quick-charge'?data.client_secret:undefined});
 }catch{return json({error:'Terminal service unavailable'},503);}
});