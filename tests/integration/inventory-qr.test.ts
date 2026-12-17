import 'dotenv/config';
import {beforeAll,afterAll,afterEach,expect,it,vi} from 'vitest';
import pg from 'pg';
import {migrate} from '../../scripts/migrate';
import {seed} from '../../scripts/seed';
import {pool} from '@/server/db';
import {mutate,operationsData} from '@/server/rental';

const staff={id:'00000000-0000-4000-8000-000000000011',auth_user_id:'00000000-0000-4000-8000-000000000001',role:'admin' as const};
const asset={action:'asset',equipment:'QUEST3',code:'QR-QA-001',name:'Equipo manual',serial:'',status:'unverified',condition:'',notes:''};
let db:pg.Client;
beforeAll(async()=>{
 const url=new URL(process.env.DATABASE_URL!);if(!['localhost','127.0.0.1'].includes(url.hostname))throw Error('Local DB only');
 url.pathname='/rentatech_inventory_qr_test';const adminUrl=new URL(url);adminUrl.pathname='/postgres';
 const admin=new pg.Client({connectionString:adminUrl.toString()});await admin.connect();
 try{if(!(await admin.query("SELECT 1 FROM pg_database WHERE datname='rentatech_inventory_qr_test'")).rowCount)await admin.query('CREATE DATABASE rentatech_inventory_qr_test');}finally{await admin.end();}
 process.env.DATABASE_URL=url.toString();process.env.APP_ENV='development';
 db=new pg.Client({connectionString:url.toString()});await db.connect();await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public');
 await migrate(url.toString(),true);await seed(url.toString());
});
afterEach(()=>{vi.unstubAllGlobals();vi.unstubAllEnvs();});
afterAll(async()=>{await db?.end();await pool().end();});

it('normalizes manual IDs and prevents duplicates across products, including concurrent requests',async()=>{
 const results=await Promise.allSettled([mutate({...asset,code:' qr-qa-001 '},staff),mutate({...asset,equipment:'QUEST2'},staff)]);
 expect(results.filter(r=>r.status==='fulfilled')).toHaveLength(1);
 expect(results.find(r=>r.status==='rejected')).toMatchObject({reason:{status:409}});
 expect((await db.query("SELECT asset_tag FROM inventory_unit WHERE asset_tag='QR-QA-001'")).rows).toEqual([{asset_tag:'QR-QA-001'}]);
 await expect(mutate({...asset,code:'qr-qa-001'},staff)).rejects.toMatchObject({status:409});
});
it('preserves source data on the server, blocks manual/QR duplicates and keeps imported identity immutable',async()=>{
 vi.stubEnv('INVENTORY_FIREBASE_PROJECT_ID','sosa-qr-test');
 const fetcher=vi.fn().mockResolvedValue(Response.json({fields:{id:{stringValue:'VR-QR-QA-001'},name:{stringValue:'Nombre original'}}}));vi.stubGlobal('fetch',fetcher);
 const imported=await mutate({...asset,code:'FAKE',name:'Fake name',inventoryId:'vr-qr-qa-001'},staff);
 const row=(await db.query('SELECT * FROM inventory_unit WHERE id=$1',[imported.id])).rows[0];
 expect(row).toMatchObject({asset_tag:'VR-QR-QA-001',asset_name:'Nombre original',source_inventory_id:'VR-QR-QA-001'});
 await expect(mutate({...asset,code:' vr-qr-qa-001 '},staff)).rejects.toMatchObject({status:409});
 // Fresh Response for each lookup, matching real fetch behavior.
 fetcher.mockImplementation(async()=>Response.json({fields:{id:{stringValue:'VR-QR-QA-001'},name:{stringValue:'Nombre original'}}}));
 await expect(mutate({...asset,inventoryId:'VR-QR-QA-001'},staff)).rejects.toMatchObject({status:409});
 await expect(mutate({...asset,id:imported.id,code:'RENAMED'},staff)).rejects.toMatchObject({status:422});
 await mutate({...asset,id:imported.id,code:'VR-QR-QA-001',name:'Nombre original',notes:'Inspeccionado'},staff);
 expect((await operationsData()).assets.find(a=>a.id===imported.id)).toMatchObject({asset_name:'Nombre original',notes:'Inspeccionado'});
});
it('database uniqueness protects direct writes with different case and whitespace',async()=>{
 const equipment=(await db.query("SELECT id FROM equipment WHERE code='QUEST3'")).rows[0].id;
 await expect(db.query("INSERT INTO inventory_unit(equipment_id,asset_tag) VALUES($1,' qr-qa-001 ')",[equipment])).rejects.toMatchObject({code:'23505'});
});
