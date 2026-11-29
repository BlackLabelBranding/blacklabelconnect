import React, {useEffect, useState} from 'react';
import {FlatList, Pressable, Text, TextInput, View} from 'react-native';
import {useBackend} from '../lib/BackendContext';
import {colors} from '../theme';

type Entity = {id:string; name:string};
type Variant = Entity & {sku:string; color:string; size:string; balances:Record<string,number>};
type Stock = {items:Variant[]; locations:Entity[]};

export default function Inventory({onBack}:{onBack:()=>void}) {
  const {client} = useBackend();
  const [entities,setEntities] = useState<Entity[]>([]);
  const [entity,setEntity] = useState<Entity|null>(null);
  const [stock,setStock] = useState<Stock|null>(null);
  const [query,setQuery] = useState('');
  const [notice,setNotice] = useState('');
  const [revision,refresh] = useState(0);
  useEffect(()=>{
    let active=true;
    setStock(null); setEntities([]); setNotice('Loading inventory…');
    async function read(){
      try {
        if(!client) throw Error();
        const r=entity ? await client.rpc('inventory_entity_view',{p_entity:entity.id}) : await client.rpc('inventory_entities');
        if(!active)return;
        if(r.error){setNotice(r.error.code==='42501'?'Your Hub permissions do not include this inventory.':'Inventory could not load. Tap Refresh to retry.');return;}
        if(entity)setStock(r.data as Stock); else setEntities(r.data as Entity[]);
        setNotice('');
      } catch {if(active)setNotice('Inventory unavailable. Tap Refresh to retry.');}
    }
    void read(); return ()=>{active=false;};
  },[client,entity,revision]);
  const button=(label:string,run:()=>void)=><Pressable accessibilityRole="button" onPress={run} style={{padding:12,minHeight:44}}><Text style={{color:colors.amber,fontWeight:'700'}}>{label}</Text></Pressable>;
  const card={backgroundColor:colors.surfaceRaised,padding:16,borderRadius:14,marginBottom:8};
  const title={color:colors.text,fontSize:18,fontWeight:'700' as const};
  return <View style={{flex:1,padding:16,gap:10}}>
    <View style={{flexDirection:'row',justifyContent:'space-between'}}>{button(entity?'‹ Entities':'‹ Home',()=>{if(entity){setStock(null);setQuery('');setEntity(null);}else onBack();})}{button('Refresh',()=>refresh(n=>n+1))}</View>
    <Text style={{...title,fontSize:26}}>{entity?.name??'Inventory'}</Text>
    {notice?<Text accessibilityLiveRegion="polite" style={{color:colors.soft}}>{notice}</Text>:entity?
    <><TextInput accessibilityLabel="Search variants" value={query} onChangeText={setQuery} placeholder="Search product, SKU, size or color" placeholderTextColor={colors.muted} style={{...card,color:colors.text}}/>
    <FlatList data={(stock?.items??[]).filter(i=>[i.name,i.sku,i.size,i.color].join(' ').toLowerCase().includes(query.trim().toLowerCase()))} keyExtractor={i=>String(i.id)} ListEmptyComponent={<Text style={{color:colors.soft}}>{query?'No matching variants.':'No products recorded.'}</Text>} renderItem={({item})=><View style={card}><Text style={title}>{item.name}</Text><Text style={{color:colors.soft}}>{[item.color,item.size,item.sku].filter(Boolean).join(' · ')}</Text>{Object.keys(item.balances).length?Object.entries(item.balances).map(([id,qty])=><Text key={id} style={{color:colors.text}}>{stock?.locations.find(l=>String(l.id)===id)?.name??id} · {qty} on hand</Text>):<Text style={{color:colors.soft}}>Uncounted</Text>}</View>}/></>:
    <FlatList data={entities} keyExtractor={i=>i.id} ListEmptyComponent={<Text style={{color:colors.soft}}>No inventory entities available.</Text>} renderItem={({item})=><Pressable accessibilityRole="button" style={card} onPress={()=>setEntity(item)}><Text style={title}>{item.name} ›</Text></Pressable>}/>}
  </View>;
}
