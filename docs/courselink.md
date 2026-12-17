# CourseLink

1. In **Settings → Course agent**, choose OpenAI, Anthropic, Gemini or OpenRouter. Enter a model ID that supports JSON output and your API key. Add your lab section, such as `CIS*1300 section 0102`, if your outline lists several groups.
2. In **Academics → Assignments → Connect CourseLink**, choose **Set up and sign in**. The first run uses Python 3 and Git to install [Brightside](https://github.com/hamza-paracha/brightside) and Chromium. Complete university sign-in and MFA in the browser. Brightside selects current courses.
3. Open **CourseLink** in Assignments to review the last import by course. Use **Refresh course list** after changing enrolment. If the university expires your session, choose **Sign in again**.

## Course outlines and WebAdvisor

1. In **Settings → Manage CourseLink**, select **Scan course pages**. This opens a separate local Chromium profile.
2. Sign in to WebAdvisor. If needed, open **Student Planning → Plan & Schedule**. Select the term, review the detected sections, then choose **Use this timetable**. Repeat for another term with **Update timetable**. **Skip timetable** continues to CourseLink. You can also enter a section manually in **Course agent**.
3. Sign in to CourseLink if prompted. After the scan, expand the registered sections and last import in **Manage CourseLink**. With a saved agent, the daily sync checks the outline pages and tries to refresh saved sections when WebAdvisor shows a matching term. Reopen **Update timetable** if your session expires or you change sections.

Continuum matches registered sections by course code and term. A matching timetable takes precedence over manual input. If the page layout hides a section or lab meeting, check it manually. The agent uses the outline for the date range and exceptions. A matching WebAdvisor lab start time can fill in missing attendance times. The timetable alone never creates a weekly series.

The scanner follows supported HTTPS outline links on University of Guelph and CourseLeaf subdomains. Text PDFs and HTML work best. Image-only pages, locked files, external tools and custom navigation can leave gaps. The agent can find zyBooks deadlines in course materials without signing into zyBooks.

**Stop scans** clears saved timetable matches and stops the extra browser scans. Brightside imports continue. Existing assignments and the separate browser profile in `.data/brightside/course-pages` remain on this Mac. The provider receives selected course material and matching section and meeting details. It does not receive your WebAdvisor page or sign-in credentials.

## What appears

CourseLink dates appear in Assignments and To-dos. The optional agent reads selected materials for additional work like in-person labs or Sunday zyBooks deadlines. Each occurrence gets its own checkbox. **Verify** marks entries with inferred details. Open them to check the source quote and correct dates, times, or locations. Recurring schedules need stated bounds. External sites, inaccessible files and scanned pages may leave gaps.

**Calendar only** uses a private subscription link and skips document analysis.

## Daily sync

Continuum imports Brightside’s local catalog daily at 6 AM local time. It catches up on startup or wake. Enable **Sync while Continuum is closed** for a macOS login agent that can run while you're signed in and the app is closed. Disable it before moving the project. **Sync now** imports the available catalog, which can lag behind CourseLink while Brightside scans.

## Privacy

Brightside keeps its browser session and downloaded files under `.data/brightside`. Disconnecting stops Continuum imports and removes the optional background schedule. It retains local items and the Brightside profile. Brightside's own monitor can keep running.

The provider key is in `.data/private/course-agent.json`, readable by your user and unencrypted. **Remove key** deletes the credential. Saving a provider enables sending selected course text and section details to it, including on automatic sync. Provider fees may apply. Use only course materials you can share. Keep the entire `.data` folder private.
