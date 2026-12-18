from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import Select

from .base_page import tid
from .components import PageWithNavbar


class AdminDashboardPage(PageWithNavbar):
    def wait_ready(self):
        self.wait_visible("admin-dashboard")
        self.wait_loaded()
        self.wait_visible("stat-users")
        return self

    def stat(self, testid):
        return int(self.text_of(testid))

    def go_to_users(self):
        self.click("admin-manage-users")
        page = AdminUsersPage(self.driver, self.base_url)
        page.wait_ready()
        return page

    def go_to_courses(self):
        self.click("admin-manage-courses")
        page = AdminCoursesPage(self.driver, self.base_url)
        page.wait_ready()
        return page


class AdminUsersPage(PageWithNavbar):
    def open(self):
        super().open("/admin/users")
        self.wait_ready()
        return self

    def wait_ready(self):
        self.wait_visible("admin-users")
        self.wait_visible("new-user-submit")
        self.wait_until(lambda d: len(self.elements("user-row")) > 0, message="User list did not load")
        self.wait_loaded()
        return self

    def create_user(self, name, email, password, role="teacher"):
        self.fill("new-user-name", name)
        self.fill("new-user-email", email)
        self.fill("new-user-password", password)
        Select(self.wait_visible("new-user-role")).select_by_visible_text(role.capitalize())
        self.click("new-user-submit")
        self.wait_visible("user-form-success")
        return self.text_of("user-form-success")

    def form_error(self):
        return self.text_of("user-form-error")

    def row_for(self, email):
        def _find(d):
            for row in d.find_elements(By.CSS_SELECTOR, tid("user-row")):
                if row.get_attribute("data-email") == email:
                    return row
            return False

        return self.wait_until(_find, message=f"User row for {email} not found")

    def role_of(self, email):
        return self.retry_stale(
            lambda: self.row_for(email).find_element(By.CSS_SELECTOR, tid("user-role-badge")).text.strip().lower()
        )

    def status_of(self, email):
        return self.retry_stale(
            lambda: self.row_for(email).find_element(By.CSS_SELECTOR, tid("user-status")).text.strip()
        )

    def toggle_user(self, email):
        def _click():
            row = self.row_for(email)
            row.find_element(By.CSS_SELECTOR, tid("user-toggle")).click()

        self.retry_stale(_click)
        return self

    def wait_for_status(self, email, expected):
        self.wait_until(
            lambda d: any(
                row.get_attribute("data-email") == email
                and row.get_attribute("data-active") == ("true" if expected == "Active" else "false")
                for row in d.find_elements(By.CSS_SELECTOR, tid("user-row"))
            ),
            message=f"User {email} status did not become {expected}",
        )
        return self.status_of(email)


class AdminCoursesPage(PageWithNavbar):
    def open(self):
        super().open("/admin/courses")
        self.wait_ready()
        return self

    def wait_ready(self):
        self.wait_visible("admin-courses")
        self.wait_until(
            lambda d: self.exists("admin-course-row") or self.exists("admin-courses-empty"),
            message="Admin courses page did not finish loading",
        )
        return self

    def course_titles(self):
        def _read():
            titles = []
            for row in self.elements("admin-course-row"):
                titles.append(row.find_elements(By.CSS_SELECTOR, "td")[0].text.strip())
            return titles

        return self.retry_stale(_read)

    def wait_for_course(self, title):
        self.wait_until(lambda d: title in self.course_titles(), message=f"Course '{title}' not listed for admin")
        return self
