import React from 'react';
import {Button,Text,View} from 'react-native';
export default function QuickCharge({onBack}:{employee:string;onBack:()=>void}) {
  return <View><Text style={{color:'white'}}>Card entry is available in the iPhone and Android app.</Text><Button title="Back to POS" onPress={onBack}/></View>;
}
