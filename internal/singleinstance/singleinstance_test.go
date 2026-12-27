package singleinstance

import (
	"fmt"
	"os"
	"testing"
)

func TestAcquireTwice(t *testing.T) {
	name := fmt.Sprintf("wvlgCast-test-%d", os.Getpid())

	already, release1, err := Acquire(name)
	if err != nil {
		t.Fatalf("первый захват вернул ошибку: %v", err)
	}
	if already {
		t.Fatalf("первый захват сообщил, что приложение уже запущено")
	}
	defer release1()

	already2, release2, err := Acquire(name)
	if err != nil {
		t.Fatalf("второй захват вернул ошибку: %v", err)
	}
	defer release2()
	if !already2 {
		t.Errorf("второй захват не увидел работающее приложение")
	}
}
