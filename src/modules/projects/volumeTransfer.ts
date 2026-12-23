import { apiClient } from '../../shared/api/client'
import { createApiError } from '../../shared/api/errors'
import { getSession, subscribeToSessionCleared } from '../identity/session'

export const maxTransfer = 256 * 1024 * 1024
const block = 512 * 1024
const ttl = 30 * 60 * 1000
type Target = {runtime_id:string;runtime_target_id:string}
type Location = {mount:string;dir:string;file:string}
export type Checkpoint = {
  key:string; id:string; path:Location; size:number; offset:number
  source?: File; upload?:boolean; expires:number
}

async function encode(file: Blob) {
  const bytes = new Uint8Array(await file.arrayBuffer())
  let text = ''
  for (let i = 0; i < bytes.length; i += 16384) {
    text += String.fromCharCode(...bytes.subarray(i, i + 16384))
  }
  return btoa(text)
}

const registry='owndock.transfer.keys.v1'
function tracked():string[] {
  return (sessionStorage.getItem(registry)??'').split(',').filter(k=>/^[0-9a-f]{64}$/.test(k))
}

subscribeToSessionCleared(()=>{
  const keys=tracked()
  sessionStorage.removeItem(registry)
  for (const key of keys) void erase(key).catch(()=>undefined)
})

async function keyFor(project:string,target:Target) {
  const token = getSession()?.accessToken
  if (!token) throw new Error('Session expired')
  const bytes = new TextEncoder().encode(JSON.stringify([token,project,target.runtime_target_id,target.runtime_id]))
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))
  return Array.from(hash,b=>b.toString(16).padStart(2,'0')).join('')
}

async function store<T>(op:(s:IDBObjectStore)=>IDBRequest<T>):Promise<T> {
  const db = await new Promise<IDBDatabase>((resolve,reject)=>{
    const open = indexedDB.open('owndock-transfers',1)
    open.onupgradeneeded=()=>open.result.createObjectStore('parts')
    open.onsuccess=()=>resolve(open.result)
    open.onerror=()=>reject(open.error ?? new Error("Storage unavailable"))
  })
  try {
    return await new Promise<T>((resolve,reject)=>{
      const tx=db.transaction('parts','readwrite')
      const req=op(tx.objectStore('parts'))
      tx.oncomplete=()=>resolve(req.result)
      tx.onabort=()=>reject(tx.error ?? new Error("Storage unavailable"))
    })
  } finally { db.close() }
}

function erase(key:string) {
  return store(s=>s.delete(IDBKeyRange.bound(key,key+'~')))
}

export async function findTransfer(project:string,target:Target):Promise<Checkpoint|undefined> {
  const key=await keyFor(project,target)
  const keys=await store(s=>s.getAllKeys())
  for (const entry of keys) {
    if (typeof entry!=='string' || entry.includes('/')) continue
    const meta:Checkpoint|undefined=await store<Checkpoint|undefined>(s=>s.get(entry) as IDBRequest<Checkpoint|undefined>)
    if (meta && meta.expires<=Date.now()) await erase(entry)
  }
  const meta:Checkpoint|undefined=await store<Checkpoint|undefined>(s=>s.get(key) as IDBRequest<Checkpoint|undefined>)
  if (!meta || meta.expires<=Date.now()) return undefined
  if (meta.upload) {
    const file:File=await store<File>(s=>s.get(key+'/source') as IDBRequest<File>)
    if (!file) { await erase(key); return undefined }
    meta.source=file
  }
  return meta
}

async function request(project:string,target:Target,job:Checkpoint,action:'put_part'|'get_part'|'cancel_part',data?:string) {
  const {id,size,offset,path}=job
  const result = await apiClient.POST('/api/v1/projects/{project_id}/runtime-inventory',{
    params:{path:{project_id:project}},
    body:{runtime_id:target.runtime_id,runtime_target_id:target.runtime_target_id,action,
      task:{...path,transfer:{id,size,offset,resume:true},...(data===undefined?{}:{data})}},
  })
  if (!result.data) throw createApiError(result.error,result.response)
  return result.data
}

export async function cancelTransfer(project:string,target:Target,job:Checkpoint) {
  await request(project,target,job,'cancel_part').catch(()=>undefined)
  await erase(job.key)
}

export async function volumeTransfer(
  project:string,target:Target,path:Location,source:File|undefined,
  progress:(percent:number)=>void,signal:AbortSignal,previous?:Checkpoint,
) {
  const key=await keyFor(project,target)
  if (previous && (previous.key!==key || previous.expires<=Date.now())) throw new Error('Session expired')
  const job:Checkpoint=previous ? {...previous} : {
    key,path,id:crypto.randomUUID().replaceAll('-',''),size:source?.size ?? 0,
    offset:0,expires:Date.now()+ttl,...(source?{source}:{}),
  }
  const meta=()=>({key,upload:!!source,id:job.id,path:job.path,offset:job.offset,size:job.size,expires:job.expires})
  if (!previous) {
    if (await store(s=>s.getKey(key))) throw new Error('Transfer pending')
    sessionStorage.setItem(registry,[...new Set([...tracked(),key])].join(','))
    await store(s=>s.add(meta(),key))
    if (source) {
      try { await store(s=>s.put(source,key+'/source')) }
      catch (error) { await erase(key); throw error }
    }
  }
  try {
    do {
      signal.throwIfAborted()
      const chunk=source?await encode(source.slice(job.offset,job.offset+block)):undefined
      const result=await request(project,target,job,source?'put_part':'get_part',chunk)
      if (!getSession() || await keyFor(project,target)!==key) {
        await erase(key)
        throw new Error('Session expired')
      }
      if (!source && !job.offset) job.size=result.size ?? 0
      if (job.size>maxTransfer || job.size<0 || job.size!==(result.size??0)) throw new Error('Invalid file size')
      const length=Math.min(job.size-job.offset,block)
      if (!source) {
        const bytes=Uint8Array.from(atob(result.data??''),c=>c.charCodeAt(0))
        if (bytes.length!==length) throw new Error('Incomplete file')
        await store(s=>s.put(new Blob([bytes]),key+'/'+job.offset))
      }
      job.offset+=length
      job.expires=Date.now()+ttl
      progress(job.size?Math.floor(job.offset*100/job.size):100)
      if (job.offset<job.size) await store(s=>s.put(meta(),key))
    } while(job.offset<job.size)
    if (!source) {
      const parts:Blob[]=[]
      for (let pos=0;pos<job.size;pos+=block) {
        const part:Blob=await store<Blob>(s=>s.get(key+'/'+pos) as IDBRequest<Blob>)
        if (!part || part.size!==Math.min(block,job.size-pos)) throw new Error('Incomplete file')
        parts.push(part)
      }
      const link=document.createElement('a')
      link.href=URL.createObjectURL(new Blob(parts,{type:'application/octet-stream'}))
      link.download=path.file
      link.click()
      setTimeout(()=>URL.revokeObjectURL(link.href),30000)
    }
    await erase(key)
  } catch(error) {
    if (signal.aborted && signal.reason!=='pause') await cancelTransfer(project,target,job)
    throw error
  }
}
