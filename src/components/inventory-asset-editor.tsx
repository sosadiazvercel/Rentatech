'use client';
import {useState} from 'react';
import {assetStatus} from '@/lib/rental';
import {parseInventoryQr} from '@/lib/inventory-qr';
import {InventoryQrScanner} from './inventory-qr-scanner';

type Asset={id:string;equipment:string;asset_tag:string;asset_name:string;source_inventory_id:string|null;serial:string|null;status:string;condition:string;notes:string};
export function InventoryAssetEditor({asset,products,onSave}:{asset?:Asset;products:{code:string;name:string}[];onSave:(value:unknown)=>Promise<unknown>}){
 const [scanner,setScanner]=useState(false),[imported,setImported]=useState<{id:string;name:string}|null>(null);
 const [code,setCode]=useState(asset?.asset_tag||''),[name,setName]=useState(asset?.asset_name||'');
 const linked=Boolean(imported||asset?.source_inventory_id);
 async function lookup(value:string){
  const id=parseInventoryQr(value);
  const response=await fetch(`/api/v1/operations/inventory-source?code=${encodeURIComponent(id)}`,{cache:'no-store'});
  const body=await response.json();if(!response.ok)throw Error(body.error?.message||'No se pudo consultar el equipo.');
  setImported(body);setCode(body.id);setName(body.name);setScanner(false);
 }
 return <div className="stack" style={{marginTop:24}}>
  {!asset&&!imported&&!scanner&&<button type="button" className="button secondary compact" onClick={()=>setScanner(true)}>Escanear QR de SosaDiaz</button>}
  {scanner&&<InventoryQrScanner onRead={lookup} onCancel={()=>setScanner(false)}/>}
  <form className="card stack" onSubmit={async e=>{
   e.preventDefault();const form=e.currentTarget,fd=new FormData(form),text=(key:string)=>String(fd.get(key)||'');
   const result=await onSave({action:'asset',id:asset?.id,equipment:text('equipment'),code,name,inventoryId:imported?.id,serial:text('serial'),status:text('status'),condition:text('condition'),notes:text('notes')});
   if(result&&!asset){form.reset();setImported(null);setCode('');setName('');}
  }}>
   <h2>{asset?'Editar':'Agregar'} equipo</h2>
   {linked&&<p className="notice">ID y nombre originales de SosaDiaz. Selecciona el producto/modelo de Rentatech antes de guardar.</p>}
   <div className="fields">
    <label className="field">Modelo<select name="equipment" defaultValue={asset?.equipment||''} required disabled={Boolean(asset)}><option value="" disabled>Selecciona el producto/modelo</option>{products.map(p=><option key={p.code} value={p.code}>{p.name}</option>)}</select>{asset&&<input type="hidden" name="equipment" value={asset.equipment}/>}</label>
    <label className="field">Código interno<input name="code" value={code} onChange={e=>setCode(e.target.value)} required maxLength={80} readOnly={linked}/></label>
    <label className="field">Nombre del equipo<input name="name" value={name} onChange={e=>setName(e.target.value)} maxLength={300} readOnly={linked}/></label>
    <label className="field">Serial (puede cargarse después)<input name="serial" defaultValue={asset?.serial||''} maxLength={180}/></label>
    <label className="field">Estado operativo<select name="status" defaultValue={asset?.status||'unverified'}>{['ready','maintenance','quarantine','retired','unverified'].map(k=><option key={k} value={k}>{assetStatus[k]}</option>)}</select></label>
    <label className="field">Condición<input name="condition" defaultValue={asset?.condition||''} maxLength={200}/></label>
    <label className="field">Notas del equipo<input name="notes" defaultValue={asset?.notes||''} maxLength={2000}/></label>
   </div>
   <p className="muted">Reservado y En evento se calculan desde las reservas. Verifica la condición del equipo antes de marcarlo disponible.</p>
   <div className="actions"><button className="button">Guardar equipo</button>{imported&&<button type="button" className="button secondary compact" onClick={()=>{setImported(null);setCode('');setName('');}}>Limpiar y usar registro manual</button>}</div>
  </form>
 </div>;
}
