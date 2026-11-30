import React,{useEffect,useRef,useState} from 'react';
import {Image,Pressable,ScrollView,StyleSheet,Text,TextInput,View} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {Package,PackagePlus,PackageMinus,ClipboardCheck,ArrowLeftRight,Truck,PackageCheck,ChevronRight} from 'lucide-react-native';
import {useBackend} from '../lib/BackendContext';
import {colors} from '../theme';
import {recordedQuantity,matchesCatalogQuery} from '../inventoryStock';

type Location={id:string;name:string};
type Item={id:string;name:string;sku:string;color:string|null;size:string|null;balances:Record<string,number>;merchandise_photo_url?:string|null};
type Stock={items:Item[];locations:Location[]};
type Booth={id:string;event:string;location:string;location_id:string;date?:string|null};
type Mode='menu'|'receive'|'subtract'|'pack'|'count'|'transfer'|'closeout';
type Deduction='consume'|'damage'|'missing'|'count_loss';
type Line={item:string;quantity:number};
type Move={type:'move';id:string;entity:string;kind:'receive'|Deduction;item:string;location:string;quantity:number;reason:string;label:string};
type Pack={type:'pack';id:string;entity:string;booth:string;source:string;lines:Line[];label:string};
type CountSnapshot=Record<string,{quantity:number|null;revision:number}>;
type OperationRow={item:string;expected?:number|null;counted?:number;quantity?:number;revision?:number};
type Operation={type:'operation';id:string;entity:string;kind:'count'|'transfer'|'closeout';source:string;destination:string|null;booth:string|null;reason:string;rows:OperationRow[];label:string};
type Receipt=Move|Pack|Operation;
const labelFor=(i:Item)=>[i.name,i.color,i.size].filter(Boolean).join(' · ');
const whole=(value:string)=>/^\d+$/.test(value.trim())&&Number.isSafeInteger(Number(value))&&Number(value)<=2147483647;
const errorMessage=(e:unknown)=>typeof e==='object'&&e!==null&&'message' in e?String(e.message):'Could not confirm the operation.';
const cards=[
 {key:'catalog',name:'View inventory',desc:'Products, photos and stock',icon:Package,tone:colors.blue},
 {key:'receive',name:'Receive stock',desc:'Record incoming merchandise',icon:PackagePlus,tone:colors.green},
 {key:'subtract',name:'Adjust / deduct',desc:'Damage, missing or internal use',icon:PackageMinus,tone:colors.red},
 {key:'count',name:'Physical count',desc:'Verify actual stock',icon:ClipboardCheck,tone:colors.amber},
 {key:'transfer',name:'Transfer stock',desc:'Move merchandise between locations',icon:ArrowLeftRight,tone:colors.violet},
 {key:'pack',name:'Pack for show',desc:'Allocate merchandise to a booth',icon:Truck,tone:colors.amber},
 {key:'closeout',name:'Close out show',desc:'Count, return and close event stock',icon:PackageCheck,tone:colors.green},
] as const;

function Action({label,onPress,disabled=false,primary=false}:{label:string;onPress:()=>void;disabled?:boolean;primary?:boolean}){
 return <Pressable accessibilityRole="button" accessibilityState={{disabled}} disabled={disabled} onPress={onPress} style={[s.button,primary&&s.primary,disabled&&{opacity:.4}]}><Text style={{fontWeight:'800',color:primary?colors.canvas:colors.text}}>{label}</Text></Pressable>;
}
function Choices({label,options,value,onChange}:{label:string;options:Location[];value:string;onChange:(v:string)=>void}){
 return <View style={{gap:6}}><Text style={s.label}>{label}</Text>{!options.length&&<Text style={s.muted}>No eligible options. Check setup in Hub.</Text>}
 <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:8}} keyboardShouldPersistTaps="handled">
 {options.map(o=><Pressable key={o.id} accessibilityRole="button" accessibilityState={{selected:value===o.id}} onPress={()=>onChange(o.id)} style={[s.choice,value===o.id&&s.selected]}><Text style={{color:value===o.id?colors.canvas:colors.text,fontWeight:'700'}}>{o.name}</Text></Pressable>)}
 </ScrollView></View>;
}
function ItemRow({item,children}:{item:Item;children?:React.ReactNode}){
 const [failed,setFailed]=useState(false);
 return <View style={s.item}>{item.merchandise_photo_url&&!failed?<Image source={{uri:item.merchandise_photo_url}} style={s.photo} resizeMode="contain" onError={()=>setFailed(true)}/>:<View style={s.photo}><Package color={colors.muted} size={24}/></View>}<View style={{flex:1,minWidth:0,gap:4}}><Text style={s.label}>{labelFor(item)}</Text><Text style={s.muted}>{item.sku}</Text>{children}</View></View>;
}

export default function InventoryOperations({entity,stock,onCatalog,onSaved}:{entity:string;stock:Stock;onCatalog:()=>void;onSaved:(message:string)=>void}){
 const {client}=useBackend();
 const [mode,setMode]=useState<Mode>('menu');
 const [location,setLocation]=useState(''),[itemId,setItem]=useState(''),[query,setQuery]=useState(''),[quantity,setQuantity]=useState(''),[reason,setReason]=useState('');
 const [kind,setKind]=useState<Deduction>('consume');
 const [destination,setDestination]=useState('');
 const [capabilities,setCapabilities]=useState(false);
 const [snapshot,setSnapshot]=useState<{location:string;rows:CountSnapshot}|null>(null);
 const [snapshotLoading,setSnapshotLoading]=useState(false);
 const [snapshotRevision,reloadSnapshot]=useState(0);
 const [booths,setBooths]=useState<Booth[]>([]),[boothId,setBooth]=useState(''),[draft,setDraft]=useState<Record<string,string>>({});
 const [receipt,setReceipt]=useState<Receipt|null>(null),[pending,setPending]=useState(false);
 const [storageKey,setStorageKey]=useState(''),[ready,setReady]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const lock=useRef(false);
 useEffect(()=>{let active=true;
  async function init(){
   try{
    if(!client)throw Error('Sign in to manage inventory.');
    const {data,error}=await client.auth.getUser();if(error||!data.user)throw Error('Sign in to manage inventory.');
    const key='inventory-pending-v1:'+data.user.id+':'+entity;
    const raw=await AsyncStorage.getItem(key);
    if(!active)return;
    if(raw){const saved=JSON.parse(raw) as Receipt;if(saved.entity!==entity||!saved.id||!['move','pack','operation'].includes(saved.type))throw Error('Pending receipt needs administrator review.');setReceipt(saved);setPending(true);}
    setStorageKey(key);setReady(true);
    const cap=await client.rpc('inventory_operation_capabilities');if(active)setCapabilities(!cap.error&&cap.data?.version===2&&cap.data?.count===true&&cap.data?.transfer===true&&cap.data?.closeout===true);
   }catch(e){if(active)setMessage(errorMessage(e));}
  }
  void init();return()=>{active=false;};
 },[client,entity]);
 useEffect(()=>{let active=true;if((mode!=='pack'&&mode!=='closeout')||!client)return;
  void client.rpc('inventory_pack_booths',{p_entity:entity}).then(r=>{if(!active)return;if(r.error)setMessage(r.error.message);else setBooths((r.data??[]) as Booth[]);}).catch(e=>{if(active)setMessage(errorMessage(e));});
  return()=>{active=false;};
 },[client,entity,mode]);
 useEffect(()=>{let active=true;
  setSnapshot(null);setSnapshotLoading(false);
  if(!client||!capabilities||!location||(mode!=='count'&&mode!=='closeout'))return;
  setSnapshotLoading(true);setDraft({});setMessage('');
  void client.rpc('inventory_operation_snapshot',{p_entity:entity,p_location:location}).then(r=>{
   if(!active)return;
   if(r.error)throw r.error;
   if(!r.data||typeof r.data!=='object'||Array.isArray(r.data))throw Error('Invalid inventory snapshot.');
   setSnapshot({location,rows:r.data as CountSnapshot});
  }).catch(e=>{if(active)setMessage(errorMessage(e));}).finally(()=>{if(active)setSnapshotLoading(false);});
  return()=>{active=false;};
 },[client,capabilities,entity,location,mode,snapshotRevision]);
 const countSnapshot=snapshot?.location===location?snapshot.rows:null;
 const item=stock.items.find(i=>i.id===itemId);
 const booth=booths.find(b=>b.id===boothId);
 const current=item?recordedQuantity(item.balances,location):null;
 const matching=stock.items.filter(i=>matchesCatalogQuery([i.name,i.sku,i.color,i.size],query));
 const packable=stock.items.filter(i=>(recordedQuantity(i.balances,location)??0)>0);
 const packLines=packable.filter(i=>(Number(draft[i.id]??'0'))>0).map(i=>({item:i.id,quantity:Number(draft[i.id])}));
 const packValid=packable.every(i=>{const v=draft[i.id]??'';return !v.trim()||(whole(v)&&Number(v)<=(recordedQuantity(i.balances,location)??0));});
 const total=packLines.reduce((n,l)=>n+l.quantity,0);
 const countedRows=stock.items.filter(i=>!!(draft[i.id]??'').trim()&&!!countSnapshot?.[i.id]).map(i=>({item:i.id,expected:countSnapshot?.[i.id]?.quantity??null,revision:countSnapshot?.[i.id]?.revision,counted:Number(draft[i.id])}));
 const countedValid=!!countSnapshot&&stock.items.every(i=>!!countSnapshot[i.id]&&(!(draft[i.id]??'').trim()||whole(draft[i.id]??'')));
 const missingCloseout=Object.entries(countSnapshot??{}).filter(([id,v])=>(v.quantity??0)>0&&!(draft[id]??'').trim()).length;
 function choose(next:Mode){setSnapshot(null);setDestination('');setMode(next);setLocation('');setItem('');setQuery('');setQuantity('');setReason('');setBooth('');setDraft({});setMessage('');}
 async function prepare(){
  if(!client||!ready||lock.current||receipt)return;
  lock.current=true;setBusy(true);setMessage('');
  try{
   const loc=stock.locations.find(l=>l.id===location);
   if(!loc)throw Error('Choose a stock location.');
   let next:Omit<Move,'id'>|Omit<Pack,'id'>|Omit<Operation,'id'>;
   if(mode==='pack'){
    if(!booth||booth.location_id===location||!packValid||!packLines.length)throw Error('Choose a booth and valid quantities.');
    next={type:'pack',entity,booth:booth.id,source:location,lines:packLines,label:'Pack '+total+' units · '+loc.name+' → '+booth.event+' · '+booth.location};
   }else if(mode==='count'||mode==='transfer'||mode==='closeout'){
    if(!capabilities)throw Error('Inventory backend upgrade is not available.');
    if(!reason.trim())throw Error('Enter a reason or reference.');
    if(mode!=='count'&&(!stock.locations.some(l=>l.id===destination)||destination===location))throw Error('Choose a different destination.');
    if(mode==='transfer'&&(!packValid||!packLines.length))throw Error('Enter valid transfer quantities.');
    if(mode!=='transfer'&&(!countSnapshot||!countedValid||(!countedRows.length&&mode==='count')))throw Error('Enter actual whole counts.');
    if(mode==='closeout'&&(!booth||booth.location_id!==location||missingCloseout))throw Error('Count every variant with recorded stock.');
    next={type:'operation',entity,kind:mode,source:location,destination:mode==='count'?null:destination,booth:mode==='closeout'?boothId:null,reason:reason.trim(),rows:mode==='transfer'?packLines:countedRows,label:(mode==='count'?'Physical count':mode==='transfer'?'Transfer '+total+' units':'Close out '+booth?.event)+' · '+loc.name+(mode==='count'?'':' → '+stock.locations.find(l=>l.id===destination)?.name)};
   }else{
    if(mode!=='receive'&&mode!=='subtract')return;
    if(!item||!whole(quantity)||Number(quantity)<=0||!reason.trim())throw Error('Choose a product, whole quantity and reason.');
    if(mode==='subtract'&&(current===null||Number(quantity)>current))throw Error('Deduction exceeds recorded stock.');
    next={type:'move',entity,kind:mode==='receive'?'receive':kind,item:item.id,location,quantity:Number(quantity),reason:reason.trim(),label:(mode==='receive'?'Receive ':'Deduct ')+quantity+' × '+labelFor(item)+' · '+loc.name};
   }
   const r=await client.rpc('pos_new_order_id');if(r.error||typeof r.data!=='string')throw Error('Could not prepare a request. Try again.');
   setReceipt({...next,id:r.data});
  }catch(e){setMessage(errorMessage(e));}finally{lock.current=false;setBusy(false);}
 }
 async function confirm(){
  if(!client||!receipt||!ready||!storageKey||lock.current)return;
  lock.current=true;setBusy(true);setMessage('');
  try{
   // Persist the exact request before sending it; retries reuse the same ledger ID.
   await AsyncStorage.setItem(storageKey,JSON.stringify(receipt));setPending(true);
   const r=receipt.type==='move'?await client.rpc('inventory_entity_move',{p_entity:receipt.entity,p_kind:receipt.kind,p_request:receipt.id,p_item:receipt.item,p_location:receipt.location,p_quantity:receipt.quantity,p_reason:receipt.reason}):receipt.type==='pack'?await client.rpc('inventory_pack_show',{p_id:receipt.id,p_entity:receipt.entity,p_booth:receipt.booth,p_source:receipt.source,p_lines:receipt.lines}):await client.rpc('inventory_operation_commit',{p_id:receipt.id,p_entity:receipt.entity,p_kind:receipt.kind,p_source:receipt.source,p_destination:receipt.destination,p_booth:receipt.booth,p_reason:receipt.reason,p_rows:receipt.rows});
   if(r.error){
    // Only unlock a first attempt after an explicit database rejection. A retry
    // may follow a previously committed request, so retain its reference.
    if(!pending && ['P0001','42501','23514','23503','22P02','22003'].includes(r.error.code)){
      await AsyncStorage.removeItem(storageKey);setPending(false);setReceipt(null);
      if(receipt.type==='operation'&&receipt.kind!=='transfer'&&r.error.message.includes('Stock changed')){setSnapshot(null);setDraft({});reloadSnapshot(n=>n+1);}
    }
    throw r.error;
   }
   if(r.data!==receipt.id)throw Error('Unexpected receipt; confirm the ledger in Hub.');
   await AsyncStorage.removeItem(storageKey);
   setReceipt(null);setPending(false);choose('menu');onSaved('Inventory movement recorded successfully.');
  }catch(e){setMessage(errorMessage(e)+' If a request remains pending, retry it or ask an administrator to verify its reference in Hub.');}
  finally{lock.current=false;setBusy(false);}
 }
 if(receipt)return <ScrollView contentContainerStyle={s.body}><Text style={s.heading}>{pending?'Pending inventory request':'Review inventory movement'}</Text>
  <Text style={s.label}>{receipt.label}</Text>
  <Text selectable style={s.muted}>Request reference: {receipt.id}</Text>
  {receipt.type==='move'?<Text style={s.muted}>Reason: {receipt.reason}</Text>:receipt.type==='operation'?<><Text style={s.muted}>Reason: {receipt.reason}</Text>{receipt.rows.map(l=><View key={l.item} style={s.line}><Text style={[s.label,{flex:1}]}>{stock.items.find(i=>i.id===l.item)?.sku??l.item}</Text><Text style={s.label}>{receipt.kind==='transfer'?l.quantity:(l.expected??'Uncounted')+' → '+l.counted}</Text></View>)}{receipt.kind==='closeout'&&<Text style={s.notice}>Confirm only after sales have stopped. This returns counted stock and disables the booth register.</Text>}</>:receipt.lines.map(l=><View key={l.item} style={s.line}><Text style={[s.label,{flex:1}]}>{stock.items.find(i=>i.id===l.item)?.sku??l.item}</Text><Text style={s.label}>{l.quantity}</Text></View>)}
  <Text style={s.muted}>{pending?'Retry checks the same request. It does not create another movement.':'This records a real stock movement in Black Label Hub. Confirm only after checking quantities and locations.'}</Text>
  <Action label={busy?'Saving…':pending?'Retry / verify request':'Confirm movement'} onPress={()=>void confirm()} disabled={busy||!ready} primary/>
  {!pending&&<Action label="Edit details" onPress={()=>setReceipt(null)} disabled={busy}/>}
  {!!message&&<Text accessibilityLiveRegion="polite" style={s.notice}>{message}</Text>}
 </ScrollView>;
 if(!ready)return <View style={s.body}><Text style={s.muted}>{message||'Checking inventory permissions and pending requests…'}</Text><Action label="View inventory" onPress={onCatalog}/></View>;
 if(mode==='menu')return <ScrollView contentContainerStyle={s.body}><Text style={s.heading}>Inventory management</Text><Text style={s.muted}>Choose an action. Stock updates use the shared Hub ledger.</Text>
  <View style={s.grid}>{cards.map(c=>{const enabled=capabilities||['catalog','receive','subtract','pack'].includes(c.key);const Icon=c.icon;return <Pressable key={c.key} accessibilityRole="button" accessibilityState={{disabled:!enabled}} disabled={!enabled} onPress={()=>c.key==='catalog'?onCatalog():choose(c.key as Mode)} style={[s.card,!enabled&&{opacity:.55}]}><Icon color={c.tone} size={30}/><Text style={s.label}>{c.name}</Text><Text style={s.muted}>{enabled?c.desc:'Backend upgrade required'}</Text></Pressable>;})}</View>
 </ScrollView>;
 return <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">
  <Action label="‹ Inventory actions" onPress={()=>choose('menu')} disabled={busy}/>
  <Text style={s.heading}>{mode==='receive'?'Receive stock':mode==='subtract'?'Adjust / deduct stock':mode==='count'?'Physical count':mode==='transfer'?'Transfer stock':mode==='closeout'?'Close out show':'Pack for show'}</Text>
  {(mode==='pack'||mode==='closeout')&&<Choices label={mode==='pack'?'Destination event / booth':'Event booth to close'} options={booths.map(b=>({id:b.id,name:b.event+' · '+b.location}))} value={boothId} onChange={id=>{setBooth(id);setLocation(mode==='closeout'?(booths.find(b=>b.id===id)?.location_id??''):'');setDestination('');setDraft({});}}/>}
  {mode==='closeout'?<Text style={s.muted}>Booth location: {booth?.location??'Choose event'}</Text>:<Choices label={mode==='pack'||mode==='transfer'?'Source location':'Stock location'} options={stock.locations.filter(l=>mode!=='pack'||(!!booth&&l.id!==booth.location_id))} value={location} onChange={id=>{setLocation(id);setDestination('');setDraft({});}}/>}
  {(mode==='transfer'||mode==='closeout')&&<Choices label="Return / destination location" options={stock.locations.filter(l=>l.id!==location)} value={destination} onChange={setDestination}/>}
  {(mode==='count'||mode==='closeout')?!!location&&<>
   <Text style={s.muted}>{mode==='closeout'?'Stop sales before counting. Count every variant with recorded stock; enter any unexpected stock as well.':'Enter the actual number of units. Blank leaves a variant unchanged; zero records a verified zero.'}</Text>
   <TextInput value={query} onChangeText={setQuery} placeholder="Search product or SKU" placeholderTextColor={colors.muted} accessibilityLabel="Search count list" style={s.input}/>
   {!countSnapshot&&<Text style={s.muted}>{snapshotLoading?'Loading verified stock snapshot…':'Snapshot unavailable. Reload before counting.'}</Text>}
   <Action label="Reload snapshot and clear counts" disabled={snapshotLoading||busy} onPress={()=>{setSnapshot(null);setDraft({});reloadSnapshot(n=>n+1);}}/>
   {countSnapshot&&matching.map(i=><ItemRow key={i.id} item={i}><Text style={s.muted}>Recorded: {countSnapshot[i.id]?.quantity??'Uncounted'}</Text><TextInput value={draft[i.id]??''} onChangeText={v=>setDraft(prev=>({...prev,[i.id]:v}))} keyboardType="number-pad" placeholder="Actual count" placeholderTextColor={colors.muted} accessibilityLabel={'Count '+i.sku} style={s.input}/></ItemRow>)}
   <Text style={s.muted}>{countedRows.length} variants counted{mode==='closeout'?' · '+missingCloseout+' required counts remaining':''}</Text>
   <TextInput value={reason} onChangeText={setReason} placeholder="Count / closeout reference" placeholderTextColor={colors.muted} style={s.input}/>
   <Action label={mode==='count'?'Review physical count':'Review show closeout'} primary disabled={busy||snapshotLoading||!countedValid||!reason.trim()||(mode==='count'?!countedRows.length:!destination||!!missingCloseout)} onPress={()=>void prepare()}/>
  </>:(mode==='pack'||mode==='transfer')?!!location&&(mode==='transfer'?!!destination:!!booth)&&<>
   <View style={s.line}><Text style={[s.label,{flex:1}]}>{total} units selected</Text><Action label={mode==='transfer'?'Transfer all':'Pack all'} onPress={()=>setDraft(Object.fromEntries(packable.map(i=>[i.id,String(recordedQuantity(i.balances,location)??0)])))}/><Action label="Clear" onPress={()=>setDraft({})}/></View>
   {!packable.length&&<Text style={s.muted}>No recorded stock at this source.</Text>}
   {packable.map(i=><ItemRow key={i.id} item={i}><Text style={s.muted}>{recordedQuantity(i.balances,location)} on hand</Text><TextInput value={draft[i.id]??''} onChangeText={v=>setDraft(prev=>({...prev,[i.id]:v}))} keyboardType="number-pad" placeholder="0 · exclude" placeholderTextColor={colors.muted} accessibilityLabel={(mode==='transfer'?'Transfer ':'Pack ')+i.sku} style={s.input}/></ItemRow>)}
   {mode==='transfer'&&<TextInput value={reason} onChangeText={setReason} placeholder="Transfer reference" placeholderTextColor={colors.muted} style={s.input}/>}
   <Action label={mode==='transfer'?'Review transfer':'Review packing list'} primary disabled={busy||!packValid||!packLines.length||(mode==='transfer'&&!reason.trim())} onPress={()=>void prepare()}/>
  </>:<>
   <Text style={s.label}>Product / size</Text>
   {item?<ItemRow key={item.id} item={item}><Text style={s.muted}>Recorded at location: {location?current??'Uncounted':'Choose location'}</Text><Action label="Change product" onPress={()=>setItem('')}/></ItemRow>:<>
    <TextInput value={query} onChangeText={setQuery} placeholder="Search product, size or SKU" placeholderTextColor={colors.muted} accessibilityLabel="Search inventory" style={s.input}/>
    {!matching.length&&<Text style={s.muted}>No matching variants.</Text>}
    {matching.map(i=><Pressable key={i.id} accessibilityRole="button" onPress={()=>setItem(i.id)}><ItemRow item={i}><Text style={s.muted}>{location?(recordedQuantity(i.balances,location)??'Uncounted')+' recorded':'Select variant'}</Text></ItemRow></Pressable>)}
   </>}
   {mode==='subtract'&&<Choices label="Deduction type" options={[{id:'consume',name:'Internal use'},{id:'damage',name:'Damage'},{id:'missing',name:'Missing'},{id:'count_loss',name:'Count correction'}]} value={kind} onChange={v=>setKind(v as Deduction)}/>}
   <Text style={s.label}>Quantity</Text><TextInput value={quantity} onChangeText={setQuantity} placeholder="Whole units" placeholderTextColor={colors.muted} keyboardType="number-pad" accessibilityLabel="Quantity" style={s.input}/>
   <Text style={s.label}>Reason / reference</Text><TextInput value={reason} onChangeText={setReason} placeholder="Delivery, adjustment or count reference" placeholderTextColor={colors.muted} accessibilityLabel="Reason" style={s.input}/>
   {item&&location&&whole(quantity)&&Number(quantity)>0&&<Text style={s.muted}>{mode==='receive'&&current===null?'First receipt; previous count unknown.':'Recorded after movement: '+((current??0)+(mode==='receive'?1:-1)*Number(quantity))}</Text>}
   <Action label="Review stock movement" primary disabled={busy||!item||!location||!whole(quantity)||Number(quantity)<=0||!reason.trim()||(mode==='subtract'&&(current===null||Number(quantity)>current))} onPress={()=>void prepare()}/>
  </>}
  {!!message&&<Text accessibilityLiveRegion="polite" style={s.notice}>{message}</Text>}
 </ScrollView>;
}
const s=StyleSheet.create({
 body:{gap:12,paddingBottom:24},heading:{fontSize:22,fontWeight:'800',color:colors.text},label:{fontSize:15,fontWeight:'700',color:colors.text},muted:{fontSize:13,color:colors.muted},notice:{color:colors.amber,fontSize:14},grid:{flexDirection:'row',flexWrap:'wrap',gap:10},card:{width:'48%',minHeight:134,padding:14,borderRadius:16,borderWidth:1,borderColor:colors.line,backgroundColor:colors.surfaceRaised,gap:8},button:{minHeight:44,paddingHorizontal:12,paddingVertical:11,borderRadius:10,backgroundColor:colors.surfaceRaised,justifyContent:'center',alignItems:'center'},primary:{backgroundColor:colors.amber},choice:{minHeight:44,paddingHorizontal:12,paddingVertical:10,borderRadius:10,backgroundColor:colors.surfaceRaised,justifyContent:'center'},selected:{backgroundColor:colors.amber},item:{flexDirection:'row',alignItems:'center',gap:12,padding:12,backgroundColor:colors.surfaceRaised,borderRadius:12,marginBottom:6},photo:{width:66,height:66,borderRadius:8,backgroundColor:colors.canvas,justifyContent:'center',alignItems:'center'},input:{minHeight:44,borderRadius:9,padding:12,borderWidth:1,borderColor:colors.line,backgroundColor:colors.surfaceRaised,color:colors.text},line:{flexDirection:'row',alignItems:'center',gap:8}
});
