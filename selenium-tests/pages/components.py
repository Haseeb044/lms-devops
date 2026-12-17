from selenium.webdriver.common.by import By

from .base_page import BasePage, tid


class Navbar(BasePage):
    """Navigation bar shared across every page."""

    def logout(self):
        self.click("nav-logout")
        self.wait_present("nav-login")
        self.wait_url("/")
        return self

    def role_badge(self):
        # Rendered with CSS text-transform: capitalize, so normalise to lowercase
        return self.text_of("nav-role").lower()

    def user_name(self):
        return self.text_of("nav-user-name")

    def go_to_login(self):
        self.click("nav-login")

    def go_to_signup(self):
        self.click("nav-signup")

    def go_to_profile(self):
        self.click("nav-profile")

    def go_to_courses(self):
        self.click("nav-courses")

    def go_to(self, testid):
        self.click(testid)

    def is_logged_in(self):
        return self.exists("nav-logout") and self.visible("nav-logout")


class PageWithNavbar(BasePage):
    @property
    def navbar(self):
        return Navbar(self.driver, self.base_url)

    def logout(self):
        self.navbar.logout()
        return self
