import { Component, type ReactNode } from 'react'
import './LoadBoundary.css'

type Props = {
  children: ReactNode
  label: string
  resetKey?: string
  floating?: boolean
  onFailure?: () => void
  onDismiss?: () => void
}

// A failed dynamic import stays rejected in React.lazy for the life of this page.
// Reload only on request, so the reader can keep using the surrounding content.
class Boundary extends Component<Props, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch() {
    this.props.onFailure?.()
  }

  render() {
    if (!this.state.failed) return this.props.children
    return <div className={'load-recovery' + (this.props.floating ? ' floating panel' : '') + (this.props.onDismiss ? ' dismissible' : '')} role="alert">
      <span>{this.props.label}暂时无法打开。请检查网络后刷新页面。</span>
      <button type="button" data-reload="" onClick={event=>{if(!event.defaultPrevented)location.reload()}}>刷新页面</button>
      {this.props.onDismiss && <button type="button" aria-label={'关闭'+this.props.label} onClick={this.props.onDismiss}>关闭</button>}
    </div>
  }
}

export default function LoadBoundary(props: Props) {
  return <Boundary key={props.resetKey} {...props} />
}
