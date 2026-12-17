"""Pytest configuration for the LearnHub Selenium suite.

Environment variables:
  BASE_URL            URL of the app under test (default: http://localhost:8080)
  SELENIUM_REMOTE_URL Optional Remote WebDriver URL (e.g. http://localhost:4444/wd/hub).
                      When unset, a local headless Chrome is launched via Selenium Manager.
  SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD
  SEED_TEACHER_EMAIL / SEED_TEACHER_PASSWORD
  SEED_STUDENT_EMAIL / SEED_STUDENT_PASSWORD

Locally these can also be placed in selenium-tests/.env (gitignored).
No credentials are stored in this repository.
"""
import os
import time
import uuid
from pathlib import Path

import pytest
from selenium import webdriver
from selenium.common.exceptions import WebDriverException
from selenium.webdriver.chrome.options import Options as ChromeOptions

ROOT = Path(__file__).resolve().parent


def _load_local_env_file():
    env_file = ROOT / ".env"
    if not env_file.exists():
        return
    for raw_line in env_file.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        os.environ.setdefault(key.strip(), value.strip())


_load_local_env_file()


def _chrome_options():
    options = ChromeOptions()
    for arg in (
        "--headless=new",
        "--no-sandbox",
        "--disable-dev-shm-usage",
        "--disable-gpu",
        "--window-size=1440,900",
        "--lang=en-US",
        "--remote-allow-origins=*",
    ):
        options.add_argument(arg)
    options.set_capability("goog:loggingPrefs", {"browser": "ALL"})
    return options


@pytest.fixture(scope="session")
def base_url():
    return os.environ.get("BASE_URL", "http://localhost:8080").rstrip("/")


@pytest.fixture()
def driver():
    remote_url = os.environ.get("SELENIUM_REMOTE_URL", "").strip()
    options = _chrome_options()
    # A freshly started Selenium container can reset the first session request while
    # its node is still initialising, so retry session creation a few times.
    attempts = 4
    drv = None
    for attempt in range(1, attempts + 1):
        try:
            if remote_url:
                drv = webdriver.Remote(command_executor=remote_url, options=options)
            else:
                drv = webdriver.Chrome(options=options)
            break
        except (WebDriverException, OSError) as exc:
            if attempt == attempts:
                raise
            print(f"Selenium session attempt {attempt} failed ({type(exc).__name__}); retrying...")
            time.sleep(3)
    drv.set_page_load_timeout(40)
    drv.implicitly_wait(0)
    yield drv
    try:
        drv.quit()
    except Exception:  # pragma: no cover - best effort cleanup
        pass


@pytest.fixture()
def unique_email():
    def _make(prefix="student"):
        return f"{prefix}.{int(time.time() * 1000)}.{uuid.uuid4().hex[:6]}@example.com"

    return _make


@pytest.fixture(scope="session")
def seeded_credentials():
    required = [
        "SEED_ADMIN_EMAIL",
        "SEED_ADMIN_PASSWORD",
        "SEED_TEACHER_EMAIL",
        "SEED_TEACHER_PASSWORD",
        "SEED_STUDENT_EMAIL",
        "SEED_STUDENT_PASSWORD",
    ]
    missing = [name for name in required if not os.environ.get(name)]
    if missing:
        pytest.fail(
            "Missing seeded credentials in environment: "
            + ", ".join(missing)
            + ". Provide them via selenium-tests/.env or environment variables (GitHub Secrets in CI)."
        )
    return {name: os.environ[name] for name in required}
