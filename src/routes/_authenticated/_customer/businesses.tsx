import { createFileRoute } from '@tanstack/react-router';
import { BusinessesPage } from '@/components/ghaf/BusinessesPage';
import { getMyBusinesses } from '@/lib/businesses.functions';
import { BUSINESS_STRINGS } from '@/lib/businesses-i18n';
import { useAppState } from '@/components/ghaf/app-state';
export const Route=createFileRoute('/_authenticated/_customer/businesses')({
  loader:({context})=>context.queryClient.ensureQueryData({queryKey:['businesses',context.viewer.accountId],queryFn:()=>getMyBusinesses()}),
  head:()=>({meta:[{title:'Your businesses · Ghaf Bank'},{name:'description',content:'Open a linked business and see its own documents and review.'},{property:'og:title',content:'Your businesses · Ghaf Bank'},{property:'og:description',content:'Open a linked business and see its own documents and review.'},{property:'og:type',content:'website'},{name:'twitter:card',content:'summary'}]}),
  component:BusinessesPage,
  errorComponent:BusinessError,
  notFoundComponent:BusinessError,
});
function BusinessError(){const {lang}=useAppState();return <p role="alert" className="p-6">{BUSINESS_STRINGS[lang].error}</p>;}