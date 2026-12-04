#!/usr/bin/env bash
# Checks the live site against the migration acceptance criteria (AWS-MIGRATION.md, section 3 / 8.1).
#
#   infra/smoke-test.sh                                   # the real domain (after cutover)
#   infra/smoke-test.sh https://dxxxx.cloudfront.net      # the distribution, before a custom domain
#   infra/smoke-test.sh https://asankhyacapital.com --resolve asankhyacapital.com:443:<edge-ip> \
#                                                   --resolve www.asankhyacapital.com:443:<edge-ip>
#                                                         # real hostname, pinned to CloudFront before cutover
set -u
B=${1:-https://asankhyacapital.com}
shift || true
X=("$@")
A=https://asankhyacapital.com
fail=0

check() { # description expected actual
  if [[ "$3" == "$2" ]]; then echo "PASS  $1  [$3]"; else echo "FAIL  $1  expected [$2] got [$3]"; fail=1; fi
}
code() { curl -s -o /dev/null -w '%{http_code}' "${X[@]}" "$1"; }
redir() { curl -s -o /dev/null -w '%{http_code} %{redirect_url}' "${X[@]}" "$1"; }
hdr() { curl -s -o /dev/null -D - "${X[@]}" ${3:+-H "$3"} "$1" | tr -d '\r' | grep -i "^$2:" | head -1 | cut -d' ' -f2-; }

echo "== pages"
for p in / /about /what-does-asankhya-mean /philosophy /bharat-growth-fund /research /team /contact; do
  check "GET $p" 200 "$(code "$B$p")"
done

echo "== redirects"
check "/about.html?utm_source=t" "308 $A/about?utm_source=t" "$(redir "$B/about.html?utm_source=t")"
check "/about/" "308 $A/about" "$(redir "$B/about/")"
check "/index.html" "308 $A/" "$(redir "$B/index.html")"
check "/bharat-fund" "308 $A/bharat-growth-fund" "$(redir "$B/bharat-fund")"
check "/bharat-fund.html?utm_source=t" "308 $A/bharat-growth-fund?utm_source=t" "$(redir "$B/bharat-fund.html?utm_source=t")"
http_base=${B/https:/http:}
http_code=$(curl -s -o /dev/null -w '%{http_code} %{redirect_url}' "${X[@]/:443:/:80:}" "$http_base/about")
check "http -> https" "301 $B/about" "$http_code"
if [[ "$B" == "$A" ]]; then
  check "www -> apex" "308 $A/team" "$(redir "https://www.asankhyacapital.com/team")"
  check "http://www -> https" "301 https://www.asankhyacapital.com/team" "$(curl -s -o /dev/null -w '%{http_code} %{redirect_url}' "${X[@]/:443:/:80:}" http://www.asankhyacapital.com/team)"
fi

echo "== not found"
check "/does-not-exist status" 404 "$(code "$B/does-not-exist")"
branded=$( [[ "$(curl -s "${X[@]}" "$B/does-not-exist")" == "$(curl -s "${X[@]}" "$B/404")" ]] && echo same || echo different)
check "/does-not-exist body = 404.html" same "$branded"

echo "== headers"
check "HTML cache-control" "public, max-age=0, must-revalidate" "$(hdr "$B/" cache-control)"
check "HSTS" "max-age=63072000" "$(hdr "$B/" strict-transport-security)"
check "nosniff" "nosniff" "$(hdr "$B/" x-content-type-options)"
check "referrer-policy" "strict-origin-when-cross-origin" "$(hdr "$B/" referrer-policy)"
check "x-frame-options" "DENY" "$(hdr "$B/" x-frame-options)"
check "HTML content-type" "text/html" "$(hdr "$B/about" content-type | cut -d';' -f1)"
asset=$(curl -s "${X[@]}" "$B/" | grep -o '/assets/[^"]*\.js' | head -1)
check "asset cache-control ($asset)" "public, max-age=31536000, immutable" "$(hdr "$B$asset" cache-control)"
check "asset brotli" "br" "$(hdr "$B$asset" content-encoding 'Accept-Encoding: br')"
check "asset gzip" "gzip" "$(hdr "$B$asset" content-encoding 'Accept-Encoding: gzip')"

echo "== content types"
for pair in "favicon.svg image/svg+xml" "og-image.svg image/svg+xml" "favicon.ico image/" "apple-touch-icon.png image/png" \
            "sitemap.xml xml" "robots.txt text/plain" "media/mumbai-hero.mp4 video/mp4"; do
  set -- $pair
  ct=$(hdr "$B/$1" content-type)
  [[ "$ct" == *"$2"* ]] && check "/$1" ok ok || check "/$1 content-type contains $2" "$2" "$ct"
done
photo=$(curl -s "${X[@]}" "$B/team" | grep -o '/team/[^"]*\.jpg' | head -1)
[[ -n "$photo" ]] && check "$photo" "image/jpeg" "$(hdr "$B$photo" content-type)"

echo "== video range request"
check "mp4 range" "206 video/mp4" "$(curl -s -o /dev/null -r 0-99 -w '%{http_code} %{content_type}' "${X[@]}" "$B/media/mumbai-hero.mp4")"

echo
[[ $fail == 0 ]] && echo "ALL PASSED" || echo "SOME CHECKS FAILED"
exit $fail
