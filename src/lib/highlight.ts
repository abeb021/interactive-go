/**
 * Tiny local syntax highlighter. No external grammars, no runtime fetches:
 * just enough tokenisation for Go, shell, Dockerfiles and plain text so the
 * code panel stays crisp and fast.
 */

export type TokenKind =
  | 'plain'
  | 'kw'
  | 'type'
  | 'fn'
  | 'str'
  | 'com'
  | 'num'
  | 'op'
  | 'punc'
  | 'prop';

export interface Token {
  text: string;
  kind: TokenKind;
}

const GO_KEYWORDS = new Set([
  'break',
  'case',
  'chan',
  'const',
  'continue',
  'default',
  'defer',
  'else',
  'fallthrough',
  'for',
  'func',
  'go',
  'goto',
  'if',
  'import',
  'interface',
  'map',
  'package',
  'range',
  'return',
  'select',
  'struct',
  'switch',
  'type',
  'var',
]);

const GO_TYPES = new Set([
  'any',
  'bool',
  'byte',
  'comparable',
  'complex64',
  'complex128',
  'error',
  'float32',
  'float64',
  'int',
  'int8',
  'int16',
  'int32',
  'int64',
  'rune',
  'string',
  'uint',
  'uint8',
  'uint16',
  'uint32',
  'uint64',
  'uintptr',
  'true',
  'false',
  'iota',
  'nil',
]);

const GO_BUILTINS = new Set([
  'append',
  'cap',
  'clear',
  'close',
  'complex',
  'copy',
  'delete',
  'imag',
  'len',
  'make',
  'max',
  'min',
  'new',
  'panic',
  'print',
  'println',
  'real',
  'recover',
]);

const SH_KEYWORDS = new Set([
  'if',
  'then',
  'else',
  'fi',
  'for',
  'do',
  'done',
  'case',
  'esac',
  'in',
  'function',
  'export',
  'local',
  'return',
  'set',
]);

const DOCKER_KEYWORDS = new Set([
  'FROM',
  'RUN',
  'CMD',
  'LABEL',
  'EXPOSE',
  'ENV',
  'ADD',
  'COPY',
  'ENTRYPOINT',
  'VOLUME',
  'USER',
  'WORKDIR',
  'ARG',
  'ONBUILD',
  'STOPSIGNAL',
  'HEALTHCHECK',
  'SHELL',
  'AS',
]);

const cache = new Map<string, Token[]>();

const IDENT_START = /[A-Za-z_]/;
const IDENT_PART = /[A-Za-z0-9_]/;
const DIGIT = /[0-9]/;
const OPERATORS = new Set(['+', '-', '*', '/', '%', '&', '|', '^', '<', '>', '=', '!', ':', '.']);

function push(tokens: Token[], text: string, kind: TokenKind) {
  if (!text) return;
  const last = tokens[tokens.length - 1];
  if (last && last.kind === kind && (kind === 'plain' || kind === 'punc' || kind === 'op')) {
    last.text += text;
  } else {
    tokens.push({ text, kind });
  }
}

function tokenizeGoLine(line: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < line.length) {
    const ch = line[i];
    const next = line[i + 1];

    if (ch === ' ' || ch === '\t') {
      let j = i + 1;
      while (j < line.length && (line[j] === ' ' || line[j] === '\t')) j += 1;
      push(tokens, line.slice(i, j), 'plain');
      i = j;
      continue;
    }
    if (ch === '/' && next === '/') {
      push(tokens, line.slice(i), 'com');
      break;
    }
    if (ch === '"' || ch === '`' || ch === "'") {
      const quote = ch;
      let j = i + 1;
      while (j < line.length) {
        if (quote !== '`' && line[j] === '\\') {
          j += 2;
          continue;
        }
        if (line[j] === quote) {
          j += 1;
          break;
        }
        j += 1;
      }
      push(tokens, line.slice(i, j), 'str');
      i = j;
      continue;
    }
    if (DIGIT.test(ch) || (ch === '.' && next && DIGIT.test(next))) {
      let j = i + 1;
      while (j < line.length && /[0-9a-fA-FxXoObB._]/.test(line[j])) j += 1;
      push(tokens, line.slice(i, j), 'num');
      i = j;
      continue;
    }
    if (IDENT_START.test(ch)) {
      let j = i + 1;
      while (j < line.length && IDENT_PART.test(line[j])) j += 1;
      const word = line.slice(i, j);
      let k = j;
      while (k < line.length && (line[k] === ' ' || line[k] === '\t')) k += 1;
      const isCall = line[k] === '(';
      const prevNonSpace = line.slice(0, i).trimEnd();
      const isField = prevNonSpace.endsWith('.');
      let kind: TokenKind = 'plain';
      if (GO_KEYWORDS.has(word)) kind = 'kw';
      else if (GO_TYPES.has(word)) kind = 'type';
      else if (GO_BUILTINS.has(word)) kind = 'fn';
      else if (isCall) kind = 'fn';
      else if (isField) kind = 'prop';
      push(tokens, word, kind);
      i = j;
      continue;
    }
    if (OPERATORS.has(ch)) {
      let j = i + 1;
      while (j < line.length && OPERATORS.has(line[j]) && j - i < 3) j += 1;
      push(tokens, line.slice(i, j), 'op');
      i = j;
      continue;
    }
    push(tokens, ch, 'punc');
    i += 1;
  }
  return tokens;
}

function tokenizeHashLine(line: string, keywords: Set<string>, keepCase: boolean): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < line.length) {
    const ch = line[i];
    if (ch === '#') {
      push(tokens, line.slice(i), 'com');
      break;
    }
    if (ch === ' ' || ch === '\t') {
      let j = i + 1;
      while (j < line.length && (line[j] === ' ' || line[j] === '\t')) j += 1;
      push(tokens, line.slice(i, j), 'plain');
      i = j;
      continue;
    }
    if (ch === '"' || ch === "'") {
      const quote = ch;
      let j = i + 1;
      while (j < line.length && line[j] !== quote) {
        if (line[j] === '\\') j += 1;
        j += 1;
      }
      j = Math.min(line.length, j + 1);
      push(tokens, line.slice(i, j), 'str');
      i = j;
      continue;
    }
    if (IDENT_START.test(ch)) {
      let j = i + 1;
      while (j < line.length && /[A-Za-z0-9_-]/.test(line[j])) j += 1;
      const word = line.slice(i, j);
      const lookup = keepCase ? word : word.toLowerCase();
      push(tokens, word, keywords.has(lookup) ? 'kw' : 'plain');
      i = j;
      continue;
    }
    if (DIGIT.test(ch)) {
      let j = i + 1;
      while (j < line.length && /[0-9a-zA-Z._-]/.test(line[j])) j += 1;
      push(tokens, line.slice(i, j), 'num');
      i = j;
      continue;
    }
    if (OPERATORS.has(ch)) {
      push(tokens, ch, 'op');
      i += 1;
      continue;
    }
    push(tokens, ch, 'punc');
    i += 1;
  }
  return tokens;
}

export function tokenizeLine(line: string, lang = 'go'): Token[] {
  const key = `${lang}\u0000${line}`;
  const cached = cache.get(key);
  if (cached) return cached;
  let tokens: Token[];
  if (line.length === 0) {
    tokens = [];
  } else if (lang === 'go') {
    tokens = tokenizeGoLine(line);
  } else if (lang === 'dockerfile') {
    const upper = new Set([...DOCKER_KEYWORDS].map((word) => word.toLowerCase()));
    tokens = tokenizeHashLine(line, upper, false);
  } else if (lang === 'sh' || lang === 'bash' || lang === 'shell') {
    tokens = tokenizeHashLine(line, SH_KEYWORDS, false);
  } else {
    tokens = [{ text: line, kind: 'plain' }];
  }
  if (cache.size > 4000) cache.clear();
  cache.set(key, tokens);
  return tokens;
}
