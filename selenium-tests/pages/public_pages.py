from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import Select

from .base_page import BasePage, tid
from .components import PageWithNavbar


class LandingPage(PageWithNavbar):
    def open(self):
        super().open("/")
        self.wait_visible("landing-hero")
        return self

    def featured_course_titles(self):
        self.wait_loaded()
        return self.texts("course-card-link")

    def has_how_it_works(self):
        return self.visible("how-it-works")

    def click_signup(self):
        self.click("cta-signup")

    def click_login(self):
        self.click("cta-login")

    def click_browse(self):
        self.click("cta-browse")


class LoginPage(PageWithNavbar):
    def open(self):
        super().open("/login")
        self.wait_visible("login-submit")
        return self

    def submit(self, email, password):
        self.fill("login-email", email)
        self.fill("login-password", password)
        self.click("login-submit")

    def login_as(self, email, password, expected_path=None):
        self.open()
        self.submit(email, password)
        self.wait_url(expected_path or "/")
        return self

    def error_text(self):
        return self.text_of("login-error")


class SignupPage(PageWithNavbar):
    def open(self):
        super().open("/signup")
        self.wait_visible("signup-submit")
        return self

    def submit(self, name, email, password):
        self.fill("signup-name", name)
        self.fill("signup-email", email)
        self.fill("signup-password", password)
        self.click("signup-submit")

    def signup_new_student(self, name, email, password):
        """Registers a student and waits until the student dashboard is shown."""
        self.open()
        self.submit(name, email, password)
        self.wait_url("/dashboard")
        self.wait_visible("student-dashboard")
        return self

    def error_text(self):
        return self.text_of("signup-error")


class CatalogPage(PageWithNavbar):
    def open(self):
        super().open("/courses")
        self.wait_visible("catalog-page")
        self.wait_loaded()
        self.wait_visible("catalog-count")
        return self

    def search(self, term):
        self.fill("catalog-search", term)
        return self

    def select_category(self, category):
        # Option labels include counts (e.g. "Cloud (1)"), so select by value
        Select(self.wait_visible("catalog-category")).select_by_value(category)
        return self

    def wait_for_course(self, title):
        self.wait_until(
            lambda d: title in [el.text.strip() for el in d.find_elements(By.CSS_SELECTOR, tid("course-card-link"))],
            message=f"Course '{title}' did not appear in the catalog",
        )
        self.wait_loaded()
        return self

    def wait_for_empty_state(self):
        self.wait_visible("catalog-empty")
        self.wait_loaded()
        return self

    def card_titles(self):
        self.wait_loaded()
        return [el.text.strip() for el in self.elements("course-card-link")]

    def card_for(self, title):
        self.wait_for_course(title)
        for card in self.elements("course-card"):
            if title in card.text:
                return card
        raise AssertionError(f"Card for '{title}' not found")

    def open_course(self, title):
        for link in self.elements("course-card-link"):
            if link.text.strip() == title:
                link.click()
                page = CourseDetailPage(self.driver, self.base_url)
                page.wait_visible("course-detail")
                return page
        raise AssertionError(f"Course link '{title}' not found in catalog")


class CourseDetailPage(PageWithNavbar):
    def course_title(self):
        return self.text_of("course-title")

    def description(self):
        return self.text_of("course-description")

    def lesson_items_count(self):
        return len(self.elements("lesson-item"))

    def lessons_text(self):
        return self.text_of("course-lessons")

    def enroll(self):
        """Clicks enroll and waits for the course content (learn) page."""
        self.click("enroll-button")
        self.wait_url("/learn/")
        page = LearnPage(self.driver, self.base_url)
        page.wait_visible("course-content")
        return page

    def go_to_course(self):
        self.click("go-to-course")
        self.wait_url("/learn/")
        page = LearnPage(self.driver, self.base_url)
        page.wait_visible("course-content")
        return page


class LearnPage(PageWithNavbar):
    def course_title(self):
        return self.text_of("learn-course-title")

    def progress_percent(self):
        return self.text_of("progress-percent")

    def grade_text(self):
        return self.text_of("learn-grade")

    def lesson_rows(self):
        return self.elements("lesson-row")

    def complete_first_incomplete_lesson(self):
        buttons = [b for b in self.elements("lesson-complete") if b.is_displayed()]
        if not buttons:
            raise AssertionError("No incomplete lesson button found on the learn page")
        button = buttons[0]
        row = button.find_element(By.XPATH, "./ancestor::article[@data-testid='lesson-row']")
        before = len([el for el in self.elements("lesson-completed") if el.is_displayed()])
        button.click()
        self.wait_until(
            lambda d: len([el for el in d.find_elements(By.CSS_SELECTOR, tid("lesson-completed")) if el.is_displayed()]) > before,
            message="Lesson was not marked as completed",
        )
        return row
