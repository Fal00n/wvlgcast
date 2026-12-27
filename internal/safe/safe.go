// Package safe запускает горутины с перехватом паник: сбой в одном месте
// не должен ронять всё приложение.
package safe

import "github.com/Fal00n/wvlgcast/internal/logging"

// Go выполняет fn в отдельной горутине. Паника внутри fn не валит программу,
// а попадает в журнал.
func Go(log *logging.Log, name string, fn func()) {
	go func() {
		defer func() {
			if r := recover(); r != nil && log != nil {
				log.Error("Сбой в %s: %v", name, r)
			}
		}()
		fn()
	}()
}
