import {pictures} from './preview.mjs';
import {progress} from './progress.mjs';
import {connection} from './shared.mjs';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {findDesktop,wakeDesktop} from './wake.mjs';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
export const run=promisify(execFile);

const desktop=connection()?findDesktop(process.env.DIRECTOR_EXE):null;
const reader={request:(...a)=>connection().request(...a)};
export function closeReader(){connection()?.close()}
export function messages(turns){
  const list=[];
  for(const t of [...turns].reverse())for(const i of t.items){
    if(!['userMessage','agentMessage'].includes(i.type))continue;
    let text=i.type==='userMessage'?i.content.filter(c=>c.type==='text').map(c=>c.text).join('\n'):i.text;
    const original=text;
    if(i.type==='userMessage'){
      if(/^\s*(<environment_context>|# AGENTS\.md instructions|<codex_delegation>|<permissions instructions>)/.test(text))continue;
      if(/^\s*# Files mentioned by the user:/.test(text)&&text.includes('## My request:')){
        const [header,...request]=text.split('## My request:');
        const names=[...header.matchAll(/^## (.+?): [^\r\n]+/gm)].map(m=>'附件：'+m[1]);
        text=[request.join('## My request:').trim(),...names].filter(Boolean).join('\n');
      }
      if(!text.trim()&&i.content.some(c=>c.type==='image'||c.type==='localImage'))text='[电脑发送的图片]';
    }
    if(!text?.trim())continue;
    list.push(pictures({id:(i.type==='userMessage'&&i.clientId)||i.id||t.id+':'+list.length,role:i.type==='userMessage'?'me':i.phase==='commentary'?'progress':'reply',text:text.length>6000?text.slice(0,6000)+'…（长消息请在电脑查看）':text,time:t.startedAt},i,original));
  }
  return list.slice(-24);
}

export async function choices(one,archived=false){
  const rows=new Map(),pages=new Set();let cursor;
  do{
    if(pages.has(cursor))throw Error('Repeated cursor');pages.add(cursor);
    const result=await reader.request('thread/list',{limit:100,archived,cursor,modelProviders:[],sortKey:'updated_at',currentAccountOnly:true,useStateDbOnly:true,includedThreadIds:one?[one]:undefined});
    for(const t of result.data){
      if(t.parentThreadId||t.ephemeral||t.source?.subAgent||t.canAcceptDirectInput===false||!(/^[a-f0-9-]{36}$/.test(t.id)))continue;
      const receipt=result.readStates?.[t.id];
      const title=(t.name?.trim()||'未命名聊天').slice(0,100);
      rows.set(t.id,{id:t.id,title,name:title+' · '+t.id.slice(-6),revision:receipt?.revision,unread:!!receipt?.firstUnread,updated:t.updatedAt});
    }
    cursor=result.nextCursor;
  }while(cursor);
  return [...rows.values()];
}
// Only the main chat needs an attention badge. Never send approval data or tool arguments.
export function attention(status){
  if(status?.type!=='active'||!Array.isArray(status.activeFlags))return '';
  if(status.activeFlags.includes('waitingOnApproval'))return 'approval';
  return status.activeFlags.includes('waitingOnUserInput')?'input':'';
}
export function completedReply(turns){
  return turns.find(t=>t.status==='completed'&&t.items.some(i=>i.type==='agentMessage'&&i.phase!=='commentary'&&i.text?.trim()))?.id||'';
}
let checked;
export async function read(target,main=false){
  const result=await reader.request('thread/turns/list',{threadId:target,limit:6,itemsView:'full',sortDirection:'desc'});
  const turn=result.data[0];
  let metadata;
  const locate=()=>metadata??=reader.request('thread/read',{threadId:target,includeTurns:false}).then(r=>r.thread);
  const activity=await progress(target,turn,locate);
  const view={messages:messages(result.data),activity};
  if(main){
    view.done=completedReply(result.data);
    if(turn?.status==='inProgress'||activity){
      if(checked?.target!==target||checked.turn!==turn?.id||Date.now()>=checked.until){
        try{
          const t=await locate();
          if(t.id===target)checked={target,turn:turn.id,until:Date.now()+3500,attention:attention(t.status)};
        }catch{/* A failed metadata read must not suppress normal messages. */}
      }
      if(checked?.target===target&&checked.turn===turn?.id)view.attention=checked.attention;
    }else{checked=null;view.attention=''}
  }
  return view;
}
export async function queuedIds(target){
  const {data,nextCursor}=await reader.request('thread/queue/list',{threadId:target,limit:100});
  // Never forward unrelated desktop queue contents or mistake a partial page for an empty queue.
  return nextCursor?null:new Set(data.map(q=>q.clientUserMessageId));
}
async function status(threadId){
  const {thread:t}=await reader.request('thread/read',{threadId,includeTurns:false});
  if(t.id!==threadId||!['active','idle','notLoaded'].includes(t.status?.type))throw Error('Unknown state');
  return t.status.type;
}
export async function send(text,id,target,valid){
  const payload={threadId:target,clientUserMessageId:id,input:[{type:'text',text}]};
  const state=await status(target);
  if(state==='active'){
    const {data}=await reader.request('thread/turns/list',{threadId:target,limit:1,itemsView:'notLoaded',sortDirection:'desc'});
    const live=data[0];
    if(!live?.id||live.status!=='inProgress'||!valid())throw Error('Turn changed');
    const ack=await reader.request('turn/steer',{...payload,expectedTurnId:live.id});
    if(ack.turnId!==live.id)throw Error('Unconfirmed steer');
    return 'steered';
  }
  if(!valid())throw Error('Session changed');
  const {queuedSubmission:q}=await reader.request('thread/queue/add',payload);
  if(!q?.id||q.clientUserMessageId!==id)throw Error('unconfirmed');
  if(state==='notLoaded')wakeDesktop(desktop,target);
  return 'queued';
}
export async function manage(op,row,name,valid,workspace){
  const threadId=row?.id;
  const write=(method,params)=>{if(!valid())throw Error('Session changed');return reader.request(method,params)};
  if(op==='new'||op==='fork'){
    let t;
    if(op==='new'){
      const cwd=workspace||join(process.env.LOCALAPPDATA,'KiteDock','手机工作区');await mkdir(cwd,{recursive:true});
      t=(await write('thread/start',{cwd,ephemeral:false})).thread;
    }else t=(await write('thread/fork',{threadId,ephemeral:false})).thread;
    if(!t?.id||t.id===threadId||t.ephemeral)throw Error('New chat unconfirmed');
    await write('thread/name/set',{threadId:t.id,name});
    return {id:t.id,title:name,name:name+' · '+t.id.slice(-6)};
  }
  if(op==='rename')return write('thread/name/set',{threadId,name});
  if(op==='read'||op==='unread')return write('thread/readState/update',{threadId,expectedRevision:row.revision,operation:{type:op}});
  if(op==='archive'||op==='delete'){
    const q=await queuedIds(threadId);
    if(!q||q.size||await status(threadId)==='active')throw Error('Busy');
    return write('thread/'+op,{threadId});
  }
  throw Error('Unsupported');
}
