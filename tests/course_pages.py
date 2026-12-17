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
            dict(course="CIS1300", section="0102", term="F26", labs=["Lab Mon 2:30 PM"])
        ])
        self.assertFalse(pages["registered"](blocks, "Fall 2026 Winter 2027"))
        self.assertFalse(pages["registered"](["Registered CIS*1300*01 CIS*1300*02"], "F26"))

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
