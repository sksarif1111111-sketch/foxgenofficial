import {createFileRoute} from '@tanstack/react-router';
import {authenticateCronRequest} from '@/integrations/supabase/cron-auth';
export const Route=createFileRoute('/api/public/cron/marketplace')({server:{handlers:{POST:async({request})=>{
  const denied=await authenticateCronRequest(request);if(denied)return denied;
  try{const{runMarketplaceJobs}=await import('@/lib/marketplace-jobs.server');const{recordCronRun}=await import('@/lib/cron-runs.server');const delivery=await recordCronRun('delivery-jobs-sender',runMarketplaceJobs);const {runBotAlertJobs}=await import('@/lib/bot-alerts.server');const{scheduleRequestWork}=await import('@/lib/request-work.server');await scheduleRequestWork('bot-alert-sender',()=>recordCronRun('bot-alert-sender',runBotAlertJobs));return Response.json({...delivery,alerts:'started'});}catch{return Response.json({ok:false,error:'JOBS_UNAVAILABLE'},{status:503});}
}}}});