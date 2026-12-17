import pytest

from pages.public_pages import CatalogPage


@pytest.mark.smoke
def test_catalog_search_and_category_filter(driver, base_url, seeded_credentials):
    catalog = CatalogPage(driver, base_url).open()
    catalog.wait_for_course("DevOps Foundations")
    assert "DevOps Foundations" in catalog.card_titles()

    # Search narrows the catalog down to the matching course
    catalog.search("DevOps Foundations")
    catalog.wait_until(
        lambda d: catalog.card_titles() == ["DevOps Foundations"],
        message="Search for 'DevOps Foundations' did not return exactly one result",
    )
    assert "1 course found" in catalog.text_of("catalog-count")

    # Clearing the search and filtering by category
    catalog.search("")
    catalog.wait_for_course("Web Development Fundamentals")
    catalog.select_category("Cloud")
    catalog.wait_until(
        lambda d: "Cloud Computing with AWS" in catalog.card_titles()
        and "DevOps Foundations" not in catalog.card_titles(),
        message="Category filter 'Cloud' did not filter the catalog",
    )

    # A search with no matches shows the empty state
    catalog.select_category("")
    catalog.search("zzzz-no-such-course-zzzz")
    catalog.wait_for_empty_state()
    assert catalog.visible("catalog-empty")
    assert catalog.path == "/courses"


def test_course_detail_public_view_hides_lesson_content(driver, base_url, seeded_credentials):
    catalog = CatalogPage(driver, base_url).open()
    catalog.search("Web Development Fundamentals")
    catalog.wait_until(
        lambda d: catalog.card_titles() == ["Web Development Fundamentals"],
        message="Seeded course not found via search",
    )
    detail = catalog.open_course("Web Development Fundamentals")
    assert detail.course_title() == "Web Development Fundamentals"
    assert len(detail.description()) > 20
    assert detail.lesson_items_count() >= 4
    lessons_text = detail.lessons_text()
    assert "How the Web Works" in lessons_text
    # Anonymous visitors never receive lesson content
    assert "Lesson content is visible to enrolled students." in lessons_text
    assert "Clients send HTTP requests" not in lessons_text
    assert detail.visible("enroll-login-link")
    assert not detail.exists("enroll-button")
