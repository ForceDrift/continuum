"""Read only the selected WebAdvisor timetable and CourseLink outline links."""
import json
from datetime import datetime
import re
import sys
import time
from pathlib import Path
from urllib.parse import unquote, urljoin, urlsplit

from brightside_mcp.extract import extract_bytes
from playwright.sync_api import sync_playwright, Error as BrowserError

ADVISOR = "https://colleague-ss.uoguelph.ca"
COURSELINK = "https://courselink.uoguelph.ca"
OUTLINE = re.compile(r"\b(?:course\s*outline[s]?|syllab(?:us|i)|course\s*syllabus)\b", re.I)
COURSE = re.compile(r"\b([A-Z]{2,5})\s*\*?\s*(\d{4})\s*[*-]\s*([A-Z0-9]{1,6})\b", re.I)
TERM = re.compile(r"\b(Fall|Winter|Summer)\s+(20\d\d)\b|\b([FWS])(\d\d)\b", re.I)
LAB = re.compile(r"\b(?:labs?|laboratory|IP[ -]*labs?)\b", re.I)
DAYS = re.compile(r"\b(?:Mon(?:day)?|Tue(?:sday)?|Wed(?:nesday)?|Thu(?:rsday)?|Fri(?:day)?|Sat(?:urday)?|Sun(?:day)?|M|T|W|Th|R|F)\b", re.I)
TIME = re.compile(r"\b(?:[01]?\d|2[0-3]):[0-5]\d\s*(?:AM|PM)?", re.I)


DATE = re.compile(r"\b(?:20\d\d[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]20\d\d|[A-Za-z]{3,9} \d{1,2},? 20\d\d|\d{1,2} [A-Za-z]{3,9} 20\d\d)\b")
MEETING = re.compile(r"\b(?:labs?|laboratory|IP[ -]*labs?|lecture|lec|tutorial|seminar|practicum|exam)\b", re.I)
WEEKDAYS = (("sun",), ("mon","m"), ("tue","t"), ("wed","w"), ("thu","th","r"), ("fri","f"), ("sat",))


def date_range(text, term):
    dates = DATE.findall(text)
    if len(dates) != 2:
        return {}
    start, end = {"F": (8, 12), "W": (1, 5), "S": (4, 9)}[term[0]]
    options = set()
    for fmt in ("%Y-%m-%d", "%m-%d-%Y", "%d-%m-%Y", "%b %d %Y", "%B %d %Y", "%d %b %Y", "%d %B %Y"):
        try:
            a, b = [datetime.strptime(d.replace("/", "-").replace(",", ""), fmt).date() for d in dates]
        except ValueError:
            continue
        if a.year == b.year == 2000 + int(term[1:]) and start <= a.month <= b.month <= end and a <= b:
            options.add((a.isoformat(), b.isoformat()))
    if len(options) != 1:
        return {}
    first, last = options.pop()
    return {"from": first, "until": last}


def lab_meetings(block, term):
    # Keep the time paired with its meeting type, even across table cells.
    common = date_range(block, term)
    labels = list(MEETING.finditer(block))
    if not labels:
        return
    # Some views put each meeting type after its time. Others render the
    # Times and Locations columns separately, with one type per time range.
    time_rows = [line for line in block.splitlines() if DAYS.search(line) and TIME.search(line)]
    trailing = bool(TIME.search(block[:labels[0].start()]))
    columns = trailing and len(time_rows) == len(labels) and len(time_rows) > 1 and not TIME.search(block[labels[0].end():])
    if columns:
        ranges = [date_range(line, term) for line in block.splitlines()]
        dates = [r for r in ranges if r]
        if dates and all(r == dates[0] for r in dates):
            common = dates[0]
    for i, label in enumerate(labels):
        if not LAB.fullmatch(label.group()):
            continue
        if columns:
            line = time_rows[i]
        elif trailing:
            line = block[labels[i-1].end() if i else 0:label.start()]
        else:
            line = block[label.end():labels[i+1].start() if i+1 < len(labels) else None]
        if re.search(r"\b(?:remote|online|virtual|asynchronous)\b", line, re.I):
            continue
        clocks = TIME.findall(line)
        days = DAYS.findall(line.split(":")[0])
        if not clocks or len(clocks)>2 or not days:
            continue
        times = []
        for clock in clocks[:2]:
            value = clock.strip().upper().replace(" ", "")
            try:
                times.append(datetime.strptime(value, "%I:%M%p" if value.endswith("M") else "%H:%M").strftime("%H:%M"))
            except ValueError:
                break
        if not times:
            continue
        slot = {"start": times[0], **(date_range(line, term) or common)}
        if len(times) == 2 and times[1] > times[0]:
            slot["end"] = times[1]
        room = re.search(r"\b(?:Room|Location)[: ]+([^\n\t]{1,80})|\b([A-Z]{2,6}[- ]\d{2,4}[A-Z]?)\b", line)
        if room:
            slot["room"] = (room[1] or room[2]).strip()
        for day in days:
            index = next((i for i, names in enumerate(WEEKDAYS) if day[:3].lower() in names), None)
            if index is not None:
                yield " ".join([label.group(), day, clocks[0].strip()]), dict(slot, weekday=index)


def registered(blocks, heading):
    # No raw timetable, names, student numbers or account pages leave this process.
    if not TERM.search(heading):
        heading = re.sub(r"\b(20\d\d)\s+(Fall|Winter|Summer)\b",r"\2 \1",heading,flags=re.I)
    terms = {(a[:1] or c).upper() + (b[-2:] or d) for a, b, c, d in TERM.findall(heading)}
    if len(terms) != 1:
        return []
    found = {}
    for block in blocks:
        if not re.search(r"\bRegistered\b", block, re.I) or re.search(
                r"\b(?:not registered|unregistered|dropped|waitlisted|planned)\b", block, re.I):
            continue
        codes = set(COURSE.findall(block.upper()))
        if len(codes) != 1:
            continue
        dept, number, section = codes.pop()
        key = (dept + number, section)
        row = found.setdefault(key, dict(course=key[0], section=section,
                                         term=next(iter(terms)), labs=[]))
        for meeting, slot in lab_meetings(block, row["term"]):
            if meeting not in row["labs"]:
                row["labs"].append(meeting)
            slots = row.setdefault("meetings", [])
            same = [m for m in slots if (m["weekday"], m["start"]) == (slot["weekday"], slot["start"])]
            if same and "from" not in slot:
                continue
            for m in same:
                if "from" not in m:
                    slots.remove(m)
            if slot not in slots:
                slots.append(slot)
    return list(found.values())


def timetable(page, interactive, terms):
    try:
        response = page.goto(ADVISOR + "/Student/Planning/DegreePlans", wait_until="domcontentloaded")
    except BrowserError:
        response = None
    if interactive and (not response or response.status >= 400):
        page.goto(ADVISOR + "/Student", wait_until="domcontentloaded")
    deadline = time.monotonic() + (240 if interactive else 12)
    while time.monotonic() < deadline:
        if page.is_closed():
            return []
        url = urlsplit(page.url)
        if (url.scheme == "https" and url.netloc == urlsplit(ADVISOR).netloc
                and url.path.lower().startswith("/student") and "/account/" not in url.path.lower()):
            try:
                data = page.evaluate(r"""() => {
                  const visible = el=>el.getClientRects().length>0;
                  const cards = new Set();
                  for(const el of document.querySelectorAll('span,div,p,td,strong,li,tr,b')){
                    if(!visible(el)||el.closest('#continuum-timetable')||el.innerText.length>2400|| !/\bRegistered\b/i.test(el.innerText))continue;
                    for(let n=el;n&&n!==document.body;n=n.parentElement){
                      if(n.innerText.length>2400)break;
                      if(/[A-Z]{2,5}\s*\*?\s*\d{4}\s*[*-]\s*[A-Z0-9]{1,6}\b/i.test(n.innerText)){
                        cards.add(n.innerText);
                        for(let p=n.parentElement;p&&p.innerText.length<=5000;p=p.parentElement){
                          if(/\b(labs?|laboratory|ip[ -]?lab)\b/i.test(p.innerText))cards.add(p.innerText);
                        }
                        break;
                      }
                    }
                  }
                  const heads=Array.from(document.querySelectorAll('h1,h2,h3,h4,h5,select,[aria-live],[class*="term-name"],[class*="term-title"],[data-bind*="termName"],[class*="term-header"]')).filter(visible).map(el=>el.selectedOptions?.[0]?.text || el.innerText).filter(s=>s.length<90);
                  return {heading:heads.join(' '),blocks:[...cards],choice:window.__continuumTerm};
                }""")
                rows = registered(data["blocks"], data["heading"])
                if not interactive and rows and rows[0]["term"] in terms and (any(r["labs"] for r in rows) or deadline - time.monotonic() < 2):
                    return rows
                if data.get("choice") == "skip":
                    return None
                if interactive and rows and data.get("choice") == rows[0]["term"]:
                    return rows
                if interactive:
                    page.evaluate("""rows=>{
                      const current = document.querySelector('#continuum-timetable');
                      if(current?.dataset.rows===JSON.stringify(rows))return;
                      current?.remove();
                      const panel=document.createElement('div');
                      panel.id='continuum-timetable';
                      panel.dataset.rows=JSON.stringify(rows);
                      panel.style.cssText='position:fixed;z-index:2147483647;bottom:24px;right:24px;background:white;color:#131313;font:14px system-ui;padding:16px;border:1px solid #ccc;border-radius:12px;box-shadow:0 3px 20px #0002;max-width:360px';
                      panel.textContent=rows.length?'Continuum · '+rows[0].term+' · '+rows.map(r=>r.course+'*'+r.section+(r.labs.length?' ('+r.labs.join(', ')+')':'')).join(', '):'Continuum · Open Student Planning → Plan, Schedule, Register & Drop. Select your term and expand the meeting details.';
                      const add=(text,choice)=>{const b=document.createElement('button');b.type='button';b.textContent=text;b.style.cssText='display:block;margin-top:10px;border:0;padding:8px 12px;border-radius:6px;color:white;background:#222;cursor:pointer';b.onclick=()=>window.__continuumTerm=choice;panel.append(b)};
                      if(rows.length)add('Use this timetable',rows[0].term);
                      add('Skip timetable','skip');
                      document.body.append(panel);
                    }""", rows)
            except BrowserError:
                pass
        page.wait_for_timeout(1200)
    return []


def allowed(url):
    try:
        u = urlsplit(url)
        if u.port not in (None, 443):
            return False
    except ValueError:
        return False
    return (u.scheme == "https" and not u.username and
            not u.password and (u.hostname or "").endswith((".uoguelph.ca", ".courseleaf.com"))
            and u.hostname != "colleague-ss.uoguelph.ca"
            and not re.search(r"token|password|session", u.query, re.I)
            and not re.search(r"login|logout|signout|/account/|/auth/|/saml|/oauth|/dropbox/|/quizzes/", u.path, re.I))


def outline_links(page, nested=False):
    links, pdfs = [], []
    for frame in page.frames:
        if not allowed(frame.url):
            continue
        # Playwright's locators pierce open D2L navigation shadow roots.
        for link in frame.locator("[href]:not(link),iframe[src],embed[src],object[data]").evaluate_all(
                """els=>els.map(e=>({href:e.getAttribute('href')||e.src||e.data||'',label:[e.innerText,e.textContent,e.title,e.getAttribute('aria-label'),e.getAttribute('text'),e.getAttribute('label')].join(' ')}))"""):
            href = urljoin(frame.url, link["href"] or "")
            if not allowed(href):
                continue
            label = link["label"] + " " + unquote(href).replace("_", " ").replace("-", " ")
            if OUTLINE.search(label) or (nested and re.search(r"download (?:pdf|outline)", label, re.I)):
                if href not in links:
                    links.append(href)
            elif nested and re.search(r"\.pdf\b", href, re.I) and href not in pdfs:
                pdfs.append(href)
    # An outline viewer may embed one unnamed PDF. Never follow a whole
    # collection of unrelated PDFs from an outline's reference list.
    if not links and len(pdfs) == 1:
        links.extend(pdfs)
    return links[:4]


def read_page(context, url):
    # Fetch PDF bytes in memory. Redirects are checked before following them.
    for _ in range(5):
        if not allowed(url):
            return "", []
        response = context.request.get(url, max_redirects=0, timeout=15000)
        try:
            if 300 <= response.status < 400 and response.headers.get("location"):
                url = urljoin(url, response.headers["location"])
                continue
            if not response.ok or int(response.headers.get("content-length", 0)) > 16000000:
                return "", []
            if ("pdf" in response.headers.get("content-type", "").lower()
                    or "octet-stream" in response.headers.get("content-type", "")
                    or urlsplit(url).path.lower().endswith(".pdf")):
                payload = response.body()
                if payload.startswith(b"%PDF-") and len(payload) <= 16000000:
                    text = extract_bytes(payload, "outline.pdf").get("text", "")
                    if re.sub(r"--- Page \d+ ---", "", text).strip():
                        return text, []
                return "", []
            break
        finally:
            response.dispose()
    else:
        return "", []
    tab = context.new_page()
    try:
        tab.goto(url, wait_until="domcontentloaded")
        tab.wait_for_timeout(1400)
        if not allowed(tab.url):
            return "", []
        parts = []
        for frame in tab.frames:
            if not allowed(frame.url):
                continue
            main = frame.locator("main,[role=main],article").first
            content = main if main.count() else frame.locator("body")
            if frame.locator('input[type=password]').count():
                continue
            text = content.inner_text(timeout=3000)
            if re.search(r"\b(?:assignments?|lab[s]?|IP\s*lab[s]?|zybooks?|grading|assessment|learning outcomes|midterm|exams?|deadlines?)\b", text, re.I):
                parts.append(text)
        return "\n".join(parts), outline_links(tab, True)
    finally:
        tab.close()


def scan(context, course):
    page = context.new_page()
    home = COURSELINK + "/d2l/home/" + course["id"]
    try:
        page.goto(home, wait_until="domcontentloaded")
        try:
            page.get_by_text(OUTLINE).first.wait_for(state="attached",timeout=4000)
        except BrowserError:
            pass
        links = outline_links(page) if page.url.startswith(COURSELINK+"/") else []
        links.extend(link for link in course["links"] if allowed(link))
        seen, parts = set(), []
        while links and len(seen)<6:
            link = links.pop(0)
            if link in seen or link == home:
                continue
            seen.add(link)
            try:
                text, more = read_page(context, link)
                if text and text not in parts:
                    parts.append(text)
                links.extend(more)
            except Exception:
                continue
        return "\n".join(parts)[:240000]
    finally:
        page.close()


def main(data):
    interactive = data["interactive"]
    result = {"sections": [], "outlines": {}}
    profile = Path.cwd() / "course-pages"
    profile.mkdir(mode=0o700, exist_ok=True)
    with sync_playwright() as p:
        context = p.chromium.launch_persistent_context(str(profile),headless=not interactive,
            accept_downloads=False,service_workers="block")
        context.set_default_timeout(20000)
        try:
            page = context.pages[0] if context.pages else context.new_page()
            try:
                if interactive or data.get("terms"):
                    selected = timetable(page, interactive, data.get("terms", []))
                    result["skipped"] = selected is None
                    result["sections"] = selected or []
            except BrowserError:
                pass
            if page.is_closed():
                page = context.new_page()
            try:
                page.goto(COURSELINK+"/d2l/home",wait_until="domcontentloaded")
                page.wait_for_url(COURSELINK+"/d2l/home**",timeout=180000 if interactive else 12000)
                for course in data["courses"]:
                    try:
                        text = scan(context,course)
                        if text:
                            result["outlines"][course["id"]] = text
                    except BrowserError:
                        continue
            except BrowserError:
                pass
        finally:
            context.close()
    return result


if __name__ == "__main__":
    print(json.dumps(main(json.load(sys.stdin)),ensure_ascii=False))
