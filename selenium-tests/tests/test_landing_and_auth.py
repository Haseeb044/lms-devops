import pytest

from pages.admin_pages import AdminDashboardPage, AdminUsersPage
from pages.base_page import BasePage
from pages.public_pages import LandingPage, LoginPage, SignupPage
from pages.student_pages import StudentDashboardPage
from pages.teacher_pages import TeacherDashboardPage

PASSWORD = "SeleniumPass123"


@pytest.mark.smoke
def test_landing_page_shows_public_sections(driver, base_url, seeded_credentials):
    landing = LandingPage(driver, base_url).open()
    assert landing.visible("landing-hero")
    assert landing.has_how_it_works()
    titles = landing.featured_course_titles()
    assert len(titles) >= 1, "Expected featured courses on the landing page"
    assert landing.visible("nav-login")
    assert landing.visible("nav-signup")
    landing.click_signup()
    landing.wait_url("/signup")
    landing.wait_visible("signup-submit")
    assert landing.path == "/signup"


@pytest.mark.smoke
def test_signup_creates_student_and_duplicate_email_is_rejected(driver, base_url, unique_email):
    email = unique_email("signup")
    signup = SignupPage(driver, base_url).signup_new_student("Signup Student", email, PASSWORD)
    assert signup.path == "/dashboard"
    assert signup.navbar.role_badge() == "student"
    assert signup.navbar.is_logged_in()

    signup.logout()
    signup.open()
    signup.submit("Duplicate Student", email, PASSWORD)
    signup.wait_visible("signup-error")
    assert "already exists" in signup.error_text().lower()
    assert signup.path == "/signup"
    assert not signup.navbar.is_logged_in()


@pytest.mark.smoke
def test_bad_login_is_rejected(driver, base_url, seeded_credentials):
    login = LoginPage(driver, base_url).open()
    login.submit(seeded_credentials["SEED_STUDENT_EMAIL"], "DefinitelyWrong123")
    login.wait_visible("login-error")
    assert "invalid email or password" in login.error_text().lower()
    assert login.path == "/login"
    assert not login.navbar.is_logged_in()


@pytest.mark.smoke
def test_login_and_logout_flow(driver, base_url, unique_email, seeded_credentials):
    email = unique_email("login")
    signup = SignupPage(driver, base_url).signup_new_student("Login Student", email, PASSWORD)
    signup.logout()
    assert signup.path == "/"
    assert signup.visible("nav-login")

    login = LoginPage(driver, base_url).open()
    login.submit(email, PASSWORD)
    login.wait_url("/dashboard")
    dashboard = StudentDashboardPage(driver, base_url).wait_ready()
    assert dashboard.navbar.role_badge() == "student"
    dashboard.logout()
    assert dashboard.path == "/"
    assert dashboard.visible("nav-login")
    assert not dashboard.navbar.is_logged_in()


@pytest.mark.smoke
def test_seeded_roles_land_on_their_own_dashboards(driver, base_url, seeded_credentials):
    login = LoginPage(driver, base_url).open()

    login.submit(seeded_credentials["SEED_TEACHER_EMAIL"], seeded_credentials["SEED_TEACHER_PASSWORD"])
    login.wait_url("/teacher")
    teacher = TeacherDashboardPage(driver, base_url).wait_ready()
    assert teacher.navbar.role_badge() == "teacher"
    teacher.logout()

    login.open().submit(seeded_credentials["SEED_ADMIN_EMAIL"], seeded_credentials["SEED_ADMIN_PASSWORD"])
    login.wait_url("/admin")
    admin = AdminDashboardPage(driver, base_url).wait_ready()
    assert admin.navbar.role_badge() == "admin"
    admin.logout()


def test_protected_routes_redirect_anonymous_users_to_login(driver, base_url, seeded_credentials):
    for path in ("/dashboard", "/teacher", "/admin", "/admin/users", "/profile"):
        page = BasePage(driver, base_url).open(path)
        page.wait_url("/login")
        page.wait_visible("login-submit")
        assert page.path == "/login"
