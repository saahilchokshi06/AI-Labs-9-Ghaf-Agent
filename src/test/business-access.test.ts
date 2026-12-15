import { describe, expect, it } from 'vitest';
import { requireCustomer } from '@/lib/viewer.server';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';
function caller(accountId:string, ids:string[], role='customer') {
  const from=(table:string)=>({select:()=>({eq:()=>table==='account_links'?{maybeSingle:async()=>({data:{account_id:accountId,ui_language:'en'}})}:Promise.resolve({data:table==='user_roles'?[{role}]:ids.map(customer_id=>({customer_id})),error:null})})});
  return {userId:'test-user',supabase:{from} as unknown as SupabaseClient<Database>};
}
describe('Server business guard',()=>{
  it('allows CU-00442 to act for its linked CU-00436 business',async()=>{await expect(requireCustomer(caller('CU-00442',['CU-00442','CU-00436','CU-00435']),'CU-00436')).resolves.toMatchObject({accountId:'CU-00442',role:'customer'});});
  it('blocks CU-01441 from another login’s business',async()=>{await expect(requireCustomer(caller('CU-01441',['CU-01441']),'CU-00436')).rejects.toThrow('Unauthorized');});
  it('does not give staff customer access through a forged business link',async()=>{await expect(requireCustomer(caller('SO-01',['CU-00436'],'service_officer'),'CU-00436')).rejects.toThrow('Unauthorized');});
});