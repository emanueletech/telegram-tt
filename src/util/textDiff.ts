export type TextDiffPart = {
  type: 'equal' | 'insert' | 'delete';
  text: string;
};

const MAX_TOKENS = 4000;

/**
 * Compares two texts word by word, keeping whitespace attached to the words, so a change reads the way a person
 * would mark it on paper. Falls back to replacing the whole text when both are very long.
 */
export function diffWords(before: string, after: string): TextDiffPart[] {
  const a = tokenize(before);
  const b = tokenize(after);

  if (a.length * b.length > MAX_TOKENS * MAX_TOKENS) {
    return compact([
      { type: 'delete', text: before },
      { type: 'insert', text: after },
    ]);
  }

  // Longest common subsequence table, filled from the end
  const lengths: Uint16Array[] = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      lengths[i][j] = a[i] === b[j]
        ? lengths[i + 1][j + 1] + 1
        : Math.max(lengths[i + 1][j], lengths[i][j + 1]);
    }
  }

  const parts: TextDiffPart[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      parts.push({ type: 'equal', text: a[i] });
      i++;
      j++;
    } else if (lengths[i + 1][j] >= lengths[i][j + 1]) {
      parts.push({ type: 'delete', text: a[i] });
      i++;
    } else {
      parts.push({ type: 'insert', text: b[j] });
      j++;
    }
  }
  while (i < a.length) parts.push({ type: 'delete', text: a[i++] });
  while (j < b.length) parts.push({ type: 'insert', text: b[j++] });

  return compact(parts);
}

function tokenize(text: string) {
  return text.match(/\s+|[^\s]+/g) || [];
}

function compact(parts: TextDiffPart[]) {
  return parts.reduce<TextDiffPart[]>((result, part) => {
    if (!part.text) return result;
    const last = result[result.length - 1];
    if (last?.type === part.type) {
      last.text += part.text;
    } else {
      result.push({ ...part });
    }
    return result;
  }, []);
}
