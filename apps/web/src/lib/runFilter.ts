import { findComparisonKindError } from './runFilterValueKinds';
import { text, textTemplates } from '../i18n/catalog';

/** Runの検索欄が送るもの。名前の部分文字列か、検索式の絞り込み。 */
export type RunSearchConditions = { name: string } | { filter: string } | Record<string, never>;

// 先頭に`group.`があれば絞り込みとみなす。それ以外はRunの名前と照らし合わせる。
const FILTER_PREFIX =
  /^\s*(?:metrics?|params?|parameters?|tags?|attributes?|attr|run|datasets?|dataset)\s*\./i;
const PLAIN_KEY = /^[\p{L}_][\p{L}\p{N}_]*$/u;
// APIのcompilerと同じトークンの形にし、APIが受け付けるものをこの検査で拒まないようにする。
const TOKEN_PATTERN =
  /\s+|`(?:[^`]|``)*`|'(?:[^']|'')*'|"(?:[^"]|"")*"|[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?|!=|>=|<=|[=<>(),.]|[\p{L}_][\p{L}\p{N}_]*/uy;
const COMPARISON_OPERATORS = new Set(['=', '!=', '<', '<=', '>', '>=', 'LIKE', 'ILIKE']);

export function toRunSearchConditions(searchText: string): RunSearchConditions {
  const trimmed = searchText.trim();
  if (!trimmed) return {};
  return FILTER_PREFIX.test(trimmed) ? { filter: trimmed } : { name: trimmed };
}

interface Token {
  kind: 'word' | 'quoted' | 'number' | 'symbol';
  value: string;
  position: number;
}

class FilterSyntaxError extends Error {}

function tokenize(filter: string): Token[] {
  const tokens: Token[] = [];
  let offset = 0;
  while (offset < filter.length) {
    TOKEN_PATTERN.lastIndex = offset;
    const match = TOKEN_PATTERN.exec(filter);
    if (!match) throw new FilterSyntaxError(textTemplates.filterUnexpectedAt(offset + 1));
    const value = match[0];
    const position = offset;
    offset = TOKEN_PATTERN.lastIndex;
    if (/^\s/.test(value)) continue;
    const kind = /^[`'"]/.test(value)
      ? 'quoted'
      : /^[-+\d.]/.test(value) && value !== '.'
        ? 'number'
        : /^[\p{L}_]/u.test(value)
          ? 'word'
          : 'symbol';
    tokens.push({ kind, value, position });
  }
  return tokens;
}

/**
 * 送る前に絞り込みの文法を検査する。ANDでつないだ`field op value`の比較で、それぞれが項目の
 * 持つ値に合っていること（runFilterValueKinds）。項目に対応しているかどうかはAPIに任せ、APIが
 * 400で知らせる。
 */
class FilterGrammar {
  /** 比較に出てきた項目。書いた順で、名前を囲む引用符は外してある。 */
  readonly fieldPaths: string[][] = [];
  private offset = 0;
  constructor(
    private readonly tokens: Token[],
    private readonly length: number,
  ) {}
  check(): void {
    this.comparison();
    while (this.offset < this.tokens.length) {
      if (!this.accept('AND')) this.fail();
      this.comparison();
    }
  }
  private peek(): Token | undefined {
    return this.tokens[this.offset];
  }
  private fail(): never {
    const position = this.peek()?.position ?? this.length;
    throw new FilterSyntaxError(textTemplates.filterUnexpectedAt(position + 1));
  }
  private accept(keyword: string): boolean {
    const token = this.peek();
    if (!token || token.kind === 'quoted' || token.value.toUpperCase() !== keyword) return false;
    this.offset++;
    return true;
  }
  private name(): Token {
    const token = this.peek();
    if (!token || (token.kind !== 'word' && token.kind !== 'quoted')) this.fail();
    this.offset++;
    return token;
  }
  private value(): Token & { kind: 'quoted' | 'number' } {
    const token = this.peek();
    if (!token || (token.kind !== 'quoted' && token.kind !== 'number')) this.fail();
    this.offset++;
    return token as Token & { kind: 'quoted' | 'number' };
  }
  private comparison(): void {
    const fieldPath = [this.name().value];
    while (this.accept('.')) fieldPath.push(this.name().value);
    this.fieldPaths.push(fieldPath.map(unquoteName));
    if (this.accept('IS')) {
      this.accept('NOT');
      if (!this.accept('NULL')) this.fail();
      return;
    }
    const negated = this.accept('NOT');
    if (negated || this.accept('IN')) {
      if (negated && !this.accept('IN')) this.fail();
      if (!this.accept('(')) this.fail();
      this.value();
      while (this.accept(',')) this.value();
      if (!this.accept(')')) this.fail();
      return;
    }
    const operator = this.peek();
    if (
      !operator ||
      operator.kind === 'quoted' ||
      !COMPARISON_OPERATORS.has(operator.value.toUpperCase())
    )
      this.fail();
    this.offset++;
    const value = this.value();
    const kindError = findComparisonKindError({
      fieldPath,
      operator: operator.value.toUpperCase(),
      value: { kind: value.kind, text: value.value },
    });
    if (kindError) throw new FilterSyntaxError(kindError);
  }
}

const unquoteName = (name: string) => (/^[`'"]/.test(name) ? name.slice(1, -1) : name);

/**
 * 絞り込みの比較に使った項目を、点で分けた形で返す（`metrics.val.cer < 0.03`なら
 * `['metrics','val','cer']`）。文法に合わない絞り込みは、項目が決まらないので空。
 */
export function listRunFilterFieldPaths(filter: string): string[][] {
  try {
    const grammar = new FilterGrammar(tokenize(filter), filter.length);
    grammar.check();
    return grammar.fieldPaths;
  } catch (error) {
    if (error instanceof FilterSyntaxError) return [];
    throw error;
  }
}

/** APIが形の崩れたものとして拒む絞り込みについてのメッセージを返す。無ければnull。 */
export function findRunFilterSyntaxError(filter: string): string | null {
  try {
    const tokens = tokenize(filter);
    if (!tokens.length) return text.filterEmpty;
    new FilterGrammar(tokens, filter.length).check();
    return null;
  } catch (error) {
    if (error instanceof FilterSyntaxError) return error.message;
    throw error;
  }
}

/** Runの一覧の並び順。`metric:<direction>:<key>`は、そのメトリクスの最新の値で並べる。 */
export type RunSort = 'newest' | 'oldest' | 'name' | `metric:${'asc' | 'desc'}:${string}`;

export function metricRunSort(key: string, direction: 'asc' | 'desc'): RunSort {
  return `metric:${direction}:${key}`;
}

export function parseMetricRunSort(
  sort: string,
): { key: string; direction: 'asc' | 'desc' } | null {
  const match = /^metric:(asc|desc):(.+)$/s.exec(sort);
  return match ? { direction: match[1] as 'asc' | 'desc', key: match[2]! } : null;
}

function quoteSearchKey(key: string): string {
  return PLAIN_KEY.test(key) ? key : `\`${key.replaceAll('`', '``')}\``;
}

/** 並び順に対応するAPIのorderBy。新しい順はAPIの既定で、keysetのcursorを保てる。 */
export function runSortOrderBy(sort: string): string[] {
  if (sort === 'oldest') return ['attributes.start_time ASC'];
  if (sort === 'name') return ['attributes.run_name ASC'];
  const metric = parseMetricRunSort(sort);
  if (metric) return [`metrics.${quoteSearchKey(metric.key)} ${metric.direction.toUpperCase()}`];
  return [];
}
