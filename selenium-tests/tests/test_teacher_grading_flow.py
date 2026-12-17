import uuid

import pytest

from pages.public_pages import CatalogPage, LoginPage, SignupPage
from pages.student_pages import GradesPage, MyCoursesPage, StudentDashboardPage
from pages.teacher_pages import TeacherDashboardPage

PASSWORD = "SeleniumPass123"


@pytest.mark.smoke
def test_teacher_creates_course_grades_student_and_student_sees_grade(
    driver, base_url, unique_email, seeded_credentials
):
    suffix = uuid.uuid4().hex[:8]
    course_title = f"Selenium Course {suffix}"
    lesson_title = f"Selenium Lesson {suffix}"
    student_email = unique_email("flow")
    student_name = "Flow Student"
    teacher_email = seeded_credentials["SEED_TEACHER_EMAIL"]
    teacher_password = seeded_credentials["SEED_TEACHER_PASSWORD"]

    # 1) A new student registers through the UI
    signup = SignupPage(driver, base_url).signup_new_student(student_name, student_email, PASSWORD)
    assert signup.path == "/dashboard"
    StudentDashboardPage(driver, base_url).wait_ready().logout()

    # 2) The seeded teacher logs in and creates a course
    login = LoginPage(driver, base_url).open()
    login.submit(teacher_email, teacher_password)
    login.wait_url("/teacher")
    teacher = TeacherDashboardPage(driver, base_url).wait_ready()
    assert teacher.navbar.role_badge() == "teacher"

    new_course = teacher.click_new_course()
    assert new_course.visible("course-form")
    teacher = new_course.create_course(
        course_title,
        "Course created by the automated Selenium suite to verify the grading flow.",
        category="Testing",
        level="Beginner",
    )
    assert course_title in teacher.course_titles()

    # Teacher adds a lesson on the manage page
    manage = teacher.manage_course(course_title)
    manage.add_lesson(lesson_title, "Lesson content created by the Selenium test suite.", duration="15")
    assert lesson_title in manage.lesson_titles()
    manage.logout()

    # 3) The student logs in, finds the course in the catalog and enrolls
    login.open().submit(student_email, PASSWORD)
    login.wait_url("/dashboard")
    dashboard = StudentDashboardPage(driver, base_url).wait_ready()
    dashboard.navbar.go_to_courses()
    catalog = CatalogPage(driver, base_url)
    catalog.wait_visible("catalog-page")
    catalog.search(course_title)
    catalog.wait_for_course(course_title)
    detail = catalog.open_course(course_title)
    assert detail.course_title() == course_title
    assert lesson_title in detail.text_of("course-lessons")

    learn = detail.enroll()
    assert learn.course_title() == course_title
    assert lesson_title in learn.wait_visible("lesson-row").text

    learn.navbar.go_to("nav-my-courses")
    my_courses = MyCoursesPage(driver, base_url).wait_ready()
    assert course_title in my_courses.course_titles()
    my_courses.logout()

    # 4) The teacher enters a grade for the enrolled student
    login.open().submit(teacher_email, teacher_password)
    login.wait_url("/teacher")
    teacher = TeacherDashboardPage(driver, base_url).wait_ready()
    manage = teacher.manage_course(course_title)
    manage.grade_student(student_email, 87, "Excellent automated work")
    assert "87" in manage.current_grade_for(student_email)
    manage.logout()

    # 5) The student sees the grade on the dashboard, Grades page and course page
    login.open().submit(student_email, PASSWORD)
    login.wait_url("/dashboard")
    dashboard = StudentDashboardPage(driver, base_url).wait_ready()
    assert any(course_title in row.text for row in dashboard.recent_grade_rows())

    dashboard.navbar.go_to("nav-grades")
    grades = GradesPage(driver, base_url).wait_ready()
    row = grades.row_for_course(course_title)
    assert row["score"] == "87%"
    assert "Excellent automated work" in row["feedback"]

    grades.navbar.go_to("nav-my-courses")
    my_courses = MyCoursesPage(driver, base_url).wait_ready()
    learn = my_courses.open_course(course_title)
    assert "87%" in learn.grade_text()
    learn.logout()
    assert learn.path == "/"
