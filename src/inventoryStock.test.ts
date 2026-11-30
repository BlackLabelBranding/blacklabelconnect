import assert from 'node:assert/strict';
import test from 'node:test';
import {recordedQuantity,summarizeRecordedStock,matchesCatalogQuery} from './inventoryStock.ts';

test('uncounted is distinct from explicitly counted zero',()=>{
  assert.equal(recordedQuantity({},''),null);
  assert.equal(recordedQuantity({office:0},'office'),0);
  assert.equal(recordedQuantity({office:3},'show'),null);
});
test('selects only the intended physical location',()=>{
  assert.equal(recordedQuantity({office:3,show:8},'office'),3);
  assert.equal(recordedQuantity({office:3,show:8},''),11);
});
test('summary preserves unknown stock and actual zero',()=>{
  assert.deepEqual(summarizeRecordedStock([{balances:{office:2,show:6}},{balances:{office:0}},{balances:{show:3}}],'office'),{units:2,uncounted:1,zero:1});
});
test('catalog search matches multiple words regardless of order',()=>{
  assert.equal(matchesCatalogQuery(['Klincher Band Tee','Black','XL'],'xl black klincher'),true);
  assert.equal(matchesCatalogQuery(['Klincher Band Tee','Red','S'],'black'),false);
});
