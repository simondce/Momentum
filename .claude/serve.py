# Local dev server with correct MIME types for ES modules.
# (Python's default http.server serves .js as text/plain on Windows,
#  which browsers reject for module scripts. GitHub Pages is fine.)
import http.server
import socketserver
import os

os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

PORT = 8123


class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        ".js": "text/javascript",
        ".mjs": "text/javascript",
        ".css": "text/css",
        ".json": "application/json",
        ".svg": "image/svg+xml",
        ".html": "text/html",
    }

    def end_headers(self):
        # No caching during dev so edits show immediately.
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def copyfile(self, source, outputfile):
        # The browser often drops a connection mid-transfer (e.g. on refresh).
        # That's harmless — swallow it instead of dumping a scary traceback.
        try:
            super().copyfile(source, outputfile)
        except (ConnectionAbortedError, ConnectionResetError, BrokenPipeError):
            pass

    def log_message(self, fmt, *args):
        # Quietly ignore Chrome DevTools' automatic probe (always 404s).
        if "com.chrome.devtools.json" in (args[0] if args else ""):
            return
        super().log_message(fmt, *args)


class ThreadingHTTPServer(socketserver.ThreadingMixIn, socketserver.TCPServer):
    daemon_threads = True
    allow_reuse_address = True


with ThreadingHTTPServer(("", PORT), Handler) as httpd:
    print(f"Serving on http://localhost:{PORT}")
    httpd.serve_forever()
