// Package logging — простой логгер с буфером в памяти (для интерфейса) и записью в файл.
package logging

import (
	"fmt"
	"os"
	"path/filepath"
	"sync"
	"time"

	"github.com/Fal00n/wvlgcast/internal/types"
)

// Log хранит последние строки в памяти и, при наличии пути, пишет их в файл.
type Log struct {
	mu   sync.Mutex
	ring []types.LogLine
	max  int
	file *os.File
	subs []func(types.LogLine)
}

// New создаёт логгер. Если path пустой — файл не ведётся.
func New(path string, max int) *Log {
	if max <= 0 {
		max = 500
	}
	l := &Log{max: max}
	if path != "" {
		if err := os.MkdirAll(filepath.Dir(path), 0o755); err == nil {
			if f, err := os.OpenFile(path, os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0o644); err == nil {
				l.file = f
			}
		}
	}
	return l
}

// Subscribe добавляет подписчика, получающего новые строки.
func (l *Log) Subscribe(fn func(types.LogLine)) {
	l.mu.Lock()
	l.subs = append(l.subs, fn)
	l.mu.Unlock()
}

func (l *Log) write(level, format string, args ...any) {
	line := types.LogLine{
		Time:    time.Now().Format("15:04:05"),
		Level:   level,
		Message: fmt.Sprintf(format, args...),
	}
	l.mu.Lock()
	l.ring = append(l.ring, line)
	if len(l.ring) > l.max {
		l.ring = l.ring[len(l.ring)-l.max:]
	}
	if l.file != nil {
		fmt.Fprintf(l.file, "%s [%s] %s\n", time.Now().Format("2006-01-02 15:04:05"), level, line.Message)
	}
	subs := append([]func(types.LogLine){}, l.subs...)
	l.mu.Unlock()

	for _, fn := range subs {
		fn(line)
	}
}

// Info пишет строку уровня INFO.
func (l *Log) Info(format string, args ...any) { l.write("INFO", format, args...) }

// Warn пишет строку уровня WARN.
func (l *Log) Warn(format string, args ...any) { l.write("WARN", format, args...) }

// Error пишет строку уровня ERROR.
func (l *Log) Error(format string, args ...any) { l.write("ERROR", format, args...) }

// Lines возвращает копию буфера строк.
func (l *Log) Lines() []types.LogLine {
	l.mu.Lock()
	defer l.mu.Unlock()
	out := make([]types.LogLine, len(l.ring))
	copy(out, l.ring)
	return out
}

// Clear очищает буфер в памяти.
func (l *Log) Clear() {
	l.mu.Lock()
	l.ring = nil
	l.mu.Unlock()
}

// Close закрывает файл лога.
func (l *Log) Close() {
	l.mu.Lock()
	defer l.mu.Unlock()
	if l.file != nil {
		_ = l.file.Close()
		l.file = nil
	}
}
