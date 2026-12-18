import time
from urllib.parse import urlparse

from selenium.common.exceptions import StaleElementReferenceException, TimeoutException
from selenium.webdriver.common.by import By
from selenium.webdriver.common.keys import Keys
from selenium.webdriver.support import expected_conditions as EC
from selenium.webdriver.support.ui import WebDriverWait

DEFAULT_TIMEOUT = 20


def tid(testid):
    return f'[data-testid="{testid}"]'


class BasePage:
    """Shared helpers for all page objects."""

    def __init__(self, driver, base_url):
        self.driver = driver
        self.base_url = base_url.rstrip("/")
        self.timeout = DEFAULT_TIMEOUT

    # ---------- navigation ----------
    def open(self, path="/"):
        self.driver.get(f"{self.base_url}{path}")
        return self

    @property
    def path(self):
        return urlparse(self.driver.current_url).path

    @property
    def title(self):
        return self.driver.title

    def refresh(self):
        self.driver.refresh()
        return self

    # ---------- waits ----------
    def wait(self, timeout=None):
        return WebDriverWait(self.driver, timeout or self.timeout)

    def wait_present(self, testid, timeout=None):
        return self.wait(timeout).until(EC.presence_of_element_located((By.CSS_SELECTOR, tid(testid))))

    def wait_visible(self, testid, timeout=None):
        return self.wait(timeout).until(EC.visibility_of_element_located((By.CSS_SELECTOR, tid(testid))))

    def wait_clickable(self, testid, timeout=None):
        return self.wait(timeout).until(EC.element_to_be_clickable((By.CSS_SELECTOR, tid(testid))))

    def wait_absent(self, testid, timeout=None):
        return self.wait(timeout).until(
            EC.invisibility_of_element_located((By.CSS_SELECTOR, tid(testid)))
        )

    def wait_url(self, fragment, timeout=None):
        self.wait(timeout).until(EC.url_contains(fragment))

    def wait_until(self, predicate, timeout=None, message="Condition was not met"):
        def _safe_predicate(d):
            # A re-rendered table/list (for example after an admin action reloads the
            # page data) can replace elements while the predicate is reading them.
            # Treat a stale element as "not ready yet" and keep polling.
            try:
                return predicate(d)
            except StaleElementReferenceException:
                return False

        try:
            return self.wait(timeout).until(_safe_predicate)
        except TimeoutException as exc:
            raise AssertionError(f"{message} (current url: {self.driver.current_url})") from exc

    def wait_loaded(self, timeout=None):
        """Waits until no loading indicator is displayed."""
        self.wait(timeout).until(
            lambda d: all(not el.is_displayed() for el in d.find_elements(By.CSS_SELECTOR, tid("loading")))
        )
        return self

    # ---------- interactions ----------
    def click(self, testid, timeout=None):
        element = self.wait_clickable(testid, timeout)
        element.click()
        return element

    def fill(self, testid, value, timeout=None, clear=True):
        element = self.wait_visible(testid, timeout)
        element.click()
        if clear:
            element.send_keys(Keys.CONTROL, "a")
            element.send_keys(Keys.BACKSPACE)
        element.send_keys(str(value))
        return element

    def text_of(self, testid, timeout=None):
        return self.wait_visible(testid, timeout).text.strip()

    def exists(self, testid):
        return len(self.driver.find_elements(By.CSS_SELECTOR, tid(testid))) > 0

    def visible(self, testid):
        return any(el.is_displayed() for el in self.driver.find_elements(By.CSS_SELECTOR, tid(testid)))

    def elements(self, testid):
        return self.driver.find_elements(By.CSS_SELECTOR, tid(testid))

    def texts(self, testid):
        return self.retry_stale(lambda: [el.text.strip() for el in self.elements(testid)])

    def texts_by_css(self, selector):
        return self.retry_stale(lambda: [el.text.strip() for el in self.driver.find_elements(By.CSS_SELECTOR, selector)])

    def wait_text(self, testid, expected, timeout=None):
        self.wait(timeout).until(lambda d: expected in self.text_of(testid, timeout))
        return self.text_of(testid, timeout)

    def wait_text_contains(self, testid, expected, timeout=None):
        return self.wait_text(testid, expected, timeout)

    def retry_stale(self, fn, attempts=6):
        last_error = None
        for _ in range(attempts):
            try:
                return fn()
            except StaleElementReferenceException as exc:  # pragma: no cover - timing helper
                last_error = exc
                time.sleep(0.25)
        raise last_error
