import {useCallback, useEffect, useRef, useState} from 'react';
import {Alert, AppState, Pressable, StyleSheet, Text, TextInput, View} from 'react-native';
import {useBackend} from './lib/BackendContext';
import {colors} from './theme';

type Row = {phone:string; label:string};
type Draft = Row & {previous:string|null};
type Props = {id:number; initialPhone?:string; changed:()=>void};

export function ContactPhones({id,initialPhone,changed}:Props) {
  const {client,review}=useBackend();
  const [rows,setRows]=useState<Row[]|null>(null);
  const [edit,setEdit]=useState(false);
  const [busy,setBusy]=useState(false);
  const [status,setStatus]=useState('');
  const [error,setError]=useState('');
  const [draft,setDraft]=useState<Draft|null>(initialPhone ? {phone:initialPhone,label:'',previous:null} : null);
  const request=useRef(0);
  const saving=useRef(false);
  const refresh=useCallback(async()=>{
    if(!client||review)return;
    const token=++request.current;
    try{
      const [list,crm,communications,staff]=await Promise.all([
        client.from('hub_contact_phones').select('phone,label').eq('contact_id',id).order('label'),
        client.rpc('crm2_has_capability',{p_capability:'crm.edit'}),
        client.rpc('current_user_has_capability',{p_capability:'communications'}),
        client.rpc('current_user_is_internal'),
      ]);
      if(token!==request.current)return;
      if(list.error||crm.error||communications.error||staff.error)throw Error();
      setRows(list.data??[]);
      setEdit(crm.data===true&&communications.data===true&&staff.data===true);
    }catch{
      if(token===request.current){setRows(null);setEdit(false);setError('Could not load numbers. Try refreshing.');}
    }
  },[client,id,review]);
  useEffect(()=>{
    void refresh();
    const active=()=>{if(!saving.current&&AppState.currentState==='active')void refresh();};
    const sub=AppState.addEventListener('change',active);
    const timer=setInterval(active,15000);
    return ()=>{request.current++;sub.remove();clearInterval(timer);};
  },[refresh]);

  if(!client||review)return null;
  async function save(item:Draft,remove=false){
    if(!client||!edit||review||saving.current)return;
    if(!item.phone.trim()||!item.label.trim()){setError('Enter a phone number and label.');return;}
    saving.current=true;
    setBusy(true);setStatus('');setError('');
    try{
      const {error:failure}=await client.rpc('crm_phone_change',{
        p_contact:id,p_phone:item.phone.trim(),p_label:remove?null:item.label.trim(),p_previous:item.previous,
      });
      if(failure){
        setError(failure.code==='23505'?'That number is already linked.':failure.code==='P0001'?failure.message:'Could not save. Check your access and refresh.');
        return;
      }
      setDraft(null);setStatus(remove?'Number unlinked.':'Number saved to Hub.');changed();await refresh();
    } catch {setError('Could not confirm the change. Refresh before retrying.');}
    finally{saving.current=false;setBusy(false);}
  }
  const action=(title:string,run:()=>void,danger=false)=>(
    <Pressable accessibilityRole="button" disabled={busy} onPress={run} style={s.button}>
      <Text style={{color:danger?colors.red:colors.amber,fontWeight:'600'}}>{title}</Text>
    </Pressable>
  );
  return <View style={s.card}>
    <Text style={s.heading}>Additional phone numbers</Text>
    <Text style={s.note}>Each number keeps its own history. Linking a number does not grant SMS consent.</Text>
    {rows?.length===0&&<Text style={s.note}>No additional numbers</Text>}
    {rows?.map(row=><View key={row.phone} style={s.row}>
      <Text style={s.heading}>{row.label}</Text><Text selectable style={s.number}>{row.phone}</Text>
      {edit&&!draft&&<View style={s.actions}>
        {action('Rename',()=>{setError('');setDraft({...row,previous:row.label});})}
        {action('Unlink',()=>Alert.alert('Unlink '+row.phone+'?', 'History stays intact. Primary phone matches still apply.',[
          {text:'Cancel',style:'cancel'},{text:'Unlink',style:'destructive',onPress:()=>void save({...row,previous:row.label},true)}
        ]),true)}
      </View>}
    </View>)}
    {edit&&(draft?<View style={s.row}>
      <TextInput style={s.input} placeholderTextColor={colors.muted} placeholder="Label, e.g. Work" accessibilityLabel="Phone label"
        editable={!busy} maxLength={40} value={draft.label} onChangeText={label=>setDraft({...draft,label})}/>
      <TextInput style={s.input} placeholderTextColor={colors.muted} placeholder="Phone number" accessibilityLabel="Additional number"
        keyboardType="phone-pad" editable={!busy&&!draft.previous} value={draft.phone} maxLength={32} onChangeText={phone=>setDraft({...draft,phone})}/>
      <View style={s.actions}>{action(busy?'Saving…':'Save number',()=>void save(draft))}
        {action('Cancel',()=>{setError('');setDraft(null);})}</View>
    </View>:action('+ Add number',()=>{setError('');setDraft({label:'',phone:'',previous:null});}))}
    {!!status&&!draft&&!error&&<Text style={{color:colors.green}}>{status}</Text>}
    {!!error&&<Text accessibilityRole="alert" style={{color:colors.red}}>{error}</Text>}
    {action('Refresh numbers',()=>{setError('');void refresh();})}
  </View>;
}
const s=StyleSheet.create({
  card:{margin:16,padding:16,gap:10,borderRadius:18,backgroundColor:colors.surface},
  row:{gap:6,borderTopWidth:1,borderColor:colors.line,paddingTop:12},
  actions:{flexDirection:'row',gap:20,flexWrap:'wrap'},
  heading:{color:colors.text,fontWeight:'700',fontSize:17},
  note:{color:colors.muted,lineHeight:20},number:{color:colors.soft,fontSize:17},
  button:{minHeight:44,justifyContent:'center'},
  input:{backgroundColor:colors.surfaceRaised,borderRadius:10,color:colors.text,padding:14,fontSize:16},
});
