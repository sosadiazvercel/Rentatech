import 'server-only';
import {HttpError} from './http';
import {parseInventoryQr} from '@/lib/inventory-qr';

export async function lookupInventoryItem(value:string){
 let id:string;
 try{id=parseInventoryQr(value);}catch{throw new HttpError(422,'INVALID_INVENTORY_QR','Usa un QR de inventario o un ID de equipo válido.');}
 const project=process.env.INVENTORY_FIREBASE_PROJECT_ID;
 if(!project||!/^[a-z][a-z0-9-]{4,29}$/.test(project))throw new HttpError(503,'INVENTORY_NOT_CONFIGURED','Falta configurar la conexión con el inventario de SosaDiaz. Puedes registrar el equipo manualmente.');
 let response:Response;
 try{
  response=await fetch(`https://firestore.googleapis.com/v1/projects/${project}/databases/(default)/documents/inventoryItems/${encodeURIComponent(id)}?mask.fieldPaths=id&mask.fieldPaths=name`,{cache:'no-store',signal:AbortSignal.timeout(8000)});
 }catch{throw new HttpError(503,'INVENTORY_UNAVAILABLE','No pudimos consultar el inventario. Intenta de nuevo o usa el registro manual.');}
 if(response.status===404)throw new HttpError(404,'INVENTORY_ITEM_NOT_FOUND',`El equipo ${id} no existe en el inventario de SosaDiaz.`);
 if(!response.ok)throw new HttpError(503,'INVENTORY_UNAVAILABLE','No pudimos consultar el inventario de SosaDiaz.');
 try{
  const data=await response.json();
  const name=data.fields?.name?.stringValue;
  if(data.fields?.id?.stringValue!==id||typeof name!=='string'||!name.trim()||name.length>300)throw Error('Invalid inventory document');
  return {id,name:name.trim()};
 }catch{throw new HttpError(502,'INVALID_INVENTORY_ITEM','El registro de inventario no tiene un ID y nombre válidos.');}
}
