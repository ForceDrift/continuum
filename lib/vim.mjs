/**
 * Pure Vim keybinding engine for a plain text buffer + selection range.
 * Supports Normal, Insert, Visual, Visual-Line, and Command/Search modes.
 */

export function createVimState() {
  return {
    mode: /** @type {"normal" | "insert" | "visual" | "visual-line"} */ ("normal"),
    count: "",
    operator: /** @type {"" | "d" | "c" | "y" | ">" | "<" | "g"} */ (""),
    pendingChar: /** @type {"" | "f" | "F" | "t" | "T" | "r"} */ (""),
    register: "",
    registerLinewise: false,
    visualAnchor: 0,
    lastSearch: "",
  };
}

function lineStartAt(text, pos) {
  const idx = text.lastIndexOf("\n", Math.max(0, pos - 1));
  return idx === -1 ? 0 : idx + 1;
}

function lineEndAt(text, pos) {
  const idx = text.indexOf("\n", pos);
  return idx === -1 ? text.length : idx;
}

function lineIndexAt(text, pos) {
  let count = 0;
  for (let i = 0; i < pos && i < text.length; i++) {
    if (text[i] === "\n") count++;
  }
  return count;
}

function posForLineCol(text, targetLine, col) {
  const lines = text.split("\n");
  const clampedLine = Math.max(0, Math.min(lines.length - 1, targetLine));
  let offset = 0;
  for (let i = 0; i < clampedLine; i++) {
    offset += lines[i].length + 1;
  }
  const lineLen = lines[clampedLine].length;
  const clampedCol = Math.max(0, Math.min(lineLen, col));
  return offset + clampedCol;
}

function firstNonBlankOnLine(text, pos) {
  const start = lineStartAt(text, pos);
  const end = lineEndAt(text, pos);
  let i = start;
  while (i < end && (text[i] === " " || text[i] === "\t")) i++;
  return i;
}

function isWordChar(ch) {
  return /[A-Za-z0-9_]/.test(ch);
}

function moveWordForward(text, pos) {
  let i = pos;
  const n = text.length;
  if (i >= n) return n;
  if (isWordChar(text[i])) {
    while (i < n && isWordChar(text[i])) i++;
  } else if (!/\s/.test(text[i])) {
    while (i < n && !isWordChar(text[i]) && !/\s/.test(text[i])) i++;
  }
  while (i < n && /\s/.test(text[i])) i++;
  return i;
}

function moveWordBackward(text, pos) {
  let i = Math.max(0, pos - 1);
  while (i > 0 && /\s/.test(text[i])) i--;
  if (i === 0) return 0;
  if (isWordChar(text[i])) {
    while (i > 0 && isWordChar(text[i - 1])) i--;
  } else {
    while (i > 0 && !isWordChar(text[i - 1]) && !/\s/.test(text[i - 1])) i--;
  }
  return i;
}

function moveWordEnd(text, pos) {
  let i = Math.min(text.length, pos + 1);
  const n = text.length;
  while (i < n && /\s/.test(text[i])) i++;
  if (i >= n) return Math.max(0, n - 1);
  if (isWordChar(text[i])) {
    while (i + 1 < n && isWordChar(text[i + 1])) i++;
  } else {
    while (i + 1 < n && !isWordChar(text[i + 1]) && !/\s/.test(text[i + 1])) i++;
  }
  return i;
}

function moveParagraphForward(text, pos) {
  const lines = text.split("\n");
  let line = lineIndexAt(text, pos) + 1;
  while (line < lines.length && lines[line].trim() === "") line++;
  while (line < lines.length && lines[line].trim() !== "") line++;
  return posForLineCol(text, Math.min(lines.length - 1, line), 0);
}

function moveParagraphBackward(text, pos) {
  const lines = text.split("\n");
  let line = lineIndexAt(text, pos) - 1;
  while (line > 0 && lines[line].trim() === "") line--;
  while (line > 0 && lines[line - 1].trim() !== "") line--;
  return posForLineCol(text, Math.max(0, line), 0);
}

function findMatchingBracket(text, pos) {
  const pairs = { "(": ")", "[": "]", "{": "}", ")": "(", "]": "[", "}": "{" };
  const openSet = new Set(["(", "[", "{"]);
  const ch = text[pos];
  if (!pairs[ch]) return pos;
  const target = pairs[ch];
  const step = openSet.has(ch) ? 1 : -1;
  let depth = 0;
  for (let i = pos; i >= 0 && i < text.length; i += step) {
    if (text[i] === ch) depth++;
    else if (text[i] === target) {
      depth--;
      if (depth === 0) return i;
    }
  }
  return pos;
}

function findCharOnLine(text, pos, ch, kind) {
  const start = lineStartAt(text, pos);
  const end = lineEndAt(text, pos);
  if (kind === "f" || kind === "t") {
    for (let i = pos + 1; i < end; i++) {
      if (text[i] === ch) return kind === "t" ? i - 1 : i;
    }
  } else {
    for (let i = pos - 1; i >= start; i--) {
      if (text[i] === ch) return kind === "T" ? i + 1 : i;
    }
  }
  return pos;
}

function computeMotionTarget(text, pos, key, count) {
  const n = text.length;
  let next = pos;
  const repeats = Math.max(1, count || 1);

  for (let step = 0; step < repeats; step++) {
    switch (key) {
      case "h":
      case "ArrowLeft": {
        const start = lineStartAt(text, next);
        if (next > start) next--;
        break;
      }
      case "l":
      case "ArrowRight": {
        const end = lineEndAt(text, next);
        if (next < end) next++;
        break;
      }
      case "j":
      case "ArrowDown": {
        const line = lineIndexAt(text, next);
        const col = next - lineStartAt(text, next);
        next = posForLineCol(text, line + 1, col);
        break;
      }
      case "k":
      case "ArrowUp": {
        const line = lineIndexAt(text, next);
        const col = next - lineStartAt(text, next);
        next = posForLineCol(text, Math.max(0, line - 1), col);
        break;
      }
      case "w":
        next = moveWordForward(text, next);
        break;
      case "b":
        next = moveWordBackward(text, next);
        break;
      case "e":
        next = moveWordEnd(text, next);
        break;
      case "0":
        next = lineStartAt(text, next);
        break;
      case "^":
        next = firstNonBlankOnLine(text, next);
        break;
      case "$":
        next = lineEndAt(text, next);
        break;
      case "{":
        next = moveParagraphBackward(text, next);
        break;
      case "}":
        next = moveParagraphForward(text, next);
        break;
      case "%":
        next = findMatchingBracket(text, next);
        break;
      case "G":
        if (count) {
          next = firstNonBlankOnLine(text, posForLineCol(text, count - 1, 0));
        } else {
          next = firstNonBlankOnLine(
            text,
            posForLineCol(text, text.split("\n").length - 1, 0),
          );
        }
        return next;
      default:
        return null;
    }
  }
  return Math.max(0, Math.min(n, next));
}

function indentLines(text, startPos, endPos, outdent = false) {
  const blockStart = lineStartAt(text, startPos);
  const blockEnd = lineEndAt(text, endPos);
  const block = text.slice(blockStart, blockEnd);
  const updated = block
    .split("\n")
    .map((line) => {
      if (!outdent) return "  " + line;
      const m = line.match(/^( {1,2}|\t)/);
      return m ? line.slice(m[1].length) : line;
    })
    .join("\n");
  return {
    text: text.slice(0, blockStart) + updated + text.slice(blockEnd),
    cursor: firstNonBlankOnLine(
      text.slice(0, blockStart) + updated + text.slice(blockEnd),
      blockStart,
    ),
  };
}

function visualSelectionRange(text, anchor, head, linewise) {
  const rawStart = Math.min(anchor, head);
  const rawEnd = Math.max(anchor, head);
  if (linewise) {
    const start = lineStartAt(text, rawStart);
    const endLineEnd = lineEndAt(text, rawEnd);
    const end = endLineEnd < text.length ? endLineEnd + 1 : endLineEnd;
    return { start, end };
  }
  const end = rawEnd < text.length ? rawEnd + 1 : rawEnd;
  return { start: rawStart, end };
}

/**
 * Process a single keydown event in Vim mode.
 * Returns { handled, text, selectionStart, selectionEnd, vim, command }
 */
export function handleVimKey({
  key,
  ctrlKey = false,
  metaKey = false,
  altKey = false,
  text,
  selectionStart,
  selectionEnd,
  vim,
}) {
  const nextVim = { ...vim };

  // Escape always returns to Normal mode and clears pending state.
  if (key === "Escape" || (ctrlKey && key === "[")) {
    const cursor =
      nextVim.mode === "insert" && selectionStart > lineStartAt(text, selectionStart)
        ? selectionStart - 1
        : selectionStart;
    nextVim.mode = "normal";
    nextVim.count = "";
    nextVim.operator = "";
    nextVim.pendingChar = "";
    return {
      handled: true,
      text,
      selectionStart: cursor,
      selectionEnd: cursor,
      vim: nextVim,
    };
  }

  // Insert mode: let standard typing work, except Ctrl+c / Escape handled above.
  if (nextVim.mode === "insert") {
    return { handled: false, text, selectionStart, selectionEnd, vim: nextVim };
  }

  // Ignore meta/alt shortcuts so browser/editor shortcuts (Cmd+B, Cmd+S, etc.) work.
  if (metaKey || altKey) {
    return { handled: false, text, selectionStart, selectionEnd, vim: nextVim };
  }

  // Ignore modifier-only keys.
  if (["Shift", "Control", "Alt", "Meta", "CapsLock"].includes(key)) {
    return { handled: false, text, selectionStart, selectionEnd, vim: nextVim };
  }

  // Ctrl commands in Normal mode.
  if (ctrlKey) {
    if (key.toLowerCase() === "r") {
      return {
        handled: true,
        text,
        selectionStart,
        selectionEnd,
        vim: nextVim,
        command: { type: "redo" },
      };
    }
    return { handled: false, text, selectionStart, selectionEnd, vim: nextVim };
  }

  const pos = selectionStart;
  const count = nextVim.count ? Number(nextVim.count) : 0;

  // Pending character for f/F/t/T/r.
  if (nextVim.pendingChar && key.length === 1) {
    const pending = nextVim.pendingChar;
    nextVim.pendingChar = "";
    nextVim.count = "";
    if (pending === "r") {
      if (pos < text.length && text[pos] !== "\n") {
        const updated = text.slice(0, pos) + key + text.slice(pos + 1);
        return {
          handled: true,
          text: updated,
          selectionStart: pos,
          selectionEnd: pos,
          vim: nextVim,
        };
      }
      return { handled: true, text, selectionStart: pos, selectionEnd: pos, vim: nextVim };
    }
    const target = findCharOnLine(text, pos, key, pending);
    if (nextVim.operator) {
      const op = nextVim.operator;
      nextVim.operator = "";
      const start = Math.min(pos, target);
      const end = Math.max(pos, target) + (target >= pos ? 1 : 0);
      nextVim.register = text.slice(start, end);
      nextVim.registerLinewise = false;
      if (op === "y") {
        return { handled: true, text, selectionStart: start, selectionEnd: start, vim: nextVim };
      }
      const updated = text.slice(0, start) + text.slice(end);
      if (op === "c") nextVim.mode = "insert";
      return { handled: true, text: updated, selectionStart: start, selectionEnd: start, vim: nextVim };
    }
    if (nextVim.mode === "visual" || nextVim.mode === "visual-line") {
      const range = visualSelectionRange(
        text,
        nextVim.visualAnchor,
        target,
        nextVim.mode === "visual-line",
      );
      return {
        handled: true,
        text,
        selectionStart: range.start,
        selectionEnd: range.end,
        vim: nextVim,
      };
    }
    return { handled: true, text, selectionStart: target, selectionEnd: target, vim: nextVim };
  }

  // Visual / Visual-Line mode.
  if (nextVim.mode === "visual" || nextVim.mode === "visual-line") {
    const linewise = nextVim.mode === "visual-line";
    const head = selectionStart === nextVim.visualAnchor ? selectionEnd - 1 : selectionStart;
    const currentHead = Math.max(0, Math.min(text.length, head));

    if (key === "v" && !linewise) {
      nextVim.mode = "normal";
      return { handled: true, text, selectionStart: currentHead, selectionEnd: currentHead, vim: nextVim };
    }
    if (key === "V" && linewise) {
      nextVim.mode = "normal";
      return { handled: true, text, selectionStart: currentHead, selectionEnd: currentHead, vim: nextVim };
    }
    if (["f", "F", "t", "T"].includes(key)) {
      nextVim.pendingChar = key;
      return { handled: true, text, selectionStart, selectionEnd, vim: nextVim };
    }
    if (["d", "x", "c", "y", ">", "<"].includes(key)) {
      const range = visualSelectionRange(text, nextVim.visualAnchor, currentHead, linewise);
      if (key === ">" || key === "<") {
        const res = indentLines(text, range.start, Math.max(range.start, range.end - 1), key === "<");
        nextVim.mode = "normal";
        return {
          handled: true,
          text: res.text,
          selectionStart: res.cursor,
          selectionEnd: res.cursor,
          vim: nextVim,
        };
      }
      nextVim.register = text.slice(range.start, range.end);
      nextVim.registerLinewise = linewise;
      nextVim.mode = "normal";
      if (key === "y") {
        return { handled: true, text, selectionStart: range.start, selectionEnd: range.start, vim: nextVim };
      }
      const updated = text.slice(0, range.start) + text.slice(range.end);
      if (key === "c") nextVim.mode = "insert";
      return {
        handled: true,
        text: updated,
        selectionStart: range.start,
        selectionEnd: range.start,
        vim: nextVim,
      };
    }

    const motionTarget = computeMotionTarget(text, currentHead, key, count);
    if (motionTarget !== null) {
      nextVim.count = "";
      const range = visualSelectionRange(text, nextVim.visualAnchor, motionTarget, linewise);
      return {
        handled: true,
        text,
        selectionStart: range.start,
        selectionEnd: range.end,
        vim: nextVim,
      };
    }
    return { handled: true, text, selectionStart, selectionEnd, vim: nextVim };
  }

  // Numeric prefix (1-9, or 0 if count already started).
  if (/^[1-9]$/.test(key) || (key === "0" && nextVim.count !== "")) {
    nextVim.count += key;
    return { handled: true, text, selectionStart: pos, selectionEnd: pos, vim: nextVim };
  }

  // Pending "g" (e.g. "gg").
  if (nextVim.operator === "g") {
    nextVim.operator = "";
    nextVim.count = "";
    if (key === "g") {
      const target = posForLineCol(text, Math.max(0, (count || 1) - 1), 0);
      return { handled: true, text, selectionStart: target, selectionEnd: target, vim: nextVim };
    }
    return { handled: true, text, selectionStart: pos, selectionEnd: pos, vim: nextVim };
  }

  // Pending operator: d, c, y, >, <.
  if (nextVim.operator) {
    const op = nextVim.operator;
    nextVim.operator = "";
    nextVim.count = "";

    if ((op === ">" && key === ">") || (op === "<" && key === "<")) {
      const startLine = lineIndexAt(text, pos);
      const endPos = posForLineCol(text, startLine + Math.max(1, count) - 1, 0);
      const res = indentLines(text, pos, endPos, op === "<");
      return { handled: true, text: res.text, selectionStart: res.cursor, selectionEnd: res.cursor, vim: nextVim };
    }

    if (key === op && ["d", "c", "y"].includes(op)) {
      const startLine = lineIndexAt(text, pos);
      const lines = text.split("\n");
      const nLines = Math.max(1, count || 1);
      const endLine = Math.min(lines.length - 1, startLine + nLines - 1);
      const start = posForLineCol(text, startLine, 0);
      const endLineEnd = lineEndAt(text, posForLineCol(text, endLine, 0));
      const end = endLineEnd < text.length ? endLineEnd + 1 : endLineEnd;
      nextVim.register =
        text.slice(start, end) + (endLineEnd === text.length ? "\n" : "");
      nextVim.registerLinewise = true;
      if (op === "y") {
        return { handled: true, text, selectionStart: pos, selectionEnd: pos, vim: nextVim };
      }
      if (op === "c") {
        const updated =
          text.slice(0, start) + text.slice(endLineEnd);
        nextVim.mode = "insert";
        return { handled: true, text: updated, selectionStart: start, selectionEnd: start, vim: nextVim };
      }
      let updated = text.slice(0, start) + text.slice(end);
      if (start > 0 && start === updated.length && updated.endsWith("\n")) {
        updated = updated.slice(0, -1);
      }
      const nextCursor = Math.min(start, updated.length);
      return {
        handled: true,
        text: updated,
        selectionStart: nextCursor,
        selectionEnd: nextCursor,
        vim: nextVim,
      };
    }

    if (["f", "F", "t", "T"].includes(key)) {
      nextVim.operator = op;
      nextVim.pendingChar = key;
      return { handled: true, text, selectionStart: pos, selectionEnd: pos, vim: nextVim };
    }

    const target = computeMotionTarget(text, pos, key, count || 1);
    if (target !== null) {
      let start = Math.min(pos, target);
      let end = Math.max(pos, target);
      if (key === "e" || key === "$") {
        end = Math.min(text.length, end + (key === "e" ? 1 : 0));
      }
      nextVim.register = text.slice(start, end);
      nextVim.registerLinewise = false;
      if (op === "y") {
        return { handled: true, text, selectionStart: start, selectionEnd: start, vim: nextVim };
      }
      const updated = text.slice(0, start) + text.slice(end);
      if (op === "c") nextVim.mode = "insert";
      return { handled: true, text: updated, selectionStart: start, selectionEnd: start, vim: nextVim };
    }

    return { handled: true, text, selectionStart: pos, selectionEnd: pos, vim: nextVim };
  }

  // Normal mode single keys.
  nextVim.count = "";
  switch (key) {
    case "i":
      nextVim.mode = "insert";
      return { handled: true, text, selectionStart: pos, selectionEnd: pos, vim: nextVim };
    case "I": {
      const target = firstNonBlankOnLine(text, pos);
      nextVim.mode = "insert";
      return { handled: true, text, selectionStart: target, selectionEnd: target, vim: nextVim };
    }
    case "a": {
      const end = lineEndAt(text, pos);
      const target = pos < end ? pos + 1 : pos;
      nextVim.mode = "insert";
      return { handled: true, text, selectionStart: target, selectionEnd: target, vim: nextVim };
    }
    case "A": {
      const target = lineEndAt(text, pos);
      nextVim.mode = "insert";
      return { handled: true, text, selectionStart: target, selectionEnd: target, vim: nextVim };
    }
    case "o": {
      const end = lineEndAt(text, pos);
      const updated = text.slice(0, end) + "\n" + text.slice(end);
      nextVim.mode = "insert";
      return { handled: true, text: updated, selectionStart: end + 1, selectionEnd: end + 1, vim: nextVim };
    }
    case "O": {
      const start = lineStartAt(text, pos);
      const updated = text.slice(0, start) + "\n" + text.slice(start);
      nextVim.mode = "insert";
      return { handled: true, text: updated, selectionStart: start, selectionEnd: start, vim: nextVim };
    }
    case "v":
      nextVim.mode = "visual";
      nextVim.visualAnchor = pos;
      return {
        handled: true,
        text,
        selectionStart: pos,
        selectionEnd: pos < text.length ? pos + 1 : pos,
        vim: nextVim,
      };
    case "V": {
      nextVim.mode = "visual-line";
      nextVim.visualAnchor = pos;
      const range = visualSelectionRange(text, pos, pos, true);
      return {
        handled: true,
        text,
        selectionStart: range.start,
        selectionEnd: range.end,
        vim: nextVim,
      };
    }
    case "d":
    case "c":
    case "y":
    case ">":
    case "<":
    case "g":
      nextVim.operator = key;
      nextVim.count = count ? String(count) : "";
      return { handled: true, text, selectionStart: pos, selectionEnd: pos, vim: nextVim };
    case "f":
    case "F":
    case "t":
    case "T":
    case "r":
      nextVim.pendingChar = key;
      return { handled: true, text, selectionStart: pos, selectionEnd: pos, vim: nextVim };
    case "x": {
      const nDel = Math.max(1, count || 1);
      const end = Math.min(lineEndAt(text, pos), pos + nDel);
      if (end > pos) {
        nextVim.register = text.slice(pos, end);
        nextVim.registerLinewise = false;
        const updated = text.slice(0, pos) + text.slice(end);
        return { handled: true, text: updated, selectionStart: pos, selectionEnd: pos, vim: nextVim };
      }
      return { handled: true, text, selectionStart: pos, selectionEnd: pos, vim: nextVim };
    }
    case "X": {
      const start = lineStartAt(text, pos);
      if (pos > start) {
        nextVim.register = text[pos - 1];
        nextVim.registerLinewise = false;
        const updated = text.slice(0, pos - 1) + text.slice(pos);
        return { handled: true, text: updated, selectionStart: pos - 1, selectionEnd: pos - 1, vim: nextVim };
      }
      return { handled: true, text, selectionStart: pos, selectionEnd: pos, vim: nextVim };
    }
    case "D": {
      const end = lineEndAt(text, pos);
      nextVim.register = text.slice(pos, end);
      nextVim.registerLinewise = false;
      const updated = text.slice(0, pos) + text.slice(end);
      return { handled: true, text: updated, selectionStart: pos, selectionEnd: pos, vim: nextVim };
    }
    case "C": {
      const end = lineEndAt(text, pos);
      nextVim.register = text.slice(pos, end);
      nextVim.registerLinewise = false;
      nextVim.mode = "insert";
      const updated = text.slice(0, pos) + text.slice(end);
      return { handled: true, text: updated, selectionStart: pos, selectionEnd: pos, vim: nextVim };
    }
    case "p":
    case "P": {
      if (!nextVim.register) {
        return { handled: true, text, selectionStart: pos, selectionEnd: pos, vim: nextVim };
      }
      if (nextVim.registerLinewise) {
        const lineContent = nextVim.register.endsWith("\n")
          ? nextVim.register.slice(0, -1)
          : nextVim.register;
        if (key === "p") {
          const end = lineEndAt(text, pos);
          const updated = text.slice(0, end) + "\n" + lineContent + text.slice(end);
          const cursor = firstNonBlankOnLine(updated, end + 1);
          return { handled: true, text: updated, selectionStart: cursor, selectionEnd: cursor, vim: nextVim };
        }
        const start = lineStartAt(text, pos);
        const updated = text.slice(0, start) + lineContent + "\n" + text.slice(start);
        const cursor = firstNonBlankOnLine(updated, start);
        return { handled: true, text: updated, selectionStart: cursor, selectionEnd: cursor, vim: nextVim };
      }
      const insertAt = key === "p" && pos < lineEndAt(text, pos) ? pos + 1 : pos;
      const updated = text.slice(0, insertAt) + nextVim.register + text.slice(insertAt);
      const cursor = insertAt + Math.max(0, nextVim.register.length - 1);
      return { handled: true, text: updated, selectionStart: cursor, selectionEnd: cursor, vim: nextVim };
    }
    case "J": {
      const end = lineEndAt(text, pos);
      if (end < text.length) {
        const nextLineStart = end + 1;
        let trimmed = nextLineStart;
        while (trimmed < text.length && (text[trimmed] === " " || text[trimmed] === "\t")) {
          trimmed++;
        }
        const updated = text.slice(0, end) + " " + text.slice(trimmed);
        return { handled: true, text: updated, selectionStart: end, selectionEnd: end, vim: nextVim };
      }
      return { handled: true, text, selectionStart: pos, selectionEnd: pos, vim: nextVim };
    }
    case "~": {
      if (pos < text.length && text[pos] !== "\n") {
        const ch = text[pos];
        const toggled = ch === ch.toLowerCase() ? ch.toUpperCase() : ch.toLowerCase();
        const updated = text.slice(0, pos) + toggled + text.slice(pos + 1);
        const nextPos = pos + 1 < lineEndAt(updated, pos) ? pos + 1 : pos;
        return { handled: true, text: updated, selectionStart: nextPos, selectionEnd: nextPos, vim: nextVim };
      }
      return { handled: true, text, selectionStart: pos, selectionEnd: pos, vim: nextVim };
    }
    case "u":
      return {
        handled: true,
        text,
        selectionStart: pos,
        selectionEnd: pos,
        vim: nextVim,
        command: { type: "undo" },
      };
    case ":":
      return {
        handled: true,
        text,
        selectionStart: pos,
        selectionEnd: pos,
        vim: nextVim,
        command: { type: "prompt", kind: "ex" },
      };
    case "/":
      return {
        handled: true,
        text,
        selectionStart: pos,
        selectionEnd: pos,
        vim: nextVim,
        command: { type: "prompt", kind: "search" },
      };
    case "n":
      return {
        handled: true,
        text,
        selectionStart: pos,
        selectionEnd: pos,
        vim: nextVim,
        command: { type: "search-next", reverse: false },
      };
    case "N":
      return {
        handled: true,
        text,
        selectionStart: pos,
        selectionEnd: pos,
        vim: nextVim,
        command: { type: "search-next", reverse: true },
      };
    default: {
      const target = computeMotionTarget(text, pos, key, count || 1);
      if (target !== null) {
        return { handled: true, text, selectionStart: target, selectionEnd: target, vim: nextVim };
      }
      // Consume unrecognized printable keys in Normal mode so they don't type into the textarea.
      if (key.length === 1) {
        return { handled: true, text, selectionStart: pos, selectionEnd: pos, vim: nextVim };
      }
      return { handled: false, text, selectionStart: pos, selectionEnd: pos, vim: nextVim };
    }
  }
}
