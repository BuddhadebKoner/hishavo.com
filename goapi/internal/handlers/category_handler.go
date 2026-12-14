package handlers

import (
	"errors"
	"log"
	"net/http"
	"strings"

	"buddhadeb/goapi/internal/middleware"
	"buddhadeb/goapi/internal/models"
	"buddhadeb/goapi/internal/repository"
	"buddhadeb/goapi/pkg/utils"
)

type categoryRepository interface {
	ListByUser(userID uint, categoryType string) ([]models.Category, error)
	CreateForUser(userID uint, category *models.Category) error
}

type CategoryHandler struct {
	categoryRepo categoryRepository
}

func NewCategoryHandler(categoryRepo categoryRepository) *CategoryHandler {
	return &CategoryHandler{categoryRepo: categoryRepo}
}

type categoryResponse struct {
	ID            uint               `json:"id"`
	Name          string             `json:"name"`
	Type          string             `json:"type"`
	ParentID      *uint              `json:"parent_id"`
	Icon          string             `json:"icon"`
	Color         string             `json:"color"`
	IsDefault     bool               `json:"is_default"`
	Subcategories []categoryResponse `json:"subcategories,omitempty"`
}

func (h *CategoryHandler) List(w http.ResponseWriter, r *http.Request) {
	principal, ok := middleware.PrincipalFromContext(r.Context())
	if !ok {
		writeErrorResponse(w, http.StatusUnauthorized, "authentication required")
		return
	}
	categoryType := strings.TrimSpace(r.URL.Query().Get("type"))
	if categoryType != "" && categoryType != "income" && categoryType != "expense" && categoryType != "saving" {
		writeErrorResponse(w, http.StatusBadRequest, "type must be income, expense, or saving")
		return
	}
	includeSubcategories := false
	if value := r.URL.Query().Get("include_subcategories"); value != "" {
		switch value {
		case "true":
			includeSubcategories = true
		case "false":
			includeSubcategories = false
		default:
			writeErrorResponse(w, http.StatusBadRequest, "include_subcategories must be true or false")
			return
		}
	}

	categories, err := h.categoryRepo.ListByUser(principal.UserID, categoryType)
	if err != nil {
		log.Printf("failed to list categories for user %d: %v", principal.UserID, err)
		writeErrorResponse(w, http.StatusInternalServerError, "failed to load categories")
		return
	}

	data := make([]categoryResponse, 0, len(categories))
	if includeSubcategories {
		byParent := make(map[uint][]categoryResponse)
		for _, category := range categories {
			if category.ParentID != nil {
				byParent[*category.ParentID] = append(byParent[*category.ParentID], categoryResponseFromModel(category))
			}
		}
		for _, category := range categories {
			if category.ParentID != nil {
				continue
			}
			item := categoryResponseFromModel(category)
			item.Subcategories = byParent[category.ID]
			if item.Subcategories == nil {
				item.Subcategories = make([]categoryResponse, 0)
			}
			data = append(data, item)
		}
	} else {
		for _, category := range categories {
			data = append(data, categoryResponseFromModel(category))
		}
	}

	if err := utils.WriteResponse(w, http.StatusOK, "success", "categories loaded", data); err != nil {
		log.Printf("failed to write category list response: %v", err)
	}
}

func (h *CategoryHandler) Create(w http.ResponseWriter, r *http.Request) {
	principal, ok := middleware.PrincipalFromContext(r.Context())
	if !ok {
		writeErrorResponse(w, http.StatusUnauthorized, "authentication required")
		return
	}
	var request struct {
		Name     string `json:"name"`
		Type     string `json:"type"`
		ParentID *uint  `json:"parent_id"`
		Icon     string `json:"icon"`
		Color    string `json:"color"`
	}
	if err := decodeJSONBody(w, r, &request); err != nil {
		writeErrorResponse(w, http.StatusBadRequest, "invalid request body")
		return
	}
	request.Name = strings.TrimSpace(request.Name)
	request.Icon = strings.TrimSpace(request.Icon)
	request.Color = strings.TrimSpace(request.Color)
	if request.Name == "" || len([]rune(request.Name)) > 100 {
		writeErrorResponse(w, http.StatusBadRequest, "name is required and must be at most 100 characters")
		return
	}
	if request.Type != "income" && request.Type != "expense" && request.Type != "saving" {
		writeErrorResponse(w, http.StatusBadRequest, "type must be income, expense, or saving")
		return
	}
	if len([]rune(request.Icon)) > 100 {
		writeErrorResponse(w, http.StatusBadRequest, "icon must be at most 100 characters")
		return
	}
	if len(request.Color) > 20 {
		writeErrorResponse(w, http.StatusBadRequest, "color must be at most 20 characters")
		return
	}

	category := &models.Category{
		Name:     request.Name,
		Type:     request.Type,
		ParentID: request.ParentID,
		Icon:     request.Icon,
		Color:    request.Color,
	}
	if err := h.categoryRepo.CreateForUser(principal.UserID, category); err != nil {
		switch {
		case errors.Is(err, repository.ErrCategoryParentNotFound):
			writeErrorResponse(w, http.StatusNotFound, "parent category not found")
		case errors.Is(err, repository.ErrCategoryParentInvalid):
			writeErrorResponse(w, http.StatusBadRequest, "parent must be a top-level category of the same type")
		default:
			log.Printf("failed to create category for user %d: %v", principal.UserID, err)
			writeErrorResponse(w, http.StatusInternalServerError, "failed to create category")
		}
		return
	}
	if err := utils.WriteResponse(
		w,
		http.StatusCreated,
		"success",
		"category created",
		categoryResponseFromModel(*category),
	); err != nil {
		log.Printf("failed to write category creation response: %v", err)
	}
}

func categoryResponseFromModel(category models.Category) categoryResponse {
	return categoryResponse{
		ID:        category.ID,
		Name:      category.Name,
		Type:      category.Type,
		ParentID:  category.ParentID,
		Icon:      category.Icon,
		Color:     category.Color,
		IsDefault: category.IsDefault,
	}
}
