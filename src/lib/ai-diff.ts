export type DiffLine = {
  type: "added" | "removed" | "unchanged";
  value: string;
};

function normalize(text: string) {
  return text.replace(/\r\n/g, "\n").split("\n");
}

export function getLineDiff(before: string, after: string): DiffLine[] {
  const left = normalize(before);
  const right = normalize(after);
  const table = Array.from({ length: left.length + 1 }, () => Array(right.length + 1).fill(0));

  for (let i = left.length - 1; i >= 0; i -= 1) {
    for (let j = right.length - 1; j >= 0; j -= 1) {
      table[i][j] = left[i] === right[j]
        ? table[i + 1][j + 1] + 1
        : Math.max(table[i + 1][j], table[i][j + 1]);
    }
  }

  const diff: DiffLine[] = [];
  let i = 0;
  let j = 0;

  while (i < left.length && j < right.length) {
    if (left[i] === right[j]) {
      diff.push({ type: "unchanged", value: left[i] });
      i += 1;
      j += 1;
      continue;
    }

    if (table[i + 1][j] >= table[i][j + 1]) {
      diff.push({ type: "removed", value: left[i] });
      i += 1;
      continue;
    }

    diff.push({ type: "added", value: right[j] });
    j += 1;
  }

  while (i < left.length) {
    diff.push({ type: "removed", value: left[i] });
    i += 1;
  }

  while (j < right.length) {
    diff.push({ type: "added", value: right[j] });
    j += 1;
  }

  return diff;
}
