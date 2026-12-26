// Omit unchanged primary fields so a stale editor cannot undo a CRM update.
export function primaryPhonePatch(id:number,stored:string|null,input:string){
  const phone=input.trim()||null;
  return id && phone===(stored?.trim()||null) ? {} : {phone};
}
