import React, {useState} from 'react';
import {Image, Pressable, ScrollView, StyleSheet, Text, View} from 'react-native';
import {colors} from '../theme';

export type BoothVariant = {id:string; size:string|null; available:number; priceCents:number};
export type BoothProduct = {id:string; name:string; color:string|null; photoUrl:string|null; variants:BoothVariant[]};
export type CartLine = {variantId:string; quantity:number};
type Props = {products:BoothProduct[]; onReview:(lines:CartLine[])=>void};
const money = (cents:number) => '$'+(cents/100).toFixed(2);

// Mount a fresh cart when the booth changes or the server confirms completion.
export default function MerchCart({products,onReview}:Props) {
  const [quantities,setQuantities]=useState<Record<string,number>>({});
  const [selected,setSelected]=useState<string|null>(null);
  const product=products.find(p=>p.id===selected);
  const catalog=new Map(products.flatMap(p=>p.variants.map(v=>[v.id,{product:p,variant:v}] as const)));
  const lines=Object.entries(quantities).filter(([,quantity])=>quantity>0).map(([variantId,quantity])=>({variantId,quantity}));
  const unavailable=lines.some(l=>l.quantity>(catalog.get(l.variantId)?.variant.available??0));
  const total=lines.reduce((sum,l)=>sum+l.quantity*(catalog.get(l.variantId)?.variant.priceCents??0),0);
  function change(id:string,delta:number) {
    setQuantities(prev=>({...prev,[id]:delta>0?Math.min((prev[id]??0)+1,catalog.get(id)?.variant.available??0):Math.max(0,(prev[id]??0)-1)}));
  }
  return <ScrollView contentContainerStyle={s.body}>
    <View style={s.grid}>{products.map(p=>{
      const single=p.variants.length===1?p.variants[0]:undefined;
      const prices=p.variants.map(v=>v.priceCents);
      return <Pressable key={p.id} accessibilityRole="button" style={s.card} disabled={!prices.length} onPress={()=>{
        if(single && !single.size) change(single.id,1); else setSelected(p.id);
      }}>
        {p.photoUrl && <Image source={{uri:p.photoUrl}} style={s.photo} resizeMode="contain"/>}
        <Text style={s.title}>{[p.name,p.color].filter(Boolean).join(' · ')}</Text>
        <Text style={s.text}>{prices.length?(Math.min(...prices)!==Math.max(...prices)?'From ':'')+money(Math.min(...prices)):'Unavailable'}</Text>
      </Pressable>;
    })}</View>
    {product && <View><Text style={s.title}>{product.name} · Choose variant</Text>{product.variants.map(v=><Pressable accessibilityRole="button" key={v.id} disabled={(quantities[v.id]??0)>=v.available} onPress={()=>change(v.id,1)} style={s.control}><Text style={s.text}>{v.size??'One size'} · {money(v.priceCents)} · {v.available} available</Text></Pressable>)}</View>}
    {lines.map(l=><View key={l.variantId} style={s.row}><Text style={s.text}>{[catalog.get(l.variantId)?.product.name,catalog.get(l.variantId)?.product.color,catalog.get(l.variantId)?.variant.size].filter(Boolean).join(' · ') || 'Unavailable variant'} × {l.quantity}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Remove one" style={s.control} onPress={()=>change(l.variantId,-1)}><Text style={s.title}>−</Text></Pressable></View>)}
    {unavailable && <Text style={s.text}>Stock changed. Reduce the affected quantity before checkout.</Text>}
    <Pressable disabled={!lines.length||unavailable} accessibilityRole="button" style={s.control} onPress={()=>onReview(lines)}><Text style={s.title}>Review checkout · {money(total)}</Text></Pressable>
  </ScrollView>;
}

const s=StyleSheet.create({
  body:{padding:16,gap:14},grid:{flexDirection:'row',flexWrap:'wrap',gap:8},
  card:{width:'48%',padding:12,backgroundColor:colors.surfaceRaised,borderRadius:12,minHeight:96},
  photo:{width:'100%',height:116},title:{color:colors.text,fontWeight:'700',fontSize:16},text:{color:colors.soft,fontSize:15},
  control:{padding:12,minHeight:48,justifyContent:'center',backgroundColor:colors.surfaceRaised,borderRadius:8},
  row:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:8}
});
