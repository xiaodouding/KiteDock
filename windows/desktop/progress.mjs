import {open,realpath} from 'node:fs/promises';
import {join,relative} from 'node:path';
import {homedir} from 'node:os';

// A different app-server can reconstruct a live turn as interrupted. Require
// matching, recent on-disk activity. Never export event content or tool names.
export function phaseFromTail(lines,turnId,now=Date.now()){
  let matched=false,at=0;
  const pending=new Set();
  for(const line of lines){
    if(!line)continue;
    let e;try{e=JSON.parse(line)}catch{return ''}
    const p=e.payload;
    if(!p)continue;
    if(e.type==='event_msg'&&p.type==='task_started'){
      matched=false;pending.clear();
    }
    if(p.turn_id&&p.turn_id!==turnId){matched=false;pending.clear();continue}
    if(e.type==='event_msg'&&['task_complete','turn_aborted','turn_complete','task_failed'].includes(p.type)){
      if(p.turn_id===turnId)return '';
      matched=false;pending.clear();
    }
    else if(p.turn_id===turnId&&((e.type==='event_msg'&&['task_started','item_completed'].includes(p.type))||e.type==='turn_context')){
      matched=true;at=Date.parse(e.timestamp);
    }else if(matched&&e.type==='response_item'&&p.call_id){
      if(['function_call','custom_tool_call'].includes(p.type))pending.add(p.call_id);
      if(['function_call_output','custom_tool_call_output'].includes(p.type))pending.delete(p.call_id);
      at=Date.parse(e.timestamp);
    }
  }

  const age=now-at;
  if(!matched||!Number.isFinite(age)||age< -5000||age>300000)return '';
  if(age>90000)return 'waiting';
  return pending.size?'executing':'thinking';
}
let cache;
export async function progress(target,turn,locate){
  if(!turn?.id||!turn.startedAt||turn.completedAt!=null||turn.error||!['interrupted','inProgress'].includes(turn.status))return null;
  try{
    if(cache?.target!==target||cache.turn!==turn.id){
      const t=await locate();
      if(t.id!==target||!t.path||!/^[a-f0-9-]{36}$/.test(target))return null;
      const root=await realpath(join(process.env.CODEX_HOME||join(homedir(),'.codex'),'sessions'));
      const path=await realpath(t.path),rel=relative(root,path).replaceAll('\\','/');
      if(!/^\d{4}\/\d\d\/\d\d\/rollout-[^/]+\.jsonl$/.test(rel)||!rel.endsWith('-'+target+'.jsonl'))return null;
      cache={target,turn:turn.id,path};
    }
    const f=await open(cache.path,'r');
    try{
      const {size}=await f.stat(),start=Math.max(0,size-524288),buf=Buffer.alloc(size-start);
      const {bytesRead}=await f.read(buf,0,buf.length,start);
      const lines=buf.toString('utf8',0,bytesRead).split('\n');
      if(start)lines.shift();lines.pop(); // ignore partial records
      const phase=phaseFromTail(lines,turn.id);
      return phase?{phase,started:turn.startedAt}:null;
    }finally{await f.close()}
  }catch{return null}
}
