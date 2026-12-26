import test from 'node:test';
import assert from 'node:assert/strict';
import type {SupabaseClient} from '@supabase/supabase-js';
import {verifySavedPhoto} from './verifySavedPhoto.ts';

test('only confirm the right contact, private file and byte count',async t=>{
  const path='91/test.jpg';
  let available=true;
  const client={
    rpc:async()=>({data:[{contact_id:'91',path}]}),
    storage:{from:()=>({createSignedUrls:async()=>({data:available?[{path,signedUrl:'https://example.invalid/test'}]:[]})})}
  } as unknown as SupabaseClient;
  t.mock.method(globalThis,'fetch',async()=>new Response(new Uint8Array(123)));
  await verifySavedPhoto(client,91,path,123);
  await assert.rejects(verifySavedPhoto(client,91,path,100),/storage/);
  await assert.rejects(verifySavedPhoto(client,91,'91/other.jpg',123),/confirm/);
  await assert.rejects(verifySavedPhoto(client,90,path,123),/confirm/);
  available=false;
  await assert.rejects(verifySavedPhoto(client,91,path,123),/access/);
});
