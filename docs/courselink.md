# CourseLink

On Windows, open **Academics → Assignments → Connect CourseLink**. In CourseLink, select **Calendar → Subscribe → All Calendars and Tasks** and paste the private subscription link into Continuum. Calendar imports run daily while the app is open and catch up on launch. The Brightside and WebAdvisor steps below apply to macOS.

In **Academics → Assignments → Connect CourseLink**, choose **Set up and sign in**. The first run uses Python 3 and Git to install [Brightside](https://github.com/hamza-paracha/brightside) and Chromium. Complete university sign-in and MFA. Use **Refresh course list** after changing enrolment or **Sign in again** if your session expires.

## Updates

Brightside monitors CourseLink on this computer. While the local server runs, Continuum checks its HTTP API every five minutes for posted dates. **Sync now** reads the latest available catalog, which can lag behind CourseLink. Neither action calls a model. **Calendar only** still imports a private subscription once a day.

At 6 AM local time, Continuum checks saved timetable and outline sources, catching up on startup or wake. Enable **Sync while Continuum is closed** to install a macOS login agent. If you enabled it before five-minute polling was added, turn it off and back on once to update the schedule. Disable it before moving the project.

## Registered labs

1. In **Settings → Manage CourseLink**, select **Scan course pages**. Sign in to [WebAdvisor](https://www.uoguelph.ca/webadvisor) in the separate browser window.
2. Under **Student Planning → Plan, Schedule, Register & Drop → Schedule**, select the term and expand your registered meeting details. Review the detected sections and times, then select **Use this timetable**. **Skip timetable** continues to CourseLink. Sign in there if prompted.
3. Review your saved sections in Continuum. Use **Update timetable** for another term, a section change or an expired session.

Continuum matches course code and term to a unique registered section. A dated weekly lab gets a checkbox for each meeting at its Guelph start time, even without an agent. The agent can use outline dates and exceptions to narrow that schedule. Check holidays, reading week and cancellations against the course outline. Lab prep and reports remain separate tasks.

If a time or date range is missing, use **Set a weekly lab schedule**. Select your course, enter your section, first and last lab on the same weekday, and start time. Add skipped dates such as `2026-10-12`. This replaces automatic meeting times for that course and term until you choose **Remove override**.

## Optional outline review

In **Settings → Course agent**, choose a provider, a model that supports JSON output and an API key. You can specify a section such as `CIS*1300 section 0102` if WebAdvisor is unavailable. Use **Review outlines** to check for changes. The agent looks for dates, recurring work such as zyBooks, exceptions and grading details. **Verify** marks inferred information.

Continuum reads catalog outlines and follows supported HTTPS outline links on University of Guelph and CourseLeaf subdomains when page scans are enabled. Text PDFs and HTML work best. Locked or image-only PDFs, custom navigation and external tools can leave gaps. Continuum does not log in to zyBooks.

Successful analyses are cached by content, course, section, timetable, provider and model. Only outline text and matching course and meeting context go to the provider. Fees may apply. Keep the entire `.data` folder private. The key is stored unencrypted in `.data/private/course-agent.json`. **Remove key** deletes it.

**Stop scans** clears WebAdvisor matches and stops extra browser scans. **Disconnect** stops imports and removes the optional background job. Saved assignments and local browser profiles remain. Brightside's own monitor can keep running.

## Personal API

Send a JSON POST to `http://127.0.0.1:3147/api/courselink` with `Content-Type: application/json` and `Origin: http://127.0.0.1:3147`. Use `{"action":"read"}` for the local snapshot or `{"action":"poll"}` to import available dates first. If another job is running, check `syncing` and read again after it finishes.

The response includes courses, timetable, dated events, completion status, last import and review times, and sign-in warnings. Provider keys, raw document text and workspace notes are excluded. This endpoint is for trusted local clients. Keep the server bound to loopback.
