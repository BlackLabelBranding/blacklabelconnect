import type {SupabaseClient} from '@supabase/supabase-js';

// Read back through the same CRM API and private Storage signing path used by the inbox.
export async function verifySavedPhoto(client:SupabaseClient,id:number,path:string|null,expectedBytes:number){
  const {data,error}=await client.rpc('crm_avatar_list',{p_ids:[id]});
  const row=data?.find((item:{contact_id:number|string})=>Number(item.contact_id)===id);
  if(error||!row||row.path!==path)throw Error('Hub did not confirm this change. Refresh the contact before retrying.');
  if(path){
    const result=await client.storage.from('crm-avatars').createSignedUrls([path],300);
    const signed=result.data?.find(item=>item.path===path);
    if(result.error||!signed?.signedUrl)throw Error('Hub saved the photo but could not grant read access. Refresh the contact.');
    const file=await fetch(signed.signedUrl);
    if(!file.ok||(await file.arrayBuffer()).byteLength!==expectedBytes)
      throw Error('Hub linked the photo but storage could not confirm the file. Refresh before retrying.');
  }
}
