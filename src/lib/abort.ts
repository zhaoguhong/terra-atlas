// Some embedded browsers implement AbortController without reason or throwIfAborted().
export function abortReason(signal:AbortSignal):unknown {
  return 'reason' in signal ? signal.reason : new DOMException('The operation was aborted.', 'AbortError')
}
