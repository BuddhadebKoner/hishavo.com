package config

import (
	"fmt"
	"net/http"
	"net/url"
	"os"
	"strconv"
	"strings"
	"time"
)

type AuthConfig struct {
	JWTSecret          []byte
	AccessTokenExpiry  time.Duration
	RefreshTokenExpiry time.Duration
	CookieSecure       bool
	CookieSameSite     http.SameSite
	CORSAllowedOrigins []string
}

func (c AuthConfig) AllowsOrigin(origin string) bool {
	for _, allowed := range c.CORSAllowedOrigins {
		if origin == allowed {
			return true
		}
	}
	return false
}

func LoadAuthConfig() (AuthConfig, error) {
	secret := strings.TrimSpace(os.Getenv("JWT_SECRET"))
	if len([]byte(secret)) < 32 {
		return AuthConfig{}, fmt.Errorf("JWT_SECRET must be set to a randomly generated value of at least 32 bytes")
	}

	accessExpiry, err := durationEnv("ACCESS_TOKEN_EXPIRY", 15*time.Minute)
	if err != nil {
		return AuthConfig{}, err
	}
	refreshExpiry, err := durationEnv("REFRESH_TOKEN_EXPIRY", 168*time.Hour)
	if err != nil {
		return AuthConfig{}, err
	}
	if refreshExpiry <= accessExpiry {
		return AuthConfig{}, fmt.Errorf("REFRESH_TOKEN_EXPIRY must be longer than ACCESS_TOKEN_EXPIRY")
	}

	cookieSecure := true
	if value := strings.TrimSpace(os.Getenv("COOKIE_SECURE")); value != "" {
		cookieSecure, err = strconv.ParseBool(value)
		if err != nil {
			return AuthConfig{}, fmt.Errorf("COOKIE_SECURE must be true or false")
		}
	}
	cookieSameSite, err := sameSiteEnv(os.Getenv("COOKIE_SAME_SITE"))
	if err != nil {
		return AuthConfig{}, err
	}
	if cookieSameSite == http.SameSiteNoneMode && !cookieSecure {
		return AuthConfig{}, fmt.Errorf("COOKIE_SECURE must be true when COOKIE_SAME_SITE is None")
	}

	origins, err := parseOrigins(os.Getenv("CORS_ALLOWED_ORIGINS"))
	if err != nil {
		return AuthConfig{}, err
	}

	return AuthConfig{
		JWTSecret:          []byte(secret),
		AccessTokenExpiry:  accessExpiry,
		RefreshTokenExpiry: refreshExpiry,
		CookieSecure:       cookieSecure,
		CookieSameSite:     cookieSameSite,
		CORSAllowedOrigins: origins,
	}, nil
}

func durationEnv(name string, fallback time.Duration) (time.Duration, error) {
	value := strings.TrimSpace(os.Getenv(name))
	if value == "" {
		return fallback, nil
	}
	duration, err := time.ParseDuration(value)
	if err != nil || duration < time.Second {
		return 0, fmt.Errorf("%s must be a positive Go duration", name)
	}
	return duration, nil
}

func sameSiteEnv(value string) (http.SameSite, error) {
	switch strings.ToLower(strings.TrimSpace(value)) {
	case "", "lax":
		return http.SameSiteLaxMode, nil
	case "strict":
		return http.SameSiteStrictMode, nil
	case "none":
		return http.SameSiteNoneMode, nil
	default:
		return 0, fmt.Errorf("COOKIE_SAME_SITE must be Lax, Strict, or None")
	}
}

func parseOrigins(value string) ([]string, error) {
	if strings.TrimSpace(value) == "" {
		return nil, nil
	}

	seen := make(map[string]struct{})
	var origins []string
	for _, origin := range strings.Split(value, ",") {
		origin = strings.TrimSpace(origin)
		parsed, err := url.Parse(origin)
		if err != nil || origin == "" || strings.Contains(origin, "*") ||
			(parsed.Scheme != "http" && parsed.Scheme != "https") ||
			parsed.Host == "" || parsed.User != nil || parsed.Path != "" ||
			parsed.RawQuery != "" || parsed.Fragment != "" {
			return nil, fmt.Errorf("CORS_ALLOWED_ORIGINS must contain exact http(s) origins without paths or wildcards")
		}
		if _, ok := seen[origin]; ok {
			continue
		}
		seen[origin] = struct{}{}
		origins = append(origins, origin)
	}
	return origins, nil
}
