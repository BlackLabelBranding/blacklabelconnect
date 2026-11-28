// DEMO / TEST DATA ONLY — never mount production screens or use production Auth here.
import {useState} from 'react';
import {ActivityIndicator,KeyboardAvoidingView,Platform,Pressable,SafeAreaView,ScrollView,StyleSheet,Switch,Text,TextInput,View} from 'react-native';
import {ListRow,SectionHeader,TabBar} from './components';
import {LoginAtmosphere,LoginBranding} from './components/LoginBranding';
import type {TabKey} from './contracts/bootstrap';
import {DEMO_EMAIL,demoLogin,demoAction,DemoError,type DemoAction,type DemoSnapshot} from './services/demoGateway';
import {colors,spacing} from './theme';

const tabs:TabKey[]=['home','inbox','calendar','work','more'];
const channels=['Demo Operations','Demo Creative'];
const prefs=[['push_enabled','Push preferences'],['email_enabled','Email preferences'],['sms_enabled','SMS preferences'],['high_priority_only','High priority only']] as const;
const fmt=(value:string)=>new Date(value).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
const money=(cents:number)=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(cents/100);
function Button({title,onPress,disabled=false}:{title:string;onPress:()=>void;disabled?:boolean}){
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={[styles.button,disabled&&{opacity:.45}]}><Text style={styles.buttonText}>{title}</Text></Pressable>;
}

export function DemoWorkspace({onExit}:{onExit:()=>void}){
  const [password,setPassword]=useState('');
  const [token,setToken]=useState<string|null>(null);
  const [data,setData]=useState<DemoSnapshot|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [tab,setTab]=useState<TabKey>('home');
  const [channel,setChannel]=useState(channels[0]!);
  const [draft,setDraft]=useState('');
  const [selectedEvent,setSelectedEvent]=useState<string|null>(null);
  const clear=()=>{setToken(null);setData(null);setPassword('');setDraft('');setTab('home');};
  const handleError=(e:unknown)=>{setError(e instanceof Error?e.message:'Demo request failed.');if(e instanceof DemoError&&e.status===401)clear();};
  const signIn=async()=>{
    if(busy||!password)return;setBusy(true);setError('');
    let issued:string|null=null;
    try{issued=await demoLogin(password);const result=await demoAction(issued,'snapshot');if(!result)throw Error('Demo data unavailable.');setToken(issued);setData(result);setPassword('');}
    catch(e){if(issued)await demoAction(issued,'sign_out').catch(()=>{});handleError(e);}
    finally{setBusy(false);}
  };
  const run=async(action:DemoAction,payload:Record<string,unknown>={})=>{
    if(!token||busy)return;setBusy(true);setError('');
    try{const result=await demoAction(token,action,payload);if(action==='sign_out'){clear();onExit();}else if(result){setData(result);if(action==='send_message')setDraft('');if(action==='reset'){setDraft('');setSelectedEvent(null);}}}
    catch(e){handleError(e);}
    finally{setBusy(false);}
  };
  if(!data||!token)return <SafeAreaView style={styles.root}><LoginAtmosphere/><KeyboardAvoidingView style={{flex:1}} behavior={Platform.OS==='ios'?'padding':undefined}><ScrollView contentContainerStyle={styles.login} keyboardShouldPersistTaps="handled"><LoginBranding/><Text style={styles.title}>App Review Sign In</Text><Text style={styles.banner}>DEMO / TEST DATA ONLY</Text><Text style={styles.copy}>An isolated demonstration workspace. No live employee, client or financial records.</Text><Text style={styles.label}>Review account</Text><Text style={styles.email}>{DEMO_EMAIL}</Text><TextInput accessibilityLabel="Demo password" placeholder="Password" placeholderTextColor={colors.muted} autoCapitalize="none" secureTextEntry value={password} onChangeText={setPassword} onSubmitEditing={()=>void signIn()} style={styles.input}/>{error?<Text accessibilityRole="alert" style={styles.error}>{error}</Text>:null}<Button title={busy?'Signing in…':'Sign In'} disabled={busy||!password} onPress={()=>void signIn()}/><Button title="Return to employee sign-in" disabled={busy} onPress={onExit}/></ScrollView></KeyboardAvoidingView></SafeAreaView>;
  const allMessages=[...data.messages,...(data.state.messages??[])].filter(m=>m.channel===channel);
  const event=data.events.find(e=>e.id===selectedEvent);
  return <SafeAreaView style={styles.root}><View style={styles.shell}>
    <View style={styles.top}><Text style={styles.brand}>BLACK LABEL CONNECT</Text><Text style={styles.banner}>DEMO MODE · TEST DATA ONLY</Text></View>
    <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      {busy?<ActivityIndicator color={colors.amber}/>:null}{error?<Text accessibilityRole="alert" style={styles.error}>{error}</Text>:null}
      {tab==='home'?<><Text style={styles.title}>Welcome, Apple App Review</Text><Text style={styles.copy}>Your sample Black Label workspace. All activity here is simulated.</Text>
        <ListRow title={data.state.clocked_in?'Clocked in (demo)':'Clocked out (demo)'} detail="Time clock status" onPress={()=>setTab('more')}/>
        <ListRow title={data.tasks.length+' assigned tasks'} detail="Open Work" onPress={()=>setTab('work')}/>
        <SectionHeader title="My applications"/>{(['inbox','calendar','work','more'] as const).map(t=><ListRow key={t} title={t==='more'?'My Account':t[0]!.toUpperCase()+t.slice(1)} detail="Sample workspace" onPress={()=>setTab(t)}/>)}
        <SectionHeader title="Sample inventory"/>{data.inventory.map(i=><ListRow key={i.id} eyebrow={i.entity_name} title={i.title} detail={i.variant+' · '+i.sku} meta={String(i.stock)+' in stock'}/>)}
        </>:null}
      {tab==='inbox'?<><Text style={styles.title}>Inbox</Text><Text style={styles.copy}>Demo internal conversations. No real messages are sent.</Text><View style={styles.row}>{channels.map(c=><Button key={c} title={c===channel?'✓ '+c:c} onPress={()=>setChannel(c)} disabled={busy}/>)}</View>{allMessages.map(m=><View key={m.id} style={styles.card}><Text style={styles.label}>{m.sender} · {fmt(m.created_at)}</Text><Text style={styles.body}>{m.body}</Text></View>)}
        <TextInput accessibilityLabel="Demo message" placeholder="Write a sample message" placeholderTextColor={colors.muted} value={draft} onChangeText={setDraft} maxLength={1000} multiline style={styles.input}/><Button title="Send demo message" disabled={busy||!draft.trim()} onPress={()=>void run('send_message',{channel,body:draft})}/></>:null}
      {tab==='calendar'?<><Text style={styles.title}>Calendar</Text><Text style={styles.copy}>Upcoming fictional meetings and events</Text>{data.events.map(e=><ListRow key={e.id} eyebrow={e.event_type} title={e.title} detail={fmt(e.starts_at)+' · '+e.location} onPress={()=>setSelectedEvent(e.id)}/>)}{event?<View style={styles.card}><Text style={styles.heading}>{event.title}</Text><Text style={styles.copy}>{fmt(event.starts_at)} – {fmt(event.ends_at)}</Text><Text style={styles.body}>{event.description}</Text><Button title="Close details" onPress={()=>setSelectedEvent(null)}/></View>:null}</>:null}
      {tab==='work'?<><Text style={styles.title}>Work</Text><Text style={styles.copy}>Sample tasks, invitations and assignments</Text><SectionHeader title="My tasks"/>{data.tasks.map(t=><ListRow key={t.id} title={t.title} detail={t.description+' · Due '+t.due_date} meta={t.priority}/>)}<SectionHeader title="Gigs and invitations"/>{data.gigs.map(g=><View key={g.id} style={styles.card}><Text style={styles.heading}>{g.title}</Text><Text style={styles.copy}>{fmt(g.starts_at)} · {g.location_name}</Text><Text style={styles.body}>{money(g.pay_cents)} simulated · {g.response??g.assignment_status}</Text>{!g.response&&['offered','invited'].includes(g.assignment_status)?<View style={styles.row}><Button title={g.assignment_status==='offered'?'Accept gig':'Interested'} disabled={busy} onPress={()=>void run('respond_gig',{id:g.id,response:g.assignment_status==='offered'?'accepted':'interested'})}/><Button title="Decline" disabled={busy} onPress={()=>void run('respond_gig',{id:g.id,response:'declined'})}/></View>:null}</View>)}</>:null}
      {tab==='more'?<><Text style={styles.title}>My Account</Text><Text style={styles.body}>Apple App Review · Demo Administrator</Text><Text style={styles.copy}>{DEMO_EMAIL}</Text><SectionHeader title="Time clock"/><Text style={styles.body}>{data.state.clocked_in?'Clocked in':'Clocked out'} — demo only</Text><Button title={data.state.clocked_in?'Clock out':'Clock in'} disabled={busy} onPress={()=>void run('clock',{action:data.state.clocked_in?'out':'in'})}/>{(data.state.punches??[]).map((p,i)=><Text key={i} style={styles.copy}>{p.action==='in'?'In':'Out'} · {fmt(p.at)}</Text>)}
        <SectionHeader title="Notification preferences"/><Text style={styles.copy}>Preferences are simulated. External delivery is disabled.</Text>{prefs.map(([key,label])=><View style={styles.preference} key={key}><Text style={styles.body}>{label}</Text><Switch accessibilityLabel={label} disabled={busy} value={data.state.preferences?.[key]??false} onValueChange={value=>void run('preference',{key,value})}/></View>)}
        <SectionHeader title="Demo directory"/>{data.people.map(p=><ListRow key={p.id} title={p.name} detail={p.role+' · '+p.department}/>)}{data.clients.map(c=><ListRow key={c.id} title={c.name} detail={c.contact_email}/>)}
        <Button title="Reset sample workspace" disabled={busy} onPress={()=>void run('reset')}/><Button title="Sign out" disabled={busy} onPress={()=>void run('sign_out')}/></>:null}
      <Button title="Refresh demo data" disabled={busy} onPress={()=>void run('snapshot')}/>
    </ScrollView><TabBar activeTab={tab} tabs={tabs} unreadCount={0} onChange={setTab}/>
  </View></SafeAreaView>;
}
const styles=StyleSheet.create({
 root:{flex:1,backgroundColor:colors.canvas},shell:{flex:1,width:'100%',maxWidth:600,alignSelf:'center'},top:{padding:spacing.md,borderBottomColor:colors.line,borderBottomWidth:1,gap:6},brand:{color:colors.text,fontSize:16,fontWeight:'800'},banner:{color:colors.amber,fontWeight:'900',fontSize:12},login:{flexGrow:1,justifyContent:'center',padding:spacing.lg,maxWidth:440,width:'100%',alignSelf:'center',gap:12},page:{padding:spacing.md,gap:10,paddingBottom:40},title:{color:colors.text,fontSize:26,fontWeight:'800'},heading:{color:colors.text,fontSize:17,fontWeight:'700'},copy:{color:colors.muted,fontSize:14,lineHeight:20},body:{color:colors.text,fontSize:15,lineHeight:21},label:{color:colors.muted,fontSize:12},email:{color:colors.text,fontSize:16,paddingVertical:8},input:{borderColor:colors.line,borderWidth:1,borderRadius:12,padding:14,minHeight:48,color:colors.text,backgroundColor:colors.surface,fontSize:16},button:{backgroundColor:colors.amber,padding:12,minHeight:44,borderRadius:9,alignItems:'center',justifyContent:'center',marginVertical:4},buttonText:{color:colors.canvas,fontSize:13,fontWeight:'800'},card:{backgroundColor:colors.surface,borderColor:colors.line,borderWidth:1,borderRadius:12,padding:14,gap:6},row:{flexDirection:'row',flexWrap:'wrap',gap:8},preference:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',minHeight:50},error:{color:colors.red,fontSize:14,lineHeight:20}
});
