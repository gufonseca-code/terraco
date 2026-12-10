#!/usr/bin/env bash
set -euo pipefail

# Verifies that www.meuterraco.com.br is served directly by the Firebase App Hosting
# Express SSR backend (`terraco`) with single-hop HTTP 301 canonical redirects,
# 24-hour Cloud CDN caching, HSTS, and Express security headers.
#
# ==============================================================================
# Firebase App Hosting Custom Domain Serving Configuration (`terraco-a5ff7`)
# ==============================================================================
# Project:  terraco-a5ff7
# Backend:  terraco (us-east4, configured in firebase.json)
# Apex URL: https://meuterraco.com.br (SITE_URL in apps/web-seo/apphosting.yaml)
#
# Why this configuration is required:
#   When `www.meuterraco.com.br` is attached to Firebase App Hosting in "redirect"
#   mode, the Envoy edge intercepts requests and returns HTTP 302 with
#   `cache-control: max-age=60` and no Express security headers, creating two-hop
#   chains on trailing-slash URLs (302 -> 301).
#
# Cutover procedure (run during a low-traffic window — brief TLS re-provisioning):
#   1. Open Firebase Console -> App Hosting -> Backend `terraco` -> Domains.
#   2. Reconfigure `www.meuterraco.com.br` from a **redirect** custom domain to a
#      **serving** custom domain attached to backend `terraco`.
#   3. In Registro.br DNS, keep the `www.meuterraco.com.br` A record pointed to
#      the Firebase App Hosting frontend IP (`35.219.200.203`), or update it if
#      App Hosting assigns a new address during re-attachment.
#   4. Keep `SITE_URL="https://meuterraco.com.br"` unchanged in
#      `apps/web-seo/apphosting.yaml` and preserve `www.meuterraco.com.br` in
#      `apps/web-seo/src/production-hostnames.ts`,
#      `apps/web-seo/src/server-security.ts`, and `apps/web-seo/angular.json`.
#   5. Once TLS provisioning completes, run this script to verify production:
#        ./infra/verify-www-redirects.sh
# ==============================================================================

WWW_ORIGIN="${WWW_ORIGIN:-https://www.meuterraco.com.br}"
APEX_ORIGIN="${APEX_ORIGIN:-https://meuterraco.com.br}"
EXPECTED_CACHE_CONTROL="public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400"
EXPECTED_HSTS="max-age=31536000; includeSubDomains"
TIMEOUT_SECONDS="${TIMEOUT_SECONDS:-15}"
CDN_RETRIES="${CDN_RETRIES:-3}"
CDN_RETRY_DELAY_SECONDS="${CDN_RETRY_DELAY_SECONDS:-1}"
SKIP_CDN_HIT="false"
WWW_HOST_HEADER=""
APEX_HOST_HEADER=""
EXTRA_HEADERS=()

usage() {
  cat <<'EOF'
Usage: ./infra/verify-www-redirects.sh [options]

Verifies single-hop HTTP 301 canonical redirects, 24h Cloud CDN caching,
HSTS, and Express security headers for www.meuterraco.com.br and meuterraco.com.br.

Options:
  --www-origin <url>        Origin to probe for www routes (default: https://www.meuterraco.com.br)
  --apex-origin <url>       Canonical apex origin (default: https://meuterraco.com.br)
  --www-host-header <host>  Optional Host header override for www probes (for local testing)
  --apex-host-header <host> Optional Host header override for apex probes (for local testing)
  --extra-header <k: v>     Extra HTTP header passed to curl (repeatable)
  --timeout <seconds>       Per-request curl timeout in seconds (default: 15)
  --cdn-retries <count>     Max attempts to observe cdn-cache-status: hit (default: 3)
  --skip-cdn-hit            Skip the repeat-request cdn-cache-status: hit assertion
  -h, --help                Show this help message and exit
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --www-origin)
      WWW_ORIGIN="$2"
      shift 2
      ;;
    --www-origin=*)
      WWW_ORIGIN="${1#*=}"
      shift
      ;;
    --apex-origin)
      APEX_ORIGIN="$2"
      shift 2
      ;;
    --apex-origin=*)
      APEX_ORIGIN="${1#*=}"
      shift
      ;;
    --www-host-header)
      WWW_HOST_HEADER="$2"
      shift 2
      ;;
    --www-host-header=*)
      WWW_HOST_HEADER="${1#*=}"
      shift
      ;;
    --apex-host-header)
      APEX_HOST_HEADER="$2"
      shift 2
      ;;
    --apex-host-header=*)
      APEX_HOST_HEADER="${1#*=}"
      shift
      ;;
    --extra-header)
      EXTRA_HEADERS+=("$2")
      shift 2
      ;;
    --extra-header=*)
      EXTRA_HEADERS+=("${1#*=}")
      shift
      ;;
    --timeout)
      TIMEOUT_SECONDS="$2"
      shift 2
      ;;
    --timeout=*)
      TIMEOUT_SECONDS="${1#*=}"
      shift
      ;;
    --cdn-retries)
      CDN_RETRIES="$2"
      shift 2
      ;;
    --cdn-retries=*)
      CDN_RETRIES="${1#*=}"
      shift
      ;;
    --skip-cdn-hit)
      SKIP_CDN_HIT="true"
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "Unknown option: $1" >&2
      usage >&2
      exit 2
      ;;
  esac
done

WWW_ORIGIN="${WWW_ORIGIN%/}"
APEX_ORIGIN="${APEX_ORIGIN%/}"

FAILURES=0
CHECKS=0

fetch_headers() {
  local url="$1"
  local host_header="$2"
  local curl_args=(-sS -I --max-time "${TIMEOUT_SECONDS}")

  if [[ -n "${host_header}" ]]; then
    curl_args+=(-H "Host: ${host_header}")
  fi

  for header in "${EXTRA_HEADERS[@]}"; do
    curl_args+=(-H "${header}")
  done

  curl "${curl_args[@]}" "${url}" | tr -d '\r'
}

extract_status() {
  awk '/^HTTP\// { print $2; exit }'
}

extract_header() {
  local target_header
  target_header="$(printf '%s' "$1" | tr '[:upper:]' '[:lower:]')"
  awk -v key="${target_header}" '
    BEGIN { IGNORECASE = 1 }
    {
      idx = index($0, ":")
      if (idx > 0) {
        name = tolower(substr($0, 1, idx - 1))
        if (name == key) {
          val = substr($0, idx + 1)
          sub(/^[[:space:]]+/, "", val)
          sub(/[[:space:]]+$/, "", val)
          print val
          exit
        }
      }
    }
  '
}

record_failure() {
  local label="$1"
  local message="$2"
  echo "FAIL [${label}]: ${message}" >&2
  FAILURES=$((FAILURES + 1))
}

assert_security_headers() {
  local label="$1"
  local headers="$2"
  local ok=0

  local hsts xcto xfo refpol permpol csp
  hsts="$(printf '%s\n' "${headers}" | extract_header "strict-transport-security")"
  xcto="$(printf '%s\n' "${headers}" | extract_header "x-content-type-options")"
  xfo="$(printf '%s\n' "${headers}" | extract_header "x-frame-options")"
  refpol="$(printf '%s\n' "${headers}" | extract_header "referrer-policy")"
  permpol="$(printf '%s\n' "${headers}" | extract_header "permissions-policy")"
  csp="$(printf '%s\n' "${headers}" | extract_header "content-security-policy")"

  if [[ "${hsts}" != *"${EXPECTED_HSTS}"* ]]; then
    record_failure "${label}" "expected Strict-Transport-Security containing '${EXPECTED_HSTS}', got '${hsts:-<missing>}'"
    ok=1
  fi

  if [[ "$(printf '%s' "${xcto}" | tr '[:upper:]' '[:lower:]')" != "nosniff" ]]; then
    record_failure "${label}" "expected X-Content-Type-Options 'nosniff', got '${xcto:-<missing>}'"
    ok=1
  fi

  if [[ "$(printf '%s' "${xfo}" | tr '[:lower:]' '[:upper:]')" != "DENY" ]]; then
    record_failure "${label}" "expected X-Frame-Options 'DENY', got '${xfo:-<missing>}'"
    ok=1
  fi

  if [[ "${refpol}" != "strict-origin-when-cross-origin" ]]; then
    record_failure "${label}" "expected Referrer-Policy 'strict-origin-when-cross-origin', got '${refpol:-<missing>}'"
    ok=1
  fi

  if [[ -z "${permpol}" ]]; then
    record_failure "${label}" "missing Permissions-Policy header"
    ok=1
  fi

  if [[ -z "${csp}" ]]; then
    record_failure "${label}" "missing Content-Security-Policy header"
    ok=1
  fi

  return "${ok}"
}

assert_redirect() {
  local label="$1"
  local url="$2"
  local host_header="$3"
  local expected_location="$4"
  local alt_expected_location="${5:-}"

  CHECKS=$((CHECKS + 1))

  local headers
  if ! headers="$(fetch_headers "${url}" "${host_header}")"; then
    record_failure "${label}" "curl request to ${url} failed"
    return
  fi

  local status location cache_control probe_failed=0
  status="$(printf '%s\n' "${headers}" | extract_status)"
  location="$(printf '%s\n' "${headers}" | extract_header "location")"
  cache_control="$(printf '%s\n' "${headers}" | extract_header "cache-control")"

  if [[ "${status}" != "301" ]]; then
    record_failure "${label}" "expected HTTP 301, got HTTP ${status:-<none>} (location='${location:-<missing>}', cache-control='${cache_control:-<missing>}')"
    probe_failed=1
  fi

  if [[ "${location}" != "${expected_location}" && ( -z "${alt_expected_location}" || "${location}" != "${alt_expected_location}" ) ]]; then
    if [[ -n "${alt_expected_location}" ]]; then
      record_failure "${label}" "expected single-hop Location '${expected_location}' (or '${alt_expected_location}'), got '${location:-<missing>}'"
    else
      record_failure "${label}" "expected single-hop Location '${expected_location}', got '${location:-<missing>}'"
    fi
    probe_failed=1
  fi

  if [[ "${cache_control}" != "${EXPECTED_CACHE_CONTROL}" ]]; then
    record_failure "${label}" "expected Cache-Control '${EXPECTED_CACHE_CONTROL}', got '${cache_control:-<missing>}'"
    probe_failed=1
  fi

  if ! assert_security_headers "${label}" "${headers}"; then
    probe_failed=1
  fi

  if [[ "${probe_failed}" -eq 0 ]]; then
    echo "PASS [${label}]: HTTP ${status} -> ${location} (Cache-Control + HSTS + Express security headers verified)"
  fi
}

assert_canonical_ok() {
  local label="$1"
  local url="$2"
  local host_header="$3"

  CHECKS=$((CHECKS + 1))

  local headers
  if ! headers="$(fetch_headers "${url}" "${host_header}")"; then
    record_failure "${label}" "curl request to ${url} failed"
    return
  fi

  local status probe_failed=0
  status="$(printf '%s\n' "${headers}" | extract_status)"

  if [[ "${status}" != "200" ]]; then
    record_failure "${label}" "expected HTTP 200 on canonical apex route, got HTTP ${status:-<none>}"
    probe_failed=1
  fi

  if ! assert_security_headers "${label}" "${headers}"; then
    probe_failed=1
  fi

  if [[ "${probe_failed}" -eq 0 ]]; then
    echo "PASS [${label}]: HTTP ${status} (HSTS + Express security headers verified)"
  fi
}

assert_cdn_cache_hit() {
  local label="www-root-cdn-cache-hit"
  local url="${WWW_ORIGIN}/"

  CHECKS=$((CHECKS + 1))

  local attempt=1
  local last_status=""
  local last_cdn_status=""

  while [[ "${attempt}" -le "${CDN_RETRIES}" ]]; do
    local headers
    if ! headers="$(fetch_headers "${url}" "${WWW_HOST_HEADER}")"; then
      record_failure "${label}" "curl request to ${url} failed on attempt ${attempt}"
      return
    fi

    last_status="$(printf '%s\n' "${headers}" | extract_status)"
    last_cdn_status="$(printf '%s\n' "${headers}" | extract_header "cdn-cache-status" | tr '[:upper:]' '[:lower:]')"

    if [[ "${last_status}" == "301" && "${last_cdn_status}" == "hit" ]]; then
      echo "PASS [${label}]: HTTP ${last_status} with cdn-cache-status: hit (attempt ${attempt}/${CDN_RETRIES})"
      return
    fi

    if [[ "${attempt}" -lt "${CDN_RETRIES}" ]]; then
      sleep "${CDN_RETRY_DELAY_SECONDS}"
    fi
    attempt=$((attempt + 1))
  done

  record_failure "${label}" "expected HTTP 301 with cdn-cache-status: hit after ${CDN_RETRIES} repeat probe(s), got HTTP ${last_status:-<none>} and cdn-cache-status='${last_cdn_status:-<missing>}'"
}

echo "Verifying canonical www and apex redirects..."
echo "  WWW origin:  ${WWW_ORIGIN}"
echo "  Apex origin: ${APEX_ORIGIN}"

# 1. www -> apex single-hop 301 probes
assert_redirect \
  "www-root" \
  "${WWW_ORIGIN}/" \
  "${WWW_HOST_HEADER}" \
  "${APEX_ORIGIN}/"

assert_redirect \
  "www-bairros" \
  "${WWW_ORIGIN}/bairros" \
  "${WWW_HOST_HEADER}" \
  "${APEX_ORIGIN}/bairros"

assert_redirect \
  "www-bairros-trailing-slash" \
  "${WWW_ORIGIN}/bairros/" \
  "${WWW_HOST_HEADER}" \
  "${APEX_ORIGIN}/bairros"

assert_redirect \
  "www-bairros-trailing-slash-query" \
  "${WWW_ORIGIN}/bairros/?utm_source=google" \
  "${WWW_HOST_HEADER}" \
  "${APEX_ORIGIN}/bairros?utm_source=google"

# 2. Apex trailing-slash single-hop 301 probes
assert_redirect \
  "apex-bairros-trailing-slash" \
  "${APEX_ORIGIN}/bairros/" \
  "${APEX_HOST_HEADER}" \
  "/bairros" \
  "${APEX_ORIGIN}/bairros"

assert_redirect \
  "apex-bairros-trailing-slash-query" \
  "${APEX_ORIGIN}/bairros/?utm_source=google" \
  "${APEX_HOST_HEADER}" \
  "/bairros?utm_source=google" \
  "${APEX_ORIGIN}/bairros?utm_source=google"

# 3. Apex canonical route probe
assert_canonical_ok \
  "apex-root" \
  "${APEX_ORIGIN}/" \
  "${APEX_HOST_HEADER}"

# 4. Repeat request CDN cache hit probe on www root
if [[ "${SKIP_CDN_HIT}" == "true" ]]; then
  echo "SKIP [www-root-cdn-cache-hit]: skipped via --skip-cdn-hit"
else
  assert_cdn_cache_hit
fi

if [[ "${FAILURES}" -gt 0 ]]; then
  echo "FAILED: ${FAILURES} assertion(s) failed across ${CHECKS} probe(s)." >&2
  exit 1
fi

echo "PASSED: all ${CHECKS} canonical redirect and header probes succeeded."
