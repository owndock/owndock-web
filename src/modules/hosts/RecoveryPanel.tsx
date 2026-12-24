import { useState } from 'react'
import { Alert, Button, Card, DatePicker, Popconfirm, Radio, Select, Space, Table, Tag, Typography } from 'antd'
import { useMutation } from '@tanstack/react-query'
import dayjs from 'dayjs'
import type { operations } from '../../shared/api/generated/schema'
import { apiClient } from '../../shared/api/client'

type Status = operations['getOpsCenter']['responses'][200]['content']['application/json']
type Action = 'db_renew' | 'db_replay' | 'db_stop' | 'db_start' | 'db_delete'
type Retention = 1 | 7 | 14 | 30
type Request = { retention_days?: Retention; action: Action; name: string; snapshot: string; target?: number }
const format = (time: number) => dayjs.unix(time).format('YYYY-MM-DD HH:mm:ss')

export function RecoveryPanel({info, source, english, busy, refresh}: {
  info: Status; source: string | undefined; english: boolean; busy: boolean; refresh: () => void
}) {
  const [point,setPoint] = useState<number>()
  const [extra,setExtra] = useState<Retention>(1)
  const [days,setDays] = useState<Retention>(1)
  const allowed = ([1,7,14,30] as const).filter(d=>info.recovery?.retention_days?.includes(d))
  const keep = allowed.includes(days)?days:(allowed[0] ?? 1)
  const job = useMutation({
    mutationFn: async (body: Request) => {
      const response = await apiClient.POST('/api/v1/ops-center',{body})
      if (!response.data?.accepted) throw new Error()
    },
    onSuccess: refresh,
  })
  const windows = (info.recovery?.windows ?? []).filter(w => w.source===source && w.expires>info.updated)
  const selected = windows.find(w => point !== undefined && w.start<=point && point<=w.end)
  const instances = info.recovery?.instances ?? []
  const locked = busy || job.isPending || (job.isSuccess && job.submittedAt>info.updated*1000)
  const failed = source && info.recovery?.errors?.[source]
  if (!source && !instances.length) return null
  return <Card title={english?'Point-in-time recovery':'时间点恢复'}>
    <Space orientation="vertical" style={{width:'100%'}} size="middle">
      {failed ? <Alert type="error" title={english?'Archiving failed. Check log retention and available disk space.':'日志归档失败，请检查日志保留量和磁盘空间。'} /> : null}
      {source && <>
        <Typography.Text>{source} · {english?'Local time':'本地时间'} · {Intl.DateTimeFormat().resolvedOptions().timeZone}</Typography.Text>
        {windows.length ? <>
          <Space wrap>
            <DatePicker showTime format="YYYY-MM-DD HH:mm:ss" value={point ? dayjs.unix(point) : null}
              onChange={d=>setPoint(d?.unix())} placeholder={english?'Choose a recovery time':'选择恢复时间'} />
            {allowed.length>1 && <Space wrap size={6}>
              <span>{english?'Retention':'保留期限'}</span>
              <Radio.Group aria-label={english?'Retention':'保留期限'} value={keep}
                onChange={event=>{const value=allowed.find(d=>d===event.target.value);if(value)setDays(value)}} optionType="button" buttonStyle="solid"
                options={allowed.map(value=>({value,label:english?value+(value===1?' day':' days'):value+' 天'}))}/>
            </Space>}
            <Popconfirm title={english?'Create an isolated instance for '+keep+' day(s)?':'创建隔离恢复实例并保留 '+keep+' 天？'}
              onConfirm={()=>selected && point && job.mutate({action:'db_replay',snapshot:selected.id,name:source,target:point,...(keep===1?{}:{retention_days:keep})})}>
              <Button type="primary" disabled={locked || !selected || instances.length>=3}>{english?'Create recovery instance':'创建恢复实例'}</Button>
            </Popconfirm>
          </Space>
          <Typography.Text type="secondary">{point && !selected ? (english?'No archive covers this time.':'所选时间没有可用归档。') : (english?'Select a window to use its midpoint.':'点击可用时段可选中其中间时刻。')}</Typography.Text>
          <div style={{maxHeight:140,overflow:'auto'}}>
            {windows.map(w=><div key={w.id}><Button type="link" style={{whiteSpace:'normal',height:'auto'}} onClick={()=>setPoint(Math.floor((w.start+w.end)/2))}>
              {format(w.start)} – {format(w.end)}</Button>
              <Tag color={w.state==='synced'?'green':'default'}>{w.state==='synced'?(english?'Offsite verified':'异地已同步'):w.state==='pending'?(english?'Sync pending':'待同步'):(english?'Local':'本地')}</Tag></div>)}
          </div>
        </> : <Typography.Text type="secondary">{info.databases?.[source]?.continuous ? (english?'Waiting for the first complete window.':'等待首个归档时段完成。') : (english?'Enable log archiving in the backup plan.':'可在备份计划中开启持续日志归档。')}</Typography.Text>}
      </>}
      <Typography.Text type="secondary">{english?'The system selects a node with enough free memory. The instance stays on that node and receives no live traffic.':'系统按可用容量选择节点。恢复实例固定在该节点，不接入业务流量。'}</Typography.Text>
      <Typography.Text strong>{english?'Recovery instances':'恢复实例'} · {instances.length}/3</Typography.Text>
      <Typography.Text type="secondary">{english?'Stopping an instance keeps its data until expiry.':'停止后保留数据，到期后自动清理。'}</Typography.Text>
      {instances.length>0 && <Table rowKey="id" dataSource={instances} pagination={false} scroll={{x:930}} columns={[
        {title:english?'Source':'来源',render:(_,r)=><Space>{r.source}<Typography.Text copyable={{text:'od-recovery-'+r.id}}>{r.id.slice(0,8)}</Typography.Text></Space>},
        {title:english?'Engine':'数据库类型',render:(_,r)=>({mysql:'MySQL',postgres:'PostgreSQL',mongo:'MongoDB'}[r.engine]??r.engine)},
        {title:english?'Node':'执行节点',render:(_,r)=>r.node==='peer'?(english?'Peer':'备用节点'):r.node==='control'?(english?'Control':'控制节点'):'—'},
        {title:english?'Restored to':'恢复时间',render:(_,r)=>format(r.target)},
        {title:english?'Expires':'到期时间',render:(_,r)=><Space orientation="vertical" size={2}>{format(r.expires)}{r.expires<=info.updated?<Tag>{english?'Expired':'已到期'}</Tag>:r.expires-info.updated<86400?<Tag color="orange">{english?'Expires within 24h':'24 小时内到期'}</Tag>:null}</Space>},
        {title:english?'Status':'状态',render:(_,r)=><Tag color={r.state==='running'?'green':'default'}>{english?r.state:r.state==='running'?'运行中':r.state==='exited'?'已停止':r.state==='creating'?'恢复中':'状态待核实'}</Tag>},
        {title:english?'Actions':'操作',render:(_,r)=><Space wrap>
          {['running','exited'].includes(r.state) && <Button disabled={locked || r.expires<=info.updated} onClick={()=>job.mutate({name:r.source,snapshot:r.id,action:r.state==='running'?'db_stop':'db_start'})}>
            {r.state==='running'?(english?'Stop':'停止'):(english?'Start':'启动')}</Button>}
          {info.recovery?.renewable && allowed.length>0 && ['running','exited'].includes(r.state) && r.expires>info.updated &&
            <Popconfirm title={english?'Extend from the current expiry date?':'从原到期时间起延长保留期？'}
              onOpenChange={open=>{if(open)setExtra(allowed[0] ?? 1)}}
              description={<Space orientation="vertical">
                <Select aria-label={english?'Extension':'续期天数'} value={extra} onChange={setExtra} style={{minWidth:140}}
                  options={allowed.map(value=>({value,label:english?'Add '+value+(value===1?' day':' days'):'延长 '+value+' 天'}))}/>
                <span>{english?'New expiry · ':'新到期时间 · '}{format(r.expires+extra*86400)}</span>
              </Space>}
              onConfirm={()=>job.mutate({name:r.source,snapshot:r.id,action:'db_renew',target:r.expires,retention_days:extra})}>
              <Button disabled={locked}>{english?'Extend':'续期'}</Button>
            </Popconfirm>}
          <Popconfirm title={english?'Delete the recovery instance and its temporary data?':'删除此恢复实例及临时数据？'} onConfirm={()=>job.mutate({name:r.source,snapshot:r.id,action:'db_delete'})}>
            <Button danger disabled={locked || r.state==='creating' || r.expires<=info.updated}>{english?'Delete':'删除'}</Button>
          </Popconfirm>
        </Space>},
      ]}/>}
      {job.isError && <Alert type="error" title={english?'Request failed. Refresh the list and try again.':'提交失败，请刷新列表后重试。'} />}
      {job.isSuccess && <Alert type="info" title={english?'Submitted. Check Tasks for the result.':'已提交，请在任务中心查看执行结果。'} />}
    </Space>
  </Card>
}
