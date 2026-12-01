import {handleUpload} from '@vercel/blob/client';
import {actor,checkOrigin} from './gic.js';
import {db} from '../backend/db.mjs';
export default async function handler(req,res) {
 res.setHeader('Cache-Control','no-store');
 try {
  if(req.method!=='POST')return res.status(405).end();
  const result=await handleUpload({body:req.body,request:req,
   onBeforeGenerateToken:async pathname=>{
    checkOrigin(req);const user=await actor(req);
    const f=(await db().query("SELECT * FROM gic.files WHERE pathname=$1 AND owner_id=$2 AND NOT verified AND created_at>now()-interval '1 hour'",[pathname,user.id])).rows[0];
    if(!f)throw Error('Upload not authorized');
    return {addRandomSuffix:false,allowOverwrite:false,maximumSizeInBytes:Number(f.size),validUntil:Date.now()+3600000,tokenPayload:JSON.stringify({id:f.id})};
   },onUploadCompleted:async()=>{ /* Explicit completion endpoint verifies size before reference commit. */ }
  });return res.json(result);
 }catch(e){return res.status(e.status||400).json({error:e.message});}
}
