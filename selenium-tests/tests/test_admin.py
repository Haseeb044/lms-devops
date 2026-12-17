from pages.admin_pages import AdminCoursesPage, AdminDashboardPage, AdminUsersPage
from pages.public_pages import LoginPage

PASSWORD = "SeleniumPass123"


def test_admin_dashboard_user_management_and_courses(driver, base_url, unique_email, seeded_credentials):
    admin_email = seeded_credentials["SEED_ADMIN_EMAIL"]
    admin_password = seeded_credentials["SEED_ADMIN_PASSWORD"]
    teacher_email = unique_email("newteacher")

    login = LoginPage(driver, base_url).open()
    login.submit(admin_email, admin_password)
    login.wait_url("/admin")
    admin = AdminDashboardPage(driver, base_url).wait_ready()
    assert admin.navbar.role_badge() == "admin"
    assert admin.stat("stat-users") >= 3
    assert admin.stat("stat-teachers") >= 1
    assert admin.stat("stat-students") >= 1
    assert admin.stat("stat-courses") >= 3

    # Create a teacher account
    users = admin.go_to_users()
    message = users.create_user("New Teacher", teacher_email, PASSWORD, role="teacher")
    assert teacher_email in message
    assert users.role_of(teacher_email) == "teacher"
    assert users.status_of(teacher_email) == "Active"

    # Deactivate the user: status flips and the user can no longer log in
    users.toggle_user(teacher_email)
    assert users.wait_for_status(teacher_email, "Inactive") == "Inactive"
    users.logout()

    login.open().submit(teacher_email, PASSWORD)
    login.wait_visible("login-error")
    assert "invalid email or password" in login.error_text().lower()

    # Admin logs back in and reactivates the user
    login.submit(admin_email, admin_password)
    login.wait_url("/admin")
    admin = AdminDashboardPage(driver, base_url).wait_ready()
    users = admin.go_to_users()
    users.toggle_user(teacher_email)
    assert users.wait_for_status(teacher_email, "Active") == "Active"

    # Admin can list and manage every course
    users.navbar.go_to("nav-admin-courses")
    courses = AdminCoursesPage(driver, base_url)
    courses.wait_ready()
    courses.wait_for_course("Web Development Fundamentals")
    courses.wait_for_course("DevOps Foundations")
