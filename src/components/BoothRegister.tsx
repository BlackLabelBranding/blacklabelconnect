import MerchFunds from './MerchFunds';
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
const artistColors:Record<string,string> = {
 'klincher':colors.red, 'clincher':colors.red, 'josh holland band':colors.blue,
 'josh holland':colors.blue, 'black vinyl':colors.violet, 'hawt mess':colors.green,
 'black label branding':colors.amber, 'black label entertainment':colors.soft,
};
function BoothCard({booth,onPress}:{booth:Booth;onPress:()=>void}){
 const {entity,event,location}=booth;
 const accent=artistColors[entity.trim().toLowerCase()]??colors.muted;
 const initials=entity.trim().split(/\s+/).slice(0,2).map(word=>word[0]).join('').toUpperCase();
 return <Pressable accessibilityRole="button" accessibilityLabel={[entity,event,location].join(', ')}
  onPress={onPress} style={({pressed})=>({flexDirection:'row',alignItems:'center',gap:14,padding:16,
   backgroundColor:colors.surfaceRaised,borderRadius:14,borderLeftWidth:5,borderLeftColor:accent,opacity:pressed ? 0.75 : 1})}>
  <View style={{width:46,height:46,borderRadius:12,alignItems:'center',justifyContent:'center',backgroundColor:accent}}>
   <Text style={{color:colors.canvas,fontSize:20,fontWeight:'800'}}>{initials}</Text>
  </View>
  <View style={{flex:1,gap:3}}>
   <Text style={{color:accent,fontWeight:'800'}}>{entity}</Text>
   <Text style={{color:colors.text,fontSize:18,fontWeight:'700'}}>{event}</Text>
   <Text style={{color:colors.soft}}>{location}</Text>
  </View>
 </Pressable>;
}
function Button({label,run,disabled=false}:{label:string;run:()=>void;disabled?:boolean}){
 return <Pressable accessibilityRole="button" disabled={disabled} onPress={run} style={{padding:14,minHeight:48,backgroundColor:colors.surfaceRaised,borderRadius:8,opacity:disabled?0.5:1}}><Text style={{color:colors.text,fontWeight:'700'}}>{label}</Text></Pressable>;
}
export default function BoothRegister({employee,onBack}:{employee:string;onBack:()=>void}){
 const {client}=useBackend();
 const [quick,setQuick]=useState(true);
 const [booths,setBooths]=useState<Booth[]>([]),[booth,setBooth]=useState<Booth|null>(null),[products,setProducts]=useState<BoothProduct[]>([]);
 const [catalogState,setCatalogState]=useState<'loading'|'ready'|'error'>('loading');
 const [order,setOrder]=useState<Order|null>(null),[pending,setPending]=useState(false),[busy,setBusy]=useState(false),[ready,setReady]=useState(false);
 const [message,setMessage]=useState(''),[revision,refresh]=useState(0);
 const lock=useRef(false);
 const key='pos-pending-cash:'+employee;
 useEffect(()=>{let active=true;
   async function load(){
    try{
     const saved=await AsyncStorage.getItem(key);
     if(active && saved){setQuick(false);setOrder(JSON.parse(saved) as Order);setPending(true);}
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
   setCatalogState('loading');
   async function loadCatalog(){
    if(!client || !booth)return;
    try{
     const result=await client.rpc('pos_booth_catalog',{p_booth:booth.id});
     if(result.error || !Array.isArray(result.data))throw Error();
     if(active){setProducts(result.data as BoothProduct[]);setCatalogState('ready');}
    }catch{if(active)setCatalogState('error');}
   }
   void loadCatalog();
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
 const navigation=(locked:boolean)=><View style={{gap:8}}>
  <Pressable accessibilityRole="button" disabled={locked} onPress={onBack} style={{minHeight:44,justifyContent:'center'}}><Text style={{color:colors.soft}}>‹ Home</Text></Pressable>
  <Text style={{color:colors.text,fontSize:28,fontWeight:'800'}}>Point of sale</Text>
  <View style={{flexDirection:'row',gap:6}}>{['Quick Charge','Merch Booth'].map((label,index)=>{
   const selected=quick===(index===0);
   return <Pressable key={label} accessibilityRole="tab" accessibilityState={{selected,disabled:locked}} disabled={locked} onPress={()=>setQuick(index===0)} style={{flex:1,minHeight:52,alignItems:'center',justifyContent:'center',borderRadius:14,backgroundColor:selected?colors.amber:colors.surfaceRaised}}><Text style={{fontWeight:'800',color:selected?'#14110B':colors.text}}>{label}</Text></Pressable>;
  })}</View>
 </View>;
 if(quick)return <QuickCharge employee={employee} navigation={navigation}/>;
 return <View style={{flex:1,padding:16,gap:12,backgroundColor:colors.canvas}}>
 {navigation(busy || !!order)}
 {booth && <Text style={{color:colors.text,fontSize:20,fontWeight:'700'}}>{booth.entity} · {booth.event}</Text>}
 {!!message && <Text accessibilityLiveRegion="polite" style={{color:colors.amber}}>{message}</Text>}
 {order?<><Text style={{fontSize:24,color:colors.text}}>Cash total · ${(order.total/100).toFixed(2)}</Text>
 <Button label={pending?'Retry / verify cash sale':'Confirm cash received'} run={()=>void confirm()} disabled={busy}/>
 {!pending && <Button label="Cancel checkout" run={()=>setOrder(null)} disabled={busy}/>}</>:booth?<>
 <Button label="Choose another booth" run={()=>setBooth(null)} disabled={busy}/>
 {catalogState==='loading'?<Text accessibilityLiveRegion="polite" style={{color:colors.soft}}>Loading booth stock…</Text>:
 catalogState==='error'?<><Text accessibilityLiveRegion="polite" style={{color:colors.soft}}>Couldn’t load stock for this booth.</Text><Button label="Retry stock lookup" run={()=>refresh(n=>n+1)}/></>:
 products.length===0?<Text style={{color:colors.soft}}>No priced stock loaded for this booth.</Text>:<MerchCart key={booth.id+revision} products={products} onReview={lines=>void review(lines)}/>}</>:
 <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{gap:10}}>
 <MerchFunds/>
 {(process.env.EXPO_PUBLIC_TERMINAL_SANDBOX==='1'||process.env.EXPO_PUBLIC_TERMINAL_LIVE==='1') && <TerminalSandbox key={employee} employee={employee}/>}
 
 <Text style={{color:colors.text,fontWeight:'700'}}>Choose your show</Text>
 {booths.map(b=><BoothCard key={b.id} booth={b} onPress={()=>{setMessage('');setCatalogState('loading');setBooth(b);}}/>)}
 {ready && !booths.length && <Text style={{color:colors.soft}}>No booths available. Ask your manager to check Booth setup and your assignment in Hub.</Text>}
 </ScrollView>}</View>;
}
