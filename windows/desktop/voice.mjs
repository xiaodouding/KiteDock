import {randomUUID} from 'node:crypto';

// CapsWriter expects 16 kHz mono float32 samples on its loopback socket.
export function transcribe(pcm){
  const audio=Buffer.alloc(pcm.length*2);
  let peak=0;
  for(let i=0;i<pcm.length;i+=2){
    const sample=pcm.readInt16LE(i);
    peak=Math.max(peak,Math.abs(sample));audio.writeFloatLE(sample/32768,i*2);
  }
  if(peak<32)return Promise.resolve('');
  return new Promise((resolve,reject)=>{
    const task_id=randomUUID();
    const socket=new WebSocket('ws://127.0.0.1:6016/','binary');
    const timeout=setTimeout(()=>finish(null),18000);
    let done=false;
    function finish(text){
      if(done)return;
      done=true;clearTimeout(timeout);socket.close();
      if(typeof text==='string')resolve(text.trim());else reject(Error('Speech unavailable'));
    }
    socket.onerror=socket.onclose=()=>finish(null);
    socket.onopen=()=>{
      try{socket.send(JSON.stringify({task_id,source:'mic',is_final:true,time_start:Date.now()/1000-pcm.length/32000,
        language:'auto',data:audio.toString('base64')}))}catch{finish(null)}
    };
    socket.onmessage=event=>{
      try{
        const msg=JSON.parse(event.data);
        if(msg.task_id===task_id&&msg.is_final===true)finish(msg.text);
      }catch{finish(null)}
    };
  });
}

let working=false;
export async function voice(req,valid,reply){
  const size=Number(req.headers['content-length']);
  if(!valid())return reply(401);
  if(req.headers['content-type']!=='application/octet-stream')return reply(415);
  if(size>30*32000)return reply(413);
  if(!Number.isInteger(size)||size<8000||size%2)return reply(400);
  if(working)return reply(429);
  working=true;
  try{
    const chunks=[];let count=0;
    for await(const part of req){
      count+=part.length;if(count>size)return reply(413);
      chunks.push(part);
    }
    if(count!==size)return reply(400);
    if(!valid())return reply(401);
    const text=await transcribe(Buffer.concat(chunks));
    if(!valid())return reply(401);
    return reply(200,{text});
  }catch{return reply(503)}finally{working=false}
}
