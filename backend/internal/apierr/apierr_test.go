package apierr

import (
	"encoding/json"
	"errors"
	"net/http"
	"testing"
)

func TestEnvelopeShape(t *testing.T) {
	err := Invalid("pilihan tidak valid").WithField("drinks", "harus tepat 5 minuman")
	raw, marshalErr := json.Marshal(EnvelopeFrom(err, "req-123"))
	if marshalErr != nil {
		t.Fatalf("marshal: %v", marshalErr)
	}

	var got map[string]any
	if err := json.Unmarshal(raw, &got); err != nil {
		t.Fatalf("unmarshal: %v", err)
	}
	if got["requestId"] != "req-123" {
		t.Fatalf("requestId hilang: %s", raw)
	}
	body, ok := got["error"].(map[string]any)
	if !ok {
		t.Fatalf("error bukan objek: %s", raw)
	}
	if body["code"] != CodeValidation {
		t.Errorf("code: %v", body["code"])
	}
	fields, ok := body["fields"].([]any)
	if !ok || len(fields) != 1 {
		t.Fatalf("fields salah: %s", raw)
	}
	field := fields[0].(map[string]any)
	if field["field"] != "drinks" {
		t.Errorf("nama field: %v", field["field"])
	}
}

// TestFieldsDihilangkan memastikan error tanpa field tidak mengirim array kosong.
func TestFieldsDihilangkan(t *testing.T) {
	raw, err := json.Marshal(EnvelopeFrom(NotFound("tidak ada"), "r"))
	if err != nil {
		t.Fatalf("marshal: %v", err)
	}
	var got struct {
		Error map[string]any `json:"error"`
	}
	if err := json.Unmarshal(raw, &got); err != nil {
		t.Fatalf("unmarshal: %v", err)
	}
	if _, ada := got.Error["fields"]; ada {
		t.Fatalf("fields tidak boleh ada: %s", raw)
	}
}

func TestUnwrapMencapaiErrorAsli(t *testing.T) {
	cause := errors.New("koneksi putus")
	err := Unavailable("database tidak tersedia").WithCause(cause)
	if !errors.Is(err, cause) {
		t.Fatal("errors.Is harus mencapai cause")
	}
	if err.Status != http.StatusServiceUnavailable {
		t.Fatalf("status: %d", err.Status)
	}
}

func TestWithFieldMengembalikanErrorYangSama(t *testing.T) {
	base := Invalid("salah")
	if base.WithField("a", "b") != base {
		t.Fatal("WithField harus mengembalikan receiver yang sama untuk chaining")
	}
	if len(base.Fields) != 1 || base.Fields[0].Field != "a" {
		t.Fatalf("field tidak tercatat: %+v", base.Fields)
	}
}
