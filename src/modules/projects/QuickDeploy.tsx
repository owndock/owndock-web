import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Alert, Button, Descriptions, Drawer, Form, Input, InputNumber, Steps } from 'antd'
import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useSelectedResource } from '../../shared/ui/resourcePages'
import { Select } from '../../shared/ui/Select'
import { createBuildConfiguration, triggerManualBuild } from './api'
import { projectKeys } from './queries'

type Values = {
  source: string; branch: string; dockerfile: string; registry: string; image: string
  platform: 'linux/amd64' | 'linux/arm64' | 'linux/amd64,linux/arm64'
  environment: string; target: string; peer?: string; port: number; name: string
}

export function QuickDeploy({project, application, title, english}: {
  project: string; application: string; title: string; english: boolean
}) {
  const [open,setOpen] = useState(false)
  const [step,setStep] = useState(0)
  const [form] = Form.useForm<Values>()
  const [names,setNames] = useState<Record<string,string>>({})
  const [saved,setSaved] = useState('')
  const attempt = useRef('')
  const first = Form.useWatch('target',form)
  const second = Form.useWatch('peer',form)
  const source = {kind:'targets',project} as const
  const primary = useSelectedResource(source,second ? first : '')
  const peer = useSelectedResource(source,second ?? '')
  const hosts = [primary,peer].map(({data})=>data && 'connection_mode' in data &&
    data.connection_mode==='agent' && data.status==='ready' ? data.managed_host_id : undefined)
  const invalidPair = Boolean(second && (!hosts[0] || !hosts[1] || hosts[0]===hosts[1]))
  const client = useQueryClient()
  const navigate = useNavigate()
  const t = (zh: string,en: string) => english ? en : zh
  const label = (field:string) => (value:string, option?: {label?:unknown} | unknown[]) =>
    setNames(prev=>({...prev,[field]:!Array.isArray(option) && typeof option?.label === 'string' ? option.label : value}))
  const submit = useMutation({
    retry:false,
    mutationFn: async (v:Values) => {
      const ref = 'refs/heads/'+v.branch
      let id = saved
      if (!id) {
        const config = await createBuildConfiguration(project,application,{
          name:v.name, source_repository_id:v.source, allowed_refs:[ref],
          dockerfile_path:v.dockerfile, context_path:'.', registry_credential_id:v.registry,
          image_repository:v.image, target_platform:v.platform, auto_create_release:true,
          timeout_seconds:1800, max_concurrency:1,
          release_runtime_spec:{ports:[{name:'http',protocol:'tcp',container_port:v.port}],
            resources:{cpu_milli:500,memory_bytes:256*1024**2},environment_keys:[]},
          automatic_deployments:(v.peer ? [v.target,v.peer] : [v.target]).map(runtime_target_id=>({
            environment_id:v.environment,runtime_target_id,
          })),
        })
        id=config.id
        setSaved(id)
        void client.invalidateQueries({queryKey:['projects',project,'applications',application,'build-configurations']})
      }
      return triggerManualBuild(project,{application_id:application,build_configuration_id:id,ref,idempotency_key:attempt.current})
    },
    onSuccess:build=>{
      void client.invalidateQueries({queryKey:projectKeys.overview(project,'builds')})
      setOpen(false)
      void navigate('/projects/'+project+'/builds/'+build.id)
    },
  })
  const heading = t('Git 快速部署','Quick Git deployment')
  const required = [{required:true}]
  const v = step===2 ? form.getFieldsValue() : undefined
  return <>
    <Button disabled={!application} onClick={()=>{
      setSaved(''); setStep(0); setNames({}); submit.reset()
      attempt.current=crypto.randomUUID()
      form.resetFields()
      setOpen(true)
    }}>{heading}</Button>
    <Drawer title={heading+' · '+title} size={520} open={open} forceRender
      onClose={()=>{if(!submit.isPending)setOpen(false)}} closable={!submit.isPending}>
      <Form form={form}  className="od-quick" layout="vertical"
        initialValues={{branch:'main',dockerfile:'Dockerfile',platform:'linux/amd64',port:8080}}
        onFinish={()=>{if(step===2 && !invalidPair && !submit.isPending)submit.mutate(form.getFieldsValue())}}>
        <Steps size="small" current={step} items={['Git',t('部署目标','Destination'),t('确认','Review')].map(title=>({title}))}/>
        <div hidden={step!==0}>
          <Form.Item name="name" label={t('流水线名称','Pipeline name')} rules={[{required:true,whitespace:true,max:63}]}><Input placeholder="api-dev"/></Form.Item>
          <Form.Item name="source" label={t('已接入的 Git 仓库','Connected Git repository')} rules={required}>
            <Select remote={{kind:'sources',project}} eligibility="readySource" onChange={label('source')}/>
          </Form.Item>
          <Form.Item name="branch" label={t('分支名','Branch name')} rules={[{required:true,pattern:/^(?!refs\/)[^\s:]+$/}]}><Input/></Form.Item>
          <Form.Item name="dockerfile" label={t('仓库内的 Dockerfile 路径','Dockerfile path in repository')} rules={required}><Input/></Form.Item>
          <Form.Item name="registry" label={t('镜像仓库凭据','Registry credential')} rules={required}>
            <Select remote={{kind:'registries',project}} onChange={label('registry')}/>
          </Form.Item>
          <Form.Item name="image" label={t('镜像地址（不含标签）','Image repository without tag')} rules={[{required:true,pattern:/^[^/\s]+\/[^\s@:]+$/}]}>
            <Input placeholder="registry.example.com/team/api"/>
          </Form.Item>
        </div>
        <div hidden={step!==1}>
          <Form.Item name="environment" label={t('开发环境','Development environment')} rules={required}>
            <Select remote={{kind:'environments',project,application}} eligibility="development" onChange={label('environment')}/>
          </Form.Item>
          <Form.Item name="target" label={t('就绪主机','Ready Agent target')} rules={required}>
            <Select remote={{kind:'targets',project}} eligibility="readyAgent" onChange={label('target')}/>
          </Form.Item>
          <Form.Item name="peer" label={t('第二台主机（可选）','Second host (optional)')}>
            <Select allowClear remote={source} eligibility="readyAgent" onChange={label('peer')}/>
          </Form.Item>
          {invalidPair && <Alert type="warning" title={t('请选择两台不同的就绪主机。','Select two distinct ready hosts.')}/>}
          <Form.Item name="platform"  label={t('镜像架构','Image platform')} rules={required}>
            <Select options={['linux/amd64','linux/arm64','linux/amd64,linux/arm64'].map(value=>({value,label:value}))}/>
          </Form.Item>
          <Form.Item name="port" label={t('容器端口','Container port')} rules={required}><InputNumber min={1} max={65535} precision={0}/></Form.Item>
        </div>
        {v && <>
          <Descriptions column={1} items={[
            {key:'name',label:t('流水线','Pipeline'),children:v.name},
            {key:'git',label:'Git',children:[names.source,v.branch,v.dockerfile].join(' · ')},
            {key:'image',label:'Registry',children:[names.registry,v.image,v.platform].join(' · ')},
            {key:'to',label:t('发布到','Deploy to'),children:[names.environment,names.target,...(v.peer ? [names.peer] : []),'TCP '+v.port].join(' · ')},
          ]}/>
          <Alert type="warning" title={t('将保存自动部署规则。此流水线每次构建成功后都会更新该开发环境。','Every successful build of this pipeline will deploy to this development environment.')}
            description="0.5 CPU · 256 MiB"/>
        </>}
        {saved && submit.isError && <Alert type="info" title={t('流水线已保存，重试仅提交构建。','Pipeline saved. Retry only submits the build.')}/>}
        {submit.isError && <Alert type="error" title={submit.error.message}/>}
        <footer>
          {step>0 && !saved && <Button disabled={submit.isPending} onClick={()=>setStep(step-1)}>{t('上一步','Back')}</Button>}
          {step<2 ? <Button key="next" disabled={step===1 && invalidPair} type="primary" onClick={()=>{
            void form.validateFields(step===0 ? ['name','source','branch','dockerfile','registry','image'] : ['environment','target','platform','port'])
              .then(()=>setStep(step+1)).catch(()=>undefined)
          }}>{t('下一步','Next')}</Button> :
            <Button key="submit" disabled={invalidPair} type="primary" htmlType="submit" loading={submit.isPending}>
              {saved ? t('重试构建','Retry build') : t('保存并构建部署','Save, build and deploy')}
            </Button>}
        </footer>
      </Form>
    </Drawer>
  </>
}
