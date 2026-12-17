"""Read only the selected WebAdvisor timetable and CourseLink outline links."""
import json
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
COURSE = re.compile(r"\b([A-Z]{2,5})\s*\*?\s*(\d{4})\s*[*-]\s*([A-Z0-9]{2,6})\b", re.I)
TERM = re.compile(r"\b(Fall|Winter|Summer)\s+(20\d\d)\b|\b([FWS])(\d\d)\b", re.I)
LAB = re.compile(r"\b(?:lab(?:oratory)?|tutorial|seminar|practicum|IP\s*labs?)\b", re.I)
DAYS = re.compile(r"\b(?:Mon(?:day)?|Tue(?:sday)?|Wed(?:nesday)?|Thu(?:rsday)?|Fri(?:day)?|Sat(?:urday)?|Sun(?:day)?|M|T|W|Th|F)\b", re.I)
TIME = re.compile(r"\b(?:[01]?\d|2[0-3]):[0-5]\d\s*(?:AM|PM)?", re.I)


def registered(blocks, heading):
    # No raw timetable, names, student numbers or account pages leave this process.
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
        # Only attach a meeting when its own row says lab/tutorial.
        for line in block.splitlines():
            match, weekday, clock = LAB.search(line), DAYS.search(line), TIME.search(line)
            if match and weekday and clock:
                meeting = " ".join([match.group(), weekday.group(), clock.group().strip()])
                if meeting not in row["labs"]:
                    row["labs"].append(meeting)
    return list(found.values())


def timetable(page, interactive, terms):
    response = page.goto(ADVISOR + "/Student/Planning/DegreePlans", wait_until="domcontentloaded")
    if interactive and response and response.status >= 400:
        page.goto(ADVISOR + "/Student", wait_until="domcontentloaded")
    deadline = time.monotonic() + (240 if interactive else 12)
    while time.monotonic() < deadline:
        if page.is_closed():
            return []
        if page.url.lower().startswith(ADVISOR + "/student/planning/"):
            try:
                data = page.evaluate(r"""() => {
                  const visible = el=>el.getClientRects().length>0;
                  const cards = new Set();
                  for(const el of document.querySelectorAll('span,div,p,td,strong')){
                    if(!visible(el)|| !/^Registered\b/i.test(el.innerText.trim())||el.innerText.length>100)continue;
                    for(let n=el;n&&n!==document.body;n=n.parentElement){
                      if(n.innerText.length>2400)break;
                      if(/[A-Z]{2,5}\s*\*?\s*\d{4}\s*[*-]\s*[A-Z0-9]{2,6}\b/i.test(n.innerText)){
                        cards.add(n.innerText);
                        // A meeting row may be a sibling of the registration header.
                        const parent=n.parentElement;
                        if(parent&&parent.innerText.length<2400&&/\b(lab|laboratory|tutorial)\b/i.test(parent.innerText))cards.add(parent.innerText);
                        break;
                      }
                    }
                  }
                  const heads=Array.from(document.querySelectorAll('h1,h2,h3,h4,select, [aria-live], [class*="term-name"], [class*="term-title"]')).filter(visible).map(el=>el.selectedOptions?.[0]?.text || el.innerText).filter(s=>s.length<90);
                  return {heading:heads.join(' '),blocks:[...cards],choice:window.__continuumTerm};
                }""")
                rows = registered(data["blocks"], data["heading"])
                if not interactive and rows and rows[0]["term"] in terms:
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
                      panel.textContent=rows.length?'Continuum · '+rows[0].term+' · '+rows.map(r=>r.course+'*'+r.section).join(', '):'Continuum · Select your schedule term. Waiting for registered sections…';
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
    links = []
    for frame in page.frames:
        if not allowed(frame.url):
            continue
        # Playwright's locators pierce open D2L navigation shadow roots.
        for link in frame.locator("[href]:not(link),iframe[src],embed[src],object[data]").evaluate_all(
                """els=>els.map(e=>({href:e.getAttribute('href')||e.src||e.data||'',label:[e.innerText,e.textContent,e.title,e.getAttribute('aria-label'),e.getAttribute('text'),e.getAttribute('label')].join(' ')}))"""):
            href = urljoin(frame.url, link["href"] or "")
            if allowed(href) and (OUTLINE.search(link["label"]+" "+unquote(href).replace("_"," ").replace("-"," ")) or
                                  nested and re.search(r"\.pdf\b|download (?:pdf|outline)", href+" "+link["label"], re.I)):
                if href not in links:
                    links.append(href)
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
