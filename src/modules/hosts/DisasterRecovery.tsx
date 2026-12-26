import { Alert, Card, Space, Tag, Typography } from 'antd'
import type { operations } from '../../shared/api/generated/schema'
import { useSelectedResource } from '../../shared/ui/resourcePages'

type Status = operations['getOpsCenter']['responses'][200]['content']['application/json']
type Capacity = NonNullable<Status['capacity']>[string]
const mib = 1024 ** 2

export function admissionLabels(english: boolean): Record<string,string> {
  return english ? { blocked_image:'Recovery image unavailable', blocked_size:'Snapshot exceeds limit', blocked_busy:'Maintenance in progress', blocked_low_memory:'Insufficient memory', blocked_low_disk:'Insufficient space', blocked_no_sample:'Capacity unavailable' } : { blocked_image:'缺少匹配的恢复镜像', blocked_size:'快照超过大小限制', blocked_busy:'其他维护任务执行中', blocked_low_memory:'内存不足，未执行', blocked_low_disk:'磁盘空间不足，未执行', blocked_no_sample:'无法读取容量，未执行' }
}

export function NodeCapacity({id,node,english,now}:{id:string;node:Capacity;english:boolean;now:number}) {
  const host = useSelectedResource({kind:'hosts'}, id)
  const memory = Math.floor(node.memory_bytes / mib)
  const disk = node.disk_bytes / mib / 1024
  const stale = !node.online || Math.abs(now-node.updated)>30
  const low = memory<384 || disk<2
  return <Card size="small">
    <Space wrap>
      <strong>{host.data && 'name' in host.data ? host.data.name : (english?'Host ':'主机 ')+id.slice(0,8)}</strong>
      <Tag color={stale?'default':low?'red':'green'}>{stale?(english?'Stale':'已过期'):low?(english?'Low capacity':'容量紧张'):(english?'Within limits':'余量正常')}</Tag>
    </Space>
    {!stale && <>
      <p>{english?'Available CPU':'可用 CPU'} · {(node.cpu_milli / 1000).toFixed(2)} {english?'cores':'核'}</p>
      <p>{english?'Available memory':'可用内存'} · {memory} MiB</p>
      <Typography.Text type="secondary">{english?'Above reserve':'扣除预留后'} {Math.max(0,memory-384)} MiB · {english?'Free disk':'剩余磁盘'} {disk.toFixed(1)} GiB</Typography.Text>
      {low && <div><Typography.Text type="danger">
        {memory<384 && (english ? `Memory shortfall: ${384-memory} MiB. ` : `内存还差 ${384-memory} MiB。`)}
        {disk<2 && (english ? `Disk shortfall: ${Math.ceil((2-disk)*1024)} MiB. ` : `磁盘还差 ${Math.ceil((2-disk)*1024)} MiB。`)}
        {english?'Check capacity before starting recovery.':'恢复前请先释放资源。'}
      </Typography.Text></div>}
    </>}
  </Card>
}

export function DisasterRecovery({info,english,stale}:{info:Status;english:boolean;stale:boolean}) {
  const nodes = Object.entries(info.capacity ?? {})
  const windows = (info.recovery?.windows ?? []).filter(w=>w.expires>info.updated)
  const synced = windows.filter(w=>w.state==='synced')
  const sources = Object.entries(info.databases ?? {}).filter(([,v])=>v.continuous)
  const now = info.updated
  const covered = sources.filter(([source]) => synced.some(w => w.source === source))
  const date = (t:number)=>new Date(t*1000).toLocaleString(english?'en-US':'zh-CN')
  const routes = info.pairs?.items.filter(i=>i.rule?.enabled) ?? []
  const ready = routes.filter(i=>i.local && i.peer && i.applied===i.rule?.version)
  return <Card title={english?'Recovery readiness':'灾备概况'} extra={<Tag color="blue">{english?'Manual takeover':'人工确认接管'}</Tag>}>
    <Space orientation="vertical" size="middle" style={{width:'100%'}}>
      <Space wrap>
        <Tag color={!stale && info.probes['Offsite backup']===0?'green':'default'}>{english?'Offsite backup':'异地备份'} · {stale || info.probes['Offsite backup']!==0?(english?'Check required':'待核查'):(english?'Verified':'已校验')}</Tag>
        <Tag>{english?'Dual replicas':'双副本就绪'} · {stale || !info.pairs || Math.abs(info.pairs.updated-now)>45?'—':ready.length+' / '+routes.length}</Tag>
        <Tag>{english?'Archives synced':'归档已同步'} · {stale?'—':synced.length+' / '+windows.length}</Tag>
        <Tag>{english?'Databases with offsite points':'已有异地恢复点的数据库'} · {stale?'—':covered.length+' / '+sources.length}</Tag>
      </Space>
      <div style={{display:'grid',gap:12,gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,250px),1fr))'}}>
        {nodes.map(([id,node])=><NodeCapacity key={id} id={id} node={node} english={english} now={now}/>)}
      </div>
      <Typography.Text type="secondary">{english?'Maintenance reserves 384 MiB of memory and 2 GiB of disk space. Only one heavy maintenance job can run at a time.':'维护任务预留 384 MiB 内存和 2 GiB 磁盘空间。同一时间只运行一个高负载维护任务。'}</Typography.Text>
      {sources.map(([name])=>{
        const latest = Math.max(0,...synced.filter(w=>w.source===name).map(w=>w.end))
        return <div key={name}><strong>{name}</strong> · {english?'Last offsite recovery point':'最近异地恢复点'} · {stale?'—':latest?date(latest):(english?'Awaiting first sync':'等待首次同步')}</div>
      })}
      {!stale && (info.probes['Scheduled backup'] ?? 0) > 0 && <Alert type="warning"
        title={english?'Scheduled backup needs attention':'定时备份异常'}
        description={english?'Check the task history and free memory. The verified badge refers to the last usable copy.':'请查看任务记录和可用内存。“已校验”表示上一次可用的异地副本。'} />}
      {info.jobs[0]?.state === 'interrupted' && <Alert type="warning" title={english ? 'Task interrupted. Verify the result before retrying.' : '任务已中断，请核对执行结果后再重试。'} />}
      {info.jobs[0]?.state.startsWith('blocked_') && <Alert type="warning" title={admissionLabels(english)[info.jobs[0].state]} />}
      <Typography.Text>{english?'Before changing the control host, confirm the original database can no longer accept writes.':'切换控制主机前，请先确认原主库已停止写入。'}</Typography.Text>
    </Space>
  </Card>
}
