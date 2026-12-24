import { RemoteSelect, type Eligibility } from './RemoteSelect'
import type { ResourceSource } from './resourcePages'
import { Select as AntSelect, type SelectProps, type RefSelectProps } from 'antd'
import type { DefaultOptionType, SelectValue } from 'antd/es/select'
import type { Ref } from 'react'
import { useTranslation } from 'react-i18next'
import { matchOption } from './optionSearch'

const searchThreshold = 8

// Use the native combobox input so focus, IME composition and arrow keys stay in one place.
export function Select<Value = SelectValue, Option extends DefaultOptionType = DefaultOptionType>(
  { searchable, remote, eligibility, ...props }: SelectProps<Value, Option> & { searchable?: boolean; remote?: ResourceSource | undefined; eligibility?: Eligibility; ref?: Ref<RefSelectProps> },
) {
  const { i18n } = useTranslation()
  const english = i18n.resolvedLanguage === 'en-US'
  if (remote) return <RemoteSelect<Value, Option> key={JSON.stringify(remote)} {...props} source={remote} eligibility={eligibility} />
  const count = props.options?.length ?? 0
  if (props.mode === 'tags' || props.showSearch !== undefined ||
      (!searchable && count < searchThreshold && props.mode !== 'multiple')) {
    return <AntSelect<Value, Option> {...props} />
  }

  return <AntSelect<Value, Option> {...props}
    showSearch={{ filterOption: matchOption }}
    notFoundContent={count ? (english ? 'No matches' : '没有匹配项') : props.notFoundContent}
    popupRender={menu => <>
      {count > 0 && <div className="select-search-hint">
        {english ? 'Type to search' : '输入关键词搜索'}
      </div>}
      {menu}
    </>}
  />
}
