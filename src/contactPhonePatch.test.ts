import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {primaryPhonePatch} from './contactPhonePatch.ts';
test('existing primary is omitted unless intentionally changed',()=>{
  assert.deepEqual(primaryPhonePatch(91,null,''),{});
  assert.deepEqual(primaryPhonePatch(91,'123',' 123 '),{});
  assert.deepEqual(primaryPhonePatch(91,'123','456'),{phone:'456'});
  assert.deepEqual(primaryPhonePatch(91,'123',''),{phone:null});
  assert.deepEqual(primaryPhonePatch(0,null,'456'),{phone:'456'});
});
test('external history is read only and uses shared contact resolution',()=>{
  const source=readFileSync(new URL('./InboxExperience.tsx',import.meta.url),'utf8');
  assert.ok(source.includes("rpc('hub_sms_contacts'"));
  assert.ok(source.includes('edit(record)'));
  assert.doesNotMatch(source,/hub-sms|send-twilio-message|hub_sms_can_send|sendReply|setEditing\(contact\)/);
  assert.match(source,/Sending disabled/);
});
