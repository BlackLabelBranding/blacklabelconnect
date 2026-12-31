import AsyncStorage from '@react-native-async-storage/async-storage';
import {Share} from 'react-native';
import React,{useEffect,useRef,useState} from 'react';
import {Button,Text,TextInput,View} from 'react-native';
import {StripeTerminalProvider,useStripeTerminal} from '@stripe/stripe-terminal-react-native';
import {useBackend} from '../lib/BackendContext';

const live=process.env.EXPO_PUBLIC_TERMINAL_LIVE==='1';
const physicalReader = live || process.env.EXPO_PUBLIC_TERMINAL_PHYSICAL_TEST === '1';
const readerLabel = physicalReader ? 'iPhone reader' : 'simulated reader';

type TerminalResult={receipt?:string;cents?:number;id?:string;secret?:string;location?:string;clientSecret?:string;status?:string};
type Request=(body:Record<string,unknown>)=>Promise<TerminalResult>;
function Checkout({request,location,newOrder,employee}:{employee:string;request:Request;location:React.RefObject<string>;newOrder:()=>Promise<string>}) {
 const terminal=useStripeTerminal();
 const [amount,setAmount]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 type Pending={id:string;cents:number;intent?:string;started:number};
 const key='connect-tap-'+(live?'live:':'test:')+employee;
 const [pending,setPending]=useState<Pending|null>(null);
 const [receipt,setReceipt]=useState('');
 const [ready,setReady]=useState(false);
 useEffect(()=>{
  let active=true;
  AsyncStorage.getItem(key).then(raw=>{
   if(!active)return;
   if(raw){
    const saved:Pending=JSON.parse(raw);
    if(!saved.id||!Number.isSafeInteger(saved.cents)||!saved.started)throw Error();
    setPending(saved);setAmount((saved.cents/100).toFixed(2));
    setMessage('Unfinished payment. Check status before another tap.');
   }
   setReady(true);
  }).catch(()=>setMessage('Could not verify pending payments. Check Stripe before proceeding.'));
  return ()=>{active=false;};
 },[key]);
 async function save(record:Pending){
  await AsyncStorage.setItem(key,JSON.stringify(record));setPending(record);
 }
 const lock=useRef(false);
 async function run(task:()=>Promise<void>){
  if(lock.current)return;lock.current=true;setBusy(true);
  try{await task();}catch(e){setMessage(e instanceof Error?e.message:'Terminal operation failed.');}
  finally{lock.current=false;setBusy(false);}
 }
 async function discover(){
  setMessage('Preparing Tap to Pay on iPhone. Please wait…');
  const init=await terminal.initialize();if(init.error)throw Error(init.error.message);
  const result=await terminal.discoverReaders({discoveryMethod:'tapToPay',simulated:!physicalReader});
  if(result.error)throw Error(result.error.message);
  setMessage('Choose Connect reader to continue setup.');
 }
 async function connect(){
  setMessage('Configuring reader. Payments are unavailable until ready. Only authorized representatives may accept Apple terms.');
  const reader=terminal.discoveredReaders[0];if(!reader)throw Error('Discover a reader first.');
  if(!location.current){const setup=await request({action:'token'});if(!setup.location)throw Error('Terminal location unavailable.');location.current=setup.location;}
  const r=await terminal.connectReader({reader,discoveryMethod:'tapToPay',locationId:location.current,merchantDisplayName:'Black Label'});
  if(r.error)throw Error(r.error.message);setMessage(readerLabel+(live?' connected for live payments.':' connected in Stripe test mode.'));
 }
 async function pay(checkOnly=false){
  if(!ready)return;
  if(!/^\d{1,6}(\.\d{1,2})?$/.test(amount))throw Error('Enter an amount in dollars and cents.');
  const cents=Math.round(Number(amount)*100);
  if(cents<50)throw Error('Minimum amount is $0.50.');
  setReceipt('');setMessage('Checking payment…');
  let row:Pending=pending||{id:await newOrder(),cents,started:Date.now()};
  if(row.cents!==cents)throw Error('Verify the original total.');
  if(!pending)await save(row);
  if(!row.intent){
   if(Date.now()-row.started>20*3600000)throw Error('Old attempt. Reconcile in Stripe before continuing.');
   const result=await request({action:'quick-charge',order:row.id,cents});
   if(!result.id||result.cents!==cents)throw Error('Verify the original payment.');
   row={...row,intent:result.id};await save(row);
  }
  const status=()=>request({action:'status',order:row.id,intent:row.intent});
  let state=await status();
  if(state.id!==row.intent||state.cents!==cents)throw Error('Payment mismatch. Check Stripe.');
  if(!checkOnly&&(state.status==='requires_payment_method'||state.status==='requires_confirmation')){
   if(Date.now()-row.started>20*3600000)throw Error('Check Stripe before continuing an old payment.');
   const intent=await request({action:'quick-charge',order:row.id,cents});
   if(!intent.clientSecret||intent.id!==row.intent)throw Error('Payment changed. Check Stripe.');
   const found=await terminal.retrievePaymentIntent(intent.clientSecret);
   if(found.error||!found.paymentIntent)throw Error(found.error?.message||'Intent unavailable.');
   setMessage('Processing payment…');
   const result=await terminal.processPaymentIntent({paymentIntent:found.paymentIntent});
   if(result.error)setMessage(result.error.message);
   state=await status();
  }
  if(state.id!==row.intent||state.cents!==cents)throw Error('Verify payment in Stripe.');
  if(state.status==='requires_confirmation'){setMessage('Confirmation interrupted. Resume this payment with the same amount.');return;}
  if(state.status==='requires_payment_method'){setMessage('Payment method required. Retry the same amount or cancel in Stripe.');return;}
  if(!['succeeded','canceled','refunded'].includes(state.status||''))throw Error('Payment pending. Check status only. Do not charge again.');
  await AsyncStorage.removeItem(key);
  setMessage(state.status==='succeeded'?(live?'Paid':'Test confirmed')+' $'+(cents/100).toFixed(2)+' · '+row.intent:'Payment '+state.status);
  setReceipt(state.receipt||'');setPending(null);setAmount('');
 }
 return <View style={{gap:10}}><Text style={{color:'white'}}>Tap to Pay · {readerLabel} · {live?'LIVE · USD':'test mode'}</Text>
 <Text style={{color:'white'}}>Only an authorized representative can accept Apple’s terms. Contact your administrator for setup. Confirm the amount, then hold the card or wallet near the top of the iPhone until the result appears.</Text>
 {!terminal.connectedReader && <><Button title={'Discover '+readerLabel} disabled={busy || terminal.discoveredReaders.length>0} onPress={()=>void run(discover)}/>
 <Button title="Connect reader and review terms if prompted" disabled={busy||!terminal.discoveredReaders.length} onPress={()=>void run(connect)}/></>}
 <TextInput accessibilityLabel="Amount in dollars" keyboardType="decimal-pad" editable={ready&&!busy&&!pending} placeholder="0.00" placeholderTextColor="#aaa" style={{color:'white'}} value={amount} onChangeText={setAmount}/>
 <Button title={live?'Tap to Pay on iPhone · $'+(amount||'0.00'):'Run test charge'} disabled={!ready||busy||!terminal.connectedReader} onPress={()=>void run(()=>pay())}/>
 {pending&&<Button title="Check payment status" disabled={busy} onPress={()=>void run(()=>pay(true))}/>}
 {!!receipt&&<Button title="Share receipt" onPress={()=>void Share.share({url:receipt})}/>}
 <Text accessibilityLiveRegion="polite" style={{color:'white'}}>{message}</Text></View>;
}
export default function TerminalSandbox({employee}:{employee:string}){
 const {client}=useBackend();const location=useRef('');
 async function request(body:Record<string,unknown>){
  if(!client)throw Error('Sign in required.');
  const r=await client.functions.invoke(live?'connect-terminal-live':'connect-terminal',{body});
  if(r.error)throw Error('Terminal service unavailable. Check POS access and payment status before retrying.');
  return r.data as TerminalResult;
 }
 async function newOrder(){if(!client)throw Error('Sign in required.');const r=await client.rpc('pos_new_order_id');if(r.error)throw Error(r.error.message);return r.data as string;}
 return <StripeTerminalProvider localeConfig={{type:"cardLanguagePreferenceIfAvailable"}} tokenProvider={async()=>{const r=await request({action:'token'});if(!r.secret||!r.location)throw Error('Terminal setup required.');location.current=r.location;return r.secret;}}>
 <Checkout key={employee} employee={employee} request={request} location={location} newOrder={newOrder}/></StripeTerminalProvider>;
}
