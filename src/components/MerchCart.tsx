import React, {useState} from 'react';
import {Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View} from 'react-native';
import {colors} from '../theme';
import {matchesCatalogQuery} from '../inventoryStock';
import {Image as ImageIcon, Plus, Minus, Search} from 'lucide-react-native';

export type BoothVariant = {id:string; size:string|null; available:number; priceCents:number};
export type BoothProduct = {id:string; name:string; color:string|null; photoUrl:string|null; variants:BoothVariant[]};
export type CartLine = {variantId:string; quantity:number};
type Props = {products:BoothProduct[]; onReview:(lines:CartLine[])=>void};
const money = (cents:number) => '$'+(cents/100).toFixed(2);

function ProductImage({url}:{url:string|null}){
  const [failed,setFailed]=useState(false);
  return <View style={s.photoFrame}>{url&&!failed?<Image source={{uri:url}} style={s.photo} resizeMode="contain" onError={()=>setFailed(true)} accessibilityLabel="Merchandise photo"/>:<><ImageIcon size={28} color={colors.muted}/><Text style={s.small}>No photo</Text></>}</View>;
}

// Mount a fresh cart when the booth changes or the server confirms completion.
export default function MerchCart({products,onReview}:Props) {
  const [quantities,setQuantities]=useState<Record<string,number>>({});
  const [selected,setSelected]=useState<string|null>(null);
  const [query,setQuery]=useState('');
  const [inStockOnly,setInStockOnly]=useState(false);
  const product=products.find(p=>p.id===selected);
  const visible=products.filter(p=>(!inStockOnly||p.variants.some(v=>v.available>0))&&p.variants.some(v=>matchesCatalogQuery([p.name,p.color,v.size],query)));
  const catalog=new Map(products.flatMap(p=>p.variants.map(v=>[v.id,{product:p,variant:v}] as const)));
  const lines=Object.entries(quantities).filter(([,quantity])=>quantity>0).map(([variantId,quantity])=>({variantId,quantity}));
  const unavailable=lines.some(l=>l.quantity>(catalog.get(l.variantId)?.variant.available??0));
  const total=lines.reduce((sum,l)=>sum+l.quantity*(catalog.get(l.variantId)?.variant.priceCents??0),0);
  function change(id:string,delta:number) {
    setQuantities(prev=>({...prev,[id]:delta>0?Math.min((prev[id]??0)+1,catalog.get(id)?.variant.available??0):Math.max(0,(prev[id]??0)-1)}));
  }
  return <View style={{flex:1}}>
    <View style={s.searchRow}><Search color={colors.muted} size={19}/><TextInput value={query} onChangeText={setQuery} placeholder="Find merchandise or size" placeholderTextColor={colors.muted} accessibilityLabel="Search merchandise" style={s.searchInput}/></View>
    <Pressable accessibilityRole="button" accessibilityState={{selected:inStockOnly}} onPress={()=>setInStockOnly(v=>!v)} style={[s.filter,inStockOnly&&{borderColor:colors.amber}]}><Text style={{color:inStockOnly?colors.amber:colors.soft,fontWeight:'700'}}>{inStockOnly?'✓ In stock only':'Show in-stock products only'}</Text></Pressable>
    <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">
    {!visible.length&&<Text style={s.text}>No matching merchandise.</Text>}
    <View style={s.grid}>{visible.map(p=>{
      const single=p.variants.length===1?p.variants[0]:undefined;
      const prices=p.variants.map(v=>v.priceCents);
      const available=p.variants.reduce((sum,v)=>sum+Math.max(0,v.available),0);
      const chosen=p.variants.reduce((sum,v)=>sum+(quantities[v.id]??0),0);
      return <Pressable key={p.id} accessibilityRole="button" style={[s.card,selected===p.id&&{borderColor:colors.amber}]} disabled={!prices.length||available===0} onPress={()=>{
        if(single && !single.size) change(single.id,1); else setSelected(p.id);
      }}>
        <ProductImage key={p.photoUrl??'none'} url={p.photoUrl}/>
        <Text style={s.title}>{[p.name,p.color].filter(Boolean).join(' · ')}</Text>
        <Text style={s.text}>{prices.length?(Math.min(...prices)!==Math.max(...prices)?'From ':'')+money(Math.min(...prices)):'Unavailable'}</Text>
        <Text style={[s.small,{color:available>0?colors.soft:colors.muted}]}>{available>0?available+' available':'Sold out'}{chosen>0?' · '+chosen+' in cart':''}</Text>
      </Pressable>;
    })}</View>
    {product && <View style={{gap:8}}><Text style={s.title}>{product.name} · Choose size</Text>{product.variants.map(v=><View key={v.id} style={s.variant}><View style={{flex:1}}><Text style={s.title}>{v.size??'One size'} · {money(v.priceCents)}</Text><Text style={s.small}>{v.available} available</Text></View><Pressable accessibilityRole="button" accessibilityLabel={'Remove '+(v.size??'one size')} disabled={!(quantities[v.id]??0)} onPress={()=>change(v.id,-1)} style={s.step}><Minus color={colors.text} size={20}/></Pressable><Text style={s.title}>{quantities[v.id]??0}</Text><Pressable accessibilityRole="button" accessibilityLabel={'Add '+(v.size??'one size')} disabled={(quantities[v.id]??0)>=v.available} onPress={()=>change(v.id,1)} style={s.step}><Plus color={colors.amber} size={20}/></Pressable></View>)}</View>}
    {lines.map(l=><View key={l.variantId} style={s.row}><Text style={s.text}>{[catalog.get(l.variantId)?.product.name,catalog.get(l.variantId)?.product.color,catalog.get(l.variantId)?.variant.size].filter(Boolean).join(' · ') || 'Unavailable variant'} × {l.quantity}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Remove one" style={s.control} onPress={()=>change(l.variantId,-1)}><Text style={s.title}>−</Text></Pressable></View>)}
    {unavailable && <Text style={s.text}>Stock changed. Reduce the affected quantity before checkout.</Text>}
    </ScrollView>
    <View style={s.checkout}><View style={{flex:1}}><Text style={s.small}>{lines.reduce((sum,line)=>sum+line.quantity,0)} items in cart</Text><Text style={s.title}>{money(total)}</Text></View><Pressable disabled={!lines.length||unavailable} accessibilityRole="button" style={[s.review,(!lines.length||unavailable)&&{opacity:.4}]} onPress={()=>onReview(lines)}><Text style={{fontWeight:'800',color:'#14110B'}}>Review checkout</Text></Pressable></View>
  </View>;
}

const s=StyleSheet.create({
  searchRow:{flexDirection:'row',alignItems:'center',gap:8,paddingHorizontal:12,borderRadius:10,backgroundColor:colors.surfaceRaised},searchInput:{flex:1,minHeight:46,color:colors.text},filter:{alignSelf:'flex-start',padding:9,borderWidth:1,borderColor:colors.line,borderRadius:8,marginTop:8},small:{fontSize:12,color:colors.soft},photoFrame:{height:116,backgroundColor:colors.canvas,alignItems:'center',justifyContent:'center',borderRadius:8,overflow:'hidden',gap:4},variant:{flexDirection:'row',alignItems:'center',gap:10,padding:10,borderRadius:10,backgroundColor:colors.surfaceRaised},step:{padding:10,minHeight:44,minWidth:44,alignItems:'center',justifyContent:'center',backgroundColor:colors.canvas,borderRadius:8},checkout:{flexDirection:'row',alignItems:'center',gap:10,paddingVertical:12,borderTopWidth:1,borderColor:colors.line},review:{backgroundColor:colors.amber,borderRadius:12,padding:14},
  body:{paddingVertical:12,gap:14},grid:{flexDirection:'row',flexWrap:'wrap',gap:8},
  card:{width:'48%',padding:12,backgroundColor:colors.surfaceRaised,borderRadius:12,minHeight:96,borderWidth:1,borderColor:colors.line,gap:6},
  photo:{width:'100%',height:116},title:{color:colors.text,fontWeight:'700',fontSize:16},text:{color:colors.soft,fontSize:15},
  control:{padding:12,minHeight:48,justifyContent:'center',backgroundColor:colors.surfaceRaised,borderRadius:8},
  row:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:8}
});
