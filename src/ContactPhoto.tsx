import {useEffect,useState} from 'react';
import {Alert,Image,Platform,Pressable,Text,View} from 'react-native';
import * as Picker from 'expo-image-picker';
import {useBackend} from './lib/BackendContext';
import {usePhotos,savePhoto} from './sharedPhotos';
import {colors} from './theme';

export function ContactPhoto({id,name,changed}:{id:number;name:string;changed:()=>void}){
  const {client,review}=useBackend();
  const [revision,bump]=useState(0);
  const photo=usePhotos(review?null:client,[id],revision)[id];
  const [busy,setBusy]=useState(false);
  const [edit,setEdit]=useState(false);
  const [failed,setFailed]=useState('');
  useEffect(()=>{
    let live=true;
    if(client&&!review)void client.rpc('crm2_has_capability',{p_capability:'crm.edit'}).then(({data})=>{if(live)setEdit(data===true);});
    return ()=>{live=false;};
  },[client,review]);
  async function change(mode:'camera'|'library'|'reset'){
    if(!client||review||busy||!edit)return;
    setBusy(true);
    try{
      let bytes:ArrayBuffer|null=null;
      if(mode!=='reset'){
        if(mode==='camera'&&!(await Picker.requestCameraPermissionsAsync()).granted)throw Error('Allow camera access in Settings or choose a photo.');
        const pick=mode==='camera'?Picker.launchCameraAsync:Picker.launchImageLibraryAsync;
        const result=await pick({mediaTypes:['images'],allowsEditing:true,aspect:[1,1],quality:0.65,base64:true,exif:false});
        if(result.canceled)return;
        const asset=result.assets[0];
        if(!asset)throw Error('Select an image.');
        if(Platform.OS==='web'){
          const image=new window.Image();
          image.src=asset.uri;
          await image.decode();
          const canvas=document.createElement('canvas');
          canvas.width=canvas.height=512;
          const side=Math.min(image.width,image.height);
          canvas.getContext('2d')!.drawImage(image,(image.width-side)/2,(image.height-side)/2,side,side,0,0,512,512);
          bytes=await (await fetch(canvas.toDataURL('image/jpeg',0.82))).arrayBuffer();
        }else{
          if(!asset.base64||asset.base64.length>6990510)throw Error('Choose a smaller photo (5 MB maximum).');
          const raw=atob(asset.base64);
          const buffer=new Uint8Array(raw.length);
          for(let i=0;i<raw.length;i++)buffer[i]=raw.charCodeAt(i);
          bytes=buffer.buffer;
        }
      }
      await savePhoto(client,id,bytes);
      bump(n=>n+1);changed();
    }catch(e){Alert.alert('Photo unavailable',e instanceof Error?e.message:'Try another photo.');}
    finally{setBusy(false);}
  }
  const button=(label:string,run:()=>void)=><Pressable accessibilityRole="button" disabled={busy} onPress={run} style={{minHeight:44,justifyContent:'center'}}><Text style={{color:colors.amber}}>{label}</Text></Pressable>;
  return <View style={{alignItems:'center'}}>
    {photo&&failed!==photo.uri?<Image source={{uri:photo.uri}} onError={()=>setFailed(photo.uri)} style={{width:80,height:80,borderRadius:40}}/>:<Text style={{fontSize:26,color:colors.amber}}>{name.trim().slice(0,1)}</Text>}
    {edit&&<View style={{flexDirection:'row',gap:14,flexWrap:'wrap'}}>
      {button(busy?'Saving…':'Choose photo',()=>void change('library'))}
      {Platform.OS!=='web'&&button('Camera',()=>void change('camera'))}
      {photo?.custom&&button('Reset',()=>Alert.alert('Reset photo?','Use the original or employee photo when available.',[{text:'Cancel'},{text:'Reset',onPress:()=>void change('reset')}]))}
    </View>}
  </View>;
}
