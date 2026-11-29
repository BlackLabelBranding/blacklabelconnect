import React, {useEffect, useState} from 'react';
import {FlatList, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions} from 'react-native';
import {ChevronRight} from 'lucide-react-native';
import {useBackend} from '../lib/BackendContext';
import {colors} from '../theme';

const entityLogos: Record<string, string> = {
  "branding": "https://xopcttkrmjvwdddawdaa.supabase.co/storage/v1/object/public/Logos/blacklabellogoog.png",
  "entertainment": "https://xopcttkrmjvwdddawdaa.supabase.co/storage/v1/object/public/Logos/BLE%20Logo.png",
  "print-art": "https://xopcttkrmjvwdddawdaa.supabase.co/storage/v1/object/public/Logos/143/80d68c34-e37a-4d0f-9a46-290b265c10d5_PAM-LOGO-1.png",
  "klincher": "https://xopcttkrmjvwdddawdaa.supabase.co/storage/v1/object/public/BLEMENU/klincher_white%20copy%202.png",
  "josh-holland": "https://www.joshhollandband.com/wp-content/uploads/2026/11/cropped-4720A5C9-53B1-4CCD-A178-F5250DA9896C.png",
  "hawt-mess": "https://xopcttkrmjvwdddawdaa.supabase.co/storage/v1/object/public/Logos/band-6fa5021a-6cb7-446b-bbdf-11078931fb7a-1768076152919.jpg",
  "black-vinyl": "https://xopcttkrmjvwdddawdaa.supabase.co/storage/v1/object/public/Logos/band-c5ac98db-0137-4cc6-8c56-cd9c67102b7e-1768139808151.jpg"
};

type Entity = {id:string; name:string};

function EntityCard({item,onPress,width}:{item:Entity;onPress:()=>void;width:number}) {
  const [failed,setFailed]=useState(false);
  const logo=entityLogos[item.id];
  const initials=item.name.trim().split(/\s+/).slice(0,3).map(word=>word[0]?.toUpperCase()).join('');
  return <Pressable accessibilityRole="button" accessibilityLabel={'Open '+item.name+' inventory'} onPress={onPress} style={({pressed})=>[styles.entityCard,{width},pressed&&styles.pressed]}>
    <View style={styles.logoPanel}>
      {logo&&!failed?<Image source={{uri:logo}} resizeMode="contain" style={styles.logo} onError={()=>setFailed(true)} accessible={false}/>:<Text style={styles.initials}>{initials}</Text>}
    </View>
    <View style={styles.entityLabel}><Text style={styles.entityName}>{item.name}</Text><ChevronRight color={colors.amber} size={17}/></View>
  </Pressable>;
}
type Variant = Entity & {sku:string; color:string; size:string; balances:Record<string,number>};
type Stock = {items:Variant[]; locations:Entity[]};

export default function Inventory({onBack}:{onBack:()=>void}) {
  const {client} = useBackend();
  const {width}=useWindowDimensions();
  const columns=width>=700?3:2;
  const [gridWidth,setGridWidth]=useState(0);
  const cardWidth=Math.max(0,Math.floor((gridWidth-(columns-1)*12)/columns));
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
    <ScrollView style={{flex:1}} contentContainerStyle={{paddingBottom:20}} onLayout={e=>setGridWidth(e.nativeEvent.layout.width)}>
      {entities.length===0?<Text style={{color:colors.soft}}>No inventory entities available.</Text>:<>
        <Text style={styles.hint}>Choose a brand to view its inventory.</Text>
        <View style={styles.entityGrid}>{gridWidth>0&&entities.map(item=><EntityCard key={item.id} item={item} width={cardWidth} onPress={()=>setEntity(item)}/>)}</View>
      </>}
    </ScrollView>}
  </View>;
}

const styles=StyleSheet.create({
  hint:{color:colors.muted,fontSize:13,marginBottom:16},
  entityGrid:{flexDirection:'row',flexWrap:'wrap',gap:12},
  entityCard:{backgroundColor:colors.surfaceRaised,borderWidth:1,borderColor:colors.line,borderRadius:16,padding:10,gap:12,minHeight:150},
  logoPanel:{height:94,borderRadius:10,backgroundColor:colors.canvas,alignItems:'center',justifyContent:'center',overflow:'hidden'},
  logo:{width:'100%',height:'100%'},
  initials:{color:colors.amber,fontSize:27,fontWeight:'900',letterSpacing:1},
  entityLabel:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:6,minHeight:40},
  entityName:{flex:1,color:colors.text,fontSize:14,fontWeight:'700'},
  pressed:{opacity:.72,borderColor:colors.amber},
});
