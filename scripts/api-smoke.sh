#!/usr/bin/env bash
# End-to-end API smoke test through the public frontend origin (nginx -> backend -> postgres).
# Usage: api-smoke.sh [BASE_URL] [BACKEND_METRICS_URL]
set -uo pipefail
BASE="${1:-http://localhost:8080}"
PASS=0
FAIL=0

check() { # name expected actual
  if [[ "$2" = "$3" ]]; then PASS=$((PASS+1)); echo "PASS  $1 (got $3)"; else FAIL=$((FAIL+1)); echo "FAIL  $1 (expected $2, got $3)"; fi
}

req() { # method path token data -> writes body to /tmp/smoke_body, echoes status
  local method="$1" path="$2" token="${3:-}" data="${4:-}"
  local args=(-s -o /tmp/smoke_body -w '%{http_code}' -X "$method" -H 'Accept: application/json')
  [[ -n "$token" ]] && args+=(-H "Authorization: Bearer $token")
  [[ -n "$data" ]] && args+=(-H 'Content-Type: application/json' -d "$data")
  curl "${args[@]}" "$BASE$path"
}

jqr() { jq -r "$1" /tmp/smoke_body; }

load_env_file() { # KEY=value lines, values may contain spaces
  local line
  while IFS= read -r line || [[ -n "$line" ]]; do
    line="${line%$'\r'}"
    case "$line" in ''|'#'*) continue;; esac
    export "$line"
  done < "$1"
}

RUN="$(date +%s)$RANDOM"
NEW_PW="NewSmokePass456"
PW="SmokePass123"

echo "== LearnHub API smoke against $BASE (run id $RUN) =="

# --- health & public catalog ---
check "frontend /healthz" 200 "$(req GET /healthz)"
check "catalog lists seeded courses" 200 "$(req GET /api/courses)"
SEEDED_COUNT="$(jqr '.courses | length')"
[[ "$SEEDED_COUNT" -ge 3 ]] && { PASS=$((PASS+1)); echo "PASS  seeded courses visible ($SEEDED_COUNT)"; } || { FAIL=$((FAIL+1)); echo "FAIL  seeded courses missing ($SEEDED_COUNT)"; }
req GET /api/courses >/dev/null
SEED_COURSE_ID="$(jqr '.courses[0].id')"
req GET /api/courses >/dev/null
SEED_COURSE_TITLE="$(jqr '.courses[0].title')"

# --- signup / duplicate / login ---
S1_EMAIL="student.a.$RUN@example.com"
S2_EMAIL="student.b.$RUN@example.com"
T2_EMAIL="teacher.b.$RUN@example.com"
check "signup new student" 201 "$(req POST /api/auth/register '' "{\"name\":\"Smoke Student A\",\"email\":\"$S1_EMAIL\",\"password\":\"$PW\"}")"
check "signup forces STUDENT role" student "$(jqr '.user.role')"
S1_TOKEN="$(jqr '.token')"
check "signup with role=admin rejected" 400 "$(req POST /api/auth/register '' "{\"name\":\"Sneaky\",\"email\":\"sneaky.$RUN@example.com\",\"password\":\"$PW\",\"role\":\"admin\"}")"
check "duplicate email rejected" 409 "$(req POST /api/auth/register '' "{\"name\":\"Dup\",\"email\":\"$S1_EMAIL\",\"password\":\"$PW\"}")"
check "duplicate email error code" EMAIL_TAKEN "$(jqr '.error.code')"
check "login valid" 200 "$(req POST /api/auth/login '' "{\"email\":\"$S1_EMAIL\",\"password\":\"$PW\"}")"
check "login returns token" true "$([[ -n "$(jqr '.token')" ]] && [[ "$(jqr '.token')" != "null" ]] && echo true || echo false)"
check "login bad password rejected" 401 "$(req POST /api/auth/login '' "{\"email\":\"$S1_EMAIL\",\"password\":\"WrongPass999\"}")"
check "bad login error code" INVALID_CREDENTIALS "$(jqr '.error.code')"
check "login unknown email rejected" 401 "$(req POST /api/auth/login '' "{\"email\":\"ghost.$RUN@example.com\",\"password\":\"$PW\"}")"
check "me without token is 401" 401 "$(req GET /api/auth/me)"
check "me with token works" 200 "$(req GET /api/auth/me "$S1_TOKEN")"
check "second student signup" 201 "$(req POST /api/auth/register '' "{\"name\":\"Smoke Student B\",\"email\":\"$S2_EMAIL\",\"password\":\"$PW\"}")"
S2_TOKEN="$(jqr '.token')"

# --- seeded logins (credentials read from gitignored .env, never printed) ---
load_env_file /mnt/e/Haseeb_DevOps_Project/.env
check "seeded teacher login" 200 "$(req POST /api/auth/login '' "{\"email\":\"$SEED_TEACHER_EMAIL\",\"password\":\"$SEED_TEACHER_PASSWORD\"}")"
T1_TOKEN="$(jqr '.token')"
check "seeded teacher role" teacher "$(jqr '.user.role')"
check "seeded student login" 200 "$(req POST /api/auth/login '' "{\"email\":\"$SEED_STUDENT_EMAIL\",\"password\":\"$SEED_STUDENT_PASSWORD\"}")"
T_STUDENT="$(jqr '.token')"
check "seeded admin login" 200 "$(req POST /api/auth/login '' "{\"email\":\"$SEED_ADMIN_EMAIL\",\"password\":\"$SEED_ADMIN_PASSWORD\"}")"
ADMIN_TOKEN="$(jqr '.token')"
check "seeded admin role" admin "$(jqr '.user.role')"

# --- second teacher for ownership tests (created by admin) ---
check "admin creates teacher B" 201 "$(req POST /api/users "$ADMIN_TOKEN" "{\"name\":\"Smoke Teacher B\",\"email\":\"$T2_EMAIL\",\"password\":\"$PW\",\"role\":\"teacher\"}")"
check "teacher B login" 200 "$(req POST /api/auth/login '' "{\"email\":\"$T2_EMAIL\",\"password\":\"$PW\"}")"
T2_TOKEN="$(jqr '.token')"

# --- teacher creates course + lessons ---
check "teacher creates course" 201 "$(req POST /api/courses "$T1_TOKEN" "{\"title\":\"Smoke Course $RUN\",\"description\":\"A course created by the API smoke test run $RUN.\",\"category\":\"SmokeTest\",\"level\":\"Beginner\"}")"
COURSE_ID="$(jqr '.course.id')"
check "teacher adds lesson 1" 201 "$(req POST /api/courses/$COURSE_ID/lessons "$T1_TOKEN" '{"title":"Smoke Lesson One","content":"Content of lesson one for the smoke test.","durationMinutes":12}')"
LESSON1_ID="$(jqr '.lesson.id')"
check "teacher adds lesson 2" 201 "$(req POST /api/courses/$COURSE_ID/lessons "$T1_TOKEN" '{"title":"Smoke Lesson Two","content":"Content of lesson two for the smoke test.","durationMinutes":8}')"
check "catalog search finds new course" 200 "$(req GET "/api/courses?search=Smoke%20Course%20$RUN")"
check "search returns exactly one" 1 "$(jqr '.courses | length')"
check "category filter works" 200 "$(req GET '/api/courses?category=SmokeTest')"

# --- anonymous detail hides lesson content ---
check "anonymous course detail" 200 "$(req GET /api/courses/$COURSE_ID)"
check "anonymous cannot see lesson content" "" "$(jqr '.course.lessons[0].content')"

# --- students enroll ---
check "student A enrolls in teacher course" 201 "$(req POST /api/enrollments "$S1_TOKEN" "{\"courseId\":\"$COURSE_ID\"}")"
ENR_A="$(jqr '.enrollment.id')"
check "duplicate enrollment rejected" 409 "$(req POST /api/enrollments "$S1_TOKEN" "{\"courseId\":\"$COURSE_ID\"}")"
check "duplicate enrollment error code" ALREADY_ENROLLED "$(jqr '.error.code')"
check "student A enrolls in seeded course" 201 "$(req POST /api/enrollments "$S1_TOKEN" "{\"courseId\":\"$SEED_COURSE_ID\"}")"
check "student B enrolls in teacher course" 201 "$(req POST /api/enrollments "$S2_TOKEN" "{\"courseId\":\"$COURSE_ID\"}")"
ENR_B="$(jqr '.enrollment.id')"

# --- enrolled student sees content and completes a lesson ---
check "enrolled student detail shows content" 200 "$(req GET /api/courses/$COURSE_ID "$S1_TOKEN")"
check "lesson content visible to enrolled student" "Content of lesson one for the smoke test." "$(jqr '.course.lessons[0].content')"
check "my enrollments lists course" 200 "$(req GET /api/enrollments/me "$S1_TOKEN")"
check "student A has 2 enrollments" 2 "$(jqr '.enrollments | length')"
check "student A marks lesson complete" 200 "$(req POST /api/enrollments/$ENR_A/lessons/$LESSON1_ID/complete "$S1_TOKEN")"
req POST /api/enrollments/$ENR_A/lessons/$LESSON1_ID/complete "$S1_TOKEN" >/dev/null
check "lesson complete is idempotent" true "$(jqr '.alreadyCompleted')"
check "course content loads" 200 "$(req GET /api/enrollments/me/$COURSE_ID "$S1_TOKEN")"
check "lesson 1 flagged completed" true "$(jqr '.lessons[0].completed')"
check "lesson 2 still incomplete" false "$(jqr '.lessons[1].completed')"

# --- teacher grades student; student sees grade ---
check "teacher lists enrolled students" 200 "$(req GET /api/courses/$COURSE_ID/students "$T1_TOKEN")"
check "two students enrolled" 2 "$(jqr '.students | length')"
check "teacher grades student A" 200 "$(req PUT /api/enrollments/$ENR_A/grade "$T1_TOKEN" '{"score":91,"feedback":"Great job on the smoke test"}')"
check "grade response score" 91 "$(jqr '.grade.score')"
check "student A sees grade in grades page" 200 "$(req GET /api/grades/me "$S1_TOKEN")"
check "student A has 1 grade" 1 "$(jqr '.grades | length')"
check "student A grade score is 91" 91 "$(jqr '.grades[0].score')"
check "student A sees grade with course content" 200 "$(req GET /api/enrollments/me/$COURSE_ID "$S1_TOKEN")"
check "content grade score is 91" 91 "$(jqr '.grade.score')"
check "teacher edits grade" 200 "$(req PUT /api/enrollments/$ENR_A/grade "$T1_TOKEN" '{"score":95,"feedback":"Updated after review"}')"
req GET /api/grades/me "$S1_TOKEN" >/dev/null
check "student A sees edited grade" 95 "$(jqr '.grades[0].score')"
req GET /api/grades/me "$S2_TOKEN" >/dev/null
check "student B has no grades" 0 "$(jqr '.grades | length')"

# --- authorization: student cannot use teacher/admin routes ---
check "student cannot create course" 403 "$(req POST /api/courses "$S1_TOKEN" '{"title":"Nope","description":"Students must not create courses","category":"X","level":"Beginner"}')"
check "student cannot create lesson" 403 "$(req POST /api/courses/$COURSE_ID/lessons "$S1_TOKEN" '{"title":"Nope","content":"Nope","durationMinutes":5}')"
check "student cannot list students" 403 "$(req GET /api/courses/$COURSE_ID/students "$S1_TOKEN")"
check "student cannot grade" 403 "$(req PUT /api/enrollments/$ENR_A/grade "$S1_TOKEN" '{"score":100,"feedback":"self"}')"
check "student cannot access admin stats" 403 "$(req GET /api/admin/stats "$S1_TOKEN")"
check "student cannot list users" 403 "$(req GET /api/users "$S1_TOKEN")"
check "student cannot view teacher dashboard data" 403 "$(req GET /api/courses/mine "$S1_TOKEN")"
check "teacher cannot access admin stats" 403 "$(req GET /api/admin/stats "$T1_TOKEN")"
check "teacher cannot create users" 403 "$(req POST /api/users "$T1_TOKEN" "{\"name\":\"Rogue\",\"email\":\"rogue.$RUN@example.com\",\"password\":\"$PW\",\"role\":\"teacher\"}")"
check "admin stats accessible" 200 "$(req GET /api/admin/stats "$ADMIN_TOKEN")"
req GET /api/admin/stats "$ADMIN_TOKEN" >/dev/null
USERS_COUNT="$(jqr '.stats.users')"
COURSES_COUNT="$(jqr '.stats.courses')"
check "admin sees users and courses counts" true "$([[ "$USERS_COUNT" -ge 6 ]] && [[ "$COURSES_COUNT" -ge 4 ]] && echo true || echo false)"
check "admin lists all courses" 200 "$(req GET /api/admin/courses "$ADMIN_TOKEN")"
check "unknown API route is 404" 404 "$(req GET /api/does-not-exist)"

# --- authorization: another user's data is not accessible ---
check "student B cannot read student A enrollment content" 404 "$(req GET /api/enrollments/me/$SEED_COURSE_ID "$S2_TOKEN")"
check "student B cannot mark student A lesson complete" 403 "$(req POST /api/enrollments/$ENR_A/lessons/$LESSON1_ID/complete "$S2_TOKEN")"
check "student B cannot complete unknown lesson on own enrollment" 404 "$(req POST /api/enrollments/$ENR_B/lessons/11111111-1111-4111-8111-111111111111/complete "$S2_TOKEN")"
check "teacher B cannot edit teacher A course" 403 "$(req PUT /api/courses/$COURSE_ID "$T2_TOKEN" '{"title":"Hijacked","description":"Teacher B should not edit this course.","category":"X","level":"Beginner"}')"
check "teacher B cannot delete teacher A course" 403 "$(req DELETE /api/courses/$COURSE_ID "$T2_TOKEN")"
check "teacher B cannot add lesson to teacher A course" 403 "$(req POST /api/courses/$COURSE_ID/lessons "$T2_TOKEN" '{"title":"Hijack","content":"nope","durationMinutes":5}')"
check "teacher B cannot grade teacher A student" 403 "$(req PUT /api/enrollments/$ENR_A/grade "$T2_TOKEN" '{"score":5,"feedback":"sabotage"}')"
check "teacher B cannot view teacher A students" 403 "$(req GET /api/courses/$COURSE_ID/students "$T2_TOKEN")"
check "unauthenticated cannot access enrollments" 401 "$(req GET /api/enrollments/me)"
check "unauthenticated cannot access profile" 401 "$(req GET /api/profile)"

# --- profile & password ---
check "student A views profile" 200 "$(req GET /api/profile "$S1_TOKEN")"
check "student A updates profile" 200 "$(req PUT /api/profile "$S1_TOKEN" '{"name":"Smoke Student A Updated","bio":"Testing profile updates"}')"
check "profile name updated" "Smoke Student A Updated" "$(jqr '.user.name')"
check "password change with wrong current rejected" 400 "$(req PUT /api/profile/password "$S1_TOKEN" "{\"currentPassword\":\"WrongOne1\",\"newPassword\":\"$NEW_PW\"}")"
check "password change succeeds" 200 "$(req PUT /api/profile/password "$S1_TOKEN" "{\"currentPassword\":\"$PW\",\"newPassword\":\"$NEW_PW\"}")"
check "old password no longer works" 401 "$(req POST /api/auth/login '' "{\"email\":\"$S1_EMAIL\",\"password\":\"$PW\"}")"
check "new password works" 200 "$(req POST /api/auth/login '' "{\"email\":\"$S1_EMAIL\",\"password\":\"$NEW_PW\"}")"
check "logout simulation (no token) rejected" 401 "$(req GET /api/auth/me)"

# --- admin: deactivate / reactivate ---
req GET "/api/users?search=student.b.$RUN" "$ADMIN_TOKEN" >/dev/null
USER_B_ID="$(jqr '.users[0].id')"
check "admin deactivates student B" 200 "$(req PATCH /api/users/$USER_B_ID/status "$ADMIN_TOKEN" '{"isActive":false}')"
check "deactivated student B token rejected" 401 "$(req GET /api/auth/me "$S2_TOKEN")"
check "deactivated student B cannot login" 401 "$(req POST /api/auth/login '' "{\"email\":\"$S2_EMAIL\",\"password\":\"$PW\"}")"
check "admin reactivates student B" 200 "$(req PATCH /api/users/$USER_B_ID/status "$ADMIN_TOKEN" '{"isActive":true}')"
check "reactivated student B can login" 200 "$(req POST /api/auth/login '' "{\"email\":\"$S2_EMAIL\",\"password\":\"$PW\"}")"

# --- metrics not proxied publicly ---
check "/metrics not reachable via nginx" 404 "$(req GET /metrics)"
check "/api/metrics not reachable via nginx" 404 "$(req GET /api/metrics)"
check "/api/health not proxied via nginx" 404 "$(req GET /api/health)"

# --- optional: backend /metrics direct (compose only) ---
if [[ "${2:-}" != "" ]]; then
  curl -s "$2" > /tmp/smoke_metrics.txt
  for metric in http_requests_total http_request_duration_seconds_bucket http_request_duration_seconds_sum logins_total enrollments_total process_cpu_user_seconds_total; do
    if grep -q "^$metric" /tmp/smoke_metrics.txt; then PASS=$((PASS+1)); echo "PASS  backend /metrics exposes $metric"; else FAIL=$((FAIL+1)); echo "FAIL  backend /metrics missing $metric"; fi
  done
  grep -E '^(logins_total|enrollments_total)' /tmp/smoke_metrics.txt | sed 's/^/    /'
fi

echo "== RESULT: $PASS passed, $FAIL failed =="
[[ "$FAIL" -eq 0 ]]
