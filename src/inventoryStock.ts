export type StockBalance = Record<string,number>;

export function recordedQuantity(balances:StockBalance|undefined,location:string):number|null {
  const values=location?(Object.prototype.hasOwnProperty.call(balances??{},location)?[balances?.[location]]:[]):Object.values(balances??{});
  const known=values.filter((v):v is number=>typeof v==='number'&&Number.isFinite(v));
  return known.length?known.reduce((sum,value)=>sum+value,0):null;
}

export function summarizeRecordedStock(items:{balances:StockBalance}[],location:string){
  let units=0,uncounted=0,zero=0;
  for(const item of items){
    const count=recordedQuantity(item.balances,location);
    if(count===null)uncounted++;
    else {units+=count;if(count===0)zero++;}
  }
  return {units,uncounted,zero};
}

export function matchesCatalogQuery(fields:(string|null|undefined)[],query:string){
  const text=fields.filter(Boolean).join(' ').toLowerCase();
  return query.trim().toLowerCase().split(/\s+/).filter(Boolean).every(term=>text.includes(term));
}
