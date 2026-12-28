package main

import (
	"bytes"
	"compress/gzip"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"io/fs"
	"log"
	"mime"
	"net/http"
	"os"
	"path"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

// Einziges Inline-Skript aller Seiten: es markiert, dass JavaScript und 3D verfügbar sind.
// Wer es ändert, muss den Hash anpassen; server_test.go nennt den neuen Wert.
const inlineScriptHash = "sha256-UXeU2E+WvAqraWRp3UHZ/aL6i2hL94IP8a4eQrEn4/A="

const contentSecurityPolicy = "default-src 'self'; " +
	"script-src 'self' '" + inlineScriptHash + "'; " +
	"style-src 'self'; " +
	"img-src 'self' data: blob:; " +
	"media-src 'self' blob:; " +
	"connect-src 'self'; " +
	"object-src 'none'; " +
	"base-uri 'self'; " +
	"form-action 'self'; " +
	"frame-ancestors 'none'"

// Nur diese Adressen sollen in Suchmaschinen erscheinen, nicht die Testumgebung.
var publicHosts = map[string]bool{
	"deplaat.de":     true,
	"www.deplaat.de": true,
}

type page struct {
	body     []byte
	gzipped  []byte
	etag     string
	mimeType string
	modTime  time.Time
}

type site struct {
	files fs.FS
	live  bool // lokale Vorschau: Dateien immer frisch lesen
	mu    sync.RWMutex
	cache map[string]*page
}

func newSite(files fs.FS, live bool) *site {
	return &site{files: files, live: live, cache: map[string]*page{}}
}

func isText(mimeType string) bool {
	return strings.HasPrefix(mimeType, "text/") ||
		strings.Contains(mimeType, "javascript") ||
		strings.Contains(mimeType, "json") ||
		strings.Contains(mimeType, "xml")
}

func (s *site) load(name string) (*page, error) {
	if !s.live {
		s.mu.RLock()
		cached := s.cache[name]
		s.mu.RUnlock()
		if cached != nil {
			return cached, nil
		}
	}

	info, err := fs.Stat(s.files, name)
	if err != nil {
		return nil, err
	}
	if info.IsDir() {
		return nil, fs.ErrNotExist
	}

	body, err := fs.ReadFile(s.files, name)
	if err != nil {
		return nil, err
	}

	sum := sha256.Sum256(body)
	loaded := &page{
		body:     body,
		etag:     hex.EncodeToString(sum[:12]),
		mimeType: mime.TypeByExtension(path.Ext(name)),
		modTime:  info.ModTime(),
	}
	if loaded.mimeType == "" {
		loaded.mimeType = "application/octet-stream"
	}

	if isText(loaded.mimeType) && len(body) > 1024 {
		var packed bytes.Buffer
		writer, _ := gzip.NewWriterLevel(&packed, gzip.BestCompression)
		if _, err := writer.Write(body); err == nil && writer.Close() == nil && packed.Len() < len(body) {
			loaded.gzipped = packed.Bytes()
		}
	}

	if !s.live {
		s.mu.Lock()
		s.cache[name] = loaded
		s.mu.Unlock()
	}
	return loaded, nil
}

func cacheControl(name string) string {
	switch {
	case strings.HasPrefix(name, "vendor/"):
		// Der Ordnername enthält die Version, der Inhalt ändert sich nie.
		return "public, max-age=31536000, immutable"
	case strings.HasPrefix(name, "assets/"):
		return "public, max-age=86400"
	default:
		// Texte, Termine und Gestaltung: immer nachfragen, damit Änderungen sofort sichtbar sind.
		return "no-cache"
	}
}

func (s *site) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	header := w.Header()
	header.Set("Content-Security-Policy", contentSecurityPolicy)
	header.Set("X-Content-Type-Options", "nosniff")
	header.Set("Referrer-Policy", "strict-origin-when-cross-origin")
	header.Set("Permissions-Policy", "camera=(), microphone=(), geolocation=()")

	host := strings.ToLower(r.Host)
	if i := strings.LastIndex(host, ":"); i >= 0 {
		host = host[:i]
	}
	if !publicHosts[host] {
		header.Set("X-Robots-Tag", "noindex, nofollow")
	}

	if r.Method != http.MethodGet && r.Method != http.MethodHead {
		header.Set("Allow", "GET, HEAD")
		http.Error(w, "Methode nicht erlaubt", http.StatusMethodNotAllowed)
		return
	}

	name := strings.TrimPrefix(path.Clean("/"+r.URL.Path), "/")
	if name == "" {
		name = "index.html"
	}

	found, err := s.load(name)
	if err != nil {
		if !errors.Is(err, fs.ErrNotExist) && !errors.Is(err, fs.ErrInvalid) {
			log.Printf("Datei %q: %v", name, err)
		}
		s.notFound(w)
		return
	}

	header.Set("Content-Type", found.mimeType)
	header.Set("Cache-Control", cacheControl(name))

	body, etag := found.body, found.etag
	if found.gzipped != nil {
		header.Set("Vary", "Accept-Encoding")
		if strings.Contains(r.Header.Get("Accept-Encoding"), "gzip") {
			header.Set("Content-Encoding", "gzip")
			body, etag = found.gzipped, etag+"-gz"
		}
	}
	header.Set("ETag", `"`+etag+`"`)
	http.ServeContent(w, r, "", time.Time{}, bytes.NewReader(body))
}

func (s *site) notFound(w http.ResponseWriter) {
	w.Header().Set("Cache-Control", "no-cache")
	missing, err := s.load("404.html")
	if err != nil {
		http.Error(w, "Diese Seite gibt es nicht.", http.StatusNotFound)
		return
	}
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	w.WriteHeader(http.StatusNotFound)
	_, _ = w.Write(missing.body)
}

func init() {
	// Im schlanken Container gibt es keine Liste der Dateitypen.
	for extension, mimeType := range map[string]string{
		".css":  "text/css; charset=utf-8",
		".html": "text/html; charset=utf-8",
		".ics":  "text/calendar; charset=utf-8",
		".jpg":  "image/jpeg",
		".js":   "text/javascript; charset=utf-8",
		".json": "application/json; charset=utf-8",
		".pdf":  "application/pdf",
		".png":  "image/png",
		".svg":  "image/svg+xml",
		".txt":  "text/plain; charset=utf-8",
		".xml":  "application/xml; charset=utf-8",
	} {
		_ = mime.AddExtensionType(extension, mimeType)
	}
}

func main() {
	root := os.Getenv("SITE_ROOT")
	if root == "" {
		root = "/site"
	}
	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}
	root, err := filepath.Abs(root)
	if err != nil {
		log.Fatal(err)
	}

	mux := http.NewServeMux()
	mux.HandleFunc("/healthz", func(w http.ResponseWriter, _ *http.Request) {
		_, _ = w.Write([]byte("ok"))
	})
	mux.Handle("/", newSite(os.DirFS(root), os.Getenv("SITE_LIVE") == "1"))

	server := &http.Server{
		Addr:              ":" + port,
		Handler:           mux,
		ReadHeaderTimeout: 10 * time.Second,
		IdleTimeout:       120 * time.Second,
	}
	log.Printf("De Plaat website listening on :%s", port)
	log.Fatal(server.ListenAndServe())
}
