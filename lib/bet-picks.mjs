const problems = [
  "Two Sum",
  "Valid Parentheses",
  "Merge Two Sorted Lists",
  "Best Time to Buy and Sell Stock",
  "Valid Palindrome",
  "Invert Binary Tree",
  "Valid Anagram",
  "Binary Search",
  "Flood Fill",
  "Linked List Cycle",
  "Maximum Depth of Binary Tree",
  "Climbing Stairs",
  "Reverse Linked List",
  "Contains Duplicate",
  "Move Zeroes",
  "Single Number",
  "Missing Number",
  "Counting Bits",
  "Plus One",
  "Longest Common Prefix",
  "Group Anagrams",
  "Product of Array Except Self",
  "Top K Frequent Elements",
  "Longest Consecutive Sequence",
  "Container With Most Water",
  "3Sum",
  "Longest Substring Without Repeating Characters",
  "Search in Rotated Sorted Array",
  "Daily Temperatures",
  "Number of Islands",
  "Course Schedule",
  "Coin Change",
  "House Robber",
  "Merge Intervals",
  "Maximum Subarray",
  "Generate Parentheses",
  "Subsets",
  "Permutations",
  "Word Break",
  "Rotting Oranges",
];

// Keep the archive fixed so the same bet and date always resolve to the same
// contest. Store a short preset ID instead of copying every URL into each bet.
const contestPreset = "leetcode:virtual-contests:v1";
function contests(series, first, last) {
  return Array.from({ length: last - first + 1 }, (_, index) => {
    const number = first + index;
    return {
      label: `${series} Contest ${number}`,
      url: `https://leetcode.com/contest/${series.toLowerCase()}-contest-${number}/`,
    };
  });
}
const archive = [
  ...contests("Weekly", 301, 500),
  ...contests("Biweekly", 81, 180),
];

export const pickPresets = [
  {
    name: "LeetCode",
    hint: `One of ${problems.length} problems per to-do. The list repeats after a full rotation.`,
    list: problems
      .map(
        (name) =>
          name +
          " https://leetcode.com/problems/" +
          name.toLowerCase().replaceAll(" ", "-") +
          "/",
      )
      .join("\n"),
  },
  {
    name: "LeetCode VC",
    list: contestPreset,
    hint: `Pick from ${archive.length} past contests without repeats. Open the contest on LeetCode and choose Virtual to start.`,
  },
];

export function parsePicks(list) {
  if (list === contestPreset) return archive.slice();
  if (typeof list !== "string" || list.length > 50000)
    throw Error("Invalid pick list");
  const lines = new Set(
    list
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean),
  );
  if (lines.size < 2 || lines.size > 300)
    throw Error("Provide 2 to 300 different choices");
  return Array.from(lines, (line) => {
    const link = line.match(/(?:^|\s)(https?:\/\/\S*)$/i)?.[1];
    let label = line;
    let url;
    if (link) {
      const target = new URL(link);
      if (target.protocol !== "https:" || target.username || target.password)
        throw Error("Invalid link");
      label = line.slice(0, -link.length).trim() || target.hostname;
      url = target.href;
    }
    if (label.length > 200) throw Error("Choice too long");
    return url ? { label, url } : { label };
  });
}

// The randomly assigned bet ID seeds a shuffle shared by the server and the
// week preview. Calendar days count equally across daylight-saving changes.
export function pickFor(bet, date) {
  if (!bet.pickList) return;
  const picks = parsePicks(bet.pickList);
  let seed = 2166136261;
  for (const char of bet.id)
    seed = Math.imul(seed ^ char.charCodeAt(0), 16777619);
  for (let i = picks.length - 1; i > 0; i--) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    const j = Math.floor((seed / 4294967296) * (i + 1));
    [picks[i], picks[j]] = [picks[j], picks[i]];
  }
  const period = bet.repeat === "Weekly" ? 7 : 1;
  const index = Math.floor(Date.parse(date) / 86400000 / period);
  return picks[((index % picks.length) + picks.length) % picks.length];
}

export function betDetails(bet, date) {
  const pick = pickFor(bet, date);
  return pick
    ? { title: bet.title + " · " + pick.label, pick }
    : { title: bet.title };
}
