// DEMO / TEST DATA ONLY. Opaque demo tokens never enter Supabase Auth.
// Fixed endpoint; no production data client, arbitrary table or RPC names.
export const DEMO_EMAIL = 'appreview@blacklabel1.com';
const URL = 'https://xopcttkrmjvwdddawdaa.supabase.co/functions/v1/black-label-demo';
export const DEMO_ACTIONS = ['snapshot','reset','send_message','respond_gig','clock','preference','sign_out'] as const;
export type DemoAction = typeof DEMO_ACTIONS[number];
export type DemoMessage = {id:string; channel:string; sender:string; body:string; created_at:string};
export type DemoSnapshot = {
  ok:true; classification:string; session_id:string; expires_at:string;
  state:{clocked_in?:boolean; messages?:DemoMessage[]; preferences?:Record<string,boolean>; punches?:{action:string;at:string}[]};
  people:{id:string;name:string;role:string;department:string}[];
  clients:{id:string;name:string;contact_email:string;status:string}[];
  events:{id:string;title:string;description:string;starts_at:string;ends_at:string;location:string;event_type:string}[];
  tasks:{id:number;title:string;description:string;status:string;priority:string;due_date:string;department:string}[];
  gigs:{id:string;title:string;location_name:string;starts_at:string;assignment_status:string;response:string|null;pay_cents:number}[];
  messages:DemoMessage[];
  inventory:{id:string;sku:string;title:string;variant:string;stock:number;price_cents:number;entity_name:string}[];
};
export class DemoError extends Error { constructor(public status:number, message:string){super(message);}}
async function request(body:Record<string,unknown>,token?:string):Promise<Record<string,unknown>> {
  const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),15000);
  try {
    const result=await fetch(URL,{method:'POST',headers:{'Content-Type':'application/json',...(token?{'x-demo-session':token}:{})},body:JSON.stringify(body),signal:controller.signal});
    const value=await result.json();
    if(!result.ok||value?.ok!==true)throw new DemoError(result.status,result.status===401?'Invalid credentials or expired demo session.':result.status===503?'Demo workspace is not enabled or temporarily unavailable.':'That demo action could not be completed.');
    return value;
  } catch(e){if(e instanceof DemoError)throw e;throw new DemoError(503,'Demo workspace is temporarily unavailable.');}
  finally{clearTimeout(timer);}
}
export async function demoLogin(password:string):Promise<string>{
  const result=await request({action:'login',email:DEMO_EMAIL,password});
  if(typeof result.token!=='string'||!/^[0-9a-f]{64}$/.test(result.token))throw new DemoError(503,'Invalid demo session response.');
  return result.token;
}
export async function demoAction(token:string,action:DemoAction,payload:Record<string,unknown>={}):Promise<DemoSnapshot|null>{
  if(!/^[0-9a-f]{64}$/.test(token)||!DEMO_ACTIONS.includes(action))throw new DemoError(401,'Invalid demo session.');
  const result=await request({action,payload},token);
  if(action==='sign_out')return null;
  if(typeof result.classification!=='string'||!result.classification.startsWith('DEMO / TEST DATA ONLY')||!result.state||!['people','clients','events','tasks','gigs','messages','inventory'].every(k=>Array.isArray(result[k])))throw new DemoError(503,'Unexpected demo response.');
  return result as unknown as DemoSnapshot;
}
