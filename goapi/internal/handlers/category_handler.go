package handlers

import (
	"log"
	"net/http"
	"strings"

	"buddhadeb/goapi/internal/middleware"
	"buddhadeb/goapi/internal/models"
	"buddhadeb/goapi/pkg/utils"
)

type categoryRepository interface {
	ListByUser(userID uint, categoryType string) ([]models.Category, error)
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
