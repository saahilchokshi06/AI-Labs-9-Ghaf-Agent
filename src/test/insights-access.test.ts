import { describe,expect,it } from 'vitest';
import { requireStaff } from '@/lib/viewer.server';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';
function caller(role:string,id:string){
 const from=(table:string)=>({select:()=>({eq:()=>table==='account_links'?{maybeSingle:async()=>({data:{account_id:id,ui_language:'en'}})}:Promise.resolve({data:table==='user_roles'?[{role}]:[],error:null})})});
 return {userId:'test-user',supabase:{from} as unknown as SupabaseClient<Database>};
}
describe('Insights staff authorization',()=>{
 it.each([['service_officer','SO-01'],['compliance_officer','CO-01'],['senior_compliance_officer','SCO-01']])('allows %s',async(role,id)=>{await expect(requireStaff(caller(role,id))).resolves.toMatchObject({role,accountId:id});});
 it('denies a customer even with a staff-looking ID',async()=>{await expect(requireStaff(caller('customer','SO-01'))).rejects.toThrow('Unauthorized');});
});
