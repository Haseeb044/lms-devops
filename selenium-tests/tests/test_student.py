import pytest

from pages.base_page import BasePage
from pages.public_pages import CatalogPage, LoginPage, SignupPage
from pages.student_pages import GradesPage, MyCoursesPage, ProfilePage, StudentDashboardPage

PASSWORD = "SeleniumPass123"


@pytest.mark.smoke
def test_student_enrolls_my_courses_and_completes_lesson(driver, base_url, unique_email, seeded_credentials):
    email = unique_email("enroll")
    SignupPage(driver, base_url).signup_new_student("Enroll Student", email, PASSWORD)
    dashboard = StudentDashboardPage(driver, base_url).wait_ready()
    assert dashboard.navbar.is_logged_in()

    dashboard.navbar.go_to_courses()
    catalog = CatalogPage(driver, base_url)
    catalog.wait_visible("catalog-page")
    catalog.search("DevOps Foundations")
    catalog.wait_until(
        lambda d: "DevOps Foundations" in catalog.card_titles(),
        message="DevOps Foundations not found in catalog",
    )
    detail = catalog.open_course("DevOps Foundations")
    assert detail.course_title() == "DevOps Foundations"

    # Enroll -> lands on the course content page
    learn = detail.enroll()
    assert learn.course_title() == "DevOps Foundations"
    assert learn.path.startswith("/learn/")
    assert learn.progress_percent() == "0%"
    assert len(learn.lesson_rows()) >= 3

    # Mark the first lesson complete
    learn.complete_first_incomplete_lesson()
    assert learn.progress_percent() != "0%"
    assert len(learn.elements("lesson-completed")) == 1

    # My Courses lists the enrolled course and can reopen it
    learn.navbar.go_to("nav-my-courses")
    my_courses = MyCoursesPage(driver, base_url).wait_ready()
    assert "DevOps Foundations" in my_courses.course_titles()
    reopened = my_courses.open_course("DevOps Foundations")
    assert reopened.course_title() == "DevOps Foundations"
    assert reopened.progress_percent() != "0%"

    # Dashboard shows the enrolled course
    reopened.navbar.go_to("nav-dashboard")
    dashboard = StudentDashboardPage(driver, base_url).wait_ready()
    assert dashboard.enrolled_count() == 1
    assert any("DevOps Foundations" in card.text for card in dashboard.elements("enrolled-course-card"))


def test_student_is_blocked_from_admin_and_teacher_routes(driver, base_url, unique_email, seeded_credentials):
    email = unique_email("roleblock")
    SignupPage(driver, base_url).signup_new_student("Role Student", email, PASSWORD)
    StudentDashboardPage(driver, base_url).wait_ready()

    base = BasePage(driver, base_url)
    for guarded_path in ("/admin", "/admin/users", "/admin/courses", "/teacher", "/teacher/courses/new"):
        base.open(guarded_path)
        base.wait_url("/dashboard")
        StudentDashboardPage(driver, base_url).wait_ready()
        assert base.path == "/dashboard", f"Student was not redirected away from {guarded_path}"


def test_profile_update_password_change_and_relogin(driver, base_url, unique_email):
    email = unique_email("profile")
    SignupPage(driver, base_url).signup_new_student("Profile Student", email, PASSWORD)

    profile = ProfilePage(driver, base_url).open(via_navbar=True)
    assert "Profile Student" in profile.navbar.user_name()

    new_name = "Profile Updated"
    message = profile.update_profile(new_name, "Updated bio from the Selenium suite")
    assert "updated" in message.lower()
    profile.wait_text_contains("nav-user-name", new_name)
    assert profile.navbar.user_name() == new_name

    # Wrong current password is rejected
    profile.change_password("WrongCurrent1", "NewSeleniumPass456")
    profile.wait_visible("password-error")
    assert "incorrect" in profile.password_error().lower()

    # Correct current password succeeds
    profile.change_password(PASSWORD, "NewSeleniumPass456")
    profile.wait_visible("password-success")
    assert "success" in profile.password_success().lower()
    profile.logout()

    # Old password fails, new password works and the profile name persisted
    login = LoginPage(driver, base_url).open()
    login.submit(email, PASSWORD)
    login.wait_visible("login-error")
    assert login.path == "/login"

    login.submit(email, "NewSeleniumPass456")
    login.wait_url("/dashboard")
    dashboard = StudentDashboardPage(driver, base_url).wait_ready()
    assert dashboard.navbar.user_name() == new_name


def test_student_grades_page_loads(driver, base_url, seeded_credentials):
    login = LoginPage(driver, base_url).open()
    login.submit(seeded_credentials["SEED_STUDENT_EMAIL"], seeded_credentials["SEED_STUDENT_PASSWORD"])
    login.wait_url("/dashboard")
    dashboard = StudentDashboardPage(driver, base_url).wait_ready()
    dashboard.navbar.go_to("nav-grades")
    grades = GradesPage(driver, base_url).wait_ready()
    assert grades.visible("grades-page")
    rows = grades.rows()
    assert len(rows) >= 1
    assert any("Web Development Fundamentals" in row["course"] for row in rows)
