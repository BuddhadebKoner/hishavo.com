package middleware

import (
	"log"
	"net/http"
	"strings"

	"buddhadeb/goapi/pkg/utils"
)

var allowedRequestHeaders = map[string]struct{}{
	"authorization": {},
	"content-type":  {},
	"x-timezone":    {},
}

func CORS(allowedOrigins []string) func(http.Handler) http.Handler {
	allowed := make(map[string]struct{}, len(allowedOrigins))
	for _, origin := range allowedOrigins {
		allowed[origin] = struct{}{}
	}

	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			origin := r.Header.Get("Origin")
			if origin == "" {
				next.ServeHTTP(w, r)
				return
			}
			w.Header().Add("Vary", "Origin")
			if _, ok := allowed[origin]; !ok {
				writeCORSError(w, http.StatusForbidden, "origin is not allowed")
				return
			}

			w.Header().Set("Access-Control-Allow-Origin", origin)
			w.Header().Set("Access-Control-Allow-Credentials", "true")
			if r.Method == http.MethodOptions {
				w.Header().Add("Vary", "Access-Control-Request-Method")
				w.Header().Add("Vary", "Access-Control-Request-Headers")
				if !validPreflight(r) {
					writeCORSError(w, http.StatusForbidden, "CORS preflight is not allowed")
					return
				}
				w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS")
				w.Header().Set("Access-Control-Allow-Headers", "Authorization, Content-Type, X-Timezone")
				w.Header().Set("Access-Control-Max-Age", "600")
				w.WriteHeader(http.StatusNoContent)
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}

func validPreflight(r *http.Request) bool {
	requestedMethod := r.Header.Get("Access-Control-Request-Method")
	switch requestedMethod {
	case http.MethodGet, http.MethodPost, http.MethodPut, http.MethodPatch, http.MethodDelete:
	default:
		return false
	}

	for _, header := range strings.Split(r.Header.Get("Access-Control-Request-Headers"), ",") {
		header = strings.ToLower(strings.TrimSpace(header))
		if header == "" {
			continue
		}
		if _, ok := allowedRequestHeaders[header]; !ok {
			return false
		}
	}
	return true
}

func writeCORSError(w http.ResponseWriter, statusCode int, message string) {
	if err := utils.WriteErrorResponse(w, statusCode, message); err != nil {
		log.Printf("failed to write CORS error response: %v", err)
	}
}
