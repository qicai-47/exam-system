interface FullPageLoadingProps {
  label?: string
}

export function FullPageLoading({ label = '加载中…' }: FullPageLoadingProps) {
  return (
    <div className="full-page-loading" role="status">
      <span className="spinner" aria-hidden="true" />
      <span>{label}</span>
    </div>
  )
}
