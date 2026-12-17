import {test,expect} from '@playwright/test';
import {createHash,randomBytes} from 'node:crypto';
import pg from 'pg';
import {readFileSync} from 'node:fs';

let db:pg.Client,tokenHash:string;
const origin={Origin:'http://127.0.0.1:3000'};
test.beforeEach(async({context})=>{
 const url=new URL(process.env.DATABASE_URL!);
 if(!['localhost','127.0.0.1'].includes(url.hostname)||!url.pathname.endsWith('_dev'))throw Error('QR QA requires the local development database');
 db=new pg.Client({connectionString:url.toString()});await db.connect();
 const staff=(await db.query("SELECT id FROM staff_profile WHERE role='admin' AND active LIMIT 1")).rows[0];
 const token=randomBytes(32).toString('base64url');tokenHash=createHash('sha256').update(token).digest('hex');
 await db.query("INSERT INTO staff_session(token_hash,staff_id,expires_at) VALUES($1,$2,now()+interval '10 minutes')",[tokenHash,staff.id]);
 await context.addCookies([{name:'nk_staff_session',value:token,url:'http://127.0.0.1:3000'}]);
});
test.afterEach(async()=>{await db.query('DELETE FROM staff_session WHERE token_hash=$1',[tokenHash]);await db.end();});

test('decodes an existing QR photo, previews source data, and keeps the manual alternative',async({page})=>{
 await page.route('**/api/v1/operations/inventory-source?*',route=>route.fulfill({json:{id:'VR-QR-QA-001',name:'Visor de inventario QA'}}));
 await page.goto('/admin/operaciones');await page.getByRole('button',{name:'Inventario',exact:true}).click();
 await page.getByRole('button',{name:'Agregar equipo',exact:true}).click();
 await page.getByRole('button',{name:'Escanear QR de SosaDiaz',exact:true}).click();
 await page.getByLabel('Foto del QR', {exact:true}).setInputFiles('tests/fixtures/inventory-qr-label.png');
 await expect(page.getByLabel('Código interno',{exact:true})).toHaveValue('VR-QR-QA-001');
 await expect(page.getByLabel('Nombre del equipo',{exact:true})).toHaveValue('Visor de inventario QA');
 await expect(page.getByLabel('Código interno',{exact:true})).toHaveAttribute('readonly','');
 await expect(page.getByRole('combobox',{name:'Modelo',exact:true})).toHaveValue('');
 await page.setViewportSize({width:390,height:844});
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.screenshot({path:'test-results/inventory-qr-preview-mobile.png',fullPage:true});
 await page.getByRole('button',{name:'Limpiar y usar registro manual'}).click();
 await page.getByLabel('Código interno',{exact:true}).fill('MANUAL-QA');
 await expect(page.getByLabel('Nombre del equipo',{exact:true})).toHaveValue('');
 await page.getByRole('button',{name:'Escanear QR de SosaDiaz',exact:true}).click();
 await page.getByLabel('QR o ID de inventario').fill('https://example.com/invalid');
 await page.getByRole('button',{name:'Consultar equipo',exact:true}).click();
 await expect(page.locator('main').getByRole('alert')).toContainText('ID de equipo válido');
});

test('manual registration rejects the same ID with different case and spaces',async({page})=>{
 const code='QR-E2E-'+Date.now();
 try{
  await page.goto('/admin/operaciones');await page.getByRole('button',{name:'Inventario',exact:true}).click();
  await page.getByRole('button',{name:'Agregar equipo',exact:true}).click();
  await page.getByRole('combobox',{name:'Modelo',exact:true}).selectOption('QUEST3');
  await page.getByLabel('Código interno',{exact:true}).fill(code.toLowerCase());
  await page.getByLabel('Nombre del equipo',{exact:true}).fill('Equipo manual QA');
  await page.getByRole('button',{name:'Guardar equipo',exact:true}).click();
  await expect(page.getByRole('status')).toHaveText('Cambios guardados');
  await expect(page.getByRole('row').filter({hasText:code})).toContainText('Equipo manual QA');
  await page.getByRole('combobox',{name:'Modelo',exact:true}).selectOption('QUEST3');
  await page.getByLabel('Código interno',{exact:true}).fill(` ${code.toLowerCase()} `);
  await page.getByRole('button',{name:'Guardar equipo',exact:true}).click();
  await expect(page.locator('main').getByRole('alert')).toContainText(`El equipo ${code} ya está registrado`);
 }finally{await db.query('DELETE FROM inventory_unit WHERE asset_tag=$1',[code]);}
});

test('camera scanning decodes a video stream and stops the camera after reading',async({page})=>{
 await page.route('**/api/v1/operations/inventory-source?*',route=>route.fulfill({json:{id:'VR-QR-QA-001',name:'Visor cámara QA'}}));
 await page.goto('/admin/operaciones');
 await page.evaluate(async base64=>{
  const picture=new Image();picture.src=`data:image/png;base64,${base64}`;await picture.decode();
  Object.defineProperty(navigator.mediaDevices,'getUserMedia',{configurable:true,value:async()=>{
   const canvas=document.createElement('canvas');canvas.width=640;canvas.height=480;
   const context=canvas.getContext('2d')!;context.fillStyle='white';context.fillRect(0,0,640,480);context.drawImage(picture,96,16,448,448);
   const stream=canvas.captureStream(8);
   (window as unknown as {qrTestTrack:MediaStreamTrack}).qrTestTrack=stream.getVideoTracks()[0];return stream;
  }});
 },readFileSync('tests/fixtures/inventory-qr-label.png').toString('base64'));
 await page.getByRole('button',{name:'Inventario',exact:true}).click();await page.getByRole('button',{name:'Agregar equipo',exact:true}).click();
 await page.getByRole('button',{name:'Escanear QR de SosaDiaz',exact:true}).click();await page.getByRole('button',{name:'Abrir cámara',exact:true}).click();
 await expect(page.getByLabel('Nombre del equipo',{exact:true})).toHaveValue('Visor cámara QA');
 await expect.poll(()=>page.evaluate(()=>(window as unknown as {qrTestTrack:MediaStreamTrack}).qrTestTrack.readyState)).toBe('ended');
});

test('a new product appears in photos while Operations stays open, and its photo reaches the store',async({page})=>{
 const code='QRPHOTO'+Date.now(),name='Producto foto QA '+code,slug=code.toLowerCase();let id:string|undefined;
 try{
  await page.goto('/admin/operaciones');await expect(page.getByRole('heading',{name:'Operaciones RENTATECH'})).toBeVisible();
  const config=await (await page.request.get('/api/v1/admin/products')).json();
  const created=await page.request.post('/api/v1/admin/products',{headers:origin,data:{expectedPricingId:config.pricingId,code,name,slug,brand:'QA',description:'Producto de prueba QR',summary:'QA',categories:['Pruebas'],specifications:[],published:true,active:true,featured:false,sortOrder:999,tiers:[]}});
  expect(created.ok(),await created.text()).toBe(true);id=(await created.json()).id;
  await page.getByRole('button',{name:'Fotos de productos',exact:true}).click();
  const upload=page.getByLabel(`Cambiar foto de ${name}`,{exact:true});await expect(upload).toBeVisible();
  await upload.setInputFiles('tests/fixtures/inventory-qr-label.png');
  await expect(page.getByRole('status')).toHaveText(`Foto de ${name} guardada.`);
  await page.goto(`/equipos/${slug}`);await expect(page.getByRole('heading',{name,exact:true})).toBeVisible();
  const image=page.locator(`main img[src*="${code}"]`).first();await expect(image).toBeVisible();
  await expect.poll(()=>image.evaluate((el:HTMLImageElement)=>el.complete&&el.naturalWidth>0)).toBe(true);
 }finally{if(id){const result=await page.request.delete('/api/v1/admin/products',{headers:origin,data:{id}});expect(result.ok(),await result.text()).toBe(true);}}
});
