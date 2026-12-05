package handlers

import (
	"errors"
	"log"
	"net/http"
	"strconv"
	"strings"
	"time"

	"buddhadeb/goapi/internal/middleware"
	"buddhadeb/goapi/internal/models"
	"buddhadeb/goapi/internal/repository"
	"buddhadeb/goapi/pkg/utils"

	"github.com/go-chi/chi/v5"
)

const (
	defaultTransactionPage    = 1
	defaultTransactionPerPage = 20
	maxTransactionPerPage     = 100
)

type transactionRepository interface {
	ListByUser(
		userID uint,
		filters repository.TransactionFilters,
		limit, offset int,
	) ([]models.Transaction, int64, error)
	GetByUserID(userID, transactionID uint) (models.Transaction, error)
}

type TransactionHandler struct {
	transactionRepo transactionRepository
}

func NewTransactionHandler(transactionRepo transactionRepository) *TransactionHandler {
	return &TransactionHandler{transactionRepo: transactionRepo}
}

type transactionCategoryResponse struct {
	ID    uint   `json:"id"`
	Name  string `json:"name"`
	Icon  string `json:"icon"`
	Color string `json:"color,omitempty"`
}

type transactionAccountResponse struct {
	ID   uint   `json:"id"`
	Name string `json:"name"`
}

type transactionResponse struct {
	ID                uint                         `json:"id"`
	Type              string                       `json:"type"`
	Amount            int64                        `json:"amount"`
	Note              string                       `json:"note"`
	Date              string                       `json:"date"`
	Category          *transactionCategoryResponse `json:"category"`
	Account           *transactionAccountResponse  `json:"account"`
	CycleID           *uint                        `json:"cycle_id"`
	TransferID        *string                      `json:"transfer_id"`
	TransferDirection string                       `json:"transfer_direction,omitempty"`
	IsCycleSalary     bool                         `json:"is_cycle_salary,omitempty"`
	CreatedAt         time.Time                    `json:"created_at"`
}

func (h *TransactionHandler) List(w http.ResponseWriter, r *http.Request) {
	principal, ok := middleware.PrincipalFromContext(r.Context())
	if !ok {
		writeErrorResponse(w, http.StatusUnauthorized, "authentication required")
		return
	}

	query := r.URL.Query()
	filters := repository.TransactionFilters{Search: strings.TrimSpace(query.Get("search"))}
	if len([]rune(filters.Search)) > 200 {
		writeErrorResponse(w, http.StatusBadRequest, "search must be at most 200 characters")
		return
	}
	if query.Get("type") != "" {
		switch query.Get("type") {
		case "income", "expense", "transfer", "refund", "opening_balance":
			filters.Type = query.Get("type")
		default:
			writeErrorResponse(w, http.StatusBadRequest, "type must be income, expense, transfer, refund, or opening_balance")
			return
		}
	}

	var err error
	if filters.CycleID, err = optionalPositiveQueryID(query.Get("cycle_id")); err != nil {
		writeErrorResponse(w, http.StatusBadRequest, "cycle_id must be a positive integer")
		return
	}
	if filters.AccountID, err = optionalPositiveQueryID(query.Get("account_id")); err != nil {
		writeErrorResponse(w, http.StatusBadRequest, "account_id must be a positive integer")
		return
	}
	if filters.CategoryID, err = optionalPositiveQueryID(query.Get("category_id")); err != nil {
		writeErrorResponse(w, http.StatusBadRequest, "category_id must be a positive integer")
		return
	}
	if filters.FromDate, err = optionalDateQuery(query.Get("from_date")); err != nil {
		writeErrorResponse(w, http.StatusBadRequest, "from_date must use YYYY-MM-DD format")
		return
	}
	if filters.ToDate, err = optionalDateQuery(query.Get("to_date")); err != nil {
		writeErrorResponse(w, http.StatusBadRequest, "to_date must use YYYY-MM-DD format")
		return
	}
	if filters.FromDate != nil && filters.ToDate != nil && filters.ToDate.Before(*filters.FromDate) {
		writeErrorResponse(w, http.StatusBadRequest, "to_date must be on or after from_date")
		return
	}

	page, err := parsePositiveQueryInt(query.Get("page"), defaultTransactionPage)
	if err != nil {
		writeErrorResponse(w, http.StatusBadRequest, "page must be a positive integer")
		return
	}
	perPage, err := parsePositiveQueryInt(query.Get("per_page"), defaultTransactionPerPage)
	if err != nil || perPage > maxTransactionPerPage {
		writeErrorResponse(w, http.StatusBadRequest, "per_page must be between 1 and 100")
		return
	}
	maxInt := int(^uint(0) >> 1)
	if page-1 > maxInt/perPage {
		writeErrorResponse(w, http.StatusBadRequest, "page is too large")
		return
	}

	transactions, total, err := h.transactionRepo.ListByUser(
		principal.UserID,
		filters,
		perPage,
		(page-1)*perPage,
	)
	if err != nil {
		log.Printf("failed to list transactions for user %d: %v", principal.UserID, err)
		writeErrorResponse(w, http.StatusInternalServerError, "failed to load transactions")
		return
	}

	data := make([]transactionResponse, 0, len(transactions))
	for _, transaction := range transactions {
		data = append(data, transactionResponseFromModel(transaction))
	}
	meta := struct {
		Total   int64 `json:"total"`
		Page    int   `json:"page"`
		PerPage int   `json:"per_page"`
	}{Total: total, Page: page, PerPage: perPage}
	if err := utils.WritePaginatedResponse(w, http.StatusOK, "success", "transactions loaded", data, meta); err != nil {
		log.Printf("failed to write transaction list response: %v", err)
	}
}

func (h *TransactionHandler) Get(w http.ResponseWriter, r *http.Request) {
	principal, ok := middleware.PrincipalFromContext(r.Context())
	if !ok {
		writeErrorResponse(w, http.StatusUnauthorized, "authentication required")
		return
	}
	transactionID, err := strconv.ParseUint(chi.URLParam(r, "id"), 10, strconv.IntSize)
	if err != nil || transactionID == 0 {
		writeErrorResponse(w, http.StatusBadRequest, "transaction id must be a positive integer")
		return
	}
	transaction, err := h.transactionRepo.GetByUserID(principal.UserID, uint(transactionID))
	if errors.Is(err, repository.ErrTransactionNotFound) {
		writeErrorResponse(w, http.StatusNotFound, "transaction not found")
		return
	}
	if err != nil {
		log.Printf("failed to load transaction %d for user %d: %v", transactionID, principal.UserID, err)
		writeErrorResponse(w, http.StatusInternalServerError, "failed to load transaction")
		return
	}
	if err := utils.WriteResponse(w, http.StatusOK, "success", "transaction loaded", transactionResponseFromModel(transaction)); err != nil {
		log.Printf("failed to write transaction response: %v", err)
	}
}

func transactionResponseFromModel(transaction models.Transaction) transactionResponse {
	response := transactionResponse{
		ID:                transaction.ID,
		Type:              transaction.Type,
		Amount:            transaction.Amount,
		Note:              transaction.Note,
		Date:              transaction.Date.Format("2006-01-02"),
		CycleID:           transaction.CycleID,
		TransferID:        transaction.TransferID,
		TransferDirection: transaction.TransferDirection,
		IsCycleSalary:     transaction.IsCycleSalary,
		CreatedAt:         transaction.CreatedAt,
	}
	if transaction.Account.ID != 0 {
		response.Account = &transactionAccountResponse{
			ID:   transaction.Account.ID,
			Name: transaction.Account.Name,
		}
	}
	if transaction.Category.ID != 0 {
		response.Category = &transactionCategoryResponse{
			ID:    transaction.Category.ID,
			Name:  transaction.Category.Name,
			Icon:  transaction.Category.Icon,
			Color: transaction.Category.Color,
		}
	}
	return response
}

func optionalPositiveQueryID(value string) (*uint, error) {
	if value == "" {
		return nil, nil
	}
	id, err := strconv.ParseUint(value, 10, strconv.IntSize)
	if err != nil || id == 0 {
		return nil, errors.New("value must be a positive integer")
	}
	result := uint(id)
	return &result, nil
}

func optionalDateQuery(value string) (*time.Time, error) {
	if value == "" {
		return nil, nil
	}
	date, err := time.Parse("2006-01-02", value)
	if err != nil {
		return nil, err
	}
	return &date, nil
}
