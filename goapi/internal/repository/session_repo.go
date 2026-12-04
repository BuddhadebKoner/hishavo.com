package repository

import (
	"errors"
	"time"

	"buddhadeb/goapi/internal/models"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

var ErrSessionNotFound = errors.New("active session not found")

type SessionRepository struct {
	db *gorm.DB
}

func NewSessionRepository(db *gorm.DB) *SessionRepository {
	return &SessionRepository{db: db}
}

func (r *SessionRepository) CreateSession(session *models.UserSession) error {
	return r.db.Create(session).Error
}

func (r *SessionRepository) FindSessionByRefreshTokenHash(hash string, now time.Time) (*models.UserSession, error) {
	var session models.UserSession
	err := r.db.Where(
		"refresh_token_hash = ? AND revoked_at IS NULL AND expires_at > ?",
		hash,
		now,
	).First(&session).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, ErrSessionNotFound
	}
	if err != nil {
		return nil, err
	}
	return &session, nil
}

func (r *SessionRepository) FindActiveSessionByID(sessionID, userID uint, now time.Time) (*models.UserSession, error) {
	var session models.UserSession
	err := r.db.Where(
		"id = ? AND user_id = ? AND revoked_at IS NULL AND expires_at > ?",
		sessionID,
		userID,
		now,
	).First(&session).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, ErrSessionNotFound
	}
	if err != nil {
		return nil, err
	}
	return &session, nil
}

func (r *SessionRepository) RotateRefreshToken(oldHash, newHash string, newExpiry, now time.Time) (*models.UserSession, error) {
	var session models.UserSession
	err := r.db.Transaction(func(tx *gorm.DB) error {
		result := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
			Where("refresh_token_hash = ? AND revoked_at IS NULL AND expires_at > ?", oldHash, now).
			First(&session)
		if errors.Is(result.Error, gorm.ErrRecordNotFound) {
			return ErrSessionNotFound
		}
		if result.Error != nil {
			return result.Error
		}

		result = tx.Model(&session).
			Where("refresh_token_hash = ? AND revoked_at IS NULL AND expires_at > ?", oldHash, now).
			Updates(map[string]any{
				"refresh_token_hash": newHash,
				"expires_at":         newExpiry,
				"last_used_at":       now,
			})
		if result.Error != nil {
			return result.Error
		}
		if result.RowsAffected != 1 {
			return ErrSessionNotFound
		}

		session.RefreshTokenHash = newHash
		session.ExpiresAt = newExpiry
		session.LastUsedAt = &now
		return nil
	})
	if err != nil {
		return nil, err
	}
	return &session, nil
}

func (r *SessionRepository) RevokeSession(hash string, now time.Time) error {
	result := r.db.Model(&models.UserSession{}).
		Where("refresh_token_hash = ? AND revoked_at IS NULL", hash).
		Update("revoked_at", now)
	if result.Error != nil {
		return result.Error
	}
	if result.RowsAffected == 0 {
		return ErrSessionNotFound
	}
	return nil
}

func (r *SessionRepository) RevokeAllUserSessions(userID uint, now time.Time) error {
	return r.db.Model(&models.UserSession{}).
		Where("user_id = ? AND revoked_at IS NULL", userID).
		Update("revoked_at", now).Error
}
