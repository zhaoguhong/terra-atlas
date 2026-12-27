/** Every shared URL is a complete, reloadable view. A null value clears the key. */
export type StoryProps = {
  params: URLSearchParams
  update: (patch: Record<string, string | number | null>) => void
}
