package handlers

import (
	"encoding/json"
	"errors"
	"io"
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
	defaultAccountPage    = 1
	defaultAccountPerPage = 20
	maxAccountPerPage     = 100
)

type accountRepository interface {
	ListByUser(userID uint) ([]models.Account, repository.AccountSummary, error)
	GetByUserID(userID, accountID uint) (models.Account, error)
	CreateForUser(userID uint, account *models.Account, openingBalance int64) error
	Transfer(
		userID, fromAccountID, toAccountID uint,
		amount int64,
		note string,
		date time.Time,
	) (string, models.Account, models.Account, models.Transaction, models.Transaction, error)
	TransactionsByAccount(userID, accountID uint, limit, offset int) ([]repository.AccountTransaction, int64, error)
}

type AccountHandler struct {
	accountRepo accountRepository
}

func NewAccountHandler(accountRepo accountRepository) *AccountHandler {
	return &AccountHandler{accountRepo: accountRepo}
}

type accountResponse struct {
	ID        uint      `json:"id"`
	Name      string    `json:"name"`
	Type      string    `json:"type"`
	Balance   int64     `json:"balance"`
	Currency  string    `json:"currency"`
	CreatedAt time.Time `json:"created_at"`
}

type accountTransactionResponse struct {
	ID                      uint      `json:"id"`
	Type                    string    `json:"type"`
	Amount                  int64     `json:"amount"`
	Note                    string    `json:"note"`
	Date                    string    `json:"date"`
	CycleID                 *uint     `json:"cycle_id"`
	TransferID              *string   `json:"transfer_id"`
	TransferDirection       string    `json:"transfer_direction,omitempty"`
	CounterpartyAccountID   *uint     `json:"counterparty_account_id,omitempty"`
	CounterpartyAccountName *string   `json:"counterparty_account_name,omitempty"`
	CreatedAt               time.Time `json:"created_at"`
}

type accountSummaryResponse struct {
	TotalBalance  int64 `json:"total_balance"`
	TotalAccounts int64 `json:"total_accounts"`
}

func (h *AccountHandler) List(w http.ResponseWriter, r *http.Request) {
	principal, ok := middleware.PrincipalFromContext(r.Context())
	if !ok {
		writeErrorResponse(w, http.StatusUnauthorized, "authentication required")
		return
	}

	accounts, summary, err := h.accountRepo.ListByUser(principal.UserID)
	if err != nil {
		log.Printf("failed to list accounts for user %d: %v", principal.UserID, err)
		writeErrorResponse(w, http.StatusInternalServerError, "failed to load accounts")
		return
	}
	data := make([]accountResponse, 0, len(accounts))
	for _, account := range accounts {
		data = append(data, accountResponseFromModel(account))
	}
	if err := utils.WriteResponseWithSummary(
		w,
		http.StatusOK,
		"success",
		"accounts loaded",
		data,
		accountSummaryResponse{TotalBalance: summary.TotalBalance, TotalAccounts: summary.TotalAccounts},
	); err != nil {
		log.Printf("failed to write account list response: %v", err)
	}
}

func (h *AccountHandler) Get(w http.ResponseWriter, r *http.Request) {
	principal, ok := middleware.PrincipalFromContext(r.Context())
	if !ok {
		writeErrorResponse(w, http.StatusUnauthorized, "authentication required")
		return
	}
	accountID, ok := accountIDFromRequest(w, r)
	if !ok {
		return
	}
	account, err := h.accountRepo.GetByUserID(principal.UserID, accountID)
	if errors.Is(err, repository.ErrAccountNotFound) {
		writeErrorResponse(w, http.StatusNotFound, "account not found")
		return
	}
	if err != nil {
		log.Printf("failed to load account %d for user %d: %v", accountID, principal.UserID, err)
		writeErrorResponse(w, http.StatusInternalServerError, "failed to load account")
		return
	}
	if err := utils.WriteResponse(w, http.StatusOK, "success", "account loaded", accountResponseFromModel(account)); err != nil {
		log.Printf("failed to write account response: %v", err)
	}
}

func (h *AccountHandler) Create(w http.ResponseWriter, r *http.Request) {
	principal, ok := middleware.PrincipalFromContext(r.Context())
	if !ok {
		writeErrorResponse(w, http.StatusUnauthorized, "authentication required")
		return
	}

	var request struct {
		Name           string `json:"name"`
		Type           string `json:"type"`
		OpeningBalance int64  `json:"opening_balance"`
		Currency       string `json:"currency"`
	}
	if err := decodeAccountJSON(w, r, &request); err != nil {
		writeErrorResponse(w, http.StatusBadRequest, "invalid request body")
		return
	}
	request.Name = strings.TrimSpace(request.Name)
	if request.Name == "" || len([]rune(request.Name)) > 100 {
		writeErrorResponse(w, http.StatusBadRequest, "name is required and must be at most 100 characters")
		return
	}
	if request.Type != "cash" && request.Type != "bank" &&
		request.Type != "savings" && request.Type != "credit_card" {
		writeErrorResponse(w, http.StatusBadRequest, "type must be cash, bank, savings, or credit_card")
		return
	}
	if request.OpeningBalance < 0 {
		writeErrorResponse(w, http.StatusBadRequest, "opening_balance cannot be negative")
		return
	}
	request.Currency = strings.ToUpper(strings.TrimSpace(request.Currency))
	if request.Currency == "" {
		request.Currency = "INR"
	}
	if request.Currency != "INR" {
		writeErrorResponse(w, http.StatusBadRequest, "only INR accounts are currently supported")
		return
	}

	account := &models.Account{
		Name:     request.Name,
		Type:     request.Type,
		Currency: request.Currency,
	}
	if err := h.accountRepo.CreateForUser(principal.UserID, account, request.OpeningBalance); err != nil {
		log.Printf("failed to create account for user %d: %v", principal.UserID, err)
		writeErrorResponse(w, http.StatusInternalServerError, "failed to create account")
		return
	}
	if err := utils.WriteResponse(w, http.StatusCreated, "success", "account created", accountResponseFromModel(*account)); err != nil {
		log.Printf("failed to write account creation response: %v", err)
	}
}

func (h *AccountHandler) Transfer(w http.ResponseWriter, r *http.Request) {
	principal, ok := middleware.PrincipalFromContext(r.Context())
	if !ok {
		writeErrorResponse(w, http.StatusUnauthorized, "authentication required")
		return
	}

	var request struct {
		FromAccountID uint   `json:"from_account_id"`
		ToAccountID   uint   `json:"to_account_id"`
		Amount        int64  `json:"amount"`
		Note          string `json:"note"`
		Date          string `json:"date"`
	}
	if err := decodeAccountJSON(w, r, &request); err != nil {
		writeErrorResponse(w, http.StatusBadRequest, "invalid request body")
		return
	}
	request.Note = strings.TrimSpace(request.Note)
	if request.FromAccountID == 0 || request.ToAccountID == 0 ||
		request.FromAccountID == request.ToAccountID || request.Amount <= 0 {
		writeErrorResponse(w, http.StatusBadRequest, "choose two different accounts and provide a positive amount")
		return
	}
	if len([]rune(request.Note)) > 500 {
		writeErrorResponse(w, http.StatusBadRequest, "note must be at most 500 characters")
		return
	}
	date, err := time.Parse("2006-01-02", request.Date)
	if err != nil {
		writeErrorResponse(w, http.StatusBadRequest, "date must use YYYY-MM-DD format")
		return
	}

	transferID, from, to, debit, credit, err := h.accountRepo.Transfer(
		principal.UserID,
		request.FromAccountID,
		request.ToAccountID,
		request.Amount,
		request.Note,
		date,
	)
	switch {
	case errors.Is(err, repository.ErrAccountNotFound):
		writeErrorResponse(w, http.StatusNotFound, "account not found")
		return
	case errors.Is(err, repository.ErrInsufficientAccountFunds):
		if writeErr := utils.WriteErrorCodeResponse(
			w,
			http.StatusBadRequest,
			"INSUFFICIENT_ACCOUNT_BALANCE",
			"source account does not have enough balance",
		); writeErr != nil {
			log.Printf("failed to write insufficient-account response: %v", writeErr)
		}
		return
	case errors.Is(err, repository.ErrAccountBalanceOverflow):
		writeErrorResponse(w, http.StatusBadRequest, "destination account balance exceeds the supported amount")
		return
	case errors.Is(err, repository.ErrInvalidAccountTransfer):
		writeErrorResponse(w, http.StatusBadRequest, "choose two different accounts and provide a positive amount")
		return
	case err != nil:
		log.Printf("failed to transfer between accounts for user %d: %v", principal.UserID, err)
		writeErrorResponse(w, http.StatusInternalServerError, "failed to transfer between accounts")
		return
	}

	data := struct {
		TransferID          string          `json:"transfer_id"`
		DebitTransactionID  uint            `json:"debit_transaction_id"`
		CreditTransactionID uint            `json:"credit_transaction_id"`
		FromAccount         accountResponse `json:"from_account"`
		ToAccount           accountResponse `json:"to_account"`
	}{
		TransferID:          transferID,
		DebitTransactionID:  debit.ID,
		CreditTransactionID: credit.ID,
		FromAccount:         accountResponseFromModel(from),
		ToAccount:           accountResponseFromModel(to),
	}
	if err := utils.WriteResponse(w, http.StatusOK, "success", "account transfer completed", data); err != nil {
		log.Printf("failed to write account transfer response: %v", err)
	}
}

func (h *AccountHandler) Transactions(w http.ResponseWriter, r *http.Request) {
	principal, ok := middleware.PrincipalFromContext(r.Context())
	if !ok {
		writeErrorResponse(w, http.StatusUnauthorized, "authentication required")
		return
	}
	accountID, ok := accountIDFromRequest(w, r)
	if !ok {
		return
	}
	page, err := parsePositiveQueryInt(r.URL.Query().Get("page"), defaultAccountPage)
	if err != nil {
		writeErrorResponse(w, http.StatusBadRequest, "page must be a positive integer")
		return
	}
	perPage, err := parsePositiveQueryInt(r.URL.Query().Get("per_page"), defaultAccountPerPage)
	if err != nil || perPage > maxAccountPerPage {
		writeErrorResponse(w, http.StatusBadRequest, "per_page must be between 1 and 100")
		return
	}
	maxInt := int(^uint(0) >> 1)
	if page-1 > maxInt/perPage {
		writeErrorResponse(w, http.StatusBadRequest, "page is too large")
		return
	}
	offset := (page - 1) * perPage
	transactions, total, err := h.accountRepo.TransactionsByAccount(principal.UserID, accountID, perPage, offset)
	if errors.Is(err, repository.ErrAccountNotFound) {
		writeErrorResponse(w, http.StatusNotFound, "account not found")
		return
	}
	if err != nil {
		log.Printf("failed to load transactions for account %d, user %d: %v", accountID, principal.UserID, err)
		writeErrorResponse(w, http.StatusInternalServerError, "failed to load account transactions")
		return
	}
	data := make([]accountTransactionResponse, 0, len(transactions))
	for _, entry := range transactions {
		transaction := entry.Transaction
		data = append(data, accountTransactionResponse{
			ID:                      transaction.ID,
			Type:                    transaction.Type,
			Amount:                  transaction.Amount,
			Note:                    transaction.Note,
			Date:                    transaction.Date.Format("2006-01-02"),
			CycleID:                 transaction.CycleID,
			TransferID:              transaction.TransferID,
			TransferDirection:       transaction.TransferDirection,
			CounterpartyAccountID:   entry.CounterpartyAccountID,
			CounterpartyAccountName: entry.CounterpartyAccountName,
			CreatedAt:               transaction.CreatedAt,
		})
	}
	meta := struct {
		Total   int64 `json:"total"`
		Page    int   `json:"page"`
		PerPage int   `json:"per_page"`
	}{Total: total, Page: page, PerPage: perPage}
	if err := utils.WritePaginatedResponse(w, http.StatusOK, "success", "account transactions loaded", data, meta); err != nil {
		log.Printf("failed to write account transaction response: %v", err)
	}
}

func accountResponseFromModel(account models.Account) accountResponse {
	return accountResponse{
		ID:        account.ID,
		Name:      account.Name,
		Type:      account.Type,
		Balance:   account.Balance,
		Currency:  account.Currency,
		CreatedAt: account.CreatedAt,
	}
}

func decodeAccountJSON(w http.ResponseWriter, r *http.Request, destination any) error {
	r.Body = http.MaxBytesReader(w, r.Body, 1<<20)
	decoder := json.NewDecoder(r.Body)
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(destination); err != nil {
		return err
	}
	if err := decoder.Decode(&struct{}{}); err != io.EOF {
		return errors.New("request body must contain one JSON object")
	}
	return nil
}

func accountIDFromRequest(w http.ResponseWriter, r *http.Request) (uint, bool) {
	return positivePathIDFromParam(w, r, "id")
}

func positivePathIDFromParam(w http.ResponseWriter, r *http.Request, paramName string) (uint, bool) {
	id, err := strconv.ParseUint(chi.URLParam(r, paramName), 10, strconv.IntSize)
	if err != nil || id == 0 {
		writeErrorResponse(w, http.StatusBadRequest, "id must be a positive integer")
		return 0, false
	}
	return uint(id), true
}
