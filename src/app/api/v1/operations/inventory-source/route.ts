import {requireStaff} from '@/server/auth';
import {pool} from '@/server/db';
import {errorResponse,HttpError} from '@/server/http';
import {lookupInventoryItem} from '@/server/inventory-source';
import {parseInventoryQr} from '@/lib/inventory-qr';

export async function GET(request:Request){
 try{
  await requireStaff('admin');
  let id:string;
  try{id=parseInventoryQr(new URL(request.url).searchParams.get('code')||'');}
  catch{throw new HttpError(422,'INVALID_INVENTORY_QR','Usa un QR de inventario o un ID de equipo válido.');}
  const existing=await pool().query('SELECT id FROM inventory_unit WHERE upper(btrim(asset_tag))=$1 OR source_inventory_id=$1',[id]);
  if(existing.rowCount)throw new HttpError(409,'ASSET_EXISTS',`El equipo ${id} ya está registrado en Rentatech.`);
  return Response.json(await lookupInventoryItem(id),{headers:{'Cache-Control':'no-store'}});
 }catch(e){return errorResponse(e);}
}
