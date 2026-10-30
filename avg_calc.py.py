import json
import logging
import math
import os
import socket
from html import escape
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlencode, urlsplit
from urllib.request import Request, urlopen


logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
LOGGER = logging.getLogger("average_calculator")

# Used when no optional college API is configured or reachable.  These are
# illustrative cutoff ranges, not live admission guarantees.
LOCAL_COLLEGES = [
    {"name": "IIT Delhi", "cutoff": 95, "course": "Engineering", "location": "New Delhi", "website": "https://home.iitd.ac.in/"},
    {"name": "IIT Bombay", "cutoff": 95, "course": "Engineering", "location": "Mumbai", "website": "https://www.iitb.ac.in/"},
    {"name": "Delhi University", "cutoff": 85, "course": "Undergraduate programs", "location": "New Delhi", "website": "https://www.du.ac.in/"},
    {"name": "University of Hyderabad", "cutoff": 75, "course": "Undergraduate programs", "location": "Hyderabad", "website": "https://uohyd.ac.in/"},
    {"name": "University of Calcutta", "cutoff": 70, "course": "Undergraduate programs", "location": "Kolkata", "website": "https://www.caluniv.ac.in/"},
    {"name": "University of Mumbai", "cutoff": 65, "course": "Undergraduate programs", "location": "Mumbai", "website": "https://mu.ac.in/"},
]


def avg_num(a, b, c):
    return (a + b + c) / 3


def _first_query_value(value):
    if isinstance(value, list):
        return value[0] if value else None
    return value


def _normalize_params(raw_params):
    if not isinstance(raw_params, dict):
        return {}
    return {str(key): _first_query_value(value) for key, value in raw_params.items()}


def _safe_numeric(value):
    if value is None:
        return None
    if isinstance(value, str):
        value = value.strip()
        if not value:
            return None
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    if not math.isfinite(number):
        return None
    return number


def recommend_colleges(average):
    """Fetch current college records from a cloud JSON/API endpoint.

    Set COLLEGE_CUTOFF_API_URL (or COLLEGE_DATA_URL) to an http/https endpoint
    that returns a list or {"colleges": [...]} payload. Each record should have
    name and cutoff; optional fields include course, location, photo, or image.
    If COLLEGE_API_KEY is defined, it is sent as a bearer token.
    """
    try:
        average_value = float(_safe_numeric(average) or 0.0)
    except (TypeError, ValueError):
        average_value = 0.0

    cutoff_tolerance = _safe_numeric(os.environ.get("COLLEGE_CUTOFF_TOLERANCE", 5)) or 5
    api_urls = [
        os.environ.get("COLLEGE_AI_API_URL", "").strip(),
        os.environ.get("COLLEGE_CUTOFF_API_URL", "").strip(),
        os.environ.get("COLLEGE_DATA_URL", "").strip(),
    ]

    for api_url in dict.fromkeys(api_urls):
        if not api_url:
            continue

        parsed_url = urlsplit(api_url)
        if parsed_url.scheme not in {"http", "https"} or not parsed_url.netloc:
            continue

        try:
            query = parse_qs(parsed_url.query, keep_blank_values=True)
            query["average"] = [f"{average_value:.2f}"]
            query["country"] = ["India"]
            query["mode"] = ["web-analysis"]
            query["cutoff_tolerance"] = [f"{cutoff_tolerance:.2f}"]
            request_url = parsed_url._replace(query=urlencode(query, doseq=True)).geturl()
            headers = {
                "Accept": "application/json",
                "User-Agent": "AverageCalculator/1.0",
            }
            api_key = os.environ.get("COLLEGE_API_KEY", "").strip()
            if api_key:
                headers["Authorization"] = f"Bearer {api_key}"

            with urlopen(Request(request_url, headers=headers), timeout=3) as response:
                raw_data = response.read()
                payload = json.loads(raw_data.decode("utf-8-sig"))

            if isinstance(payload, dict):
                records = payload.get("colleges")
                if records is None:
                    records = payload.get("data", payload.get("results", []))
            else:
                records = payload

            matches = []
            for record in records if isinstance(records, list) else []:
                if not isinstance(record, dict):
                    continue

                name = str(record.get("name") or record.get("college") or "").strip()
                cutoff = record.get("cutoff")
                if cutoff is None:
                    cutoff = record.get("cut_off", record.get("cutoff_percent"))
                cutoff_number = _safe_numeric(cutoff)
                if not name or cutoff_number is None:
                    continue
                if abs(cutoff_number - average_value) > cutoff_tolerance:
                    continue

                matches.append({
                    "name": name,
                    "cutoff": cutoff_number,
                    "course": str(record.get("course") or ""),
                    "location": str(record.get("location") or ""),
                    "photo": str(record.get("photo") or record.get("image") or ""),
                    "website": str(record.get("website") or record.get("url") or ""),
                    "analysis": str(record.get("analysis") or record.get("reason") or ""),
                })

            if matches:
                return matches[:20]
        except Exception as error:
            LOGGER.warning("College API request failed for %s: %s", api_url, error)
            continue

    matches = [
        college.copy() for college in LOCAL_COLLEGES
        if abs(float(college["cutoff"]) - average_value) <= cutoff_tolerance
    ]
    if not matches:
        matches = sorted(
            (college.copy() for college in LOCAL_COLLEGES),
            key=lambda college: abs(float(college["cutoff"]) - average_value),
        )[:6]
    for college in matches:
        college["photo"] = (
            "https://images.unsplash.com/photo-1564981797816-1043664bf78d"
            "?auto=format&fit=crop&w=256&q=80"
        )
        college["analysis"] = (
            f"Indicative cutoff is {abs(float(college['cutoff']) - average_value):.1f} points "
            "from your average. Verify the current official cutoff."
        )
    return sorted(matches, key=lambda item: abs(float(item["cutoff"]) - average_value))[:20]


FAVICON_SVG = """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" role="img" aria-label="Average Calculator icon">
  <defs>
    <linearGradient id="bg" x1="0%" x2="100%" y1="0%" y2="100%">
      <stop offset="0%" stop-color="#7c8cff"/>
      <stop offset="100%" stop-color="#4a46d1"/>
    </linearGradient>
  </defs>
  <rect width="64" height="64" rx="18" fill="url(#bg)"/>
  <path d="M18 42V22h6.5l7 12.3V22h6.5v20h-6.5L24.5 29.7V42H18zm21.5 0V22h6.6v20h-6.6z" fill="#fff"/>
</svg>
"""

WEB_MANIFEST = {
    "name": "Average Calculator",
    "short_name": "AverageCalc",
    "start_url": "/",
    "display": "standalone",
    "background_color": "#dce8ff",
    "theme_color": "#635bff",
    "icons": [
        {
            "src": "/favicon.svg",
            "sizes": "any",
            "type": "image/svg+xml",
            "purpose": "any maskable"
        }
    ]
}

HTML = """<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="description" content="Calculate your average marks, see your result status, and discover college cutoff options.">
  <meta name="theme-color" content="#635bff">
  <meta name="robots" content="index,follow">
  <meta name="color-scheme" content="light">
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <link rel="manifest" href="/site.webmanifest">
  <title>Average Calculator</title>
  <style>
    :root {
      color-scheme: light;
      --primary: #635bff;
      --primary-dark: #4b45d6;
      --ink: #172033;
      --muted: #667085;
      --surface: rgba(255, 255, 255, .22);
      --glass-border: rgba(255, 255, 255, .6);
    }
    * { box-sizing: border-box; }
    body {
      position: relative;
      overflow-x: hidden;
      overflow-y: auto;
      min-height: 100vh;
      display: grid;
      place-items: center;
      margin: 0;
      padding: clamp(24px, 5vw, 72px);
      font-family: Inter, ui-sans-serif, system-ui, -apple-system, sans-serif;
      color: var(--ink);
      background: #dce8ff;
      isolation: isolate;
    }
    body::before, body::after {
      content: "";
      position: absolute;
      z-index: -1;
      width: 52vw;
      height: 52vw;
      min-width: 420px;
      min-height: 420px;
      border-radius: 42% 58% 63% 37% / 39% 44% 56% 61%;
      filter: blur(2px);
      opacity: .9;
      transform: rotate(22deg);
      box-shadow: inset 32px 32px 70px rgba(255,255,255,.55),
                  inset -35px -35px 80px rgba(50,65,180,.2),
                  30px 38px 90px rgba(70,88,180,.23);
      background: linear-gradient(135deg, rgba(255,255,255,.82), rgba(137,155,255,.42) 38%, rgba(84,71,220,.62));
    }
    body::before { top: -24vw; left: -14vw; }
    body::after {
      right: -18vw;
      bottom: -28vw;
      transform: rotate(-28deg) scale(.9);
      background: linear-gradient(135deg, rgba(102,228,255,.55), rgba(101,92,255,.65) 48%, rgba(255,255,255,.52));
    }
    form {
      position: relative;
      overflow: hidden;
      width: min(100%, 480px);
      padding: clamp(30px, 7vw, 58px);
      background: var(--surface);
      border: 1px solid var(--glass-border);
      border-radius: 30px;
      box-shadow: 0 30px 90px rgba(38, 45, 93, .22),
                  inset 0 1px 0 rgba(255,255,255,.8),
                  inset 0 -1px 0 rgba(255,255,255,.25);
      backdrop-filter: blur(28px) saturate(160%);
      -webkit-backdrop-filter: blur(28px) saturate(160%);
    }
    form::before {
      content: "";
      position: absolute;
      inset: 0;
      pointer-events: none;
      background: linear-gradient(125deg, rgba(255,255,255,.38), transparent 28%, transparent 72%, rgba(255,255,255,.18));
    }
    .eyebrow {
      margin: 0 0 8px;
      font-size: .72rem;
      font-weight: 800;
      letter-spacing: .16em;
      color: var(--primary-dark);
      text-transform: uppercase;
    }
    h1 { margin: 0 0 8px; font-size: 2rem; letter-spacing: -.04em; }
    .intro { margin: 0 0 24px; color: var(--muted); line-height: 1.5; }
    .fields { display: grid; gap: 14px; }
    label { font-size: .86rem; font-weight: 700; color: #344054; }
    input {
      display: block;
      margin-top: 7px;
      border: 1px solid #d0d5dd;
      border-radius: 10px;
      background: #fff;
      color: var(--ink);
      transition: border-color .2s, box-shadow .2s;
    }
    input:focus {
      outline: none;
      border-color: var(--primary);
      box-shadow: 0 0 0 4px rgba(99, 91, 255, .14);
    }
    input, button {
      box-sizing: border-box;
      width: 100%;
      padding: 10px;
      font: inherit;
    }
    button {
      color: white;
      margin-top: 22px;
      padding: 13px;
      font-weight: 700;
      background: var(--primary);
      border: 0;
      border-radius: 10px;
      cursor: pointer;
      transition: transform .2s, background .2s, box-shadow .2s;
    }
    button:hover { background: var(--primary-dark); transform: translateY(-1px); box-shadow: 0 8px 18px rgba(99, 91, 255, .25); }
    button:active { transform: translateY(0); }
    button:disabled { opacity: .7; cursor: wait; }
    .result {
      margin-top: 24px;
      padding: 18px;
      color: #27304a;
      font-weight: 600;
      line-height: 1.6;
      background: #f1f3ff;
      border-radius: 12px;
      animation: rise .3s ease-out;
    }
    .result ul { margin: 8px 0 12px; padding-left: 22px; font-weight: 400; }
    .result small { color: var(--muted); font-weight: 400; }
    .college-list { display: grid; gap: 14px; margin: 16px 0; }
    .college-card {
      display: flex; align-items: center; gap: 14px; padding: 14px;
      border: 1px solid rgba(255,255,255,.75); border-radius: 20px;
      background: linear-gradient(135deg, rgba(255,255,255,.72), rgba(190,213,255,.3));
      box-shadow: 8px 10px 18px rgba(55,75,150,.18), inset 3px 3px 8px rgba(255,255,255,.8), inset -4px -5px 10px rgba(80,90,180,.12);
      transform: translateZ(0); transition: transform .2s, box-shadow .2s;
    }
    .college-card:hover { transform: translateY(-3px) rotateX(2deg); box-shadow: 12px 16px 25px rgba(55,75,150,.24), inset 3px 3px 8px rgba(255,255,255,.8); }
    .college-photo { width: 68px; height: 68px; object-fit: cover; flex: 0 0 68px; border-radius: 16px; box-shadow: 4px 5px 10px rgba(55,75,150,.25); }
    .college-name { display: block; font-weight: 800; color: #202b59; }
    .college-meta { display: block; margin-top: 4px; font-size: .82rem; color: var(--muted); }
    .college-analysis { display: block; margin-top: 6px; font-size: .82rem; color: #344054; font-weight: 400; }
    .college-link { display: inline-block; margin-top: 7px; font-size: .8rem; color: var(--primary-dark); }
    @keyframes rise { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
    @media (max-width: 480px) { body { padding: 14px; } h1 { font-size: 1.7rem; } }
  </style>
</head>
<body>
  <main>
    <form id="average-form" method="get" action="/" aria-label="Average calculator form">
      <header>
        <p class="eyebrow">ACADEMIC PLANNER</p>
        <h1>Average Calculator</h1>
      </header>
    <p class="intro">Enter your three marks to discover your average and search the web for many college options.</p>
      <div class="fields">
        <label for="mark-a">First mark<input id="mark-a" type="number" name="a" step="any" min="0" max="100" inputmode="decimal" placeholder="e.g. 78" required></label>
        <label for="mark-b">Second mark<input id="mark-b" type="number" name="b" step="any" min="0" max="100" inputmode="decimal" placeholder="e.g. 84" required></label>
        <label for="mark-c">Third mark<input id="mark-c" type="number" name="c" step="any" min="0" max="100" inputmode="decimal" placeholder="e.g. 91" required></label>
      </div>
      <button type="submit">Calculate average</button>
      __RESULT__
    </form>
  </main>
<script>
  const form = document.getElementById('average-form');
  if (form) {
    form.addEventListener('submit', function () {
      if (!this.checkValidity()) return;
      const button = this.querySelector('button');
      if (!button) return;
      button.disabled = true;
      button.textContent = 'Calculating…';
    });
  }
</script>
</body>
</html>"""


class ReusableThreadingHTTPServer(ThreadingHTTPServer):
    """Permit quick restarts and handle browser requests independently."""

    allow_reuse_address = True
    daemon_threads = True

    def server_bind(self):
        # Keep the listener reachable through cloud proxies and LAN clients.
        self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_KEEPALIVE, 1)
        super().server_bind()


class AverageHandler(BaseHTTPRequestHandler):
    server_version = "AverageCalculator/1.0"

    @staticmethod
    def parse_marks(values):
        """Normalize request data into three validated numeric marks."""
        if not isinstance(values, dict):
            raise ValueError("Expected three marks")

        normalized_values = _normalize_params(values)
        numbers = []
        for key in ("a", "b", "c"):
            raw_value = normalized_values.get(key)
            number = _safe_numeric(raw_value)
            if number is None or not 0 <= number <= 100:
                raise ValueError(f"Invalid number for {key}")
            numbers.append(number)

        if len(numbers) != 3:
            raise ValueError("Expected three marks")
        return numbers

    @staticmethod
    def calculate_values(values):
        """Validate three marks and return the calculated result."""
        numbers = AverageHandler.parse_marks(values)
        average = avg_num(*numbers)
        status = "PASS" if average > 50 else (
            "CAN RE-APPEAR" if math.isclose(average, 50.0) else "FAIL"
        )
        return numbers, average, status

    def send_json(self, payload, status=200):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        """Handle browser preflight requests for the calculator API."""
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")
        self.send_header("Access-Control-Max-Age", "86400")
        self.end_headers()

    def send_page(self, result=""):
        # Use a dedicated placeholder so CSS braces do not interfere with
        # rendering, while keeping the page template explicit and safe.
        page = HTML.replace("__RESULT__", str(result or ""))
        body = page.encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0")
        self.send_header("Pragma", "no-cache")
        self.send_header("Expires", "0")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "SAMEORIGIN")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        try:
            self.wfile.write(body)
        except (BrokenPipeError, ConnectionResetError, OSError):
            # A browser can cancel a request without it being an application error.
            pass

    def log_message(self, format, *args):
        # Keep request logging useful on hosted platforms without exposing a
        # misleading localhost URL to users.
        LOGGER.info("%s - %s", self.address_string(), format % args)

    def build_result_html(self, average, status, colleges=None):
        colleges = colleges or []
        college_cards = []
        try:
            average_number = float(_safe_numeric(average) or 0.0)
        except (TypeError, ValueError):
            average_number = 0.0

        for college in colleges:
            if not isinstance(college, dict):
                continue
            name = escape(str(college.get("name") or college.get("college") or "")).strip()
            if not name:
                continue
            photo = str(college.get("photo") or college.get("image") or "").strip()
            if not photo or not photo.lower().startswith(("https://", "http://")):
                photo = "https://images.unsplash.com/photo-1564981797816-1043664bf78d?auto=format&fit=crop&w=256&q=80"
            photo = escape(photo, quote=True)
            cutoff = college.get("cutoff")
            if cutoff is None:
                continue
            cutoff_value = _safe_numeric(cutoff)
            cutoff_text = str(cutoff_value if cutoff_value is not None else cutoff).strip()
            meta_parts = ["Cutoff: " + escape(cutoff_text)]
            if cutoff_value is not None:
                meta_parts[0] += "%"
            if college.get("course"):
                meta_parts.append(escape(str(college.get("course"))))
            if college.get("location"):
                meta_parts.append(escape(str(college.get("location"))))
            meta = " · ".join(meta_parts)
            link = college.get("website") or college.get("url")
            link_html = ""
            if link:
                safe_link = escape(str(link), quote=True)
                link_html = (
                    f'<a class="college-link" href="{safe_link}" target="_blank" '
                    'rel="noopener noreferrer">Visit official website</a>'
                )
            analysis = college.get("analysis")
            analysis_html = (
                f'<span class="college-analysis">{escape(str(analysis))}</span>'
                if analysis is not None and str(analysis).strip()
                else ""
            )
            college_cards.append(
                f'<article class="college-card"><img class="college-photo" src="{photo}" alt="{name} campus photo" loading="lazy" referrerpolicy="no-referrer" onerror="this.onerror=null;this.src=\'https://images.unsplash.com/photo-1564981797816-1043664bf78d?auto=format&fit=crop&w=256&q=80\';">'
                f'<div><span class="college-name">{name}</span><span class="college-meta">{meta}</span>{analysis_html}{link_html}</div></article>'
            )

        college_list = "".join(college_cards) or '<p><small>No matching college was found for this average. Cutoffs are indicative; check each official website before applying.</small></p>'
        safe_status = escape(str(status or "RESULT"))
        return (
            '<div class="result" role="status" aria-live="polite">'
            f'Average: {average_number:.2f}<br>Result: {safe_status}'
            '<br><br>College options and live web searches based on your marks:'
            f'<div class="college-list">{college_list}</div>'
            '<small>Indicative cutoffs only. Admissions vary by course, entrance exam, category, and year.</small>'
            '</div>'
        )

    def get_values_from_request(self):
        if self.command != "POST":
            return parse_qs(urlsplit(self.path).query, keep_blank_values=True)

        try:
            length = int(self.headers.get("Content-Length", "0") or "0")
        except (TypeError, ValueError):
            length = 0

        raw_data = self.rfile.read(length) if length > 0 else b""
        return parse_qs(raw_data.decode("utf-8", errors="replace"), keep_blank_values=True)

    def do_GET(self):
        path = urlsplit(self.path).path
        if path == "/api/calculate":
            try:
                values = parse_qs(urlsplit(self.path).query, keep_blank_values=True)
                marks, average, status = self.calculate_values(values)
                self.send_json({
                    "marks": marks,
                    "average": round(average, 2),
                    "status": status,
                    "colleges": recommend_colleges(average),
                })
            except ValueError as error:
                self.send_json({"error": str(error)}, 400)
            except Exception:
                LOGGER.exception("Could not generate API results")
                self.send_json(
                    {"error": "Results could not be loaded. Please try again."},
                    500,
                )
            return
        if path == "/health":
            body = b'{"status":"ok"}'
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        if path == "/favicon.svg":
            body = FAVICON_SVG.encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "image/svg+xml; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        if path == "/favicon.ico":
            body = FAVICON_SVG.encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "image/svg+xml; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        if path == "/robots.txt":
            body = b"User-agent: *\nAllow: /\n"
            self.send_response(200)
            self.send_header("Content-Type", "text/plain; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        if path == "/site.webmanifest":
            body = json.dumps(WEB_MANIFEST, separators=(",", ":")).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/manifest+json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        if path != "/":
            self.send_error(404, "Page not found")
            return

        params = parse_qs(urlsplit(self.path).query, keep_blank_values=True)
        normalized = _normalize_params(params)
        if any(normalized.get(key) is not None for key in ("a", "b", "c")):
            try:
                numbers = self.parse_marks(normalized)
                average = avg_num(*numbers)
                status = "PASS" if average > 50 else (
                    "CAN RE-APPEAR" if math.isclose(average, 50.0) else "FAIL"
                )
                try:
                    colleges = recommend_colleges(average)
                except Exception:
                    LOGGER.exception("Could not load college recommendations")
                    colleges = []
                self.send_page(self.build_result_html(average, status, colleges))
                return
            except ValueError:
                self.send_page('<div class="result">Please enter valid numbers.</div>')
                return
            except Exception:
                LOGGER.exception("Could not render calculator results")
                self.send_page('<div class="result">Results could not be loaded. Please try again.</div>')
                return

        avg = normalized.get("avg")
        status = normalized.get("status")
        if avg is not None and status is not None:
            try:
                average = float(avg)
                self.send_page(self.build_result_html(average, str(status)))
                return
            except (TypeError, ValueError):
                pass

        self.send_page()

    def do_POST(self):
        path = urlsplit(self.path).path
        if path == "/api/calculate":
            values = self.get_values_from_request()
            flattened = {key: _first_query_value(val) for key, val in values.items()}
            try:
                marks, average, status = self.calculate_values(flattened)
                self.send_json({
                    "marks": marks,
                    "average": round(average, 2),
                    "status": status,
                    "colleges": recommend_colleges(average),
                })
            except ValueError as error:
                self.send_json({"error": str(error)}, 400)
            except Exception:
                LOGGER.exception("Could not generate API results")
                self.send_json(
                    {"error": "Results could not be loaded. Please try again."},
                    500,
                )
            return
        if path != "/":
            self.send_error(404, "Page not found")
            return
        values = self.get_values_from_request()
        flattened = _normalize_params(values)
        try:
            numbers = self.parse_marks(flattened)
            average = avg_num(*numbers)
            if average > 50:
                status = "PASS"
            elif math.isclose(average, 50.0):
                status = "CAN RE-APPEAR"
            else:
                status = "FAIL"

            try:
                colleges = recommend_colleges(average)
            except Exception:
                LOGGER.exception("Could not load college recommendations for POST")
                colleges = []

            result = self.build_result_html(average, status, colleges)
            self.send_page(result)
            return
        except ValueError as error:
            LOGGER.warning("Invalid POST request: %s", error)
            self.send_page('<div class="result">Please enter valid numbers.</div>')
            return
        except Exception:
            LOGGER.exception("Could not render POST results")
            self.send_page(
                '<div class="result">Results could not be loaded. Please try again.</div>'
            )

    def do_HEAD(self):
        path = urlsplit(self.path).path
        if path == "/health":
            body = b'{"status":"ok"}'
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            return
        if path in {"/favicon.svg", "/favicon.ico"}:
            body = FAVICON_SVG.encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "image/svg+xml; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            return
        if path == "/robots.txt":
            body = b"User-agent: *\nAllow: /\n"
            self.send_response(200)
            self.send_header("Content-Type", "text/plain; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            return
        if path == "/site.webmanifest":
            body = json.dumps(WEB_MANIFEST, separators=(",", ":")).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/manifest+json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            return
        if path != "/":
            self.send_error(404, "Page not found")
            return
        # HEAD responses contain the same headers as GET responses, but no body.
        page = HTML.replace("__RESULT__", "")
        body = page.encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0")
        self.send_header("Pragma", "no-cache")
        self.send_header("Expires", "0")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "SAMEORIGIN")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()


def lambda_handler(event, context):
    """AWS Lambda entry point for an API Gateway HTTP API."""
    if not isinstance(event, dict):
        return {
            "statusCode": 400,
            "headers": {"Content-Type": "application/json; charset=utf-8"},
            "body": json.dumps({"error": "Invalid request"}),
        }
    request_context = event.get("requestContext") or {}
    if not isinstance(request_context, dict):
        request_context = {}
    http_context = request_context.get("http") or {}
    if not isinstance(http_context, dict):
        http_context = {}
    method = str(http_context.get("method") or event.get("httpMethod", "GET")).upper()
    path = urlsplit(str(event.get("rawPath") or event.get("path") or "/")).path or "/"
    # Hosted gateways may append a trailing slash to the endpoint.
    if path != "/":
        path = path.rstrip("/") or "/"

    cors_headers = {
        "Content-Type": "application/json; charset=utf-8",
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type, Authorization",
        "Cache-Control": "no-store",
    }
    if method == "OPTIONS":
        return {"statusCode": 204, "headers": cors_headers, "body": ""}

    def _first_param(value):
        if isinstance(value, list):
            return value[0] if value else None
        return value

    if path == "/health":
        return {
            "statusCode": 200,
            "headers": {"Content-Type": "application/json; charset=utf-8"},
            "body": '{"status":"ok"}',
        }

    if path in {"/favicon.svg", "/favicon.ico"}:
        return {
            "statusCode": 200,
            "headers": {
                "Content-Type": "image/svg+xml; charset=utf-8",
                "Cache-Control": "no-store",
            },
            "body": FAVICON_SVG,
        }

    if path == "/robots.txt":
        return {
            "statusCode": 200,
            "headers": {
                "Content-Type": "text/plain; charset=utf-8",
                "Cache-Control": "no-store",
            },
            "body": "User-agent: *\nAllow: /\n",
        }

    if path == "/site.webmanifest":
        return {
            "statusCode": 200,
            "headers": {
                "Content-Type": "application/manifest+json; charset=utf-8",
                "Cache-Control": "no-store",
            },
            "body": json.dumps(WEB_MANIFEST, separators=(",", ":")),
        }

    query_parameters = event.get("queryStringParameters") or {}
    if not isinstance(query_parameters, dict):
        query_parameters = {}
    params = _normalize_params(query_parameters)
    if method == "POST":
        raw_body = event.get("body") or ""
        try:
            if isinstance(raw_body, bytes):
                raw_body = raw_body.decode("utf-8", errors="replace")
            if event.get("isBase64Encoded"):
                import base64
                raw_body = base64.b64decode(str(raw_body), validate=True).decode("utf-8")
            headers = event.get("headers") or {}
            content_type = next(
                (str(value).lower() for key, value in headers.items()
                 if str(key).lower() == "content-type"), ""
            ) if isinstance(headers, dict) else ""
            if "application/json" in content_type:
                json_body = json.loads(str(raw_body) or "{}")
                if not isinstance(json_body, dict):
                    raise ValueError("JSON body must be an object")
                params.update(_normalize_params(json_body))
            else:
                params.update(_normalize_params(parse_qs(str(raw_body), keep_blank_values=True)))
        except (ValueError, UnicodeDecodeError, TypeError):
            return {
                "statusCode": 400,
                "headers": {"Content-Type": "text/plain; charset=utf-8"},
                "body": "Invalid request body",
            }

    if path == "/api/calculate" and method not in {"GET", "POST", "HEAD"}:
        return {
            "statusCode": 405,
            "headers": {
                "Content-Type": "application/json; charset=utf-8",
                "Allow": "GET, POST, HEAD",
            },
            "body": json.dumps({"error": "Method not allowed"}),
        }

    if path == "/api/calculate":
        try:
            numbers = []
            for key in ("a", "b", "c"):
                raw_value = params.get(key)
                if raw_value is None:
                    raise KeyError(key)
                value = _safe_numeric(raw_value)
                if value is None or not 0 <= value <= 100:
                    raise ValueError(key)
                numbers.append(value)

            average = avg_num(*numbers)
            status = "PASS" if average > 50 else (
                "CAN RE-APPEAR" if math.isclose(average, 50.0) else "FAIL"
            )
            try:
                colleges = recommend_colleges(average)
            except Exception:
                colleges = []
            return {
                "statusCode": 200,
                "headers": {
                    "Content-Type": "application/json; charset=utf-8",
                    "Cache-Control": "no-store",
                    "Access-Control-Allow-Origin": "*",
                },
                "body": json.dumps(
                    {
                        "marks": numbers,
                        "average": round(average, 2),
                        "status": status,
                        "colleges": colleges,
                    },
                    ensure_ascii=False,
                ),
            }
        except (KeyError, TypeError, ValueError):
            return {
                "statusCode": 400,
                "headers": {
                    "Content-Type": "application/json; charset=utf-8",
                    "Cache-Control": "no-store",
                    "Access-Control-Allow-Origin": "*",
                },
                "body": json.dumps({"error": "Please enter valid numbers."}, ensure_ascii=False),
            }

    if method == "HEAD" and path == "/":
        return {
            "statusCode": 200,
            "headers": {
                "Content-Type": "text/html; charset=utf-8",
                "Cache-Control": "no-store",
            },
            "body": "",
        }

    if path != "/" or method not in {"GET", "POST", "HEAD"}:
        return {
            "statusCode": 404,
            "headers": {"Content-Type": "text/plain; charset=utf-8"},
            "body": "Page not found",
        }

    result = ""
    try:
        numbers = []
        for key in ("a", "b", "c"):
            raw_value = params.get(key)
            if raw_value is None:
                raise KeyError(key)
            value = _safe_numeric(raw_value)
            if value is None or not 0 <= value <= 100:
                raise ValueError(key)
            numbers.append(value)

        if len(numbers) != 3:
            raise ValueError("Expected three marks")

        average = avg_num(*numbers)
        status = "PASS" if average > 50 else ("CAN RE-APPEAR" if math.isclose(average, 50.0) else "FAIL")
        try:
            colleges = recommend_colleges(average)
        except Exception:
            colleges = []
        renderer = AverageHandler.__new__(AverageHandler)
        result = renderer.build_result_html(average, status, colleges)
    except (KeyError, TypeError, ValueError):
        if any(params.get(key) is not None for key in ("a", "b", "c")):
            result = '<div class="result">Please enter valid numbers.</div>'

    return {
        "statusCode": 200,
        "headers": {"Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store"},
        "body": HTML.replace("__RESULT__", result),
    }


if __name__ == "__main__":
    # Bind to every interface so the site is reachable by a cloud host,
    # container, or LAN address instead of only from the local machine.
    # Hosted services require binding to all interfaces. Their assigned port
    # is supplied through PORT (SERVER_PORT is supported by some platforms).
    host = os.environ.get("HOST", "0.0.0.0").strip() or "0.0.0.0"
    try:
        port = int(os.environ.get("PORT") or os.environ.get("SERVER_PORT") or "8000")
    except (TypeError, ValueError):
        port = 8000
    if not 1 <= port <= 65535:
        port = 8000
    try:
        server = ReusableThreadingHTTPServer((host, port), AverageHandler)
    except OSError as error:
        LOGGER.error("Could not bind web server to %s:%s: %s", host, port, error)
        raise SystemExit(
            f"Could not start the website on {host}:{port}. "
            "Check that the port is available and allowed through the firewall."
        ) from error
    public_url = os.environ.get("PUBLIC_URL", "").strip().rstrip("/")
    if public_url:
        print(f"Open {public_url}")
    else:
        # 0.0.0.0 is a bind address, not a URL users can open.
        print(f"Open http://127.0.0.1:{port}")
        if host in {"0.0.0.0", "", "::"}:
            try:
                lan_ip = socket.gethostbyname(socket.gethostname())
            except OSError:
                lan_ip = ""
            if lan_ip and lan_ip != "127.0.0.1":
                print(f"LAN URL: http://{lan_ip}:{port}")
        else:
            print(f"Open http://{host}:{port}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()