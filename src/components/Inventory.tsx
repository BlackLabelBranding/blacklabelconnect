import React, {useEffect, useState} from 'react';
import {FlatList, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions} from 'react-native';
import {ChevronRight, ChevronDown, Image as ImageIcon} from 'lucide-react-native';
import {useBackend} from '../lib/BackendContext';
import {colors} from '../theme';
import InventoryOperations from './InventoryOperations';
import {recordedQuantity,summarizeRecordedStock,matchesCatalogQuery} from '../inventoryStock';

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
type Variant = Entity & {sku:string; color:string|null; size:string|null; balances:Record<string,number>; sell_price?:number|null; merchandise_photo_url?:string|null; photo_paths?:string[]};
type ProductGroup = {key:string; name:string; color:string|null; variants:Variant[]; photos:string[]};
const photoBase='https://xopcttkrmjvwdddawdaa.supabase.co/storage/v1/object/public/inventory-product-photos/';
const sizeOrder=['XS','S','M','L','XL','XXL','2XL','XXXL','3XL','4XL','5XL','6XL'];
function groupProducts(items:Variant[],query:string):ProductGroup[]{
  const groups=new Map<string,ProductGroup>();
  for(const variant of items){
    const key=JSON.stringify([variant.name,variant.color??'']);
    let group=groups.get(key);
    if(!group){group={key,name:variant.name,color:variant.color,variants:[],photos:[]};groups.set(key,group);}
    group.variants.push(variant);
    for(const url of [...(variant.photo_paths??[]).map(path=>photoBase+path),...(variant.merchandise_photo_url?[variant.merchandise_photo_url]:[])]){
      if(!group.photos.includes(url))group.photos.push(url);
    }
  }
  const term=query.trim().toLowerCase();
  const rank=(size:string|null)=>{const i=sizeOrder.indexOf((size??'').toUpperCase());return i<0?100:i;};
  return [...groups.values()].filter(g=>g.variants.some(v=>matchesCatalogQuery([v.name,v.sku,v.size,v.color],term))).map(g=>({...g,variants:g.variants.slice().sort((a,b)=>rank(a.size)-rank(b.size)||(a.size??'').localeCompare(b.size??'')||a.sku.localeCompare(b.sku))}));
}
function ProductPhoto({url}:{url?:string}){
  const [failed,setFailed]=useState(false);
  return <View style={styles.productPhoto}>{url&&!failed?<Image source={{uri:url}} style={styles.logo} resizeMode="contain" onError={()=>setFailed(true)} accessibilityLabel="Product photo"/>:<><ImageIcon color={colors.muted} size={27}/><Text style={styles.photoNote}>No photo</Text></>}</View>;
}
function ProductCard({group,locations,location}:{group:ProductGroup;locations:Entity[];location:string}){
  const [expanded,setExpanded]=useState(false);
  const prices=group.variants.map(v=>v.sell_price).filter((p):p is number=>typeof p==='number'&&Number.isFinite(p)&&p>0);
  const price=prices.length?(Math.min(...prices)!==Math.max(...prices)?'From ':'')+'$'+Math.min(...prices).toFixed(2):null;
  return <View style={styles.productCard}>
    <Pressable style={styles.productHeader} accessibilityRole="button" accessibilityLabel={group.name+' '+(group.color??'')+' variants'} accessibilityState={{expanded}} onPress={()=>setExpanded(v=>!v)}>
      <ProductPhoto key={group.photos[0]??'none'} url={group.photos[0]}/>
      <View style={{flex:1,gap:5,minWidth:0}}><Text style={styles.productName}>{group.name}</Text><Text style={styles.photoNote}>{group.color??'Color unspecified'} · {group.variants.length} {group.variants.length===1?'variant':'variants'}</Text>{price&&<Text style={styles.price}>{price}</Text>}</View>
      {expanded?<ChevronDown color={colors.amber} size={20}/>:<ChevronRight color={colors.amber} size={20}/>}
    </Pressable>
    <View style={styles.sizeGrid}>{group.variants.map(v=>{const qty=recordedQuantity(v.balances,location);return <View key={v.id} style={styles.sizeChip}><Text style={styles.sizeText}>{v.size??'One size'}</Text><Text style={styles.photoNote}>{qty??'—'}</Text></View>;})}</View>
    {expanded&&<View style={{gap:10}}>{group.photos.length>1&&<ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:8}}>{group.photos.map(url=><ProductPhoto key={url} url={url}/>)}</ScrollView>}{group.variants.map(v=><View key={v.id} style={styles.variantDetail}><Text style={styles.entityName}>{v.size??'One size'}</Text><Text style={styles.photoNote}>{v.sku}</Text>{typeof v.sell_price==='number'&&v.sell_price>0&&<Text style={styles.price}>${v.sell_price.toFixed(2)}</Text>}{Object.keys(v.balances??{}).filter(id=>!location||id===location).length?Object.entries(v.balances).filter(([id])=>!location||id===location).map(([id,qty])=><Text key={id} style={styles.photoNote}>{locations.find(l=>String(l.id)===id)?.name??id} · {qty} on hand</Text>):<Text style={styles.photoNote}>Uncounted</Text>}</View>)}</View>}
  </View>;
}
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
  const [showCatalog,setShowCatalog]=useState(false);
  const [savedNotice,setSavedNotice]=useState('');
  const [query,setQuery] = useState('');
  const [location,setLocation] = useState('');
  const [stockFilter,setStockFilter] = useState<'all'|'available'|'uncounted'|'zero'>('all');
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
  const actualLocation=stock?.locations.some(l=>String(l.id)===location)?location:'';
  const groups=groupProducts(stock?.items??[],query).filter(g=>stockFilter==='all'||g.variants.some(v=>{const q=recordedQuantity(v.balances,actualLocation);return stockFilter==='available'?q!==null&&q>0:stockFilter==='zero'?q===0:q===null;}));
  const summary=summarizeRecordedStock(stock?.items??[],actualLocation);
  const button=(label:string,run:()=>void)=><Pressable accessibilityRole="button" onPress={run} style={{padding:12,minHeight:44}}><Text style={{color:colors.amber,fontWeight:'700'}}>{label}</Text></Pressable>;
  const card={backgroundColor:colors.surfaceRaised,padding:16,borderRadius:14,marginBottom:8};
  const title={color:colors.text,fontSize:18,fontWeight:'700' as const};
  return <View style={{flex:1,padding:16,gap:10}}>
    <View style={{flexDirection:'row',justifyContent:'space-between'}}>{button(entity?(showCatalog?'‹ Actions':'‹ Entities'):'‹ Home',()=>{if(entity){if(showCatalog){setShowCatalog(false);}else{setStock(null);setQuery('');setLocation('');setStockFilter('all');setEntity(null);setSavedNotice('');}}else onBack();})}{button('Refresh',()=>refresh(n=>n+1))}</View>
    <Text style={{...title,fontSize:26}}>{entity?.name??'Inventory'}</Text>
    {!!savedNotice&&<Text style={{color:colors.green}} accessibilityLiveRegion="polite">{savedNotice}</Text>}
    {notice?<Text accessibilityLiveRegion="polite" style={{color:colors.soft}}>{notice}</Text>:entity?
    !showCatalog&&stock?<InventoryOperations key={entity.id} entity={entity.id} stock={stock} onCatalog={()=>setShowCatalog(true)} onSaved={message=>{setSavedNotice(message);refresh(n=>n+1);}}/>:
    <><TextInput accessibilityLabel="Search variants" value={query} onChangeText={setQuery} placeholder="Search product, SKU, size or color" placeholderTextColor={colors.muted} style={{...card,color:colors.text}}/>
    <View style={styles.stockSummary}><View style={{flex:1}}><Text style={styles.photoNote}>Recorded units</Text><Text style={styles.statValue}>{summary.units}</Text></View><View style={{flex:1}}><Text style={styles.photoNote}>Uncounted variants</Text><Text style={styles.statValue}>{summary.uncounted}</Text></View></View>
    <View style={{gap:6}}><Text style={styles.photoNote}>Stock location</Text><ScrollView horizontal style={{flexGrow:0}} showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:6}}>{[{id:'',name:'All locations'},...(stock?.locations??[])].map(l=><Pressable key={l.id||'all'} accessibilityRole="button" accessibilityState={{selected:actualLocation===l.id}} style={[styles.filterChip,actualLocation===l.id&&styles.activeFilter]} onPress={()=>setLocation(l.id)}><Text style={{color:actualLocation===l.id?'#14110B':colors.text,fontWeight:'700'}}>{l.name}</Text></Pressable>)}</ScrollView></View>
    <ScrollView horizontal style={{flexGrow:0}} showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:6}}>{(['all','available','uncounted','zero'] as const).map((f,i)=><Pressable key={f} accessibilityRole="button" accessibilityState={{selected:stockFilter===f}} style={[styles.filterChip,stockFilter===f&&styles.activeFilter]} onPress={()=>setStockFilter(f)}><Text style={{color:stockFilter===f?'#14110B':colors.text,fontWeight:'700'}}>{['All products','In stock','Uncounted','Zero stock'][i]}</Text></Pressable>)}</ScrollView>
    <FlatList data={groups} keyExtractor={g=>g.key} ListEmptyComponent={<Text style={{color:colors.soft}}>{query||stockFilter!=='all'?'No matching products.':'No products recorded.'}</Text>} renderItem={({item})=><ProductCard group={item} locations={stock?.locations??[]} location={actualLocation}/>}/></>:
    <ScrollView style={{flex:1}} contentContainerStyle={{paddingBottom:20}} onLayout={e=>setGridWidth(e.nativeEvent.layout.width)}>
      {entities.length===0?<Text style={{color:colors.soft}}>No inventory entities available.</Text>:<>
        <Text style={styles.hint}>Choose a brand to view its inventory.</Text>
        <View style={styles.entityGrid}>{gridWidth>0&&entities.map(item=><EntityCard key={item.id} item={item} width={cardWidth} onPress={()=>{setShowCatalog(false);setSavedNotice('');setEntity(item);}}/>)}</View>
      </>}
    </ScrollView>}
  </View>;
}

const styles=StyleSheet.create({
  stockSummary:{flexDirection:'row',backgroundColor:colors.surfaceRaised,borderRadius:12,padding:12,gap:12},
  statValue:{fontSize:21,fontWeight:'800',color:colors.text},
  filterChip:{paddingHorizontal:12,paddingVertical:10,minHeight:40,borderRadius:9,backgroundColor:colors.surfaceRaised,justifyContent:'center'},
  activeFilter:{backgroundColor:colors.amber},
  productCard:{backgroundColor:colors.surfaceRaised,borderColor:colors.line,borderWidth:1,borderRadius:16,padding:12,marginBottom:12,gap:12},
  productHeader:{flexDirection:'row',alignItems:'center',gap:12},
  productPhoto:{width:104,height:104,borderRadius:10,backgroundColor:colors.canvas,alignItems:'center',justifyContent:'center',overflow:'hidden',gap:5},
  productName:{fontSize:17,fontWeight:'800',color:colors.text},
  photoNote:{fontSize:12,color:colors.muted},
  price:{color:colors.amber,fontSize:14,fontWeight:'700'},
  sizeGrid:{flexDirection:'row',flexWrap:'wrap',gap:6},
  sizeChip:{paddingVertical:7,paddingHorizontal:9,minWidth:40,borderRadius:7,backgroundColor:colors.canvas,alignItems:'center'},
  sizeText:{color:colors.text,fontWeight:'700',fontSize:13},
  variantDetail:{borderTopWidth:1,borderColor:colors.line,paddingTop:10,gap:4},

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
