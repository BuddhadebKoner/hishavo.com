package utils

import (
	"encoding/json"
	"net/http"
)

type APIResponse struct {
	Status  string `json:"status"`
	Msg     string `json:"msg"`
	Data    any    `json:"data"`
	Code    string `json:"code,omitempty"`
	Meta    any    `json:"meta,omitempty"`
	Summary any    `json:"summary,omitempty"`
}

// for main response handles

func WriteResponse(w http.ResponseWriter, statusCode int, status, msg string, data any) error {
	return writeJSONResponse(w, statusCode, APIResponse{
		Status: status,
		Msg:    msg,
		Data:   data,
	})
}

func WritePaginatedResponse(w http.ResponseWriter, statusCode int, status, msg string, data, meta any) error {
	return writeJSONResponse(w, statusCode, APIResponse{
		Status: status,
		Msg:    msg,
		Data:   data,
		Meta:   meta,
	})
}

func WriteResponseWithSummary(w http.ResponseWriter, statusCode int, status, msg string, data, summary any) error {
	return writeJSONResponse(w, statusCode, APIResponse{
		Status:  status,
		Msg:     msg,
		Data:    data,
		Summary: summary,
	})
}

func WriteErrorCodeResponse(w http.ResponseWriter, statusCode int, code, msg string) error {
	return writeJSONResponse(w, statusCode, APIResponse{
		Status: "error",
		Msg:    msg,
		Data:   []any{},
		Code:   code,
	})
}

func writeJSONResponse(w http.ResponseWriter, statusCode int, response APIResponse) error {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(statusCode)
	return json.NewEncoder(w).Encode(response)
}

// for error handles

func WriteErrorResponse(w http.ResponseWriter, statusCode int, msg string) error {
	return WriteResponse(w, statusCode, "error", msg, []any{})
}
