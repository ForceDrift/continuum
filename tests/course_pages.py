"""Run with .data/brightside/venv/bin/python -B tests/course_pages.py."""
import runpy
import unittest
from pathlib import Path
from unittest.mock import Mock

pages = runpy.run_path(str(Path(__file__).parents[1] / "scripts/course-pages.py"))


class CoursePages(unittest.TestCase):
    def test_only_unambiguous_registered_sections(self):
        blocks = [
            "CIS*1300*0102\nRegistered\nLab Mon 2:30 PM - 3:20 PM\nLecture Fri 9:00 AM",
            "CIS*1300*0103\nNot Registered",
            "MATH*1200*02\nPlanned",
            "CIS*1910*01\nWaitlisted",
        ]
        self.assertEqual(pages["registered"](blocks, "Fall 2026"), [
            dict(course="CIS1300", section="0102", term="F26", labs=["Lab Mon 2:30 PM"],
                 meetings=[dict(weekday=1, start="14:30", end="15:20")])
        ])
        self.assertFalse(pages["registered"](blocks, "Fall 2026 Winter 2027"))
        self.assertFalse(pages["registered"](["Registered CIS*1300*01 CIS*1300*02"], "F26"))

    def test_wrapped_labs(self):
        rows = pages["registered"]([
            "CIS*1300-0102\nRegistered\nLEC Tue 9:00 AM\nLAB\nTh\n2:30 PM - 3:20 PM\nREYN 1101\n09/08/2026 - 12/04/2026",
        ], "Fall 2026")
        self.assertEqual(rows[0]["meetings"], [
            {"weekday": 4, "start": "14:30", "end": "15:20", "room": "REYN 1101",
             "from": "2026-09-08", "until": "2026-12-04"}
        ])

    def test_time_and_location_columns_keep_the_lab_slot(self):
        rows = pages["registered"]([
            "CIS*1300-0102\nRegistered\nTimes\nM W F 9:00 AM - 10:00 AM\n09/08/2026 - 12/04/2026\n"
            "T 11:30 AM - 12:20 PM\n09/08/2026 - 12/04/2026\nLocations\nROZH 101 (LEC)\nREYN 1101 (LAB)"
        ], "2026 Fall")
        self.assertEqual(rows[0]["meetings"], [
            {"weekday": 2, "start": "11:30", "end": "12:20", "from": "2026-09-08", "until": "2026-12-04"}
        ])

    def test_outline_navigation(self):
        frame = Mock(url="https://courselink.uoguelph.ca/d2l/home/1")
        frame.locator.return_value.evaluate_all.return_value = [
            dict(href="/d2l/quicklink/1", label="Course Outline"),
            dict(href="https://calendar.uoguelph.ca/courses/cis.pdf", label="Syllabus"),
            dict(href="https://other.example.net/file.pdf", label="Course Outline"),
            dict(href="/d2l/dropbox/1", label="Course Outline"),
            dict(href="https://colleague-ss.uoguelph.ca/Student", label="Course Outline"),
        ]
        self.assertEqual(pages["outline_links"](Mock(frames=[frame])), [
            "https://courselink.uoguelph.ca/d2l/quicklink/1",
            "https://calendar.uoguelph.ca/courses/cis.pdf",
        ])

    def test_external_redirect_is_checked_before_following(self):
        context = Mock()
        context.request.get.return_value = Mock(status=302, headers={"location": "https://example.com/outline.pdf"})
        self.assertEqual(pages["read_page"](context, "https://courselink.uoguelph.ca/d2l/outline"), ("", []))
        context.request.get.assert_called_once()
        context.new_page.assert_not_called()


if __name__ == "__main__":
    unittest.main()
