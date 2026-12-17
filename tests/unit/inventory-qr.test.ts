import {afterEach,expect,it,vi} from 'vitest';
import {normalizeAssetCode,parseInventoryQr} from '@/lib/inventory-qr';
import {lookupInventoryItem} from '@/server/inventory-source';

afterEach(()=>{vi.unstubAllGlobals();vi.unstubAllEnvs();});
it('reads existing URL labels and physical reader IDs',()=>{
 expect(parseInventoryQr('https://inventario.example/?equipo=VR-001')).toBe('VR-001');
 expect(parseInventoryQr(' vr-001\r\n')).toBe('VR-001');
 expect(normalizeAssetCode(' vr-001 ')).toBe('VR-001');
});
it.each(['','https://example.com','https://example.com?equipo=','https://example.com?equipo=VR-001&equipo=VR-002','javascript:alert(1)','../VR-001','VR/001'])('rejects invalid QR content: %s',value=>expect(()=>parseInventoryQr(value)).toThrow());
it('fetches only ID and name from the configured project, never the QR URL',async()=>{
 vi.stubEnv('INVENTORY_FIREBASE_PROJECT_ID','sosa-qr-test');
 const fetcher=vi.fn().mockResolvedValue(Response.json({fields:{id:{stringValue:'VR-001'},name:{stringValue:'Meta Quest 3'}}}));vi.stubGlobal('fetch',fetcher);
 expect(await lookupInventoryItem('https://untrusted.example/?equipo=VR-001')).toEqual({id:'VR-001',name:'Meta Quest 3'});
 expect(fetcher.mock.calls[0][0]).toBe('https://firestore.googleapis.com/v1/projects/sosa-qr-test/databases/(default)/documents/inventoryItems/VR-001?mask.fieldPaths=id&mask.fieldPaths=name');
});
it.each([[404,'INVENTORY_ITEM_NOT_FOUND'],[403,'INVENTORY_UNAVAILABLE'],[500,'INVENTORY_UNAVAILABLE']])('handles source status %i',async(status,code)=>{
 vi.stubEnv('INVENTORY_FIREBASE_PROJECT_ID','sosa-qr-test');vi.stubGlobal('fetch',vi.fn().mockResolvedValue(new Response(null,{status})));
 await expect(lookupInventoryItem('VR-001')).rejects.toMatchObject({code});
});
it('reports connection failures and invalid source documents',async()=>{
 vi.stubEnv('INVENTORY_FIREBASE_PROJECT_ID','sosa-qr-test');const fetcher=vi.fn().mockRejectedValue(Error('timeout'));vi.stubGlobal('fetch',fetcher);
 await expect(lookupInventoryItem('VR-001')).rejects.toMatchObject({code:'INVENTORY_UNAVAILABLE'});
 fetcher.mockResolvedValue(Response.json({fields:{id:{stringValue:'VR-002'},name:{stringValue:'Other'}}}));
 await expect(lookupInventoryItem('VR-001')).rejects.toMatchObject({code:'INVALID_INVENTORY_ITEM'});
});
it('supports manual fallback when the source is not configured',async()=>{
 vi.stubEnv('INVENTORY_FIREBASE_PROJECT_ID','');
 await expect(lookupInventoryItem('VR-001')).rejects.toMatchObject({code:'INVENTORY_NOT_CONFIGURED'});
});
