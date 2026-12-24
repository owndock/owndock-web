import { Card, Space, Table, Tag, Typography } from 'antd'
import type { operations } from '../../shared/api/generated/schema'
import { admissionLabels } from './DisasterRecovery'

type Status = operations['getOpsCenter']['responses'][200]['content']['application/json']
type Job = Status['jobs'][number]

export function splitDrills(status:Status) {
  const nodes = new Map(status.jobs.filter(j=>j.action.startsWith('drill_instance_')).map(j=>[j.snapshot,j.action.slice('drill_instance_'.length)]))
  if (status.recovery?.instances && nodes.size) status={...status,recovery:{...status.recovery,instances:status.recovery.instances.map(i=>({...i,node:i.node??nodes.get(i.id)??'unknown'}))}}
  const jobs = status.jobs.filter(j=>!j.action.startsWith('drill_'))
  if (status.drills) return {...status,jobs}
  const ends = new Map(status.jobs.filter(j=>j.action==='drill_finished').map(j=>[j.snapshot,j.started]))
  const drills: Job[] = []
  for (const job of status.jobs) {
    const match = /^drill_(db_restore|db_replay|site_drill|restore)_(peer|control|pair|unknown)$/.exec(job.action)
    if (!match) continue
    const end = ends.get(job.snapshot)
    drills.push({...job,action:match[1]!,node:match[2]!,...(end===undefined?{}:{duration_ms:(end-job.started)*1000})})
  }
  return {...status,jobs,drills:drills.length?drills:jobs.filter(j=>['restore','db_restore','db_replay'].includes(j.action))}
}

export function DrillHistory({info,english}:{info:Status;english:boolean}) {
  const rows=info.drills ?? []
  const labels:Record<string,string> = english ? {db_restore:'Database verification',db_replay:'Point-in-time restore',site_drill:'Isolated takeover and return',restore:'Backup verification',peer:'Peer',control:'Control',pair:'Both nodes',ok:'Passed',failed:'Failed',running:'Running',interrupted:'Interrupted'} : {db_restore:'数据库恢复验证',db_replay:'时间点恢复',site_drill:'隔离接管与回迁',restore:'备份校验',peer:'备用节点',control:'控制节点',pair:'双节点',ok:'成功',failed:'失败',running:'执行中',interrupted:'已中断'}
  Object.assign(labels,admissionLabels(english))
  const format=(ms?:number)=>ms===undefined?'—':(ms<1000?'<1':(ms/1000).toFixed(1))+(english?' s':' 秒')
  const data=rows.map((row,index)=>({...row,key:index}))
  return <Card title={english?'Recovery drills':'灾备演练历史'}>
    <Space orientation="vertical" size="middle" style={{width:'100%'}}>
      <Typography.Text type="secondary">{english?'Database checks prefer a healthy peer. Timings include transfer, verification and cleanup. Only successful timed runs count towards averages.':'数据库恢复验证优先使用可用的备用节点。耗时包含传输、验证和清理，仅统计有计时的成功任务。'}</Typography.Text>
      {['db_restore','db_replay','site_drill','restore'].map(action=>{
        const timed=rows.filter(r=>r.action===action && r.state==='ok').flatMap(r=>r.duration_ms===undefined?[]:[r.duration_ms])
        if (!timed.length) return null
        return <Space wrap key={action}><strong>{labels[action]}</strong>
          <Tag color="blue">{english?'Average':'平均耗时'} {format(timed.reduce((a,b)=>a+b,0)/timed.length)}</Tag>
          <span>{english?'Latest success':'最近成功'} {format(timed[0])} · {timed.length} {english?'runs':'次'}</span>
        </Space>
      })}
      <Table size="small" dataSource={data} pagination={{pageSize:5,hideOnSinglePage:true,showSizeChanger:false}} scroll={{x:700}} columns={[
        {title:english?'Recorded':'记录时间',render:(_,r)=>(r.started || r.finished)?new Date((r.started || r.finished || 0)*1000).toLocaleString(english?'en-US':'zh-CN'):'—'},
        {title:english?'Drill':'演练内容',render:(_,r)=><Space wrap>{labels[r.action]}{r.source}</Space>},
        {title:english?'Node':'执行节点',render:(_,r)=>labels[r.node??'']??'—'},
        {title:english?'Status':'结果',render:(_,r)=><Tag color={r.state==='ok'?'green':r.state==='failed'?'red':'default'}>{labels[r.state]??r.state}</Tag>},
        {title:english?'Duration':'耗时',render:(_,r)=>r.state.startsWith('blocked_')?'—':format(r.duration_ms)},
      ]}/>
    </Space>
  </Card>
}
