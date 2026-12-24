import { App, Button, Card, Checkbox, Form, Input, Space, Tag, Typography } from 'antd'
import { Select } from '../../shared/ui/Select'
import { GripVertical, ArrowDown, ArrowUp, GitBranch, Package, Plus, Rocket, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { pipelineDefaults, pipelineTemplates } from '../templates/pipelines'
import type { BuildForm } from './delivery'

const stage = /^(?!scratch$|context$)[a-z][a-z0-9_-]{0,62}$/

export function PipelineEditor({ english }: { english: boolean }) {
  const form = Form.useFormInstance<BuildForm>()
  const { modal } = App.useApp()
  const [templateId, setTemplateId] = useState<string>()
  const templates = pipelineTemplates(english)
  const selected = templates.find(item => item.id === templateId)
  const rows = Form.useWatch('checks', form) ?? []
  const checks = rows.map(row => row.name)
  const approval = Form.useWatch('approval', form)
  const target = Form.useWatch('target',form)
  const release = Form.useWatch('auto_create_release', form)
  const destinations = Form.useWatch('automatic_deployments', form)
  const focus = (field: string | (string | number)[]) => form.scrollToField(field,{block:'center',focus:true})
  const duplicate = english ? 'Stage names must be unique.' : '阶段名称不能重复。'
  return <Card size="small" title={english ? 'Pipeline editor' : '流水线编排'} style={{ marginBottom: 20 }}>
    <Space orientation="vertical" style={{ width: '100%' }}>
      <div className="pipeline-presets">
        <Select searchable aria-label={english ? 'Pipeline template' : '流水线模板'} allowClear
          placeholder={english ? 'Choose a pipeline template' : '选择流水线模板'} value={templateId} onChange={setTemplateId}
          options={templates.map(item => ({ value: item.id, label: item.name }))} />
        <Button disabled={!selected} onClick={() => {
          if (!selected) return
          const apply = () => {
            form.setFieldsValue(pipelineDefaults(selected, approval))
            setTemplateId(undefined)
          }
          if (!rows.length) return apply()
          modal.confirm({
            title: english ? 'Replace current checks?' : '替换当前检查阶段？',
            content: english ? 'This replaces check rules and concurrency. Existing approval requirements and deployment targets are kept.' : '将替换检查规则和并发上限，保留已开启的审批和部署目标。',
            okText: english ? 'Replace' : '确认替换',
            onOk: apply,
          })
        }}>{english ? 'Apply template' : '应用模板'}</Button>
        {selected && <Typography.Text type="secondary">{selected.description}</Typography.Text>}
      </div>
      <Form.Item name="approval" valuePropName="checked" style={{marginBottom:0}}>
        <Checkbox>{english ? 'Require approval by a maintainer or owner before checkout' : '拉取代码前需要维护者或所有者审批'}</Checkbox>
      </Form.Item>
      <Form.Item name="limit" label={english ? 'Concurrent checks per group' : '每组并发上限'} style={{marginBottom:0}}>
        <Select options={Array.from({length:8},(_,i) => ({value:i+1,label:String(i+1)}))}/>
      </Form.Item>
      <div className="pipeline-board">
        {approval && <button type="button" onClick={() => focus('approval')}>{english ? 'Approval' : '人工审批'}</button>}
        <button type="button" onClick={() => focus('source_repository_id')}><GitBranch size={15}/> Git</button>
        {(checks ?? []).map((name,i) => <button key={i} type="button" data-parallel={rows[i]?.parallel} draggable
          aria-invalid={!stage.test(name || '') || name === target || checks.indexOf(name) !== i}
          onDragStart={e => e.dataTransfer.setData('application/x-owndock-node',String(i))}
          onDragOver={e => e.preventDefault()} onDrop={e => {
            e.preventDefault()
            const from = e.dataTransfer.getData('application/x-owndock-node')
            if (!/^[0-7]$/.test(from) || Number(from) >= checks.length) return
            const next = [...rows]
            next.splice(i,0,...next.splice(Number(from),1))
            form.setFieldValue('checks',next)
            void form.validateFields([['checks'],'target'],{recursive:true}).catch(() => undefined)
          }}
          onClick={() => focus(['checks',i,'name'])}><GripVertical size={14}/>{i+1} · {name || (english ? 'Check' : '检查')}</button>)}
        <button type="button" onClick={() => focus('target')}><Package size={15}/>{target || (english ? 'Build' : '构建')}</button>
        <button type="button" onClick={() => focus('image_repository')}>{english ? 'Push' : '推送'}</button>
        <button type="button" onClick={() => focus('auto_create_release')}><Rocket size={15}/>{release ? (english ? 'Release' : '发布版本') : (english ? 'Image only' : '仅镜像')}</button>
        {release && !!destinations?.length && <span>{english ? 'Deploy' : '部署'} × {destinations.length}</span>}
      </div>
      <Typography.Text type="secondary">{english ? 'Select a node to edit. Drag checks to reorder.' : '点击节点定位配置，拖动检查节点调整顺序。'}</Typography.Text>
      <Space><GitBranch size={16} /><strong>{english ? 'Git checkout' : '拉取 Git 代码'}</strong></Space>
      <Typography.Text type="secondary">{english ? 'Use Dockerfile stage names. Each group must finish before the next check. Failed checks block image push.' : '填写 Dockerfile 阶段名。勾选并行可加入上一组，整组通过后继续。检查失败不推送镜像。'}</Typography.Text>
      <Form.List name="checks" rules={[{ validator: (_, values: BuildForm['checks'] = []) => {
        if (new Set(values.map(v => v.name)).size !== values.length) return Promise.reject(new Error(duplicate))
        if (values[0]?.parallel) return Promise.reject(new Error(english ? 'The first check starts its own group.' : '首项不能加入上一组并行，请取消勾选。'))
        return Promise.resolve()
      } }]}>
        {(fields, { add, move, remove }, { errors }) => <>
          {fields.map(({ name, key }) => <div key={key} draggable onDragStart={e => e.dataTransfer.setData('application/x-owndock-stage', String(name))}
            onDragOver={e => e.preventDefault()} onDrop={e => {
              e.preventDefault()
              const index = e.dataTransfer.getData('application/x-owndock-stage')
              if (/^[0-7]$/.test(index) && Number(index) < fields.length) move(Number(index), name)
            }} className="stage-row">
            <Space className="stage-controls" wrap align="baseline">
              <GripVertical size={15} /><Tag color="blue">{english ? 'Check' : '检查'} {name + 1}</Tag>
              <Form.Item name={[name,"name"]} style={{ marginBottom: 0 }} rules={[{ required: true, pattern: stage, message: english ? 'Enter a lowercase Dockerfile stage name.' : '请填写小写的 Dockerfile 阶段名。' }]}>
                <Input placeholder="test" aria-label={(english ? 'Check stage ' : '检查阶段 ') + String(name + 1)} />
              </Form.Item>
              <Button aria-label={english ? 'Move up' : '上移'} disabled={!name} icon={<ArrowUp size={14} />} onClick={() => move(name, name - 1)} />
              <Button aria-label={english ? 'Move down' : '下移'} disabled={name === fields.length - 1} icon={<ArrowDown size={14} />} onClick={() => move(name, name + 1)} />
              <Button disabled={fields.length >= 8} aria-label={english ? 'Insert after' : '在此后插入'} icon={<Plus size={14}/>} onClick={() => add({name:''},name+1)} />
              <Button danger aria-label={english ? 'Remove stage' : '删除阶段'} icon={<Trash2 size={14} />} onClick={() => remove(name)} />
            </Space>
            <Space wrap>
              <Form.Item name={[name,'parallel']} valuePropName="checked" noStyle>
                <Checkbox disabled={!rows[name]?.parallel && !name}>{english ? 'Join previous group' : '加入上一组并行'}</Checkbox>
              </Form.Item>
              <Form.Item name={[name,'when']} noStyle>
                <Select style={{width:150}} allowClear placeholder={english ? 'Always' : '始终执行'} aria-label={english ? 'Condition' : '执行条件'} options={[
                  {value:'branch',label:english ? 'Branches only' : '仅分支'},
                  {value:'tag',label:english ? 'Tags only' : '仅标签'},
                ]}/>
              </Form.Item>
              <Form.Item name={[name,'retries']} noStyle>
                <Select style={{width:155}} placeholder={english ? 'No retries' : '不重试'} aria-label={english ? 'Retries' : '重试次数'} options={[0,1,2].map(value => ({value,label:english ? 'Retries · '+value : '失败重试 '+value+' 次'}))}/>
              </Form.Item>
            </Space>
            <details open={!!(rows[name]?.include || rows[name]?.exclude || rows[name]?.sources)}>
              <summary>{english ? 'Advanced conditions' : '组合条件'}</summary>
              <Typography.Paragraph type="secondary">{english ? 'Match short names with *. Separate alternatives with commas. Exclusions take priority. All fields must match.' : '填写分支或标签名，* 匹配任意字符。逗号分隔多个选项，排除优先。各项需同时满足，留空不限。'}</Typography.Paragraph>
              <Space wrap align="start">
                {(['include','exclude'] as const).map(key => <Form.Item key={key} name={[name,key]} label={key === 'include' ? (english ? 'Include' : '匹配名称') : (english ? 'Exclude' : '排除名称')}
                  rules={[{max:512,pattern:/^[a-zA-Z0-9_./*+@-]{1,128}(,[a-zA-Z0-9_./*+@-]{1,128}){0,7}$/,message:english ? 'Use up to 8 patterns without spaces.' : '最多 8 项，请勿输入空格。'}]}>
                  <Input placeholder={key === 'include' ? 'main,release/*' : 'release/test*'}/>
                </Form.Item>)}
                <Form.Item name={[name,'sources']} label={english ? 'Triggers' : '触发来源'}
                  getValueProps={(value?:string) => ({value:value ? value.split(',') : []})} normalize={(values:string[]) => values.join(',')}>
                  <Select mode="multiple" style={{minWidth:190}} allowClear placeholder={english ? 'Any trigger' : '全部来源'}
                    options={['manual','webhook','schedule','trigger_api','retry'].map((value,i) => ({value,label:(english ? ['Manual','Webhook','Scheduled','API','Retry'] : ['手动','Git 推送','定时','接口','重试'])[i]}))}/>
                </Form.Item>
              </Space>
            </details>
          </div>)}
          <Form.ErrorList errors={errors} />
          <Button type="dashed" disabled={fields.length >= 8} icon={<Plus size={14} />} onClick={() => add({name:''})}>{english ? 'Add check stage' : '添加检查阶段'}</Button>
        </>}
      </Form.List>
      <Space><Package size={16} /><strong>{english ? 'Build and push image' : '构建并推送镜像'}</strong></Space>
      <Form.Item name="target" label={english ? 'Final Dockerfile stage' : '最终镜像阶段'} dependencies={['checks']} rules={[
        { pattern: stage, message: english ? 'Use a lowercase stage name.' : '请填写小写阶段名。' },
        { validator: (_, value?: string) => value && checks?.includes(value) ? Promise.reject(new Error(duplicate)) : Promise.resolve() },
      ]}><Input placeholder={english ? 'Default to the last stage' : '留空使用最后一个阶段'} /></Form.Item>
      <Form.List name="parameters" rules={[{ validator: (_, args: { name: string }[] = []) => new Set(args.map(a => a.name)).size !== args.length ? Promise.reject(new Error(english ? 'Duplicate argument' : '参数名称重复')) : Promise.resolve() }]}>
        {(fields, { add, remove }, { errors }) => <>
          {fields.map(({ key, name }) => <div key={key}><Space wrap align="baseline">
            <Form.Item name={[name, 'name']} rules={[{ required: true, pattern: /^APP_[A-Z][A-Z0-9_]{0,58}$/, message: english ? 'Use APP_ and uppercase letters.' : '请使用 APP_ 前缀和大写字母。' }]}><Input placeholder="APP_MODE" /></Form.Item>
            <Form.Item name={[name, 'value']} rules={[{ required: true, whitespace: true, pattern: /^[A-Za-z0-9_./:@+ -]{1,128}$/, message: english ? 'Invalid public value' : '参数值格式不正确' }]}><Input placeholder="ci" /></Form.Item>
            <Button danger onClick={() => remove(name)}>{english ? 'Remove' : '移除'}</Button>
          </Space></div>)}
          <Form.ErrorList errors={errors} />
          <Button disabled={fields.length >= 16} onClick={() => add({})}>{english ? 'Add build argument' : '添加构建参数'}</Button>
          <Typography.Paragraph type="secondary">{english ? 'Public Dockerfile ARG values only. Never enter secrets.' : '构建参数会随配置公开保存，请勿填写密钥或密码。'}</Typography.Paragraph>
        </>}
      </Form.List>
      <Space wrap><Rocket size={16} /><strong>{release ? (english ? 'Create release' : '创建发布版本') : (english ? 'Image only' : '仅生成镜像')}</strong>
        {release && <Tag color="cyan">{destinations?.length ? (english ? 'Automatic targets' : '自动部署目标') + ' · ' + String(destinations.length) : (english ? 'Manual deployment' : '手动部署')}</Tag>}
      </Space>
    </Space>
  </Card>
}
