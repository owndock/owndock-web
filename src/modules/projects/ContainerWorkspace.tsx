import { ContainerDiagnostics } from './ContainerDiagnostics'
import { Alert, Progress, Button, Drawer, Input, InputNumber, Popconfirm, Space, Typography } from 'antd'
import { Select } from '../../shared/ui/Select'
import { maxTransfer, volumeTransfer, findTransfer, cancelTransfer, type Checkpoint } from './volumeTransfer'
import { useState } from 'react'
import { apiClient } from '../../shared/api/client'
import { createApiError } from '../../shared/api/errors'
import type { RuntimeInventoryState } from './api'

type Action = 'inspect' | 'files' | 'read' | 'write' | 'limits' | 'autoscale' | 'upload' | 'download' | 'mkdir' | 'replicas'
type Scale = { min_milli: number; max_milli: number }
type Replicas = {min:number;max:number}
type Task = { replicas?:Replicas; scale?: Scale; dir?: string; data?: string; mount?: string; file?: string; text?: string; cpu_milli?: number; memory_mib?: number }

export function ContainerWorkspace({ project, item, english }: { project: string; item: RuntimeInventoryState; english: boolean }) {
  const [open,setOpen] = useState(false)
  const [pending,setPending] = useState(false)
  const [mounts,setMounts] = useState<string[]>([])
  const [mount,setMount] = useState('')
  const [files,setFiles] = useState<string[]>([])
  const [file,setFile] = useState('')
  const [text,setText] = useState('')
  const [cpu,setCpu] = useState(0)
  const [memory,setMemory] = useState(0)
  const [notice,setNotice] = useState('')
  const [error,setError] = useState('')
  const [replicas,setReplicas] = useState<Replicas>()
  const [ready,setReady] = useState(0)
  const [minimum,setMinimum] = useState(1)
  const [maximum,setMaximum] = useState(3)
  const [percent,setPercent] = useState(0)
  const [checkpoint,setCheckpoint]=useState<Checkpoint>()
  const [transfer,setTransfer] = useState<AbortController>()
  const [scale,setScale] = useState<Scale>()
  const [low,setLow] = useState(100)
  const [high,setHigh] = useState(1000)
  const [dir,setDir] = useState('')
  const [directories,setDirectories] = useState<string[]>([])
  const [truncated,setTruncated] = useState(false)
  const [upload,setUpload] = useState<File>()
  const validName = (name:string) => /^[a-zA-Z0-9_][a-zA-Z0-9._-]{0,99}$/.test(name)
  const bytes = new TextEncoder().encode(text).length
  async function perform(action: Action, task: Task = {}, resume?:Checkpoint) {
    setPending(true)
    setError('')
    setNotice('')
    try {
      if (action==='upload' || action==='download') {
        const controller = new AbortController()
        setTransfer(controller)
        setPercent(resume?.size ? Math.floor(resume.offset*100/resume.size) : 0)
        const name = task.file!
        try {
          await volumeTransfer(project,item,resume?.path ?? {mount,dir,file:name},action==='upload'?resume?.source ?? upload:undefined,setPercent,controller.signal,resume)
          setCheckpoint(undefined)
        } catch(error) {
          const saved=await findTransfer(project,item)
          setCheckpoint(saved)
          if (saved) {
            setError(english?'Transfer paused. Resume within 30 minutes in this session.':'传输已暂停，请在本次登录的 30 分钟内继续。')
            return
          }
          throw error
        }
        if (action==='upload') {
          if (!resume || (resume.path.mount===mount && resume.path.dir===dir)) setFiles(old=>[...new Set([...old,name])])
          setUpload(undefined)
          setFile('')
          setText('')
        }
        setNotice(english ? 'Transfer complete' : '传输完成')
        return
      }
      const {data,error,response} = await apiClient.POST('/api/v1/projects/{project_id}/runtime-inventory',{
        params:{path:{project_id:project}},
        body:{runtime_id:item.runtime_id,runtime_target_id:item.runtime_target_id,action,task},
      })
      if (!data) throw createApiError(error,response)
      if (action === 'inspect' || action === 'limits' || action === 'autoscale' || action === 'replicas') {
        setReplicas(data.replicas)
        setReady(data.ready ?? 0)
        setMinimum(data.replicas?.min ?? 1)
        setMaximum(data.replicas?.max ?? 3)
        setScale(data.scale)
        setLow(data.scale?.min_milli ?? Math.max(10,Math.floor(data.cpu_milli/2)))
        setHigh(data.scale?.max_milli ?? Math.min(64000,Math.max(1000,data.cpu_milli*2)))
        setCpu(data.cpu_milli)
        setMemory(data.memory_mib)
      }
      if (action === 'inspect') {setMounts(data.mounts ?? []);setCheckpoint(await findTransfer(project,item).catch(()=>undefined))}
      if (action === 'files') {
        clear()
        setDir(task.dir ?? '')
        setDirectories(data.directories ?? [])
        setTruncated(!!data.truncated)
        setFiles(data.files ?? [])
      }
      if (action === 'mkdir') {
        setDirectories(old=>[...old,file])
        setFile('')
        setText('')
      }
      if (action === 'read') setText(data.text ?? '')
      if (action === 'write') setFiles(old => [...new Set([...old,file])])
      if (['limits','write','mkdir','replicas','autoscale'].includes(action)) setNotice(english ? 'Changes applied' : '修改已生效')
    } catch (e) {
      if (e instanceof DOMException && e.name==='AbortError') setError(english ? 'Transfer cancelled' : '已取消传输')
      else if (action==='replicas') setError(english ? 'Check gateway, health check, resource limits and mounts.' : '请检查网关、健康检查、资源配额和挂载配置。')
      else setError(e instanceof Error ? e.message : (english ? 'Operation failed' : '操作失败'))
    } finally { setTransfer(undefined); setPending(false) }
  }
  function clear() { setUpload(undefined); setDir(''); setDirectories([]); setTruncated(false); setFile(''); setText(''); setFiles([]) }
  return <>
    <Button size="small" onClick={() => { clear(); setMount(''); setReplicas(undefined);setScale(undefined); setMounts([]); setCpu(0); setMemory(0); setOpen(true); void perform('inspect') }}>{english ? 'Files & limits' : '文件与配额'}</Button>
    <Drawer title={item.name} open={open} onClose={() => { clear(); setOpen(false) }} closable={!pending} keyboard={!pending} mask={{closable:!pending}} size={520}>
      <Space className="container-workspace" orientation="vertical" size="middle">
        {open && <ContainerDiagnostics project={project} item={item} english={english} />}
        {error && <Alert type="error" title={error} />}
        {notice && <Alert type="success" title={notice} />}
        <Typography.Title level={5}>{english ? 'Live resource limits' : '运行资源限制'}</Typography.Title>
        <Typography.Text type="secondary">{english ? 'Applies to this container. Redeploying restores the release settings.' : '仅修改当前容器，重新部署后使用发布版本的配置。'}</Typography.Text>
        <Space className="limit-fields" wrap>
          <label>{english ? 'CPU (m)' : 'CPU（毫核）'} <InputNumber disabled={pending || !!scale || !!replicas} min={10} max={64000} precision={0} value={cpu} onChange={n => setCpu(n ?? 0)} /></label>
          <label>{english ? 'Memory (MiB)' : '内存（MiB）'} <InputNumber disabled={pending || !!replicas} min={16} max={1048576} precision={0} value={memory} onChange={n => setMemory(n ?? 0)} /></label>
          <Popconfirm title={english ? 'Lowering memory may stop this container. Apply?' : '降低内存可能导致容器停止，确认修改？'} onConfirm={()=>perform('limits',{cpu_milli:cpu,memory_mib:memory})}>
            <Button disabled={pending || !!replicas || cpu<10 || memory<16}>{english ? 'Apply limits' : '应用配额'}</Button>
          </Popconfirm>
        </Space>
        <Typography.Title level={5}>{english ? 'Horizontal autoscaling' : '多副本自动扩缩容'}</Typography.Title>
        <Typography.Text>{replicas ? (english ? 'Ready' : '就绪副本')+' '+ready+' · '+replicas.min+' – '+replicas.max : (english ? 'Off' : '未启用')}</Typography.Text>
        <Typography.Paragraph type="secondary">{english ? 'Stateless services on one node only. Requires a managed gateway, health check, CPU and memory limits, no mounts or extra networks. Choose either CPU or replica scaling.' : '适用于同一节点上的无状态服务。需要受管网关、健康检查和 CPU、内存配额，不能挂载卷或额外网络。与 CPU 自动扩缩容二选一。'}</Typography.Paragraph>
        <Typography.Paragraph type="secondary">{english ? 'Add one replica after 3 samples at ≥80% average CPU usage. Remove one after 6 below 30%. Sample every 15 seconds, then wait 2 minutes after each change.' : '每 15 秒检查平均 CPU 配额使用率。连续 3 次达到 80% 增加一个副本，连续 6 次低于 30% 减少一个副本。调整后等待 2 分钟。'}</Typography.Paragraph>
        <Space className="limit-fields" wrap>
          <label>{english ? 'Min replicas' : '最少副本'} <InputNumber disabled={pending} min={1} max={8} precision={0} value={minimum} onChange={n=>setMinimum(n ?? 0)} /></label>
          <label>{english ? 'Max replicas' : '最多副本'} <InputNumber disabled={pending} min={1} max={8} precision={0} value={maximum} onChange={n=>setMaximum(n ?? 0)} /></label>
          <Popconfirm title={english ? 'Run additional copies of this service?' : '确认允许同时运行多个服务实例？'} onConfirm={()=>perform('replicas',{replicas:{min:minimum,max:maximum}})}>
            <Button disabled={pending || !!scale || !!mounts.length || cpu<10 || !memory || minimum<1 || maximum>8 || minimum>maximum}>{english ? 'Apply replica policy' : '应用副本策略'}</Button>
          </Popconfirm>
          {replicas && <Popconfirm title={english ? 'Return to one instance?' : '确认恢复为单实例？'} onConfirm={()=>perform('replicas')}><Button disabled={pending}>{english ? 'Disable scaling' : '停用副本策略'}</Button></Popconfirm>}
          <Button disabled={pending} onClick={()=>void perform('inspect')}>{english ? 'Refresh replicas' : '刷新副本'}</Button>
        </Space>
        <Typography.Title level={5}>{english ? 'Automatic CPU scaling' : 'CPU 自动扩缩容'}</Typography.Title>
        <Typography.Text>{scale ? (english ? 'Enabled' : '已启用') + ' · ' + scale.min_milli + ' – ' + scale.max_milli + ' m' : (english ? 'Off' : '未启用')}</Typography.Text>
        <Typography.Paragraph type="secondary">{english ? 'Applies to this service on this node across releases. Every 15s, check usage against the CPU limit. Raise it after 3 samples at 80% or higher, lower it after 6 below 30%. Two-minute cooldown. Set a CPU limit first.' : '仅对当前节点的这个服务生效，重新部署后保留。每 15 秒检查一次 CPU 配额使用率，连续 3 次达到 80% 就提高配额，连续 6 次低于 30% 就降低配额。调整后等待 2 分钟。请先设置 CPU 配额。'}</Typography.Paragraph>
        <Space className="limit-fields" wrap>
          <label>{english ? 'Min (m)' : '下限（毫核）'} <InputNumber disabled={pending} min={10} max={63999} precision={0} value={low} onChange={n=>setLow(n ?? 0)} /></label>
          <label>{english ? 'Max (m)' : '上限（毫核）'} <InputNumber disabled={pending} min={11} max={64000} precision={0} value={high} onChange={n=>setHigh(n ?? 0)} /></label>
          <Popconfirm title={english ? 'Adjust CPU limits automatically?' : '允许自动调整 CPU 配额？'} onConfirm={()=>perform('autoscale',{scale:{min_milli:low,max_milli:high}})}>
            <Button disabled={pending || !!replicas || cpu<=0 || low<10 || high>64000 || high<=low}>{english ? 'Apply policy' : '应用策略'}</Button>
          </Popconfirm>
          {scale && <Button disabled={pending} onClick={()=>void perform('autoscale')}>{english ? 'Disable' : '停用'}</Button>}
          <Button disabled={pending} onClick={()=>void perform('inspect')}>{english ? 'Refresh limits' : '刷新配额'}</Button>
        </Space>
        <Typography.Title level={5}>{english ? 'Managed volume files' : '受管卷文件'}</Typography.Title>
        {transfer && <><Progress percent={percent}/><Space>
          <Button onClick={()=>transfer.abort('pause')}>{english?'Pause':'暂停传输'}</Button>
          <Button onClick={()=>transfer.abort()}>{english?'Cancel transfer':'取消传输'}</Button>
        </Space></>}
        {checkpoint && !transfer && <Space orientation="vertical">
          <Typography.Text>{checkpoint.source?(english?'Upload':'上传'):(english?'Download':'下载')} · {[checkpoint.path.mount,checkpoint.path.dir,checkpoint.path.file].filter(Boolean).join('/')} · {Math.floor(checkpoint.offset/1024)} KiB</Typography.Text>
          <Space>
            <Button type="primary" disabled={pending} onClick={()=>void perform(checkpoint.source?'upload':'download',checkpoint.path,checkpoint)}>{english?'Resume transfer':'继续传输'}</Button>
            <Button disabled={pending} onClick={async()=>{setPending(true);try{await cancelTransfer(project,item,checkpoint);setCheckpoint(undefined);setError('')}finally{setPending(false)}}}>{english?'Discard':'放弃传输'}</Button>
          </Space>
        </Space>}
        {!mounts.length ? <Typography.Text>{pending ? '…' : english ? 'No managed volumes' : '未挂载受管卷'}</Typography.Text> : <>
          <Typography.Text type="secondary">{english ? 'Files up to 256 MiB. Files are cached in this browser for resuming within 30 minutes of interruption. Edit UTF-8 text up to 8 KiB. Use letters, digits, _, . or - in names.' : '单文件上限 256 MiB。浏览器会暂存文件，中断后 30 分钟内可在同一登录会话继续。在线编辑限 8 KiB 的 UTF-8 文本。名称支持英文字母、数字、下划线、点和短横线。'}</Typography.Text>
          <Select searchable style={{width:'100%'}} disabled={pending} value={mount || undefined} placeholder={english ? 'Mount path' : '选择挂载路径'} options={mounts.map(value=>({value}))} onChange={value=>{if (!value) return;clear();setMount(value);void perform('files',{mount:value})}} />
          {mount && <>
            <Typography.Text code>{[mount,dir].filter(Boolean).join('/')}</Typography.Text>
            <Space wrap>
              <Button disabled={!dir || pending} onClick={()=>void perform('files',{mount,dir:dir.split('/').slice(0,-1).join('/')})}>{english ? 'Up' : '上一级'}</Button>
              <Button disabled={pending} onClick={()=>void perform('files',{mount,dir})}>{english ? 'Refresh' : '刷新'}</Button>
              {directories.map(name=><Button key={name} disabled={pending} onClick={()=>void perform('files',{mount,dir:[dir,name].filter(Boolean).join('/')})}>{name}/</Button>)}
            </Space>
            {truncated && <Alert type="warning" title={english ? 'Partial listing. Enter the file name to access it.' : '只显示部分内容，可输入文件名直接访问。'} />}
            <div className="volume-files">{files.map(name=><Button aria-pressed={file===name} key={name} disabled={pending} onClick={()=>{setFile(name);setText('')}}>{name}</Button>)}</div>
            <input aria-label={english ? 'Choose a local file' : '选择本地文件'} type="file" disabled={pending} onChange={event=>{setUpload(event.target.files?.[0]);event.target.value=''}} />
            {upload && upload.size>maxTransfer && <Alert type="warning" title={english ? 'Maximum file size is 256 MiB' : '文件大小不能超过 256 MiB'}/>}
            {upload && <Popconfirm title={english ? 'Upload and overwrite any existing file?' : '确认上传并覆盖同名文件？'} description={upload.name} onConfirm={()=>perform('upload',{mount,dir,file:upload.name})}>
              <Button disabled={pending || !!checkpoint || upload.size>maxTransfer || !validName(upload.name)}>{english ? 'Upload' : '上传'} {upload.name} ({upload.size} B)</Button>
            </Popconfirm>}
            <Input disabled={pending} value={file} placeholder={english ? 'File or folder name' : '输入文件名或目录名'} onChange={e=>{setFile(e.target.value);setText('')}} />
            <Space>
              <Button disabled={pending || !validName(file) || dir.split('/').length>=8} onClick={()=>void perform('mkdir',{mount,dir,file})}>{english ? 'Create folder' : '新建目录'}</Button>
              <Button disabled={pending || !!checkpoint || !validName(file)} onClick={()=>void perform('download',{mount,dir,file})}>{english ? 'Download' : '下载'}</Button>
            </Space>
          </>}
          <Input.TextArea aria-label={english ? 'File contents' : '文件内容'} spellCheck={false} className="code-editor" rows={10} disabled={pending || !mount} value={text} onChange={e=>setText(e.target.value)} />
          <Space>
            <Button disabled={pending || !validName(file) || !mount} onClick={()=>void perform('read',{mount,dir,file})}>{english ? 'Read file' : '读取文件'}</Button>
            <Popconfirm title={english ? 'Write this file? Existing contents will be replaced.' : '确认写入？同名文件的内容将被覆盖。'} description={[mount,dir,file].filter(Boolean).join('/')} onConfirm={()=>perform('write',{mount,dir,file,text})}>
              <Button type="primary" disabled={pending || !mount || bytes>8192 || !validName(file)}>{english ? 'Save file' : '保存文件'}</Button>
            </Popconfirm>
            <Typography.Text>{bytes} / 8192 B</Typography.Text>
          </Space>
        </>}
      </Space>
    </Drawer>
  </>
}
