package session_create

import (
	"context"
	"encoding/base64"
	"fmt"
	"time"

	"github.com/google/uuid"

	"gh.tarampamp.am/webhook-tester/v2/internal/http/handlers/session_get"
	"gh.tarampamp.am/webhook-tester/v2/internal/http/openapi"
	"gh.tarampamp.am/webhook-tester/v2/internal/storage"
)

type Handler struct{ db storage.Storage }

func New(db storage.Storage) *Handler { return &Handler{db: db} }

// Handle creates a session or updates the response of the specified session.
func (h *Handler) Handle(
	ctx context.Context, p openapi.CreateSessionRequest, id *uuid.UUID,
) (*openapi.SessionOptionsResponse, error) {
	settings, decodeErr := decodeSettings(p)
	if decodeErr != nil {
		return nil, decodeErr
	}

	if id != nil {
		if err := h.db.UpdateSession(ctx, id.String(), settings); err != nil {
			return nil, fmt.Errorf("update session: %w", err)
		}

		return session_get.New(h.db).Handle(ctx, *id)
	}

	sID, createErr := h.db.NewSession(ctx, settings)
	if createErr != nil {
		return nil, fmt.Errorf("create session: %w", createErr)
	}

	created, parseErr := uuid.Parse(sID)
	if parseErr != nil {
		return nil, fmt.Errorf("parse session UUID: %w", parseErr)
	}

	return session_get.New(h.db).Handle(ctx, created)
}

func decodeSettings(p openapi.CreateSessionRequest) (storage.Session, error) {
	var sHeaders = make([]storage.HttpHeader, len(p.Headers))
	for i, header := range p.Headers {
		sHeaders[i] = storage.HttpHeader{Name: header.Name, Value: header.Value}
	}

	var responseBody, decErr = base64.StdEncoding.DecodeString(p.ResponseBodyBase64)
	if decErr != nil {
		return storage.Session{}, fmt.Errorf("cannot decode response body (wrong base64): %w", decErr)
	}

	return storage.Session{
		Code:         uint16(p.StatusCode), //nolint:gosec
		Headers:      sHeaders,
		ResponseBody: responseBody,
		Delay:        time.Second * time.Duration(p.Delay),
	}, nil
}
