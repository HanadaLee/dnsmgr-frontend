import { useState } from 'react'
import {
  Combobox, ComboboxChip, ComboboxChips, ComboboxChipsInput, ComboboxContent,
  ComboboxEmpty, ComboboxItem, ComboboxList, ComboboxTrigger, useComboboxAnchor,
} from '@/components/ui/combobox'

export function AxisNowResourcePicker({ label, options, selected, onChange, invalid }: {
  label: string
  options: { uuid: string; name: string }[]
  selected: ReadonlySet<string>
  onChange: (values: string[]) => void
  invalid?: boolean
}) {
  const anchor = useComboboxAnchor()
  const [search, setSearch] = useState('')
  const names = new Map(options.map(({ uuid, name }) => [uuid, name]))
  const display = (uuid: string) => names.get(uuid) ?? uuid
  return (
    <Combobox multiple items={Array.from(names.keys())} value={Array.from(selected)}
      inputValue={search} onInputValueChange={setSearch}
      onValueChange={(values) => { onChange(values); setSearch('') }}
      onOpenChange={(open, event) => {
        if (!open && event.reason === 'item-press') event.cancel()
        if (!open) setSearch('')
      }}
      itemToStringLabel={display}>
      <ComboboxChips ref={anchor} className="max-h-36 overflow-y-auto">
        {Array.from(selected, (uuid) => (
          <ComboboxChip key={uuid} removeLabel={"移除 " + display(uuid)} className="max-w-full">
            <span className="truncate" title={display(uuid)}>{display(uuid)}</span>
          </ComboboxChip>
        ))}
        <ComboboxChipsInput aria-label={label} aria-invalid={invalid} placeholder={selected.size ? '继续选择' : '搜索或选择，可多选'} className="min-w-28" />
        <ComboboxTrigger aria-label={'展开' + label} />
      </ComboboxChips>
      <ComboboxContent anchor={anchor}>
        <ComboboxEmpty>{options.length ? '没有匹配的选项' : '当前账户暂无可用选项'}</ComboboxEmpty>
        <ComboboxList>
          {(uuid: string) => <ComboboxItem key={uuid} value={uuid}><span className="wrap-anywhere">{display(uuid)}</span></ComboboxItem>}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  )
}
