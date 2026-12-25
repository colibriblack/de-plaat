package main

import (
	"compress/gzip"
	"crypto/sha256"
	"encoding/base64"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"testing"
	"testing/fstest"
)

func request(t *testing.T, handler http.Handler, target, host, encoding string) *http.Response {
	t.Helper()
	r := httptest.NewRequest(http.MethodGet, target, nil)
	r.Host = host
	if encoding != "" {
		r.Header.Set("Accept-Encoding", encoding)
	}
	w := httptest.NewRecorder()
	handler.ServeHTTP(w, r)
	return w.Result()
}

func testSite() *site {
	return newSite(fstest.MapFS{
		"index.html":           {Data: []byte(strings.Repeat("<p>Moin</p>", 300))},
		"404.html":             {Data: []byte("Diese Rille gibt es nicht.")},
		"termine/archiv.html":  {Data: []byte("Archiv")},
		"vendor/lib-1/a.js":    {Data: []byte("export {}")},
		"assets/bild.jpg":      {Data: []byte("jpg")},
		"data/geheim/.gitkeep": {Data: []byte("")},
	}, false)
}

func TestSeiten(t *testing.T) {
	s := testSite()
	cases := []struct {
		target string
		status int
		cache  string
		mime   string
	}{
		{"/", 200, "no-cache", "text/html; charset=utf-8"},
		{"/termine/archiv.html", 200, "no-cache", "text/html; charset=utf-8"},
		{"/vendor/lib-1/a.js", 200, "public, max-age=31536000, immutable", "text/javascript; charset=utf-8"},
		{"/assets/bild.jpg", 200, "public, max-age=86400", "image/jpeg"},
		{"/gibtsnicht", 404, "no-cache", "text/html; charset=utf-8"},
		{"/termine/", 404, "no-cache", "text/html; charset=utf-8"},
		{"/../server.go", 404, "no-cache", "text/html; charset=utf-8"},
	}
	for _, c := range cases {
		res := request(t, s, c.target, "www.deplaat.de", "")
		if res.StatusCode != c.status || res.Header.Get("Cache-Control") != c.cache || res.Header.Get("Content-Type") != c.mime {
			t.Errorf("%s: %d %q %q", c.target, res.StatusCode, res.Header.Get("Cache-Control"), res.Header.Get("Content-Type"))
		}
		if res.Header.Get("Content-Security-Policy") == "" || res.Header.Get("X-Content-Type-Options") != "nosniff" {
			t.Errorf("%s: Schutz-Header fehlen", c.target)
		}
	}
}

func TestSuchmaschinen(t *testing.T) {
	s := testSite()
	for host, want := range map[string]string{
		"www.deplaat.de":       "",
		"deplaat.de:443":       "",
		"de-plaat-test.intern": "noindex, nofollow",
	} {
		if got := request(t, s, "/", host, "").Header.Get("X-Robots-Tag"); got != want {
			t.Errorf("%s: X-Robots-Tag %q, erwartet %q", host, got, want)
		}
	}
}

func TestKomprimierungUndZwischenspeicher(t *testing.T) {
	s := testSite()
	res := request(t, s, "/", "www.deplaat.de", "gzip, br")
	if res.Header.Get("Content-Encoding") != "gzip" || res.Header.Get("Vary") != "Accept-Encoding" {
		t.Fatalf("nicht komprimiert: %v", res.Header)
	}
	reader, err := gzip.NewReader(res.Body)
	if err != nil {
		t.Fatal(err)
	}
	body, _ := io.ReadAll(reader)
	if !strings.HasPrefix(string(body), "<p>Moin</p>") {
		t.Fatal("falscher Inhalt")
	}

	r := httptest.NewRequest(http.MethodGet, "/", nil)
	r.Header.Set("Accept-Encoding", "gzip")
	r.Header.Set("If-None-Match", res.Header.Get("ETag"))
	w := httptest.NewRecorder()
	s.ServeHTTP(w, r)
	if w.Code != http.StatusNotModified {
		t.Fatalf("erwartet 304, bekommen %d", w.Code)
	}
}

func TestNurLesen(t *testing.T) {
	w := httptest.NewRecorder()
	testSite().ServeHTTP(w, httptest.NewRequest(http.MethodPost, "/", nil))
	if w.Code != http.StatusMethodNotAllowed {
		t.Fatalf("POST: %d", w.Code)
	}
}

// Jede HTML-Seite muss zur Sicherheitsregel passen: genau das erlaubte
// Inline-Skript, keine style-Attribute, keine Skripte von fremden Servern.
func TestSeitenPassenZurSicherheitsregel(t *testing.T) {
	pages, _ := filepath.Glob("*.html")
	more, _ := filepath.Glob("termine/*.html")
	pages = append(pages, more...)
	if len(pages) < 8 {
		t.Fatalf("zu wenige Seiten gefunden: %v", pages)
	}
	inline := regexp.MustCompile(`(?s)<script>(.*?)</script>`)
	external := regexp.MustCompile(`<(?:script|link|img|iframe)[^>]+(?:src|href)="(https?:)?//[^"]*"`)
	local := regexp.MustCompile(`(?:src|href)="(/[^"#?]*)`)
	for _, name := range pages {
		body, err := os.ReadFile(name)
		if err != nil {
			t.Fatal(err)
		}
		html := string(body)
		scripts := inline.FindAllStringSubmatch(html, -1)
		if len(scripts) != 1 {
			t.Errorf("%s: %d Inline-Skripte", name, len(scripts))
			continue
		}
		sum := sha256.Sum256([]byte(scripts[0][1]))
		if "sha256-"+base64.StdEncoding.EncodeToString(sum[:]) != inlineScriptHash {
			t.Errorf("%s: Inline-Skript passt nicht zum erlaubten Hash sha256-%s", name, base64.StdEncoding.EncodeToString(sum[:]))
		}
		if strings.Contains(html, ` style="`) {
			t.Errorf("%s: style-Attribut wird vom Browser blockiert", name)
		}
		for _, match := range external.FindAllString(html, -1) {
			if !strings.Contains(match, `rel="canonical"`) {
				t.Errorf("%s: fremde Quelle %s", name, match)
			}
		}
		for _, match := range local.FindAllStringSubmatch(html, -1) {
			if match[1] == "/" {
				continue
			}
			if _, err := os.Stat("." + match[1]); err != nil {
				t.Errorf("%s: %s fehlt", name, match[1])
			}
		}
	}
}

// Der Container bekommt nur, was im Dockerfile steht.
func TestDockerfileVollstaendig(t *testing.T) {
	docker, err := os.ReadFile("Dockerfile")
	if err != nil {
		t.Fatal(err)
	}
	for _, needed := range []string{"404.html", "events.js", "css/", "js/", "vendor/", "assets/", "data/", "termine/"} {
		if !strings.Contains(string(docker), needed) {
			t.Errorf("Dockerfile kopiert %s nicht", needed)
		}
	}
}
