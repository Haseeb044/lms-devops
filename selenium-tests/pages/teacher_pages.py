from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import Select

from .base_page import BasePage, tid
from .components import PageWithNavbar


class TeacherDashboardPage(PageWithNavbar):
    def wait_ready(self):
        self.wait_visible("teacher-dashboard")
        self.wait_until(
            lambda d: self.exists("teacher-course-row") or self.exists("teacher-empty"),
            message="Teacher dashboard did not finish loading",
        )
        return self

    def click_new_course(self):
        self.click("teacher-new-course")
        page = NewCoursePage(self.driver, self.base_url)
        page.wait_visible("new-course-page")
        return page

    def course_titles(self):
        self.wait_loaded()

        def _read():
            titles = []
            for row in self.elements("teacher-course-row"):
                titles.append(row.find_elements("css selector", "td")[0].text.strip())
            return titles

        return self.retry_stale(_read)

    def row_for(self, title):
        self.wait_until(
            lambda d: any(title in row.text for row in d.find_elements(By.CSS_SELECTOR, tid("teacher-course-row"))),
            message=f"Course row '{title}' not found on teacher dashboard",
        )
        for row in self.elements("teacher-course-row"):
            if title in row.text:
                return row
        raise AssertionError(f"Course row '{title}' not found")

    def manage_course(self, title):
        row = self.row_for(title)
        row.find_element(By.CSS_SELECTOR, tid("teacher-course-manage")).click()
        page = ManageCoursePage(self.driver, self.base_url)
        page.wait_visible("manage-course")
        page.wait_loaded()
        return page


class CourseFormMixin:
    def fill_course_form(self, title, description, category=None, level=None):
        self.fill("course-title-input", title)
        self.fill("course-description-input", description)
        if category:
            self.fill("course-category-input", category)
        if level:
            Select(self.wait_visible("course-level-input")).select_by_visible_text(level)

    def submit_course_form(self):
        self.click("course-submit")


class NewCoursePage(CourseFormMixin, PageWithNavbar):
    def try_create_course(self, title, description, category=None, level=None):
        self.fill_course_form(title, description, category, level)
        self.submit_course_form()

    def create_course(self, title, description, category=None, level=None):
        self.try_create_course(title, description, category, level)
        self.wait_url("/teacher")
        page = TeacherDashboardPage(self.driver, self.base_url)
        page.wait_ready()
        return page

    def error_text(self):
        return self.text_of("course-form-error")


class ManageCoursePage(CourseFormMixin, PageWithNavbar):
    def add_lesson(self, title, content, duration="15"):
        self.fill("lesson-title-input", title)
        self.fill("lesson-content-input", content)
        self.fill("lesson-duration-input", duration)
        self.click("lesson-submit")
        self.wait_until(
            lambda d: any(title in row.text for row in d.find_elements(By.CSS_SELECTOR, tid("lesson-row"))),
            message=f"Lesson '{title}' did not appear after saving",
        )
        self.wait_loaded()

    def lesson_titles(self):
        titles = []
        for row in self.elements("lesson-row"):
            strong = row.find_elements("css selector", "strong")
            titles.append(strong[0].text.strip() if strong else row.text.strip())
        return titles

    def lesson_error(self):
        return self.text_of("lesson-error")

    def student_row(self, email):
        self.wait_until(
            lambda d: any(
                row.get_attribute("data-email") == email
                for row in d.find_elements(By.CSS_SELECTOR, tid("student-row"))
            ),
            message=f"Student row for {email} not found on manage course page",
        )
        for row in self.elements("student-row"):
            if row.get_attribute("data-email") == email:
                return row
        raise AssertionError(f"Student row for {email} not found")

    def grade_student(self, email, score, feedback):
        row = self.student_row(email)
        score_input = row.find_element(By.CSS_SELECTOR, tid("grade-input"))
        score_input.click()
        score_input.send_keys("\ue009a")  # Ctrl+A
        score_input.send_keys("\ue003")  # Backspace
        score_input.send_keys(str(score))
        feedback_input = row.find_element(By.CSS_SELECTOR, tid("grade-feedback"))
        feedback_input.click()
        feedback_input.send_keys("\ue009a")
        feedback_input.send_keys("\ue003")
        feedback_input.send_keys(feedback)
        row.find_element(By.CSS_SELECTOR, tid("grade-save")).click()
        self.wait_until(
            lambda d: any(
                r.get_attribute("data-email") == email
                and len(r.find_elements(By.CSS_SELECTOR, tid("grade-saved"))) == 1
                for r in d.find_elements(By.CSS_SELECTOR, tid("student-row"))
            ),
            message=f"Grade for {email} was not saved",
        )
        self.wait_loaded()
        return self.student_row(email)

    def current_grade_for(self, email):
        row = self.student_row(email)
        return row.find_element(By.CSS_SELECTOR, tid("student-current-grade")).text.strip()
