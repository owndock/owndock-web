import { admissionLabels } from '../hosts/DisasterRecovery'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Alert, Button, Card, Form, InputNumber, Popconfirm, Space, Switch, Tag } from 'antd'
import { Link } from 'react-router-dom'
import { backendVersionQuery } from '../../shared/api/version'
import { useAuth } from '../identity/AuthContext'
import { apiClient } from '../../shared/api/client'
import type { components } from '../../shared/api/generated/schema'

type Policy = components['schemas']['OpsSettings']

export function OpsSettings({english}:{english:boolean}) {
  const {user}=useAuth()
  const version=useQuery(backendVersionQuery())
  const query = useQuery({
    queryKey:['ops-settings',user?.id],
    retry:false,
    refetchInterval:10000,
    queryFn:async () => {
      const {data} = await apiClient.GET('/api/v1/ops-center')
      if (!data) throw new Error()
      return data
    },
  })
  const save = useMutation({
    mutationFn:async (settings:Policy) => {
      const {data} = await apiClient.POST('/api/v1/ops-center',{body:{action:'configure',settings}})
      if (!data?.accepted) throw new Error()
    },
    onSettled:() => query.refetch(),
  })
  const upgrade=useMutation({
    mutationFn:async ({snapshot}:{snapshot:string; previous:number | undefined})=>{
      const {data}=await apiClient.POST('/api/v1/ops-center',{body:{action:'api_upgrade',snapshot}})
      if(!data?.accepted) throw new Error()
    },
    onSettled:()=>query.refetch(),
  })
  const policy=query.data?.settings
  const offline=query.isError || !query.data?.updated || Math.abs(query.dataUpdatedAt/1000-query.data.updated)>90
  const info=query.data
  const latest=info?.jobs.find(j=>j.action==='api_upgrade' && j.snapshot===info.upgrade?.digest)
  const waiting=upgrade.isSuccess && upgrade.variables.snapshot===info?.upgrade?.digest && latest?.started===upgrade.variables.previous && query.dataUpdatedAt-upgrade.submittedAt<30000
  const blocked=latest && admissionLabels(english)[latest.state]
  const busy = info?.jobs.some(job => job.state === 'running')
  const interrupted = latest?.state === 'interrupted' && latest.started >= (info?.upgrade?.updated ?? 0)
  const reason = offline ? (english ? 'Refresh the worker status before upgrading.' : '运维状态已过期，请刷新后再升级。')
    : interrupted ? (english ? 'Upgrade interrupted. Check the running version and stage the candidate again.' : '升级已中断，请核对运行版本并重新准备候选版本。')
    : busy ? (english ? 'Wait for running tasks to finish.' : '请等待当前任务完成。') : undefined
  const labels:Record<string,string>=english ? {Build:'Build worker',Offsite:'Offsite backup'} : {Build:'构建节点',Registry:'镜像仓库',Disk:'磁盘',Offsite:'异地备份'}
  return <>
    <Card title={english ? 'Platform & versions' : '平台与版本'}>
      <Space wrap>
        <Tag>OwnDock {version.data?.version ?? '—'}</Tag>
        <Tag>API {version.data?.api_contract_version ?? '—'}</Tag>
        {policy && <Tag>{info?.probes.Build !== undefined ? (english ? 'Full installation' : '完整安装') : (english ? 'Base installation' : '基础安装')}</Tag>}
      </Space>
      {info?.upgrade?.state === 'ready' && reason && <Alert type="warning" title={reason} />}
      {info?.upgrade && <Space orientation="vertical" style={{display:'flex',marginTop:12}}>
        <span style={{overflowWrap:'anywhere'}}>SHA-256 · {info.upgrade.digest}</span>
        {info.upgrade.state==='ready' ? <Popconfirm title={english?'Upgrade the API? Agents will reconnect.':'确认升级 API？Agent 将自动重连。'}
          key={info.upgrade.digest} onConfirm={() => {
            if (!reason && !waiting && !upgrade.isPending) upgrade.mutate({snapshot:info.upgrade!.digest,previous:latest?.started})
          }}>
          <Button disabled={!!reason || upgrade.isPending || waiting}>{english?'Upgrade API':'在线升级 API'}</Button>
        </Popconfirm> : <span>{info.upgrade.state==='ok'?(english?'Upgrade complete':'升级成功'):info.upgrade.state==='running'?(english?'Upgrading':'正在升级'):(english?'Check the handoff logs':'请检查升级记录和当前版本')}</span>}
        {upgrade.isError && <Alert type="error" title={english?'Submission failed':'升级提交失败，请刷新后重试'}/>}
        {info.upgrade.state==='ready' && (waiting ? <span>{english?'Waiting for the worker':'等待执行'}</span> :
          blocked ? <Alert type="warning" title={blocked}/> : null)}
        <Link to="/tasks">{english?'View task history':'查看任务记录'}</Link>
      </Space>}
      {policy && info && <>
        <p>{english ? 'Component status' : '组件状态'}</p>
        <Space wrap>
          {Object.entries(info.probes).map(([key,count])=><Tag key={key} color={offline?'default':count?'red':'green'}>{labels[key]??key} · {offline?(english?'Unknown':'未知'):count?(english?'Unavailable':'异常'):(english?'Healthy':'正常')}</Tag>)}
        </Space>
        <p>{info.probes.Offsite===undefined ? (english?'Offsite backup is not configured.':'未配置异地备份。') : (english?'Remote copies · ':'异地备份 · ')+info.delivered+(english?' copied · ':' 份已上传 · ')+info.pending+(english?' pending':' 份待上传')}</p>
        {!!info.releases?.length && <details>
          <summary style={{cursor:'pointer'}}>{english?'Installation and upgrade history':'安装与升级记录'} · {info.releases.length}</summary>
          {info.releases.slice().reverse().map(item=><div key={item.at} style={{marginTop:12,overflowWrap:'anywhere'}}>
            <strong>{new Date(item.at).toLocaleString(english?'en-US':'zh-CN')} · {item.action==='install'?(english?'Install':'安装'):item.action==='rollback'?(english?'Rollback':'回滚'):(english?'Upgrade':'升级')}</strong>
            <div>API · {item.server}</div>
            {item.worker && <div>{english?'Worker':'构建节点'} · {item.worker}</div>}
            {item.gateway && <div>{english?'Gateway':'构建网关'} · {item.gateway}</div>}
          </div>)}
        </details>}
      </>}
    </Card>
    <Card title={english ? 'System settings' : '系统配置中心'} extra={<Link to="/ops-center">{english ? 'Disaster recovery' : '灾备中心'}</Link>} loading={query.isPending}>
    {query.isError ? <Alert type="warning" title={english ? 'Operations unavailable' : '运维服务暂不可用'}/> : policy ?
      <Form className="policy-fields" key={policy.version} layout="vertical" initialValues={policy} onFinish={(v:Policy)=>save.mutate({...v,version:policy.version})}>
        <Space wrap>
          <Tag>v{policy.version}</Tag>
          {offline ? <Tag color="red">{english ? 'Offline' : '服务离线'}</Tag> : query.data?.applied_version===policy.version ? <Tag color="green">{english ? 'Applied' : '已生效'}</Tag> : <Tag color="orange">{english ? 'Applying' : '等待生效'}</Tag>}
        </Space>
        <Form.Item name="automatic" valuePropName="checked" label={english ? 'Automatic database backups' : '自动备份数据库'}><Switch/></Form.Item>
        <Space wrap align="start">
          <Form.Item name="interval_hours" label={english ? 'Interval in hours' : '备份间隔（小时）'} rules={[{required:true}]}><InputNumber min={1} max={168} precision={0}/></Form.Item>
          <Form.Item name="retain" label={english ? 'Snapshots to keep' : '保留快照数'} rules={[{required:true}]}><InputNumber min={2} max={90} precision={0}/></Form.Item>
          <Form.Item name="disk_threshold" label={english ? 'Disk warning (%)' : '磁盘预警阈值（%）'} rules={[{required:true}]}><InputNumber min={50} max={99} precision={0}/></Form.Item>
        </Space>
        <p>{english ? 'Local database snapshots only. Older copies beyond the limit are removed after a successful backup.' : '仅备份本机数据库。备份成功后会清理超出保留数量的旧快照。'}</p>
        {save.isError && <Alert type="error" title={english ? 'Save failed. Check the latest version and retry.' : '保存失败，请核对最新版本后重试。'}/>}
        <Button type="primary" htmlType="submit" loading={save.isPending} disabled={!!offline}>{english ? 'Save policy' : '保存策略'}</Button>
      </Form> : <p>{english ? 'This installation uses an external operations worker.' : '当前安装由外部运维服务管理策略。'}</p>}
  </Card></>
}
