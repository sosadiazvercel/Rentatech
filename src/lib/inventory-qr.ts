export function normalizeAssetCode(value:string){return value.trim().toUpperCase();}

// Existing labels encode a URL with ?equipo=ID. Physical readers may send only ID.
// Never navigate to or fetch the URL supplied by a label.
export function parseInventoryQr(value:string){
 const input=value.trim();
 let id=input;
 if(/^https?:\/\//i.test(input)){
  const url=new URL(input);
  const values=url.searchParams.getAll('equipo');
  if(values.length!==1)throw new Error('El QR no contiene un ID de equipo válido.');
  id=values[0];
 }
 id=normalizeAssetCode(id);
 if(!/^[A-Z0-9][A-Z0-9._-]{0,79}$/.test(id))throw new Error('Usa un QR de inventario o un ID de equipo válido.');
 return id;
}
