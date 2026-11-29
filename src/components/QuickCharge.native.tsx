import React, {useEffect, useRef, useState} from 'react';
import {Linking, Pressable, ScrollView, Text, TextInput} from 'react-native';
import {StripeProvider, useStripe} from '@stripe/stripe-react-native';
import * as SecureStore from 'expo-secure-store';
import {useBackend} from '../lib/BackendContext';
import {colors} from '../theme';

type Props = {employee: string; onBack: () => void};
type Attempt = {secret: string; id: string; cents: number};
const money = (cents: number) => '$' + (cents / 100).toFixed(2);
function Action({title, disabled, run}: {title: string; disabled?: boolean; run: () => void}) {
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={run}
    style={{padding: 14, minHeight: 48, backgroundColor: colors.surfaceRaised, borderRadius: 8, opacity: disabled ? 0.5 : 1}}>
    <Text style={{color: colors.text, fontWeight: '700'}}>{title}</Text>
  </Pressable>;
}
function Payment({employee, onBack}: Props) {
  const {client} = useBackend();
  const stripe = useStripe();
  const {handleURLCallback} = stripe;
  useEffect(() => {
    const resume = (url: string | null) => {
      if (url?.startsWith('blacklabel://stripe-redirect')) void handleURLCallback(url);
    };
    const listener = Linking.addEventListener('url', event => resume(event.url));
    void Linking.getInitialURL().then(resume);
    return () => listener.remove();
  }, [handleURLCallback]);
  const key = 'quick-charge.' + employee;
  const [amount, setAmount] = useState('');
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const [notice, setNotice] = useState('');
  const lock = useRef(false);
  useEffect(() => {
    let active = true;
    SecureStore.getItemAsync(key).then(raw => {
      if (!active) return;
      if (raw) {
        const saved = JSON.parse(raw) as Attempt;
        setAttempt(saved);
        setAmount((saved.cents / 100).toFixed(2));
        setNotice('A checkout is pending. Continue to verify its status.');
      }
      setReady(true);
    }).catch(() => { if (active) setNotice('Could not load the saved checkout. Reopen Quick Charge.'); });
    return () => { active = false; };
  }, [key]);
  async function clear() {
    await SecureStore.deleteItemAsync(key);
    setAttempt(null);
  }
  async function pay() {
    if (!client || lock.current || !ready) return;
    lock.current = true; setBusy(true); setNotice('');
    try {
      let current = attempt;
      if (!current) {
        const cents = Math.round(Number(amount.trim()) * 100);
        if (!/^\d{1,6}(\.\d{1,2})?$/.test(amount.trim()) || cents < 50) throw Error('Enter an amount of at least $0.50.');
        const r = await client.functions.invoke('stripe-payment-intent', {body: {amount_cents: cents}});
        if (r.error || typeof r.data?.client_secret !== 'string') throw Error('Could not prepare the charge.');
        const secret: string = r.data.client_secret;
        const id = secret.split('_secret_')[0];
        if (!id?.startsWith('pi_')) throw Error('Invalid payment reference.');
        current = {secret, id, cents};
        await SecureStore.setItemAsync(key, JSON.stringify(current));
        setAttempt(current);
      }
      const check = await stripe.retrievePaymentIntent(current.secret);
      if (check.error || !check.paymentIntent) throw Error('Payment status unavailable. Retry this checkout.');
      const status = check.paymentIntent.status;
      if (status === 'Canceled') { await clear(); setNotice('Checkout canceled.'); return; }
      if (status !== 'Succeeded') {
        if (status !== 'RequiresPaymentMethod' && status !== 'RequiresConfirmation') throw Error('Payment awaiting confirmation. Retry this checkout to check status.');
        const init = await stripe.initPaymentSheet({merchantDisplayName:'Black Label Branding',paymentIntentClientSecret:current.secret,returnURL:'blacklabel://stripe-redirect'});
        if (init.error) throw Error(init.error.message);
        const sheet = await stripe.presentPaymentSheet();
        if (sheet.error) {
          if (sheet.error.code === 'Canceled') {
            const latest = await stripe.retrievePaymentIntent(current.secret);
            if (latest.paymentIntent?.status === 'RequiresPaymentMethod') { await clear(); setNotice('Checkout canceled.'); return; }
          }
          throw Error('Payment unconfirmed. Continue this checkout to verify.');
        }
      }
      const receipt = await client.functions.invoke('record-pos-payment', {body:{payment_intent_id:current.id,client_secret:current.secret}});
      if (receipt.error || !receipt.data?.payment?.id) throw Error('Receipt unconfirmed. Retry this checkout to verify the original payment.');
      await clear(); setAmount(''); setNotice('Payment recorded · '+money(current.cents)+' · '+current.id);
    } catch (err) { setNotice(err instanceof Error ? err.message : 'Checkout could not be confirmed.'); }
    finally { lock.current=false; setBusy(false); }
  }
  return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{padding:16,gap:14,backgroundColor:colors.canvas,flexGrow:1}}>
    <Action title="Back to POS" disabled={busy} run={onBack}/>
    <Text style={{color:colors.text,fontSize:24,fontWeight:'800'}}>Quick Charge</Text>
    <Text style={{color:colors.soft}}>Amount in USD</Text>
    <TextInput accessibilityLabel="Amount in dollars" value={amount} editable={ready && !busy && !attempt} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="0.00" placeholderTextColor={colors.muted} style={{fontSize:32,color:colors.text}}/>
    <Action title={busy?'Checking payment…':attempt?'Continue checkout':'Enter card details'} disabled={!client || !ready || busy || !amount} run={()=>void pay()}/>
    {!!notice && <Text accessibilityLiveRegion="polite" style={{color:colors.text}}>{notice}</Text>}
  </ScrollView>;
}
export default function QuickCharge(props: Props) {
  return <StripeProvider publishableKey={process.env.EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY || 'pk_live_51MA3i2JnhkicGlB7xVdkHuzawwOxYdnXUdLATx03ohwmQgWHRFOdKaix1BcAt4USQNJgBvZewJNwk4Gn0pG4NQ1600C0TgeLGt'} urlScheme="blacklabel"><Payment {...props}/></StripeProvider>;
}
