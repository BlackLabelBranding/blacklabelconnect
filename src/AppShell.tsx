import { useEffect, useMemo, useState } from 'react';
import { SafeAreaView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { AppHeader, TabBar } from './components';
import type { MobileBootstrap, TabKey } from './contracts/bootstrap';
import { getEnabledTabs } from './navigation';
import { CalendarScreen, InboxScreen, MoreScreen, WorkScreen } from './screens';
import { HomeLaunchpad } from './components/HomeLaunchpad';
import { colors } from './theme';
import { useBackend } from './lib/BackendContext';
import { useDevicePushRegistration } from './useDevicePushRegistration';

export function AppShell({
  bootstrap,
  onSignOut,
}: {
  bootstrap: MobileBootstrap;
  onSignOut: () => void;
}) {
  const {client: supabase, review} = useBackend();
  const [activeTab, setActiveTab] = useState<TabKey>('home');
  const [section,setSection]=useState<'clock'|'directory'|undefined>();
  const [homeVisit, setHomeVisit] = useState(0);
  const goHome = () => {
    setSection(undefined);
    setActiveTab('home');
    setHomeVisit(visit => visit + 1);
  };
  const navigate=(tab:TabKey,next?:'clock'|'directory')=>{setSection(next);setActiveTab(tab);};
  const [employeePhoto, setEmployeePhoto] = useState<string | null>(null);
  const [employeeTitle, setEmployeeTitle] = useState<string | null>(null);
  useEffect(() => {
    if (!supabase) return;
    let active = true;
    void supabase.from('connect_employee_titles').select('display_title').eq('user_id',bootstrap.user.id).maybeSingle().then(({data,error})=>{if(active)setEmployeeTitle(error ? null : data?.display_title??null);});
    return ()=>{active=false;};
  },[bootstrap.user.id]);
  useEffect(() => {
    if (!supabase) return;
    let active = true;
    void supabase.from('team_members').select('avatar_url').eq('user_id',bootstrap.user.id).maybeSingle().then(({data})=>{if(active)setEmployeePhoto(data?.avatar_url??null);});
    return ()=>{active=false;};
  },[bootstrap.user.id]);
  const pushRegistration = useDevicePushRegistration(bootstrap.user.id);
  const { width } = useWindowDimensions();
  const tabs = useMemo(() => getEnabledTabs(bootstrap), [bootstrap]);
  const constrained = width > 720;

  useEffect(() => {
    if (!tabs.includes(activeTab)) setActiveTab(tabs[0] ?? 'home');
  }, [activeTab, tabs]);

  if (tabs.length === 0) {
    return (
      <SafeAreaView style={styles.denied}>
        <Text style={styles.deniedTitle}>Mobile access unavailable</Text>
        <Text style={styles.deniedCopy}>Ask a Black Label Hub administrator to review your access.</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.canvas}>
      <View style={[styles.app, constrained && styles.appConstrained]}>
        {activeTab !== 'inbox' ? <AppHeader onHome={tabs.includes('home') ? goHome : undefined} bootstrap={bootstrap} photoUrl={employeePhoto} onOpenAccount={() => navigate('more')} /> : null}
        {review ? <Text style={{color:colors.amber,backgroundColor:colors.surface,padding:8,textAlign:"center",fontWeight:"700"}}>DEMO WORKSPACE · Fictional data</Text> : null}
        <View style={styles.content}>
          {activeTab === 'home' ? <HomeLaunchpad key={homeVisit} bootstrap={bootstrap} onNavigate={navigate} /> : null}
          {activeTab === 'inbox' ? <InboxScreen initialDirectory={section==='directory'} /> : null}
          {activeTab === 'calendar' ? <CalendarScreen /> : null}
          {activeTab === 'work' ? <WorkScreen bootstrap={bootstrap} /> : null}
          {activeTab === 'more' ? <MoreScreen initialSection={section==='clock'?'clock':'main'} bootstrap={bootstrap} onSignOut={onSignOut} pushStatus={pushRegistration.status} pushError={pushRegistration.error} employeePhoto={employeePhoto} onPhotoChanged={setEmployeePhoto} employeeTitle={employeeTitle} /> : null}
        </View>
        <TabBar
          activeTab={activeTab}
          tabs={tabs}
          unreadCount={bootstrap.notifications.unreadCount}
          onChange={tab => tab === 'home' ? goHome() : navigate(tab)}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  canvas: { backgroundColor: '#050608', flex: 1 },
  app: { alignSelf: 'center', backgroundColor: colors.canvas, flex: 1, width: '100%' },
  appConstrained: { borderColor: colors.line, borderLeftWidth: 1, borderRightWidth: 1, maxWidth: 440 },
  content: { flex: 1 },
  denied: { alignItems: 'center', backgroundColor: colors.canvas, flex: 1, justifyContent: 'center', padding: 32 },
  deniedTitle: { color: colors.text, fontSize: 22, fontWeight: '700' },
  deniedCopy: { color: colors.muted, fontSize: 14, lineHeight: 20, marginTop: 8, textAlign: 'center' },
});
