import {useEffect,useState} from 'react';
import type {SupabaseClient} from '@supabase/supabase-js';

const bucket='crm-avatars';
type Photo={uri:string;custom:boolean};
type Photos=Record<string,Photo>;
export async function savePhoto(client:SupabaseClient,id:number,bytes:ArrayBuffer|null){
  let path:string|null=null;
  if(bytes){
    if(!bytes.byteLength||bytes.byteLength>5242880)throw Error('Choose a smaller image (5 MB maximum).');
    path=id+'/'+Date.now()+'-'+Math.random().toString(36).slice(2)+'.jpg';
    const uploaded=await client.storage.from(bucket).upload(path,bytes,{contentType:'image/jpeg',upsert:false});
    if(uploaded.error)throw Error('Upload failed. Check CRM edit access and retry.');
  }
  const saved=await client.rpc('crm_avatar_save',{p_contact:id,p_path:path});
  if(saved.error)throw Error('Could not save the photo. Refresh and retry.');
}

export function usePhotos(client:SupabaseClient|null,ids:(number|string|undefined|null)[],revision=0){
  const key=JSON.stringify([...new Set(ids.filter(Boolean).map(Number))].sort((a,b)=>a-b));
  const [photos,set]=useState<Photos>({});
  useEffect(()=>{
    let live=true,busy=false;
    const list:number[]=JSON.parse(key);
    if(!client||!list.length){set({});return;}
    async function refresh(){
      if(!client||busy)return;
      busy=true;
      const result:Photos={};
      try{
        for(let i=0;i<list.length;i+=100){
          const {data,error}=await client.rpc('crm_avatar_list',{p_ids:list.slice(i,i+100)});
          if(error)throw error;
          const paths:string[]=[];
          for(const row of data??[]){
            if(row.path)paths.push(row.path);
            else if(row.url?.startsWith('https://'))result[row.contact_id]={uri:row.url,custom:false};
          }
          if(paths.length){
            const signed=await client.storage.from(bucket).createSignedUrls(paths,300);
            for(const item of signed.data??[]){
              if(item.path&&item.signedUrl)result[item.path.split('/')[0]!]={uri:item.signedUrl,custom:true};
            }
          }
        }
        if(live)set(result);
      }catch{if(live)set({});}finally{busy=false;}
    }
    void refresh();
    const timer=setInterval(refresh,60000);
    return ()=>{live=false;clearInterval(timer);};
  },[client,key,revision]);
  return photos;
}
