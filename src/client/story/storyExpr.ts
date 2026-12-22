// @file The story graph's tiny expression language: parse once, evaluate with integers only, list the facts it reads.
//
//   numbers, 'strings', names (a fact of the node's entity, or self / game / parent / target / star / seed / difficulty),
//   a.b (a fact of another entity), + - * / % (integer division floors), == != < <= > >=, && || !, ( ), and calls:
//   min(a, b…) max(a, b…) abs(a) if(cond, a, b) roll(min, max) pick('a', 'b'…) name().
//   Booleans are 1 / 0. An unset fact is null; null compares unequal to everything but null and counts as 0 in sums.
import type { StoryTypesEntity, StoryTypesFact } from './storyTypes';

export type StoryExprNode =
  | { t: 'num'; v: number }
  | { t: 'str'; v: string }
  | { t: 'name'; v: string }
  | { t: 'member'; of: StoryExprNode; v: string }
  | { t: 'call'; v: string; args: StoryExprNode[] }
  | { t: 'unary'; op: string; a: StoryExprNode }
  | { t: 'bin'; op: string; a: StoryExprNode; b: StoryExprNode };

export interface StoryExprScope {
  /** A bare name: a fact of the node's entity or a built-in (self, game, parent…). */
  name: (name: string) => StoryTypesFact;
  /** A fact of an entity (`a.b`). */
  member: (entity: StoryTypesEntity, name: string) => StoryTypesFact;
  /** Integer in [min, max] from the node's own dice. */
  roll: (min: number, max: number) => number;
  /** A made-up name (planets, species). */
  makeName: () => string;
}

const storyExpr_cache = new Map<string, StoryExprNode>();
const storyExpr_OPS = ['&&', '||', '==', '!=', '<=', '>=', '<', '>', '+', '-', '*', '/', '%', '!', '(', ')', ',', '.'];

/** Parses (cached). Throws an Error with a readable message on bad syntax. */
export function storyExpr_parse(text: string): StoryExprNode {
  const cached = storyExpr_cache.get(text);
  if (cached) return cached;
  const tokens = storyExpr_tokens(text);
  let at = 0;
  const storyExpr_peek = (): string => tokens[at] ?? '';
  const storyExpr_take = (want?: string): string => {
    const token = tokens[at++];
    if (token === undefined || (want !== undefined && token !== want)) throw new Error(`expected ${want ?? 'more'} in "${text}"`);
    return token;
  };
  const storyExpr_level = (ops: string[], next: () => StoryExprNode) => (): StoryExprNode => {
    let a = next();
    while (ops.includes(storyExpr_peek())) {
      const op = storyExpr_take();
      a = { t: 'bin', op, a, b: next() };
    }
    return a;
  };
  const storyExpr_primary = (): StoryExprNode => {
    const token = storyExpr_take();
    if (token === '(') {
      const inner = storyExpr_or();
      storyExpr_take(')');
      return inner;
    }
    if (/^[0-9]/.test(token)) return { t: 'num', v: Number(token) };
    if (token[0] === "'" || token[0] === '"') return { t: 'str', v: token.slice(1, -1) };
    if (!/^[A-Za-z_]/.test(token)) throw new Error(`unexpected "${token}" in "${text}"`);
    if (storyExpr_peek() !== '(') return { t: 'name', v: token };
    storyExpr_take('(');
    const args: StoryExprNode[] = [];
    while (storyExpr_peek() !== ')') {
      args.push(storyExpr_or());
      if (storyExpr_peek() === ',') storyExpr_take(',');
      else break;
    }
    storyExpr_take(')');
    return { t: 'call', v: token, args };
  };
  const storyExpr_postfix = (): StoryExprNode => {
    let node = storyExpr_primary();
    while (storyExpr_peek() === '.') {
      storyExpr_take('.');
      node = { t: 'member', of: node, v: storyExpr_take() };
    }
    return node;
  };
  const storyExpr_unary = (): StoryExprNode => {
    if (storyExpr_peek() === '!' || storyExpr_peek() === '-') {
      const op = storyExpr_take();
      return { t: 'unary', op, a: storyExpr_unary() };
    }
    return storyExpr_postfix();
  };
  const storyExpr_mul = storyExpr_level(['*', '/', '%'], storyExpr_unary);
  const storyExpr_add = storyExpr_level(['+', '-'], storyExpr_mul);
  const storyExpr_cmp = storyExpr_level(['<', '<=', '>', '>='], storyExpr_add);
  const storyExpr_eq = storyExpr_level(['==', '!='], storyExpr_cmp);
  const storyExpr_and = storyExpr_level(['&&'], storyExpr_eq);
  const storyExpr_or = storyExpr_level(['||'], storyExpr_and);
  const tree = storyExpr_or();
  if (at < tokens.length) throw new Error(`unexpected "${tokens[at]}" in "${text}"`);
  storyExpr_cache.set(text, tree);
  return tree;
}

function storyExpr_tokens(text: string): string[] {
  const tokens: string[] = [];
  let i = 0;
  while (i < text.length) {
    const c = text[i];
    if (/\s/.test(c)) { i++; continue; }
    const word = /^([0-9]+|[A-Za-z_][A-Za-z0-9_]*|'[^']*'|"[^"]*")/.exec(text.slice(i));
    if (word) { tokens.push(word[1]); i += word[1].length; continue; }
    const op = storyExpr_OPS.find((o) => text.startsWith(o, i));
    if (!op) throw new Error(`bad character "${c}" in "${text}"`);
    tokens.push(op);
    i += op.length;
  }
  return tokens;
}

export function storyExpr_isEntity(value: StoryTypesFact): value is StoryTypesEntity {
  return typeof value === 'object' && value !== null;
}

function storyExpr_num(value: StoryTypesFact): number {
  return typeof value === 'number' ? value : value === null ? 0 : storyExpr_isEntity(value) ? 1 : value === '' ? 0 : 1;
}

/** True for a nonzero number, a nonempty string, an entity. */
export function storyExpr_truthy(value: StoryTypesFact): boolean {
  return storyExpr_num(value) !== 0;
}

export function storyExpr_eval(node: StoryExprNode, scope: StoryExprScope): StoryTypesFact {
  switch (node.t) {
    case 'num': case 'str': return node.v;
    case 'name': return scope.name(node.v);
    case 'member': {
      const of = storyExpr_eval(node.of, scope);
      return storyExpr_isEntity(of) ? scope.member(of, node.v) : null;
    }
    case 'unary': {
      const a = storyExpr_eval(node.a, scope);
      return node.op === '!' ? (storyExpr_truthy(a) ? 0 : 1) : -storyExpr_num(a);
    }
    case 'bin': return storyExpr_bin(node.op, node.a, node.b, scope);
    case 'call': return storyExpr_call(node.v, node.args, scope);
  }
}

function storyExpr_bin(op: string, an: StoryExprNode, bn: StoryExprNode, scope: StoryExprScope): StoryTypesFact {
  const a = storyExpr_eval(an, scope);
  if (op === '&&') return storyExpr_truthy(a) ? (storyExpr_truthy(storyExpr_eval(bn, scope)) ? 1 : 0) : 0;
  if (op === '||') return storyExpr_truthy(a) ? 1 : storyExpr_truthy(storyExpr_eval(bn, scope)) ? 1 : 0;
  const b = storyExpr_eval(bn, scope);
  if (op === '==') return a === b ? 1 : 0;
  if (op === '!=') return a === b ? 0 : 1;
  const x = storyExpr_num(a);
  const y = storyExpr_num(b);
  switch (op) {
    case '<': return x < y ? 1 : 0;
    case '<=': return x <= y ? 1 : 0;
    case '>': return x > y ? 1 : 0;
    case '>=': return x >= y ? 1 : 0;
    case '+': return x + y;
    case '-': return x - y;
    case '*': return x * y;
    case '/': return y === 0 ? 0 : Math.floor(x / y);
    case '%': return y === 0 ? 0 : ((x % y) + y) % y;
  }
  throw new Error(`unknown operator ${op}`);
}

function storyExpr_call(name: string, args: StoryExprNode[], scope: StoryExprScope): StoryTypesFact {
  if (name === 'if') return storyExpr_truthy(storyExpr_eval(args[0], scope)) ? storyExpr_eval(args[1], scope) : storyExpr_eval(args[2], scope);
  if (name === 'pick') return storyExpr_eval(args[scope.roll(0, args.length - 1)], scope);
  if (name === 'name') return scope.makeName();
  const v = args.map((a) => storyExpr_num(storyExpr_eval(a, scope)));
  switch (name) {
    case 'min': return Math.min(...v);
    case 'max': return Math.max(...v);
    case 'abs': return Math.abs(v[0]);
    case 'roll': return scope.roll(Math.min(v[0], v[1]), Math.max(v[0], v[1]));
  }
  throw new Error(`no such call: ${name}()`);
}

/** Facts an expression reads: bare names (the entity's own facts) and the `x` of every `a.x`. Built-ins left out. */
export function storyExpr_reads(text: string): string[] {
  const out = new Set<string>();
  const storyExpr_walk = (node: StoryExprNode): void => {
    if (node.t === 'name' && !storyExpr_BUILTIN.has(node.v)) out.add(node.v);
    if (node.t === 'member') {
      if (!storyExpr_BUILTIN.has(node.v)) out.add(node.v);
      storyExpr_walk(node.of);
    }
    if (node.t === 'unary') storyExpr_walk(node.a);
    if (node.t === 'bin') { storyExpr_walk(node.a); storyExpr_walk(node.b); }
    if (node.t === 'call') node.args.forEach(storyExpr_walk);
  };
  storyExpr_walk(storyExpr_parse(text));
  return [...out];
}

/** Names every entity answers without a node setting them. */
export const storyExpr_BUILTIN = new Set(['self', 'game', 'parent', 'target', 'star', 'seed', 'difficulty', 'id', 'type', 'kind', 'index', 'count']);
