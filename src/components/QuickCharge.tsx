import React from 'react';
import {Text,View} from 'react-native';
export default function QuickCharge({navigation}:{employee:string;navigation:(locked:boolean)=>React.ReactNode}) {
 return <View style={{padding:16,gap:16}}>{navigation(false)}<Text style={{color:'white'}}>Card entry is available in the iPhone and Android app.</Text></View>;
}
