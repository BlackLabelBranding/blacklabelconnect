import React,{useEffect,useRef,useState} from 'react';
import {Pressable,ScrollView,Text,View} from 'react-native';
import QuickCharge from './QuickCharge';
import TerminalSandbox from './TerminalSandbox';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {useBackend} from '../lib/BackendContext';
import MerchCart,{type BoothProduct,type CartLine} from './MerchCart';
import {colors} from '../theme';

type Booth={id:string;event:string;entity:string;location:string};
type Order={id:string;booth:string;lines:CartLine[];total:number};
function Button({label,run,disabled=false}:{label:string;run:()=>void;disabled?:boolean}){
 return <Pressable accessibilityRole="button" disabled={disabled} onPress={run} style={{padding:14,minHeight:48,backgroundColor:colors.surfaceRaised,borderRadius:8,opacity:disabled?0.5:1}}><Text style={{color:colors.text,fontWeight:'700'}}>{label}</Text></Pressable>;
}
export default function BoothRegister({employee,onBack}:{employee:string;onBack:()=>void}){
 const {client}=useBackend();
 const [quick,setQuick]=useState(false);
 const [booths,setBooths]=useState<Booth[]>([]),[booth,setBooth]=useState<Booth|null>(null),[products,setProducts]=useState<BoothProduct[]>([]);
 const [order,setOrder]=useState<Order|null>(null),[pending,setPending]=useState(false),[busy,setBusy]=useState(false),[ready,setReady]=useState(false);
 const [message,setMessage]=useState(''),[revision,refresh]=useState(0);
 const lock=useRef(false);
 const key='pos-pending-cash:'+employee;
 useEffect(()=>{let active=true;
   async function load(){
    try{
     const saved=await AsyncStorage.getItem(key);
     if(active && saved){setOrder(JSON.parse(saved) as Order);setPending(true);}
     if(!client)throw Error('Sign in to use POS.');
     const r=await client.rpc('pos_event_booths');if(r.error)throw r.error;
     if(active){setBooths(r.data as Booth[]);setReady(true);}
    }catch{if(active)setMessage('Could not load the register. Reopen POS to retry.');}
   }
   void load();return()=>{active=false;};
 },[client,key]);
 useEffect(()=>{let active=true;
   if(!booth || !client)return;
   setProducts([]);
   void client.rpc('pos_booth_catalog',{p_booth:booth.id}).then(r=>{if(!active)return;if(r.error)setMessage(r.error.message);else setProducts(r.data as BoothProduct[]);});
   return()=>{active=false;};
 },[client,booth,revision]);
 async function review(lines:CartLine[]){
  if(!client||!booth||lock.current)return;
  lock.current=true;setBusy(true);
  try{
   const variants=products.flatMap(p=>p.variants);
   const total=lines.reduce((sum,l)=>{const v=variants.find(v=>v.id===l.variantId);if(!v)throw Error('Refresh this booth.');return sum+v.priceCents*l.quantity;},0);
   const r=await client.rpc('pos_new_order_id');if(r.error)throw r.error;
   setOrder({id:r.data as string,booth:booth.id,lines,total});setMessage('');
  }catch{setMessage('Could not prepare checkout. Try again.');}finally{lock.current=false;setBusy(false);}
 }
 async function confirm(){
  if(!client||!order||lock.current)return;
  lock.current=true;setBusy(true);
  try{
   await AsyncStorage.setItem(key,JSON.stringify(order));setPending(true);
   const r=await client.rpc('pos_cash_checkout',{p_order:order.id,p_booth:order.booth,p_lines:order.lines,p_total:order.total});
   if(r.error){
    if(['P0001','42501','23514','23503'].includes(r.error.code)){
      await AsyncStorage.removeItem(key);setPending(false);setOrder(null);refresh(n=>n+1);setMessage(r.error.message);return;
    }
    throw r.error;
   }
   await AsyncStorage.removeItem(key);setOrder(null);setPending(false);refresh(n=>n+1);
   setMessage('Cash sale recorded · $'+(Number(r.data)/100).toFixed(2));
  }catch{setMessage('Sale unconfirmed. Retry this order to check its status.');}
  finally{lock.current=false;setBusy(false);}
 }
 if(quick)return <QuickCharge employee={employee} onBack={()=>setQuick(false)}/>;
 return <View style={{flex:1,padding:16,gap:10,backgroundColor:colors.canvas}}>
 <Button label="Back to Home" run={onBack} disabled={busy}/>
 <Text style={{color:colors.text,fontSize:24,fontWeight:'800'}}>{booth?booth.entity+' · '+booth.event:'Point of sale'}</Text>
 {!!message && <Text accessibilityLiveRegion="polite" style={{color:colors.amber}}>{message}</Text>}
 {order?<><Text style={{fontSize:24,color:colors.text}}>Cash total · ${(order.total/100).toFixed(2)}</Text>
 <Button label={pending?'Retry / verify cash sale':'Confirm cash received'} run={()=>void confirm()} disabled={busy}/>
 {!pending && <Button label="Cancel checkout" run={()=>setOrder(null)} disabled={busy}/>}</>:booth?<>
 <Button label="Choose another booth" run={()=>setBooth(null)} disabled={busy}/>
 {products.length===0?<Text style={{color:colors.soft}}>No priced stock loaded for this booth.</Text>:<MerchCart key={booth.id+revision} products={products} onReview={lines=>void review(lines)}/>}</>:
 <ScrollView contentContainerStyle={{gap:10}}>
 {process.env.EXPO_PUBLIC_TERMINAL_SANDBOX==='1' && <TerminalSandbox/>}
 <Button label="Quick Charge" disabled={!ready} run={()=>setQuick(true)}/>
 <Text style={{color:colors.text,fontWeight:'700'}}>Merch Booth</Text>
 {booths.map(b=><Button key={b.id} label={b.event+' · '+b.entity+' · '+b.location} run={()=>{setMessage('');setBooth(b);}}/>)}
 {ready && !booths.length && <Text style={{color:colors.soft}}>No booths available for your account.</Text>}
 </ScrollView>}</View>;
}
