import React,{useState,useEffect,useRef} from 'react'
import {View,Text,ScrollView,Pressable,TextInput,AccessibilityInfo,StyleSheet} from 'react-native'
import {useBackend} from './lib/BackendContext'
type Item={id:string;title:string;kind:string;details:string;department:string;priority:string;status:string;seconds:number;mine:boolean;deadline:string|null;expires:string|null;approved:string|null;replies:{id:string;name:string;kind:string;body:string}[]}
type Feed={items:Item[];admin:boolean;enabled:boolean}
const styles=StyleSheet.create({
 card:{backgroundColor:'#111114',padding:16,borderLeftWidth:4,borderColor:'#ee213c',gap:10,marginVertical:8},
 row:{flexDirection:'row',flexWrap:'wrap',gap:6},
 button:{padding:12,backgroundColor:'#27272c',borderRadius:5},
 label:{color:'#ff7582',fontWeight:'800',letterSpacing:1},
 title:{color:'white',fontSize:22,fontWeight:'700'},
 text:{color:'#fafafa',fontSize:16},
 input:{backgroundColor:'#262629',color:'white',fontSize:17,minHeight:88,padding:12,textAlignVertical:'top'}
})
function Button({name,press}:{name:string;press:()=>void}){
 return <Pressable accessibilityRole="button" onPress={press} style={styles.button}><Text style={styles.text}>{name}</Text></Pressable>
}
function Heading({x}:{x:Item}){
 return <View><Text style={styles.label}>{[x.priority,x.department,x.kind,x.status].filter(Boolean).join(' / ')}</Text>
 <Text style={styles.title}>{x.title}</Text>{x.deadline&&<Text style={styles.text}>Due {new Date(x.deadline).toLocaleString()}</Text>}</View>
}
export default function Pulse({full,toggle}:{full:boolean;toggle:()=>void}){
 const {client}=useBackend()
 const [data,set]=useState<Feed|null>(null),[manage,admin]=useState(false),[index,move]=useState(0),[paused,pause]=useState(true),[mine,filter]=useState(false),[selected,open]=useState(''),[body,write]=useState(''),[error,fail]=useState(''),[title,headline]=useState(''),[kind,type]=useState('Question'),[priority,rank]=useState('Normal')
 const refresh=useRef(()=>{}),busy=useRef(false)
 useEffect(()=>{void AccessibilityInfo.isReduceMotionEnabled().then(pause)},[])
 useEffect(()=>{
 if(!client)return
 let live=true,n=0
 const read=async()=>{const seq=++n;const r=await client.rpc('black_label_pulse',{surface:'Connect',payload:{manage}});if(live&&seq===n)set(r.error?null:r.data)}
 refresh.current=read;void read()
 const timer=setInterval(read,15000)
 const channel=client.channel('pulse-connect').on('postgres_changes',{schema:'public',table:'pulse_tick',event:'UPDATE'},read).subscribe()
 return ()=>{live=false;clearInterval(timer);void client.removeChannel(channel)}
 },[client,manage])
 const items=data?.items||[],active=items.filter(x=>x.status==='Published'&&(!x.expires||Date.parse(x.expires)>Date.now())),current=active[index%active.length]
 useEffect(()=>{if(full||paused||active.length<2||!current)return
 const timer=setTimeout(()=>move(i=>(i+1)%active.length),current.seconds*1000)
 return ()=>clearTimeout(timer)},[full,paused,current?.id,current?.seconds,active.length])
 async function send(action:string,payload:object){
 if(!client||busy.current)return
 busy.current=true;fail('')
 try{const r=await client.rpc('black_label_pulse',{surface:'Connect',action,payload:{...payload,manage}})
 if(r.error)fail(r.error.message)
 else{if(action==='reply')write('');if(action==='save')headline('');refresh.current()}}
 finally{busy.current=false}
 }
 if(!full)return !data?null:<View style={styles.card}><Text style={styles.label}>BLACK LABEL PULSE</Text>
 {current&&<Heading x={current}/>}<View style={styles.row}><Button name="Open Pulse" press={toggle}/>
 {active.length>1&&<><Button name="Next" press={()=>move((index+1)%active.length)}/><Button name={paused?'Play':'Pause'} press={()=>pause(!paused)}/></>}</View></View>
 return <ScrollView automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" contentContainerStyle={{padding:14,paddingBottom:140}}>
 <Text style={styles.label}>BLACK LABEL PULSE</Text>
 <View style={styles.row}><Button name="Home" press={toggle}/><Button name={mine?'Show all':'Assigned to me'} press={()=>filter(!mine)}/>
 {data?.admin&&<Button name={manage?'Employee view':'Manage'} press={()=>{set(null);admin(!manage);open('');write('')}}/>}
 {data&&<Button name={data.enabled?'Mute alerts':'Enable alerts'} press={()=>send('preference',{enabled:!data.enabled})}/>}</View>
 {!!error&&<Text style={styles.label}>{error}</Text>}
 {manage&&data?.admin&&<View style={styles.card}>
 <Text style={styles.text}>New item · All active staff on all platforms</Text>
 <TextInput multiline style={styles.input} placeholder="Headline" placeholderTextColor="#aaa" value={title} onChangeText={headline}/>
 <View style={styles.row}>{['Question','Objective','Announcement','Decision'].map(k=><Button key={k} name={(k===kind?'✓ ':'')+k} press={()=>type(k)}/>)}</View>
 <View style={styles.row}>{['Normal','High','Urgent'].map(k=><Button key={k} name={(k===priority?'✓ ':'')+k} press={()=>rank(k)}/>)}</View>
 {!!title.trim()&&<Button name="Publish to all staff" press={()=>send('save',{title,kind,priority,status:'Published',details:'',department:'',people:[],teams:[],departments:[],roles:[],assignees:[],platforms:['Connect','Work','Universe'],position:0,pinned:false,seconds:12})}/>}</View>}
 {items.filter(x=>!mine||x.mine).map(x=><View key={x.id} style={styles.card}><Heading x={x}/>
 <Button name={selected===x.id?'Close':'Discussion · '+x.replies.length} press={()=>{open(selected===x.id?'':x.id);write('')}}/>
 {selected===x.id&&<><Text style={styles.text}>{x.details}</Text>
 {manage&&<View style={styles.row}>{x.status==='Published'&&<Button name="Resolve" press={()=>send('resolve',x)}/>}
 {['Published','Draft'].includes(x.status)&&<Button name={x.status==='Draft'?'Publish':'Unpublish'} press={()=>send('save',{...x,status:x.status==='Draft'?'Published':'Draft'})}/>}
 {x.status!=='Archived'&&<Button name="Archive" press={()=>send('archive',x)}/>}</View>}
 {x.replies.map(r=><View key={r.id}><Text style={styles.label}>{r.name} · {r.kind} {x.approved===r.id?'✓ Approved':''}</Text><Text style={styles.text}>{r.body}</Text>
 {manage&&r.kind==='Answer'&&x.status==='Published'&&<Button name="Approve & resolve" press={()=>send('resolve',{...x,answer:r.id})}/>}</View>)}
 {active.includes(x)&&<><TextInput style={styles.input} multiline placeholder="Write or dictate a response" placeholderTextColor="#aaa" value={body} onChangeText={write}/>
 {!!body.trim()&&<View style={styles.row}>{['Answer','Comment','Suggestion'].map(k=><Button key={k} name={k} press={()=>send('reply',{id:x.id,body,kind:k})}/>)}</View>}</>}</>}
 </View>)}</ScrollView>
}