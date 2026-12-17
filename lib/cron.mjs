// Local clock. Supports wildcards, steps, numeric fields and comma-separated values.
export function matchesCron(expression, date) {
  const fields = expression.trim().split(/\s+/);
  const values = [
    date.getMinutes(),
    date.getHours(),
    date.getDate(),
    date.getMonth() + 1,
    date.getDay(),
  ];
  return (
    fields.length === 5 &&
    fields.every((field, i) =>
      field.split(",").some((part) => {
        if (part === "*") return true;
        if (/^\*\/\d+$/.test(part))
          return (
            (values[i] - (i === 2 || i === 3 ? 1 : 0)) %
              Number(part.slice(2)) ===
            0
          );
        return /^\d+$/.test(part) && values[i] === Number(part);
      }),
    )
  );
}
export function schedule(jobs) {
  let minute = -1;
  function check() {
    const now = new Date(),
      current = Math.floor(now.getTime() / 60000);
    if (current === minute) return;
    const catchUp = current > minute + 1;
    minute = current;
    for (const { cron, run } of jobs)
      if (catchUp || matchesCron(cron, now)) {
        Promise.resolve()
          .then(() => run(catchUp))
          .catch(() => console.error("Scheduled update failed"));
      }
  }
  check();
  return setInterval(check, 10000);
}
