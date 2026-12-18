from .base_page import BasePage, tid
from .components import PageWithNavbar
from .public_pages import LearnPage


class StudentDashboardPage(PageWithNavbar):
    def wait_ready(self):
        self.wait_visible("student-dashboard")
        # stat cards only render after enrollments + grades have loaded
        self.wait_visible("stat-enrolled")
        self.wait_loaded()
        return self

    def enrolled_count(self):
        return int(self.text_of("stat-enrolled"))

    def recent_grade_rows(self):
        return self.elements("recent-grade-row")

    def open_course(self, title):
        for card in self.elements("enrolled-course-card"):
            if title in card.text:
                card.find_element("css selector", '[data-testid="enrolled-course-card"] a, a').click()
                page = LearnPage(self.driver, self.base_url)
                page.wait_visible("course-content")
                return page
        raise AssertionError(f"Enrolled course '{title}' not found on dashboard")


class MyCoursesPage(PageWithNavbar):
    def wait_ready(self):
        self.wait_visible("my-courses-page")
        self.wait_until(
            lambda d: self.exists("my-course-card") or self.exists("my-courses-empty"),
            message="My Courses page did not finish loading",
        )
        return self

    def course_titles(self):
        self.wait_until(
            lambda d: self.exists("my-course-card") or self.exists("my-courses-empty"),
            message="My Courses page did not finish loading",
        )
        return self.texts_by_css('[data-testid="my-course-card"] h3')

    def open_course(self, title):
        for card in self.elements("my-course-card"):
            if title in card.text:
                card.find_element("css selector", '[data-testid="my-course-open"]').click()
                page = LearnPage(self.driver, self.base_url)
                page.wait_visible("course-content")
                return page
        raise AssertionError(f"Course '{title}' not found on My Courses page")


class GradesPage(PageWithNavbar):
    def wait_ready(self):
        self.wait_visible("grades-page")
        self.wait_until(
            lambda d: self.exists("grade-row") or self.exists("grades-empty"),
            message="Grades page did not finish loading",
        )
        return self

    def rows(self):
        def _read():
            result = []
            for row in self.elements("grade-row"):
                cells = row.find_elements("css selector", "td")
                result.append(
                    {
                        "course": cells[0].text.strip(),
                        "teacher": cells[1].text.strip(),
                        "score": cells[2].text.strip(),
                        "feedback": cells[3].text.strip(),
                        "updated": cells[4].text.strip(),
                    }
                )
            return result

        return self.retry_stale(_read)

    def row_for_course(self, course_title):
        for row in self.rows():
            if course_title in row["course"]:
                return row
        raise AssertionError(f"No grade row found for course '{course_title}'")


class ProfilePage(PageWithNavbar):
    def open(self, via_navbar=False):
        if via_navbar:
            self.navbar.go_to_profile()
        else:
            super().open("/profile")
        self.wait_visible("profile-page")
        return self

    def update_profile(self, name, bio):
        self.fill("profile-name", name)
        self.fill("profile-bio", bio)
        self.click("profile-save")
        self.wait_visible("profile-success")
        return self.text_of("profile-success")

    def change_password(self, current_password, new_password):
        self.fill("current-password", current_password)
        self.fill("new-password", new_password)
        self.click("password-submit")

    def password_success(self):
        return self.text_of("password-success")

    def password_error(self):
        return self.text_of("password-error")
