import {afterEach,beforeEach,expect,it,vi} from 'vitest';
const mocks=vi.hoisted(()=>({requireStaff:vi.fn(),query:vi.fn(),lookup:vi.fn()}));
vi.mock('@/server/auth',()=>({requireStaff:mocks.requireStaff}));
vi.mock('@/server/db',()=>({pool:()=>({query:mocks.query})}));
vi.mock('@/server/inventory-source',()=>({lookupInventoryItem:mocks.lookup}));
import {GET} from '@/app/api/v1/operations/inventory-source/route';
import {HttpError} from '@/server/http';
const request=(code='vr-001')=>new Request(`https://rentatech.example/api/v1/operations/inventory-source?code=${encodeURIComponent(code)}`);
beforeEach(()=>{mocks.requireStaff.mockResolvedValue({role:'admin'});mocks.query.mockResolvedValue({rowCount:0});mocks.lookup.mockResolvedValue({id:'VR-001',name:'Visor'});});
afterEach(()=>vi.resetAllMocks());
it.each([401,403])('requires an administrator (%i)',async status=>{
 mocks.requireStaff.mockRejectedValue(new HttpError(status,'FORBIDDEN','Acceso denegado'));
 expect((await GET(request())).status).toBe(status);expect(mocks.query).not.toHaveBeenCalled();expect(mocks.lookup).not.toHaveBeenCalled();
});
it('blocks duplicates before consulting Firebase',async()=>{
 mocks.query.mockResolvedValue({rowCount:1});const response=await GET(request());expect(response.status).toBe(409);
 expect((await response.json()).error.message).toContain('VR-001');expect(mocks.lookup).not.toHaveBeenCalled();
});
it('returns the original ID and name with caching disabled',async()=>{
 const response=await GET(request());expect(response.status).toBe(200);expect(response.headers.get('Cache-Control')).toBe('no-store');expect(await response.json()).toEqual({id:'VR-001',name:'Visor'});expect(mocks.lookup).toHaveBeenCalledWith('VR-001');
});
it('rejects malformed QR input',async()=>{expect((await GET(request('https://example.com'))).status).toBe(422);expect(mocks.query).not.toHaveBeenCalled();});
