import React,{useRef,useState} from 'react';
import {Button,Text,TextInput,View} from 'react-native';
import {StripeTerminalProvider,useStripeTerminal} from '@stripe/stripe-terminal-react-native';
import {useBackend} from '../lib/BackendContext';

const physicalReader = process.env.EXPO_PUBLIC_TERMINAL_PHYSICAL_TEST === '1';
const readerLabel = physicalReader ? 'iPhone reader' : 'simulated reader';

type TerminalResult={id?:string;secret?:string;location?:string;clientSecret?:string;status?:string};
type Request=(body:Record<string,unknown>)=>Promise<TerminalResult>;
function Checkout({request,location,newOrder}:{request:Request;location:React.RefObject<string>;newOrder:()=>Promise<string>}) {
 const terminal=useStripeTerminal();
 const [amount,setAmount]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const order=useRef<{id:string;cents:number}|null>(null);
 const lock=useRef(false);
 async function run(task:()=>Promise<void>){
  if(lock.current)return;lock.current=true;setBusy(true);
  try{await task();}catch(e){setMessage(e instanceof Error?e.message:'Terminal operation failed.');}
  finally{lock.current=false;setBusy(false);}
 }
 async function discover(){
  const init=await terminal.initialize();if(init.error)throw Error(init.error.message);
  const result=await terminal.discoverReaders({discoveryMethod:'tapToPay',simulated:!physicalReader});
  if(result.error)throw Error(result.error.message);
 }
 async function connect(){
  const reader=terminal.discoveredReaders[0];if(!reader)throw Error('Discover a reader first.');
  if(!location.current){const setup=await request({action:'token'});if(!setup.location)throw Error('Terminal location unavailable.');location.current=setup.location;}
  const r=await terminal.connectReader({reader,discoveryMethod:'tapToPay',locationId:location.current,merchantDisplayName:'Black Label'});
  if(r.error)throw Error(r.error.message);setMessage(readerLabel+' connected in Stripe test mode.');
 }
 async function pay(){
  if(!/^\d{1,6}(\.\d{1,2})?$/.test(amount))throw Error('Enter an amount in dollars and cents.');
  const cents=Math.round(Number(amount)*100);if(cents<50)throw Error('Minimum test amount is $0.50.');
  if(!order.current)order.current={id:await newOrder(),cents};
  const intent=await request({action:'quick-charge',order:order.current.id,cents:order.current.cents});
  if(!intent.id||!intent.clientSecret)throw Error('Payment could not be prepared.');
  if(intent.status!=='succeeded'){
   const found=await terminal.retrievePaymentIntent(intent.clientSecret);
   if(found.error||!found.paymentIntent)throw Error(found.error?.message||'Intent unavailable.');
   const result=await terminal.processPaymentIntent({paymentIntent:found.paymentIntent});
   if(result.error)throw Error(result.error.message);
  }
  const confirmed=await request({action:'status',intent:intent.id});
  if(confirmed.status!=='succeeded')throw Error('Payment unconfirmed. Retry to check.');
  setMessage('Sandbox payment confirmed.');order.current=null;setAmount('');
 }
 return <View style={{gap:10}}><Text style={{color:'white'}}>Tap to Pay · {readerLabel} · test mode</Text>
 {!terminal.connectedReader && <><Button title={'Discover '+readerLabel} disabled={busy || terminal.discoveredReaders.length>0} onPress={()=>void run(discover)}/>
 <Button title="Connect reader" disabled={busy||!terminal.discoveredReaders.length} onPress={()=>void run(connect)}/></>}
 <TextInput accessibilityLabel="Test amount in dollars" keyboardType="decimal-pad" editable={!busy&&!order.current} placeholder="0.00" placeholderTextColor="#aaa" style={{color:'white'}} value={amount} onChangeText={setAmount}/>
 <Button title="Run test charge" disabled={busy||!terminal.connectedReader} onPress={()=>void run(pay)}/>
 <Text accessibilityLiveRegion="polite" style={{color:'white'}}>{message}</Text></View>;
}
export default function TerminalSandbox(){
 const {client}=useBackend();const location=useRef('');
 async function request(body:Record<string,unknown>){
  if(!client)throw Error('Sign in required.');
  const r=await client.functions.invoke('connect-terminal',{body});
  if(r.error)throw Error('Terminal service unavailable. Check sandbox setup and POS access.');
  return r.data as TerminalResult;
 }
 async function newOrder(){if(!client)throw Error('Sign in required.');const r=await client.rpc('pos_new_order_id');if(r.error)throw Error(r.error.message);return r.data as string;}
 return <StripeTerminalProvider localeConfig={{type:"cardLanguagePreferenceIfAvailable"}} tokenProvider={async()=>{const r=await request({action:'token'});if(!r.secret||!r.location)throw Error('Terminal setup required.');location.current=r.location;return r.secret;}}>
 <Checkout request={request} location={location} newOrder={newOrder}/></StripeTerminalProvider>;
}
