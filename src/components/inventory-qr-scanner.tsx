'use client';
import {useCallback,useEffect,useRef,useState} from 'react';

export function InventoryQrScanner({onRead,onCancel}:{onRead:(value:string)=>Promise<void>;onCancel:()=>void}){
 const [camera,setCamera]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const video=useRef<HTMLVideoElement>(null),reading=useRef(false);
 const read=useCallback(async(value:string)=>{
  if(reading.current)return;
  reading.current=true;setBusy(true);setCamera(false);setError('');
  try{await onRead(value);}catch(e){setError(e instanceof Error?e.message:'No se pudo consultar el equipo.');}
  finally{reading.current=false;setBusy(false);}
 },[onRead]);
 useEffect(()=>{
  if(!camera)return;
  let active=true,stream:MediaStream|undefined,timer:ReturnType<typeof setTimeout>|undefined;
  async function start(){
   try{
    if(!navigator.mediaDevices?.getUserMedia)throw Error('La cámara requiere HTTPS y un navegador compatible. Puedes cargar una foto o escribir el ID.');
    stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});
    if(!active){stream.getTracks().forEach(t=>t.stop());return;}
    const player=video.current!;player.srcObject=stream;await player.play();
    const {default:jsQR}=await import('jsqr');
    const canvas=document.createElement('canvas'),context=canvas.getContext('2d',{willReadFrequently:true});
    if(!context)throw Error('No se pudo iniciar el lector.');
    function scan(){
     if(!active)return;
     if(player.readyState>=2&&player.videoWidth){
      const scale=Math.min(1,960/player.videoWidth);canvas.width=Math.round(player.videoWidth*scale);canvas.height=Math.round(player.videoHeight*scale);
      context!.drawImage(player,0,0,canvas.width,canvas.height);
      const frame=context!.getImageData(0,0,canvas.width,canvas.height),code=jsQR(frame.data,frame.width,frame.height);
      if(code?.data){stream?.getTracks().forEach(t=>t.stop());void read(code.data);return;}
     }
     timer=setTimeout(scan,180);
    }
    scan();
   }catch{if(active){stream?.getTracks().forEach(t=>t.stop());setCamera(false);setError('No pudimos abrir la cámara. Revisa el permiso o carga una foto del QR.');}}
  }
  void start();
  return()=>{active=false;if(timer)clearTimeout(timer);stream?.getTracks().forEach(t=>t.stop());};
 },[camera,read]);
 async function readPhoto(file:File){
  setCamera(false);setError('');
  if(file.size>10*1024*1024){setError('La foto debe pesar hasta 10 MB.');return;}
  setBusy(true);
  const url=URL.createObjectURL(file);
  try{
   const picture=new Image();picture.src=url;await picture.decode();
   const scale=Math.min(1,1600/Math.max(picture.width,picture.height));
   const canvas=document.createElement('canvas');canvas.width=Math.round(picture.width*scale);canvas.height=Math.round(picture.height*scale);
   const context=canvas.getContext('2d');if(!context)throw Error('No se pudo leer la imagen.');
   context.drawImage(picture,0,0,canvas.width,canvas.height);
   const frame=context.getImageData(0,0,canvas.width,canvas.height),{default:jsQR}=await import('jsqr');
   const code=jsQR(frame.data,frame.width,frame.height);
   if(!code?.data)throw Error('No se detectó un QR. Usa una foto más nítida o escribe el ID.');
   await read(code.data);
  }catch(e){setError(e instanceof Error?e.message:'No se pudo leer la foto.');}
  finally{URL.revokeObjectURL(url);setBusy(false);}
 }
 return <div className="card stack" aria-label="Lector QR de inventario">
  <h3>Leer equipo de SosaDiaz</h3>
  <p>Escanea la etiqueta existente, carga una foto o pega el contenido de un lector físico.</p>
  {error&&<p role="alert" className="message-error">{error}</p>}
  {camera&&<video ref={video} muted playsInline aria-label="Cámara para escanear QR" style={{width:'100%',maxHeight:320,background:'#111'}}/>}
  <div className="actions"><button type="button" className="button secondary compact" disabled={busy} onClick={()=>{setError('');setCamera(!camera);}}>{camera?'Detener cámara':'Abrir cámara'}</button>
   <label className="field">Foto del QR<input type="file" accept="image/*" capture="environment" disabled={busy} onChange={e=>{const file=e.target.files?.[0];if(file)void readPhoto(file);e.target.value='';}}/></label>
  </div>
  <form className="stack" onSubmit={e=>{e.preventDefault();void read(String(new FormData(e.currentTarget).get('qr')||''));}}>
   <label className="field">QR o ID de inventario<input name="qr" required maxLength={2048} placeholder="VR-001 o URL del QR" disabled={busy}/></label>
   <div className="actions"><button className="button compact" disabled={busy}>Consultar equipo</button><button type="button" className="button secondary compact" disabled={busy} onClick={onCancel}>Volver al registro manual</button></div>
  </form>
  {busy&&<p role="status">Consultando equipo…</p>}
 </div>;
}
