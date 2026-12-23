export function PanelTitle({ eyebrow, title }: { eyebrow: string; title: string }) {
  return <span className="panel-title"><small>{eyebrow}</small><strong>{title}</strong></span>
}
