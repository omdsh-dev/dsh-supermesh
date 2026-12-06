/** 模型搜索用的名字排序：查询必须是不区分大小写的有序子序列。 */
interface Ranked<T> {
  readonly item: T
  readonly prefix: boolean
  readonly start: number
  readonly index: number
}

function firstMatch(name: string, query: string): number | undefined {
  let first: number | undefined
  let from = 0
  for (const char of query) {
    const index = name.indexOf(char, from)
    if (index < 0)
      return undefined
    first ??= index
    from = index + 1
  }
  return first
}

/**
 * 按菜单查询过滤并排序名字：前缀命中在前，其次首个命中位置更靠前，最后保持来源顺序。
 * @param items - 按来源顺序排列的候选。
 * @param rawQuery - 输入框里的查询，按不区分大小写匹配；空查询原样返回。
 */
export function rankByName<T extends { readonly name: string }>(items: readonly T[], rawQuery: string): readonly T[] {
  const query = rawQuery.toLowerCase()
  if (query === '')
    return items
  const ranked: Ranked<T>[] = []
  items.forEach((item, index) => {
    const start = firstMatch(item.name.toLowerCase(), query)
    if (start !== undefined)
      ranked.push({ item, prefix: start === 0, start, index })
  })
  ranked.sort((left, right) =>
    Number(right.prefix) - Number(left.prefix) || left.start - right.start || left.index - right.index)
  return ranked.map(match => match.item)
}
