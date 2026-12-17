/** 主题色预设 —— 加/改颜色只动这里，第一个为默认色 */
export interface AccentPreset {
  id: string
  label: string
  color: string
}

export const ACCENT_PRESETS: AccentPreset[] = [
  { id: 'green', label: '极客绿', color: '#18a058' },
  { id: 'blue', label: '深海蓝', color: '#2080f0' },
  { id: 'purple', label: '电光紫', color: '#7c3aed' },
  { id: 'orange', label: '落日橙', color: '#f0883a' },
  { id: 'pink', label: '樱花粉', color: '#e8467c' },
]
