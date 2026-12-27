export const safeParseJson = (stringifiedJson?: string) => {
  if (!stringifiedJson) {
    return undefined
  }

  try {
    return JSON.parse(stringifiedJson)
  } catch (err) {
    return undefined
  }
}

/**
 * Extracts the path params of a path, based on its OpenAPI path template
 * eg: /files/{name}.{ext} & /files/report.pdf -> { name: 'report', ext: 'pdf' }
 *
 * The text between the params only matches itself, so the dot above doesn't match any other character
 */
export const parsePathParams = (template: string, path: string): Record<string, string> => {
  const names = (template.match(/\{[^}]+\}/g) ?? []).map((param) => param.slice(1, -1))
  const literals = template.split(/\{[^}]+\}/).map((text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  const values = path.match(new RegExp(`^${literals.join('([^/]*)')}$`))?.slice(1) ?? []

  const params: Record<string, string> = {}
  values.forEach((value, i) => {
    params[names[i]] = decodeURIComponent(value)
  })
  return params
}
